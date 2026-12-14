import * as Dialog from '@radix-ui/react-dialog';
import { Music2, Play, Volume2, VolumeX, X } from 'lucide-react';
import { useGameStore } from '@/store/gameStore';
import { GamePhase } from '@/types/game';
import { defaults, playCue, trackNames, useSound } from '@/audio/player';

export function SoundSettings() {
  const levels = useSound();
  const phase = useGameStore(state => state.gameState?.gamePhase);
  const name = phase && phase !== GamePhase.HERO_SELECTION ? trackNames.match : trackNames.menu;
  const silent = levels.muted || !(levels.music || levels.effects);
  const Icon = silent ? VolumeX : Volume2;
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button className="sound-toggle" data-audio-controls aria-label="声音设置" title="声音设置">
          <Icon size={19} />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade sound-shade" />
        <Dialog.Content className="sheet paper sound-sheet" data-audio-controls>
          <header>
            <Dialog.Title className="brush">声音设置</Dialog.Title>
            <Dialog.Close aria-label="关闭声音设置"><X size={21} /></Dialog.Close>
          </header>
          <Dialog.Description>当前曲目 · {name}</Dialog.Description>
          {(['music', 'effects'] as const).map(channel => (
            <label className="sound-level" key={channel}>
              {channel === 'music' ? <Music2 size={18} /> : <Volume2 size={18} />}
              {channel === 'music' ? '背景音乐' : '游戏音效'}
              <span>{levels[channel]}%</span>
              <input type="range" min="0" max="100" value={levels[channel]} aria-valuetext={levels[channel] + '%'}
                aria-label={channel === 'music' ? '背景音乐' : '游戏音效'}
                onChange={e => useSound.setState({ [channel]: e.target.valueAsNumber, muted: false })} />
            </label>
          ))}
          <footer>
            <button className="plain" disabled={silent || !levels.effects} onClick={() => playCue('move')}>
              <Play size={15} />试听落子
            </button>
            <button className="primary" onClick={() => useSound.setState(
              !levels.music && !levels.effects ? defaults : { muted: !levels.muted }
            )}>{silent ? '开启声音' : '全部静音'}</button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
