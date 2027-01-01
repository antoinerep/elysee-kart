import { chromium, defineConfig } from '@playwright/test';

/**
 * Batterie « en charge, pleine » dans tous les contextes : sous 30 % sans chargeur, le vrai Mac ferait apparaître
 * `.eco-prompt` par-dessus les boutons. Posée sur le prototype : un test qui définit `navigator.getBattery` garde la sienne.
 */
const launch = chromium.launch.bind(chromium);
chromium.launch = async (options) => {
  const browser = await launch(options);
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const context = await newContext(o);
    await context.addInitScript(() => {
      const full = { charging: true, level: 1, addEventListener: () => undefined };
      Object.defineProperty(Navigator.prototype, 'getBattery', { configurable: true, value: () => Promise.resolve(full) });
    });
    return context;
  };
  return browser;
};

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
