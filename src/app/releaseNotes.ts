import { AudioLines, Timer, RotateCcw, Swords, Flower2, Palette, ArrowLeftRight } from 'lucide-react';
import { getHeroById } from '../lib/heroes';

const logo = '/art/logo.svg?v=2';

const debut = {
  id: '0.1-1',
  version: '0.1',
  date: '2026-12-15',
  feature: {
    tag: '新武将',
    title: '虞姬登场',
    image: getHeroById('yuji')?.avatar ?? logo,
    description: '己子被吃后，可在其初始空位种花。将帅被吃时以兵抵命，无兵即败。',
  },
  updates: [
    { icon: AudioLines, title: '声音设置', text: '出场与技能语音自动播放，音量可调。' },
    { icon: Timer, title: '联机对弈', text: '可选红黑方和用时，支持取消准备。' },
    { icon: RotateCcw, title: '断线续局', text: '可从首页续局，也能召回对手。' },
  ],
};

const beta = {
  ...debut,
  id: 'beta-ai-1',
  date: '2026-12-16',
  feature: {
    tag: '测试版',
    title: 'AI 对战',
    image: logo,
    description: '挑战项羽、刘邦、虞姬，每位都有四档难度。联机请和好友使用同一个测试网址，房间与正式版互不相通。',
  },
};

// Prepend new posts with a unique id. Only the first post opens automatically.
export const [release, ...pastReleases] = [
  {
    id: '0.2-1',
    version: '0.2',
    date: '2026-12-16',
    feature: {
      tag: '新玩法',
      title: 'AI 对战',
      image: logo,
      description: '挑战项羽、刘邦或虞姬。四档难度，从新手到霸王。',
    },
    updates: [
      { icon: Swords, title: '镜像对战', text: '七位武将任选。和擂主选同一位，双方技能独立结算。' },
      { icon: ArrowLeftRight, title: '单人练习', text: '自选红黑或随机执方，支持悔棋，局后可换边再战。' },
      { icon: Flower2, title: '花魂修正', text: '仅己子被吃可种花。敌子经过即消花，炮越过也算。' },
      { icon: Palette, title: '形象更新', text: '启用双龙徽记，虞姬换上新立绘。' },
    ],
  },
  beta,
  debut,
];

export const feedbackGroup = {
  name: '楚汉棋战 | 二国杀象棋',
  number: '1140393269',
  url: 'https://qm.qq.com/q/vMvZfxA2Sk',
};
