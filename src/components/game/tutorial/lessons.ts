import guide from '../../../../docs/how-to-play.md?raw';
import rules from '../../../../docs/hero-skills.md?raw';
import { getAllHeroes, type HeroClass } from '@/lib/heroes';
import type { SkillType } from '@/types/game';

export const chapters = {
  intro: '新手入门', rules: '行棋规则', heroes: '武将技能', arena: 'AI 闯关', online: '好友联机', profile: '玩家档案',
};
export type Chapter = keyof typeof chapters;
export type Section = { title: string; body: string; kind?: SkillType; practice?: 'classic' | 'warlord' };
export type Lesson = { chapter: Chapter; hero?: HeroClass; sections: Section[] };

// Both PDFs are based on these Markdown files. Keep the prose, lists and tables in one place.
function sections(source: string, heading: RegExp): Section[] {
  return source.split(heading).slice(1).map(part => {
    const [title, ...lines] = part.trim().split('\n');
    return { title: title.replace(/^\d+\s+/, ''), body: lines.join('\n').trim() };
  });
}

function topics(page: Section) {
  return sections('### ' + page.title + '\n' + page.body, /^#{3,4} /m);
}

const [first, basic, skills, arena, online, profile] = sections(guide, /^## /m);
const [glossary, checks, ...generals] = sections(rules, /^## /m);
const [goal, modes, practice, controls] = topics(first);
const [pieces, classic, response, , victory] = topics(basic);
const [counter, ...examples] = topics(checks);
const [timing, phases] = topics(skills);

export const lessons: Lesson[] = [
  { chapter: 'intro', sections: [
    { ...practice, practice: 'warlord' }, goal, controls, modes, timing, phases, ...topics(glossary).slice(1),
  ] },
  { chapter: 'rules', sections: [
    { ...response, practice: 'classic' }, classic, pieces,
    { ...counter, title: '武将对战 · ' + counter.title }, ...examples, victory,
  ] },
  ...getAllHeroes().map((hero): Lesson => {
    const page = generals.find(p => p.title === hero.name)!;
    const sections = topics(page).slice(1).map(({ title, body }) => {
      const skill = hero.skills.find(s => title.startsWith(s.name + ' · '));
      return skill ? { title: skill.name, body, kind: skill.type } : { title, body };
    });
    return { chapter: 'heroes', hero, sections };
  }),
  { chapter: 'arena', sections: topics(arena) },
  { chapter: 'online', sections: topics(online) },
  { chapter: 'profile', sections: topics(profile) },
];

export function lessonFor(chapter: Chapter, heroId?: string) {
  const pages = lessons.filter(page => page.chapter === chapter);
  return pages.find(page => page.hero?.id === heroId) ?? pages[0];
}

export function findSections(input: string) {
  const query = input.toLowerCase();
  return lessons.flatMap(page => page.sections.map(section => {
    const title = (page.hero?.name ?? chapters[page.chapter]) + ' · ' + section.title;
    const text = section.body.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[|*\n]/g, ' ').replace(/\s+/g, ' ');
    const head = title.toLowerCase().indexOf(query);
    const hit = text.toLowerCase().indexOf(query);
    // Prefer the entry that explains a control over a passing mention in another lesson.
    const topic = section.body.toLowerCase().includes('**' + query + '**');
    const start = Math.max(0, hit - 14);
    return { page, section, title, head, hit, topic, excerpt: (start ? '…' : '') + text.slice(start, start + 80) };
  })).filter(result => result.head >= 0 || result.hit >= 0)
    .sort((a, b) => Number(b.head >= 0) - Number(a.head >= 0) || Number(b.topic) - Number(a.topic));
}
