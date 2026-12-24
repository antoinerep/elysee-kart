/**
 * « Envoyer un bilan technique anonyme ? » (docs/FEEDBACK.md § Bilans réseau) : posée une fois dans le salon, sans rien
 * masquer ; Oui, Non, réglage ; un bilan par poste après l'arrivée. Relais local, rien ne sort de la machine.
 */
import { devices, expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { pick } from './helpers/choice';
import { openFeature } from './helpers/menu';
import { startMiniNostr, type MiniNostr } from './helpers/miniNostr';

test.use({ launchOptions: { args: ['--mute-audio', '--disable-speech-synthesis-api', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } });

let relay: MiniNostr;
test.beforeAll(async () => void (relay = await startMiniNostr()));
test.afterAll(() => relay.close());

const KEY = 'elysee-kart.net.reports';
const stored = (p: Page): Promise<string | null> => p.evaluate((k) => localStorage.getItem(k), KEY);

const { defaultBrowserType: _d, ...ip } = devices['iPhone 13 landscape'];
const context = (b: Browser, phone: boolean): Promise<BrowserContext> => b.newContext(phone ? { ...ip, viewport: { width: 667, height: 375 }, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });

async function open(c: BrowserContext, phone: boolean, room = ''): Promise<Page> {
  const p = await c.newPage();
  await p.goto(`/?net=loopback&nosw=1&reports=${relay.url}${phone ? '&mobile=1' : ''}${room && `&room=${room}`}`);
  await p.waitForFunction(() => (window.__game?.stats.fps ?? 0) > 0, null, { timeout: 60_000 });
  return p;
}
async function create(p: Page, phone: boolean): Promise<string> {
  await openFeature(p, 'online', phone ? 'tap' : 'click');
  await p.getByTestId('net-create').click();
  await expect(p.getByTestId('net-room-code')).toHaveText(/^[A-Z]{5}$/);
  return (await p.getByTestId('net-room-code').textContent())!.trim();
}

for (const phone of [false, true])
  test(`question posée une fois, Oui et Non au même poids, réglage (${phone ? 'téléphone' : 'ordinateur'})`, async ({ browser }) => {
    test.setTimeout(120_000);
    const c = await context(browser, phone);
    let p = await open(c, phone);
    await create(p, phone);
    const ask = p.getByTestId('net-ask');
    await expect(ask).toBeVisible();
    await expect(ask).toContainText('envoyer un bilan technique anonyme après chaque course ?');
    expect(await stored(p)).toBe('asked');
    await p.waitForTimeout(500);
    await p.screenshot({ path: `test-results/bilan-${phone ? 'tel' : 'ordi'}.png` });
    // Même taille, même couleur, rien de choisi d'avance ; aucun bouton du salon recouvert ni sorti de l'écran.
    const look = await p.evaluate(() => {
      const f = (id: string): unknown[] => {
        const b = document.querySelector<HTMLElement>(`[data-testid=${id}]`)!;
        const s = getComputedStyle(b);
        return [b.offsetWidth, b.offsetHeight, s.backgroundColor, s.color, s.borderColor, s.fontSize, s.fontWeight, s.opacity];
      };
      const launch = document.querySelector<HTMLElement>('[data-testid=net-launch]')!.getBoundingClientRect();
      const box = document.querySelector<HTMLElement>('[data-testid=net-ask]')!;
      const hit = (e: Element): boolean => {
        const r = e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      };
      const top = [...document.querySelectorAll('.ek-bar button, .net-code-row button, [data-testid=net-launch], [data-testid=net-launch-solo]')].filter((e) => e.getClientRects().length > 0);
      return { yes: f('net-ask-yes'), no: f('net-ask-no'), launch: launch.bottom <= innerHeight, wide: box.scrollWidth <= box.clientWidth + 1, hidden: top.filter((e) => !hit(e)).map((e) => e.textContent), checked: box.querySelectorAll(':checked, [aria-checked=true]').length };
    });
    expect(look.yes).toEqual(look.no);
    expect(look.yes[1]).toBeGreaterThanOrEqual(44);
    expect({ ...look, yes: 0, no: 0 }).toEqual({ yes: 0, no: 0, launch: true, wide: true, hidden: [], checked: 0 });
    // Contenu exact et adresse IP, dépliés sur place.
    await p.getByTestId('net-what').locator('summary').click();
    await expect(p.getByTestId('net-what')).toContainText('adresse IP');
    await expect(p.getByTestId('net-what-exact')).toContainText(`"device": "${phone ? 'phone' : 'computer'}"`);
    await p.getByTestId('net-what').scrollIntoViewIfNeeded();
    await p.screenshot({ path: `test-results/bilan-${phone ? 'tel' : 'ordi'}-detail.png` });
    await p.getByTestId('net-ask-no').click();
    await expect(ask).toBeHidden();
    expect(await stored(p)).toBe('no');
    // Choix gardé sous la main dans le salon…
    await expect(p.getByTestId('net-what').locator('summary')).toHaveText('Bilan technique anonyme : non envoyé');
    await pick(p, 'net-reports', 'yes');
    expect(await stored(p)).toBe('yes');
    // … et dans les réglages.
    await p.close();
    p = await open(c, phone);
    await openFeature(p, 'graphics', phone ? 'tap' : 'click');
    const row = p.locator('.gs-reports');
    await expect(row).toContainText('Oui');
    await row.click();
    await expect(row).toContainText('Non');
    expect(await stored(p)).toBe('no');
    await p.close();
    // Vue sans réponse : elle n'est plus reposée, et reste un non.
    p = await open(c, phone);
    await p.evaluate((k) => localStorage.removeItem(k), KEY);
    await create(p, phone);
    await expect(p.getByTestId('net-ask')).toBeVisible();
    await p.close();
    p = await open(c, phone);
    await create(p, phone);
    await expect(p.getByTestId('net-ask')).toBeHidden();
    expect(await stored(p)).toBe('asked');
    await expect(p.getByTestId('net-what').locator('summary')).toHaveText('Bilan technique anonyme : non envoyé');
    await c.close();
  });

test('course finie : un bilan pour l’hôte qui a dit oui, aucun pour l’invité sans réponse', async ({ browser }) => {
  test.setTimeout(300_000);
  relay.events.length = relay.reads.length = 0;
  const c = await context(browser, false);
  const host = await open(c, false);
  const code = await create(host, false);
  await host.getByTestId('net-ask-yes').click();
  // Le stockage est commun aux deux onglets : l'invité a le sien, dans un autre contexte de stockage simulé.
  const guest = await c.newPage();
  await guest.addInitScript((k) => {
    const get = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key: string) {
      return key === k ? 'asked' : get.call(this, key);
    };
  }, KEY);
  await guest.goto(`/?net=loopback&nosw=1&reports=${relay.url}&room=${code}`);
  for (const p of [host, guest]) await p.waitForFunction(() => ((window.__game?.net as { seats?: number })?.seats ?? 0) === 2, null, { timeout: 60_000 });
  await host.getByTestId('net-track').selectOption('test');
  await pick(host, 'net-laps', '1');
  await host.getByTestId('net-launch').click();
  for (const p of [host, guest]) {
    await p.waitForFunction(() => (window.__game!.net as { race?: { started: boolean } }).race?.started === true, null, { timeout: 60_000 });
    await p.evaluate(() => {
      window.setInterval(() => {
        const g = window.__game!;
        const k = g.race.karts[0];
        const t = g.track!.centerline.getPointAt((g.track!.project(k.position).t + 12 / g.track!.length) % 1);
        const a = Math.atan2(t.x - k.position.x, t.z - k.position.z) - k.yaw;
        g.setVirtualInput({ throttle: k.speed > 34 ? 0 : 1, steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(a), Math.cos(a)) * 2.5)) }, 0);
      }, 16);
    });
  }
  await host.waitForFunction(() => window.__game!.race.racers[0].finished, null, { timeout: 180_000 });
  expect([relay.reads.length, relay.events.length], 'rien pendant la course').toEqual([0, 0]);
  await host.waitForFunction(() => window.__game!.race.playerFinishTime >= 0, null, { timeout: 180_000 });
  const t0 = Date.now();
  await expect.poll(() => relay.events.length, { timeout: 60_000 }).toBe(1);
  console.log(`[bilan] ${Date.now() - t0} ms, ${JSON.stringify(relay.events[0]).length} octets\n${JSON.stringify(relay.events[0])}`);
  const body = JSON.parse(relay.events[0].content) as Record<string, unknown>;
  expect(body).toMatchObject({ role: 'host', device: 'computer', browser: 'chrome', track: 'test', humans: 2, mode: 'race' });
  for (const p of [host, guest]) await expect(p.getByTestId('net-lobby')).toBeVisible({ timeout: 60_000 });
  // Le contenu affiché est celui qui est parti.
  expect(JSON.parse((await host.getByTestId('net-what-exact').textContent())!)).toEqual(body);
  await host.waitForTimeout(3000);
  expect(relay.events).toHaveLength(1);
  expect(await guest.evaluate(() => (window.__game!.net as { reports: unknown }).reports)).toEqual({ pending: 0, last: '' });
  await c.close();
});
