import { PieceType as P, PlayerColor, type GameState, type Player } from '../../types/game';
import { GameManager } from '../gameManager';
import { alignment, kingOf, livePawns } from '../skillTargets';
import { canBloom, canSurviveCapture, distance, value } from './tactics';

// In addition to material, three pawns buy one rescue and five buy two.
// The last pair is vulnerable to a single capture followed by 忠贞.
function reserve(state: GameState, player: Player, count: number) {
  const rescue = canSurviveCapture(state, player, count) ? value.horse : 0;
  const shortage = count <= 1 ? 550 : count === 2 ? 260 : 0;
  return rescue + Math.min(count, 5) * 110 - shortage;
}

function strength(game: GameManager, state: GameState, player: Player) {
  const { color, hero } = player;
  const enemy = state.players.find(p => p !== player)!;
  const king = kingOf(enemy)!.position;
  const late = state.players.reduce((n, p) => n + p.pieces.filter(q => q.isAlive).length, 0) < 14;
  let score = 0;
  let pawns = 0;
  for (const piece of player.pieces) {
    if (!piece.isAlive) continue;
    const { x, y } = piece.position;
    const advance = color === PlayerColor.RED ? 9 - y : y;
    const center = 4 - Math.abs(4 - x);
    const range = distance(piece.position, king);
    score += value[piece.type];
    if (player.chengyePieceId === piece.id) score += 130;
    if (piece.type !== P.KING && range <= 2) score += (3 - range) * (late ? 25 : 12);
    switch (piece.type) {
      case P.PAWN:
        pawns++;
        score += advance * 5 + center * 3;
        if (advance >= 5) {
          score += 70 + center * 6;
          if (hero.id === 'xiangyu') score += 66 + 48 * Math.max(0, 5 - range);
          if (late) score += 30;
        }
        break;
      case P.HORSE:
        score += center * 8 + Math.min(advance, 9 - advance) * 9;
        if (hero.id === 'xiangyu') score += advance * 3;
        if (range === 3 && king.x !== x && king.y !== y) score += 18;
        break;
      case P.CANNON:
      case P.CHARIOT:
        score += center * 4 + Math.min(advance, 6) * 4;
        if (x === king.x || y === king.y) score += 18;
        if (late) score += Math.max(0, 10 - range) * 5;
        if (piece.type === P.CHARIOT && advance === 0 && (x === 0 || x === 8)) score -= 14;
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
  const ready = (id: string) => hero.skills.some(s => s.id === id && !s.isUsed);
  if (ready('fankuai_wujian')) score += 95;
  if (hero.awakened && ready('fankuai_cijue')) score += 380;
  if (ready('zhangliang_juesheng')) score += 115;
  if (ready('hanxin_yongbing')) score += 85;
  if (ready('liubang_qinzheng')) {
    const pull = alignment(state, player);
    if (pull) {
      if (!state.board.isInPalace(pull.to, enemy.color)) score += 140;
      for (const p of pull.path) score += value[p.type] * (p.color === color ? -.16 : .16);
    }
  }
  if (player.kingLocked) score -= 450;
  if (player.awaitingReturn) {
    const fallen = player.pieces.find(p => !p.isAlive && player.moonPair?.includes(p.id));
    score += fallen ? value[fallen.type] * .8 : 0;
  }
  if (hero.id === 'hanxin') {
    const marks = state.markers?.[color] ?? 0;
    score += marks * 112;
    if (marks === 4) {
      score += 140;
      for (const p of state.board.getAllPieces()) {
        if (p.position.y === 3 || p.position.y === 6) score += (p.color === color ? -.24 : .24) * value[p.type];
      }
    }
  }
  if (hero.id === 'yuji') {
    score += reserve(state, player, pawns);
    for (const flower of state.flowers ?? []) {
      if (flower.color !== color || state.board.getPiece(flower.position)) continue;
      if (canBloom(state, flower)) score += value[flower.type] * .7;
    }
    if (state.restingPieceIds?.length) {
      for (const p of player.pieces) {
        if (p.isAlive && state.restingPieceIds.includes(p.id) && game.isPieceThreatened(state, p)) {
          score -= value[p.type] * .8;
        }
      }
    }
  }
  // 护主 and 刎别 may prevent a king capture.
  if (game.isPlayerInCheck(state, color)) {
    if (!canSurviveCapture(state, player)) score -= state.currentPlayer === color ? 65 : 8000;
  }
  return score;
}

// A crossed pawn can turn a corner or take a screen before taking the
// target. Only simulate first steps that could reach a valuable piece.
function pawnRaid(game: GameManager, state: GameState, defender: Player, pawnLoss: number) {
  const us = game.getCurrentPlayer(state);
  if (us.hero.id !== 'xiangyu' || state.heroRulesVersion === 1) return 0;
  let risk = 0;
  for (const pawn of us.pieces) {
    if (!pawn.isAlive || pawn.type !== P.PAWN || !state.board.hasRiverCrossed(pawn.position, us.color)) continue;
    const targets = defender.pieces.filter(p => p.isAlive && p.type !== P.KING &&
      (value[p.type] >= value.horse || (pawnLoss && p.type === P.PAWN)) && distance(pawn.position, p.position) === 2);
    if (!targets.length) continue;
    for (const to of game.getValidMoves(pawn, state)) {
      if (!targets.some(p => distance(to, p.position) === 1)) continue;
      const first = game.playMove(state, pawn.position, to);
      if (!first.success || first.state.turnState?.sourceSkillId !== 'xiangyu_beishui') continue;
      // A pending sacrifice or discard can change the line. Leave that
      // choice to the full search instead of assuming the opponent passes.
      const moved = first.state.board.getPiece(to);
      if (!moved || first.state.decisions?.length) continue;
      for (const end of game.getValidMoves(moved, first.state)) {
        const victim = first.state.board.getPiece(end);
        if (!victim || victim.type === P.KING) continue;
        const loss = victim.type === P.PAWN ? pawnLoss : value[victim.type];
        if (loss < value.horse) continue;
        const screen = state.board.getPiece(to);
        risk = Math.max(risk, (loss + (screen ? value[screen.type] : 0) - value.pawn) * .65);
      }
    }
  }
  return risk;
}

export function evaluate(game: GameManager, state: GameState, bot: PlayerColor) {
  const [a, b] = state.players;
  let score = (strength(game, state, a) - strength(game, state, b)) * (a.color === bot ? 1 : -1);
  // A large hanging piece matters even if the last move was elsewhere.
  if (!state.turnState && !state.decisions?.length && !state.inCheck) {
    const defender = game.getOpponentPlayer(state);
    const pawns = defender.hero.id === 'yuji' ? livePawns(defender).length : 0;
    const pawnLoss = !pawns ? 0 : pawns <= 2 ? 2 * value.chariot
      : 2 * value.pawn + reserve(state, defender, pawns) - reserve(state, defender, pawns - 2);
    let exposed = pawnRaid(game, state, defender, pawnLoss);
    for (const p of defender.pieces) {
      if (!p.isAlive || p.type === P.KING) continue;
      const pawn = defender.hero.id === 'yuji' && p.type === P.PAWN;
      if (!pawn && value[p.type] < value.horse) continue;
      const attacker = game.findAttacker(state, p);
      if (!attacker) continue;
      const pair = defender.hero.id === 'yuji' && defender.pieces.some(q => q.isAlive && q !== p && q.type === p.type);
      const loss = value[p.type] * (pair ? 2 : 1);
      exposed = Math.max(exposed, pawn ? pawnLoss * .65 : loss * .14 + Math.max(0, loss - value[attacker.type]) * .34);
    }
    score += defender.color === bot ? -exposed : exposed;
  }
  const last = state.moveHistory.at(-1);
  const moved = last && state.board.getPiece(last.to);
  if (moved && moved.id === last?.piece.id && moved.color !== state.currentPlayer && moved.type !== P.KING) {
    const attacker = game.findAttacker(state, moved);
    const reply = attacker && game.playMove(state, attacker.position, moved.position);
    if (reply?.success) {
      const side = game.getOpponentPlayer(state);
      const pair = side.hero.id === 'yuji' && side.pieces.some(p => p.isAlive && p.type === moved.type && p.id !== moved.id);
      let loss = value[moved.type] * (pair ? 1.65 : .92);
      if (moved.type === P.PAWN && state.board.hasRiverCrossed(moved.position, side.color)) {
        loss += side.hero.id === 'xiangyu' ? 160 : 75;
      }
      // Evaluate the actual recapture after the board and skill effects change.
      const taker = reply.state.board.getPiece(moved.position);
      if (taker && game.isPieceThreatened(reply.state, taker)) loss = Math.max(0, loss - value[taker.type]);
      score += (side.color === bot ? -1 : 1) * loss;
    }
  }
  return score;
}
