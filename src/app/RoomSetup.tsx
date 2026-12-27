import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Clock3, Swords, X } from 'lucide-react';
import { SidePicker } from '@/components/game/SidePicker';
import { ModePicker } from '@/components/game/ModePicker';
import { controlIds, controlLabel, controls, type TimeControl } from '@/lib/multiplayer/clock';
import { PlayerColor, type GameMode } from '@/types/game';
import type { RoomSettings } from '@/types/multiplayer';
import './roomLobby.css';

export function RoomSetup({ open, close, create }: {
  open: boolean; close(): void; create(settings: RoomSettings): void;
}) {
  const [color, setColor] = useState(PlayerColor.RED);
  const [mode, setMode] = useState<GameMode>('warlord');
  const classic = mode === 'classic';
  const [watchFirst, setWatchFirst] = useState(false);
  const [allowSpectators, setAllowSpectators] = useState(true);
  const [timeControl, setTimeControl] = useState<TimeControl>('rapid');
  return (
    <Dialog.Root open={open} onOpenChange={next => { if (!next) close(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade" />
        <Dialog.Content className="scene-backdrop muster-screen">
          <section className="muster">
            <header>
              <Dialog.Title className="brush">创建联机房间</Dialog.Title>
              <Dialog.Close aria-label="关闭"><X /></Dialog.Close>
            </header>
            <div className="muster-columns">
              <div className="muster-seats">
                <h3>我的席位</h3>
                <SidePicker alone color={watchFirst ? null : color}
                  onWatch={allowSpectators ? () => setWatchFirst(true) : undefined}
                  onChange={side => { setColor(side); setWatchFirst(false); }} />
              </div>
              <div className="muster-rules">
                <h3>对局模式</h3>
                <ModePicker mode={mode} onChange={setMode} />
                <p>{classic ? '无武将技能，须应将，禁止照面和送将。' : '双方入座后各选一名武将，可以选择同一武将。'}</p>
                <h3><Clock3 aria-hidden size={16} />对局用时 <strong>{controlLabel(timeControl)}</strong></h3>
                <div className="muster-times" role="group" aria-label="对局用时">
                  {controlIds.map(id => (
                    <button key={id} type="button" aria-pressed={id === timeControl} onClick={() => setTimeControl(id)}>
                      {controls[id].label}
                      <b aria-hidden>{id === 'unlimited' ? '∞' : controls[id].minutes + '+' + controls[id].increment}</b>
                      {id !== 'unlimited' && <span className="sr-only">{controlLabel(id)}</span>}
                    </button>
                  ))}
                </div>
                <Dialog.Description>{timeControl === 'unlimited'
                  ? '双方均不限时。双方离线后，棋局保留 24 小时。'
                  : (classic ? '双方准备后开钟' : '双方选将后开钟') + '，每次换手给走棋方加秒。断线或等待回应时继续计时，超时判负。'}</Dialog.Description>
              </div>
            </div>
            <footer>
              <label className="watch-option">
                <input type="checkbox" checked={allowSpectators} onChange={e => { setAllowSpectators(e.target.checked); setWatchFirst(false); }} />
                允许持房间链接的好友观战{!classic && '、查看选将'}和聊天
              </label>
              <button className="primary" onClick={() => { close(); create({ mode, color, timeControl, allowSpectators, watchFirst }); }}>
                <Swords size={20} aria-hidden />创建房间
              </button>
            </footer>
          </section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
