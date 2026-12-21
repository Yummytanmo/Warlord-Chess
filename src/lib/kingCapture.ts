import { GamePhase, PieceType, type GameState } from '../types/game.js';

type Outcome = Pick<GameState, 'gamePhase' | 'moveHistory' | 'winner' | 'canUndo' | 'mode' | 'endReason'>;

// A saved king (护主 / 刎别) never appears as a captured piece in the move log.
export function kingCapture(game: Outcome) {
  const move = game.moveHistory.at(-1);
  return game.gamePhase === GamePhase.GAME_OVER && move?.capturedPiece?.type === PieceType.KING &&
    game.winner === move.piece.color ? move.piece : undefined;
}

export function undoable(game: Outcome) {
  return !!game.canUndo && (game.gamePhase === GamePhase.PLAYING || !!kingCapture(game) ||
    (game.mode === 'classic' && !!game.endReason));
}
