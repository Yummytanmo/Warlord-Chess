import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { MultiplayerHeroSelection } from '@/components/game/MultiplayerHeroSelection';
import { SidePicker } from '@/components/game/SidePicker';
import { Match } from '@/components/game/Match';
import { RequestDialog } from '@/components/game/RequestDialog';
import { SoundSettings } from '@/components/game/SoundSettings';
import { leaveRoom, sendAction } from '@/lib/multiplayer/roomClient';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, type PlayerColor } from '@/types/game';
import { requestNames } from '@/types/multiplayer';
import { useRoom } from './useRoom';
import { InviteLink, RecallOpponent, ResumeSeat } from './Recovery';
import { ControlLabel, RoomClock } from './RoomClock';
import type { TimeControl } from '@/lib/multiplayer/clock';

const playerName = (name: string) => name.replace(/^Player ([12])$/, '玩家 $1');

function Invite({ code, color, control }: { code?: string; color: PlayerColor; control?: TimeControl }) {
  const link = location.origin + location.pathname;
  return (
    <section className="paper invite">
      <h2 className="text-2xl font-bold text-red-900">等待对手加入</h2>
      <SidePicker color={color} alone />
      <ControlLabel control={control} />
      <div className="invite-details">
        <QRCodeSVG value={link} size={116} marginSize={3} title="扫码加入房间" />
        <div>
          <p>邀请好友扫码或输入房间码</p>
          <strong aria-label="房间码">{code}</strong>
          <p>好友自动执另一方</p>
        </div>
      </div>
      <InviteLink link={link} label="房间链接" />
    </section>
  );
}

const resumeToken = () => new URLSearchParams(location.hash.slice(1)).get('resume');

export default function Room({ roomId }: { roomId: string }) {
  const [token, setToken] = useState(resumeToken);
  useEffect(() => {
    function readLink() {
      const next = resumeToken();
      if (next === null) return;
      setToken(next);
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    readLink();
    window.addEventListener('hashchange', readLink);
    return () => window.removeEventListener('hashchange', readLink);
  }, []);
  if (token !== null) return <ResumeSeat key={token} roomId={roomId} token={token} onResume={() => setToken(null)} />;
  return <JoinedRoom roomId={roomId} />;
}

function JoinedRoom({ roomId }: { roomId: string }) {
  const { room, error } = useRoom(roomId);
  const playerColor = useGameStore(state => state.playerColor);
  const opponent = room?.players.find(p => p.color !== playerColor);
  const pending = room?.pending;
  const phase = room?.gameState.gamePhase;
  useEffect(() => {
    if (phase === GamePhase.PLAYING) window.scrollTo(0, 0);
  }, [phase]);

  return (
    <main className="room">
      <header className="game-head">
        <h1 className="brush">楚汉棋战 {room?.status !== 'waiting' && <span className="font-mono text-sm text-stone-600">#{roomId.slice(0, 8)}</span>}</h1>
        {room?.clock && room.gameState.gamePhase !== GamePhase.HERO_SELECTION
          ? <RoomClock key={room.revision} room={room} mine={playerColor} />
          : <div className="flex flex-wrap gap-4 text-sm">
          {room?.players.map(p => (
            <span key={p.color} className={p.color === 'red' ? 'text-red-800' : 'text-slate-900'}>
              {p.color === 'red' ? '红方' : '黑方'} · {playerName(p.displayName)}
              {p.color === playerColor && '（您）'}{!p.isConnected && '（离线）'}
            </span>
          ))}
          {room?.status === 'active' && <ControlLabel control={room.clock?.control} />}
        </div>}
        <nav className="sound-nav">
          <SoundSettings />
          <a href="/" className="text-sm underline underline-offset-4" onClick={event => {
            if (room?.status === 'active' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
              leaveRoom(roomId, room.revision);
            }
          }}>返回首页</a>
        </nav>
      </header>
      {error && room && <p className="waiting" role="alert">{error}</p>}
      {error && !room ? <p className="invite paper" role="alert">{error}</p> : !room || !playerColor ? <p className="invite paper">正在加入房间…</p> : (
        <>
          {room.status === 'active' && opponent?.isConnected === false && <RecallOpponent roomId={room.id} />}
          {room.status === 'waiting' ? <Invite code={room.code} color={playerColor} control={room.clock?.control} /> : room.gameState.gamePhase === GamePhase.HERO_SELECTION
            ? <MultiplayerHeroSelection playerColor={playerColor} opponentConnected={opponent?.isConnected}
                swapPending={pending?.kind === 'swap' && pending.from === playerColor} />
            : <Match />}
          {pending && (pending.from === playerColor
            ? pending.kind !== 'swap' && <p role="status" className="waiting">等待对手回应{requestNames[pending.kind]}请求…</p>
            : <RequestDialog kind={pending.kind} from={pending.from} opponent={playerName(opponent?.displayName || '对手')}
                onRespond={accept => void sendAction({ type: 'respond', kind: pending.kind, accept })} />)}
        </>
      )}
    </main>
  );
}
