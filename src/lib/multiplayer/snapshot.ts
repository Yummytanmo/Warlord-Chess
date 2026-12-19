import { GamePhase, type GameState, type Player } from '../../types/game.js';
import type { GameSnapshot } from '../../types/multiplayer.js';
import { ChessBoard } from '../board.js';
import { createHeroCopy, getHeroById } from '../heroes.js';

// Rehydrate the same board and skill methods after a database or HTTP round trip.
export function restoreGame(snapshot: GameSnapshot): GameState {
  const board = new ChessBoard();
  board.grid = snapshot.board.grid;
  // Before the two-pawn rule, ongoing rounds did not store a cost.
  const wenbieCost = snapshot.wenbieCost ?? (snapshot.gamePhase === GamePhase.PLAYING &&
    snapshot.players.some(p => p.hero.id === 'yuji') ? 1 : undefined);

  function restorePlayer(player: GameSnapshot['players'][number]): Player {
    const template = getHeroById(player.hero.id);
    if (!template) return { ...player, hero: { ...player.hero, skills: [] } };
    const hero = createHeroCopy(template);
    hero.awakened = player.hero.awakened;
    for (const skill of hero.skills) {
      skill.isUsed = player.hero.skills.find(s => s.id === skill.id)?.isUsed ?? false;
      if (skill.id === 'yuji_wenbie' && wenbieCost === 1) {
        skill.description = '本局沿用旧规则。将帅被吃时，移除一枚己方兵和进攻棋子，复原将帅。无兵立即落败。';
      }
    }
    return { ...player, hero };
  }

  return { ...snapshot, wenbieCost, board, players: [restorePlayer(snapshot.players[0]), restorePlayer(snapshot.players[1])] };
}
