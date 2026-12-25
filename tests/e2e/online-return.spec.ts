/**
 * Absences en pleine course (docs/ONLINE.md § Absence et retour) : une page figée n'est pas un départ, un joueur
 * disparu puis revenu reprend son kart, un vrai départ reste détecté aussi vite.
 */
import { pick } from './helpers/choice';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';
import { startMiniBroker } from './helpers/miniBroker';

test.use({ launchOptions: { args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] } });
test.setTimeout(150_000);

type Net = { role: string; seats?: number; inRace?: boolean; log?: string[]; race?: { started: boolean; snapshotsReceived: number } | null };
const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as unknown as Net);
const freeze = (p: Page, ms: number): Promise<void> =>
  p.evaluate((d) => {
    const end = performance.now() + d;
    while (performance.now() < end);
  }, ms);
/** Le kart de l'invité est-il conduit par un stagiaire chez l'hôte ? */
const bot = (host: Page): Promise<boolean> => host.evaluate(() => (window.__game!.game as unknown as { net: { isBot(i: number): boolean } }).net.isBot(1));
const ready = async (p: Page, n: number): Promise<void> => {
  await p.waitForFunction((k) => (window.__game!.net as unknown as Net).seats === k, n, { timeout: 30_000 });
};

/** Permet de couper la liaison WebRTC en pleine course. */
const trackPeers = (p: Page): Promise<unknown> =>
  p.addInitScript(() => {
    const w = window as unknown as { __pcs: RTCPeerConnection[]; RTCPeerConnection: typeof RTCPeerConnection };
    w.__pcs = [];
    const Base = w.RTCPeerConnection;
    w.RTCPeerConnection = class extends Base {
      constructor(c?: RTCConfiguration) {
        super(c);
        w.__pcs.push(this);
      }
    };
  });

async function race(browser: Browser, q: string, separate = false): Promise<{ host: Page; guest: Page; close: () => Promise<void> }> {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 560 } });
  const ctx2 = separate ? await browser.newContext({ viewport: { width: 900, height: 560 } }) : ctx;
  const host = await ctx.newPage();
  await trackPeers(host);
  await host.goto(`/${q}`);
  await openFeature(host, 'online');
  await host.locator('[data-testid=net-public]').uncheck();
  await host.locator('[data-testid=net-create]').click();
  await expect(host.locator('[data-testid=net-room-code]')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  const code = (await host.locator('[data-testid=net-room-code]').textContent())!.trim();
  const guest = await ctx2.newPage();
  await guest.goto(`/${q}&room=${code}`);
  for (const p of [host, guest]) await ready(p, 2);
  await host.locator('[data-testid=net-track]').selectOption('test');
  await pick(host, 'net-laps', '3');
  await host.locator('[data-testid=net-launch]').click();
  for (const p of [host, guest]) await p.waitForFunction(() => (window.__game!.net as unknown as Net).race?.started === true && window.__game!.race.phase === 'racing', null, { timeout: 30_000 });
  return {
    host,
    guest,
    close: async () => {
      await ctx.close();
      if (separate) await ctx2.close();
    },
  };
}

/** Les deux sont en course, et le kart de l'invité obéit à l'invité (il freine : le kart s'arrête chez l'hôte). */
async function guestDrives(host: Page, guest: Page): Promise<void> {
  await expect.poll(() => bot(host), { timeout: 10_000 }).toBe(false);
  for (const p of [host, guest]) {
    const n = await net(p);
    expect(n.role, n.log?.join('\n')).not.toBe('off');
    expect(n.inRace).toBe(true);
    expect(n.seats).toBe(2);
  }
  const s0 = (await net(guest)).race!.snapshotsReceived;
  // Aucune touche chez l'invité : un stagiaire roulerait, son kart à lui finit par s'arrêter.
  await expect.poll(() => host.evaluate(() => Math.abs(window.__game!.race.karts[1].speed)), { timeout: 15_000 }).toBeLessThan(1);
  await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
  await expect.poll(() => host.evaluate(() => Math.abs(window.__game!.race.karts[1].speed)), { timeout: 10_000 }).toBeGreaterThan(5);
  await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 0 }));
  expect((await net(guest)).race!.snapshotsReceived).toBeGreaterThan(s0);
  await expect
    .poll(
      async () => {
        const [a, b] = await Promise.all([host.evaluate(() => window.__game!.race.karts[1].position.toArray()), guest.evaluate(() => window.__game!.race.karts[0].position.toArray())]);
        return Math.hypot(a[0] - b[0], a[2] - b[2]);
      },
      { timeout: 15_000 },
    )
    .toBeLessThan(3);
}

