import { expect, it } from 'vitest';
import { actions } from '@/lib/ai/actions';
import { evaluate } from '@/lib/ai/evaluation';
import { chooseAction, fallbackAction } from '@/lib/ai/search';
import { relocate } from '@/lib/pieceEffects';
import { livePawns } from '@/lib/skillTargets';
import { PieceType as P, PlayerColor as C, type GameState } from '@/types/game';
import { startGame } from '../helpers/game';

type Placement = [index: number, x: number, y: number];

function position(red: string, black: string, reds: Placement[], blacks: Placement[]) {
  const match = startGame(red, black);
  const { state } = match;
  for (const side of state.players) {
    for (const p of side.pieces) relocate(state, p);
    for (const [index, x, y] of side.color === C.RED ? reds : blacks) {
      relocate(state, side.pieces[index], { x, y });
    }
  }
  state.inCheck = match.game.isPlayerInCheck(state, C.RED);
  return match;
}

// A timed-out worker and the synchronous fallback must still handle the full tactic.
function quickMoves(state: GameState) {
  const original = JSON.stringify(state);
  const moves = [fallbackAction(state), chooseAction(state, 'novice', () => 0, undefined, 0)];
  expect(JSON.stringify(state)).toBe(original);
  return moves;
}

it('项羽过河兵可先吃士再吃将，不贪另一侧的车', () => {
  const { state } = position('xiangyu', 'liubang',
    [[4, 3, 9], [11, 4, 2], [0, 8, 9]], [[4, 4, 0], [3, 4, 1], [0, 8, 2]]);
  for (const move of quickMoves(state)) {
    expect(move).toEqual({ type: 'move', from: { x: 4, y: 2 }, to: { x: 4, y: 1 } });
  }
});

it('项羽能走空位再转向吃虞姬的倒数第二兵，胜过直接吃车', () => {
  const { game, state } = position('xiangyu', 'yuji',
    [[4, 3, 9], [11, 2, 4], [0, 8, 9]], [[4, 5, 0], [11, 3, 3], [12, 6, 3], [0, 8, 2]]);
  for (const action of quickMoves(state)) {
    expect(action).toMatchObject({ type: 'move', from: { x: 2, y: 4 } });
    const first = game.playAction(state, action!);
    if (!first.success) throw Error(first.error);
    const hit = game.playAction(first.state, fallbackAction(first.state)!);
    if (!hit.success) throw Error(hit.error);
    expect(hit.state.decisions?.[0]?.kind).toBe('discard');
    expect(game.playAction(hit.state, fallbackAction(hit.state)!)).toMatchObject({ state: { winner: C.RED } });
  }
});

it('应对项羽时提前移开下一回合会被过河卒转向吃掉的车', () => {
  const { state } = position('liubang', 'xiangyu',
    [[4, 3, 9], [0, 2, 6], [8, 8, 9]], [[4, 4, 0], [11, 1, 5], [15, 8, 4]]);
  state.players[0].hero.skills.find(s => s.id === 'liubang_qinzheng')!.isUsed = true;
  for (const move of quickMoves(state)) {
    expect(move).toMatchObject({ type: 'move', from: { x: 2, y: 6 } });
  }
});

it('刚过河、两条路径都被己子挡住或旧局禁吃时，不虚构第二步吃车', () => {
  for (const [y, blocked] of [[5, false], [4, true]] as const) {
    const { game, state } = position('xiangyu', 'liubang',
      [[4, 3, 9], [11, 2, y]], [[4, 5, 0], [0, 3, y - 1]]);
    if (blocked) {
      relocate(state, state.players[0].pieces[3], { x: 3, y });
      relocate(state, state.players[0].pieces[5], { x: 2, y: y - 1 });
    }
    expect(evaluate(game, state, C.RED)).toBe(evaluate(game, { ...state, heroRulesVersion: 1 }, C.RED));
  }
});

it('虞姬的花错过换子时机后不再计入子力', () => {
  const { game, state } = startGame('yuji', 'xiangyu');
  state.turnNumber = 4;
  const base = evaluate(game, state, C.RED);
  state.flowers = [{ color: C.RED, type: P.CHARIOT, position: { x: 0, y: 8 }, matures: 3 }];
  expect(evaluate(game, state, C.RED)).toBe(base);
  state.decisions = [{ kind: 'bloom', color: C.RED, flower: { ...state.flowers[0] } }];
  expect(evaluate(game, state, C.RED)).toBeGreaterThan(base);
  state.decisions = undefined;
  state.flowers[0].matures = 5;
  expect(evaluate(game, state, C.RED)).toBeGreaterThan(base);
});

it('对手会保留经过花位的走法，错过换子时机后不为踩花挤占搜索名额', () => {
  const { game, state } = position('liubang', 'yuji',
    [[4, 3, 9], [9, 0, 7], [11, 4, 6]], [[4, 5, 0], [12, 0, 3], [13, 6, 3]]);
  state.turnNumber = 2;
  state.flowers = [{ color: C.BLACK, type: P.HORSE, position: { x: 0, y: 5 }, matures: 2 }];
  const step = { type: 'move', from: { x: 0, y: 7 }, to: { x: 0, y: 4 } };
  expect(actions(game, state, 1)).toContainEqual(step);
  state.flowers[0].matures = 1;
  expect(actions(game, state, 1)).not.toContainEqual(step);
});

