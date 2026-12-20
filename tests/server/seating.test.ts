import { expect, it } from 'vitest';
import { roomService } from '../../server/roomService';
import { MemoryStore } from '../../server/roomStore';
import { GamePhase, PlayerColor } from '@/types/game';
import { kingCapture } from '@/lib/kingCapture';
import type { GameAction } from '@/types/multiplayer';
import { joined } from '../helpers/room-helpers';

const red = PlayerColor.RED;
const black = PlayerColor.BLACK;

async function table(watchFirst = false, allowSpectators = true) {
  const store = new MemoryStore();
  const run = roomService(store);
  const room = joined(await run({ op: 'create', lobby: true, watchFirst, allowSpectators,
    timeControl: 'rapid', sessionId: 'host', requestId: 'a' }));
  const roomId = room.id;
  const seat = (sessionId: string, revision: number, color: PlayerColor | null) =>
    run({ op: 'seat', roomId, revision, sessionId, color });
  const act = (sessionId: string, revision: number, action: GameAction) =>
    run({ op: 'act', roomId, sessionId, revision, action });
  const watch = (revision = 0) => run({ op: 'spectate', roomId, revision });
  return { run, room, roomId, seat, act, watch, store };
}

it('开房可以先观战，加入不占座，同一空位并发入座只能成功一次', async () => {
  const { room, run, seat, watch } = await table(true);
  expect(room.players).toHaveLength(0);
  expect(joined(await watch()).code).toBe(room.code);
  const visitor = await run({ op: 'join', sessionId: 'a', roomId: room.code! });
  expect(visitor).toMatchObject({ yourColor: null, room: { players: [] } });
  const claims = await Promise.all(['a', 'b'].map(id => seat(id, room.revision, black)));
  expect(claims.filter(c => c.success)).toHaveLength(1);
  const after = joined(await watch());
  expect(after.players).toMatchObject([{ color: black }]);
  expect((await seat('c', room.revision + 1, black)).success).toBe(false);
  expect(joined(await seat('c', room.revision + 1, red)).lobby).toBe(false);
});

it('观众实时看预选，选将换边后跟人走，终局轮换清空旧状态并收回旧座位权限', async () => {
  const { room, roomId, run, seat, watch, act } = await table();
  let state = joined(await seat('guest', room.revision, black));
  const roundId = state.gameState.roundId!;
  const preview = { op: 'preview', roomId, heroId: 'xiangyu', roundId } as const;
  const seen = joined(await watch());
  expect((await run({ ...preview, sessionId: 'viewer' })).success).toBe(false);
  expect((await run({ ...preview, sessionId: 'host' })).success).toBe(true);
  expect(await watch(seen.revision)).toMatchObject({ previews: { red: 'xiangyu' } });
  state = joined(await act('host', state.revision, { type: 'request', kind: 'swap' }));
  state = joined(await act('guest', state.revision, { type: 'respond', kind: 'swap', accept: true }));
  expect(await watch()).toMatchObject({ previews: { black: 'xiangyu' } });
  state = joined(await act('host', state.revision, { type: 'select', heroId: 'xiangyu' }));
  state = joined(await act('guest', state.revision, { type: 'select', heroId: 'liubang' }));
  expect((await seat('host', state.revision, null)).success).toBe(false);
  await run({ op: 'leave', sessionId: 'guest', roomId, revision: state.revision });
  await run({ op: 'sync', sessionId: 'guest', roomId, revision: state.revision });
  expect(joined(await watch()).players.find(p => p.color === red)?.isConnected).toBe(false);
  state = joined(await run({ op: 'join', sessionId: 'guest', roomId }));
  expect((await seat('viewer', state.revision, red)).success).toBe(false);
  state = joined(await act('guest', state.revision, { type: 'surrender' }));
  expect((await act('guest', state.revision, { type: 'request', kind: 'undo' })).success).toBe(false);
  state = joined(await seat('host', state.revision, null));
  expect(state.lobby).toBe(true);
  expect(state.gameState.players.every(p => !p.hero.id)).toBe(true);
  expect(state.gameState.roundId).toBeGreaterThan(roundId);
  expect(JSON.stringify(await watch())).not.toMatch(/xiangyu|sessionHash|creatorHash/);
  state = joined(await seat('viewer', state.revision, black));
  expect((await act('host', state.revision, { type: 'select', heroId: 'liubang' })).success).toBe(false);
  expect((await run({ ...preview, sessionId: 'viewer' })).success).toBe(false);
  expect((await act('viewer', state.revision, { type: 'select', heroId: 'liubang' })).success).toBe(true);
});

it('关闭观战时只可入座；飞将后拒绝悔棋保留结果，同意才恢复棋钟、棋盘和行棋方', async () => {
  const { room, roomId, store, seat, watch, act } = await table(true, false);
  expect((await watch()).success).toBe(false);
  let state = joined(await seat('guest', room.revision, black));
  state = joined(await act('host', state.revision, { type: 'select', heroId: 'liubang' }));
  state = joined(await act('guest', state.revision, { type: 'select', heroId: 'xiangyu' }));
  for (const [x, y, tx, ty] of [[4,6,4,5],[4,3,4,4],[4,5,4,4],[0,3,0,4],[4,4,3,4],[4,0,4,9]]) {
    state = joined(await act(state.gameState.currentPlayer === red ? 'host' : 'guest', state.revision,
      { type: 'move', from: { x, y }, to: { x: tx, y: ty } }));
  }
  expect(kingCapture(state.gameState)?.color).toBe(black);
  expect((await store.load(roomId))?.data.clock?.deadline).toBeUndefined();
  const key = state.roundKey;
  for (const accept of [false, true]) {
    expect(state.status).toBe('ended');
    state = joined(await act('host', state.revision, { type: 'request', kind: 'undo' }));
    state = joined(await act('guest', state.revision, { type: 'respond', kind: 'undo', accept }));
  }
  expect(state.roundKey).toBe(key);
  expect(state.gameState).toMatchObject({ gamePhase: GamePhase.PLAYING, currentPlayer: black });
  expect(state.gameState.moveHistory).toHaveLength(5);
  expect(kingCapture(state.gameState)).toBeUndefined();
  expect((await store.load(roomId))?.data.clock?.deadline).toBeGreaterThan(Date.now());
});
