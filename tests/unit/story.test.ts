// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { GameManager } from '@/lib/gameManager';
import { actions as legalActions } from '@/lib/ai/actions';
import { preparedReply, puzzles, puzzleThemes } from '@/lib/storyPuzzles';
import { chapters, drills, settleChapter, storyPosition, storyTurn } from '@/lib/story';
import { makeRecord, replayRecord } from '@/lib/gameRecord';
import { legacyGame } from '@/lib/replay';
import { achievements } from '@/lib/achievements';
import { readRecord } from '@/lib/ai/record';
import { chooseAction } from '@/lib/ai/search';
import { type BoardAction } from '@/lib/ai/settings';
import { GamePhase, PlayerColor, type GameState } from '@/types/game';
import { useGameStore } from '@/store/gameStore';
import { useLibrary, unlockedChapter } from '@/store/library';
import { useArchive, saveGame, archiveLimits } from '@/store/archive';
import { usePlayer } from '@/store/playerStore';

const { RED, BLACK } = PlayerColor;
const move = (x: number, y: number, a: number, b: number): BoardAction =>
  ({ type: 'move', from: { x, y }, to: { x: a, y: b } });
const skill = (skillId: string, ...pieceIds: string[]): BoardAction =>
  ({ type: 'skill', skillId, target: { pieceIds } });
const swap = skill('hanxin_yongbing', 'red-pawn-13', 'red-chariot-0');
const pass: BoardAction = { type: 'skip' };
const dance = skill('fankuai_wujian', 'red-horse-1', 'black-horse-1');
const scripts: Record<string, BoardAction[]> = {
  'hongmen-sacrifice': [move(0,5,0,0), pass, move(0,0,3,0), pass, dance, move(4,7,4,0)],
  'chencang-decoy': [move(4,5,4,1), skill('hanxin_yongbing', 'red-pawn-13', 'red-cannon-9'), move(2,6,2,0), move(2,0,3,0)],
  'pengcheng-horse': [move(3,3,1,2), move(1,2,2,0), move(2,3,2,2), move(2,2,2,1), move(1,0,3,0)],
  'xingyang-pin': [move(3,9,2,9), move(0,6,0,0), skill('liubang_qinzheng'), move(0,0,0,1), move(2,9,2,1)],
  'jingxing-relay': [move(0,5,5,5), skill('hanxin_yongbing', 'red-pawn-13', 'red-horse-1'), move(6,3,5,3),
    move(1,3,2,1), move(5,5,3,5), move(3,5,3,1)],
  'gaixia-battery': [move(8,5,8,0), move(0,0,2,1), move(8,0,6,0), skill('zhangliang_juesheng'),
    move(3,8,3,7), move(2,2,2,3), move(2,3,5,3), move(5,3,5,1)],
  'borrow-king': [move(0,4,0,0), skill('liubang_qinzheng'), move(3,1,3,0), move(0,0,5,0)],
  'patient-pawn': [move(3,5,5,5), move(4,4,5,4), pass, move(2,2,3,0), move(5,4,5,3), move(5,3,5,2), move(5,5,5,1)],
  'twin-cannons': [move(3,8,4,8), skill('hanxin_yongbing', 'red-pawn-13', 'red-cannon-10'), move(6,4,3,4),
    move(3,3,3,2), move(6,3,3,3), move(3,4,3,1)],
  'sword-relief': [skill('fankuai_wujian', 'red-chariot-0', 'black-chariot-0'), move(4,4,6,3), move(6,3,7,1),
    move(8,6,8,1), move(7,1,5,0)],
  'edge-pawn': [move(3,7,5,7), move(3,1,3,0), move(3,0,4,0), move(5,7,5,6), move(6,0,5,2)],
  'double-command': [skill('zhangliang_juesheng'), move(4,9,4,8), move(1,0,1,3), move(4,8,4,7), move(1,3,5,3),
    move(4,7,4,8), move(2,4,3,2), move(5,3,3,3), move(3,3,3,0)],
  hongmen: [skill('fankuai_wujian', 'red-horse-1', 'black-horse-1'), move(1,7,1,2)],
  chencang: [{ type: 'skill', skillId: 'hanxin_dianbing', target: { position: { x: 4, y: 5 } } }, move(4,8,4,0)],
  pengcheng: [move(3,1,4,1), move(4,1,4,0)],
  xingyang: [move(4,8,3,8), move(3,8,2,8)],
  jingxing: [move(4,2,4,1), { type: 'skip' }, move(4,1,4,0), swap],
  gaixia: [skill('zhangliang_juesheng'), move(4,9,4,8), move(1,7,4,7), move(4,7,4,0)],
};

