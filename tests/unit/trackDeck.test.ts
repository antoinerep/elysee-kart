/** Écran circuit : chaque circuit a sa vignette, son tracé et sa difficulté ; poids total borné. */
import { describe, expect, it } from 'vitest';
// @ts-expect-error — pas de types Node dans le projet
import { readdirSync, statSync } from 'node:fs';
import { TRACK_REGISTRY } from '../../src/track/registry';
import { TRACK_PATHS } from '../../src/ui/trackPaths';
import { levelBadge, pathSvg } from '../../src/ui/trackDeck';

const DIR = 'src/ui/vignettes/';
const ids = TRACK_REGISTRY.map((e) => e.meta.id).sort();

describe('vignettes de l’écran circuit', () => {
  it('une image et un tracé par circuit, 300 Ko au plus en tout', () => {
    const files: string[] = readdirSync(DIR);
    expect(files.sort()).toEqual(ids.map((id) => `${id}.webp`));
    expect(files.reduce((n, f) => n + statSync(DIR + f).size, 0)).toBeLessThanOrEqual(300 * 1024);
    expect(Object.keys(TRACK_PATHS).sort()).toEqual(ids);
  });

  // Trois circuits seulement : construire les vingt prendrait plus d'une minute.
  it.each(['test', 'saintquentin', 'saintefoy', 'marches'])('%s : le tracé suit la ligne centrale (sinon relancer scripts/vignettes.mjs)', (id) => {
    const curve = TRACK_REGISTRY.find((e) => e.meta.id === id)!.create!().centerline;
    const pts = Array.from({ length: 72 }, (_, i) => curve.getPointAt(i / 72));
    const [xs, zs] = [pts.map((p) => p.x), pts.map((p) => p.z)];
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const k = 88 / Math.max(x1 - x0, z1 - z0);
    const want = pts.flatMap((p) => [50 + (p.x - (x0 + x1) / 2) * k, 50 + (p.z - (z0 + z1) / 2) * k]);
    expect(Math.max(...want.map((v, i) => Math.abs(v - TRACK_PATHS[id][i])))).toBeLessThan(1);
  });

  it('« très difficile » est réservé aux Marches', () => {
    expect(TRACK_REGISTRY.filter((e) => e.meta.level === 'veryHard').map((e) => e.meta.id)).toEqual(['marches']);
  });

  it('pastille : autant de barres que le niveau, et le mot', () => {
    expect(levelBadge(undefined)).toBe('');
    expect(levelBadge('hard').match(/<i>/g)).toHaveLength(3);
    expect(pathSvg([1, 2, 3, 4])).toContain('points="1,2 3,4"');
  });
});
