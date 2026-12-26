/**
 * Variantes de circuits (agent-track-artist) : chaque variante se lance (8 karts), < 150 draw calls,
 * aucune erreur JS ; captures `docs/screenshots/variant-<id>.png` ; sélecteur « Variante » du menu.
 */
import { test, expect } from '@playwright/test';

interface Shot {
  id: string;
  trackId: string;
  variant: string;
  /** Position de la caméra : fraction du tour (sinon grille de départ) ou 'strike' (avant la rue barrée). */
  at?: number | 'strike';
}

const SHOTS: Shot[] = [
  { id: 'mirror', trackId: 'paris', variant: 'mirror' },
  { id: 'night', trackId: 'lyon', variant: 'night' },
  { id: 'night-fourviere', trackId: 'lyon', variant: 'night', at: 0.6 },
  { id: 'rain', trackId: 'hambourg', variant: 'rain', at: 0.05 },
  { id: 'hafenfest', trackId: 'hambourg', variant: 'hafenfest' },
  { id: 'strike', trackId: 'paris', variant: 'strike', at: 'strike' },
  { id: 'braderie', trackId: 'lille', variant: 'braderie' },
  { id: 'conscrits', trackId: 'monistrol', variant: 'conscrits' },
  { id: 'burle', trackId: 'monistrol', variant: 'burle' },
  { id: 'concert', trackId: 'stade', variant: 'concert' },
  { id: 'carnaval', trackId: 'venise', variant: 'carnaval' },
  { id: 'acqua', trackId: 'venise', variant: 'acqua' },
  { id: 'noel', trackId: 'chambre', variant: 'noel' },
  { id: 'couronnement', trackId: 'londres', variant: 'couronnement' },
  { id: 'ecole', trackId: 'caventou', variant: 'ecole' },
  { id: 'oldtimer', trackId: 'stadtpark', variant: 'oldtimer' },
  { id: 'sardine', trackId: 'marseille', variant: 'sardine' },
  { id: 'antique', trackId: 'rome', variant: 'antique' },
  { id: 'fleurs', trackId: 'bruxelles', variant: 'fleurs' },
  { id: 'dessert', trackId: 'repas', variant: 'dessert' },
  { id: 'nuit89', trackId: 'berlin', variant: 'nuit89' },
  { id: 'vernissage', trackId: 'musee', variant: 'vernissage' },
  { id: 'tempete', trackId: 'marches', variant: 'tempete' },
];

for (const s of SHOTS) {
  test(`variante ${s.id}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?nosw');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
    const res = await page.evaluate(async (shot) => {
      const g = window.__game!;
      g.setGraphicsPreset('high');
      g.startRace({ trackId: shot.trackId, variant: shot.variant as 'mirror', skipCountdown: true });
      (g.race as unknown as { demo: boolean }).demo = true;
      const tr = g.track as unknown as {
        length: number;
        variant?: string;
        centerline: { getPointAt(t: number): { x: number; y: number; z: number } };
        project(p: unknown): { t: number; tangent: { x: number; z: number } };
        sampleGround(x: number, z: number): { height: number } | null;
        strike?: { x0: number; z: number };
      };
      let t: number | null = typeof shot.at === 'number' ? shot.at : null;
      const k = g.kart;
      if (shot.at === 'strike' && tr.strike) {
        const q = k.position.clone().set(tr.strike.x0 - 22, 0, tr.strike.z);
        t = tr.project(q).t - 35 / tr.length;
      }
      if (t !== null) {
        const p = tr.centerline.getPointAt(((t % 1) + 1) % 1);
        const pr = tr.project(k.position.clone().set(p.x, p.y, p.z));
        const gh = tr.sampleGround(p.x, p.z);
        k.reset(k.position.clone().set(p.x, gh ? gh.height : p.y, p.z), Math.atan2(pr.tangent.x, pr.tangent.z));
      }
      await new Promise((r) => setTimeout(r, t !== null ? 900 : 2500));
      let max = 0;
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        max = Math.max(max, g.stats.drawCalls);
      }
      return { variant: tr.variant, drawCalls: g.stats.drawCalls, maxDraw: max, karts: g.race.racers.length, length: tr.length, fps: g.stats.fps };
    }, s);
    await page.screenshot({ path: `docs/screenshots/variant-${s.id}.png` });
    console.log(`[variante ${s.id}] ${s.trackId}:${s.variant} → ${res.variant}, ${res.karts} karts, ${res.maxDraw} draw calls (max sur 20 frames), L = ${res.length.toFixed(0)} m, ${res.fps.toFixed(0)} fps`);
    expect(res.variant).toBe(s.variant);
    expect(res.karts).toBe(8);
    expect(res.maxDraw).toBeLessThan(150);
    expect(errors).toEqual([]);
  });
}

test('menu : sélecteur de variante mémorisé, records séparés', async ({ page }) => {
  await page.goto('/?nosw');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  const r = await page.evaluate(() => {
    const g = window.__game!;
    const m = g.game.menus as unknown as {
      show(s: string): void;
      selection: { trackId: string; variant?: string };
      selectVariant(v: string): void;
      nav(a: string): void;
    };
    m.show('track');
    // sélectionne Lyon
    for (let i = 0; i < 12 && m.selection.trackId !== 'lyon'; i++) m.nav('right');
    m.selectVariant('night');
    const sel = m.selection;
    const stored = localStorage.getItem('elysee-kart.variants');
    const btns = [...document.querySelectorAll('.variant-row .variant-btn')].map((b) => b.textContent);
    return { sel, stored, btns };
  });
  await page.screenshot({ path: 'docs/screenshots/variant-menu.png' });
  expect(r.sel).toMatchObject({ trackId: 'lyon', variant: 'night' });
  expect(r.stored).toContain('"lyon":"night"');
  expect(r.btns).toEqual(['Normal', 'Miroir', 'Nuit — Fête des Lumières']);
});
