import { GamePhase, PieceType as P, PlayerColor, type GameState, type Player } from '../../types/game';
import { GameManager } from '../gameManager';
import { kingOf } from '../skillTargets';
import { actions, lastPawns, value } from './actions';
import { levels, type BoardAction, type Difficulty } from './settings';

const win = 1_000_000;
const timeout = Symbol('timeout');

function strength(game: GameManager, state: GameState, player: Player) {
  const { color, hero } = player;
  let score = 0;
  let pawns = 0;
  for (const piece of player.pieces) {
    if (!piece.isAlive) continue;
    const { x, y } = piece.position;
    const advance = color === PlayerColor.RED ? 9 - y : y;
    const center = 4 - Math.abs(4 - x);
    score += value[piece.type];
    switch (piece.type) {
      case P.PAWN:
        pawns++;
        score += advance * 5 + center * 3;
        if (advance >= 5) score += (hero.id === 'xiangyu' ? 115 : 70) + center * 6;
        break;
      case P.HORSE:
        score += center * 8 + Math.min(advance, 9 - advance) * 9;
        if (hero.id === 'xiangyu') score += advance * 3;
        break;
      case P.CANNON:
      case P.CHARIOT:
        score += center * 4 + Math.min(advance, 6) * 4;
        break;
      case P.KING:
        if (hero.id === 'liubang' && !hero.skills.find(s => s.id === 'liubang_qinzheng')?.isUsed) {
          // Step off the back rank to open lateral routes for 亲征.
          score += (advance > 0 ? 38 : 0) + (4 - center) * 16;
        } else score -= advance * 8;
        break;
    }
  }
  const guard = hero.skills.some(s => s.id === 'fankuai_huzhu' && !s.isUsed);
  if (guard) score += 320;
  if (player.kingLocked) score -= 450;
  if (player.awaitingReturn) score += 180;
  if (hero.id === 'hanxin') score += (state.markers?.[color] ?? 0) * 105;
  if (hero.id === 'yuji') {
    score += Math.min(pawns, 3) * 110;
    if (pawns === 1) score -= 550;
    for (const flower of state.flowers ?? []) {
      if (flower.color === color && !state.board.getPiece(flower.position)) score += value[flower.type] * .65;
    }
  }
  // 护主 and 刎别 may prevent a king capture.
  if (game.isPlayerInCheck(state, color)) {
    if (!guard && !(hero.id === 'yuji' && pawns > 1)) score -= state.currentPlayer === color ? 65 : 8000;
  }
  return score;
}

function evaluate(game: GameManager, state: GameState, bot: PlayerColor) {
  const [a, b] = state.players;
  let score = (strength(game, state, a) - strength(game, state, b)) * (a.color === bot ? 1 : -1);
  const last = state.moveHistory.at(-1);
  const moved = last && state.board.getPiece(last.to);
  if (moved && moved.id === last?.piece.id && moved.color !== state.currentPlayer && moved.type !== P.KING) {
    const attacker = game.findAttacker(state, moved);
    const reply = attacker && game.playMove(state, attacker.position, moved.position);
    if (reply?.success) {
      const side = game.getOpponentPlayer(state);
      const pair = side.hero.id === 'yuji' && side.pieces.some(p => p.isAlive && p.type === moved.type && p.id !== moved.id);
      let loss = value[moved.type] * (pair ? 1.65 : .92);
      // Test the occupied square after capture. A horse that can jump to an
      // empty square with 霸王 may be unable to recapture on that same square.
      const taker = reply.state.board.getPiece(moved.position);
      if (taker && game.isPieceThreatened(reply.state, taker)) loss = Math.max(0, loss - value[taker.type]);
      score += (side.color === bot ? -1 : 1) * loss;
    }
  }
  return score;
}

