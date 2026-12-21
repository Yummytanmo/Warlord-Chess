import { GamePhase, PlayerColor, type GameState, type Player } from '@/types/game';

// Only the sound and graphic use these motifs. Classic players have no hero or skills.
export function checkTheme(attacker: Player) {
  return attacker.hero.id || (attacker.color === PlayerColor.RED ? 'xiangyu' : 'liubang');
}

// During a combo the checking player can still be on move. Prefer the move's
// check flag, then use the side in check for skills that do not move a piece.
export function checkAttacker(before: GameState, game: GameState) {
  if (before.gamePhase !== GamePhase.PLAYING ||
      game.roundId !== before.roundId || (game.actionCount ?? 0) <= (before.actionCount ?? 0)) return;

  const last = game.moveHistory.at(-1);
  const moved = game.moveHistory.length > before.moveHistory.length;
  // In classic games the final check wins immediately, with both kings still on the board.
  if (game.gamePhase !== GamePhase.PLAYING &&
      !(game.mode === 'classic' && moved && last?.isCheck && game.winner === last.piece.color)) return;
  if (moved && last?.isCheck) return game.players.find(p => p.color === last.piece.color);
  if (!game.inCheck || (moved && last?.isCheck === false)) return;
  if (!moved) {
    if (before.inCheck && before.currentPlayer === game.currentPlayer) return;
    // Passing after a checking extra move must not announce the same attack twice.
    if (last?.isCheck && last.piece.color !== game.currentPlayer) return;
  }
  return game.players.find(p => p.color !== game.currentPlayer);
}
