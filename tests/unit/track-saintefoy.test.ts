/**
 * Sainte-Foy-lès-Lyon : plan non miroir, relief, grille et ligne de vue sur la maison du départ, chaussée dégagée, dangers
 * (fonctions pures du temps, absents en Conjugaison), raccourci du chantier, budgets, bots à toutes les cylindrées.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack, meta } from '../../src/track/cities/saintefoy';
import { LANE, ROAD_HALF_WIDTH as R, real, tAt, turn, WALL_HALF_WIDTH as W, type P2 } from '../../src/track/props/saintefoy/layout';
import { Bourg } from '../../src/track/props/saintefoy/bourg';
import { bouches, ouvertures, surRue } from '../../src/track/props/saintefoy/carrefours';
import { HOUSE, HOUSE_AT, onFacade } from '../../src/track/props/saintefoy/depart';
import { BASIN, CHAPEL } from '../../src/track/props/saintefoy/domaine';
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

/** Altitude de la piste au point le plus proche. */
const roadY = (x: number, z: number): number => {
  let [d, y] = [Infinity, 0];
  for (let i = 0; i < sp.n; i++) {
    const q = (sp.px[i] - x) ** 2 + (sp.pz[i] - z) ** 2;
    if (q < d) [d, y] = [q, sp.py[i]];
  }
  return y;
};

describe('Sainte-Foy — plan', () => {
  it('meta, registre, hors Grands Prix', () => {
    expect(meta).toMatchObject({ id: 'saintefoy', name: 'Sainte-Foy-lès-Lyon' });
    expect(getTrackEntry('saintefoy')?.create).toBeTruthy();
    expect(CUPS.some((c) => (c.tracks as readonly string[]).includes('saintefoy'))).toBe(false);
  });

  it('longueur 1,8 à 1,9 km, virages praticables', () => {
    expect(L).toBeGreaterThan(1800);
    expect(L).toBeLessThan(1900);
    const n = Math.round(4 / sp.ds);
    for (let i = 0; i < sp.n; i++) {
      const j = (i + n) % sp.n;
      const a = Math.acos(Math.min(1, sp.tx[i] * sp.tx[j] + sp.tz[i] * sp.tz[j]));
      expect(a / (n * sp.ds), `s=${(i * sp.ds).toFixed(0)}`).toBeLessThan(1 / 9);
    }
  });

  it('pas en miroir : nord = −z, est = +x ; grand virage à droite vers le domaine, chapelle à main droite', () => {
    expect(real(0, 100)[1]).toBeLessThan(0);
    expect(real(100, 0)[0]).toBeGreaterThan(0);
    const turnAt = (s: number): number => {
      const [i, j] = [s - 16, s + 16].map((x) => ((Math.round(x / sp.ds) % sp.n) + sp.n) % sp.n);
      return -sp.tz[i] * sp.tx[j] + sp.tx[i] * sp.tz[j];
    };
    expect(turnAt(S('coin'))).toBeGreaterThan(0.6);
    expect(turnAt(S('entree'))).toBeGreaterThan(0.6);
    expect(turnAt(S('angle'))).toBeGreaterThan(0.6);
    for (const [n, [x, z]] of [['chevet', CHAPEL], ['depart', HOUSE_AT]] as const) {
      const i = Math.round((n === 'chevet' ? S('chevet') : tAt(HOUSE_AT) * L) / sp.ds) % sp.n;
      expect((x - sp.px[i]) * -sp.tz[i] + (z - sp.pz[i]) * sp.tx[i], n).toBeGreaterThan(W);
    }
  });

  it('relief réel : presque plat, moins de 6 m en tout', () => {
    let [lo, hi, steep] = [Infinity, -Infinity, 0];
    for (let i = 0; i < sp.n; i++) {
      lo = Math.min(lo, sp.py[i]);
      hi = Math.max(hi, sp.py[i]);
      steep = Math.max(steep, Math.abs(sp.py[(i + 4) % sp.n] - sp.py[i]) / (4 * sp.ds));
    }
    console.log(`relief : ${(hi - lo).toFixed(1)} m, pente maximale ${(steep * 100).toFixed(0)} %`);
    expect(hi - lo).toBeLessThan(6);
    expect(steep).toBeLessThan(0.05);
  });

  it('rues voisines : aucun recouvrement, jamais de mur commun', () => {
    const k = Math.round(60 / sp.ds);
    let min = Infinity;
    for (let i = 0; i < sp.n; i += 2) for (let j = i + k; j < sp.n - Math.max(0, k - i); j += 2) min = Math.min(min, Math.hypot(sp.px[i] - sp.px[j], sp.pz[i] - sp.pz[j]));
    expect(min).toBeGreaterThan(2 * W + 6);
    expect(toAxis(...BASIN.at)).toBeGreaterThan(BASIN.r + W);
  });
});

