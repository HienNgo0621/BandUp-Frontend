import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Vitest defaults to localhost:3000, which is a protected mock origin.
    // Legacy integration suites need a separate, explicit origin.
    environmentOptions: { jsdom: { url: 'http://localhost:5173/' } },
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    clearMocks: true,
    globals: true,
  },
});
