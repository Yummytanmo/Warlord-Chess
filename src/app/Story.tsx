import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Check, ChevronRight, Flag, Lightbulb, LockKeyhole, Swords, X } from 'lucide-react';
import { Portrait } from '@/components/game/Portrait';
import { getHeroById } from '@/lib/heroes';
import { chapters, drills, routeFor, storyTurn, type Chapter } from '@/lib/story';
import { puzzles, puzzleThemes } from '@/lib/storyPuzzles';
import { useGameStore } from '@/store/gameStore';
import { unlockedChapter, useLibrary } from '@/store/library';
import { PlayerColor } from '@/types/game';
import { changeScene } from './sceneChange';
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
  const theme = chapter.puzzle && puzzleThemes[chapter.puzzle.theme];
  const visible: Chapter[] = theme?.levels ?? drills;
  const locked = !unlockedChapter(chapters.indexOf(chapter));
  const previous = route[index - 1];
  const hero = getHeroById(chapter.heroId)!;
  const count = route.filter(c => best[c.id]).length;
  const subtitle = !count ? '残局挑战 · 技能演练' : count === route.length ? '全关告捷 · 重温名局'
    : (chapter.puzzle?.number ?? '演练') + ' · ' + chapter.title;
  const note = locked ? '先通过 ' + previous.puzzle?.number + ' · ' + previous.title
    : !persistent ? '当前浏览器无法保存进度'
    : best[chapter.id] ? '最佳棋谱 · 共 ' + best[chapter.id] + ' 步' : '仅存本机，不计入闯关榜';
  return <Dialog.Root open={selected !== null} onOpenChange={open => {
    if (open) onOpen();
    openChapters(open ? chapters.indexOf(chapter) : null);
  }}>
    <Dialog.Trigger className="banner story-banner" aria-label="楚汉战役">
      <svg className="mode-mark" viewBox="0 0 52 52" fill="none" aria-hidden>
        <path d="M7 8h38v36H7z" fill="var(--mark-ink)" stroke="currentColor" strokeWidth="2" />
        <path d="M4 5h6v42H4zm38 0h6v42h-6z" fill="currentColor" />
        <path d="m9 33 10-13 6 7 6-10 12 16-12-9-4 6 9 7-12-5-5-6z" fill="currentColor" />
        <circle cx="19" cy="15" r="3" fill="currentColor" />
      </svg>
      <span>楚汉战役<small>{subtitle}</small></span><ChevronRight />
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="sheet-shade" />
      <Dialog.Content className="sheet scene-backdrop folio story-sheet">
        <header>
          <Dialog.Title className="brush">楚汉战役</Dialog.Title>
          <Dialog.Description>{theme ? '残局' : '演练'} · 已过 {count} / {route.length} 战</Dialog.Description>
          <Dialog.Close aria-label="关闭"><X size={22} /></Dialog.Close>
        </header>
        <div className="mode-tabs story-tabs" role="group" aria-label="战役类型">
          <button aria-pressed={route === puzzles} onClick={() => selectChapter(resume(puzzles))}><Swords size={16} />残局挑战</button>
          <button aria-pressed={route === drills} onClick={() => selectChapter(resume(drills))}><Lightbulb size={16} />技能演练</button>
        </div>
        <div className="sheet-body">
          <div className="story-path">
            {theme && <div className="story-themes" role="group" aria-label="选择章节">
              {puzzleThemes.map((group, i) => {
                const passed = group.levels.every(c => best[c.id]);
                return <button key={group.title} aria-pressed={group === theme}
                  onClick={() => selectChapter(resume(group.levels))}>
                  <small>第{numerals[i]}章 {passed && <Check size={13} aria-label="已通关" />}</small>
                  {group.title}
                </button>;
              })}
            </div>}
            <div className="story-route" role="group" aria-label="战役路线" data-puzzles={!!theme}>
              {visible.map((battle, i) => {
                const unavailable = !unlockedChapter(chapters.indexOf(battle));
                const status = unavailable ? ' 未解锁' : best[battle.id] ? ' 已通关' : '';
                return <button key={battle.id} disabled={!theme && unavailable} data-locked={unavailable}
                  aria-pressed={battle === chapter} aria-label={(battle.puzzle ? battle.puzzle.number + ' ' : '') + battle.title + status}
                  onClick={() => selectChapter(battle)}>
                  <span>{battle.puzzle?.number}
                    {unavailable ? <LockKeyhole /> : best[battle.id] ? <Check /> : !theme && numerals[i]}
                  </span>
                  {battle.title}
                </button>;
              })}
            </div>
          </div>
          <article className="story-scroll" aria-live="polite">
            <Portrait key={hero.id} hero={hero} />
            <div>
              <small>{chapter.puzzle?.number ?? '演练 ' + (index + 1)} · {hero.name}出阵</small>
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
          <p>{note}</p>
          <button className="primary" disabled={locked} onClick={() => changeScene(() => useGameStore.getState().startChapter(chapters.indexOf(chapter)))}>
            {locked ? <><LockKeyhole size={16} />未解锁</> : <><Swords size={18} />{best[chapter.id] ? '再战此关' : '开始战役'}</>}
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
    <div><strong>第 {turn}/{chapter.turns} 回合</strong><span>{chapter.puzzle ? chapter.puzzle.number + ' · 击败黑方' : chapter.objective}</span>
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
  const success = chapter.puzzle
    ? !next ? '十二关全破' : next.puzzle?.theme === chapter.puzzle.theme ? '战役告捷' : '第' + numerals[chapter.puzzle.theme] + '章告捷'
    : next ? '战役告捷' : '六战皆捷';
  return <section className="story-result campaign-result" role="status">
    <strong>{won ? success : state.endReason === '回合用尽' ? '回合用尽' : '未能破局'}</strong>
    <p>{won && chapter.puzzle && <b>参考思路 · </b>}{won ? chapter.aftermath : chapter.puzzle ? '可悔棋换一种走法，或复盘看看黑方从哪一步化解了攻势。' : chapter.hint}</p>
    {won && next && <button className="primary" onClick={() => changeScene(() => useGameStore.getState().startChapter(chapters.indexOf(next)))}>
      下一战 · {next.puzzle && next.puzzle.number + ' '}{next.title}<ChevronRight size={16} />
    </button>}
  </section>;
}
