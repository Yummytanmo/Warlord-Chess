import { describe, expect, it } from 'vitest';
import { act, joined, nextUpdate, useTestServer } from '../helpers/socket-helpers';
import { GamePhase, PlayerColor } from '@/types/game';
import { restoreGame } from '@/lib/multiplayer/snapshot';

const advance = { type: 'move', from: { x: 0, y: 6 }, to: { x: 0, y: 5 } } as const;

describe('Authoritative multiplayer game', () => {
  const { pair, connect } = useTestServer();

  async function start(heroId = 'zhangliang') {
    const match = await pair();
    const { red, black } = match;
    await act(red, black, { type: 'select', heroId });
    const room = await act(black, red, { type: 'select', heroId: 'xiangyu' });
    expect(room.gameState.gamePhase).toBe(GamePhase.PLAYING);
    expect(room.gameState.currentPlayer).toBe(PlayerColor.RED);
    return match;
  }

  it('keeps both simultaneous hero selections, including mirror matches', async () => {
    const { red, black } = await pair();
    const actions = [red, black].map(async client => {
      const updates = new Promise<void>(resolve => {
        client.on('room:update', ({ gameState }) => {
          if (gameState.gamePhase === GamePhase.PLAYING) {
            expect(gameState.players.map(p => p.hero.id)).toEqual(['liubang', 'liubang']);
            resolve();
          }
        });
      });
      expect(await client.emitWithAck('game:action', { type: 'select', heroId: 'liubang' })).toEqual({ success: true });
      await updates;
    });
    await Promise.all(actions);
  });

  it('rejects invalid hero, out-of-turn, illegal and malformed moves without mutating the board', async () => {
    const { red, black } = await start();
    expect((await red.emitWithAck('game:action', { type: 'select', heroId: 'fake' })).success).toBe(false);
    expect((await black.emitWithAck('game:action', advance)).success).toBe(false);
    for (const to of [{ x: 0, y: 7 }, { x: 9, y: 1 }, { x: 1, y: 0.5 }]) {
      expect((await red.emitWithAck('game:action', { ...advance, to })).success).toBe(false);
    }
    const room = await act(red, black, advance);
    const state = restoreGame(room.gameState);
    expect(state.currentPlayer).toBe(PlayerColor.BLACK);
    expect(state.board.getPiece(advance.to)?.color).toBe(PlayerColor.RED);
    expect(state.moveHistory).toHaveLength(1);
    expect(state.players[1].hero.skills[0].applyRules).toBeTypeOf('function');
  });

  it('applies only one concurrent move from the same side', async () => {
    const { red, black } = await start();
    const update = nextUpdate(black);
    const results = await Promise.all([red.emitWithAck('game:action', advance), red.emitWithAck('game:action', advance)]);
    expect(results.filter(r => r.success)).toHaveLength(1);
    expect((await update).gameState.moveHistory).toHaveLength(1);
  });

  it('synchronizes limited skills and keeps them isolated between rooms', async () => {
    const { red, black } = await start('fankuai');
    const action = { type: 'skill', skillId: 'fankuai_wujian', target: { pieceIds: ['red-pawn-11', 'black-pawn-11'] as string[] } } as const;
    expect((await red.emitWithAck('game:action', { type: 'skill', skillId: action.skillId, target: { position: { x: 9, y: 0 } } })).success).toBe(false);
    const room = await act(red, black, action);
    expect(room.gameState.board.grid[6][0]).toBeNull();
    expect(room.availableSkillIds).not.toContain(action.skillId);
    expect(room.gameState.players[0].hero.skills.find(s => s.id === action.skillId)?.isUsed).toBe(true);
    const second = await start('fankuai');
    expect((await red.emitWithAck('game:action', action)).success).toBe(false);
    expect((await red.emitWithAck('game:action', { type: 'skill', skillId: 'xiangyu_bawang' })).success).toBe(false);
    await act(second.red, second.black, action);
  });

  it.each(['draw', 'undo', 'restart', 'reselect'] as const)('synchronizes a %s only after the opponent accepts', async kind => {
    const { red, black } = await start();
    const before = await act(red, black, advance);
    const pending = await act(red, black, { type: 'request', kind });
    expect(pending.pending).toEqual({ kind, from: 'red' });
    const answer = { type: 'respond', kind, accept: true } as const;
    expect((await red.emitWithAck('game:action', answer)).success).toBe(false);
    const rejected = await act(black, red, { ...answer, accept: false });
    expect(rejected.gameState).toEqual(before.gameState);
    expect(rejected.pending).toBeUndefined();
    await act(red, black, { type: 'request', kind });
    const { gameState, pending: after } = await act(black, red, answer);
    expect(after).toBeUndefined();
    expect((await black.emitWithAck('game:action', answer)).success).toBe(false);
    if (kind === 'draw') {
      expect(gameState.gamePhase).toBe(GamePhase.GAME_OVER);
      expect(gameState.winner).toBeUndefined();
    } else {
      expect(gameState.moveHistory).toHaveLength(0);
      expect(gameState.currentPlayer).toBe(PlayerColor.RED);
      expect(gameState.board.grid[6][0]?.color).toBe(PlayerColor.RED);
      expect(gameState.gamePhase).toBe(kind === 'reselect' ? GamePhase.HERO_SELECTION : GamePhase.PLAYING);
      expect(gameState.players[0].hero.id).toBe(kind === 'reselect' ? '' : 'zhangliang');
    }
  });

  it('persists a surrender and allows a rematch', async () => {
    const { red, black, id } = await start();
    const room = await act(black, red, { type: 'surrender' });
    expect(room.gameState.winner).toBe(PlayerColor.RED);
    expect(room.status).toBe('ended');
    expect((await red.emitWithAck('game:action', advance)).success).toBe(false);
    const guest = await connect();
    const update = nextUpdate(red);
    expect(joined(await guest.emitWithAck('room:join', { sessionId: 'black', roomId: id })).room).toEqual(room);
    await update;
    await act(guest, red, { type: 'request', kind: 'restart' });
    const next = await act(red, guest, { type: 'respond', kind: 'restart', accept: true });
    expect(next.status).toBe('active');
    expect(next.gameState.winner).toBeUndefined();
  });
});
