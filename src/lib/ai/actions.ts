import { GamePhase, PieceType, type GameState } from '../../types/game';
import type { GameManager } from '../gameManager';
import { optionalChoice } from '../skillTargets';
import type { BoardAction } from './settings';

export const value: Record<PieceType, number> = {
  king: 10000, chariot: 900, cannon: 450, horse: 410, elephant: 200, advisor: 200, pawn: 100,
};

// The root always gets every legal action. Limit each skill separately deeper in the tree
// so that multi-target skills never crowd out a move, another skill, or a legal skip.
export function actions(game: GameManager, state: GameState, width = Infinity): BoardAction[] {
  if (state.gamePhase !== GamePhase.PLAYING) return [];
  const current = game.getCurrentPlayer(state);
  const choice = state.decisions?.[0];
  const phase = state.turnState?.phase;
  const options: { action: BoardAction; priority: number }[] = [];
  if (!choice && phase !== 'end') {
    for (const piece of current.pieces) {
      for (const to of game.getValidMoves(piece, state)) {
        const victim = state.board.getPiece(to);
        const priority = victim ? 100 + value[victim.type] - value[piece.type] / 100
          : 4 - Math.abs(to.x - 4) + (piece.type === PieceType.PAWN ? 1 : 0);
        options.push({ action: { type: 'move', from: piece.position, to }, priority });
      }
    }
    if (!state.inCheck && options.length > width) {
      options.sort((a, b) => b.priority - a.priority);
      options.length = width;
    }
  }
  for (const { id } of current.hero.skills) {
    const targets = game.getSkillTargets(state, id);
    const limit = Number.isFinite(width) && !choice ? Math.min(width, 3) : width;
    if (targets.length > limit) {
      // Prefer central deployment squares. Spread the sample across pieces for revivals.
      if (id === 'hanxin_dianbing') {
        targets.sort((a, b) => Math.abs(a.position!.x - 4) - Math.abs(b.position!.x - 4));
      }
      const stride = id === 'fankuai_cijue' ? targets.length / limit : 1;
      for (let i = 0; i < limit; i++) targets[i] = targets[Math.floor(i * stride)];
      targets.length = limit;
    }
    for (const target of targets) {
      options.push({ action: { type: 'skill', skillId: id, target }, priority: id === 'liubang_qinzheng' ? 90 : 6 });
    }
  }
  if (choice ? optionalChoice(choice) : phase === 'extra_move' || phase === 'end') {
    options.push({ action: { type: 'skip' }, priority: 0 });
  }
  return options.sort((a, b) => b.priority - a.priority).map(o => o.action);
}
