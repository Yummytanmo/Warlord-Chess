import { PieceType as P, PlayerColor, type GameState, type Player } from '../../types/game';
import { GameManager } from '../gameManager';
import { alignment, kingOf, defaultWenbieCost } from '../skillTargets';
import { distance, value } from './targets';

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
    score += Math.min(pawns, 3) * 110;
    if (pawns <= 2) score -= pawns === 1 ? 550 : 195;
    for (const flower of state.flowers ?? []) {
      if (flower.color === color && !state.board.getPiece(flower.position)) score += value[flower.type] * .95;
    }
  }
  // 护主 and 刎别 may prevent a king capture.
  if (game.isPlayerInCheck(state, color)) {
    const canSave = hero.id === 'yuji' && pawns > (state.wenbieCost ?? defaultWenbieCost);
    if (!guard && !canSave) score -= state.currentPlayer === color ? 65 : 8000;
  }
  return score;
}

export function evaluate(game: GameManager, state: GameState, bot: PlayerColor) {
  const [a, b] = state.players;
  let score = (strength(game, state, a) - strength(game, state, b)) * (a.color === bot ? 1 : -1);
  // A large hanging piece matters even if the last move was elsewhere.
  if (!state.turnState && !state.decisions?.length && !state.inCheck) {
    const defender = game.getOpponentPlayer(state);
    let exposed = 0;
    for (const p of defender.pieces) {
      if (!p.isAlive || p.type === P.KING || value[p.type] < value.horse) continue;
      const attacker = game.findAttacker(state, p);
      if (attacker) exposed = Math.max(exposed, value[p.type] * .14 + Math.max(0, value[p.type] - value[attacker.type]) * .34);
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
      // Test the occupied square after capture. A horse that can jump to an
      // empty square with 霸王 may be unable to recapture on that same square.
      const taker = reply.state.board.getPiece(moved.position);
      if (taker && game.isPieceThreatened(reply.state, taker)) loss = Math.max(0, loss - value[taker.type]);
      score += (side.color === bot ? -1 : 1) * loss;
    }
  }
  return score;
}
