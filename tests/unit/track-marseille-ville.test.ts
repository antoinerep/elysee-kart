/**
 * Marseille — ville continue : façades, arbres et passants derrière les murs, rues fermées côté terre, mer ouverte côté
 * corniche, trajectoires de vol plané sans obstacle (de la plus basse à la plus haute), panneau du raccourci visible.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Difficulty, KartInput } from '../../src/core/types';
import { Kart } from '../../src/physics/Kart';
import { FIXED_DT } from '../../src/physics/tuning';
import { createTrack, type MarseilleTrack } from '../../src/track/cities/marseille';
import { AUFFES_FLIGHT } from '../../src/track/props/marseille/flight';
import { mirrorTrack } from '../../src/track/variants/mirror';

const track: MarseilleTrack = createTrack();
const sp = track.spline;
const L = track.length;
const W = track.wallHalfWidth;
const S0 = track.features.rampT * L;
const { ville } = track.features.decor;
const { stairs } = track.features;
track.root.updateMatrixWorld(true);

/** Décor posé hors de la chaussée (la piste, les pièces et l'horizon sont jugés ailleurs). */
const SKIP = /^(terrain|boostPads|skyline|marseille:(water|gulls)|shortcut)/;

/** Triangles du décor (monde), instances comprises. */
function eachTriangle(root: THREE.Object3D, skip: RegExp, fn: (t: THREE.Triangle, name: string) => void): void {
  const tri = new THREE.Triangle();
  const m = new THREE.Matrix4();
  root.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh || skip.test(mesh.name) || mesh.name.endsWith(':lo')) return;
    const pos = mesh.geometry.getAttribute('position');
    const idx = mesh.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
      m.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) {
        const e = new THREE.Matrix4();
        mesh.getMatrixAt(k, e);
        m.multiply(e);
      }
      for (let i = 0; i + 2 < n; i += 3) {
        [tri.a, tri.b, tri.c].forEach((v, j) => v.fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j).applyMatrix4(m));
        fn(tri, mesh.name);
      }
    }
  });
}

/** Positions du kart en l'air, toutes cylindrées, postures, lignes d'entrée et braquages. */
function flights(): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const p = track.centerline.getPointAt((S0 - 40) / L);
  const pr = track.project(p);
  const f = pr.tangent.clone();
  for (const cc of ['50cc', '150cc', 'elysee'] as Difficulty[])
    for (const lat of [-7.5, -3.5, 0, 3.5, 7.5])
      for (const steer of [-1, -0.35, 0, 0.35, 1])
        for (const posture of [-1, 0, 1]) {
          const k = new Kart(track, { difficulty: cc });
          k.reset(new THREE.Vector3(p.x - f.z * lat, p.y, p.z + f.x * lat), Math.atan2(f.x, f.z));
          k.velocity.copy(f).multiplyScalar(k.vmax * 1.15);
          const inp: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
          let flown = false;
          for (let i = 0; i < 120 * 8; i++) {
            if (k.gliding) {
              inp.steer = steer;
              inp.drift = posture === 1;
              inp.brake = posture === -1 ? 1 : 0;
            }
            k.step(FIXED_DT, inp);
            if (k.airborne && k.respawnTime <= 0) {
              flown = true;
              if (i % 6 === 0) out.push(k.position.clone());
            } else if (flown) break;
          }
        }
  return out;
}

