/**
 * E2E lisibilité de l'écran partagé (retours PO) :
 *  - « on ne voit pas les noms des joueurs » : étiquettes 👤 des humains présentes dans les DEUX vues, assez grandes
 *    à 30-40 m (hauteur mini à l'écran) ;
 *  - « en mode VS les carrés des bonus sont petits » : case objet ≥ 72 px par vue à 1280×720, sans masquer le
 *    centre de la vue, en haut/bas comme en gauche/droite.
 * `READABILITY_BEFORE=1` : seulement les captures (build d'avant), suffixe « avant ».
 */
import { test, expect, type Page } from '@playwright/test';

const BEFORE = process.env.READABILITY_BEFORE === '1';
const SUFFIX = BEFORE ? 'avant' : 'apres';

interface TagProbe {
  visibleInView: boolean[];
  pxHeight: number[];
  dist: number[];
}

/** Hauteur à l'écran (px) de l'étiquette du kart `i` dans la vue `p`. */
async function probeTag(page: Page, i: number): Promise<TagProbe> {
  return page.evaluate((id) => {
    const g = window.__game!.game as unknown as {
      tags: ({ sprite: { scale: { y: number }; getWorldPosition(v: unknown): { distanceTo(o: unknown): number } } } | null)[];
      split: { tagHidden: boolean[][]; rigs: { camera: { fov: number; position: unknown } }[]; rects: { h: number }[] };
    };
    const t = g.tags[id];
    const out = { visibleInView: [] as boolean[], pxHeight: [] as number[], dist: [] as number[] };
    if (!t) return out;
    const k = window.__game!.race.karts[id].position;
    for (let p = 0; p < 2; p++) {
      const cam = g.split.rigs[p].camera;
      const d = k.distanceTo(cam.position as typeof k);
      const vh = g.split.rects[p].h;
      out.dist.push(d);
      out.visibleInView.push(!g.split.tagHidden[p][id]);
      out.pxHeight.push((t.sprite.scale.y / (2 * d * Math.tan((cam.fov * Math.PI) / 360))) * vh);
    }
    return out;
  }, i);
}

