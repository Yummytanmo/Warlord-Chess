import { PieceType } from '../../types/game';
import { getAllHeroes } from '../heroes';
import { bosses, type AiSettings } from './settings';

export type CaptureMode = 'ai' | 'online' | 'local';
export type CaptureCounts = Partial<Record<PieceType, number>>;
export interface BattleRecord {
  captures: Record<CaptureMode, CaptureCounts>;
  recentCaptures: Record<string, PieceType>;
  games: number;
  wins: number;
  draws: number;
  streak: number;
  best: number;
  masterWins: number;
  heroes: Record<string, number>;
  rivals: Record<string, { games: number; wins: number }>;
}

// Only keep aggregate counts on this device. Never send them with a victory.
export function readRecord(raw?: Partial<BattleRecord>): BattleRecord {
  const count = (n = 0) => Number.isSafeInteger(n) && n > 0 ? n : 0;
  const heroes = Object.fromEntries((raw ? getAllHeroes() : []).map(({ id }) => [id, count(raw?.heroes?.[id])]));
  const rivals = Object.fromEntries(bosses.map(({ id }) => {
    const row = raw?.rivals?.[id];
    return [id, { games: count(row?.games), wins: count(row?.wins) }];
  }));
  const counts = (mode: CaptureMode) => Object.fromEntries(Object.values(PieceType).map(type =>
    [type, count(raw?.captures?.[mode]?.[type])]));
  const captures = { ai: counts('ai'), online: counts('online'), local: counts('local') };
  const recentCaptures = Object.fromEntries(Object.entries(raw?.recentCaptures ?? {})
    .filter(([id, type]) => /^[0-9a-f]{24}$/.test(id) && Object.values(PieceType).includes(type)).slice(-100));
  return { captures, recentCaptures, games: count(raw?.games), wins: count(raw?.wins), draws: count(raw?.draws),
    streak: count(raw?.streak), best: count(raw?.best), masterWins: count(raw?.masterWins), heroes, rivals };
}

export function addBattle(record: BattleRecord, ai: AiSettings, result: 'win' | 'draw' | 'loss') {
  const next = readRecord(record);
  next.games++;
  next.heroes[ai.heroId]++;
  next.rivals[ai.boss].games++;
  if (result === 'win') {
    next.wins++;
    next.rivals[ai.boss].wins++;
    next.best = Math.max(next.best, ++next.streak);
    if (ai.difficulty === 'master') next.masterWins++;
  } else {
    next.streak = 0;
    if (result === 'draw') next.draws++;
  }
  return next;
}
