/**
 * Rome, « Rome antique » : tracé, éléments de jeu et obstacles du circuit normal, décor hors de portée des karts
 * (raccourci compris), animations fonctions pures du temps de course.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { themeForTrack } from '../../src/audio/themes';
import { fluidRule } from '../../src/render/FluidDecor';
import { createTrack as create, type RomeTrack } from '../../src/track/cities/rome';
import { RACE, TORTOISE, UNLUCKY, errandAt, ovalAt, tortoiseAt, wheelOff } from '../../src/track/props/rome/antiqueCourse';
import { CIRCUS } from '../../src/track/props/rome/antiqueMonuments';
import { getTrackEntry, trackVariants, VARIANT_LABELS } from '../../src/track/registry';
import type { TrackSpline } from '../../src/track/TrackBuilder';
import { mirrorTrack } from '../../src/track/variants/mirror';

type Built = RomeTrack & { spline: TrackSpline };
const normal = create() as Built;
const track = create({ variant: 'antique' }) as Built;
const info = track.antique!;
const L = track.length;
const W = track.spline.wallHalfWidth;
const N = 'rome:antique:';
/** Au-dessus : hors d'atteinte, même en saut. */
const OVER_ROAD = 8.25;

const near = (sp: { n: number; px: ArrayLike<number>; pz: ArrayLike<number> }, x: number, z: number): number => {
  let d = Infinity;
  for (let i = 0; i < sp.n; i += 2) d = Math.min(d, (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2);
  return Math.sqrt(d);
};
const cut = track.forumCut;
const toCut = (x: number, z: number): number => Math.sqrt(cut.pts.reduce((d, p) => Math.min(d, (p.x - x) ** 2 + (p.z - z) ** 2), Infinity));
const meshes = (root: THREE.Object3D, test: (name: string) => boolean): THREE.InstancedMesh[] => {
  const out: THREE.InstancedMesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && test(o.name)) out.push(o as THREE.InstancedMesh);
  });
  return out;
};

