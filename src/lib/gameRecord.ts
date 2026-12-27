import { z } from 'zod';
import { GamePhase, PieceType, PlayerColor, type GameState, type Move, type Piece, type Position } from '../types/game.js';
import type { BoardAction } from '../types/multiplayer.js';
import { chapters, settleChapter, storyPosition } from './story.js';
import { GameManager } from './gameManager.js';
import { repeatedCycle } from './classic.js';
import { createHeroCopy, getAllHeroes, getHeroById } from './heroes.js';
import { ChessMoveValidator } from './moveValidator.js';
import { boardActionSchema } from './multiplayer/protocol.js';
import { marksPerWave } from './pieceEffects.js';
import { pieceText } from './pieceText.js';
import { decisionSkills, homeOf, sameSquare } from './skillTargets.js';

const color = z.enum(PlayerColor);
const version = z.union([z.literal(1), z.literal(2)]).optional();
export const recordSchema = z.strictObject({
  mode: z.enum(['warlord', 'classic']),
  chapter: z.literal(chapters.map(c => c.id)).optional(),
  red: z.string(), black: z.string(),
  heroRulesVersion: version, wenbieCost: version,
  actions: z.array(boardActionSchema),
  end: z.strictObject({
    winner: color.optional(), timedOut: color.optional(), endReason: z.string().optional(),
  }).optional(),
});

export type GameRecord = z.infer<typeof recordSchema>;

export interface RecordEntry {
  index: number; // One-based action number, also the index of the resulting frame.
  turn: number;
  owner: PlayerColor;
  color: PlayerColor; // A passive choice can belong to the opponent mid-turn.
  type: BoardAction['type'];
  title: string;
  detail: string;
  moveNumber?: number;
  endReason?: string;
}

const side = (color: PlayerColor) => color === PlayerColor.RED ? '红' : '黑';
const point = ({ x, y }: Position) => 'ABCDEFGHI'[x] + y;
const name = (piece: Piece) => pieceText(piece.type, piece.color);
const label = (piece: Piece, position = piece.position) => side(piece.color) + name(piece) + ' ' + point(position);

function externalReason({ winner, timedOut }: NonNullable<GameRecord['end']>) {
  if (timedOut) return side(timedOut) + '方超时';
  if (!winner) return '协议和棋';
  return winner === PlayerColor.RED ? '黑方认输' : '红方认输';
}

export function makeRecord(state: GameState, actions: BoardAction[], chapter?: string): GameRecord {
  const { mode = 'warlord', players, heroRulesVersion, wenbieCost, winner, timedOut } = state;
  const record: GameRecord = {
    mode, red: players[0].hero.id, black: players[1].hero.id, heroRulesVersion, wenbieCost, actions: actions.slice(),
  };
  if (chapter) record.chapter = chapter;
  if (state.gamePhase === GamePhase.GAME_OVER) {
    record.end = { winner, timedOut, endReason: state.endReason ?? externalReason(state) };
  }
  return record;
}

// Only validate retired draw rules for a completed archive that claims one.
// An unfinished game with the same moves must remain playable.
function legacyClassicDraw(state: GameState) {
  if (state.board.getAllPieces().every(p => p.type === PieceType.KING ||
    p.type === PieceType.ADVISOR || p.type === PieceType.ELEPHANT)) return '双方无攻子';
  if (repeatedCycle(state.moveHistory)) return '连续三次循环';
  if (state.moveHistory.length >= 120 && !state.moveHistory.slice(-120).some(m => m.capturedPiece)) {
    return '连续 60 回合未吃子';
  }
  return undefined;
}

