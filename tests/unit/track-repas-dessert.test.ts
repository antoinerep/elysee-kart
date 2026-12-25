/**
 * Repas présidentiel, « Le dessert » : tracé, éléments de jeu et obstacles du circuit normal, mêmes gabarits, chantilly bien placée,
 * personne à portée d'un kart, pièce montée penchée sans jamais tomber, décor réglé sur l'horloge de course, budget, bots à l'arrivée.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, type RepasTrack } from '../../src/track/cities/repas';
import { CONVIVES } from '../../src/track/props/repas/convives';
import { LEAN_MAX, leanAt } from '../../src/track/props/repas/dessertCake';
import { macaronTowerGeometry, sundaeGeometry, tartGeometry } from '../../src/track/props/repas/dessertDishes';
import { STREAMER, cartAt, miceAt } from '../../src/track/props/repas/dessert';
import { CAKE_SITE, CART, CREAM, WAITERS } from '../../src/track/props/repas/dessertSite';
import { STAINS, onTable } from '../../src/track/props/repas/layout';
import { fluteGeometry, plateGeometry, wineGlassGeometry } from '../../src/track/props/repas/tableware';
import { VARIANT_LABELS, getTrackEntry, trackVariants } from '../../src/track/registry';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { themeForTrack } from '../../src/audio/themes';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { mulberry32 } from '../../src/track/TrackBuilder';
import { fluidRule } from '../../src/render/FluidDecor';
import { fixedOpponents } from './helpers/roster';

const track = createTrack({ variant: 'dessert' });
const normal = createTrack();
const info = track.dessert!;
const sp = track.spline;
const L = track.length;
const W = track.wallHalfWidth;
const R = track.roadHalfWidth;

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
const meshes = (t: RepasTrack): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  t.root.traverse((o) => void ((o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh)));
  return out;
};
/** Sommets (monde) d'un maillage, instances comprises. */
const eachVertex = (mesh: THREE.Mesh, every: number, fn: (v: THREE.Vector3) => void): void => {
  const p = mesh.geometry.getAttribute('position');
  const inst = mesh as THREE.InstancedMesh;
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();
  mesh.updateWorldMatrix(true, false);
  for (let k = 0; k < (inst.isInstancedMesh ? inst.count : 1); k++) {
    if (inst.isInstancedMesh) inst.getMatrixAt(k, m);
    else m.identity();
    m.premultiply(mesh.matrixWorld);
    for (let i = 0; i < p.count; i += every) fn(v.fromBufferAttribute(p, i).applyMatrix4(m));
  }
};
const staff = (): THREE.Mesh[] => [...(info.chef.children as THREE.Mesh[]), ...info.waiters, info.cart, info.mice, info.loot];