it('虞姬只剩一兵时把马花换兵，复制后可再抵命，兵力充足时恢复双马', () => {
  for (const count of [1, 5]) {
    const { game, state } = startGame('yuji', 'xiangyu');
    const red = state.players[0];
    for (const piece of [...red.pieces.slice(11 + count), red.pieces[1], red.pieces[7]]) relocate(state, piece);
    const flower = { color: C.RED, type: P.HORSE, position: { x: 1, y: 9 }, matures: 2 };
    state.flowers = [flower];
    state.turnNumber = 3;
    state.decisions = [{ kind: 'bloom', color: C.RED, flower }];
    const option = count === 1 ? 'pawn' : 'original';
    for (const action of [...quickMoves(state), actions(game, state, 1)[0]]) {
      expect(action).toMatchObject({ type: 'skill', skillId: 'yuji_huahun', target: { option } });
    }
    const result = game.playAction(state, fallbackAction(state)!);
    if (!result.success) throw Error(result.error);
    const copy = game.playAction(result.state, fallbackAction(result.state)!);
    if (!copy.success) throw Error(copy.error);
    expect(livePawns(copy.state.players[0])).toHaveLength(count === 1 ? 3 : 5);
  }
});

it('虞姬复制新车优先选安全空位，不让项羽无视马腿吃一弃一', () => {
  const { game, state } = position('yuji', 'xiangyu',
    [[4, 5, 9], [0, 0, 9], [11, 0, 6], [12, 4, 6], [13, 8, 6]],
    [[4, 4, 0], [1, 6, 8], [11, 5, 8]]);
  const pieceId = state.players[0].pieces[0].id;
  state.restingPieceIds = [pieceId];
  state.decisions = [{ color: C.RED, kind: 'copy', pieceId }];
  for (const action of [...quickMoves(state), ...actions(game, state, 1)]) {
    const copy = game.playAction(state, action!);
    if (!copy.success) throw Error(copy.error);
    const piece = copy.state.players[0].pieces.at(-1)!;
    expect(piece.type).toBe(P.CHARIOT);
    expect(game.isPieceThreatened(copy.state, piece)).toBe(false);
  }
});

it('虞姬抵命先扣仍受威胁的边兵，保留进攻车消失后就安全的中兵', () => {
  const match = position('yuji', 'xiangyu',
    [[4, 4, 9], [11, 0, 6], [12, 4, 6], [13, 8, 6]],
    [[4, 3, 0], [0, 4, 8], [8, 0, 2], [1, 7, 4]]);
  match.state.currentPlayer = C.BLACK;
  const pending = match.move({ x: 4, y: 8 }, { x: 4, y: 9 });
  expect(actions(match.game, pending, 1)).toEqual([{
    type: 'skill', skillId: 'yuji_wenbie', target: { pieceIds: ['red-pawn-11', 'red-pawn-13'] },
  }]);
});

it('虞姬只剩三兵时，宁可放弃吃马也要先把兵移出背水的攻击范围', () => {
  const { state } = position('yuji', 'xiangyu',
    [[4, 3, 9], [11, 3, 6], [12, 4, 6], [13, 6, 6], [8, 8, 9]],
    [[4, 4, 0], [11, 1, 6], [1, 8, 4]]);
  for (const action of quickMoves(state)) {
    expect(action).toEqual({ type: 'move', from: { x: 3, y: 6 }, to: { x: 3, y: 5 } });
  }
});

it('樊哙限宽时仍优先舞剑拆马，给车让出吃掉虞姬最后一兵的路线', () => {
  const { game, state } = position('fankuai', 'yuji',
    [[4, 3, 9], [0, 0, 9], [1, 7, 9]], [[4, 4, 0], [11, 0, 3], [1, 0, 5], [7, 1, 8]]);
  const skill = { type: 'skill', skillId: 'fankuai_wujian', target: { pieceIds: ['red-horse-1', 'black-horse-1'] } };
  expect(actions(game, state, 1)).toContainEqual(skill);
  for (const move of quickMoves(state)) expect(move).toEqual(skill);
});

it('樊哙只有在自己还能行动时才会舞剑开中路飞将', () => {
  const { state } = position('fankuai', 'xiangyu',
    [[4, 4, 9], [1, 4, 5]], [[4, 4, 0], [1, 0, 0]]);
  state.players[0].hero.skills.find(s => s.id === 'fankuai_huzhu')!.isUsed = true;
  for (const move of quickMoves(state)) expect(move).toMatchObject({ type: 'skill', skillId: 'fankuai_wujian' });
  state.turnState = { phase: 'end', remainingMoves: 0 };
  for (const move of quickMoves(state)) expect(move).toEqual({ type: 'skip' });
});
