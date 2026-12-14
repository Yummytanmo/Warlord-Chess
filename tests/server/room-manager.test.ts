import { afterEach, expect, it, vi } from 'vitest';
import { Room, hash, lifetime } from '../../server/roomManager';
import { MemoryStore } from '../../server/roomStore';
import { roomService } from '../../server/roomService';
import { GamePhase } from '@/types/game';
import { joined } from '../helpers/room-helpers';

afterEach(() => vi.useRealTimers());

it('keeps generated room IDs and codes separate from seat credentials', () => {
  const rooms = Array.from({ length: 30 }, () => Room.create({ sessionId: 'secret' }, 12));
  expect(new Set(rooms.map(room => room.data.id)).size).toBe(rooms.length);
  for (const room of rooms) {
    expect(room.data.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(room.data.code).toMatch(/^\d{6}$/);
    expect(room.players[0]).toMatchObject({ sessionHash: hash('secret'), displayName: 'Player 1', lastSeen: 12 });
    expect(JSON.stringify(room.data)).not.toContain('secret');
    expect(room.join({ sessionId: 'guest', displayName: '客' }, 15).success).toBe(true);
    expect(room.view().players[1]).toEqual({ displayName: '客', color: 'black', isConnected: true });
    expect(room.join({ sessionId: 'third' }, 17)).toMatchObject({ error: 'room_full' });
    room.gameState.gamePhase = GamePhase.GAME_OVER;
    expect(room.join({ sessionId: 'third' }, 18)).toMatchObject({ error: 'room_ended' });
  }
});

it('marks missed heartbeats offline, resumes the same seat and expires inactive rooms', async () => {
  vi.useFakeTimers();
  const run = roomService(new MemoryStore());
  const { id: roomId } = joined(await run({ op: 'create', sessionId: 'red', requestId: '1' }));
  const guest = { op: 'join', roomId, sessionId: 'black' } as const;
  const { revision } = joined(await run(guest));
  vi.advanceTimersByTime(46_000);
  const sync = { op: 'sync', roomId, sessionId: 'red', revision } as const;
  expect(joined(await run(sync)).players.map(p => p.isConnected)).toEqual([true, false]);
  expect(joined(await run(guest)).players.map(p => p.isConnected)).toEqual([true, true]);
  vi.advanceTimersByTime(lifetime - 1000);
  expect((await run(sync)).success).toBe(true);
  vi.advanceTimersByTime(lifetime);
  expect(await run(sync)).toMatchObject({ error: 'room_not_found' });
});
