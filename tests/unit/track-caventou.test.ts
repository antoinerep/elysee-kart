/**
 * Caventou (Lille-Sud) : plan fidèle au quartier réel (longueur et cap des rues à ±10 %, façades reculées de la valeur
 * déclarée), grille face au square, chaussée dégagée, raccourci de l'allée, train, budget, miroir, bots à toutes les cylindrées.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, meta } from '../../src/track/cities/caventou';
import { FACADE, LANE, NODES, REAL_FACADES, REAL_STREETS, ROAD_HALF_WIDTH as R, WALL_HALF_WIDTH as W } from '../../src/track/props/caventou/layout';
import { LINE, RAIL_FENCE, TRAIN_LAT } from '../../src/track/props/caventou/layout';
import { TRAIN, trainAt } from '../../src/track/props/caventou/train';
import { STREET } from '../../src/track/props/caventou/town';
import { LE_FORT_EAST, LE_FORT_STRIPED, LE_FORT_WEST, MICHEL_NORTH_EAST, MICHEL_NORTH_WEST, MICHEL_SOUTH_EAST, MICHEL_SOUTH_WEST, type Build } from '../../src/track/props/caventou/terraces';
import { VAN } from '../../src/track/props/caventou/streets';
import { ARCH } from '../../src/track/props/caventou/square';
import { CUPS } from '../../src/grandprix/cups';
import { getTrackEntry } from '../../src/track/registry';
import type { TrackSpline } from '../../src/track/TrackBuilder';
import { placeCoins } from '../../src/coins/placement';
import { resolveObstacleCollisions } from '../../src/physics/collisions';
import { Kart } from '../../src/physics/Kart';
import * as T from '../../src/physics/tuning';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { measureShortcut } from './helpers/shortcutGain';
import { fixedOpponents } from './helpers/roster';

const track = createTrack() as ReturnType<typeof createTrack> & { spline: TrackSpline; decor: THREE.Group };
const sp = track.spline;
const L = track.length;
/** Distance réelle à l'axe (sans mémoire de position). */
const toAxis = (x: number, z: number): number => {
  let d = Infinity;
  for (let i = 0; i < sp.n; i += 2) d = Math.min(d, (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2);
  return Math.sqrt(d);
};
const delta = (a: number, b: number): number => Math.abs(((a - b + 540) % 360) - 180);

describe('Caventou — plan', () => {
  it('meta, registre, hors Grands Prix', () => {
    expect(meta).toMatchObject({ id: 'caventou', name: 'Caventou', city: 'Lille-Sud' });
    expect(getTrackEntry('caventou')?.create).toBeTruthy();
    expect(CUPS.some((c) => (c.tracks as readonly string[]).includes('caventou'))).toBe(false);
  });

  it.each(Object.entries(REAL_STREETS))('rue %s : longueur et cap réels à ±10 %%', (name, s) => {
    const [a, b] = [NODES[s.from], NODES[s.to]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    expect(Math.abs(len - s.length) / s.length).toBeLessThan(0.1);
    // cap : nord = −z ; 10 % d'un quart de tour
    expect(delta((Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI, s.heading)).toBeLessThan(9);
    // la piste suit bien l'axe de la rue, hors carrefours
    for (const f of [0.25, 0.4, 0.55, 0.7]) {
      const d = toAxis(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
      expect(d, `${name} à ${f}`).toBeLessThan(1.5);
    }
  });

  it('élargissement déclaré : façades à 2 × 10,6 m au lieu de 12 m', () => {
    expect(2 * FACADE).toBeCloseTo(21.2, 1);
    expect(2 * FACADE - REAL_FACADES).toBeLessThan(9.5);
  });

  it('longueur ≈ 1 950 m, rayon ≥ 10 m, tronçons voisins écartés', () => {
    expect(L).toBeGreaterThan(1900);
    expect(L).toBeLessThan(2050);
    const p = new THREE.Vector3();
    const r = new THREE.Vector3();
    const tan = (s: number): THREE.Vector3 => {
      const t = new THREE.Vector3();
      sp.frameAt(s, p, t, r);
      return t;
    };
    for (let s = 0; s < L; s += 2) expect(tan(s).angleTo(tan(s + 4)) / 4, `s=${s}`).toBeLessThan(1 / 9.5);
    const k = Math.round(45 / sp.ds);
    let min = Infinity;
    for (let i = 0; i < sp.n; i += 5) for (let j = i + k; j < sp.n - Math.max(0, k - i); j += 5) min = Math.min(min, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
    expect(min).toBeGreaterThan(2 * W + 4);
  });

  it('douze places rue Caventou, tournées vers le square', () => {
    expect(track.gridSlots).toHaveLength(12);
    for (const g of track.gridSlots!) {
      expect(track.sampleGround(g.position.x, g.position.z)?.surface).toBe('road');
      const [ux, uz] = [-0.373, 0.928];
      const u = g.position.x * ux + g.position.z * uz;
      expect(u).toBeGreaterThan(8);
      expect(u).toBeLessThan(60);
      expect(g.forward.x * ux + g.forward.z * uz).toBeGreaterThan(0.98);
    }
  });

  it('on entre par le portail au bout du mur et on passe sous l’arche', () => {
    // le mur est franchi entre ses deux montants
    let gate = 0;
    for (let i = 0; i < sp.n; i++) if (sp.pz[i] > 114 && sp.pz[i] < 122 && sp.px[i] < -30) {
      gate++;
      expect(sp.px[i] - W).toBeGreaterThan(-51.6);
      expect(sp.px[i] + W).toBeLessThan(-33.5);
    }
    expect(gate).toBeGreaterThan(5);
    for (const x of [ARCH.east, ARCH.west]) expect(toAxis(x, ARCH.z)).toBeGreaterThan(W + 0.5);
    expect(ARCH.height).toBeGreaterThan(5);
  });
});

describe('Caventou — décor', () => {
  it('façades relevées : les suites remplissent exactement leur tronçon de rue', () => {
    const width = (l: readonly Build[]): number => l.reduce((a, [w]) => a + w, 0);
    expect(width([LE_FORT_STRIPED])).toBeCloseTo(72.6 - 67);
    expect(width(LE_FORT_EAST)).toBeCloseTo(56 - 39.2);
    expect(width(LE_FORT_WEST)).toBeCloseTo(66.7 - 39.4);
    expect(width(MICHEL_NORTH_EAST)).toBeCloseTo(133.4 - 101.4);
    expect(width(MICHEL_NORTH_WEST)).toBeCloseTo(122.7 - 97.4);
    expect(width(MICHEL_SOUTH_EAST)).toBeCloseTo(86.5 - 60.2);
    expect(width(MICHEL_SOUTH_WEST)).toBeCloseTo(67 - 51.2);
  });

  it('rien sur la chaussée ni dans l’allée (sommets et centres des triangles, de 7 cm à 5 m)', () => {
    track.root.updateMatrixWorld(true);
    const bad: string[] = [];
    const lane = track.shortcuts![0].path;
    const v = new THREE.Vector3();
    const q = new THREE.Vector3();
    const seg = new THREE.Line3();
    const m = new THREE.Matrix4();
    const meshes: THREE.Mesh[] = [];
    track.decor.traverse((o) => void (o instanceof THREE.Mesh && o.name !== 'caventou:chantier:obstacles' && meshes.push(o)));
    for (const o of meshes) {
      const g = o.geometry as THREE.BufferGeometry;
      const pos = g.getAttribute('position');
      const id = (i: number): number => (g.index ? g.index.getX(i) : i);
      const count = g.index?.count ?? pos.count;
      const inst = o instanceof THREE.InstancedMesh ? o : null;
      const seen = new Set<string>();
      for (let k = 0; k < (inst ? inst.count : 1); k++) {
        if (inst) inst.getMatrixAt(k, m);
        else m.identity();
        for (let i = 0; i + 2 < count; i += 3) {
          const tri = [0, 1, 2].map((c) => new THREE.Vector3().fromBufferAttribute(pos, id(i + c)).applyMatrix4(m));
          for (const p of [...tri, v.addVectors(tri[0], tri[1]).add(tri[2]).divideScalar(3)]) {
            if (p.y < 0.07 || p.y > 5) continue;
            const key = `${p.x.toFixed(1)},${p.z.toFixed(1)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const inLane = lane.some((a, j) => j + 1 < lane.length && seg.set(a, lane[j + 1]).closestPointToPoint(q.set(p.x, 0, p.z), true, new THREE.Vector3()).distanceTo(q) < LANE.half - 0.1);
            if (inLane || toAxis(p.x, p.z) < R + 0.1) bad.push(`${o.name} ${key} y=${p.y.toFixed(1)}`);
          }
        }
      }
    }
    expect([...new Set(bad)].slice(0, 10)).toEqual([]);
  }, 120_000);

  it('train : jamais à portée d’un kart, clôture comprise ; même horloge, même image ; il croise la course à chaque tour', () => {
    const train = track.root.getObjectByName('caventou:train') as THREE.InstancedMesh;
    const box = new THREE.Box3().setFromBufferAttribute(train.geometry.getAttribute('position') as THREE.BufferAttribute);
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    let least = Infinity;
    let shown = 0;
    for (let t = 0; t < TRAIN.period; t += 0.05) {
      track.updateShow!(t, 0.5, 3);
      expect(train.visible).toBe(Number.isFinite(trainAt(t)));
      if (!train.visible) continue;
      shown++;
      for (let i = 0; i < 2; i++) {
        train.getMatrixAt(i, m);
        for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, 0, box.max.z]) {
          p.set(x, 0, z).applyMatrix4(m);
          least = Math.min(least, toAxis(p.x, p.z));
          expect(LINE.of(p.x, p.z)[1]).toBeGreaterThan(RAIL_FENCE + 0.3); // il reste derrière la clôture
        }
      }
    }
    expect(shown).toBeGreaterThan(400);
    // mur à 6,9 m : plus d'un mètre de marge au-delà
    expect(least).toBeGreaterThan(W + 1);
    // la voie du train ne coupe jamais la piste, même là où le train n'est pas passé
    for (let s = 0; s < LINE.length; s += 1) expect(toAxis(...LINE.at(s, TRAIN_LAT))).toBeGreaterThan(W + 3);
    track.updateShow!(20, 0.5, 3);
    const a = train.instanceMatrix.array.slice();
    track.updateShow!(31, 0.5, 3);
    track.updateShow!(20, 0.9, 3);
    expect([...train.instanceMatrix.array]).toEqual([...a]);
    expect(TRAIN.period).toBeGreaterThanOrEqual(25);
    expect(TRAIN.period).toBeLessThanOrEqual(40);
  });

  it('la voie des karts existe des deux côtés, loin au-delà des deux passages, et reste sous la piste', () => {
    const on = Array.from({ length: Math.floor(LINE.length) }, (_, s) => toAxis(...LINE.at(s, 0)) < 1);
    expect(on.indexOf(true)).toBeGreaterThan(200);
    expect(on.length - on.lastIndexOf(true)).toBeGreaterThan(200);
    expect(on.filter(Boolean).length).toBeGreaterThan(400);
  });

  it('van gris garé derrière la bordure, hors de portée des karts', () => {
    for (const du of [-2.5, 0, 2.5]) for (const dl of [-1.1, 1.1]) {
      const [x, z] = STREET.caventou.at(VAN.u + du, VAN.lat + dl);
      expect(toAxis(x, z)).toBeGreaterThan(W + 0.3);
    }
  });

  it('chantier de la voie : un geste au moins tous les 70 m, toujours 3,5 m de passage, obstacles derrière leur collision', () => {
    const obs = track.movingObstacles!;
    const spot = obs.map((o) => ({ s: track.project(o.position).t * L, lat: track.project(o.position).lateral, r: o.radius }));
    // passage libre le plus large, tranche par tranche, d'un bord à l'autre de la chaussée
    let least = Infinity;
    for (let s = 1235; s < 1645; s += 0.5) {
      let free = [[-R, R]];
      for (const o of spot) {
        const h = Math.sqrt(Math.max(0, o.r ** 2 - (s - o.s) ** 2));
        if (h > 0) free = free.flatMap(([a, b]) => [[a, Math.min(b, o.lat - h)], [Math.max(a, o.lat + h), b]].filter(([x, y]) => y > x));
      }
      least = Math.min(least, Math.max(...free.map(([a, b]) => b - a)));
    }
    expect(least).toBeGreaterThanOrEqual(3.5);
    // passage étroit de droite, entre le wagon et la pile
    const pinch = spot.find((o) => o.lat > 5.5 && o.r < 1)!;
    expect(pinch.lat - pinch.r - Math.max(...spot.filter((o) => Math.abs(o.lat) < 0.3).map((o) => o.r))).toBeGreaterThanOrEqual(3.5);
    // rien en travers d'une réception de tremplin ni sur une boîte ou une pièce
    for (const q of track.ramps.map((r) => track.project(r.position).t * L).filter((s) => s > 1240 && s < 1640)) expect(spot.some((o) => o.s + o.r > q && o.s - o.r < q + 30)).toBe(false);
    for (const p of [...track.itemBoxes!, ...placeCoins(track).positions]) for (const o of obs) expect(Math.hypot(p.x - o.position.x, p.z - o.position.z)).toBeGreaterThan(o.radius + 0.9);
    // rythme
    const beats = [1228, 1645, ...spot.map((o) => o.s), ...track.ramps.map((r) => track.project(r.position).t * L), ...track.itemBoxes!.map((p) => track.project(p).t * L)].filter((s) => s >= 1228 && s <= 1645).sort((a, b) => a - b);
    for (let i = 1; i < beats.length; i++) expect(beats[i] - beats[i - 1], `après ${beats[i - 1].toFixed(0)} m`).toBeLessThan(70);
    // le maillage ne sort pas des murs et n'est jamais loin d'une collision : ni obstacle invisible, ni décor traversé
    const mesh = track.root.getObjectByName('caventou:chantier:obstacles') as THREE.Mesh;
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      expect(toAxis(x, z)).toBeLessThan(W + 0.1);
      if (y > 0.07) expect(Math.min(...obs.map((o) => Math.hypot(x - o.position.x, z - o.position.z) - o.radius)), `${x.toFixed(1)},${z.toFixed(1)}`).toBeLessThan(1);
    }
  });

  it('chantier : un kart lancé tout droit contre un obstacle s’en dégage seul ; retiré en Conjugaison ; miroir', () => {
    const obs = track.movingObstacles!;
    const GO = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
    const right = new THREE.Vector3();
    for (const o of obs) for (const off of [-0.6, 0, 0.6]) {
      const { t, lateral, tangent } = track.project(o.position);
      const q = { t, lateral, tangent: tangent.clone() };
      right.set(-q.tangent.z, 0, q.tangent.x);
      const lat = Math.max(-6, Math.min(6, q.lateral + off));
      const k = new Kart(track);
      const start = o.position.clone().addScaledVector(q.tangent, -(o.radius + 4)).addScaledVector(right, lat - q.lateral);
      k.reset(start.setY(0), Math.atan2(q.tangent.x, q.tangent.z));
      for (let i = 0; i < 5 / T.FIXED_DT; i++) {
        k.step(T.FIXED_DT, GO);
        resolveObstacleCollisions([k], obs);
      }
      expect((track.project(k.position).t - q.t) * L, `obstacle à ${(q.t * L).toFixed(0)} m, écart ${lat.toFixed(1)}`).toBeGreaterThan(2);
    }
    const mesh = track.root.getObjectByName('caventou:chantier:obstacles')!;
    track.setRoadHazards!(false);
    expect(mesh.visible).toBe(false);
    expect(obs.every((o) => toAxis(o.position.x, o.position.z) > 1000)).toBe(true);
    track.setRoadHazards!(true);
    expect(mesh.visible).toBe(true);
    expect(toAxis(obs[0].position.x, obs[0].position.z)).toBeLessThan(W);
    const m = mirrorTrack(createTrack());
    m.movingObstacles!.forEach((o, i) => {
      expect(o.position.x).toBeCloseTo(-obs[i].position.x, 3);
      expect(o.freeLat ?? 0).toBeCloseTo(-(obs[i].freeLat ?? 0), 6);
    });
  });

  it('budget : 70 maillages, 350 000 triangles, 13 Mo de géométrie', () => {
    let meshes = 0;
    let tris = 0;
    let bytes = 0;
    const seen = new Set<THREE.BufferGeometry>();
    track.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry as THREE.BufferGeometry;
      const inst = o instanceof THREE.InstancedMesh ? o : null;
      meshes++;
      tris += ((g.index?.count ?? g.getAttribute('position').count) / 3) * (inst?.count ?? 1);
      if (inst) bytes += inst.instanceMatrix.array.byteLength + (inst.instanceColor?.array.byteLength ?? 0);
      if (seen.has(g)) return;
      seen.add(g);
      for (const a of Object.values(g.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength;
      bytes += g.index?.array.byteLength ?? 0;
    });
    console.log(`Caventou : ${meshes} maillages, ${Math.round(tris)} triangles, ${(bytes / 1e6).toFixed(2)} Mo`);
    expect(meshes).toBeLessThanOrEqual(70);
    expect(tris).toBeLessThanOrEqual(350_000);
    expect(bytes / 1e6).toBeLessThanOrEqual(13);
  });

  it('les repères du raccourci portent une flèche, pas un aplat uni', () => {
    const tracts = track.root.getObjectByName('shortcut:tracts') as THREE.InstancedMesh;
    const c = tracts.geometry.getAttribute('color');
    const colors = new Set(Array.from({ length: c.count }, (_, i) => `${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`));
    expect(colors.size).toBeGreaterThanOrEqual(3);
  });

  it('moins de 90 maillages, aucun personnage sur la piste', () => {
    let n = 0;
    track.root.traverse((o) => void ((o as THREE.Mesh).isMesh && n++));
    expect(n).toBeLessThan(90);
    const crowd = track.root.getObjectByName('passants:caventou') as THREE.InstancedMesh;
    const m = new THREE.Matrix4();
    for (let i = 0; i < crowd.count; i++) {
      crowd.getMatrixAt(i, m);
      expect(toAxis(m.elements[12], m.elements[14])).toBeGreaterThan(W + 0.8);
      expect(Math.hypot(m.elements[4], m.elements[5], m.elements[6]), 'taille adulte').toBeGreaterThan(0.9);
    }
  });
});

describe('Caventou — raccourci et courses', () => {
  it.each([['normal', track], ['miroir', mirrorTrack(createTrack())]] as const)('allée (%s) : gagne 1 à 1,8 s sans mur ni remise en piste', (_n, t) => {
    const m = measureShortcut(t);
    expect(m.cut).toMatchObject({ reached: true, wallHits: 0, respawns: 0 });
    expect(m.gain).toBeGreaterThan(1);
    expect(m.gain).toBeLessThan(1.9);
    expect(m.gates.passed).toBe(m.gates.expected);
  });

  it.each(['50cc', '100cc', '150cc', 'elysee'] as const)('%s : 12 karts à l’arrivée après 3 tours, personne bloqué plus de 5 s', async (cc) => {
    const { RaceManager } = await import('../../src/core/RaceManager');
    const { createBotBrain } = await import('../../src/ai/BotDriver');
    const { createItemSystem } = await import('../../src/items/ItemSystem');
    const rm = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'philippe', difficulty: cc, bots: 11, opponentIds: fixedOpponents('philippe', 0, 11), laps: 3, demo: true, seed: 1 }, { createBotBrain, createItemSystem: (c) => createItemSystem(c, { seed: 1 }) });
    const still = new Array<number>(rm.karts.length).fill(0);
    let worst = 0;
    for (let i = 0; i < 420 * 120 && !rm.racers.every((r) => r.finished); i++) {
      rm.step(T.FIXED_DT, rm.player.input);
      rm.karts.forEach((k, j) => {
        // La cage dorée arrête un kart exprès (Valise, Révolution) : ce n'est pas un blocage du circuit.
        const held = (k.cageTime ?? 0) > 0;
        still[j] = rm.raceTime > 3 && !held && !rm.racers[j].finished && Math.abs(k.speed) < 2 ? still[j] + T.FIXED_DT : 0;
        worst = Math.max(worst, still[j]);
      });
    }
    expect(rm.racers.every((r) => r.finished)).toBe(true);
    expect(worst).toBeLessThan(5);
    const laps = rm.racers.map((r) => r.finishTime / 3).sort((a, b) => a - b);
    console.log(`Caventou ${cc} : tour moyen ${(laps.reduce((a, b) => a + b) / laps.length).toFixed(1)} s, premier ${laps[0].toFixed(1)} s, dernier ${laps[laps.length - 1].toFixed(1)} s, arrêt max ${worst.toFixed(1)} s`);
  }, 300_000);
});
