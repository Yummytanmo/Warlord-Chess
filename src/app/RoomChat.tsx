import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AudioLines, Eye, MessageCircle, Play, Send, Smile, Volume2, VolumeX, X } from 'lucide-react';
import { playVoice, stopChatVoice, useSound } from '@/audio/player';
import {
  chatHistoryLimit, maxChatLength, quickVoices, reactions, type ChatContent, type ChatMessage, type ChatSnapshot,
} from '@/lib/multiplayer/chat';
import { RoomCreationError, sendRoomMessage } from '@/lib/multiplayer/roomClient';
import { ChatEmoji } from './ChatEmoji';
import './roomChat.css';

const roles = { red: '红方', black: '黑方', spectator: '观众' };
const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
const autoplayKey = 'warlord-chess.chat.autoplay';
const voices = Object.keys(quickVoices) as (keyof typeof quickVoices)[];
const emojis = Object.keys(reactions) as (keyof typeof reactions)[];

export function ViewerCount({ count }: { count: number }) {
  return <span className="viewer-count" aria-label="观战人数" title={count + ' 人观战'}>
    <Eye size={16} aria-hidden />{count}<span>人观战</span>
  </span>;
}

function Message({ message, mine, silent }: { message: ChatMessage; mine: boolean; silent: boolean }) {
  const { role, name, content, at } = message;
  return <div className="chat-entry" data-mine={mine}>
    <div className="chat-byline">
      <b data-role={role}>{roles[role]}</b>
      <span>{mine ? '我' : name.replace(/^Player ([12])$/, '玩家 $1')}</span>
      <time dateTime={new Date(at).toISOString()}>{clock.format(at)}</time>
    </div>
    {content.kind === 'text' ? <p className="chat-bubble" dir="auto">{content.text}</p>
      : content.kind === 'emoji' ? <div className="chat-sticker"><ChatEmoji emoji={content.emoji} />{reactions[content.emoji]}</div>
      : <button className="chat-bubble" disabled={silent} aria-label={'播放语音 ' + quickVoices[content.voice]}
          onClick={() => playVoice(content.voice, { chat: 'replay' })}>
        <Play size={13} fill="currentColor" />{quickVoices[content.voice]}
      </button>}
  </div>;
}