for (const layout of ['horizontal', 'vertical'] as const) {
  test(`écran partagé ${layout} : étiquettes des humains lisibles et case objet ≥ 72 px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.addInitScript((l) => localStorage.setItem('elysee-kart.splitLayout', l), layout);
    await page.goto('/');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    await page.evaluate(() => window.__game!.startRace({ players: 2, characterId: 'philippe', characterId2: 'bardella', trackId: 'test', skipCountdown: true }));
    await page.waitForFunction(() => window.__game!.split.players === 2, null, { timeout: 10_000 });
    // J1 prend ~30 m d'avance sur J2 (resté sur la grille) : son étiquette est vue de loin dans la vue de J2.
    // (relâché dans la page dès 30 m : indépendant de la latence de Playwright)
    await page.evaluate(() => {
      const g = window.__game!;
      g.setVirtualInput({ throttle: 1 }, 0);
      let braking = false;
      const id = window.setInterval(() => {
        const k = g.race.karts;
        if (!braking && k[0].position.distanceTo(k[1].position) > 30) {
          braking = true;
          g.setVirtualInput({ throttle: 0, brake: 1 }, 0);
        } else if (braking && Math.abs(k[0].speed) < 1) {
          g.setVirtualInput({ throttle: 0 }, 0); // arrêt : pas de marche arrière
          clearInterval(id);
        }
      }, 16);
    });
    await page.waitForFunction(
      () => {
        const k = window.__game!.race.karts;
        return k[0].position.distanceTo(k[1].position) > 25 && Math.abs(k[0].speed) < 1;
      },
      null,
      { timeout: 20_000 },
    );
    await page.evaluate(() => {
      window.__game!.setVirtualInput({ throttle: 0 }, 0);
      window.__game!.giveItem(0, 'tract');
      window.__game!.giveItem(1, 'coalition');
    });
    await page.waitForTimeout(600);
    expect((await page.evaluate(() => window.__game!.split)).layout).toBe(layout);
    await page.screenshot({ path: `docs/screenshots/split-noms-objets-${layout === 'horizontal' ? 'haut-bas' : 'gauche-droite'}-${SUFFIX}.png` });
    if (BEFORE) return;

    // Étiquettes : chaque humain a la sienne (👤 pseudo), visible dans la vue de l'AUTRE joueur.
    const tags = await page.evaluate(() => (window.__game!.game as unknown as { nameTags(): ({ kind: string; text: string } | null)[] }).nameTags());
    expect(tags[0]!.kind).toBe('human');
    expect(tags[1]!.kind).toBe('human');
    expect(tags[0]!.text).toContain('👤');
    const t0 = await probeTag(page, 0); // J1 vu par J2 (≈ 30-40 m)
    const t1 = await probeTag(page, 1); // J2 vu par J1 (derrière lui)
    expect(t0.visibleInView[1], 'étiquette de J1 dans la vue de J2').toBe(true);
    expect(t0.visibleInView[0], 'sa propre étiquette masquée dans sa vue').toBe(false);
    expect(t1.visibleInView[1]).toBe(false);
    expect(t0.dist[1]).toBeGreaterThan(20);
    // Hauteur mini tenue jusqu'à ~80 m (au-delà, plafond NAME_TAG_MAX_SCALE : la machine de test peut avoir laissé J1 filer).
    if (t0.dist[1] < 75) expect(t0.pxHeight[1], `hauteur à l’écran de l’étiquette de J1 vue par J2 (à ${t0.dist[1].toFixed(0)} m)`).toBeGreaterThanOrEqual(32);
    else expect(t0.pxHeight[1]).toBeGreaterThanOrEqual(20);

    // Case objet de chaque vue : ≥ 72 px de côté, dans la moitié haute de SA vue (centre dégagé).
    const slots = page.locator('.hud-race.split .hud-item-slot');
    await expect(slots).toHaveCount(2);
    const views = await page.evaluate(() => window.__game!.players.map((p) => p.viewport));
    const vh = page.viewportSize()!.height;
    for (let p = 0; p < 2; p++) {
      const b = (await slots.nth(p).boundingBox())!;
      expect(b.width, `case objet J${p + 1} (largeur)`).toBeGreaterThanOrEqual(71.5);
      expect(b.height, `case objet J${p + 1} (hauteur)`).toBeGreaterThanOrEqual(71.5);
      const v = views[p];
      const top = vh - (v.y + v.h); // ViewRect : origine en bas
      const centerY = top + v.h / 2;
      expect(b.y + b.height, `case objet J${p + 1} au-dessus du centre de sa vue`).toBeLessThan(centerY - 20);
      expect(b.x).toBeGreaterThanOrEqual(v.x - 1);
      expect(b.x + b.width).toBeLessThanOrEqual(v.x + v.w + 1);
    }
  });
}

/*
 * Retours PO « il n'y a pas la minimap en mode 2 joueurs » puis « pas de minimap en 2 joueurs gauche droite » (v0.3).
 * Le test d'origine lançait la course par `startRace()` sur un profil vierge et ne lisait que le tampon du canvas :
 * il ne voyait ni l'état réel du joueur (préférence N « masquée » persistée, partagée avec le solo et l'ancienne
 * minimap à 2 peu visible), ni le rendu composé à l'écran. Ici : vrai parcours des menus (2 joueurs → pilotes →
 * V pour le partage, ou « auto » en écran très large → course), tailles MacBook en DPR 2, profil du PO
 * (`elysee-kart.minimap` = '0'), puis contrôle du rendu composé (capture d'écran décodée), pas seulement du canvas.
 */
type Layout = 'horizontal' | 'vertical';
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Titre → « 2 joueurs » → J1 → partage `pref` (touche V, sur l'écran pilote) → J2 → premier circuit → course. */
async function startTwoPlayersFromMenus(page: Page, pref: 'auto' | Layout): Promise<void> {
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  const selected = page.locator('.overlay.title .menu-btn.selected');
  for (let i = 0; i < 10; i++) {
    if (((await selected.textContent()) ?? '').includes('2 joueurs')) break;
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(120);
  }
  await expect(selected).toContainText('2 joueurs');
  await page.keyboard.press('Enter');
  await expect(page.locator('.overlay.menu:not(.hidden) h2')).toContainText('Joueur 1');
  for (let i = 0; i < 3; i++) {
    if ((await page.locator('.split-btn.selected').getAttribute('data-pref')) === pref) break;
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(80);
  }
  await expect(page.locator('.split-btn.selected')).toHaveAttribute('data-pref', pref);
  await page.keyboard.press('Enter'); // J1 = pilote surligné
  await expect(page.locator('.overlay.menu:not(.hidden) h2')).toContainText('Joueur 2');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter'); // J2 = pilote voisin
  await expect(page.locator('.track-card').first()).toBeVisible();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__game!.game.mode === 'race' && window.__game!.split.players === 2, null, { timeout: 15_000 });
}

/** Rendu COMPOSÉ (capture d'écran) de la boîte : cadre blanc, fond sombre, tracé clair. */
async function compositedMinimap(page: Page, box: Box): Promise<{ ring: number; dark: number; light: number; total: number }> {
  const png = await page.screenshot({ clip: box });
  return page.evaluate(
    async ({ b64, w }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      const s = c.width / w; // px image par px CSS (DPR)
      const at = (x: number, y: number) => {
        const i = (Math.round(y) * c.width + Math.round(x)) * 4;
        return [d[i], d[i + 1], d[i + 2]];
      };
      // Cadre : 3 px CSS ; échantillons à 1,5 px du bord, hors coins arrondis.
      let ringOk = 0;
      let ringN = 0;
      const e = 1.5 * s;
      for (let t = 22 * s; t < c.width - 22 * s; t += s) {
        for (const [x, y] of [
          [t, e],
          [t, c.height - 1 - e],
          [e, t],
          [c.width - 1 - e, t],
        ]) {
          const [r, gg, b] = at(x, y);
          ringN++;
          if (Math.min(r, gg, b) > 200) ringOk++;
        }
      }
      let dark = 0;
      let light = 0;
      let total = 0;
      for (let y = 8 * s; y < c.height - 8 * s; y++)
        for (let x = 8 * s; x < c.width - 8 * s; x++) {
          const [r, gg, b] = at(x, y);
          total++;
          if (r < 70 && gg < 70 && b < 100) dark++;
          else if (Math.min(r, gg, b) > 150) light++;
        }
      return { ring: ringOk / Math.max(1, ringN), dark, light, total };
    },
    { b64: png.toString('base64'), w: box.width },
  );
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

async function expectMinimapReadable(page: Page, layout: Layout, label: string): Promise<void> {
  const st = await page.evaluate(() => ({ split: window.__game!.split, mm: window.__game!.minimap }));
  expect(st.split.layout, label).toBe(layout);
  expect(st.mm.split, `${label} : préférence de l'écran partagé`).toBe(true);
  expect(st.mm.visible, `${label} : minimap affichée`).toBe(true);
  const mm = page.locator('.hud-minimap');
  await expect(mm).toBeVisible();
  const box = (await mm.boundingBox())!;
  const vp = page.viewportSize()!;
  // Taille réelle (180 px) et entièrement dans la fenêtre.
  expect(box.width, label).toBeGreaterThanOrEqual(178);
  expect(box.height, label).toBeGreaterThanOrEqual(178);
  expect(box.x, label).toBeGreaterThanOrEqual(0);
  expect(box.y, label).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width, label).toBeLessThanOrEqual(vp.width);
  expect(box.y + box.height, label).toBeLessThanOrEqual(vp.height);
  if (layout === 'horizontal') {
    // À droite, à cheval sur la jointure haut/bas.
    expect(box.x + box.width, label).toBeGreaterThan(vp.width - 40);
    expect(box.y, label).toBeLessThan(vp.height / 2);
    expect(box.y + box.height, label).toBeGreaterThan(vp.height / 2);
  } else {
    // En bas au centre, à cheval sur la jointure gauche/droite.
    expect(Math.abs(box.x + box.width / 2 - vp.width / 2), label).toBeLessThan(4);
    expect(box.y + box.height, label).toBeGreaterThan(vp.height - 60);
  }
  // Rien par-dessus : élément au centre et aux quarts = la minimap. Le HUD est en `pointer-events: none`
  // (elementFromPoint le traverserait et renverrait le canvas WebGL) : réactivé le temps du test de recouvrement.
  const hits = await page.evaluate((b) => {
    const c = document.querySelector('.hud-minimap');
    const st = document.createElement('style');
    st.textContent = '#hud, #hud * { pointer-events: auto !important; }';
    document.head.appendChild(st);
    const pts = [
      [0.5, 0.5],
      [0.25, 0.25],
      [0.75, 0.25],
      [0.25, 0.75],
      [0.75, 0.75],
    ];
    // Un élément au-dessus ne « recouvre » que s'il peint quelque chose (les conteneurs plein écran transparents
    // — calque replay, couches HUD — ne cachent rien).
    const paints = (e: Element): boolean => {
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      if (/^(CANVAS|IMG|SVG|VIDEO|BUTTON)$/i.test(e.tagName)) return true;
      const bg = cs.backgroundColor.match(/[\d.]+/g);
      if (bg && (bg.length < 4 ? true : Number(bg[3]) > 0) && cs.backgroundColor !== 'transparent') return true;
      if (cs.backgroundImage !== 'none' || cs.boxShadow !== 'none') return true;
      if (parseFloat(cs.borderTopWidth) + parseFloat(cs.borderLeftWidth) > 0) return true;
      return [...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '');
    };
    const out = pts.map(([fx, fy]) => {
      for (const e of document.elementsFromPoint(b.x + b.width * fx, b.y + b.height * fy)) {
        if (e === c) return 'minimap';
        if (paints(e)) return `${e.tagName}.${e.className}`;
      }
      return 'rien';
    });
    st.remove();
    return out;
  }, box);
  expect(hits, `${label} : minimap recouverte`).toEqual(['minimap', 'minimap', 'minimap', 'minimap', 'minimap']);
  // Ni la vitesse ni les cases d'objets des deux joueurs sous la minimap.
  for (const sel of ['.hud-race.split .hud-item-slot', '.hud-race.split .hud-speed']) {
    const loc = page.locator(sel);
    await expect(loc).toHaveCount(2);
    for (let p = 0; p < 2; p++) {
      const b = (await loc.nth(p).boundingBox())!;
      expect(overlaps(b, box), `${label} : minimap ∩ ${sel} J${p + 1}`).toBe(false);
    }
  }
  // Tampon du canvas : tracé dessiné, J1 jaune et J2 cyan.
  const px = await page.evaluate(() => {
    const c = document.querySelector('.hud-minimap') as HTMLCanvasElement;
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let painted = 0;
    let yellow = 0;
    let cyan = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 0) painted++;
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      if (r > 230 && g > 190 && g < 230 && b < 110) yellow++;
      if (r < 110 && g > 180 && b > 230) cyan++;
    }
    return { painted, yellow, cyan, total: d.length / 4 };
  });
  expect(px.painted, label).toBeGreaterThan(px.total * 0.05);
  expect(px.yellow, `${label} : flèche / halo jaune de J1`).toBeGreaterThan(5);
  expect(px.cyan, `${label} : flèche / halo cyan de J2`).toBeGreaterThan(5);
  // Rendu composé à l'écran (ce que voit le joueur) : cadre blanc net, fond sombre, tracé clair.
  const comp = await compositedMinimap(page, box);
  expect(comp.ring, `${label} : cadre blanc à l'écran`).toBeGreaterThan(0.85);
  expect(comp.dark / comp.total, `${label} : fond sombre à l'écran`).toBeGreaterThan(0.3);
  expect(comp.light, `${label} : tracé clair à l'écran`).toBeGreaterThan(200);
}

