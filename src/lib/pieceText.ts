import { PieceType, PlayerColor } from '../types/game.js';

const names: Record<PieceType, string> = {
  [PieceType.KING]: '帅将',
  [PieceType.ADVISOR]: '仕士',
  [PieceType.ELEPHANT]: '相象',
  [PieceType.HORSE]: '马',
  [PieceType.CHARIOT]: '车',
  [PieceType.CANNON]: '炮',
  [PieceType.PAWN]: '兵卒',
};

export function pieceText(type: PieceType, color: PlayerColor) {
  const name = names[type];
  return color === PlayerColor.RED ? name[0] : name.at(-1)!;
}
