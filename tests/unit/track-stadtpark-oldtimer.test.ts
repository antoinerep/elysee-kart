/**
 * Stadtpark, « Course d'anciennes » : tracé et éléments de jeu du circuit normal, décor hors de portée des karts (sentier
 * du bois compris), arche et fanions au-dessus des portiques, animations fonctions pures du temps de course.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { themeForTrack } from '../../src/audio/themes';
import { fluidRule } from '../../src/render/FluidDecor';
import { createTrack as create, type StadtparkTrack } from '../../src/track/cities/stadtpark';
import { LANE_HALF, WALL_HALF_WIDTH as W } from '../../src/track/props/stadtpark/layout';
import { FAMILY, OVER_ROAD, pushAt } from '../../src/track/props/stadtpark/oldtimer';
import { boardAt, finaleAt, FLAG, FLIP, SLOTS } from '../../src/track/props/stadtpark/oldtimerFx';
import { getTrackEntry, trackVariants, VARIANT_LABELS } from '../../src/track/registry';
import type { TrackSpline } from '../../src/track/TrackBuilder';
import { mirrorTrack } from '../../src/track/variants/mirror';

type Built = StadtparkTrack & { spline: TrackSpline };
const normal = create() as Built;
const track = create({ variant: 'oldtimer' }) as Built;
const info = track.oldtimer!;
const L = track.length;
const N = 'stadtpark:oldtimer:';

const lane = track.shortcuts![0].path;
const seg = new THREE.Line3();
const q = new THREE.Vector3();
const c = new THREE.Vector3();
const toTrack = (x: number, z: number): number => {
  let d = Infinity;
  for (let i = 0; i < track.spline.n; i += 2) d = Math.min(d, (track.spline.px[i] - x) ** 2 + (track.spline.pz[i] - z) ** 2);
  return Math.sqrt(d);
};
const toLane = (x: number, z: number): number => {
  q.set(x, 0, z);
  let d = Infinity;
  for (let i = 0; i + 1 < lane.length; i++) d = Math.min(d, seg.set(c.copy(lane[i]).setY(0), lane[i + 1].clone().setY(0)).closestPointToPoint(q, true, new THREE.Vector3()).distanceTo(q));
  return d;
};

describe('Stadtpark — course d’anciennes', { timeout: 120_000 }, () => {
  it('nommée, au menu, musique du circuit normal', () => {
    expect(track.variant).toBe('oldtimer');
    expect(track.name).toBe('Stadtpark — Course d’anciennes');
    expect(trackVariants(getTrackEntry('stadtpark')!.meta)).toContain('oldtimer');
    expect(VARIANT_LABELS.oldtimer).toBe('Course d’anciennes');
    expect(themeForTrack('stadtpark:oldtimer')).toBe(themeForTrack('stadtpark'));
  });

  it('tracé, sol, grille, boîtes, tremplin et raccourci inchangés ; aucun obstacle', () => {
    expect(track.length).toBe(normal.length);
    for (const k of ['px', 'py', 'pz'] as const) expect(Array.from(track.spline[k])).toEqual(Array.from(normal.spline[k]));
    expect(track.gridSlots).toEqual(normal.gridSlots);
    expect(track.itemBoxes).toEqual(normal.itemBoxes);
    expect(track.ramps).toEqual(normal.ramps);
    expect(track.checkpoints).toEqual(normal.checkpoints);
    expect(track.shortcuts).toEqual(normal.shortcuts);
    expect(track.movingObstacles).toEqual(normal.movingObstacles);
    expect(track.setRoadHazards).toBeUndefined();
    expect(track.stepObstacles).toBeUndefined();
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    for (let s = 0; s < L; s += 7) for (const lat of [-12, -7, -3, 0, 4, 7.2, 10]) {
      track.spline.frameAt(s, p, t, r);
      const [x, z] = [p.x + r.x * lat, p.z + r.z * lat];
      const a = { ...track.sampleGround(x, z) };
      expect(a).toEqual({ ...normal.sampleGround(x, z) });
    }
  });

  it('circuit normal sans rien de la fête ; la fête sans voitures ni passants d’aujourd’hui', () => {
    normal.root.traverse((o) => expect(o.name).not.toContain('oldtimer'));
    expect(normal.root.getObjectByName('stadtpark:cars')).toBeTruthy();
    expect(track.root.getObjectByName('stadtpark:cars')).toBeUndefined();
    expect(track.root.getObjectByName('passants:stadtpark')).toBeUndefined();
    expect(info.parked).toBeGreaterThan(20);
    expect(info.signs).toEqual(expect.arrayContaining(['start', 'lager', 'markt', 'wurst', 'jazz', 'zeitnahme', 'runde', 'zeit', 'dial']));
  });

  it('public et objets hors de portée des karts, à tout instant ; arche et fanions à plus de 8,3 m', () => {
    const bad = new Set<string>();
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const seen = new Set<string>();
    const check = (name: string, reach: number): void => {
      if (v.y > OVER_ROAD) return;
      const key = `${v.x.toFixed(1)},${v.z.toFixed(1)},${reach}`;
      if (seen.has(key)) return;
      seen.add(key);
      if (toTrack(v.x, v.z) - reach < W + 0.1) bad.add(`${name} piste ${key} y=${v.y.toFixed(1)}`);
      if (toLane(v.x, v.z) - reach < LANE_HALF + 0.1) bad.add(`${name} sentier ${key} y=${v.y.toFixed(1)}`);
    };
    for (const time of [0, FAMILY.cycle * 0.3, FAMILY.cycle * 0.64, 13]) {
      track.updateShow!(time, 2.5, 3);
      track.root.updateMatrixWorld(true);
      track.root.traverse((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!mesh.isMesh || !o.name.startsWith(N) || o.name.endsWith('fumigenes')) return;
        if (time > 0 && !/famille|jambes|lunette/.test(o.name)) return;
        const pos = mesh.geometry.getAttribute('position');
        if (mesh.isInstancedMesh && !o.name.endsWith('paille')) {
          // gestes calculés par le shader : 0,6 m autour d'une personne
          for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, m);
            m.premultiply(o.matrixWorld);
            if (!o.name.endsWith('drapeaux')) {
              v.setFromMatrixPosition(m);
              check(o.name, 0.6);
              continue;
            }
            // tout l'arc du grand geste (0,22 + 0,62 rad de part et d'autre), étoffe ondulante comprise
            for (let a = -0.84; a <= 0.841; a += 0.12) for (const [x, y] of [[0, FLAG.pole], [FLAG.w, FLAG.pole], [FLAG.w, FLAG.pole - FLAG.h - 0.14]]) for (const z of [-0.16, 0.16]) {
              v.set(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), x ? z : 0).applyMatrix4(m);
              check(o.name, 0);
            }
          }
          return;
        }
        for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
          m.copy(o.matrixWorld);
          if (mesh.isInstancedMesh) {
            mesh.getMatrixAt(i, m);
            m.premultiply(o.matrixWorld);
          }
          for (let k = 0; k < pos.count; k++) {
            v.fromBufferAttribute(pos, k).applyMatrix4(m);
            check(o.name, 0);
          }
        }
      });
    }
    expect([...bad].slice(0, 10)).toEqual([]);
    expect(info.over.length).toBeGreaterThan(12);
    for (const o of info.over) expect(o.clear, `s=${o.s}`).toBeGreaterThan(OVER_ROAD);
    for (const s of info.smokeSources) expect(toTrack(s.x, s.z)).toBeGreaterThan(W + 2.2);
    console.info(`[oldtimer] ${info.people} personnes, ${info.bales} bottes, ${info.parked} voitures garées`);
    expect(info.people).toBeGreaterThan(250);
  });

  it('la famille pousse et n’avance jamais', () => {
    let min = Infinity;
    let max = -Infinity;
    for (let t = 0; t < 300; t += 0.05) {
      min = Math.min(min, pushAt(t));
      max = Math.max(max, pushAt(t));
      expect(Math.abs(pushAt(t + 0.05) - pushAt(t))).toBeLessThan(0.05);
    }
    expect(min).toBeCloseTo(0, 5);
    expect(max).toBeCloseTo(FAMILY.push, 2);
    expect(pushAt(FAMILY.cycle * 40)).toBeCloseTo(pushAt(0), 9);
  });

  it('tableau : tour, temps, chiffres qui basculent', () => {
    const d = Array.from({ length: SLOTS }, () => new THREE.Vector3());
    const read = (t: number, lead: number, laps = 3): string => {
      boardAt(d, t, lead, laps);
      return d.map((x) => x.y).join('');
    };
    expect(read(0, 0)).toBe('13000');
    expect(read(83.9, 1.4)).toBe('23123');
    expect(read(200, 3.2)).toBe('33320'); // le meneur est arrivé : on garde le dernier tour
    expect(read(-3, 0, 5)).toBe('15000');
    boardAt(d, 60 + FLIP.time / 2, 1 + FLIP.lap / 2, 3);
    expect(d[0].toArray()).toEqual([1, 2, expect.closeTo(0.5, 6)]);
    expect(d[2].toArray()).toEqual([0, 1, expect.closeTo(0.5, 6)]);
    expect(d[3].toArray()).toEqual([5, 0, expect.closeTo(0.5, 6)]);
    expect(d[4].toArray()).toEqual([9, 0, expect.closeTo(0.5, 6)]);
  });

  it('dernier tour : fumigènes et grands gestes, pas avant ; même image pour un même instant (pause, en ligne)', () => {
    expect([finaleAt(1.99, 3), finaleAt(2.5, 3), finaleAt(0.5, 1), finaleAt(5, 0)]).toEqual([0, 1, 1, 0]);
    track.updateShow!(30, 1.5, 3);
    expect(info.smoke.visible).toBe(false);
    track.updateShow!(90, 2.4, 3);
    expect(info.smoke.visible).toBe(true);
    expect(info.finale.value).toBe(1);
    const moving = ['jambes', 'lunette', 'famille'].map((n) => track.root.getObjectByName(N + n)!);
    const state = (): number[] => [...moving.flatMap((o) => [...o.position.toArray(), o.rotation.y]), ...info.board.digits.flatMap((x) => x.toArray())];
    const at90 = state();
    track.updateShow!(90, 2.4, 3);
    expect(state()).toEqual(at90);
    track.updateShow!(12, 0.4, 3);
    expect(state()).not.toEqual(at90);
    track.updateShow!(90, 2.4, 3);
    expect(state()).toEqual(at90);
  });

  it('miroir : le spectacle suit ; foule réduite en qualité basse ; mode Fluide', () => {
    const m = mirrorTrack(create({ variant: 'oldtimer' }));
    m.updateShow!(90, 2.4, 3);
    expect(m.root.getObjectByName(`${N}fumigenes`)!.visible).toBe(true);
    const camera = new THREE.PerspectiveCamera();
    let high = 0;
    let low = 0;
    track.root.traverse((o) => {
      if (!/oldtimer:(foule|foulards):/.test(o.name)) return;
      expect(fluidRule(o.name)).toBe('everywhere');
      const mesh = o as THREE.InstancedMesh;
      const n = mesh.count;
      camera.position.copy(mesh.boundingSphere!.center);
      camera.updateMatrixWorld();
      const draw = (enabled: boolean): number => {
        mesh.onBeforeRender({ shadowMap: { enabled } } as THREE.WebGLRenderer, new THREE.Scene(), camera, mesh.geometry, mesh.material as THREE.Material, null as never);
        return mesh.count;
      };
      high += draw(true);
      low += draw(false);
      mesh.count = n;
    });
    expect(low).toBeLessThan(high * 0.45);
  });
});
