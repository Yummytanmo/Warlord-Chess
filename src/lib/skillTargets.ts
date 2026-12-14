import { GamePhase, PieceType as P, type GameState, type Player, type Position, type SkillTarget } from '../types/game.js';
import { PieceSetup } from './pieceSetup.js';

const squares = Array.from({ length: 90 }, (_, i) => ({ x: i % 9, y: Math.floor(i / 9) }));

export function kingOf(player: Player) {
  return player.pieces.find(p => p.type === P.KING && p.isAlive);
}

export function alignment(state: GameState, player: Player) {
  const opponent = state.players.find(p => p.color !== player.color)!;
  const from = kingOf(opponent)?.position;
  const own = kingOf(player)?.position;
  if (!from || !own || from.x === own.x) return;
  const to = { x: own.x, y: from.y };
  if (!state.board.isInPalace(to, opponent.color) || !state.board.isPathBlocked(own, to)) return;
  const path = [];
  const step = Math.sign(to.x - from.x);
  for (let x = from.x + step; x !== to.x + step; x += step) {
    const piece = state.board.getPiece({ x, y: to.y });
    if (piece?.color === player.color) return;
    if (piece) path.push(piece);
  }
  return { to, path };
}

// The picker and the server both enumerate the same complete target combinations.
// King safety is checked after applying the selected combination on a draft board.
export function skillTargets(state: GameState, player: Player, id: string): SkillTarget[] {
  const skill = player.hero.skills.find(s => s.id === id);
  if (!skill || skill.isUsed || state.gamePhase !== GamePhase.PLAYING || player.color !== state.currentPlayer) return [];
  if (state.turnState && !(id === 'zhangliang_shilv' && state.turnState.phase === 'extra_move')) return [];
  const { board } = state;
  const own = player.pieces.filter(p => p.isAlive && p.type !== P.KING);
  const fallen = player.pieces.filter(p => !p.isAlive && p.type !== P.KING);
  const empty = (allowed: (pos: Position) => boolean) =>
    squares.filter(pos => !board.getPiece(pos) && allowed(pos)).map(position => ({ position }));

  switch (id) {
    case 'liubang_qinzheng':
      return alignment(state, player) ? [{}] : [];
    case 'hanxin_dianbing':
      return (state.markers?.[player.color] ?? 0) > 0 && (player.deployed ?? 0) < 2
        ? empty(pos => !board.hasRiverCrossed(pos, player.color)) : [];
    case 'hanxin_yongbing':
      return own.filter(p => p.type === P.PAWN).flatMap(pawn =>
        player.pieces.filter(p => p.isAlive && p.type !== P.PAWN &&
          (p.type !== P.KING || board.isInPalace(pawn.position, p.color)))
          .map(p => ({ pieceIds: [pawn.id, p.id] })));
    case 'xiaohe_yuexia':
      return own.filter(p => PieceSetup.getInitialPosition(p.id)).flatMap(p =>
        fallen.filter(q => PieceSetup.getInitialPosition(q.id)).map(q => ({ pieceIds: [p.id, q.id] })));
    case 'zhangliang_juesheng':
      return player.firstCheck === 'ready' && state.inCheck ? [{}] : [];
    case 'zhangliang_shilv':
      return player.trophy ? empty(pos => board.isInPalace(pos, player.color)) : [];
    case 'fankuai_wujian': {
      const enemy = state.players.find(p => p !== player)!.pieces;
      return own.flatMap(p => enemy.filter(q => q.isAlive && q.type === p.type)
        .map(q => ({ pieceIds: [p.id, q.id] })));
    }
    case 'fankuai_cijue':
      return player.hero.awakened ? fallen.flatMap(p =>
        empty(() => true).map(target => ({ ...target, pieceIds: [p.id] }))) : [];
    default: return [];
  }
}

export function sameTarget(a: SkillTarget, b: SkillTarget) {
  return a.position?.x === b.position?.x && a.position?.y === b.position?.y &&
    (a.pieceIds?.length ?? 0) === (b.pieceIds?.length ?? 0) &&
    (a.pieceIds ?? []).every((id, i) => id === b.pieceIds?.[i]);
}

export const targetHints: Record<string, string[]> = {
  hanxin_dianbing: ['在己方半场选择空位'],
  hanxin_yongbing: ['选择己方兵卒', '选择与兵卒换位的棋子'],
  xiaohe_yuexia: ['选择己方在场棋子', '选择要召回的阵亡棋子'],
  zhangliang_shilv: ['选择己方九宫内的空位'],
  fankuai_wujian: ['选择己方棋子', '选择对方同类棋子'],
  fankuai_cijue: ['选择要复活的阵亡棋子', '选择棋盘空位'],
};
