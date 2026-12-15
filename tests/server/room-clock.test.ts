import { afterEach, expect, it, vi } from 'vitest';
import { roomService } from '../../server/roomService';
import { MemoryStore } from '../../server/roomStore';
import { GamePhase, PlayerColor } from '@/types/game';
import type { GameAction } from '@/types/multiplayer';
import { commandSchema } from '@/lib/multiplayer/protocol';
import { advanceClock, initialClock, type TimeControl } from '@/lib/multiplayer/clock';
import { joined } from '../helpers/room-helpers';

afterEach(() => vi.useRealTimers());

async function game(control: TimeControl = 'blitz', heroId = 'liubang') {
  vi.useFakeTimers();
  const run = roomService(new MemoryStore());
  const create = { op: 'create', sessionId: 'black', requestId: 'one', color: PlayerColor.BLACK, timeControl: control } as const;
  const waiting = joined(await run(create));
  const roomId = waiting.id;
  expect(waiting.clock).toEqual(initialClock(control));
  expect(waiting.players[0].color).toBe('black');
  let view = joined(await run({ op: 'join', roomId, sessionId: 'red' }));
  const play = async (sessionId: string, action: GameAction) => {
    view = joined(await run({ op: 'act', roomId, sessionId, revision: view.revision, action }));
    return view;
  };
  await play('red', { type: 'select', heroId });
  vi.advanceTimersByTime(35_000);
  const start = await play('black', { type: 'select', heroId: 'xiangyu' });
  expect(start.clock).toEqual(initialClock(control));
  const sync = async (sessionId: string) => {
    view = joined(await run({ op: 'sync', roomId, sessionId, revision: 0 }));
    return view;
  };
  return { run, roomId, start, sync, play };
}

const pawn = { type: 'move', from: { x: 0, y: 6 }, to: { x: 0, y: 5 } } as const;

it('uses the selected base time, switches on a completed turn and removes only the increment on undo', async () => {
  const { play } = await game('rapid');
  vi.advanceTimersByTime(8000);
  expect((await play('red', pawn)).clock).toEqual({ control: 'rapid', red: 597000, black: 600000 });
  vi.advanceTimersByTime(2000);
  await play('red', { type: 'request', kind: 'undo' });
  vi.advanceTimersByTime(3000);
  const undone = await play('black', { type: 'respond', kind: 'undo', accept: true });
  expect(undone.clock).toMatchObject({ red: 592000, black: 595000 });
  vi.advanceTimersByTime(1000);
  expect((await play('red', pawn)).clock).toMatchObject({ red: 596000, black: 595000 });
  await play('black', { type: 'request', kind: 'restart' });
  const restarted = await play('red', { type: 'respond', kind: 'restart', accept: true });
  expect(restarted.clock).toEqual(initialClock('rapid'));
  vi.advanceTimersByTime(2000);
  expect((await play('black', { type: 'surrender' })).clock?.red).toBe(598000);
});

it('counts a skill and extra move as one turn, including when the second move is skipped', async () => {
  const { play } = await game('blitz', 'zhangliang');
  vi.advanceTimersByTime(5000);
  const extra = await play('red', { type: 'move', from: { x: 4, y: 9 }, to: { x: 4, y: 8 } });
  expect(extra.gameState.currentPlayer).toBe('red');
  expect(extra.clock?.red).toBe(295000);
  vi.advanceTimersByTime(4000);
  const next = await play('red', { type: 'skip' });
  expect(next.gameState.currentPlayer).toBe('black');
  expect(next.clock).toMatchObject({ red: 294000, black: 300000 });
});

it('ends the game at the deadline before a late move and cancels a pending draw', async () => {
  const { run, roomId, play, sync } = await game();
  const request = await play('black', { type: 'request', kind: 'draw' });
  vi.advanceTimersByTime(300000);
  const late = await run({ op: 'act', roomId, sessionId: 'red', revision: request.revision, action: pawn });
  expect(late).toMatchObject({ success: false, error: '已超时，对局结束' });
  const finished = await sync('black');
  expect(finished.pending).toBeUndefined();
  expect(finished.clock).toEqual({ control: 'blitz', red: 0, black: 300000 });
  expect(finished.gameState).toMatchObject({ gamePhase: GamePhase.GAME_OVER, winner: 'black', timedOut: 'red', moveHistory: [] });
  await sync('red');
  await play('red', { type: 'request', kind: 'restart' });
  const restarted = await play('black', { type: 'respond', kind: 'restart', accept: true });
  expect(restarted.clock).toEqual(initialClock('blitz'));
  expect(restarted.gameState.timedOut).toBeUndefined();
});

it('keeps the original deadline across an offline seat transfer and settles on sync alone', async () => {
  const { run, start, roomId, sync } = await game();
  await run({ op: 'leave', roomId, sessionId: 'red', revision: start.revision });
  vi.advanceTimersByTime(16000);
  const result = await run({ op: 'recall', sessionId: 'black', roomId });
  if (!result.success || !result.recall) throw new Error('No invitation');
  vi.advanceTimersByTime(4000);
  const back = joined(await run({ op: 'resume', roomId, sessionId: 'new', token: result.recall.token }));
  expect(back.clock?.red).toBe(280000);
  vi.advanceTimersByTime(280001);
  expect((await sync('black')).gameState.winner).toBe('black');
});

it('keeps untimed matches playable and rejects custom or forged initial times', async () => {
  const { sync } = await game('unlimited');
  vi.advanceTimersByTime(60 * 60_000);
  const view = await sync('red');
  expect(view.clock).toBeUndefined();
  expect(view.gameState.gamePhase).toBe(GamePhase.PLAYING);
  const create = { op: 'create', requestId: '1', sessionId: 's' };
  expect(commandSchema.safeParse({ ...create, timeControl: 'custom' }).success).toBe(false);
  expect(commandSchema.safeParse({ ...create, clock: { red: 1000 } }).success).toBe(false);
});

it('charges the player choosing a sacrifice and only adds time for the completed turn', () => {
  const start = { gamePhase: GamePhase.PLAYING, currentPlayer: PlayerColor.RED };
  const pending = { ...start, currentPlayer: PlayerColor.BLACK, turnOwner: PlayerColor.RED };
  const end = { ...start, currentPlayer: PlayerColor.BLACK };
  const choice = advanceClock({ ...initialClock('blitz')!, deadline: 300000 }, start, pending, pawn, 2000);
  expect(choice).toMatchObject({ red: 298000, black: 300000, deadline: 302000 });
  const action = { type: 'skill', skillId: 'yuji_wenbie' } as const;
  expect(advanceClock(choice, pending, end, action, 5000)).toMatchObject({ red: 301000, black: 297000, deadline: 302000 });
});