export function RoomChat({ chat, withViewers, timed }: {
  chat?: ChatSnapshot; withViewers: boolean; timed: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<'voice' | 'emoji' | null>('voice');
  const [unread, setUnread] = useState(0);
  const [autoplay, setAutoplay] = useState(() => {
    try { return localStorage.getItem(autoplayKey) !== 'off'; } catch { return true; }
  });
  const silent = useSound(s => s.muted || s.voice === 0);
  const lastVersion = useRef<number>();
  const log = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const messages = chat?.messages ?? [];
  const last = messages.at(-1);

  useEffect(() => {
    if (!chat) return;
    const previous = lastVersion.current;
    lastVersion.current = chat.version;
    // Never replay the history on entry, reconnection or a change of audio settings.
    if (previous === undefined || previous >= chat.version) return;
    const fresh = chat.messages.filter(m => m.id > previous);
    if (!open) setUnread(n => n + fresh.filter(m => m.sender !== chat.self).length);
    const voice = fresh.reverse().find(m => m.content.kind === 'voice');
    if (autoplay && voice?.content.kind === 'voice' && chat.serverTime - voice.at < 10_000) {
      playVoice(voice.content.voice, { chat: 'auto' });
    }
  }, [chat, open, autoplay]);
  useEffect(() => stopChatVoice, []);

  useLayoutEffect(() => {
    if (log.current && (atBottom.current || last?.sender === chat?.self)) {
      log.current.scrollTop = log.current.scrollHeight;
    }
  }, [open, last?.id, panel, chat?.self, last?.sender, error]);

  function toggleAutoplay() {
    if (autoplay) stopChatVoice();
    setAutoplay(!autoplay);
    try { localStorage.setItem(autoplayKey, autoplay ? 'off' : 'on'); } catch { /* Optional preference. */ }
  }

  async function send(content: ChatContent) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await sendRoomMessage(content);
      if (content.kind === 'text') setDraft(value => value.trim() === content.text ? '' : value);
    } catch (cause) {
      setError(cause instanceof RoomCreationError ? cause.message : '发送失败，请检查网络后重试');
    } finally {
      setPending(false);
    }
  }

  return <Dialog.Root open={open} onOpenChange={next => {
    setOpen(next);
    setError('');
    if (next) {
      setUnread(0);
      atBottom.current = true;
    }
  }}>
    <Dialog.Trigger className="chat-trigger" title="房间聊天" aria-label="房间聊天">
      <MessageCircle size={18} /><span>聊天</span>
      {unread > 0 && <b aria-label="未读消息">{unread > 99 ? '99+' : unread}</b>}
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade chat-shade" />
      <Dialog.Content className="sheet ink-panel chat-sheet" data-audio-controls
        onOpenAutoFocus={event => { event.preventDefault(); log.current?.focus(); }}>
        <header>
          <Dialog.Title>房间聊天</Dialog.Title>
          {withViewers && <ViewerCount count={chat?.viewers ?? 0} />}
          <button aria-label="语音自动播放" aria-pressed={autoplay} className="chat-audio" onClick={toggleAutoplay}>
            {autoplay && !silent ? <Volume2 size={17} /> : <VolumeX size={17} />}
            {autoplay ? '自动播放' : '手动播放'}
          </button>
          <Dialog.Close aria-label="关闭聊天"><X size={21} /></Dialog.Close>
        </header>
        <Dialog.Description>
          {withViewers ? '双方棋手和观众可见' : '仅双方棋手可见'} · 保留最近 {chatHistoryLimit} 条{timed && ' · 棋钟不停'}
        </Dialog.Description>
        <div ref={log} className="chat-log" role="log" aria-label="聊天记录" tabIndex={0}
          onScroll={e => {
            const el = e.currentTarget;
            atBottom.current = el.scrollHeight - el.clientHeight - el.scrollTop < 40;
          }}>
          {!messages.length && <div className="chat-empty">
            <div><ChatEmoji emoji="😄" /><ChatEmoji emoji="⚔️" /></div>
            <strong>和棋友打个招呼吧</strong>
            <span>输入文字，或点选下方语音和表情发送</span>
          </div>}
          {messages.map(m => <Message key={m.id} message={m} mine={m.sender === chat?.self} silent={silent} />)}
        </div>
        <div className="chat-tools">
          <button aria-pressed={panel === 'voice'} onClick={() => setPanel(panel === 'voice' ? null : 'voice')}>
            <AudioLines size={16} />快捷语音
          </button>
          <button aria-pressed={panel === 'emoji'} onClick={() => setPanel(panel === 'emoji' ? null : 'emoji')}>
            <Smile size={16} />表情
          </button>
          <span>{silent ? '游戏语音已静音' : panel && '点击即发送'}</span>
        </div>
        {panel === 'voice' && <div className="chat-voices">
          {voices.map(voice => <button key={voice} disabled={pending} onClick={() => void send({ kind: 'voice', voice })}>
            <AudioLines size={15} />{quickVoices[voice]}
          </button>)}
        </div>}
        {panel === 'emoji' && <div className="chat-emojis">
          {emojis.map(emoji => <button key={emoji} disabled={pending} onClick={() => void send({ kind: 'emoji', emoji })}>
            <ChatEmoji emoji={emoji} />{reactions[emoji]}
          </button>)}
        </div>}
        {error && <p role="alert">{error}</p>}
        <form onSubmit={event => {
          event.preventDefault();
          if (draft.trim()) void send({ kind: 'text', text: draft.trim() });
        }}>
          <input aria-label="聊天内容" maxLength={maxChatLength} value={draft} autoComplete="off" placeholder="说点什么…"
            onChange={e => setDraft(e.target.value)}
            onFocus={() => { if (matchMedia('(max-width: 720px), (max-height: 520px)').matches) setPanel(null); }}
            onKeyDown={e => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault(); }} />
          <button className="primary" disabled={pending || !draft.trim()}><Send size={16} />发送</button>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
