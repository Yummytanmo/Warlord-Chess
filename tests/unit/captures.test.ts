import { afterEach, expect, it } from 'vitest';
import { checkCue } from '@/components/game/board/CheckEffect';
import { getAllHeroes } from '@/lib/heroes';
import { kingCapture } from '@/lib/kingCapture';
import { useGameStore } from '@/store/gameStore';
import { syncOnlineCapture, usePlayer } from '@/store/playerStore';
import { GamePhase, PieceType, PlayerColor } from '@/types/game';

const store = useGameStore.getState;
const battles = () => usePlayer.getState().battles;
const red = PlayerColor.RED, black = PlayerColor.BLACK;
afterEach(() => {
  useGameStore.setState(useGameStore.getInitialState(), true);
  usePlayer.setState(usePlayer.getInitialState(), true);
});

function move(x: number, y: number, tx: number, ty: number) {
  const action = { type: 'move' as const, from: { x, y }, to: { x: tx, y: ty } };
  const state = store().gameState!;
  expect(state.currentPlayer === store().playerColor ? store().play(action) : store().playAi(state, action)).toBe(true);
  return store().gameState!;
}

function facing(color: PlayerColor) {
  store().startAiGame({ color, heroId: color === red ? 'liubang' : 'xiangyu',
    boss: color === red ? 'xiangyu' : 'liubang', difficulty: 'normal' });
  move(4, 6, 4, 5);
  move(4, 3, 4, 4);
  move(4, 5, 4, 4);
  const before = move(0, 3, 0, 4);
  return { before, check: move(4, 4, 3, 4) };
}

it('七位武将各有独立的将军效果，定位受威胁的将帅，不在同步、悔棋或终局时重放', () => {
  const { before, check } = facing(black);
  const marks = getAllHeroes().map(hero => {
    check.players[0].hero = hero;
    const cue = checkCue(before, check);
    expect(cue?.position).toEqual({ x: 4, y: 0 });
    return cue?.mark.shape;
  });
  expect(new Set(marks).size).toBe(7);
  expect(checkCue(check, check)).toBeUndefined();
  expect(checkCue(check, before)).toBeUndefined();
  expect(checkCue(before, { ...check, gamePhase: GamePhase.GAME_OVER })).toBeUndefined();
});

it.each([red, black])('玩家执 %s，吃将后按人类回合回退，并撤销胜负与个人吃将次数', color => {
  facing(color);
  const won = move(4, 0, 4, 9);
  expect(kingCapture(won)?.type).toBe(PieceType.KING);
  expect(battles().games).toBe(1);
  expect(battles().captures.ai.king).toBe(color === black ? 1 : 0);
  expect(store().canUndoMove()).toBe(true);
  store().undoLastMove();
  expect(store().gameState).toMatchObject({ currentPlayer: color, gamePhase: GamePhase.PLAYING });
  expect(battles().games).toBe(0);
  expect(battles().captures.ai.king).toBe(0);
  if (color === black) {
    move(4, 0, 4, 9);
    expect(battles().captures.ai.king).toBe(1);
  }
});

it('联机只记录本人实际吃将，重复快照不重计，悔棋撤销，重走再计', () => {
  const { check } = facing(black);
  const end = move(4, 0, 4, 9);
  const key = 'a'.repeat(24);
  syncOnlineCapture(key, end, red);
  expect(battles().captures.online.king).toBe(0);
  syncOnlineCapture(key, end, black);
  syncOnlineCapture(key, end, black);
  expect(battles().captures.online.king).toBe(1);
  syncOnlineCapture(key, check, black);
  expect(battles().captures.online.king).toBe(0);
  syncOnlineCapture(key, end, black);
  expect(battles().captures.online.king).toBe(1);
});
