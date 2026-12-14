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
