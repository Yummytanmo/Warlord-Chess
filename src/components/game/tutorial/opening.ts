import { GameManager } from '@/lib/gameManager';
import { createHeroCopy, getHeroById } from '@/lib/heroes';
import type { AiSettings } from '@/lib/ai/settings';
import { PlayerColor } from '@/types/game';

export const practiceMatch: AiSettings = {
  heroId: 'xiangyu', boss: 'liubang', color: PlayerColor.RED, difficulty: 'novice',
};
export const files = 'ABCDEFGHI';
export const point = (key: string) => ({ x: files.indexOf(key[0]), y: Number(key[1]) });
export const moves = [['B9', 'D8'], ['H2', 'E2'], ['H9', 'G7'], ['B0', 'C2']];
const setup = [['B7', 'E7'], ['A3', 'A4'], ['E6', 'E5'], ['E3', 'E4']];
export const classicMoves = [['E5', 'E4'], ['D0', 'E1']];

// Play in a separate game so a lesson never changes a live position or its results.
export function opening(classic = false) {
  const game = new GameManager();
  let state = game.createNewGame(classic ? 'classic' : 'warlord');
  if (!classic) {
    state = game.selectHero(state, 'player1', createHeroCopy(getHeroById(practiceMatch.heroId)!));
    state = game.selectHero(state, 'player2', createHeroCopy(getHeroById(practiceMatch.boss)!));
  }
  const frames = [state];
  for (const [from, to] of classic ? [...setup, ...classicMoves] : moves) {
    const result = game.playMove(state, point(from), point(to));
    if (!result.success) return [];
    state = result.state;
    frames.push(state);
  }
  return classic ? frames.slice(setup.length) : frames;
}
