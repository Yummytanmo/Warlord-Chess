import { describe, expect, it } from 'vitest';
import { skillArt } from '@/effects/skillArt';
import { relocate } from '@/lib/pieceEffects';
import { restoreGame } from '@/lib/multiplayer/snapshot';
import { startGame } from '../helpers/game';

describe('技能特效', () => {
  it('背水沿真实落子方向显示，河界题字避开中兵', () => {
    const { state, move } = startGame('xiangyu', 'liubang');
    const from = { x: 4, y: 6 }, at = { x: 4, y: 4 };
    const crossed = move(from, at);
    expect(skillArt(state, crossed)).toMatchObject({
      id: 'xiangyu_beishui', color: 'red', announce: true, strikes: [{ from, at }], rank: 5,
    });
    const reply = move({ x: 0, y: 3 }, { x: 0, y: 4 });
    expect(skillArt(crossed, reply)).toBeUndefined();
    expect(skillArt(state, reply)).toBeUndefined();
    expect(skillArt(crossed, state)).toBeUndefined();
    expect(skillArt(state, { ...crossed, roundId: 99 })).toBeUndefined();
    expect(skillArt(crossed, restoreGame(JSON.parse(JSON.stringify(crossed))))).toBeUndefined();
  });

  it('河界两侧都有棋子时，题字优先避开技能落点', () => {
    const { state, move } = startGame('xiangyu', 'liubang');
    relocate(state, state.players[0].pieces[12], { x: 2, y: 5 });
    const crossed = move({ x: 4, y: 6 }, { x: 4, y: 4 });
    expect(skillArt(state, crossed)?.rank).toBe(5);
  });

  it('同将对弈时按实际发动方落印', () => {
    const { move } = startGame('xiangyu', 'xiangyu');
    const first = move({ x: 4, y: 6 }, { x: 4, y: 5 });
    const next = move({ x: 2, y: 3 }, { x: 2, y: 5 });
    expect(skillArt(first, next)).toMatchObject({ color: 'black', rank: 4, name: '背水' });
  });

  it('韩信连续点兵只出一次题字，每个落点都有兵印', () => {
    const { state, skill } = startGame('hanxin');
    const one = skill('hanxin_dianbing', { position: { x: 0, y: 5 } });
    const two = skill('hanxin_dianbing', { position: { x: 2, y: 5 } });
    expect(skillArt(state, one)).toMatchObject({ announce: true, strikes: [{ at: { x: 0, y: 5 } }] });
    expect(skillArt(one, two)).toMatchObject({ announce: false, strikes: [{ at: { x: 2, y: 5 } }] });
  });

  it('亲征只描出敌将横移的路径', () => {
    const { state, skill } = startGame('liubang');
    relocate(state, state.players[0].pieces[4], { x: 2, y: 8 });
    expect(skillArt(state, skill('liubang_qinzheng'))?.strikes).toEqual([
      { from: { x: 4, y: 0 }, at: { x: 2, y: 0 } },
    ]);
  });

  it('月下标明两枚棋子，归位时不重复宣告', () => {
    const { state, skill, move } = startGame('xiaohe', 'liubang');
    const lost = state.players[0].pieces[1];
    relocate(state, lost);
    const chosen = skill('xiaohe_yuexia', { pieceIds: ['red-cannon-9', lost.id] });
    expect(skillArt(state, chosen)?.strikes).toHaveLength(2);
    const returned = move({ x: 0, y: 3 }, { x: 0, y: 4 });
    expect(skillArt(chosen, returned)).toMatchObject({ announce: false, name: '月下', color: 'red' });
  });

  it('决胜标注将帅，舞剑标注双方被移除的棋子', () => {
    const zhang = startGame('zhangliang');
    expect(skillArt(zhang.state, zhang.skill('zhangliang_juesheng'))?.strikes).toEqual([{ at: { x: 4, y: 9 } }]);
    const { state, skill } = startGame('fankuai');
    const cut = skill('fankuai_wujian', { pieceIds: ['red-horse-7', 'black-horse-1'] });
    expect(skillArt(state, cut)?.strikes).toEqual(expect.arrayContaining([
      { at: { x: 1, y: 0 } }, { at: { x: 7, y: 9 } },
    ]));
  });

  it('花魂落在实际选中的同名子原位，跳过不显示', () => {
    const { move, skill, game } = startGame('liubang', 'yuji');
    move({ x: 0, y: 6 }, { x: 0, y: 5 });
    move({ x: 0, y: 3 }, { x: 0, y: 4 });
    move({ x: 0, y: 5 }, { x: 0, y: 4 });
    const lost = skill('yuji_zhongzhen', { pieceIds: ['black-pawn-15'] });
    expect(skillArt(lost, game.skipExtraMove(lost).newGameState!)).toBeUndefined();
    expect(skillArt(lost, skill('yuji_huahun', { position: { x: 8, y: 3 } }))).toMatchObject({
      name: '花魂', strikes: [{ at: { x: 8, y: 3 } }],
    });
  });
});
