import { io, type Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import { SOCKET_PATH, type ClientEvents, type GameAction, type ServerEvents } from '@/types/multiplayer';
import { getIdentity } from './sessionUtils';

const onVercel = import.meta.env.MODE === 'vercel';
export const socket: Socket<ServerEvents, ClientEvents> = io({
  path: SOCKET_PATH,
  autoConnect: false,
  timeout: 12000,
  addTrailingSlash: !onVercel,
  transports: onVercel ? ['websocket'] : ['websocket', 'polling'],
  tryAllTransports: !onVercel,
});

export class RoomCreationError extends Error {}
export type CreationStage = '连接中…' | '重连中…' | '创建中…';

// Wait for Socket.IO's handshake before starting the acknowledgement timer.
// Retrying the connection is safe. Replaying room:create could create two rooms.
function waitForConnection(signal: AbortSignal, onRetry: () => void) {
  if (socket.connected) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    let failures = 0;
    const timer = setTimeout(() => finish('连接联机服务超时，请稍后重试或切换网络。'), 26000);
    const connected = () => finish();
    const offline = () => finish('浏览器已离线，请联网后重试。');
    const cancel = () => finish('已取消连接');
    function failed() {
      if (!navigator.onLine) return offline();
      if (!socket.active || ++failures >= 3) {
        return finish('无法建立实时连接，请换用手机热点，或检查代理是否允许 WebSocket。');
      }
      onRetry();
    }
    function finish(reason?: string) {
      clearTimeout(timer);
      socket.off('connect', connected);
      socket.off('connect_error', failed);
      socket.off('disconnect', failed);
      window.removeEventListener('offline', offline);
      signal.removeEventListener('abort', cancel);
      if (reason) reject(new RoomCreationError(reason));
      else resolve();
    }
    socket.on('connect', connected);
    socket.on('connect_error', failed);
    socket.on('disconnect', failed);
    window.addEventListener('offline', offline);
    signal.addEventListener('abort', cancel);
    socket.connect();
  });
}

export async function createRoom(signal: AbortSignal, progress: (stage: CreationStage) => void) {
  if (!navigator.onLine) throw new RoomCreationError('浏览器已离线，请联网后重试。');
  const identity = getIdentity();
  await waitForConnection(signal, () => progress('重连中…'));
  signal.throwIfAborted();
  progress('创建中…');
  const result = await socket.timeout(10000).emitWithAck('room:create', identity).catch(() => {
    throw new RoomCreationError(socket.connected ? '联机服务未及时确认建房，请稍后重试。' : '建房时连接中断，请重新连接。');
  });
  if (!result.success) throw new RoomCreationError(result.error);
  return result.room.id;
}

export async function sendAction(action: GameAction) {
  if (!socket.connected) {
    toast.error('连接已断开，正在尝试重连');
    return;
  }
  try {
    const result = await socket.timeout(8000).emitWithAck('game:action', action);
    if (!result.success) toast.error(result.error);
  } catch {
    toast.error('操作超时，正在重新同步棋局');
    if (socket.connected) socket.disconnect().connect();
  }
}
