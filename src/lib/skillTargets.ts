import {
  GamePhase, PieceType as P, type Decision, type GameState, type Piece, type Player, type Position, type SkillTarget,
} from '../types/game.js';
import { PieceSetup } from './pieceSetup.js';
import { ChessMoveValidator } from './moveValidator.js';

const squares = Array.from({ length: 90 }, (_, i) => ({ x: i % 9, y: Math.floor(i / 9) }));
const validator = new ChessMoveValidator();
export const homeOf = (piece: Piece) => PieceSetup.getInitialPosition(piece.id) ?? piece.origin;
export const sameSquare = (a: Position, b: Position) => a.x === b.x && a.y === b.y;

export function kingOf(player: Player) {
  return player.pieces.find(p => p.type === P.KING && p.isAlive);
}

export const defaultWenbieCost = 2;
export function livePawns(player: Player) {
  return player.pieces.filter(p => p.isAlive && p.type === P.PAWN);
}

export function alignment(state: GameState, player: Player) {
  const opponent = state.players.find(p => p.color !== player.color)!;
  const from = kingOf(opponent)?.position;
  const own = kingOf(player)?.position;
  if (!from || !own || from.x === own.x || from.y === own.y) return;
  const to = { x: own.x, y: from.y };
  if (!state.board.isPathBlocked(own, to)) return;
  const path = [];
  const step = Math.sign(to.x - from.x);
  for (let x = from.x + step; x !== to.x + step; x += step) {
    const piece = state.board.getPiece({ x, y: to.y });
    if (piece) path.push(piece);
  }
  return { to, path };
}

export const decisionSkills = {
  discard: 'yuji_zhongzhen', copy: 'yuji_zhongzhen', sacrifice: 'yuji_wenbie',
  plant: 'yuji_huahun', bloom: 'yuji_huahun', deploy: 'hanxin_dianbing', trophy: 'zhangliang_shilv',
  chengye: 'xiaohe_chengye',
};

export function chengyeCandidates(player: Player) {
  return player.pieces.filter(p => p.isAlive && p.type !== P.CHARIOT && player.moonPair?.includes(p.id));
}

export function optionalChoice(choice: Decision) {
  return choice.kind === 'plant' || choice.kind === 'bloom' || choice.kind === 'trophy';
}

function decisionTargets(state: GameState, player: Player, choice: Decision): SkillTarget[] {
  const { board } = state;
  switch (choice.kind) {
    case 'chengye':
      return chengyeCandidates(player).map(p => ({ pieceIds: [p.id] }));
    case 'sacrifice': {
      const pawns = livePawns(player);
      if (state.wenbieCost === 1) return pawns.map(p => ({ pieceIds: [p.id] }));
      // Both click orders are valid, but the pair is submitted in one action.
      return pawns.flatMap(a => pawns.filter(b => a !== b).map(b => ({ pieceIds: [a.id, b.id] })));
    }
    case 'discard':
      return player.pieces.filter(p => p.isAlive && p.type === choice.type)
        .map(piece => ({ pieceIds: [piece.id] }));
    case 'deploy':
      return squares.filter(p => (p.y === 3 || p.y === 6) && !board.getPiece(p)).map(position => ({ position }));
    case 'trophy':
      return squares.filter(p => board.isInPalace(p, player.color) && !board.getPiece(p)).map(position => ({ position }));
    case 'plant': {
      const homes: Position[] = [];
      for (const piece of player.pieces) {
        if (piece.type !== choice.flower.type) continue;
        const home = homeOf(piece);
        if (!home || board.getPiece(home) || state.flowers?.some(f => sameSquare(f.position, home))) continue;
        if (!homes.some(p => sameSquare(p, home))) homes.push(home);
      }
      return homes.map(position => ({ position }));
    }
    case 'bloom': {
      const { position, type } = choice.flower;
      if (board.getPiece(position)) return [];
      if (!state.flowers?.some(f => sameSquare(f.position, position))) return [];
      return type === P.PAWN ? [{ option: 'pawn' }] : [{ option: 'pawn' }, { option: 'original' }];
    }
    case 'copy': {
      const piece = player.pieces.find(p => p.id === choice.pieceId && p.isAlive);
      if (!piece) return [];
      // Distance one means one legal non-capturing move by this particular piece.
      return validator.getValidMoves(piece, state).filter(pos => !board.getPiece(pos)).map(position => ({ position }));
    }
  }
}

