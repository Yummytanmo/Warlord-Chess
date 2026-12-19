import { lazy, Suspense, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { BookOpen, Clock3, FileText, Search, X } from 'lucide-react';
import skillsPdf from '../../../../docs/楚汉棋战-武将技能规则.pdf?url';
import './tutorial.css';

const Handbook = lazy(() => import('./Handbook'));

export function Tutorial({ shortcut = false, timed = false }: { shortcut?: boolean; timed?: boolean }) {
  const [query, setQuery] = useState('');
  return <Dialog.Root onOpenChange={() => setQuery('')}>
    <Dialog.Trigger className="tutorial-trigger" title="游戏教程">
      <BookOpen size={17} /><span>{shortcut ? '玩法说明' : '教程'}</span>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade" />
      <Dialog.Content className="paper sheet tutorial">
        <header>
          <Dialog.Title>游戏教程</Dialog.Title>
          <label className="tutorial-search">
            <Search size={16} />
            <input type="search" aria-label="搜索教程" placeholder="搜武将、技能或规则" value={query}
              onChange={e => setQuery(e.target.value)} maxLength={48} />
          </label>
          <Dialog.Close aria-label="关闭教程" autoFocus><X size={21} /></Dialog.Close>
        </header>
        <Dialog.Description className={timed ? 'tutorial-clock' : 'sr-only'}>
          {timed ? <><Clock3 size={14} />查看教程时，联机棋钟继续计时</> : '按章节阅读，或输入关键词查找棋规与武将技能。'}
        </Dialog.Description>
        <Suspense fallback={<p role="status" className="tutorial-body">正在打开教程…</p>}>
          <Handbook query={query.trim()} clearSearch={() => setQuery('')} />
        </Suspense>
        <footer>
          <a href="/guide-v0.4.pdf" target="_blank" rel="noopener noreferrer" aria-label="查看图文玩法指南（PDF）">
            <FileText size={16} />玩法指南 PDF
          </a>
          <a href={skillsPdf} target="_blank" rel="noopener noreferrer" aria-label="查看武将技能规则（PDF）">
            <FileText size={16} />技能规则 PDF
          </a>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
