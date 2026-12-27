import { sharePreview } from '@/lib/multiplayer/roomClient';
import { useEffect, useState } from 'react';
import { Check, Clock3, Swords, WifiOff } from 'lucide-react';
import { useGameStore } from '@/store/gameStore';
import { getAllHeroes, type HeroClass } from '@/lib/heroes';
import { type PlayerColor, GamePhase } from '@/types/game';
import { HeroCard } from './HeroCard';
import { HeroDetails, Portrait } from './Portrait';
import { SidePicker } from './SidePicker';

const opponentStates = {
  choosing: { icon: Clock3, label: '对手选将中' },
  ready: { icon: Check, label: '对手已就绪' },
  offline: { icon: WifiOff, label: '对手已离线' },
};

interface Props {
  playerColor: PlayerColor;
  opponentConnected?: boolean;
  swapPending?: boolean;
  share?: boolean;
}

export function MultiplayerHeroSelection({ playerColor, opponentConnected = true, swapPending, share }: Props) {
  const { gameState, roomId, selectHero, cancelReady } = useGameStore();
  const [preview, setPreview] = useState<HeroClass>();
  const [inspected, setInspected] = useState<HeroClass>();
  const round = gameState?.roundId;
  const ready = !!gameState?.players.find(p => p.color === playerColor)?.hero?.id;
  useEffect(() => {
    if (!roomId || !share || ready || !preview || round === undefined) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void sharePreview(roomId, round, preview.id, controller.signal).catch(() => { /* Preview is optional. */ });
    }, 90);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [preview, ready, roomId, round, share]);
  if (gameState?.gamePhase !== GamePhase.HERO_SELECTION) return null;
  const me = gameState.players.find(p => p.color === playerColor)!;
  const other = gameState.players.find(p => p.color !== playerColor)!;
  const heroes = getAllHeroes();
  const confirmed = heroes.find(hero => hero.id === me.hero?.id);
  const shown = confirmed || preview || inspected || heroes[0];
  const status = !opponentConnected ? 'offline' : other.hero?.id ? 'ready' : 'choosing';
  const { icon: StatusIcon, label } = opponentStates[status];

  return (
    <section className="muster lobby online-draft">
      <header>
        <h2 className="brush">选择武将</h2>
        <SidePicker color={playerColor} pending={swapPending} offline={!opponentConnected} />
        <span className="opponent-status" data-state={status} role="status" aria-atomic="true">
          <StatusIcon aria-hidden size={16} strokeWidth={2.5} />
          {label}
        </span>
      </header>
      <div className="draft-profile" key={shown.id}>
        <div className="draft-art" aria-hidden>
          {shown.avatar && <Portrait hero={shown} />}
        </div>
        <HeroDetails hero={shown} />
      </div>
      <div className="hero-grid">
        {heroes.map(hero => (
          <HeroCard key={hero.id} hero={hero} disabled={!!me.hero?.id}
            onSelect={setPreview} onPreview={!preview ? setInspected : undefined}
            isSelected={(confirmed || preview)?.id === hero.id} />
        ))}
      </div>
      <footer>
        {confirmed ? <>
          <div className="self-ready" role="status">
            <b>已就绪 · {confirmed.name}</b>
            <span>{swapPending ? '等待换边答复…' : opponentConnected ? '等待对手确认…' : '等待对手重连…'}</span>
          </div>
          <button className="plain" disabled={swapPending} onClick={() => {
            setPreview(confirmed);
            cancelReady();
          }}>取消准备</button>
        </> : preview ? <>
          <b>已选择 · {preview.name}</b>
          <button className="primary" disabled={swapPending} onClick={() => selectHero(me.id, preview)}>
            <Swords size={18} aria-hidden />确认选择
          </button>
        </> : <p>点选武将查看技能，双方确认后开局。</p>}
      </footer>
    </section>
  );
}
