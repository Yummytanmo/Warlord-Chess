import { expect, it } from 'vitest';
import { act, joined, useTestServer } from '../helpers/room-helpers';

const { connect, pair } = useTestServer();

it('transfers only the disconnected seat once, preserving the board, skills, history and undo log', async () => {
  const { red, black, id: roomId } = await pair();
  await act(red, black, { type: 'select', heroId: 'hanxin' });
  await act(black, red, { type: 'select', heroId: 'liubang' });
  const recruited = await act(red, black, {
    type: 'skill', skillId: 'hanxin_dianbing', target: { position: { x: 0, y: 5 } },
  });
  const played = await act(red, black, { type: 'move', from: { x: 0, y: 5 }, to: { x: 0, y: 4 } });
  const recall = { op: 'recall', roomId, sessionId: black.sessionId } as const;
  expect((await black.send(recall)).success).toBe(false);
  await red.send({ op: 'leave', roomId, sessionId: red.sessionId, revision: red.revision });
  const info = { op: 'info', roomId, sessionId: red.sessionId } as const;
  expect(await red.send(info)).toEqual({
    success: true, yourColor: 'red', summary: { hero: '韩信', moves: played.gameState.moveHistory.length },
  });
  expect(joined(await black.sync()).players[0].isConnected).toBe(false);
  const stranger = connect('stranger');
  expect((await stranger.join(roomId)).success).toBe(false);
  for (const command of [info, recall]) {
    expect((await stranger.send({ ...command, sessionId: stranger.sessionId })).success).toBe(false);
  }

  const invitation = await black.send(recall);
  if (!invitation.success || !invitation.recall) throw new Error('Missing invitation');
  const resume = { op: 'resume', roomId, token: invitation.recall.token } as const;
  expect(JSON.stringify(joined(await black.sync()))).not.toMatch(/recall|digest|sessionHash/);
  expect((await black.send({ ...resume, sessionId: black.sessionId })).success).toBe(false);
  const devices = [connect('mobile'), connect('tablet', 1)];
  const claims = await Promise.all(devices.map(device => device.send({ ...resume, sessionId: device.sessionId })));
  expect(claims.filter(result => result.success)).toHaveLength(1);
  const index = claims.findIndex(result => result.success);
  const winner = devices[index];
  expect(claims[index]).toMatchObject({ yourColor: 'red' });
  const restored = joined(claims[index]);
  expect(restored.gameState).toEqual(played.gameState);
  expect(joined(await black.sync())).toEqual(restored);
  expect(await red.sync()).toMatchObject({ error: 'seat_lost' });
  expect(await red.act({ type: 'surrender' })).toMatchObject({ error: 'seat_lost' });
  expect(await red.send({ ...resume, sessionId: red.sessionId })).toMatchObject({ error: 'invalid_recall' });
  await act(winner, black, { type: 'request', kind: 'undo' });
  const undone = await act(black, winner, { type: 'respond', kind: 'undo', accept: true });
  expect(undone.gameState).toEqual(recruited.gameState);
  await act(winner, black, { type: 'surrender' });
  expect(await winner.send({ ...info, sessionId: winner.sessionId })).toMatchObject({ error: 'room_ended' });
});

it('restores a pending 忠贞 choice on reconnect and again on undo', async () => {
  const { red, black, id } = await pair();
  await act(red, black, { type: 'select', heroId: 'liubang' });
  await act(black, red, { type: 'select', heroId: 'yuji' });
  const pending = await act(red, black, { type: 'move', from: { x: 1, y: 7 }, to: { x: 1, y: 0 } });
  expect(pending.gameState).toMatchObject({ currentPlayer: 'black', turnOwner: 'red', decisions: [{ kind: 'discard' }] });
  const discard = { type: 'skill' as const, skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-horse-7'] } };
  expect((await red.act(discard)).success).toBe(false);
  expect((await black.act({ type: 'skip' })).success).toBe(false);
  const reconnect = connect('black');
  expect(joined(await reconnect.join(id)).gameState).toEqual(pending.gameState);
  await red.sync();
  const resolved = await act(reconnect, red, discard);
  expect(resolved.gameState.decisions).toBeUndefined();
  expect(resolved.gameState.currentPlayer).toBe('black');
  await act(reconnect, red, { type: 'request', kind: 'undo' });
  const undone = await act(red, reconnect, { type: 'respond', kind: 'undo', accept: true });
  expect(undone.gameState).toEqual(pending.gameState);
});
