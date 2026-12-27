import { expect, it } from 'vitest';
import { act, joined, useTestServer } from '../helpers/room-helpers';

const { connect, pair } = useTestServer();

it('联机棋谱只保留本盘生效的走子、技能和跳过，观众和重连的棋手看到相同记录', async () => {
  const red = connect('red-seat'), black = connect('black-seat', 1), viewer = connect('viewer');
  const { id: roomId } = joined(await red.send({
    op: 'create', sessionId: red.sessionId, requestId: crypto.randomUUID(), allowSpectators: true,
  }));
  await black.join(roomId);
  await red.sync();
  await act(red, black, { type: 'select', heroId: 'liubang' });
  const { roundKey } = await act(black, red, { type: 'select', heroId: 'yuji' });
  expect(roundKey).toMatch(/^[a-f0-9]{24}$/);
  const move = { type: 'move', from: { x: 1, y: 7 }, to: { x: 1, y: 0 } } as const;
  const discard = { type: 'skill' as const, skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-horse-7'] } };
  const skip = { type: 'skip' } as const;
  await act(red, black, move);
  expect((await black.act(skip)).success).toBe(false);
  await act(black, red, discard);
  expect((await red.send({ op: 'chat', roomId, sender: { sessionId: red.sessionId },
    message: { kind: 'text', text: '棋谱不包含聊天' } })).success).toBe(true);
  const played = await act(black, red, skip);
  const watch = async (revision = 0) => joined(await viewer.send({ op: 'spectate', roomId, revision }));
  const seen = await watch();
  for (const view of [played, seen, joined(await connect(red.sessionId, 1).join(roomId))]) {
    expect(view.roundKey).toBe(roundKey);
    expect(view.actions).toEqual([move, discard, skip]);
  }
  await act(red, black, { type: 'request', kind: 'undo' });
  const undone = await act(black, red, { type: 'respond', kind: 'undo', accept: true });
  expect(undone.actions).toEqual([move, discard]);
  expect(await watch(seen.revision)).toMatchObject({ roundKey, actions: undone.actions });
  await act(black, red, { type: 'request', kind: 'restart' });
  const next = await act(red, black, { type: 'respond', kind: 'restart', accept: true });
  expect(next.roundKey).not.toBe(roundKey);
  expect(next.actions).toEqual([]);
  expect(await watch()).toMatchObject({ roundKey: next.roundKey, actions: [] });
});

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
  expect(restored.actions).toHaveLength(2);
  expect(restored.actions).toEqual(played.actions);
  expect(restored.roundKey).toBe(played.roundKey);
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

it('成也待选和选定状态可重连，悔棋重放保留同一枚棋子', async () => {
  const { red, black, id } = await pair();
  await act(red, black, { type: 'select', heroId: 'xiaohe' });
  await act(black, red, { type: 'select', heroId: 'liubang' });
  await act(red, black, { type: 'move', from: { x: 0, y: 6 }, to: { x: 0, y: 5 } });
  await act(black, red, { type: 'move', from: { x: 1, y: 2 }, to: { x: 1, y: 9 } });
  await act(red, black, {
    type: 'skill', skillId: 'xiaohe_yuexia', target: { pieceIds: ['red-cannon-10', 'red-horse-1'] },
  });
  const pending = await act(black, red, { type: 'move', from: { x: 1, y: 9 }, to: { x: 1, y: 8 } });
  expect(pending.availableSkillIds).toEqual(['xiaohe_chengye']);
  const resumed = connect('red', 1);
  expect(joined(await resumed.join(id)).gameState).toEqual(pending.gameState);
  const choose = (piece: string) => ({ type: 'skill' as const, skillId: 'xiaohe_chengye', target: { pieceIds: [piece] } });
  expect((await resumed.act(choose('red-cannon-9'))).success).toBe(false);
  const selected = await act(resumed, black, choose('red-cannon-10'));
  expect(selected.gameState.players[0].chengyePieceId).toBe('red-cannon-10');
  expect(joined(await red.join(id)).gameState).toEqual(selected.gameState);
  expect((await red.act(choose('red-horse-1'))).success).toBe(false);
  const capture = await act(red, black, { type: 'move', from: { x: 7, y: 7 }, to: { x: 7, y: 0 } });
  expect(capture.gameState.turnState?.requiredPieceId).toBe('red-cannon-10');
  await act(red, black, { type: 'request', kind: 'undo' });
  const undone = await act(black, red, { type: 'respond', kind: 'undo', accept: true });
  expect(undone.gameState).toEqual(selected.gameState);
});

it('联机刎别重连后仍须选两枚不同的己方卒，两端同步扣兵', async () => {
  const { red, black, id } = await pair();
  await act(red, black, { type: 'select', heroId: 'liubang' });
  await act(black, red, { type: 'select', heroId: 'yuji' });
  const move = (x: number, y: number, tx: number, ty: number) =>
    ({ type: 'move' as const, from: { x, y }, to: { x: tx, y: ty } });
  await act(red, black, move(1, 7, 4, 7));
  await act(black, red, move(0, 3, 0, 4));
  await act(red, black, move(4, 7, 4, 3));
  await act(black, red, { type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-pawn-11'] } });
  await act(black, red, { type: 'skip' });
  await act(black, red, move(3, 0, 4, 1));
  const pending = await act(red, black, move(4, 3, 4, 0));
  expect(pending.availableSkillIds).toEqual(['yuji_wenbie']);
  const resumed = connect('black', 1);
  expect(joined(await resumed.join(id)).gameState).toEqual(pending.gameState);
  const pay = (...pieceIds: string[]) => ({ type: 'skill' as const, skillId: 'yuji_wenbie', target: { pieceIds } });
  for (const invalid of [pay('black-pawn-14'), pay('black-pawn-14', 'black-pawn-14'), pay('black-pawn-11', 'black-pawn-14')]) {
    expect((await resumed.act(invalid)).success).toBe(false);
  }
  const settled = await act(resumed, red, pay('black-pawn-15', 'black-pawn-14'));
  expect(settled.gameState.players[1].pieces.filter(p => p.type === 'pawn' && p.isAlive).map(p => p.id)).toEqual(['black-pawn-12']);
  expect(settled.gameState.currentPlayer).toBe('black');
  await act(resumed, red, move(2, 3, 2, 4));
});

it('花魂双马同步休整，重连后服务端仍拦截两匹马，悔棋恢复休整状态', async () => {
  const { red, black, id } = await pair();
  const move = (x: number, y: number, tx: number, ty: number) =>
    ({ type: 'move' as const, from: { x, y }, to: { x: tx, y: ty } });
  await act(red, black, { type: 'select', heroId: 'liubang' });
  await act(black, red, { type: 'select', heroId: 'yuji' });
  await act(red, black, move(1, 7, 1, 0));
  await act(black, red, { type: 'skill', skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-horse-7'] } });
  await act(black, red, { type: 'skill', skillId: 'yuji_huahun', target: { position: { x: 7, y: 0 } } });
  await act(black, red, move(8, 3, 8, 4));
  await act(red, black, move(4, 6, 4, 5));
  await act(black, red, { type: 'skill', skillId: 'yuji_huahun', target: { option: 'original' } });
  const copied = await act(black, red, { type: 'skill', skillId: 'yuji_zhongzhen', target: { position: { x: 8, y: 2 } } });
  expect(copied.gameState.restingPieceIds).toHaveLength(2);
  const resumed = connect('black');
  expect(joined(await resumed.join(id)).gameState).toEqual(copied.gameState);
  const moves = [move(7, 0, 6, 2), move(8, 2, 7, 4)];
  for (const action of moves) {
    expect(await resumed.act(action)).toMatchObject({ success: false, error: '花魂新子本回合不能行动' });
  }
  const next = await act(resumed, red, move(0, 3, 0, 4));
  expect(next.gameState.restingPieceIds).toBeUndefined();
  await act(resumed, red, { type: 'request', kind: 'undo' });
  const undone = await act(red, resumed, { type: 'respond', kind: 'undo', accept: true });
  expect(undone.gameState.restingPieceIds).toEqual(copied.gameState.restingPieceIds);
  await act(resumed, red, move(0, 3, 0, 4));
  await act(red, resumed, move(8, 6, 8, 5));
  await act(resumed, red, moves[0]);
});

it('restores a pending 忠贞 choice on reconnect and again on undo', async () => {
  const { red, black, id } = await pair();
  await act(red, black, { type: 'select', heroId: 'liubang' });
  await act(black, red, { type: 'select', heroId: 'yuji' });
  const pending = await act(red, black, { type: 'move', from: { x: 1, y: 7 }, to: { x: 1, y: 0 } });
  expect(pending.gameState).toMatchObject({
    currentPlayer: 'black', turnOwner: 'red', decisions: [{ kind: 'discard' }, { kind: 'plant' }],
  });
  const discard = { type: 'skill' as const, skillId: 'yuji_zhongzhen', target: { pieceIds: ['black-horse-7'] } };
  expect((await red.act(discard)).success).toBe(false);
  expect((await black.act({ type: 'skip' })).success).toBe(false);
  const reconnect = connect('black');
  expect(joined(await reconnect.join(id)).gameState).toEqual(pending.gameState);
  await red.sync();
  const resolved = await act(reconnect, red, discard);
  expect(resolved.gameState.decisions).toMatchObject([{ kind: 'plant' }]);
  expect(resolved.gameState.currentPlayer).toBe('black');
  const plant = (x: number) => ({ type: 'skill' as const, skillId: 'yuji_huahun', target: { position: { x, y: 0 } } });
  expect((await reconnect.act(plant(1))).success).toBe(false);
  expect((await reconnect.act(plant(4))).success).toBe(false);
  const planted = await act(reconnect, red, plant(7));
  expect(planted.gameState.flowers).toMatchObject([{ position: { x: 7, y: 0 }, type: 'horse' }]);
  expect(planted.gameState.currentPlayer).toBe('black');
  expect(joined(await black.join(id)).gameState).toEqual(planted.gameState);
  await act(black, red, { type: 'request', kind: 'undo' });
  const reselect = await act(red, black, { type: 'respond', kind: 'undo', accept: true });
  expect(reselect.gameState).toEqual(resolved.gameState);
  await act(black, red, { type: 'request', kind: 'undo' });
  const undone = await act(red, black, { type: 'respond', kind: 'undo', accept: true });
  expect(undone.gameState).toEqual(pending.gameState);
});
