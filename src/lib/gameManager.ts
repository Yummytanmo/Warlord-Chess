import {
  GamePhase, GameErrorType, PieceType, PlayerColor, type GameMode,
  type GameState, type Player, type Hero, type SkillTarget, type GameError, type Piece, type Position, type Move,
} from '../types/game.js';
import { createDefaultRuleContext } from '../types/rules.js';
import type { GameAction } from '../types/multiplayer.js';
import { ChessBoard } from './board.js';
import { classicEnd } from './classic.js';
import { ChessMoveValidator } from './moveValidator.js';
import { PieceSetup } from './pieceSetup.js';
import { createHeroCopy, getHeroById } from './heroes.js';
import { onCapture, protectKing, relocate, restore } from './pieceEffects.js';
import { activate, afterMove, endStage, returnPair, startSkills } from './skillEngine.js';
import { decisionSkills, kingOf, optionalChoice, sameTarget, skillTargets } from './skillTargets.js';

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
  return { ...state, players, board, decisions: state.decisions?.slice(), flowers: state.flowers?.slice(), notice: undefined, markers: state.markers && { ...state.markers } };
}

function restriction(state: GameState, piece: Piece) {
  if (state.decisions?.length) return '请先结算技能';
  if (state.restingPieceIds?.includes(piece.id)) return '花魂新子本回合不能行动';
  const turn = state.turnState;
  if (turn?.phase === 'end') return '请发动回合结束技能或结束回合';
  if (turn?.requiredPieceId && turn.requiredPieceId !== piece.id) return '必须移动指定的棋子';
  if (turn?.bannedPieceTypes?.includes(piece.type)) return '不能移动此类棋子';
  return undefined;
}

export class GameManager {
  constructor(private roundId = 0) {}
  // Undo belongs to the room. Never include the chain of prior states in a network snapshot.
  private readonly previous = new WeakMap<GameState, GameState>();

  createNewGame(mode: GameMode = 'warlord'): GameState {
    const board = new ChessBoard();
    const pieces = PieceSetup.createStandardSetup();
    PieceSetup.setupBoard(board, pieces);
    const seat = (id: string, color: PlayerColor): Player => ({
      id, color, hero: unselectedHero(),
      pieces: PieceSetup.getPiecesByColor(pieces, color),
    });
    return {
      mode, roundId: ++this.roundId, actionCount: 0,
      board, players: [seat('player1', PlayerColor.RED), seat('player2', PlayerColor.BLACK)],
      currentPlayer: PlayerColor.RED, gamePhase: mode === 'classic' ? GamePhase.PLAYING : GamePhase.HERO_SELECTION, moveHistory: [],
    };
  }

  getCurrentPlayer(state: GameState) {
    return state.players.find(p => p.color === state.currentPlayer)!;
  }

  getOpponentPlayer(state: GameState) {
    return state.players.find(p => p.color !== state.currentPlayer)!;
  }

  isPlayerInCheck(state: GameState, color: PlayerColor) {
    const pending = state.decisions?.[0];
    if (pending?.kind === 'sacrifice' && pending.attackerId && pending.color === color) return false;
    const player = state.players.find(p => p.color === color);
    const king = player && kingOf(player);
    return !!king && this.isPieceThreatened(state, king);
  }

  isPieceThreatened(state: GameState, target: Piece) {
    return !!this.findAttacker(state, target);
  }

  findAttacker(state: GameState, target: Piece) {
    if (state.mode === 'classic') return validator.classicAttacker(state, target);
    const enemy = state.players.find(p => p.color !== target.color)!;
    const rules = rulesFor(enemy);
    return enemy.pieces.find(piece => piece.isAlive && !state.restingPieceIds?.includes(piece.id) && validator.validateMove({
      from: piece.position, to: target.position, piece, timestamp: 0,
    }, state, rules).isValid);
  }

  private simulate(state: GameState, piece: Piece, to: Position, timestamp: number) {
    const next = draft(state);
    const player = next.players.find(p => p.color === piece.color)!;
    const moved = player.pieces.find(p => p.id === piece.id)!;
    const captured = next.board.getPiece(to);
    const move: Move = { piece, from: piece.position, to, timestamp };
    const prevented = captured?.type === PieceType.KING && protectKing(next, moved, captured);
    if (!prevented) {
      if (captured) {
        move.capturedPiece = { ...captured };
        relocate(next, captured);
      }
      relocate(next, moved, to);
      if (captured && state.mode !== 'classic') onCapture(next, captured);
    }
    next.moveHistory = [...state.moveHistory, move];
    if (state.mode === 'classic') {
      next.currentPlayer = this.getOpponentPlayer(state).color;
      next.turnNumber = (state.turnNumber ?? 0) + 1;
      return next;
    }
    afterMove(next, player, move);
    this.settle(next);
    return next;
  }

