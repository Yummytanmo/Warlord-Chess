import { GamePhase, PieceType, type GameState, type Player, type Position } from '../../types/game';
import type { GameManager } from '../gameManager';
import { optionalChoice } from '../skillTargets';
import type { BoardAction } from './settings';

import { skillOptions, value } from './targets';

// Only used to order moves. Reuse one private board per node to spot checks
// (including discovered checks) before pruning. playAction still resolves every skill.
function checkProbe(game: GameManager, state: GameState) {
  const board = state.board.clone();
  const color = game.getCurrentPlayer(state).color;
  const enemy = game.getOpponentPlayer(state);
  const probe = { ...state, board, players: state.players.map(p =>
    p.color === color ? { ...p, pieces: board.getPiecesByColor(color) } : p) as GameState['players'] };
  return (from: Position, to: Position) => {
    const moved = board.getPiece(from)!;
    const victim = board.getPiece(to);
    board.setPiece(from, null);
    board.setPiece(to, moved);
    const check = game.isPlayerInCheck(probe, enemy.color);
    board.setPiece(to, victim);
    board.setPiece(from, moved);
    return check;
  };
}

export function lastPawns(player: Player) {
  if (player.hero.id !== 'yuji') return [];
  const pawns = player.pieces.filter(p => p.isAlive && p.type === PieceType.PAWN);
  // With two left, 忠贞 forces the other pawn off the board after a capture.
  return pawns.length <= 2 ? pawns : [];
}

// The root and checks get every legal move. Only quiet moves compete for width.
export function actions(game: GameManager, state: GameState, width = Infinity): BoardAction[] {
  if (state.gamePhase !== GamePhase.PLAYING) return [];
  const current = game.getCurrentPlayer(state);
  const choice = state.decisions?.[0];
  const phase = state.turnState?.phase;
  const options: { action: BoardAction; priority: number }[] = [];
  if (!choice && phase !== 'end') {
    const limited = Number.isFinite(width) && !state.inCheck && !lastPawns(current).length;
    const givesCheck = limited ? checkProbe(game, state) : undefined;
    const quiet: typeof options = [];
    for (const piece of current.pieces) {
      if (!piece.isAlive) continue;
      const threatened = limited && value[piece.type] >= value.horse && game.isPieceThreatened(state, piece);
      for (const to of game.getValidMoves(piece, state)) {
        const victim = state.board.getPiece(to);
        const action = { type: 'move', from: piece.position, to } as const;
        if (victim) options.push({ action, priority: 100 + value[victim.type] - value[piece.type] / 100 });
        else if (givesCheck?.(piece.position, to)) options.push({ action, priority: 1200 });
        else if (limited && (
          (current.hero.id === 'xiangyu' && piece.type === PieceType.PAWN && state.board.hasRiverCrossed(piece.position, current.color)) ||
          (piece.type === PieceType.KING && ['zhangliang', 'xiaohe'].includes(current.hero.id)) ||
          phase === 'extra_move' && state.turnState?.requiredPieceId
        )) options.push({ action, priority: 36 });
        else quiet.push({ action, priority: 4 - Math.abs(to.x - 4) + (piece.type === PieceType.PAWN ? 1 : 0)
          + (threatened ? value[piece.type] / 100 : 0) });
      }
    }
    if (limited && quiet.length > width) {
      quiet.sort((a, b) => b.priority - a.priority);
      quiet.length = width;
    }
    options.push(...quiet);
  }
  for (const { id } of current.hero.skills) {
    const targets = game.getSkillTargets(state, id);
    for (const target of skillOptions(game, state, id, targets, width)) {
      options.push({ action: { type: 'skill', skillId: id, target }, priority: id === 'liubang_qinzheng' ? 90 : 6 });
    }
  }
  if (choice ? optionalChoice(choice) : phase === 'extra_move' || phase === 'end') {
    options.push({ action: { type: 'skip' }, priority: phase === 'end' ? 10 : 0 });
  }
  return options.sort((a, b) => b.priority - a.priority).map(o => o.action);
}
