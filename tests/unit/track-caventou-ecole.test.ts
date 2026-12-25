/**
 * Caventou, sortie d'école : RÈGLE DE SÉCURITÉ d'abord (chaque personnage, animé compris, à 1 m au moins au-delà du mur
 * de piste et du raccourci, derrière une barrière, hors de portée d'un kart lancé n'importe comment), puis tracé
 * inchangé, décor réglé sur l'horloge de course, dernier tour, budget.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, type CaventouTrack } from '../../src/track/cities/caventou';
import { duckAt, DUCKS, HOP_CYCLE, moverAt, MOVERS, SLIDE_CYCLE, type Step } from '../../src/track/props/caventou/ecoleChars';
import { GIANT, giantAt, type Flight } from '../../src/track/props/caventou/ecoleFx';
import { KEEP_OUT, OVER_ROAD } from '../../src/track/props/caventou/ecole';
import { LANE, ROAD_HALF_WIDTH, WALL_HALF_WIDTH as W } from '../../src/track/props/caventou/layout';
import { Kart } from '../../src/physics/Kart';
import { FIXED_DT } from '../../src/physics/tuning';
import { mulberry32 } from '../../src/track/TrackBuilder';
import { fluidRule } from '../../src/render/FluidDecor';

const track = createTrack({ variant: 'ecole' }) as CaventouTrack;
const normal = createTrack() as CaventouTrack;
const info = track.ecole!;
const sp = track.spline;
const lane = track.shortcuts![0].path;

/** Un bras tendu ou un cartable dépassent d'au plus 0,7 m du centre d'un adulte ; un caneton, de 0,42 m. */
const REACH = 0.7;
const DUCK_REACH = 0.42;

/** Distance horizontale à l'axe de la piste, et point le plus proche (tous les échantillons, sans mémoire de position). */
const axis = (x: number, z: number): { gap: number; x: number; z: number } => {
  let k = 0;
  let d = Infinity;
  for (let i = 0; i < sp.n; i++) {
    const e = (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2;
    if (e < d) [d, k] = [e, i];
  }
  return { gap: Math.sqrt(d), x: sp.px[k], z: sp.pz[k] };
};
const toLane = (x: number, z: number): number => {
  let d = Infinity;
  const q = new THREE.Vector3(x, 0, z);
  const c = new THREE.Vector3();
  const seg = new THREE.Line3();
  for (let i = 0; i + 1 < lane.length; i++) d = Math.min(d, seg.set(lane[i], lane[i + 1]).closestPointToPoint(q, true, c).setY(0).distanceTo(q));
  return d;
};
/** Marge entre le corps et la zone où roulent les karts (piste et raccourci). */
const margin = (x: number, z: number, reach: number): number => Math.min(axis(x, z).gap - W, toLane(x, z) - LANE.half) - reach;
const cross = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number): boolean => {
  const side = (px: number, pz: number, qx: number, qz: number, rx: number, rz: number): number => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  return side(ax, az, bx, bz, cx, cz) * side(ax, az, bx, bz, dx, dz) <= 0 && side(cx, cz, dx, dz, ax, az) * side(cx, cz, dx, dz, bx, bz) <= 0;
};
/** Une barrière coupe-t-elle le plus court chemin entre la piste et ce point ? */
const fenced = (x: number, z: number): boolean => {
  const a = axis(x, z);
  return info.fences.some(([p, q]) => cross(x, z, a.x, a.z, p[0], p[1], q[0], q[1]));
};
const m4 = new THREE.Matrix4();
const placesOf = (mesh: THREE.InstancedMesh): THREE.Vector3[] => Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, m4), new THREE.Vector3().setFromMatrixPosition(m4)));
const named = (t: CaventouTrack, re: RegExp): THREE.InstancedMesh[] => {
  const out: THREE.InstancedMesh[] = [];
  t.root.traverse((o) => void (re.test(o.name) && (o as THREE.InstancedMesh).isInstancedMesh && out.push(o as THREE.InstancedMesh)));
  return out;
};

