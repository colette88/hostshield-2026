import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  timeout: 35000,
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:3116', reducedMotion: 'reduce' },
  webServer: { command: 'npm run start -- --port 3116', url: 'http://127.0.0.1:3116', timeout: 30000 },
});
