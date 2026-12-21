import { ChessMoveValidator } from '@/lib/moveValidator';
import { GamePhase, PieceType, type GameState, type Player } from '@/types/game';

const standard = new ChessMoveValidator();

interface SkillCue {
  id: string;
  owner: Player;
  take?: 0 | 1;
  followUp?: boolean;
}

// Resolve both the sound and the artwork from one confirmed action. In an online
// mirror match the skill ID alone cannot identify the player who triggered it.
export function skillCue(before: GameState, after: GameState): SkillCue | undefined {
  if (after.mode === 'classic' || before.gamePhase !== GamePhase.PLAYING || after.gamePhase === GamePhase.HERO_SELECTION ||
      before.roundId !== after.roundId || after.actionCount !== (before.actionCount ?? 0) + 1) return;

  for (const owner of after.players) {
    const previous = before.players.find(p => p.color === owner.color)!;
    const used = owner.hero.skills.find(s => s.isUsed && !previous.hero.skills.some(old => old.id === s.id && old.isUsed));
    if (used) return { id: used.id, owner };
  }
  const owner = after.players.find(p => p.color === before.currentPlayer)!;
  const previous = before.players.find(p => p.color === before.currentPlayer)!;
  const choice = before.decisions?.[0];
  const added = owner.pieces.length > previous.pieces.length;
  if (choice?.kind === 'plant' && (after.flowers?.length ?? 0) > (before.flowers?.length ?? 0)) {
    return { id: 'yuji_huahun', owner, take: 0 };
  }
  if (choice?.kind === 'bloom' && added) return { id: 'yuji_huahun', owner, take: 1 };
  if (choice?.kind === 'discard') return { id: 'yuji_zhongzhen', owner, take: 0 };
  if (choice?.kind === 'copy' && added) return { id: 'yuji_zhongzhen', owner, take: 1 };

  const wave = after.decisions?.find(d => d.kind === 'deploy');
  if (wave && !before.decisions?.some(d => d.kind === 'deploy')) {
    return { id: 'hanxin_dianbing', owner: after.players.find(p => p.color === wave.color)!, take: 1 };
  }
  if (owner.hero.id === 'hanxin' && !choice && added) {
    return { id: 'hanxin_dianbing', owner, take: 0, followUp: !!previous.deployed };
  }

  const move = after.moveHistory.at(-1);
  if (move && after.moveHistory.length === before.moveHistory.length + 1) {
    // A forced sacrifice can end the game without a pending selection.
    const target = before.board.getPiece(move.to);
    if (target?.type === PieceType.KING && !move.capturedPiece) {
      const defender = after.players.find(p => p.color === target.color)!;
      if (defender.hero.id === 'yuji') return { id: 'yuji_wenbie', owner: defender };
    }
    const extra = after.turnState?.sourceSkillId;
    if (extra && extra !== before.turnState?.sourceSkillId) return { id: extra, owner };
    // Passive skills only trigger when the move needs their exception.
    if (!standard.validateMove(move, before).isValid) {
      if (owner.hero.id === 'xiangyu') {
        return { id: move.piece.type === PieceType.HORSE ? 'xiangyu_bawang' : 'xiangyu_beishui', owner };
      }
      if (owner.hero.id === 'liubang') {
        return { id: move.piece.type === PieceType.KING ? 'liubang_genyi' : 'liubang_hongmen', owner };
      }
    }
  }
  const general = after.players.find(p => (after.markers?.[p.color] ?? 0) > (before.markers?.[p.color] ?? 0));
  if (general) return { id: 'hanxin_yishan', owner: general };

  // Multi-step effects still mark each landing, without repeating the title or voice.
  if (choice?.kind === 'sacrifice') return { id: 'yuji_wenbie', owner, followUp: true };
  if (choice?.kind === 'deploy') return { id: 'hanxin_dianbing', owner, followUp: true };
  const returning = after.players.find(p => !p.awaitingReturn &&
    before.players.find(old => old.color === p.color)?.awaitingReturn);
  if (returning) return { id: 'xiaohe_yuexia', owner: returning, followUp: true };
  return undefined;
}
