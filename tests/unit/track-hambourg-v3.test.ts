/**
 * Hambourg — ville continue : rangées mitoyennes hors de la piste et de l'eau, entrepôts au bord des canaux, rues fermées, arbres
 * et passants derrière les murs, chaussée dégagée, panneau du raccourci visible, parapluies sous la pluie, budget de rendu.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WALL_HALF_WIDTH, WATER_RECTS, createTrack, type HambourgTrack } from '../../src/track/cities/hambourg';
import { YARD, rect } from '../../src/track/props/hambourg/ville';
import { inPolygon } from '../../src/track/props/common/occupancy';
import { mirrorTrack } from '../../src/track/variants/mirror';

const track: HambourgTrack = createTrack();
const sp = track.spline;
const L = track.length;
const W = WALL_HALF_WIDTH;
const { ville } = track.features.decor;
track.root.updateMatrixWorld(true);

function renderStats(root: THREE.Object3D): { calls: number; triangles: number } {
  let calls = 0;
  let triangles = 0;
  root.traverse((o) => {
    if ((o as THREE.Sprite).isSprite) {
      calls++;
      triangles += 2;
      return;
    }
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry;
    const tri = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    const inst = o instanceof THREE.InstancedMesh ? o.count : 1;
    if (inst > 0 && tri > 0) {
      calls++;
      if (!o.name.endsWith(':suite')) triangles += tri * inst; // la seconde plage (cullByRange) partage la géométrie déjà comptée
    }
  });
  return { calls, triangles };
}

describe('Hambourg — ville continue', () => {
  it('plus de 230 immeubles mitoyens et variés, hors de la piste et de l’eau', () => {
    const { maisons } = ville;
    expect(maisons.length).toBeGreaterThan(230);
    expect(new Set(maisons.map((m) => m.cell)).size).toBeGreaterThanOrEqual(22);
    for (const m of maisons) {
      const [c, s] = [Math.cos(m.rotY), Math.sin(m.rotY)];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const x = m.x + (c * u * m.w + s * v * m.d) * 0.46;
        const z = m.z + (-s * u * m.w + c * v * m.d) * 0.46;
        expect(ville.dist(x, z), `${m.cell} (${m.x.toFixed(0)}, ${m.z.toFixed(0)})`).toBeGreaterThan(W + 1);
        expect(ville.wet(x, z), `${m.cell} (${m.x.toFixed(0)}, ${m.z.toFixed(0)})`).toBe(false);
      }
    }
    const alone = maisons.filter((m) => !maisons.some((o) => o !== m && Math.hypot(o.x - m.x, o.z - m.z) < (o.w + m.w) / 2 + 1.5));
    expect(alone.length / maisons.length).toBeLessThan(0.1);
  });

  it('Speicherstadt : entrepôts mitoyens sur les deux rives de chaque canal, de part et d’autre de la piste', () => {
    for (const r of [WATER_RECTS.canal1, WATER_RECTS.canal2])
      for (const [front, dir] of [[r.z0, -1], [r.z1, 1]] as const) {
        const row = ville.maisons.filter((m) => m.cell.startsWith('speicher') && Math.abs(m.z - dir * (m.d / 2) - front) < 1 && Math.abs(Math.cos(m.rotY)) > 0.99);
        const covered = row.filter((m) => m.x > 170).reduce((a, m) => a + m.w, 0);
        expect(covered, `rive z = ${front}, est`).toBeGreaterThan(150);
        expect(row.some((m) => m.x < 125), `rive z = ${front}, ouest`).toBe(true);
      }
  });

  it('arbres et passants derrière les murs, hors de l’eau ; plus de 500 passants', () => {
    const e = new THREE.Vector3();
    let people = 0;
    track.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isInstancedMesh || !m.name.startsWith('passants')) return;
      people += m.count;
      for (let i = 0; i < m.count; i++) {
        e.fromArray(m.instanceMatrix.array, i * 16 + 12);
        expect(ville.dist(e.x, e.z), m.name).toBeGreaterThan(W + 0.7);
        expect(ville.wet(e.x, e.z), m.name).toBe(false);
      }
    });
    expect(people).toBeGreaterThan(500);
    expect(ville.trees.length).toBeGreaterThan(80);
    for (const q of ville.trees) {
      expect(ville.dist(q.x, q.z)).toBeGreaterThan(W + 2.3);
      expect(ville.wet(q.x, q.z)).toBe(false);
    }
  });

  it('rues fermées : le regard bute sur la ville à moins de 110 m, hors port, promenade, Elbe et pont', () => {
    const walls: THREE.Object3D[] = [];
    track.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && /Town|structures|containers|elbphi-high/.test(o.name)) walls.push(o);
    });
    const ray = new THREE.Raycaster();
    const eye = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const holes: string[] = [];
    for (let s = 0; s < L; s += 10)
      for (const side of [-1, 1]) {
        const [x, z] = ville.at(s, side * (W + 1));
        const [x1, z1] = ville.at(s, side * (W + 2));
        if (sp.surfaceY(s, 0) > 2) continue; // sur le pont, la vue passe au-dessus des toits
        ray.set(eye.set(x, 4.5, z), dir.set(x1 - x, 0, z1 - z).normalize());
        ray.far = 330;
        const hit = ray.intersectObjects(walls, false)[0];
        if (hit && hit.distance <= 110) continue;
        const reach = hit?.distance ?? 330;
        if ([0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 0.7, 1].some((f) => ville.wet(x + dir.x * reach * f, z + dir.z * reach * f, 6) || inPolygon(rect(YARD.x0, YARD.z0, YARD.x1, YARD.z1), x + dir.x * reach * f, z + dir.z * reach * f))) continue;
        holes.push(`${s}${side > 0 ? 'D' : 'G'} ${reach.toFixed(0)}`);
      }
    expect(holes).toEqual([]);
  });

  it('rien au-dessus de la chaussée sous 6,8 m, hors engins du port, haubans et portique de départ', () => {
    const bad = new Set<string>();
    const tri = new THREE.Triangle();
    const c = new THREE.Vector3();
    const e = new THREE.Matrix4();
    track.root.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isMesh || /^(terrain|boostPads|skyline|shortcut|drawbridge|straddle|rain)/.test(mesh.name) || mesh.name.endsWith(':lo')) return;
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.index;
      for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
        const m = mesh.matrixWorld.clone();
        if (mesh.isInstancedMesh) {
          mesh.getMatrixAt(k, e);
          m.multiply(e);
          if (ville.dist(m.elements[12], m.elements[14]) > W + 8) continue;
        }
        for (let i = 0; i + 2 < (idx ? idx.count : pos.count); i += 3) {
          [tri.a, tri.b, tri.c].forEach((v, j) => v.fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j).applyMatrix4(m));
          tri.getMidpoint(c);
          if (ville.dist(c.x, c.z) > W - 0.8) continue;
          const pr = sp.project(c);
          const s = pr.t * L;
          const lat = pr.lateral;
          const h = Math.min(tri.a.y, tri.b.y, tri.c.y) - sp.surfaceY(s, pr.lateral);
          if (h < 0.3 || h > (mesh.name === 'neon' ? 6 : 6.8)) continue; // guirlandes : ≥ 6,5 m
          if (track.ramps.some((r) => Math.abs(sp.wrapDelta(s - track.project(r.position).t * L)) < 16)) continue;
          if (track.features.gantryLegs.some((g) => { const q = track.movingObstacles![g].position; return Math.hypot(q.x - c.x, q.z - c.z) < 7; })) continue;
          if (sp.surfaceY(s, 0) > 0.7 || (s > 1300 && s < 1325) || (h > 5 && Math.abs(sp.wrapDelta(s)) < 2)) continue; // haubans, portique de départ
          bad.add(`${mesh.name} s=${s.toFixed(0)} lat=${lat.toFixed(1)} h=${h.toFixed(1)}`);
        }
      }
    });
    expect([...bad].slice(0, 8)).toEqual([]);
  }, 60_000);

  it('panneau du raccourci visible de la caméra, de 45 m à 8 m avant l’entrée, en normal et en miroir', () => {
    const sc = track.shortcuts![0];
    const sIn = sc.entryT * L;
    for (const [t, sg] of [[track, 1], [mirrorTrack(createTrack()), -1]] as const) {
      t.root.updateMatrixWorld(true);
      const goal = sc.path[0];
      const post = new THREE.Vector3((goal.x + 2) * sg, goal.y + 3.4, goal.z);
      const walls: THREE.Object3D[] = [];
      t.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && /Town|structures|Trees|containers|passants/.test(o.name) && !o.name.endsWith(':lo')) walls.push(o);
      });
      expect(walls.length).toBeGreaterThan(10);
      const ray = new THREE.Raycaster();
      const [p, tan, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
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

  it('pluie : parapluies dans la foule ; budget ≤ 170 k triangles et ≤ 70 maillages en normal, miroir et pluie', () => {
    const rain = createTrack({ variant: 'rain' });
    let umbrellas = 0;
    rain.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.name.startsWith('passants') && m.geometry.getAttribute('iUmb')) umbrellas++;
    });
    expect(umbrellas).toBe(5);
    for (const root of [track.root, mirrorTrack(createTrack()).root, rain.root]) {
      const { calls, triangles } = renderStats(root);
      expect(calls).toBeLessThanOrEqual(70);
      expect(triangles).toBeLessThanOrEqual(170_000);
    }
  });
});
