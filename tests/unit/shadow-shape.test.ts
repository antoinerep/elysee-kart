import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CHARACTERS } from '../../src/data/characters';
import { randomCustomDriver } from '../../src/custom/model';
import { registerCustomDrivers } from '../../src/custom/store';
import { KartModel } from '../../src/render/KartModel';
import { bodyShadow } from '../../src/render/KartBatch';

/** Ombre d'un kart sur une grille au pas de la carte d'ombres (3,6 cm), pour une lumière venant de `dir`. */
const STEP = 0.036;
const N = 160;
function silhouette(parts: readonly (readonly [THREE.BufferGeometry, THREE.Matrix4])[], dir: THREE.Vector3): Uint8Array {
  const view = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), new THREE.Vector3(0.01, 1, 0.02)).invert();
  const grid = new Uint8Array(N * N);
  const v = [0, 1, 2].map(() => new THREE.Vector3());
  for (const [g, m] of parts) {
    const pos = g.getAttribute('position');
    const n = g.index ? g.index.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) {
        v[k].fromBufferAttribute(pos, g.index ? g.index.getX(i + k) : i + k).applyMatrix4(m).applyMatrix4(view);
        v[k].x = v[k].x / STEP + N / 2;
        v[k].y = v[k].y / STEP + N / 2;
      }
      const [a, b, c] = v;
      const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      if (area >= 0) continue; // three dessine les faces arrière dans la carte d'ombres
      for (let y = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))); y <= Math.min(N - 1, Math.max(a.y, b.y, c.y)); y++)
        for (let x = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))); x <= Math.min(N - 1, Math.max(a.x, b.x, c.x)); x++) {
          const w0 = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
          const w1 = (c.x - b.x) * (y - b.y) - (c.y - b.y) * (x - b.x);
          const w2 = (a.x - c.x) * (y - c.y) - (a.y - c.y) * (x - c.x);
          if (w0 <= 0 && w1 <= 0 && w2 <= 0) grid[y * N + x] = 1;
        }
    }
  }
  return grid;
}

const count = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
/** Soleil du jeu vu sous quatre caps, puis de côté et de dessous (figures). */
const DIRS = [...[0, 1, 2, 3].map((i) => new THREE.Vector3(28, 46, 18).applyAxisAngle(new THREE.Vector3(0, 1, 0), (i * Math.PI) / 2)), new THREE.Vector3(1, 0.1, 0), new THREE.Vector3(0.3, -1, 0.5)];

describe('silhouette des ombres', () => {
  it('44 pilotes et karts de l’Atelier, 6 directions : même ombre à un texel près, bien moins de triangles', { timeout: 30_000 }, () => {
    let seed = 7;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const customs = registerCustomDrivers(Array.from({ length: 5 }, (_, i) => ({ ...randomCustomDriver(rnd, `perso-0000000${i}`), chassis: i })));
    expect(customs).toHaveLength(5);
    let before = 0;
    let after = 0;
    for (const c of [...CHARACTERS.filter((x) => !customs.includes(x)), ...customs]) {
      const m = new KartModel(c);
      m.root.updateMatrixWorld(true);
      const full = m.bodyParts.map((p) => [p.geometry, p.matrixWorld] as const);
      const light = m.bodyParts.map((p, i) => [bodyShadow(m.bodyParts, i), p.matrixWorld] as const);
      for (const d of DIRS) {
        const a = silhouette(full, d);
        const b = silhouette(light, d);
        let diff = 0;
        let area = 0;
        let lost = 0;
        let extra = 0;
        for (let i = 0; i < a.length; i++) {
          area += a[i];
          if (a[i] === b[i]) continue;
          diff++;
          // Écart de plus d'un texel : aucun voisin n'a la valeur attendue.
          if ([-1, 1, -N, N, -N - 1, -N + 1, N - 1, N + 1].some((o) => b[i + o] === a[i])) continue;
          if (a[i]) lost++;
          else extra++;
        }
        expect(area, c.id).toBeGreaterThan(500);
        expect(diff / area, c.id).toBeLessThan(0.1);
        expect(lost / area, c.id).toBeLessThan(0.015);
        // L'original laisse passer la lumière par l'ouverture du visage ; la silhouette la bouche.
        expect(extra / area, c.id).toBeLessThan(0.05);
      }
      before += full.reduce((s, [g]) => s + count(g), 0);
      after += light.reduce((s, [g]) => s + count(g), 0);
      m.dispose();
    }
    expect(after).toBeLessThan(before * 0.42);
  });

  it('une seule silhouette par géométrie, gardée d’une course à l’autre', () => {
    const [a, b] = [new KartModel(CHARACTERS[0]), new KartModel(CHARACTERS[0])];
    for (let i = 0; i < 3; i++) expect(bodyShadow(a.bodyParts, i)).toBe(bodyShadow(b.bodyParts, i));
  });
});
