import { GamePhase, PlayerColor, type GameState } from '../../types/game';
import { GameManager } from '../gameManager';
import { kingOf } from '../skillTargets';
import { actions } from './actions';
import { lastPawns } from './tactics';
import { positionKey } from './position';
import { evaluate } from './evaluation';
import { levels, type BoardAction, type Difficulty } from './settings';

const win = 1_000_000;
const timeout = Symbol('timeout');

// Check the outcome of the capture, since 护主 and 刎别 can intercept it.
function decisiveScore(game: GameManager, state: GameState, bot: PlayerColor, ply: number) {
  if (state.gamePhase === GamePhase.GAME_OVER) {
    return state.winner ? (state.winner === bot ? win - ply : ply - win) : 0;
  }
  const pending = state.decisions?.[0];
  // Every legal pair eliminates the attacking king, even before the defender selects it.
  if (pending?.kind === 'sacrifice' && pending.attackerId && pending.attackerId === kingOf(game.getOpponentPlayer(state))?.id) {
    return (state.currentPlayer === bot ? 1 : -1) * (win - ply - 1);
  }
  if (state.turnState || pending) return;
  const enemy = game.getOpponentPlayer(state);
  for (const target of [kingOf(enemy), ...lastPawns(enemy)]) {
    if (!target) continue;
    const attacker = game.findAttacker(state, target);
    if (!attacker) continue;
    const result = game.playMove(state, attacker.position, target.position);
    if (!result.success) continue;
    let next = result.state;
    const choice = next.decisions?.[0];
    if (choice?.kind === 'discard' || choice?.kind === 'sacrifice') {
      const replies = actions(game, next);
      if (replies.length === 1) {
        const forced = game.playAction(next, replies[0]);
        if (forced.success) next = forced.state;
      }
    }
    if (next.winner === state.currentPlayer) {
      return (state.currentPlayer === bot ? 1 : -1) * (win - ply - (next === result.state ? 1 : 2));
    }
  }
  return undefined;
}

interface Ranked {
  action: BoardAction;
  score: number;
}

export function pickMove(best: Ranked, second: Ranked | undefined, difficulty: Difficulty, random: () => number) {
  if (second && best.score - second.score <= levels[difficulty].gap &&
      Math.max(Math.abs(best.score), Math.abs(second.score)) < win - 32 &&
      random() < levels[difficulty].secondChance) return second.action;
  return best.action;
}

// Discourage shuffling back without penalizing forced wins or captures.
function repetition(state: GameState, action: BoardAction) {
  if (action.type !== 'move' || state.board.getPiece(action.to)) return 0;
  const id = state.board.getPiece(action.from)!.id;
  let penalty = 0;
  for (const m of state.moveHistory.slice(-12).reverse()) {
    if (m.capturedPiece) break;
    if (m.piece.id === id && m.from.x === action.to.x && m.from.y === action.to.y) penalty += 36;
  }
  return Math.min(penalty, 120);
}

// The worker can time out before completing depth one. Compare real outcomes
// for a pawn's second step and the choices it forces, even on the fallback
// path. Only rank the starting action; the opponent still makes their choice.
function previewScore(game: GameManager, node: GameState, bot: PlayerColor, ply = 1): number {
  const decisive = decisiveScore(game, node, bot, ply);
  if (decisive !== undefined) return decisive;
  const choice = node.decisions?.[0]?.kind;
  const raid = node.turnState?.sourceSkillId === 'xiangyu_beishui';
  if (ply <= 3 && (raid || choice === 'discard' || choice === 'sacrifice' || choice === 'copy')) {
    const maximize = node.currentPlayer === bot;
    let best = maximize ? -Infinity : Infinity;
    for (const action of actions(game, node, 3)) {
      const result = game.playAction(node, action);
      if (!result.success) continue;
      const score = previewScore(game, result.state, bot, ply + 1);
      best = maximize ? Math.max(best, score) : Math.min(best, score);
    }
    if (Number.isFinite(best)) return best;
  }
  if (!choice && node.turnState?.phase === 'end') {
    const pass = game.playAction(node, { type: 'skip' });
    if (pass.success) return decisiveScore(game, pass.state, bot, ply + 1) ?? evaluate(game, pass.state, bot);
  }
  return evaluate(game, node, bot);
}

