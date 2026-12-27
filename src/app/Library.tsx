import * as Dialog from '@radix-ui/react-dialog';
import { Award, Check, ChevronRight, Medal, X } from 'lucide-react';
import { achievements } from '@/lib/achievements';
import { usePlayer } from '@/store/playerStore';
import { useLibrary } from '@/store/library';
import './library.css';

function Medals() {
  const { best, studied, persistent } = useLibrary();
  const { battles, progress } = usePlayer();
  const badges = achievements(battles, progress, best, studied);
  const count = badges.filter(b => b.earned).length;
  return <>
    <div className="medal-summary">
      <Award size={42} />
      <div>已解锁 <b>{count}</b> / {badges.length} 项成就
        <progress max={badges.length} value={count} aria-label="成就总进度" />
      </div>
    </div>
    {!persistent && <p role="alert">当前浏览器无法保存本机记录。</p>}
    <ul className="medals">
      {badges.sort((a, b) => Number(b.earned) - Number(a.earned)).map(item => <li key={item.name} data-earned={item.earned}>
        <Medal size={28} />
        <div><b>{item.name}</b>
          <span>{item.earned ? <><Check size={13} />已解锁</> : item.score + ' / ' + item.target}</span>
          <p>{item.text}</p>
        </div>
      </li>)}
    </ul>
  </>;
}

export function Library({ profile = false }: { profile?: boolean }) {
  return <Dialog.Root>
    <Dialog.Trigger className={profile ? 'journal-link' : ''} aria-label="我的成就">
      <Medal size={18} />{profile ? <>我的成就<ChevronRight size={16} /></> : '成就'}
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade journal-shade" />
      <Dialog.Content className="sheet scene-backdrop folio journal-sheet">
        <header>
          <Dialog.Title className="brush">我的成就</Dialog.Title>
          <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
        </header>
        <Dialog.Description>按本机战绩、战役记录和档案里的闯关进度计算。悔棋会撤销本次吃将记录。</Dialog.Description>
        <div className="sheet-body"><Medals /></div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
