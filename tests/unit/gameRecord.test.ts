import { expect, it } from 'vitest';
import { GameManager } from '@/lib/gameManager';
import { makeRecord, replayRecord, type GameRecord } from '@/lib/gameRecord';
import { GamePhase, PlayerColor as C, type SkillTarget } from '@/types/game';
import type { BoardAction } from '@/types/multiplayer';

const square = (key: string) => ({ x: 'ABCDEFGHI'.indexOf(key[0]), y: Number(key[1]) });
const move = (from: string, to: string): BoardAction => ({ type: 'move', from: square(from), to: square(to) });
const skill = (skillId: string, target?: SkillTarget): BoardAction => ({ type: 'skill', skillId, target });
const skip: BoardAction = { type: 'skip' };
const classic: GameRecord = { mode: 'classic', red: '', black: '', actions: [] };
const warlord: GameRecord = { mode: 'warlord', red: 'xiangyu', black: 'liubang', heroRulesVersion: 2, actions: [] };

it('经典棋谱按双方视角记谱，重放后可继续悔棋，开局和各步棋盘互不影响', () => {
  const game = new GameManager();
  const actions = [move('B7', 'E7'), move('B0', 'C2'), move('E7', 'E3')];
  const { frames, entries } = replayRecord({ ...classic, actions }, game)!;
  expect(entries.map(e => e.title)).toEqual(['炮八平五', '马2进3', '炮五进四']);
  expect(entries.map(e => e.moveNumber)).toEqual([1, 2, 3]);
  expect(entries[2].detail).toContain('吃卒');
  expect(frames).toHaveLength(4);
  expect(frames[0].board.getPiece(square('B7'))?.type).toBe('cannon');
  expect(frames[3].board.getPiece(square('E3'))?.color).toBe(C.RED);
  expect(game.undoLastMove(frames[3])).toBe(frames[2]);
  expect(game.undoLastMove(frames[2])).toBe(frames[1]);
  expect(JSON.parse(JSON.stringify(makeRecord(frames[3], actions)))).toEqual({ ...classic, actions });
});

it('背水被忠贞和花魂打断时，分清操作方和回合归属，跳过与技能不增加步数', () => {
  const actions = [
    move('C6', 'C4'), move('B0', 'C2'), move('C4', 'C3'),
    skill('yuji_zhongzhen', { pieceIds: ['black-pawn-15'] }), skip, skip,
    move('I0', 'I1'), move('C3', 'C2'),
    skill('yuji_zhongzhen', { pieceIds: ['black-horse-7'] }),
    skill('yuji_huahun', { position: square('H0') }), move('C2', 'D2'),
  ];
  const { frames, entries } = replayRecord({ ...warlord, black: 'yuji', actions })!;
  expect(entries[0].detail).toContain('背水');
  expect(entries[2].detail).toContain('忠贞');
  expect(entries[3]).toMatchObject({ index: 4, turn: 3, color: C.BLACK, owner: C.RED, title: '忠贞' });
  expect(entries[3].detail).toContain('黑卒 I3');
  expect(entries[4].title).toBe('跳过花魂');
  expect(entries[5]).toMatchObject({ title: '跳过背水', turn: 3, color: C.RED });
  expect(entries.slice(7).map(e => e.turn)).toEqual([5, 5, 5, 5]);
  expect(entries[9].detail).toContain('H0 种马花');
  expect(entries[10].detail).toContain('背水');
  expect(entries.map(e => e.moveNumber)).toEqual([1, 2, 3, undefined, undefined, undefined, 4, 5, undefined, undefined, 6]);
  expect(frames[10].flowers?.[0].position).toEqual(square('H0'));
  expect(frames[11].board.getPiece(square('D2'))?.type).toBe('pawn');
  const saved = makeRecord(frames[4], actions.slice(0, 4));
  const restored = replayRecord(JSON.parse(JSON.stringify(saved)))!.frames.at(-1)!;
  expect(restored.decisions?.[0].kind).toBe('plant');
  expect(restored.turnOwner).toBe(C.RED);
  expect(restored.currentPlayer).toBe(C.BLACK);
});

it('决胜后跳过运筹保留正常行动，回合结束才换手', () => {
  const actions = [skill('zhangliang_juesheng'), move('E9', 'E8'), skip, move('A6', 'A5'), move('E3', 'E4'), skip];
  const { entries } = replayRecord({ ...warlord, red: 'zhangliang', black: 'hanxin', actions })!;
  expect(entries[2]).toMatchObject({ title: '跳过运筹', detail: '红方继续本回合', turn: 1 });
  expect(entries[3]).toMatchObject({ color: C.RED, turn: 1 });
  expect(entries[5]).toMatchObject({ title: '结束回合', detail: '转入红方回合', turn: 2 });
});

