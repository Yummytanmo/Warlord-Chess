import { useState } from 'react';
import { useGameStore } from '@/store/gameStore';
import { SkillType } from '@/types/game';
import { Portrait, skillLabels } from './Portrait';

interface SkillPanelProps {
  playerId?: string;
  viewOnly?: boolean;
  compact?: boolean;
}

export function SkillPanel({ playerId, viewOnly, compact }: SkillPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const { gameState, useSkill, getAvailableSkills, picker, cancelSkill } = useGameStore();
  const player = gameState?.players.find(p => playerId ? p.id === playerId : p.color === gameState.currentPlayer);
  if (!gameState || !player?.hero.id) return null;
  const { hero, color } = player;
  const available = viewOnly ? [] : getAvailableSkills();
  const markers = gameState.markers?.[color];

  return (
    <div className={'skills' + (compact ? ' compact' : expanded ? ' expanded' : '')}>
      {!compact && (
        <header>
          <Portrait hero={hero} />
          <div>
            <h3>{hero.name} - 技能面板</h3>
            <span>{hero.awakened ? '已觉醒' : player.awaitingReturn ? '等待归位' : markers != null ? '兵符 × ' + markers : '武将技能'}</span>
          </div>
          <button className="skill-info" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? '收起说明' : '技能说明'}
          </button>
        </header>
      )}
      {hero.skills.map(skill => {
        const ready = !viewOnly && !skill.isUsed && skill.type !== SkillType.PASSIVE && available.some(s => s.id === skill.id);
        const selecting = ready && picker?.id === skill.id;
        const automatic = skill.type === SkillType.PASSIVE || skill.id === 'fankuai_huzhu' || skill.id === 'xiaohe_chengye';
        const hint = skill.isUsed ? '已使用' : selecting ? '取消' : ready ? '发动'
          : skill.type === SkillType.AWAKENING && !hero.awakened ? '未觉醒'
          : automatic ? '自动' : viewOnly ? '' : '条件未满足';
        return (
          <div className="skill-entry" key={skill.id}>
            <button disabled={!ready} onClick={() => selecting ? cancelSkill() : useSkill(skill.id)}>
              <b>{skill.name}</b><span className={'kind ' + skill.type}>{skillLabels[skill.type]}</span>
              <span className="skill-state">{hint}</span>
            </button>
            <p>{skill.description}</p>
          </div>
        );
      })}
      {!viewOnly && !available.length && <span className="sr-only">当前没有可用技能</span>}
    </div>
  );
}