describe('Caventou, sortie d’école — sécurité', { timeout: 120_000 }, () => {
  it('chaque personnage immobile est à plus de 1 m du mur de piste et du raccourci, derrière une barrière', () => {
    expect(KEEP_OUT).toBeGreaterThanOrEqual(1);
    expect(info.refused).toBe(0);
    let n = 0;
    let least = Infinity;
    for (const mesh of named(track, /^caventou:ecole:foule/))
      for (const p of placesOf(mesh)) {
        n++;
        const k = margin(p.x, p.z, REACH);
        least = Math.min(least, k);
        expect(k, `${mesh.name} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).toBeGreaterThanOrEqual(1);
        expect(fenced(p.x, p.z), `barrière devant ${mesh.name} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).toBe(true);
      }
    expect(n).toBe(info.figures);
    expect(n).toBeGreaterThan(150);
    console.info(`[ecole] ${n} personnages, marge la plus faible ${least.toFixed(2)} m`);
  });

  it('les adultes du circuit normal gardent aussi 1 m derrière les barrières des rues fermées', () => {
    for (const mesh of named(track, /^passants/)) for (const p of placesOf(mesh)) expect(margin(p.x, p.z, 0.3), `(${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).toBeGreaterThanOrEqual(1);
  });

  it('toboggan, marelle, chat perché, escalade : 1 m de marge et une barrière sur toute la course, sans saut', () => {
    const mesh = info.movers.mesh;
    expect(mesh.count).toBe(MOVERS);
    const last: (THREE.Vector3 | null)[] = Array.from({ length: MOVERS }, () => null);
    let least = Infinity;
    for (let time = 0; time < 125; time += 0.05) {
      track.updateShow!(time, 0.5, 3);
      placesOf(mesh).forEach((p, i) => {
        const k = margin(p.x, p.z, REACH);
        least = Math.min(least, k);
        if (k < 1 || p.y < -0.6 || p.y > 5) expect.fail(`enfant ${i} à t = ${time.toFixed(2)} : marge ${k.toFixed(2)}, hauteur ${p.y.toFixed(2)}`);
        if (Math.round(time * 20) % 10 === 0) expect(fenced(p.x, p.z), `enfant ${i}, t = ${time.toFixed(2)}`).toBe(true);
        const prev = last[i];
        if (prev) expect(prev.distanceTo(p), `enfant ${i}, t = ${time.toFixed(2)}`).toBeLessThan(0.42);
        last[i] = p;
      });
    }
    console.info(`[ecole] enfants qui jouent : marge la plus faible ${least.toFixed(2)} m`);
  });

  it('canetons : en rang par deux sur le trottoir, sur toute la boucle', () => {
    let least = Infinity;
    for (let time = 0; time < 60; time += 0.1) {
      track.updateShow!(time, 0.5, 3);
      const all = placesOf(info.ducklings.mesh);
      expect(all).toHaveLength(DUCKS);
      all.forEach((p, i) => {
        least = Math.min(least, margin(p.x, p.z, DUCK_REACH));
        if (time % 1 < 0.1) expect(fenced(p.x, p.z), `caneton ${i}`).toBe(true);
        if (i % 2) expect(p.distanceTo(all[i - 1])).toBeLessThan(0.6); // le rang tient
        for (let j = 0; j < i; j++) expect(Math.hypot(p.x - all[j].x, p.z - all[j].z)).toBeGreaterThan(0.3);
      });
    }
    expect(least).toBeGreaterThanOrEqual(1);
  });

  it('un kart lancé n’importe comment, tremplin et raccourci compris, n’approche jamais un personnage à moins de 1 m', () => {
    const crowd = named(track, /^caventou:ecole:foule|^passants/).flatMap(placesOf);
    const rand = mulberry32(7);
    const step: Step = { x: 0, y: 0, z: 0, yaw: 0, pose: 0 };
    let least = Infinity;
    for (let run = 0; run < 36; run++) {
      const kart = new Kart(track, { difficulty: 'elysee' });
      const at = track.centerline.getPointAt(run / 36);
      const { tangent } = track.project(at);
      kart.reset(at.clone(), Math.atan2(tangent.x, tangent.z) + (rand() - 0.5) * 2.4);
      let steer = 0;
      for (let i = 0; i < 9 * 120; i++) {
        if (i % 50 === 0) steer = Math.max(-1, Math.min(1, (rand() - 0.5) * 3));
        kart.step(FIXED_DT, { steer, throttle: 1, brake: 0, drift: i % 400 > 250, trick: i % 90 === 0, useItem: false });
        if (i % 6) continue;
        const { x, z } = kart.position;
        for (const p of crowd) least = Math.min(least, Math.hypot(p.x - x, p.z - z));
        for (let k = 0; k < MOVERS; k++) {
          moverAt(k, i * FIXED_DT, step);
          least = Math.min(least, Math.hypot(step.x - x, step.z - z));
        }
        for (let k = 0; k < DUCKS; k++) {
          duckAt(info.ducks, k, i * FIXED_DT, step);
          least = Math.min(least, Math.hypot(step.x - x, step.z - z));
        }
      }
    }
    console.info(`[ecole] kart fou : personnage le plus proche à ${least.toFixed(2)} m du centre du kart`);
    expect(least - REACH).toBeGreaterThan(1);
  });
});

describe('Caventou, sortie d’école — circuit', { timeout: 120_000 }, () => {
  it('variante déclarée ; tracé, grille, boîtes, tremplin, sol et raccourci identiques ; le circuit normal ne change pas', () => {
    expect(track.variant).toBe('ecole');
    expect(track.name).toContain('Caventou');
    expect(normal.variant).not.toBe('ecole');
    expect(normal.ecole).toBeUndefined();
    expect(normal.ecole).toBeUndefined();
    normal.updateShow!(50, 0.5, 3); // le train seulement
    normal.root.traverse((o) => expect(o.name).not.toContain('ecole'));
    expect(track.length).toBe(normal.length);
    for (const key of ['ramps', 'itemBoxes', 'gridSlots', 'checkpoints', 'shortcuts', 'spawn', 'roadHalfWidth', 'wallHalfWidth'] as const) expect(JSON.stringify(track[key]), key).toBe(JSON.stringify(normal[key]));
    expect(track.movingObstacles ?? []).toEqual(normal.movingObstacles ?? []);
    expect(track.setRoadHazards).toBeUndefined();
    for (let s = 0; s < 1; s += 0.004) for (const lat of [-6, 0, 6]) {
      const p = track.centerline.getPointAt(s);
      const t = track.centerline.getTangentAt(s);
      const [x, z] = [p.x - t.z * lat, p.z + t.x * lat];
      const [a, b] = [track.sampleGround(x, z), normal.sampleGround(x, z)];
      expect([a?.height, a?.surface, a?.grip, a?.speedMult]).toEqual([b?.height, b?.surface, b?.grip, b?.speedMult]);
    }
  });

  it('rien au-dessus de la chaussée sous 6,7 m ; la craie est à plat', () => {
    const v = new THREE.Vector3();
    for (const name of ['caventou:ecole:fanions', 'caventou:ecole:dessins', 'caventou:masonry']) {
      const base = name === 'caventou:masonry';
      track.root.traverse((o) => {
        if (o.name !== name) return;
        const pos = (o as THREE.Mesh).geometry.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos as THREE.BufferAttribute, i);
          if (v.y < 0.07 || v.y > (base ? 5 : 6.7)) continue;
          if (axis(v.x, v.z).gap < ROAD_HALF_WIDTH + 0.1 || toLane(v.x, v.z) < LANE.half - 0.1) expect.fail(`${name} (${v.x.toFixed(1)}, ${v.y.toFixed(1)}, ${v.z.toFixed(1)})`);
        }
      });
    }
    for (const g of info.garlands) expect(g.low).toBeGreaterThanOrEqual(OVER_ROAD - 0.01);
    expect(info.garlands.length).toBeGreaterThanOrEqual(20);
    expect(info.drawings.length).toBeGreaterThanOrEqual(25);
  });

  it('l’horloge de l’école marque 16 h 30', () => {
    const [hour, minute] = info.clock.map((a) => (a / (2 * Math.PI)) * 12);
    expect(hour).toBeCloseTo(4.5);
    expect(minute).toBeCloseTo(6);
  });

  it('avion géant : au-dessus de la rue d’Arsonval, plus haut que les fanions, sans saut', () => {
    const o: Flight = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0 };
    let prev: THREE.Vector3 | null = null;
    for (let time = 0; time < 40; time += 0.05) {
      giantAt(time, o);
      const p = new THREE.Vector3(o.x, o.y, o.z);
      expect(o.y - 1.6).toBeGreaterThan(8.75);
      if (prev) {
        const d = p.clone().sub(prev);
        expect(d.length()).toBeLessThan(GIANT.speed * 0.05 * 1.3);
        // il vole le nez devant
        expect(d.x * Math.sin(o.yaw) + d.z * Math.cos(o.yaw)).toBeGreaterThan(0.95 * Math.hypot(d.x, d.z));
      }
      prev = p;
    }
  });

  it('tout suit l’horloge de course : même temps, même image ; figé en pause ; lâcher au dernier tour seulement', () => {
    const other = createTrack({ variant: 'ecole' }) as CaventouTrack;
    const state = (t: CaventouTrack): number[] => [...t.ecole!.movers.mesh.instanceMatrix.array, ...t.ecole!.ducklings.mesh.instanceMatrix.array, ...t.ecole!.kites.mesh.instanceMatrix.array, ...t.ecole!.giant.mesh.position.toArray()];
    other.updateShow!(12, 0, 3);
    other.updateShow!(83.4, 1.2, 3);
    track.updateShow!(83.4, 1.2, 3);
    const seen = state(track);
    expect(state(other)).toEqual(seen);
    track.update!(1 / 60, 500); // l'horloge du décor avance, pas celle de la course
    track.updateShow!(83.4, 1.2, 3);
    expect(state(track)).toEqual(seen);
    track.updateShow!(83.4 + SLIDE_CYCLE + HOP_CYCLE / 3, 1.3, 3);
    expect(state(track)).not.toEqual(seen);

    const drawn = (name: string, high: boolean): number => {
      const mesh = track.root.getObjectByName(name) as THREE.InstancedMesh;
      mesh.onBeforeRender({ shadowMap: { enabled: high } } as never, null as never, new THREE.PerspectiveCamera(), mesh.geometry, mesh.material as THREE.Material, null as never);
      return mesh.count;
    };
    for (const name of ['caventou:ecole:avions', 'caventou:ecole:confettis']) {
      track.updateShow!(90, 1.9, 3);
      expect(drawn(name, true), name).toBe(0);
      track.updateShow!(120, 2.5, 3);
      const all = drawn(name, true);
      expect(all, name).toBeGreaterThan(40);
      expect(drawn(name, false), name).toBeLessThan(all * 0.6);
    }
  });

  it('foule réduite en qualité basse, retirée en mode Fluide ; budget', () => {
    const camera = new THREE.PerspectiveCamera();
    for (const mesh of named(track, /^caventou:ecole:foule/)) {
      const c = mesh.boundingSphere!.center;
      camera.position.set(c.x, 3, c.z);
      camera.updateMatrixWorld();
      const n = (high: boolean): number => (mesh.onBeforeRender({ shadowMap: { enabled: high } } as never, null as never, camera, mesh.geometry, mesh.material as THREE.Material, null as never), mesh.count);
      const all = n(true);
      expect(n(false)).toBeLessThanOrEqual(Math.ceil(all * 0.4));
      expect(fluidRule(mesh.name)).toBe('everywhere');
      n(true);
    }
    let meshes = 0;
    let bytes = 0;
    const seen = new Set<ArrayBufferLike>();
    track.root.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isMesh) return;
      meshes++;
      for (const a of [...Object.values(mesh.geometry.attributes), mesh.geometry.index, mesh.instanceMatrix]) {
        if (!a) continue;
        const { buffer } = ('data' in a ? (a as THREE.InterleavedBufferAttribute).data.array : (a as THREE.BufferAttribute).array) as Float32Array;
        if (seen.has(buffer)) continue;
        seen.add(buffer);
        bytes += buffer.byteLength;
      }
    });
    console.info(`[ecole] ${meshes} maillages, ${(bytes / 1e6).toFixed(1)} Mo de géométrie`);
    expect(meshes).toBeLessThan(90);
    expect(bytes / 1e6).toBeLessThan(13.5);
  });
});