function candidates(game: GameManager, state: GameState) {
  const roots = [];
  for (const action of actions(game, state)) {
    const result = game.playAction(state, action);
    if (!result.success) continue;
    const next = result.state;
    const score = previewScore(game, next, state.currentPlayer);
    const cost = (next.turnNumber ?? 0) - (state.turnNumber ?? 0);
    const penalty = repetition(state, action);
    roots.push({ action, next, score: Math.abs(score) >= win - 32 ? score : score - penalty, cost, penalty });
    if (next.winner === state.currentPlayer) break;
  }
  return roots.sort((a, b) => b.score - a.score);
}

// Check an opponent's turn independently of the search horizon, including a
// quiet first step of 背水 and the option to decline the second. Interrupted
// actions belong to turnOwner, but choices belong to currentPlayer.
export function allowsMate(game: GameManager, next: GameState, bot: PlayerColor, limit = 320) {
  if (next.gamePhase === GamePhase.GAME_OVER) return !!next.winner && next.winner !== bot;
  const attackTurn = (next.turnNumber ?? 0) + Number((next.turnOwner ?? next.currentPlayer) === bot);
  const end = attackTurn + 1;
  function lost(node: GameState, ply: number): boolean {
    if (node.gamePhase === GamePhase.GAME_OVER) return !!node.winner && node.winner !== bot;
    const turn = node.turnNumber ?? 0;
    if (ply > 12 || limit <= 0) return false;
    const decisive = decisiveScore(game, node, bot, ply);
    if (decisive !== undefined) return decisive < 0;
    if (turn > end) return false;
    if (turn === end && !node.turnState && !node.decisions?.length && !node.inCheck &&
        !lastPawns(game.getCurrentPlayer(node)).some(p => game.isPieceThreatened(node, p))) return false;
    const defender = node.currentPlayer === bot;
    const options = actions(game, node, defender ? Infinity : 1);
    // Probe pre-move skills before optional quiet setups consume the budget.
    if (!defender && !node.turnState) options.sort((a, b) => Number(b.type === 'skill') - Number(a.type === 'skill'));
    // Test passing first when the defender already has a valid ordinary move.
    if (defender && node.turnState?.phase === 'end') options.sort((a, b) => Number(b.type === 'skip') - Number(a.type === 'skip'));
    for (const option of options) {
      if (--limit < 0) return false;
      const result = game.playAction(node, option);
      if (!result.success) continue;
      if (lost(result.state, ply + 1) !== defender) return !defender;
    }
    return defender && options.length > 0;
  }
  return lost(next, 0);
}

type Roots = ReturnType<typeof candidates>;

function safeChoice(game: GameManager, state: GameState, ranked: Roots, preferred = ranked[0]?.action) {
  const first = ranked.find(r => r.action === preferred);
  if (!first || first.next.winner === state.currentPlayer) return preferred;
  // Bound the final check even on the main-thread fallback. Never replace a
  // candidate with a known immediate loss just because a probe ran out.
  const bot = state.currentPlayer;
  if (!allowsMate(game, first.next, bot)) return preferred;
  for (const root of ranked) {
    if (root !== first && root.score > -win + 32 && !allowsMate(game, root.next, bot)) return root.action;
  }
  return preferred;
}

export function fallbackAction(state: GameState) {
  const game = new GameManager();
  return safeChoice(game, state, candidates(game, state));
}

export interface SearchStats {
  nodes: number;
  depth: number;
  timedOut: boolean;
}

