import { expect, it } from 'vitest';
import fc from 'fast-check';
import { act, useTestServer } from '../helpers/socket-helpers';

const { pair } = useTestServer();

it('keeps both boards, move histories and turn order identical for random pawn openings', async () => {
  await fc.assert(fc.asyncProperty(fc.shuffledSubarray([0, 2, 4, 6, 8], { minLength: 1 }), async files => {
    const { red, black } = await pair();
    await act(red, black, { type: 'select', heroId: 'liubang' });
    await act(black, red, { type: 'select', heroId: 'xiangyu' });
    let moves = 0;
    for (const x of files) {
      for (const side of ['red', 'black']) {
        const [sender, peer, y, to] = side === 'red' ? [red, black, 6, 5] as const : [black, red, 3, 4] as const;
        const action = { type: 'move', from: { x, y }, to: { x, y: to } } as const;
        expect((await peer.emitWithAck('game:action', action)).success).toBe(false);
        const { gameState } = await act(sender, peer, action);
        expect(gameState.currentPlayer).toBe(side === 'red' ? 'black' : 'red');
        expect(gameState.moveHistory).toHaveLength(++moves);
        expect(gameState.board.grid[to][x]?.color).toBe(side);
      }
    }
    red.disconnect();
    black.disconnect();
  }), { numRuns: 12 });
});
