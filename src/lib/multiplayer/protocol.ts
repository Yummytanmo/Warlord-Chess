import { z } from 'zod';
import { PlayerColor } from '../../types/game.js';
import { controlIds } from './clock.js';
import { playerKey } from '../player.js';

const square = z.strictObject({ x: z.int().min(0).max(8), y: z.int().min(0).max(9) });
const id = z.string().min(1).max(64);
const kind = z.enum(['undo', 'draw', 'restart', 'reselect', 'swap']);
const target = z.strictObject({
  option: z.enum(['pawn', 'original']).optional(),
  pieceIds: z.array(id).max(2).optional(),
  position: square.optional(),
});

export const actionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('chooseSide'), color: z.enum(PlayerColor) }),
  z.strictObject({ type: z.literal('withdrawSwap') }),
  z.strictObject({ type: z.literal('select'), heroId: id }),
  z.strictObject({ type: z.literal('unready') }),
  z.strictObject({ type: z.literal('move'), from: square, to: square }),
  z.strictObject({ type: z.literal('skill'), skillId: id, target: target.optional() }),
  z.strictObject({ type: z.literal('skip') }),
  z.strictObject({ type: z.literal('request'), kind }),
  z.strictObject({ type: z.literal('respond'), kind, accept: z.boolean() }),
  z.strictObject({ type: z.literal('surrender') }),
]);

export type GameAction = z.infer<typeof actionSchema>;

const identity = {
  sessionId: z.string().min(1).max(128),
  displayName: id.optional(),
};
const roomId = id;
const entry = { ...identity, playerKey: z.string().regex(playerKey).optional() };
const revision = z.int().nonnegative();
export const commandSchema = z.discriminatedUnion('op', [
  z.strictObject({ ...entry, op: z.literal('create'), requestId: id, allowSpectators: z.boolean().optional(),
    color: z.enum(PlayerColor).optional(), timeControl: z.enum(controlIds).optional() }),
  z.strictObject({ ...entry, op: z.literal('join'), roomId }),
  z.strictObject({ op: z.literal('spectate'), roomId: z.uuid(), revision }),
  z.strictObject({ ...identity, op: z.literal('info'), roomId }),
  z.strictObject({ ...identity, op: z.literal('leave'), roomId, revision }),
  z.strictObject({ ...identity, op: z.literal('recall'), roomId }),
  z.strictObject({ ...identity, op: z.literal('resume'), roomId, token: z.string().regex(/^[\w-]{43}$/) }),
  z.strictObject({ ...identity, op: z.literal('sync'), roomId, revision }),
  z.strictObject({ ...identity, op: z.literal('act'), roomId, revision, action: actionSchema }),
]);

export type RoomCommand = z.infer<typeof commandSchema>;
