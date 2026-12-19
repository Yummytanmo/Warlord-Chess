import { afterEach, expect, it, vi } from 'vitest';
import { Room, hash, lifetime } from '../../server/roomManager';
import { MemoryStore } from '../../server/roomStore';
import { roomService } from '../../server/roomService';
import { GamePhase } from '@/types/game';
import { matchLifetime, recallMinutes } from '@/types/multiplayer';
import { joined } from '../helpers/room-helpers';
import { startGame } from '../helpers/game';

afterEach(() => vi.useRealTimers());

it('更新前的一兵刎别棋谱可重连和悔棋，重开后消耗两兵', () => {
  const { data } = Room.create({ sessionId: 'red' }, 0);
  const match = startGame('liubang', 'yuji');
  const move = (x: number, y: number, tx: number, ty: number) =>
    ({ type: 'move' as const, from: { x, y }, to: { x: tx, y: ty } });
  data.turns = [
    move(1, 7, 4, 7), move(0, 3, 0, 4), move(4, 7, 4, 3),
    { type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-pawn-11'] } },
    { type: 'skip' }, move(3, 0, 4, 1), move(4, 3, 4, 0),
  ];
  for (const action of data.turns) {
    const result = match.game.playAction(match.state, action);
    if (!result.success) throw Error(result.error);
    match.state = result.state;
  }
  data.gameState = JSON.parse(JSON.stringify(match.state));
  delete data.gameState.wenbieCost;
  const room = new Room(data);
  const pay = { type: 'skill' as const, skillId: 'yuji_wenbie', target: { pieceIds: ['black-pawn-15'] } };
  const paid = room.game.playAction(room.gameState, pay);
  if (!paid.success) throw Error(paid.error);
  const next = move(2, 3, 2, 4);
  const played = room.game.playAction(paid.state, next);
  if (!played.success) throw Error(played.error);
  room.gameState = played.state;
  data.turns.push(pay, next);
  room.undo();
  expect(room.gameState.players[1].pieces.filter(p => p.type === 'pawn' && p.isAlive)).toHaveLength(2);
  expect(room.gameState.wenbieCost).toBe(1);
  expect(room.game.restartGame(room.gameState.players).wenbieCost).toBe(2);
});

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

it('invalidates replacement and expired links, and lets the original player return before a claim', async () => {
  vi.useFakeTimers();
  const store = new MemoryStore();
  const run = roomService(store);
  const { id: roomId } = joined(await run({ op: 'create', sessionId: 'red', requestId: 'create' }));
  const guest = { op: 'join', roomId, sessionId: 'black' } as const;
  let { revision } = joined(await run(guest));
  for (const [sessionId, heroId] of [['red', 'liubang'], ['black', 'xiangyu']]) {
    revision = joined(await run({ op: 'act', roomId, sessionId, revision, action: { type: 'select', heroId } })).revision;
  }
  const invite = async () => {
    const result = await run({ op: 'recall', roomId, sessionId: 'red' });
    if (!result.success || !result.recall) throw new Error('Missing invitation');
    return result.recall.token;
  };
  const claim = (token: string) => run({ op: 'resume', roomId, sessionId: 'phone', token });
  vi.advanceTimersByTime(46_000);
  const first = await invite();
  expect(JSON.stringify(await store.load(roomId))).not.toContain(first);
  const second = await invite();
  expect(await claim(first)).toMatchObject({ error: 'invalid_recall' });
  vi.advanceTimersByTime(recallMinutes * 60_000);
  expect(await claim(second)).toMatchObject({ error: 'invalid_recall' });
  const third = await invite();
  const back = joined(await run(guest));
  expect(back.players[1].isConnected).toBe(true);
  await run({ ...guest, op: 'leave', revision: back.revision });
  expect(await claim(third)).toMatchObject({ error: 'invalid_recall' });

  vi.advanceTimersByTime(matchLifetime - 1);
  expect((await run({ ...guest, op: 'info' })).success).toBe(true);
  vi.advanceTimersByTime(1);
  expect(await run(guest)).toMatchObject({ error: 'room_not_found' });
});
