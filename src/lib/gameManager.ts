import {
  GamePhase, GameErrorType, PieceType, PlayerColor,
  type GameState, type Player, type Hero, type SkillTarget, type GameError, type Piece, type Position, type Move,
} from '../types/game.js';
import { createDefaultRuleContext } from '../types/rules.js';
import type { GameAction } from '../types/multiplayer.js';
import { ChessBoard } from './board.js';
import { ChessMoveValidator } from './moveValidator.js';
import { PieceSetup } from './pieceSetup.js';
import { createHeroCopy, getHeroById } from './heroes.js';
import { activate, afterMove, onRemoval, protectKing, relocate, returnPair, startSkills } from './skillEngine.js';
import { kingOf, sameTarget, skillTargets } from './skillTargets.js';

type Result = { success: boolean; newGameState?: GameState; error?: GameError };
const fail = (message: string, type = GameErrorType.INVALID_MOVE): Result => ({ success: false, error: { type, message } });
const validator = new ChessMoveValidator();
const unselectedHero = (): Hero => ({ id: '', name: '未选择', skills: [], awakened: false });

function rulesFor(player: Player) {
  const rules = createDefaultRuleContext();
  for (const skill of player.hero.skills) skill.applyRules?.(rules);
  return rules;
}

function draft(state: GameState): GameState {
  const board = state.board.clone();
  const players = state.players.map(player => {
    const live = new Map(board.getPiecesByColor(player.color).map(p => [p.id, p]));
    const pieces = player.pieces.map(piece => {
      const copy = live.get(piece.id);
      live.delete(piece.id);
      return copy ?? { ...piece, isAlive: false };
    });
    pieces.push(...live.values());
    const hero = { ...player.hero, skills: player.hero.skills.map(skill => ({ ...skill })) };
    return { ...player, pieces, hero };
  }) as [Player, Player];
  return { ...state, players, board, notice: undefined, markers: state.markers && { ...state.markers } };
}

function restriction(state: GameState, piece: Piece) {
  const turn = state.turnState;
  if (turn?.requiredPieceId && turn.requiredPieceId !== piece.id) return '必须移动指定的棋子';
  if (turn?.bannedPieceTypes?.includes(piece.type)) return '不能移动此类棋子';
  return undefined;
}

function threats(state: GameState, player: Player) {
  const king = kingOf(player);
  if (!king) return [];
  const enemy = state.players.find(p => p.color !== player.color)!;
  const rules = rulesFor(enemy);
  return enemy.pieces.filter(piece => {
    if (!piece.isAlive) return false;
    const from = piece.position;
    const to = king.position;
    if (piece.type === PieceType.KING && from.x === to.x && !state.board.isPathBlocked(from, to)) return true;
    return validator.validateMove({ from, to, piece, timestamp: 0 }, state, rules).isValid;
  });
}

export class GameManager {
  constructor(private roundId = 0) {}
  // Undo belongs to the room. Never include the chain of prior states in a network snapshot.
  private readonly previous = new WeakMap<GameState, GameState>();

  createNewGame(): GameState {
    const board = new ChessBoard();
    const pieces = PieceSetup.createStandardSetup();
    PieceSetup.setupBoard(board, pieces);
    const seat = (id: string, color: PlayerColor): Player => ({
      id, color, hero: unselectedHero(),
      pieces: PieceSetup.getPiecesByColor(pieces, color),
    });
    return {
      roundId: ++this.roundId, actionCount: 0,
      board, players: [seat('player1', PlayerColor.RED), seat('player2', PlayerColor.BLACK)],
      currentPlayer: PlayerColor.RED, gamePhase: GamePhase.HERO_SELECTION, moveHistory: [],
    };
  }

  getCurrentPlayer(state: GameState) {
    return state.players.find(p => p.color === state.currentPlayer)!;
  }

  getOpponentPlayer(state: GameState) {
    return state.players.find(p => p.color !== state.currentPlayer)!;
  }

  isPlayerInCheck(state: GameState, color: PlayerColor) {
    const player = state.players.find(p => p.color === color);
    return !!player && threats(state, player).length > 0;
  }

  private simulate(state: GameState, piece: Piece, to: Position, timestamp: number) {
    const next = draft(state);
    const player = next.players.find(p => p.color === piece.color)!;
    const moved = player.pieces.find(p => p.id === piece.id)!;
    const captured = next.board.getPiece(to);
    const move: Move = { piece, from: piece.position, to, timestamp };
    if (captured) {
      move.capturedPiece = { ...captured };
      relocate(next, captured);
    }
    relocate(next, moved, to);
    next.moveHistory = [...state.moveHistory, move];
    if (captured) onRemoval(next, [captured]);
    if (this.isPlayerInCheck(next, piece.color)) return null;
    afterMove(next, player, move);
    if (!next.turnState || !this.hasMoves(next)) {
      this.pass(next);
      if (this.isPlayerInCheck(next, piece.color)) return null;
    }
    return next;
  }

