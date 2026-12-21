import { useLayoutEffect, useRef, useState } from 'react';
import Markdown from 'markdown-to-jsx';
import { ChevronRight } from 'lucide-react';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, SkillType } from '@/types/game';
import { getAllHeroes } from '@/lib/heroes';
import { Portrait } from '../Portrait';
import { SkillKind } from '../SkillKind';
import { Example, Opening } from './ChessLesson';
import { chapters, findSections, lessonFor, type Chapter, type Lesson, type Section } from './lessons';

const labels: Record<Chapter, string> = {
  intro: '入门', rules: '棋规', heroes: '技能', arena: '闯关', online: '联机', profile: '档案',
};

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
  const [target, setTarget] = useState<Section>();
  const body = useRef<HTMLDivElement>(null);
  const results = query && findSections(query);
  const { chapter, hero } = page;

  function show(next: Lesson, section?: Section) {
    clearSearch();
    setPage(next);
    setTarget(section);
    if (next.hero) selectHero(next.hero.id);
    if (body.current) body.current.scrollTop = 0;
  }

  useLayoutEffect(() => {
    if (!target || query) return;
    const match = body.current?.querySelector<HTMLElement>('[data-match=true]');
    match?.focus({ preventScroll: true });
    match?.scrollIntoView({ block: 'start' });
  }, [target, query]);

  return <>
    <nav className="tutorial-nav" aria-label="教程章节">
      {(Object.keys(chapters) as Chapter[]).map(key => (
        <button key={key} aria-pressed={key === chapter && !query} aria-label={chapters[key]}
          onClick={() => show(lessonFor(key, heroId))}>
          <span>{chapters[key]}</span><small>{labels[key]}</small>
        </button>
      ))}
    </nav>
    <div ref={body} className="tutorial-body" tabIndex={0} role="region" aria-label={query ? '搜索结果' : chapters[chapter]}>
      {results ? <div className="lesson-results">
        <p role="status">{results.length ? '找到 ' + results.length + ' 条内容' : '没有找到相关内容，试试「反将」「兵符」或「花魂」。'}</p>
        {results.map(({ page, section, title, excerpt }) =>
          <button key={title} onClick={() => show(page, section)}>
            <strong>{title}</strong><span>{excerpt}</span><ChevronRight size={18} />
          </button>)}
      </div> : <>
        {hero && <>
          <div className="lesson-heroes" role="group" aria-label="选择要查阅的武将">
            {getAllHeroes().map(h => (
              <button key={h.id} aria-label={h.name} aria-pressed={hero.id === h.id}
                onClick={() => show(lessonFor('heroes', h.id))}>
                <Portrait hero={h} />{h.name}
              </button>
            ))}
          </div>
          <div className="lesson-general"><strong>{hero.name}</strong>{hero.description}</div>
        </>}
        {page.sections.map(section => <section className="lesson-section" key={section.title}>
          <h3 tabIndex={-1} data-match={target === section}>{section.title}
            {section.kind && <SkillKind type={section.kind} />}
          </h3>
          {section.title.startsWith('棋例') ? <Example id={hero?.id ?? 'rules'} body={section.body} /> :
            section.title.startsWith('试一招') ? <Opening body={section.body} /> :
              <Markdown className="lesson-text" options={{ forceBlock: true, disableParsingRawHTML: true,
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
      </>}
    </div>
  </>;
}
