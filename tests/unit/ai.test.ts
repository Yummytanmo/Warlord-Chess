import { afterEach, describe, expect, it, vi } from 'vitest';
import { actions } from '@/lib/ai/actions';
import { chooseAction, fallbackAction, pickMove } from '@/lib/ai/search';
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

// 录像中 27 秒的局面。刘邦已用亲征把黑将锁在 H1，红车刚横移到 F8。
function lockedKing() {
  const match = startGame('liubang', 'xiangyu');
  const play = (x: number, y: number, tx: number, ty: number) => match.move({ x, y }, { x: tx, y: ty });
  play(4, 9, 4, 8); play(1, 0, 3, 1);
  play(4, 8, 5, 8); play(7, 2, 4, 2);
  play(5, 8, 6, 8); play(4, 0, 4, 1);
  play(6, 8, 7, 8); play(4, 2, 4, 6);
  match.skill('liubang_qinzheng');
  play(4, 3, 4, 5);
  play(0, 9, 0, 8); play(1, 2, 1, 9);
  play(0, 8, 5, 8);
  return match;
}

describe('擂主防守', () => {
  it('亲征锁住黑将后，红方移炮露帅，黑将仍能飞将反吃', () => {
    const match = lockedKing();
    const king = { x: 7, y: 1 };
    expect(match.state.players[1].kingLocked).toBe(true);
    expect(match.game.getValidMoves(match.state.board.getPiece(king)!, match.state)).toEqual([]);
    match.move({ x: 1, y: 9 }, { x: 3, y: 9 });
    const check = match.move({ x: 7, y: 7 }, { x: 6, y: 7 });
    expect(check.inCheck).toBe(true);
    expect(match.game.isPlayerInCheck(check, RED)).toBe(true);
    expect(chooseAction(check, 'novice')).toEqual(move(7, 1, 7, 8));
    expect(match.move(king, { x: 7, y: 8 }).winner).toBe(BLACK);
  });

  it('即使限宽为 1，也保留不吃子的进车将军。项羽可越过马腿吃车解将', () => {
    const match = lockedKing();
    const { game } = match;
    const greedy = match.move({ x: 1, y: 9 }, { x: 3, y: 9 });
    expect(actions(game, greedy, 1)).toContainEqual(move(5, 8, 5, 1));
    const horse = greedy.board.getPiece({ x: 7, y: 0 })!;
    expect(game.getValidMoves(horse, greedy)).toContainEqual({ x: 5, y: 1 });
    const check = match.move({ x: 5, y: 8 }, { x: 5, y: 1 });
    expect(check.inCheck).toBe(true);
    const answer = move(7, 0, 5, 1);
    expect(actions(game, check, 1)).toContainEqual(answer);
    const reply = game.playAction(check, answer);
    if (!reply.success) throw Error(reply.error);
    expect(reply.state.moveHistory.at(-1)?.capturedPiece?.type).toBe('chariot');
    expect(game.isPlayerInCheck(reply.state, BLACK)).toBe(false);
  });

  it.each([...Object.keys(levels) as Difficulty[], 'fallback'] as const)('%s 在红车进来前先布防，即使抽到次选也能化解', difficulty => {
    const { game, state } = lockedKing();
    const original = JSON.stringify(state);
    const action = difficulty === 'fallback' ? fallbackAction(state) : chooseAction(state, difficulty, () => 0)!;
    expect(JSON.stringify(state)).toBe(original);
    const defense = game.playAction(state, action);
    if (!defense.success) throw Error(defense.error);
    expect(defense.state.currentPlayer).toBe(RED);
    const attack = game.playAction(defense.state, move(5, 8, 5, 1));
    if (!attack.success || !attack.state.inCheck) return;
    const reply = game.playAction(attack.state, chooseAction(attack.state, 'novice', () => 0)!);
    expect(reply.success && !game.isPlayerInCheck(reply.state, BLACK)).toBe(true);
  });

  it('对方有护主，不能靠反将取胜。计算超时或 Worker 不可用也得救帅', () => {
    const { game, state } = startGame('xiangyu', 'fankuai');
    relocate(state, state.players[0].pieces[0], { x: 4, y: 1 });
    relocate(state, state.players[1].pieces[0], { x: 4, y: 8 });
    state.inCheck = true;
    const clock = vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValue(5000);
    try {
      for (const action of [fallbackAction(state), chooseAction(state, 'master')]) {
        const result = game.playAction(state, action!);
        expect(result.success && !game.isPlayerInCheck(result.state, RED)).toBe(true);
      }
    } finally {
      clock.mockRestore();
    }
  });

  it.each([1, 2])('虞姬还剩 %i 兵时，防止被吃兵或因忠贞失去最后一兵', count => {
    const { game, state } = startGame('yuji', 'liubang');
    state.players[0].pieces.slice(11 + count).forEach(piece => relocate(state, piece));
    relocate(state, state.players[1].pieces[1], { x: 2, y: 5 });
    for (const action of [fallbackAction(state), chooseAction(state, 'novice', () => 0)]) {
      const result = game.playAction(state, action!);
      if (!result.success) throw Error(result.error);
      const pawns = result.state.players[0].pieces.filter(p => p.isAlive && p.type === 'pawn');
      expect(pawns).toHaveLength(count);
      expect(pawns.some(p => game.isPieceThreatened(result.state, p))).toBe(false);
    }
  });
});

