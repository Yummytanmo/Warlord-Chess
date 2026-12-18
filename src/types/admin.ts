import type { Difficulty } from '../lib/ai/settings';

export const adminPath = '/api/admin';
export const ranges = [7, 30, 90] as const;
export type RangeDays = typeof ranges[number];
export type Mode = 'online' | 'local' | 'ai' | 'campaign';

interface ActivityCounts {
  visitors: number;
  dau: number;
  wau: number;
  mau: number;
}
interface Audience extends ActivityCounts {
  online: number;
  period_visitors: number;
  period_active: number;
}
export interface Daily extends ActivityCounts {
  day: string;
  registered_visitors: number;
  registered_dau: number;
  created_rooms: number;
  paired_rooms: number;
  started: number;
  finished: number;
  online_games: number;
  local_games: number;
  free_ai: number;
  campaign_attempts: number;
  campaign_clears: number;
}
export interface MatchGroup {
  mode: Mode;
  human: 'red' | 'black' | null;
  red: string;
  black: string;
  difficulty: Difficulty | null;
  started: number;
  finished: number;
  red_wins: number;
  black_wins: number;
  seconds: number;
}
export interface Report {
  updated: string;
  registered_total: number;
  audience: Record<'guest' | 'registered', Audience>;
  live: { online_visitors: number; playing_rooms: number; disconnected_rooms: number; waiting_rooms: number };
  daily: Daily[];
  matches: MatchGroup[];
  retention: { first_day: string; new_players: number; day1_pct: number | null; day7_pct: number | null }[];
}
