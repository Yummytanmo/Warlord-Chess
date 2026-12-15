import { expect, it } from 'vitest';
import { GamePhase, PieceType as P, PlayerColor as C } from '@/types/game';
import { restoreGame } from '@/lib/multiplayer/snapshot';
import { relocate } from '@/lib/pieceEffects';
import { startGame } from '../helpers/game';

function loseHorse() {
  const match = startGame('liubang', 'yuji');
  const { state, move } = match;
  relocate(state, state.players[1].pieces[1], { x: 2, y: 2 });
  relocate(state, state.players[0].pieces[0], { x: 2, y: 4 });
  relocate(state, state.players[1].pieces[12], { x: 3, y: 3 });
  move({ x: 2, y: 4 }, { x: 2, y: 2 });
  return match;
}

function plant() {
  const match = loseHorse();
  match.skill('yuji_zhongzhen', { pieceIds: ['black-horse-7'] });
  match.skill('yuji_huahun');
  return match;
}

it('忠贞 is mandatory, only the other matching piece is eligible, and removal never plants another flower', () => {
  const match = loseHorse();
  const { game, state, skill } = match;
  expect(state.currentPlayer).toBe(C.BLACK);
  expect(state.turnOwner).toBe(C.RED);
  expect(game.skipExtraMove(state).success).toBe(false);
  expect(game.playMove(state, { x: 0, y: 3 }, { x: 0, y: 4 }).success).toBe(false);
  expect(game.useSkill(state, 'player2', 'yuji_zhongzhen', { pieceIds: ['black-pawn-11'] }).success).toBe(false);
  match.state = restoreGame(JSON.parse(JSON.stringify(state)));
  const next = skill('yuji_zhongzhen', { pieceIds: ['black-horse-7'] });
  expect(next.decisions).toHaveLength(1);
  expect(next.decisions?.[0]).toMatchObject({ kind: 'plant', flower: { position: { x: 1, y: 0 } } });
  const planted = skill('yuji_huahun');
  expect(planted.flowers).toHaveLength(1);
  expect(planted.currentPlayer).toBe(C.BLACK);
  expect(planted.turnOwner).toBeUndefined();
  expect(game.undoLastMove(planted)).toEqual(next);
});

it('花魂 matures at the end of the next enemy turn, then 忠贞 copies at horse distance once', () => {
  const match = plant();
  const { game, skill, move } = match;
  expect(move({ x: 0, y: 3 }, { x: 0, y: 4 }).decisions).toBeUndefined();
  const ready = move({ x: 8, y: 6 }, { x: 8, y: 5 });
  expect(ready.decisions?.[0]?.kind).toBe('bloom');
  const bloom = skill('yuji_huahun', { option: 'original' });
  expect(bloom.flowers).toHaveLength(0);
  expect(bloom.board.getPiece({ x: 1, y: 0 })).toMatchObject({ type: P.HORSE, color: C.BLACK });
  expect(game.getSkillTargets(bloom, 'yuji_zhongzhen')).toEqual([{ position: { x: 0, y: 2 } }]);
  const copy = skill('yuji_zhongzhen', { position: { x: 0, y: 2 } });
  expect(copy.board.getPiece({ x: 0, y: 2 })?.type).toBe(P.HORSE);
  expect(copy.decisions).toBeUndefined();
  expect(copy.currentPlayer).toBe(C.BLACK);
});

it('can choose a pawn, whose copy may only move forward before crossing', () => {
  const { game, skill, move } = plant();
  move({ x: 0, y: 3 }, { x: 0, y: 4 });
  move({ x: 8, y: 6 }, { x: 8, y: 5 });
  const bloom = skill('yuji_huahun', { option: 'pawn' });
  expect(game.getSkillTargets(bloom, 'yuji_zhongzhen')).toEqual([{ position: { x: 1, y: 1 } }]);
  expect(skill('yuji_zhongzhen', { position: { x: 1, y: 1 } }).board.getPiece({ x: 1, y: 1 })?.converted).toBe(true);
});

it('leaves an allied occupant alone at maturity and rejects replacement', () => {
  const { game, move } = plant();
  move({ x: 0, y: 0 }, { x: 1, y: 0 });
  const blocked = move({ x: 8, y: 6 }, { x: 8, y: 5 });
  expect(blocked.board.getPiece({ x: 1, y: 0 })?.type).toBe(P.CHARIOT);
  expect(blocked.decisions).toBeUndefined();
  expect(game.useSkill(blocked, 'player2', 'yuji_huahun', { option: 'pawn' }).success).toBe(false);
});

it('flowers never screen a cannon, and passing through or landing destroys an enemy flower', () => {
  for (const y of [4, 5]) {
    const { game, state, move } = startGame('liubang', 'yuji');
    state.flowers = [{ color: C.BLACK, type: P.PAWN, position: { x: 1, y }, matures: 1 }];
    expect(game.playMove(state, { x: 1, y: 7 }, { x: 1, y: 2 }).success).toBe(false);
    const next = move({ x: 1, y: 7 }, { x: 1, y: 4 });
    expect(next.flowers).toHaveLength(0);
  }
});

it.each([1, 2])('刎别 saves the king using a chosen pawn from a pool of %i', count => {
  const { state, skill, move } = startGame('liubang', 'yuji');
  const [red, black] = state.players;
  for (const pawn of black.pieces.slice(11 + count)) relocate(state, pawn);
  relocate(state, black.pieces[4], { x: 4, y: 1 });
  relocate(state, red.pieces[0], { x: 4, y: 2 });
  const attacked = move({ x: 4, y: 2 }, { x: 4, y: 1 });
  expect(attacked.board.getPiece({ x: 4, y: 0 })?.id).toBe('black-king-4');
  expect(attacked.players[0].pieces[0].isAlive).toBe(false);
  expect(attacked.decisions?.[0]?.kind).toBe('sacrifice');
  const next = skill('yuji_wenbie', { pieceIds: ['black-pawn-11'] });
  expect(next.gamePhase).toBe(count === 1 ? GamePhase.GAME_OVER : GamePhase.PLAYING);
  expect(next.winner).toBe(count === 1 ? C.RED : undefined);
});

it('loses immediately when the last soldier disappears without a king attack', () => {
  const { state, skill } = startGame('fankuai', 'yuji');
  for (const pawn of state.players[1].pieces.slice(12)) relocate(state, pawn);
  const result = skill('fankuai_wujian', { pieceIds: ['red-pawn-11', 'black-pawn-11'] });
  expect(result.winner).toBe(C.RED);
  expect(result.endReason).toBe('黑方虞姬无兵');
  expect(result.decisions).toBeUndefined();
});
