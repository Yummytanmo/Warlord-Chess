import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryBoard, leaderboard } from '../../server/leaderboard';
import { PostgresBoard } from '../../server/boardStore';
import { digest } from '../../server/emailAuth';

const login = { op: 'wechatLogin', name: '棋友', key: 'a'.repeat(64), code: 'temporary+code', link: false };
const mock = vi.fn();
function reply(openid = 'private-openid') {
  mock.mockResolvedValueOnce(Response.json({ openid, session_key: 'private-session-key' }));
}

describe('微信小游戏登录', () => {
  beforeEach(() => {
    vi.stubEnv('WX_APP_ID', 'wx_test_app');
    vi.stubEnv('WX_APP_SECRET', 'private-secret');
    mock.mockReset();
    vi.stubGlobal('fetch', mock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('只接受临时凭证，缺少配置时关闭入口', async () => {
    const store = new MemoryBoard();
    for (const patch of [{ openid: 'user' }, { code: '' }, { code: ' '.repeat(30) }, { session_key: 'x' }]) {
      expect(await leaderboard(store, { ...login, ...patch })).toHaveProperty('error');
    }
    vi.stubEnv('WX_APP_SECRET', '');
    expect(await leaderboard(store, login)).toMatchObject({ error: expect.stringContaining('尚未启用') });
    expect(mock).not.toHaveBeenCalled();
  });

  it('微信校验失败、缺少会话密钥、网络异常都不发放设备凭证或泄露信息', async () => {
    const store = new MemoryBoard();
    for (const data of [{ errcode: 40029, errmsg: 'private' }, { openid: 'private' }, { errcode: 40226, openid: 'private', session_key: 'test' }]) {
      mock.mockResolvedValueOnce(Response.json(data));
      expect(await leaderboard(store, login)).toEqual({ error: expect.not.stringContaining('private') });
    }
    mock.mockRejectedValueOnce(new Error('private-secret'));
    expect(await leaderboard(store, login)).toEqual({ error: expect.not.stringContaining('private') });
  });

  it('同一微信跨设备找回原档案与外观，按 AppID 隔离设备凭证', async () => {
    const store = new MemoryBoard();
    reply();
    const first = await leaderboard(store, login);
    const [url, options] = mock.mock.calls[0];
    expect(url.origin + url.pathname).toBe('https://api.weixin.qq.com/sns/jscode2session');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      appid: 'wx_test_app', secret: 'private-secret', js_code: login.code, grant_type: 'authorization_code',
    });
    expect(options.redirect).toBe('error');
    expect(JSON.stringify(first)).not.toContain('private');
    expect(first).toMatchObject({ wechatBound: true, emailBound: false, linkedCurrent: true });
    if (!('key' in first)) throw Error('登录失败');
    expect(await leaderboard(store, { op: 'equip', key: first.key, skin: 'jade' })).toEqual({ ok: true });
    const other = { ...login, code: 'new-code', key: 'b'.repeat(64) };
    reply();
    const second = await leaderboard(store, other);
    expect(second).toMatchObject({ libraryId: first.libraryId, linkedCurrent: false, pieceSkin: 'jade' });
    expect(second).not.toHaveProperty('key', first.key);
    await leaderboard(store, { op: 'logout', key: first.key });
    expect(await store.device(digest(first.key))).toBeUndefined();
    vi.stubEnv('WX_APP_ID', 'wx_other_app');
    reply();
    expect(await leaderboard(store, other)).not.toHaveProperty('libraryId', first.libraryId);
  });

  it('既有邮箱档案须显式绑定，已有微信绑定不可覆盖或挪给另一人', async () => {
    const store = new MemoryBoard();
    const guest = digest(login.key);
    const device = 'd1_' + 'c'.repeat(64);
    await store.signIn({ kind: 'bind', guest, hash: 'email', name: '老玩家' }, digest(device));
    expect(await leaderboard(store, { ...login, link: true })).toHaveProperty('error');
    expect(mock).not.toHaveBeenCalled();
    reply();
    expect(await leaderboard(store, login)).toHaveProperty('error');
    reply();
    expect(await leaderboard(store, { ...login, key: device, link: true })).toMatchObject({
      wechatBound: true, emailBound: true, name: '老玩家', linkedCurrent: true,
    });
    reply('different');
    expect(await leaderboard(store, { ...login, key: device, link: true })).toHaveProperty('error');
    const other = 'd1_' + 'b'.repeat(64);
    await store.signIn({ kind: 'bind', guest: 'other', hash: 'other-email', name: '棋友' }, digest(other));
    reply();
    expect(await leaderboard(store, { ...login, key: other, link: true })).toHaveProperty('error');
    expect(await store.emailOwner('email')).toBe(guest);
    expect(await store.signIn({ kind: 'login', hash: 'email' }, 'new-device')).toBe(guest);
  });

  const url = process.env.TEST_POSTGRES_URL;
  it.runIf(url)('PostgreSQL 并发登录只建立一个微信档案，可在新设备恢复棋子外观', async () => {
    const store = new PostgresBoard(url!, true);
    const identity = crypto.randomUUID();
    const key = () => crypto.randomUUID().replaceAll('-', '').repeat(2);
    try {
      reply(identity);
      reply(identity);
      const [a, b] = await Promise.all([1, 2].map(i =>
        leaderboard(store, { ...login, code: 'temp-' + i, key: key() })));
      if (!('key' in a) || !('key' in b)) throw Error('并发登录失败');
      expect(a.libraryId).toBe(b.libraryId);
      expect(a.key).not.toBe(b.key);
      expect(await leaderboard(store, { op: 'equip', key: a.key, skin: 'jade' })).toEqual({ ok: true });
      expect(await leaderboard(store, { op: 'profile', key: b.key })).toMatchObject({ wechatBound: true, pieceSkin: 'jade' });
    } finally {
      await store.close();
    }
  });

  it('头像仅可在登录设备上传，不接受外链和超大缩略图，可删除', async () => {
    const store = new MemoryBoard();
    reply();
    const first = await leaderboard(store, login);
    if (!('key' in first)) throw Error('登录失败');
    const command = { op: 'avatar', key: first.key };
    const profile = () => leaderboard(store, { op: 'profile', key: first.key });
    for (const avatar of ['https://example.com/x', 'data:image/jpeg;base64,AAAA', 'x'.repeat(66000)]) {
      expect(await leaderboard(store, { ...command, avatar })).toHaveProperty('error');
    }
    expect(await leaderboard(store, { ...command, avatar: null, key: login.key })).toHaveProperty('error');
    const marker = 'data:image/jpeg;base64,';
    // The server checks the JPEG frame dimensions without decompressing an image.
    const jpeg = Buffer.from('ffd8ffc0000b080090009001011100ffda0008010100003f0010101010101010101010ffd9', 'hex');
    const avatar = marker + jpeg.toString('base64');
    jpeg.writeUInt16BE(2000, 7);
    expect(await leaderboard(store, { ...command, avatar: marker + jpeg.toString('base64') })).toHaveProperty('error');
    expect(await leaderboard(store, { ...command, avatar })).toEqual({ ok: true });
    expect(await profile()).toMatchObject({ avatar });
    expect(await leaderboard(store, { op: 'profile', key: login.key })).toMatchObject({ avatar: null });
    expect(await leaderboard(store, { op: 'profile', key: 'b'.repeat(64) })).not.toHaveProperty('avatar', avatar);
    expect(await leaderboard(store, { ...command, avatar: null })).toEqual({ ok: true });
    expect(await profile()).toMatchObject({ avatar: null });
  });
});
