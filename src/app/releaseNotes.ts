import { AudioLines, Timer, RotateCcw } from 'lucide-react';

// Change the id to announce a new post, even within the same game version.
export const release = {
  id: '0.1-1',
  version: '0.1',
  date: '2026-12-15',
  feature: {
    tag: '新武将',
    title: '虞姬登场',
    image: '/art/yuji.webp',
    description: '可在被吃棋子的初始空位上种花。将帅被吃时以兵抵命，无兵即败。',
  },
  updates: [
    { icon: AudioLines, title: '声音设置', text: '音乐和音效可分别调节，支持一键静音。' },
    { icon: Timer, title: '联机对弈', text: '可选红黑方和用时，支持取消准备。' },
    { icon: RotateCcw, title: '断线续局', text: '可从首页续局，也能召回对手。' },
  ],
};

export const feedbackGroup = {
  name: '楚汉棋战 | 二国杀象棋',
  number: '1140393269',
  url: 'https://qm.qq.com/q/vMvZfxA2Sk',
};
