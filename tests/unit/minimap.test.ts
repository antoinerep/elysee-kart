import { describe, expect, it } from 'vitest';
import { boundsOf, computeMinimapProjection, mapX, mapY } from '../../src/ui/minimapProjection';
import { TRACK_REGISTRY } from '../../src/track/registry';

describe('minimap — projection nord en haut', () => {
  it('inscrit la boîte englobante dans le carré (marges respectées, ratio conservé)', () => {
    const size = 360;
    const pad = 24;
    const b = { minX: -200, maxX: 100, minZ: -50, maxZ: 50 };
    const p = computeMinimapProjection(b, size, pad);
    for (const x of [b.minX, b.maxX]) {
      expect(mapX(p, x)).toBeGreaterThanOrEqual(pad - 1e-6);
      expect(mapX(p, x)).toBeLessThanOrEqual(size - pad + 1e-6);
    }
    for (const z of [b.minZ, b.maxZ]) {
      expect(mapY(p, z)).toBeGreaterThanOrEqual(pad - 1e-6);
      expect(mapY(p, z)).toBeLessThanOrEqual(size - pad + 1e-6);
    }
    // l'axe le plus long remplit exactement la zone utile
    expect(mapX(p, b.maxX) - mapX(p, b.minX)).toBeCloseTo(size - 2 * pad, 6);
    // centré sur l'axe court
    const midY = (mapY(p, b.minZ) + mapY(p, b.maxZ)) / 2;
    expect(midY).toBeCloseTo(size / 2, 6);
  });

  it('nord (−Z) en haut, est (+X) à droite', () => {
    const p = computeMinimapProjection({ minX: 0, maxX: 10, minZ: 0, maxZ: 10 }, 100, 0);
    expect(mapY(p, 0)).toBeLessThan(mapY(p, 10));
    expect(mapX(p, 0)).toBeLessThan(mapX(p, 10));
  });

  it('boîte dégénérée ou vide : pas de NaN/Infinity', () => {
    const p = computeMinimapProjection(boundsOf([], 0), 100, 10);
    expect(Number.isFinite(p.scale)).toBe(true);
    const q = computeMinimapProjection({ minX: 5, maxX: 5, minZ: 5, maxZ: 5 }, 100, 10);
    expect(Number.isFinite(mapX(q, 5))).toBe(true);
  });

  it('tous les circuits du registre tiennent dans la minimap', () => {
    for (const e of TRACK_REGISTRY) {
      if (!e.create) continue;
      const tr = e.create();
      const pts = tr.centerline.getSpacedPoints(200);
      const p = computeMinimapProjection(boundsOf(pts, tr.wallHalfWidth + 2), 360, 24);
      for (const v of pts) {
        const x = mapX(p, v.x);
        const y = mapY(p, v.z);
        expect(x, e.meta.id).toBeGreaterThanOrEqual(24);
        expect(x, e.meta.id).toBeLessThanOrEqual(336);
        expect(y, e.meta.id).toBeGreaterThanOrEqual(24);
        expect(y, e.meta.id).toBeLessThanOrEqual(336);
      }
    }
  }, 60_000);
});
