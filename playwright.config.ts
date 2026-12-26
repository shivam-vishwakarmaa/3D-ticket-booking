import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;

// Windows always has Edge, so nothing needs to be downloaded there.
const channel = process.platform === 'win32' ? 'msedge' : undefined;

export default defineConfig({
  testDir: 'e2e',
  // The 3D scene keeps the graphics card busy, so do not run many at once.
  workers: 2,
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], channel },
      testMatch: 'phone.spec.ts',
    },
  ],
  // Tests the built app, because workers are bundled differently in development.
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: false,
  },
});
