import { describe, expect, it } from 'vitest';
import { GamePhase, PlayerColor } from '@/types/game';
import { act, joined, useTestServer } from '../helpers/room-helpers';

describe('HTTP rooms across two server instances', () => {
  const { connect, pair } = useTestServer();

  it('creates a waiting room without exposing credentials and deduplicates a retry', async () => {
    const red = connect('private');
    const key = crypto.randomUUID();
    const result = await red.create('主公', key);
    const room = joined(result);
    expect(result).toMatchObject({ yourColor: PlayerColor.RED });
    expect(room.id).toMatch(/^[a-f0-9-]{36}$/);
    expect(room.code).toMatch(/^\d{6}$/);
    expect(room.status).toBe('waiting');
    expect(room.players).toEqual([{ color: 'red', displayName: '主公', isConnected: true }]);
    expect(room.gameState.gamePhase).toBe(GamePhase.HERO_SELECTION);
    expect(JSON.stringify(room)).not.toMatch(/private|session|turns|topic/);
    expect(joined(await connect('private', 1).create('主公', key))).toEqual(room);
    expect((await red.act({ type: 'select', heroId: 'xiangyu' })).success).toBe(false);
  });

  it('rejects unknown rooms, invalid identities, and actions or reads from a spectator', async () => {
    const client = connect('spectator');
    expect(await client.join('missing')).toEqual({ success: false, error: 'room_not_found' });
    expect((await connect('').create()).success).toBe(false);
    client.roomId = (await pair()).id;
    expect((await client.act({ type: 'surrender' })).success).toBe(false);
    expect((await client.sync()).success).toBe(false);
  });

  it('keeps the host’s chosen side across refresh and gives the guest the other side', async () => {
    const host = connect('host');
    const { id, code } = joined(await host.create());
    const chosen = await host.act({ type: 'chooseSide', color: PlayerColor.BLACK });
    expect(chosen).toMatchObject({ success: true, yourColor: PlayerColor.BLACK });
    expect(await connect('host', 1).join(id)).toMatchObject({ yourColor: PlayerColor.BLACK });
    const guest = connect('guest', 1);
    const joinedRoom = await guest.join(code!);
    expect(joinedRoom).toMatchObject({ yourColor: PlayerColor.RED });
    expect(joined(joinedRoom).players).toMatchObject([
      { color: 'black', displayName: 'Player 1' },
      { color: 'red', displayName: 'Player 2' },
    ]);
    await host.sync();
    expect((await host.act({ type: 'chooseSide', color: PlayerColor.RED })).success).toBe(false);
    expect((await guest.act({ type: 'chooseSide', color: PlayerColor.BLACK })).success).toBe(false);
    expect(joined(await host.sync())).toEqual(joined(joinedRoom));
  });

  it('allows a swap only by agreement and carries a confirmed hero with its owner', async () => {
    const { red: host, black: guest, id } = await pair();
    const request = { type: 'request', kind: 'swap' } as const;
    const consent = { type: 'respond', kind: 'swap', accept: true } as const;
    await act(host, guest, { type: 'select', heroId: 'hanxin' });
    await act(guest, host, request);
    expect((await guest.act(consent)).success).toBe(false);
    expect((await host.act({ type: 'withdrawSwap' })).success).toBe(false);
    expect((await guest.act({ type: 'select', heroId: 'liubang' })).success).toBe(false);
    await act(guest, host, { type: 'withdrawSwap' });
    expect((await host.act(consent)).success).toBe(false);
    await act(host, guest, request);
    const rejected = await act(guest, host, { ...consent, accept: false });
    expect(rejected.players.map(p => p.color)).toEqual(['red', 'black']);

    const pending = await act(guest, host, request);
    const swapped = await act(host, guest, consent);
    expect(swapped.players.map(p => p.color)).toEqual(['black', 'red']);
    expect(swapped.gameState.players.map(p => p.hero.id)).toEqual(['', 'hanxin']);
    expect(await connect('red', 1).join(id)).toMatchObject({ yourColor: PlayerColor.BLACK });
    expect(await guest.sync()).toMatchObject({ yourColor: PlayerColor.RED });
    const select = { type: 'select', heroId: 'liubang' } as const;
    expect((await guest.act(select, pending.revision)).success).toBe(false);
    const started = await act(guest, host, select);
    expect(started.gameState.gamePhase).toBe(GamePhase.PLAYING);
    expect(started.gameState.players.map(p => p.hero.id)).toEqual(['liubang', 'hanxin']);
    expect((await guest.act(request)).success).toBe(false);
    const move = { type: 'move', from: { x: 0, y: 6 }, to: { x: 0, y: 5 } } as const;
    expect((await host.act(move)).success).toBe(false);
    expect((await act(guest, host, move)).gameState.currentPlayer).toBe(PlayerColor.BLACK);
  });

  it('assigns only one black seat to concurrent joins', async () => {
    const red = connect('red');
    const { id } = joined(await red.create());
    const results = await Promise.all([0, 1, 2].map(i => connect(String(i), i % 2).join(id)));
    expect(results.filter(r => r.success)).toHaveLength(1);
    expect(results.filter(r => !r.success && r.error === 'room_full')).toHaveLength(2);
    const active = joined(results.find(r => r.success)!);
    expect(active.status).toBe('active');
    expect(active.players.map(p => p.color)).toEqual(['red', 'black']);
    expect(joined(await red.sync())).toEqual(active);
    expect((await red.sync(red.revision))).not.toHaveProperty('room');
  });

  it('joins by code, permits a lost-response retry and closes the code to new guests', async () => {
    const { code, id } = joined(await connect('red').create());
    const black = connect('black', 1);
    expect(joined(await black.join(code!)).id).toBe(id);
    expect(joined(await black.join(code!)).players).toHaveLength(2);
    expect((await connect('guest').join(code!)).success).toBe(false);
  });

  it('restores a board on refresh, and rejects a stale action from the old tab', async () => {
    const { red, black, id } = await pair();
    await act(black, red, { type: 'select', heroId: 'liubang' });
    await act(red, black, { type: 'select', heroId: 'xiangyu' });
    const old = black.revision;
    const played = await act(red, black, { type: 'move', from: { x: 0, y: 6 }, to: { x: 0, y: 5 } });
    const replacement = connect('black');
    const result = await replacement.join(id);
    expect(result).toMatchObject({ yourColor: PlayerColor.BLACK });
    expect(joined(result)).toEqual(played);
    expect((await black.act({ type: 'surrender' }, old)).success).toBe(false);
    expect(joined(await replacement.sync())).toEqual(played);
  });

  it('retains the action log and original timestamps over successive undos', async () => {
    const { red, black } = await pair();
    await act(red, black, { type: 'select', heroId: 'liubang' });
    const start = await act(black, red, { type: 'select', heroId: 'xiangyu' });
    const first = await act(red, black, { type: 'move', from: { x: 0, y: 6 }, to: { x: 0, y: 5 } });
    await act(black, red, { type: 'move', from: { x: 0, y: 3 }, to: { x: 0, y: 4 } });
    for (const previous of [first, start]) {
      await act(red, black, { type: 'request', kind: 'undo' });
      const current = await act(black, red, { type: 'respond', kind: 'undo', accept: true });
      expect(current.gameState).toEqual(previous.gameState);
    }
  });
});