for (const mode of ['loopback', 'WebRTC + relais'] as const) {
  const start = async (browser: Browser): Promise<{ host: Page; guest: Page; close: () => Promise<void> }> => {
    if (mode === 'loopback') return race(browser, '?net=loopback');
    const broker = await startMiniBroker(40, 50);
    const r = await race(browser, `?net=loopback-rtc&relay=${broker.url}`);
    return { ...r, close: async () => (await r.close(), await broker.close()) };
  };

  test(`${mode} : hôte figé 10 s en course, l’invité l’attend et garde son kart`, async ({ browser }) => {
    const { host, guest, close } = await start(browser);
    const stall = freeze(host, 10_000);
    const warned = guest
      .locator('.net-hud-ping', { hasText: 'Hôte muet…' })
      .waitFor({ timeout: 9500 })
      .then(() => true, () => false);
    await stall;
    await guestDrives(host, guest);
    expect(await warned, 'invité prévenu').toBe(true);
    expect((await net(host)).log!.join('\n')).not.toContain('retiré');
    await close();
  });

  test(`${mode} : invité figé 10 s en course, il reprend son kart au stagiaire`, async ({ browser }) => {
    const { host, guest, close } = await start(browser);
    const stall = freeze(guest, 10_000);
    // Même délai qu'avant pour le remplacer.
    await expect.poll(() => bot(host), { timeout: 9000 }).toBe(true);
    await stall;
    await expect.poll(async () => (await net(host)).log!.join('\n'), { timeout: 10_000 }).toContain('Invité revenu');
    await guestDrives(host, guest);
    await close();
  });
}

test('les deux postes figés 10 s : personne n’est retiré', async ({ browser }) => {
  const { host, guest, close } = await race(browser, '?net=loopback');
  await Promise.all([freeze(host, 10_000), freeze(guest, 10_000)]);
  await guestDrives(host, guest);
  await close();
});

test('invité relayé figé 14 s : il revient par le relais et reprend son kart', async ({ browser }) => {
  const broker = await startMiniBroker(40, 50);
  const { host, guest, close } = await race(browser, `?net=relay-local&relay=${broker.url}`, true);
  const stall = freeze(guest, 14_000);
  await expect.poll(() => bot(host), { timeout: 11_000 }).toBe(true);
  await stall;
  await guestDrives(host, guest);
  await close();
  await broker.close();
});

test('vrais départs : plantage de l’hôte détecté sans sursis et l’invité prend la suite, fermeture de l’invité immédiate', async ({ browser }) => {
  const a = await race(browser, '?net=loopback-rtc');
  const cdp = await a.host.context().newCDPSession(a.host);
  const t0 = Date.now();
  void cdp.send('Page.crash').catch(() => {});
  await a.guest.waitForFunction(() => (window.__game!.net as unknown as Net).role === 'host', null, { timeout: 15_000 });
  const ms = Date.now() - t0;
  console.log('[retour] plantage de l’hôte vu en', ms, 'ms');
  expect(ms).toBeLessThan(9000);
  await a.close();
  const b = await race(browser, '?net=loopback');
  await b.guest.close();
  await expect.poll(() => bot(b.host), { timeout: 2000 }).toBe(true);
  await b.close();
});

test('téléphone sur une autre application : page suspendue 14 s, liaison directe morte, retour par le relais', async ({ browser }) => {
  const broker = await startMiniBroker(40, 50);
  const { host, guest, close } = await race(browser, `?net=loopback-rtc&relay=${broker.url}`);
  const stall = freeze(guest, 14_000);
  await host.evaluate(() => (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs.forEach((pc) => pc.close()));
  await expect.poll(() => bot(host), { timeout: 11_000 }).toBe(true);
  await stall;
  await guestDrives(host, guest);
  expect(await guest.evaluate(() => (window.__game!.net as unknown as { peers: { path: string }[] }).peers.some((p) => p.path === 'relay'))).toBe(true);
  await close();
  await broker.close();
});
