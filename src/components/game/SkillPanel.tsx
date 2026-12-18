import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/store/gameStore';
import { decisionSkills } from '@/lib/skillTargets';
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
  const choice = gameState.decisions?.[0];
  const pending = choice?.color === color ? decisionSkills[choice.kind] : undefined;
  const available = viewOnly || choice ? [] : getAvailableSkills();
  function status() {
    if (gameState?.gamePhase === GamePhase.GAME_OVER) return '对局已结束';
    if (pending && viewOnly) return '技能结算中';
    if (pending === 'zhangliang_shilv') return '拾履 · 请选择落点';
    if (pending === 'xiaohe_chengye') return '成也 · 请选择一子';
    if (player?.chengyePieceId) return player.pieces.some(p => p.id === player.chengyePieceId && p.isAlive)
      ? '成也 · 见棋盘「成」标记' : '成也 · 所选棋子已离场';
    if (player?.kingLocked) return '亲征 · 将帅只能飞将';
    if (hero.id === 'yuji') return '在场兵力 × ' + player?.pieces.filter(p => p.type === 'pawn' && p.isAlive).length;
    if (player?.awaitingReturn) return '等待归位';
    if (hero.awakened) return '已觉醒';
    if (viewOnly) return gameState?.currentPlayer === color ? '当前回合' : '等待回合';
    if (available.length) return available.length + ' 项可发动';
    return hero.skills.every(skill => skill.type === SkillType.PASSIVE || skill.type === SkillType.LOCKED) ? '自动生效' : '暂无可发动技能';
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
        const ready = available.some(s => s.id === skill.id);
        const selecting = ready && picker?.id === skill.id;
        const automatic = skill.type === SkillType.PASSIVE || skill.type === SkillType.LOCKED || skill.id === 'fankuai_huzhu' || skill.id === 'xiaohe_chengye';
        const hint = skill.id === pending ? '待选择' : skill.isUsed ? '已使用' : selecting ? '取消' : ready ? '发动'
          : skill.id === 'zhangliang_shilv' && player.trophy ? '已跳过'
          : skill.id === 'hanxin_dianbing' ? '回合开始时'
          : skill.id === 'fankuai_cijue' && !hero.awakened ? '未解锁'
          : skill.id === 'hanxin_yongbing' ? '回合结束时'
          : skill.id === 'yuji_huahun' ? '己子被吃后'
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