describe('Le dessert — circuit', { timeout: 120_000 }, () => {
  it('variante déclarée, musique du circuit ; tracé, grille, boîtes, tremplins, pads, raccourci et obstacles identiques', () => {
    expect(track.variant).toBe('dessert');
    expect(track.name).toContain('Repas présidentiel');
    expect(trackVariants(getTrackEntry('repas')!.meta)).toContain('dessert');
    expect(VARIANT_LABELS.dessert).toBe('Le dessert');
    expect(themeForTrack('repas:dessert')).toBe(themeForTrack('repas'));
    expect(track.length).toBe(normal.length);
    for (const key of ['ramps', 'itemBoxes', 'gridSlots', 'checkpoints', 'shortcuts', 'spawn', 'boostPads', 'airRings', 'airCoins', 'roadHalfWidth', 'wallHalfWidth'] as const) expect(JSON.stringify(track[key as keyof RepasTrack]), key).toBe(JSON.stringify(normal[key as keyof RepasTrack]));
    expect(track.movingObstacles).toEqual(normal.movingObstacles);
  });

  it('le circuit normal ne change pas : ni dessert, ni horloge de course, taches de vin et de sauce en place', () => {
    expect(normal.dessert).toBeUndefined();
    expect(normal.updateShow).toBeUndefined();
    expect(normal.name).toBe('Repas présidentiel');
    for (const m of meshes(normal)) expect(m.name).not.toContain('dessert');
    for (const st of STAINS) expect(normal.sampleGround(...st.c)?.surface).toBe('water');
  });

  it('même sol partout, sauf la chantilly et les taches qu’elle remplace', () => {
    const inStain = (x: number, z: number): boolean => STAINS.some((s) => Math.hypot(x - s.c[0], z - s.c[1]) <= s.r);
    for (let s = 0; s < 1; s += 0.002) for (const lat of [-10, -6, -3, 0, 3, 6, 10]) {
      const [p, t] = [track.centerline.getPointAt(s), track.centerline.getTangentAt(s)];
      const [x, z] = [p.x - t.z * lat, p.z + t.x * lat];
      const [a, b] = [track.sampleGround(x, z), normal.sampleGround(x, z)];
      expect(a?.height).toBe(b?.height);
      if (!inStain(x, z) && !info.cream.contains(x, z)) expect([a?.surface, a?.grip, a?.speedMult]).toEqual([b?.surface, b?.grip, b?.speedMult]);
    }
  });

  it('plats remplacés aux mêmes places, dans les mêmes gabarits ; les anciens ne sont pas construits', () => {
    const names = meshes(track).map((m) => m.name);
    for (const n of ['repasWineGlasses', 'repasFlutes', 'repasPlates']) expect(names).not.toContain(n);
    const at = (t: RepasTrack, n: string): string[] => {
      const m = t.root.getObjectByName(n) as THREE.InstancedMesh;
      const v = new THREE.Matrix4();
      return Array.from({ length: m.count }, (_, i) => (m.getMatrixAt(i, v), [v.elements[12], v.elements[13], v.elements[14]].map((c) => c.toFixed(2)).join(',')));
    };
    let hidden = 0;
    for (const [old, now] of [['repasWineGlasses', 'repas:dessert:coupes'], ['repasFlutes', 'repas:dessert:macarons'], ['repasPlates', 'repas:dessert:tartes']]) {
      const [a, b] = [at(normal, old), at(track, now)];
      for (const q of b) expect(a).toContain(q);
      hidden += a.length - b.length;
    }
    expect(hidden).toBeLessThanOrEqual(8); // sous la pièce montée et sur la course des souris
    for (const [a, b] of [[wineGlassGeometry(), sundaeGeometry()], [fluteGeometry(), macaronTowerGeometry()], [plateGeometry(), tartGeometry()]]) {
      a.computeBoundingBox();
      b.computeBoundingBox();
      expect(b.boundingBox!.max.x).toBeLessThanOrEqual(a.boundingBox!.max.x + 0.05);
      expect(b.boundingBox!.max.z).toBeLessThanOrEqual(a.boundingBox!.max.z + 0.05);
    }
  });
});

