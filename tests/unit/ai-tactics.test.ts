import { describe, expect, it } from 'vitest';
import { actions } from '@/lib/ai/actions';
import { allowsMate, chooseAction, fallbackAction } from '@/lib/ai/search';
import { positionKey } from '@/lib/ai/position';
import { levels, type Difficulty } from '@/lib/ai/settings';
import { relocate } from '@/lib/pieceEffects';
import { PlayerColor } from '@/types/game';
import { startGame } from '../helpers/game';

const { RED, BLACK } = PlayerColor;

// Two forward steps or a sidestep then a forward move. The horse guards
// the final empty square, and the defending rook can stop the setup now.
function ambush(red: boolean, file: number, rook: number) {
  const match = startGame('xiangyu', 'xiangyu');
  const { state, game } = match;
  const square = (x: number, y: number) => ({ x, y: red ? y : 9 - y });
  state.currentPlayer = red ? BLACK : RED;
  const us = game.getCurrentPlayer(state);
  const them = game.getOpponentPlayer(state);
  for (const side of state.players) for (const piece of side.pieces) relocate(state, piece);
  relocate(state, us.pieces[4], square(4, 0));
  relocate(state, us.pieces[11], square(3, 0));
  relocate(state, us.pieces[12], square(5, 0));
  relocate(state, them.pieces[4], square(3, 9));
  relocate(state, them.pieces[1], square(file === 3 ? 6 : 2, 2));
  const from = square(file, file === 4 ? 3 : 2);
  relocate(state, them.pieces[11], from);
  relocate(state, us.pieces[0], square(rook, file === 4 ? 3 : 2));
  return { game, state, square, from };
}

describe('背水连走防杀', () => {
  it('识别过河兵第一步吃士、第二步吃将的连杀', () => {
    const { game, state, move } = startGame('xiangyu', 'liubang');
    relocate(state, state.players[0].pieces[13], { x: 4, y: 2 });
    relocate(state, state.players[1].pieces[3], { x: 4, y: 1 });
    expect(allowsMate(game, state, BLACK)).toBe(true);
    const extra = move({ x: 4, y: 2 }, { x: 4, y: 1 });
    const attack = chooseAction(extra, 'novice');
    expect(attack).toEqual({ type: 'move', from: { x: 4, y: 1 }, to: { x: 4, y: 0 } });
    expect(game.playAction(extra, attack!)).toMatchObject({ state: { winner: RED } });
  });

  for (const red of [true, false]) for (const file of [3, 4, 5]) {
    const { game, state, square, from } = ambush(red, file, file === 3 ? 0 : 8);
    const bot = state.currentPlayer;
    const attack = { ...state, currentPlayer: game.getOpponentPlayer(state).color };
    it((red ? '红' : '黑') + file + ' 路兵在限宽下保留不将军的第一步，验证最终杀棋', () => {
      const to = square(4, 2);
      expect(actions(game, attack, 1)).toContainEqual({ type: 'move', from, to });
      const first = game.playMove(attack, from, to);
      if (!first.success) throw Error(first.error);
      expect(first.state.moveHistory.at(-1)!.isCheck).toBe(false);
      expect(first.state.turnState?.noCapture).toBe(false);
      expect(allowsMate(game, attack, bot)).toBe(true);
    });
    it.each([...(Object.keys(levels) as Difficulty[]), 'fallback'] as const)(
      (red ? '红' : '黑') + file + ' 路兵，%s 不放任连走绝杀', level => {
        const action = level === 'fallback' ? fallbackAction(state) : chooseAction(state, level, () => 0, undefined, 40);
        const result = game.playAction(state, action!);
        if (!result.success) throw Error(result.error);
        expect(allowsMate(game, result.state, bot)).toBe(false);
      });
  }
});

it('相同棋盘的不同兵符、技能消耗和额外行动不能共用分数', () => {
  const { state } = startGame('hanxin', 'fankuai');
  const key = positionKey(state);
  expect(positionKey({ ...state, markers: { red: 4 } })).not.toBe(key);
  expect(positionKey({ ...state, turnState: { phase: 'end', remainingMoves: 0 } })).not.toBe(key);
  state.players[1].hero.skills[0].isUsed = true;
  expect(positionKey(state)).not.toBe(key);
});

describe('樊哙中炮舞剑', () => {
  function opening() {
    const match = startGame('fankuai', 'zhangliang');
    match.move({ x: 1, y: 7 }, { x: 4, y: 7 });
    const pass = match.game.playAction(match.state, { type: 'skip' });
    if (!pass.success) throw Error(pass.error);
    match.state = pass.state;
    return match;
  }
  it('双方架中炮后不再把舞剑清中兵视为杀棋', () => {
    const match = opening();
    match.move({ x: 7, y: 2 }, { x: 4, y: 2 });
    expect(allowsMate(match.game, match.state, BLACK)).toBe(false);
    const illegal = { type: 'skill', skillId: 'fankuai_wujian',
      target: { pieceIds: ['red-pawn-13', 'black-pawn-13'] } };
    expect(actions(match.game, match.state)).not.toContainEqual(illegal);
    expect(chooseAction(match.state, 'normal')).not.toEqual(illegal);
  });
  it('仍能用舞剑移除双方的炮，留下单一炮架吃将', () => {
    const match = opening();
    match.move({ x: 7, y: 2 }, { x: 4, y: 2 });
    relocate(match.state, match.state.players[0].pieces[13]);
    expect(allowsMate(match.game, match.state, BLACK)).toBe(true);
    expect(chooseAction(match.state, 'normal')).toMatchObject({
      type: 'skill', skillId: 'fankuai_wujian', target: { pieceIds: ['red-cannon-10', 'black-cannon-10'] },
    });
  });
  it.each(Object.keys(levels) as Difficulty[])('%s 张良应对中炮不能送出炮架', level => {
    const { state, game } = opening();
    const action = chooseAction(state, level, () => 0, undefined, 80);
    const defense = game.playAction(state, action!);
    if (!defense.success) throw Error(defense.error);
    expect(allowsMate(game, defense.state, BLACK)).toBe(false);
  });
});

