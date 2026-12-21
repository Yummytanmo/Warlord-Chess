import { expect, it } from 'vitest';
import { GamePhase, PieceType as P, PlayerColor as C } from '@/types/game';
import { restoreGame } from '@/lib/multiplayer/snapshot';
import { actions } from '@/lib/ai/actions';
import { positionKey } from '@/lib/ai/position';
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

it('虞姬吃掉已离开原位的敌子，不触发花魂', () => {
  const { game, move } = startGame('yuji', 'liubang');
  move({ x: 0, y: 6 }, { x: 0, y: 5 });
  move({ x: 0, y: 3 }, { x: 0, y: 4 });
  const next = move({ x: 0, y: 5 }, { x: 0, y: 4 });
  expect(next.currentPlayer).toBe(C.BLACK);
  expect(next.decisions).toBeUndefined();
  expect(game.useSkill(next, 'player1', 'yuji_huahun').success).toBe(false);
});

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

it('花魂可在另一匹马的原位种花，换马和复制都以所选原位为准', () => {
  const { game, move, skill } = loseHorse();
  const lost = skill('yuji_zhongzhen', { pieceIds: ['black-horse-7'] });
  const position = { x: 7, y: 0 };
  expect(game.getSkillTargets(lost, 'yuji_huahun')).toEqual([{ position: { x: 1, y: 0 } }, { position }]);
  for (const illegal of [{ x: 1, y: 9 }, { x: 7, y: 2 }, { x: 2, y: 2 }, { x: 4, y: 4 }]) {
    expect(game.useSkill(lost, 'player2', 'yuji_huahun', { position: illegal }).success).toBe(false);
  }
  const planted = skill('yuji_huahun', { position });
  expect(planted.flowers).toMatchObject([{ color: C.BLACK, type: P.HORSE, position }]);
  expect(planted.currentPlayer).toBe(C.BLACK);
  move({ x: 0, y: 3 }, { x: 0, y: 4 });
  const ready = move({ x: 8, y: 6 }, { x: 8, y: 5 });
  expect(ready.decisions).toMatchObject([{ kind: 'bloom', flower: { position } }]);
  const bloom = skill('yuji_huahun', { option: 'original' });
  expect(bloom.board.getPiece(position)?.type).toBe(P.HORSE);
  expect(bloom.board.getPiece({ x: 1, y: 0 })).toBeNull();
  const copy = skill('yuji_zhongzhen', { position: { x: 8, y: 2 } });
  expect(copy.currentPlayer).toBe(C.BLACK);
  expect(copy.turnNumber).toBe(ready.turnNumber);
});

it('卒可选已走开的同名卒原位，排除有花、有棋子、敌方和重复的原位', () => {
  const { state, game, move, skill } = startGame('liubang', 'yuji');
  const black = state.players[1];
  relocate(state, black.pieces[12], { x: 2, y: 4 });
  state.flowers = [{ position: { x: 2, y: 3 }, color: C.BLACK, type: P.PAWN, matures: 5 }];
  relocate(state, black.pieces[13], { x: 4, y: 4 });
  black.pieces.push({ ...black.pieces[13], id: 'black-summoned-16', origin: { x: 4, y: 3 }, isAlive: false });
  relocate(state, state.players[0].pieces[0], { x: 0, y: 4 });
  move({ x: 0, y: 4 }, { x: 0, y: 3 });
  const lost = skill('yuji_zhongzhen', { pieceIds: ['black-pawn-15'] });
  expect(game.getSkillTargets(lost, 'yuji_huahun')).toEqual([
    { position: { x: 4, y: 3 } }, { position: { x: 8, y: 3 } },
  ]);
  expect(game.useSkill(lost, 'player2', 'yuji_huahun').success).toBe(false);
  expect(game.useSkill(lost, 'player2', 'yuji_huahun', { position: { x: 2, y: 3 } }).success).toBe(false);
  expect(skill('yuji_huahun', { position: { x: 4, y: 3 } }).flowers).toHaveLength(2);
});

