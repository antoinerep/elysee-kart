/**
 * Berlin, « Nuit de 1989 » : tracé et éléments de jeu du circuit normal, foule et objets hors de portée des karts
 * (raccourci compris), rien de postérieur à 1989 parmi les gros repères, animations fonctions pures du temps de course.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { themeForTrack } from '../../src/audio/themes';
import { createTrack as create, type BerlinTrack } from '../../src/track/cities/berlin';
import { openAt } from '../../src/track/props/berlin/nuit89';
import { getTrackEntry, trackVariants, VARIANT_LABELS } from '../../src/track/registry';
import type { TrackSpline } from '../../src/track/TrackBuilder';
import { mirrorTrack } from '../../src/track/variants/mirror';

type Built = BerlinTrack & { spline: TrackSpline };
const normal = create() as Built;
const track = create({ variant: 'nuit89' }) as Built;
const info = track.nuit89!;
const L = track.length;
const W = track.spline.wallHalfWidth;
const N = 'berlin:nuit89:';
/** Au-dessus : hors d'atteinte, même en saut. */
const OVER_ROAD = 8.25;
const REACH = 0.6;

const near = (x: number, z: number): number => {
  const sp = track.spline;
  let d = Infinity;
  for (let i = 0; i < sp.n; i += 2) d = Math.min(d, (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2);
  return Math.sqrt(d);
};
const cor = track.features.corridor;
/** Distance (m) à la bande roulante du raccourci (négative dedans). */
const toCut = (x: number, z: number): number => Math.max(Math.abs(z - cor.path[0].z) - cor.halfWidth, cor.path[0].x - x, x - cor.path[cor.path.length - 1].x);
const meshes = (root: THREE.Object3D, test: (name: string) => boolean): THREE.InstancedMesh[] => {
  const out: THREE.InstancedMesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && test(o.name)) out.push(o as THREE.InstancedMesh);
  });
  return out;
};

