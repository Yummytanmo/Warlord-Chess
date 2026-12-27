import * as Dialog from '@radix-ui/react-dialog';
import type { CSSProperties } from 'react';
import { Mic, Monitor, Music2, Play, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { useGameStore } from '@/store/gameStore';
import { GamePhase } from '@/types/game';
import { defaults, playCue, playVoice, trackNames, useSound } from '@/audio/player';
import { setUiSize, toggleEffects, uiSizes, useEffects, useUiSize } from '@/effects/preferences';
import './soundSettings.css';

const channels = [
  ['music', '背景音乐', Music2],
  ['effects', '游戏音效', Volume2],
  ['voice', '武将语音', Mic],
] as const;

export function SoundSettings() {
  const levels = useSound();
  const uiSize = useUiSize();
  const { active, disabledBySystem } = useEffects();
  const phase = useGameStore(state => state.gameState?.gamePhase);
  const name = phase && phase !== GamePhase.HERO_SELECTION ? trackNames.match : trackNames.menu;
  const hasVolume = channels.some(([key]) => levels[key] > 0);
  const silent = levels.muted || !hasVolume;
  const Icon = silent ? VolumeX : Volume2;
  const ToggleIcon = silent ? Volume2 : VolumeX;
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button className="sound-toggle" data-audio-controls aria-label="声音设置" title="声音、动效与界面大小">
          <Icon size={19} /><span>设置</span>
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade sound-shade" />
        <Dialog.Content className="sheet ink-panel sound-sheet" data-audio-controls>
          <header>
            <Dialog.Title className="brush">游戏设置</Dialog.Title>
            <Dialog.Close aria-label="关闭声音设置"><X size={21} /></Dialog.Close>
          </header>
          <div className="sheet-body">
            <Dialog.Description className="sound-track">
              <span aria-hidden className="sound-wave" data-playing={!silent && !!levels.music} data-motion={active}>
                <i /><i /><i /><i /><i />
              </span>
              当前曲目 <strong className="brush">{name}</strong>
            </Dialog.Description>
            {channels.map(([channel, label, Icon]) => (
              <div className="sound-level" key={channel}>
                <Icon size={18} />
                {label}
                {channel !== 'music' && <button disabled={silent || !levels[channel]}
                  onClick={() => channel === 'voice' ? playVoice('xiangyu') : playCue('move')}>
                  <Play size={13} />{channel === 'voice' ? '试听语音' : '试听落子'}
                </button>}
                <span>{levels[channel]}%</span>
                <input type="range" min="0" max="100" value={levels[channel]} aria-valuetext={levels[channel] + '%'}
                  aria-label={label} style={{ '--level': levels[channel] + '%' } as CSSProperties}
                  onChange={e => useSound.setState({ [channel]: e.target.valueAsNumber, muted: false })} />
              </div>
            ))}
            <button type="button" className="motion-switch" role="switch" aria-label="首页与技能特效"
              aria-checked={active} disabled={disabledBySystem} onClick={toggleEffects}>
              <Sparkles size={18} />{disabledBySystem ? '系统已减少动态效果' : '首页与技能特效'}
              <span />
            </button>
            <div className="ui-size" role="group" aria-label="界面大小">
              <Monitor size={18} />界面大小
              <div className="mode-tabs">
                {(['compact', 'auto', 'large'] as const).map(size =>
                  <button key={size} type="button" aria-pressed={size === uiSize}
                    onClick={() => setUiSize(size)}>{uiSizes[size]}</button>
                )}
              </div>
            </div>
          </div>
          <footer>
            <button className="primary" onClick={() => useSound.setState(
              !hasVolume ? defaults : { muted: !levels.muted }
            )}><ToggleIcon size={18} />{silent ? '开启声音' : '全部静音'}</button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