describe('Le dessert — chantilly', { timeout: 120_000 }, () => {
  it('trois à cinq flaques, glissantes comme les taches, en ligne droite, loin de la grille, des boîtes, pads, pièces et verres', () => {
    expect(CREAM.length).toBeGreaterThanOrEqual(3);
    expect(CREAM.length).toBeLessThanOrEqual(5);
    for (const c of info.cream.centers) {
      const hit = track.sampleGround(c.x, c.z)!;
      expect([hit.surface, hit.grip, hit.speedMult]).toEqual(['water', T.DESSERT_CREAM_GRIP, T.DESSERT_CREAM_SPEED]);
      for (let u = -12; u < 12; u += 4) {
        const [a, b] = [track.centerline.getTangentAt((c.s + u) / L), track.centerline.getTangentAt((c.s + u + 4) / L)];
        expect(4 / Math.max(1e-6, a.angleTo(b)), `rayon à ${c.s + u}`).toBeGreaterThan(90);
      }
      const near = [...(track.itemBoxes ?? []), ...track.gridSlots!.map((g) => g.position), ...track.movingObstacles.map((o) => o.position)];
      for (const q of near) expect(Math.hypot(q.x - c.x, q.z - c.z)).toBeGreaterThan(T.DESSERT_CREAM_HALF_LENGTH + 4);
      for (const r of track.resolvedRamps) expect(c.s + T.DESSERT_CREAM_HALF_LENGTH < r.s0 || c.s > r.s0 + 60, `tremplin ${r.s0.toFixed(0)}`).toBe(true);
      for (let u = -6; u <= 6; u++) for (let lat = -R; lat <= R; lat += 0.5) {
        const [p, t] = [track.centerline.getPointAt((c.s + u) / L), track.centerline.getTangentAt((c.s + u) / L)];
        expect(track.sampleGround(p.x - t.z * lat, p.z + t.x * lat)?.surface).not.toBe('boost');
      }
    }
  });

  it('jamais à la réception d’un saut : un kart lancé à fond retombe avant la flaque suivante', () => {
    for (const r of track.resolvedRamps) {
      let far = 0;
      for (const lat of [-4, 0, 4]) {
        const kart = new Kart(track, { difficulty: 'elysee' });
        const s0 = r.s0 - 45;
        const [p, t] = [track.centerline.getPointAt(s0 / L), track.centerline.getTangentAt(s0 / L)];
        kart.reset(new THREE.Vector3(p.x - t.z * lat, p.y, p.z + t.x * lat), Math.atan2(t.x, t.z));
        let flew = false;
        for (let i = 0; i < 8 * 120; i++) {
          kart.step(T.FIXED_DT, { steer: 0, throttle: 1, brake: 0, drift: false, trick: i % 40 === 0, useItem: false });
          if (kart.airborne) flew = true;
          else if (flew) {
            far = Math.max(far, kart.trackT * L);
            break;
          }
        }
      }
      for (const c of CREAM) if (c.s > r.s0) expect(c.s - T.DESSERT_CREAM_HALF_LENGTH, `saut de ${r.s0.toFixed(0)} → ${far.toFixed(0)}`).toBeGreaterThan(far);
    }
  });

  it('il reste toujours au moins la moitié de la chaussée, d’un seul tenant', () => {
    for (const c of info.cream.centers) for (let u = -6; u <= 6; u += 0.5) {
      const [p, t] = [track.centerline.getPointAt((c.s + u) / L), track.centerline.getTangentAt((c.s + u) / L)];
      let best = 0;
      let run = 0;
      for (let lat = -R; lat <= R; lat += 0.1) {
        run = info.cream.contains(p.x - t.z * lat, p.z + t.x * lat) ? 0 : run + 0.1;
        best = Math.max(best, run);
      }
      expect(best).toBeGreaterThanOrEqual(R);
    }
  });

  it('retirée en Conjugaison, reflétée en miroir', () => {
    const [c] = info.cream.centers;
    track.setRoadHazards!(false);
    expect(info.cream.mesh.visible).toBe(false);
    expect(track.sampleGround(c.x, c.z)?.surface).toBe('road');
    track.setRoadHazards!(true);
    expect(track.sampleGround(c.x, c.z)?.surface).toBe('water');
    const m = mirrorTrack(createTrack({ variant: 'dessert' }));
    expect(m.sampleGround(-c.x, c.z)?.surface).toBe('water');
    expect(() => m.updateShow!(90, 2.4, 3)).not.toThrow();
  });
});

