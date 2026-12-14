import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PlayerColor, SkillType } from '@/types/game';
import { Portrait } from './Portrait';
import { SkillKind } from './SkillKind';

interface SkillPanelProps {
  playerId?: string;
  viewOnly?: boolean;
  compact?: boolean;
}

export function SkillPanel({ playerId, viewOnly, compact }: SkillPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const { gameState, useSkill, getAvailableSkills, picker, cancelSkill } = useGameStore(useShallow(
    ({ gameState, useSkill, getAvailableSkills, picker, cancelSkill }) =>
      ({ gameState, useSkill, getAvailableSkills, picker, cancelSkill })
  ));
  const player = gameState?.players.find(p => playerId ? p.id === playerId : p.color === gameState.currentPlayer);
  if (!gameState || !player?.hero.id) return null;
  const { hero, color } = player;
  const available = viewOnly ? [] : getAvailableSkills();
  const markers = gameState.markers?.[color];
  function status() {
    if (gameState?.gamePhase === GamePhase.GAME_OVER) return '对局已结束';
    if (hero.awakened) return '已觉醒';
    if (player?.awaitingReturn) return '等待归位';
    if (markers != null) return '兵符 × ' + markers;
    if (viewOnly) return '等待回合';
    if (available.length) return available.length + ' 项可发动';
    return hero.skills.every(skill => skill.type === SkillType.PASSIVE) ? '自动生效' : '暂无可发动技能';
  }

  return (
    <div className={'skills' + (compact ? ' compact' : expanded ? ' expanded' : '')}>
      {!compact && (
        <header>
          <Portrait key={hero.id} hero={hero} />
          <div>
            <h3>{color === PlayerColor.RED ? '红方' : '黑方'} · {hero.name}</h3>
            <span className={available.length ? 'ready' : ''}>{status()}</span>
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
          : automatic ? '自动' : viewOnly ? '仅查看' : '条件未满足';
        return (
          <div className="skill-entry" key={skill.id}>
            <div className="skill-line">
              <button type="button" className="skill-action" disabled={!ready}
                onClick={() => selecting ? cancelSkill() : useSkill(skill.id)}>
                <b>{skill.name}</b>
                <span className="skill-state">{hint}</span>
              </button>
              <SkillKind type={skill.type} />
            </div>
            <p>{skill.description}</p>
          </div>
        );
      })}
      {!viewOnly && !available.length && <span className="sr-only">当前没有可用技能</span>}
    </div>
  );
}
