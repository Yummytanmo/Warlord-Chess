import { PieceType as P, type Flower, type GameState, type Player, type Position } from '../../types/game';
import { defaultWenbieCost, livePawns, sameSquare } from '../skillTargets';

export const value: Record<P, number> = {
  king: 10000, chariot: 900, cannon: 450, horse: 410, elephant: 200, advisor: 200, pawn: 100,
};
export const distance = (a: Position, b: Position) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function lastPawns(player: Player) {
  if (player.hero.id !== 'yuji') return [];
  const pawns = livePawns(player);
  // With two left, 忠贞 forces the other pawn off the board after a capture.
  return pawns.length <= 2 ? pawns : [];
}

export function canSurviveCapture(state: GameState, player: Player, pawns?: number) {
  if (player.hero.id === 'yuji') return (pawns ?? livePawns(player).length) > (state.wenbieCost ?? defaultWenbieCost);
  return player.hero.skills.some(s => s.id === 'fankuai_huzhu' && !s.isUsed);
}

// The board can still display a flower after its one conversion window.
export function canBloom(state: GameState, flower: Flower) {
  return flower.matures >= (state.turnNumber ?? 0) || !!state.decisions?.some(d =>
    d.kind === 'bloom' && d.color === flower.color && sameSquare(d.flower.position, flower.position));
}