  private legalMoves(piece: Piece, state: GameState, firstOnly: boolean) {
    if (!piece.isAlive || restriction(state, piece)) return [];
    const player = state.players.find(p => p.color === piece.color)!;
    const candidates = validator.getValidMoves(piece, state, rulesFor(player));
    const legal = [];
    for (const to of candidates) {
      if (state.turnState?.noCapture && state.board.getPiece(to)) continue;
      if (this.simulate(state, piece, to, 0)) {
        legal.push(to);
        if (firstOnly) break;
      }
    }
    return legal;
  }

  getValidMoves(piece: Piece, state: GameState) {
    return this.legalMoves(piece, state, false);
  }

  private hasMoves(state: GameState) {
    return this.getCurrentPlayer(state).pieces.some(piece => this.legalMoves(piece, state, true).length > 0);
  }

  private pass(state: GameState) {
    const previous = this.getCurrentPlayer(state);
    previous.deployed = undefined;
    if (previous.firstCheck === 'ready') previous.firstCheck = 'passed';
    state.turnState = undefined;
    state.currentPlayer = this.getOpponentPlayer(state).color;
    const current = this.getCurrentPlayer(state);
    returnPair(state, current);
    if (current.hero.id === 'fankuai') protectKing(state, current, threats(state, current));
    state.inCheck = this.isPlayerInCheck(state, current.color);
    if (state.inCheck && current.hero.id === 'zhangliang' && !current.firstCheck) current.firstCheck = 'ready';
  }

  private record(state: GameState, next: GameState): Result {
    next.inCheck = this.isPlayerInCheck(next, next.currentPlayer);
    next.actionCount = (state.actionCount ?? 0) + 1;
    next.canUndo = true;
    this.previous.set(next, state);
    return { success: true, newGameState: next };
  }

  executeMove(state: GameState, move: Move): Result {
    if (state.gamePhase !== GamePhase.PLAYING) return fail('游戏未在进行中', GameErrorType.GAME_STATE_INVALID);
    const piece = state.board.getPiece(move.from);
    if (!piece || piece.id !== move.piece.id) return fail('起点没有指定棋子');
    if (piece.color !== state.currentPlayer) return fail('不是当前玩家的回合');
    const invalid = restriction(state, piece);
    if (invalid) return fail(invalid);
    if (state.turnState?.noCapture && state.board.getPiece(move.to)) return fail('成也追加的一步不能吃子');
    const valid = validator.validateMove({ ...move, piece }, state, rulesFor(this.getCurrentPlayer(state)));
    if (!valid.isValid) return fail(valid.reason || '非法移动');

    const next = this.simulate(state, piece, move.to, move.timestamp);
    if (!next) return fail('不能送将！(将帅不能正对或被将军)');
    const last = next.moveHistory[next.moveHistory.length - 1];
    last.isCheck = this.isPlayerInCheck(next, this.getOpponentPlayer(state).color);
    return this.record(state, next);
  }

  private finish(state: GameState) {
    const end = this.checkGameEnd(state);
    if (end.isGameOver) {
      state.gamePhase = GamePhase.GAME_OVER;
      state.winner = end.winner;
    }
    return end.reason;
  }

  playMove(state: GameState, from: Position, to: Position) {
    const piece = state.board.getPiece(from);
    if (!piece) return { success: false, error: '起点没有棋子' } as const;
    const { newGameState, error } = this.executeMove(state, { from, to, piece, timestamp: Date.now() });
    if (!newGameState) return { success: false, error: error?.message || '移动失败' } as const;
    return { success: true, state: newGameState, reason: this.finish(newGameState) } as const;
  }

  playAction(state: GameState, action: Extract<GameAction, { type: 'move' | 'skill' | 'skip' }>) {
    if (action.type === 'move') return this.playMove(state, action.from, action.to);
    const result = action.type === 'skip'
      ? this.skipExtraMove(state)
      : this.useSkill(state, this.getCurrentPlayer(state).id, action.skillId, action.target);
    if (!result.newGameState) return { success: false, error: result.error?.message || '操作失败' } as const;
    return { success: true, state: result.newGameState, reason: undefined } as const;
  }