// Check the outcome of the capture, since 护主 and 刎别 can intercept it.
function decisiveScore(game: GameManager, state: GameState, bot: PlayerColor, ply: number) {
  if (state.gamePhase === GamePhase.GAME_OVER) {
    return state.winner ? (state.winner === bot ? win - ply : ply - win) : 0;
  }
  if (state.turnState || state.decisions?.length) return;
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

const closeGap = value.advisor;

export function pickMove(best: Ranked, second: Ranked | undefined, difficulty: Difficulty, random: () => number) {
  if (second && best.score - second.score <= closeGap &&
      Math.max(Math.abs(best.score), Math.abs(second.score)) < win - 32 &&
      random() < levels[difficulty].secondChance) return second.action;
  return best.action;
}

// Complete a cheap pass over every root option even if the worker's time
// budget expires. Keep these states for reuse across iterative deepening.
function candidates(game: GameManager, state: GameState) {
  const roots = [];
  for (const action of actions(game, state)) {
    const result = game.playAction(state, action);
    if (!result.success) continue;
    const next = result.state;
    const score = decisiveScore(game, next, state.currentPlayer, 1) ?? evaluate(game, next, state.currentPlayer);
    const cost = (next.turnNumber ?? 0) - (state.turnNumber ?? 0);
    roots.push({ action, next, score, cost });
    if (score === win - 1) break;
  }
  return roots.sort((a, b) => b.score - a.score);
}

// A short search may not have reached the opponent's first check. For a
// locked king, verify that at least one response survives each checking move.
function allowsMate(game: GameManager, next: GameState, bot: PlayerColor) {
  if (next.gamePhase !== GamePhase.PLAYING || next.decisions?.length) return false;
  if (next.currentPlayer === bot && next.turnState?.phase === 'extra_move') {
    const pass = game.playAction(next, { type: 'skip' });
    if (pass.success) next = pass.state;
  }
  if (next.currentPlayer === bot) return false;
  return actions(game, next, 1).some(attack => {
    const check = game.playAction(next, attack);
    if (!check.success) return false;
    const node = check.state;
    if (node.winner) return node.winner !== bot;
    if (!node.inCheck || node.currentPlayer !== bot || node.decisions?.length) return false;
    return !canDefend(game, node, bot);
  });
}

function canDefend(game: GameManager, node: GameState, bot: PlayerColor): boolean {
  return actions(game, node).some(defense => {
    const result = game.playAction(node, defense);
    if (!result.success) return false;
    const reply = result.state;
    if (reply.gamePhase === GamePhase.GAME_OVER) return !reply.winner || reply.winner === bot;
    if (reply.currentPlayer === bot && reply.turnState?.phase === 'extra_move' && !reply.decisions?.length) {
      return canDefend(game, reply, bot);
    }
    return (decisiveScore(game, reply, bot, 3) ?? 0) >= 0;
  });
}

function emergencyMove(game: GameManager, state: GameState, roots: ReturnType<typeof candidates>, best = roots[0]?.action) {
  if (game.getCurrentPlayer(state).kingLocked) {
    const preferred = roots.find(r => r.action === best);
    if (preferred && allowsMate(game, preferred.next, state.currentPlayer)) {
      return roots.find(r => r !== preferred && !allowsMate(game, r.next, state.currentPlayer))?.action ?? best;
    }
  }
  return best;
}

export function fallbackAction(state: GameState) {
  const game = new GameManager();
  return emergencyMove(game, state, candidates(game, state));
}

export function chooseAction(state: GameState, difficulty: Difficulty, random = Math.random): BoardAction | undefined {
  const game = new GameManager();
  const { depth, ms, width, secondChance } = levels[difficulty];
  const deadline = performance.now() + ms;
  const bot = state.currentPlayer;
  const roots = candidates(game, state);
  if (roots.length < 2 || roots[0].score === win - 1) return roots[0]?.action;
  let best: Ranked = roots[0];
  let second: Ranked | undefined;
  let completed = 0;

  function search(node: GameState, turns: number, ply: number, alpha: number, beta: number): number {
    if (performance.now() >= deadline) throw timeout;
    const decisive = decisiveScore(game, node, bot, ply);
    if (decisive !== undefined) return decisive;
    // At the horizon let a checked player try every evasion for one more turn.
    // Cutting off here would value a forced mate like an ordinary check.
    const extend = turns === 0 && (node.inCheck || lastPawns(game.getCurrentPlayer(node)).some(p => game.isPieceThreatened(node, p)));
    if (ply >= 16 || (turns <= 0 && !extend && !node.decisions?.length && !node.turnState)) return evaluate(game, node, bot);

    // An opponent choosing a sacrifice mid-turn minimizes our score, but does not
    // spend another turn. Only pass() advances turnNumber.
    const maximizing = node.currentPlayer === bot;
    let score = maximizing ? -Infinity : Infinity;
    const breadth = node.decisions?.[0]?.kind === 'deploy' ? 2 : width;
    for (const action of actions(game, node, breadth)) {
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
      if (alpha >= beta) break;
    }
    return Number.isFinite(score) ? score : evaluate(game, node, bot);
  }

  try {
    for (let limit = 1; limit <= depth; limit++) {
      let first: Ranked | undefined;
      let runnerUp: Ranked | undefined;
      for (const { next, cost, action } of roots) {
        // A fail-low is only an upper bound. Search candidates within range
        // of second place exactly, so a cut-off cannot become a random choice.
        const alpha = !first ? -Infinity : secondChance === 0 ? first.score
          : Math.max(runnerUp?.score ?? -Infinity, first.score - closeGap - 1);
        const score = search(next, limit - cost, 1, alpha, Infinity);
        if (score <= alpha) continue;
        if (score >= win - 32) return action;
        if (!first || score > first.score) {
          runnerUp = first;
          first = { action, score };
        } else runnerUp = { action, score };
      }
      best = first!;
      second = runnerUp;
      completed = limit;
      roots.unshift(...roots.splice(roots.findIndex(r => r.action === best.action), 1));
    }
  } catch (error) {
    if (error !== timeout) throw error;
  }
  if (completed < 2) return emergencyMove(game, state, roots, best.action);
  return pickMove(best, second, difficulty, random);
}