describe('测试版旧棋谱迁移', () => {
  const localId = () => 'a'.repeat(24);

  it('保留已判和的经典终局，使用相同行棋记录的新对局仍可继续', () => {
    const cycle = [move(0,9,0,8), move(0,0,0,1), move(0,8,0,9), move(0,1,0,0)];
    const { record } = legacyGame({
      id: 'classic', at: 1000, mode: 'classic', source: 'local', heroes: ['', ''],
      actions: [...cycle, ...cycle, ...cycle], reason: '连续三次循环',
    }, localId)!;
    expect(replayRecord(record)!.frames.at(-1)).toMatchObject({
      gamePhase: GamePhase.GAME_OVER, endReason: '连续三次循环',
    });
    expect(replayRecord({ ...record, end: undefined })!.frames.at(-1)?.gamePhase).toBe(GamePhase.PLAYING);
  });

  it('执黑挑战 AI 认输时，按原阵营恢复玩家武将、对手与胜方', () => {
    const { record, ai } = legacyGame({
      id: 'ai', at: 1000, mode: 'warlord', source: 'ai', heroes: ['xiangyu', 'liubang'],
      actions: [move(0,6,0,5)], side: BLACK, difficulty: 'normal', winner: RED, reason: '认输',
    }, localId)!;
    expect(ai).toMatchObject({ color: BLACK, heroId: 'liubang', boss: 'xiangyu', difficulty: 'normal' });
    expect(replayRecord(record)!.frames.at(-1)).toMatchObject({ winner: RED, endReason: '黑方认输' });
  });
});

