import { useEffect, useState } from 'react';
import { Clock3 } from 'lucide-react';
import { controlLabel, controls, type TimeControl } from '@/lib/multiplayer/clock';
import { GamePhase, PlayerColor } from '@/types/game';
import type { RoomView } from '@/types/multiplayer';

export function ControlLabel({ control }: { control?: TimeControl }) {
  return <span className="control-label"><Clock3 size={15} aria-hidden />{controlLabel(control ?? 'unlimited')}</span>;
}

function format(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

// The parent remounts on a new server snapshot. Ticks only redraw the clocks, never the board.
export function RoomClock({ room, mine }: { room: RoomView; mine: PlayerColor | null | undefined }) {
  const { clock, gameState, players } = room;
  const running = gameState.gamePhase === GamePhase.PLAYING ? gameState.currentPlayer : undefined;
  const remaining = running && clock?.[running];
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!remaining) return;
    const start = performance.now();
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      const spent = performance.now() - start;
      setElapsed(spent);
      const left = remaining! - spent;
      if (left > 0) timer = setTimeout(tick, (left % 1000 || 1000) + 5);
    }
    tick();
    return () => clearTimeout(timer);
  }, [remaining]);
  if (!clock) return null;
  const { minutes, increment } = controls[clock.control];
  return (
    <div className="room-clocks">
      {[PlayerColor.RED, PlayerColor.BLACK].map(color => {
        const active = running === color;
        const left = Math.max(0, clock[color] - (active ? elapsed : 0));
        const label = color === PlayerColor.RED ? '红方' : '黑方';
        return (
          <div key={color} data-color={color} data-active={active} data-low={left <= 30_000}>
            <span>{label}{mine === color ? '（您）' : !players.find(p => p.color === color)?.isConnected && '（离线）'}</span>
            <strong role="timer" aria-label={label + '剩余时间'}>{format(left)}</strong>
          </div>
        );
      })}
      <span title={controlLabel(clock.control)}><Clock3 size={14} aria-hidden />{minutes}+{increment}</span>
    </div>
  );
}
