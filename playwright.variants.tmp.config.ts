import { defineConfig } from '@playwright/test';
// Config temporaire (agent-track-artist) : captures des variantes sur un port dédié (4197), serveur de dev.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: /variants\.spec\.ts/,
  timeout: 120_000,
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4197',
    channel: 'chrome',
    headless: true,
    launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
    viewport: { width: 1280, height: 720 },
  },
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 4197 --strictPort',
    url: 'http://127.0.0.1:4197',
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
