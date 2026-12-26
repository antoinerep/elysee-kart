/**
 * Bandeaux de pouvoir et autres messages de course (agent-engine-dev, DESIGN §8.5) : pour chaque langue et chaque taille
 * d'écran, tous les pouvoirs du catalogue sont affichés ; rien n'est coupé, rien ne se chevauche, le centre reste libre.
 */
import { test, expect, type Page } from '@playwright/test';
import { CHARACTERS } from '../../src/data/characters';
import { ITEM_POWERS } from '../../src/ui/powers';
import de from '../../src/i18n/de/powers';
import deHud from '../../src/i18n/de/hud';
import { roster as deRoster } from '../../src/i18n/de/roster';
import en from '../../src/i18n/en/powers';
import enHud from '../../src/i18n/en/hud';
import { roster as enRoster } from '../../src/i18n/content/enRoster';
import fr from '../../src/i18n/fr/powers';
import frHud from '../../src/i18n/fr/hud';

type Dict = Record<string, string>;
const DICT: Record<string, Dict> = { fr: { ...fr, ...frHud }, en: { ...en, ...enHud }, de: { ...de, ...deHud } };
const longest = (l: string[]): string => l.reduce((a, b) => (b.length > a.length ? b : a), '');
const KEYS = [...Object.keys(ITEM_POWERS), ...CHARACTERS.map((c) => `sig:${c.signature.id}`)];

/** Textes les plus longs de la langue : message court, nom d'objet, astuce de la signature. */
function texts(lang: string): { popup: string; items: string[]; hint: string } {
  const d = DICT[lang];
  const items = Object.keys(ITEM_POWERS).map((k) => d[`item.${k}`]);
  const shorts = lang === 'fr' ? CHARACTERS.map((c) => c.signature.short ?? '') : Object.values((lang === 'de' ? deRoster : enRoster) as Record<string, { short?: string }>).map((r) => r.short ?? '');
  const popups = Object.keys(d).filter((k) => k.startsWith('ev.') && !d[k].includes('{')).map((k) => d[k]);
  return { popup: longest([...popups, d['hud.emt'], d['hud.goSingle']]), items, hint: `Ctrl : ${longest(shorts)}` };
}

const DUO = { players: 2, characterId2: 'dupontaignan' };
const VIEWS = [
  { name: 'solo', sizes: [[1440, 900, 0], [1280, 720, 0]], query: '', opts: {}, split: '' },
  { name: 'haut/bas', sizes: [[1440, 900, 0], [1280, 720, 0]], query: '', opts: DUO, split: 'horizontal' },
  { name: 'gauche/droite', sizes: [[1440, 900, 0], [1280, 720, 0]], query: '', opts: DUO, split: 'vertical' },
  { name: 'téléphone', sizes: [[844, 390, 0], [844, 390, 47], [667, 375, 0]], query: '&mobile=1', opts: {}, split: '' },
];

async function race(page: Page, lang: string, query: string, opts: object, split: string): Promise<void> {
  await page.addInitScript((s) => {
    if (s) localStorage.setItem('elysee-kart.splitLayout', s);
    localStorage.setItem('elysee-kart.a2hs-dismissed', '1');
    localStorage.setItem('elysee-kart.silent-tip', '1');
  }, split);
  await page.goto(`/?nosw=1&lang=${lang}${query}`);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  await page.evaluate((o) => window.__game!.startRace({ characterId: 'dupontaignan', trackId: 'test', laps: 3, skipCountdown: true, ...o } as never), opts);
  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 30_000 });
  await page.evaluate(() => {
    const g = window.__game!;
    for (let i = 0; i < g.players.length; i++) {
      g.giveItem(i, 'promesse');
      g.setSignatureCharge(i, 1);
    }
  });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.__game!.game.setPaused(true); // fige le HUD
    document.querySelector('.overlay.pause')!.classList.add('hidden');
  });
}

