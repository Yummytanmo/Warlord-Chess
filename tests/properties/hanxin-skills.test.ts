import { expect, it } from 'vitest';
import { PieceType, PlayerColor } from '@/types/game';
import { onCapture, relocate } from '@/lib/pieceEffects';
import { startGame } from '../helpers/game';

it.each(['xiangyu', 'liubang', 'zhangliang', 'xiaohe', 'fankuai', 'yuji'])(
  '韩信对 %s 不分先后手均只留中兵，保留两符，对手仍有五兵', opponent => {
    for (const index of [0, 1]) {
      const { game, state } = index ? startGame(opponent, 'hanxin') : startGame('hanxin', opponent);
      for (const opening of [state, game.restartGame(state.players)]) {
        const player = opening.players[index];
        const position = { x: 4, y: index ? 3 : 6 };
        const pawn = opening.board.getPiece(position);
        expect(pawn).toMatchObject({ id: player.color + '-pawn-13', isAlive: true, position });
        expect(player.pieces.filter(p => p.type === PieceType.PAWN)).toEqual([pawn]);
        expect(opening.markers).toEqual({ [player.color]: 2 });
        expect(opening.players[1 - index].pieces.filter(p => p.type === PieceType.PAWN)).toHaveLength(5);
      }
    }
  },
);

it('张良先手决胜、运筹平中炮后，韩信中卒挡住隔兵吃将', () => {
  const { game, skill, move } = startGame('zhangliang', 'hanxin');
  skill('zhangliang_juesheng');
  move({ x: 4, y: 9 }, { x: 4, y: 8 });
  const cannon = { x: 4, y: 7 };
  const state = move({ x: 1, y: 7 }, cannon);
  expect(game.playMove(state, cannon, { x: 4, y: 0 }).success).toBe(false);
  const reply = move(cannon, { x: 4, y: 3 });
  expect(reply.currentPlayer).toBe(PlayerColor.BLACK);
  expect(reply.winner).toBeFalsy();
});

it('deploys up to two soldiers at home, then swaps only during the end stage', () => {
  const { game, state, skill, move } = startGame('hanxin');
  expect(state.board.getPiecesByColor(PlayerColor.RED)).toHaveLength(12);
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
  for (const piece of [
    ...black.pieces.filter(p => p.type !== PieceType.PAWN),
    ...red.pieces.filter(p => [PieceType.ADVISOR, PieceType.ELEPHANT].includes(p.type)),
    { ...black.pieces[11], converted: true }, { ...black.pieces[11], color: red.color },
  ]) onCapture(state, piece);
  expect(state.markers?.red).toBe(2);
  onCapture(state, red.pieces[0]);
  onCapture(state, black.pieces[11]);
  expect(state.markers?.red).toBe(4);
});

it('舞剑直接移除韩信的马不加符，亲征吃掉韩信的马仍加符', () => {
  const duel = startGame('fankuai', 'hanxin');
  const cut = duel.skill('fankuai_wujian', { pieceIds: ['red-horse-1', 'black-horse-1'] });
  expect(cut.markers?.black).toBe(2);
  const march = startGame('liubang', 'hanxin');
  relocate(march.state, march.state.players[0].pieces[4], { x: 1, y: 8 });
  expect(march.skill('liubang_qinzheng').markers?.black).toBe(3);
});

it('韩信吃卒得一符，虞姬忠贞再弃卒不加符', () => {
  const { move, skill } = startGame('hanxin', 'yuji');
  const hit = move({ x: 0, y: 9 }, { x: 0, y: 3 });
  expect(hit.markers?.red).toBe(3);
  const discard = skill('yuji_zhongzhen', { pieceIds: ['black-pawn-15'] });
  expect(discard.markers?.red).toBe(3);
});

it('刎别移除进攻的车和抵命的卒，两者都不加符', () => {
  const { state, move, skill } = startGame('hanxin', 'yuji');
  relocate(state, state.players[0].pieces[0], { x: 4, y: 1 });
  expect(move({ x: 4, y: 1 }, { x: 4, y: 0 }).markers?.red).toBe(2);
  expect(skill('yuji_wenbie', { pieceIds: ['black-pawn-11', 'black-pawn-12'] }).markers?.red).toBe(2);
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
  expect(match.state.markers?.red).toBe(0);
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

it('双韩信各自只结算己方被吃的车马炮', () => {
  const { state } = startGame('hanxin', 'hanxin');
  onCapture(state, state.players[0].pieces[1]);
  expect(state.markers).toEqual({ red: 3, black: 2 });
  onCapture(state, state.players[1].pieces[0]);
  expect(state.markers).toEqual({ red: 3, black: 3 });
});

it('满五符清线，移除己方车和四枚敌卒均不返符，也不会连触发第二轮', () => {
  const match = startGame('hanxin');
  const { state, move, skill } = match;
  state.markers!.red = 4;
  const rook = state.players[0].pieces[0];
  relocate(state, rook, { x: 0, y: 4 });
  move(rook.position, { x: 0, y: 3 });
  expect(match.state.markers?.red).toBe(0);
  expect(match.state.decisions).toMatchObject([{ kind: 'deploy', left: 5 }]);
  expect(match.state.board.getAllPieces().some(p => p.type === PieceType.PAWN)).toBe(false);
  for (let x = 0; x < 5; x++) skill('hanxin_dianbing', { position: { x, y: 6 } });
  expect(match.state.markers?.red).toBe(0);
  expect(match.state.decisions).toBeUndefined();
  expect(match.state.board.getAllPieces().filter(p => p.type === PieceType.PAWN)).toHaveLength(5);
});

it('two starting marks plus five enemy pawns and six friendly heavy pieces pay for two waves and leave three, with no hard cap', () => {
  const match = startGame('hanxin', 'fankuai');
  function capture(side: number, indices: number[]) {
    for (const i of indices) {
      const piece = match.state.players[side].pieces[i];
      expect(piece.isAlive).toBe(true);
      relocate(match.state, piece);
      onCapture(match.state, piece);
    }
  }
  // Keep the enemy pawns off the swept ranks so they can actually be captured later.
  for (const p of match.state.players[1].pieces.slice(11)) relocate(match.state, p, { x: p.position.x, y: 4 });
  capture(0, [0, 1, 9]);
  for (const y of [3, 6]) {
    if (y === 6) capture(1, [11, 12, 13, 14, 15]);
    expect(match.state.decisions).toMatchObject([{ kind: 'deploy', left: 5 }]);
    for (let x = 0; x < 5; x++) match.skill('hanxin_dianbing', { position: { x, y } });
  }
  expect(match.state.decisions).toBeUndefined();
  expect(match.state.markers?.red).toBe(0);
  capture(0, [7, 8, 10]);
  expect(match.state.markers?.red).toBe(3);

  // 赐爵 can put a fallen red horse back in the path of the black cannon.
  match.move({ x: 4, y: 9 }, { x: 4, y: 8 });
  match.state = match.game.skipExtraMove(match.state).newGameState!;
  match.state.players[1].hero.awakened = true;
  match.skill('fankuai_cijue', { pieceIds: ['red-horse-1'], position: { x: 1, y: 9 } });
  const next = match.move({ x: 1, y: 2 }, { x: 1, y: 9 });
  expect(next.markers?.red).toBe(4);
});
