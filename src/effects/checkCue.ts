import { GamePhase, type GameState } from '@/types/game';

// During a combo the checking player can still be on move. Prefer the move's
// check flag, then use the side in check for skills that do not move a piece.
export function checkAttacker(before: GameState, game: GameState) {
  if (before.gamePhase !== GamePhase.PLAYING || game.gamePhase !== GamePhase.PLAYING ||
      game.roundId !== before.roundId || (game.actionCount ?? 0) <= (before.actionCount ?? 0)) return;

  const last = game.moveHistory.at(-1);
  const moved = game.moveHistory.length > before.moveHistory.length;
  if (moved && last?.isCheck) return game.players.find(p => p.color === last.piece.color);
  if (!game.inCheck || (moved && last?.isCheck === false)) return;
  if (!moved) {
    if (before.inCheck && before.currentPlayer === game.currentPlayer) return;
    // Passing after a checking extra move must not announce the same attack twice.
    if (last?.isCheck && last.piece.color !== game.currentPlayer) return;
  }
  return game.players.find(p => p.color !== game.currentPlayer);
}
