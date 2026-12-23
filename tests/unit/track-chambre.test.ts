/**
 * La Chambre : contrat TrackData, tremplins (vol détaillé dans track-chambre-glide.test.ts), saut du matelas et du livre
 * ouvert, surfaces, piliers, décor (hors de la chaussée, budget, réveil), passage secret (gain 1–1,8 s), miroir, bots.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  CHAMBRE_LAUNCH_UP_BOOK,
  CHAMBRE_LAUNCH_UP_FOLD,
  CHAMBRE_LAUNCH_UP_GLIDE,
  CHAMBRE_LAUNCH_UP_MATTRESS,
  CHAMBRE_PILLOW_GRIP,
  CHAMBRE_PILLOW_SPEED,
  CHAMBRE_ROAD_HALF_WIDTH as R,
  CHAMBRE_WALL_HALF_WIDTH as W,
  createTrack,
  meta,
} from '../../src/track/cities/chambre';
import { BED, BED_Y, BOOK_RAMP, DESK, DESK_Y, DRAWER_UNDER_Y, FLY_Z, FOLD_RAMPS, MATTRESS_RAMP, NARROW, PILLARS, SHELF_Y } from '../../src/track/props/chambre/layout';
import { CUPS } from '../../src/grandprix/cups';
import { getTrackEntry } from '../../src/track/registry';
import { themeForTrack } from '../../src/audio/themes';
import type { Difficulty } from '../../src/core/types';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { centerPath, drivePath, extendPath, replayGates } from './helpers/shortcutDrive';

const track = createTrack();
const L = track.length;
const sAt = (x: number, z: number): number => track.spline.project(new THREE.Vector3(x, 0, z)).t * L;
const frame = (s: number): { p: THREE.Vector3; tan: THREE.Vector3; right: THREE.Vector3 } => {
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  track.spline.frameAt(s, p, tan, right);
  return { p, tan, right };
};

/** Suit la ligne centrale depuis 90 m avant une rampe, gaz à fond (boost 25 m avant) ; rend le premier appui après le saut. */
function jump(at: readonly [number, number], cc: Difficulty, boost: number): THREE.Vector3 {
  const k = new Kart(track, { difficulty: cc });
  const sr = sAt(at[0], at[1]);
  const { p, tan } = frame(sr - 90);
  k.reset(p, Math.atan2(tan.x, tan.z));
  k.velocity.copy(tan).multiplyScalar(28);
  let flew = false;
  let boosted = false;
  for (let i = 0; i < 12 * 120; i++) {
    const s = sAt(k.position.x, k.position.z);
    const q = frame(s + 9).p;
    const err = Math.atan2(q.x - k.position.x, q.z - k.position.z) - k.yaw;
    const steer = Math.max(-1, Math.min(1, -3 * Math.atan2(Math.sin(err), Math.cos(err))));
    k.step(T.FIXED_DT, { steer, throttle: 1, brake: 0, drift: false, trick: false, useItem: false });
    if (boost > 0 && !boosted && s > sr - 25) {
      k.applyBoost(3, boost);
      boosted = true;
    }
    if (k.airborne && s - sr > 3) flew = true;
    if (flew && !k.airborne) return k.position.clone();
  }
  throw new Error('jamais retombé');
}