it('点兵消耗、落点与用兵交换位置都出现在棋谱中', () => {
  const actions = [
    skill('hanxin_dianbing', { position: square('A6') }), move('B7', 'B0'),
    skill('hanxin_yongbing', { pieceIds: ['red-pawn-13', 'red-cannon-9'] }),
  ];
  const { frames, entries } = replayRecord({ ...warlord, red: 'hanxin', actions })!;
  expect(entries[0].title).toBe('点兵');
  expect(entries[0].detail).toContain('红兵 A6');
  expect(entries[0].detail).toContain('兵符 2→1');
  expect(entries[2].title).toBe('用兵');
  expect(entries[2].detail).toContain('红炮 B0→E6');
  expect(entries[2].detail).toContain('红兵 E6→B0');
  expect(frames[3].markers?.red).toBe(1);
});

it('满五符清线时按落点记录同一步被移除的车，并可接着布兵', () => {
  const actions = [
    move('A9', 'A3'), skip, move('B0', 'C2'), move('A3', 'C3'), skip, move('I0', 'I1'),
    move('C3', 'E3'), skill('hanxin_dianbing', { position: square('E3') }),
  ];
  const { entries, frames } = replayRecord({ ...warlord, red: 'hanxin', actions })!;
  expect(entries[0].detail).toContain('益善兵符 2→3');
  expect(entries[6].detail).toContain('4→5→0');
  expect(entries[6].detail).toContain('点兵清线');
  expect(entries[6].detail).toContain('红车 E3');
  expect(frames[7].board.getPiece(square('E3'))).toBeNull();
  expect(frames[8].board.getPiece(square('E3'))?.type).toBe('pawn');
  expect(frames[8].decisions?.[0]).toMatchObject({ kind: 'deploy', left: 4 });
});

it('霸王越过马腿和护主挡下吃将都可追溯，未吃到将时不记吃将', () => {
  expect(replayRecord({ ...warlord, actions: [move('B9', 'D8')] })!.entries[0].detail).toContain('霸王');
  const actions = [move('B7', 'E7'), move('A3', 'A4'), skip, move('E7', 'E3'), move('D0', 'E1'), skip, move('E3', 'E0')];
  const { entries, frames } = replayRecord({ ...warlord, black: 'fankuai', actions })!;
  expect(entries[2].title).toBe('结束回合');
  expect(entries[6].detail).toContain('护主');
  expect(entries[6].detail.split(' · ')).not.toContain('吃将');
  expect(frames[7].board.getPiece(square('B7'))?.type).toBe('cannon');
  expect(frames[7].gamePhase).toBe(GamePhase.PLAYING);
});

it('吃将以规则结算为准，拒绝矛盾终局和结束后的操作', () => {
  const actions = [move('B7', 'E7'), move('A3', 'A4'), move('E7', 'E3'), move('D0', 'E1'), move('E3', 'E0')];
  const last = replayRecord({ ...warlord, actions })!.frames.at(-1)!;
  const record = makeRecord(last, actions);
  expect(record.end).toMatchObject({ winner: C.RED, endReason: '黑方将被吃掉' });
  expect(replayRecord(record)!.entries.at(-1)?.endReason).toBe(record.end?.endReason);
  expect(replayRecord({ ...record, end: { winner: C.BLACK } })).toBeNull();
  expect(replayRecord({ ...record, actions: [...actions, skip] })).toBeNull();
});

it('经典棋谱允许循环后续走，已按旧规判和的终局仍能复盘', () => {
  const cycle = [move('A9', 'A8'), move('A0', 'A1'), move('A8', 'A9'), move('A1', 'A0')];
  const actions = [...cycle, ...cycle, ...cycle];
  const ongoing = replayRecord({ ...classic, actions: [...actions, move('A6', 'A5')] })!;
  expect(ongoing.entries[11].endReason).toBeUndefined();
  expect(ongoing.frames[13].gamePhase).toBe(GamePhase.PLAYING);
  const old = { ...classic, actions, end: { endReason: '连续三次循环' } };
  const draw = replayRecord(old)!;
  expect(draw.entries[11].endReason).toBe('连续三次循环');
  expect(draw.frames[12].gamePhase).toBe(GamePhase.GAME_OVER);
  expect(draw.frames[12].winner).toBeUndefined();
  expect(replayRecord({ ...old, actions: cycle })).toBeNull();
  expect(replayRecord({ ...old, actions: [...actions, move('A6', 'A5')] })).toBeNull();
  expect(replayRecord({ ...old, end: { endReason: '双方无攻子' } })).toBeNull();
  expect(replayRecord({ ...old, end: { endReason: '连续 60 回合未吃子' } })).toBeNull();
  expect(replayRecord({ ...old, end: { endReason: '协议和棋' } })!.entries[11].endReason).toBe('协议和棋');
});

