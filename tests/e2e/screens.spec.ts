/**
 * Règles communes des écrans (docs/REVUE-ECRANS.md, DESIGN.md § 8.3) : « ← Retour » à la même place partout, un seul
 * visible, qui ramène à l'écran précédent ; un panneau remplace l'écran d'où il vient ; pause courte au téléphone.
 */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { FEATURES, openFeature, type Feature } from './helpers/menu';

const BACK = '.ek-back';
const visible = (page: Page) => page.locator(`${BACK}:visible`);

async function load(browser: Browser, w: number, h: number): Promise<{ page: Page; errors: string[]; touch: boolean }> {
  const touch = h < 500;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?mobile=${touch ? 1 : 0}&nosw=1&net=loopback`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  return { page, errors, touch };
}

/** Un seul « ← Retour », libre d'accès ; renvoie sa position. */
async function backBox(page: Page, what: string): Promise<string> {
  await expect(visible(page), `${what} : un seul bouton`).toHaveCount(1);
  await expect(visible(page), what).toHaveText('← Retour');
  const r = await visible(page).evaluate((e) => {
    const b = e.getBoundingClientRect();
    const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    return { pos: [b.x, b.y, b.width, b.height].map(Math.round).join(' '), free: top === e, h: b.height };
  });
  expect(r.free, `${what} : bouton recouvert`).toBe(true);
  expect(r.h, what).toBeGreaterThanOrEqual(40);
  // Aucun autre bouton visible ne dit « Fermer », « Terminé », ✕ ou « Retour ».
  const others = await page.locator('#hud button:visible').evaluateAll((l) => l.filter((e) => !e.classList.contains('ek-back') && /^(✕|Fermer|Terminé|←? ?Retour.*)$/.test((e.textContent ?? '').trim())).map((e) => e.textContent));
  expect(others, `${what} : doublons`).toEqual([]);
  return r.pos;
}

const SCREENS: Exclude<Feature, 'tutorial' | 'cookies' | 'keys'>[] = ['race', 'gp', 'timeTrial', 'battle', 'teams', 'relais', 'conjugaison', 'duo', 'teamsDuo', 'online', 'workshop', 'audio', 'graphics', 'a11y', 'powers', 'records', 'stats', 'backup', 'about', 'feedback'];
const HOME: Record<string, string> = { '.play-btn': '.hub-play', '.party-btn': '.hub-party', '.options-btn': '.hub-options', '': '.overlay.title' };

for (const [w, h] of [[844, 390], [568, 320], [1280, 720]]) {
  test(`« ← Retour » : même place, un seul, ramène à l’écran précédent (${w}×${h})`, async ({ browser }) => {
    test.setTimeout(240_000);
    const { page, errors, touch } = await load(browser, w, h);
    const seen: Record<string, string> = {};
    const back = () => visible(page).click();
    await expect(visible(page)).toHaveCount(0); // titre
    for (const f of SCREENS) {
      if (touch && (f === 'duo' || f === 'teamsDuo')) continue; // à deux sur un écran : ordinateur seulement
      const entry = touch && f === 'online' ? '' : FEATURES[f][0]; // au doigt, « En ligne » s'ouvre depuis le titre
      await openFeature(page, f);
      const home = page.locator(HOME[entry]);
      await expect(home, f).toBeHidden({ timeout: 15_000 }); // remplacé, pas recouvert
      seen[f] = await backBox(page, f);
      await back();
      await expect(home, `retour de ${f}`).toBeVisible();
      if (entry) {
        seen[HOME[entry]] = await backBox(page, HOME[entry]);
        await back();
        await expect(page.locator('.overlay.title')).toBeVisible();
      }
    }
    // Écrans plus profonds : circuit → pilote, test daltonien → Accessibilité, salon → En ligne, commandes.
    await openFeature(page, 'race');
    await page.locator('.char-card:visible').first().click();
    if (await page.locator('.pick-btn').isVisible()) await page.locator('.pick-btn').click();
    await expect(page.locator('.track-list')).toBeVisible();
    seen.track = await backBox(page, 'circuit');
    await back();
    await expect(page.locator('.char-grid')).toBeVisible();
    await back();
    await back();
    await openFeature(page, 'a11y');
    await page.getByTestId('a11y-cb-help').click();
    seen.cvd = await backBox(page, 'test daltonien');
    await back();
    await expect(page.getByTestId('a11y-cb-help')).toBeVisible();
    await back();
    await back();
    const keys = touch ? '.touch-btn' : '.keys-btn';
    await page.locator('.options-btn').click();
    await page.locator(keys).click();
    seen.keys = await backBox(page, 'commandes');
    await back();
    await expect(page.locator('.hub-options')).toBeVisible();
    await back();
    await openFeature(page, 'online');
    if (touch) {
      await page.getByTestId('net-code-input').click();
      seen.pad = await backBox(page, 'code du salon');
      await back();
      await expect(page.getByTestId('code-pad')).toBeHidden();
    }
    await page.getByTestId('net-create').click();
    await expect(page.locator('.net-room')).toBeVisible();
    seen.room = await backBox(page, 'salon');
    await back();
    await expect(page.locator('.net-home')).toBeVisible();
    await back();
    await expect(page.locator(touch ? '.overlay.title' : '.hub-party')).toBeVisible();
    // Pause → Réglages → chaque panneau, et retour.
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, skipCountdown: true }));
    await page.evaluate(() => window.__game!.game.setPaused(true));
    await page.locator('.pause-settings').click();
    for (const c of ['set-audio', 'set-graphics', 'set-a11y', touch ? 'set-touch' : 'set-keys']) {
      seen.settings = await backBox(page, 'Réglages');
      await page.locator(`.${c}`).click();
      await expect(page.locator('.hub-settings')).toBeHidden();
      seen[c] = await backBox(page, c);
      await back();
      await expect(page.locator('.hub-settings')).toBeVisible();
    }
    await back();
    await expect(page.locator('.overlay.pause')).toBeVisible();
    await page.locator('.pause-feedback').click();
    await expect(page.getByTestId('fb-panel')).toBeVisible();
    seen.pauseFeedback = await backBox(page, 'avis depuis la pause');
    await back();
    await expect(page.locator('.overlay.pause')).toBeVisible();
    expect(await page.evaluate(() => window.__game!.game.paused)).toBe(true);
    expect([...new Set(Object.values(seen))], JSON.stringify(seen)).toHaveLength(1);
    expect(errors).toEqual([]);
    await page.context().close();
  });
}

test('⚙️ avant la course : sensibilité réglée depuis le pilote, le circuit et le salon en ligne', async ({ browser }) => {
  const { page, errors } = await load(browser, 844, 390);
  const gear = page.getByTestId('gear');
  const hub = page.locator('.hub-settings');
  const back = () => page.locator('.ek-back:visible').click();
  const visit = async (from: string, expected: RegExp): Promise<void> => {
    await gear.click();
    await expect(hub).toBeVisible();
    await expect(gear).toBeHidden();
    await page.locator('.set-touch').click();
    await page.locator('.pause-steer-sens').click();
    await expect(page.locator('.pause-steer-sens')).toContainText(expected);
    await back();
    await back();
    await expect(page.locator(from)).toBeVisible();
  };
  await expect(gear).toBeHidden(); // titre : c'est le rôle d'Options
  await openFeature(page, 'race');
  await visit('.char-grid', /125/);
  await page.locator('.char-card:visible').first().click();
  if (await page.locator('.pick-btn').isVisible()) await page.locator('.pick-btn').click();
  await visit('.track-list', /150/);
  await back();
  await back();
  await back();
  await openFeature(page, 'online');
  await page.getByTestId('net-create').click();
  await visit('.net-room', /50 %/);
  expect(await page.evaluate(() => localStorage.getItem('elysee-kart.touch') ?? JSON.stringify(localStorage))).toContain('0.5');
  await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, skipCountdown: true }));
  await expect(gear).toBeHidden();
  expect(errors).toEqual([]);
  await page.context().close();
});

for (const [w, h] of [[844, 390], [568, 320]]) {
  test(`pause au téléphone : 7 boutons au plus, visibles, ≥ 40 px, rien de recouvert (${w}×${h})`, async ({ browser }) => {
    const { page, errors } = await load(browser, w, h);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, skipCountdown: true }));
    await page.locator('.mk-pause').tap();
    await expect(page.locator('.overlay.pause')).toBeVisible();
    const b = await page.locator('.overlay.pause button:visible').evaluateAll((l) =>
      l.map((e) => {
        const r = e.getBoundingClientRect();
        const over = [[0.5, 0.5], [0.05, 0.5], [0.95, 0.5]]
          .map(([x, y]) => document.elementFromPoint(r.x + r.width * x, r.y + r.height * y))
          .filter((o) => o !== e)
          .map((o) => o?.className);
        return { t: e.innerText.trim(), h: r.height, cut: e.scrollWidth > e.clientWidth + 1, inside: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, over };
      }),
    );
    expect(b.map((x) => x.t)).toEqual(['Reprendre', 'Recommencer', 'Réglages', 'Quitter la course', 'Revoir', 'Mode photo', 'Donner son avis']);
    for (const x of b) {
      expect(x.h, x.t).toBeGreaterThanOrEqual(40);
      expect([x.inside, x.over, x.cut], x.t).toEqual([true, [], false]);
    }
    await expect(page.locator('.hud-minimap')).toBeHidden(); // rien sous le bouton du son
    expect(errors).toEqual([]);
    await page.context().close();
  });
}