export function chooseAction(state: GameState, difficulty: Difficulty, random = Math.random,
  stats?: SearchStats, budgetMs: number = levels[difficulty].ms): BoardAction | undefined {
  const game = new GameManager();
  const { depth, width, secondChance, gap, extension } = levels[difficulty];
  const deadline = performance.now() + budgetMs;
  const bot = state.currentPlayer;
  const roots = candidates(game, state);
  if (roots.length < 2 || roots[0].next.winner === bot) return roots[0]?.action;
  let ranked = roots;
  const cache = new Map<string, number>();
  const history = new Map<string, number>();
  const keyOf = (a: BoardAction) => a.type === 'move'
    ? (a.from.y * 9 + a.from.x) + '/' + (a.to.y * 9 + a.to.x) : JSON.stringify(a);
  let iteration = 0;

  function search(node: GameState, turns: number, ply: number, alpha: number, beta: number): number {
    if (stats) stats.nodes++;
    if (performance.now() >= deadline) throw timeout;
    const decisive = decisiveScore(game, node, bot, ply);
    if (decisive !== undefined) return decisive;
    const forced = node.decisions?.length || node.turnState;
    const horizon = turns <= 0 && !forced;
    const threatened = horizon && turns === 0 && (node.inCheck ||
      lastPawns(game.getCurrentPlayer(node)).some(p => game.isPieceThreatened(node, p)));
    const exchange = horizon && !threatened && iteration >= 2 && -turns < extension &&
      !node.inCheck && node.moveHistory.at(-1)?.capturedPiece;
    if (ply >= 20 || (horizon && !threatened && !exchange)) return evaluate(game, node, bot);

    const key = turns > 0 || forced ? ply + '/' + turns + '/' + positionKey(node) : undefined;
    const cached = key && cache.get(key);
    if (typeof cached === 'number') return cached;
    const maximizing = node.currentPlayer === bot;
    const low = alpha, high = beta;
    let score = maximizing ? -Infinity : Infinity;
    let options: BoardAction[];
    if (exchange) {
      // Bounded quiescence. A recapture is optional and must use the actual
      // occupied square (not a horse's empty-square movement rules).
      score = evaluate(game, node, bot);
      if (maximizing) alpha = Math.max(alpha, score);
      else beta = Math.min(beta, score);
      if (alpha >= beta) return score;
      const to = node.moveHistory.at(-1)!.to;
      const victim = node.board.getPiece(to);
      const attacker = victim && victim.color !== node.currentPlayer && game.findAttacker(node, victim);
      options = attacker ? [{ type: 'move', from: attacker.position, to }] : [];
    } else {
      const breadth = node.decisions?.[0]?.kind === 'deploy' ? 2 : iteration === 1 ? 3 : width;
      options = actions(game, node, breadth);
      if (history.size && options.length > 1) {
        const bonus = (a: BoardAction) => history.get(keyOf(a)) ?? 0;
        options.sort((a, b) => bonus(b) - bonus(a));
      }
    }
    for (const action of options) {
      const result = game.playAction(node, action);
      if (!result.success) continue;
      const cost = (result.state.turnNumber ?? 0) - (node.turnNumber ?? 0);
      const child = search(result.state, turns - cost, ply + 1, alpha, beta);
      if (maximizing) {
        score = Math.max(score, child);
        alpha = Math.max(alpha, score);
      } else {
        score = Math.min(score, child);
        beta = Math.min(beta, score);
      }
      if (alpha >= beta) {
        if (turns > 0) {
          const id = keyOf(action);
          history.set(id, (history.get(id) ?? 0) + turns * turns);
        }
        break;
      }
    }
    if (key && cache.size < 6000 && score > low && score < high) cache.set(key, score);
    return Number.isFinite(score) ? score : evaluate(game, node, bot);
  }

  try {
    for (iteration = 1; iteration <= depth; iteration++) {
      const results: Roots = [];
      let first = -Infinity, second = -Infinity;
      // First pass uses a narrower skill shortlist. Never reuse these scores
      // in a wider iteration, or compare a partial iteration with a full one.
      if (iteration === 2) cache.clear();
      for (const root of ranked) {
        const alpha = secondChance === 0 ? first : Math.max(second, first - gap - 1);
        const result = search(root.next, iteration - root.cost, 1, alpha, Infinity);
        const score = Math.abs(result) >= win - 32 ? result : result - root.penalty;
        results.push({ ...root, score });
        if (score <= alpha) continue;
        if (score > first) {
          second = first;
          first = score;
        } else second = score;
      }
      ranked = results.sort((a, b) => b.score - a.score);
      if (stats) stats.depth = iteration;
      if (first >= win - 32) break;
    }
  } catch (error) {
    if (error !== timeout) throw error;
    if (stats) stats.timedOut = true;
  }
  const choice = iteration > 2 ? pickMove(ranked[0], ranked[1], difficulty, random) : ranked[0].action;
  return safeChoice(game, state, ranked, choice);
}
