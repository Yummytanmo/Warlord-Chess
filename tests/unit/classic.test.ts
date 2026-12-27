import { describe, expect, it } from 'vitest';
import { GameManager } from '@/lib/gameManager';
import { GamePhase, PieceType as P, PlayerColor, type GameState } from '@/types/game';
import { kingCapture, undoable } from '@/lib/kingCapture';
import { checkCue } from '@/components/game/board/CheckEffect';
import { checkAttacker, checkTheme } from '@/effects/checkCue';
import { gameSounds } from '@/audio/gameAudio';
import { getHeroById } from '@/lib/heroes';
import { restoreGame } from '@/lib/multiplayer/snapshot';

const red = PlayerColor.RED;
const black = PlayerColor.BLACK;
const game = new GameManager();
type Square = [number, number];
const at = ([x, y]: Square) => ({ x, y });

function position(...pieces: [PlayerColor, P, number, number][]) {
  const state = game.createNewGame('classic');
  state.board.clear();
  for (const player of state.players) player.pieces = [];
  pieces.forEach(([color, type, x, y], index) => {
    const piece = { id: String(index), color, type, position: { x, y }, isAlive: true };
    state.board.setPiece(piece.position, piece);
    state.players.find(p => p.color === color)!.pieces.push(piece);
  });
  return state;
}

function play(state: GameState, from: Square, to: Square) {
  const result = game.playMove(state, at(from), at(to));
  if (!result.success) throw new Error(result.error);
  return result.state;
}

function illegal(state: GameState, from: Square, to: Square) {
  const before = JSON.stringify(state);
  expect(game.getValidMoves(state.board.getPiece(at(from))!, state)).not.toContainEqual(at(to));
  expect(game.playMove(state, at(from), at(to)).success).toBe(false);
  expect(JSON.stringify(state)).toBe(before);
}