/** Affiche tout le catalogue dans chaque vue, garde les bandeaux et la fiche les plus hauts, renvoie les défauts. */
function check(page: Page, texts: { popup: string; items: string[]; hint: string }, side: number): Promise<string[]> {
  return page.evaluate(
    async ({ keys, texts, side }) => {
      type Powers = { onEvent(e: object, race: object): void; seen: Set<string> };
      const game = window.__game!.game as unknown as { hud: { powers: Powers; popup(t: string): void; toast(t: string): void }; hud2: { powers: Powers; popup(t: string): void } };
      const root = document.documentElement;
      if (root.classList.contains('mk-mobile')) for (const [k, v] of [['--sl', side], ['--sr', side], ['--sb', side ? 21 : 0]]) root.style.setProperty(String(k), `${v}px`);
      const out = new Set<string>();
      const all = (s: string, r: ParentNode = document): HTMLElement[] => [...r.querySelectorAll<HTMLElement>(s)];
      const seen = (e: HTMLElement): boolean => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0;
      const layers = all('.hud-race').filter(seen);
      const racer = (id: number): object => ({ id, character: { id: 'x', name: 'Nicolas Dupont-Aignan' }, kart: {} });
      const cut = (e: HTMLElement): void => {
        for (const x of [e, ...all('*', e)]) if (getComputedStyle(x).overflow !== 'visible' && (x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1)) out.add(`coupé : ${x.className} « ${x.textContent} »`);
      };
      all('.mk-touch').forEach((e) => e.style.setProperty('display', 'block', 'important'));
      // Boutons du coin : son (pause), émotes (en ligne).
      all('.mute-corner, .net-emote-fab').forEach((e) => e.classList.remove('hidden'));

      layers.forEach((layer, i) => {
        const hud = i ? game.hud2 : game.hud;
        const fake = { racers: [racer(0), racer(1)] };
        const q = (s: string): HTMLElement => layer.querySelector<HTMLElement>(s)!;
        q('.hud-sig-hint').textContent = texts.hint;
        q('.hud-sig-hint').classList.remove('hidden');
        q('.hud-sig').style.animation = 'none';
        // Chaque nom d'objet face à la jauge : un mot insécable peut dépasser plus qu'un nom plus long. Le plus haut reste affiché.
        const name = q('.hud-item-name');
        let tall = { h: 0, t: '' };
        for (const t of texts.items) {
          name.textContent = t;
          const [n, s] = [name.getBoundingClientRect(), q('.hud-sig').getBoundingClientRect()];
          if (name.scrollWidth > name.clientWidth + 1) out.add(`nom d'objet trop large : ${t}`);
          if (seen(q('.hud-sig')) && n.right > s.left + 1 && n.left < s.right && n.bottom > s.top + 1 && n.top < s.bottom) out.add(`nom d'objet sur la jauge : ${t}`);
          if (n.height > tall.h) tall = { h: n.height, t };
        }
        name.textContent = tall.t;
        // Textes et hauteurs : l'événement qui donne le plus haut de chaque sorte est rejoué à la fin.
        const best = { '.pw-action': { h: 0, e: {} }, '.pw-hit': { h: 0, e: {} }, '.pw-card': { h: 0, e: {} } };
        const fire = (sel: keyof typeof best, e: object): void => {
          hud.powers.seen.clear();
          hud.powers.hitLevel = 0; // chaque bandeau est mesuré, même moins important que le précédent
          hud.powers.onEvent(e, fake);
          cut(q(sel));
          const h = q(sel).getBoundingClientRect().height;
          if (h > best[sel].h) best[sel] = { h, e };
        };
        for (const power of keys) {
          fire('.pw-card', { type: 'itemGet', racerId: i, power });
          fire('.pw-action', { type: power.startsWith('sig') ? 'signature' : 'itemUse', racerId: i, power });
          for (const [racerId, targetId] of [[i, 1 - i], [1 - i, i]])
            for (const effect of [{ kind: 'spinout', duration: 1.5, mult: 0.6 }, { kind: 'slow', duration: 2.5, mult: 0.6 }]) fire('.pw-hit', { type: 'hit', racerId, targetId, power, effect });
        }
        for (const s of ['.pw-card', '.pw-action', '.pw-hit'] as const) {
          hud.powers.hitLevel = 0;
          hud.powers.onEvent(best[s].e, fake);
        }
        hud.powers.seen.clear();
        hud.powers.onEvent(best['.pw-card'].e, fake);
        hud.popup(texts.popup);
      });
      game.hud.toast('Jean-Marie Le Pen a quitté l’hémicycle, un stagiaire prend le volant');
      document.getAnimations().forEach((a) => a.cancel());
      await new Promise((r) => setTimeout(r, 350)); // glissement de l'avis

      const messages = ['.pw-banner', '.pw-card', '.hud-item-name', '.hud-popup', '.hud-toast'];
      const others = ['.mute-corner', '.net-emote-fab', '.mk-btn', '.mk-chip', '.mk-stick-base', '.hud-minimap', '.hud-item-slot', '.hud-ranking', '.hud-timer > div', '.hud-pos', '.hud-speed', '.hud-drift', '.pw-journal'];
      const sels = [...messages, ...others, '.hud-sig'];
      const compare = (): void => {
        const boxes = sels.flatMap((s) => all(s).filter(seen).map((e) => ({ s, e, b: e.getBoundingClientRect() })));
        for (const [i, x] of boxes.entries()) {
          if (!messages.includes(x.s)) continue;
          cut(x.e);
          if (x.b.left < 0 || x.b.right > innerWidth || x.b.top < 0 || x.b.bottom > innerHeight) out.add(`hors écran : ${x.s}`);
          for (const [j, y] of boxes.entries()) {
            if (i === j || (messages.includes(y.s) && j < i)) continue;
            // Message bref (1 s) au centre : il passe devant l'astuce de la signature.
            if (x.s === '.hud-popup' && y.s === '.hud-sig') continue;
            if (Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left) > 1 && Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top) > 1) out.add(`chevauchement : ${x.s} / ${y.s} ${[x.b, y.b].map((b) => [b.left, b.top, b.right, b.bottom].map(Math.round).join(',')).join(' / ')}`);
          }
          if (x.s === '.hud-popup' || x.s === '.hud-item-name') continue;
          for (const l of layers) {
            const v = l.getBoundingClientRect();
            if (x.b.left < v.left + (v.width * 2) / 3 - 1 && x.b.right > v.left + v.width / 3 + 1 && x.b.top < v.top + v.height * 0.75 && x.b.bottom > v.top + v.height * 0.2) out.add(`au centre de la vue : ${x.s}`);
          }
        }
      };
      compare();
      all('.pw-card').forEach((e) => e.classList.add('hidden')); // sans la fiche : minimap, jauge et journal reviennent
      compare();
      return [...out];
    },
    { keys: KEYS, texts, side },
  );
}

for (const lang of ['fr', 'en', 'de'])
  test(`messages de course en ${lang} : entiers, sans chevauchement, centre libre`, async ({ browser }) => {
    test.setTimeout(120_000);
    const bad: string[] = [];
    for (const v of VIEWS) {
      const phone = v.name === 'téléphone';
      const ctx = await browser.newContext({ viewport: { width: v.sizes[0][0], height: v.sizes[0][1] }, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
      const page = await ctx.newPage();
      await race(page, lang, v.query, v.opts, v.split);
      for (const [w, h, side] of v.sizes) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(150);
        for (const b of await check(page, texts(lang), side)) bad.push(`${v.name} ${w}×${h}${side ? ' encoche' : ''} — ${b}`);
        await page.screenshot({ path: `test-results/bandeaux-${v.name.replace('/', '-')}-${w}${side ? '-encoche' : ''}-${lang}.png` });
      }
      await ctx.close();
    }
    expect(bad).toEqual([]);
  });