describe('Berlin, nuit de 1989', { timeout: 120_000 }, () => {
  it('nommée, au menu, musique du circuit normal, de nuit avec phares', () => {
    expect(track.variant).toBe('nuit89');
    expect(track.name).toBe('Berlin — Nuit de 1989');
    expect(trackVariants(getTrackEntry('berlin')!.meta)).toContain('nuit89');
    expect(VARIANT_LABELS.nuit89).toBe('Nuit de 1989');
    expect(themeForTrack('berlin:nuit89')).toBe(themeForTrack('berlin'));
    expect(track.environment?.headlights).toBe(true);
    expect(normal.environment?.headlights).toBeFalsy();
  });

  it('tracé, sol, grille, boîtes, tremplins, raccourci et obstacles inchangés', () => {
    expect(track.length).toBe(normal.length);
    for (const k of ['px', 'py', 'pz'] as const) expect(Array.from(track.spline[k])).toEqual(Array.from(normal.spline[k]));
    for (const k of ['gridSlots', 'itemBoxes', 'ramps', 'checkpoints', 'shortcuts', 'movingObstacles'] as const) expect(track[k], k).toEqual(normal[k]);
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    for (let s = 0; s < L; s += 7) for (const lat of [-14, -12, -7, 0, 4, 10, 12.5]) {
      track.spline.frameAt(s, p, t, r);
      const [x, z] = [p.x + r.x * lat, p.z + r.z * lat];
      expect({ ...track.sampleGround(x, z) }).toEqual({ ...normal.sampleGround(x, z) });
    }
  });

  it('circuit normal sans rien de 1989 ; la nuit, ni coupole de verre ni passants d’aujourd’hui', () => {
    expect(meshes(normal.root, (n) => n.includes('nuit89'))).toEqual([]);
    expect(normal.nuit89).toBeUndefined();
    expect(normal.root.getObjectByName('berlinReichstagGlass')).toBeTruthy();
    expect(track.root.getObjectByName('berlinReichstagGlass')).toBeUndefined();
    expect(meshes(track.root, (n) => n.startsWith('passants'))).toEqual([]);
    expect(info.wall).toBeGreaterThan(300);
  });

  it('chaque personne, gestes et marche compris, hors de portée des karts', () => {
    const bad: string[] = [];
    const check = (what: string, x: number, z: number): void => {
      if (near(x, z) - REACH < W + 0.1) bad.push(`${what} piste ${x.toFixed(1)},${z.toFixed(1)}`);
      if (toCut(x, z) - REACH < 0.1) bad.push(`${what} raccourci ${x.toFixed(1)},${z.toFixed(1)}`);
    };
    for (const p of info.crowd) {
      if (p.act === 'ring') for (let a = 0; a < 6.3; a += 0.3) check('ronde', p.x + Math.sin(a) * p.range, p.z + Math.cos(a) * p.range);
      else if (p.act === 'walk') for (const d of [-p.range, 0, p.range]) check('marche', p.x + Math.sin(p.yaw) * d, p.z + Math.cos(p.yaw) * d);
      else check(p.act, p.x, p.z);
    }
    expect(bad.slice(0, 12)).toEqual([]);
    expect(info.people).toBeGreaterThan(1000);
  });

  it('voitures et pans du Mur hors de portée, à tout instant et pendant l’ouverture', () => {
    const bad = new Set<string>();
    const seen = new Set<string>();
    const v = new THREE.Vector3();
    const m = new THREE.Matrix4();
    for (const [time, lead] of [[0, 0], [2.7, 0.5], [5.1, 1.99], [7.9, 2.01], [11.3, 2.3], [16, 2.9], [23.4, 2.6]] as const) {
      track.updateShow!(time, lead, 3);
      track.root.updateMatrixWorld(true);
      for (const mesh of meshes(track.root, (n) => n.startsWith(`${N}voitures`) || n.startsWith(`${N}pan`))) {
        const pos = mesh.geometry.getAttribute('position');
        for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
          m.copy(mesh.matrixWorld);
          if (mesh.isInstancedMesh) {
            mesh.getMatrixAt(i, m);
            m.premultiply(mesh.matrixWorld);
          }
          for (let k = 0; k < pos.count; k++) {
            v.fromBufferAttribute(pos, k).applyMatrix4(m);
            const c = `${v.x.toFixed(1)},${v.z.toFixed(1)}`;
            if (seen.has(c)) continue;
            seen.add(c);
            if (near(v.x, v.z) < W + 0.1 || toCut(v.x, v.z) < 0.1) bad.add(`${mesh.name} ${c}`);
          }
        }
      }
    }
    expect([...bad].slice(0, 10)).toEqual([]);
  });

  it('décor fixe : rien de nouveau entre les murs, sauf très haut', () => {
    const inside = (root: THREE.Object3D): Map<string, string> => {
      const out = new Map<string, string>();
      const v = new THREE.Vector3();
      const cache = new Map<string, boolean>();
      root.updateMatrixWorld(true);
      for (const mesh of meshes(root, (n) => /^(structures|berlinTown|berlin:nuit89:monuments)/.test(n) && !n.includes(':suite'))) {
        const pos = mesh.geometry.getAttribute('position');
        for (let k = 0; k < pos.count; k++) {
          v.fromBufferAttribute(pos, k).applyMatrix4(mesh.matrixWorld);
          if (v.y > OVER_ROAD) continue;
          const c = `${v.x.toFixed(1)},${v.z.toFixed(1)}`;
          let hit = cache.get(c);
          if (hit === undefined) cache.set(c, (hit = near(v.x, v.z) < W - 0.3 || toCut(v.x, v.z) < -0.3));
          if (hit) out.set(`${v.x.toFixed(1)},${v.y.toFixed(1)},${v.z.toFixed(1)}`, mesh.name);
        }
      }
      return out;
    };
    const a = inside(normal.root);
    const close = (k: string): boolean => {
      const [x, y, z] = k.split(',').map(Number);
      for (const dx of [-0.1, 0, 0.1]) for (const dy of [-0.1, 0, 0.1]) for (const dz of [-0.1, 0, 0.1]) if (a.has(`${(x + dx).toFixed(1)},${(y + dy).toFixed(1)},${(z + dz).toFixed(1)}`)) return true;
      return false;
    };
    const fresh = [...inside(track.root)].filter(([k]) => !close(k)).map(([k, n]) => `${n} ${k}`);
    expect(fresh.slice(0, 12)).toEqual([]);
  });

  it('dernier tour : le Mur s’ouvre, feu d’artifice et confettis, pas avant ; même image pour un même instant', () => {
    const wave = track.root.getObjectByName(`${N}vague`)!;
    const state = (): number[] => [...info.cars.flatMap((c) => Array.from(c.mesh.instanceMatrix.array)), ...info.pans.flatMap((p) => p.mesh.position.toArray()), ...info.open, info.clock.uFin.value];
    track.updateShow!(30, 1.5, 3);
    expect(info.open.every((o) => o === 0)).toBe(true);
    expect(wave.visible || info.confetti.mesh.visible).toBe(false);
    track.updateShow!(90, 2.95, 3);
    expect(info.open.every((o) => o === 1)).toBe(true);
    expect(wave.visible && info.confetti.mesh.visible).toBe(true);
    expect(info.clock.uFin.value).toBe(1);
    const at90 = state();
    track.updateShow!(12, 0.4, 3);
    expect(state()).not.toEqual(at90);
    track.updateShow!(90, 2.95, 3);
    expect(state()).toEqual(at90);
    // doucement : 5 % d'ouverture au plus par millième de tour, sans retour en arrière
    let last = 0;
    for (let u = 1.9; u < 3; u += 0.001) {
      const o = openAt(u, 3, info.pans[0].at);
      expect(o).toBeGreaterThanOrEqual(last);
      expect(o - last).toBeLessThan(0.05);
      last = o;
    }
  });

  it('miroir : le spectacle suit ; foule réduite en qualité basse', () => {
    const mir = mirrorTrack(create({ variant: 'nuit89' }));
    mir.updateShow!(90, 2.95, 3);
    expect(mir.root.getObjectByName(`${N}confettis`)!.visible).toBe(true);
    const camera = new THREE.PerspectiveCamera();
    let high = 0;
    let low = 0;
    for (const mesh of meshes(track.root, (n) => n.startsWith(`${N}foule`))) {
      const n = mesh.count;
      const { center } = mesh.boundingSphere!;
      camera.position.set(center.x, 2, center.z);
      camera.updateMatrixWorld();
      const draw = (enabled: boolean): number => {
        mesh.onBeforeRender({ shadowMap: { enabled } } as THREE.WebGLRenderer, new THREE.Scene(), camera, mesh.geometry, mesh.material as THREE.Material, null as never);
        return mesh.count;
      };
      high += draw(true);
      low += draw(false);
      mesh.count = n;
    }
    expect(high).toBe(info.people);
    console.info(`[nuit89] ${high} personnes, ${low} en qualité basse, Mur ${Math.round(info.wall)} m`);
    expect(low).toBeLessThan(high * 0.65);
  });
});
