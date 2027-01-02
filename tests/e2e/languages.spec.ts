/** Anglais et allemand : parcours des menus et de la course (textes, débordements), choix de la langue, salon mixte. */
import { pick } from './helpers/choice';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { content as contentDe } from '../../src/i18n/content/de';
import { content as contentEn } from '../../src/i18n/content/en';
import { isRealQuote } from '../../src/i18n/lines';
import { FEATURES, openFeature, type Feature } from './helpers/menu';

const SIZES = [[1280, 720], [844, 390], [568, 320]] as const;
const LANGS = { en: 'en-GB', de: 'de-DE' } as const;
type Lang = keyof typeof LANGS;
/** Mots attendus par langue. */
const WORDS = {
  en: { play: 'Play', back: '← Back', real: 'translation' },
  de: { play: 'Spielen', back: '← Zurück', real: 'Übersetzung' },
} as const;
/** Captures de contrôle (facultatif) : LANG_SHOTS=dossier. */
const SHOTS = process.env.LANG_SHOTS;
const shot = async (page: Page, name: string): Promise<void> => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.jpg`, type: 'jpeg', quality: 80 });
};
/** Sous-titres affichables ; une vraie citation garde l'original, suivi de la traduction. */
const subtitles = (lang: Lang): string[] =>
  Object.entries(({ en: contentEn, de: contentDe })[lang].subtitles).map(([fr, x]) => (isRealQuote(fr) ? `${fr} (${WORDS[lang].real}: ${x})` : x));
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

/** Textes français, coupés ou hors de l'écran, parmi ce qui est affiché (menus et course). */
const problems = (page: Page, lang: Lang): Promise<string[]> =>
  page.evaluate((lang) => {
    // Pseudo tiré au hasard (`.ws-slot`), noms propres et phrases d'origine (vraies citations, suivies de leur traduction).
    let names = 'Fête des conscrits|Sainte-Foy-lès-Lyon|Élysée|ÉLYSÉE|KARTINÉO|République|Nouvelle Énergie|Reconquête|La France humaniste|Les Écologistes|Édouard|Mélenchon|Raphaël|Éric|François|Ségolène|Valérie|Valéry|Giscard d’Estaing|Coup d’État|Pécresse|Benoît|José Bové|Bové|Copé|Français|Le Pen|de Villepin|Pavés du Nord|Monistrol-sur-Loire|Circuit des Deux Fleuves|Sentiers du Bilhard|Grand Prix de l’Étoile|Corniche de la Bonne Mère|Rallye de la Grand-Place|[“„][^”“]*[”“] \\((translation|Übersetzung): |[“„][^”“]*[”“] \\(gleichzeitig\\)';
    for (const x of window.__game!.racers) names += `|${x.character.name}|${x.character.name.split(' ').pop()}`;
    const proper = new RegExp(names, 'gi');
    const common = String.raw`\b(le|la|les|une|et|pour|avec|dans|sur|ton|tes|votre|vous|joueurs?|tours?|pilotes?|Fermer|Retour|Annuler|Jouer|Course|Choisir|aucun|TOUR|RECORD DU|Objet|Vitesse)\b|[àâçéèêëîïôùûœÀÂÇÉÈÊÎÔÛŒ«»]`;
    const french = new RegExp(lang === 'de' ? common : `${common}|\\b(des|du|ou|ta)\\b`);
    // Initiales (bataille), « 3 Rennen à 3 Runden » (allemand courant).
    const ok = /^\p{Lu}{2,3}$|\d+ Rennen à \d/u;
    const out: string[] = [];
    for (const e of document.querySelectorAll<HTMLElement>('.overlay *, .net-home *, .net-room *, .code-pad *, .workshop *, .fb-panel *, .about-panel *, .a11y-settings *, .audio-settings *, #hud *, .rp-ui *')) {
      if (!e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) || e.closest('.ctl-kb, .ctl-keyboard, .ws-slot, kbd')) continue;
      const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => (n as Text).data).join(' ').replace(/\s+/g, ' ').trim();
      const attrs = ['title', 'aria-label', 'placeholder'].map((a) => e.getAttribute(a) ?? '');
      for (const t of [own, ...attrs]) if (t.length > 1 && !ok.test(t) && french.test(t.replace(/^[^(]*\((translation|Übersetzung): /, '').replace(proper, ' '))) out.push(`français : ${t}`);
      const r = e.getBoundingClientRect();
      if (!own || !r.width || !r.height || e.closest('.news-track')) continue;
      const cs = getComputedStyle(e);
      // Circuits, onglets du salon sur téléphone : une rangée qui défile au doigt, le reste de la liste est hors champ exprès.
      const list = e.closest<HTMLElement>('.track-list, .net-room .dp-tabs');
      const scrolls = !!list && list.scrollWidth > list.clientWidth && /auto|scroll/.test(getComputedStyle(list).overflowX);
      if (!scrolls && cs.textOverflow !== 'ellipsis' && !e.closest('.cd-head') && (r.left < -1 || r.right > innerWidth + 1)) out.push(`hors écran : ${own}`);
      if (e.tagName === 'BUTTON' && e.scrollHeight > e.clientHeight + 3) out.push(`coupé : ${own}`);
      const box = e.closest('.tuto-banner, .pw-card')?.getBoundingClientRect();
      if (box && (r.top < box.top || r.bottom > box.bottom + 1)) out.push(`dépasse : ${own}`);
      if (e.closest('#hud > .hud-race, .pw-subtitle, .tuto-banner, .tuto-end, .battle-hud, .battle-results') && cs.overflowX !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3)) out.push(`tronqué : ${own}`);
    }
    return [...new Set(out)];
  }, lang);

const SCREENS: Exclude<Feature, 'tutorial' | 'cookies' | 'keys' | 'teamsDuo' | 'timeTrial'>[] = ['race', 'gp', 'battle', 'teams', 'duo', 'online', 'workshop', 'audio', 'graphics', 'a11y', 'powers', 'records', 'about', 'feedback'];

for (const lang of Object.keys(LANGS) as Lang[]) for (const size of SIZES)
  test(`menus en ${lang} à ${size.join('×')} : aucun texte français, rien ne déborde`, async ({ browser }) => {
    test.setTimeout(180_000);
    const page = await open(browser, LANGS[lang], size);
    const touch = size[1] < 500;
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const bad: string[] = [];
    const check = async (name: string): Promise<void> => {
      await page.waitForTimeout(250);
      for (const p of await problems(page, lang)) bad.push(`${name} — ${p}`);
      await shot(page, `menu-${lang}-${size[0]}-${name.replace(/\W+/g, '_')}`);
    };
    const back = () => page.locator('.ek-back:visible').click();
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('.overlay.title .play-btn').first()).toHaveText(WORDS[lang].play);
    await check('titre');
    await page.locator('.lang-link').click();
    await expect(page.locator('.lang-choice')).toHaveText(['Français', 'English', 'Deutsch']);
    await check('langue');
    await back();
    for (const f of SCREENS) {
      if (touch && f === 'duo') continue; // à deux sur un écran : ordinateur seulement
      const entry = touch && f === 'online' ? '' : FEATURES[f][0]; // au doigt, « En ligne » s'ouvre depuis le titre
      await openFeature(page, f);
      await expect(page.locator('.ek-back:visible')).toHaveText(WORDS[lang].back);
      await check(f);
      if (f === 'race') {
        for (const tab of ['presidents', 'figures', 'monde', 'az', 'candidats']) {
          await page.locator(`.char-box [data-tab=${tab}]`).click();
          await check(`race, ${tab}`);
        }
        await page.locator('.char-card:visible').nth(4).click();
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
        await pick(page, 'net-mode', 'teams');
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

for (const lang of Object.keys(LANGS) as Lang[]) for (const size of SIZES)
  test(`course en ${lang} à ${size.join('×')} : aucun texte français, rien de coupé`, async ({ browser }) => {
    test.setTimeout(240_000);
    const page = await open(browser, LANGS[lang], size);
    const touch = size[1] < 500;
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const bad: string[] = [];
    const check = async (name: string, wait = 350): Promise<void> => {
      await page.waitForTimeout(wait);
      for (const p of await problems(page, lang)) bad.push(`${name} — ${p}`);
      await shot(page, `course-${lang}-${size[0]}-${name}`);
    };
    // Tutoriel : chaque étape, puis le bilan.
    await page.evaluate(() => window.__game!.tutorial.start());
    for (let last = '', i = 0; i < 14; i++) {
      const step = await page.evaluate(() => (window.__game!.tutorial.active && window.__game!.tutorial.phase === 'step' ? window.__game!.tutorial.step : ''));
      if (!step || step === last) break;
      last = step ?? '';
      await check(`tuto-${last}`);
      await page.evaluate(() => window.__game!.tutorial.skip());
    }
    await expect(page.locator('.tuto-end')).toBeVisible();
    await check('tuto-fin');
    for (const b of await page.locator('.overlay:not(.hidden) .menu-btn:visible').all()) await expect(b).toBeInViewport({ ratio: 0.95 });
    // Course : compte à rebours, pouvoirs, fiches, coups reçus, sous-titres, tour, contresens.
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', opponentIds: ['royal', 'hollande', 'merkel', 'washington', 'lepen', 'melenchon', 'bayrou'], trackId: 'berlin', laps: 1 }));
    await check('depart', 900);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', opponentIds: ['royal', 'hollande', 'merkel', 'washington', 'lepen', 'melenchon', 'bayrou'], trackId: 'berlin', laps: 1, skipCountdown: true }));
    await page.waitForTimeout(1500);
    for (const [k, kind] of (['tract', 'censure', 'coalition', 'greve', 'fusee', 'promesse', 'referendum', 'remaniement'] as const).entries()) {
      await page.evaluate(([kind, k]) => {
        const g = window.__game!;
        g.giveItem(0, kind as Parameters<typeof g.giveItem>[1]);
        g.racers[1 + k].signatureCharge = 1;
        g.forceUse(1 + (k % 7), 'signature');
      }, [kind, k % 7] as const);
      await page.waitForTimeout(150);
      await page.evaluate(() => window.__game!.forceUse(0, 'item'));
      await check(`pouvoir-${kind}`);
    }
    await page.evaluate(() => {
      const g = window.__game!;
      g.setSignatureCharge(0, 1);
      g.forceUse(0, 'signature');
    });
    await check('signature');
    // Toutes les répliques en sous-titre : jamais coupées, entre le haut de l'écran et les bords.
    bad.push(...(await page.evaluate((texts) => {
      const cut: string[] = [];
      for (const s of texts) {
        window.__game!.showSubtitle('Nicolas Dupont-Aignan', s, 4);
        const e = document.querySelector<HTMLElement>('.pw-subtitle')!;
        const r = e.getBoundingClientRect();
        if (e.scrollHeight > e.clientHeight + 3 || e.scrollWidth > e.clientWidth + 1 || r.top < innerHeight * 0.6) cut.push(`sous-titre (${Math.round(r.top)}) : ${s}`);
      }
      return cut;
    }, subtitles(lang))));
    // Arrivée, tableau final.
    await page.evaluate(() => {
      const g = window.__game!;
      const race = g.race;
      const k = race.karts[0];
      let t = g.track.project(k.position).t;
      const tick = (): void => {
        if (g.race !== race || race.racers[0].finished) return;
        t = (t + 0.006) % 1;
        const p = g.track.centerline.getPointAt(t);
        const d = g.track.centerline.getTangentAt(t);
        k.position.set(p.x, (g.track.sampleGround(p.x, p.z)?.height ?? p.y) + 0.05, p.z);
        k.prevPosition.copy(k.position);
        k.velocity.set(d.x * 20, 0, d.z * 20);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.waitForFunction(() => window.__game!.racers[0].finished, null, { timeout: 60_000 });
    await check('arrivee');
    await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 15_000 });
    await check('tableau');
    // Bataille : élimination, spectateur, résultats.
    await page.evaluate(() => window.__game!.startRace({ mode: 'battle', characterId: 'macron', skipCountdown: true }));
    await page.waitForTimeout(800);
    await page.evaluate(() => { for (let i = 0; i < 3; i++) window.__game!.battleHit(5, 0); });
    await check('bataille');
    await page.evaluate(() => { for (let i = 0; i < 3; i++) window.__game!.battleHit(0, 2); });
    await check('spectateur');
    await page.evaluate(() => {
      const alive = window.__game!.battle!.eliminated.flatMap((e, i) => (e ? [] : [i]));
      for (const id of alive.slice(1)) for (let k = 0; k < 3; k++) window.__game!.battleHit(id, alive[0]);
    });
    await page.waitForFunction(() => window.__game!.battle!.resultsOpen, null, { timeout: 15_000 });
    await check('debat');
    for (const b of await page.locator('.overlay:not(.hidden) .menu-btn:visible').all()) await expect(b).toBeInViewport({ ratio: 0.95 });
    // Mode photo.
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', trackId: 'test', laps: 3, skipCountdown: true }));
    await page.waitForTimeout(600);
    if (!touch) {
      await page.keyboard.press('KeyF');
      await check('photo', 700);
    }
    expect(bad).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

test('langue : navigateur, puis choix mémorisé (titre et Options)', async ({ browser }) => {
  test.setTimeout(120_000);
  for (const [locale, want] of [['fr-CA', 'fr'], ['de-AT', 'de'], ['es-ES', 'en']] as const) {
    const p = await open(browser, locale);
    await expect(p.locator('html')).toHaveAttribute('lang', want);
    await p.context().close();
  }
  const page = await open(browser, 'fr-FR');
  const lang = (l: string) => expect(page.locator('html')).toHaveAttribute('lang', l, { timeout: 15_000 });
  await expect(page.locator('.lang-link')).toContainText('Français');
  await page.locator('.lang-link').click();
  await expect(page.locator('.lang-choice[aria-pressed="true"]')).toHaveText('Français');
  await page.locator('.lang-choice[lang="de"]').click();
  await lang('de');
  await ready(page);
  await page.reload();
  await lang('de');
  await ready(page);
  await page.locator('.overlay.title .options-btn').click();
  await page.locator('.lang-card').click();
  await page.locator('.ek-back:visible').click();
  await expect(page.locator('.lang-card')).toBeVisible(); // retour aux Options, pas au titre
  await page.locator('.lang-card').click();
  await page.locator('.lang-choice[lang="fr"]').click();
  await lang('fr');
  await ready(page);
  await expect(page.locator('.overlay.title .play-btn').first()).toHaveText('Jouer');
  await page.context().close();
});

test('page des avis : anglais, puis allemand et français par son sélecteur', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'en-US' });
  const page = await ctx.newPage();
  await page.goto('/feedback.html');
  await expect(page.locator('h1')).toContainText('Community feedback');
  await page.locator('.lang-btn[data-lang="de"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('h1')).not.toContainText('Community feedback');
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
