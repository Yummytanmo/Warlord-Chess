import * as Dialog from '@radix-ui/react-dialog';
import { Mic, Music2, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useGameStore } from '@/store/gameStore';
import { GamePhase } from '@/types/game';
import { defaults, playCue, playVoice, trackNames, useSound } from '@/audio/player';
import { toggleEffects, useEffects } from '@/effects/preferences';

const channels = [
  ['music', '背景音乐', Music2],
  ['effects', '游戏音效', Volume2],
  ['voice', '武将语音', Mic],
] as const;

export function SoundSettings() {
  const levels = useSound();
  const { active, disabledBySystem } = useEffects();
  const phase = useGameStore(state => state.gameState?.gamePhase);
  const name = phase && phase !== GamePhase.HERO_SELECTION ? trackNames.match : trackNames.menu;
  const hasVolume = channels.some(([key]) => levels[key] > 0);
  const silent = levels.muted || !hasVolume;
  const Icon = silent ? VolumeX : Volume2;
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button className="sound-toggle" data-audio-controls aria-label="声音设置" title="声音与动效设置">
          <Icon size={19} />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade sound-shade" />
        <Dialog.Content className="sheet paper sound-sheet" data-audio-controls>
          <header>
            <Dialog.Title className="brush">声音与动效</Dialog.Title>
            <Dialog.Close aria-label="关闭声音设置"><X size={21} /></Dialog.Close>
          </header>
          <Dialog.Description>当前曲目 · {name}</Dialog.Description>
          {channels.map(([channel, label, Icon]) => (
            <label className="sound-level" key={channel}>
              <Icon size={18} />
              {label}
              <span>{levels[channel]}%</span>
              <input type="range" min="0" max="100" value={levels[channel]} aria-valuetext={levels[channel] + '%'}
                aria-label={label}
                onChange={e => useSound.setState({ [channel]: e.target.valueAsNumber, muted: false })} />
            </label>
          ))}
          <button type="button" className="motion-switch" role="switch" aria-label="首页与技能特效"
            aria-checked={active} disabled={disabledBySystem} onClick={toggleEffects}>
            {disabledBySystem ? '系统已减少动态效果' : '首页与技能特效'}
            <span />
          </button>
          <footer>
            <div className="sound-samples">
              <button className="plain" disabled={silent || !levels.effects} onClick={() => playCue('move')}>
                <Play size={15} />试听落子
              </button>
              <button className="plain" disabled={silent || !levels.voice} onClick={() => playVoice('xiangyu')}>
                <Play size={15} />试听语音
              </button>
            </div>
            <button className="primary" onClick={() => useSound.setState(
              !hasVolume ? defaults : { muted: !levels.muted }
            )}>{silent ? '开启声音' : '全部静音'}</button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
