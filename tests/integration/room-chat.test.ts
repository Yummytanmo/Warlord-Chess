import { expect, it } from 'vitest';
import { joined, useTestServer } from '../helpers/room-helpers';

const { connect } = useTestServer();

it('两台服务同时写入聊天和选将，棋手与观众按独立版本增量同步', async () => {
  const red = connect('red'), black = connect('black', 1);
  const { id: roomId } = joined(await red.send({
    op: 'create', sessionId: 'red', requestId: crypto.randomUUID(), allowSpectators: true, displayName: '弈客',
  }));
  const lobby = joined(await black.join(roomId));
  await red.sync();
  const watcher = { viewerId: '1'.repeat(32), tabId: '2'.repeat(32) };
  const viewer = connect('viewer', 1);
  const watch = { op: 'spectate', roomId, watcher, revision: lobby.revision * 4, chatVersion: -1 } as const;
  const initial = await viewer.send(watch);
  expect(initial).toMatchObject({ success: true, chat: { viewers: 1, messages: [] } });
  const results = await Promise.all([
    red.act({ type: 'select', heroId: 'liubang' }),
    red.send({ op: 'chat', roomId, sender: { sessionId: 'red' }, message: { kind: 'voice', voice: 'hello' } }),
    black.send({ op: 'chat', roomId, sender: { sessionId: 'black' }, message: { kind: 'text', text: '  你好  ' } }),
    viewer.send({ op: 'chat', roomId, sender: watcher, message: { kind: 'emoji', emoji: '😄' } }),
  ]);
  for (const result of results) expect(result.success).toBe(true);
  const sync = { op: 'sync', roomId, sessionId: 'red', revision: lobby.revision + 1, chatVersion: 1 } as const;
  const update = await red.send(sync);
  if (!update.success || !update.chat) throw Error('No chat');
  expect(update.room).toBeUndefined();
  expect(update.chat.messages).toHaveLength(3);
  expect(update.chat.messages).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: 'red', name: '弈客', content: { kind: 'voice', voice: 'hello' } }),
    expect.objectContaining({ role: 'black', content: { kind: 'text', text: '你好' } }),
    expect.objectContaining({ role: 'spectator', content: { kind: 'emoji', emoji: '😄' } }),
  ]));
  const observed = await viewer.send(watch);
  expect(observed).toMatchObject({ room: { revision: sync.revision * 4 }, chat: { messages: update.chat.messages } });
  expect(joined(observed).gameState.players[0].hero.id).toBe('liubang');
  expect(JSON.stringify(observed)).not.toMatch(/sessionHash|tabId|viewerId/);
  expect(await viewer.send({ ...watch, revision: sync.revision * 4, chatVersion: update.chat.version }))
    .toEqual({ success: true, yourColor: null });
  expect(await red.send({ ...sync, chatVersion: update.chat.version })).toEqual({ success: true, yourColor: 'red' });
});
