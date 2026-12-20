import { Check } from 'lucide-react';
import { PlayerColor } from '@/types/game';
import { sendAction } from '@/lib/multiplayer/roomClient';

const sides = [
  { color: PlayerColor.RED, label: '红方先手' },
  { color: PlayerColor.BLACK, label: '黑方后手' },
];

interface Props {
  color: PlayerColor | null;
  alone?: boolean;
  onWatch?(): void;
  onChange?(color: PlayerColor): void;
  pending?: boolean;
  offline?: boolean;
}

export function SidePicker({ color, alone, onChange, onWatch, pending, offline }: Props) {
  return (
    <div className="side-picker" role="group" aria-label="选择红黑方">
      {sides.map(side => {
        const selected = side.color === color;
        return (
          <button key={side.color} type="button" data-side={side.color} aria-pressed={selected}
            disabled={selected || pending || offline}
            onClick={() => onChange ? onChange(side.color) : void sendAction(alone
              ? { type: 'chooseSide', color: side.color }
              : { type: 'request', kind: 'swap' })}>
            {selected && <Check aria-hidden size={15} strokeWidth={3} />}
            {side.label}
          </button>
        );
      })}
      {onWatch && <button type="button" data-side="watch" aria-pressed={!color} onClick={onWatch}>
        {!color && <Check aria-hidden size={15} strokeWidth={3} />}观战席
      </button>}
      {!alone && (pending ? (
        <button type="button" className="withdraw" onClick={() => void sendAction({ type: 'withdrawSwap' })}>
          撤回换边请求
        </button>
      ) : <span>{offline ? '重连后可换边' : '换边需对手同意'}</span>)}
    </div>
  );
}
