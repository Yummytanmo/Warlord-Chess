import { relocate } from '@/lib/pieceEffects';
import { describe, expect, it } from 'vitest';
import { gameSounds } from '@/audio/gameAudio';
import { checkAttacker } from '@/effects/checkCue';
import { GamePhase, PlayerColor } from '@/types/game';
import { startGame } from '../helpers/game';

describe('game audio', () => {
  it('schedules a landing only on confirmed moves, without replaying snapshots', () => {
    const game = startGame('liubang');
    const before = game.state;
    const after = game.move({ x: 0, y: 6 }, { x: 0, y: 5 });
    expect(gameSounds(before, after, null, false)).toEqual([['move', .14]]);
    expect(gameSounds(before, after, PlayerColor.BLACK, true)).toEqual([['move', 0]]);
    expect(gameSounds(after, { ...after }, null, false)).toEqual([]);
    expect(gameSounds(after, before, null, false)).toEqual([['undo']]);
  });

  it('distinguishes a cannon capture from a normal landing', () => {
    const game = startGame('liubang');
    const before = game.state;
    const after = game.move({ x: 1, y: 7 }, { x: 1, y: 0 });
    expect(gameSounds(before, after, null, false)).toEqual([['capture', .085]]);
  });

  it('distinguishes a rematch from undoing the first move and a skipped extra move', () => {
    const game = startGame('zhangliang');
    const before = game.state;
    const extra = game.move({ x: 4, y: 9 }, { x: 4, y: 8 });
    expect(gameSounds(before, extra, null, false)).toEqual([['move', .14], ['skill', .2]]);
    const skipped = game.game.skipExtraMove(extra).newGameState!;
    expect(gameSounds(skipped, game.game.undoLastMove(skipped)!, null, false)).toEqual([['undo']]);
    expect(gameSounds(extra, before, null, false)).toEqual([['undo']]);
    const restart = game.game.restartGame(extra.players);
    expect(gameSounds(extra, restart, null, false)).toEqual([['start']]);
    expect(gameSounds(restart, { ...restart }, null, false)).toEqual([]);
  });

  it('handles consecutive summons with identical notices, swaps and undo without another move', () => {
    const game = startGame('hanxin');
    const first = game.skill('hanxin_dianbing', { position: { x: 0, y: 5 } });
    const second = game.skill('hanxin_dianbing', { position: { x: 1, y: 5 } });
    expect(gameSounds(first, second, null, false)).toEqual([['summon']]);
    expect(gameSounds(second, first, null, false)).toEqual([['undo']]);
    const ids = [5, 9].map(y => second.board.getPiece({ x: 0, y })!.id);
    const ended = game.move({ x: 1, y: 9 }, { x: 2, y: 7 });
    const swapped = game.skill('hanxin_yongbing', { pieceIds: ids });
    expect(gameSounds(ended, swapped, null, false)).toEqual([['shift']]);
    expect(gameSounds(swapped, { ...swapped }, null, false)).toEqual([]);
    expect(gameSounds(swapped, ended, null, false)).toEqual([['undo']]);
  });

  it('plays the check warning after the landing and only once', () => {
    const game = startGame('zhangliang', 'hanxin');
    relocate(game.state, game.state.board.getPiece({ x: 4, y: 3 })!);
    game.move({ x: 4, y: 9 }, { x: 4, y: 8 });
    const before = game.game.skipExtraMove(game.state).newGameState!;
    game.state = before;
    const after = game.move({ x: 1, y: 2 }, { x: 4, y: 2 });
    expect(checkAttacker(before, after)?.hero.id).toBe('hanxin');
    expect(gameSounds(before, after, null, false)).toEqual([['move', .14], ['check', .24]]);
    expect(gameSounds(after, { ...after }, null, false)).toEqual([]);
    expect(checkAttacker(after, before)).toBeUndefined();
    expect(checkAttacker(before, { ...after, gamePhase: GamePhase.GAME_OVER })).toBeUndefined();
    expect(checkAttacker(before, { ...after, roundId: 100 })).toBeUndefined();
  });

  it('项羽过河兵将军时立即播报，跳过追加移动不再重复', () => {
    const game = startGame('xiangyu', 'liubang');
    const before = game.state;
    relocate(before, before.board.getPiece({ x: 0, y: 6 })!, { x: 4, y: 2 });
    const after = game.move({ x: 4, y: 2 }, { x: 4, y: 1 });
    expect(after.currentPlayer).toBe(PlayerColor.RED);
    expect(checkAttacker(before, after)?.hero.id).toBe('xiangyu');
    expect(gameSounds(before, after, null, true)).toEqual([['move', 0], ['check', .24]]);
    const passed = game.game.skipExtraMove(after).newGameState!;
    expect(passed.inCheck).toBe(true);
    expect(checkAttacker(after, passed)).toBeUndefined();
    expect(gameSounds(after, passed, null, true)).not.toContainEqual(['check', 0]);
  });

  it('韩信用兵换车将军时按进攻方播报，不因同一局面的同步而重播', () => {
    const game = startGame('hanxin', 'yuji');
    const pawn = game.state.board.getPiece({ x: 4, y: 6 })!;
    const rook = game.state.board.getPiece({ x: 0, y: 9 })!;
    relocate(game.state, pawn, { x: 4, y: 2 });
    const before = game.move({ x: 1, y: 9 }, { x: 2, y: 7 });
    const after = game.skill('hanxin_yongbing', { pieceIds: [pawn.id, rook.id] });
    expect(checkAttacker(before, after)?.hero.id).toBe('hanxin');
    expect(gameSounds(before, after, null, false)).toEqual([['check', 0]]);
    expect(checkAttacker(after, { ...after })).toBeUndefined();
  });

  it('matches the outcome to the player and ignores repeated end screens', () => {
    const { state, game } = startGame('liubang');
    expect(gameSounds(game.createNewGame(), state, null, false)).toEqual([['start']]);
    const end = { ...state, gamePhase: GamePhase.GAME_OVER, winner: PlayerColor.RED };
    expect(gameSounds(state, end, PlayerColor.RED, false)).toEqual([['victory', 0]]);
    expect(gameSounds(state, end, PlayerColor.BLACK, false)).toEqual([['defeat', 0]]);
    expect(gameSounds(state, { ...end, winner: undefined }, null, false)).toEqual([['draw', 0]]);
    expect(gameSounds(end, { ...end }, null, false)).toEqual([]);
  });
});
