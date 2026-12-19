import toast from 'react-hot-toast';
import { GamePhase } from '@/types/game';
import { usePlayer } from '@/store/playerStore';
import { ROOM_PATH, type GameAction, type RealtimeConfig, type RoomResult, type RoomSettings } from '@/types/multiplayer';
import type { RoomCommand } from './protocol';
import { forgetMatch, getIdentity, rememberMatch, roomIdentity, savedMatch } from './sessionUtils';

export class RoomCreationError extends Error {}
export type CreationStage = '连接中…' | '重连中…' | '创建中…' | '加入中…';

function entryIdentity(identity = getIdentity()) {
  const player = usePlayer.getState();
  return player.emailBound ? { ...identity, playerKey: player.key } : identity;
}

async function post(command: RoomCommand, signal: AbortSignal): Promise<RoomResult> {
  const response = await fetch(ROOM_PATH, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(command), signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (response.status >= 500) throw new Error('Service unavailable');
  return response.json();
}

export async function lastMatch(signal: AbortSignal) {
  const saved = savedMatch();
  if (!saved) return;
  const result = await post({ op: 'info', roomId: saved.roomId, sessionId: saved.sessionId }, signal);
  if (signal.aborted) return;
  if (result.success) return { roomId: saved.roomId, color: result.yourColor, ...result.summary };
  if (['room_ended', 'room_not_found', 'seat_lost'].includes(result.error)) forgetMatch(saved.roomId, saved.sessionId);
  return undefined;
}

export async function inviteBack(roomId: string, signal: AbortSignal) {
  const result = await post({ op: 'recall', roomId, ...roomIdentity(roomId) }, signal);
  if (!result.success) throw new RoomCreationError(result.error);
  if (!result.recall) throw new Error('Missing invitation');
  const { token, expiresAt } = result.recall;
  return { url: location.origin + '/room/' + roomId + '#resume=' + token, expiresAt };
}

export async function resumeRoom(roomId: string, token: string, signal: AbortSignal) {
  const identity = roomIdentity(roomId);
  const result = await post({ op: 'resume', roomId, token, ...identity }, signal).catch(async cause => {
    // The server may have consumed the one-time link before the response was lost.
    signal.throwIfAborted();
    const confirmed = await post({ op: 'sync', roomId, revision: 0, ...identity }, signal);
    if (!confirmed.success) throw cause;
    return confirmed;
  });
  if (!result.success) throw new RoomCreationError(result.error);
  if (result.room?.gameState.gamePhase === GamePhase.PLAYING) rememberMatch(roomId, identity.sessionId);
}

export function leaveRoom(roomId: string, revision: number) {
  const body = JSON.stringify({ op: 'leave', roomId, revision, ...roomIdentity(roomId) });
  void fetch(ROOM_PATH, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true,
  }).catch(() => { /* Missing heartbeats will also mark this player offline. */ });
}

export async function createRoom(signal: AbortSignal, progress: (stage: CreationStage) => void, setup: string | RoomSettings) {
  if (!navigator.onLine) throw new RoomCreationError('浏览器已离线，请联网后重试。');
  const requestId = crypto.getRandomValues(new Uint32Array(4)).join('-');
  const identity = entryIdentity();
  const command: RoomCommand = typeof setup === 'string'
    ? { op: 'join', roomId: setup, ...identity }
    : { op: 'create', requestId, ...identity, ...setup };
  progress(command.op === 'join' ? '加入中…' : '创建中…');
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

export function watchRoom(roomId: string, update: (result: Joined) => void, onError: (reason: string, canSpectate?: boolean) => void, spectating = false) {
  const controller = new AbortController();
  const { signal } = controller;
  const identity = spectating ? null : roomIdentity(roomId);
  let revision = 0;
  let synced = false;
  let realtime = false;
  let inLobby = true;
  let timer: ReturnType<typeof setTimeout>;
  let flagTimer: ReturnType<typeof setTimeout> | undefined;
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
    clearTimeout(flagTimer);
    const { clock, gameState } = result.room;
    if (clock && gameState.gamePhase === GamePhase.PLAYING) {
      flagTimer = setTimeout(wake, clock[gameState.currentPlayer]);
    }
    inLobby = result.room.gameState.gamePhase === GamePhase.HERO_SELECTION;
    if (identity) {
      if (gameState.gamePhase === GamePhase.PLAYING) rememberMatch(roomId, identity.sessionId);
      else forgetMatch(roomId, identity.sessionId);
    }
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
      const result = await post(!identity ? { op: 'spectate', roomId, revision } : revision
        ? { op: 'sync', ...identity, roomId, revision }
        : { op: 'join', ...entryIdentity(identity), roomId }, signal);
      if (signal.aborted) return;
      if (!result.success) {
        if (!identity) {
          onError(result.error);
          controller.abort();
          return;
        }
        const saved = savedMatch();
        const lostSeat = result.error === 'room_full' && saved?.roomId === roomId && saved.sessionId === identity.sessionId;
        if (['room_not_found', 'room_full', 'room_ended', 'seat_lost'].includes(result.error)) {
          forgetMatch(roomId, identity.sessionId);
        }
        onError(lostSeat ? 'seat_lost' : result.error, result.canSpectate);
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

  active = !identity ? undefined : async action => {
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
    clearTimeout(flagTimer);
    active = undefined;
  };
}