describe('circuit La Chambre', () => {
  it('meta, registre, hors coupe, thème provisoire du banquet', () => {
    expect(meta).toMatchObject({ id: 'chambre', name: 'La Chambre' });
    expect(getTrackEntry('chambre')?.create).toBeTruthy();
    expect(CUPS.some((c) => (c.tracks as readonly string[]).includes('chambre'))).toBe(false);
    expect(themeForTrack('chambre')).toBe('banquet');
  });

  it('1,3 km, pente ≤ 12 %, rayon ≥ 22 m, portions écartées de ≥ 30 m', () => {
    expect(L).toBeGreaterThan(1300);
    expect(L).toBeLessThan(1370);
    const [g0, g1] = track.features.gap;
    const pts: THREE.Vector3[] = [];
    for (let s = 0; s < L; s += 2) {
      const a = frame(s);
      pts.push(a.p);
      if (s > g0 - 12 && s < g1 + 2) continue;
      const b = frame(s + 2);
      expect(Math.abs(b.p.y - a.p.y) / 2, `pente s=${s}`).toBeLessThanOrEqual(0.12);
      expect(a.tan.angleTo(frame(s + 8).tan) / 8, `courbure s=${s}`).toBeLessThan(1 / 22);
    }
    let min = Infinity;
    for (let i = 0; i < pts.length; i++)
      for (let j = i + 1; j < pts.length; j++) {
        if (Math.min(j - i, pts.length - (j - i)) * 2 < 110) continue;
        min = Math.min(min, Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z));
      }
    expect(min).toBeGreaterThanOrEqual(2 * (W + 4));
  });

  it('grille, boîtes, turbos, tremplins et portes conformes', () => {
    expect(track.gridSlots).toHaveLength(8);
    for (const g of track.gridSlots ?? []) expect(track.sampleGround(g.position.x, g.position.z)?.surface).toBe('road');
    expect(track.itemBoxes).toHaveLength(18);
    for (const b of track.itemBoxes ?? []) expect(Math.abs(track.project(b).lateral)).toBeLessThanOrEqual(R);
    expect(track.boostPads).toHaveLength(3);
    expect(track.ramps.map((r) => r.launchUp).sort((a, b) => a - b)).toEqual([CHAMBRE_LAUNCH_UP_FOLD, CHAMBRE_LAUNCH_UP_FOLD, CHAMBRE_LAUNCH_UP_BOOK, CHAMBRE_LAUNCH_UP_MATTRESS, CHAMBRE_LAUNCH_UP_GLIDE].sort((a, b) => a - b));
    const cps = track.checkpoints ?? [];
    expect(cps[0]).toBe(0);
    for (let i = 1; i < cps.length; i++) expect(cps[i]).toBeGreaterThan(cps[i - 1]);
    const sc = track.shortcuts![0];
    expect(cps.some((t) => t > sc.entryT && t < sc.exitT)).toBe(false);
  });

  it('hauteurs : bureau 12 m, vide sans sol, lit 8 m, étagère 1 m ; livres et oreiller freinent', () => {
    expect(track.sampleGround(-60, frame(sAt(-60, -116)).p.z)?.height).toBeCloseTo(DESK_Y, 0);
    for (let x = DESK.x1 + 0.5; x < BED.x0; x += 3) for (const z of [-140, FLY_Z, -90]) expect(track.sampleGround(x, z)).toBeNull();
    expect(track.sampleGround(60, FLY_Z)?.height).toBeCloseTo(BED_Y, 1);
    expect(track.sampleGround(-45, -60)?.height).toBeCloseTo(SHELF_Y, 1);
    expect(track.sampleGround(-45, -60)?.surface).toBe('road');
    expect(track.sampleGround(-45, -60 + NARROW.half + 1)?.surface).toBe('offroad');
    const p = track.sampleGround(130 + 35 * Math.SQRT1_2, -90 - 35 * Math.SQRT1_2);
    expect(p?.speedMult).toBe(CHAMBRE_PILLOW_SPEED);
    expect(p?.grip).toBe(CHAMBRE_PILLOW_GRIP);
  });

  it('saut du matelas : retombé avant le premier pli, même en Élysée avec un gros boost', () => {
    for (const [cc, b] of [['50cc', 0], ['100cc', 0], ['elysee', 0], ['elysee', 1.35]] as const) expect(jump(MATTRESS_RAMP, cc, b).z, `${cc} ${b}`).toBeLessThan(FOLD_RAMPS[0][1]);
  });

  it('saut du livre ouvert : retombé avant les serre-livres, même en Élysée avec un gros boost', () => {
    const ends = PILLARS.filter((p) => p.kind === 'bookend').map((p) => p.c[0] + p.r);
    for (const [cc, b] of [['50cc', 0], ['100cc', 0], ['elysee', 0], ['elysee', 1.35]] as const) expect(jump(BOOK_RAMP, cc, b).x, `${cc} ${b}`).toBeGreaterThan(Math.max(...ends));
  });

  it('chute lente dans le vide : la projection ramène sur le bureau, jamais au-dessus du vide', () => {
    const pr = track.project(new THREE.Vector3(15, 1, FLY_Z));
    expect(frame(pr.t * L).p.x).toBeLessThan(DESK.x1 - 10);
  });

  it('décor hors de la chaussée : rien entre 0,6 et 4 m au-dessus de la route, sauf les piliers', () => {
    const bad: string[] = [];
    const v = new THREE.Vector3();
    const near = new THREE.Vector3();
    track.root.updateMatrixWorld(true);
    const [g0, g1] = track.features.gap;
    for (const o of track.decor.children) {
      if (!(o instanceof THREE.Mesh) || o.name === 'chambreMobile') continue;
      const pos = o.geometry.getAttribute('position');
      const m = new THREE.Matrix4();
      const n = o instanceof THREE.InstancedMesh ? o.count : 1;
      for (let k = 0; k < n; k++) {
        if (o instanceof THREE.InstancedMesh) o.getMatrixAt(k, m);
        else m.identity();
        for (let i = 0; i < pos.count; i += 1) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m);
          if (v.y > 17) continue;
          const pr = track.spline.project(v);
          if (Math.abs(pr.lateral) > R + 0.2) continue;
          const s = pr.t * L;
          if (s > g0 && s < g1) continue;
          const h = v.y - track.spline.surfaceY(s, pr.lateral);
          if (h < 0.6 || h > 4) continue;
          if (PILLARS.some((p) => near.set(p.c[0], 0, p.c[1]).setY(v.y).distanceTo(v) < p.r + 1)) continue;
          bad.push(`${o.name} (${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)}) lat ${pr.lateral.toFixed(1)}`);
        }
      }
    }
    expect(bad.slice(0, 12)).toEqual([]);
  }, 30_000);

  it('passage secret dégagé : rien entre le sol et 4,5 m sur sa largeur ; sommier au-dessus', () => {
    expect(DRAWER_UNDER_Y).toBeGreaterThanOrEqual(5.5);
    const c = track.features.corridor;
    const v = new THREE.Vector3();
    const bad: string[] = [];
    for (const name of ['chambreToys', 'chambreRoom', 'chambrePanels']) {
      const pos = (track.decor.getObjectByName(name) as THREE.Mesh).geometry.getAttribute('position');
      const q = new THREE.Vector3();
      const axis = Array.from({ length: Math.floor(c.length) }, (_, i) => c.pointAt(i, 0, new THREE.Vector3()).clone());
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        if (v.y < 0.5 || v.y > 4.5 || v.x < 20 || v.x > 150 || v.z < -30 || v.z > 100) continue;
        for (const a of axis) if (q.set(a.x - v.x, 0, a.z - v.z).length() < c.halfWidth) { bad.push(`${name} ${v.toArray().map((n) => n.toFixed(1))}`); break; }
      }
    }
    expect(bad.slice(0, 8)).toEqual([]);
  });

  it('budget : ≤ 30 maillages, < 150 k triangles, menus détails dans un LOD (qualité basse)', () => {
    let calls = 0;
    let tri = 0;
    track.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry as THREE.BufferGeometry;
      calls++;
      tri += ((g.index ? g.index.count : g.getAttribute('position').count) / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
      const mat = o.material as THREE.Material & { vertexColors?: boolean };
      if (mat.vertexColors) expect(g.getAttribute('color'), o.name).toBeDefined();
    });
    expect(calls).toBeLessThanOrEqual(30);
    expect(tri).toBeLessThan(150_000);
    expect(track.decor.getObjectByName('chambreDetails')).toBeInstanceOf(THREE.LOD);
  });

  it('le réveil sonne à l’arrivée sur le lit, puis se tait', () => {
    const d = track.features.decor;
    for (let i = 0; i < 20 * 60; i++) track.update(1 / 60, i / 60);
    expect(d.ringing()).toBe(false);
    track.sampleGround(BED.x0 + 5, FLY_Z);
    track.update(1 / 60, 21);
    expect(d.ringing()).toBe(true);
    for (let i = 0; i < 5 * 60; i++) track.update(1 / 60, 21 + i / 60);
    expect(d.ringing()).toBe(false);
  });

  it('miroir : se construit, vide et passage retournés', () => {
    const m = getTrackEntry('chambre')!.create!({ variant: 'mirror' });
    expect(m.variant).toBe('mirror');
    expect(m.sampleGround(-15, FLY_Z)).toBeNull();
    const p = track.features.corridor.pointAt(60, 0, new THREE.Vector3());
    expect(m.sampleGround(-p.x, p.z)?.surface).toBe('dirt');
    expect(() => m.update?.(1 / 60, 3)).not.toThrow();
  });
});

