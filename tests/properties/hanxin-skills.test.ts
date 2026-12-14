import { expect, it } from 'vitest';
import { PieceType, PlayerColor } from '@/types/game';
import { startGame } from '../helpers/game';

it('deploys at most two soldiers at home and swaps one with a friendly piece', () => {
  const match = startGame('hanxin');
  const { game, state, skill } = match;
  expect(state.board.getPiecesByColor(PlayerColor.RED)).toHaveLength(11);
  expect(state.markers?.red).toBe(2);
  for (const y of [4, 9]) {
    expect(game.useSkill(state, 'player1', 'hanxin_dianbing', { position: { x: 0, y } }).success).toBe(false);
  }
  state.markers!.red++;
  const position = { x: 0, y: 5 };
  skill('hanxin_dianbing', { position });
  const next = skill('hanxin_dianbing', { position: { x: 1, y: 5 } });
  expect(next.markers?.red).toBe(1);
  expect(game.getAvailableSkills(next, 'player1').map(s => s.id)).not.toContain('hanxin_dianbing');
  const pawn = next.board.getPiece(position)!;
  const rook = next.board.getPiece({ x: 0, y: 9 })!;
  const swapped = skill('hanxin_yongbing', { pieceIds: [pawn.id, rook.id] });
  expect(swapped.board.getPiece(position)?.type).toBe(PieceType.CHARIOT);
  expect(swapped.board.getPiece(rook.position)?.id).toBe(pawn.id);
  expect(swapped.currentPlayer).toBe(PlayerColor.BLACK);
  expect(game.undoLastMove(swapped)).toEqual(next);
  expect(game.restartGame(swapped.players).markers?.red).toBe(2);
});

it('awards markers on captures, then sweeps both ranks once and summons five soldiers', () => {
  const match = startGame('hanxin');
  match.state.markers!.red = 4;
  const before = match.state;
  const state = match.move({ x: 1, y: 7 }, { x: 1, y: 0 });
  expect(state.markers?.red).toBe(0);
  expect(state.board.getAllPieces().filter(p => p.type === PieceType.PAWN)).toHaveLength(5);
  expect(state.board.getAllPieces().every(p => p.position.y !== 3)).toBe(true);
  expect(match.game.undoLastMove(state)).toEqual(before);
});

it('does not give markers for removing summoned pawns', () => {
  const match = startGame('hanxin', 'fankuai');
  const position = { x: 0, y: 5 };
  const pawn = match.skill('hanxin_dianbing', { position }).board.getPiece(position)!;
  match.move({ x: 0, y: 9 }, { x: 0, y: 8 });
  const state = match.skill('fankuai_wujian', { pieceIds: ['black-pawn-11', pawn.id] });
  expect(state.markers?.red).toBe(2);
});

it('only suggests deployments that block facing kings in a Han Xin mirror', () => {
  const { game, state, skill } = startGame('hanxin', 'hanxin');
  expect(state.inCheck).toBe(true);
  const id = 'hanxin_dianbing';
  const targets = game.getSkillTargets(state, id);
  expect(targets).toHaveLength(4);
  expect(targets.every(t => t.position?.x === 4)).toBe(true);
  expect(game.useSkill(state, 'player1', id, { position: { x: 1, y: 5 } }).success).toBe(false);
  expect(state.markers?.red).toBe(2);
  expect(skill(id, targets[0]).inCheck).toBe(false);
});

it('resolves simultaneous 益善 triggers without clearing the other side’s reinforcements', () => {
  const { state, move } = startGame('hanxin', 'hanxin');
  state.markers = { red: 4, black: 4 };
  const blocker = state.players[1].pieces[12];
  blocker.isAlive = true;
  state.board.setPiece({ x: 4, y: 3 }, blocker);
  const next = move({ x: 1, y: 7 }, { x: 1, y: 0 });
  expect(next.markers).toEqual({ red: 0, black: 0 });
  expect(next.board.getAllPieces().filter(p => p.summoned)).toHaveLength(10);
});
