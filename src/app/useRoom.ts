import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { syncOnlineCapture } from '@/store/playerStore';
import { playCue } from '@/audio/player';
import { watchRoom } from '@/lib/multiplayer/roomClient';
import type { ChatSnapshot } from '@/lib/multiplayer/chat';
import { useGameStore } from '@/store/gameStore';
import { requestNames, type HeroPreviews, type RoomView } from '@/types/multiplayer';

const errors: Record<string, string> = {
  watch_unavailable: '暂时无法观战，请确认房间存在且已开放观战。',
  room_full: '房间已满',
  room_not_found: '房间不存在或已过期',
  room_ended: '对局已结束',
  seat_lost: '此座位已在其他设备恢复，请在新设备继续对局。',
};

export function useRoom(roomId: string, spectating: boolean) {
  const [room, setRoom] = useState<RoomView>();
  const [previews, setPreviews] = useState<HeroPreviews>({});
  const [chat, setChat] = useState<ChatSnapshot>();
  const [canSpectate, setCanSpectate] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const { connectToRoom, disconnectFromRoom, updateGameState } = useGameStore.getState();
    let previous: RoomView | undefined;
    const stop = watchRoom(roomId, ({ room: view, yourColor }) => {
      if (!view) return;
      if (!previous || useGameStore.getState().playerColor !== yourColor) connectToRoom(view.id, yourColor);
      const { pending, reply } = view;
      if (pending && pending.from !== yourColor && !previous?.pending) playCue('request');
      if (previous && reply && reply.from !== yourColor && reply.revision > previous.revision) {
        toast(`对方${reply.accepted ? '同意' : '拒绝'}了${requestNames[reply.kind]}请求`);
        if (!reply.accepted) playCue('deny');
      }
      updateGameState(view.gameState, view.availableSkillIds, view.actions, view.roundKey);
      if (yourColor && view.roundKey) syncOnlineCapture(view.roundKey, useGameStore.getState().gameState!, yourColor);
      previous = view;
      setRoom(view);
    }, (reason, allowed) => {
      setCanSpectate(!!allowed);
      if (errors[reason]) setRoom(undefined);
      setError(errors[reason] ?? reason);
    }, spectating, setChat, next => setPreviews(current =>
      current.red === next.red && current.black === next.black ? current : next));

    return () => {
      stop();
      disconnectFromRoom();
    };
  }, [roomId, spectating]);

  return { room, error, canSpectate, chat, previews };
}
