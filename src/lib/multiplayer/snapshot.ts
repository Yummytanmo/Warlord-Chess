import type { GameState, Player } from '../../types/game.js';
import type { GameSnapshot } from '../../types/multiplayer.js';
import { ChessBoard } from '../board.js';
import { createHeroCopy, getHeroById } from '../heroes.js';

// Rehydrate the same board and skill methods after a database or HTTP round trip.
export function restoreGame(snapshot: GameSnapshot): GameState {
  const board = new ChessBoard();
  board.grid = snapshot.board.grid;

  function restorePlayer(player: GameSnapshot['players'][number]): Player {
    const template = getHeroById(player.hero.id);
    if (!template) return { ...player, hero: { ...player.hero, skills: [] } };
    const hero = createHeroCopy(template);
    hero.awakened = player.hero.awakened;
    for (const skill of hero.skills) {
      skill.isUsed = player.hero.skills.find(s => s.id === skill.id)?.isUsed ?? false;
    }
    return { ...player, hero };
  }

  return { ...snapshot, board, players: [restorePlayer(snapshot.players[0]), restorePlayer(snapshot.players[1])] };
}
