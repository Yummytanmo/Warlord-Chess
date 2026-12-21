import { expect, it } from 'vitest';
import { rate, summarize } from '../../src/lib/admin';
import type { MatchGroup } from '../../src/types/admin';

const game: MatchGroup = { mode: 'online', red: 'xiangyu', black: 'yuji', difficulty: null, human: null,
  started: 3, finished: 2, red_wins: 1, black_wins: 0, seconds: 120 };

it('经典棋计入总局数，不计入武将选择和对阵统计', () => {
  const s = summarize([{ ...game, red: '', black: '' }]);
  expect(s.get('online').started).toBe(3);
  expect(s.list('hero/online')).toEqual([]);
  expect(s.list('pair')).toEqual([]);
});

it('联机对阵合并先后手，镜像只计选将', () => {
  const s = summarize([game, { ...game, red: 'yuji', black: 'xiangyu', black_wins: 1 }, { ...game, red: 'yuji' }]);
  expect(s.list('pair')).toEqual([{ id: 'xiangyu/yuji', started: 6, finished: 4, wins: 2, draws: 1, seconds: 240 }]);
  expect(s.get('hero/online/yuji')).toMatchObject({ started: 12, finished: 8, wins: 2, draws: 3 });
  expect(s.get('online').started).toBe(9);
});

it('闯关和自由对战分开，按玩家一方统计胜率，空样本不显示为零胜率', () => {
  const s = summarize([{ ...game, mode: 'campaign', human: 'black', difficulty: 'normal' },
    { ...game, mode: 'ai', human: 'red', difficulty: 'normal' }]);
  expect(s.list('hero/campaign').map(h => h.id)).toEqual(['yuji']);
  expect(s.get('boss/campaign/normal/xiangyu')).toMatchObject({ started: 3, wins: 0, draws: 1 });
  expect(s.get('level/ai/normal')).toMatchObject({ finished: 2, wins: 1 });
  expect(rate(1, 3)).toBe('33.3%');
  expect(rate(0, 0)).toBe('—');
});
