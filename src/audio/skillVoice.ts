import { ChessMoveValidator } from '@/lib/moveValidator';
import { GamePhase, PieceType, type GameState } from '@/types/game';
import type { Take } from './voiceLines';

const standard = new ChessMoveValidator();
type Line = [key: string, take?: Take];

// Only one line per confirmed action. A rescue takes precedence over the attacking move.
export function skillVoice(before: GameState, after: GameState): Line | undefined {
  if (before.gamePhase !== GamePhase.PLAYING || after.gamePhase === GamePhase.HERO_SELECTION ||
      before.roundId !== after.roundId || after.actionCount !== (before.actionCount ?? 0) + 1) return;

  for (const player of after.players) {
    const previous = before.players.find(p => p.color === player.color)!;
    const used = player.hero.skills.find(s => s.isUsed && !previous.hero.skills.some(old => old.id === s.id && old.isUsed));
    if (used) return [used.id];
  }
  if (after.decisions?.some(d => d.kind === 'sacrifice') && !before.decisions?.some(d => d.kind === 'sacrifice')) {
    return ['yuji_wenbie'];
  }

  const actor = after.players.find(p => p.color === before.currentPlayer)!;
  const previous = before.players.find(p => p.color === before.currentPlayer)!;
  const choice = before.decisions?.[0];
  const added = actor.pieces.length > previous.pieces.length;
  if (choice?.kind === 'plant' && (after.flowers?.length ?? 0) > (before.flowers?.length ?? 0)) return ['yuji_huahun', 0];
  if (choice?.kind === 'bloom' && added) return ['yuji_huahun', 1];
  if (choice?.kind === 'discard') return ['yuji_zhongzhen', 0];
  if (choice?.kind === 'copy' && added) return ['yuji_zhongzhen', 1];

  // One command covers the entire wave.
  if (after.decisions?.some(d => d.kind === 'deploy') && !before.decisions?.some(d => d.kind === 'deploy')) {
    return ['hanxin_dianbing', 1];
  }
  if (actor.hero.id === 'hanxin' && !choice && added && !previous.deployed) return ['hanxin_dianbing', 0];

  const move = after.moveHistory.at(-1);
  if (move && after.moveHistory.length === before.moveHistory.length + 1) {
    const extra = after.turnState?.sourceSkillId;
    if (extra && extra !== before.turnState?.sourceSkillId) return [extra];
    // A passive movement rule only speaks when the move actually needs that exception.
    if (!standard.validateMove(move, before).isValid) {
      if (actor.hero.id === 'xiangyu') return [move.piece.type === PieceType.HORSE ? 'xiangyu_bawang' : 'xiangyu_beishui'];
      if (actor.hero.id === 'liubang') return [move.piece.type === PieceType.KING ? 'liubang_genyi' : 'liubang_hongmen'];
    }
  }
  if (after.players.some(p => (after.markers?.[p.color] ?? 0) > (before.markers?.[p.color] ?? 0))) return ['hanxin_yishan'];
  return undefined;
}
