import { PieceType as P, PlayerColor, type GameState, type Move, type Piece, type Player, type Position, type SkillTarget } from '../types/game.js';
import { PieceSetup } from './pieceSetup.js';
import { alignment, kingOf } from './skillTargets.js';

// All effects operate on a private draft. Keep the roster and board in sync.
export function relocate(state: GameState, piece: Piece, to?: Position) {
  if (piece.isAlive && state.board.getPiece(piece.position)?.id === piece.id) state.board.setPiece(piece.position, null);
  piece.isAlive = !!to;
  if (to) state.board.setPiece(to, piece);
}

function summon(state: GameState, player: Player, type: P, position: Position) {
  const id = player.color + '-summoned-' + player.pieces.length;
  const piece = { id, type, position, color: player.color, isAlive: true, summoned: true };
  player.pieces.push(piece);
  state.board.setPiece(position, piece);
}

export function startSkills(state: GameState) {
  for (const player of state.players) {
    if (player.hero.id !== 'hanxin') continue;
    (state.markers ??= {})[player.color] = 2;
    for (const piece of player.pieces) if (piece.type === P.PAWN) relocate(state, piece);
  }
}

export function onRemoval(state: GameState, pieces: Piece[]) {
  const count = pieces.filter(p => !p.summoned && [P.PAWN, P.CHARIOT, P.HORSE, P.CANNON].includes(p.type)).length;
  if (!count || !state.markers) return;
  const ready: Player[] = [];
  for (const player of state.players) {
    if (player.hero.id !== 'hanxin') continue;
    state.markers[player.color] += count;
    if (state.markers[player.color] >= 5) ready.push(player);
  }
  if (!ready.length) return;
  // Resolve simultaneous sweeps together. Summoned soldiers never award more markers.
  for (const piece of state.board.getAllPieces()) {
    if ([3, 6].includes(piece.position.y) && piece.type !== P.KING) relocate(state, piece);
  }
  for (const player of ready) {
    const color = player.color;
    state.markers[color] -= 5;
    const y = color === PlayerColor.RED ? 6 : 3;
    const files = [0, 2, 4, 6, 8, 1, 3, 5, 7].filter(x => !state.board.getPiece({ x, y }));
    for (const x of files.slice(0, 5)) summon(state, player, P.PAWN, { x, y });
    state.notice = '益善 · 清空兵线，五兵列阵';
  }
}

function awakenGuard(player: Player) {
  if (player.hero.id === 'fankuai') {
    player.hero.awakened = ['fankuai_wujian', 'fankuai_huzhu'].every(id =>
      player.hero.skills.some(s => s.id === id && s.isUsed));
  }
}

export function protectKing(state: GameState, player: Player, threats: Piece[]) {
  const guard = player.hero.skills.find(s => s.id === 'fankuai_huzhu');
  if (!guard || guard.isUsed) return;
  for (const piece of threats) {
    const home = PieceSetup.getInitialPosition(piece.id);
    if (piece.type === P.KING || !home || state.board.getPiece(home)) continue;
    relocate(state, piece, home);
    guard.isUsed = true;
    awakenGuard(player);
    state.notice = '护主 · 进攻棋子退回原位';
    return;
  }
}

export function returnPair(state: GameState, player: Player) {
  if (!player.awaitingReturn || !player.moonPair) return;
  const pair = player.moonPair.map(id => player.pieces.find(p => p.id === id)!);
  const homes = pair.map(p => PieceSetup.getInitialPosition(p.id)!);
  if (homes.some(pos => {
    const occupant = state.board.getPiece(pos);
    return occupant && !pair.includes(occupant);
  })) {
    state.notice = '月下 · 原位被占，下回合再归位';
    return;
  }
  pair.forEach(p => relocate(state, p));
  pair.forEach((p, i) => relocate(state, p, homes[i]));
  player.awaitingReturn = false;
  player.hero.awakened = true;
  state.notice = '月下 · 两子归位，成也觉醒';
}

export function afterMove(state: GameState, player: Player, move: Move) {
  const { piece, capturedPiece } = move;
  const king = piece.type === P.KING;
  if (king && player.hero.id === 'zhangliang' && capturedPiece && capturedPiece.type !== P.KING && !player.trophy) {
    player.trophy = capturedPiece.type;
    player.hero.awakened = true;
    state.notice = '拾履 · 可在九宫添子';
  }
  const turn = state.turnState;
  if (turn) {
    state.turnState = turn.remainingMoves > 1 ? { ...turn, remainingMoves: turn.remainingMoves - 1 } : undefined;
  } else if (king && player.hero.id === 'zhangliang') {
    state.turnState = { phase: 'extra_move', sourceSkillId: 'zhangliang_yunchou',
      remainingMoves: 1, bannedPieceTypes: [P.CHARIOT, P.KING] };
  } else if (king && player.hero.id === 'xiaohe') {
    state.turnState = { phase: 'force_move', sourceSkillId: 'xiaohe_baiye', remainingMoves: 1, requiredPieceId: piece.id };
  } else if (capturedPiece && player.hero.awakened && player.moonPair?.includes(piece.id)) {
    state.turnState = { phase: 'extra_move', sourceSkillId: 'xiaohe_chengye', noCapture: true,
      remainingMoves: 1, requiredPieceId: piece.id };
  }
}

export function activate(state: GameState, player: Player, skillId: string, target: SkillTarget) {
  const skill = player.hero.skills.find(s => s.id === skillId)!;
  const [a, b] = (target.pieceIds ?? []).map(id => state.players.flatMap(p => p.pieces).find(p => p.id === id)!);
  state.notice = player.hero.name + ' · ' + skill.name;
  if (skillId !== 'hanxin_dianbing') skill.isUsed = true;
  switch (skillId) {
    case 'hanxin_dianbing':
      state.markers![player.color]--;
      player.deployed = (player.deployed ?? 0) + 1;
      summon(state, player, P.PAWN, target.position!);
      break;
    case 'hanxin_yongbing': {
      const position = a.position;
      relocate(state, a, b.position);
      relocate(state, b, position);
      break;
    }
    case 'liubang_qinzheng': {
      const { path, to } = alignment(state, player)!;
      const enemy = state.players.find(p => p !== player)!;
      path.forEach(p => relocate(state, p));
      relocate(state, kingOf(enemy)!, to);
      onRemoval(state, path);
      break;
    }
    case 'xiaohe_yuexia':
      player.moonPair = [a.id, b.id];
      player.awaitingReturn = true;
      break;
    case 'zhangliang_juesheng':
      state.turnState = { phase: 'force_move', requiredPieceId: kingOf(player)!.id,
        remainingMoves: 2, sourceSkillId: skillId };
      break;
    case 'zhangliang_shilv':
      summon(state, player, player.trophy!, target.position!);
      break;
    case 'fankuai_wujian':
      relocate(state, a);
      relocate(state, b);
      onRemoval(state, [a, b]);
      awakenGuard(player);
      break;
    case 'fankuai_cijue':
      relocate(state, a, target.position!);
      break;
  }
  return ['hanxin_yongbing', 'liubang_qinzheng', 'xiaohe_yuexia'].includes(skillId);
}
