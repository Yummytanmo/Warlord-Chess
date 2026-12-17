import { expect, it } from 'vitest';
import { chooseAction } from '@/lib/ai/search';
import { relocate } from '@/lib/pieceEffects';
import { GamePhase, PieceType, PlayerColor } from '@/types/game';
import { startGame } from '../helpers/game';

const red = { x: 4, y: 9 };
const black = { x: 4, y: 0 };

it('照面不自动判负，双方都可飞将，也可以另走一子', () => {
  const { game, state, move } = startGame('hanxin', 'hanxin');
  expect(state.inCheck).toBe(true);
  expect(game.getValidMoves(state.board.getPiece(red)!, state)).toContainEqual(black);
  const next = move({ x: 0, y: 9 }, { x: 0, y: 8 });
  expect(next.gamePhase).toBe(GamePhase.PLAYING);
  expect(next.inCheck).toBe(true);
  expect(game.getValidMoves(next.board.getPiece(black)!, next)).toContainEqual(red);
  const result = move(black, red);
  expect(result.gamePhase).toBe(GamePhase.GAME_OVER);
  expect(result.winner).toBe(PlayerColor.BLACK);
  expect(result.moveHistory.at(-1)?.capturedPiece?.type).toBe(PieceType.KING);
  expect(game.undoLastMove(result)).toEqual(next);
});

it('飞将不能隔子、落到远处空位或远吃普通棋子', () => {
  const { game, state } = startGame('hanxin');
  const pawn = { x: 4, y: 3 };
  const moves = game.getValidMoves(state.board.getPiece(red)!, state);
  for (const to of [black, pawn, { x: 4, y: 5 }]) {
    expect(moves).not.toContainEqual(to);
    expect(game.playMove(state, red, to).success).toBe(false);
  }
});

it('中路无子时，AI 能发现红帅一步飞将取胜', () => {
  const { game, state } = startGame('hanxin', 'hanxin');
  expect(chooseAction(state, 'novice')).toEqual({ type: 'move', from: red, to: black });
  expect(game.playMove(state, red, black)).toMatchObject({ success: true, state: { winner: PlayerColor.RED } });
});

it('更衣不允许斜向或横向飞将', () => {
  const { game, state } = startGame('liubang');
  const king = state.board.getPiece(red)!;
  const target = { x: 4, y: 1 };
  relocate(state, state.board.getPiece(black)!, target);
  for (const from of [{ x: 3, y: 2 }, { x: 2, y: 1 }]) {
    relocate(state, king, from);
    expect(game.playMove(state, from, target).success).toBe(false);
  }
});

it('被亲征锁住只能飞将，不能走空位、吃普通子或在禁吃阶段飞将', () => {
  const { game, state } = startGame('hanxin', 'hanxin');
  const king = state.board.getPiece(red)!;
  state.players[0].kingLocked = true;
  const adjacent = { x: 4, y: 8 };
  expect(game.getValidMoves(king, state)).toEqual([black]);
  expect(game.playMove(state, red, adjacent).success).toBe(false);
  expect(game.playMove(state, red, black)).toMatchObject({ success: true, state: { winner: PlayerColor.RED } });
  const chariot = state.board.getPiece({ x: 0, y: 0 })!;
  relocate(state, chariot, adjacent);
  expect(game.getValidMoves(king, state)).toEqual([]);
  expect(game.playMove(state, red, adjacent).success).toBe(false);
  expect(game.playMove(state, red, black).success).toBe(false);
  relocate(state, chariot);
  state.turnState = { phase: 'extra_move', remainingMoves: 1, noCapture: true };
  expect(game.getValidMoves(king, state)).not.toContainEqual(black);
  expect(game.playMove(state, red, black).success).toBe(false);
});

it('飞将也会触发护主，进攻方复原且不记吃子', () => {
  const { state, move } = startGame('hanxin', 'fankuai');
  relocate(state, state.board.getPiece({ x: 4, y: 3 })!);
  const after = move(red, black);
  expect(after.players[1].hero.awakened).toBe(true);
  expect(after.gamePhase).toBe(GamePhase.PLAYING);
  expect(after.board.getPiece(red)?.color).toBe(PlayerColor.RED);
  expect(after.board.getPiece(black)?.color).toBe(PlayerColor.BLACK);
  expect(after.moveHistory[0].capturedPiece).toBeUndefined();
});