describe('经典象棋', () => {
  it('标准开局有 44 种红方走法，拒绝选将、技能和跳过，悔棋、重开仍为经典规则', () => {
    const state = game.createNewGame('classic');
    expect(state.gamePhase).toBe(GamePhase.PLAYING);
    expect(state.board.getAllPieces()).toHaveLength(32);
    expect(state.players[0].pieces.flatMap(p => game.getValidMoves(p, state))).toHaveLength(44);
    expect(game.selectHero(state, 'player1', getHeroById('xiangyu')!).players[0].hero.id).toBe('');
    expect(game.playAction(state, { type: 'skill', skillId: 'fankuai_wujian' }).success).toBe(false);
    expect(game.playAction(state, { type: 'skip' }).success).toBe(false);
    illegal(state, [1, 9], [3, 8]); // 蹩马腿
    illegal(state, [4, 6], [4, 4]); // 没有背水
    const next = play(state, [1, 9], [2, 7]);
    expect(next.currentPlayer).toBe(black);
    expect(game.undoLastMove(next)).toBe(state);
    expect(game.restartGame(next.players, next.mode)).toMatchObject({ mode: 'classic', moveHistory: [], currentPlayer: red });
  });

  it('挡将子不能平移，帅不能主动照面或飞将', () => {
    const state = position([red, P.KING, 4, 9], [black, P.KING, 4, 0], [red, P.CHARIOT, 4, 8]);
    illegal(state, [4, 8], [3, 8]);
    illegal(state, [4, 8], [4, 0]);
    expect(play(state, [4, 8], [4, 7]).inCheck).toBe(true);
    illegal(position([red, P.KING, 3, 9], [black, P.KING, 4, 0]), [3, 9], [4, 9]);
    illegal(position([red, P.KING, 4, 9], [black, P.KING, 4, 0]), [4, 9], [4, 0]);
  });

  it('检查走后局面，禁止送将、移开遮挡、垫炮架和放开马腿', () => {
    const danger = (type: P, x: number, y: number) => position(
      [red, P.KING, 4, 9], [black, P.KING, 5, 0], [black, type, x, y], [red, P.CHARIOT, 4, 8]);
    illegal(danger(P.CHARIOT, 3, 3), [4, 9], [3, 9]);
    illegal(danger(P.CHARIOT, 4, 4), [4, 8], [3, 8]);
    illegal(danger(P.PAWN, 3, 8), [4, 9], [3, 9]);
    illegal(position([red, P.KING, 4, 9], [black, P.KING, 5, 0],
      [black, P.CANNON, 4, 2], [red, P.CHARIOT, 3, 7]), [3, 7], [4, 7]);
    illegal(position([red, P.KING, 4, 9], [black, P.KING, 5, 0],
      [black, P.HORSE, 3, 7], [red, P.CHARIOT, 3, 8]), [3, 8], [2, 8]);
  });

  it('被将时必须应将，可以挡车、吃攻击子、撤炮架或蹩马腿', () => {
    const state = position([red, P.KING, 4, 9], [black, P.KING, 3, 0],
      [black, P.CHARIOT, 4, 5], [red, P.CHARIOT, 2, 5], [red, P.CHARIOT, 5, 8]);
    illegal(state, [2, 5], [3, 5]); // 反将也要解将
    expect(play(state, [5, 8], [4, 8]).currentPlayer).toBe(black);
    expect(play(state, [2, 5], [4, 5]).moveHistory[0].capturedPiece?.type).toBe(P.CHARIOT);
    const cannon = position([red, P.KING, 4, 9], [black, P.KING, 3, 0],
      [black, P.CANNON, 4, 1], [red, P.CHARIOT, 4, 5]);
    expect(play(cannon, [4, 5], [5, 5]).currentPlayer).toBe(black);
    const horse = position([red, P.KING, 4, 9], [black, P.KING, 3, 0],
      [black, P.HORSE, 3, 7], [red, P.CHARIOT, 1, 8]);
    expect(play(horse, [1, 8], [3, 8]).currentPlayer).toBe(black);
  });

  it('将死和困毙均判无路可走一方负，保留两将与悔棋，不增加吃将次数', () => {
    for (const mate of [true, false]) {
      const before = position([red, P.KING, 3, 9], [black, P.KING, 4, 0],
        [red, P.CHARIOT, 5, 5], [red, P.CHARIOT, 0, 2]);
      // 帅控三路，车控五路。第二辆车平中将死，进一封住将门则困毙。
      const after = play(before, [0, 2], mate ? [4, 2] : [0, 1]);
      expect(after).toMatchObject({ gamePhase: GamePhase.GAME_OVER, winner: red,
        endReason: mate ? '黑方被将死' : '黑方被困毙', inCheck: mate });
      expect(after.board.getPiece(at([4, 0]))?.type).toBe(P.KING);
      expect(!!checkCue(before, after)).toBe(mate);
      expect(gameSounds(before, after, null, false).some(([key]) => key === 'check')).toBe(mate);
      expect(kingCapture(after)).toBeUndefined();
      expect(undoable(after)).toBe(true);
      expect(game.undoLastMove(after)).toBe(before);
    }
  });

  it('吃掉最后的攻子后仍可继续走将帅士象', () => {
    const before = position([red, P.KING, 4, 9], [black, P.KING, 3, 0], [red, P.ADVISOR, 3, 9],
      [black, P.ELEPHANT, 2, 0], [black, P.HORSE, 4, 8]);
    const after = play(before, [3, 9], [4, 8]);
    expect(after.moveHistory[0].capturedPiece?.type).toBe(P.HORSE);
    expect(after.gamePhase).toBe(GamePhase.PLAYING);
    expect(after.endReason).toBeUndefined();
    expect(play(after, [3, 0], [3, 1]).currentPlayer).toBe(red);
  });

  it('还原快照后单方长将仍判负，普通往复三次后继续行棋', () => {
    for (const checking of [false, true]) {
      let state = position([red, P.KING, 5, 9], [black, P.KING, 4, 0],
        [red, P.CHARIOT, checking ? 3 : 0, 4]);
      for (let i = 0; i < 3; i++) {
        const x = checking ? 3 : 0;
        state = play(state, [x, 4], [x + 1, 4]);
        state = play(state, [4, 0], [3, 0]);
        state = restoreGame(JSON.parse(JSON.stringify(state)));
        state = play(state, [x + 1, 4], [x, 4]);
        expect(state.gamePhase).toBe(GamePhase.PLAYING);
        state = play(state, [3, 0], [4, 0]);
      }
      if (checking) {
        expect(state).toMatchObject({ gamePhase: GamePhase.GAME_OVER, winner: black, endReason: '红方长将' });
      } else {
        expect(state.gamePhase).toBe(GamePhase.PLAYING);
        expect(state.endReason).toBeUndefined();
        expect(play(state, [0, 4], [0, 3]).currentPlayer).toBe(black);
      }
    }
  });

  it('连续 120 手未吃子仍可行棋，超过武将模式 200 手也不判和', () => {
    let state = game.createNewGame('classic');
    for (let i = 0; i < 50; i++) {
      state = play(state, [1, 9], [2, 7]);
      state = play(state, [1, 0], [2, 2]);
      state = play(state, [2, 7], [1, 9]);
      state = play(state, [2, 2], [1, 0]);
      expect(state.gamePhase).toBe(GamePhase.PLAYING);
    }
    expect(state.moveHistory).toHaveLength(200);
    expect(state.moveHistory.some(move => move.capturedPiece)).toBe(false);
    expect(play(state, [0, 6], [0, 5]).gamePhase).toBe(GamePhase.PLAYING);
  });

  it('双方沿用将军语音与特效主题，悔棋不重播', () => {
    for (const side of [red, black]) {
      const before = position([red, P.KING, side === red ? 5 : 4, 9], [black, P.KING, side === red ? 4 : 5, 0], [side, P.CHARIOT, 0, 4]);
      before.currentPlayer = side;
      const after = play(before, [0, 4], [4, 4]);
      const attacker = checkAttacker(before, after)!;
      expect(attacker.hero.id).toBe('');
      expect(checkTheme(attacker)).toBe(side === red ? 'xiangyu' : 'liubang');
      expect(checkCue(before, after)?.position).toEqual(side === red ? at([4, 0]) : at([4, 9]));
      expect(gameSounds(before, after, null, false)).toContainEqual(['check', .24]);
      expect(checkCue(after, before)).toBeUndefined();
    }
  });
});
