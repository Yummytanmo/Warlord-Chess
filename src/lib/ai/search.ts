import { GamePhase, PieceType as P, PlayerColor, type GameState, type Player } from '../../types/game';
import { GameManager } from '../gameManager';
import { actions, value } from './actions';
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
  // At the search horizon, discount a capture that leaves the attacker exposed.
  const last = state.moveHistory.at(-1);
  const moved = last && state.board.getPiece(last.to);
  if (moved && moved.id === last?.piece.id && moved.color !== state.currentPlayer &&
      moved.type !== P.KING && game.isPieceThreatened(state, moved)) {
    const side = game.getOpponentPlayer(state);
    const pair = side.hero.id === 'yuji' && side.pieces.some(p => p.isAlive && p.type === moved.type && p.id !== moved.id);
    score += (side.color === bot ? -1 : 1) * value[moved.type] * (pair ? 1.65 : .92);
  }
  return score;
}

export function chooseAction(state: GameState, difficulty: Difficulty, random = Math.random): BoardAction | undefined {
  const game = new GameManager();
  const { depth, ms } = levels[difficulty];
  const deadline = performance.now() + ms;
  const bot = state.currentPlayer;
  const candidates = actions(game, state);
  if (candidates.length < 2) return candidates[0];
  let best = candidates[0];

  function search(node: GameState, turns: number, ply: number, alpha: number, beta: number): number {
    if (node.gamePhase === GamePhase.GAME_OVER) {
      return node.winner ? (node.winner === bot ? win - ply : ply - win) : 0;
    }
    if (performance.now() >= deadline) throw timeout;
    if (ply >= 16 || (turns <= 0 && !node.decisions?.length)) return evaluate(game, node, bot);

    // An opponent choosing a sacrifice mid-turn minimizes our score, but does not
    // spend another turn. Only pass() advances turnNumber.
    const maximizing = node.currentPlayer === bot;
    let score = maximizing ? -Infinity : Infinity;
    const width = node.decisions?.[0]?.kind === 'deploy' ? 2 : turns >= 2 ? 8 : 14;
    for (const action of actions(game, node, width)) {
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

  // Search the previous winner first. Never replace a finished iteration with a partial one.
  try {
    for (let limit = 1; limit <= depth; limit++) {
      let top = -Infinity;
      let winner = best;
      for (const action of candidates) {
        const result = game.playAction(state, action);
        if (!result.success) continue;
        const cost = (result.state.turnNumber ?? 0) - (state.turnNumber ?? 0);
        const noise = difficulty === 'novice' ? random() * 210 : 0;
        const score = search(result.state, limit - cost, 1, top - noise, Infinity) + noise;
        if (score > top) {
          top = score;
          winner = action;
          if (limit === 1) best = winner;
          if (score >= win - 16) return winner;
        }
      }
      best = winner;
      candidates.splice(candidates.indexOf(best), 1);
      candidates.unshift(best);
    }
  } catch (error) {
    if (error !== timeout) throw error;
  }
  return best;
}
