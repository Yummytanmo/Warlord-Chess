import { useEffect, useState } from 'react';
import { Globe2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { Guide, HeroSelection } from '@/components/game/HeroSelection';
import { Match } from '@/components/game/Match';
import { createRoom, socket } from '@/lib/multiplayer/socketClient';
import { useGameStore } from '@/store/gameStore';
import { GamePhase } from '@/types/game';

export default function Home({ openRoom }: { openRoom(id: string): void }) {
  const { gameState, initializeGame } = useGameStore();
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

  if (!gameState) return null;
  return (
    <main data-testid="game-container">
      {gameState.gamePhase === GamePhase.HERO_SELECTION ? (
        <section className="cover">
          <div className="menu">
            <h1 className="brush">楚汉棋战<span aria-hidden>对弈</span></h1>
            <p className="subtitle">Warlord Chess</p>
            <div className="modes">
              <HeroSelection />
              <button className="banner ink" disabled={creating} onClick={host}>
                <Globe2 />{creating ? '创建中…' : '联机对弈'}
              </button>
            </div>
            <Guide />
          </div>
        </section>
      ) : <Match />}
    </main>
  );
}
