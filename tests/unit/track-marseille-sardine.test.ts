/**
 * Marseille, « La sardine a bouché le port » : tracé inchangé, personnages, objets et éclaboussures hors de portée des
 * karts, pieds au sol, sardine visible de loin, œil qui suit le premier, décor réglé sur l'horloge de course, budget.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, type MarseilleTrack } from '../../src/track/cities/marseille';
import { KEEP_OUT, OVER_ROAD } from '../../src/track/props/marseille/sardine';
import { BODY_RADIUS, LOW_CROWD } from '../../src/track/props/marseille/sardineChars';
import { bodyAt, GRAVITY, JET, SPLASH, SARDINE } from '../../src/track/props/marseille/sardineFish';
import { Kart } from '../../src/physics/Kart';
import { FIXED_DT } from '../../src/physics/tuning';
import { mulberry32 } from '../../src/track/TrackBuilder';
import { fluidRule } from '../../src/render/FluidDecor';

const track = createTrack({ variant: 'sardine' });
const normal = createTrack();
const info = track.sardine!;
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
const named = (t: MarseilleTrack, re: RegExp): THREE.InstancedMesh[] => {
  const out: THREE.InstancedMesh[] = [];
  t.root.traverse((o) => void (re.test(o.name) && (o as THREE.Mesh).isMesh && out.push(o as THREE.InstancedMesh)));
  return out;
};
const MOVING = [info.fish.body, info.tug, info.crane, info.hook];
/** Sommets (monde) d'un objet mobile, un sur `every`. */
const eachVertex = (mesh: THREE.Mesh, every: number, fn: (v: THREE.Vector3) => void): void => {
  const p = mesh.geometry.getAttribute('position');
  const v = new THREE.Vector3();
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < p.count; i += every) fn(v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld));
};

describe('Marseille, la sardine — sécurité', { timeout: 120_000 }, () => {
  it('chaque personnage est à plus de 1 m du mur de piste et du raccourci, bras ouverts compris', () => {
    expect(KEEP_OUT).toBeGreaterThanOrEqual(1);
    expect(info.refused).toBe(0);
    expect(people.length).toBe(info.figures);
    expect(people.length).toBeGreaterThan(150);
    let least = Infinity;
    for (const p of people) {
      const k = Math.min(gap(p.x, p.z) - W, toLane(p.x, p.z) - 3.5) - BODY_RADIUS;
      least = Math.min(least, k);
      expect(k, `${p.pose} (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`).toBeGreaterThanOrEqual(1);
    }
    console.info(`[sardine] ${people.length} personnages, marge la plus faible ${least.toFixed(2)} m`);
  });

  it('un kart lancé n’importe comment, raccourci et tremplins compris, n’approche personne à moins de 1 m', () => {
    const rand = mulberry32(7);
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
        for (const p of people) least = Math.min(least, Math.hypot(p.x - kart.position.x, p.z - kart.position.z));
      }
    }
    console.info(`[sardine] kart fou : personnage le plus proche à ${least.toFixed(2)} m du centre du kart`);
    expect(least - BODY_RADIUS).toBeGreaterThan(1);
  });

  it('sardine, remorqueur, grue, hameçon et gouttes restent loin de la chaussée pendant toute la course', () => {
    let least = Infinity;
    for (let time = 0; time < 60; time += 1.3) {
      track.updateShow!(time, 1.9 + time / 400, 3);
      // battement de queue compris (déplacement au bout, dans le shader)
      const reach = Math.abs(info.fish.state.swing);
      for (const m of MOVING) eachVertex(m, 11, (v) => (least = Math.min(least, gap(v.x, v.z) - W - (m === info.fish.body ? reach : 0))));
    }
    // une goutte parcourt au plus sa vitesse horizontale fois son temps de vol
    const spread = Math.max(1.9 * ((2 * JET.speed) / GRAVITY), Math.hypot(SPLASH.out, SPLASH.along) * SPLASH.life);
    let wet = Infinity;
    for (const yaw of [0, SARDINE.free]) for (let u = JET.u; u < 0.75; u += 0.05) wet = Math.min(wet, gap(SARDINE.x - Math.sin(yaw) * u * SARDINE.length, SARDINE.z - Math.cos(yaw) * u * SARDINE.length) - W - bodyAt(u).w - spread);
    console.info(`[sardine] objets mobiles à ${least.toFixed(1)} m du mur au moins, gouttes à ${wet.toFixed(1)} m`);
    expect(least).toBeGreaterThan(8);
    expect(wet).toBeGreaterThan(8);
  });

  it('chacun a les pieds sur quelque chose : quai, ponton, bateau, banc', () => {
    const solid: THREE.Object3D[] = named(track, /^(terrain|structures)$/);
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const bad: string[] = [];
    for (const p of people) {
      const sit = p.pose === 'sit';
      const feet = sit ? p.y + 0.76 : p.y;
      ray.set(new THREE.Vector3(p.x, feet + 0.5, p.z), down);
      const y = ray.intersectObjects(solid, false)[0]?.point.y ?? -99;
      if (feet - y > 0.2) bad.push(`${p.pose} (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) : ${(feet - y).toFixed(2)} m`);
    }
    expect(bad).toEqual([]);
  });
});

