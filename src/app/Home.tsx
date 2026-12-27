import { useEffect, useRef, useState } from 'react';
import { BookOpen, ChevronRight, LogIn, Play, X } from 'lucide-react';
import { ModeMark } from '@/components/game/ModeMark';
import { Guide, HeroSelection } from '@/components/game/HeroSelection';
import { Match } from '@/components/game/Match';
import { SoundSettings } from '@/components/game/SoundSettings';
import { Tutorial } from '@/components/game/tutorial/Tutorial';
import { createRoom, lastMatch, RoomCreationError, type CreationStage } from '@/lib/multiplayer/roomClient';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PlayerColor } from '@/types/game';
import type { RoomSettings } from '@/types/multiplayer';
import { ContinueGame, HistoryButton } from './Records';
import { useArchive } from '@/store/archive';
import { getAllHeroes } from '@/lib/heroes';
import { Story } from './Story';
import { Library } from './Library';
import { RoomSetup } from './RoomSetup';
import { AiSetup } from './AiSetup';
import { PlayerPanel } from './PlayerPanel';
import { Announcement } from './Announcement';
import { RiverScene } from './RiverScene';
import { useEffects } from '@/effects/preferences';
import './home.css';

// Two shared atlases serve the entire roster. Let the cover and font load first.
function preparePortraits() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return;
  const warm = () => {
    for (const src of new Set(getAllHeroes().map(hero => hero.avatar))) {
      if (!src) continue;
      const image = new Image();
      image.fetchPriority = 'low';
      image.src = src;
      void image.decode?.().catch(() => {});
    }
  };
  if (window.requestIdleCallback) {
    const id = window.requestIdleCallback(warm);
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(warm, 300);
  return () => window.clearTimeout(id);
}

function useLastMatch(enabled: boolean) {
  // undefined while checking, null once there is no game to resume.
  const [match, setMatch] = useState<Awaited<ReturnType<typeof lastMatch>> | null>();
  useEffect(() => {
    if (!enabled) return;
    let lookup: AbortController;
    function refresh() {
      lookup?.abort();
      lookup = new AbortController();
      const { signal } = lookup;
      void lastMatch(signal).then(next => {
        if (!signal.aborted) setMatch(next ?? null);
      }).catch(() => { /* Retry when the connection or tab returns. */ });
    }
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      lookup.abort();
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [enabled]);
  return match;
}

export default function Home({ openRoom }: { openRoom(id: string, watch?: boolean): void }) {
  const { active } = useEffects();
  const beginner = useArchive(s => !s.games.length);
  const phase = useGameStore(state => state.gameState?.gamePhase);
  const match = useLastMatch(phase === GamePhase.HERO_SELECTION);
  const initializeGame = useGameStore(state => state.initializeGame);
  const choosingHeroes = useGameStore(state => state.isHeroSelectionOpen);
  const attempt = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<CreationStage>();
  const [code, setCode] = useState('');
  const [entering, setEntering] = useState(false);
  const roomCodeButton = useRef<HTMLButtonElement>(null);
  const [settingUp, setSettingUp] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => initializeGame(), [initializeGame]);
  useEffect(preparePortraits, []);

  function cancel() {
    if (!attempt.current) return;
    attempt.current.abort();
    attempt.current = null;
    setStage(undefined);
  }
  function closeCode() {
    setEntering(false);
    requestAnimationFrame(() => roomCodeButton.current?.focus());
  }
  useEffect(() => {
    if (choosingHeroes) cancel();
    return cancel;
  }, [choosingHeroes]);

  async function enter(setup: string | RoomSettings) {
    if (attempt.current) return;
    const controller = new AbortController();
    attempt.current = controller;
    setError('');
    setStage('连接中…');
    try {
      const id = await createRoom(controller.signal, setStage, setup);
      if (controller.signal.aborted) return;
      openRoom(id, typeof setup !== 'string' && setup.watchFirst && setup.allowSpectators);
      attempt.current = null;
    } catch (cause) {
      if (controller.signal.aborted) return;
      cancel();
      setError(cause instanceof RoomCreationError ? cause.message : '无法打开房间，请刷新页面后重试。');
    }
  }

  if (!phase) return null;
  return (
    <main data-testid="game-container">
      {phase === GamePhase.HERO_SELECTION ? (
        <section className="cover" data-motion={active}>
          {active && <RiverScene />}
          <header className="cover-tools">
            <PlayerPanel profile />
            <PlayerPanel gift="home" />
            {import.meta.env.VITE_VERCEL_ENV === 'preview' && <span className="preview-stamp">测试版</span>}
            <Announcement />
            <Tutorial />
            <SoundSettings />
          </header>
          <div className="menu">
            <div className="title-art">
              <h1 className="brush" aria-label="楚汉棋战"><span>楚汉</span><span>棋战</span></h1>
              <p className="subtitle">Warlord Chess</p>
            </div>
            <div className="quick-play">
              {match && (
                <button type="button" className="continue-match" aria-label="继续未完成的对局" disabled={!!stage}
                  onClick={() => openRoom(match.roomId)}>
                  <Play size={18} aria-hidden />
                  <span>继续未完成的对局<small>{match.color === PlayerColor.RED ? '红方' : '黑方'} · {match.hero} · {match.moves} 步</small></span>
                  <ChevronRight size={18} aria-hidden />
                </button>
              )}
              <ContinueGame disabled={!!stage} />
              {beginner && !match && <Tutorial><BookOpen size={16} />新手入门 · 跟着走四步<ChevronRight size={15} /></Tutorial>}
            </div>
            <nav className="modes" aria-label="开始对局" onKeyDown={event => {
              if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
              const modes = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.banner'));
              const index = modes.indexOf(document.activeElement as HTMLButtonElement);
              if (index < 0) return;
              event.preventDefault();
              modes[(index + (event.key === 'ArrowRight' ? 1 : -1) + modes.length) % modes.length].focus();
            }}>
              <HeroSelection />
              <AiSetup onOpen={cancel} />
              <Story onOpen={cancel} />
              <button className="banner ink" onClick={stage ? cancel : () => setSettingUp(true)}
                aria-label={stage ? '取消连接' : '联机对弈'} aria-describedby="online-mode">
                <ModeMark mode="online" /><span aria-live="polite">{stage ?? '联机对弈'}<small id="online-mode">
                  {stage ? '点击取消' : error ? '点击重试' : '邀请好友 · 武将或经典'}
                </small></span>
                <ChevronRight />
              </button>
              <RoomSetup open={settingUp} close={() => setSettingUp(false)} create={enter} />
            </nav>
            <footer className="home-nav">
              <Guide><HistoryButton /><Library /><PlayerPanel /></Guide>
              {!entering ? (
                <button type="button" className="join-code" disabled={!!stage} ref={roomCodeButton}
                  onClick={() => { setEntering(true); setError(''); }}>
                  <LogIn size={17} aria-hidden />输入房间码加入
                </button>
              ) : (
                <form className="code-form" onKeyDown={event => {
                  if (event.key === 'Escape') closeCode();
                }} onSubmit={event => {
                  event.preventDefault();
                  if (code.length === 6) void enter(code);
                }}>
                  <input aria-label="房间码" inputMode="numeric" autoFocus maxLength={6} placeholder="6 位房间码"
                    value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
                  <button type="submit" disabled={!!stage || code.length !== 6}>加入</button>
                  <button type="button" aria-label="取消输入" onClick={closeCode}><X size={16} /></button>
                </form>
              )}
              {error && <p role="alert" className="room-error">{error}</p>}
            </footer>
          </div>
        </section>
      ) : <Match />}
    </main>
  );
}
