import { useState, type KeyboardEvent, type ReactNode } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeftRight, ChevronLeft, ChevronRight, Pencil, Play, RotateCcw, ScrollText, Swords, Volume2, X } from 'lucide-react';
import { ModeMark } from './ModeMark';
import { changeScene } from '@/app/sceneChange';
import { useSpeaking } from '@/audio/dialogue';
import { playVoice, useSound } from '@/audio/player';
import { lines } from '@/audio/voiceLines';
import { useGameStore } from '@/store/gameStore';
import type { GameMode } from '@/types/game';
import { ClassicPreview, ModePicker } from './ModePicker';
import { getAllHeroes, type HeroClass } from '@/lib/heroes';
import { HeroCard } from './HeroCard';
import { HeroArtwork, HeroDetails, Portrait } from './Portrait';
import { Tutorial } from './tutorial/Tutorial';
import './duel.css';
import './draft.css';
import './almanac.css';

export function HeroSelection() {
  const { isHeroSelectionOpen, setHeroSelectionOpen, selectHero, startClassicGame } = useGameStore();
  const [mode, setMode] = useState<GameMode>('warlord');
  const classic = mode === 'classic';
  const [lineup, setLineup] = useState<(HeroClass | undefined)[]>([]);
  const [editing, setEditing] = useState<number | null>(0);
  const [red, black] = lineup;
  const [preview, setPreview] = useState<HeroClass>();
  const heroes = getAllHeroes();
  const featured = preview ?? heroes[0];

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
  function swap() {
    setLineup([black, red]);
    setEditing(null);
  }
  function browse(event: KeyboardEvent<HTMLDivElement>) {
    if (classic || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!direction) return;
    const cards = event.currentTarget.querySelectorAll<HTMLButtonElement>('.hero-grid button');
    let index = heroes.indexOf(featured);
    do index = (index + direction + heroes.length) % heroes.length;
    while (cards[index].disabled);
    event.preventDefault();
    cards[index].focus();
    setPreview(heroes[index]);
  }

  return (
    <Dialog.Root open={isHeroSelectionOpen} onOpenChange={open => { if (open) reset(); setHeroSelectionOpen(open); }}>
      <Dialog.Trigger asChild>
        <button className="banner" aria-label="同屏对弈" aria-describedby="local-mode">
          <ModeMark mode="local" /><span>同屏对弈<small id="local-mode">双人同屏 · 武将或经典</small></span><ChevronRight />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="setup-shade" />
        <Dialog.Content className="draft scene-backdrop" onKeyDown={browse}>
          <header className="duel-head">
            <div className="duel-title">
              <Dialog.Close className="duel-back" aria-label="关闭"><ChevronLeft /></Dialog.Close>
              <Dialog.Title className="brush">{classic ? '同屏对弈' : '选择武将'}</Dialog.Title>
            </div>
            <ModePicker mode={mode} onChange={setMode} />
            {!classic && <button className="duel-more" disabled={!red && !black} onClick={reset}>
              <RotateCcw size={16} />重新选择
            </button>}
          </header>
          {classic ? <ClassicPreview /> : (
            <div className="draft-stage">
              <div className="draft-portrait" aria-hidden>
                <Portrait key={featured.id} hero={featured} />
              </div>
              <div className="draft-seats" role="group" aria-label="点选一方更换武将">
                {['红方', '黑方'].map((label, i) => {
                  const hero = lineup[i];
                  return <button key={label} aria-label={label + ' · ' + (hero?.name ?? '未选择')}
                    aria-pressed={editing === i} onClick={() => {
                      setEditing(i);
                      setPreview(hero || heroes.find(h => h !== lineup[1 - i]));
                    }}>
                    <span className="draft-standard" aria-hidden>{i ? '将' : '帅'}</span>
                    <span className="draft-seat-name">
                      <small>{label} · {!hero ? '未选择' : i ? '后手' : '先手'}</small>
                      <b className="brush">{hero ? <>{hero.name}<Pencil size={13} /></> : editing === i ? '选将中' : '待选'}</b>
                    </span>
                  </button>;
                })}
                {red && black ? <button className="draft-swap" aria-label="交换先后手" onClick={swap}>
                  <ArrowLeftRight size={16} /><span>交换先后手</span>
                </button>
                  : <span className="draft-versus" aria-hidden><Swords /></span>}
              </div>
              <div className="draft-intel" key={featured.id}>
                <HeroDetails hero={featured} />
              </div>
            </div>
          )}
          <footer>
            <div className="draft-prompt">
              <Dialog.Description aria-live="polite">
                {classic ? '两人共用一台设备' : editing === null ? '双方就绪，红方先行' :
                  editing === 0 ? '请 红方 选择武将' : '请 黑方 选择武将'}
              </Dialog.Description>
              {!classic && <small>{editing === null ? '点选阵营更换武将' : '←  →  浏览武将'}</small>}
            </div>
            {!classic && <div className="hero-grid">
              {heroes.map(hero => (
                <HeroCard key={hero.id} hero={hero} onSelect={pick} onPreview={editing === null ? undefined : setPreview}
                  disabled={editing !== null && lineup[1 - editing]?.id === hero.id}
                  isSelected={hero === red || hero === black} side={red === hero ? '红' : '黑'} />
              ))}
            </div>}
            <button className="primary duel-start" disabled={!classic && (!red || !black)} onClick={() => changeScene(start)}>
              开始游戏<ChevronRight aria-hidden />
            </button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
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
        <Dialog.Portal>
          <Dialog.Overlay className="sheet-shade" />
          <Dialog.Content className="sheet scene-backdrop folio almanac">
            <header>
              <Dialog.Title className="brush">武将图鉴</Dialog.Title>
              <Dialog.Description className="sr-only">选择武将，查看技能、发动条件并试听语音</Dialog.Description>
              <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
            </header>
            <div className="sheet-body" key={hero.id}>
              <HeroArtwork hero={hero} />
              <HeroDetails hero={hero} />
              <VoiceSamples hero={hero} />
            </div>
            <div className="hero-grid" role="group" aria-label="切换武将" onKeyDown={event => {
              const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
              if (!step) return;
              const cards = Array.from(event.currentTarget.querySelectorAll('button'));
              const next = (cards.indexOf(event.target as HTMLButtonElement) + step + cards.length) % cards.length;
              cards[next].focus();
              setHero(heroes[next]);
              event.preventDefault();
            }}>
              {heroes.map(h => <HeroCard key={h.id} hero={h} onSelect={setHero} isSelected={h === hero} />)}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>}
      <Tutorial shortcut={!!children} />
    </nav>
  );
}
