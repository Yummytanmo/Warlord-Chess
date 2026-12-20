import { afterEach, expect, it, vi } from 'vitest';
import { roomService } from '../../server/roomService';
import { MemoryStore } from '../../server/roomStore';
import { commandSchema } from '@/lib/multiplayer/protocol';
import { GamePhase } from '@/types/game';
import { joined } from '../helpers/room-helpers';

afterEach(() => vi.useRealTimers());

async function create(allowSpectators?: boolean) {
  const store = new MemoryStore();
  const run = roomService(store, { url: 'https://example.test', key: 'public' });
  const { id, code } = joined(await run({ op: 'create', requestId: 'first', sessionId: 'host',
    allowSpectators, timeControl: 'blitz' }));
  const watch = (revision = 0) => run({ op: 'spectate', roomId: id, revision });
  const join = (sessionId: string) => run({ op: 'join', roomId: id, sessionId });
  return { store, run, id, code, join, watch };
}

it('观战只接受完整房间链接，不接受身份、行动或六位码，默认兼容旧客户端的私密房间', async () => {
  for (const enabled of [undefined, false, true]) {
    const { id, code, join, watch } = await create(enabled);
    expect((await watch()).success).toBe(false);
    const cmd = { op: 'spectate', roomId: id, revision: 0 };
    expect(commandSchema.safeParse(cmd).success).toBe(true);
    for (const extra of [{ roomId: code }, { sessionId: 'host' }, { action: { type: 'surrender' } }]) {
      expect(commandSchema.safeParse({ ...cmd, ...extra }).success).toBe(false);
    }
    await join('guest');
    expect((await watch()).success).toBe(!!enabled);
    const third = await join('third');
    expect(third).toMatchObject({ success: false, error: 'room_full' });
    expect('canSpectate' in third && third.canSpectate).toBe(!!enabled);
  }
});

it('观众可见双方选将及就绪状态，不获取座位、响应请求或干扰离线召回', async () => {
  const { id: roomId, store, run, join, watch } = await create(true);
  const { revision } = joined(await join('guest'));
  const picked = joined(await run({ op: 'act', roomId, sessionId: 'host', revision,
    action: { type: 'select', heroId: 'liubang' } }));
  const lobby = await watch();
  expect(lobby).toMatchObject({ yourColor: null, realtime: { topic: expect.any(String) } });
  expect(joined(lobby).players).toMatchObject([{ ready: true }, { ready: false }]);
  expect(joined(lobby).gameState.players[0].hero.id).toBe('liubang');
  expect(JSON.stringify(lobby)).not.toMatch(/sessionHash|lastSeen|turns/);
  const started = joined(await run({ op: 'act', roomId, sessionId: 'guest', revision: picked.revision,
    action: { type: 'select', heroId: 'xiangyu' } }));
  const pending = joined(await run({ op: 'act', roomId, sessionId: 'guest', revision: started.revision,
    action: { type: 'request', kind: 'draw' } }));
  expect(joined(await watch()).pending).toBeUndefined();
  expect(await run({ op: 'act', roomId, sessionId: 'third', revision: pending.revision,
    action: { type: 'respond', kind: 'draw', accept: true } })).toMatchObject({ error: 'seat_lost' });
  await run({ op: 'leave', roomId, sessionId: 'host', revision: pending.revision });
  const recall = await run({ op: 'recall', roomId, sessionId: 'guest' });
  if (!recall.success || !recall.recall) throw Error('missing recall');
  const before = await store.load(roomId);
  const snapshot = joined(await watch());
  expect(snapshot.gameState.players.map(p => p.hero.id)).toEqual(['liubang', 'xiangyu']);
  expect(snapshot.players[0].isConnected).toBe(false);
  expect(JSON.stringify(snapshot)).not.toMatch(/recall|digest|sessionHash|lastSeen|turns|topic|deadline/);
  expect(await watch(snapshot.revision)).toEqual({ success: true, yourColor: null });
  expect(await store.load(roomId)).toEqual(before);
  expect(await run({ op: 'resume', roomId, sessionId: 'new-device', token: recall.recall.token }))
    .toMatchObject({ success: true, yourColor: 'red' });
});

it('观战可显示断线和超时，但不写入房间或续期', async () => {
  vi.useFakeTimers();
  const { id: roomId, run, store, join, watch } = await create(true);
  const guest = joined(await join('guest'));
  const picked = joined(await run({ op: 'act', roomId, sessionId: 'host', revision: guest.revision,
    action: { type: 'select', heroId: 'liubang' } }));
  await run({ op: 'act', roomId, sessionId: 'guest', revision: picked.revision,
    action: { type: 'select', heroId: 'xiangyu' } });
  const before = await store.load(roomId);
  const first = joined(await watch());
  vi.advanceTimersByTime(50_000);
  const stale = joined(await watch(first.revision));
  expect(stale.players.every(p => !p.isConnected)).toBe(true);
  expect(stale.clock?.red).toBe(250000);
  vi.advanceTimersByTime(250_000);
  const finished = joined(await watch(stale.revision));
  expect(finished.gameState).toMatchObject({ gamePhase: GamePhase.GAME_OVER, winner: 'black', timedOut: 'red' });
  expect(await store.load(roomId)).toEqual(before);
  vi.advanceTimersByTime(24 * 3600_000);
  expect((await watch()).success).toBe(false);
});
