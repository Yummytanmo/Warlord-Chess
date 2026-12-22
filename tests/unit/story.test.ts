import { beforeEach, describe, expect, it } from 'vitest';
import { GameManager } from '@/lib/gameManager';
import { chapters, settleChapter, storyPosition } from '@/lib/story';
import { replayFrames, roundRecord } from '@/lib/replay';
import { achievements } from '@/lib/achievements';
import { readRecord } from '@/lib/ai/record';
import { chooseAction } from '@/lib/ai/search';
import { type BoardAction } from '@/lib/ai/settings';
import { GamePhase, PlayerColor, type GameState } from '@/types/game';
import { useGameStore } from '@/store/gameStore';
import { useLibrary, archive, recordLimit } from '@/store/library';
import { usePlayer } from '@/store/playerStore';

const { RED, BLACK } = PlayerColor;
const move = (x: number, y: number, a: number, b: number): BoardAction =>
  ({ type: 'move', from: { x, y }, to: { x: a, y: b } });
const skill = (skillId: string, ...pieceIds: string[]): BoardAction =>
  ({ type: 'skill', skillId, target: { pieceIds } });
const swap = skill('hanxin_yongbing', 'red-pawn-13', 'red-chariot-0');
const scripts: Record<string, BoardAction[]> = {
  hongmen: [skill('fankuai_wujian', 'red-horse-1', 'black-horse-1'), move(1,7,1,2)],
  chencang: [{ type: 'skill', skillId: 'hanxin_dianbing', target: { position: { x: 4, y: 5 } } }, move(4,8,4,0)],
  pengcheng: [move(3,1,4,1), move(4,1,4,0)],
  xingyang: [move(4,8,3,8), move(3,8,2,8)],
  jingxing: [move(4,2,4,1), { type: 'skip' }, move(4,1,4,0), swap],
  gaixia: [skill('zhangliang_juesheng'), move(4,9,4,8), move(1,7,4,7), move(4,7,4,0)],
};

describe('楚汉战役', () => {
  it.each(chapters)('$title 可按提示在期限内取胜，复盘逐帧一致', chapter => {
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
      if (state.currentPlayer === BLACK) play(chooseAction(state, 'normal')!);
      expect(state.gamePhase).toBe(GamePhase.PLAYING);
      expect(state.currentPlayer).toBe(RED);
      play(action);
    }
    expect(state.winner).toBe(RED);
    const record = roundRecord('test', state, actions, null, false, RED, chapter.id);
    const restored = replayFrames(JSON.parse(JSON.stringify(record)));
    const grids = (list: GameState[]) => list.map(frame => [frame.board.grid, frame.markers, frame.turnState, frame.winner]);
    expect(grids(restored)).toEqual(grids(frames));
  });

  const store = useGameStore.getState;
  beforeEach(() => {
    store().initializeGame();
    useLibrary.setState({ records: [], best: {}, studied: false });
  });
  it('锁关、失败重试、撤销和通关均不污染擂主统计与榜单', () => {
    const before = usePlayer.getState();
    store().startChapter(1);
    expect(store().chapter).toBeNull();
    store().startChapter(0);
    store().play(move(4,6,4,5));
    if (store().gameState?.turnState?.phase === 'end') store().play({ type: 'skip' });
    expect(store().gameState?.winner).toBe(BLACK);
    expect(useLibrary.getState().best).toEqual({});
    store().request('undo');
    expect(useLibrary.getState().records).toHaveLength(0);
    expect(store().replayActions).toEqual([]);
    for (const action of scripts.hongmen) expect(store().play(action)).toBe(true);
    expect(store().gameState?.winner).toBe(RED);
    expect(useLibrary.getState().best).toEqual({ hongmen: 1 });
    expect(useLibrary.getState().records).toHaveLength(1);
    store().request('restart');
    expect(store().gameState?.board.getAllPieces()).toHaveLength(10);
    store().surrender();
    store().startChapter(1);
    expect(store().chapter?.id).toBe('chencang');
    expect(usePlayer.getState()).toBe(before);
  });
  it('归档保留最近二十局，同局覆盖，观众不会自动存谱', () => {
    const game = new GameManager();
    const opening = game.createNewGame('classic');
    const actions = [move(0,6,0,5)];
    const next = game.playAction(opening, actions[0]);
    if (!next.success) throw Error(next.error);
    const end = { ...next.state, winner: RED, gamePhase: GamePhase.GAME_OVER };
    store().connectToRoom('test', null);
    store().updateGameState(end, [], actions, 'round');
    expect(store().replay?.actions).toEqual(actions);
    expect(replayFrames(store().replay!).at(-1)).toMatchObject({ gamePhase: GamePhase.GAME_OVER, winner: RED, endReason: '认输' });
    expect(useLibrary.getState().records).toHaveLength(0);
    store().connectToRoom('test', RED);
    store().updateGameState(end, [], actions, 'round');
    expect(useLibrary.getState().records).toHaveLength(1);
    store().updateGameState(opening, [], undefined, 'round');
    expect(useLibrary.getState().records).toHaveLength(0);
    store().disconnectFromRoom();
    for (let i = 0; i <= recordLimit; i++) archive(roundRecord(String(i), end, actions, null, true, RED));
    archive(roundRecord('2', end, actions, null, true, BLACK));
    expect(useLibrary.getState().records).toHaveLength(recordLimit);
    expect(useLibrary.getState().records[0]).toMatchObject({ id: '2', side: BLACK });
    expect(useLibrary.getState().records.some(r => r.id === '0')).toBe(false);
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
