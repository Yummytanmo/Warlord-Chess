import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { attachGameServer } from './server/socketServer';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'warlord-multiplayer',
      configureServer({ httpServer }) {
        if (httpServer) attachGameServer(httpServer);
      },
    },
  ],
  server: { port: Number(process.env.PORT || 3000), strictPort: true },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { outDir: 'dist/client' },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 10000,
    maxWorkers: 4,
  },
});
