import { CircleDot, Swords } from 'lucide-react';
import { PieceType, PlayerColor, type GameMode } from '@/types/game';
import { StoneFace } from './board/StoneFace';
import './classic.css';

export function ModePicker({ mode, onChange }: { mode: GameMode; onChange(mode: GameMode): void }) {
  return <div className="mode-picker" role="group" aria-label="对局模式">
    <button type="button" aria-pressed={mode === 'warlord'} onClick={() => onChange('warlord')}>
      <Swords size={18} aria-hidden />武将对战
    </button>
    <button type="button" aria-pressed={mode === 'classic'} onClick={() => onChange('classic')}>
      <CircleDot size={18} aria-hidden />经典象棋
    </button>
  </div>;
}

export function ClassicPreview({ seats }: { seats?: { color: PlayerColor; ready?: boolean; isConnected: boolean }[] }) {
  return <div className="classic-preview">
    <div className="classic-duel">
      {[PlayerColor.RED, PlayerColor.BLACK].map(color => {
        const seat = seats?.find(p => p.color === color);
        return <div key={color} className={color}>
          <div aria-hidden><StoneFace type={PieceType.KING} side={color} /></div>
          <b>{color === PlayerColor.RED ? '红方先手' : '黑方后手'}</b>
          {seat && <small data-ready={seat.ready && seat.isConnected}>
            {!seat.isConnected ? '已离线' : seat.ready ? '已就绪' : '未准备'}
          </small>}
        </div>;
      })}
    </div>
    <ul>
      <li>标准开局，无武将技能，双方轮流走一步。</li>
      <li>将帅不能照面，不能送将，被将军必须应将。</li>
      <li>将死或困毙对手即胜。双方无攻子判和。</li>
    </ul>
  </div>;
}
