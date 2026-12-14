import { useGameStore } from '@/store/gameStore';
import { useShallow } from 'zustand/react/shallow';
import type { PlayerColor } from '@/types/game';
import { SkillPanel } from './SkillPanel';

export function DualHeroInfoPanel({ myColor, isMyTurn }: { myColor: PlayerColor; isMyTurn: boolean }) {
  const { gameState } = useGameStore(useShallow(({ gameState }) => ({ gameState })));
  const me = gameState?.players.find(p => p.color === myColor);
  const opponent = gameState?.players.find(p => p.color !== myColor);
  if (!me || !opponent) return null;

  return (
    <>
      <div className="sr-only">
        <span>我的武将: {me.hero.name}</span>
        {isMyTurn && <span>当前回合</span>}
      </div>
      <SkillPanel playerId={me.id} viewOnly={!isMyTurn} />
      <details className="opponent">
        <summary><b>对方武将: {opponent.hero.name}</b><span>仅查看</span></summary>
        <SkillPanel playerId={opponent.id} viewOnly compact />
      </details>
    </>
  );
}