it('同样的 120 手无吃子棋谱，新局可以继续，旧局保留当时的和棋原因', () => {
  // Thirty distinct pairs of sorties avoid triggering the old repetition rule.
  const actions: BoardAction[] = [];
  for (const [r, toRed] of [['A9', 'A8'], ['A9', 'A7'], ['B9', 'C7'], ['B9', 'A7'], ['C9', 'E7'], ['C9', 'A7']]) {
    for (const [b, toBlack] of [['A0', 'A1'], ['A0', 'A2'], ['B0', 'C2'], ['B0', 'A2'], ['C0', 'E2']]) {
      actions.push(move(r, toRed), move(b, toBlack), move(toRed, r), move(toBlack, b));
    }
  }
  const record = { ...classic, actions };
  expect(replayRecord(record)!.frames[120].gamePhase).toBe(GamePhase.PLAYING);
  const end = { endReason: '连续 60 回合未吃子' };
  expect(replayRecord({ ...record, end })!.frames[120]).toMatchObject({ gamePhase: GamePhase.GAME_OVER, ...end });
});

it.each([
  [C.BLACK, undefined, '红方认输'],
  [undefined, undefined, '协议和棋'],
  [C.BLACK, C.RED, '红方超时'],
] as const)('零步终局无需编造操作 %s %s %s', (winner, timedOut, reason) => {
  const state = new GameManager().createNewGame('classic');
  const record = makeRecord({ ...state, gamePhase: GamePhase.GAME_OVER, winner, timedOut }, []);
  expect(record.end?.endReason).toBe(reason);
  const { frames, entries } = replayRecord(JSON.parse(JSON.stringify(record)))!;
  expect(frames).toHaveLength(1);
  expect(entries).toEqual([]);
  expect(frames[0]).toMatchObject({ gamePhase: GamePhase.GAME_OVER, winner, timedOut, endReason: reason, canUndo: false });
});

it('走子后的投降保持原棋谱长度，也允许非当前操作方投降', () => {
  const actions = [move('B7', 'E7')];
  const { frames, entries } = replayRecord({ ...classic, actions, end: { winner: C.BLACK } })!;
  expect(frames[0].gamePhase).toBe(GamePhase.PLAYING);
  expect(frames[1]).toMatchObject({ gamePhase: GamePhase.GAME_OVER, winner: C.BLACK, endReason: '红方认输' });
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({ title: '炮八平五', endReason: '红方认输' });
});

it('旧局按旧版技能和抵命成本重放，不把当前规则套到旧棋谱', () => {
  const actions = [skill('fankuai_wujian', { pieceIds: ['red-pawn-11', 'black-pawn-11'] })];
  const old = { ...warlord, red: 'fankuai', black: 'yuji', heroRulesVersion: 1, wenbieCost: 1, actions };
  const { frames } = replayRecord(old)!;
  expect(frames[1].board.getPiece(square('A6'))).toBeNull();
  expect(makeRecord(frames[1], actions)).toMatchObject(old);
  expect(replayRecord({ ...old, heroRulesVersion: 2 })).toBeNull();
});

it('损坏数据、未知版本、操作越权及不合法动作均不产生半份棋谱', () => {
  for (const invalid of [
    null, {}, { ...warlord, heroRulesVersion: 9 }, { ...warlord, wenbieCost: 3 },
    { ...warlord, red: 'unknown' }, { ...classic, red: 'hanxin' }, { ...classic, mode: 'other' },
    { ...classic, actions: [{ type: 'move', from: null }] }, { ...classic, actions: [move('A9', 'B8')] },
    { ...classic, actions: [move('A9', 'A8'), skip] }, { ...classic, actions: [{ type: 'surrender' }] },
    { ...classic, end: { timedOut: C.BLACK, winner: C.RED } }, { ...classic, end: { endReason: '黑方被将死' } },
    { ...warlord, actions: [skill('hanxin_dianbing', { position: square('A6') })] },
  ]) expect(replayRecord(invalid)).toBeNull();
});