  getValidMoves(piece: Piece, state: GameState) {
    if (!piece.isAlive || restriction(state, piece)) return [];
    const player = state.players.find(p => p.color === piece.color)!;
    return validator.getValidMoves(piece, state, rulesFor(player))
      .filter(to => !state.turnState?.noCapture || !state.board.getPiece(to));
  }

  private hasMoves(state: GameState) {
    return this.getCurrentPlayer(state).pieces.some(piece => this.getValidMoves(piece, state).length > 0);
  }

  // A capture may require the opponent to choose a piece. Resume the interrupted
  // turn after all choices, including chained additions, have been resolved.
  private settle(state: GameState) {
    for (const p of state.board.getAllPieces()) if (p.awaitingHome) restore(state, p);
    const owner = state.turnOwner ?? state.currentPlayer;
    state.currentPlayer = owner;
    state.turnOwner = undefined;
    if (this.defeated(state)) {
      state.decisions = undefined;
      state.turnState = undefined;
      return;
    }
    while (state.decisions?.length) {
      const choice = state.decisions[0];
      state.currentPlayer = choice.color;
      if (skillTargets(state, this.getCurrentPlayer(state), decisionSkills[choice.kind]).length) {
        if (choice.color !== owner) state.turnOwner = owner;
        return;
      }
      state.decisions.shift();
    }
    state.decisions = undefined;
    state.currentPlayer = owner;
    if (!state.turnState) return;
    if (state.turnState.phase !== 'end') {
      if (this.hasMoves(state)) return;
      if (state.turnState.thenAct) {
        state.turnState = undefined;
        return;
      }
      state.turnState = endStage();
    }
    const player = this.getCurrentPlayer(state);
    if (!this.getAvailableSkills(state, player.id).length) this.pass(state);
  }

  private pass(state: GameState) {
    this.getCurrentPlayer(state).deployed = undefined;
    state.restingPieceIds = undefined;
    state.turnState = undefined;
    state.turnNumber = (state.turnNumber ?? 0) + 1;
    state.currentPlayer = this.getOpponentPlayer(state).color;
    const current = this.getCurrentPlayer(state);
    for (const flower of state.flowers ?? []) {
      if (flower.color === current.color && flower.matures === state.turnNumber - 1) {
        (state.decisions ??= []).push({ color: current.color, kind: 'bloom', flower });
      }
    }
    returnPair(state, current);
    if (state.decisions?.length) this.settle(state);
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
    if (state.turnState?.noCapture && state.board.getPiece(move.to)) return fail('移动只能走到空位，不能吃子');
    const valid = validator.validateMove({ ...move, piece }, state, rulesFor(this.getCurrentPlayer(state)));
    if (!valid.isValid) return fail(valid.reason || '非法移动');

    const next = this.simulate(state, piece, move.to, move.timestamp);
    const last = next.moveHistory[next.moveHistory.length - 1];
    last.isCheck = this.isPlayerInCheck(next, this.getOpponentPlayer(state).color);
    return this.record(state, next);
  }

