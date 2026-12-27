import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowUpDown, Eye, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { MultiplayerHeroSelection } from '@/components/game/MultiplayerHeroSelection';
import { ClassicPreview } from '@/components/game/ModePicker';
import { SidePicker } from '@/components/game/SidePicker';
import { Match } from '@/components/game/Match';
import { BoardGate } from '@/components/game/board/BoardGate';
import { ConfirmAction, RequestDialog } from '@/components/game/RequestDialog';
import { SoundSettings } from '@/components/game/SoundSettings';
import { Tutorial } from '@/components/game/tutorial/Tutorial';
import { getHeroById } from '@/lib/heroes';
import { Portrait } from '@/components/game/Portrait';
import { changeSeat, RoomCreationError, leaveRoom, sendAction } from '@/lib/multiplayer/roomClient';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PlayerColor } from '@/types/game';
import { requestNames, type HeroPreviews, type RoomView } from '@/types/multiplayer';
import { useRoom } from './useRoom';
import { RoomChat, ViewerCount } from './RoomChat';
import { InviteLink, RecallOpponent, ResumeSeat } from './Recovery';
import { ControlLabel, RoomClock } from './RoomClock';
import './seats.css';
import './roomLobby.css';
import type { TimeControl } from '@/lib/multiplayer/clock';

const playerName = (name: string) => name.replace(/^Player ([12])$/, '玩家 $1');

function Invitation({ code }: { code?: string }) {
  const link = location.origin + location.pathname;
  return (
    <div className="muster-invite">
      <h3>邀请好友</h3>
      <div className="invite-details">
        <QRCodeSVG value={link} size={144} marginSize={3} title="扫码加入房间" />
        <div>
          <p>扫码或输入房间码</p>
          <strong aria-label="房间码">{code}</strong>
        </div>
      </div>
      <InviteLink link={link} label="房间链接" />
    </div>
  );
}

