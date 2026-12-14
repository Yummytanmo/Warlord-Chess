import toast from 'react-hot-toast';
import { GamePhase } from '@/types/game';
import { ROOM_PATH, type GameAction, type RealtimeConfig, type RoomResult } from '@/types/multiplayer';
import type { RoomCommand } from './protocol';
import { getIdentity } from './sessionUtils';

export class RoomCreationError extends Error {}
export type CreationStage = '连接中…' | '重连中…' | '创建中…' | '加入中…';

async function post(command: RoomCommand, signal: AbortSignal): Promise<RoomResult> {
  const response = await fetch(ROOM_PATH, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(command), signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (response.status >= 500) throw new Error('Service unavailable');
  return response.json();
}

export async function createRoom(signal: AbortSignal, progress: (stage: CreationStage) => void, code?: string) {
  if (!navigator.onLine) throw new RoomCreationError('浏览器已离线，请联网后重试。');
  const requestId = crypto.getRandomValues(new Uint32Array(4)).join('-');
  const identity = getIdentity();
  const command: RoomCommand = code ? { op: 'join', roomId: code, ...identity } : { op: 'create', requestId, ...identity };
  progress(code ? '加入中…' : '创建中…');
  for (let i = 0; i < 2; i++) {
    const result = await post(command, signal).catch(() => null);
    signal.throwIfAborted();
    if (result?.success && result.room) return result.room.id;
    if (result && !result.success) {
      throw new RoomCreationError(result.error === 'room_not_found' ? '房间码无效、已满或已过期' : result.error);
    }
    if (!navigator.onLine) throw new RoomCreationError('浏览器已离线，请联网后重试。');
    if (!i) {
      progress('重连中…');
      await new Promise(resolve => setTimeout(resolve, 700));
      signal.throwIfAborted();
    }
  }
  throw new RoomCreationError('联机服务暂不可用，请稍后重试。');
}

type Joined = Extract<RoomResult, { success: true }>;
let active: ((action: GameAction) => Promise<void>) | undefined;
export function sendAction(action: GameAction) {
  return active?.(action);
}

// Broadcasts only invalidate the cache. Only the HTTPS handler can return a new board.
async function subscribe(config: RealtimeConfig, signal: AbortSignal, wake: () => void, status: (online: boolean) => void) {
  const { RealtimeClient } = await import('@supabase/realtime-js');
  if (signal.aborted) return;
  const url = config.url.replace(/^http/, 'ws').replace(/\/$/, '');
  const client = new RealtimeClient(url + '/realtime/v1', { params: { apikey: config.key } });
  signal.addEventListener('abort', () => { void client.removeAllChannels(); }, { once: true });
  client.channel(config.topic)
    .on('broadcast', { event: 'changed' }, wake)
    .subscribe(state => status(state === 'SUBSCRIBED'));
}

export function watchRoom(roomId: string, update: (result: Joined) => void, onError: (reason: string) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  const identity = getIdentity();
  let revision = 0;
  let synced = false;
  let realtime = false;
  let inLobby = true;
  let timer: ReturnType<typeof setTimeout>;
  let polling = false;
  let again = false;
  let sending = false;
  let failures = 0;

  function accept(result: Joined) {
    failures = 0;
    synced = true;
    onError('');
    if (!result.room || result.room.revision <= revision) return;
    revision = result.room.revision;
    inLobby = result.room.gameState.gamePhase === GamePhase.HERO_SELECTION;
    update(result);
  }

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!signal.aborted) timer = setTimeout(poll, delay);
  }

  function wake() {
    if (polling) again = true;
    else schedule(50);
  }

  function disconnected() {
    synced = false;
    onError('连接中断，正在尝试重连…');
  }

  async function poll() {
    if (signal.aborted || polling) return;
    polling = true;
    again = false;
    try {
      const result = await post(revision
        ? { op: 'sync', ...identity, roomId, revision }
        : { op: 'join', ...identity, roomId }, signal);
      if (signal.aborted) return;
      if (!result.success) {
        onError(result.error);
        controller.abort();
        return;
      }
      accept(result);
      if (result.realtime) {
        void subscribe(result.realtime, signal, wake, online => {
          realtime = online;
          wake();
        }).catch(() => { realtime = false; });
      }
    } catch {
      if (!signal.aborted) {
        failures++;
        disconnected();
      }
    } finally {
      polling = false;
      // A guest can arrive before the host's first subscription is ready.
      const interval = document.hidden ? 5000 : !realtime ? 1000 : inLobby ? 1500 : 8000;
      const delay = failures ? Math.min(1000 * 2 ** failures, 10000) : interval;
      schedule(again ? 50 : delay);
    }
  }

  active = async action => {
    if (signal.aborted || !synced) return void toast.error('连接已断开，正在尝试重连');
    if (sending) return;
    sending = true;
    try {
      const result = await post({ op: 'act', ...identity, roomId, action, revision }, signal);
      if (signal.aborted) return;
      if (result.success) accept(result);
      else {
        toast.error(result.error);
        wake();
      }
    } catch {
      if (!signal.aborted) {
        disconnected();
        wake();
      }
    } finally {
      sending = false;
    }
  };
  window.addEventListener('online', wake, { signal });
  window.addEventListener('offline', disconnected, { signal });
  document.addEventListener('visibilitychange', wake, { signal });
  schedule(0);
  return () => {
    controller.abort();
    clearTimeout(timer);
    active = undefined;
  };
}
