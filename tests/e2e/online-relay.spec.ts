/**
 * E2E du relais de secours (docs/ONLINE.md § Relais), sans Internet : broker MQTT local, contextes navigateur SÉPARÉS.
 *  - `?net=relay-local` : aucune liaison directe possible ; `?net=loopback-rtc&relay=…` : vrai WebRTC + relais.
 */
import { pick } from './helpers/choice';
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { startMiniBroker, type MiniBroker } from './helpers/miniBroker';
import { openFeature } from './helpers/menu';

test.use({ launchOptions: { args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] } });

type Net = Record<string, unknown> & {
  players?: { name: string }[];
  seats?: number;
  peers?: { id: string; rtt: number; path: string }[];
  ping?: number;
  log?: string[];
  signal?: { relay?: { state: string; link: string; framesOut: number; bytesOut: number; lost: number; rejected: number } };
  race?: { started: boolean; snapshotsReceived: number; reconcileError: number; snaps: number } | null;
  lobbyInRace?: boolean;
};
const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as Net);

async function open(browser: Browser, query: string, ctx?: BrowserContext): Promise<{ page: Page; ctx: BrowserContext; errors: string[] }> {
  const c = ctx ?? (await browser.newContext());
  const page = await c.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Permet de couper WebRTC en pleine course.
  await page.addInitScript(() => {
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
  await page.goto(`/${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  return { page, ctx: c, errors };
}

async function createRoom(p: Page): Promise<string> {
  await openFeature(p, 'online');
  await p.locator('[data-testid=net-name]').fill('Hôte');
  await p.locator('[data-testid=net-public]').uncheck();
  await p.locator('[data-testid=net-create]').click();
  await expect(p.locator('[data-testid=net-room-code]')).toHaveText(/^[A-HJ-NP-Z]{5}$/);
  return (await p.locator('[data-testid=net-room-code]').textContent())!.trim();
}

async function autopilot(p: Page, player = 0): Promise<void> {
  await p.evaluate((pl) => {
    const g = window.__game!;
    window.setInterval(() => {
      const k = g.race.karts[pl];
      const tr = g.track;
      if (!k || !tr) return;
      const target = tr.centerline.getPointAt((tr.project(k.position).t + 12 / tr.length) % 1);
      let d = Math.atan2(target.x - k.position.x, target.z - k.position.z) - k.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      g.setVirtualInput({ throttle: 1, steer: Math.max(-1, Math.min(1, -d * 2.5)) }, pl);
    }, 16);
  }, player);
}

const seats = (p: Page, n: number): Promise<unknown> => p.waitForFunction((k) => ((window.__game!.net as Net).seats ?? 0) === k, n, { timeout: 30_000 });
const started = (p: Page): Promise<unknown> => p.waitForFunction(() => ((window.__game!.net as Net).race?.started ?? false) === true, null, { timeout: 20_000 });
const finished = (p: Page): Promise<unknown> => p.waitForFunction(() => window.__game!.race.playerFinishTime >= 0, null, { timeout: 180_000 });

async function setup(host: Page, laps: string): Promise<void> {
  await host.locator('[data-testid=net-track]').selectOption('test');
  await pick(host, 'net-laps', laps);
}

test.describe('En ligne — relais de secours', () => {
  test.setTimeout(420_000);
  test.use({ actionTimeout: 20_000 });
  let broker: MiniBroker;
  test.beforeEach(async () => {
    broker = await startMiniBroker(40, 50);
  });
  test.afterEach(async () => {
    await broker.close();
  });

  test('WebRTC impossible : salon, course, arrivée, retour au salon ; un second service prend la suite', async ({ browser }) => {
    const spare = await startMiniBroker(40, 50);
    const q = `?net=relay-local&relay=${broker.url},${spare.url}`;
    const { page: host, errors: e1 } = await open(browser, q);
    const code = await createRoom(host);
    await host.waitForTimeout(500);
    expect(broker.published.length).toBe(0); // rien n'est émis tant que personne n'appelle
    const { page: guest, errors: e2 } = await open(browser, `${q}&room=${code}`);
    await expect(guest.locator('[data-testid=net-room-status]')).not.toContainText('bloque', { timeout: 1000 });
    await seats(host, 2);
    await seats(guest, 2);
    expect((await net(host)).peers![0].path).toBe('relay');
    await expect(host.locator('.net-relay')).toBeVisible({ timeout: 10_000 });
    await expect(guest.locator('[data-testid=net-diag-summary]')).toContainText('connexion relayée');
    await guest.screenshot({ path: 'test-results/relay-lobby.png' });
    await setup(host, '2');
    await host.waitForTimeout(300);
    const before = broker.published.length;
    await host.waitForTimeout(5000);
    expect(broker.published.length - before, 'salon au repos').toBeLessThan(30);

    await host.locator('[data-testid=net-launch]').click();
    for (const p of [host, guest]) await started(p);
    for (const p of [host, guest]) await autopilot(p);
    await guest.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 20_000 });
    const s0 = (await net(guest)).race!.snapshotsReceived;
    const n0 = broker.published.length;
    await guest.waitForTimeout(8000);
    const s1 = (await net(guest)).race!;
    expect((s1.snapshotsReceived - s0) / 8).toBeGreaterThan(4);
    expect((broker.published.length - n0) / 8, 'trames/s des deux postes').toBeLessThan(25);
    await expect(guest.locator('[data-testid=net-ping]')).toContainText('Connexion relayée');
    const [a, b] = await Promise.all([host.evaluate(() => window.__game!.race.karts[1].position.toArray()), guest.evaluate(() => window.__game!.race.karts[0].position.toArray())]);
    expect(Math.hypot(a[0] - b[0], a[2] - b[2]), 'écart hôte / prédiction (m)').toBeLessThan(20);
    await guest.screenshot({ path: 'test-results/relay-race.png' });
    // Panne du service en pleine course : reprise sur le second, sans départ.
    broker.fail();
    await guest.waitForFunction(() => (window.__game!.net as Net).signal?.relay?.link === 'local2', null, { timeout: 8000 });
    await guest.waitForTimeout(1500);
    expect((await net(guest)).race!.snapshotsReceived).toBeGreaterThan(s1.snapshotsReceived);
    expect(await host.evaluate(() => window.__game!.race.humanIds.length)).toBe(2);
    for (const p of [host, guest]) await finished(p);
    for (const p of [host, guest]) await expect(p.locator('[data-testid=net-lobby]')).toBeVisible({ timeout: 40_000 });
    const h = await net(host);
    expect(h.lobbyInRace).toBe(false);
    expect(h.players!.length).toBe(2);
    expect(h.log!.join('\n')).not.toContain('délai dépassé');
    console.log('relais local :', JSON.stringify((await net(guest)).signal?.relay), 'ping', (await net(guest)).ping, 'sauts', s1.snaps);
    // Départ de l'invité : immédiat.
    await guest.close();
    await seats(host, 1);
    expect(e1.concat(e2)).toEqual([]);
    await spare.close();
  });

  test('3 postes : un invité en direct, un par relais ; coupure du direct en course', async ({ browser }) => {
    const shared = await browser.newContext(); // hôte et invité direct : même navigateur (signalisation locale)
    const q = `?net=loopback-rtc&relay=${broker.url}`;
    const { page: host, errors: e1 } = await open(browser, q, shared);
    const code = await createRoom(host);
    const { page: direct, errors: e2 } = await open(browser, `${q}&room=${code}`, shared);
    await seats(host, 2);
    const { page: far, errors: e3 } = await open(browser, `?net=relay-local&relay=${broker.url}&room=${code}`);
    await seats(host, 3);
    for (const p of [direct, far]) await seats(p, 3);
    expect((await net(host)).peers!.map((p) => p.path).sort()).toEqual(['direct', 'relay']);
    expect((await net(direct)).signal!.relay!.state).toBe('idle');
    await setup(host, '2');
    await host.locator('[data-testid=net-launch]').click();
    for (const p of [host, direct, far]) await started(p);
    for (const p of [host, direct, far]) await autopilot(p);
    await far.waitForTimeout(9000);
    for (const p of [direct, far]) expect((await net(p)).race!.snapshotsReceived).toBeGreaterThan(30);
    // Le WebRTC du poste direct meurt en pleine course → relais, même joueur, même kart.
    await direct.evaluate(() => (window as unknown as { __pcs: RTCPeerConnection[] }).__pcs.forEach((c) => c.close()));
    await direct.waitForFunction(() => (window.__game!.net as Net).peers?.some((p) => p.path === 'relay') ?? false, null, { timeout: 8000 });
    const n = (await net(direct)).race!.snapshotsReceived;
    await direct.waitForFunction((k) => ((window.__game!.net as Net).race?.snapshotsReceived ?? 0) > k + 10, n, { timeout: 8000 });
    expect((await net(host)).players!.length).toBe(3);
    for (const p of [host, direct, far]) await finished(p);
    for (const p of [host, direct, far]) await expect(p.locator('[data-testid=net-lobby]')).toBeVisible({ timeout: 40_000 });
    expect((await net(host)).players!.length).toBe(3);
    expect(e1.concat(e2, e3)).toEqual([]);
  });

  test('2 joueurs sur le poste relayé', async ({ browser }) => {
    const q = `?net=relay-local&relay=${broker.url}`;
    const { page: host, errors: e1 } = await open(browser, q);
    const code = await createRoom(host);
    const { page: duo, errors: e2 } = await open(browser, `${q}&room=${code}`);
    await seats(host, 2);
    await seats(duo, 2);
    await duo.locator('[data-testid=net-duo]').click();
    await seats(host, 3);
    await setup(host, '1');
    await host.locator('[data-testid=net-launch]').click();
    for (const p of [host, duo]) await started(p);
    await autopilot(host);
    await autopilot(duo, 0);
    await autopilot(duo, 1);
    await duo.waitForTimeout(9000);
    // Les deux karts du poste avancent chez l'hôte.
    for (const i of [1, 2]) expect(await host.evaluate((k) => window.__game!.racers[k].progress, i)).toBeGreaterThan(20);
    for (const p of [host, duo]) await finished(p);
    for (const p of [host, duo]) await expect(p.locator('[data-testid=net-lobby]')).toBeVisible({ timeout: 40_000 });
    expect((await net(host)).seats).toBe(3);
    expect(e1.concat(e2)).toEqual([]);
  });
});
