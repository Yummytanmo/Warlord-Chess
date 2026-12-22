import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronRight, Flag, Lightbulb, LockKeyhole, Map, Swords, X } from 'lucide-react';
import { Portrait } from '@/components/game/Portrait';
import { getHeroById } from '@/lib/heroes';
import { chapters, drills, routeFor, storyTurn, type Chapter } from '@/lib/story';
import { puzzles } from '@/lib/storyPuzzles';
import { useGameStore } from '@/store/gameStore';
import { useLibrary } from '@/store/library';
import { PlayerColor } from '@/types/game';
import './story.css';

const numerals = '一二三四五六';

export function Story({ onOpen }: { onOpen(): void }) {
  const { best, persistent } = useLibrary();
  const selected = useGameStore(s => s.storyMenu);
  const openChapters = useGameStore(s => s.openChapters);
  const resume = (route: Chapter[]) => route.find(c => !best[c.id]) ?? route[0];
  const chapter = selected === null ? resume(puzzles) : chapters[selected];
  const route = routeFor(chapter);
  const index = route.indexOf(chapter);
  const selectChapter = (target: Chapter) => openChapters(chapters.indexOf(target));
  const hero = getHeroById(chapter.heroId)!;
  const count = route.filter(c => best[c.id]).length;
  return <Dialog.Root open={selected !== null} onOpenChange={open => {
    if (open) onOpen();
    openChapters(open ? chapters.indexOf(chapter) : null);
  }}>
    <Dialog.Trigger className="banner story-banner" aria-label="楚汉战役">
      <Map /><span>楚汉战役<small>{!count ? '残局挑战 · 技能演练' : count === route.length ? '六战皆捷 · 重温名局' : '第' + numerals[index] + '战 · ' + chapter.title}</small></span><ChevronRight />
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade" />
      <Dialog.Content className="sheet paper story-sheet">
        <header>
          <Dialog.Title className="brush">楚汉战役</Dialog.Title>
          <Dialog.Description>单人战役 · 已过 {count} / {route.length} 战</Dialog.Description>
          <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
        </header>
        <div className="mode-tabs story-tabs" role="group" aria-label="战役类型">
          <button aria-pressed={route === puzzles} onClick={() => selectChapter(resume(puzzles))}><Swords size={16} />残局挑战</button>
          <button aria-pressed={route === drills} onClick={() => selectChapter(resume(drills))}><Lightbulb size={16} />技能演练</button>
        </div>
        <div className="sheet-body">
          <div className="story-route" role="group" aria-label="战役路线">
            {route.map((battle, i) => {
              const locked = i > 0 && !best[route[i - 1].id];
              return <button key={battle.id} disabled={locked} aria-pressed={index === i}
                aria-label={battle.title + (locked ? ' 未解锁' : best[battle.id] ? ' 已通关' : '')}
                onClick={() => selectChapter(battle)}>
                <span>{locked ? <LockKeyhole /> : best[battle.id] ? <Check /> : numerals[i]}</span>
                {battle.title}
              </button>;
            })}
          </div>
          <article className="story-scroll" aria-live="polite">
            <Portrait key={hero.id} hero={hero} />
            <div>
              <small>第{numerals[index]}战 · {hero.name}出阵</small>
              <h3>{chapter.title}</h3>
              <p>{chapter.story}</p>
            </div>
          </article>
          <div className="story-order">
            <Flag size={19} /><div><strong>{chapter.objective ?? `在 ${chapter.turns} 个己方回合内取胜。`}</strong>
              <p>{chapter.puzzle && <b className="story-rank">{chapter.puzzle.difficulty}</b>}你执红方 · {hero.name} 对 {getHeroById(chapter.boss)!.name} · 可悔棋</p>
            </div>
          </div>
        </div>
        <footer>
          <p>{!persistent ? '当前浏览器无法保存进度' : best[chapter.id] ? '最佳棋谱 · 共 ' + best[chapter.id] + ' 步' : '进度保存在本机，不计入闯关榜'}</p>
          <button className="primary" onClick={() => useGameStore.getState().startChapter(chapters.indexOf(chapter))}>
            <Swords size={18} />{best[chapter.id] ? '再战此关' : '开始战役'}
          </button>
        </footer>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function StoryMission({ chapter }: { chapter: Chapter }) {
  const [hint, showHint] = useState(0);
  const turn = useGameStore(s => storyTurn(s.gameState!));
  return <section className="story-mission" aria-label="战役目标">
    <div><strong>第 {turn}/{chapter.turns} 回合</strong><span>{chapter.puzzle ? '击败黑方' : chapter.objective}</span>
      <button onClick={() => showHint(hint ? 0 : 1)} aria-expanded={!!hint}><Lightbulb size={15} />{hint ? '收起' : '提示'}</button>
    </div>
    {!!hint && <p>{hint === 1 ? chapter.hint : chapter.puzzle?.clue}
      {chapter.puzzle && <button onClick={() => showHint(hint === 1 ? 2 : 1)}>{hint === 1 ? '再给个提示' : '上一条提示'}</button>}
    </p>}
  </section>;
}

export function StoryResult({ chapter }: { chapter: Chapter }) {
  const state = useGameStore(s => s.gameState)!;
  const won = state.winner === PlayerColor.RED;
  const route = routeFor(chapter);
  const next = route[route.indexOf(chapter) + 1];
  return <section className="story-result" role="status">
    <strong>{won ? next ? '战役告捷' : '六战皆捷' : state.endReason === '回合用尽' ? '回合用尽' : '未能破局'}</strong>
    <p>{won && chapter.puzzle && <b>参考思路 · </b>}{won ? chapter.aftermath : chapter.puzzle ? '可悔棋换一种走法，或复盘看看黑方从哪一步化解了攻势。' : chapter.hint}</p>
    {won && next && <button className="primary" onClick={() => useGameStore.getState().startChapter(chapters.indexOf(next))}>
      下一战 · {next.title}<ChevronRight size={16} />
    </button>}
  </section>;
}
