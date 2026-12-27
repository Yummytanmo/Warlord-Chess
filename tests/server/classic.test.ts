import { expect, it } from 'vitest';
import { MemoryStore } from '../../server/roomStore';
import { roomService } from '../../server/roomService';
import { joined } from '../helpers/room-helpers';
import { commandSchema } from '@/lib/multiplayer/protocol';
import { GamePhase, PlayerColor } from '@/types/game';
import type { GameAction } from '@/types/multiplayer';

async function classicRoom() {
  const store = new MemoryStore();
  const run = roomService(store);
  const create = { op: 'create', mode: 'classic', lobby: true, allowSpectators: true,
    timeControl: 'rapid', sessionId: 'red', requestId: 'one' } as const;
  expect(commandSchema.safeParse({ ...create, mode: 'invalid' }).success).toBe(false);
  const initial = joined(await run(commandSchema.parse(create)));
  const roomId = initial.id;
  const seat = (sessionId: string, revision: number, color: PlayerColor | null) =>
    run({ op: 'seat', sessionId, roomId, revision, color });
  const room = joined(await seat('black', initial.revision, PlayerColor.BLACK));
  const act = (sessionId: string, revision: number, action: GameAction) =>
    run({ op: 'act', sessionId, revision, roomId, action });
  const watch = async () => joined(await run({ op: 'spectate', roomId, revision: 0 }));
  const read = async () => (await store.load(roomId))!.data;
  return { run, roomId, room, seat, act, watch, read };
}

it('经典房间拒绝选将、预选，观众同步准备，换边不丢准备，双方确认后开钟', async () => {
  const { room, roomId, run, act, watch, read } = await classicRoom();
  expect(room.gameState.mode).toBe('classic');
  expect((await act('red', room.revision, { type: 'select', heroId: 'xiangyu' })).success).toBe(false);
  expect((await run({ op: 'preview', roomId, sessionId: 'red', roundId: 1, heroId: 'xiangyu' })).success).toBe(false);
  let view = joined(await act('red', room.revision, { type: 'ready' }));
  expect((await watch()).players[0].ready).toBe(true);
  view = joined(await act('red', view.revision, { type: 'unready' }));
  expect((await watch()).players[0].ready).toBe(false);
  view = joined(await act('red', view.revision, { type: 'ready' }));
  view = joined(await act('red', view.revision, { type: 'request', kind: 'swap' }));
  expect((await act('black', view.revision, { type: 'ready' })).success).toBe(false);
  view = joined(await act('black', view.revision, { type: 'respond', kind: 'swap', accept: true }));
  expect(view.players[0]).toMatchObject({ color: 'black', ready: true });
  expect((await read()).clock?.deadline).toBeUndefined();
  view = joined(await act('black', view.revision, { type: 'ready' }));
  expect(view.gameState).toMatchObject({ gamePhase: GamePhase.PLAYING, currentPlayer: 'red' });
  expect((await read()).clock?.deadline).toBeGreaterThan(Date.now());
  expect(view.availableSkillIds).toEqual([]);
  expect((await watch()).gameState.mode).toBe('classic');
});

