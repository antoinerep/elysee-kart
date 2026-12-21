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

/* Retour PO « il n'y a pas la minimap en mode 2 joueurs » : visible, dessinée, J1 jaune + J2 cyan, sans recouvrement. */
for (const layout of ['horizontal', 'vertical'] as const) {
  test(`écran partagé ${layout} : minimap visible et dessinée (J1 jaune, J2 cyan)`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.addInitScript((l) => {
      localStorage.setItem('elysee-kart.splitLayout', l);
      localStorage.removeItem('elysee-kart.minimap');
    }, layout);
    await page.goto('/');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    await page.evaluate(() => window.__game!.startRace({ players: 2, characterId: 'philippe', characterId2: 'bardella', trackId: 'test', skipCountdown: true }));
    await page.waitForFunction(() => window.__game!.split.players === 2 && window.__game!.minimap.visible, null, { timeout: 10_000 });
    // J1 roule un peu : les deux médaillons (et leurs flèches) se séparent sur la carte.
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }, 0));
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `docs/screenshots/split-minimap-${layout === 'horizontal' ? 'haut-bas' : 'gauche-droite'}-${SUFFIX}.png` });
    if (BEFORE) return;
    const mm = page.locator('.hud-minimap');
    await expect(mm).toBeVisible();
    const box = (await mm.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(box.width).toBeGreaterThanOrEqual(170);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
    expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
    if (layout === 'horizontal') {
      // À droite, à cheval sur la jointure des deux vues.
      expect(box.x + box.width).toBeGreaterThan(vp.width - 40);
      expect(box.y).toBeLessThan(vp.height / 2);
      expect(box.y + box.height).toBeGreaterThan(vp.height / 2);
    } else {
      // En bas au centre.
      expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(4);
      expect(box.y + box.height).toBeGreaterThan(vp.height - 60);
    }
    // Aucun recouvrement des cases d'objets.
    const slots = page.locator('.hud-race.split .hud-item-slot');
    for (let p = 0; p < 2; p++) {
      const b = (await slots.nth(p).boundingBox())!;
      const overlap = b.x < box.x + box.width && box.x < b.x + b.width && b.y < box.y + box.height && box.y < b.y + b.height;
      expect(overlap, `minimap ∩ case objet J${p + 1}`).toBe(false);
    }
    // Pixels réellement dessinés, dont le jaune de J1 et le cyan de J2 (flèches de direction).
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
    expect(px.painted).toBeGreaterThan(px.total * 0.05);
    expect(px.yellow, 'flèche / halo jaune de J1').toBeGreaterThan(5);
    expect(px.cyan, 'flèche / halo cyan de J2').toBeGreaterThan(5);
  });
}