describe('Marseille, la sardine — circuit', { timeout: 120_000 }, () => {
  it('variante déclarée ; tracé, grille, boîtes, tremplins, sol et raccourci identiques ; le circuit normal ne change pas', () => {
    expect(track.variant).toBe('sardine');
    expect(track.name).toContain('Marseille');
    expect(normal.variant).not.toBe('sardine');
    expect(normal.sardine).toBeUndefined();
    expect(normal.updateShow).toBeUndefined();
    normal.root.traverse((o) => expect(o.name).not.toContain('sardine'));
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

  it('rien de nouveau au-dessus de la chaussée sous 7,6 m', () => {
    expect(info.garlands.length).toBeGreaterThanOrEqual(4);
    for (const low of info.garlands) expect(low).toBeGreaterThanOrEqual(OVER_ROAD);
    const low = (t: MarseilleTrack): number => {
      let n = 0;
      for (const m of named(t, /^structures$/)) eachVertex(m, 1, (v) => {
        if (v.z < -100 || v.z > 45 || v.x < -165 || v.x > 12) return; // les quais, seuls décorés
        const at = t.features.decor.ville.locate(v.x, v.z);
        if (Math.abs(at.lat) < W - 0.6 && v.y - sp.surfaceY(at.s, at.lat) > 0.3 && v.y - sp.surfaceY(at.s, at.lat) < 7.3) n++;
      });
      return n;
    };
    expect(low(track)).toBe(low(normal));
  });

  it('elle bouche la passe, puis se dégage à moitié au dernier tour', () => {
    const tail = new THREE.Vector3();
    const at = (time: number, laps: number): THREE.Vector3 => {
      track.updateShow!(time, laps, 3);
      info.fish.group.updateMatrixWorld(true);
      return tail.set(0, 0, -SARDINE.length).applyMatrix4(info.fish.group.matrixWorld).clone();
    };
    const before = at(40, 1);
    expect(SARDINE.z).toBeGreaterThan(-9); // museau sur le quai sud
    expect(before.z).toBeLessThan(-61); // queue au-dessus du quai nord
    const after = at(120, 2.4);
    expect(after.x).toBeLessThan(before.x - 22); // la queue part vers la mer
    expect(Math.hypot(at(121, 2.41).x - after.x)).toBeLessThan(3);
  });

  it('visible de la caméra de course, de loin et de plusieurs endroits', () => {
    track.updateShow!(8, 0.1, 3);
    info.fish.group.updateMatrixWorld(true);
    const walls = named(track, /^(terrain|structures|marseille:town)$/);
    const ray = new THREE.Raycaster();
    const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const seen: { s: number; far: number }[] = [];
    const tail: number[] = []; // de plus loin encore : la queue dressée au-dessus des toits
    for (let s = 0; s < L; s += 10) {
      sp.frameAt(s, p, t, r);
      const eye = p.clone().addScaledVector(t, -5.5).setY(sp.surfaceY(s, 0) + 3);
      let n = 0;
      for (const u of [0.1, 0.2, 0.3, 0.42, 0.55, 0.7]) {
        const b = bodyAt(u);
        const q = new THREE.Vector3(b.w, b.y + b.h * 0.5, -u * SARDINE.length).applyMatrix4(info.fish.group.matrixWorld);
        const d = q.sub(eye);
        // demi-champ horizontal prudent : 42°
        if (d.x * t.x + d.z * t.z < Math.cos(0.73) * Math.hypot(d.x, d.z)) continue;
        ray.set(eye, d.clone().normalize());
        ray.far = d.length() - 3;
        if (!ray.intersectObjects(walls, false).length) n++;
      }
      const top = new THREE.Vector3(0, bodyAt(0.92).y + 6, -0.99 * SARDINE.length).applyMatrix4(info.fish.group.matrixWorld).sub(eye);
      ray.set(eye, top.clone().normalize());
      ray.far = top.length() - 3;
      if (top.x * t.x + top.z * t.z > Math.cos(0.8) * Math.hypot(top.x, top.z) && !ray.intersectObjects(walls, false).length) tail.push(s);
      if (n >= 3) seen.push({ s, far: Math.hypot(SARDINE.x - p.x, SARDINE.z - 25 - p.z) });
    }
    console.info(`[sardine] visible à s = ${seen.map((o) => `${o.s} (${o.far.toFixed(0)} m)`).join(', ')}`);
    console.info(`[sardine] queue visible à s = ${tail.join(', ')}`);
    expect(tail.some((s) => s > 440 && s < 520), 'belvédère de la montée').toBe(true);
    expect(tail.some((s) => s > 940 && s < 1060), 'vol plané des Auffes').toBe(true);
    expect(seen.length).toBeGreaterThanOrEqual(10); // 100 m de piste au moins
    expect(Math.max(...seen.map((o) => o.far))).toBeGreaterThan(120);
  });

  it('l’œil suit le premier de la course', () => {
    const m = new THREE.Matrix4();
    const look = (laps: number): THREE.Vector3 => {
      track.updateShow!(10, laps, 3);
      info.fish.eyes.getMatrixAt(0, m); // côté port
      return new THREE.Vector3(0, 0, 1).transformDirection(m).applyAxisAngle(new THREE.Vector3(0, 1, 0), info.fish.state.yaw);
    };
    const eye = new THREE.Vector3(SARDINE.x + 2.5, 6, SARDINE.z - 7);
    for (const s of [70, 110, 150, 190]) {
      const p = track.centerline.getPointAt(s / L);
      const dir = p.sub(eye).normalize();
      expect(look(s / L).dot(dir), `s = ${s}`).toBeGreaterThan(0.93);
    }
    expect(look(60 / L).angleTo(look(230 / L))).toBeGreaterThan(0.35);
  });

  it('tout suit l’horloge de course : même temps, même image ; figé en pause', () => {
    const other = createTrack({ variant: 'sardine' });
    const state = (t: MarseilleTrack): number[] => {
      const o = t.sardine!;
      return [...o.fish.eyes.instanceMatrix.array, ...Object.values(o.fish.state), ...o.tug.position.toArray(), o.tug.rotation.x, o.crane.rotation.x, ...o.hook.position.toArray(), ...o.water.uFish.value.toArray()];
    };
    other.updateShow!(12, 0, 3);
    other.updateShow!(83.4, 1.2, 3);
    track.updateShow!(83.4, 1.2, 3);
    const seen = state(track);
    expect(state(other)).toEqual(seen);
    track.update!(1 / 60, 500); // l'horloge du décor avance, pas celle de la course
    track.updateShow!(83.4, 1.2, 3);
    expect(state(track)).toEqual(seen);
    track.updateShow!(85.1, 1.25, 3);
    expect(state(track)).not.toEqual(seen);
  });

  it('foule et eau réduites en qualité basse, retirées en mode Fluide ; budget', () => {
    const camera = new THREE.PerspectiveCamera();
    for (const mesh of named(track, /^marseille:sardine:(foule|eau|poissons)/)) {
      const c = mesh.boundingSphere!.center;
      camera.position.set(c.x, 3, c.z);
      camera.updateMatrixWorld();
      const n = (high: boolean): number => (mesh.onBeforeRender({ shadowMap: { enabled: high } } as never, null as never, camera, mesh.geometry, mesh.material as THREE.Material, null as never), mesh.count);
      const all = n(true);
      expect(n(false), mesh.name).toBeLessThanOrEqual(Math.max(14, Math.ceil(all * (mesh.name.includes('foule') ? LOW_CROWD : 0.45))));
      expect(fluidRule(mesh.name), mesh.name).toBe('everywhere');
      n(true);
    }
    for (const n of ['corps', 'yeux']) expect(fluidRule(`marseille:sardine:${n}`)).toBe('keep'); // la vedette reste
    const meshes = named(track, /./).length;
    console.info(`[sardine] ${named(normal, /./).length} → ${meshes} maillages`);
    expect(meshes).toBeLessThan(60);
  });
});
