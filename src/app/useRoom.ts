import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { getIdentity } from '@/lib/multiplayer/sessionUtils';
import { socket } from '@/lib/multiplayer/socketClient';
import { useGameStore } from '@/store/gameStore';
import { requestNames, type RoomView, type ServerEvents } from '@/types/multiplayer';

const errors: Record<string, string> = {
  room_full: '房间已满',
  room_not_found: '房间不存在或已过期',
  room_ended: '对局已结束',
};

export function useRoom(roomId: string) {
  const [room, setRoom] = useState<RoomView>();
  const [error, setError] = useState('');
  useEffect(() => {
    let disposed = false;
    const { connectToRoom, disconnectFromRoom, updateGameState } = useGameStore.getState();

    function update(view: RoomView) {
      if (view.id !== roomId) return;
      updateGameState(view.gameState, view.availableSkillIds);
      setRoom(view);
    }

    async function join() {
      const connection = socket.id;
      try {
        const result = await socket.timeout(8000).emitWithAck('room:join', { roomId, ...getIdentity() });
        if (disposed || socket.id !== connection) return;
        if (!result.success) return setError(errors[result.error] || result.error);
        setError('');
        connectToRoom(roomId, result.yourColor);
        update(result.room);
      } catch {
        if (!disposed && socket.connected) setError('加入房间超时，请刷新重试');
      }
    }

    const response: ServerEvents['game:response'] = ({ kind, accepted }) => {
      toast(`对方${accepted ? '同意' : '拒绝'}了${requestNames[kind]}请求`);
    };
    const disconnected = () => setError('连接中断，正在尝试重连…');
    socket.on('connect', join);
    socket.on('disconnect', disconnected);
    socket.on('connect_error', disconnected);
    socket.on('room:update', update);
    socket.on('game:response', response);
    if (socket.connected) void join();
    else socket.connect();

    return () => {
      disposed = true;
      socket.off('connect', join);
      socket.off('disconnect', disconnected);
      socket.off('connect_error', disconnected);
      socket.off('room:update', update);
      socket.off('game:response', response);
      socket.disconnect();
      disconnectFromRoom();
    };
  }, [roomId]);

  return { room, error };
}
