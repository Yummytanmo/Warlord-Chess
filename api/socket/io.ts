import { createServer } from 'node:http';
import { attachGameServer } from '../../server/socketServer.js';

// Vercel owns the listener and forwards WebSocket upgrades to this server.
const server = createServer((_req, res) => {
  res.writeHead(426).end('WebSocket upgrade required');
});
attachGameServer(server, { websocketOnly: true });

export default server;
