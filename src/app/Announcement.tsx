import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { ArrowLeft, ArrowUpRight, Check, ChevronDown, Copy, History, Megaphone, MessagesSquare, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { feedbackGroup as group, pastReleases, release } from './releaseNotes';
import { PlayerPanel } from './PlayerPanel';
import './announcement.css';

const readKey = 'warlord-chess.announcement';

function hasUnreadRelease() {
  try {
    return localStorage.getItem(readKey) !== release.id;
  } catch {
    return true;
  }
}

function FeedbackGroup() {
  const number = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  async function copyNumber() {
    try {
      await navigator.clipboard.writeText(group.number);
      setStatus('已复制');
    } catch {
      number.current?.select();
      setStatus('请手动复制');
    }
  }

  return (
    <section className="feedback-group" aria-label="交流与反馈" tabIndex={-1}>
      <div>
        <h3 className="brush">交流与反馈</h3>
        <p>{group.name}</p>
        <div className="group-number">
          <input ref={number} readOnly aria-label="QQ 群号" value={group.number} onFocus={e => e.target.select()} />
          <button type="button" onClick={copyNumber} aria-live="polite">
            {status === '已复制' ? <Check size={14} /> : <Copy size={14} />}
            {status || '复制群号'}
          </button>
        </div>
        <a href={group.url} target="_blank" rel="noopener noreferrer">加入 QQ 群<ArrowUpRight size={15} /></a>
      </div>
      <QRCodeSVG value={group.url} title="使用 QQ 扫码加群" size={148} marginSize={4} level="M" fgColor="#11192e" />
    </section>
  );
}

function ReleaseChanges({ items }: { items: typeof release.updates }) {
  return (
    <ul className="release-changes">
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title}>
          <Icon size={17} aria-hidden />
          <strong>{title}</strong>
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

function ReleaseContent({ post }: { post: typeof release }) {
  const { feature, updates, changelog } = post;
  return (
    <>
      <section className="release-feature">
        <div className="release-art"><img src={feature.image} alt="" /></div>
        <div>
          <h3><span>{feature.tag}</span> <strong className="brush">{feature.title}</strong></h3>
          <p>{feature.description}</p>
        </div>
      </section>
      <h3 className="release-heading brush">版本亮点</h3>
      <ReleaseChanges items={updates} />
      {post === release && <PlayerPanel gift="announcement" />}
      {changelog?.length ? (
        <details className="release-log">
          <summary>
            {post === release ? <strong>{changelog[0].title}</strong> : <><strong>更新日志</strong><span>{changelog[0].title}</span></>}
            <time dateTime={changelog[0].date}>{changelog[0].date.replaceAll('-', '.')}</time>
            <ChevronDown size={16} aria-hidden />
          </summary>
          {changelog.map((entry, index) => (
            <section key={entry.date}>
              {index > 0 && <h4>{entry.title} · <time dateTime={entry.date}>{entry.date.replaceAll('-', '.')}</time></h4>}
              <ReleaseChanges items={entry.items} />
            </section>
          ))}
        </details>
      ) : null}
    </>
  );
}

function ReleaseHistory() {
  return pastReleases.map(post => (
    <details key={post.id} className="past-release" onToggle={event => {
      if (event.currentTarget.open) event.currentTarget.scrollIntoView({ block: 'start' });
    }}>
      <summary>
        <span className="release-version">v{post.version}</span>
        <span>
          <strong className="brush">{post.feature.title}{post.feature.tag === '测试版' && '（测试版）'}</strong>
          <small>{post.updates.slice(0, 3).map(item => item.title).join(' · ')}</small>
        </span>
        <time dateTime={post.date}>{post.date.replaceAll('-', '.')}</time>
        <ChevronDown size={16} aria-hidden />
      </summary>
      <ReleaseContent post={post} />
    </details>
  ));
}

export function Announcement() {
  const [history, setHistory] = useState(false);
  const [unread, setUnread] = useState(hasUnreadRelease);
  const body = useRef<HTMLDivElement>(null);

  function showFeedback() {
    const feedback = body.current?.querySelector<HTMLElement>('.feedback-group');
    feedback?.focus({ preventScroll: true });
    feedback?.scrollIntoView({ block: 'nearest' });
  }

  function changeOpen(next: boolean) {
    if (!next) return;
    setHistory(false);
    setUnread(false);
    try { localStorage.setItem(readKey, release.id); } catch { /* Storage is optional. */ }
  }

  return (
    <Dialog.Root onOpenChange={changeOpen}>
      <Dialog.Trigger className="notice-toggle" aria-label="公告与反馈"
        aria-description={unread ? '有未读公告' : undefined} data-unread={unread || undefined}>
        <Megaphone size={17} />公告
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="sheet-shade" />
        <Dialog.Content className="sheet scene-backdrop folio bulletin">
          <header>
            <Dialog.Title className="brush">{history ? '历史公告' : '游戏公告'}</Dialog.Title>
            {!history && <>
              <span className="release-version">v{release.version}</span>
              <time dateTime={release.date}>{release.date.replaceAll('-', '.')}</time>
            </>}
            <Dialog.Close aria-label="关闭公告"><X size={21} /></Dialog.Close>
          </header>
          <Dialog.Description className="sr-only">{history ? '展开查看往期公告' : '本次更新内容与 QQ 群反馈方式'}</Dialog.Description>
          <div ref={body} className={history ? 'sheet-body release-archive' : 'sheet-body latest-release'} key={history ? 'history' : 'latest'}>
            {history ? <ReleaseHistory /> : <>
              <ReleaseContent post={release} />
              <FeedbackGroup />
            </>}
          </div>
          <footer>
            <button onClick={() => setHistory(!history)}>
              {history ? <><ArrowLeft size={16} />返回最新公告</> : <><History size={16} />历史公告</>}
            </button>
            {!history && <button className="feedback-jump" onClick={showFeedback}><MessagesSquare size={16} />交流反馈</button>}
            <Dialog.Close className="primary">知道了</Dialog.Close>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