// No stored board is trusted. Using the caller's manager recreates its undo chain as well.
export function replayRecord(input: unknown, game = new GameManager()) {
  const parsed = recordSchema.safeParse(input);
  if (!parsed.success) return null;
  const { mode, red, black, heroRulesVersion, wenbieCost, actions, end } = parsed.data;
  const chapter = chapters.find(c => c.id === parsed.data.chapter);
  if (chapter && (mode !== 'warlord' || chapter.heroId !== red || chapter.boss !== black)) return null;
  let state = chapter ? storyPosition(game, chapter) : game.createNewGame(mode);
  if (mode === 'classic') {
    if (red || black || heroRulesVersion || wenbieCost) return null;
  } else {
    if (!chapter) for (const player of state.players) {
      const hero = getHeroById(player.color === PlayerColor.RED ? red : black);
      if (!hero) return null;
      state = game.selectHero(state, player.id, createHeroCopy(hero));
    }
    if (heroRulesVersion) state.heroRulesVersion = heroRulesVersion;
    if (wenbieCost) {
      if (!state.wenbieCost) return null;
      state.wenbieCost = wenbieCost;
    }
  }

  const frames = [state];
  const entries: RecordEntry[] = [];
  const legacyDraw = mode === 'classic' && end?.endReason && !end.winner && !end.timedOut &&
    end.endReason !== '协议和棋';
  for (const action of actions) {
    const result = game.playAction(state, action);
    if (!result.success) return null;
    if (chapter) settleChapter(chapter, result.state);
    if (legacyDraw && result.state.gamePhase === GamePhase.PLAYING) {
      const reason = legacyClassicDraw(result.state);
      if (reason) {
        result.state.gamePhase = GamePhase.GAME_OVER;
        result.state.endReason = reason;
      }
    }
    entries.push(describeAction(state, action, result.state));
    state = result.state;
    frames.push(state);
  }

  if (end) {
    if (state.gamePhase === GamePhase.GAME_OVER) {
      if (end.winner !== state.winner || end.timedOut ||
          (end.endReason !== undefined && end.endReason !== state.endReason)) return null;
    } else {
      // A resignation, agreed draw or timeout can happen before the first move.
      if (end.timedOut && (end.timedOut !== state.currentPlayer || !end.winner || end.winner === end.timedOut)) return null;
      const reason = externalReason(end);
      if (end.endReason !== undefined && end.endReason !== reason) return null;
      state.gamePhase = GamePhase.GAME_OVER;
      state.winner = end.winner;
      state.timedOut = end.timedOut;
      state.canUndo = false;
      state.notice = undefined;
      state.endReason = reason;
      if (entries.length) entries[entries.length - 1].endReason = reason;
    }
  }
  return { frames, entries };
}

export function formatMove({ piece, from, to }: Move) {
  const red = piece.color === PlayerColor.RED;
  const number = (n: number) => red ? '一二三四五六七八九'[n - 1] : String(n);
  const file = (x: number) => number(red ? 9 - x : x + 1);
  const start = name(piece) + file(from.x);
  if (from.y === to.y) return start + '平' + file(to.x);
  const direction = (from.y > to.y) === red ? '进' : '退';
  return start + direction + (from.x === to.x ? number(Math.abs(from.y - to.y)) : file(to.x));
}

const skillNames = new Map(getAllHeroes().flatMap(h => h.skills.map(s => [s.id, s.name] as const)));
const standard = new ChessMoveValidator();

function moveDetails(before: GameState, move: Move, details: string[]) {
  const { piece, from, to, capturedPiece } = move;
  details.push(point(from) + '→' + point(to));
  if (capturedPiece) details.push('吃' + name(capturedPiece));
  if (move.isCheck) details.push('将军');
  if (before.mode === 'classic' || !Array.isArray(before.board.grid)) return;
  const source = before.turnState?.sourceSkillId;
  if (source) details.push(skillNames.get(source)!);
  if (piece.type === PieceType.KING && before.board.getPiece(to)?.type === PieceType.KING) details.push('飞将');
  // Record a permanent movement exception only when the ordinary move would be illegal.
  if (!standard.validateMove(move, before).isValid) {
    const hero = before.players.find(p => p.color === piece.color)?.hero.id;
    if (hero === 'xiangyu') details.push(piece.type === PieceType.HORSE ? '霸王' : '背水');
    if (hero === 'liubang') details.push(piece.type === PieceType.KING ? '更衣' : '鸿门');
  }
}

function actionTitle(before: GameState, action: BoardAction, move: Move | undefined, details: string[]) {
  if (action.type === 'move') {
    if (!move) return '走子';
    moveDetails(before, move, details);
    return formatMove(move);
  }
  const choice = before.decisions?.[0];
  if (action.type === 'skip') {
    if (choice?.kind === 'bloom') details.push(point(choice.flower.position) + ' 花开');
    if (choice?.kind === 'plant') details.push('放弃种花');
    const id = choice ? decisionSkills[choice.kind] : before.turnState?.sourceSkillId;
    return id ? '跳过' + skillNames.get(id) : '结束回合';
  }
  // These skills bind pieces for a later turn. Other targets are visible in the board changes.
  if (action.skillId === 'xiaohe_yuexia' || action.skillId === 'xiaohe_chengye') {
    const targets = before.players.flatMap(p => p.pieces).filter(p => action.target?.pieceIds?.includes(p.id))
      .map(p => p.isAlive ? label(p) : '阵亡' + label(p, homeOf(p)));
    details.push((choice ? '选定' : '待归位') + targets.join('、'));
  }
  if (choice?.kind === 'copy') details.push('复制');
  if (choice?.kind === 'bloom') details.push('花开');
  return skillNames.get(action.skillId) ?? '技能';
}

