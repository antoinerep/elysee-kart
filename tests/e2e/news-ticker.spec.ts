/**
 * Bandeau « ÉLYSÉE INFO 24/24 » : visible en course, un dépassement simulé en tête produit une dépêche,
 * touche B pour masquer (réglage persisté).
 */
import { test, expect } from '@playwright/test';

interface NewsDebug {
  history: readonly string[];
  wire: readonly string[];
  visible: boolean;
  userEnabled: boolean;
  setEnabled(v: boolean): void;
}

test('un dépassement en tête produit une dépêche dans le bandeau', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  await page.evaluate(() => localStorage.removeItem('elysee-kart.newsTicker.v1'));
  await page.evaluate(() => window.__game!.startRace({ characterId: 'villepin', difficulty: '150cc', trackId: 'hambourg', skipCountdown: true }));
  await expect(page.locator('.news-ticker')).toBeVisible();
  await expect(page.locator('.news-live')).toHaveText('EN DIRECT');
  await expect(page.locator('.news-name')).toContainText('ÉLYSÉE INFO');

  // Passé la cohue du départ, on fige la course (pause) et on simule un changement de tête.
  await page.waitForFunction(() => window.__game!.race.raceTime > 5, null, { timeout: 20_000 });
  const names = await page.evaluate(() => {
    const g = window.__game!;
    g.game.setPaused(true);
    const rs = g.race.racers;
    const a = rs.find((r) => r.rank === 2)!;
    const b = rs.find((r) => r.rank === 1)!;
    a.rank = 1;
    b.rank = 2;
    // Un vrai changement de tête juste avant ferait refuser celui-ci (délais anti-répétition) : remis à zéro.
    const desk = (g.game.hud as unknown as { news: { desk: { lastAt: Map<string, number>; pairAt: number } } }).news.desk;
    desk.lastAt.clear();
    desk.pairAt = -1e9;
    const wire = (g.game.hud as unknown as { news: NewsDebug }).news.wire;
    (window as unknown as { __before: number }).__before = wire.length;
    return { a: a.character.name };
  });
  const last = (s: string): string => s.split(' ').pop()!;
  await page.waitForFunction(
    ({ a }) => {
      const news = (window.__game!.game.hud as unknown as { news: NewsDebug }).news;
      // Course figée : seule la prise de tête peut écrire. Certaines phrases ne citent que le nouveau premier.
      const before = (window as unknown as { __before: number }).__before;
      return news.wire.slice(before).some((t) => t.includes(a));
    },
    { a: last(names.a) },
    { timeout: 5_000 },
  );

  // Touche B : masque le bandeau et persiste le réglage.
  await page.evaluate(() => window.__game!.game.setPaused(false));
  await page.keyboard.press('KeyB');
  await expect(page.locator('.news-ticker')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('elysee-kart.newsTicker.v1'))).toBe('0');
  await page.keyboard.press('KeyB');
  await expect(page.locator('.news-ticker')).toBeVisible();
  expect(errors).toEqual([]);
});
