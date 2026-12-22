import { PlayerColor, type Move } from '@/types/game';
import { pieceText } from './constants';

export function formatMove({ piece, from, to }: Move) {
  const red = piece.color === PlayerColor.RED;
  const number = (n: number) => red ? '一二三四五六七八九'[n - 1] : String(n);
  const file = (x: number) => number(red ? 9 - x : x + 1);
  const name = pieceText(piece.type, piece.color) + file(from.x);
  if (from.y === to.y) return name + '平' + file(to.x);
  const direction = (from.y > to.y) === red ? '进' : '退';
  return name + direction + (from.x === to.x ? number(Math.abs(from.y - to.y)) : file(to.x));
}