// The UI, replay and server all validate against the same choices.
export function skillTargets(state: GameState, player: Player, id: string): SkillTarget[] {
  const skill = player.hero.skills.find(s => s.id === id);
  if (!skill || skill.isUsed || state.gamePhase !== GamePhase.PLAYING || player.color !== state.currentPlayer) return [];
  const choice = state.decisions?.[0];
  if (choice) return decisionSkills[choice.kind] === id ? decisionTargets(state, player, choice) : [];
  const end = state.turnState?.phase === 'end';
  if (state.turnState && !end) return [];
  const { board } = state;
  const live = player.pieces.filter(p => p.isAlive);
  const fallen = player.pieces.filter(p => !p.isAlive && p.type !== P.KING);
  switch (id) {
    case 'liubang_qinzheng':
      return !end && alignment(state, player) ? [{}] : [];
    case 'hanxin_dianbing':
      return !end && (state.markers?.[player.color] ?? 0) > 0 && (player.deployed ?? 0) < 2
        ? squares.filter(pos => !board.getPiece(pos) && !board.hasRiverCrossed(pos, player.color)).map(position => ({ position })) : [];
    case 'hanxin_yongbing':
      return end ? live.filter(p => p.type === P.PAWN).flatMap(pawn =>
        live.filter(p => p !== pawn && !(player.kingLocked && p.type === P.KING))
          .map(p => ({ pieceIds: [pawn.id, p.id] }))) : [];
    case 'xiaohe_yuexia':
      return end ? [] : live.filter(p => homeOf(p) && !(p.type === P.KING && player.kingLocked)).flatMap(p =>
        fallen.filter(q => homeOf(q)).map(q => ({ pieceIds: [p.id, q.id] })));
    case 'zhangliang_juesheng': {
      const king = kingOf(player);
      return !end && king && validator.getValidMoves(king, state).length ? [{}] : [];
    }
    case 'fankuai_wujian': {
      const enemy = state.players.find(p => p !== player)!.pieces;
      const legacy = state.heroRulesVersion === 1;
      return live.filter(p => p.type !== P.KING && (legacy || p.type !== P.PAWN)).flatMap(p =>
        enemy.filter(q => q.isAlive && q.type === p.type &&
          !(legacy && !state.moveHistory.length && p.type === P.PAWN && p.position.x === 4 && q.position.x === 4))
        .map(q => ({ pieceIds: [p.id, q.id] })));
    }
    case 'fankuai_cijue':
      return player.hero.awakened ? state.players.flatMap(side => side.pieces.filter(p => !p.isAlive && p.type !== P.KING)
        .flatMap(p => squares.filter(pos => !board.getPiece(pos)).map(position => ({ position, pieceIds: [p.id] })))) : [];
    default: return [];
  }
}

export function sameTarget(a: SkillTarget, b: SkillTarget) {
  return a.option === b.option && a.position?.x === b.position?.x && a.position?.y === b.position?.y &&
    (a.pieceIds?.length ?? 0) === (b.pieceIds?.length ?? 0) &&
    (a.pieceIds ?? []).every((id, i) => id === b.pieceIds?.[i]);
}

export const targetHints: Record<string, string[]> = {
  hanxin_dianbing: ['在己方半场选择空位'],
  hanxin_yongbing: ['选择己方兵卒', '选择与兵卒换位的棋子'],
  xiaohe_yuexia: ['选择己方在场棋子', '选择要召回的阵亡棋子'],
  xiaohe_chengye: ['成也 · 从归位两子中选定一子'],
  zhangliang_shilv: ['选择己方九宫内的空位'],
  fankuai_wujian: ['选择己方棋子（将帅、兵卒除外）', '选择对方同类棋子'],
  fankuai_cijue: ['选择要复活的阵亡棋子', '选择棋盘空位'],
  yuji_wenbie: ['刎别 · 选择第一枚兵抵命', '刎别 · 选择第二枚兵抵命'],
  yuji_huahun: ['花魂 · 选同名棋子原位种花'],
  yuji_zhongzhen: ['忠贞 · 选择同名子'],
};