describe('难度梯度', () => {
  const first = { action: move(1, 9, 2, 7), score: 400 };
  const second = { action: move(7, 9, 6, 7), score: 200 };
  it.each([
    ['novice', 2, .5], ['normal', 2, .2], ['hard', 4, .1], ['master', 6, 0],
  ] as const)('%s 只在分差不超过对应阈值时按概率选第二名', (level, depth, chance) => {
    const near = { ...second, score: first.score - levels[level].gap };
    expect(levels[level].depth).toBe(depth);
    expect(pickMove(first, near, level, () => chance)).toBe(first.action);
    expect(pickMove(first, near, level, () => 0)).toBe(chance ? second.action : first.action);
    if (chance) expect(pickMove(first, near, level, () => chance - .001)).toBe(second.action);
    expect(pickMove(first, { ...second, score: near.score - 1 }, level, () => 0)).toBe(first.action);
  });
});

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

  it('虞姬擂主为刎别选择两兵，同一对兵只搜索一次', () => {
    const { state, game, move } = startGame('liubang', 'yuji');
    relocate(state, state.players[0].pieces[0], { x: 4, y: 2 });
    const hit = move({ x: 4, y: 2 }, { x: 4, y: 0 });
    expect(actions(game, hit)).toHaveLength(10);
    const action = chooseAction(hit, 'novice');
    expect(action).toMatchObject({ type: 'skill', skillId: 'yuji_wenbie' });
    const result = game.playAction(hit, action!);
    if (!result.success) throw Error(result.error);
    expect(result.state.players[1].pieces.filter(p => p.isAlive && p.type === 'pawn')).toHaveLength(3);
    expect(result.state.currentPlayer).toBe(BLACK);
  });

  it('虞姬仍有三兵以上时，擂主不会飞将送掉自己的将帅', () => {
    const { state, game } = startGame('xiangyu', 'yuji');
    for (const side of state.players) relocate(state, side.pieces[13]);
    const fly = move(4, 9, 4, 0);
    expect(actions(game, state)).toContainEqual(fly);
    for (const action of [chooseAction(state, 'novice'), fallbackAction(state)]) {
      expect(action).toBeDefined();
      expect(action).not.toEqual(fly);
    }
  });

  it('虞姬剩两兵时，擂主能识别吃将获胜', () => {
    const { state, game } = startGame('liubang', 'yuji');
    state.players[1].pieces.slice(13).forEach(piece => relocate(state, piece));
    relocate(state, state.players[0].pieces[0], { x: 4, y: 2 });
    const action = chooseAction(state, 'normal');
    expect(action).toEqual(move(4, 2, 4, 0));
    expect(game.playAction(state, action!)).toMatchObject({ success: true, state: { winner: RED } });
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

  it('闯关不能越级、执黑或选新手，认输后不能换边', () => {
    const campaign = { ...settings, campaign: true };
    store().initializeGame();
    for (const difficulty of ['novice', 'hard', 'master'] as const) {
      store().startAiGame({ ...campaign, difficulty });
      expect(store().ai).toBeNull();
    }
    store().startAiGame({ ...campaign, color: BLACK });
    expect(store().ai).toBeNull();
    store().startAiGame(campaign);
    store().surrender();
    store().request('swap');
    expect(board().winner).toBe(BLACK);
    expect(store().ai).toEqual(campaign);
  });

  it('每局闯关只允许两次有效悔棋，重开恢复次数并清空棋谱', () => {
    store().startAiGame({ ...settings, campaign: true });
    const opening = board();
    store().request('undo');
    expect(store().campaignUndosLeft).toBe(2);
    const red = move(0, 6, 0, 5);
    const black = move(0, 3, 0, 4);
    expect(store().play(red)).toBe(true);
    const thinking = board();
    store().undoLastMove();
    expect(board()).toBe(opening);
    expect(store().campaignUndosLeft).toBe(1);
    expect(store().playAi(thinking, black)).toBe(false);
    expect(store().play(red)).toBe(true);
    expect(store().play(black)).toBe(false);
    expect(store().playAi(board(), black)).toBe(true);
    expect(store().canUndoMove()).toBe(true);
    store().request('undo');
    expect(board()).toBe(opening);
    expect(store().campaignLog).toEqual([]);
    expect(store().campaignUndosLeft).toBe(0);
    expect(store().play(red)).toBe(true);
    expect(store().playAi(board(), black)).toBe(true);
    const before = board();
    expect(store().canUndoMove()).toBe(false);
    store().request('undo');
    expect(board()).toBe(before);
    expect(store().campaignLog).toEqual([red, black]);
    store().request('restart');
    expect(store().campaignUndosLeft).toBe(2);
    expect(store().campaignLog).toEqual([]);
    expect(board().moveHistory).toEqual([]);
    expect(store().playAi(before, black)).toBe(false);
    store().startAiGame(settings);
    expect(store().play(red)).toBe(true);
    expect(store().campaignLog).toEqual([]);
  });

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
    expect(store().playAi(board(), move(4, 6, 4, 5))).toBe(true);
    if (board().turnState?.phase === 'end') expect(store().playAi(board(), { type: 'skip' })).toBe(true);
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

  it.each([false, true])('项羽吃马后，虞姬自动弃马、种花，再由玩家完成背水，悔棋撤销整轮（闯关 %s）', campaign => {
    store().startAiGame({ ...settings, campaign });
    expect(store().play(move(2, 6, 2, 4))).toBe(true);
    expect(store().playAi(board(), move(1, 0, 2, 2))).toBe(true);
    expect(store().play(move(2, 4, 2, 3))).toBe(true);
    expect(store().playAi(board(), {
      type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-pawn-15'] },
    })).toBe(true);
    expect(board().decisions?.[0].kind).toBe('plant');
    expect(store().playAi(board(), { type: 'skip' })).toBe(true);
    expect(store().play({ type: 'skip' })).toBe(true);
    expect(store().playAi(board(), move(8, 0, 8, 1))).toBe(true);
    const before = board();
    const log = store().campaignLog;
    expect(store().play(move(2, 3, 2, 2))).toBe(true);
    expect(board().turnOwner).toBe(RED);
    const discard = chooseAction(board(), 'novice');
    expect(discard).toEqual({ type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-horse-7'] } });
    expect(store().playAi(board(), discard!)).toBe(true);
    const plant = chooseAction(board(), 'novice', () => 0);
    expect(plant).toMatchObject({ type: 'skill', skillId: 'yuji_huahun' });
    expect(store().playAi(board(), plant!)).toBe(true);
    expect([{ x: 1, y: 0 }, { x: 7, y: 0 }]).toContainEqual(board().flowers?.[0].position);
    expect(store().selectedPiece?.id).toBe('red-pawn-12');
    expect(actions(new GameManager(), board()))
      .toEqual(expect.arrayContaining([move(2, 2, 3, 2), move(2, 2, 2, 1), { type: 'skip' }]));
    expect(store().validMoves).toContainEqual({ x: 1, y: 2 });
    expect(actions(new GameManager(), board())).toContainEqual(move(2, 2, 1, 2));
    expect(store().play(move(2, 2, 3, 2))).toBe(true);
    expect(store().playAi(board(), move(8, 1, 8, 0))).toBe(true);
    store().undoLastMove();
    expect(board()).toBe(before);
    if (campaign) {
      expect(log).toHaveLength(7);
      expect(store().campaignLog).toEqual(log);
      expect(store().campaignUndosLeft).toBe(1);
      store().undoLastMove();
      expect(store().campaignLog).toEqual(log.slice(0, 2));
      expect(store().campaignUndosLeft).toBe(0);
    }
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
    expect(store().picker?.id).toBe('yuji_huahun');
    expect(store().validMoves).toEqual([{ x: 8, y: 3 }]);
    store().pickSquare({ x: 8, y: 3 });
    expect(board().flowers?.[0].position).toEqual({ x: 8, y: 3 });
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
