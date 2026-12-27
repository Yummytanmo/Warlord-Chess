import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '@/store/gameStore';
import { decisionSkills, kingOf } from '@/lib/skillTargets';
import { GamePhase, PlayerColor, SkillType, type GameState, type Player, type Skill } from '@/types/game';
import { SkillKind } from './SkillKind';
import { SkillIcon } from './SkillIcon';

interface SkillPanelProps {
  playerId?: string;
  viewOnly?: boolean;
  compact?: boolean;
}

function unavailableHint(game: GameState, player: Player, skill: Skill, viewOnly = false) {
  const { id, type } = skill;
  const automatic = type === SkillType.PASSIVE || type === SkillType.LOCKED || id === 'fankuai_huzhu' || id === 'xiaohe_chengye';
  if (id === 'zhangliang_shilv' && player.trophy) return '已跳过';
  if (!viewOnly && game.gamePhase === GamePhase.PLAYING) {
    if (game.decisions?.length && !automatic) return '先结算技能';
    if (id === 'liubang_qinzheng') {
      if (game.turnState) return '走棋前发动';
      const opponent = game.players.find(p => p.color !== player.color)!;
      const own = kingOf(player), enemy = kingOf(opponent);
      if (own && enemy) {
        if (own.position.x === enemy.position.x) return '将帅已同列';
        if (own.position.y === enemy.position.y) return '将帅已同行';
        return '拉将会照面';
      }
    }
    if (id === 'hanxin_dianbing') {
      if (!game.markers?.[player.color]) return '暂无兵符';
      if ((player.deployed ?? 0) >= 2) return '已点两兵';
    }
    if (id === 'xiaohe_yuexia' && !player.pieces.some(p => !p.isAlive)) return '暂无阵亡子';
  }
  if (id === 'hanxin_dianbing') return '回合开始时';
  if (id === 'fankuai_cijue' && !player.hero.awakened) return '未解锁';
  if (id === 'hanxin_yongbing') return '回合结束时';
  if (id === 'yuji_huahun') return '己子被吃后';
  if (type === SkillType.AWAKENING && !player.hero.awakened) return '未觉醒';
  return automatic ? '自动' : viewOnly ? '仅查看' : '条件未满足';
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
    <div data-wing={color} className={'skills' + (compact ? ' compact' : expanded ? ' expanded' : '')}>
      {!compact && (
        <header>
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
        const hint = skill.id === pending ? '待选择' : skill.isUsed ? '已使用' : selecting ? '取消' : ready ? '发动'
          : unavailableHint(gameState, player, skill, viewOnly);
        return (
          <div className="skill-entry" key={skill.id}>
            <div className="skill-line">
              <button type="button" className="skill-action" disabled={!ready}
                onClick={() => selecting ? cancelSkill() : useSkill(skill.id)}>
                  <SkillIcon id={skill.id} /><b>{skill.name}</b>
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
