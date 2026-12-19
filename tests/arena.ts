import { parentPort } from 'node:worker_threads';
import { startGame } from './helpers/game';
import { chooseAction } from '../src/lib/ai/search';
import { bosses, levels, type BoardAction, type Difficulty } from '../src/lib/ai/settings';
import { GamePhase } from '../src/types/game';

interface Job { id: string; red: string; black: string; level: Difficulty; seed: number; scale: number }

export function jobs() {
  const rounds = Number(process.env.ROUNDS || 1);
  const scale = Number(process.env.SCALE || 1);
  const tiers = (process.env.LEVELS || 'normal').split(',') as Difficulty[];
  const ids = bosses.map(b => b.id).filter(id => !process.env.HEROES || process.env.HEROES.split(',').includes(id));
  const list: Job[] = [];
  if (!(scale > 0 && scale <= 1 && Number.isSafeInteger(rounds) && rounds > 0)) throw Error('Bad budget or rounds');
  for (let seed = 1; seed <= rounds; seed++) for (const level of tiers) {
    if (!Object.hasOwn(levels, level)) throw Error('Bad level');
    for (const red of ids) for (const black of ids) {
      if (process.env.RED && red !== process.env.RED) continue;
      if (process.env.BLACK && black !== process.env.BLACK) continue;
      if (process.env.INCLUDE && red !== process.env.INCLUDE && black !== process.env.INCLUDE) continue;
      if (red === black && !process.env.MIRROR) continue;
      list.push({ id: [level, red, black, seed].join('-'), red, black, level, seed, scale });
    }
  }
  return list;
}

// Optional paired openings for stress runs. Use the same legal first
// move in both colours of a pairing; the rest of the game is autonomous.
function opening(seed: number): BoardAction | undefined {
  const book = [[1, 9, 2, 7], [7, 9, 6, 7], [1, 7, 4, 7], [7, 7, 4, 7],
    [1, 7, 3, 7], [7, 7, 5, 7], [2, 9, 4, 7], [6, 9, 4, 7], [0, 9, 0, 8]];
  const move = book[(seed - 1) % 10 - 1];
  if (!move) return;
  const [x, y, tx, ty] = move;
  return { type: 'move', from: { x, y }, to: { x: tx, y: ty } };
}

function play(job: Job) {
  const { red, black, level, scale } = job;
  const match = startGame(red, black);
  let state = match.state;
  let seed = Math.imul(job.seed, 0x9e3779b1);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const tape: BoardAction[] = [];
  const skills: Record<string, number> = {};
  let nodes = 0, timeouts = 0, depth = 0, ms = 0, peak = 0;
  const first = process.env.OPENINGS ? opening(job.seed) : undefined;
  while (state.gamePhase === GamePhase.PLAYING) {
    const stats = { nodes: 0, depth: 0, timedOut: false };
    const start = performance.now();
    const action = (!tape.length && first) || chooseAction(state, level, random, stats, levels[level].ms * scale);
    const elapsed = performance.now() - start;
    ms += elapsed;
    peak = Math.max(peak, elapsed);
    nodes += stats.nodes;
    depth += stats.depth;
    timeouts += Number(stats.timedOut);
    if (!action || tape.length > 1200) throw Error('AI stalled ' + job.id);
    const result = match.game.playAction(state, action);
    if (!result.success) throw Error(job.id + ' ' + result.error);
    if (action.type === 'skill') skills[action.skillId] = (skills[action.skillId] ?? 0) + 1;
    tape.push(action);
    state = result.state;
  }
  return { ...job, scriptedOpening: !!first, winner: state.winner ?? null, reason: state.endReason, steps: state.moveHistory.length,
    turns: state.turnNumber, actions: tape.length, depth, nodes, timeouts, ms: Math.round(ms), peak: Math.round(peak), skills, tape };
}

parentPort?.on('message', (job: Job | null) => {
  if (job) parentPort!.postMessage(play(job));
  else parentPort!.close();
});
