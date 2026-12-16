import { createHash } from 'node:crypto';
import { z } from 'zod';
import { cleanName, allStages, type Progress, type Ranking, type Stage } from '../src/lib/ai/campaign.js';
import { GameManager } from '../src/lib/gameManager.js';
import { getHeroById, createHeroCopy } from '../src/lib/heroes.js';
import { actionSchema, type GameAction } from '../src/lib/multiplayer/protocol.js';
import { GamePhase, PlayerColor } from '../src/types/game.js';

const key = z.string().regex(/^[a-f0-9]{64}$/);
const name = z.string().max(64).transform(cleanName).pipe(z.string().min(1));
const input = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('board'), key, hero: z.string().max(32).optional() }),
  z.strictObject({ op: z.literal('rename'), key, name }),
  z.strictObject({ op: z.literal('win'), key, name, stage: z.string().max(64), actions: z.array(actionSchema).min(1).max(1024) }),
]);

export interface BoardStore {
  record(id: string, name: string, stage: Stage, steps: number): Promise<boolean>;
  rename(id: string, name: string): Promise<void>;
  read(id: string, hero?: string): Promise<Ranking>;
}

// Replay from the standard opening. The client can neither supply a position
// nor declare a winner or a step count. The AI itself runs on the player's device.
function replay(stage: Stage, actions: GameAction[]) {
  const game = new GameManager();
  let state = game.createNewGame();
  for (const { id, color } of state.players) {
    const hero = getHeroById(color === PlayerColor.RED ? stage.heroId : stage.boss)!;
    state = game.selectHero(state, id, createHeroCopy(hero));
  }
  for (const action of actions) {
    if (action.type !== 'move' && action.type !== 'skill' && action.type !== 'skip') return;
    const result = game.playAction(state, action);
    if (!result.success) return;
    state = result.state;
  }
  if (state.gamePhase !== GamePhase.GAME_OVER || state.winner !== PlayerColor.RED) return;
  return state.moveHistory.length;
}

export async function leaderboard(store: BoardStore, body: unknown) {
  const parsed = input.safeParse(body);
  if (!parsed.success) return { error: '无效的玩家或闯关记录' };
  const command = parsed.data;
  const id = createHash('sha256').update(command.key).digest('hex');
  if (command.op === 'board') {
    if (command.hero !== undefined && !getHeroById(command.hero)) return { error: '未知武将' };
    return store.read(id, command.hero);
  }
  if (command.op === 'rename') await store.rename(id, command.name);
  else {
    const stage = allStages().find(s => s.key === command.stage);
    if (!stage) return { error: '未知关卡' };
    const steps = replay(stage, command.actions);
    if (!steps) return { error: '通关棋谱未通过校验' };
    if (!await store.record(id, command.name, stage, steps)) return { error: '请先同步前一关的胜绩' };
  }
  return { ok: true };
}

interface Best { steps: number; at: number }

// Same contract for local development without Postgres.
export class MemoryBoard implements BoardStore {
  private players = new Map<string, { name: string; clears: Map<string, Best> }>();
  private sequence = 0;

  async record(id: string, name: string, stage: Stage, steps: number) {
    const clears = this.players.get(id)?.clears ?? new Map<string, Best>();
    if (stage.requires && !clears.has(stage.requires)) return false;
    const best = clears.get(stage.key);
    if (!best || steps < best.steps) clears.set(stage.key, { steps, at: ++this.sequence });
    this.players.set(id, { name, clears });
    return true;
  }

  async rename(id: string, name: string) {
    const player = this.players.get(id);
    if (player) player.name = name;
  }

  async read(id: string, hero?: string): Promise<Ranking> {
    const progress: Progress = {};
    const scores = [];
    for (const [player, { name, clears }] of this.players) {
      let count = 0, steps = 0, at = 0;
      for (const [stage, best] of clears) {
        if (player === id) progress[stage] = best.steps;
        if (hero && !stage.startsWith(hero + '/')) continue;
        count++;
        steps += best.steps;
        at = Math.max(best.at, at);
      }
      if (count) scores.push({ name, steps, count, at, mine: player === id });
    }
    scores.sort((a, b) => b.count - a.count || a.steps - b.steps || a.at - b.at);
    const ranked = scores.map(({ name, count, steps, mine }, i) => ({ name, count, steps, mine, rank: i + 1 }));
    return { progress, total: ranked.length, me: ranked.find(r => r.mine), rows: ranked.slice(0, 50) };
  }
}
