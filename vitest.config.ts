
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    environmentOptions: {
      jsdom: {
        url: 'http://localhost:5173/',
      },
    },
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    clearMocks: true,
    globals: true,

    // Limit concurrent workers
    maxWorkers: 2,
    minWorkers: 1,
    testTimeout: 30000,
  },
});
