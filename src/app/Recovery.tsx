import { useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeft, Link2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { inviteBack, resumeRoom, RoomCreationError } from '@/lib/multiplayer/roomClient';
import { recallMinutes } from '@/types/multiplayer';

export function InviteLink({ link, label }: { link: string; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      input.current?.select();
      if (!document.execCommand?.('copy')) {
        toast('请手动复制已选中的链接');
        return;
      }
    }
    toast.success('链接已复制到剪贴板！');
  }
  return (
    <div className="flex gap-2">
      <input ref={input} aria-label={label} readOnly value={link} onFocus={e => e.target.select()}
        className="min-w-0 flex-1 rounded-lg border px-3 font-mono text-sm" />
      <button className="primary" onClick={copy}>复制链接</button>
    </div>
  );
}

const messages: Record<string, string> = {
  invalid_recall: '链接已失效、已使用或原玩家已回到对局。请联系对手重新邀请。',
  room_not_found: '房间不存在或已过期。',
  seat_lost: '该座位已在其他设备恢复。',
};

function explain(error: unknown) {
  return error instanceof RoomCreationError ? messages[error.message] ?? error.message : '连接失败，请检查网络后重试。';
}

export function RecallOpponent({ roomId }: { roomId: string }) {
  const [link, setLink] = useState<Awaited<ReturnType<typeof inviteBack>>>();
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(() => {
      setLink(undefined);
      setError('链接已过期，请重新生成。');
    }, link.expiresAt - Date.now());
    return () => clearTimeout(timer);
  }, [link]);
  async function generate() {
    if (request.current) return;
    const controller = request.current = new AbortController();
    setError('');
    setLink(undefined);
    try {
      setLink(await inviteBack(roomId, controller.signal));
    } catch (cause) {
      if (!controller.signal.aborted) setError(explain(cause));
    } finally { request.current = null; }
  }
  return (
    <div className="recall-strip">
      <span role="status">对手已离线，进度已保存</span>
      <Dialog.Root onOpenChange={open => { if (open && !link) void generate(); }}>
        <Dialog.Trigger className="primary"><Link2 aria-hidden size={16} />邀请对手回来</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="sheet-shade" />
          <Dialog.Content className="ink-panel sheet recall-sheet">
            <header>
              <Dialog.Title className="brush">邀请对手回来</Dialog.Title>
              <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
            </header>
            <Dialog.Description>持链接的人可接手离线座位，请只发给原对手。</Dialog.Description>
            {link ? <>
              <QRCodeSVG value={link.url} size={148} marginSize={3} title="扫码恢复对局" />
              <InviteLink link={link.url} label="续局链接" />
              <p>链接 {recallMinutes} 分钟内有效，仅限一次。重新生成或对手回来后，旧链接失效。</p>
            </> : error ? <p role="alert">{error}</p> : <p role="status">正在生成续局链接…</p>}
            {(link || error) && <button className="plain" onClick={generate}>重新生成</button>}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}

export function ResumeSeat({ roomId, token, onResume }: {
  roomId: string; token: string; onResume(): void;
}) {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => active.current?.abort(), []);
  async function resume() {
    if (active.current) return;
    const controller = active.current = new AbortController();
    setBusy(true);
    setError('');
    try {
      await resumeRoom(roomId, token, controller.signal);
      if (!controller.signal.aborted) onResume();
    } catch (cause) {
      if (!controller.signal.aborted) setError(explain(cause));
    } finally {
      active.current = null;
      setBusy(false);
    }
  }
  return (
    <main className="room scene-backdrop">
      <section className="ink-panel invite resume-seat">
        <h1 className="brush">返回原对局</h1>
        <p>恢复原来的执方、武将、技能状态和棋谱。确认后，原设备将无法再操作这个座位。</p>
        {error && <p role="alert">{error}</p>}
        <footer>
          <a href="/"><ChevronLeft size={16} />返回首页</a>
          <button className="primary" disabled={busy} onClick={resume}>{busy ? '正在恢复…' : '恢复对局'}</button>
        </footer>
      </section>
    </main>
  );
}
