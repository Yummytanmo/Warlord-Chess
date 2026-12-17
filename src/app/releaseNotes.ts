import { ArrowLeftRight, AudioLines, Gauge, RotateCcw, Swords, Timer, Trophy, UserRound } from 'lucide-react';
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
    id: '0.3-campaign',
    version: '0.3',
    date: '2026-12-17',
    feature: {
      tag: '新玩法',
      title: '武将闯关',
      image: '/art/river.webp',
      description: '从「AI 对战」进入「闯关模式」。七位武将各有九关，共 63 关。',
    },
    updates: [
      { icon: Swords, title: '挑战擂主', text: '项羽、刘邦、虞姬各守普通、困难、霸王三关。每局可悔棋两次。' },
      { icon: Trophy, title: '闯关榜', text: '总榜和武将榜先比通关数，再比总步数。每关只计最少步数。' },
      { icon: UserRound, title: '玩家档案', text: '游客也能上榜。换设备前记得绑定邮箱或保存恢复码。' },
    ],
  },
  {
    id: '0.2-ai',
    version: '0.2',
    date: '2026-12-16',
    feature: {
      tag: '新增',
      title: 'AI 对战',
      image: logo,
      description: '项羽快攻，刘邦控局，虞姬续战。在首页点「AI 对战」，任选一位擂主发起挑战。',
    },
    updates: [
      { icon: Gauge, title: '四档难度', text: '新手、普通、困难、霸王，每位擂主都能直接挑战。' },
      { icon: Swords, title: '镜像对战', text: '七位武将任选。可与擂主选同一位，双方技能独立结算。' },
      { icon: ArrowLeftRight, title: '自由练习', text: '自选红黑或随机执方，不限时，可悔棋，局后还能换边再战。' },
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