describe('楚汉战役', () => {
  it.each(chapters)('$title 可在期限内取胜，复盘逐帧一致', chapter => {
    const game = new GameManager();
    let state = storyPosition(game, chapter);
    expect(state.board.getAllPieces()).toHaveLength(chapter.red.length + chapter.black.length);
    const frames: GameState[] = [state];
    const actions: BoardAction[] = [];
    function play(action: BoardAction) {
      const next = game.playAction(state, action);
      if (!next.success) throw Error(JSON.stringify(action) + next.error);
      state = next.state;
      settleChapter(chapter, state);
      frames.push(state);
      actions.push(action);
    }
    for (const action of scripts[chapter.id]) {
      if (state.currentPlayer === BLACK) {
        const reply = chapter.puzzle ? preparedReply(chapter.puzzle, actions) : chooseAction(state, 'normal');
        expect(reply).toBeDefined();
        play(reply!);
      }
      expect(state.gamePhase).toBe(GamePhase.PLAYING);
      expect(state.currentPlayer).toBe(RED);
      play(action);
    }
    expect(state.winner).toBe(RED);
    expect(storyTurn(state)).toBe(chapter.turns);
    const record = makeRecord(state, actions, chapter.id);
    const restored = replayRecord(JSON.parse(JSON.stringify(record)))!.frames;
    const grids = (list: GameState[]) => list.map(frame => [frame.board.grid, frame.markers, frame.turnState, frame.winner]);
    expect(grids(restored)).toEqual(grids(frames));
  });

  it.each(puzzles)('$title 主线每次应招后，在收官回合前均不能一回合取胜', chapter => {
    const game = new GameManager();
    let state = storyPosition(game, chapter);
    // Enumerate a complete turn, including optional skills and chained actions.
    function winsThisTurn(s: GameState): boolean {
      if (s.winner || s.currentPlayer === BLACK) return s.winner === RED;
      return legalActions(game, s).some(action => {
        const next = game.playAction(s, action);
        return next.success && winsThisTurn(next.state);
      });
    }
    const line = chapter.puzzle.defense;
    for (const turn of line) {
      expect(winsThisTurn(state)).toBe(false);
      for (const action of turn) {
        if (state.currentPlayer === BLACK && (chapter.puzzle.theme >= 2 || turn === line.at(-1))) {
          // In the new chapters only the prepared reply can delay the finish.
          // On the final turn every legal defense loses, including a countercheck.
          for (const defense of legalActions(game, state)) {
            const reply = game.playAction(state, defense);
            if (!reply.success) throw Error(reply.error);
            if (turn !== line.at(-1) && !winsThisTurn(reply.state)) {
              expect(defense).toEqual(action);
            } else if (turn === line.at(-1)) expect(winsThisTurn(reply.state), JSON.stringify(defense)).toBe(true);
          }
        }
        const next = game.playAction(state, action);
        if (!next.success) throw Error(next.error);
        state = next.state;
      }
      expect(state.currentPlayer).toBe(RED);
    }
    expect(winsThisTurn(state)).toBe(true);
  });

  const store = useGameStore.getState;
  const games = () => useArchive.getState().games;
  beforeEach(() => {
    store().initializeGame();
    useLibrary.setState({ best: {}, studied: false });
    useArchive.setState({ games: [] });
  });
  it('旧版六关保留旧成就和关号，新增两章顺次解锁，全部演练完成后解锁知行合一', () => {
    expect(new Set(chapters.map(c => c.id)).size).toBe(chapters.length);
    expect(puzzleThemes.map(t => t.levels.map(c => c.puzzle.number))).toEqual([
      ['1-1', '1-2', '1-3'], ['2-1', '2-2', '2-3'], ['3-1', '3-2', '3-3'], ['4-1', '4-2', '4-3'],
    ]);
    const progress = (n: number) => Object.fromEntries(chapters.slice(0, n).map(c => [c.id, 7]));
    const earned = (n: number) => achievements(readRecord(), {}, progress(n), false).filter(b => b.earned).map(b => b.name);
    useLibrary.setState({ best: progress(6) });
    expect(unlockedChapter(6)).toBe(true);
    expect(unlockedChapter(7)).toBe(false);
    store().startChapter(9);
    expect(store().chapter).toBeNull();
    expect(earned(6)).toEqual(['鸿门解围', '天下归一', '破阵无双']);
    expect(earned(9)).toEqual([...earned(6), '炮火连营']);
    expect(earned(12)).toEqual([...earned(9), '绝处逢生']);
    expect(earned(17)).toEqual(earned(12));
    expect(earned(18)).toEqual([...earned(12), '知行合一']);
    for (const level of puzzleThemes[3].levels) expect(storyPosition(new GameManager(), level).inCheck).toBe(true);
  });

  it('演练不解锁残局，偏离主线后按实际棋局判胜，悔棋撤销记录', () => {
    useLibrary.setState({ best: Object.fromEntries(drills.map(d => [d.id, 1])) });
    store().startChapter(1);
    expect(store().chapter).toBeNull();
    store().startChapter(0);
    expect(store().ai?.difficulty).toBe('master');
    expect(store().play(move(0,5,0,0))).toBe(true);
    expect(store().play(pass)).toBe(true);
    // If Black blunders instead of interposing the cannon, Red can win early.
    expect(store().playAi(store().gameState!, move(4,1,3,2))).toBe(true);
    expect(preparedReply(puzzles[0].puzzle, store().actions)).toBeUndefined();
    expect(store().play(move(0,0,4,0))).toBe(true);
    expect(store().gameState?.winner).toBe(RED);
    expect(useLibrary.getState().best[puzzles[0].id]).toBeTruthy();
    store().request('undo');
    expect(store().gameState?.gamePhase).toBe(GamePhase.PLAYING);
    expect(games()).toHaveLength(1);
    expect(games()[0].record.end).toBeUndefined();
  });

  it('鸿门若先舞剑撤马，黑将可亲自吃车，留士堵住飞将线', () => {
    store().startChapter(0);
    expect(store().play(dance)).toBe(true);
    expect(store().play(move(0,5,0,0))).toBe(true);
    expect(preparedReply(puzzles[0].puzzle, store().actions)).toBeUndefined();
    expect(store().playAi(store().gameState!, move(3,4,3,0))).toBe(true);
    expect(store().play(move(0,0,3,0))).toBe(true);
    expect(store().playAi(store().gameState!, move(4,0,3,0))).toBe(true);
    expect(store().play(move(4,7,4,0))).toBe(false);
    expect(store().play(move(4,7,4,8))).toBe(true);
    expect(store().gameState?.winner).toBe(BLACK);
  });

  it('最后回合保留技能窗口，结束回合才判负，可以悔棋改走', () => {
    store().startChapter(0);
    const puzzle = puzzles[0].puzzle;
    for (const turn of puzzle.defense) {
      for (const action of turn.slice(0, -1)) expect(store().play(action)).toBe(true);
      expect(store().playAi(store().gameState!, turn.at(-1)!)).toBe(true);
    }
    expect(store().play(move(4,7,4,8))).toBe(true);
    expect(store().gameState?.gamePhase).toBe(GamePhase.PLAYING);
    expect(store().play(pass)).toBe(true);
    expect(store().gameState).toMatchObject({ winner: BLACK, endReason: '回合用尽' });
    expect(useLibrary.getState().best).toEqual({});
    store().request('undo');
    expect(store().gameState?.gamePhase).toBe(GamePhase.PLAYING);
  });

  it('锁关、失败重试、撤销和通关均不污染擂主统计与榜单', () => {
    const before = usePlayer.getState();
    store().startChapter(chapters.indexOf(drills[1]));
    expect(store().chapter).toBeNull();
    store().startChapter(chapters.indexOf(drills[0]));
    store().play(move(4,6,4,5));
    if (store().gameState?.turnState?.phase === 'end') store().play({ type: 'skip' });
    expect(store().gameState?.winner).toBe(BLACK);
    expect(useLibrary.getState().best).toEqual({});
    store().request('undo');
    expect(games()).toHaveLength(1);
    expect(games()[0].record.end).toBeUndefined();
    expect(store().actions).toEqual([]);
    for (const action of scripts.hongmen) expect(store().play(action)).toBe(true);
    expect(store().gameState?.winner).toBe(RED);
    expect(useLibrary.getState().best).toEqual({ hongmen: 1 });
    expect(games()).toHaveLength(1);
    expect(games()[0].record.end?.winner).toBe(RED);
    store().request('restart');
    expect(store().gameState?.board.getAllPieces()).toHaveLength(10);
    store().surrender();
    store().startChapter(chapters.indexOf(drills[1]));
    expect(store().chapter?.id).toBe('chencang');
    expect(usePlayer.getState()).toBe(before);
  });
  it('战役存档能在技能使用后恢复原布阵，完成后记录战果，复盘不触发通关', () => {
    store().startChapter(chapters.indexOf(drills[0]));
    expect(store().play(dance)).toBe(true);
    const saved = games()[0];
    expect(saved.record.end).toBeUndefined();
    store().initializeGame();
    expect(store().resumeGame(saved.id)).toBe(true);
    expect(store().chapter?.id).toBe('hongmen');
    expect(store().gameState?.board.getAllPieces()).toHaveLength(8);
    expect(store().entries[0].title).toBe('舞剑');
    expect(store().play(move(1,7,1,2))).toBe(true);
    expect(games()).toHaveLength(1);
    expect(games()[0].id).toBe(saved.id);
    expect(games()[0].record.end?.endReason).toBe('战役目标达成');
    useLibrary.setState({ best: {} });
    const frames = replayRecord(games()[0].record)!.frames;
    expect(frames.map(frame => frame.board.getAllPieces().length)).toEqual([10, 8, 7]);
    expect(useLibrary.getState().best).toEqual({});
  });

  it('归档使用新版上限，同局覆盖，观众能复盘但不自动存谱', () => {
    const game = new GameManager();
    const opening = game.createNewGame('classic');
    const actions = [move(0,6,0,5)];
    const next = game.playAction(opening, actions[0]);
    if (!next.success) throw Error(next.error);
    const end = { ...next.state, winner: RED, gamePhase: GamePhase.GAME_OVER };
    const round = 'abcd'.repeat(6);
    store().connectToRoom('test', null);
    store().updateGameState(end, [], actions, round);
    expect(store().actions).toEqual(actions);
    const record = makeRecord(end, store().actions);
    expect(replayRecord(record)!.frames.at(-1)).toMatchObject({
      gamePhase: GamePhase.GAME_OVER, winner: RED, endReason: '黑方认输',
    });
    expect(games()).toHaveLength(0);
    store().connectToRoom('test', RED);
    store().updateGameState(end, [], actions, round);
    expect(games()).toHaveLength(1);
    store().updateGameState(opening, [], undefined, round);
    expect(games()).toHaveLength(0);
    store().disconnectFromRoom();
    const id = (i: number) => i.toString(16).padStart(24, '0');
    for (let i = 0; i <= archiveLimits.finished; i++) saveGame({ id: id(i), record, onlineSide: RED });
    saveGame({ id: id(2), record: { ...record, end: { endReason: '协议和棋' } }, onlineSide: BLACK });
    expect(games()).toHaveLength(archiveLimits.finished);
    expect(games()[0]).toMatchObject({ id: id(2), onlineSide: BLACK });
    expect(games().some(g => g.id === id(0))).toBe(false);
  });
  it('成就兼容已有战绩，观战和同屏不累计个人吃将', () => {
    const stats = readRecord();
    stats.captures.local.pawn = 1;
    stats.captures.online.cannon = 1;
    stats.best = 3;
    const badges = achievements(stats, { 'liubang/xiangyu/master': 3 }, { hongmen: 1 }, true);
    expect(badges.filter(b => b.earned).map(b => b.name)).toEqual([
      '初露锋芒', '势如破竹', '力拔山兮', '隔山打将', '棋逢对手', '温故知新', '鸿门解围',
    ]);
  });
});
