import { getAllHeroes } from '../heroes.js';
import { bosses, type AiSettings, type BoardAction } from './settings.js';

export const boardPath = '/api/leaderboard';
export const campaignUndoLimit = 2;
export const difficulties = ['normal', 'hard', 'master'] as const;
function buildStages() {
  return getAllHeroes().flatMap(({ id: heroId }) =>
    bosses.flatMap(({ id: boss }) => difficulties.map((difficulty, i) => ({
      key: [heroId, boss, difficulty].join('/'), heroId, boss, difficulty,
      requires: i ? [heroId, boss, difficulties[i - 1]].join('/') : undefined,
    })))
  );
}

export type Stage = ReturnType<typeof buildStages>[number];
let routes: readonly Stage[] | undefined;
export function allStages() {
  return routes ??= buildStages();
}

export type Progress = Record<string, number>;
export interface Victory {
  stage: string;
  actions: BoardAction[];
}
export interface Score {
  rank: number;
  name: string;
  count: number;
  steps: number;
  mine: boolean;
}
export interface Ranking {
  rows: Score[];
  me?: Score;
  total: number;
  progress: Progress;
}

export function currentStage(ai: AiSettings) {
  return ai.campaign ? allStages().find(s =>
    s.heroId === ai.heroId && s.boss === ai.boss && s.difficulty === ai.difficulty) : undefined;
}

export function unlocked(stage: Stage, progress: Progress) {
  return !stage.requires || !!progress[stage.requires];
}

export function heroStages(heroId: string) {
  return allStages().filter(stage => stage.heroId === heroId);
}

export function nextStage(heroId: string, progress: Progress, after?: Stage) {
  const route = heroStages(heroId);
  const index = after ? route.findIndex(s => s.key === after.key) + 1 : 0;
  return [...route.slice(index), ...route.slice(0, index)].find(s => !progress[s.key] && unlocked(s, progress));
}

export function cleanName(raw: string) {
  const visible = raw.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>]/gu, '').replace(/\s+/g, ' ').trim();
  return Array.from(visible).slice(0, 12).join('').trim();
}
