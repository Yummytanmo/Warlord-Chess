import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Globe2 } from 'lucide-react';
import { Guide, HeroSelection } from '@/components/game/HeroSelection';
import { Match } from '@/components/game/Match';
import { SoundSettings } from '@/components/game/SoundSettings';
import { createRoom, RoomCreationError, socket, type CreationStage } from '@/lib/multiplayer/socketClient';
import { useGameStore } from '@/store/gameStore';
import { GamePhase } from '@/types/game';

export default function Home({ openRoom }: { openRoom(id: string): void }) {
  const phase = useGameStore(state => state.gameState?.gamePhase);
  const initializeGame = useGameStore(state => state.initializeGame);
  const choosingHeroes = useGameStore(state => state.isHeroSelectionOpen);
  const attempt = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<CreationStage>();
  const [error, setError] = useState('');
  useEffect(() => initializeGame(), [initializeGame]);

  function cancel() {
    if (!attempt.current) return;
    attempt.current.abort();
    attempt.current = null;
    socket.disconnect();
    setStage(undefined);
  }
  useEffect(() => {
    if (choosingHeroes) cancel();
    return cancel;
  }, [choosingHeroes]);

  async function host() {
    if (attempt.current) return;
    const controller = new AbortController();
    attempt.current = controller;
    setError('');
    setStage('连接中…');
    try {
      const id = await createRoom(controller.signal, setStage);
      if (controller.signal.aborted) return;
      openRoom(id);
      attempt.current = null;
    } catch (cause) {
      if (controller.signal.aborted) return;
      cancel();
      setError(cause instanceof RoomCreationError ? cause.message : '无法打开房间，请刷新页面后重试。');
    }
  }

  if (!phase) return null;
  return (
    <main data-testid="game-container">
      {phase === GamePhase.HERO_SELECTION ? (
        <section className="cover">
          <SoundSettings />
          <div className="menu">
            <h1 className="brush">楚汉棋战<span aria-hidden>对弈</span></h1>
            <p className="subtitle">Warlord Chess</p>
            <div className="modes">
              <HeroSelection />
              <button className="banner ink" onClick={stage ? cancel : host}
                aria-label={stage ? '取消连接' : '联机对弈'} aria-describedby="online-mode">
                <Globe2 /><span aria-live="polite">{stage ?? '联机对弈'}<small id="online-mode">
                  {stage ? '点击取消' : error ? '点击重试' : '分享链接，邀请好友'}
                </small></span>
                <ChevronRight />
              </button>
              {error && <p role="alert" className="room-error">{error}</p>}
            </div>
            <Guide />
          </div>
        </section>
      ) : <Match />}
    </main>
  );
}
