import type { IncomingMessage } from 'node:http';

export async function readBody(req: IncomingMessage & { body?: unknown }, limit = 4096) {
  if (Number(req.headers['content-length']) > limit) return;
  if (req.body !== undefined) return req.body;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) return;
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}
