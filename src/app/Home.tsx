import { useEffect, useState } from 'react';
import { ChevronRight, Globe2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Guide, HeroSelection } from '@/components/game/HeroSelection';
import { Match } from '@/components/game/Match';
import { SoundSettings } from '@/components/game/SoundSettings';
import { createRoom, socket } from '@/lib/multiplayer/socketClient';
import { useGameStore } from '@/store/gameStore';
import { GamePhase } from '@/types/game';

export default function Home({ openRoom }: { openRoom(id: string): void }) {
  const phase = useGameStore(state => state.gameState?.gamePhase);
  const initializeGame = useGameStore(state => state.initializeGame);
  const [creating, setCreating] = useState(false);
  useEffect(() => initializeGame(), [initializeGame]);

  async function host() {
    setCreating(true);
    try {
      openRoom(await createRoom());
    } catch {
      socket.disconnect();
      toast.error('创建房间失败，请检查网络后重试');
      setCreating(false);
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
              <button className="banner ink" disabled={creating} onClick={host}
                aria-label={creating ? '创建中…' : '联机对弈'} aria-describedby="online-mode">
                <Globe2 /><span>{creating ? '创建中…' : '联机对弈'}<small id="online-mode">分享链接，邀请好友</small></span>
                <ChevronRight />
              </button>
            </div>
            <Guide />
          </div>
        </section>
      ) : <Match />}
    </main>
  );
}
