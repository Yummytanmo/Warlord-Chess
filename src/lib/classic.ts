import { PlayerColor, type GameState, type Move } from '../types/game.js';

function sameMove(a: Move, b: Move) {
  return !a.capturedPiece && !b.capturedPiece &&
    a.piece.type === b.piece.type && a.piece.color === b.piece.color &&
    a.from.x === b.from.x && a.from.y === b.from.y && a.to.x === b.to.x && a.to.y === b.to.y;
}

// A capture cannot be part of a cycle. Compare consecutive complete cycles,
// ignoring timestamps and the identities of interchangeable pieces.
export function repeatedCycle(history: Move[]) {
  for (let period = 4; period * 3 <= history.length; period += 2) {
    const start = history.length - period * 3;
    let i = start + period;
    while (i < history.length && sameMove(history[i], history[i - period])) i++;
    if (i === history.length) return history.slice(start);
  }
  return undefined;
}

export function classicEnd(state: GameState, canMove: boolean, inCheck: boolean) {
  const red = state.currentPlayer === PlayerColor.RED;
  if (!canMove) return {
    isGameOver: true, winner: red ? PlayerColor.BLACK : PlayerColor.RED,
    reason: (red ? '红方' : '黑方') + (inCheck ? '被将死' : '被困毙'),
  };
  // A perpetual check must include a check in the last pair of moves,
  // even when the last move was the defender's reply.
  const history = state.moveHistory;
  if (!history.at(-1)?.isCheck && !history.at(-2)?.isCheck) return { isGameOver: false };
  const cycle = repeatedCycle(history);
  if (cycle) {
    const checks = (color: PlayerColor) => cycle.every(m => m.piece.color !== color || m.isCheck);
    const redChecks = checks(PlayerColor.RED);
    if (redChecks !== checks(PlayerColor.BLACK)) return {
      isGameOver: true, winner: redChecks ? PlayerColor.BLACK : PlayerColor.RED,
      reason: redChecks ? '红方长将' : '黑方长将',
    };
  }
  return { isGameOver: false };
}
