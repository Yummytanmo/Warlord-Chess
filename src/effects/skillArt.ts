import type { GameState, Player, Position } from '@/types/game';
import { homeOf, kingOf, sameSquare } from '@/lib/skillTargets';
import { skillCue } from './skillCue';

interface Strike {
  at: Position;
  from?: Position;
}

function strikes(id: string, owner: Player, before: GameState, after: GameState): Strike[] {
  const choice = before.decisions?.[0];
  if (id === 'yuji_huahun') {
    const at = choice?.kind === 'bloom' ? choice.flower.position : after.flowers?.at(-1)?.position;
    return at ? [{ at }] : [];
  }
  if (id === 'zhangliang_juesheng') return [{ at: kingOf(owner)!.position }];
  if (id === 'xiaohe_yuexia') {
    return owner.pieces.flatMap(p => {
      const at = p.isAlive ? p.position : homeOf(p);
      return at && owner.moonPair?.includes(p.id) ? [{ at }] : [];
    });
  }
  if (id === 'hanxin_dianbing' && !choice && after.decisions?.some(d => d.kind === 'deploy')) {
    return [3, 6].map(y => ({ from: { x: 0, y }, at: { x: 8, y } }));
  }
  const move = after.moveHistory.at(-1);
  if (move && after.moveHistory.length === before.moveHistory.length + 1) {
    // Intercepted captures belong to the defender, not the attacking piece.
    if (id === 'fankuai_huzhu' || id === 'yuji_wenbie') return [{ at: move.to }];
    return [{ from: move.from, at: move.to }];
  }
  const previous = new Map(before.board.getAllPieces().map(p => [p.id, p.position]));
  const changed: Strike[] = [];
  for (const p of after.board.getAllPieces()) {
    const from = previous.get(p.id);
    if (!from || !sameSquare(from, p.position)) changed.push({ at: p.position, from });
    previous.delete(p.id);
  }
  if (changed.length) return changed;
  return Array.from(previous.values(), at => ({ at }));
}

// Keep the skill's landing visible even when both sides of the river are occupied.
function titleRank(game: GameState, targets: Strike[]) {
  const columns = [2, 3, 4, 5, 6];
  function occupied(y: number) {
    if (targets.some(({ at }) => at.y === y && columns.includes(at.x))) return Infinity;
    return columns.filter(x => game.board.getPiece({ x, y }) ||
      game.flowers?.some(f => sameSquare(f.position, { x, y }))).length;
  }
  const upper = occupied(4), lower = occupied(5);
  if (upper === lower) return 4.5;
  return upper < lower ? 4 : 5;
}

export function skillArt(before: GameState, after: GameState) {
  const cue = skillCue(before, after);
  if (!cue) return;
  const { id, owner } = cue;
  const skill = owner.hero.skills.find(s => s.id === id);
  if (!skill) return;
  const targets = strikes(id, owner, before, after);
  return {
    id, hero: owner.hero, name: skill.name, color: owner.color,
    announce: !cue.followUp, strikes: targets,
    rank: titleRank(after, targets),
  };
}
