import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createParisTrack } from '../../src/track/cities/paris';
import { LOUVRE, LOUVRE_VISITORS } from '../../src/track/props/paris/louvre';

const track = createParisTrack();
const mesh = (name: string): THREE.Mesh => track.root.getObjectByName(name) as THREE.Mesh;

describe('Paris — le Louvre', () => {
  it('grande pyramide à l’échelle réelle (≈ 35 × 21 m), trois petites', () => {
    const g = mesh('louvreGlass').geometry;
    g.computeBoundingBox();
    expect(LOUVRE.pyramid.w).toBeGreaterThanOrEqual(34);
    expect(g.boundingBox!.max.y - g.boundingBox!.min.y).toBeGreaterThanOrEqual(21);
    expect(LOUVRE.small.length).toBe(3);
    expect(g.getAttribute('position').count / 3).toBe(4 * 4);
  });

  it('pyramides hors des murs ; rien du palais sous 7,2 m au-dessus de la chaussée', () => {
    const W = track.wallHalfWidth;
    for (const p of [LOUVRE.pyramid, ...LOUVRE.small.map((s) => ({ ...s, w: LOUVRE.smallW }))])
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) expect(Math.abs(track.spline.lateralOf(p.x + (sx * p.w) / 2, p.z + (sz * p.w) / 2))).toBeGreaterThan(W + 1);
    const pos = mesh('louvre').geometry.getAttribute('position');
    let over = 0;
    for (let i = 0; i < pos.count; i++) {
      const lat = Math.abs(track.spline.lateralOf(pos.getX(i), pos.getZ(i)));
      if (lat > W - 2) continue;
      over++;
      expect(pos.getY(i) - 1.5).toBeGreaterThan(7.2);
    }
    expect(over).toBeGreaterThan(0); // l'étage des guichets franchit la route
  });

  it('visiteurs à pied sec, hors de la piste et des pyramides', () => {
    for (const [x, z] of LOUVRE_VISITORS) {
      expect(Math.abs(track.spline.lateralOf(x, z))).toBeGreaterThan(track.wallHalfWidth);
      for (const p of [LOUVRE.pyramid, ...LOUVRE.small.map((s) => ({ ...s, w: LOUVRE.smallW }))])
        expect(Math.max(Math.abs(x - p.x), Math.abs(z - p.z))).toBeGreaterThan(p.w / 2);
    }
  });
});
