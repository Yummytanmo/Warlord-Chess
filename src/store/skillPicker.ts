import type { GameState, Piece, Position, SkillTarget } from '@/types/game';
import type { GameManager } from '@/lib/gameManager';
import { targetHints } from '@/lib/skillTargets';

export interface Picker {
  id: string;
  hint: string;
  chosen: string[];
  options: Piece[];
  squares: Position[];
}

export function skillPicker(game: GameManager, state: GameState, id: string, chosen: string[] = []): Picker | SkillTarget | null {
  const choices = game.getSkillTargets(state, id).filter(target =>
    chosen.every((piece, i) => target.pieceIds?.[i] === piece));
  if (!choices.length) return null;
  const nextIds = new Set(choices.map(t => t.pieceIds?.[chosen.length]));
  const options = state.players.flatMap(p => p.pieces).filter(p => nextIds.has(p.id));
  const squares = options.length ? [] : choices.flatMap(t => t.position ?? []);
  if (!options.length && !squares.length) return choices[0];
  const middle = chosen.length === 1 && id === 'fankuai_wujian' && !state.moveHistory.length &&
    chosen[0] === state.board.getPiece({ x: 4, y: 6 })?.id;
  const hint = middle ? '选择对方兵卒，全局首步前不能同时移除双方中兵' : targetHints[id][chosen.length];
  return { id, chosen, hint, options, squares };
}
