import { PieceType as P, type Decision, type GameState, type Piece, type Player, type Position } from '../types/game.js';
import { homeOf, sameSquare } from './skillTargets.js';

export const marksPerWave = 5;

export function enqueue(state: GameState, choice: Decision) {
  (state.decisions ??= []).push(choice);
}

// Flowers live outside the occupancy grid. Only the path of an enemy can remove one.
function trample(state: GameState, piece: Piece, to: Position, teleport = false) {
  if (!state.flowers?.length) return;
  const from = piece.position;
  const dx = to.x - from.x, dy = to.y - from.y;
  state.flowers = state.flowers.filter(f => {
    if (f.color === piece.color) return true;
    if (sameSquare(f.position, to)) return false;
    if (teleport || !piece.isAlive || sameSquare(from, f.position)) return true;
    const x = f.position.x - from.x, y = f.position.y - from.y;
    if (piece.type === P.HORSE && Math.abs(dx * dy) === 2) return x !== Math.trunc(dx / 2) || y !== Math.trunc(dy / 2);
    return x * dy !== y * dx || x * dx + y * dy <= 0 || x * x + y * y > dx * dx + dy * dy;
  });
}

// All effects operate on a private draft. Keep the roster and board in sync.
export function relocate(state: GameState, piece: Piece, to?: Position, teleport = false) {
  if (to) trample(state, piece, to, teleport);
  if (piece.isAlive && state.board.getPiece(piece.position)?.id === piece.id) state.board.setPiece(piece.position, null);
  piece.isAlive = !!to;
  if (to) state.board.setPiece(to, piece);
}

export function addPiece(state: GameState, player: Player, type: P, position: Position, { copy = false, converted = false } = {}) {
  const id = player.color + '-summoned-' + player.pieces.length;
  const piece: Piece = { id, type, position, origin: position, color: player.color, isAlive: false, summoned: true };
  if (converted) piece.converted = true;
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

export function onRemoval(state: GameState, pieces: Piece[]) {
  if (!state.markers) return;
  for (const player of state.players) {
    if (player.hero.id !== 'hanxin') continue;
    const count = pieces.filter(p => p.color === player.color
      ? [P.CHARIOT, P.HORSE, P.CANNON].includes(p.type) : p.type === P.PAWN && !p.converted).length;
    state.markers[player.color] += count;
  }
  deployIfReady(state);
}

// A new wave earned during a sweep resolves after the five placements.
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
  // The sweep is removal, not capture. It can earn marks, but never plants flowers.
  if (swept.length) onRemoval(state, swept);
}

export function onCapture(state: GameState, victim: Piece) {
  const home = homeOf(victim);
  for (const owner of state.players) {
    if (owner.hero.id !== 'yuji') continue;
    const { color } = owner;
    if (victim.color === color) enqueue(state, { kind: 'discard', color, type: victim.type });
    if (home && victim.type !== P.KING && !state.board.getPiece(home)) {
      const matures = (state.turnNumber ?? 0) + (color === state.currentPlayer ? 1 : 2);
      enqueue(state, { kind: 'plant', color, flower: { color, type: victim.type, position: home, matures } });
    }
  }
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
  if (defender.hero.id === 'yuji' && defender.pieces.some(p => p.isAlive && p.type === P.PAWN)) {
    trample(state, attacker, king.position);
    relocate(state, attacker);
    restore(state, king);
    enqueue(state, { kind: 'sacrifice', color: king.color });
    onRemoval(state, [attacker]);
    state.notice = '刎别 · 选择一枚兵';
    return true;
  }
  return false;
}

export function resolveChoice(state: GameState, player: Player, choice: Decision, piece?: Piece, position?: Position, original = false) {
  switch (choice.kind) {
    case 'sacrifice':
    case 'discard':
      relocate(state, piece!);
      onRemoval(state, [piece!]);
      break;
    case 'plant':
      (state.flowers ??= []).push(choice.flower);
      break;
    case 'bloom':
      state.flowers = state.flowers?.filter(f => !sameSquare(f.position, choice.flower.position));
      addPiece(state, player, original ? choice.flower.type : P.PAWN, choice.flower.position, { converted: true });
      break;
    case 'copy': {
      const source = player.pieces.find(p => p.id === choice.pieceId)!;
      addPiece(state, player, source.type, position!, { copy: true, converted: source.converted });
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
  state.notice = ({ sacrifice: '刎别 · 将帅复原', discard: '忠贞 · 移除同名子', plant: '花魂 · 种花',
    bloom: '花魂 · 花开成子', copy: '忠贞 · 添子', deploy: '点兵 · 卒林布兵', trophy: '拾履 · 九宫添子' })[choice.kind];
}
