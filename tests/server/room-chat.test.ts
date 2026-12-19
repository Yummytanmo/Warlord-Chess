import { afterEach, expect, it, vi } from 'vitest';
import { roomService } from '../../server/roomService';
import { MemoryStore } from '../../server/roomStore';
import { commandSchema } from '@/lib/multiplayer/protocol';
import { chatHistoryLimit } from '@/lib/multiplayer/chat';
import type { RoomResult } from '@/types/multiplayer';
import { joined } from '../helpers/room-helpers';

afterEach(() => vi.useRealTimers());

const first = { viewerId: 'a'.repeat(32), tabId: 'b'.repeat(32) };
const second = { ...first, tabId: 'c'.repeat(32) };
const other = { ...second, viewerId: 'd'.repeat(32) };
const message = { kind: 'text', text: '看得过瘾' } as const;

function chat(result: RoomResult) {
  if (!result.success || !result.chat) throw Error('Missing chat');
  return result.chat;
}

async function setup(allowSpectators = true) {
  const store = new MemoryStore();
  const run = roomService(store);
  const { id: roomId } = joined(await run({ op: 'create', requestId: 'create', sessionId: 'red', allowSpectators }));
  const { revision } = joined(await run({ op: 'join', roomId, sessionId: 'black' }));
  const watch = (watcher: typeof first, leaving?: true) => run({
    op: 'spectate', roomId, revision: revision * 4, chatVersion: -1, watcher: { ...watcher, leaving },
  });
  const read = (chatVersion = -1) => run({ op: 'sync', roomId, sessionId: 'red', revision, chatVersion });
  return { store, run, roomId, watch, read, revision };
}

it('观战跨标签去重，退出只移除当前标签，断线自动清理，不续期或抢占棋局版本', async () => {
  vi.useFakeTimers();
  const { watch, store, read, roomId, run } = await setup();
  const before = await store.load(roomId);
  const initial = chat(await watch(first));
  expect(initial.viewers).toBe(1);
  expect(chat(await watch(second))).toEqual(initial);
  expect(chat(await watch(first, true).then(() => read())).viewers).toBe(1);
  expect(chat(await watch(other)).viewers).toBe(2);
  expect((await read()).success).toBe(true);
  await watch(second, true);
  expect(chat(await read()).viewers).toBe(1);
  vi.advanceTimersByTime(44_000);
  expect(chat(await watch(other)).viewers).toBe(1);
  vi.advanceTimersByTime(45_000);
  expect(await run({ op: 'chat', roomId, sender: other, message })).toMatchObject({ success: false });
  const after = await store.load(roomId);
  expect(after?.data).toEqual(before?.data);
  expect(after?.generation).toBe(before?.generation);
  expect(after?.expires).toBe(before?.expires);
  expect(chat(await read()).viewers).toBe(0);
});

it('无观战许可、无在线观众身份或丢失座位时不能发言，私密房间仍可双方聊天', async () => {
  const { roomId, run, watch, read, revision } = await setup(false);
  expect(await watch(first)).toMatchObject({ success: false });
  for (const sender of [first, { sessionId: 'stranger' }]) {
    expect(await run({ op: 'chat', roomId, message, sender })).toMatchObject({ success: false });
  }
  const sent = await run({ op: 'chat', roomId, message, sender: { sessionId: 'black' } });
  expect(chat(sent).messages[0]).toMatchObject({ role: 'black', content: message });
  expect(await read(chat(sent).version)).toEqual({ success: true, yourColor: 'red' });
  await run({ op: 'leave', roomId, revision, sessionId: 'red' });
  expect(await run({ op: 'chat', roomId, message, sender: { sessionId: 'red' } })).toMatchObject({ success: false });
});

it('观众只收到公开身份，文字和语音分别限频，不能伪造其他标签的观众身份', async () => {
  vi.useFakeTimers();
  const { watch, run, roomId, read } = await setup();
  const self = chat(await watch(first)).self;
  const say = (sender = first) => run({ op: 'chat', sender, message, roomId });
  expect((await say(second)).success).toBe(false);
  const firstMessage = chat(await say());
  expect(firstMessage.messages[0]).toMatchObject({ sender: self, role: 'spectator', content: message });
  expect((await say()).success).toBe(false);
  const voice = { kind: 'voice', voice: 'hello' } as const;
  vi.advanceTimersByTime(1000);
  expect((await run({ op: 'chat', sender: first, message: voice, roomId })).success).toBe(true);
  expect((await run({ op: 'chat', sender: { sessionId: 'red' }, message: voice, roomId })).success).toBe(false);
  vi.advanceTimersByTime(2000);
  expect((await run({ op: 'chat', sender: first, message: voice, roomId })).success).toBe(false);
  for (let i = 0; i < chatHistoryLimit; i++) {
    vi.advanceTimersByTime(1000);
    if (i % 10 === 0) await watch(first);
    expect((await say()).success).toBe(true);
  }
  const result = chat(await read());
  expect(result.messages).toHaveLength(chatHistoryLimit);
  expect(result.messages[0].id).toBeGreaterThan(firstMessage.messages[0].id);
  expect(JSON.stringify(result)).not.toMatch(/session|viewerId|watchers|tabId|a{32}|b{32}/);
});

it('发言只接受合法的单行文字、预置语音和表情，不接收客户端自报身份、外部音频或房间码', async () => {
  const { roomId } = await setup();
  const cmd = { op: 'chat', roomId, message, sender: first };
  expect(commandSchema.safeParse(cmd).success).toBe(true);
  for (const extra of [{ roomId: '123456' }, { role: 'red' }, { sender: { ...first, sessionId: 'red' } },
    { message: { kind: 'voice', voice: 'https://example.test' } }, { message: { kind: 'emoji', emoji: 'x' } },
    ...['  ', '\u200b', 'a\nb', 'a\u0000b', 'a'.repeat(121), '\ud800'].map(text => ({ message: { kind: 'text', text } }))]) {
    expect(commandSchema.safeParse({ ...cmd, ...extra }).success).toBe(false);
  }
});
