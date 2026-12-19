import { expect, it } from 'vitest';
import { GameManager } from '@/lib/gameManager';
import { moves, opening, point } from '@/components/game/tutorial/opening';

it('入门四步都能走，刚走的棋子不会立刻被对方吃掉', () => {
  const game = new GameManager();
  const frames = opening();
  expect(frames).toHaveLength(moves.length + 1);
  moves.forEach(([, to], index) => {
    const state = frames[index + 1];
    const piece = state.board.getPiece(point(to))!;
    expect(game.findAttacker(state, piece), to).toBeUndefined();
  });
});

it('红方双马护中兵，黑炮若打中兵，两匹马都能吃回', () => {
  const game = new GameManager();
  const afterCannon = game.playMove(opening()[3], point('E2'), point('E6'));
  if (!afterCannon.success) throw new Error('黑炮未能打中兵');
  for (const horse of ['D8', 'G7']) {
    expect(game.playMove(afterCannon.state, point(horse), point('E6')).success).toBe(true);
  }
});