function Invite({ code, color, control }: { code?: string; color: PlayerColor; control?: TimeControl }) {
  return (
    <section className="muster">
      <header><h2 className="brush">等待对手加入</h2><ControlLabel control={control} /></header>
      <div className="muster-columns">
        <div className="muster-seats">
          <h3>我的席位</h3>
          <SidePicker color={color} alone />
          <p>好友自动执另一方</p>
        </div>
        <Invitation code={code} />
      </div>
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
      <Dialog.Content className="ink-panel sheet recall-sheet">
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

function SeatLobby({ room, mine, watching, choose, busy }: {
  room: RoomView; mine: PlayerColor | null; watching: boolean; busy: boolean;
  choose(color: PlayerColor | null): void;
}) {
  return <section className="muster seat-lobby">
    <header>
      <h2 className="brush">{mine ? '等待对手加入' : '选择席位'}</h2>
      <ControlLabel control={room.clock?.control} />
    </header>
    <div className="muster-columns">
      <div className="muster-seats">
        <h3>{room.gameState.mode === 'classic' ? '经典象棋' : '武将对战'}</h3>
        <div className="seat-choices" role="group" aria-label="选择席位">
          {[PlayerColor.RED, PlayerColor.BLACK].map(color => {
            const player = room.players.find(p => p.color === color);
            const label = color === PlayerColor.RED ? '红方先手' : '黑方后手';
            return <button key={color} className={color} aria-pressed={mine === color} aria-label={label}
              disabled={!!player || busy} data-vacant={!player} onClick={() => choose(color)}>
              <b>{label}</b>
              <span>{player ? playerName(player.displayName) + (mine === color ? '（我）' : '') : '空位 · 点击入座'}</span>
            </button>;
          })}
          {(room.allowSpectators || watching) && <button disabled={watching || busy} aria-pressed={watching}
            className="watch-seat" onClick={() => choose(null)}>
            <Eye size={16} />{watching ? '已在观战席' : mine ? '让座并观战' : '进入观战席'}
          </button>}
        </div>
        <p>{room.gameState.mode === 'classic' ? '双方准备后开局，准备时可换边。' : '双方入座后自动进入选将，可申请换边。'}</p>
      </div>
      <Invitation code={room.code} />
    </div>
  </section>;
}

function ClassicLobby({ room, mine }: { room: RoomView; mine: PlayerColor | null }) {
  const me = room.players.find(p => p.color === mine);
  const other = room.players.find(p => p.color !== mine);
  const swapping = room.pending?.kind === 'swap' && room.pending.from === mine;
  return <section className="muster lobby classic-lobby">
    <header>
      <h2 className="brush">经典象棋</h2>
      {me && <SidePicker color={me.color} pending={swapping} offline={!other?.isConnected} />}
    </header>
    <ClassicPreview seats={room.players} />
    <footer>
      <span role="status">{!me ? '等待双方准备' : swapping ? '等待换边答复…' : !other?.isConnected ? '等待对手重连…'
        : me.ready ? '等待对手准备…' : other.ready ? '对手已就绪' : '双方准备后开局'}</span>
      {me && <button type="button" className={me.ready ? 'plain' : 'primary'}
        disabled={swapping || (!me.ready && !other?.isConnected)}
        onClick={() => void sendAction({ type: me.ready ? 'unready' : 'ready' })}>
        {me.ready ? '取消准备' : '准备'}
      </button>}
    </footer>
  </section>;
}

function WatchLobby({ room, previews }: { room: RoomView; previews: HeroPreviews }) {
  return <section className="muster muster-watch">
    <h2 className="brush">等待双方选将</h2>
    <div role="status">{room.players.map(p => {
      const id = room.gameState.players.find(side => side.color === p.color)?.hero.id || previews[p.color];
      const hero = id && getHeroById(id);
      return <article key={p.color} className={p.color}>
        <b>{p.color === 'red' ? '红方' : '黑方'} · {!p.isConnected ? '离线' : p.ready ? '已就绪' : '选将中'}</b>
        {hero ? <Portrait hero={hero} /> : <div className="portrait empty-portrait">待选</div>}
        <strong>{hero ? hero.name : '尚未选择'}</strong>
      </article>;
    })}</div>
    <p>双方确认后自动显示棋盘。</p>
  </section>;
}

const resumeToken = () => new URLSearchParams(location.hash.slice(1)).get('resume');

export default function Room({ roomId }: { roomId: string }) {
  const [connection, reconnect] = useState(0);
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
  return <JoinedRoom key={connection} roomId={roomId} enter={watch => {
    history.replaceState(history.state, '', location.pathname + (watch ? '?watch=1' : ''));
    reconnect(value => value + 1);
  }} />;
}

function JoinedRoom({ roomId, enter }: { roomId: string; enter(watch: boolean): void }) {
  const spectating = new URLSearchParams(location.search).get('watch') === '1';
  const [flipView, setFlipView] = useState(false);
  const [busy, setBusy] = useState(false);
  const { room, error, canSpectate, chat, previews } = useRoom(roomId, spectating);
  const playerColor = useGameStore(state => state.playerColor);
  async function choose(color: PlayerColor | null) {
    if (!room || busy) return;
    setBusy(true);
    try {
      if (color || playerColor) {
        await changeSeat(roomId, spectating ? Math.floor(room.revision / 4) : room.revision, color);
      }
      enter(!color && !!room.allowSpectators);
    } catch (cause) {
      toast.error(cause instanceof RoomCreationError ? cause.message : '操作未确认，请检查连接后重试');
      setBusy(false);
    }
  }
  const opponent = room?.players.find(p => p.color !== playerColor);
  const pending = room?.pending;
  const phase = room?.gameState.gamePhase;
  const classic = room?.gameState.mode === 'classic';
  useEffect(() => {
    if (phase === GamePhase.PLAYING) window.scrollTo(0, 0);
  }, [phase]);

  return (
    <main className={!room || phase === GamePhase.HERO_SELECTION ? 'room prebattle scene-backdrop' : 'room'}>
      <header className="game-head">
        <h1 className="brush">{classic && phase !== GamePhase.HERO_SELECTION ? '经典象棋' : '楚汉棋战'} {spectating ? <span className="watch-badge">观战中</span> : room?.status !== 'waiting' && <span className="font-mono text-sm text-stone-600">#{roomId.slice(0, 8)}</span>}</h1>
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
          {room?.allowSpectators && playerColor && <InviteViewers id={room.id} count={chat?.viewers ?? 0} />}
          {spectating && room && <ViewerCount count={chat?.viewers ?? 0} />}
          {spectating && room && phase !== GamePhase.HERO_SELECTION &&
            <button className="watch-tool flip-watch" aria-label="翻转棋盘" title="翻转棋盘" aria-pressed={flipView} onClick={() => setFlipView(!flipView)}>
              <ArrowUpDown size={16} /><span>翻转棋盘</span>
            </button>}
          {room && playerColor && (!room.lobby || !room.allowSpectators) && phase !== GamePhase.PLAYING &&
            <div className="release-seat">
              <ConfirmAction title="让出席位，返回选座" onConfirm={() => void choose(null)}
                detail={phase === GamePhase.GAME_OVER ? '本局将结束，不能再悔棋。其他人可接替你的席位。' : '双方将取消准备，其他人可接替你的席位。'}>
                返回选座
              </ConfirmAction>
            </div>}
          {room && (playerColor || spectating) && <RoomChat chat={chat} withViewers={spectating || !!room.allowSpectators}
            timed={!!room.clock && phase === GamePhase.PLAYING} />}
          <Tutorial timed={!!room?.clock && phase === GamePhase.PLAYING} />
          <SoundSettings />
          <a href="/" className="text-sm underline underline-offset-4" onClick={event => {
            if (playerColor && room && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
              leaveRoom(roomId, room.revision);
            }
          }}>返回首页</a>
        </nav>
      </header>
      {error && room && <p className="waiting" role="alert">{error}</p>}
      {error && !room ? <section className="invite ink-panel watch-lobby">
        <p role="alert">{error}</p>
        {canSpectate && <a className="primary" href="?watch=1"><Eye size={18} />进入观战</a>}
      </section> : !room ? <p className="invite ink-panel">{spectating ? '正在连接观战…' : '正在加入房间…'}</p>
        : room.lobby ? <SeatLobby room={room} mine={playerColor} watching={spectating} busy={busy} choose={choose} />
        : spectating ? (phase === GamePhase.HERO_SELECTION
          ? classic ? <ClassicLobby room={room} mine={null} /> : <WatchLobby room={room} previews={previews} />
          : <Match seats={room.players} flipView={flipView} />)
        : playerColor && (
        <>
          {room.status === 'active' && opponent?.isConnected === false && <RecallOpponent roomId={room.id} />}
          {room.status === 'waiting' ? <Invite code={room.code} color={playerColor} control={room.clock?.control} /> : room.gameState.gamePhase === GamePhase.HERO_SELECTION
            ? <BoardGate>{classic ? <ClassicLobby room={room} mine={playerColor} />
              : <MultiplayerHeroSelection key={room.gameState.roundId} share={room.allowSpectators} playerColor={playerColor} opponentConnected={opponent?.isConnected}
                swapPending={pending?.kind === 'swap' && pending.from === playerColor} />}</BoardGate>
            : <Match seats={room.players} />}
          {pending && (pending.from === playerColor
            ? pending.kind !== 'swap' && <p role="status" className="waiting">等待对手回应{requestNames[pending.kind]}请求…</p>
            : <RequestDialog classic={classic} kind={pending.kind} from={pending.from} opponent={playerName(opponent?.displayName || '对手')}
                onRespond={accept => void sendAction({ type: 'respond', kind: pending.kind, accept })} />)}
        </>
      )}
    </main>
  );
}
