/**
 * Saint-Quentin : plan non miroir, grille et ligne de vue sur la maison jaune, tour de la basilique, prairie du parc,
 * chaussée dégagée, raccourci du parking, budgets, bots à toutes les cylindrées.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, meta } from '../../src/track/cities/saintquentin';
import { KIOSK, LANE, ROAD_HALF_WIDTH as R, ROUNDABOUTS, WALL_HALF_WIDTH as W, tAt, turn, type P2 } from '../../src/track/props/saintquentin/layout';
import { BASILICA, nave } from '../../src/track/props/saintquentin/basilique';
import { facing, HOUSE, HOUSE_AT } from '../../src/track/props/saintquentin/maison';
import { FROM, MEADOW, TO } from '../../src/track/props/saintquentin/parc';
import { CUPS } from '../../src/grandprix/cups';
import { getTrackEntry } from '../../src/track/registry';
import type { TrackSpline } from '../../src/track/TrackBuilder';
import { fluidRule } from '../../src/render/FluidDecor';
import * as T from '../../src/physics/tuning';
import { mirrorTrack } from '../../src/track/variants/mirror';
import { measureShortcut } from './helpers/shortcutGain';
import { fixedOpponents } from './helpers/roster';

const track = createTrack() as ReturnType<typeof createTrack> & { spline: TrackSpline; decor: THREE.Group };
const sp = track.spline;
const L = track.length;
const at = (s: number, lat = 0): P2 => {
  const i = ((Math.round(s / sp.ds) % sp.n) + sp.n) % sp.n;
  return [sp.px[i] - sp.tz[i] * lat, sp.pz[i] + sp.tx[i] * lat];
};
const S = (name: Parameters<typeof turn>[0]): number => tAt(turn(name)) * L;
const toAxis = (x: number, z: number): number => {
  let d = Infinity;
  for (let i = 0; i < sp.n; i++) d = Math.min(d, (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2);
  return Math.sqrt(d);
};
/** Tous les triangles du décor, en coordonnées du monde. */
function eachTriangle(visit: (name: string, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => void, skip = /^$/): void {
  track.root.updateMatrixWorld(true);
  const m = new THREE.Matrix4();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  track.root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || skip.test(o.name) || o.name.endsWith(':suite')) return;
    const g = o.geometry as THREE.BufferGeometry;
    const pos = g.getAttribute('position');
    const inst = o instanceof THREE.InstancedMesh ? o : null;
    const count = g.index?.count ?? pos.count;
    for (let k = 0; k < (inst?.count ?? 1); k++) {
      if (inst) inst.getMatrixAt(k, m);
      else m.copy(o.matrixWorld);
      for (let i = 0; i + 2 < count; i += 3) {
        for (let c = 0; c < 3; c++) v[c].fromBufferAttribute(pos, g.index ? g.index.getX(i + c) : i + c).applyMatrix4(m);
        visit(o.name, v[0], v[1], v[2]);
      }
    }
  });
}