  private finish(state: GameState) {
    const end = this.checkGameEnd(state);
    if (end.isGameOver) {
      state.gamePhase = GamePhase.GAME_OVER;
      state.winner = end.winner;
      state.endReason = end.reason;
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
    return { success: true, state: result.newGameState, reason: result.newGameState.endReason } as const;
  }

  skipExtraMove(state: GameState): Result {
    if (state.gamePhase !== GamePhase.PLAYING) return fail('当前不能跳过');
    const next = draft(state);
    const choice = next.decisions?.[0];
    if (choice) {
      if (!optionalChoice(choice)) return fail('请先完成指定选择');
      next.decisions!.shift();
      this.settle(next);
    } else if (next.turnState?.phase === 'end') this.pass(next);
    else if (next.turnState?.phase === 'extra_move') {
      next.turnState = next.turnState.thenAct ? undefined : endStage();
      this.settle(next);
    } else return fail('当前不能跳过');
    const result = this.record(state, next);
    this.finish(next);
    return result;
  }

  private defeated(state: GameState) {
    // 飞将触发刎别时，若虞姬用尽最后两兵，无兵判负优先，不受红黑顺序影响。
    const outOfPawns = state.players.find(p => p.hero.id === 'yuji' &&
      !p.pieces.some(piece => piece.type === PieceType.PAWN && piece.isAlive));
    const side = outOfPawns ?? state.players.find(p => !kingOf(p));
    if (!side) return;
    const label = side.color === PlayerColor.RED ? '红方' : '黑方';
    const winner = state.players.find(p => p !== side)!.color;
    return { isGameOver: true, winner, reason: label + (outOfPawns ? '虞姬无兵' : '将被吃掉') };
  }

  checkGameEnd(state: GameState): { isGameOver: boolean; winner?: PlayerColor; reason?: string } {
    const lost = this.defeated(state);
    if (lost) return lost;
    if (state.mode === 'classic') {
      return classicEnd(state, this.hasMoves(state), this.isPlayerInCheck(state, state.currentPlayer));
    }
    if (state.decisions?.length || state.turnState?.phase === 'end') return { isGameOver: false };
    const current = this.getCurrentPlayer(state);
    if (!this.hasMoves(state) && !this.getAvailableSkills(state, current.id).length) {
      const side = current.color === PlayerColor.RED ? '红方' : '黑方';
      return { isGameOver: true, winner: this.getOpponentPlayer(state).color, reason: side + '无子可动' };
    }
    if (state.moveHistory.length >= 200) return { isGameOver: true, reason: '达到移动次数上限，和棋' };
    return { isGameOver: false };
  }

  selectHero(state: GameState, playerId: string, hero: Hero | null): GameState {
    if (state.mode === 'classic') return state;
    const next = draft(state);
    const player = next.players.find(p => p.id === playerId);
    if (player) player.hero = hero ?? unselectedHero();
    if (next.players.every(p => p.hero.id)) {
      next.gamePhase = GamePhase.PLAYING;
      startSkills(next);
      next.inCheck = this.isPlayerInCheck(next, next.currentPlayer);
    }
    return next;
  }

  undoLastMove(state: GameState): GameState | null {
    return this.previous.get(state) ?? null;
  }

  getSkillTargets(state: GameState, id: string) {
    return skillTargets(state, this.getCurrentPlayer(state), id);
  }

  getAvailableSkills(state: GameState, playerId: string) {
    const player = this.getCurrentPlayer(state);
    if (player.id !== playerId) return [];
    return player.hero.skills.filter(({ id }) =>
      skillTargets(state, player, id).length > 0);
  }

  useSkill(state: GameState, playerId: string, skillId: string, target: SkillTarget = {}): Result {
    const player = this.getCurrentPlayer(state);
    if (player.id !== playerId) return fail('不是当前玩家的回合');
    // Older replays used an untargeted action for the captured piece's own home.
    const pending = state.decisions?.[0];
    if (pending?.kind === 'plant' && skillId === 'yuji_huahun' && sameTarget(target, {})) {
      target = { position: pending.flower.position };
    }
    const choice = skillTargets(state, player, skillId).find(t => sameTarget(t, target));
    if (!choice) return fail('技能条件未满足或目标无效', GameErrorType.SKILL_NOT_AVAILABLE);
    const next = draft(state);
    activate(next, this.getCurrentPlayer(next), skillId, choice);
    this.settle(next);
    const result = this.record(state, next);
    this.finish(next);
    return result;
  }

  restartGame(players: Player[], mode?: GameMode): GameState {
    let state = this.freshRound(players, mode);
    if (mode === 'classic') return state;
    for (const player of players) {
      const template = getHeroById(player.hero.id);
      state = this.selectHero(state, player.id, template ? createHeroCopy(template) : player.hero);
    }
    return state;
  }

  resetToHeroSelection(players: Player[]): GameState {
    return this.freshRound(players);
  }

  private freshRound(players: Player[], mode?: GameMode): GameState {
    const state = this.createNewGame(mode);
    state.players.forEach((player, i) => {
      player.id = players[i].id;
      player.displayName = players[i].displayName;
      player.isConnected = players[i].isConnected;
    });
    return state;
  }
}
