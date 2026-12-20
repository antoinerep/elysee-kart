import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 240_000,
  use: { baseURL: 'http://127.0.0.1:4197', channel: 'chrome', headless: true, launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }, viewport: { width: 1280, height: 720 } },
  webServer: { command: 'python3 -m http.server 4197 --bind 127.0.0.1 --directory /private/tmp/claude-502/s/302589330831/scratchpad/dist-net', url: 'http://127.0.0.1:4197', reuseExistingServer: false, timeout: 60_000 },
});
