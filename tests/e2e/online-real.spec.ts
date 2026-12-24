/**
 * E2E « En ligne » via Internet (relais Nostr / MQTT publics + WebRTC réel) — OPTIONNEL :
 *   ONLINE_REAL=1 npx playwright test tests/e2e/online-real.spec.ts
 * Deux CONTEXTES navigateur distincts (pas deux onglets) : hôte → En ligne → Créer ; invité → lien `?room=`,
 * saisie du code, ou liste publique. Skippé par défaut (dépend du réseau et de relais tiers).
 * `ONLINE_REAL_URL` permet de viser le site publié (ex. https://antoinerep.github.io/elysee-kart/).
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

const REAL = process.env.ONLINE_REAL === '1';
const BASE = process.env.ONLINE_REAL_URL ?? '/';

type Net = { role: string; code?: string; roomName?: string; players?: unknown[]; log?: string[]; race?: { snapshotsReceived: number } | null; publicRooms?: { code: string }[] };
const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as Net);

async function fresh(browser: Browser, url: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 60_000 });
  return page;
}

function withQuery(base: string, q: string): string {
  return base.includes('?') ? `${base}&${q}` : `${base}${base.endsWith('/') ? '' : '/'}?${q}`;
}

async function host(browser: Browser, query = ''): Promise<{ page: Page; code: string }> {
  const page = await fresh(browser, query ? withQuery(BASE, query) : BASE);
  await openFeature(page, 'online');
  await page.locator('[data-testid=net-name]').fill('Hôte réel');
  await page.locator('[data-testid=net-create]').click();
  await expect(page.locator('[data-testid=net-room-code]')).toHaveText(/^[A-HJ-NP-Z]{5}$/, { timeout: 30_000 });
  const code = (await page.locator('[data-testid=net-room-code]').textContent())!.trim();
  return { page, code };
}

async function expectPaired(h: Page, g: Page): Promise<void> {
  await h.waitForFunction(() => ((window.__game!.net as { players?: unknown[] }).players?.length ?? 0) === 2, null, { timeout: 45_000 });
  await g.waitForFunction(() => ((window.__game!.net as { players?: unknown[] }).players?.length ?? 0) === 2, null, { timeout: 45_000 });
  await expect(g.locator('[data-testid=net-diag-summary]')).toContainText('1 pair');
}

test.describe('En ligne — réseau réel (ONLINE_REAL=1)', () => {
  test.skip(!REAL, 'test réseau réel désactivé (ONLINE_REAL=1 pour l’activer)');
  test.setTimeout(180_000);

  test('lien d’invitation → salon → course (snapshots reçus)', async ({ browser }) => {
    const { page: h, code } = await host(browser);
    const link = (await h.locator('.net-link').textContent())!.trim();
    expect(link).toContain(`room=${code}`);
    const g = await fresh(browser, link);
    await expectPaired(h, g);
    // Plus de bouton « Prêt » : l'hôte lance dès que l'invité est là.
    await expect(g.locator('[data-testid=net-ready]')).toHaveCount(0);
    await expect(h.locator('[data-testid=net-launch]')).toBeEnabled({ timeout: 15_000 });
    await h.locator('[data-testid=net-launch]').click();
    await g.waitForFunction(() => ((window.__game!.net as Net).race?.snapshotsReceived ?? 0) > 60, null, { timeout: 30_000 });
    // Le salon plein écran s'efface des deux côtés : la course est visible.
    for (const p of [h, g]) await expect(p.locator('[data-testid=net-lobby]')).toBeHidden();
  });

  for (const mode of ['', 'net=relay'])
    test(`page rechargée en course (${mode || 'liaison directe'}) : l'invité reprend son kart`, async ({ browser }) => {
      const { page: h, code } = await host(browser, mode);
      const g = await fresh(browser, withQuery(BASE, [mode, `room=${code}`].filter(Boolean).join('&')));
      await h.waitForFunction(() => (window.__game!.net as { players?: unknown[] }).players?.length === 2, null, { timeout: 60_000 });
      await h.locator('[data-testid=net-track]').selectOption('test');
      await h.locator('[data-testid=net-launch]').click();
      const running = () => ((window.__game?.net as Net | undefined)?.race?.snapshotsReceived ?? 0) > 60;
      await g.waitForFunction(running, null, { timeout: 40_000 });
      await g.reload();
      await g.locator('[data-testid=net-resume-yes]').click({ timeout: 30_000 });
      await g.waitForFunction(running, null, { timeout: 60_000 });
      const speed = (): Promise<number> => h.evaluate(() => Math.abs(window.__game!.race.karts[1].speed));
      await expect.poll(speed, { timeout: 20_000 }).toBeLessThan(1); // plus de stagiaire : sans gaz, le kart s'arrête
      await g.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
      await expect.poll(speed, { timeout: 15_000 }).toBeGreaterThan(5);
      expect(await h.evaluate(() => (window.__game!.net as { players?: unknown[] }).players?.length)).toBe(2);
    });

  test('saisie du code', async ({ browser }) => {
    const { page: h, code } = await host(browser);
    const g = await fresh(browser, BASE);
    await openFeature(g, 'online');
    await g.locator('[data-testid=net-code-input]').fill(code.toLowerCase());
    await g.locator('[data-testid=net-join]').click();
    await expectPaired(h, g);
  });

  test('secours MQTT (?net=mqtt)', async ({ browser }) => {
    const { page: h } = await host(browser, 'net=mqtt');
    const link = (await h.locator('.net-link').textContent())!.trim();
    const g = await fresh(browser, link);
    await expectPaired(h, g);
    expect((await net(g)).log?.some((l) => l.includes('via mqtt'))).toBe(true);
  });

  test('liste publique : un hôte publie, un autre contexte le voit et rejoint', async ({ browser }) => {
    const { page: h, code } = await host(browser);
    await h.waitForFunction(() => ((window.__game!.net as Net).log ?? []).some((l) => l.includes('Annonce publique publiée')), null, { timeout: 30_000 });
    const g = await fresh(browser, BASE);
    await openFeature(g, 'online');
    const join = g.locator(`.net-public-room[data-code=${code}] [data-testid=net-public-join]`);
    await join.waitFor({ timeout: 30_000 });
    await join.click();
    await expectPaired(h, g);
  });
});
