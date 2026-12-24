import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    channel: 'chrome', // utilise Google Chrome installé sur le Mac (pas de téléchargement)
    headless: true,
    launchOptions: { args: ['--mute-audio', '--disable-speech-synthesis-api', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
    viewport: { width: 1280, height: 720 },
    locale: 'fr-FR', // les tests lisent le jeu en français ; l'anglais est couvert par languages.spec.ts (hérité par `browser.newContext()`)
  },
  webServer: {
    command: 'npx vite preview --host 127.0.0.1 --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
