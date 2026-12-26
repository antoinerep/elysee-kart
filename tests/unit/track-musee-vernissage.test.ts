/** Lou-vroum, « Vernissage » : tracé inchangé, plus rien de la nuit, volume de roulage libre, invités hors piste, tableaux bavards. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack } from '../../src/track/cities/musee';
import { WALL_HALF_WIDTH } from '../../src/track/props/musee/layout';
import { TALKERS, talkLine } from '../../src/track/props/musee/talking';

const night = createTrack();
const track = createTrack({ variant: 'vernissage' });
const names = (t: typeof track): string[] => {
  const n: string[] = [];
  t.root.traverse((o) => void ((o as THREE.Mesh).isMesh && n.push(o.name)));
  return n;
};
/** Points répartis sur chaque triangle des maillages retenus, index compris. */
function sample(re: RegExp, visit: (p: THREE.Vector3, name: string) => void): void {
  const c = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const p = new THREE.Vector3();
  track.root.updateMatrixWorld(true);
  track.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !re.test(m.name)) return;
    const pos = m.geometry.getAttribute('position');
    const index = m.geometry.index;
    for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
      for (let k = 0; k < 3; k++) c[k].fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
      for (let u = 0; u <= 4; u++)
        for (let v = 0; u + v <= 4; v++) visit(p.set(0, 0, 0).addScaledVector(c[0], u / 4).addScaledVector(c[1], v / 4).addScaledVector(c[2], (4 - u - v) / 4), m.name);
    }
  });
}

describe('Lou-vroum — vernissage', { timeout: 120_000 }, () => {
  it('même tracé, mêmes boîtes, turbos, points de contrôle et raccourci que la nuit', () => {
    expect(track.variant).toBe('vernissage');
    expect(track.name).not.toMatch(/louvre|nuit/i);
    expect(track.length).toBe(night.length);
    const at = (v: readonly { position: THREE.Vector3 }[]): number[][] => v.map((b) => b.position.toArray());
    expect(track.itemBoxes?.length).toBeGreaterThan(0);
    expect(track.itemBoxes).toEqual(night.itemBoxes);
    expect(track.spline.pads).toEqual(night.spline.pads);
    expect(track.checkpoints).toEqual(night.checkpoints);
    expect(track.corridor.path).toEqual(night.corridor.path);
    for (const t of [0, 31, 77]) {
      track.stepObstacles?.(t);
      night.stepObstacles?.(t);
      expect(at(track.movingObstacles ?? [])).toEqual(at(night.movingObstacles ?? []));
    }
  });

  it('ni cambrioleur ni alarme ; la crotte signature est là', () => {
    const n = names(track);
    expect(n.filter((x) => /cambrioleur|gardien|alarme|laser/.test(x))).toEqual([]);
    expect(n.some((x) => /crotte/.test(x))).toBe(true);
    expect(n.length).toBeLessThan(90);
    expect(names(createTrack()).sort()).toEqual(names(night).sort()); // rien ne déteint sur la nuit
  });

  it('rien ne traverse le volume de roulage, invités et orchestre compris', () => {
    const hits = new Set<string>();
    const free = 4.5;
    sample(/^musee:(salle|lueurs|tableaux|invites|orchestre|parleurs)/, (p, name) => {
      if (Math.abs(track.spline.lateralOf(p.x, p.z)) > WALL_HALF_WIDTH - 0.3) return;
      const up = p.y - track.spline.project(p.clone()).point.y;
      if (up > 0.25 && up < free) hits.add(`${name} (${p.x.toFixed(0)}, ${p.y.toFixed(1)}, ${p.z.toFixed(0)})`);
    });
    expect([...hits].slice(0, 30)).toEqual([]);
  });

  it('invités derrière les cordons', () => {
    const g = track.gala!.guests;
    expect(g.length).toBeGreaterThan(60);
    for (const { x, z } of g) expect(Math.abs(track.spline.lateralOf(x, z)), `${x.toFixed(0)}, ${z.toFixed(0)}`).toBeGreaterThan(WALL_HALF_WIDTH + 1);
  });

  it('sept tableaux parlent : phrase courte, visage qui bouge au passage d’un kart, sans allouer de sommets', () => {
    expect(TALKERS).toHaveLength(7);
    for (const s of TALKERS) {
      expect(talkLine(s.id).length).toBeGreaterThan(5);
      expect(talkLine(s.id).length).toBeLessThan(34);
    }
    const m = track.root.getObjectByName('musee:parleurs') as THREE.Mesh;
    const pos = m.geometry.getAttribute('position');
    const array = pos.array;
    const kart = [new THREE.Vector3(2, -6, -92)];
    track.updateCrowd?.(1, kart, 1);
    const a = Float32Array.from(array);
    track.updateCrowd?.(1.2, kart, 1);
    expect(pos.array).toBe(array);
    const moved = Array.from({ length: 7 }, (_, i) => a.slice(i * 60, i * 60 + 60).some((v, k) => Math.abs(v - array[i * 60 + k]) > 1e-3));
    expect(moved[0]).toBe(true); // le hall
    expect(array.every(Number.isFinite)).toBe(true);
  });
});
