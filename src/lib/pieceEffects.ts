import { PieceType as P, type Decision, type GameState, type Piece, type Player, type Position } from '../types/game.js';
import { homeOf, kingOf, livePawns, sameSquare, defaultWenbieCost } from './skillTargets.js';

export const marksPerWave = 5;

export function enqueue(state: GameState, choice: Decision) {
  (state.decisions ??= []).push(choice);
}

// Include the landing square. A cannon crosses the entire line, even beyond its screen.
function trample(state: GameState, piece: Piece, to: Position, teleport = false) {
  if (!state.flowers?.length) return;
  const path = [to];
  if (piece.isAlive && !teleport) {
    const { x, y } = piece.position;
    const dx = to.x - x, dy = to.y - y;
    if (piece.type === P.HORSE) {
      path.push({ x: x + Math.trunc(dx / 2), y: y + Math.trunc(dy / 2) });
    } else {
      const steps = Math.max(Math.abs(dx), Math.abs(dy));
      for (let i = 1; i < steps; i++) {
        path.push({ x: x + i * Math.sign(dx), y: y + i * Math.sign(dy) });
      }
    }
  }
  state.flowers = state.flowers.filter(f => f.color === piece.color || !path.some(p => sameSquare(p, f.position)));
}

// All effects operate on a private draft. Keep the roster and board in sync.
export function relocate(state: GameState, piece: Piece, to?: Position, teleport = false) {
  if (to) trample(state, piece, to, teleport);
  if (piece.isAlive && state.board.getPiece(piece.position)?.id === piece.id) state.board.setPiece(piece.position, null);
  piece.isAlive = !!to;
  if (to) state.board.setPiece(to, piece);
}

export function addPiece(state: GameState, player: Player, type: P, position: Position, { copy = false, converted = false, resting = false } = {}) {
  const id = player.color + '-summoned-' + player.pieces.length;
  const piece: Piece = { id, type, position, origin: position, color: player.color, isAlive: false, summoned: true };
  if (converted) piece.converted = true;
  if (resting) state.restingPieceIds = [...(state.restingPieceIds ?? []), id];
  player.pieces.push(piece);
  relocate(state, piece, position);
  if (!copy && player.hero.id === 'yuji') (state.decisions ??= []).unshift({ color: player.color, kind: 'copy', pieceId: id });
}

export function restore(state: GameState, piece: Piece) {
  const home = homeOf(piece);
  if (!home) return;
  const occupant = state.board.getPiece(home);
  if (occupant && occupant.id !== piece.id) {
    piece.awaitingHome = true;
    return;
  }
  relocate(state, piece, home, true);
  piece.summoned = false;
  piece.converted = false;
  piece.awaitingHome = undefined;
}

function deployIfReady(state: GameState) {
  if (!state.markers) return;
  const ready = state.players.filter(player => player.hero.id === 'hanxin' &&
    state.markers![player.color] >= marksPerWave && !state.decisions?.some(d => d.kind === 'deploy' && d.color === player.color));
  if (!ready.length) return;
  const swept = state.board.getAllPieces().filter(p => p.position.y === 3 || p.position.y === 6);
  for (const p of swept) relocate(state, p);
  for (const { color } of ready) {
    state.markers[color] -= marksPerWave;
    enqueue(state, { kind: 'deploy', left: marksPerWave, color });
  }
}

export function onCapture(state: GameState, victim: Piece) {
  const { color, type } = victim;
  if (type === P.KING) return;
  if (state.players.find(p => p.color === color)?.hero.id === 'yuji') {
    enqueue(state, { kind: 'discard', color, type });
    // 忠贞 can free a different home. Validate the available squares when 花魂 resolves.
    const home = homeOf(victim);
    if (home) enqueue(state, { kind: 'plant', color, flower: {
      color, type, position: home, matures: (state.turnNumber ?? 0) + 2,
    } });
  }
  if (!state.markers) return;
  for (const player of state.players) {
    if (player.hero.id !== 'hanxin') continue;
    const earnsMark = color === player.color
      ? [P.CHARIOT, P.HORSE, P.CANNON].includes(type)
      : type === P.PAWN && !victim.converted;
    if (earnsMark) state.markers[player.color]++;
  }
  deployIfReady(state);
}

