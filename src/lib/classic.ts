import { PieceType, PlayerColor, type GameState, type Move } from '../types/game.js';

export const quietLimit = 120; // 60 full rounds, counted in individual moves.

export function quietMoves(history: Move[]) {
  let count = 0;
  for (let i = history.length - 1; i >= 0 && !history[i].capturedPiece; i--) count++;
  return count;
}

function sameMove(a: Move, b: Move) {
  return a.piece.type === b.piece.type && a.piece.color === b.piece.color &&
    a.from.x === b.from.x && a.from.y === b.from.y && a.to.x === b.to.x && a.to.y === b.to.y;
}

// A capture cannot be part of a cycle. Compare consecutive complete cycles,
// ignoring timestamps and the identities of interchangeable pieces.
function repeatedCycle(history: Move[], quiet: number) {
  for (let period = 4; period * 3 <= quiet; period += 2) {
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
  if (state.board.getAllPieces().every(p => p.type === PieceType.KING ||
    p.type === PieceType.ADVISOR || p.type === PieceType.ELEPHANT)) {
    return { isGameOver: true, reason: '双方无攻子' };
  }
  const quiet = quietMoves(state.moveHistory);
  const cycle = repeatedCycle(state.moveHistory, quiet);
  if (cycle) {
    const checks = (color: PlayerColor) => cycle.every(m => m.piece.color !== color || m.isCheck);
    const redChecks = checks(PlayerColor.RED);
    if (redChecks !== checks(PlayerColor.BLACK)) return {
      isGameOver: true, winner: redChecks ? PlayerColor.BLACK : PlayerColor.RED,
      reason: redChecks ? '红方长将' : '黑方长将',
    };
    return { isGameOver: true, reason: '连续三次循环' };
  }
  if (quiet >= quietLimit) return { isGameOver: true, reason: '连续 60 回合未吃子' };
  return { isGameOver: false };
}
