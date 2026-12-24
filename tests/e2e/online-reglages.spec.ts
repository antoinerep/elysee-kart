/** Réglages du salon : tous les choix en un clic, sans déborder de leur colonne ni passer sous les pilotes. */
import { expect, test, devices } from '@playwright/test';
import { openFeature } from './helpers/menu';
import { expectPicked, pick } from './helpers/choice';
test('réglages du salon en un clic, lisibles sur ordinateur et téléphone', async ({ browser }) => {
  const { defaultBrowserType: _d, ...ip } = devices['iPhone 13 landscape'];
  await Promise.all([['ordi', 1280, 720, 'fr'], ['tel', 667, 375, 'fr'], ['petit', 568, 320, 'de']].map(async ([n, w, h, l]) => {
    const m = n !== 'ordi';
    const c = await browser.newContext({ ...(m ? ip : {}), viewport: { width: w as number, height: h as number }, locale: l as string, deviceScaleFactor: m ? 1.5 : 1 });
    const p = await c.newPage();
    await p.goto(`/?net=loopback&nosw=1${m ? '&mobile=1' : ''}`);
    await p.waitForFunction(() => (window.__game?.stats.fps ?? 0) > 0);
    await openFeature(p, 'online', m ? 'tap' : 'click');
    await p.getByTestId('net-create').click();
    await p.waitForFunction(() => /^[A-Z]{5}$/.test(document.querySelector('[data-testid=net-room-code]')?.textContent ?? ''));
    await p.getByTestId('net-track').selectOption('hambourg');
    await pick(p, 'net-variant', 'hafenfest');
    await pick(p, 'net-laps', '1');
    await pick(p, 'net-difficulty', '100cc');
    for (const [id, v] of [['net-variant', 'hafenfest'], ['net-laps', '1'], ['net-difficulty', '100cc'], ['net-mode', 'race']]) await expectPicked(p, id, v);
    const out = await p.evaluate(() => {
      const col = document.querySelector('.net-settings')!.getBoundingClientRect();
      const grid = document.querySelector('.net-pilot')!.getBoundingClientRect();
      const right = grid.left > col.left + 40 ? grid.left : col.right; // téléphone : les pilotes sont à droite
      return [...document.querySelectorAll('.net-settings select, .net-choice')].map((e) => ({ t: e.textContent, r: e.getBoundingClientRect() })).filter(({ r }) => r.right > right + 1 || r.width < 40).map(({ t }) => t);
    });
    expect(out, String(n)).toEqual([]);
    await p.getByTestId(m ? 'net-difficulty' : 'net-variant').scrollIntoViewIfNeeded();
    await p.waitForTimeout(500);
  }));
});
