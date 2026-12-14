import { z } from 'zod';

const square = z.strictObject({ x: z.int().min(0).max(8), y: z.int().min(0).max(9) });
const id = z.string().min(1).max(64);
const kind = z.enum(['undo', 'draw', 'restart', 'reselect']);
const target = z.strictObject({
  pieceIds: z.array(id).max(2).optional(),
  position: square.optional(),
});

export const actionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('select'), heroId: id }),
  z.strictObject({ type: z.literal('move'), from: square, to: square }),
  z.strictObject({ type: z.literal('skill'), skillId: id, target: target.optional() }),
  z.strictObject({ type: z.literal('skip') }),
  z.strictObject({ type: z.literal('request'), kind }),
  z.strictObject({ type: z.literal('respond'), kind, accept: z.boolean() }),
  z.strictObject({ type: z.literal('surrender') }),
]);

export type GameAction = z.infer<typeof actionSchema>;