describe('Marseille — ville continue', () => {
  it('plus de 500 maisons mitoyennes, aucune sur la piste, dans l’eau ou dans les escaliers', () => {
    const { maisons } = ville;
    expect(maisons.length).toBeGreaterThan(500);
    expect(new Set(maisons.map((m) => m.cell)).size).toBeGreaterThanOrEqual(14);
    for (const m of maisons) {
      const [c, s] = [Math.cos(m.yaw), Math.sin(m.yaw)];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const x = m.x + (c * u * m.w + s * v * m.d) * 0.46;
        const z = m.z + (-s * u * m.w + c * v * m.d) * 0.46;
        expect(ville.dist(x, z)).toBeGreaterThan(W + 0.9);
        expect(track.features.terrain.isWater(x, z)).toBe(false);
        if (x > stairs.x0 && x < stairs.x1) expect(Math.abs(z - stairs.z)).toBeGreaterThan(stairs.half + 0.9);
      }
    }
    // mitoyenneté : au moins neuf maisons sur dix touchent une voisine
    const alone = maisons.filter((m) => !maisons.some((o) => o !== m && Math.hypot(o.x - m.x, o.z - m.z) < (o.w + m.w) / 2 + 1.5));
    expect(alone.length / maisons.length).toBeLessThan(0.1);
  });

  it('arbres et passants derrière les murs ; foule de port, corniche et Panier', () => {
    const e = new THREE.Vector3();
    let people = 0;
    track.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isInstancedMesh || !m.name.startsWith('passants')) return;
      people += m.count;
      for (let i = 0; i < m.count; i++) {
        e.fromArray(m.instanceMatrix.array, i * 16 + 12);
        expect(ville.dist(e.x, e.z), m.name).toBeGreaterThan(W + 0.7);
      }
    });
    expect(people).toBeGreaterThan(300);
    for (const [kind, list] of Object.entries(ville.trees)) {
      expect(list.length, kind).toBeGreaterThan(8);
      for (const q of list) expect(ville.dist(q.x, q.z), kind).toBeGreaterThan(W + 1.4);
    }
  });

  it('arbres plantés : le pied touche le sol affiché', () => {
    const ground = track.root.getObjectByName('terrain')!;
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const from = new THREE.Vector3();
    const flying: string[] = [];
    for (const [kind, list] of Object.entries(ville.trees))
      for (const q of list) {
        ray.set(from.set(q.x, q.y + 30, q.z), down);
        const hit = ray.intersectObject(ground, false)[0];
        // jamais en l'air ; un pied un peu enterré ne se voit pas
        if (!hit || q.y - hit.point.y > 0.7 || q.y - hit.point.y < -2) flying.push(`${kind} (${q.x.toFixed(0)}, ${q.z.toFixed(0)}) ${hit ? (q.y - hit.point.y).toFixed(1) : 'vide'}`);
      }
    expect(flying).toEqual([]);
  });

  it('rues fermées : côté terre, une façade ou un monument à moins de 90 m à 97 % des abscisses', () => {
    let seen = 0;
    let n = 0;
    const gaps: string[] = [];
    const blocks = ville.maisons;
    const heroes: ReadonlyArray<readonly [number, number, number]> = [[-86, 196, 34], [-330, -214, 34], [-293, -79, 28], [-425, -98, 30], [-250, 6, 32], [-184, 140, 22], [-148, 150, 22], [-163, 72, 26]]; // … murs peints de la montée, boulodrome
    // vues ouvertes, fermées plus loin : Canebière (les Réformés), belvédère de la 2e épingle, esplanade du fort
    const vistas: ReadonlyArray<readonly [number, number]> = [[8, 38], [452, 532], [1070, 1085]];
    for (let s = 0; s < L; s += 5) {
      if (vistas.some(([a, b]) => s >= a && s <= b)) continue;
      for (const side of [-1, 1]) {
        // mer, port et passe : ouverts à dessein
        let open = false;
        let hit = false;
        for (let r = W + 1; r < 90 && !hit; r += 1.5) {
          const [x, z] = ville.at(s, side * r);
          if (track.features.terrain.isWater(x, z)) open = true;
          hit = heroes.some(([a, b, c]) => Math.hypot(a - x, b - z) < c) || blocks.some((m) => Math.abs(m.x - x) < 9 && Math.abs(m.z - z) < 9 && Math.hypot(m.x - x, m.z - z) < 7);
          if (open) break;
        }
        if (open) continue;
        n++;
        if (hit) seen++;
        else gaps.push(`${s}${side > 0 ? 'D' : 'G'}`);
      }
    }
    expect(seen / n, gaps.join(' ')).toBeGreaterThan(0.97);
  });

  it('corniche : rien au-dessus du muret côté mer, de la fin des villas au pont de la passe', () => {
    let high = 0;
    eachTriangle(track.root, SKIP, (t, name) => {
      const x = Math.min(t.a.x, t.b.x, t.c.x);
      const z = (t.a.z + t.b.z + t.c.z) / 3;
      if (z < -14 || z > 236 || x > -375 || x < -470 || /passants|gold|structures|sailboats/.test(name)) return;
      if (Math.max(t.a.y, t.b.y, t.c.y) > sp.baseY(ville.sAt(-360, z)) + 2) high++;
    });
    expect(high).toBe(0);
  });

  it('rien au-dessus de la chaussée sous 7,3 m, hors portiques et tremplins', () => {
    const bad: string[] = [];
    const c = new THREE.Vector3();
    eachTriangle(track.root, SKIP, (t, name) => {
      t.getMidpoint(c);
      const loc = ville.locate(c.x, c.z);
      if (Math.abs(loc.lat) > W - 0.8) return;
      const h = Math.min(t.a.y, t.b.y, t.c.y) - sp.surfaceY(loc.s, loc.lat);
      if (h < 0.3 || h > 7.3) return;
      if (track.ramps.some((_, i) => Math.abs(sp.wrapDelta(loc.s - [track.features.rampT, track.features.smallRampT][i] * L)) < 12)) return;
      bad.push(`${name} s=${loc.s.toFixed(0)} lat=${loc.lat.toFixed(1)} h=${h.toFixed(1)} (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) aire ${t.getArea().toFixed(1)}`);
    });
    expect([...new Set(bad)].slice(0, 8)).toEqual([]);
  });

  it('vol plané : aucune trajectoire, de la plus basse à la plus haute, ne rencontre le décor', () => {
    const pts = flights();
    expect(pts.length).toBeGreaterThan(3000);
    const alt = pts.map((q) => q.y - sp.baseY(S0));
    // eslint-disable-next-line no-console
    console.info(`[marseille] ${pts.length} positions de vol, altitudes ${Math.min(...alt).toFixed(1)} à ${Math.max(...alt).toFixed(1)} m`);
    const CELL = 4;
    const grid = new Map<string, THREE.Vector3[]>();
    for (const q of pts) {
      const c = q.clone().setY(q.y + 0.9);
      const key = `${Math.floor(c.x / CELL)},${Math.floor(c.z / CELL)}`;
      const l = grid.get(key);
      if (l) l.push(c);
      else grid.set(key, [c]);
    }
    const near = new THREE.Vector3();
    const hits = new Set<string>();
    eachTriangle(track.root, SKIP, (t, name) => {
      const [x0, x1] = [Math.min(t.a.x, t.b.x, t.c.x) - 1, Math.max(t.a.x, t.b.x, t.c.x) + 1];
      const [z0, z1] = [Math.min(t.a.z, t.b.z, t.c.z) - 1, Math.max(t.a.z, t.b.z, t.c.z) + 1];
      if (x1 < -400 || x0 > -320 || z1 < -20 || z0 > 150) return;
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
        for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++)
          for (const q of grid.get(`${i},${k}`) ?? []) {
            t.closestPointToPoint(q, near);
            const loc = ville.locate(near.x, near.z);
            // le tremplin lui-même, les murets et la chaussée (sol de conduite)
            if (near.distanceTo(q) < 0.8 && !(Math.abs(loc.lat) < W + 0.7 && near.y < sp.baseY(loc.s) + 2.2)) hits.add(`${name} (${near.x.toFixed(0)}, ${near.y.toFixed(1)}, ${near.z.toFixed(0)})`);
          }
    });
    expect([...hits].slice(0, 12)).toEqual([]);
    // et rien ne dépasse la chaussée de part et d'autre, hors portique et manches à air
    for (const m of ville.maisons) expect(ville.underFlight(m.x, m.z)).toBe(false);
    expect(AUFFES_FLIGHT.halfWidth).toBeLessThan(31);
  }, 60_000);

  it('panneau du raccourci visible de la caméra, de 45 m à 8 m avant l’entrée, en normal et en miroir', () => {
    const sc = track.shortcuts![0];
    const sIn = sc.entryT * L;
    for (const t of [track, mirrorTrack(createTrack())]) {
      t.root.updateMatrixWorld(true);
      const sg = t.root === track.root ? 1 : -1;
      const goal = sc.path[0].clone();
      const post = new THREE.Vector3((goal.x + 2) * sg, goal.y + 3.4, goal.z);
      const walls: THREE.Object3D[] = [];
      t.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && /town|structures|planes|pines|palms|passants/.test(o.name) && !o.name.endsWith(':lo')) walls.push(o);
      });
      const ray = new THREE.Raycaster();
      const p = new THREE.Vector3();
      const tan = new THREE.Vector3();
      const r = new THREE.Vector3();
      for (let d = 45; d >= 8; d -= 6) {
        sp.frameAt(sIn - d - 6, p, tan, r);
        const eye = new THREE.Vector3(p.x * sg, sp.surfaceY(sIn - d, 0) + 3.2, p.z);
        const dir = post.clone().sub(eye);
        ray.set(eye, dir.clone().normalize());
        ray.far = dir.length() - 1;
        const hit = ray.intersectObjects(walls, false)[0];
        expect(hit ? `${hit.object.name} à ${hit.distance.toFixed(0)} m (${d} m)` : '').toBe('');
      }
    }
  });
});
