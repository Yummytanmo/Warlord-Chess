import { useLayoutEffect, useRef, useState } from 'react';
import Markdown from 'markdown-to-jsx';
import { ChevronRight, FileText, List, Undo2 } from 'lucide-react';
import skillsPdf from '../../../../docs/楚汉棋战-武将技能规则.pdf?url';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, SkillType } from '@/types/game';
import { getAllHeroes } from '@/lib/heroes';
import { Portrait } from '../Portrait';
import { SkillKind } from '../SkillKind';
import { useBoardLoading } from '../board/BoardGate';
import { Example, Opening } from './ChessLesson';
import { chapters, findSections, lessonFor, type Chapter, type Lesson, type Section } from './lessons';

const labels: Record<Chapter, string> = {
  intro: '入门', rules: '棋规', heroes: '技能', arena: '闯关', online: '联机', profile: '档案',
};

function highlight(text: string, query: string) {
  const i = text.toLowerCase().indexOf(query.toLowerCase());
  return i < 0 ? text : <>{text.slice(0, i)}<mark>{text.slice(i, i + query.length)}</mark>{text.slice(i + query.length)}</>;
}

function startPage() {
  const { gameState: state, playerColor, isOnline } = useGameStore.getState();
  if (state?.mode === 'classic') return lessonFor('rules');
  if (state && state.gamePhase !== GamePhase.HERO_SELECTION) {
    const seat = state.players.find(p => p.color === (playerColor ?? state.currentPlayer));
    return lessonFor('heroes', seat?.hero.id);
  }
  return lessonFor(isOnline ? 'online' : 'intro');
}

export default function Handbook({ query, clearSearch }: { query: string; clearSearch(): void }) {
  const [page, setPage] = useState(startPage);
  const [heroId, selectHero] = useState(page.hero?.id);
  const [target, setTarget] = useState<{ section: Section }>();
  const [indexOpen, toggleIndex] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const results = query && findSections(query);
  const { chapter, hero } = page;
  const example = page.sections.find(s => s.title.startsWith('棋例'));
  const { sections } = page;
  const loading = useBoardLoading('正在准备棋例');

  function show(next: Lesson, section?: Section) {
    clearSearch();
    toggleIndex(false);
    setPage(next);
    setTarget(section && { section });
    if (next.hero) selectHero(next.hero.id);
    if (body.current) body.current.scrollTop = 0;
  }

  useLayoutEffect(() => {
    if (!target) return;
    const match = body.current?.querySelector<HTMLElement>('[data-match=true]');
    match?.focus({ preventScroll: true });
    match?.scrollIntoView({ block: 'start' });
  }, [target]);

  return <>
    <nav className="mode-tabs tutorial-nav" aria-label="教程章节">
      {(Object.keys(chapters) as Chapter[]).map(key => (
        <button key={key} aria-pressed={key === chapter && !query} aria-label={chapters[key]}
          onClick={() => show(lessonFor(key, heroId))}>
          <span>{chapters[key]}</span><small>{labels[key]}</small>
        </button>
      ))}
    </nav>
    {results && <div className="tutorial-body lesson-results" role="region" aria-label="搜索结果">
      <p role="status">{results.length ? '找到 ' + results.length + ' 条内容' : '没有找到相关内容，试试「反将」「兵符」或「花魂」。'}</p>
      {results.map(({ page, section, title, excerpt }) =>
        <button key={title} onClick={() => show(page, section)}>
          <strong>{highlight(title, query)}</strong><span>{highlight(excerpt, query)}</span><ChevronRight size={18} />
        </button>)}
    </div>}
    <div className="tutorial-reader" hidden={!!query} data-index={indexOpen}>
      <nav className="lesson-index" aria-label="本章目录">
        <strong>本章目录</strong>
        {sections.map((section, i) => <button key={section.title} onClick={() => show(page, section)}>
          <span aria-hidden>{String(i + 1).padStart(2, '0')}</span>{section.title}
        </button>)}
      </nav>
      <div ref={body} className="tutorial-body" tabIndex={0} role="region" aria-label={chapters[chapter]}>
        {hero && <>
          <div className="lesson-heroes" role="group" aria-label="选择要查阅的武将">
            {getAllHeroes().map(h => (
              <button key={h.id} aria-label={h.name} aria-pressed={hero.id === h.id}
                onClick={() => show(lessonFor('heroes', h.id))}>
                <Portrait hero={h} />{h.name}
              </button>
            ))}
          </div>
          <div className="lesson-general">
            <strong>{hero.name}</strong>{hero.description}
            {example && <button onClick={() => show(page, example)}>看棋例<ChevronRight size={16} /></button>}
          </div>
        </>}
        {sections.map(section => <section className="lesson-section" key={section.title}>
          <h3 tabIndex={-1} data-match={target?.section === section}>{section.title}
            {section.kind && <SkillKind type={section.kind} />}
            {section.practice && <button className="lesson-switch"
              onClick={() => show(lessonFor(section.practice === 'classic' ? 'intro' : 'rules'))}>
              {section.practice === 'classic' ? '练武将' : '练经典'}<ChevronRight size={15} />
            </button>}
          </h3>
          {section.practice ? loading ?? <Opening body={section.body} classic={section.practice === 'classic'} /> :
            section === example && (!loading || hero) ? loading ?? <Example id={hero?.id ?? 'rules'} body={section.body} /> :
              <Markdown className="lesson-text" options={{ forceBlock: true, forceWrapper: true, disableParsingRawHTML: true,
                overrides: {
                  a: ({ href, children }) => href.startsWith('#')
                    ? <button onClick={() => show(lessonFor('rules'), lessonFor('rules').sections.find(s => s.title === href.slice(1)))}>{children}</button>
                    : <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
                },
              }}>{section.body}</Markdown>}
          {section.title === '武将技能怎么用' && <div className="kind-guide">
            {Object.values(SkillType).map(type => <SkillKind key={type} type={type} />)}
            <span>悬停或点按标签查看说明</span>
          </div>}
        </section>)}
      </div>
    </div>
    <div className="tutorial-bar">
      {query ? <button onClick={clearSearch}><Undo2 size={16} />返回</button> :
        <button className="lesson-index-toggle" aria-expanded={indexOpen} onClick={() => toggleIndex(!indexOpen)}>
          {indexOpen ? <><Undo2 size={16} />正文</> : <><List size={16} />目录</>}
        </button>}
      <a href="/guide-v0.6.pdf" target="_blank" rel="noopener noreferrer" aria-label="查看图文玩法指南（PDF）">
        <FileText size={16} />玩法指南 v0.6 PDF
      </a>
      <a href={skillsPdf} target="_blank" rel="noopener noreferrer" aria-label="查看武将技能规则（PDF）">
        <FileText size={16} />技能规则 PDF
      </a>
    </div>
  </>;
}
