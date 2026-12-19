import { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowUpDown, Eye, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { MultiplayerHeroSelection } from '@/components/game/MultiplayerHeroSelection';
import { SidePicker } from '@/components/game/SidePicker';
import { Match } from '@/components/game/Match';
import { RequestDialog } from '@/components/game/RequestDialog';
import { SoundSettings } from '@/components/game/SoundSettings';
import { Tutorial } from '@/components/game/tutorial/Tutorial';
import { leaveRoom, sendAction } from '@/lib/multiplayer/roomClient';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, type PlayerColor } from '@/types/game';
import { requestNames, type RoomView } from '@/types/multiplayer';
import { useRoom } from './useRoom';
import { RoomChat, ViewerCount } from './RoomChat';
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

function InviteViewers({ id, count }: { id: string; count: number }) {
  const link = location.origin + '/room/' + id + '?watch=1';
  return <Dialog.Root>
    <Dialog.Trigger className="watch-tool invite-watch" title="邀请观战" aria-label="邀请观战">
      <ViewerCount count={count} /><span>邀请观战</span>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade" />
      <Dialog.Content className="paper sheet recall-sheet">
        <header>
          <Dialog.Title className="brush">邀请好友观战</Dialog.Title>
          <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
        </header>
        <Dialog.Description>扫码或打开链接即可观战并参与房间聊天，不占座位。链接在房间过期前有效，重开后可继续观看。</Dialog.Description>
        <QRCodeSVG value={link} size={148} marginSize={3} title="扫码观战" />
        <InviteLink link={link} label="观战链接" />
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

function WatchLobby({ room }: { room: RoomView }) {
  return <section className="invite paper watch-lobby">
    <h2 className="brush">等待双方选将</h2>
    <div role="status">{room.players.map(p =>
      <span key={p.color} className={p.color}>{p.color === 'red' ? '红方' : '黑方'} · {!p.isConnected ? '离线' : p.ready ? '已就绪' : '选将中'}</span>)}</div>
    <p>双方确认后自动显示棋盘。</p>
  </section>;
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
  const spectating = new URLSearchParams(location.search).get('watch') === '1';
  const [flipView, setFlipView] = useState(false);
  const { room, error, canSpectate, chat } = useRoom(roomId, spectating);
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
        <h1 className="brush">楚汉棋战 {spectating ? <span className="watch-badge">观战中</span> : room?.status !== 'waiting' && <span className="font-mono text-sm text-stone-600">#{roomId.slice(0, 8)}</span>}</h1>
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
          {room?.allowSpectators && room.players.length === 2 && <InviteViewers id={room.id} count={chat?.viewers ?? 0} />}
          {spectating && room && <ViewerCount count={chat?.viewers ?? 0} />}
          {spectating && room && phase !== GamePhase.HERO_SELECTION &&
            <button className="watch-tool flip-watch" aria-label="翻转棋盘" title="翻转棋盘" aria-pressed={flipView} onClick={() => setFlipView(!flipView)}>
              <ArrowUpDown size={16} /><span>翻转棋盘</span>
            </button>}
          {room?.players.length === 2 && <RoomChat chat={chat} withViewers={spectating || !!room.allowSpectators}
            timed={!!room.clock && phase === GamePhase.PLAYING} />}
          <Tutorial timed={!!room?.clock && phase === GamePhase.PLAYING} />
          <SoundSettings />
          <a href="/" className="text-sm underline underline-offset-4" onClick={event => {
            if (!spectating && room?.status === 'active' && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
              leaveRoom(roomId, room.revision);
            }
          }}>返回首页</a>
        </nav>
      </header>
      {error && room && <p className="waiting" role="alert">{error}</p>}
      {error && !room ? <section className="invite paper watch-lobby">
        <p role="alert">{error}</p>
        {canSpectate && <a className="primary" href="?watch=1"><Eye size={18} />进入观战</a>}
      </section> : !room ? <p className="invite paper">{spectating ? '正在连接观战…' : '正在加入房间…'}</p>
        : spectating ? (phase === GamePhase.HERO_SELECTION ? <WatchLobby room={room} /> : <Match seats={room.players} flipView={flipView} />)
        : playerColor && (
        <>
          {room.status === 'active' && opponent?.isConnected === false && <RecallOpponent roomId={room.id} />}
          {room.status === 'waiting' ? <Invite code={room.code} color={playerColor} control={room.clock?.control} /> : room.gameState.gamePhase === GamePhase.HERO_SELECTION
            ? <MultiplayerHeroSelection playerColor={playerColor} opponentConnected={opponent?.isConnected}
                swapPending={pending?.kind === 'swap' && pending.from === playerColor} />
            : <Match seats={room.players} />}
          {pending && (pending.from === playerColor
            ? pending.kind !== 'swap' && <p role="status" className="waiting">等待对手回应{requestNames[pending.kind]}请求…</p>
            : <RequestDialog kind={pending.kind} from={pending.from} opponent={playerName(opponent?.displayName || '对手')}
                onRespond={accept => void sendAction({ type: 'respond', kind: pending.kind, accept })} />)}
        </>
      )}
    </main>
  );
}
