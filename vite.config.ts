import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Relative addresses, because GitHub Pages serves the site from a subfolder.
  base: './',
  // The browser tests in e2e run with Playwright instead.
  test: { include: ['src/**/*.test.ts'] },
});