describe('Rome antique', { timeout: 120_000 }, () => {
  it('nommée, au menu, musique du circuit normal', () => {
    expect(track.variant).toBe('antique');
    expect(track.name).toBe('Rome — Rome antique');
    expect(trackVariants(getTrackEntry('rome')!.meta)).toContain('antique');
    expect(VARIANT_LABELS.antique).toBe('Rome antique');
    expect(themeForTrack('rome:antique')).toBe(themeForTrack('rome'));
  });

  it('tracé, sol, grille, boîtes, tremplins et raccourci inchangés', () => {
    expect(track.length).toBe(normal.length);
    for (const k of ['px', 'py', 'pz'] as const) expect(Array.from(track.spline[k])).toEqual(Array.from(normal.spline[k]));
    for (const k of ['gridSlots', 'itemBoxes', 'ramps', 'checkpoints', 'shortcuts'] as const) expect(track[k], k).toEqual(normal[k]);
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    for (let s = 0; s < L; s += 7) for (const lat of [-14, -12, -7, 0, 4, 10, 12.5]) {
      track.spline.frameAt(s, p, t, r);
      const [x, z] = [p.x + r.x * lat, p.z + r.z * lat];
      expect({ ...track.sampleGround(x, z) }).toEqual({ ...normal.sampleGround(x, z) });
    }
  });

  it('obstacles : même nombre, même trajectoire, même collision, même encombrement ; seul l’habit change', () => {
    const box = new THREE.Box3();
    const ref = new THREE.Box3().setFromBufferAttribute(normal.scooters!.mesh.geometry.getAttribute('position') as THREE.BufferAttribute);
    expect(info.obstacles).toHaveLength(normal.scooters!.mesh.count);
    for (const o of info.obstacles) {
      box.setFromBufferAttribute(o.geometry.getAttribute('position') as THREE.BufferAttribute);
      for (const k of ['min', 'max'] as const) for (const a of ['x', 'y', 'z'] as const) expect(box[k][a], `${o.name} ${k}.${a}`).toBeCloseTo(ref[k][a], 4);
      expect(fluidRule(o.name)).toBe('keep');
    }
    const m = new THREE.Matrix4();
    for (let i = 0; i < 900; i++) {
      normal.update!(1 / 60, i / 60);
      track.update!(1 / 60, i / 60);
      if (i % 60) continue;
      expect(track.movingObstacles).toEqual(normal.movingObstacles);
      info.obstacles.forEach((o, k) => {
        normal.scooters!.mesh.getMatrixAt(k, m);
        expect(o.matrix.elements).toEqual(m.elements);
      });
    }
  });

  it('circuit normal sans rien d’antique ; l’Antiquité sans véhicules, passants ni détails d’aujourd’hui', () => {
    expect(meshes(normal.root, (n) => n.includes('antique'))).toEqual([]);
    expect(normal.antique).toBeUndefined();
    for (const n of ['fiat500', 'vespa', 'scooters', 'rome-details', 'vittoriano:hi']) {
      expect(normal.root.getObjectByName(n), n).toBeTruthy();
      expect(track.root.getObjectByName(n), n).toBeUndefined();
    }
    expect(meshes(track.root, (n) => n.startsWith('passants'))).toEqual([]);
    expect(info.signs).toEqual(expect.arrayContaining(['roma', 'ave', 'circus', 'sacra', 'lata', 'via', 'curia', 'felem', 'sic', 'non', 'tiberis', 'forum', 'XII']));
    expect(info.banners.length).toBeGreaterThan(40);
    expect(new Set(info.banners.map((b) => b.motif))).toEqual(new Set([0, 1, 2]));
  });

  it('personnages et objets hors de portée des karts, à tout instant, raccourci compris', () => {
    const bad = new Set<string>();
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const seen = new Set<string>();
    const check = (name: string, reach: number): void => {
      if (v.y > OVER_ROAD) return;
      const key = `${v.x.toFixed(1)},${v.z.toFixed(1)},${reach}`;
      if (seen.has(key)) return;
      seen.add(key);
      if (near(track.spline, v.x, v.z) - reach < W + 0.1) bad.add(`${name} piste ${key} y=${v.y.toFixed(1)}`);
      if (toCut(v.x, v.z) - reach < cut.halfWidth) bad.add(`${name} raccourci ${key} y=${v.y.toFixed(1)}`);
    };
    const people = /foule|senateurs|tortue|trompettes|coureur/;
    for (const time of [0, 2.7, 5.1, 7.9, 11.3, 16, 23.4]) {
      track.updateShow!(time, 2.5, 3);
      track.root.updateMatrixWorld(true);
      for (const mesh of meshes(track.root, (n) => n.startsWith(N) && !/petales|obstacle/.test(n))) {
        if (time > 0 && !/chars|anes|roues|tortue|messager/.test(mesh.name)) continue;
        const act = mesh.geometry.getAttribute('iAct');
        const pos = mesh.geometry.getAttribute('position');
        for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
          m.copy(mesh.matrixWorld);
          if (mesh.isInstancedMesh) {
            mesh.getMatrixAt(i, m);
            m.premultiply(mesh.matrixWorld);
          }
          if (people.test(mesh.name)) {
            // gestes calculés par le shader : 0,6 m autour d'une personne, et toute la promenade des passants
            const walk = act && act.getX(i) === 3 ? act.getZ(i) : 0;
            for (const z of walk ? [-walk, 0, walk] : [0]) check(mesh.name, v.set(0, 0, z).applyMatrix4(m) && 0.6);
          } else for (let k = 0; k < pos.count; k++) {
            v.fromBufferAttribute(pos, k).applyMatrix4(m);
            check(mesh.name, 0);
          }
        }
      }
    }
    expect([...bad].slice(0, 10)).toEqual([]);
    console.info(`[antique] ${info.people} personnes, ${info.banners.length} étendards`);
    expect(info.people).toBeGreaterThan(500);
  });

  it('monuments et rues : rien de nouveau entre les murs, sauf très haut', () => {
    const key = (v: THREE.Vector3): string => `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
    const inside = (root: THREE.Object3D): Map<string, string> => {
      const out = new Map<string, string>();
      const v = new THREE.Vector3();
      const m = new THREE.Matrix4();
      root.updateMatrixWorld(true);
      for (const mesh of meshes(root, (n) => /^(structures|romeTown|romeColumns|colosseo|rome(Pines|PlaneTrees|Cypresses))/.test(n) && !n.includes(':suite'))) {
        const pos = mesh.geometry.getAttribute('position');
        const near0 = new Map<string, boolean>();
        for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
          m.copy(mesh.matrixWorld);
          if (mesh.isInstancedMesh) {
            mesh.getMatrixAt(i, m);
            m.premultiply(mesh.matrixWorld);
          }
          for (let k = 0; k < pos.count; k++) {
            v.fromBufferAttribute(pos, k).applyMatrix4(m);
            if (v.y > (mesh.name.startsWith('romePl') ? 7 : 8)) continue; // feuillages au-dessus des murs
            if (Math.abs(v.x) < 0.8 && Math.abs(Math.abs(v.z) - 10.8) < 0.8) continue; // poteaux de l'arche, mêmes places
            const c = `${v.x.toFixed(1)},${v.z.toFixed(1)}`;
            let hit = near0.get(c);
            if (hit === undefined) near0.set(c, (hit = near(track.spline, v.x, v.z) < W - 0.3 || toCut(v.x, v.z) < cut.halfWidth - 0.3));
            if (hit) out.set(key(v), mesh.name);
          }
        }
      }
      return out;
    };
    const a = inside(normal.root);
    const fresh = [...inside(track.root)].filter(([k]) => !a.has(k)).map(([k, n]) => `${n} ${k}`);
    expect(fresh.slice(0, 12)).toEqual([]);
  });

  it('course de chars : reste sur l’ovale, la même roue part et revient sans cesse', () => {
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let d = 0; d < 300; d += 0.5) {
      ovalAt(d, 1.2, p);
      ovalAt(d + 0.5, 1.2, q);
      expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(0.75);
      expect(Math.abs(p.x)).toBeLessThan(RACE.straight + CIRCUS.r + 1.3);
    }
    let lost = 0;
    for (let t = 0; t < RACE.wheelCycle * 5; t += 0.1) if (wheelOff(t) === 0 && wheelOff(t + 0.1) > 0) lost++;
    expect(lost).toBe(5);
    expect(UNLUCKY).toBeLessThan(RACE.chariots);
  });

  it('tortue : cogne la colonne puis recule, sans saut ; messager : demi-tour perplexe, sans saut', () => {
    const a = new THREE.Vector2();
    const b = new THREE.Vector2();
    const c = new THREE.Vector3();
    const d = new THREE.Vector3();
    let front = -Infinity;
    let back = Infinity;
    for (let t = 0; t < TORTOISE.cycle * 2; t += 0.02) {
      for (let r = 0; r < TORTOISE.rows; r++) {
        tortoiseAt(t, r, a);
        tortoiseAt(t + 0.02, r, b);
        expect(Math.abs(b.x - a.x)).toBeLessThan(0.12);
        expect(Math.abs(b.y - a.y)).toBeLessThan(0.12);
        front = Math.max(front, a.x);
        back = Math.min(back, a.x);
      }
    }
    expect(front).toBeCloseTo(0, 1);
    expect(back).toBeLessThan(-TORTOISE.run * 0.95);
    for (let t = 0; t < 60; t += 0.02) {
      errandAt(t, c);
      errandAt(t + 0.02, d);
      expect(Math.abs(d.x - c.x)).toBeLessThan(0.01);
      expect(Math.abs(Math.sin((d.y - c.y) / 2))).toBeLessThan(0.05);
      expect(Math.abs(Math.sin((d.z - c.z) / 2))).toBeLessThan(0.05);
    }
  });

  it('dernier tour : pétales et trompettes, pas avant ; même image pour un même instant (pause, en ligne)', () => {
    track.updateShow!(30, 1.5, 3);
    expect(info.petals.mesh.visible).toBe(false);
    expect(info.clock.uFin.value).toBe(0);
    track.updateShow!(90, 2.4, 3);
    expect(info.petals.mesh.visible).toBe(true);
    expect(info.clock.uFin.value).toBe(1);
    const state = (): number[] => [
      ...[info.race.chariots, info.race.donkeys, info.race.wheels, info.tortoise].flatMap((x) => Array.from(x.instanceMatrix.array)),
      ...info.messenger.position.toArray(), info.messenger.rotation.y, info.cat.scale.y,
    ];
    const at90 = state();
    track.updateShow!(90, 2.4, 3);
    expect(state()).toEqual(at90);
    track.updateShow!(12, 0.4, 3);
    expect(state()).not.toEqual(at90);
    track.updateShow!(90, 2.4, 3);
    expect(state()).toEqual(at90);
  });

  it('miroir : le spectacle suit ; foule réduite en qualité basse ; mode Fluide', () => {
    const m = mirrorTrack(create({ variant: 'antique' }));
    m.updateShow!(90, 2.4, 3);
    expect(m.root.getObjectByName(`${N}petales`)!.visible).toBe(true);
    const camera = new THREE.PerspectiveCamera();
    let high = 0;
    let low = 0;
    for (const mesh of meshes(track.root, (n) => n.startsWith(`${N}foule`))) {
      expect(fluidRule(mesh.name)).toBe('everywhere');
      const n = mesh.count;
      const { center } = mesh.boundingSphere!;
      // du côté extérieur du Colisée
      camera.position.set(30 + (center.x - 30) * 1.3, 2, -60 + (center.z + 60) * 1.3);
      camera.updateMatrixWorld();
      const draw = (enabled: boolean): number => {
        mesh.onBeforeRender({ shadowMap: { enabled } } as THREE.WebGLRenderer, new THREE.Scene(), camera, mesh.geometry, mesh.material as THREE.Material, null as never);
        return mesh.count;
      };
      high += draw(true);
      low += draw(false);
      mesh.count = n;
    }
    expect(high).toBeGreaterThan(300);
    expect(low).toBeLessThan(high * 0.45);
  });
});