  skipExtraMove(state: GameState): Result {
    if (state.gamePhase !== GamePhase.PLAYING || state.turnState?.phase !== 'extra_move') return fail('当前不能跳过');
    const next = draft(state);
    this.pass(next);
    if (this.isPlayerInCheck(next, state.currentPlayer)) return fail('不能送将');
    const result = this.record(state, next);
    this.finish(next);
    return result;
  }

  checkGameEnd(state: GameState): { isGameOver: boolean; winner?: PlayerColor; reason?: string } {
    if (!kingOf(state.players[0])) return { isGameOver: true, winner: PlayerColor.BLACK, reason: '红方将被吃掉' };
    if (!kingOf(state.players[1])) return { isGameOver: true, winner: PlayerColor.RED, reason: '黑方将被吃掉' };
    const current = this.getCurrentPlayer(state);
    if (!this.hasMoves(state) && !this.hasSkillEscape(state, current)) {
      const side = current.color === PlayerColor.RED ? '红方' : '黑方';
      const reason = this.isPlayerInCheck(state, current.color) ? '被将死' : '无子可动';
      return { isGameOver: true, winner: this.getOpponentPlayer(state).color, reason: side + reason };
    }
    if (state.moveHistory.length >= 200) return { isGameOver: true, reason: '达到移动次数上限，和棋' };
    return { isGameOver: false };
  }

  private hasSkillEscape(state: GameState, player: Player) {
    return player.hero.skills.some(skill => skillTargets(state, player, skill.id).some(target => {
      const next = this.trySkill(state, skill.id, target);
      return next && (next.currentPlayer !== player.color || this.hasMoves(next));
    }));
  }

  selectHero(state: GameState, playerId: string, hero: Hero | null): GameState {
    const next = draft(state);
    const player = next.players.find(p => p.id === playerId);
    if (player) player.hero = hero ?? unselectedHero();
    if (next.players.every(p => p.hero.id)) {
      next.gamePhase = GamePhase.PLAYING;
      startSkills(next);
      next.inCheck = this.isPlayerInCheck(next, next.currentPlayer);
      if (next.inCheck) next.notice = '将帅照面，请点兵或走棋遮挡';
    }
    return next;
  }

  undoLastMove(state: GameState): GameState | null {
    return this.previous.get(state) ?? null;
  }

  // Evaluate a candidate without recording history, including the consequences of ending a turn.
  private trySkill(state: GameState, id: string, target: SkillTarget) {
    const next = draft(state);
    const endsTurn = activate(next, this.getCurrentPlayer(next), id, target);
    // 决胜 locks in two king moves. The first move must resolve check.
    if (id === 'zhangliang_juesheng') return this.hasMoves(next) ? next : null;
    if (this.isPlayerInCheck(next, state.currentPlayer)) return null;
    if (endsTurn) this.pass(next);
    return endsTurn && this.isPlayerInCheck(next, state.currentPlayer) ? null : next;
  }

  getSkillTargets(state: GameState, id: string) {
    return skillTargets(state, this.getCurrentPlayer(state), id).filter(t => this.trySkill(state, id, t));
  }

  getAvailableSkills(state: GameState, playerId: string) {
    const player = this.getCurrentPlayer(state);
    if (player.id !== playerId) return [];
    return player.hero.skills.filter(({ id }) =>
      skillTargets(state, player, id).some(t => this.trySkill(state, id, t)));
  }

  useSkill(state: GameState, playerId: string, skillId: string, target: SkillTarget = {}): Result {
    const player = this.getCurrentPlayer(state);
    if (player.id !== playerId) return fail('不是当前玩家的回合');
    const choice = skillTargets(state, player, skillId).find(t => sameTarget(t, target));
    if (!choice) return fail('技能条件未满足或目标无效', GameErrorType.SKILL_NOT_AVAILABLE);
    const next = this.trySkill(state, skillId, choice);
    if (!next) return fail('不能送将，请选择其他目标');
    const result = this.record(state, next);
    this.finish(next);
    return result;
  }

  restartGame(players: Player[]): GameState {
    let state = this.resetToHeroSelection(players);
    for (const player of players) {
      const template = getHeroById(player.hero.id);
      state = this.selectHero(state, player.id, template ? createHeroCopy(template) : player.hero);
    }
    return state;
  }

  resetToHeroSelection(players: Player[]): GameState {
    const state = this.createNewGame();
    state.players.forEach((player, i) => {
      player.id = players[i].id;
      player.displayName = players[i].displayName;
      player.isConnected = players[i].isConnected;
    });
    return state;
  }
}
