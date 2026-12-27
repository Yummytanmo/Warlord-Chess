import { useGameStore } from '@/store/gameStore';
import { useShallow } from 'zustand/react/shallow';
import type { PlayerColor } from '@/types/game';
import { SkillPanel } from './SkillPanel';
import { SkillIcon } from './SkillIcon';
import { ChevronDown } from 'lucide-react';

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
      <SkillPanel key={me.id} playerId={me.id} viewOnly={!isMyTurn} />
      <details key={opponent.id} className="opponent" data-wing={opponent.color}>
        <summary>
          <span className="intel-title"><b>对方武将: {opponent.hero.name}</b><span>仅查看</span><ChevronDown size={16} /></span>
          <span className="intel-list">
            {opponent.hero.skills.map(skill => <span key={skill.id}>
              <SkillIcon id={skill.id} /><b>{skill.name}</b>
              <small>{skill.isUsed ? '已使用' : skill.description}</small>
            </span>)}
          </span>
        </summary>
        <SkillPanel playerId={opponent.id} viewOnly compact />
      </details>
    </>
  );
}
