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

it('护主 returns the checking cannon, awakens 赐爵, and revives a fallen ally once', () => {
  const { game, state, skill, move } = startGame('fankuai', 'hanxin');
  const id = 'fankuai_cijue';
  const target = { pieceIds: ['red-horse-1'], position: { x: 3, y: 5 } };
  expect(game.useSkill(state, 'player1', id, target).success).toBe(false);
  skill('fankuai_wujian', { pieceIds: ['red-horse-1', 'black-horse-1'] });
  move({ x: 0, y: 6 }, { x: 0, y: 5 });
  const next = move({ x: 1, y: 2 }, { x: 4, y: 2 });
  expect(next.inCheck).toBe(false);
  expect(next.board.getPiece({ x: 1, y: 2 })?.id).toBe('black-cannon-9');
  expect(next.players[0].hero.awakened).toBe(true);
  const after = skill(id, target);
  expect(after.board.getPiece(target.position)?.id).toBe('red-horse-1');
  expect(game.getAvailableSkills(after, 'player1')).toHaveLength(0);
});

it('rejects exposing the kings with 舞剑 and preserves its charge', () => {
  const { state, game } = startGame('fankuai');
  const id = 'fankuai_wujian';
  const pieceIds = ['red-pawn-13', 'black-pawn-13'];
  expect(game.getSkillTargets(state, id).some(t => t.pieceIds?.join() === pieceIds.join())).toBe(false);
  expect(game.useSkill(state, 'player1', id, { pieceIds }).success).toBe(false);
  expect(state.players[0].hero.skills[0].isUsed).toBe(false);
  expect(state.board.getAllPieces()).toHaveLength(32);
});
