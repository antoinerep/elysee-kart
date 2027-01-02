/**
 * Grands Prix : Coupe de France accélérée (`__game.gp.finishRace()` termine chaque manche) → tableau final →
 * « Résultats du scrutin » (intentions de vote) → podium 3D → trophée d'or sauvegardé et affiché après
 * rechargement ; reprise d'une coupe interrompue.
 */
import { test, expect, type Page } from '@playwright/test';
import { driverCard, openFeature, duoGrid } from './helpers/menu';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

type GpDebug = {
  racing: boolean;
  raceIndex: number;
  trackId: string | null;
  opponents: string[];
  percents: { characterId: string; pct: number; points: number }[];
  podium: boolean;
  title: string;
  standings: { id: string; points: number }[];
};
const gp = (page: Page): Promise<GpDebug> => page.evaluate(() => window.__game!.gp as unknown as GpDebug);

/** Titre → Grand Prix → coupe (difficulté 150cc) → pilote par défaut. */
const startFrance = (page: Page): Promise<void> => startCup(page, 'france');
async function startCup(page: Page, cup: string): Promise<void> {
  await page.evaluate(() => localStorage.setItem('elysee-kart.difficulty', '150cc'));
  await openFeature(page, 'gp');
  await expect(page.locator('.gp-menu')).toBeVisible();
  await page.locator(`.gp-cup-${cup}`).click();
  await expect(page.locator('.char-grid')).toBeVisible();
  await page.locator('.char-card', { hasText: 'Philippe' }).click();
  await page.waitForFunction(() => (window.__game!.gp as { racing: boolean }).racing, null, { timeout: 20_000 });
}

/** Termine la manche, ouvre « Résultats du scrutin ». */
async function finishRace(page: Page): Promise<void> {
  await page.evaluate(() => window.__game!.gp.finishRace());
  await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('.overlay.results .menu-btn').first()).toHaveText('Résultats du scrutin');
  await page.locator('.overlay.results .menu-btn').first().click();
  await expect(page.locator('.gp-scrutin')).toBeVisible();
}