describe('Le dessert — personnages et pièce montée', { timeout: 120_000 }, () => {
  it('personne à portée d’un kart, à aucun moment : plus de 1 m derrière les murs et le raccourci', () => {
    let least = Infinity;
    for (let time = 0; time < 60; time += 1.7) {
      track.updateShow!(time, time > 40 ? 2.5 : 1, 3);
      for (const m of staff()) eachVertex(m, 23, (v) => {
        if (v.y > 9) return; // au-dessus de tout kart au sol ; le vol plané passe à plus de 100 m d'eux
        least = Math.min(least, gap(v.x, v.z) - W, toLane(v.x, v.z) - 3.2);
      });
    }
    console.info(`[dessert] personnage le plus proche : ${least.toFixed(2)} m derrière le mur`);
    expect(least).toBeGreaterThan(1);
    for (const [x, z] of WAITERS) expect(onTable(x, z, 20)).toBe(false);
  });

  it('un kart lancé n’importe comment, sauts et chutes compris, n’approche personne à moins de 2 m', () => {
    const rand = mulberry32(11);
    const pts: THREE.Vector3[] = [];
    for (const m of staff()) eachVertex(m, 61, (v) => void pts.push(v.clone()));
    let least = Infinity;
    for (let run = 0; run < 24; run++) {
      const kart = new Kart(track, { difficulty: 'elysee' });
      const at = track.centerline.getPointAt(run / 24);
      const { tangent } = track.project(at);
      kart.reset(at.clone(), Math.atan2(tangent.x, tangent.z) + (rand() - 0.5) * 2.4);
      let steer = 0;
      for (let i = 0; i < 8 * 120; i++) {
        if (i % 50 === 0) steer = Math.max(-1, Math.min(1, (rand() - 0.5) * 3));
        kart.step(T.FIXED_DT, { steer, throttle: 1, brake: 0, drift: i % 400 > 250, trick: i % 90 === 0, useItem: false });
        if (i % 12 === 0) for (const q of pts) least = Math.min(least, q.distanceToSquared(kart.position));
      }
    }
    expect(Math.sqrt(least)).toBeGreaterThan(2);
  });

  it('les huit convives du circuit normal, aucun de plus, mêmes traits, tous servis pareil', () => {
    const [a, b] = [normal.features.decor.convives, track.features.decor.convives];
    expect(b.names).toEqual(a.names);
    expect(CONVIVES).toHaveLength(8);
    const heads = b.mesh.skeleton.bones.filter((o) => o.name.endsWith('-head'));
    expect(heads).toHaveLength(8);
    /** Triangles de la tête : seule la moustache de crème s'ajoute, la même pour tous. */
    const count = (c: typeof a, name: string): number => {
      const k = c.mesh.skeleton.bones.findIndex((o) => o.name === name);
      const [si, ix] = [c.mesh.geometry.getAttribute('skinIndex'), c.mesh.geometry.index];
      let n = 0;
      for (let i = 0; i < (ix ? ix.count : si.count); i += 3) if (si.getX(ix ? ix.getX(i) : i) === k) n++;
      return n;
    };
    const added = heads.map((h) => count(b, h.name) - count(a, h.name));
    expect(added[0]).toBeGreaterThan(0);
    expect(new Set(added).size).toBe(1);
  });

  it('la pièce montée penche, oscille, ne tombe jamais, et penche au maximum au dernier tour', () => {
    const v = new THREE.Vector2();
    let [calmMax, finMin] = [0, Infinity];
    for (let time = 0; time < 400; time += 0.1) {
      calmMax = Math.max(calmMax, leanAt(time, 0, 1, v).length());
      expect(v.length()).toBeGreaterThan(1);
      finMin = Math.min(finMin, leanAt(time, 1, 1, v).length());
      expect(v.length()).toBeLessThanOrEqual(LEAN_MAX);
      expect(v.length() / CAKE_SITE.h).toBeLessThan(0.3); // moins de 17°
      const before = v.clone();
      expect(leanAt(time + 0.02, 1, 1, v).distanceTo(before)).toBeLessThan(0.08);
    }
    expect(finMin).toBeGreaterThan(calmMax);
  });

  it('visible sur près des trois quarts du tour, de face ou dans les miroirs des murs sud et ouest', () => {
    const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let [seen, n] = [0, 0];
    for (let s = 0; s < L; s += 10, n++) {
      sp.frameAt(s, p, t, r);
      const inView = (x: number, z: number): boolean => {
        const [dx, dz] = [x - p.x + t.x * 6, z - p.z + t.z * 6];
        return dx * t.x + dz * t.z > Math.cos(0.73) * Math.hypot(dx, dz);
      };
      if (inView(CAKE_SITE.x, CAKE_SITE.z) || inView(10, 425) || inView(-322, 160)) seen++;
    }
    console.info(`[dessert] pièce montée dans le champ sur ${Math.round((100 * seen) / n)} % du tour`);
    expect(seen / n).toBeGreaterThan(0.7);
  });

  it('chariot et souris avancent sans à-coup et reviennent', () => {
    const [a, b] = [{ x: 0, yaw: 0 }, { x: 0, yaw: 0 }];
    const [c, d] = [{ u: 0, dir: 1, pace: 0 }, { u: 0, dir: 1, pace: 0 }];
    for (let time = 0; time < 100; time += 0.02) {
      cartAt(time, a);
      cartAt(time + 0.02, b);
      expect(Math.abs(b.x - a.x)).toBeLessThan(0.5);
      expect(Math.abs(a.x)).toBeLessThanOrEqual(CART.half + 1e-6);
      expect(Math.abs(Math.sin((b.yaw - a.yaw) / 2))).toBeLessThan(0.03);
      miceAt(0, time, c);
      miceAt(0, time + 0.02, d);
      expect(Math.abs(d.u - c.u)).toBeLessThan(0.02);
    }
  });
});