describe('La Chambre — passage secret « Sous le lit »', () => {
  it('sans mur, portes franchies, gain 1–1,8 s', () => {
    const sc = track.shortcuts![0];
    expect(sc.name).toBe('Sous le lit');
    const sIn = sc.entryT * L;
    const sOut = sc.exitT * L;
    const s0 = sIn - 80;
    const s1 = sOut + 70;
    const ext = extendPath(sc.path, 4, 2);
    const cut = drivePath(track, [...centerPath(track.spline, s0, sIn - 30), ...ext.before, ...sc.path, ...ext.after, ...centerPath(track.spline, sOut + 30, s1)]);
    let main = Infinity;
    for (const lat of [-6, -3, 0, 3, 6]) {
      const r = drivePath(track, centerPath(track.spline, s0, s1, (s) => lat * Math.min(1, (s - s0) / 20, (s1 - s) / 20)));
      if (r.reached && r.respawns === 0) main = Math.min(main, r.time);
    }
    const gates = replayGates(track.checkpoints ?? [], cut.ts, T.CHECKPOINT_MAX_STEP_T);
    expect(cut.reached).toBe(true);
    expect(cut.respawns).toBe(0);
    expect(cut.wallHits).toBe(0);
    expect(gates.passed).toBe(gates.expected);
    expect(main - cut.time).toBeGreaterThanOrEqual(1);
    expect(main - cut.time).toBeLessThanOrEqual(1.8);
  }, 30_000);
});

