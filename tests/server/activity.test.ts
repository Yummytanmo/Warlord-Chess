import { afterEach, expect, it, vi } from 'vitest';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { activitySchema, handleActivity } from '../../server/activityApi';
import { activityIdentity, observePlay } from '@/store/activity';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PlayerColor } from '@/types/game';
import { getHeroById } from '@/lib/heroes';
import { digest } from '../../server/emailAuth';

const get = useGameStore.getState;
const pawn = { type: 'move', from: { x: 0, y: 6 }, to: { x: 0, y: 5 } } as const;
const ai = { heroId: 'liubang', boss: 'xiangyu', difficulty: 'normal', color: PlayerColor.RED } as const;
const sinks: (() => void)[] = [];
function track() {
  const emit = vi.fn();
  sinks.push(useGameStore.subscribe(observePlay(emit)));
  return emit;
}
afterEach(() => {
  sinks.splice(0).forEach(stop => stop());
  get().initializeGame();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it('keeps access keys out of the payload and refuses online scores, unknown heroes and extra fields', async () => {
  const key = '1'.repeat(64);
  const identity = await activityIdentity(key);
  expect(identity).toBe('guest:' + digest(key));
  expect(await activityIdentity('d1_' + key)).toBe('device:' + digest('d1_' + key));
  const match = { id: crypto.randomUUID(), mode: 'campaign', red: 'hanxin', black: 'yuji',
    moves: 10, human: 'red', seconds: 95, difficulty: 'master', result: 'red' };
  const event = { identity, played: true, match };
  expect(activitySchema.safeParse(event).success).toBe(true);
  for (const bad of [{ mode: 'online' }, { red: 'other' }, { black: 'xiaohe' }, { difficulty: 'novice' },
    { human: 'black' }, { seconds: -1 }, { moves: 2.7 }, { nickname: 'test' }]) {
    expect(activitySchema.safeParse({ ...event, match: { ...match, ...bad } }).success).toBe(false);
  }
  expect(activitySchema.safeParse({ ...event, email: 'extra' }).success).toBe(false);
});

it('经典同屏沿用对局计数，仅允许双方均无武将的同屏记录', async () => {
  const emit = track();
  get().startClassicGame();
  get().play(pawn);
  const match = emit.mock.calls.at(-1)![1];
  expect(match).toMatchObject({ mode: 'local', red: '', black: '' });
  const event = { identity: await activityIdentity('1'.repeat(64)), played: true, match };
  expect(activitySchema.safeParse(event).success).toBe(true);
  expect(activitySchema.safeParse({ ...event, match: { ...match, black: 'xiangyu' } }).success).toBe(false);
});

it('has no reporting endpoint and rejects collection outside production', async () => {
  const response = { setHeader: vi.fn(), writeHead: vi.fn(), end: vi.fn() };
  const call = (method: string) => handleActivity({ method, headers: {} } as IncomingMessage, response as unknown as ServerResponse);
  vi.stubEnv('VERCEL_ENV', 'preview');
  await call('POST');
  expect(response.writeHead).toHaveBeenCalledWith(404);
  vi.stubEnv('VERCEL_ENV', 'production');
  await call('GET');
  expect(response.writeHead).toHaveBeenCalledWith(405);
  expect(response.end.mock.calls.every(args => args.length === 0)).toBe(true);
});

it('counts only a first human action, preserves a match through undo, and allocates a new id on restart', () => {
  const emit = track();
  get().startAiGame({ ...ai, campaign: true });
  expect(emit).not.toHaveBeenCalled();
  expect(get().play(pawn)).toBe(true);
  const first = emit.mock.calls[0][1];
  expect(first).toMatchObject({ mode: 'campaign', moves: 1, human: 'red' });
  get().undoLastMove();
  expect(get().play(pawn)).toBe(true);
  get().surrender();
  expect(emit).toHaveBeenCalledTimes(2);
  expect(emit.mock.calls[1][1]).toMatchObject({ id: first.id, result: 'black', moves: 1 });
  get().request('restart');
  expect(get().play(pawn)).toBe(true);
  expect(emit.mock.calls[2][1].id).not.toBe(first.id);
});

it('战役只记录活跃，返回武将闯关后照常记录对局', () => {
  const emit = track();
  get().startChapter(0);
  expect(get().play({ type: 'move', from: { x: 0, y: 5 }, to: { x: 0, y: 0 } })).toBe(true);
  get().surrender();
  expect(emit.mock.calls).toEqual([[true]]);
  get().startAiGame({ ...ai, campaign: true });
  expect(get().play(pawn)).toBe(true);
  expect(emit.mock.calls[1][1]).toMatchObject({ mode: 'campaign', moves: 1 });
});

it('ignores an unanswered AI opening and a surrender before any human action', () => {
  const emit = track();
  get().startAiGame({ ...ai, color: PlayerColor.BLACK });
  expect(get().playAi(get().gameState!, pawn)).toBe(true);
  get().surrender();
  expect(emit).not.toHaveBeenCalled();
});

it('tracks a hotseat draw and a first skill even if no piece moved', () => {
  const emit = track();
  get().initializeGame();
  get().selectHero('player1', getHeroById('hanxin')!);
  get().selectHero('player2', getHeroById('xiangyu')!);
  const state = get().gameState!;
  expect(state.gamePhase).toBe(GamePhase.PLAYING);
  expect(get().play({ type: 'skill', skillId: 'hanxin_dianbing', target: { position: { x: 0, y: 5 } } })).toBe(true);
  get().request('draw');
  expect(emit.mock.calls[0][1]).toMatchObject({ mode: 'local', moves: 0 });
  expect(emit.mock.calls[1][1]).toMatchObject({ mode: 'local', result: 'draw' });
});

it('only signals participation once per Shanghai day on authoritative online actions', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-17T15:59:59Z'));
  const emit = track();
  get().startAiGame(ai);
  get().connectToRoom('test', PlayerColor.RED);
  const snapshot = get().gameState!;
  const sync = (actionCount: number) => get().updateGameState({ ...snapshot, actionCount });
  sync(0);
  sync(1);
  sync(1);
  sync(2);
  expect(emit.mock.calls).toEqual([[true]]);
  vi.advanceTimersByTime(2000);
  sync(3);
  expect(emit.mock.calls).toEqual([[true], [true]]);
});

it('观众同步他人的回合不计为自己游玩，不能落子或选技能目标', () => {
  const emit = track();
  get().startAiGame(ai);
  const snapshot = get().gameState!;
  get().connectToRoom('watch', null);
  get().updateGameState(snapshot);
  get().updateGameState({ ...snapshot, actionCount: 1, canUndo: true });
  get().selectPiece(snapshot.board.getPiece(pawn.from)!);
  expect(get().selectedPiece).toBeNull();
  expect(get().canUndoMove()).toBe(false);
  expect(get().play(pawn)).toBe(false);
  expect(emit).not.toHaveBeenCalled();
});
