import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { MultiplayerHeroSelection } from '@/components/game/MultiplayerHeroSelection';
import { Match } from '@/components/game/Match';
import { RequestDialog } from '@/components/game/RequestDialog';
import { SoundSettings } from '@/components/game/SoundSettings';
import { sendAction } from '@/lib/multiplayer/roomClient';
import { useGameStore } from '@/store/gameStore';
import { GamePhase } from '@/types/game';
import { requestNames } from '@/types/multiplayer';
import { useRoom } from './useRoom';

const playerName = (name: string) => name.replace(/^Player ([12])$/, '玩家 $1');

function Invite({ code }: { code?: string }) {
  const link = location.origin + location.pathname;
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('链接已复制到剪贴板！');
    } catch {
      const input = document.querySelector<HTMLInputElement>('#invite');
      input?.select();
      if (document.execCommand?.('copy')) toast.success('链接已复制到剪贴板！');
      else toast('请手动复制已选中的链接');
    }
  }
  return (
    <section className="paper invite">
      <h2 className="text-2xl font-bold text-red-900">等待对手加入</h2>
      <div className="invite-details">
        <QRCodeSVG value={link} size={116} marginSize={3} title="扫码加入房间" />
        <div>
          <p>邀请好友扫码或输入房间码</p>
          <strong aria-label="房间码">{code}</strong>
          <p>双方到齐后即可选将</p>
        </div>
      </div>
      <div className="flex gap-2">
        <input id="invite" aria-label="房间链接" readOnly value={link} onFocus={e => e.target.select()}
          className="min-w-0 flex-1 rounded-lg border px-3 font-mono text-sm" />
        <button className="primary" onClick={copy}>复制链接</button>
      </div>
    </section>
  );
}

export default function Room({ roomId }: { roomId: string }) {
  const { room, error } = useRoom(roomId);
  const playerColor = useGameStore(state => state.playerColor);
  const opponent = room?.players.find(p => p.color !== playerColor);
  const pending = room?.pending;

  return (
    <main className="room">
      <header className="game-head">
        <h1 className="brush">楚汉棋战 {room?.status !== 'waiting' && <span className="font-mono text-sm text-stone-600">#{roomId.slice(0, 8)}</span>}</h1>
        <div className="flex flex-wrap gap-4 text-sm">
          {room?.players.map(p => (
            <span key={p.color} className={p.color === 'red' ? 'text-red-800' : 'text-slate-900'}>
              {p.color === 'red' ? '红方' : '黑方'} · {playerName(p.displayName)}
              {p.color === playerColor && '（您）'}{!p.isConnected && '（离线）'}
            </span>
          ))}
        </div>
        <nav className="sound-nav">
          <SoundSettings />
          <a href="/" className="text-sm underline underline-offset-4">返回首页</a>
        </nav>
      </header>
      {error && room && <p className="waiting" role="alert">{error}</p>}
      {error && !room ? <p className="invite paper" role="alert">{error}</p> : !room || !playerColor ? <p className="invite paper">正在加入房间…</p> : (
        <>
          {room.status === 'waiting' ? <Invite code={room.code} /> : room.gameState.gamePhase === GamePhase.HERO_SELECTION
            ? <MultiplayerHeroSelection playerColor={playerColor} />
            : <Match />}
          {pending && (pending.from === playerColor
            ? <p role="status" className="waiting">等待对手回应{requestNames[pending.kind]}请求…</p>
            : <RequestDialog kind={pending.kind} opponent={playerName(opponent?.displayName || '对手')}
                onRespond={accept => void sendAction({ type: 'respond', kind: pending.kind, accept })} />)}
        </>
      )}
    </main>
  );
}
