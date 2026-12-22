import { lazy, Suspense, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Award, BookOpen, Check, ChevronRight, History, Medal, Trash2, X } from 'lucide-react';
import { achievements } from '@/lib/achievements';
import { getHeroById } from '@/lib/heroes';
import { levels } from '@/lib/ai/settings';
import type { Replay } from '@/lib/replay';
import { chapters } from '@/lib/story';
import { usePlayer } from '@/store/playerStore';
import { recordLimit, removeReplay, useLibrary } from '@/store/library';
import { PlayerColor } from '@/types/game';
import './library.css';

const Review = lazy(() => import('./Review'));
const sources = { ai: 'AI 对战', local: '同屏', campaign: '闯关', story: '楚汉战役', online: '联机' };

function matchName(record: Replay) {
  const chapter = chapters.find(c => c.id === record.chapter);
  const names = record.mode === 'classic' ? '经典象棋' : record.heroes.map(id => getHeroById(id)?.name ?? '未知').join(' 对 ');
  return (chapter ? (chapter.puzzle ? '残局 ' + chapter.puzzle.number : '演练') + ' · ' + chapter.title : sources[record.source]) + ' · ' + names;
}

function result(record: Replay) {
  if (record.source === 'story') return record.winner === PlayerColor.RED ? '告捷' : '未过关';
  return !record.winner ? '和棋' : record.winner === PlayerColor.RED ? '红胜' : '黑胜';
}

function Medals() {
  const { best, studied } = useLibrary();
  const { battles, progress } = usePlayer();
  const badges = achievements(battles, progress, best, studied);
  const count = badges.filter(b => b.earned).length;
  return <>
    <div className="medal-summary">
      <Award size={36} />
      <div>已解锁 <b>{count}</b> / {badges.length} 项成就
        <progress max={badges.length} value={count} aria-label="成就总进度" />
      </div>
    </div>
    <p className="journal-note">按本机战绩、战役记录和当前档案的闯关进度计算。悔棋后吃将统计随之更新。</p>
    <ul className="medals">
      {badges.sort((a, b) => Number(b.earned) - Number(a.earned)).map(item => <li key={item.name} data-earned={item.earned}>
        <Medal size={25} />
        <div><b>{item.name}</b>
          <span>{item.earned ? <><Check size={13} />已解锁</> : item.score + ' / ' + item.target}</span>
          <p>{item.text}</p>
        </div>
      </li>)}
    </ul>
  </>;
}

function Records() {
  const records = useLibrary(s => s.records);
  const [deleting, confirm] = useState('');
  return <>
    <p className="journal-note">本机保留最近 {recordLimit} 局有操作的终局棋谱，包含技能和跳过。观战不自动保存。</p>
    {!records.length && <div className="journal-empty">
      <BookOpen size={36} /><b>还没有棋谱</b>
      下完一局，便可以在这里逐步回看。
    </div>}
    {records.map(record => <div className="record-row" key={record.id}>
      {deleting === record.id ? <>
        <span>从本机删除这份棋谱？</span>
        <button onClick={() => confirm('')}>取消</button>
        <button className="red" onClick={() => { removeReplay(record.id); confirm(''); }}>确认删除</button>
      </> : <>
        <ReviewButton record={record} list />
        <button aria-label={'删除棋谱 · ' + matchName(record)} onClick={() => confirm(record.id)}><Trash2 size={16} /></button>
      </>}
    </div>)}
  </>;
}

export function Library({ profile = false }: { profile?: boolean }) {
  const persistent = useLibrary(s => s.persistent);
  const [tab, setTab] = useState<'成就' | '复盘'>('成就');
  return <Dialog.Root>
    {profile ? <Dialog.Trigger className="journal-link" onClick={() => setTab('成就')}>
      <Medal size={18} />我的成就与棋谱<ChevronRight size={16} />
    </Dialog.Trigger> : <>
      <Dialog.Trigger aria-label="我的成就" onClick={() => setTab('成就')}><Medal />成就</Dialog.Trigger>
      <Dialog.Trigger aria-label="棋局复盘" onClick={() => setTab('复盘')}><History />复盘</Dialog.Trigger>
    </>}
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade journal-shade" />
      <Dialog.Content className="sheet paper journal-sheet">
        <header>
          <Dialog.Title className="brush">{tab === '成就' ? '我的成就' : '棋局复盘'}</Dialog.Title>
          <Dialog.Description className="sr-only">查看成就进度和本机最近的棋局记录</Dialog.Description>
          <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
        </header>
        <div className="mode-tabs">
          <button aria-pressed={tab === '成就'} onClick={() => setTab('成就')}><Medal size={17} />成就</button>
          <button aria-pressed={tab === '复盘'} onClick={() => setTab('复盘')}><History size={17} />复盘</button>
        </div>
        <div className="sheet-body" key={tab}>
          {!persistent && <p role="alert">当前浏览器无法保存本机记录。</p>}
          {tab === '成就' ? <Medals /> : <Records />}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function ReviewButton({ record, list = false }: { record: Replay; list?: boolean }) {
  const name = matchName(record);
  return <Dialog.Root>
    {list ? <Dialog.Trigger className="record-title">
      <span data-result={record.winner}>{result(record)}</span>
      <span><b>{name}</b>
        <small>{new Date(record.at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
          {record.difficulty && !record.chapter && ' · ' + levels[record.difficulty]?.name} · {record.actions.length} 次操作</small>
      </span>
      <ChevronRight size={17} />
    </Dialog.Trigger> : <Dialog.Trigger className="journal-link"><History size={17} />复盘本局<ChevronRight size={16} /></Dialog.Trigger>}
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade review-shade" />
      <Dialog.Content className="sheet paper review-sheet">
        <header>
          <Dialog.Title className="brush">棋局复盘</Dialog.Title>
          <Dialog.Description>{name} · {result(record)}</Dialog.Description>
          <Dialog.Close aria-label="关闭复盘"><X size={22} /></Dialog.Close>
        </header>
        <Suspense fallback={<p>正在还原棋局…</p>}><Review record={record} /></Suspense>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
