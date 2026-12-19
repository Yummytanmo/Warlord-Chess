import { expect, it, vi } from 'vitest';
import { roomService } from '../../server/roomService';
import { MemoryStore } from '../../server/roomStore';
import { commandSchema } from '@/lib/multiplayer/protocol';
import { joined } from '../helpers/room-helpers';

it.each(['host', 'guest'])('棋子只随 %s 换边，另一方和观众看到相同的棋子，续局不重取账号', async owner => {
  const rooms = new MemoryStore();
  const token = 'd1_' + 'a'.repeat(64);
  const lookup = vi.fn(async (key: string) => key === token ? 'jade' as const : undefined);
  const send = roomService(rooms, undefined, lookup);
  const host = { sessionId: 'host', playerKey: owner === 'host' ? token : undefined };
  const guest = { sessionId: 'guest', playerKey: owner === 'guest' ? token : undefined };
  const create = { op: 'create', requestId: 'request', allowSpectators: true, ...host } as const;
  expect(commandSchema.safeParse({ ...create, pieceSkin: 'jade' }).success).toBe(false);
  const roomId = joined(await send(create)).id;
  const view = joined(await send({ op: 'join', roomId, ...guest }));
  expect(view.players.map(p => p.pieceSkin)).toEqual(owner === 'host' ? ['jade', undefined] : [undefined, 'jade']);
  const pending = joined(await send({ op: 'act', roomId, sessionId: 'host', revision: view.revision,
    action: { type: 'request', kind: 'swap' } }));
  const swapped = joined(await send({ op: 'act', roomId, sessionId: 'guest', revision: pending.revision,
    action: { type: 'respond', kind: 'swap', accept: true } }));
  const color = owner === 'host' ? 'black' : 'red';
  expect(swapped.players.find(p => p.pieceSkin === 'jade')?.color).toBe(color);
  const viewer = joined(await send({ op: 'spectate', roomId, revision: 0 }));
  expect(viewer.players.find(p => p.pieceSkin === 'jade')?.color).toBe(color);
  expect(JSON.stringify([viewer, swapped, await rooms.load(roomId)])).not.toContain(token);
  const revision = swapped.revision;
  await send({ op: 'leave', sessionId: owner, roomId, revision });
  const other = owner === 'host' ? 'guest' : 'host';
  const back = await send({ op: 'recall', sessionId: other, roomId });
  if (!back.success || !back.recall) throw new Error('Missing invitation');
  const restored = joined(await send({ op: 'resume', sessionId: 'phone', roomId, token: back.recall.token }));
  expect(restored.players).toEqual(swapped.players);
  expect(lookup).toHaveBeenCalledTimes(1);
});

it('外观查询不可用时仍可使用原木棋子入座', async () => {
  const send = roomService(new MemoryStore(), undefined, async () => { throw Error('offline'); });
  const room = joined(await send({ op: 'create', sessionId: 'host', requestId: 'start', playerKey: 'b'.repeat(64) }));
  expect(room.players[0].pieceSkin).toBeUndefined();
});
