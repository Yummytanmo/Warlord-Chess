import { BookOpen, History, Play, ScrollText, ArrowLeftRight, AudioLines, Eye, Flag, Flower2, Gauge, Moon, RotateCcw, Swords, Timer, Trophy, UserRound } from 'lucide-react';
import { getHeroById } from '../lib/heroes';

const logo = '/art/logo.svg?v=3';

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

type Release = typeof debut & {
  changelog?: { date: string; title: string; items: typeof debut.updates }[];
};

// Prepend new releases. In-version changes go in the current changelog.
export const [release, ...pastReleases]: Release[] = [
  {
    id: '0.6-story',
    version: '0.6',
    date: '2026-12-28',
    feature: {
      tag: '新玩法',
      title: '楚汉战役',
      image: '/art/river.webp',
      description: '从首页进入「楚汉战役」，挑战四章十二道残局。卡在某一步时，先看破局思路，再看具体走法。',
    },
    updates: [
      { icon: Swords, title: '技能演练', text: '六场演练带你熟悉武将技能。演练与残局分开记录进度，通关后可在「玩家档案」查看成就。' },
      { icon: Flag, title: '武将闯关', text: '从「AI 对战」进入「闯关模式」，接着挑战原有的 126 关。战役成绩单独保存在本机，不影响闯关榜。' },
      { icon: Eye, title: '全新棋桌', text: '首页、选将和对局按手机与电脑屏幕重新布局。经典原木和赤金玄玉换上圆润棋身，开局和落子更连贯。' },
      { icon: History, title: '续局与复盘', text: '本机对局自动存档。在「历史对局」继续未完棋局，或逐步回看走子、技能和跳过的操作。' },
    ],
  },
  {
    id: '0.5-beta-1',
    version: '0.5 β',
    date: '2026-12-27',
    feature: {
      tag: '测试版',
      title: '棋局复盘',
      image: logo,
      description: '从首页打开「历史对局」，逐步回看走子与技能，找出改变胜负的那一手。',
    },
    updates: [
      { icon: Play, title: '自动存档', text: '同屏、AI、闯关和战役随时可停，回到首页点「继续本机对局」接着下。' },
      { icon: History, title: '历史对局', text: '当前档案在本机保留最近 5 盘未完棋局与 30 盘终局，包含亲自参与的联机终局。' },
      { icon: ScrollText, title: '完整棋谱', text: '走子、发动技能和跳过都能回看。可定位到任意一步，翻转棋盘或自动播放。' },
      { icon: BookOpen, title: '新手入门', text: '跟项羽练双马护兵，或切换到经典象棋练应将。经典对局只在双方同意后和棋。' },
    ],
  },
  {
    id: '0.4-rivals',
    version: '0.4',
    date: '2026-12-19',
    feature: {
      tag: 'AI 对战',
      title: '三位新擂主',
      image: logo,
      description: '韩信能让兵和车换位，张良走将后还能调炮。对上樊哙，第一次吃将会被「护主」挡下。',
    },
    updates: [
      { icon: Flag, title: '关卡翻倍', text: '每位武将可闯 18 关，七位武将共 126 关。原有进度和最佳步数保留。' },
      { icon: Swords, title: 'AI 升级', text: '六位擂主的攻防表现都有提升，对战更有挑战。' },
      { icon: Gauge, title: '自由对战', text: '点「随机擂主」抽个对手。打完一局，还能把难度调高一档再战。' },
      { icon: Eye, title: '好友观战', text: '双方入座后，点「邀请观战」分享链接或二维码。建房时可关闭观战。' },
      { icon: Trophy, title: '本机战绩', text: '在「玩家档案」查看最高连胜，比较对阵六位擂主的胜率。' },
    ],
    changelog: [{
      date: '2026-12-21',
      title: '平衡性调整',
      items: [
        { icon: Swords, title: '项羽 · 背水', text: '未过河的兵可一步过河。起步时已过河的兵可连续行动两步，两步都能吃子，第二步可跳过。' },
        { icon: Swords, title: '项羽 · 霸王', text: '马走子、吃子均不受蹩马腿限制。' },
        { icon: Flag, title: '樊哙 · 舞剑', text: '己方回合可移除双方各一枚同名棋子。整局不能选将帅或兵卒，取代此前只限制开局中兵的规则。' },
        { icon: Flower2, title: '虞姬 · 刎别', text: '将帅被吃时，选两枚己方兵与进攻棋子一同移除，复原将帅。被将军不扣兵，不足两兵无法救将，无兵立即落败。' },
        { icon: Flower2, title: '虞姬 · 花魂', text: '花换出的新子和「忠贞」复制的棋子都标「休」，本回合不能行动。其他棋子照常行动，下个己方回合两枚新子均可行动。' },
      ],
    }, {
      date: '2026-12-19',
      title: '此前调整',
      items: [
        { icon: Flag, title: '韩信 · 点兵', text: '无论先后手，韩信开局只留中兵，仍有两枚兵符。双韩信对局中，红方首手仍不能吃将。' },
        { icon: Flag, title: '樊哙 · 舞剑', text: '全局首步前不能同时移除双方中兵。红方走出第一步后，双方都可正常发动。' },
        { icon: Flower2, title: '虞姬 · 花魂', text: '仅己子被吃时可种花。「忠贞」结算后，可任选己方同名棋子的原位，须无子、无花。敌子经过或落在花上，花就消失，敌炮越过也算。' },
        { icon: Flag, title: '韩信 · 益善', text: '吃掉敌方非转化兵卒，或己方车、马、炮被吃，每枚得一枚兵符。「舞剑」、清线、弃子等直接移除不计。' },
        { icon: Moon, title: '萧何 · 成也', text: '「月下」两子归位时，从中选定一枚非车棋子，整局固定。只有它吃子后可再走一步，不能再吃。双车归位时均不获「成也」。' },
        { icon: Swords, title: '将帅照面', text: '将帅照面不会自动判负。同列且中间无子时，可直接飞将吃掉对方将帅，被「亲征」锁住也能飞将。' },
      ],
    }],
  },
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
    changelog: [{
      date: '2026-12-17',
      title: '武将调整',
      items: [
        { icon: Flag, title: '韩信 · 益善', text: '吃掉敌方非转化兵卒，或己方车、马、炮被吃时，每枚得一符。清线、弃子等移除不再给兵符。' },
        { icon: Flower2, title: '虞姬 · 花魂', text: '己子被吃后，可在己方任一同名棋子的原位种花。点选棋盘上的空位即可，已有花的位置不能再种。' },
        { icon: Moon, title: '萧何 · 成也', text: '「月下」两子归位时，从中选定一枚非车棋子，整局固定。只有标有「成」的棋子吃子后可再移动一步。' },
      ],
    }],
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