it('同名子原位全被占时自动略过花魂，不占用行棋', () => {
  const { state, move, skill } = startGame('liubang', 'yuji');
  relocate(state, state.players[1].pieces[7], { x: 6, y: 2 });
  relocate(state, state.players[1].pieces[8], { x: 7, y: 0 });
  move({ x: 1, y: 7 }, { x: 1, y: 0 });
  const next = skill('yuji_zhongzhen', { pieceIds: ['black-horse-7'] });
  expect(next.decisions).toBeUndefined();
  expect(next.currentPlayer).toBe(C.BLACK);
  expect(move({ x: 0, y: 3 }, { x: 0, y: 4 }).currentPlayer).toBe(C.RED);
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

it('花魂新马与忠贞复制的马当回合都不能走或吃，悔棋、重连保留限制，下回合恢复', () => {
  const match = plant();
  const { game, skill, move } = match;
  move({ x: 0, y: 3 }, { x: 0, y: 4 });
  const ready = move({ x: 8, y: 6 }, { x: 8, y: 5 });
  const bloom = skill('yuji_huahun', { option: 'original' });
  const first = { x: 1, y: 0 }, second = { x: 0, y: 2 };
  const next = skill('yuji_zhongzhen', { position: second });
  expect(bloom.restingPieceIds).toHaveLength(1);
  expect(ready.restingPieceIds).toBeUndefined();
  const restored = restoreGame(JSON.parse(JSON.stringify(next)));
  match.state = restored;
  expect(restored.restingPieceIds).toHaveLength(2);
  expect(positionKey(restored)).not.toBe(positionKey({ ...restored, restingPieceIds: undefined }));
  const rook = restored.board.getPiece({ x: 2, y: 2 })!;
  expect(game.findAttacker(restored, rook)).toBeUndefined();
  for (const from of [first, second]) {
    expect(game.getValidMoves(restored.board.getPiece(from)!, restored)).toEqual([]);
    expect(actions(game, restored)).not.toContainEqual(expect.objectContaining({ type: 'move', from }));
  }
  expect(game.playMove(restored, first, rook.position)).toMatchObject({ success: false, error: '花魂新子本回合不能行动' });
  expect(game.playMove(restored, second, { x: 1, y: 4 }).success).toBe(false);
  const passed = move({ x: 6, y: 3 }, { x: 6, y: 4 });
  expect(passed.restingPieceIds).toBeUndefined();
  expect(game.undoLastMove(passed)).toEqual(restored);
  const active = move({ x: 8, y: 5 }, { x: 8, y: 4 });
  expect(game.playMove(active, first, rook.position).success).toBe(true);
  expect(game.playMove(active, second, { x: 1, y: 4 }).success).toBe(true);
});

it('can choose a pawn, whose copy may only move forward before crossing', () => {
  const { game, skill, move } = plant();
  move({ x: 0, y: 3 }, { x: 0, y: 4 });
  move({ x: 8, y: 6 }, { x: 8, y: 5 });
  const bloom = skill('yuji_huahun', { option: 'pawn' });
  expect(game.getSkillTargets(bloom, 'yuji_zhongzhen')).toEqual([{ position: { x: 1, y: 1 } }]);
  const copy = skill('yuji_zhongzhen', { position: { x: 1, y: 1 } });
  expect(copy.board.getPiece({ x: 1, y: 1 })?.converted).toBe(true);
  expect(copy.restingPieceIds).toHaveLength(2);
  expect(game.playMove(copy, { x: 1, y: 1 }, { x: 1, y: 2 }).success).toBe(false);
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

it.each(['横', '纵'])('炮%s向隔子吃子，清除炮架前后、炮架和落点上的敌花，保留己花和线外的花', direction => {
  const match = startGame('liubang', 'yuji');
  const { state, move, game } = match;
  const at = (n: number) => direction === '横' ? { x: n, y: 7 } : { x: 1, y: n };
  if (direction === '横') {
    relocate(state, state.players[0].pieces[9], at(2));
    relocate(state, state.players[1].pieces[1], at(0));
  }
  const flower = (position: { x: number; y: number }, color = C.BLACK) => ({ position, color, type: P.PAWN, matures: 2 });
  const safe = [flower(at(6), C.RED), flower({ x: 2, y: 5 })];
  state.flowers = [...safe, ...[4, 2, 1, 0].map(n => flower(at(n)))];
  match.state = restoreGame(JSON.parse(JSON.stringify(state)));
  const before = match.state;
  const after = move(at(7), at(0));
  expect(after.flowers).toEqual(safe);
  expect(game.undoLastMove(after)?.flowers).toEqual(before.flowers);
});

function attackKing(count: number) {
  const match = startGame('liubang', 'yuji');
  const { state, move } = match;
  const [red, black] = state.players;
  for (const pawn of black.pieces.slice(11 + count)) relocate(state, pawn);
  relocate(state, black.pieces[4], { x: 4, y: 1 });
  relocate(state, red.pieces[0], { x: 3, y: 2 });
  const check = move({ x: 3, y: 2 }, { x: 4, y: 2 });
  expect(check.inCheck).toBe(true);
  expect(check.decisions).toBeUndefined();
  expect(check.players[1].pieces.filter(p => p.isAlive && p.type === P.PAWN)).toHaveLength(count);
  move({ x: 1, y: 0 }, { x: 2, y: 2 });
  move({ x: 4, y: 2 }, { x: 4, y: 1 });
  return match;
}

it.each([3, 5])('刎别有 %i 兵时将军不扣兵，吃将后续局可自选两兵，抵命不占回合', count => {
  const match = attackKing(count);
  const { state: attacked, game, skill } = match;
  expect(attacked.board.getPiece({ x: 4, y: 1 })?.id).toBe('black-king-4');
  expect(attacked.players[0].pieces[0].isAlive).toBe(true);
  expect(attacked.inCheck).toBe(false);
  expect(attacked.decisions?.[0]?.kind).toBe('sacrifice');
  expect(game.skipExtraMove(attacked).success).toBe(false);
  const first = 'black-pawn-11', last = 'black-pawn-' + (10 + count);
  for (const pieceIds of [[first], [first, first], [first, 'red-pawn-11'], [first, 'black-horse-7'], [first, last, 'black-pawn-12']]) {
    expect(game.useSkill(attacked, 'player2', 'yuji_wenbie', { pieceIds }).success).toBe(false);
  }
  const resumed = restoreGame(JSON.parse(JSON.stringify(attacked)));
  match.state = resumed;
  const next = skill('yuji_wenbie', { pieceIds: [last, first] });
  expect(next.players[0].pieces[0].isAlive).toBe(false);
  expect(next.board.getPiece({ x: 4, y: 0 })?.id).toBe('black-king-4');
  expect(next.board.getPiece({ x: 0, y: 3 })).toBeNull();
  expect(next.board.getPiece({ x: (count - 1) * 2, y: 3 })).toBeNull();
  expect(next.players[1].pieces.filter(p => p.isAlive && p.type === P.PAWN)).toHaveLength(count - 2);
  expect(next.decisions).toBeUndefined();
  expect(next.currentPlayer).toBe(C.BLACK);
  expect(next.gamePhase).toBe(GamePhase.PLAYING);
  expect(game.undoLastMove(next)).toEqual(resumed);
  expect(match.move({ x: 2, y: 3 }, { x: 2, y: 4 }).currentPlayer).toBe(C.RED);
});

it('项羽过河兵第一步吃将被刎别抵消后，不能再走第二步', () => {
  const { state, move, skill } = startGame('xiangyu', 'yuji');
  relocate(state, state.players[0].pieces[13], { x: 4, y: 1 });
  const pending = move({ x: 4, y: 1 }, { x: 4, y: 0 });
  expect(pending.decisions?.[0]).toMatchObject({ kind: 'sacrifice', attackerId: 'red-pawn-13' });
  expect(pending.turnState?.phase).toBe('end');
  const next = skill('yuji_wenbie', { pieceIds: ['black-pawn-11', 'black-pawn-12'] });
  expect(next.players[0].pieces[13].isAlive).toBe(false);
  expect(next.currentPlayer).toBe(C.BLACK);
  expect(next.turnState).toBeUndefined();
});

it('只剩两兵时自动抵命并无兵判负，只有一兵时无法发动刎别', () => {
  const { state: two } = attackKing(2);
  expect(two).toMatchObject({ gamePhase: GamePhase.GAME_OVER, winner: C.RED, endReason: '黑方虞姬无兵' });
  expect(two.decisions).toBeUndefined();
  expect(two.players[1].pieces.some(p => p.type === P.PAWN && p.isAlive)).toBe(false);
  expect(two.players[0].pieces[0].isAlive).toBe(false);
  expect(two.board.getPiece({ x: 4, y: 0 })?.id).toBe('black-king-4');
  const { state: one } = attackKing(1);
  expect(one).toMatchObject({ gamePhase: GamePhase.GAME_OVER, winner: C.RED, endReason: '黑方将被吃掉' });
  expect(one.decisions).toBeUndefined();
  expect(one.board.getPiece({ x: 4, y: 1 })?.type).toBe(P.CHARIOT);
  expect(one.players[1].pieces[11].isAlive).toBe(true);
});

it.each([C.RED, C.BLACK])('虞姬执 %s 遭飞将也扣两兵，用尽最后两兵时优先判无兵落败', color => {
  for (const count of [2, 3]) {
    const { state, move, skill } = startGame('yuji', 'yuji');
    const [defender, attacker] = color === C.RED ? state.players : [state.players[1], state.players[0]];
    state.currentPlayer = attacker.color;
    for (const side of state.players) relocate(state, side.pieces[13]);
    const pawns = defender.pieces.filter(p => p.type === P.PAWN && p.isAlive);
    for (const p of pawns.slice(count)) relocate(state, p);
    let next = move(attacker.pieces[4].position, defender.pieces[4].position);
    if (count === 3) {
      expect(next.gamePhase).toBe(GamePhase.PLAYING);
      expect(next.decisions?.[0]).toMatchObject({ kind: 'sacrifice', attackerId: attacker.pieces[4].id });
      next = skill('yuji_wenbie', { pieceIds: [pawns[2].id, pawns[0].id] });
      expect(next.board.getPiece(pawns[1].position)?.id).toBe(pawns[1].id);
    }
    expect(next.winner).toBe(count === 2 ? attacker.color : color);
    expect(next.decisions).toBeUndefined();
    expect(next.players.find(p => p.color === color)!.pieces.filter(p => p.type === P.PAWN && p.isAlive)).toHaveLength(count - 2);
  }
});

it('loses immediately when the last soldier disappears without a king attack', () => {
  const { state, move } = startGame('liubang', 'yuji');
  for (const pawn of state.players[1].pieces.slice(12)) relocate(state, pawn);
  relocate(state, state.players[0].pieces[0], { x: 0, y: 4 });
  const result = move({ x: 0, y: 4 }, { x: 0, y: 3 });
  expect(result.winner).toBe(C.RED);
  expect(result.endReason).toBe('黑方虞姬无兵');
  expect(result.decisions).toBeUndefined();
});