// Intercept the actual capture, not a check. A prevented capture grants no capture triggers.
export function protectKing(state: GameState, attacker: Piece, king: Piece) {
  const defender = state.players.find(p => p.color === king.color)!;
  const guard = defender.hero.skills.find(s => s.id === 'fankuai_huzhu');
  if (guard && !guard.isUsed) {
    trample(state, attacker, king.position);
    guard.isUsed = true;
    defender.hero.awakened = true;
    restore(state, attacker);
    state.notice = '护主 · 挡下吃将，赐爵已解锁';
    return true;
  }
  if (defender.hero.id === 'yuji') {
    const pawns = livePawns(defender);
    const cost = state.wenbieCost ?? defaultWenbieCost;
    if (pawns.length < cost) return false;
    trample(state, attacker, king.position);
    // Keep the attacker on the board until both pawns have been selected.
    // In particular, removing a flying king earlier would end the game mid-choice.
    if (state.heroRulesVersion !== 1 && pawns.length > cost) {
      enqueue(state, { kind: 'sacrifice', color: king.color, attackerId: attacker.id });
      state.notice = '刎别 · 选择两枚兵抵命';
      return true;
    }
    relocate(state, attacker);
    restore(state, king);
    // There is only one possible pair, or the room predates manual selection on a flying capture.
    if (pawns.length === cost || attacker.type === P.KING) {
      for (const pawn of pawns.slice(0, cost)) relocate(state, pawn);
      state.notice = '刎别 · 将帅复原';
    } else {
      enqueue(state, { kind: 'sacrifice', color: king.color });
      state.notice = cost === 1 ? '刎别 · 选择一枚兵抵命' : '刎别 · 选择两枚兵抵命';
    }
    return true;
  }
  return false;
}

export function resolveChoice(state: GameState, player: Player, choice: Decision, pieces: Piece[], position?: Position, original = false) {
  switch (choice.kind) {
    case 'chengye':
      player.chengyePieceId = pieces[0].id;
      break;
    case 'sacrifice':
      for (const pawn of pieces) relocate(state, pawn);
      if (choice.attackerId) {
        const attacker = state.players.find(p => p !== player)!.pieces.find(p => p.id === choice.attackerId)!;
        relocate(state, attacker);
        restore(state, kingOf(player)!);
      }
      break;
    case 'discard':
      for (const piece of pieces) relocate(state, piece);
      break;
    case 'plant':
      (state.flowers ??= []).push({ ...choice.flower, position: position! });
      break;
    case 'bloom':
      state.flowers = state.flowers?.filter(f => !sameSquare(f.position, choice.flower.position));
      addPiece(state, player, original ? choice.flower.type : P.PAWN, choice.flower.position,
        { converted: true, resting: state.heroRulesVersion !== 1 });
      break;
    case 'copy': {
      const source = player.pieces.find(p => p.id === choice.pieceId)!;
      addPiece(state, player, source.type, position!, {
        copy: true, converted: source.converted, resting: state.restingPieceIds?.includes(source.id),
      });
      break;
    }
    case 'deploy':
      addPiece(state, player, P.PAWN, position!);
      if (choice.left > 1) state.decisions!.unshift({ ...choice, left: choice.left - 1 });
      else deployIfReady(state);
      break;
    case 'trophy':
      addPiece(state, player, player.trophy!, position!);
      player.hero.skills.find(s => s.id === 'zhangliang_shilv')!.isUsed = true;
      break;
  }
  state.notice = ({ chengye: '成也 · 已选定，可正常行棋', sacrifice: '刎别 · 将帅复原', discard: '忠贞 · 移除同名子', plant: '花魂 · 种花',
    bloom: '花魂 · 花开成子', copy: '忠贞 · 添子', deploy: '点兵 · 卒林布兵', trophy: '拾履 · 九宫添子' })[choice.kind];
}