describe('擂主开局与技能选择', () => {
  it.each(['liubang', 'xiangyu'])('%s 执红跳马后，黑方没有舞剑清中兵的飞将路线', id => {
    const { game, state, move } = startGame(id, 'fankuai');
    const exposed = move({ x: 1, y: 9 }, { x: 2, y: 7 });
    expect(allowsMate(game, exposed, RED)).toBe(false);
    const answers = (Object.keys(levels) as Difficulty[]).map(level => chooseAction(state, level, () => 0, undefined, 80));
    for (const action of [fallbackAction(state), ...answers]) {
      const result = game.playAction(state, action!);
      if (!result.success) throw Error(result.error);
      expect(allowsMate(game, result.state, RED)).toBe(false);
    }
  });

  it.each(['xiangyu', 'liubang', 'xiaohe', 'zhangliang', 'hanxin', 'yuji', 'fankuai'])('樊哙对 %s 开局禁止移除双方中兵', id => {
    const { game, state } = startGame('fankuai', id);
    const clear = { type: 'skill', skillId: 'fankuai_wujian',
      target: { pieceIds: ['red-pawn-13', 'black-pawn-13'] } } as const;
    const original = game.playAction(state, { ...clear, target: { pieceIds: [...clear.target.pieceIds] } });
    expect(original.success).toBe(false);
    expect(actions(game, state)).not.toContainEqual(clear);
    expect(fallbackAction(state)).not.toEqual(clear);
    expect(chooseAction(state, 'normal', () => .99, undefined, 80)).not.toEqual(clear);
  });

  it('韩信能点兵搭炮架后吃将', () => {
    const { game, state } = startGame('hanxin', 'xiangyu');
    relocate(state, state.board.getPiece({ x: 4, y: 6 })!);
    relocate(state, state.players[1].pieces[13]);
    relocate(state, state.players[0].pieces[9], { x: 4, y: 7 });
    const action = chooseAction(state, 'normal', () => 0);
    expect(action).toMatchObject({ type: 'skill', skillId: 'hanxin_dianbing', target: { position: { x: 4 } } });
    const reply = game.playAction(state, action!);
    if (!reply.success) throw Error(reply.error);
    expect(game.playMove(reply.state, { x: 4, y: 7 }, { x: 4, y: 0 })).toMatchObject({ state: { winner: RED } });
  });
  it('张良决胜后可以先移动炮架再正常行动吃将', () => {
    const { game, state } = startGame('zhangliang', 'xiangyu');
    relocate(state, state.players[0].pieces[13]);
    relocate(state, state.players[1].pieces[13]);
    relocate(state, state.players[0].pieces[9], { x: 4, y: 7 });
    relocate(state, state.players[0].pieces[11], { x: 3, y: 4 });
    const decision = game.playAction(state, { type: 'skill', skillId: 'zhangliang_juesheng', target: {} });
    if (!decision.success) throw Error(decision.error);
    let node = decision.state;
    for (let i = 0; i < 3; i++) {
      const result = game.playAction(node, chooseAction(node, 'normal')!);
      if (!result.success) throw Error(result.error);
      node = result.state;
    }
    expect(node.winner).toBe(RED);
  });
});

it('韩信无兵时不能用兵，结束阶段只能跳过', () => {
  const { game, state } = startGame('hanxin', 'xiangyu');
  state.turnState = { phase: 'end', remainingMoves: 0 };
  relocate(state, state.board.getPiece({ x: 4, y: 6 })!);
  expect(actions(game, state)).toEqual([{ type: 'skip' }]);
  expect(fallbackAction(state)).toEqual({ type: 'skip' });
});

it('韩信回合末被将军时可以用兵换走将帅', () => {
  const match = startGame('hanxin', 'xiangyu');
  const state = match.skill('hanxin_dianbing', { position: { x: 0, y: 5 } });
  relocate(state, state.players[1].pieces[0], { x: 4, y: 8 });
  state.turnState = { phase: 'end', remainingMoves: 0 };
  state.inCheck = true;
  const response = fallbackAction(state);
  expect(response).toMatchObject({ type: 'skill', skillId: 'hanxin_yongbing' });
  const result = match.game.playAction(state, response!);
  if (!result.success) throw Error(result.error);
  expect(match.game.isPlayerInCheck(result.state, RED)).toBe(false);
});
