import type { PieceType, PlayerColor } from '@/types/game';
import { pieceText } from './constants';
import './pieces.css';

interface FaceProps {
  type: PieceType;
  side: PlayerColor;
  selected?: boolean;
  target?: boolean;
  checked?: boolean;
  chengye?: boolean;
  resting?: boolean;
}

export function StoneFace({ type, side, selected, target, checked, chengye, resting }: FaceProps) {
  return (
    <span data-side={side}
      className={'stone' + (selected ? ' selected' : '') + (target ? ' target' : '') + (checked ? ' checked' : '')}>
      <span className="stone-glyph" data-type={type}>{pieceText(type, side)}</span>
      {chengye && <span className="chengye-mark">成</span>}
      {resting && <span className="resting-mark">休</span>}
    </span>
  );
}
