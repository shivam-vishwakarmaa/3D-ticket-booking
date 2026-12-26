import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // The browser tests in e2e run with Playwright instead.
  test: { include: ['src/**/*.test.ts'] },
});