it('经典房间服务端拒绝照面和技能，重连、悔棋重放、重开及让座都保留模式', async () => {
  const { room, roomId, run, seat, act, read } = await classicRoom();
  const ready = await Promise.all(['red', 'black'].map(id => act(id, room.revision, { type: 'ready' })));
  expect(ready.every(r => r.success)).toBe(true);
  let view = joined(await run({ op: 'sync', roomId, sessionId: 'red', revision: 0 }));
  const move = (x: number, y: number, tx: number, ty: number) => act(view.gameState.currentPlayer, view.revision,
    { type: 'move', from: { x, y }, to: { x: tx, y: ty } });
  for (const action of [{ type: 'select', heroId: 'xiangyu' }, { type: 'skill', skillId: 'hanxin_dianbing' },
    { type: 'request', kind: 'reselect' }, { type: 'skip' }] as const) {
    expect((await act('red', view.revision, action)).success).toBe(false);
  }
  for (const [x, y, tx, ty] of [[4, 6, 4, 5], [4, 3, 4, 4], [4, 5, 4, 4], [0, 3, 0, 4]]) {
    view = joined(await move(x, y, tx, ty));
  }
  const deadline = (await read()).clock?.deadline;
  expect(await move(4, 4, 3, 4)).toMatchObject({ success: false, error: '将帅不能照面' });
  expect((await read()).clock?.deadline).toBe(deadline);
  expect((await read()).turns).toHaveLength(4);
  await run({ op: 'leave', sessionId: 'red', roomId, revision: view.revision });
  expect(await run({ op: 'info', sessionId: 'red', roomId })).toMatchObject({ summary: { hero: '经典象棋', moves: 4 } });
  view = joined(await run({ op: 'join', sessionId: 'red', roomId }));
  expect(view.gameState.mode).toBe('classic');
  for (const kind of ['undo', 'restart'] as const) {
    view = joined(await act('red', view.revision, { type: 'request', kind }));
    view = joined(await act('black', view.revision, { type: 'respond', kind, accept: true }));
    expect(view.gameState).toMatchObject({ gamePhase: GamePhase.PLAYING, mode: 'classic' });
    expect(view.gameState.moveHistory).toHaveLength(kind === 'undo' ? 3 : 0);
    if (kind === 'undo') {
      view = joined(await move(0, 3, 0, 4));
      expect((await move(4, 4, 3, 4)).success).toBe(false);
    }
  }
  view = joined(await act('black', view.revision, { type: 'surrender' }));
  view = joined(await seat('black', view.revision, null));
  view = joined(await seat('viewer', view.revision, PlayerColor.BLACK));
  expect(view.gameState).toMatchObject({ mode: 'classic', gamePhase: GamePhase.HERO_SELECTION });
  expect(view.players.some(p => p.ready)).toBe(false);
});

it('联机循环三次仍计时，可悔棋继续下棋，双方同意提和后才停钟', async () => {
  const { room, act, read, watch } = await classicRoom();
  let view = joined(await act('red', room.revision, { type: 'ready' }));
  view = joined(await act('black', view.revision, { type: 'ready' }));
  for (let i = 0; i < 3; i++) {
    for (const [x, y, tx, ty] of [[1, 9, 2, 7], [1, 0, 2, 2], [2, 7, 1, 9], [2, 2, 1, 0]]) {
      view = joined(await act(view.gameState.currentPlayer, view.revision,
        { type: 'move', from: { x, y }, to: { x: tx, y: ty } }));
    }
  }
  expect(view.status).toBe('active');
  expect((await watch()).gameState).toMatchObject({ gamePhase: GamePhase.PLAYING, actionCount: 12 });
  expect((await read()).clock?.deadline).toBeGreaterThan(Date.now());
  view = joined(await act('black', view.revision, { type: 'request', kind: 'undo' }));
  view = joined(await act('red', view.revision, { type: 'respond', kind: 'undo', accept: true }));
  expect(view.gameState).toMatchObject({ currentPlayer: 'black', mode: 'classic', actionCount: 11 });
  expect((await read()).clock?.deadline).toBeGreaterThan(Date.now());
  view = joined(await act('black', view.revision, { type: 'move', from: { x: 0, y: 3 }, to: { x: 0, y: 4 } }));
  expect(view.status).toBe('active');
  view = joined(await act('red', view.revision, { type: 'request', kind: 'draw' }));
  expect(view.gameState.gamePhase).toBe(GamePhase.PLAYING);
  expect((await read()).clock?.deadline).toBeGreaterThan(Date.now());
  view = joined(await act('black', view.revision, { type: 'respond', kind: 'draw', accept: true }));
  expect(view.status).toBe('ended');
  expect(view.gameState.gamePhase).toBe(GamePhase.GAME_OVER);
  expect(view.gameState.winner).toBeUndefined();
  expect((await read()).clock?.deadline).toBeUndefined();
});