describe('La Chambre — 8 bots, 3 tours', () => {
  it.each(['50cc', '100cc', '150cc', 'elysee'] as const)('%s : tous à l’arrivée, personne bloqué plus de 5 s', async (cc) => {
    const { RaceManager } = await import('../../src/core/RaceManager');
    const { createBotBrain } = await import('../../src/ai/BotDriver');
    const { createItemSystem } = await import('../../src/items/ItemSystem');
    const rm = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'philippe', difficulty: cc, bots: 7, laps: 3, demo: true, seed: 1 }, { createBotBrain, createItemSystem: (c) => createItemSystem(c, { seed: 1 }) });
    const still = new Array<number>(8).fill(0);
    let worst = 0;
    for (let i = 0; i < 300 * 120 && !rm.racers.every((r) => r.finished); i++) {
      rm.step(T.FIXED_DT, rm.player.input);
      track.update(T.FIXED_DT, i * T.FIXED_DT);
      rm.karts.forEach((k, j) => {
        still[j] = rm.raceTime > 3 && !rm.racers[j].finished && Math.abs(k.speed) < 2 ? still[j] + T.FIXED_DT : 0;
        worst = Math.max(worst, still[j]);
      });
    }
    expect(rm.racers.every((r) => r.finished)).toBe(true);
    expect(worst).toBeLessThan(5);
    if (cc === '100cc') {
      const lap = rm.racers.reduce((a, r) => a + r.finishTime, 0) / 24;
      expect(lap).toBeGreaterThan(40);
      expect(lap).toBeLessThan(55);
    }
  }, 120_000);
});
