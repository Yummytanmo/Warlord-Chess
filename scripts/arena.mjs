// Compile the actual browser engine once. Each worker runs independent local
// games, without network, leaderboard submissions, UI pauses or account data.
import { build } from 'vite';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir, availableParallelism } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';

const dir = await mkdtemp(join(tmpdir(), 'warlord-arena-'));
await build({
  configFile: false, publicDir: false, logLevel: 'error',
  resolve: { alias: { '@': join(process.cwd(), 'src') } },
  build: { ssr: 'tests/arena.ts', outDir: dir, rollupOptions: { output: { entryFileNames: 'arena.mjs' } } },
});
const { jobs } = await import(join(dir, 'arena.mjs'));
const queue = jobs();
if (!queue.length) throw Error('No games selected');
const results = [];
const workers = Math.min(queue.length, Math.max(1, Number(process.env.WORKERS || availableParallelism() - 1)));
console.log(queue.length, 'games,', workers, 'workers, records in', dir);
await Promise.all(Array.from({ length: workers }, () => new Promise((resolve, reject) => {
  const worker = new Worker(join(dir, 'arena.mjs'));
  const next = () => queue.length ? worker.postMessage(queue.shift()) : worker.postMessage(null);
  worker.on('message', async game => {
    try {
      const { tape, ...summary } = game;
      await writeFile(join(dir, game.id + '.json'), JSON.stringify(game));
      results.push(summary);
      if (results.length % 10 === 0) console.log(results.length, 'completed');
      next();
    } catch (error) { reject(error); }
  });
  worker.on('error', reject);
  worker.on('exit', code => code ? reject(Error('Worker exit ' + code)) : resolve());
  next();
})));
await writeFile(join(dir, 'results.json'), JSON.stringify(results));
const totals = {};
for (const game of results) {
  for (const side of ['red', 'black']) {
    const row = totals[game[side]] ??= { games: 0, wins: 0, draws: 0, redWins: 0, blackWins: 0 };
    row.games++;
    if (!game.winner) row.draws++;
    if (game.winner === side) { row.wins++; row[side + 'Wins']++; }
  }
}
for (const row of Object.values(totals)) row.winRate = (100 * row.wins / row.games).toFixed(1) + '%';
console.table(totals);
