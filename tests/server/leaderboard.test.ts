import { afterAll, describe, expect, it } from 'vitest';
import { heroStages, nextStage, allStages, unlocked } from '@/lib/ai/campaign';
import { getAllHeroes } from '@/lib/heroes';
import { MemoryBoard, leaderboard } from '../../server/leaderboard';
import { PostgresBoard } from '../../server/boardStore';

const move = (x: number, y: number, tx: number, ty: number) => ({ type: 'move', from: { x, y }, to: { x: tx, y: ty } });
const actions = [move(1, 7, 4, 7), move(0, 3, 0, 4), move(4, 7, 4, 3), move(3, 0, 4, 1), move(4, 3, 4, 0)];
const longer = [move(8, 6, 8, 5), move(8, 3, 8, 4), ...actions];
const key = () => crypto.randomUUID().replaceAll('-', '').repeat(2);
const win = { op: 'win', key: key(), stage: 'liubang/xiangyu/normal', name: '棋友甲', actions };

describe('武将闯关', () => {
  it('七位武将独立闯三条路线，同一擂主按普通、困难、霸王依次解锁', () => {
    expect(allStages()).toHaveLength(63);
    for (const { id } of getAllHeroes()) {
      const route = heroStages(id);
      expect(route).toHaveLength(9);
      expect(route.filter(s => unlocked(s, {})).map(s => s.boss)).toEqual(['xiangyu', 'liubang', 'yuji']);
      const progress = { [route[0].key]: 15 };
      expect(nextStage(id, progress)).toBe(route[1]);
      expect(unlocked(route[2], progress)).toBe(false);
      expect(nextStage(id, Object.fromEntries(route.map(s => [s.key, 15])))).toBeUndefined();
    }
  });

  it('拒绝未获胜、越级、伪造成绩和已经结束的棋局追加操作', async () => {
    const store = new MemoryBoard();
    for (const patch of [
      { stage: 'liubang/xiangyu/novice' }, { stage: 'liubang/xiangyu/hard' }, { stage: 'wrong/yuji/normal' },
      { name: '<>' }, { key: 'short' }, { steps: 1 }, { actions: actions.slice(0, 4) },
      { actions: [move(0, 9, 4, 0)] }, { actions: [...actions, move(0, 4, 0, 5)] },
      { actions: [{ type: 'surrender' }] }, { actions: [{ type: 'skip' }, ...actions] },
    ]) {
      expect(await leaderboard(store, { ...win, ...patch })).toHaveProperty('error');
    }
    expect(await leaderboard(store, { op: 'board', key: win.key })).toMatchObject({ total: 0 });
  });

  it('重放虞姬忠贞结算，不把技能操作算作额外走子', async () => {
    const store = new MemoryBoard();
    const discard = (pawn: number) => ({ type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-pawn-' + pawn] } });
    const stage = 'liubang/yuji/normal';
    expect(await leaderboard(store, { ...win, stage })).toHaveProperty('error');
    const fight = [...actions.slice(0, 3), discard(11), actions[3], move(4, 3, 8, 3), discard(12),
      move(6, 3, 6, 4), move(8, 3, 4, 3), move(0, 0, 0, 1), actions[4]];
    expect(await leaderboard(store, { ...win, stage, actions: fight })).toHaveProperty('error');
    const sacrifice = { type: 'skill', skillId: 'yuji_wenbie', target: { pieceIds: ['black-pawn-14'] } };
    expect(await leaderboard(store, { ...win, stage, actions: [...fight, sacrifice] })).toEqual({ ok: true });
    expect(await leaderboard(store, { op: 'board', key: win.key })).toMatchObject({ progress: { [stage]: 9 } });
  });

  it('前五十名之外仍能查看个人名次', async () => {
    const store = new MemoryBoard();
    for (let i = 0; i < 52; i++) await store.record(String(i), '棋手' + i, allStages()[0], i + 1);
    const board = await store.read('50');
    expect(board.total).toBe(52);
    expect(board.rows).toHaveLength(50);
    expect(board.me?.rank).toBe(51);
  });
});

const url = process.env.TEST_POSTGRES_URL;
const boards = [new MemoryBoard(), ...(url ? [new PostgresBoard(url, true)] : [])];
afterAll(async () => {
  for (const board of boards) if (board instanceof PostgresBoard) await board.close();
});

for (const store of boards) {
  it(store.constructor.name + ' 按身份合并最佳步数、同名分榜、改名和武将筛选', async () => {
    const other = key();
    const board = (id: string, hero?: string) => leaderboard(store, { op: 'board', key: id, hero });
    expect(await leaderboard(store, { ...win, stage: 'liubang/xiangyu/master' })).toHaveProperty('error');
    await Promise.all([actions, longer, actions].map(log => leaderboard(store, { ...win, actions: log })));
    expect(await leaderboard(store, { ...win, key: other, actions: longer })).toEqual({ ok: true });
    const full = await board(other);
    expect(full).toMatchObject({ total: 2, me: { rank: 2, name: '棋友甲', count: 1, steps: 7 } });
    expect(JSON.stringify(full)).not.toContain(win.key);
    expect(JSON.stringify(full)).not.toContain(other);
    expect(await leaderboard(store, { ...win, stage: 'liubang/xiangyu/hard' })).toEqual({ ok: true });
    expect(await leaderboard(store, { ...win, stage: 'liubang/xiangyu/master' })).toEqual({ ok: true });
    expect(await leaderboard(store, { ...win, stage: 'xiangyu/xiangyu/normal' })).toEqual({ ok: true });
    await leaderboard(store, { op: 'rename', key: win.key, name: ' <改名>  ' });
    expect(await board(win.key)).toMatchObject({ me: { rank: 1, count: 4, steps: 20, name: '改名' } });
    expect(await board(win.key, 'liubang')).toMatchObject({ me: { count: 3, steps: 15 } });
    expect(await board(other, 'xiangyu')).toMatchObject({ total: 1, rows: [{ mine: false }] });
    expect(await board(other, 'yuji')).toMatchObject({ total: 0, rows: [] });
  });
}

for (const store of boards) {
  it(store.constructor.name + ' 零通关也能恢复，多设备共享最佳步数，换码不退出其他设备', async () => {
    const first = key();
    const command = (op: string, token: string, args = {}) => leaderboard(store, { op, key: token, ...args });
    const issue = async (token: string) => {
      const result = await command('backup', token, { name: '云游客' });
      if (!('code' in result) || !result.code) throw Error('未生成恢复码');
      return result.code;
    };
    const code = await issue(first);
    expect(code).toMatch(/^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/);
    const login = await command('recover', key(), { code: code.toLowerCase().replaceAll('-', ' ') });
    expect(login).toMatchObject({ name: '云游客', progress: {}, backedUp: true });
    if (!('key' in login)) throw Error('未返回设备身份');
    expect(login.key).not.toBe(first);
    expect(await command('board', first)).not.toHaveProperty('me.rank');
    await command('rename', login.key, { name: '同一个人' });
    await leaderboard(store, { ...win, key: first });
    expect(await command('profile', login.key)).toMatchObject({ name: '同一个人', progress: { [win.stage]: 5 } });
    const next = await issue(login.key);
    expect(await command('recover', key(), { code })).toHaveProperty('error');
    const second = await command('recover', key(), { code: next });
    if (!('key' in second)) throw Error('恢复失败');
    expect(second).toMatchObject({ name: '同一个人', progress: { [win.stage]: 5 } });
    const board = await command('board', second.key);
    expect(board).toMatchObject({ me: { name: '同一个人', count: 1 } });
    for (const secret of [first, login.key, second.key, code, next]) expect(JSON.stringify(board)).not.toContain(secret);
    await command('logout', login.key);
    expect(await command('profile', login.key)).toHaveProperty('error');
    expect(await command('profile', second.key)).toMatchObject({ name: '同一个人' });
  });

  it(store.constructor.name + ' 微信首次绑定沿用游客成绩，网页和微信内登录共用账号，不信任客户端的身份声明', async () => {
    const original = key();
    await leaderboard(store, { ...win, key: original });
    const union = key(), web = key(), mobile = key();
    const login = (token: string, claims: string[]) =>
      leaderboard(store, { op: 'wechatFinish', name: '临时游客', key: token, code: 'unit', state: 'test' },
        { mode: 'qr', finish: async () => claims });
    expect(await leaderboard(store, { op: 'wechatFinish', key: key(), name: '甲', state: 's', code: 'c', openid: web })).toHaveProperty('error');
    expect(await login(original, [web, union])).toMatchObject({ wechat: true, name: win.name, progress: { [win.stage]: 5 } });
    const second = await login(key(), [mobile, union]);
    expect(second).toMatchObject({ name: win.name, wechat: true, progress: { [win.stage]: 5 } });
    if (!('key' in second)) throw Error('登录失败');
    expect(await login(second.key, [key()])).toHaveProperty('error');
    const same = key();
    const results = await Promise.all([login(key(), [same]), login(key(), [same])]);
    for (const entry of results) if (!('key' in entry)) throw Error('登录失败');
    expect(results[0]).toMatchObject({ wechat: true });
    const [one, two] = results.filter(entry => 'key' in entry);
    await leaderboard(store, { op: 'rename', key: one.key, name: '并发登录' });
    expect(await leaderboard(store, { op: 'profile', key: two.key })).toMatchObject({ name: '并发登录' });
    expect(await login(key(), [same, union])).toHaveProperty('error');
  });
}
