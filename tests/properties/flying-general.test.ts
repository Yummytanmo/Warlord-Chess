import { expect, it } from 'vitest';
import { chooseAction } from '@/lib/ai/search';
import { relocate } from '@/lib/pieceEffects';
import { GamePhase, PieceType, PlayerColor } from '@/types/game';
import { startGame } from '../helpers/game';

const red = { x: 4, y: 9 };
const black = { x: 4, y: 0 };

// 旧版双韩信开局存档没有中兵，仍须执行首手限制。
function openMirror() {
  const match = startGame('hanxin', 'hanxin');
  for (const y of [3, 6]) relocate(match.state, match.state.board.getPiece({ x: 4, y })!);
  match.state.inCheck = true;
  return match;
}

it('双韩信红方首手不能吃将，若仍照面，黑方可飞将', () => {
  const { game, state, move } = openMirror();
  expect(game.isPlayerInCheck(state, PlayerColor.BLACK)).toBe(false);
  expect(game.getValidMoves(state.board.getPiece(red)!, state)).not.toContainEqual(black);
  expect(game.playMove(state, red, black).success).toBe(false);
  const next = move({ x: 0, y: 9 }, { x: 0, y: 8 });
  expect(next.gamePhase).toBe(GamePhase.PLAYING);
  expect(next.inCheck).toBe(true);
  expect(game.getValidMoves(next.board.getPiece(black)!, next)).toContainEqual(red);
  expect(game.playMove(game.undoLastMove(next)!, red, black).success).toBe(false);
  const result = move(black, red);
  expect(result.gamePhase).toBe(GamePhase.GAME_OVER);
  expect(result.winner).toBe(PlayerColor.BLACK);
  expect(result.moveHistory.at(-1)?.capturedPiece?.type).toBe(PieceType.KING);
  expect(game.undoLastMove(result)).toEqual(next);
});

it('点兵不算走棋，双韩信红方首手仍可吃普通棋子', () => {
  const { game, skill, move } = openMirror();
  for (const x of [0, 2]) {
    const next = skill('hanxin_dianbing', { position: { x, y: 5 } });
    expect(game.playMove(next, red, black).success).toBe(false);
  }
  const capture = move({ x: 1, y: 7 }, { x: 1, y: 0 });
  expect(capture.moveHistory[0].capturedPiece?.type).toBe(PieceType.HORSE);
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

it('双韩信 AI 首手不吃将，红方下次行棋可正常飞将，重开后恢复限制', () => {
  const { game, state, move } = openMirror();
  const capture = { type: 'move', from: red, to: black } as const;
  expect(chooseAction(state, 'novice')).not.toEqual(capture);
  move({ x: 0, y: 9 }, { x: 0, y: 8 });
  const next = move({ x: 0, y: 0 }, { x: 0, y: 1 });
  expect(chooseAction(next, 'novice')).toEqual(capture);
  expect(game.playAction(next, capture)).toMatchObject({ success: true, state: { winner: PlayerColor.RED } });
  expect(game.playAction(game.restartGame(next.players), capture).success).toBe(false);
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
  const { game, state } = startGame('hanxin', 'liubang');
  for (const y of [3, 6]) relocate(state, state.board.getPiece({ x: 4, y })!);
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
  for (const y of [3, 6]) relocate(state, state.board.getPiece({ x: 4, y })!);
  const after = move(red, black);
  expect(after.players[1].hero.awakened).toBe(true);
  expect(after.gamePhase).toBe(GamePhase.PLAYING);
  expect(after.board.getPiece(red)?.color).toBe(PlayerColor.RED);
  expect(after.board.getPiece(black)?.color).toBe(PlayerColor.BLACK);
  expect(after.moveHistory[0].capturedPiece).toBeUndefined();
});
