/** Version anglaise : parcours court des écrans hors course (textes, débordements), choix de la langue, salon mixte. */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { FEATURES, openFeature, type Feature } from './helpers/menu';

const SIZES = [[1280, 720], [844, 390], [568, 320]] as const;
const ready = (page: Page) => page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });

async function open(browser: Browser, locale: string, [w, h]: readonly [number, number] = SIZES[0], query = ''): Promise<Page> {
  const touch = h < 500;
  const ctx = await browser.newContext({ locale, viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript(() => {
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  });
  const page = await ctx.newPage();
  await page.goto(`/?mobile=${touch ? 1 : 0}&nosw=1&net=loopback${query}`);
  await ready(page);
  return page;
}

/** Textes français et textes hors de l'écran, parmi ce qui est affiché dans les menus (le HUD de course : étape 2). */
const problems = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    // Pseudo tiré au hasard (`.ws-slot`), noms propres et phrases d'origine (vraies citations, suivies de leur traduction).
    const proper = /Élysée|République|Nouvelle Énergie|Reconquête|La France humaniste|Les Écologistes|Édouard|Mélenchon|Raphaël|Éric|François|Ségolène|Valérie|Pécresse|Benoît|Français|en français|Le Pen|de Villepin|Pavés du Nord|Monistrol-sur-Loire|Circuit des Deux Fleuves|Sentiers du Bilhard|Grand Prix de l’Étoile|Corniche de la Bonne Mère|Rallye de la Grand-Place|(M\. |Capitaine |Docteur )?(Comète|Pétanque)|“[^”]*” \(translation: /g;
    const french = /[àâçéèêëîïôùûœÀÂÇÉÈÊÎÔÛŒ«»]|\b(le|la|les|une|des|du|et|ou|pour|avec|dans|sur|ton|ta|tes|votre|vous|joueurs?|tours?|pilotes?|Fermer|Retour|Annuler|Jouer|Course|Choisir|aucun)\b/;
    const out: string[] = [];
    for (const e of document.querySelectorAll<HTMLElement>('.overlay *, .net-home *, .net-room *, .code-pad *, .workshop *, .fb-panel *, .about-panel *, .a11y-settings *, .audio-settings *')) {
      if (!e.checkVisibility({ checkVisibilityCSS: true }) || e.closest('.ctl-kb, .ctl-keyboard, .hud-race, .ws-slot, kbd')) continue;
      const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => (n as Text).data).join(' ').replace(/\s+/g, ' ').trim();
      const attrs = ['title', 'aria-label', 'placeholder'].map((a) => e.getAttribute(a) ?? '');
      for (const t of [own, ...attrs]) if (t.length > 1 && french.test(t.replace(proper, ' '))) out.push(`français : ${t}`);
      const r = e.getBoundingClientRect();
      if (!own || !r.width || !r.height) continue;
      if (getComputedStyle(e).textOverflow !== 'ellipsis' && !e.closest('.cd-head') && (r.left < -1 || r.right > innerWidth + 1)) out.push(`hors écran : ${own}`);
      if (e.tagName === 'BUTTON' && e.scrollHeight > e.clientHeight + 3) out.push(`coupé : ${own}`);
    }
    return [...new Set(out)];
  });

const SCREENS: Exclude<Feature, 'tutorial' | 'cookies' | 'keys' | 'teamsDuo' | 'timeTrial'>[] = ['race', 'gp', 'battle', 'teams', 'duo', 'online', 'workshop', 'audio', 'graphics', 'a11y', 'powers', 'records', 'about', 'feedback'];

