import { PieceType as P, type GameState, type Piece, type Position, type SkillTarget } from '../../types/game';
import type { GameManager } from '../gameManager';
import { kingOf } from '../skillTargets';
import { canSurviveCapture, distance, lastPawns, value } from './tactics';

const aligned = (a: Position, b: Position) => a.x === b.x || a.y === b.y;

// Score targets before limiting breadth. In particular, a late 赐爵 can have
// thousands of targets, and their original order depends on the roster.
export function skillOptions(game: GameManager, state: GameState, id: string, targets: SkillTarget[], width: number) {
  // Swapping the two sacrificed pawns leads to the same position.
  if (id === 'yuji_wenbie' && state.wenbieCost !== 1) targets = targets.filter(t => t.pieceIds![0] < t.pieceIds![1]);
  if (targets.length <= 1) return targets;
  const us = game.getCurrentPlayer(state);
  const choice = state.decisions?.[0]?.kind;
  const copy = choice === 'copy';
  const choosingPieces = choice === 'sacrifice' || choice === 'discard' || copy;
  if (choosingPieces && targets.length <= width) return targets;
  if (choice === 'bloom' && width === 1) {
    const preferred = lastPawns(us).length ? 'pawn' : 'original';
    return [targets.find(t => t.option === preferred) ?? targets[0]];
  }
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
  const critical = probe ? lastPawns(them) : [];
  const guarded = probe && canSurviveCapture(state, them);
  function rank(target: SkillTarget) {
    const { pieceIds: ids = [], position: at } = target;
    const a = pieces.get(ids[0])!;
    const b = pieces.get(ids[1])!;
    if (probe) {
      const left = probe.board.getPiece(a.position);
      const right = probe.board.getPiece(b.position);
      probe.board.setPiece(a.position, null);
      probe.board.setPiece(b.position, null);
      const check = game.isPlayerInCheck(probe, them.color);
      const exposed = game.isPlayerInCheck(probe, us.color);
      const win = (check && !guarded) || critical.some(p => game.isPieceThreatened(probe, p));
      probe.board.setPiece(a.position, left);
      probe.board.setPiece(b.position, right);
      // Before moving we can exploit an opened file immediately. At the end
      // of a turn the opponent gets the first capture on an open file.
      const attack = win ? (state.turnState?.phase === 'end' ? 1500 : 6000) : check ? 300 : 0;
      return attack - (exposed ? 3000 : 0) + pressure(b, b.position, own) - pressure(a, a.position, enemy)
        + exposure(a) - exposure(b) * .2;
    }
    if (id === 'hanxin_yongbing') {
      return pressure(b, a.position, enemy) - pressure(b, b.position, enemy) + exposure(b) + value[b.type] * .03;
    }
    if (id === 'xiaohe_yuexia') return value[b.type] + exposure(a);
    if (choosingPieces) {
      // Test the actual board after the attack disappears / a new screen
      // appears. A resting copy cannot move to safety on this turn.
      const result = game.playAction(state, { type: 'skill', skillId: id, target });
      if (!result.success) return -Infinity;
      const next = result.state;
      const side = next.players.find(p => p.color === us.color)!;
      const risk = side.pieces.reduce((total, p) => {
        if (!p.isAlive || !(copy ? next.restingPieceIds?.includes(p.id) : p.type === a.type)) return total;
        return total + (game.isPieceThreatened(next, p) ? value[p.type] : 0);
      }, 0);
      return (game.isPlayerInCheck(next, us.color) ? -2000 : 0) - risk + (at ? 4 - Math.abs(at.x - 4) : 0);
    }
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
    const block = them.hero.id !== 'xiangyu' && them.pieces.some(p => p.isAlive && p.type === P.HORSE && distance(p.position, at) === 1);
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
