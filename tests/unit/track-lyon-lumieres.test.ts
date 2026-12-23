/**
 * Lyon, Fête des Lumières : cinq couleurs de lumignons au bord de la piste et aux fenêtres, façades et monuments animés,
 * faisceaux, lampions des passants ; rythme doux (jamais 2 Hz), aucune lumière au-dessus de la chaussée, données de jeu
 * et décor de jour inchangés.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack } from '../../src/track/cities/lyon';
import { FETE_HZ, FETE_MAX_HZ, MOTIF } from '../../src/track/props/lyon/fete';
import { triangleCount } from '../../src/track/props/lyon/kit';
import { BEAM_HZ, LIGHT, TWINKLE } from '../../src/track/props/lyon/lumignons';
import { LIT_WINDOWS, LUMIGNONS, facadeSills } from '../../src/track/props/lyon/town';

const day = createTrack();
const night = createTrack({ variant: 'night' });
const info = night.lyon.night!;
const L = night.length;
const W = night.wallHalfWidth;
const points = night.root.getObjectByName('lyon:night:lumignons') as THREE.Points;
const attr = (n: string): THREE.BufferAttribute => points.geometry.getAttribute(n) as THREE.BufferAttribute;
const meshes = (root: THREE.Object3D, name: string): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && o.name === name) out.push(o as THREE.Mesh);
  });
  return out;
};

describe('Lyon — Fête des Lumières', { timeout: 120_000 }, () => {
  it('lumignons : cinq couleurs à parts égales, le long des deux murets et aux fenêtres', () => {
    const lum = attr('aLum');
    const col = attr('aCoul').array;
    const pos = attr('position');
    const seen = new Map<number, number>();
    const cover = [new Set<number>(), new Set<number>()];
    let n = 0;
    for (let i = 0; i < lum.count; i++) {
      if (lum.getX(i) !== LIGHT.verre) continue;
      n++;
      const c = (col[i * 3] << 16) | (col[i * 3 + 1] << 8) | col[i * 3 + 2];
      seen.set(c, (seen.get(c) ?? 0) + 1);
      const at = day.lyon.decor.ville.locate(pos.getX(i), pos.getZ(i));
      if (Math.abs(Math.abs(at.lat) - W - 0.25) < 0.3) cover[at.lat > 0 ? 1 : 0].add(Math.floor(at.s / 10));
    }
    expect(n).toBe(info.lumignons);
    expect([...seen.keys()].sort()).toEqual([...LUMIGNONS].sort());
    for (const k of seen.values()) expect(k / n).toBeGreaterThan(0.15);
    // tout le tour, hors tunnel (≈ 186 m) et traboule
    for (const c of cover) expect((c.size * 10) / L).toBeGreaterThan(0.8);
    expect(info.windowLumignons).toBeGreaterThan(2000);
    expect(LIT_WINDOWS).toBeLessThanOrEqual(0.25);
    expect(facadeSills('presquOcre').sills.length).toBeGreaterThanOrEqual(12);
  });

  it('aucune lumière portée ou posée au-dessus de la chaussée', () => {
    const pos = attr('position');
    for (let i = 0; i < pos.count; i++) {
      const { s, lat } = day.lyon.decor.ville.locate(pos.getX(i), pos.getZ(i));
      if (Math.abs(lat) > W - 0.1) continue;
      expect(pos.getY(i) - day.spline.surfaceY(s, lat), `s=${s.toFixed(0)}`).toBeGreaterThan(9); // maisons au-dessus du tunnel
    }
    expect(info.carried).toBeGreaterThan(100);
  });

  it('rythme doux : tout mouvement reste loin de 2 Hz', () => {
    for (const [k, hz] of Object.entries(FETE_HZ)) expect(hz, k).toBeLessThanOrEqual(FETE_MAX_HZ);
    expect(FETE_MAX_HZ).toBeLessThan(2);
    expect(TWINKLE.hz).toBeLessThan(2);
    expect(TWINKLE.depth).toBeLessThanOrEqual(0.15);
    for (const hz of Object.values(BEAM_HZ)) expect(hz).toBeLessThan(0.1);
  });

  it('monuments en spectacle et façades animées ; attribut présent partout où le matériau l’attend', () => {
    for (const k of Object.values(MOTIF).filter((m) => m >= 20)) expect(info.stages.get(k) ?? 0, `motif ${k}`).toBeGreaterThan(3);
    expect(info.animatedFacades).toBeGreaterThan(200);
    expect(info.beams).toBe(9);
    night.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m.material !== night.materials.structure && m.material !== night.lyon.facadeMaterial)) return;
      const a = m.geometry.getAttribute('aFete');
      expect(a?.count, m.name).toBe(m.geometry.getAttribute('position').count);
      for (let i = 0; i < a.array.length; i++) if (!Number.isFinite(a.array[i])) throw new Error(`aFete ${m.name} ${i}`);
    });
  });

  it('jour : aucun élément de la fête, matériaux d’origine', () => {
    const names: string[] = [];
    day.root.traverse((o) => names.push(o.name));
    expect(names.some((n) => n.startsWith('lyon:night'))).toBe(false);
    for (const m of [...meshes(day.root, 'lyon:town'), ...meshes(day.root, 'structures')]) expect(m.geometry.getAttribute('aFete')).toBeUndefined();
    expect(day.materials.structure.customProgramCacheKey()).not.toContain('fete');
    expect(names).toContain('lyon:details:flames');
  });

  it('données de jeu identiques de jour et de nuit : tracé, sol, repères, portes, boîtes, tremplins, raccourci, obstacles', () => {
    const plain = (v: unknown): string => JSON.stringify(v);
    expect(night.length).toBe(day.length);
    for (const k of ['ramps', 'boostPads', 'itemBoxes', 'itemBoxPositions', 'checkpoints', 'startGrid', 'startPositions', 'movingObstacles', 'shortcuts', 'coins'] as const) {
      const [a, b] = [day, night].map((t) => (t as unknown as Record<string, unknown>)[k]);
      expect(plain(b), k).toBe(plain(a));
    }
    const p = new THREE.Vector3();
    for (let s = 0; s < L; s += 2.5)
      for (let lat = -W - 2; lat <= W + 24; lat += 2.5) {
        const [x, z] = day.lyon.decor.ville.at(s, lat);
        const [a, b] = [day, night].map((t) => {
          const g = t.sampleGround(x, z);
          const q = t.project(p.set(x, 0, z));
          return plain([g && [g.height, g.normal, g.surface, g.grip, g.speedMult], q.t, q.lateral, q.tangent, q.point]);
        });
        if (a !== b) throw new Error(`s=${s} lat=${lat} : ${a} / ${b}`);
      }
  });

  it('budgets : ≤ 170 000 triangles, au plus 2 maillages de plus que le jour', () => {
    const count = (r: THREE.Object3D): number => {
      let n = 0;
      r.traverse((o) => void ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints ? n++ : 0));
      return n;
    };
    console.info(`[lyon fête] triangles ${triangleCount(day.root)} → ${triangleCount(night.root)}, points ${attr('position').count}, façades animées ${info.animatedFacades}, lumignons ${info.lumignons} (fenêtres ${info.windowLumignons}), porteurs ${info.carried}`);
    expect(triangleCount(night.root)).toBeLessThanOrEqual(170_000);
    expect(count(night.root) - count(day.root)).toBeLessThanOrEqual(2);
  });
});