describe('Le dessert — horloge, budget', { timeout: 120_000 }, () => {
  it('dernier tour : cotillons et serpentins, pas avant ; même image pour un même instant (pause, en ligne)', () => {
    const bones = (): number[] => track.features.decor.convives.mesh.skeleton.bones.filter((b) => !b.name.endsWith('-head')).flatMap((b) => [...b.quaternion.toArray(), ...b.position.toArray()]);
    const state = (): number[] => [...info.waiters.flatMap((w) => Array.from(w.instanceMatrix.array)), ...info.mice.instanceMatrix.array, ...info.loot.instanceMatrix.array, info.cart.position.x, info.cart.rotation.y, ...info.cake.lean.toArray(), ...info.chef.children.flatMap((c) => c.quaternion.toArray()), ...bones()];
    track.updateShow!(30, 1.5, 3);
    expect(info.confetti.mesh.visible).toBe(false);
    expect(info.streamers.visible).toBe(false);
    track.updateShow!(90, 2.4, 3);
    expect(info.confetti.mesh.visible).toBe(true);
    expect(info.streamers.visible).toBe(true);
    let low = Infinity;
    eachVertex(info.streamers, 1, (v) => (low = Math.min(low, v.y)));
    expect(low).toBeGreaterThan(90 - STREAMER - 8); // très haut au-dessus de la piste
    const at90 = state();
    track.update(1 / 60, 500); // l'horloge du décor avance, pas celle de la course
    track.updateShow!(90, 2.4, 3);
    expect(state()).toEqual(at90);
    track.updateShow!(12, 0.4, 3);
    expect(state()).not.toEqual(at90);
    track.updateShow!(90, 2.4, 3);
    expect(state()).toEqual(at90);
  });

  it('étincelles réduites en qualité basse ; mode Fluide ; budget', () => {
    const { sparks } = info.cake;
    const n = (high: boolean): number => (sparks.onBeforeRender({ shadowMap: { enabled: high } } as never, null as never, new THREE.Camera(), sparks.geometry, sparks.material as THREE.Material, null as never), sparks.count);
    const all = n(true);
    expect(n(false)).toBeLessThan(all * 0.5);
    n(true);
    for (const k of ['chantilly', 'piece-montee', 'coupes', 'chef:corps']) expect(fluidRule(`repas:dessert:${k}`), k).toBe('keep');
    const count = meshes(track).length;
    let tri = 0;
    for (const m of meshes(track)) tri += ((m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
    console.info(`[dessert] ${meshes(normal).length} → ${count} maillages, ${Math.round(tri / 1000)} k triangles`);
    for (const m of meshes(track)) if (m.name.includes('dessert')) console.info(`  ${m.name} ${((m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3).toFixed(0)}`);
    expect(count).toBeLessThan(45);
  });
});

describe('Le dessert — bots', () => {
  it.each(['50cc', '150cc', 'elysee'] as const)('%s : 12 karts à l’arrivée après 3 tours, personne bloqué plus de 5 s', async (cc) => {
    const { RaceManager } = await import('../../src/core/RaceManager');
    const { createBotBrain } = await import('../../src/ai/BotDriver');
    const { createItemSystem } = await import('../../src/items/ItemSystem');
    const rm = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'philippe', difficulty: cc, bots: 11, opponentIds: fixedOpponents('philippe', 0, 11), laps: 3, demo: true, seed: 1 }, { createBotBrain, createItemSystem: (c) => createItemSystem(c, { seed: 1 }) });
    const still = new Array<number>(rm.karts.length).fill(0);
    let worst = 0;
    let wet = 0;
    for (let i = 0; i < 330 * 120 && !rm.racers.every((r) => r.finished); i++) {
      rm.step(T.FIXED_DT, rm.player.input);
      rm.karts.forEach((k, j) => {
        still[j] = rm.raceTime > 3 && !rm.racers[j].finished && Math.abs(k.speed) < 2 ? still[j] + T.FIXED_DT : 0;
        worst = Math.max(worst, still[j]);
        if (!k.airborne && info.cream.contains(k.position.x, k.position.z)) wet++;
      });
    }
    const laps = rm.racers.map((r) => r.finishTime / 3).sort((a, b) => a - b);
    console.info(`[dessert] ${cc} : premier ${laps[0].toFixed(1)} s/tour, dernier ${laps[laps.length - 1].toFixed(1)} s/tour, arrêt max ${worst.toFixed(1)} s, ${(wet * T.FIXED_DT).toFixed(1)} s cumulées dans la chantilly`);
    expect(rm.racers.every((r) => r.finished)).toBe(true);
    expect(worst).toBeLessThan(5);
  }, 120_000);
});
