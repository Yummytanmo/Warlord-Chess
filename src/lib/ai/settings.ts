import type { PlayerColor } from '../../types/game';
import type { GameAction, GameSnapshot } from '../../types/multiplayer';

export const bosses = [
  { id: 'xiangyu', style: '快攻', tactic: '兵马突袭，过河兵可连走' },
  { id: 'liubang', style: '控局', tactic: '将帅出宫，亲征牵制敌将' },
  { id: 'yuji', style: '续战', tactic: '失子种花，留兵护住将帅' },
  { id: 'hanxin', style: '运营', tactic: '积符点兵，换位奇袭' },
  { id: 'zhangliang', style: '谋略', tactic: '将帅先行，运筹连攻' },
  { id: 'fankuai', style: '反击', tactic: '舞剑换子，护主反击' },
] as const;

export const levels = {
  novice: { name: '新手', ms: 300, depth: 2, width: 5, gap: 150, extension: 0, secondChance: .5, hint: '熟悉走法，练习技能' },
  normal: { name: '普通', ms: 600, depth: 2, width: 10, gap: 100, extension: 1, secondChance: .2, hint: '攻守兼顾，防备反击' },
  hard: { name: '困难', ms: 1500, depth: 4, width: 12, gap: 50, extension: 2, secondChance: .1, hint: '推演连招，寻找破绽' },
  master: { name: '霸王', ms: 3000, depth: 6, width: 16, gap: 0, extension: 3, secondChance: 0, hint: '深算攻防，全力迎战' },
} as const;

export type Difficulty = keyof typeof levels;
export interface AiSettings {
  campaign?: boolean;
  boss: typeof bosses[number]['id'];
  difficulty: Difficulty;
  heroId: string;
  color: PlayerColor;
}
export type BoardAction = Extract<GameAction, { type: 'move' | 'skill' | 'skip' }>;
export interface SearchRequest {
  snapshot: GameSnapshot;
  difficulty: Difficulty;
}
