import { relocate } from '@/lib/pieceEffects';
import { expect, it } from 'vitest';
import { startGame } from '../helpers/game';

it('tracks 舞剑 separately per player and resets it on restart', () => {
  const { game, state, move, skill } = startGame('fankuai', 'fankuai');
  const id = 'fankuai_wujian';
  const target = { pieceIds: ['red-pawn-11', 'black-pawn-11'] };
  for (const pieceIds of [[], ['red-king-4', 'black-king-4'], ['red-pawn-11', 'black-horse-1']]) {
    expect(game.useSkill(state, 'player1', id, { pieceIds }).success).toBe(false);
  }
  const after = skill(id, target);
  expect(after.board.getAllPieces()).toHaveLength(30);
  expect(game.useSkill(after, 'player1', id, { pieceIds: ['red-pawn-12', 'black-pawn-12'] }).success).toBe(false);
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

it('舞剑 can expose facing kings at the end of the turn', () => {
  const { move, skill } = startGame('fankuai');
  const ended = move({ x: 0, y: 6 }, { x: 0, y: 5 });
  expect(ended.turnState?.phase).toBe('end');
  const next = skill('fankuai_wujian', { pieceIds: ['red-pawn-13', 'black-pawn-13'] });
  expect(next.currentPlayer).toBe('black');
  expect(next.board.getAllPieces()).toHaveLength(30);
});

it('首步前不能同时移除双方中兵，其他兵仍可选，重开后恢复限制', () => {
  const { game, state } = startGame('fankuai', 'fankuai');
  const id = 'fankuai_wujian';
  const target = { pieceIds: ['red-pawn-13', 'black-pawn-13'] };
  expect(game.getSkillTargets(state, id)).not.toContainEqual(target);
  expect(game.useSkill({ ...state, actionCount: 2 }, 'player1', id, target).success).toBe(false);
  expect(game.getSkillTargets(state, id)).toContainEqual({ pieceIds: ['red-pawn-13', 'black-pawn-11'] });
  expect(game.getSkillTargets(state, id)).toContainEqual({ pieceIds: ['red-pawn-12', 'black-pawn-13'] });
  expect(game.useSkill(game.restartGame(state.players), 'player1', id, target).success).toBe(false);
});

it('红方先跳马后，黑方樊哙可以立即舞剑清中兵再飞将取胜', () => {
  const { game, skill, move } = startGame('liubang', 'fankuai');
  const opening = move({ x: 1, y: 9 }, { x: 2, y: 7 });
  const target = { pieceIds: ['black-pawn-13', 'red-pawn-13'] };
  expect(game.getSkillTargets(opening, 'fankuai_wujian')).toContainEqual(target);
  skill('fankuai_wujian', target);
  expect(move({ x: 4, y: 0 }, { x: 4, y: 9 }).winner).toBe('black');
});
