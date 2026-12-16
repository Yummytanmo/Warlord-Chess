import { afterEach, describe, expect, it } from 'vitest';
import { actions } from '@/lib/ai/actions';
import { chooseAction } from '@/lib/ai/search';
import { bosses, levels, type BoardAction, type Difficulty } from '@/lib/ai/settings';
import { GameManager } from '@/lib/gameManager';
import { restoreGame } from '@/lib/multiplayer/snapshot';
import { relocate } from '@/lib/pieceEffects';
import { useGameStore } from '@/store/gameStore';
import { GamePhase, PlayerColor } from '@/types/game';
import { startGame } from '../helpers/game';

const { RED, BLACK } = PlayerColor;
const move = (x: number, y: number, tx: number, ty: number): BoardAction =>
  ({ type: 'move', from: { x, y }, to: { x: tx, y: ty } });

describe('擂主选招', () => {
  for (const { id } of bosses) {
    it.each(Object.keys(levels) as Difficulty[])(id + ' 在 %s 能直接取胜，搜索不改变原局面', difficulty => {
      const { game, state } = startGame(id, id === 'xiangyu' ? 'liubang' : 'xiangyu');
      relocate(state, state.players[0].pieces[0], { x: 4, y: 1 });
      const before = JSON.stringify(state);
      const snapshot = restoreGame(JSON.parse(before));
      const action = chooseAction(snapshot, difficulty);
      expect(action).toEqual(move(4, 1, 4, 0));
      expect(JSON.parse(JSON.stringify(snapshot))).toEqual(JSON.parse(before));
      expect(game.playAction(state, action!)).toMatchObject({ success: true, state: { winner: RED } });
    });
  }

  it('刘邦用亲征拉将出宫，随后由对手行动', () => {
    const { game, state } = startGame('liubang');
    relocate(state, state.players[0].pieces[4], { x: 2, y: 8 });
    const action = chooseAction(state, 'novice', () => 0);
    expect(action).toMatchObject({ type: 'skill', skillId: 'liubang_qinzheng' });
    const result = game.playAction(state, action!);
    expect(result.success && result.state.players[1].kingLocked).toBe(true);
    expect(result.success && result.state.currentPlayer).toBe(BLACK);
  });

  it('虞姬剩一兵时，擂主能识别直接吃兵获胜', () => {
    const { state, game } = startGame('xiangyu', 'yuji');
    state.players[1].pieces.slice(12).forEach(piece => relocate(state, piece));
    relocate(state, state.players[0].pieces[11], { x: 0, y: 4 });
    const action = chooseAction(state, 'normal');
    expect(action).toEqual(move(0, 4, 0, 3));
    expect(game.playAction(state, action!)).toMatchObject({ success: true, state: { winner: RED } });
  });
});

const store = useGameStore.getState;
const board = () => store().gameState!;
const settings = { heroId: 'xiangyu', boss: 'yuji', difficulty: 'normal', color: RED } as const;

