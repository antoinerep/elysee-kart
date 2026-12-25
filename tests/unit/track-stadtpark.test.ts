/**
 * Stadtpark (Hambourg) : ordre des lieux et caps réels, grille devant l’immeuble gris, marches du bassin,
 * chaussée dégagée, sentier du bois, budget, miroir, bots à toutes les cylindrées.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { themeForTrack } from '../../src/audio/themes';
import { CUPS } from '../../src/grandprix/cups';
import * as T from '../../src/physics/tuning';
import { createTrack, meta } from '../../src/track/cities/stadtpark';
import { ALLEY, AXIS_END, BASIN, LANE_HALF, park, ROAD_HALF_WIDTH as R, TERRACE, toPark, TOWER, WALL_HALF_WIDTH as W } from '../../src/track/props/stadtpark/layout';
import { getTrackEntry } from '../../src/track/registry';
import type { TrackSpline } from '../../src/track/TrackBuilder';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { measureShortcut } from './helpers/shortcutGain';

const track = createTrack() as ReturnType<typeof createTrack> & { spline: TrackSpline; decor: THREE.Group };
const sp = track.spline;
const L = track.length;
/** Distance réelle à l'axe (sans mémoire de position) et hauteur de la piste au plus près. */
const near = (x: number, z: number): { d: number; y: number } => {
  let d = Infinity;
  let y = 0;
  for (let i = 0; i < sp.n; i += 2) {
    const e = (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2;
    if (e < d) {
      d = e;
      y = sp.py[i];
    }
  }
  return { d: Math.sqrt(d), y };
};
const tAt = (x: number, z: number): number => track.project(new THREE.Vector3(x, 0, z)).t;

describe('Stadtpark — plan', () => {
  it('meta, registre, thème, hors Grands Prix', () => {
    expect(meta).toMatchObject({ id: 'stadtpark', name: 'Stadtpark', city: 'Hambourg Parc Planétarium', country: 'DE' });
    expect(getTrackEntry('stadtpark')?.create).toBeTruthy();
    expect(themeForTrack('stadtpark')).toBe('hamburg');
    expect(CUPS.some((c) => (c.tracks as readonly string[]).includes('stadtpark'))).toBe(false);
  });

  it('les lieux se suivent dans l’ordre de la demande', () => {
    // départ, Himmelstraße, Linnering, bois, pied de la tour, bassin, bout de l'axe, retour, bois, Ulmenstraße
    const stops = [[24, -26], [45, -68], [143, -88], [190, -35], park(-39, 0), park(60, ALLEY), park(AXIS_END, 0), park(60, -ALLEY), [240, 87], [17, 62]] as const;
    const ts = stops.map(([x, z]) => tAt(x, z));
    for (let i = 1; i < ts.length; i++) expect(ts[i], `étape ${i}`).toBeGreaterThan(ts[i - 1]);
    for (const [x, z] of stops) expect(near(x, z).d).toBeLessThan(4);
  });

  it.each([
    ['Ohlsdorfer Straße', [22, -21], [40, -57], 27],
    ['Linnering', [146, -98], [136, -64], 197],
    ['allée nord du grand axe', park(60, ALLEY), park(180, ALLEY), 112],
    ['allée sud du grand axe', park(180, -ALLEY), park(60, -ALLEY), 292],
    ['Ulmenstraße', [24, 87], [12, 47], 344],
  ] as const)('%s : cap réel à 6° près', (_n, a, b, heading) => {
    const [p, q] = [a, b].map(([x, z]) => track.centerline.getPointAt(tAt(x, z)));
    const h = (Math.atan2(q.x - p.x, -(q.z - p.z)) * 180) / Math.PI;
    expect(Math.abs(((h - heading + 540) % 360) - 180)).toBeLessThan(6);
  });

  it('longueur ≈ 1 335 m, rayon ≥ 15 m, tronçons voisins écartés, pente ≤ 30 %', () => {
    expect(L).toBeGreaterThan(1300);
    expect(L).toBeLessThan(1370);
    const p = new THREE.Vector3();
    const r = new THREE.Vector3();
    const tan = (s: number): THREE.Vector3 => {
      const t = new THREE.Vector3();
      sp.frameAt(s, p, t, r);
      return t;
    };
    for (let s = 0; s < L; s += 2) expect(tan(s).angleTo(tan(s + 4)) / 4, `s=${s}`).toBeLessThan(1 / 15);
    const k = Math.round(60 / sp.ds);
    let min = Infinity;
    for (let i = 0; i < sp.n; i += 5) for (let j = i + k; j < sp.n - Math.max(0, k - i); j += 5) min = Math.min(min, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
    expect(min).toBeGreaterThan(2 * (W + 4));
    for (let i = 0; i < sp.n; i++) expect(Math.abs(sp.grade[i])).toBeLessThan(0.3);
  });

  it('douze places devant l’immeuble gris, sur la chaussée', () => {
    expect(track.gridSlots).toHaveLength(12);
    for (const g of track.gridSlots!) {
      expect(track.sampleGround(g.position.x, g.position.z)?.surface).toBe('road');
      expect(Math.hypot(g.position.x + 7, g.position.z + 3), 'distance à la façade').toBeLessThan(40);
      expect(g.forward.z).toBeLessThan(-0.8); // vers le nord
    }
  });

  it('on saute en haut des marches, du parvis au niveau du bassin', () => {
    const [r] = track.ramps;
    expect(r.position.y).toBeGreaterThan(TERRACE - 0.1);
    const t = tAt(...park(BASIN.from + 8, ALLEY));
    expect(track.centerline.getPointAt(t).y).toBeLessThan(0.05);
    expect((t - track.project(r.position).t) * L).toBeLessThan(50);
  });
});

describe('Stadtpark — décor', () => {
  it('rien sur la chaussée ni sur le sentier (sommets et centres des triangles, de 7 cm à 5 m)', () => {
    track.root.updateMatrixWorld(true);
    const bad: string[] = [];
    const lane = track.shortcuts![0].path;
    const v = new THREE.Vector3();
    const q = new THREE.Vector3();
    const c = new THREE.Vector3();
    const seg = new THREE.Line3();
    const m = new THREE.Matrix4();
    for (const o of track.decor.children) {
      if (!(o instanceof THREE.Mesh)) continue;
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
          const tri = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(pos, id(i + j)).applyMatrix4(m));
          for (const p of [...tri, v.addVectors(tri[0], tri[1]).add(tri[2]).divideScalar(3)]) {
            if (p.y < 0.07 || p.y > TERRACE + 5) continue;
            const key = `${p.x.toFixed(1)},${p.y.toFixed(0)},${p.z.toFixed(1)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const n = near(p.x, p.z);
            const h = p.y - n.y;
            const inLane = p.y < 5 && lane.some((a, j) => j + 1 < lane.length && seg.set(a, lane[j + 1]).closestPointToPoint(q.set(p.x, 0, p.z), true, c).distanceTo(q) < LANE_HALF - 0.1);
            if (inLane || (n.d < R + 0.1 && h > (n.y > 0.001 && n.y < TERRACE - 0.001 ? 0.3 : 0.1) && h < 5)) bad.push(`${o.name} ${key}`);
          }
        }
      }
    }
    expect([...new Set(bad)].slice(0, 12)).toEqual([]);
  }, 120_000);

  it('au bout du grand axe, la vue s’ouvre sur la prairie et le lac : aucun arbre dans l’enfilade', () => {
    const m = new THREE.Matrix4();
    let close = 0;
    track.decor.traverse((o) => {
      if (o.name !== 'stadtpark:trees' && o.name !== 'stadtpark:wood') return;
      const inst = o as THREE.InstancedMesh;
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m);
        const [s, l] = toPark(m.elements[12], m.elements[14]);
        if (s > AXIS_END && s < 350 && Math.abs(l) < 40) close++;
      }
    });
    expect(close).toBe(0);
    expect(track.root.getObjectByName('stadtpark:bateaux')).toBeTruthy();
    // le sol plat est découpé : l'eau est plus basse que la piste
    const [x, z] = park(262, 0);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, 40, z), new THREE.Vector3(0, -1, 0));
    ray.camera = new THREE.PerspectiveCamera(); // exigée par les sprites
    expect(ray.intersectObjects(track.root.children, true)[0].point.y).toBeLessThan(-1.5);
  });

  it('budget : 45 maillages, 176 000 triangles, 7 Mo de géométrie', () => {
    let meshes = 0;
    let tris = 0;
    let bytes = 0;
    const seen = new Set<THREE.BufferGeometry>();
    track.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry as THREE.BufferGeometry;
      const inst = o instanceof THREE.InstancedMesh ? o : null;
      meshes++;
      // un jumeau « :suite » dessine l'autre moitié de la même géométrie
      if (inst || !seen.has(g)) tris += ((g.index?.count ?? g.getAttribute('position').count) / 3) * (inst?.count ?? 1);
      if (inst) bytes += inst.instanceMatrix.array.byteLength + (inst.instanceColor?.array.byteLength ?? 0);
      if (seen.has(g)) return;
      seen.add(g);
      for (const a of Object.values(g.attributes)) bytes += (a as THREE.BufferAttribute).array.byteLength;
      bytes += g.index?.array.byteLength ?? 0;
    });
    console.log(`Stadtpark : ${meshes} maillages, ${Math.round(tris)} triangles, ${(bytes / 1e6).toFixed(2)} Mo`);
    expect(meshes).toBeLessThanOrEqual(45);
    expect(tris).toBeLessThanOrEqual(176_000);
    expect(bytes / 1e6).toBeLessThanOrEqual(7);
  });

  it('terrain allégé : la chaussée dessinée suit la piste à 3 cm près, sans trou', () => {
    const terrain = new THREE.Group();
    track.root.traverse((o) => {
      if (o.name === 'terrain') terrain.children.push(new THREE.Mesh((o as THREE.Mesh).geometry, new THREE.MeshBasicMaterial()));
    });
    terrain.children.length = 1;
    const ray = new THREE.Raycaster();
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    for (let i = 0; i < 400; i++) {
      const s = 5 + ((L - 10) * i) / 400;
      sp.frameAt(s, p, t, r);
      const lat = ((i * 37) % 137) / 10 - 6.8;
      ray.set(new THREE.Vector3(p.x + r.x * lat, p.y + 3, p.z + r.z * lat), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(terrain, true)[0];
      expect(Math.abs(3 - hit.distance), `s=${s.toFixed(0)} lat=${lat}`).toBeLessThan(0.035);
    }
  });

  it('aucun personnage sur la piste ; la tour domine le bout du grand axe', () => {
    const crowd = track.root.getObjectByName('passants:stadtpark') as THREE.InstancedMesh;
    expect(crowd.count).toBeGreaterThan(8);
    const m = new THREE.Matrix4();
    for (let i = 0; i < crowd.count; i++) {
      crowd.getMatrixAt(i, m);
      expect(near(m.elements[12], m.elements[14]).d).toBeGreaterThan(W + 0.8);
    }
    let top = 0;
    track.root.traverse((o) => {
      if (o.name !== 'stadtpark:masonry') return;
      const p = (o as THREE.Mesh).geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - TOWER[0], p.getZ(i) - TOWER[1]) < 15) top = Math.max(top, p.getY(i));
    });
    expect(top).toBeGreaterThan(54);
  });
});

describe('Stadtpark — raccourci et courses', () => {
  it.each([['normal', track], ['miroir', mirrorTrack(createTrack())]] as const)('sentier du bois (%s) : gagne 1 à 1,8 s, turbos pris, sans mur ni remise en piste', (_n, t) => {
    const m = measureShortcut(t);
    expect(m.cut).toMatchObject({ reached: true, wallHits: 0, respawns: 0 });
    expect(m.padSamples).toBeGreaterThan(0);
    expect(m.gain).toBeGreaterThan(0.95);
    expect(m.gain).toBeLessThan(1.9);
    expect(m.gates.passed).toBe(m.gates.expected);
  });

  it.each(['50cc', '100cc', '150cc', 'elysee'] as const)('%s : 12 karts à l’arrivée après 3 tours, personne bloqué plus de 5 s', async (cc) => {
    const { RaceManager } = await import('../../src/core/RaceManager');
    const { createBotBrain } = await import('../../src/ai/BotDriver');
    const { createItemSystem } = await import('../../src/items/ItemSystem');
    const rm = new RaceManager(new THREE.Scene(), track, { playerCharacterId: 'philippe', difficulty: cc, bots: 11, laps: 3, demo: true, seed: 1 }, { createBotBrain, createItemSystem: (c) => createItemSystem(c, { seed: 1 }) });
    const still = new Array<number>(rm.karts.length).fill(0);
    let worst = 0;
    for (let i = 0; i < 400 * 120 && !rm.racers.every((r) => r.finished); i++) {
      rm.step(T.FIXED_DT, rm.player.input);
      rm.karts.forEach((k, j) => {
        still[j] = rm.raceTime > 3 && !rm.racers[j].finished && Math.abs(k.speed) < 2 ? still[j] + T.FIXED_DT : 0;
        worst = Math.max(worst, still[j]);
      });
    }
    expect(rm.racers.every((r) => r.finished)).toBe(true);
    expect(worst).toBeLessThan(5);
    const laps = rm.racers.map((r) => r.finishTime / 3).sort((a, b) => a - b);
    const mean = laps.reduce((a, b) => a + b) / laps.length;
    console.log(`Stadtpark ${cc} : tour moyen ${mean.toFixed(1)} s, premier ${laps[0].toFixed(1)} s, dernier ${laps[laps.length - 1].toFixed(1)} s, arrêt max ${worst.toFixed(1)} s`);
    if (cc === '100cc') expect(mean).toBeGreaterThan(45);
    if (cc === '100cc') expect(mean).toBeLessThan(62);
  }, 180_000);
});
