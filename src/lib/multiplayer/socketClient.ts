import { io, type Socket } from 'socket.io-client';
import toast from 'react-hot-toast';
import { SOCKET_PATH, type ClientEvents, type GameAction, type ServerEvents } from '@/types/multiplayer';
import { getIdentity } from './sessionUtils';

const onVercel = import.meta.env.MODE === 'vercel';
export const socket: Socket<ServerEvents, ClientEvents> = io({
  path: SOCKET_PATH,
  autoConnect: false,
  addTrailingSlash: !onVercel,
  transports: onVercel ? ['websocket'] : ['websocket', 'polling'],
});

export async function createRoom() {
  socket.connect();
  const result = await socket.timeout(8000).emitWithAck('room:create', getIdentity());
  if (!result.success) throw new Error(result.error);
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
