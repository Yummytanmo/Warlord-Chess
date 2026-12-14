import { createServer } from 'node:http';
import sirv from 'sirv';
import { attachGameServer } from './socketServer';

const port = Number(process.env.PORT || 3000);
const server = createServer(sirv('dist/client', { single: true, etag: true }));
attachGameServer(server);
server.listen(port, () => console.log(`楚汉棋战 http://localhost:${port}`));