describe('本地 AI 对战', () => {
  afterEach(() => store().initializeGame());

  it.each(bosses)('$id 镜像局可以用双方视角开局，武将和技能各自独立', ({ id }) => {
    store().startAiGame({ ...settings, heroId: id, boss: id });
    expect(board().gamePhase).toBe(GamePhase.PLAYING);
    const [red, black] = board().players;
    expect([red.hero.id, black.hero.id]).toEqual([id, id]);
    expect(red.hero).not.toBe(black.hero);
    expect(red.hero.skills[0]).not.toBe(black.hero.skills[0]);
    store().surrender();
    store().request('swap');
    expect(store().ai).toMatchObject({ color: BLACK, heroId: id, boss: id });
    expect(store().playAi(board(), move(0, 6, 0, 5))).toBe(true);
    expect(board().currentPlayer).toBe(BLACK);
  });

  it('刘邦镜像局中，红方亲征不会消耗黑方的限定技', () => {
    store().startAiGame({ ...settings, heroId: 'liubang', boss: 'liubang' });
    relocate(board(), board().players[0].pieces[4], { x: 2, y: 8 });
    expect(store().play({ type: 'skill', skillId: 'liubang_qinzheng' })).toBe(true);
    expect(board().players.map(p => p.hero.skills.find(s => s.id === 'liubang_qinzheng')?.isUsed)).toEqual([true, false]);
    expect(board().players[1].kingLocked).toBe(true);
  });

  it('虞姬镜像局中，仅失子的黑方结算忠贞和花魂', () => {
    store().startAiGame({ ...settings, heroId: 'yuji' });
    expect(store().play(move(0, 6, 0, 5))).toBe(true);
    expect(store().playAi(board(), move(0, 3, 0, 4))).toBe(true);
    expect(store().play(move(0, 5, 0, 4))).toBe(true);
    expect(board().decisions).toMatchObject([{ kind: 'discard', color: BLACK }, { kind: 'plant', color: BLACK }]);
    expect(store().playAi(board(), {
      type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-pawn-15'] },
    })).toBe(true);
    expect(store().playAi(board(), { type: 'skill', skillId: 'yuji_huahun' })).toBe(true);
    expect(board().flowers).toMatchObject([{ color: BLACK, position: { x: 0, y: 3 } }]);
    expect(board().decisions).toBeUndefined();
  });

  it('项羽吃马后，虞姬自动弃马、种花，再由玩家完成背水，悔棋撤销整轮', () => {
    store().startAiGame(settings);
    expect(store().play(move(2, 6, 2, 4))).toBe(true);
    expect(store().playAi(board(), move(1, 0, 2, 2))).toBe(true);
    expect(store().play(move(2, 4, 2, 3))).toBe(true);
    expect(store().playAi(board(), {
      type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-pawn-15'] },
    })).toBe(true);
    expect(store().play({ type: 'skip' })).toBe(true);
    expect(store().playAi(board(), move(8, 0, 8, 1))).toBe(true);
    const before = board();
    expect(store().play(move(2, 3, 2, 2))).toBe(true);
    expect(board().turnOwner).toBe(RED);
    const discard = chooseAction(board(), 'novice');
    expect(discard).toEqual({ type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-horse-7'] } });
    expect(store().playAi(board(), discard!)).toBe(true);
    const plant = chooseAction(board(), 'novice', () => 0);
    expect(plant).toMatchObject({ type: 'skill', skillId: 'yuji_huahun' });
    expect(store().playAi(board(), plant!)).toBe(true);
    expect(board().flowers?.[0].position).toEqual({ x: 1, y: 0 });
    expect(store().selectedPiece?.id).toBe('red-pawn-12');
    expect(actions(new GameManager(), board()))
      .toEqual(expect.arrayContaining([move(2, 2, 3, 2), move(2, 2, 2, 1), { type: 'skip' }]));
    expect(store().validMoves).not.toContainEqual({ x: 1, y: 2 });
    expect(store().play(move(2, 2, 3, 2))).toBe(true);
    expect(store().playAi(board(), move(8, 1, 8, 0))).toBe(true);
    store().undoLastMove();
    expect(board()).toBe(before);
  });

  it('玩家不能替电脑行动，思考期间悔棋或重开会丢弃迟到的结果', () => {
    store().startAiGame(settings);
    const before = board();
    const red = move(0, 6, 0, 5);
    const black = move(0, 3, 0, 4);
    expect(store().playAi(before, red)).toBe(false);
    expect(store().play(red)).toBe(true);
    const pending = board();
    expect(store().play(black)).toBe(false);
    store().undoLastMove();
    expect(board()).toBe(before);
    expect(store().play(red)).toBe(true);
    expect(store().playAi(pending, black)).toBe(false);
    const again = board();
    store().request('restart');
    expect(store().playAi(again, black)).toBe(false);
    expect(board().moveHistory).toHaveLength(0);
  });

  it('电脑吃卒后等待玩家结算忠贞，玩家不能替电脑完成背水', () => {
    store().startAiGame({ ...settings, boss: 'xiangyu', heroId: 'yuji', color: BLACK });
    expect(store().playAi(board(), move(2, 6, 2, 4))).toBe(true);
    expect(store().play(move(1, 0, 2, 2))).toBe(true);
    expect(store().playAi(board(), move(2, 4, 2, 3))).toBe(true);
    expect(store().picker?.id).toBe('yuji_zhongzhen');
    expect(store().playAi(board(), {
      type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-pawn-15'] },
    })).toBe(false);
    store().pickSquare({ x: 8, y: 3 });
    expect(board().turnState?.sourceSkillId).toBe('xiangyu_beishui');
    expect(store().play({ type: 'skip' })).toBe(false);
    expect(store().playAi(board(), { type: 'skip' })).toBe(true);
    expect(board().currentPlayer).toBe(BLACK);
    store().undoLastMove();
    expect(board().moveHistory).toHaveLength(1);
  });

  it('执黑不能撤销擂主首手，认输后可交换先后手并重选', () => {
    store().startAiGame({ ...settings, color: BLACK });
    expect(store().playAi(board(), move(0, 6, 0, 5))).toBe(true);
    expect(store().canUndoMove()).toBe(false);
    store().request('restart');
    store().surrender();
    expect(board().winner).toBe(RED);
    store().request('swap');
    expect(store().ai).toEqual(settings);
    expect(board().players[0].hero.id).toBe('xiangyu');
    store().request('reselect');
    expect(board().gamePhase).toBe(GamePhase.HERO_SELECTION);
    store().initializeGame();
    expect(store().ai).toBeNull();
    expect(store().playerColor).toBeNull();
  });
});
