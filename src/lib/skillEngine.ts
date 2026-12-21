import { PieceType as P, type GameState, type Move, type Player, type SkillTarget, type TurnState } from '../types/game.js';
import { alignment, chengyeCandidates, homeOf, kingOf, defaultWenbieCost } from './skillTargets.js';
import { addPiece, enqueue, onCapture, relocate, resolveChoice, restore } from './pieceEffects.js';

export function startSkills(state: GameState) {
  state.heroRulesVersion = 2;
  for (const player of state.players) {
    if (player.hero.id === 'yuji') state.wenbieCost = defaultWenbieCost;
    if (player.hero.id !== 'hanxin') continue;
    (state.markers ??= {})[player.color] = 2;
    // 未上阵的兵不算阵亡，也不触发「益善」。
    for (const piece of player.pieces) {
      if (piece.type === P.PAWN && piece.position.x !== 4) relocate(state, piece);
    }
    player.pieces = player.pieces.filter(piece => piece.isAlive);
  }
}

export function returnPair(state: GameState, player: Player) {
  if (!player.awaitingReturn || !player.moonPair) return;
  const pair = player.moonPair.map(id => player.pieces.find(p => p.id === id)!);
  if (pair.some(p => {
    const occupant = state.board.getPiece(homeOf(p)!);
    return occupant && !pair.includes(occupant);
  })) {
    state.notice = '月下 · 原位被占，下回合再归位';
    return;
  }
  pair.forEach(p => relocate(state, p));
  pair.forEach(p => restore(state, p));
  player.awaitingReturn = false;
  const eligible = chengyeCandidates(player);
  player.hero.awakened = eligible.length > 0;
  if (eligible.length === 2) enqueue(state, { kind: 'chengye', color: player.color });
  else player.chengyePieceId = eligible[0]?.id;
  state.notice = eligible.length ? '月下 · 两子归位，成也觉醒' : '月下 · 双车归位，无法发动成也';
}

export function endStage(): TurnState {
  return { phase: 'end', remainingMoves: 0 };
}

export function afterMove(state: GameState, player: Player, move: Move) {
  const { piece, capturedPiece } = move;
  const king = piece.type === P.KING;
  const { color, hero } = player;
  if (king && hero.id === 'zhangliang' && capturedPiece && capturedPiece.type !== P.KING && !player.trophy) {
    player.trophy = capturedPiece.type;
    hero.awakened = true;
    enqueue(state, { kind: 'trophy', color });
  }
  const turn = state.turnState;
  state.turnState = endStage();
  if (turn?.phase === 'extra_move') {
    if (turn.thenAct) state.turnState = undefined;
    return;
  }
  if (state.decisions?.[0]?.kind === 'sacrifice' || !player.pieces.some(p => p.id === piece.id && p.isAlive)) {
    if (turn?.sourceSkillId === 'zhangliang_juesheng') state.turnState = undefined;
    return;
  }
  if (king && hero.id === 'zhangliang') {
    state.turnState = { phase: 'extra_move', sourceSkillId: 'zhangliang_yunchou',
      remainingMoves: 1, bannedPieceTypes: [P.CHARIOT], noCapture: true,
      thenAct: turn?.sourceSkillId === 'zhangliang_juesheng' };
  } else if (king && hero.id === 'xiaohe' && turn?.sourceSkillId !== 'xiaohe_baiye') {
    state.turnState = { phase: 'force_move', sourceSkillId: 'xiaohe_baiye', remainingMoves: 1, requiredPieceId: piece.id };
  } else if (capturedPiece && player.chengyePieceId === piece.id && piece.type !== P.CHARIOT) {
    state.turnState = { phase: 'extra_move', sourceSkillId: 'xiaohe_chengye', noCapture: true,
      remainingMoves: 1, requiredPieceId: piece.id };
  } else if (hero.id === 'xiangyu' && piece.type === P.PAWN && state.board.hasRiverCrossed(move.from, color)) {
    state.turnState = { phase: 'extra_move', sourceSkillId: 'xiangyu_beishui', noCapture: state.heroRulesVersion === 1,
      remainingMoves: 1, requiredPieceId: piece.id };
  }
}

export function activate(state: GameState, player: Player, skillId: string, target: SkillTarget) {
  const skill = player.hero.skills.find(s => s.id === skillId)!;
  const pieces = (target.pieceIds ?? []).map(id => state.players.flatMap(p => p.pieces).find(p => p.id === id)!);
  const choice = state.decisions?.shift();
  if (choice) {
    resolveChoice(state, player, choice, pieces, target.position, target.option === 'original');
    return;
  }
  const [a, b] = pieces;
  state.notice = player.hero.name + ' · ' + skill.name;
  if (skillId !== 'hanxin_dianbing') skill.isUsed = true;
  switch (skillId) {
    case 'hanxin_dianbing':
      state.markers![player.color]--;
      player.deployed = (player.deployed ?? 0) + 1;
      addPiece(state, player, P.PAWN, target.position!);
      break;
    case 'hanxin_yongbing': {
      const position = a.position;
      relocate(state, a, b.position, true);
      relocate(state, b, position, true);
      state.turnState = endStage();
      break;
    }
    case 'liubang_qinzheng': {
      const { path, to } = alignment(state, player)!;
      const enemy = state.players.find(p => p !== player)!;
      const king = kingOf(enemy)!;
      path.forEach(p => relocate(state, p));
      relocate(state, king, to);
      if (!state.board.isInPalace(to, enemy.color)) {
        enemy.kingLocked = true;
        state.notice = '亲征 · 敌将出宫，只能飞将';
      }
      // The king is the source of damage against enemy pieces on the path.
      for (const victim of path) if (victim.color === enemy.color) onCapture(state, victim);
      state.turnState = endStage();
      break;
    }
    case 'xiaohe_yuexia':
      player.moonPair = [a.id, b.id];
      player.awaitingReturn = true;
      state.turnState = endStage();
      break;
    case 'zhangliang_juesheng':
      state.turnState = { phase: 'force_move', requiredPieceId: kingOf(player)!.id,
        remainingMoves: 1, sourceSkillId: skillId };
      break;
    case 'fankuai_wujian':
      relocate(state, a);
      relocate(state, b);
      break;
    case 'fankuai_cijue':
      relocate(state, a, target.position!);
      if (state.players.find(p => p.color === a.color)?.hero.id === 'yuji') {
        enqueue(state, { kind: 'copy', color: a.color, pieceId: a.id });
      }
      break;
  }
}
