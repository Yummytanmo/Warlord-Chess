import { describe, expect, it } from 'vitest';
import { skillVoice } from '@/audio/skillVoice';
import { lines } from '@/audio/voiceLines';
import { AVAILABLE_HEROES } from '@/lib/heroes';
import { restoreGame } from '@/lib/multiplayer/snapshot';
import { relocate } from '@/lib/pieceEffects';
import { startGame } from '../helpers/game';

describe('武将配音', () => {
  it('每位武将的将军语音只喊「将军」，出场和技能各有两句不同的台词', () => {
    const expected = AVAILABLE_HEROES.flatMap(hero => [hero.id, hero.id + '_check', ...hero.skills.map(s => s.id)]);
    expect(Object.keys(lines).sort()).toEqual(expected.sort());
    for (const [key, takes] of Object.entries(lines)) {
      if (key.endsWith('_check')) expect(takes).toEqual(['将军！']);
      else expect(new Set(takes).size).toBe(2);
    }
  });

  it('仅在技能真正改变走法时说话', () => {
    const normal = startGame('xiangyu');
    expect(skillVoice(normal.state, normal.move({ x: 1, y: 9 }, { x: 2, y: 7 }))).toBeUndefined();
    const blocked = startGame('xiangyu');
    expect(skillVoice(blocked.state, blocked.move({ x: 1, y: 9 }, { x: 3, y: 8 }))).toEqual(['xiangyu_bawang']);
    const river = startGame('xiangyu');
    expect(skillVoice(river.state, river.move({ x: 0, y: 6 }, { x: 0, y: 4 }))).toEqual(['xiangyu_beishui']);
    const palace = startGame('liubang');
    expect(skillVoice(palace.state, palace.move({ x: 3, y: 9 }, { x: 2, y: 8 }))).toEqual(['liubang_hongmen']);
    const king = startGame('liubang');
    relocate(king.state, king.state.players[0].pieces[4], { x: 3, y: 8 });
    expect(skillVoice(king.state, king.move({ x: 3, y: 8 }, { x: 2, y: 8 }))).toEqual(['liubang_genyi']);
  });

  it('只响应确认的单步，跳过、悔棋、重连和重开都不重播', () => {
    const { state, skill, move, game } = startGame('zhangliang');
    const extra = skill('zhangliang_juesheng');
    const moved = move({ x: 4, y: 9 }, { x: 4, y: 8 });
    const same = restoreGame(JSON.parse(JSON.stringify(moved)));
    expect(skillVoice(state, extra)).toEqual(['zhangliang_juesheng']);
    expect(skillVoice(extra, same)).toEqual(['zhangliang_yunchou']);
    expect(skillVoice(moved, game.skipExtraMove(moved).newGameState!)).toBeUndefined();
    expect(skillVoice(moved, extra)).toBeUndefined();
    expect(skillVoice(moved, same)).toBeUndefined();
    expect(skillVoice(state, moved)).toBeUndefined();
    expect(skillVoice(state, game.restartGame(moved.players))).toBeUndefined();
  });

  it('萧何强制再走一步只提示一次', () => {
    const { state, move } = startGame('xiaohe');
    const first = move({ x: 4, y: 9 }, { x: 4, y: 8 });
    expect(skillVoice(state, first)).toEqual(['xiaohe_baiye']);
    expect(skillVoice(first, move({ x: 4, y: 8 }, { x: 4, y: 7 }))).toBeUndefined();
  });

  it('韩信点兵只播一次，获得兵符另有台词', () => {
    const { state, skill } = startGame('hanxin');
    const first = skill('hanxin_dianbing', { position: { x: 0, y: 5 } });
    const second = skill('hanxin_dianbing', { position: { x: 2, y: 5 } });
    expect(skillVoice(state, first)).toEqual(['hanxin_dianbing', 0]);
    expect(skillVoice(first, second)).toBeUndefined();
    const game = startGame('hanxin');
    relocate(game.state, game.state.players[0].pieces[0], { x: 2, y: 5 });
    expect(skillVoice(game.state, game.move({ x: 2, y: 5 }, { x: 2, y: 3 }))).toEqual(['hanxin_yishan']);
  });

  it.each([['fankuai', 'fankuai_huzhu'], ['yuji', 'yuji_wenbie']])('吃将被阻止时用防守方 %s 的语音', (hero, voice) => {
    const { state, move } = startGame('liubang', hero);
    relocate(state, state.players[1].pieces[4], { x: 4, y: 1 });
    relocate(state, state.players[0].pieces[0], { x: 4, y: 2 });
    expect(skillVoice(state, move({ x: 4, y: 2 }, { x: 4, y: 1 }))).toEqual([voice]);
  });

  it('虞姬用尽最后两兵直接终局，仍播放刎别语音', () => {
    const { state, move } = startGame('liubang', 'yuji');
    for (const p of state.players[1].pieces.slice(13)) relocate(state, p);
    relocate(state, state.players[0].pieces[0], { x: 4, y: 2 });
    expect(skillVoice(state, move({ x: 4, y: 2 }, { x: 4, y: 0 }))).toEqual(['yuji_wenbie']);
  });

  it('按种花、开花和忠贞分支选台词，跳过种花不触发', () => {
    const { state, move, skill, game } = startGame('liubang', 'yuji');
    relocate(state, state.players[1].pieces[1], { x: 2, y: 2 });
    relocate(state, state.players[0].pieces[0], { x: 2, y: 4 });
    relocate(state, state.players[1].pieces[12], { x: 3, y: 3 });
    const hit = move({ x: 2, y: 4 }, { x: 2, y: 2 });
    const lost = skill('yuji_zhongzhen', { pieceIds: ['black-horse-7'] });
    expect(skillVoice(hit, lost)).toEqual(['yuji_zhongzhen', 0]);
    expect(skillVoice(lost, game.skipExtraMove(lost).newGameState!)).toBeUndefined();
    expect(skillVoice(lost, skill('yuji_huahun'))).toEqual(['yuji_huahun', 0]);
    move({ x: 0, y: 3 }, { x: 0, y: 4 });
    const ready = move({ x: 8, y: 6 }, { x: 8, y: 5 });
    const bloom = skill('yuji_huahun', { option: 'original' });
    expect(skillVoice(ready, bloom)).toEqual(['yuji_huahun', 1]);
    expect(skillVoice(bloom, skill('yuji_zhongzhen', { position: { x: 0, y: 2 } }))).toEqual(['yuji_zhongzhen', 1]);
  });
});
