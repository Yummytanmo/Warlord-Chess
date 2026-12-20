import { chatHistoryLimit, type ChatMessage, type ChatSnapshot } from '../src/lib/multiplayer/chat.js';
import type { RoomCommand } from '../src/lib/multiplayer/protocol.js';
import type { RoomResult } from '../src/types/multiplayer.js';
import { hash, type RoomData } from './roomManager.js';
import type { RoomStore } from './roomStore.js';

type ChatCommand = Extract<RoomCommand, { op: 'chat' }>;
type Watcher = NonNullable<Extract<RoomCommand, { op: 'spectate' }>['watcher']>;
type Viewer = { id: string; tab: string; seen: number };
export interface SocialData {
  serial: number; // Includes heartbeat writes, invisible to clients.
  version: number;
  watchers: Viewer[];
  messages: ChatMessage[];
}

const empty: SocialData = { serial: 0, version: 0, watchers: [], messages: [] };
const count = (watchers: Viewer[]) => new Set(watchers.map(w => w.id)).size;
const online = (state: SocialData, now: number) => state.watchers.filter(w => now - w.seen < 45_000);
const publicId = (roomId: string, sender: ChatCommand['sender']) =>
  hash(roomId + ('sessionId' in sender ? ':seat:' + sender.sessionId : ':watch:' + sender.viewerId)).slice(0, 16);

function snapshot(state: SocialData, self: string): ChatSnapshot {
  return { self, version: state.version, viewers: count(state.watchers), messages: state.messages, serverTime: Date.now() };
}

// Only called after verifying the seat or the room's spectator policy. Old clients stay read-only.
export async function syncChat(store: RoomStore, room: Pick<RoomData, 'id' | 'topic' | 'revision'>,
  social: SocialData | undefined, cursor: number | undefined, sender: Watcher | { sessionId: string } | undefined,
  realtime: boolean): Promise<ChatSnapshot | undefined> {
  if (!sender || cursor === undefined) return;
  const self = publicId(room.id, sender);
  const watcher = 'viewerId' in sender ? sender : undefined;
  let state = social ?? empty;
  for (let attempt = 0; attempt < 4; attempt++) {
    const now = Date.now();
    let watchers = online(state, now);
    let dirty = watchers.length !== state.watchers.length;
    if (watcher) {
      const tab = hash(watcher.tabId);
      const current = watchers.find(w => w.id === self && w.tab === tab);
      if (watcher.leaving && current) {
        watchers = watchers.filter(w => w !== current);
        dirty = true;
      } else if (!watcher.leaving && (!current || now - current.seen >= 12_000)) {
        if (current) watchers = watchers.filter(w => w !== current);
        if (watchers.length < 256) {
          watchers.push({ id: self, tab, seen: now });
          dirty = true;
        }
      }
    }
    if (!dirty) break;
    const changed = count(watchers) !== count(state.watchers);
    const next = { ...state, watchers, serial: state.serial + 1, version: state.version + Number(changed) };
    if (await store.saveSocial(room.id, room.revision, next, changed && realtime ? room.topic : undefined)) {
      state = next;
      break;
    }
    // A concurrent move or presence update won. Never retry with an unverified new seat.
    if (!watcher) return;
    const latest = await store.load(room.id);
    if (!latest?.data.allowSpectators || (!latest.data.lobby && latest.data.players.length !== 2)) return;
    room = latest.data;
    state = latest.social ?? empty;
  }
  return !watcher?.leaving && cursor !== state.version ? snapshot(state, self) : undefined;
}

export async function sendChat(store: RoomStore, { roomId, sender, message }: ChatCommand,
  realtime: boolean): Promise<RoomResult> {
  const self = publicId(roomId, sender);
  for (let attempt = 0; attempt < 5; attempt++) {
    const saved = await store.load(roomId);
    if (!saved || (!saved.data.lobby && saved.data.players.length !== 2)) return { success: false, error: '房间聊天暂不可用' };
    const { data } = saved;
    const state = saved.social ?? empty;
    const now = Date.now();
    const watchers = online(state, now);
    const seat = 'sessionId' in sender ? data.players.find(p => p.sessionHash === hash(sender.sessionId)) : undefined;
    const watching = 'viewerId' in sender && data.allowSpectators &&
      watchers.some(w => w.id === self && w.tab === hash(sender.tabId));
    if ((!seat?.isConnected || now - seat.lastSeen >= 45_000) && !watching) {
      return { success: false, error: '请重新连接房间后发言' };
    }

    const voice = message.kind === 'voice';
    const tooFast = state.messages.some(m =>
      (m.sender === self && now - m.at < 1000) ||
      (voice && m.content.kind === 'voice' && now - m.at < (m.sender === self ? 4000 : 1500)));
    if (tooFast) return { success: false, error: '发得太快了，请稍后再试' };

    const entry: ChatMessage = {
      id: state.version + 1, at: now, sender: self, role: seat?.color ?? 'spectator',
      name: seat?.displayName ?? '棋友 ' + self.slice(0, 4).toUpperCase(), content: message,
    };
    const next = { serial: state.serial + 1, version: entry.id, watchers,
      messages: [...state.messages, entry].slice(-chatHistoryLimit) };
    if (await store.saveSocial(roomId, data.revision, next, realtime ? data.topic : undefined)) {
      return { success: true, yourColor: seat?.color ?? null, chat: snapshot(next, self) };
    }
  }
  return { success: false, error: '房间繁忙，请重试' };
}
