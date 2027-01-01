/**
 * QA v0.3 — tous les circuits : course de 8 karts (joueur en autopilote), 1 tour complet (circuits normaux) ou
 * 25 s (variantes), aucune erreur console, draw calls max < 150, FPS rapporté. Résultats : docs/qa-tracks.json
 * (les tests tournent en parallèle ; chaque test écrit sa ligne via console + annotation).
 */
import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const CASES: { id: string; variant: string; full: boolean }[] = [];
for (const id of ['test', 'lyon', 'hambourg', 'monistrol', 'lille', 'paris', 'rome', 'berlin', 'marseille', 'bruxelles', 'londres', 'venise', 'repas', 'chambre', 'caventou', 'stadtpark', 'musee', 'stade', 'saintquentin', 'saintefoy', 'marches']) {
  CASES.push({ id, variant: 'normal', full: true });
  CASES.push({ id, variant: 'mirror', full: false });
}
CASES.push({ id: 'marches', variant: 'tempete', full: false }, { id: 'stade', variant: 'concert', full: false }, { id: 'musee', variant: 'vernissage', full: false }, { id: 'lyon', variant: 'night', full: false }, { id: 'hambourg', variant: 'rain', full: false }, { id: 'hambourg', variant: 'hafenfest', full: false }, { id: 'paris', variant: 'strike', full: false }, { id: 'lille', variant: 'braderie', full: false }, { id: 'monistrol', variant: 'conscrits', full: false }, { id: 'monistrol', variant: 'burle', full: false }, { id: 'venise', variant: 'carnaval', full: false }, { id: 'venise', variant: 'acqua', full: false }, { id: 'chambre', variant: 'noel', full: false }, { id: 'londres', variant: 'couronnement', full: false }, { id: 'caventou', variant: 'ecole', full: false }, { id: 'marseille', variant: 'sardine', full: false }, { id: 'rome', variant: 'antique', full: false }, { id: 'bruxelles', variant: 'fleurs', full: false }, { id: 'repas', variant: 'dessert', full: false }, { id: 'berlin', variant: 'nuit89', full: false });

for (const c of CASES) {
  test(`circuit ${c.id} / ${c.variant}`, async ({ page }) => {
    test.setTimeout(240_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push('console: ' + m.text());
    });
    await page.goto('/?nosw');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
    const res = await page.evaluate(async (cc) => {
      const g = window.__game!;
      g.setGraphicsPreset('high');
      g.startRace({ trackId: cc.id, variant: cc.variant as 'mirror', skipCountdown: true, laps: 1 });
      (g.race as unknown as { demo: boolean }).demo = true;
      const t0 = performance.now();
      let maxDraw = 0;
      let minFps = 1e9;
      const fps: number[] = [];
      const limit = cc.full ? 200_000 : 25_000;
      let lapDone = false;
      let n = 0;
      while (performance.now() - t0 < limit) {
        await new Promise((r) => setTimeout(r, 250));
        n++;
        maxDraw = Math.max(maxDraw, g.stats.drawCalls);
        if (n > 8) {
          fps.push(g.stats.fps);
          minFps = Math.min(minFps, g.stats.fps);
        }
        const p = g.race.racers[0];
        if (cc.full && (p.finished || p.lap > 1)) {
          lapDone = true;
          break;
        }
      }
      const avg = fps.reduce((a, b) => a + b, 0) / Math.max(1, fps.length);
      return { maxDraw, avgFps: avg, minFps, lapDone, secs: (performance.now() - t0) / 1000, karts: g.race.racers.length, lap: g.race.racers[0].lap };
    }, c);
    const line = `[QA-TRACK] ${c.id}/${c.variant} draw ${res.maxDraw} fps avg ${res.avgFps.toFixed(1)} min ${res.minFps.toFixed(1)} tour ${res.lapDone ? 'fini' : c.full ? 'NON' : 'n/a'} ${res.secs.toFixed(0)}s karts ${res.karts} erreurs ${errors.length}`;
    console.log(line);
    mkdirSync('test-results', { recursive: true });
    writeFileSync(`test-results/qa-track-${c.id}-${c.variant}.json`, JSON.stringify({ ...c, ...res, errors }));
    expect(errors, errors.join('\n')).toEqual([]);
    expect(res.karts).toBe(8);
    expect(res.maxDraw).toBeLessThan(150);
    if (c.full) expect(res.lapDone).toBe(true);
  });
}
