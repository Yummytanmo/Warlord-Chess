import { describe, expect, it } from 'vitest';
import { GamePhase, PlayerColor } from '@/types/game';
import { act, joined, nextUpdate, useTestServer } from '../helpers/socket-helpers';

describe('Socket.IO rooms', () => {
  const { connect, pair } = useTestServer();

  it('creates a waiting room without exposing session credentials', async () => {
    const red = await connect();
    const result = joined(await red.emitWithAck('room:create', { sessionId: 'private', displayName: '主公' }));
    expect(result.yourColor).toBe(PlayerColor.RED);
    expect(result.room.id).toMatch(/^[a-f0-9-]{36}$/);
    expect(result.room.status).toBe('waiting');
    expect(result.room.players).toEqual([{ color: 'red', displayName: '主公', isConnected: true }]);
    expect(result.room.gameState.gamePhase).toBe(GamePhase.HERO_SELECTION);
    expect(JSON.stringify(result.room)).not.toContain('private');
    expect(await red.emitWithAck('game:action', { type: 'select', heroId: 'xiangyu' })).toMatchObject({ success: false });
  });

  it('rejects unknown rooms, invalid identities and actions from a spectator', async () => {
    const client = await connect();
    expect(await client.emitWithAck('room:join', { sessionId: 'x', roomId: 'missing' }))
      .toEqual({ success: false, error: 'room_not_found' });
    expect(await client.emitWithAck('room:create', { sessionId: '' })).toMatchObject({ success: false });
    expect(await client.emitWithAck('game:action', { type: 'surrender' })).toMatchObject({ success: false });
  });

  it('assigns one black seat even when multiple players join at once', async () => {
    const red = await connect();
    const { room } = joined(await red.emitWithAck('room:create', { sessionId: 'red' }));
    const peers = await Promise.all([connect(), connect(), connect()]);
    const update = nextUpdate(red);
    const results = await Promise.all(peers.map((peer, i) =>
      peer.emitWithAck('room:join', { roomId: room.id, sessionId: String(i) })));
    expect(results.filter(r => r.success)).toHaveLength(1);
    expect(results.filter(r => !r.success && r.error === 'room_full')).toHaveLength(2);
    const { room: active, yourColor } = joined(results.find(r => r.success)!);
    expect(yourColor).toBe(PlayerColor.BLACK);
    expect(active.status).toBe('active');
    expect(active.players.map(p => p.color)).toEqual(['red', 'black']);
    expect(await update).toEqual(active);
  });

  it('restores the latest board after a disconnect and a refresh', async () => {
    const { red, black, id } = await pair();
    await act(black, red, { type: 'select', heroId: 'liubang' });
    await act(red, black, { type: 'select', heroId: 'xiangyu' });
    const played = await act(red, black, { type: 'move', from: { x: 0, y: 6 }, to: { x: 0, y: 5 } });
    const offline = nextUpdate(red);
    black.disconnect();
    expect((await offline).players[1].isConnected).toBe(false);
    const replacement = await connect();
    const online = nextUpdate(red);
    const result = joined(await replacement.emitWithAck('room:join', { sessionId: 'black', roomId: id }));
    expect(result.yourColor).toBe(PlayerColor.BLACK);
    expect(result.room.gameState).toEqual(played.gameState);
    expect(await online).toEqual(result.room);
  });

  it('ignores a stale connection when a session is replaced', async () => {
    const { red, black, id } = await pair();
    const replacement = await connect();
    const update = nextUpdate(black);
    joined(await replacement.emitWithAck('room:join', { sessionId: 'red', roomId: id }));
    expect((await update).players).toHaveLength(2);
    expect(await red.emitWithAck('game:action', { type: 'select', heroId: 'xiangyu' })).toMatchObject({ success: false });
    red.disconnect();
    const room = await act(replacement, black, { type: 'select', heroId: 'liubang' });
    expect(room.players[0].isConnected).toBe(true);
  });

  it('isolates room broadcasts after switching rooms', async () => {
    const { red, black } = await pair();
    const left = nextUpdate(black);
    const room = joined(await red.emitWithAck('room:create', { sessionId: 'red' })).room;
    expect((await left).players[0].isConnected).toBe(false);
    const update = nextUpdate(red);
    await black.emitWithAck('game:action', { type: 'select', heroId: 'liubang' });
    const guest = await connect();
    await guest.emitWithAck('room:join', { sessionId: 'guest', roomId: room.id });
    expect((await update).id).toBe(room.id);
  });
});
