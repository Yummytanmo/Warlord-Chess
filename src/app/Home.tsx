import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Globe2 } from 'lucide-react';
import { Guide, HeroSelection } from '@/components/game/HeroSelection';
import { Match } from '@/components/game/Match';
import { SoundSettings } from '@/components/game/SoundSettings';
import { createRoom, RoomCreationError, type CreationStage } from '@/lib/multiplayer/roomClient';
import { useGameStore } from '@/store/gameStore';
import { GamePhase } from '@/types/game';

export default function Home({ openRoom }: { openRoom(id: string): void }) {
  const phase = useGameStore(state => state.gameState?.gamePhase);
  const initializeGame = useGameStore(state => state.initializeGame);
  const choosingHeroes = useGameStore(state => state.isHeroSelectionOpen);
  const attempt = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<CreationStage>();
  const [code, setCode] = useState('');
  const [entering, setEntering] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => initializeGame(), [initializeGame]);

  function cancel() {
    if (!attempt.current) return;
    attempt.current.abort();
    attempt.current = null;
    setStage(undefined);
  }
  useEffect(() => {
    if (choosingHeroes) cancel();
    return cancel;
  }, [choosingHeroes]);

  async function enter(inviteCode?: string) {
    if (attempt.current) return;
    const controller = new AbortController();
    attempt.current = controller;
    setError('');
    setStage('连接中…');
    try {
      const id = await createRoom(controller.signal, setStage, inviteCode);
      if (controller.signal.aborted) return;
      openRoom(id);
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
        <section className="cover">
          <SoundSettings />
          <div className="menu">
            <h1 className="brush">楚汉棋战<span aria-hidden>对弈</span></h1>
            <p className="subtitle">Warlord Chess</p>
            <div className="modes">
              <HeroSelection />
              <button className="banner ink" onClick={stage ? cancel : () => enter()}
                aria-label={stage ? '取消连接' : '联机对弈'} aria-describedby="online-mode">
                <Globe2 /><span aria-live="polite">{stage ?? '联机对弈'}<small id="online-mode">
                  {stage ? '点击取消' : error ? '点击重试' : '创建房间，邀请好友'}
                </small></span>
                <ChevronRight />
              </button>
              {!entering ? (
                <button type="button" className="join-code" disabled={!!stage}
                  onClick={() => { setEntering(true); setError(''); }}>输入房间码加入</button>
              ) : (
                <form className="code-form" onSubmit={event => {
                  event.preventDefault();
                  if (code.length === 6) void enter(code);
                }}>
                  <input aria-label="房间码" inputMode="numeric" autoFocus maxLength={6} placeholder="6 位房间码"
                    value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
                  <button type="submit" disabled={!!stage || code.length !== 6}>加入</button>
                </form>
              )}
              {error && <p role="alert" className="room-error">{error}</p>}
            </div>
            <Guide />
          </div>
        </section>
      ) : <Match />}
    </main>
  );
}
