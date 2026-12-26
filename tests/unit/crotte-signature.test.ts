import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { TRACK_REGISTRY, trackVariants } from '../../src/track/registry';
import { CROTTE_NAME, CROTTE_RADIUS } from '../../src/track/props/common/crotte';
import type { TrackData } from '../../src/core/types';

/** Garde sous le ventre d'une crotte posée en hauteur, au-dessus de la chaussée ou d'un vol (m). */
const HEADROOM = 9;

function check(t: TrackData): void {
  const found: THREE.Object3D[] = [];
  t.root.updateMatrixWorld(true);
  t.root.traverse((o) => void (o.name === CROTTE_NAME && found.push(o)));
  expect(found).toHaveLength(1);
  const p = found[0].getWorldPosition(new THREE.Vector3());
  const r = (found[0].userData.size as number) * CROTTE_RADIUS;
  /** Distance libre entre le bord de la crotte et le point `q`, compte tenu de la largeur `half` du couloir. */
  const free = (q: THREE.Vector3, half: number): number => (p.y > q.y + HEADROOM ? Infinity : Math.hypot(p.x - q.x, p.z - q.z) - r - half);
  const line = t.centerline.getSpacedPoints(600);
  expect(Math.min(...line.map((q) => free(q, t.wallHalfWidth))), 'route').toBeGreaterThan(0.5);
  for (const s of t.shortcuts ?? []) expect(Math.min(...s.path.map((q) => free(q, 4))), 'raccourci').toBeGreaterThan(0);
  for (const h of t.hardShortcuts ?? []) expect(Math.min(...h.path.map((q) => free(q, h.halfWidth))), 'raccourci fou').toBeGreaterThan(0);
  for (const a of t.airRings ?? []) expect(free(a.position, a.radius), 'anneau').toBeGreaterThan(0);
  for (const c of t.airCoins ?? []) expect(free(c, 1), 'pièce en l’air').toBeGreaterThan(0);
}

describe('crotte géante signature', () => {
  for (const e of TRACK_REGISTRY.filter((x) => x.meta.id !== 'test' && x.create)) {
    // la version normale, et la variante propre à la ville (le miroir s'il n'y en a pas)
    for (const variant of ['normal', trackVariants(e.meta).at(-1)] as const)
      it(`${e.meta.id} ${variant} : une seule, hors de la route`, () => check(e.create!({ variant })));
  }
});
