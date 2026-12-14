import { useState } from 'react';
import { useGameStore } from '@/store/gameStore';
import { getAllHeroes, type HeroClass } from '@/lib/heroes';
import { PlayerColor, GamePhase } from '@/types/game';
import { HeroCard } from './HeroCard';
import { HeroDetails } from './Portrait';

export function MultiplayerHeroSelection({ playerColor }: { playerColor: PlayerColor }) {
  const { gameState, selectHero } = useGameStore();
  const [preview, setPreview] = useState<HeroClass>();
  if (gameState?.gamePhase !== GamePhase.HERO_SELECTION) return null;
  const me = gameState.players.find(p => p.color === playerColor)!;
  const other = gameState.players.find(p => p.color !== playerColor)!;
  const heroes = getAllHeroes();
  const confirmed = heroes.find(hero => hero.id === me.hero?.id);

  return (
    <section className="paper lobby">
      <header>
        <h2 className="brush">选择武将</h2>
        <p>您执{playerColor === PlayerColor.RED ? '红' : '黑'} · {other.hero?.id ? '对手已就绪' : '对手选将中'}</p>
      </header>
      <div className="hero-grid">
        {heroes.map(hero => (
          <HeroCard key={hero.id} hero={hero} disabled={!!me.hero?.id}
            onSelect={setPreview} isSelected={(confirmed || preview)?.id === hero.id} />
        ))}
      </div>
      <HeroDetails hero={confirmed || preview || heroes[0]} />
      <footer>
        {confirmed ? <p role="status">已选择{confirmed.name}，等待对手确认…</p> : preview ? <>
          <b>已选择 · {preview.name}</b>
          <button className="primary" onClick={() => selectHero(me.id, preview)}>确认选择</button>
        </> : <p>点选武将查看技能，确认后锁定选择。</p>}
      </footer>
    </section>
  );
}