// Compare actual results instead of predicting the effects of a skill. One action may
// change both armies, e.g. 亲征 followed by a five-marker sweep or a delayed 月下.
function boardChanges(before: GameState, after: GameState, move: Move | undefined, details: string[]) {
  const previous = new Map(before.players.flatMap(p => p.pieces).map(p => [p.id, p]));
  const removed: string[] = [];
  for (const player of after.players) {
    for (const piece of player.pieces) {
      const old = previous.get(piece.id);
      if (!piece.isAlive) {
        // A soldier or rook can land on a swept rank and disappear in the same action.
        if (old?.isAlive && old.id !== move?.capturedPiece?.id) removed.push(label(piece));
      } else if (!old?.isAlive) {
        const rest = after.restingPieceIds?.includes(piece.id) ? '（休）' : '';
        const home = old && homeOf(old);
        const origin = home && !sameSquare(home, piece.position) ? '（原位 ' + point(home) + '）' : '';
        details.push((old ? '复活' : '添') + label(piece) + origin + rest);
      } else if (!sameSquare(old.position, piece.position) &&
          !(piece.id === move?.piece.id && sameSquare(move.to, piece.position))) {
        details.push(label(old) + '→' + point(piece.position));
      }
    }
    const a = before.markers?.[player.color], b = after.markers?.[player.color];
    if (a !== undefined && b !== undefined && a !== b) {
      const wave = a - b > 1;
      const value = wave ? a + '→' + marksPerWave + '→' + b : a + '→' + b;
      details.push(side(player.color) + '方' + (wave || b > a ? '益善' : '') + '兵符 ' + value);
      if (wave) details.push('点兵清线');
    }
  }
  if (removed.length) details.push('移除' + removed.join('、'));
  for (const flower of after.flowers ?? []) {
    if (!before.flowers?.some(f => sameSquare(f.position, flower.position))) {
      details.push(point(flower.position) + ' 种' + pieceText(flower.type, flower.color) + '花');
    }
  }
  const choice = before.decisions?.[0];
  for (const flower of before.flowers ?? []) {
    if (choice?.kind === 'bloom' && sameSquare(choice.flower.position, flower.position)) continue;
    if (!after.flowers?.some(f => sameSquare(f.position, flower.position))) details.push('踩花 ' + point(flower.position));
  }
}

export function describeAction(before: GameState, action: BoardAction, after: GameState): RecordEntry {
  const details: string[] = [];
  const move = action.type === 'move' ? after.moveHistory.at(-1) : undefined;
  const title = actionTitle(before, action, move, details);
  if (after.mode !== 'classic') {
    boardChanges(before, after, move, details);
    const next = after.turnState?.sourceSkillId;
    if (next && next !== before.turnState?.sourceSkillId) {
      details.push(skillNames.get(next) + (after.turnState?.phase === 'force_move' ? '须走将帅' : '可再走一步'));
    }
    const choice = after.decisions?.[0];
    if (choice) {
      const skill = skillNames.get(decisionSkills[choice.kind]);
      details.push('待' + side(choice.color) + '方' + skill + (choice.kind === 'deploy' ? ' ×' + choice.left : ''));
    }
    if (after.notice && /^(护主|刎别|月下|亲征) · /.test(after.notice)) details.push(after.notice);
    if (!move && after.inCheck && after.currentPlayer !== before.currentPlayer) details.push('将军');
    if (!details.length && action.type === 'skip' && after.gamePhase === GamePhase.PLAYING) {
      const nextSide = side(after.currentPlayer) + '方';
      details.push(after.turnNumber === before.turnNumber ? nextSide + '继续本回合' : '转入' + nextSide + '回合');
    }
  }
  return {
    index: after.actionCount ?? (before.actionCount ?? 0) + 1,
    turn: (before.turnNumber ?? 0) + 1, owner: before.turnOwner ?? before.currentPlayer, color: before.currentPlayer,
    type: action.type, title, detail: details.join(' · '),
    moveNumber: move ? after.moveHistory.length : undefined, endReason: after.endReason,
  };
}
