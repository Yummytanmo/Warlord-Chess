import { describe, expect, it } from 'vitest';
import { act, joined, useTestServer } from '../helpers/room-helpers';
import { GamePhase, PlayerColor } from '@/types/game';
import { restoreGame } from '@/lib/multiplayer/snapshot';

const advance = { type: 'move', from: { x: 0, y: 6 }, to: { x: 0, y: 5 } } as const;

describe('Authoritative multiplayer game', () => {
  const { pair, connect } = useTestServer();

  async function start(heroId = 'zhangliang') {
    const match = await pair();
    const { red, black } = match;
    await act(red, black, { type: 'select', heroId });
    const room = await act(black, red, { type: 'select', heroId: 'xiangyu' });
    expect(room.gameState.gamePhase).toBe(GamePhase.PLAYING);
    expect(room.gameState.currentPlayer).toBe(PlayerColor.RED);
    return match;
  }

  it('keeps both simultaneous hero selections, including mirror matches', async () => {
    const { red, black } = await pair();
    const results = await Promise.all([red, black].map(client => client.act({ type: 'select', heroId: 'liubang' })));
    expect(results.every(r => r.success)).toBe(true);
    for (const client of [red, black]) {
      const { gameState } = joined(await client.sync());
      expect(gameState.gamePhase).toBe(GamePhase.PLAYING);
      expect(gameState.players.map(p => p.hero.id)).toEqual(['liubang', 'liubang']);
    }
  });

  it('lets only the ready player unlock their own hero before the game starts', async () => {
    const { red, black } = await pair();
    const initial = joined(await red.sync());
    await act(red, black, { type: 'select', heroId: 'hanxin' });
    expect((await black.act({ type: 'unready' })).success).toBe(false);
    const unlocked = await act(red, black, { type: 'unready' });
    expect(unlocked.gameState).toEqual(initial.gameState);
    expect((await red.act({ type: 'unready' })).success).toBe(false);

    await act(red, black, { type: 'select', heroId: 'liubang' });
    const started = await act(black, red, { type: 'select', heroId: 'xiangyu' });
    expect(started.gameState.gamePhase).toBe(GamePhase.PLAYING);
    expect(started.gameState.players.map(p => p.hero.id)).toEqual(['liubang', 'xiangyu']);
    expect((await red.act({ type: 'unready' })).success).toBe(false);
    expect(joined(await black.sync())).toEqual(started);
  });

  it('resolves a cancellation racing the other player’s confirmation without rolling back a match', async () => {
    const { red, black } = await pair();
    await act(black, red, { type: 'select', heroId: 'hanxin' });
    const [cancel, confirm] = await Promise.all([
      black.act({ type: 'unready' }), red.act({ type: 'select', heroId: 'liubang' }),
    ]);
    const room = joined(await red.sync());
    expect(joined(await black.sync())).toEqual(room);
    if (cancel.success) {
      expect(room.gameState.gamePhase).toBe(GamePhase.HERO_SELECTION);
      expect(room.gameState.players[1].hero.id).toBe('');
    } else {
      expect(confirm.success).toBe(true);
      expect(room.gameState.gamePhase).toBe(GamePhase.PLAYING);
      expect(room.gameState.players[1].hero.id).toBe('hanxin');
    }
  });

  it('rejects invalid hero, out-of-turn, illegal and malformed moves without mutating the board', async () => {
    const { red, black } = await start();
    expect((await red.act({ type: 'select', heroId: 'fake' })).success).toBe(false);
    expect((await black.act(advance)).success).toBe(false);
    for (const to of [{ x: 0, y: 7 }, { x: 9, y: 1 }, { x: 1, y: 0.5 }]) {
      expect((await red.act({ ...advance, to })).success).toBe(false);
    }
    const room = await act(red, black, advance);
    const state = restoreGame(room.gameState);
    expect(state.currentPlayer).toBe(PlayerColor.BLACK);
    expect(state.board.getPiece(advance.to)?.color).toBe(PlayerColor.RED);
    expect(state.moveHistory).toHaveLength(1);
    expect(state.players[1].hero.skills[0].applyRules).toBeTypeOf('function');
  });

  it('applies only one concurrent move from the same side', async () => {
    const { red, black } = await start();
    const results = await Promise.all([red.act(advance), red.act(advance)]);
    expect(results.filter(r => r.success)).toHaveLength(1);
    expect(joined(await black.sync()).gameState.moveHistory).toHaveLength(1);
  });

  it('keeps Han Xin’s central pawn against Zhang Liang and rejects a cannon shot through two pawns', async () => {
    const { red, black } = await pair();
    await act(red, black, { type: 'select', heroId: 'zhangliang' });
    const opening = await act(black, red, { type: 'select', heroId: 'hanxin' });
    expect(opening.gameState.board.grid[3][4]?.id).toBe('black-pawn-13');
    expect(opening.gameState.markers).toEqual({ black: 2 });
    await act(red, black, { type: 'skill', skillId: 'zhangliang_juesheng', target: {} });
    await act(red, black, { type: 'move', from: { x: 4, y: 9 }, to: { x: 4, y: 8 } });
    const cannon = { x: 4, y: 7 };
    await act(red, black, { type: 'move', from: { x: 1, y: 7 }, to: cannon });
    expect((await red.act({ type: 'move', from: cannon, to: { x: 4, y: 0 } })).success).toBe(false);
    const reply = await act(red, black, { type: 'move', from: cannon, to: { x: 4, y: 3 } });
    expect(reply.gameState.currentPlayer).toBe(PlayerColor.BLACK);
    expect(reply.status).toBe('active');
  });

  it('keeps both center pawns for Han Xin mirrors and allows flying only after the file opens', async () => {
    const { red, black } = await pair();
    await act(red, black, { type: 'select', heroId: 'hanxin' });
    const open = await act(black, red, { type: 'select', heroId: 'hanxin' });
    expect(open.status).toBe('active');
    expect(open.gameState.inCheck).toBe(false);
    expect(open.gameState.markers).toEqual({ red: 2, black: 2 });
    const fly = { type: 'move', from: { x: 4, y: 9 }, to: { x: 4, y: 0 } } as const;
    expect((await red.act(fly)).success).toBe(false);
    expect(joined(await black.sync())).toEqual(open);
    await act(red, black, { type: 'move', from: { x: 4, y: 6 }, to: { x: 4, y: 5 } });
    await act(red, black, { type: 'skip' });
    await act(black, red, { type: 'move', from: { x: 4, y: 3 }, to: { x: 4, y: 4 } });
    await act(black, red, { type: 'skip' });
    const capture = await act(red, black, { type: 'move', from: { x: 4, y: 5 }, to: { x: 4, y: 4 } });
    expect(capture.gameState.markers).toEqual({ red: 3, black: 2 });
    await act(red, black, { type: 'skip' });
    await act(black, red, { type: 'move', from: { x: 0, y: 0 }, to: { x: 0, y: 1 } });
    await act(red, black, { type: 'move', from: { x: 4, y: 4 }, to: { x: 3, y: 4 } });
    await act(red, black, { type: 'skip' });
    const end = await act(black, red, { type: 'move', from: fly.to, to: fly.from });
    expect(end.status).toBe('ended');
    expect(end.gameState.winner).toBe(PlayerColor.BLACK);
    expect(end.gameState.moveHistory.at(-1)?.capturedPiece?.color).toBe(PlayerColor.RED);
  });

  it('synchronizes limited skills and keeps them isolated between rooms', async () => {
    const { red, black } = await start('fankuai');
    const action = { type: 'skill', skillId: 'fankuai_wujian', target: { pieceIds: ['red-horse-1', 'black-horse-7'] as string[] } } as const;
    expect((await red.act({ type: 'skill', skillId: action.skillId, target: { position: { x: 9, y: 0 } } })).success).toBe(false);
    const forbidden = { ...action, target: { pieceIds: ['red-pawn-13', 'black-pawn-13'] } };
    expect((await red.act(forbidden)).success).toBe(false);
    const room = await act(red, black, action);
    expect(room.gameState.board.grid[9][1]).toBeNull();
    expect(room.gameState.board.grid[0][7]).toBeNull();
    expect(room.availableSkillIds).not.toContain(action.skillId);
    expect(room.gameState.players[0].hero.skills.find(s => s.id === action.skillId)?.isUsed).toBe(true);
    const second = await start('fankuai');
    expect((await red.act(action)).success).toBe(false);
    expect((await red.act({ type: 'skill', skillId: 'xiangyu_bawang' })).success).toBe(false);
    await act(second.red, second.black, action);
  });

  it.each(['draw', 'undo', 'restart', 'reselect'] as const)('synchronizes a %s only after the opponent accepts', async kind => {
    const { red, black } = await start();
    const before = await act(red, black, advance);
    const pending = await act(red, black, { type: 'request', kind });
    expect(pending.pending).toEqual({ kind, from: 'red' });
    const answer = { type: 'respond', kind, accept: true } as const;
    expect((await red.act(answer)).success).toBe(false);
    const rejected = await act(black, red, { ...answer, accept: false });
    expect(rejected.gameState).toEqual(before.gameState);
    expect(rejected.pending).toBeUndefined();
    await act(red, black, { type: 'request', kind });
    const { gameState, pending: after } = await act(black, red, answer);
    expect(after).toBeUndefined();
    expect((await black.act(answer)).success).toBe(false);
    if (kind === 'draw') {
      expect(gameState.gamePhase).toBe(GamePhase.GAME_OVER);
      expect(gameState.winner).toBeUndefined();
    } else {
      expect(gameState.moveHistory).toHaveLength(0);
      expect(gameState.currentPlayer).toBe(PlayerColor.RED);
      expect(gameState.board.grid[6][0]?.color).toBe(PlayerColor.RED);
      expect(gameState.gamePhase).toBe(kind === 'reselect' ? GamePhase.HERO_SELECTION : GamePhase.PLAYING);
      expect(gameState.players[0].hero.id).toBe(kind === 'reselect' ? '' : 'zhangliang');
    }
  });

  it('persists a surrender and allows a rematch', async () => {
    const { red, black, id } = await start();
    const room = await act(black, red, { type: 'surrender' });
    expect(room.gameState.winner).toBe(PlayerColor.RED);
    expect(room.status).toBe('ended');
    expect((await red.act(advance)).success).toBe(false);
    const guest = connect('black');
    expect(joined(await guest.join(id))).toEqual(room);
    await act(guest, red, { type: 'request', kind: 'restart' });
    const next = await act(red, guest, { type: 'respond', kind: 'restart', accept: true });
    expect(next.status).toBe('active');
    expect(next.gameState.winner).toBeUndefined();
  });
});
