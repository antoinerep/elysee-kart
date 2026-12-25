/**
 * Bruxelles, « Tapis de fleurs » : tracé inchangé, personnages et objets hors de portée des karts, pieds au sol, rien de
 * bas au-dessus de la chaussée, tapis à plat sur la route, décor réglé sur l'horloge de course, budget.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, type BruxellesTrack } from '../../src/track/cities/bruxelles';
import { GAG_AT, GIANT_RADIUS, KEEP_OUT, OVER_ROAD } from '../../src/track/props/bruxelles/fleurs';
import { BEE_BODY, GAG, GRAVITY, LOW_WATER, POUR, TOOL_REACH } from '../../src/track/props/bruxelles/fleursFigures';
import { CARPET, ROAD_ALPHA } from '../../src/track/props/bruxelles/fleursMotif';
import { BODY_RADIUS, LOW_CROWD } from '../../src/track/props/marseille/sardineChars';
import { RAIN } from '../../src/track/props/venise/carnavalFx';
import { Kart } from '../../src/physics/Kart';
import { FIXED_DT } from '../../src/physics/tuning';
import { mulberry32 } from '../../src/track/TrackBuilder';
import { fluidRule } from '../../src/render/FluidDecor';

const track = createTrack({ variant: 'fleurs' });
const normal = createTrack();
const info = track.fleurs!;
const sp = track.spline;
const W = track.wallHalfWidth;
const L = track.length;
const people = [...info.lots.values()].flat();
track.root.updateMatrixWorld(true);

/** Distance horizontale à l'axe de la piste (tous les échantillons). */
const gap = (x: number, z: number): number => {
  let d = Infinity;
  for (let i = 0; i < sp.n; i++) d = Math.min(d, (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2);
  return Math.sqrt(d);
};
const lane = track.shortcuts![0].path;
const toLane = (x: number, z: number): number => {
  const q = new THREE.Vector3(x, 0, z);
  const c = new THREE.Vector3();
  let d = Infinity;
  for (let i = 0; i + 1 < lane.length; i++) d = Math.min(d, new THREE.Line3(lane[i], lane[i + 1]).closestPointToPoint(q, true, c).setY(0).distanceTo(q));
  return d;
};
const named = (t: BruxellesTrack, re: RegExp): THREE.InstancedMesh[] => {
  const out: THREE.InstancedMesh[] = [];
  t.root.traverse((o) => void (re.test(o.name) && (o as THREE.Mesh).isMesh && out.push(o as THREE.InstancedMesh)));
  return out;
};
/** Positions extrêmes et milieu du trajet de chacun. */
const places = people.flatMap((p) => (p.range ? [-1, -0.5, 0, 0.5, 1] : [0]).map((k) => ({ p, x: p.x + Math.sin(p.yaw) * p.range * k, z: p.z + Math.cos(p.yaw) * p.range * k })));
const reach = (p: (typeof people)[number]): number => Math.max(BODY_RADIUS, p.tool ? TOOL_REACH[p.tool] * p.scale : 0);

describe('Bruxelles, tapis de fleurs — sécurité', { timeout: 120_000 }, () => {
  it('chaque personnage reste à plus de 1 m du mur de piste et du raccourci, trajet, bras et outil compris', () => {
    expect(KEEP_OUT).toBeGreaterThanOrEqual(1);
    expect(info.refused).toBe(0);
    expect(people.length).toBe(info.figures);
    expect(people.length).toBeGreaterThan(150);
    let least = Infinity;
    for (const { p, x, z } of places) {
      const k = Math.min(gap(x, z) - W, toLane(x, z) - 3.5) - reach(p);
      least = Math.min(least, k);
      expect(k, `${p.pose} (${x.toFixed(1)}, ${z.toFixed(1)})`).toBeGreaterThanOrEqual(1);
    }
    console.info(`[fleurs] ${people.length} personnages, marge la plus faible ${least.toFixed(2)} m`);
  });

  it('géants, abeilles, arrosoirs, fleur du jardinier et gouttes ne passent jamais au-dessus de la chaussée', () => {
    for (const g of info.giants) expect(gap(g.x, g.z) - W - GIANT_RADIUS * g.scale).toBeGreaterThan(1);
    for (const b of info.bees) expect(gap(b.x, b.z) - W - b.r - BEE_BODY, `abeille (${b.x}, ${b.z})`).toBeGreaterThan(1);
    for (const c of info.cans) expect(gap(c.x, c.z) - W, 'arrosoir').toBeGreaterThan(5);
    for (const b of info.balloons) expect(gap(b.x, b.z) - W - b.r - 1.3, 'montgolfière').toBeGreaterThan(1);
    expect(gap(GAG_AT.x, GAG_AT.z) - W).toBeGreaterThan(2);
    for (const s of info.sprays) {
      const far = Math.hypot(s.vel.x, s.vel.z) + s.spread;
      expect(gap(s.from.x, s.from.z) - W - far * s.life, `jet (${s.from.x.toFixed(0)}, ${s.from.z.toFixed(0)})`).toBeGreaterThan(1);
    }
  });

  it('un kart lancé n’importe comment, raccourci et tremplins compris, n’approche personne à moins de 1 m', () => {
    const rand = mulberry32(7);
    let least = Infinity;
    for (let run = 0; run < 30; run++) {
      const kart = new Kart(track, { difficulty: 'elysee' });
      const at = track.centerline.getPointAt(run < 12 ? ((run / 12) * 0.08 + 0.95) % 1 : run / 30);
      const { tangent } = track.project(at);
      kart.reset(at.clone(), Math.atan2(tangent.x, tangent.z) + (rand() - 0.5) * 2.4);
      let steer = 0;
      for (let i = 0; i < 8 * 120; i++) {
        if (i % 50 === 0) steer = Math.max(-1, Math.min(1, (rand() - 0.5) * 3));
        kart.step(FIXED_DT, { steer, throttle: 1, brake: 0, drift: i % 400 > 250, trick: i % 90 === 0, useItem: false });
        if (i % 6) continue;
        for (const { p, x, z } of places) least = Math.min(least, Math.hypot(x - kart.position.x, z - kart.position.z) - reach(p));
      }
    }
    console.info(`[fleurs] kart fou : ${least.toFixed(2)} m au plus près`);
    expect(least).toBeGreaterThan(1);
  });

  it('chacun a les pieds sur quelque chose : sol, tapis, promenade, balcon', () => {
    const solid: THREE.Object3D[] = named(track, /^(terrain|structures|bxlTown|bruxelles:fleurs:tapis)$/);
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const bad: string[] = [];
    for (const { p, x, z } of places) {
      ray.set(new THREE.Vector3(x, p.y + 0.5, z), down);
      const y = ray.intersectObjects(solid, false)[0]?.point.y ?? -99;
      if (Math.abs(p.y - y) > 0.2) bad.push(`${p.pose} (${x.toFixed(1)}, ${z.toFixed(1)}) : ${(p.y - y).toFixed(2)} m`);
    }
    expect(bad).toEqual([]);
  });
});

describe('Bruxelles, tapis de fleurs — circuit', { timeout: 120_000 }, () => {
  it('variante déclarée ; tracé, grille, boîtes, tremplins, sol et raccourci identiques ; le circuit normal ne change pas', () => {
    expect(track.variant).toBe('fleurs');
    expect(track.name).toContain('Bruxelles');
    expect(normal.variant).not.toBe('fleurs');
    expect(normal.fleurs).toBeUndefined();
    expect(normal.updateShow).toBeUndefined();
    expect(normal.updateCrowd).toBeUndefined();
    normal.root.traverse((o) => expect(o.name).not.toContain('fleurs'));
    expect(track.length).toBe(normal.length);
    for (const key of ['ramps', 'itemBoxes', 'gridSlots', 'checkpoints', 'shortcuts', 'spawn', 'roadHalfWidth', 'wallHalfWidth'] as const) expect(JSON.stringify(track[key]), key).toBe(JSON.stringify(normal[key]));
    expect(track.movingObstacles ?? []).toEqual(normal.movingObstacles ?? []);
    for (let s = 0; s < 1; s += 0.004) for (const lat of [-6, 0, 6]) {
      const p = track.centerline.getPointAt(s);
      const t = track.centerline.getTangentAt(s);
      const [x, z] = [p.x - t.z * lat, p.z + t.x * lat];
      const [a, b] = [track.sampleGround(x, z), normal.sampleGround(x, z)];
      expect([a?.height, a?.surface, a?.grip, a?.speedMult]).toEqual([b?.height, b?.surface, b?.grip, b?.speedMult]);
    }
  });

  it('le tapis borde la chaussée des deux côtés et continue à plat dessus, translucide', () => {
    const p = info.carpet.geometry.getAttribute('position');
    const c = info.carpet.geometry.getAttribute('color');
    let [left, right] = [0, 0];
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      if (x < -CARPET.x0) left++;
      if (x > CARPET.x0) right++;
      if (Math.abs(x) > W) continue;
      const s = track.project(new THREE.Vector3(x, 0, z)).t * L;
      expect(y - sp.surfaceY(s, x)).toBeGreaterThan(0);
      expect(y - sp.surfaceY(s, x)).toBeLessThan(0.05);
      if (Math.abs(x) < 8) expect(c.getW(i)).toBeCloseTo(ROAD_ALPHA);
    }
    expect(left).toBeGreaterThan(0);
    expect(left).toBe(right);
  });

  it('rien de nouveau au-dessus de la chaussée sous 8 m', () => {
    expect(info.garlands.length).toBeGreaterThanOrEqual(8);
    for (const low of info.garlands) expect(low).toBeGreaterThanOrEqual(OVER_ROAD);
    const v = new THREE.Vector3();
    for (const m of named(track, /^(bruxelles:fleurs:(massifs|gag)|structures|bxlTown)$/)) {
      const p = m.geometry.getAttribute('position');
      m.updateWorldMatrix(true, false);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        if (track.features.decor.ville.dist(v.x, v.z) >= W - 0.5) continue;
        const at = track.project(v);
        const y = v.y - sp.baseY(at.t * L);
        if (y < 0.06 || (y < 2 && Math.abs(at.lateral) < 5)) continue; // dallage, tremplins
        expect(y, `${m.name} ${v.toArray().map(Math.round)}`).toBeGreaterThan(8);
      }
    }
  });

  it('tout suit l’horloge de course : même temps, même image ; figé en pause ; dernier tour déclaré', () => {
    const other = createTrack({ variant: 'fleurs' });
    const far = [new THREE.Vector3(270, 0, 0)];
    const at = (t: BruxellesTrack, time: number, laps: number): void => {
      t.updateCrowd!(time, far, 1);
      t.updateShow!(time, laps, 3);
    };
    const state = (t: BruxellesTrack): number[] => [...t.fleurs!.canMesh.instanceMatrix.array, t.fleurs!.tau.value, t.fleurs!.petals.release];
    at(other, 12, 0);
    at(other, 83.4, 1.2);
    at(track, 83.4, 1.2);
    const seen = state(track);
    expect(state(other)).toEqual(seen);
    track.update!(1 / 60, 500); // l'horloge du décor avance, pas celle de la course
    at(track, 83.4, 1.2);
    expect(state(track)).toEqual(seen);
    at(track, 85.1, 1.25);
    expect(state(track)).not.toEqual(seen);
    expect(info.petals.release).toBe(0);
    at(track, 150, 2.4);
    expect(info.petals.release).toBeGreaterThan(0.5);
    expect(RAIN.fullPieces * info.petals.release).toBeLessThan(1000);
    at(track, 1, 0);
    expect(info.petals.release).toBe(0);
  });

  it('le jardinier replante la même fleur à chaque passage', () => {
    const kart = [new THREE.Vector3(3, 0, GAG_AT.z)];
    const away = [new THREE.Vector3(3, 0, 40)];
    const step = (time: number, k: THREE.Vector3[]): number => {
      track.updateCrowd!(time, k, 1);
      track.updateShow!(time, 0.1, 3);
      return (info.gardener.geometry.getAttribute('iAnim') as THREE.BufferAttribute).getX(0);
    };
    expect(step(5, away)).toBe(7); // fier
    for (const t of [10, 40, 70]) {
      expect(step(t, kart)).toBe(1); // bras au ciel
      expect(info.tau.value).toBe(0);
      expect(step(t + GAG.pull + 0.1, kart)).toBe(5); // il replante, même si d'autres passent
      expect(step(t + GAG.bloom + 0.1, away)).toBe(7);
    }
    expect(step(1, away)).toBe(7); // nouvelle course
    expect(GRAVITY * POUR.cycle).toBeGreaterThan(0);
  });

  it('foule et eau réduites en qualité basse, retirées en mode Fluide ; budget', () => {
    const camera = new THREE.PerspectiveCamera();
    track.updateShow!(8, 0.1, 3);
    for (const mesh of named(track, /^bruxelles:fleurs:(foule|eau)/)) {
      const c = mesh.boundingSphere?.center ?? new THREE.Vector3();
      camera.position.set(c.x, 3, c.z);
      camera.updateMatrixWorld();
      const n = (high: boolean): number => (mesh.onBeforeRender({ shadowMap: { enabled: high } } as never, null as never, camera, mesh.geometry, mesh.material as THREE.Material, null as never), mesh.count);
      const all = n(true);
      if (!/marche|fanfare/.test(mesh.name)) expect(n(false), mesh.name).toBeLessThanOrEqual(Math.max(3, Math.ceil(all * (mesh.name.includes('foule') ? LOW_CROWD : LOW_WATER))));
      expect(fluidRule(mesh.name), mesh.name).toBe('everywhere');
      n(true);
    }
    const meshes = named(track, /./).length;
    console.info(`[fleurs] ${named(normal, /./).length} → ${meshes} maillages`);
    expect(meshes).toBeLessThan(75);
  });
});
