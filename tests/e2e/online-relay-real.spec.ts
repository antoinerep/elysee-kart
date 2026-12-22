/**
 * Relais de secours par Internet, avec les vrais services publics et WebRTC neutralisé des deux côtés — OPTIONNEL :
 *   ONLINE_REAL=1 npx playwright test tests/e2e/online-relay-real.spec.ts
 * Environ une minute de course par test : ne pas lancer en boucle (services gratuits, partagés).
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

type Net = { players?: unknown[]; peers?: { path: string; rtt: number; p50: number; p95: number }[]; log?: string[]; bytesInPerSec?: number; bytesOutPerSec?: number; signal?: { relay?: Record<string, unknown> }; race?: { snapshotsReceived: number; reconcileError: number; snaps: number; interpDelay?: number } | null };
const net = (p: Page): Promise<Net> => p.evaluate(() => window.__game!.net as Net);

async function fresh(browser: Browser, url: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(url);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  return page;
}
async function drive(p: Page): Promise<void> {
  await p.evaluate(() => {
    const g = window.__game!;
    window.setInterval(() => {
      const k = g.race.karts[0];
      const target = g.track.centerline.getPointAt((g.track.project(k.position).t + 12 / g.track.length) % 1);
      let d = Math.atan2(target.x - k.position.x, target.z - k.position.z) - k.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      g.setVirtualInput({ throttle: 1, steer: Math.max(-1, Math.min(1, -d * 2.5)) });
    }, 16);
  });
}

test.describe('Relais réel (ONLINE_REAL=1)', () => {
  test.skip(process.env.ONLINE_REAL !== '1', 'test réseau réel désactivé (ONLINE_REAL=1 pour l’activer)');
  test.setTimeout(240_000);
  for (const [name, extra, expectLink] of [
    ['port 443 seulement', '&ports=443', 'shiftr'],
    ['Nostr seul (dernier recours)', '&ports=443&relayKind=nostr', 'nostr'],
  ] as const)
    test(name, async ({ browser }) => {
      const only = process.env.RELAY_CASE;
      test.skip(!!only && !name.includes(only));
      const h = await fresh(browser, `/?net=relay${extra}`);
      await openFeature(h, 'online');
      await h.locator('[data-testid=net-public]').uncheck();
      await h.locator('[data-testid=net-create]').click();
      await expect(h.locator('[data-testid=net-room-code]')).toHaveText(/^[A-HJ-NP-Z]{5}$/, { timeout: 30_000 });
      const code = (await h.locator('[data-testid=net-room-code]').textContent())!.trim();
      const g = await fresh(browser, `/?net=relay${extra}&room=${code}`);
      const t0 = Date.now();
      for (const p of [h, g]) await p.waitForFunction(() => ((window.__game!.net as Net).players?.length ?? 0) === 2, null, { timeout: 45_000 });
      console.log(name, ': raccord en', ((Date.now() - t0) / 1000).toFixed(1), 's après chargement');
      expect((await net(g)).peers!.some((p) => p.path === 'relay')).toBe(true);
      await h.locator('[data-testid=net-track]').selectOption('test');
      await h.locator('[data-testid=net-launch]').click();
      await g.waitForFunction(() => ((window.__game!.net as Net).race?.snapshotsReceived ?? 0) > 5, null, { timeout: 30_000 });
      await drive(h);
      await drive(g);
      const a = await net(g);
      const rates: number[][] = [];
      for (let i = 0; i < 11; i++) {
        await g.waitForTimeout(5000);
        const [x, y] = [await net(g), await net(h)];
        rates.push([x.bytesOutPerSec ?? 0, x.bytesInPerSec ?? 0, y.bytesOutPerSec ?? 0]);
      }
      const [b, hb] = [await net(g), await net(h)];
      const avg = (k: number): number => Math.round(rates.reduce((s, r) => s + r[k], 0) / rates.length);
      console.log(JSON.stringify({ name, peerGuest: b.peers, peerHost: hb.peers, snapshotsPerS: ((b.race!.snapshotsReceived - a.race!.snapshotsReceived) / 55).toFixed(1), guestOut: avg(0), guestIn: avg(1), hostOut: avg(2), race: b.race, relayGuest: b.signal?.relay, relayHost: hb.signal?.relay }, null, 1));
      console.log(b.log!.join('\n'));
      expect(String(b.signal!.relay!.link)).toContain(expectLink);
      expect((b.race!.snapshotsReceived - a.race!.snapshotsReceived) / 55).toBeGreaterThan(2);
      expect((await net(h)).players!.length).toBe(2);
    });
});
