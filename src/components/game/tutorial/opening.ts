import { GameManager } from '@/lib/gameManager';
import { createHeroCopy, getHeroById } from '@/lib/heroes';

export const files = 'ABCDEFGHI';
export const point = (key: string) => ({ x: files.indexOf(key[0]), y: Number(key[1]) });
export const moves = [['B9', 'D8'], ['H2', 'E2'], ['H9', 'G7'], ['B0', 'C2']];

// Play in a separate game so a lesson never changes a live position or its results.
export function opening() {
  const game = new GameManager();
  let state = game.createNewGame();
  state = game.selectHero(state, 'player1', createHeroCopy(getHeroById('xiangyu')!));
  state = game.selectHero(state, 'player2', createHeroCopy(getHeroById('liubang')!));
  const frames = [state];
  for (const [from, to] of moves) {
    const result = game.playMove(state, point(from), point(to));
    if (!result.success) return [];
    state = result.state;
    frames.push(state);
  }
  return frames;
}