for (const size of SIZES)
  test(`écrans en anglais à ${size.join('×')} : aucun texte français, rien ne déborde`, async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await open(browser, 'en-GB', size);
    const touch = size[1] < 500;
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const bad: string[] = [];
    const check = async (name: string): Promise<void> => {
      await page.waitForTimeout(250);
      for (const p of await problems(page)) bad.push(`${name} — ${p}`);
    };
    const back = () => page.locator('.ek-back:visible').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.overlay.title .play-btn').first()).toHaveText('Play');
    await check('titre');
    for (const f of SCREENS) {
      const [entry] = FEATURES[f];
      await openFeature(page, f);
      await expect(page.locator('.ek-back:visible')).toHaveText('← Back');
      await check(f);
      if (f === 'race') {
        await page.locator('.char-card').nth(4).click();
        if (await page.locator('.pick-btn').isVisible()) await page.locator('.pick-btn').click();
        await expect(page.locator('.track-list')).toBeVisible();
        await check('circuit');
        await back();
        await expect(page.locator('.char-grid')).toBeVisible();
      }
      if (f === 'workshop')
        for (const tab of await page.locator('.ws-tab').all()) {
          await tab.click();
          await check('atelier');
        }
      if (f === 'online') {
        await page.getByTestId('net-create').click();
        await expect(page.locator('.net-room')).toBeVisible();
        await page.getByTestId('net-mode').selectOption('teams');
        await check('salon');
        await back();
        await expect(page.locator('.net-home')).toBeVisible();
      }
      await back();
      if (entry) {
        await check(`menu ${entry}`);
        await back();
      }
      await expect(page.locator('.overlay.title')).toBeVisible();
    }
    await page.locator('.overlay.title .options-btn').click();
    await page.locator(touch ? '.touch-btn' : '.keys-btn').click();
    await check('commandes');
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, skipCountdown: true }));
    await page.evaluate(() => window.__game!.game.setPaused(true));
    await check('pause');
    expect(bad).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

test('langue : navigateur, puis choix mémorisé (titre et Options)', async ({ browser }) => {
  test.setTimeout(120_000);
  for (const [locale, want] of [['fr-CA', 'fr'], ['de-DE', 'en']] as const) {
    const p = await open(browser, locale);
    await expect(p.locator('html')).toHaveAttribute('lang', want);
    await p.context().close();
  }
  const page = await open(browser, 'fr-FR');
  const lang = (l: string) => expect(page.locator('html')).toHaveAttribute('lang', l, { timeout: 15_000 });
  await expect(page.locator('.lang-link')).toContainText('English');
  await page.locator('.lang-link').click();
  await lang('en');
  await ready(page);
  await page.reload();
  await lang('en');
  await ready(page);
  await page.locator('.overlay.title .options-btn').click();
  await page.locator('.lang-card').click();
  await lang('fr');
  await ready(page);
  await expect(page.locator('.overlay.title .play-btn').first()).toHaveText('Jouer');
  await page.context().close();
});

test('page des avis : anglais, puis français par son sélecteur', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'en-US' });
  const page = await ctx.newPage();
  await page.goto('/feedback.html');
  await expect(page.locator('h1')).toContainText('Community feedback');
  await page.locator('.lang-btn[data-lang="fr"]').click();
  await expect(page.locator('h1')).toContainText('Avis de la communauté');
  await ctx.close();
});

test('salon mixte : l’avis de l’hôte français s’affiche en anglais chez l’invité', async ({ browser }) => {
  test.setTimeout(120_000);
  // Même contexte (signalisation locale) : la langue est donnée par l'adresse, sans choix mémorisé.
  const ctx: BrowserContext = await browser.newContext({ locale: 'fr-FR' });
  const enter = async (lang: string): Promise<Page> => {
    const p = await ctx.newPage();
    await p.goto(`/?nosw=1&net=loopback&lang=${lang}`);
    await ready(p);
    await openFeature(p, 'online');
    return p;
  };
  const host = await enter('fr');
  await host.getByTestId('net-create').click();
  const code = (await host.getByTestId('net-room-code').textContent()) ?? '';
  const guest = await enter('en');
  await guest.getByTestId('net-code-input').fill(code);
  await guest.getByTestId('net-join').click();
  await expect(guest.locator('.net-room')).toBeVisible();
  await expect(host.getByTestId('net-players').locator('.net-player:not(.net-bots)')).toHaveCount(2);
  await expect(guest.getByTestId('net-room-status')).toHaveText('Waiting for the Speaker (host)…');
  await expect(guest.getByTestId('net-players')).toContainText(/MP \d+/);
  await expect(host.getByTestId('net-players')).toContainText(/Député·e n°\d+/);
  host.on('dialog', (d) => void d.accept());
  await host.locator('.net-kick').click();
  await expect(guest.getByTestId('net-status')).toHaveText('You have been removed from the room.');
  await ctx.close();
});
