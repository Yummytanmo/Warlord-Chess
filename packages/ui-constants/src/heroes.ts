import { Hero } from '@warlord-chess/game-core';

/**
 * Available heroes for the game
 * This data can be shared across web and mobile platforms
 */
export const AVAILABLE_HEROES: Hero[] = [
  {
    id: 'xiangyu',
    name: '项羽',
    skills: [], // Skills will be populated by the game-core package
    awakened: false,
    avatar: '/heroes/xiangyu.jpg',
    description: '西楚霸王，力拔山兮气盖世。拥有强大的兵种和马匹优势。'
  },
  {
    id: 'liubang',
    name: '刘邦',
    skills: [],
    awakened: false,
    avatar: '/heroes/liubang.jpg',
    description: '汉高祖，善于运用计谋和灵活战术。将、士、象具有特殊能力。'
  },
  {
    id: 'hanxin',
    name: '韩信',
    skills: [],
    awakened: false,
    avatar: '/heroes/hanxin.jpg',
    description: '兵仙，多多益善。通过兵标记系统获得战略优势。'
  },
  {
    id: 'xiaohe',
    name: '萧何',
    skills: [],
    awakened: false,
    avatar: '/heroes/xiaohe.jpg',
    description: '汉初三杰之一，擅长复活和重置战术。'
  },
  {
    id: 'zhangliang',
    name: '张良',
    skills: [],
    awakened: false,
    avatar: '/heroes/zhangliang.jpg',
    description: '谋圣，运筹帷幄之中，决胜千里之外。拥有灵活的棋子控制能力。'
  },
  {
    id: 'fankui',
    name: '樊哙',
    skills: [],
    awakened: false,
    avatar: '/heroes/fankui.jpg',
    description: '忠勇之将，善于保护主公和获得额外棋子。'
  }
];

/**
 * Get hero by ID
 */
export function getHeroById(id: string): Hero | undefined {
  return AVAILABLE_HEROES.find(hero => hero.id === id);
}

/**
 * Get all available heroes
 */
export function getAllHeroes(): Hero[] {
  return [...AVAILABLE_HEROES];
}
