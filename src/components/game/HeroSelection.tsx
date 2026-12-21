import { useState, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronRight, Pencil, Play, ScrollText, Users, Volume2, X } from 'lucide-react';
import { useSpeaking } from '@/audio/dialogue';
import { playVoice, useSound } from '@/audio/player';
import { lines } from '@/audio/voiceLines';
import { useGameStore } from '@/store/gameStore';
import type { GameMode } from '@/types/game';
import { ClassicPreview, ModePicker } from './ModePicker';
import { getAllHeroes, type HeroClass } from '@/lib/heroes';
import { HeroCard } from './HeroCard';
import { HeroDetails } from './Portrait';
import { Tutorial } from './tutorial/Tutorial';

function Sheet({ title, description, children, footer }: {
  title: string; description: string; children: ReactNode; footer?: ReactNode;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade" />
      <Dialog.Content className="sheet paper">
        <header>
          <Dialog.Title className="brush">{title}</Dialog.Title>
          <Dialog.Description>{description}</Dialog.Description>
          <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </Dialog.Content>
    </Dialog.Portal>
  );
}

export function HeroSelection() {
  const { isHeroSelectionOpen, setHeroSelectionOpen, selectHero, startClassicGame } = useGameStore();
  const [mode, setMode] = useState<GameMode>('warlord');
  const classic = mode === 'classic';
  const [lineup, setLineup] = useState<(HeroClass | undefined)[]>([]);
  const [editing, setEditing] = useState<number | null>(0);
  const [red, black] = lineup;
  const [preview, setPreview] = useState<HeroClass>();
  const heroes = getAllHeroes();

  function reset() {
    setLineup([]);
    setEditing(0);
    setPreview(undefined);
  }
  function start() {
    if (classic) return startClassicGame();
    if (!red || !black) return;
    selectHero('player1', red);
    selectHero('player2', black);
    setHeroSelectionOpen(false);
  }
  function pick(hero: HeroClass) {
    setPreview(hero);
    if (editing === null || lineup[1 - editing]?.id === hero.id) return;
    const next = [...lineup];
    next[editing] = hero;
    setLineup(next);
    setEditing(next[1 - editing] ? null : 1 - editing);
  }

  return (
    <Dialog.Root open={isHeroSelectionOpen} onOpenChange={open => { reset(); setHeroSelectionOpen(open); }}>
      <Dialog.Trigger asChild>
        <button className="banner" aria-label="同屏对弈" aria-describedby="local-mode">
          <Users /><span>同屏对弈<small id="local-mode">双人同屏 · 武将或经典</small></span><ChevronRight />
        </button>
      </Dialog.Trigger>
      <Sheet title={classic ? '同屏对弈' : '选择武将'} description={classic ? '两人共用一台设备' : editing === null ? '双方就绪，红方先行' : editing === 0 ? '请 红方 选择武将' : '请 黑方 选择武将'}
        footer={<>
          {!classic && <button className="plain" disabled={!red && !black} onClick={reset}>重新选择</button>}
          <button className="primary" disabled={!classic && (!red || !black)} onClick={start}>开始游戏</button>
        </>}>
        <ModePicker mode={mode} onChange={setMode} />
        {classic ? <ClassicPreview /> : <>
          <div className="lineup" role="group" aria-label="点选一方更换武将">
            {['红方', '黑方'].map((label, i) => (
              <button key={label} aria-pressed={editing === i} onClick={() => {
                setEditing(i);
                setPreview(lineup[i]);
              }}>
                <b>{label} · {lineup[i]?.name ?? '未选择'}</b>
                {lineup[i] && <Pencil size={14} />}
              </button>
            ))}
          </div>
          <div className="hero-grid">
            {heroes.map(hero => (
              <HeroCard key={hero.id} hero={hero} onSelect={pick} onPreview={setPreview}
                disabled={editing !== null && lineup[1 - editing]?.id === hero.id}
                isSelected={hero === red || hero === black} side={red === hero ? '红' : '黑'} />
            ))}
          </div>
          <HeroDetails hero={preview || heroes[0]} />
        </>}
      </Sheet>
    </Dialog.Root>
  );
}

function VoiceSamples({ hero }: { hero: HeroClass }) {
  const line = useSpeaking(state => state.line);
  const disabled = useSound(state => state.muted || !state.voice);
  const samples = [{ id: hero.id, name: '出场' }, { id: hero.id + '_check', name: '将军' }, ...hero.skills];
  const playing = line && samples.some(s => s.id === line.key);
  return (
    <section className="voice-samples" aria-label="武将语音" data-audio-controls>
      <div>
        {samples.map(({ id, name }) => {
          const active = line?.key === id;
          return (
            <button key={id} disabled={disabled} aria-label={'试听' + name} data-playing={active} onClick={() => playVoice(id)}>
              {active ? <Volume2 size={14} /> : <Play size={13} />}{name}
            </button>
          );
        })}
      </div>
      <p aria-live="polite">{disabled ? '武将语音已关闭，可在声音设置中开启' :
        playing ? '「' + lines[line.key][line.take] + '」' : '点击试听，出场和技能语音可再点切换'}</p>
    </section>
  );
}

export function Guide({ children, classic }: { children?: ReactNode; classic?: boolean }) {
  const heroes = getAllHeroes();
  const [hero, setHero] = useState(heroes[0]);
  return (
    <nav className="guide" aria-label="游戏指南">
      {children}
      {!classic && <Dialog.Root>
        <Dialog.Trigger><ScrollText />武将图鉴</Dialog.Trigger>
        <Sheet title="武将图鉴" description="选择武将，查看技能与发动条件">
          <div className="hero-grid">
            {heroes.map(h => <HeroCard key={h.id} hero={h} onSelect={setHero} isSelected={h === hero} />)}
          </div>
          <HeroDetails hero={hero} />
          <VoiceSamples hero={hero} />
        </Sheet>
      </Dialog.Root>}
      <Tutorial shortcut={!!children} />
    </nav>
  );
}