test.describe('Grand Prix', () => {
  for (const vp of [
    { nom: 'MacBook', width: 1440, height: 900 },
    { nom: 'téléphone en paysage', width: 844, height: 390 },
  ]) {
    test(`Menu Grand Prix : retour au choix du mode (${vp.nom})`, async ({ page }) => {
      await page.setViewportSize(vp);
      const errors = await load(page);
      const modes = page.locator('.hub-play');
      const menu = page.locator('.gp-menu');
      const back = menu.locator('.menu-back');
      await openFeature(page, 'gp');
      await expect(back).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: `test-results/gp-retour-${vp.width}.png` });
      // Au clic, puis avec Échap.
      await back.click();
      await expect(menu).toBeHidden();
      await expect(modes).toBeVisible();
      await openFeature(page, 'gp');
      await expect(menu).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(modes).toBeVisible();
      // Écran pilote → retour à la coupe → retour au choix du mode.
      await openFeature(page, 'gp');
      await page.locator('.gp-cup-france').click();
      await page.locator('.overlay.menu:not(.hidden) .menu-back').click();
      await expect(menu).toBeVisible();
      await back.click();
      await expect(modes).toBeVisible();
      expect(errors).toEqual([]);
    });
  }

  for (const vp of [{ width: 1280, height: 720 }, { width: 844, height: 390 }, { width: 568, height: 320 }]) {
    test(`cinq coupes lisibles sans débordement ${vp.width}×${vp.height}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await load(page);
      await openFeature(page, 'gp');
      await expect(page.locator('.gp-cup')).toHaveCount(5);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `test-results/gp-coupes-${vp.width}.png` });
      const bad = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.gp-cup')].filter((c) => {
          const r = c.getBoundingClientRect();
          return r.left < 0 || r.right > innerWidth || c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1;
        }).map((c) => c.dataset.cup),
      );
      expect(bad).toEqual([]);
      await expect(page.locator('.gp-go')).toBeInViewport({ ratio: 1 });
    });
  }

  for (const [cup, tracks] of [['capitales', ['londres', 'bruxelles', 'berlin']], ['banquet', ['marseille', 'venise', 'repas']]] as const) {
    test(`coupe ${cup} : trois manches jusqu'au podium`, async ({ page }) => {
      const errors = await load(page);
      await page.evaluate(() => localStorage.removeItem('elysee-kart.gp.v1'));
      await startCup(page, cup);
      for (let i = 0; i < 3; i++) {
        await page.waitForFunction((n) => (window.__game!.gp as { racing: boolean; raceIndex: number }).racing && (window.__game!.gp as { raceIndex: number }).raceIndex === n, i);
        expect((await gp(page)).trackId).toBe(tracks[i]);
        await finishRace(page);
        await expect(page.locator('.gp-scrutin .gp-vote')).toHaveCount(8);
        await page.locator('.gp-continue').click();
      }
      await expect(page.locator('.gp-podium')).toBeVisible();
      expect(errors).toEqual([]);
    });
  }

  test('Coupe de France : 3 manches, scrutin, podium, trophée après rechargement', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => localStorage.removeItem('elysee-kart.gp.v1'));
    await startFrance(page);
    const first = await gp(page);
    expect(first.trackId).toBe('lille');
    expect(first.opponents).toHaveLength(7);
    await expect(page.locator('.hud-gp')).toContainText('course 1/3');

    const tracks = ['lille', 'monistrol', 'lyon'];
    for (let i = 0; i < 3; i++) {
      const d = await gp(page);
      expect(d.trackId).toBe(tracks[i]);
      // mêmes 7 adversaires à chaque manche
      const racers = await page.evaluate(() => window.__game!.racers.map((r) => r.character.id));
      expect(racers.slice(1).sort()).toEqual([...first.opponents].sort());
      await finishRace(page);
      await expect(page.locator('.gp-scrutin')).toContainText('Résultats du scrutin');
      await expect(page.locator('.gp-scrutin .gp-vote')).toHaveCount(8);
      const after = await gp(page);
      expect(after.percents[0].characterId).toBe('philippe');
      expect(after.percents[0].points).toBe(15 * (i + 1));
      const sum = after.percents.reduce((a, p) => a + p.pct, 0);
      expect(Math.abs(sum - 100)).toBeLessThan(0.6);
      // barres animées : largeur > 0 après la transition
      await expect
        .poll(async () => page.locator('.gp-vote.me .bar i').evaluate((e) => (e as HTMLElement).getBoundingClientRect().width))
        .toBeGreaterThan(10);
      await page.locator('.gp-continue').click();
      if (i < 2) {
        await page.waitForFunction((n) => (window.__game!.gp as { racing: boolean; raceIndex: number }).racing && (window.__game!.gp as { raceIndex: number }).raceIndex === n, i + 1);
        await expect(page.locator('.hud-gp')).toContainText('Général : 1er');
      }
    }

    // Podium
    await expect(page.locator('.gp-podium')).toBeVisible();
    const pd = await gp(page);
    expect(pd.podium).toBe(true);
    expect(pd.title).toBe('Élu au premier tour !');
    await expect(page.locator('.gp-podium-title')).toHaveText('Élu au premier tour !');
    // La réplique du vainqueur ne couvre pas les textes ni le bouton du podium.
    const gap = await page.evaluate(() => {
      const sub = document.querySelector<HTMLElement>('#hud .pw-subtitle')!;
      sub.classList.remove('hidden');
      if (!sub.textContent) sub.textContent = 'Réplique du vainqueur';
      return document.querySelector('.gp-podium-box')!.getBoundingClientRect().top - sub.getBoundingClientRect().bottom;
    });
    expect(gap).toBeGreaterThan(0);
    await page.waitForTimeout(400);
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.gp.v1') ?? 'null'));
    expect(stored.best['france|150cc'].rank).toBe(1);
    expect(stored.resume).toBeNull();

    await page.locator('.gp-done').click();
    await expect(page.locator('.gp-menu')).toBeVisible();
    await expect(page.locator('.gp-cup-france .gp-trophy.gold')).toBeVisible();

    // Rechargement : le trophée est toujours là
    await page.reload();
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    await openFeature(page, 'gp');
    await expect(page.locator('.gp-cup-france .gp-cup-best')).toHaveAttribute('data-trophy', 'gold');
    await expect(page.locator('.gp-cup-europe .gp-cup-best')).toHaveAttribute('data-trophy', '');
    expect(errors).toEqual([]);
  });

  test('coupe interrompue → reprise à la manche suivante avec les mêmes adversaires', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => localStorage.removeItem('elysee-kart.gp.v1'));
    await startFrance(page);
    const first = await gp(page);
    await finishRace(page);
    await page.locator('.gp-continue').click();
    await page.waitForFunction(() => (window.__game!.gp as { raceIndex: number }).raceIndex === 1);
    // quitte en pleine 2e manche
    await page.evaluate(() => window.__game!.game.toMenu());
    await expect(page.locator('.gp-menu')).toBeVisible();
    await page.reload();
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    await openFeature(page, 'gp');
    await expect(page.locator('.gp-resume')).toBeVisible();
    await expect(page.locator('.gp-resume')).toContainText('course 2/3');
    await page.locator('.gp-resume').click();
    await page.waitForFunction(() => (window.__game!.gp as { racing: boolean }).racing);
    const d = await gp(page);
    expect(d.raceIndex).toBe(1);
    expect(d.trackId).toBe('monistrol');
    expect([...d.opponents].sort()).toEqual([...first.opponents].sort());
    expect(d.standings.find((s) => s.id === 'philippe')!.points).toBe(15);
    expect(errors).toEqual([]);
  });

  test('2 joueurs (écran partagé) : classement commun, podium en vue solo', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => localStorage.removeItem('elysee-kart.gp.v1'));
    await openFeature(page, 'gp');
    await page.locator('.gp-player-btn').nth(1).click();
    await page.locator('.gp-cup-france').click();
    await (await driverCard(page, 'philippe', 'click', duoGrid(1))).click();
    await (await driverCard(page, 'lepen', 'click', duoGrid(2))).click();
    await page.waitForFunction(() => (window.__game!.gp as { racing: boolean }).racing, null, { timeout: 20_000 });
    expect(await page.evaluate(() => window.__game!.split.players)).toBe(2);
    const d = await gp(page);
    expect(d.opponents).toHaveLength(6);
    expect(d.standings.filter((s) => (s as { human: number }).human >= 0)).toHaveLength(2);
    for (let i = 0; i < 3; i++) {
      await finishRace(page);
      await expect(page.locator('.gp-scrutin .ptag')).toHaveCount(4); // J1 + J2, dans les 2 colonnes
      await page.locator('.gp-continue').click();
    }
    await expect(page.locator('.gp-podium')).toBeVisible();
    expect(await page.evaluate(() => window.__game!.split.layout)).toBe('none');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('elysee-kart.gp.v1') ?? 'null'));
    expect(stored.best['france|150cc'].rank).toBe(1);
    expect(errors).toEqual([]);
  });
});
