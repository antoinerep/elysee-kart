/**
 * Chaque circuit et chaque variante démarre et s'affiche, sur ordinateur et en version téléphone (~30 s en tout).
 * À lancer dès qu'on touche au rendu, à la mémoire ou au chargement des circuits.
 */
import { test, expect } from '@playwright/test';

const IDS = [
  'test', 'lyon', 'hambourg', 'monistrol', 'lille', 'paris', 'rome', 'berlin', 'marseille', 'bruxelles', 'londres', 'venise', 'repas', 'chambre', 'caventou', 'stadtpark', 'musee', 'stade', 'saintquentin', 'saintefoy', 'marches',
  'lyon:night', 'hambourg:rain', 'hambourg:hafenfest', 'paris:strike', 'lille:braderie', 'monistrol:conscrits', 'monistrol:burle', 'stade:concert', 'musee:vernissage', 'venise:carnaval', 'venise:acqua', 'chambre:noel', 'londres:couronnement', 'caventou:ecole', 'marseille:sardine', 'bruxelles:fleurs', 'repas:mirror', 'caventou:mirror', 'stadtpark:mirror', 'stadtpark:oldtimer', 'rome:antique', 'repas:dessert', 'berlin:nuit89', 'marches:tempete',
];

for (const [device, query] of [['ordinateur', '/?nosw'], ['téléphone', '/?nosw&mobile=1']] as const) {
  test(`tous les circuits démarrent, ${device}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(query);
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    for (const id of IDS) {
      const draws = await page.evaluate(async (key) => {
        const [trackId, variant] = key.split(':');
        await window.__game!.startRace({ trackId, variant: variant as 'mirror' | undefined, skipCountdown: true });
        await new Promise((r) => setTimeout(r, 700));
        return window.__game!.stats.drawCalls;
      }, id);
      expect(draws, id).toBeGreaterThan(5);
      expect(errors, id).toEqual([]);
      if (id === 'repas') await page.screenshot({ path: `test-results/repas-${device}.png` });
    }
  });
}
