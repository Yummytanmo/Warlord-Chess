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
  return { id, chosen, hint: targetHints[id][chosen.length], options, squares };
}
