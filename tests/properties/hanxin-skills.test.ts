import { expect, it } from 'vitest';
import { PieceType, PlayerColor } from '@/types/game';
import { onRemoval, relocate } from '@/lib/pieceEffects';
import { startGame } from '../helpers/game';

it('deploys up to two soldiers at home, then swaps only during the end stage', () => {
  const { game, state, skill, move } = startGame('hanxin');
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
  expect(game.getAvailableSkills(next, 'player1')).toEqual([]);
  const pawn = next.board.getPiece(position)!;
  const rook = next.board.getPiece({ x: 0, y: 9 })!;
  const end = move({ x: 1, y: 9 }, { x: 2, y: 7 });
  expect(end.turnState?.phase).toBe('end');
  expect(game.getSkillTargets(end, 'hanxin_dianbing')).toHaveLength(0);
  expect(game.getSkillTargets(end, 'hanxin_yongbing')).toContainEqual({ pieceIds: [pawn.id, 'red-king-4'] });
  const swapped = skill('hanxin_yongbing', { pieceIds: [pawn.id, rook.id] });
  expect(swapped.board.getPiece(position)?.type).toBe(PieceType.CHARIOT);
  expect(swapped.board.getPiece(rook.position)?.id).toBe(pawn.id);
  expect(swapped.currentPlayer).toBe(PlayerColor.BLACK);
  expect(game.undoLastMove(swapped)).toEqual(end);
  expect(game.restartGame(swapped.players).markers?.red).toBe(2);
});

it('earns marks only from friendly heavy pieces and enemy non-converted pawns', () => {
  const { state } = startGame('hanxin');
  const [red, black] = state.players;
  onRemoval(state, [
    ...black.pieces.filter(p => p.type !== PieceType.PAWN),
    ...red.pieces.filter(p => [PieceType.ADVISOR, PieceType.ELEPHANT].includes(p.type)),
    { ...black.pieces[11], converted: true }, { ...black.pieces[11], color: red.color },
  ]);
  expect(state.markers?.red).toBe(2);
  onRemoval(state, [red.pieces[0], black.pieces[11]]);
  expect(state.markers?.red).toBe(4);
});

it('clears both ranks then allows exactly five distinct placements across them', () => {
  const match = startGame('hanxin');
  const { game, state, move, skill } = match;
  state.markers!.red = 4;
  const pawn = state.players[1].pieces[15];
  state.board.setPiece(pawn.position, null);
  state.board.setPiece({ x: 8, y: 4 }, pawn);
  const rook = state.players[0].pieces[0];
  state.board.setPiece(rook.position, null);
  state.board.setPiece({ x: 0, y: 4 }, rook);
  const after = move(rook.position, { x: 0, y: 3 });
  expect(after.board.getAllPieces().some(p => [3, 6].includes(p.position.y))).toBe(false);
  expect(after.decisions?.[0]).toMatchObject({ kind: 'deploy', left: 5 });
  expect(game.skipExtraMove(after).success).toBe(false);
  expect(game.useSkill(after, 'player1', 'hanxin_dianbing', { position: { x: 1, y: 4 } }).success).toBe(false);
  for (let x = 0; x < 5; x++) {
    const position = { x, y: x % 2 ? 3 : 6 };
    const next = skill('hanxin_dianbing', { position });
    expect(next.board.getPiece(position)?.type).toBe('pawn');
    expect(game.getSkillTargets(next, 'hanxin_dianbing')).not.toContainEqual({ position });
  }
  expect(match.state.board.getPiecesByColor(PlayerColor.RED).filter(p => p.type === PieceType.PAWN)).toHaveLength(5);
  expect(match.state.decisions).toBeUndefined();
  expect(match.state.markers?.red).toBe(4);
});

