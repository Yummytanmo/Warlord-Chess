import { PieceType as P, type GameState, type Piece, type Position, type SkillTarget } from '../../types/game';
import type { GameManager } from '../gameManager';
import { kingOf } from '../skillTargets';

export const value: Record<P, number> = {
  king: 10000, chariot: 900, cannon: 450, horse: 410, elephant: 200, advisor: 200, pawn: 100,
};
export const distance = (a: Position, b: Position) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const aligned = (a: Position, b: Position) => a.x === b.x || a.y === b.y;

// Score targets before limiting breadth. In particular, a late 赐爵 can have
// thousands of targets, and their original order depends on the roster.
export function skillOptions(game: GameManager, state: GameState, id: string, targets: SkillTarget[], width: number) {
  // Swapping the two sacrificed pawns leads to the same position.
  if (id === 'yuji_wenbie' && state.wenbieCost !== 1) targets = targets.filter(t => t.pieceIds![0] < t.pieceIds![1]);
  if (targets.length <= 1) return targets;
  const us = game.getCurrentPlayer(state);
  const them = game.getOpponentPlayer(state);
  const own = kingOf(us)!.position;
  const enemy = kingOf(them)!.position;
  const pieces = new Map([...us.pieces, ...them.pieces].map(p => [p.id, p]));
  const danger = new Map<Piece, number>();
  const exposure = (p: Piece) => {
    if (!danger.has(p)) danger.set(p, game.isPieceThreatened(state, p) ? value[p.type] : 0);
    return danger.get(p)!;
  };
  const pressure = (p: Piece, at: Position, king: Position) => {
    const line = aligned(at, king);
    const far = distance(at, king);
    const attack = p.type === P.CHARIOT ? line && !state.board.isPathBlocked(at, king)
      : p.type === P.CANNON ? line && state.board.isPathBlocked(at, king)
      : p.type === P.HORSE ? far === 3 && !line : far === 1;
    return (attack ? 600 : line ? 45 : 0) + (15 - far) * 4;
  };
  // A double removal can open a rook line, clear a horse leg, or leave
  // exactly one cannon screen. Probe on a private board before pruning.
  const probe = id === 'fankuai_wujian' ? { ...state, board: state.board.clone() } : undefined;
  function rank({ pieceIds: ids = [], position: at }: SkillTarget) {
    const a = pieces.get(ids[0])!;
    const b = pieces.get(ids[1])!;
    if (probe) {
      const left = probe.board.getPiece(a.position);
      const right = probe.board.getPiece(b.position);
      probe.board.setPiece(a.position, null);
      probe.board.setPiece(b.position, null);
      const check = game.isPlayerInCheck(probe, them.color);
      const evades = state.inCheck && !game.isPlayerInCheck(probe, us.color);
      probe.board.setPiece(a.position, left);
      probe.board.setPiece(b.position, right);
      return (check ? 4000 : 0) + (evades ? 2000 : 0) + pressure(b, b.position, own) - pressure(a, a.position, enemy) + exposure(a) - exposure(b) * .2
        + (them.hero.id === 'yuji' && b.type === P.PAWN ? 200 : 0);
    }
    if (id === 'hanxin_yongbing') {
      return pressure(b, a.position, enemy) - pressure(b, b.position, enemy) + exposure(b) + value[b.type] * .03;
    }
    if (id === 'xiaohe_yuexia') return value[b.type] + exposure(a);
    if (id === 'yuji_wenbie') return exposure(a) + (b ? exposure(b) : 0);
    if (!at) return 0;
    const shield = aligned(own, at) ? (state.inCheck ? 400 : 16) : 0;
    if (id === 'fankuai_cijue') {
      return shield + (a.color === us.color ? value[a.type] + pressure(a, at, enemy) : -value[a.type] - pressure(a, at, own));
    }
    const center = 4 - Math.abs(4 - at.x);
    const forward = state.board.hasRiverCrossed(at, us.color);
    // Forward wave, screened cannon, blocked horse leg, or a screen for our own king.
    const battery = us.pieces.some(p => p.isAlive && p.type === P.CANNON && aligned(p.position, at) && aligned(at, enemy)
      && aligned(p.position, enemy) && distance(p.position, enemy) === distance(p.position, at) + distance(at, enemy)
      && !state.board.isPathBlocked(p.position, enemy));
    const block = them.pieces.some(p => p.isAlive && p.type === P.HORSE && distance(p.position, at) === 1);
    return shield + center * 3 + (battery ? 180 : 0) + (block ? 20 : 0)
      + (forward ? 38 : 0) + (15 - distance(at, enemy)) * 3;
  }

  const sorted = targets.map(target => ({ target, score: rank(target) })).sort((a, b) => b.score - a.score);
  const cap = state.decisions?.length ? width : Math.min(width, state.inCheck ? 8 : 3);
  if (id === 'fankuai_cijue') {
    // Keep different piece types and both sides in the shortlist.
    const types = new Set<string>();
    const diverse = sorted.filter(({ target }) => {
      const p = pieces.get(target.pieceIds![0])!;
      const key = p.color + p.type;
      if (types.has(key)) return false;
      types.add(key);
      return true;
    });
    return [...new Set([...sorted.slice(0, 2), ...diverse, ...sorted])].slice(0, Math.min(cap, 36)).map(t => t.target);
  }
  return sorted.slice(0, cap).map(t => t.target);
}
