// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { archiveLimits, forgetGame, saveGame, useArchive } from '@/store/archive';
import { useGameStore } from '@/store/gameStore';
import { localId, usePlayer } from '@/store/playerStore';
import { GamePhase, PlayerColor as C } from '@/types/game';
import { makeRecord, replayRecord, type GameRecord } from '@/lib/gameRecord';
import { getHeroById } from '@/lib/heroes';
import type { BoardAction } from '@/types/multiplayer';

const key = 'warlord-chess.records.v1';
const store = useGameStore.getState;
const games = () => useArchive.getState().games;
const board = () => store().gameState!;
const classic: GameRecord = { mode: 'classic', red: '', black: '', actions: [] };
const move = (x: number, y: number, tx: number, ty: number): BoardAction =>
  ({ type: 'move', from: { x, y }, to: { x: tx, y: ty } });

beforeEach(() => {
  store().initializeGame();
  useArchive.setState({ games: [], persistent: true });
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(key);
  useGameStore.setState(useGameStore.getInitialState(), true);
  usePlayer.setState(usePlayer.getInitialState(), true);
});

it('闯关恢复保留行棋方、技能待选、跳过、悔棋链和次数，续局及回看不记战绩', () => {
  store().startAiGame({ heroId: 'xiangyu', boss: 'yuji', color: C.RED, difficulty: 'normal', campaign: true });
  const id = games()[0].id;
  store().play(move(2, 6, 2, 4));
  store().playAi(board(), move(1, 0, 2, 2));
  store().play(move(2, 4, 2, 3));
  expect(board().decisions?.[0].kind).toBe('discard');
  store().initializeGame();
  expect(store().resumeGame(id)).toBe(true);
  expect(board()).toMatchObject({ currentPlayer: C.BLACK, turnOwner: C.RED });
  expect(store().playAi(board(), { type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-pawn-15'] } })).toBe(true);
  store().playAi(board(), { type: 'skip' });
  store().initializeGame();
  expect(store().resumeGame(id)).toBe(true);
  expect(store().selectedPiece?.id).toBe('red-pawn-12');
  expect(store().entries.map(e => e.title).slice(-2)).toEqual(['忠贞', '跳过花魂']);
  store().undoLastMove();
  expect(store().actions).toHaveLength(2);
  expect(games()[0]).toMatchObject({ id, undos: 1 });
  store().initializeGame();
  expect(store().resumeGame(id)).toBe(true);
  store().undoLastMove();
  expect(games()[0]).toMatchObject({ id, undos: 0, record: { actions: [] } });
  store().surrender();
  expect(games()).toHaveLength(1);
  expect(replayRecord(games()[0].record)?.frames.at(-1)?.winner).toBe(C.BLACK);
  expect(usePlayer.getState().battles.games).toBe(1);
  store().initializeGame();
  expect(store().resumeGame(id)).toBe(false);
  expect(usePlayer.getState().pending).toHaveLength(0);
});

it('续接舞剑的第二个目标后清空选子，允许继续走兵', () => {
  store().selectHero('player1', getHeroById('fankuai')!);
  store().selectHero('player2', getHeroById('xiangyu')!);
  store().useSkill('fankuai_wujian');
  store().pickSquare({ x: 1, y: 9 });
  store().initializeGame();
  expect(store().resumeGame(games()[0].id)).toBe(true);
  expect(store().picker?.chosen).toHaveLength(1);
  store().pickSquare({ x: 1, y: 0 });
  expect(store().picker).toBeNull();
  expect(store().selectedPiece).toBeNull();
  expect(store().play(move(4, 6, 4, 5))).toBe(true);
  expect(store().entries.map(e => e.title)).toEqual(['舞剑', '兵五进一']);
});

it('终局悔棋撤回历史结果和统计，改走后仍只占一个位置', () => {
  store().selectHero('player1', getHeroById('xiangyu')!);
  store().selectHero('player2', getHeroById('liubang')!);
  const id = games()[0].id;
  for (const action of [move(1, 7, 4, 7), move(0, 3, 0, 4), move(4, 7, 4, 3), move(3, 0, 4, 1), move(4, 3, 4, 0)]) {
    expect(store().play(action)).toBe(true);
  }
  expect(games()[0].record.end?.winner).toBe(C.RED);
  expect(usePlayer.getState().battles.captures.local.cannon).toBe(1);
  store().undoLastMove();
  expect(games()[0].record.end).toBeUndefined();
  expect(usePlayer.getState().battles.captures.local.cannon).toBe(0);
  expect(games()[0].record.actions).toHaveLength(4);
  store().surrender();
  expect(games()[0]).toMatchObject({ id, record: { end: { endReason: '红方认输', winner: C.BLACK } } });
  expect(games()).toHaveLength(1);
});

it('联机重复终局不重复保存，撤销终局时移除该记录，观战不入库', () => {
  const id = localId();
  const actions = [move(1, 7, 4, 7)];
  const game = replayRecord({ ...classic, actions })!.frames[1];
  const end = { ...game, gamePhase: GamePhase.GAME_OVER, winner: C.RED };
  store().connectToRoom('secret', C.RED);
  store().updateGameState(end, [], actions, id);
  const first = games()[0];
  store().updateGameState(end, [], actions, id);
  expect(games()[0]).toBe(first);
  expect(localStorage.getItem(key)).not.toContain('secret');
  store().updateGameState(game, [], actions, id);
  expect(games()).toHaveLength(0);
  store().connectToRoom('secret', null);
  store().updateGameState(end, [], actions, id);
  expect(games()).toHaveLength(0);
  expect(store().entries).toHaveLength(1);
});

it('已完成和未完成分别保留最近记录，删除不影响其他棋谱，档案切换隔离', () => {
  for (let i = 0; i < 36; i++) {
    saveGame({ id: localId(), record: classic });
    saveGame({ id: localId(), record: { ...classic, end: { endReason: '协议和棋' } } });
  }
  expect(games().filter(g => g.record.end)).toHaveLength(archiveLimits.finished);
  expect(games().filter(g => !g.record.end)).toHaveLength(archiveLimits.unfinished);
  const saved = games()[1];
  forgetGame(games()[0].id);
  expect(games()[0]).toBe(saved);
  expect(localStorage.getItem(key)).not.toContain(usePlayer.getState().key);
  usePlayer.setState({ key: 'a'.repeat(64), emailBound: true });
  expect(games()[0]).toBe(saved);
  usePlayer.setState({ archiveId: localId() });
  expect(games()).toHaveLength(0);
  expect(store().resumeGame(saved.id)).toBe(false);
});

it('写入失败时保留页面内存档，不打断行棋，下一次操作可恢复写入', () => {
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  store().startClassicGame();
  expect(store().play(move(4, 6, 4, 5))).toBe(true);
  expect(useArchive.getState().persistent).toBe(false);
  const id = games()[0].id;
  set.mockRestore();
  store().initializeGame();
  expect(store().resumeGame(id)).toBe(true);
  expect(useArchive.getState().persistent).toBe(true);
  expect(JSON.parse(localStorage.getItem(key)!).games[0].record).toEqual(makeRecord(board(), store().actions));
});

it('损坏条目不影响其他棋局，非法棋谱不能覆盖首页或触发战绩', () => {
  store().startClassicGame();
  store().initializeGame();
  const valid = games()[0];
  const bad = { ...valid, id: localId(), record: { ...classic, actions: [move(0, 0, 8, 9)] } };
  localStorage.setItem(key, JSON.stringify({ owner: usePlayer.getState().archiveId, games: [null, bad, valid] }));
  window.dispatchEvent(new StorageEvent('storage', { key }));
  expect(games()).toHaveLength(2);
  expect(store().resumeGame(bad.id)).toBe(false);
  expect(board().gamePhase).toBe(GamePhase.HERO_SELECTION);
  expect(store().resumeGame(valid.id)).toBe(true);
});
