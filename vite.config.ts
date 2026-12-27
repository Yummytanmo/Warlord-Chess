import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { handleRoom } from './server/roomApi';
import { handleLeaderboard } from './server/leaderboardApi';
import { boardPath } from './src/lib/ai/campaign';
import { ROOM_PATH } from './src/types/multiplayer';
import { adminPath } from './src/types/admin';
import { handleAdmin } from './server/adminApi';

export default defineConfig({
  define: { 'import.meta.env.GAME_STATS': JSON.stringify(process.env.VERCEL_ENV === 'production') },
  plugins: [
    react(),
    {
      name: 'warlord-multiplayer',
      configureServer({ middlewares }) {
        middlewares.use(adminPath, handleAdmin);
        middlewares.use(ROOM_PATH, handleRoom);
        middlewares.use(boardPath, handleLeaderboard);
      },
    },
  ],
  server: { port: Number(process.env.PORT || 3000), strictPort: true },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    outDir: 'dist/client',
    rollupOptions: {
      output: {
        manualChunks(id) {
          return id.includes('/node_modules/zod/') ? 'zod' : undefined;
        },
      },
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 10000,
    maxWorkers: 4,
  },
});