const MACBOOKS = [
  { width: 1440, height: 900 },
  { width: 1512, height: 982 },
  { width: 1728, height: 1117 },
] as const;

test.describe('écran partagé : minimap visible sur MacBook (vrai parcours des menus, DPR 2)', () => {
  test.use({ deviceScaleFactor: 2 });
  for (const size of MACBOOKS)
    for (const layout of ['vertical', 'horizontal'] as const) {
      const name = layout === 'horizontal' ? 'haut-bas' : 'gauche-droite';
      test(`${size.width}×${size.height} ${name} (profil PO : minimap solo masquée par N)`, async ({ page }) => {
        test.setTimeout(90_000);
        await page.setViewportSize(size);
        // Profil du PO : N pressé un jour (solo ou ancienne minimap à 2) → `elysee-kart.minimap` = '0'.
        await page.addInitScript(() => {
          if (sessionStorage.getItem('mm-init')) return;
          sessionStorage.setItem('mm-init', '1');
          localStorage.setItem('elysee-kart.splitLayout', 'auto');
          localStorage.setItem('elysee-kart.minimap', '0');
          localStorage.removeItem('elysee-kart.minimap.split');
        });
        await startTwoPlayersFromMenus(page, layout);
        await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }, 0));
        await page.waitForTimeout(5000); // décompte + J1 roule : médaillons séparés
        if (size.width === 1512) await page.screenshot({ path: `docs/screenshots/split-minimap-macbook-${name}-${SUFFIX}.png` });
        await expectMinimapReadable(page, layout, `${size.width}×${size.height} ${name}`);
      });
    }

  test('2560×1080 : préréglage « auto » → gauche/droite, minimap visible', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 2560, height: 1080 });
    await page.addInitScript(() => {
      if (sessionStorage.getItem('mm-init')) return;
      sessionStorage.setItem('mm-init', '1');
      localStorage.setItem('elysee-kart.splitLayout', 'vertical');
      localStorage.removeItem('elysee-kart.minimap.split');
    });
    await startTwoPlayersFromMenus(page, 'auto');
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }, 0));
    await page.waitForTimeout(5000);
    await expectMinimapReadable(page, 'vertical', '2560×1080 auto');
  });

  test('minimap masquée à 2 (N) : annoncée au départ, N la réaffiche', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1512, height: 982 });
    await page.addInitScript(() => {
      if (sessionStorage.getItem('mm-init')) return;
      sessionStorage.setItem('mm-init', '1');
      localStorage.setItem('elysee-kart.minimap.split', '0');
    });
    await startTwoPlayersFromMenus(page, 'vertical');
    await expect(page.locator('.hud-toast')).toContainText('touche N');
    expect((await page.evaluate(() => window.__game!.minimap)).visible).toBe(false);
    await page.keyboard.press('KeyN');
    await page.waitForFunction(() => window.__game!.minimap.visible, null, { timeout: 5_000 });
    expect(await page.evaluate(() => localStorage.getItem('elysee-kart.minimap.split'))).toBe('1');
    await page.waitForTimeout(1500);
    await expectMinimapReadable(page, 'vertical', 'après N');
  });
});
