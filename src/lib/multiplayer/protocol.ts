import { z } from 'zod';
import { PlayerColor } from '../../types/game.js';
import { controlIds } from './clock.js';
import { maxChatLength, quickVoices, reactions } from './chat.js';
import { playerKey } from '../player.js';

const square = z.strictObject({ x: z.int().min(0).max(8), y: z.int().min(0).max(9) });
const id = z.string().min(1).max(64);
const kind = z.enum(['undo', 'draw', 'restart', 'reselect', 'swap']);
const target = z.strictObject({
  option: z.enum(['pawn', 'original']).optional(),
  pieceIds: z.array(id).max(2).optional(),
  position: square.optional(),
});

export const boardActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('move'), from: square, to: square }),
  z.strictObject({ type: z.literal('skill'), skillId: id, target: target.optional() }),
  z.strictObject({ type: z.literal('skip') }),
]);

export const actionSchema = z.discriminatedUnion('type', [
  ...boardActionSchema.options,
  z.strictObject({ type: z.literal('chooseSide'), color: z.enum(PlayerColor) }),
  z.strictObject({ type: z.literal('withdrawSwap') }),
  z.strictObject({ type: z.literal('select'), heroId: id }),
  z.strictObject({ type: z.literal('ready') }),
  z.strictObject({ type: z.literal('unready') }),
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
const chatVersion = z.int().min(-1).optional();
const secret = z.string().regex(/^[a-f0-9]{32}$/);
const watcher = z.strictObject({ viewerId: secret, tabId: secret });
const message = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text'), text: z.string().trim().min(1).max(maxChatLength)
    .regex(/^[^\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]+$/u).regex(/[^\s\p{Cf}]/u) }),
  z.strictObject({ kind: z.literal('voice'), voice: z.literal(Object.keys(quickVoices) as (keyof typeof quickVoices)[]) }),
  z.strictObject({ kind: z.literal('emoji'), emoji: z.literal(Object.keys(reactions) as (keyof typeof reactions)[]) }),
]);
export const commandSchema = z.discriminatedUnion('op', [
  z.strictObject({ ...entry, op: z.literal('create'), requestId: id, allowSpectators: z.boolean().optional(),
    mode: z.enum(['warlord', 'classic']).optional(),
    lobby: z.literal(true).optional(), watchFirst: z.boolean().optional(),
    color: z.enum(PlayerColor).optional(), timeControl: z.enum(controlIds).optional() }),
  z.strictObject({ ...entry, op: z.literal('join'), roomId, chatVersion, revision: revision.optional() }),
  z.strictObject({ ...entry, op: z.literal('seat'), roomId: z.uuid(), revision, color: z.enum(PlayerColor).nullable() }),
  z.strictObject({ op: z.literal('preview'), roomId: z.uuid(), sessionId: identity.sessionId, roundId: revision, heroId: id }),
  z.strictObject({ op: z.literal('spectate'), roomId: z.uuid(), revision, chatVersion,
    watcher: watcher.extend({ leaving: z.literal(true).optional() }).optional() }),
  z.strictObject({ op: z.literal('chat'), roomId: z.uuid(), message,
    sender: z.union([z.strictObject({ sessionId: identity.sessionId }), watcher]) }),
  z.strictObject({ ...identity, op: z.literal('info'), roomId }),
  z.strictObject({ ...identity, op: z.literal('leave'), roomId, revision }),
  z.strictObject({ ...identity, op: z.literal('recall'), roomId }),
  z.strictObject({ ...identity, op: z.literal('resume'), roomId, token: z.string().regex(/^[\w-]{43}$/) }),
  z.strictObject({ ...identity, op: z.literal('sync'), roomId, revision, chatVersion }),
  z.strictObject({ ...identity, op: z.literal('act'), roomId, revision, action: actionSchema }),
]);

export type RoomCommand = z.infer<typeof commandSchema>;
