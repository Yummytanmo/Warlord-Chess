import { relocate } from '@/lib/pieceEffects';
import { expect, it } from 'vitest';
import { startGame } from '../helpers/game';

it('tracks 舞剑 separately per player and resets it on restart', () => {
  const { game, state, move, skill } = startGame('fankuai', 'fankuai');
  const id = 'fankuai_wujian';
  const target = { pieceIds: ['red-horse-1', 'black-horse-7'] };
  for (const pieceIds of [[], ['red-king-4', 'black-king-4'], ['red-cannon-9', 'black-horse-1'], ['red-pawn-11', 'black-pawn-11']]) {
    expect(game.useSkill(state, 'player1', id, { pieceIds }).success).toBe(false);
  }
  const after = skill(id, target);
  expect(after.board.getAllPieces()).toHaveLength(30);
  expect(game.useSkill(after, 'player1', id, { pieceIds: ['red-horse-7', 'black-horse-1'] }).success).toBe(false);
  const black = move({ x: 2, y: 6 }, { x: 2, y: 5 });
  expect(game.getAvailableSkills(black, 'player2').map(s => s.id)).toContain(id);
  expect(game.useSkill(game.restartGame(black.players), 'player1', id, target).success).toBe(true);
});

it('护主 only triggers on an actual attack on the king and unlocks 赐爵 for either side', () => {
  const { game, state, move, skill } = startGame('hanxin', 'fankuai');
  relocate(state, state.board.getPiece({ x: 4, y: 6 })!);
  const cannon = state.players[0].pieces[9];
  state.board.setPiece(cannon.position, null);
  state.board.setPiece({ x: 4, y: 7 }, cannon);
  const removed = state.players[0].pieces[1];
  state.board.setPiece(removed.position, null);
  removed.isAlive = false;
  expect(game.isPlayerInCheck(state, state.players[1].color)).toBe(true);
  expect(state.players[1].hero.awakened).toBe(false);
  const guarded = move(cannon.position, { x: 4, y: 0 });
  expect(guarded.board.getPiece({ x: 1, y: 7 })?.id).toBe(cannon.id);
  expect(guarded.board.getPiece({ x: 4, y: 0 })?.id).toBe('black-king-4');
  expect(guarded.moveHistory[0].capturedPiece).toBeUndefined();
  expect(guarded.players[1].hero.awakened).toBe(true);
  const position = { x: 3, y: 5 };
  const revived = skill('fankuai_cijue', { pieceIds: [removed.id], position });
  expect(revived.board.getPiece(position)).toMatchObject({ id: removed.id, color: 'red' });
  expect(game.getSkillTargets(revived, 'fankuai_cijue')).toHaveLength(0);
});

it('舞剑可在结束阶段移除同名子，不能移除任何兵卒或将帅', () => {
  const { game, state, move, skill } = startGame('fankuai', 'liubang');
  const id = 'fankuai_wujian';
  const ended = move({ x: 0, y: 6 }, { x: 0, y: 5 });
  expect(ended.turnState?.phase).toBe('end');
  for (const current of [state, ended]) {
    const targets = game.getSkillTargets(current, id);
    expect(targets).toHaveLength(20);
    for (const { pieceIds } of targets) {
      expect(pieceIds!.some(piece => /pawn|king/.test(piece))).toBe(false);
    }
    for (const own of [11, 13, 15]) for (const enemy of [11, 13, 15]) {
      const pieceIds = ['red-pawn-' + own, 'black-pawn-' + enemy];
      expect(game.useSkill(current, 'player1', id, { pieceIds }).success).toBe(false);
    }
  }
  const next = skill(id, { pieceIds: ['red-cannon-9', 'black-cannon-10'] });
  expect(next.currentPlayer).toBe('black');
  expect(next.board.getAllPieces()).toHaveLength(30);
});

it('黑方樊哙不能在红方跳马后用舞剑移除中兵再飞将', () => {
  const { game, move } = startGame('liubang', 'fankuai');
  const opening = move({ x: 1, y: 9 }, { x: 2, y: 7 });
  const target = { pieceIds: ['black-pawn-13', 'red-pawn-13'] };
  expect(game.useSkill(opening, 'player2', 'fankuai_wujian', target).success).toBe(false);
  expect(game.playMove(opening, { x: 4, y: 0 }, { x: 4, y: 9 }).success).toBe(false);
});