describe('Sainte-Foy — la maison du départ', () => {
  it('douze places dans la rue, la maison devant à droite', () => {
    expect(track.gridSlots).toHaveLength(12);
    for (const g of track.gridSlots!) expect(track.sampleGround(g.position.x, g.position.z)?.surface).toBe('road');
  });

  it('visible sans obstacle, de la grille comme à la fin du tour', () => {
    const rays: { ray: THREE.Ray; far: number; tag: string }[] = [];
    const end = tAt(HOUSE_AT) * L;
    const s0 = end < L / 2 ? end : end - L;
    for (let s = s0 - 44; s < s0 - 6; s += 6) for (const lat of [-3, 0, 3]) {
      const [x, z] = at(s, lat);
      for (const u of [0.2, 0.5, 0.8]) for (const h of [HOUSE.eaves - 1.2]) {
        const [hx, hz] = onFacade(HOUSE.w * u, 0.5);
        const o = new THREE.Vector3(x, roadY(x, z) + 2.6, z);
        const d = new THREE.Vector3(hx, roadY(...HOUSE_AT) + h, hz).sub(o);
        rays.push({ ray: new THREE.Ray(o, d.clone().normalize()), far: d.length(), tag: `s=${s.toFixed(0)} lat=${lat} u=${u} h=${h}` });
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
    console.log(`maison du départ : ${rays.length} rayons, ${bad.size} bouchés, ${wall.size} sur la façade`);
    expect(bad.size, [...bad].slice(0, 8).join('\n')).toBeLessThan(rays.length * 0.05);
    expect(wall.size).toBeGreaterThan(rays.length * 0.9);
  }, 120_000);
});

describe('Sainte-Foy — décor et budgets', () => {
  it('rien sur la chaussée ni le passage du chantier (de 15 cm à 5 m au-dessus), terrain sous la route', () => {
    const bad = new Set<string>();
    const lane = track.shortcuts![0].path;
    const seg = new THREE.Line3();
    const near = new THREE.Vector3();
    const q = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const seen = new Set<string>();
    eachTriangle((name, a, b, c) => {
      mid.copy(a).add(b).add(c).divideScalar(3);
      for (const p of [a, b, c, mid]) {
        const key = `${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const d = toAxis(p.x, p.z);
        if (d < R) {
          const y = p.y - roadY(p.x, p.z);
          if (y > 0.3 && y < 5) bad.add(`${name} ${key} +${y.toFixed(2)}`);
          continue;
        }
        for (let j = 0; j + 1 < lane.length; j++) {
          seg.set(lane[j], lane[j + 1]);
          const t = Math.max(0, Math.min(1, ((p.x - lane[j].x) * (lane[j + 1].x - lane[j].x) + (p.z - lane[j].z) * (lane[j + 1].z - lane[j].z)) / Math.max(1e-6, seg.distanceSq())));
          seg.at(t, near);
          if (q.set(p.x - near.x, 0, p.z - near.z).length() < LANE.half - 0.15 && p.y - near.y > 0.3 && p.y - near.y < 5) bad.add(`passage ${name} ${key} +${(p.y - near.y).toFixed(2)}`);
        }
      }
    }, /^(terrain|itemBox|boostPads|ramps?|shortcut:|structures|dangers)/);
    expect([...bad].slice(0, 12)).toEqual([]);
  }, 240_000);

  it('carrefours : chaque vraie rue part de la piste sans coupure, fermée par des barrières', () => {
    const t = new Bourg(sp, () => 0.5);
    interface Spot { key: string; x: number; z: number; max: number; y: number; vert: boolean }
    const grid = new Map<string, Spot[]>();
    const spot = (key: string, [x, z]: P2, max: number): Spot => {
      const p = { key, x, z, max: roadY(x, z) + max, y: -Infinity, vert: false };
      const k = `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
      grid.set(k, [...(grid.get(k) ?? []), p]);
      return p;
    };
    const libre = (p: P2): boolean => lanePts.every((q) => Math.hypot(q.x - p[0], q.z - p[1]) > LANE.half + 2.2);
    const lanePts = track.shortcuts![0].path;
    const rues = bouches(t).filter((b) => b.st.ouvre === 'rue');
    expect(rues.length).toBeGreaterThanOrEqual(12);
    const lines: Spot[][] = [];
    for (const b of rues)
      for (const q of [-0.5, 0, 0.5]) {
        const line: Spot[] = [];
        for (let u = 0; u < Math.min(b.u1 + 40, b.long - 1); u += 0.5) {
          const p = surRue(b.axe, u, q * b.st.half);
          if (toAxis(...p) > R && libre(p)) line.push(spot(`rue s ${b.s0.toFixed(0)}-${b.s1.toFixed(0)} voie ${q} u ${u}`, p, 2.2));
        }
        lines.push(line);
      }
    const walls: Spot[][] = [];
    for (const c of [1, -1] as const)
      for (const [s0, s1] of ouvertures(t, c).filter(([p, q]) => rues.some((b) => b.c === c && b.s0 < q && b.s1 > p)))
        for (let s = s0 + 0.2; s < s1 - 0.2; s += 0.5)
          if (libre(t.at(s, c * 7.15))) walls.push([-0.15, 0, 0.15].flatMap((d) => [7.08, 7.15, 7.22].map((lat) => spot(`barrière s ${s.toFixed(1)} côté ${c}`, t.at(s + d, c * lat), 1.1))));
    const m = new THREE.Matrix4();
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const rgb = new THREE.Color();
    track.root.updateMatrixWorld(true);
    track.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.name.endsWith(':suite') || /^(itemBox|boostPads|ramps?|dangers|passants)/.test(o.name)) return;
      const g = o.geometry as THREE.BufferGeometry;
      const [pos, col] = [g.getAttribute('position'), g.getAttribute('color')];
      for (let k = 0; k < (o instanceof THREE.InstancedMesh ? o.count : 1); k++) {
        if (o instanceof THREE.InstancedMesh) o.getMatrixAt(k, m);
        else m.copy(o.matrixWorld);
        for (let i = 0; i + 2 < (g.index?.count ?? pos.count); i += 3) {
          const id = (c: number): number => (g.index ? g.index.getX(i + c) : i + c);
          for (let c = 0; c < 3; c++) v[c].fromBufferAttribute(pos, id(c)).applyMatrix4(m);
          const [a, b, c] = v;
          const det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
          if (Math.abs(det) < 1e-6) continue;
          for (let gx = Math.floor(Math.min(a.x, b.x, c.x) / 4); gx <= Math.max(a.x, b.x, c.x) / 4; gx++)
            for (let gz = Math.floor(Math.min(a.z, b.z, c.z) / 4); gz <= Math.max(a.z, b.z, c.z) / 4; gz++)
              for (const p of grid.get(`${gx},${gz}`) ?? []) {
                const e = ((b.z - c.z) * (p.x - c.x) + (c.x - b.x) * (p.z - c.z)) / det;
                const f = ((c.z - a.z) * (p.x - c.x) + (a.x - c.x) * (p.z - c.z)) / det;
                if (e < 0 || f < 0 || e + f > 1) continue;
                const y = e * a.y + f * b.y + (1 - e - f) * c.y;
                if (y <= p.y || y > p.max) continue;
                p.y = y;
                if (col) rgb.fromBufferAttribute(col, id(0));
                p.vert = o.name === 'terrain' || (!!col && rgb.g > rgb.r * 1.15 && rgb.g > rgb.b * 1.15);
              }
        }
      }
    });
    const bad = new Set<string>();
    for (const l of lines)
      l.forEach((p, i) => {
        // les séparateurs et panneaux de course sont en limite de piste
        const d = toAxis(p.x, p.z);
        if (d > 6.7 && d < 8.3) return;
        if (!Number.isFinite(p.y)) bad.add(`${p.key} : vide`);
        else if (p.vert) bad.add(`${p.key} : herbe`);
        else if (i && toAxis(l[i - 1].x, l[i - 1].z) > 8.3 && Math.abs(p.y - l[i - 1].y) > 0.2) bad.add(`${p.key} : marche ${(p.y - l[i - 1].y).toFixed(2)}`);
      });
    for (const w of walls) if (!w.some((p) => p.y - roadY(p.x, p.z) > 0.7)) bad.add(`${w[0].key} : ouverte`);
    expect([...bad].slice(0, 40)).toEqual([]);
  }, 240_000);

  it('budget : 90 maillages, 165 000 triangles, 10,5 Mo ; mode fluide', () => {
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
    console.log(`Sainte-Foy : ${meshes} maillages, ${Math.round(tris)} triangles, ${(bytes / 1e6).toFixed(2)} Mo`);
    expect(meshes).toBeLessThan(90);
    expect(tris).toBeLessThan(165_000);
    expect(bytes / 1e6).toBeLessThanOrEqual(10.5);
    expect(fluidRule('passants:saintefoy')).toBe('everywhere');
    expect(fluidRule('saintefoy:details')).toBe('detail');
  });

  it('dangers : fonctions pures du temps, toujours un passage libre, retirés en Conjugaison', () => {
    const obs = track.movingObstacles!;
    track.setRoadHazards!(true);
    const snap = (t: number): string => (track.stepObstacles!(t), obs.map((o) => `${o.position.x.toFixed(3)},${o.position.z.toFixed(3)}`).join(' '));
    const a = snap(12.3);
    snap(50);
    expect(snap(12.3)).toBe(a);
    for (let t = 0; t < 40; t += 0.25) {
      track.stepObstacles!(t);
      for (const o of obs) {
        if (o.position.x > 1e4) continue;
        const lat = sp.lateralOf(o.position.x, o.position.z);
        expect(Math.max(R + lat, R - lat) - o.radius).toBeGreaterThan(3.4);
      }
    }
    track.setRoadHazards!(false);
    track.stepObstacles!(5);
    expect(obs.every((o) => o.position.x > 1e4)).toBe(true);
    track.setRoadHazards!(true);
  });
});

describe('Sainte-Foy — raccourci et courses', () => {
  it.each([['normal', track], ['miroir', mirrorTrack(createTrack())]] as const)('passage du chantier (%s) : gagne 1 à 1,8 s sans mur', (_n, t) => {
    const m = measureShortcut(t);
    console.log(`passage du chantier : ${m.gain.toFixed(2)} s`);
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
    console.log(`Sainte-Foy ${cc} : tour moyen ${(laps.reduce((a, b) => a + b) / laps.length).toFixed(1)} s, premier ${laps[0].toFixed(1)} s, dernier ${laps[laps.length - 1].toFixed(1)} s, arrêt max ${worst.toFixed(1)} s, replacements ${rm.karts.reduce((a, k) => a + k.respawnCount, 0)}`);
    expect(rm.racers.every((r) => r.finished)).toBe(true);
    expect(worst).toBeLessThan(5);
  }, 300_000);
});
