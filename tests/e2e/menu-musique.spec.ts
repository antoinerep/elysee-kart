/** Musique du menu : démarre après le premier geste sans retarder l'écran titre, se tait en course, revient au menu, suit volume et onglet masqué. */
import { test, expect } from '@playwright/test';

test('musique du menu : démarrage, volume nul, onglet masqué, course, retour', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?nosw');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  await page.keyboard.press('Shift'); // geste utilisateur : débloque l'audio
  const r = await page.evaluate(async () => {
    const g = window.__game!;
    const a = g.game.audio;
    const wait = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
    await a.unlock();
    const { menu } = (a as unknown as { musicPlayer: { menu: { voices: number; playing: boolean; ready: Promise<void>; cost: { ms: number; bytes: number } } } }).musicPlayer;
    await menu.ready;
    await wait(600);
    const start = { playing: menu.playing, voices: menu.voices, theme: a.theme, state: a.context?.state };
    a.setMusicVolume(0);
    await wait(4500); // les notes déjà planifiées finissent, aucune autre n'est créée
    const silent = menu.voices;
    a.setMusicVolume(0.7);
    await wait(400);
    const back = menu.voices;
    a.setHidden(true);
    await wait(300);
    const hidden = a.context?.state;
    a.setHidden(false);
    await wait(500);
    const shown = { state: a.context?.state, voices: menu.voices };
    g.startRace({ trackId: 'lyon', skipCountdown: true });
    await wait(1500);
    const race = { playing: menu.playing, voices: menu.voices };
    a.playMusic('menu');
    await menu.ready;
    await wait(600);
    return { start, silent, back, hidden, shown, race, again: menu.voices, cost: { ...menu.cost } };
  });
  expect(r.start).toMatchObject({ playing: true, theme: 'menu', state: 'running' });
  expect(r.start.voices).toBeGreaterThan(0);
  expect(r.silent).toBe(0);
  expect(r.back).toBeGreaterThan(0);
  expect(r.hidden).toBe('suspended');
  expect(r.shown.state).toBe('running');
  expect(r.shown.voices).toBeGreaterThan(0);
  expect(r.race).toEqual({ playing: false, voices: 0 });
  expect(r.again).toBeGreaterThan(0);
  expect(r.cost.bytes).toBeLessThan(10e6);
  expect(errors).toEqual([]);
});