it('双韩信各留原位中兵和两枚兵符，重开后恢复相同布阵', () => {
  const { state, game, move, skill } = startGame('hanxin', 'hanxin');
  const end = move({ x: 4, y: 6 }, { x: 4, y: 5 });
  const pawn = end.board.getPiece({ x: 4, y: 5 })!;
  const swapped = skill('hanxin_yongbing', { pieceIds: [pawn.id, 'red-chariot-0'] });
  expect(swapped.board.getPiece({ x: 0, y: 9 })?.id).toBe(pawn.id);
  for (const opening of [state, game.restartGame(swapped.players)]) {
    expect(opening.inCheck).toBe(false);
    expect(opening.markers).toEqual({ red: 2, black: 2 });
    for (const player of opening.players) {
      const position = { x: 4, y: player.color === PlayerColor.RED ? 6 : 3 };
      const soldiers = player.pieces.filter(p => p.type === PieceType.PAWN);
      expect(soldiers).toHaveLength(1);
      expect(soldiers[0]).toMatchObject({ id: player.color + '-pawn-13', position, isAlive: true });
      expect(opening.board.getPiece(position)).toEqual(soldiers[0]);
    }
    const targets = game.getSkillTargets(opening, 'hanxin_dianbing');
    expect(targets).toHaveLength(33);
    expect(targets).not.toContainEqual({ position: { x: 4, y: 6 } });
  }
});

it('tracks each side separately when the same pair of pieces leaves play', () => {
  const { state } = startGame('hanxin', 'hanxin');
  onRemoval(state, [state.players[0].pieces[1], state.players[1].pieces[0]]);
  expect(state.markers).toEqual({ red: 3, black: 3 });
});

it('resolves a second five-mark sweep after the first placements, without stacking ten soldiers', () => {
  const match = startGame('hanxin');
  const { state, move, skill } = match;
  state.markers!.red = 4;
  const rook = state.players[0].pieces[0];
  relocate(state, rook, { x: 0, y: 4 });
  move(rook.position, { x: 0, y: 3 });
  expect(match.state.markers?.red).toBe(5);
  for (const y of [3, 6]) {
    expect(match.state.decisions).toMatchObject([{ kind: 'deploy', left: 5 }]);
    expect(match.state.board.getAllPieces().some(p => p.type === PieceType.PAWN)).toBe(false);
    for (let x = 0; x < 5; x++) skill('hanxin_dianbing', { position: { x, y } });
  }
  expect(match.state.markers?.red).toBe(0);
  expect(match.state.decisions).toBeUndefined();
  expect(match.state.board.getAllPieces().filter(p => p.type === PieceType.PAWN)).toHaveLength(5);
});

it('two starting marks plus five enemy pawns and six friendly heavy pieces pay for two waves and leave three, with no hard cap', () => {
  const match = startGame('hanxin', 'fankuai');
  function loseHeavyPieces(indices: number[]) {
    const pieces = indices.map(i => match.state.players[0].pieces[i]);
    for (const piece of pieces) relocate(match.state, piece);
    onRemoval(match.state, pieces);
  }
  // Losing a rook, horse and cannon reaches five. Sweeping the five enemy pawns earns the next five.
  loseHeavyPieces([0, 1, 9]);
  for (const y of [3, 6]) {
    expect(match.state.decisions).toMatchObject([{ kind: 'deploy', left: 5 }]);
    for (let x = 0; x < 5; x++) match.skill('hanxin_dianbing', { position: { x, y } });
  }
  expect(match.state.decisions).toBeUndefined();
  expect(match.state.markers?.red).toBe(0);
  loseHeavyPieces([7, 8, 10]);
  expect(match.state.markers?.red).toBe(3);

  // 赐爵 can put a fallen red horse back in the path of the black cannon.
  match.move({ x: 4, y: 9 }, { x: 4, y: 8 });
  match.state = match.game.skipExtraMove(match.state).newGameState!;
  match.state.players[1].hero.awakened = true;
  match.skill('fankuai_cijue', { pieceIds: ['red-horse-1'], position: { x: 1, y: 9 } });
  const next = match.move({ x: 1, y: 2 }, { x: 1, y: 9 });
  expect(next.markers?.red).toBe(4);
});