describe('Saint-Quentin — plan', () => {
  it('meta, registre, hors Grands Prix', () => {
    expect(meta).toMatchObject({ id: 'saintquentin', city: 'Saint-Quentin' });
    expect(getTrackEntry('saintquentin')?.create).toBeTruthy();
    expect(CUPS.some((c) => (c.tracks as readonly string[]).includes('saintquentin'))).toBe(false);
  });

  it('longueur 1,6 à 1,8 km, virages praticables', () => {
    expect(L).toBeGreaterThan(1600);
    expect(L).toBeLessThan(1800);
    const n = Math.round(4 / sp.ds);
    for (let i = 0; i < sp.n; i++) {
      const j = (i + n) % sp.n;
      const a = Math.acos(Math.min(1, sp.tx[i] * sp.tx[j] + sp.tz[i] * sp.tz[j]));
      expect(a / (n * sp.ds), `s=${(i * sp.ds).toFixed(0)}`).toBeLessThan(1 / 9);
    }
  });

  it('pas en miroir : nord = −z, est = +x ; mêmes mains que dans la vraie ville', () => {
    // la basilique est au sud-est de la maison jaune, le parc au nord-est de la basilique
    const [bx, bz] = nave(BASILICA.cross, 0);
    expect(bx).toBeGreaterThan(HOUSE_AT[0]);
    expect(bz).toBeGreaterThan(HOUSE_AT[1]);
    expect(KIOSK.at[0]).toBeGreaterThan(bx);
    expect(KIOSK.at[1]).toBeLessThan(bz);
    // droite = (−tz, tx) : on tourne à droite devant la maison, la nef est à main droite sur son flanc sud
    const turnAt = (s: number): number => {
      const [i, j] = [s - 14, s + 14].map((x) => ((Math.round(x / sp.ds) % sp.n) + sp.n) % sp.n);
      return -sp.tz[i] * sp.tx[j] + sp.tx[i] * sp.tz[j];
    };
    expect(turnAt(S('mulot'))).toBeGreaterThan(0.6);
    expect(turnAt(S('parc'))).toBeGreaterThan(0.5);
    const mid = (S('chevalier') + S('nordet')) / 2;
    const i = Math.round(mid / sp.ds);
    const [cx, cz] = nave(BASILICA.length / 2, 0);
    expect((cx - sp.px[i]) * -sp.tz[i] + (cz - sp.pz[i]) * sp.tx[i]).toBeGreaterThan(W);
  });

  it('rues voisines : aucun recouvrement, jamais de mur commun', () => {
    const k = Math.round(60 / sp.ds);
    let min = Infinity;
    for (let i = 0; i < sp.n; i += 2) for (let j = i + k; j < sp.n - Math.max(0, k - i); j += 2) min = Math.min(min, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
    console.log(`Saint-Quentin : ${L.toFixed(0)} m, rues voisines à ${min.toFixed(1)} m d'axe à axe`);
    expect(min).toBeGreaterThan(2 * W + 6);
  });

  it('rond-point et kiosque vraiment contournés', () => {
    for (const [c, r] of [[ROUNDABOUTS.crommelin.at, ROUNDABOUTS.crommelin.r], [KIOSK.at, KIOSK.r]] as const) {
      const d = toAxis(c[0], c[1]);
      expect(d).toBeGreaterThan(r - 1.5);
      expect(d).toBeLessThan(r + 1.5);
    }
  });
});

describe('Saint-Quentin — la maison jaune', () => {
  it('douze places dans la rue du départ, face à elle', () => {
    expect(track.gridSlots).toHaveLength(12);
    for (const g of track.gridSlots!) {
      expect(track.sampleGround(g.position.x, g.position.z)?.surface).toBe('road');
      const d = new THREE.Vector3(HOUSE_AT[0] - g.position.x, 0, HOUSE_AT[1] - g.position.z);
      expect(d.length()).toBeLessThan(130);
      expect(d.normalize().dot(g.forward)).toBeGreaterThan(0.97);
    }
  });

  it('visible sans obstacle de l’entrée de la rue jusqu’à l’arrivée', () => {
    const a = S('depart') + 24;
    const rays: { ray: THREE.Ray; far: number; tag: string }[] = [];
    for (let s = a; s < L; s += 8) for (const lat of [-3, 0, 3]) for (const y of [2.2, 3.4]) {
      const [x, z] = at(s, lat);
      for (const u of [-HOUSE.w * 0.4, 0, HOUSE.w * 0.4]) for (const h of [2.6, 6.4]) {
        const [hx, hz] = facing(u, HOUSE.back - 0.8);
        const o = new THREE.Vector3(x, y, z);
        const d = new THREE.Vector3(hx, h, hz).sub(o);
        rays.push({ ray: new THREE.Ray(o, d.clone().normalize()), far: d.length(), tag: `s=${s.toFixed(0)} lat=${lat} y=${y} u=${u.toFixed(1)} h=${h}` });
      }
    }
    const box = new THREE.Box3();
    const b = new THREE.Box3();
    for (const r of rays) box.expandByPoint(r.ray.origin).expandByPoint(r.ray.at(r.far + 2.5, new THREE.Vector3()));
    const hit = new THREE.Vector3();
    const bad = new Set<string>();
    const wall = new Set<string>(); // rayons qui touchent bien la façade, 2,5 m au plus derrière la cible
    eachTriangle((name, p, q, r) => {
      if (!b.setFromPoints([p, q, r]).intersectsBox(box)) return;
      for (const x of rays) {
        if (!x.ray.intersectTriangle(p, q, r, false, hit)) continue;
        const d = hit.distanceTo(x.ray.origin);
        if (d > x.far && d < x.far + 2.5) wall.add(x.tag);
        if (d < x.far) bad.add(`${name} ${hit.x.toFixed(0)},${hit.y.toFixed(1)},${hit.z.toFixed(0)} (${x.tag})`);
      }
    });
    console.log(`maison jaune : ${rays.length} rayons, ${bad.size} bouchés`);
    expect([...bad].slice(0, 8)).toEqual([]);
    expect(wall.size).toBe(rays.length);
  }, 120_000);
});

describe('Saint-Quentin — la basilique', () => {
  it('vrai tour : chevet, flanc sud puis tour ouest, sans quitter ses abords', () => {
    const [cx, cz] = nave(BASILICA.length / 2, 0);
    let swept = 0;
    let prev: number | null = null;
    let far = 0;
    for (let s = S('gouvernement'); s < S('nordet') + 60; s += 2) {
      const [x, z] = at(s);
      const a = Math.atan2(z - cz, x - cx);
      if (prev !== null) swept += Math.atan2(Math.sin(a - prev), Math.cos(a - prev));
      prev = a;
      far = Math.max(far, Math.hypot(x - cx, z - cz));
    }
    console.log(`tour de la basilique : ${((swept * 180) / Math.PI).toFixed(0)}°, au plus à ${far.toFixed(0)} m du centre de la nef`);
    expect(Math.abs(swept)).toBeGreaterThan((230 * Math.PI) / 180);
    expect(far).toBeLessThan(110);
    // chevet et tour frôlés de près, jamais touchés
    for (const u of [0, BASILICA.length]) {
      const d = toAxis(...nave(u, 0));
      expect(d).toBeGreaterThan(W + 2);
      expect(d).toBeLessThan(60);
    }
  });

  it('dépasse les toits, aucun gag à ses abords', () => {
    let roofs = 0;
    const [cx, cz] = nave(BASILICA.length / 2, 0);
    eachTriangle((name, p, q, r) => {
      if (Math.hypot(p.x - cx, p.z - cz) > BASILICA.length * 0.75 && /masonry|details/.test(name)) roofs = Math.max(roofs, p.y, q.y, r.y);
    });
    expect(roofs).toBeLessThan(BASILICA.eaves);
    const turd = new THREE.Box3().setFromObject(track.root.getObjectByName('crotte')!).getCenter(new THREE.Vector3());
    for (const [x, z] of [[cx, cz], HOUSE_AT, KIOSK.at]) expect(Math.hypot(turd.x - x, turd.z - z)).toBeGreaterThan(120);
  });
});

describe('Saint-Quentin — décor, parc et budgets', () => {
  it('rien sur la chaussée, la prairie ni l’allée du parking (de 12 cm à 5 m)', () => {
    const bad = new Set<string>();
    const lane = track.shortcuts![0].path;
    const seg = new THREE.Line3();
    const q = new THREE.Vector3();
    const near = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const seen = new Set<string>();
    eachTriangle((name, a, b, c) => {
      mid.copy(a).add(b).add(c).divideScalar(3);
      for (const p of [a, b, c, mid]) {
        if (p.y < 0.12 || p.y > 5) continue;
        const key = `${p.x.toFixed(1)},${p.z.toFixed(1)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const inLane = lane.some((l, j) => j + 1 < lane.length && seg.set(l, lane[j + 1]).closestPointToPoint(q.set(p.x, 0, p.z), true, near).distanceTo(q) < LANE.half - 0.1);
        const d = toAxis(p.x, p.z);
        let meadow = false;
        if (d > R && d < MEADOW - 0.2) {
          sp.lateralOf(p.x, p.z);
          const t = sp.lastS / L;
          meadow = t > FROM + 12 / L && t < TO - 12 / L;
        }
        if (inLane || d < R || meadow) bad.add(`${name} ${key} y=${p.y.toFixed(1)}`);
      }
    }, /^(terrain|itemBox|boostPads|ramps?|shortcut:|structures)/);
    expect([...bad].slice(0, 12)).toEqual([]);
  }, 120_000);

  it('parc : pelouse roulable un peu plus lente que le stabilisé, butée au bord', () => {
    const s = (FROM + (TO - FROM) * 0.4) * L;
    const g = (lat: number): number => track.sampleGround(...at(s, lat))?.speedMult ?? 0;
    expect(g(2)).toBe(1);
    expect(g(9)).toBeLessThan(1);
    expect(g(9)).toBeGreaterThan(0.8);
    const lat = (l: number): number => Math.abs(track.project(new THREE.Vector3(at(s, l)[0], 0, at(s, l)[1])).lateral);
    expect(lat(MEADOW - 1.5)).toBeLessThan(W - 0.9);
    expect(lat(MEADOW + 1.5)).toBeGreaterThan(W - 0.9);
  });

  it('budget : 70 maillages, 150 000 triangles, 10,5 Mo ; mode fluide', () => {
    let [meshes, tris, bytes] = [0, 0, 0];
    const seen = new Set<unknown>();
    track.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      meshes++;
      const g = o.geometry as THREE.BufferGeometry;
      const inst = o instanceof THREE.InstancedMesh ? o : null;
      if (inst) bytes += inst.instanceMatrix.array.byteLength + (inst.instanceColor?.array.byteLength ?? 0);
      // « :suite » redessine les mêmes sommets pour l'autre moitié du circuit
      if (!o.name.endsWith(':suite')) tris += ((g.index?.count ?? g.getAttribute('position').count) / 3) * (inst?.count ?? 1);
      for (const a of [...Object.values(g.attributes), g.index]) {
        if (!a || seen.has(a)) continue;
        seen.add(a);
        bytes += (a as THREE.BufferAttribute).array.byteLength;
      }
    });
    console.log(`Saint-Quentin : ${meshes} maillages, ${Math.round(tris)} triangles, ${(bytes / 1e6).toFixed(2)} Mo`);
    expect(meshes).toBeLessThan(70);
    expect(tris).toBeLessThan(150_000);
    expect(bytes / 1e6).toBeLessThanOrEqual(10.5);
    expect(fluidRule('passants:saintquentin')).toBe('everywhere');
    expect(fluidRule('saintquentin:details')).toBe('detail');
  });
});

describe('Saint-Quentin — raccourci et courses', () => {
  it.each([['normal', track], ['miroir', mirrorTrack(createTrack())]] as const)('allée du parking (%s) : gagne 1 à 1,8 s sans mur', (_n, t) => {
    const m = measureShortcut(t);
    console.log(`allée du parking : ${m.gain.toFixed(2)} s`);
    expect(m.cut).toMatchObject({ reached: true, wallHits: 0, respawns: 0 });
    expect(m.gain).toBeGreaterThan(1);
    expect(m.gain).toBeLessThan(1.8);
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
        const held = (k.cageTime ?? 0) > 0; // cage dorée : arrêt voulu par un objet
        still[j] = rm.raceTime > 3 && !held && !rm.racers[j].finished && Math.abs(k.speed) < 2 ? still[j] + T.FIXED_DT : 0;
        worst = Math.max(worst, still[j]);
      });
    }
    const laps = rm.racers.map((r) => r.finishTime / 3).sort((a, b) => a - b);
    console.log(`Saint-Quentin ${cc} : tour moyen ${(laps.reduce((a, b) => a + b) / laps.length).toFixed(1)} s, premier ${laps[0].toFixed(1)} s, dernier ${laps[laps.length - 1].toFixed(1)} s, arrêt max ${worst.toFixed(1)} s, replacements ${rm.karts.reduce((a, k) => a + k.respawnCount, 0)}`);
    expect(rm.racers.every((r) => r.finished)).toBe(true);
    expect(worst).toBeLessThan(5);
  }, 300_000);
});
