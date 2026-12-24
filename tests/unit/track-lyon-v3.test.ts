/**
 * Lyon — ville continue : bouches du tunnel dégagées, rangées mitoyennes hors de la piste et de l'eau, rues fermées, arbres
 * et passants derrière les murs, chaussée libre, panneau de la traboule visible, foule, budget de rendu de jour et de nuit.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack } from '../../src/track/cities/lyon';
import { triangleCount } from '../../src/track/props/lyon/kit';
import { TRABOULE, TUNNEL } from '../../src/track/props/lyon/layout';
import { mirrorTrack } from '../../src/track/variants/mirror';

const track = createTrack();
const sp = track.spline;
const L = track.length;
const W = track.wallHalfWidth;
const { ville } = track.lyon.decor;
track.root.updateMatrixWorld(true);
const inTunnel = (s: number): boolean => s > TUNNEL.s0 - 1 && s < TUNNEL.s1 + 1;
const pick = (root: THREE.Object3D, re: RegExp): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && re.test(o.name)) out.push(o as THREE.Mesh);
  });
  return out;
};

describe('Lyon — ville continue', () => {
  it('tunnel de la Croix-Rousse : rien ne bouche les deux bouches (défaut de la revue, 3 % du tour)', () => {
    const solids = pick(track.root, /^(terrain|structures|lyon:town)$/);
    // les deux faces comptent : le talus fautif n'était visible que d'un côté
    const mats = new Set(solids.map((m) => m.material as THREE.Material));
    for (const m of mats) m.side = THREE.DoubleSide;
    const ray = new THREE.Raycaster();
    const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
    for (const [s0, s1] of [[TUNNEL.s0 - 14, TUNNEL.s0 + 12], [TUNNEL.s1 - 12, TUNNEL.s1 + 14]])
      for (const lat of [-10, -5, 0, 5, 10])
        for (const h of [1.4, 3, 5]) {
          const [x0, z0] = ville.at(s0, lat);
          const [x1, z1] = ville.at(s1, lat);
          a.set(x0, sp.surfaceY(s0, 0) + h, z0);
          b.set(x1, sp.surfaceY(s1, 0) + h, z1).sub(a);
          ray.set(a, b.clone().normalize());
          ray.far = b.length();
          expect(ray.intersectObjects(solids, false).length, `s=${s0} lat=${lat} h=${h}`).toBe(0);
        }
    for (const m of mats) m.side = THREE.FrontSide;
  });

  it('plus de 450 immeubles mitoyens, hors de la piste et de l’eau, très peu isolés', () => {
    const { maisons } = ville;
    expect(maisons.length).toBeGreaterThan(450);
    for (const m of maisons) {
      const [c, s] = [Math.cos(m.yaw), Math.sin(m.yaw)];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const x = m.x + (c * u * m.w + s * v * m.d) * 0.44;
        const z = m.z + (-s * u * m.w + c * v * m.d) * 0.44;
        expect(ville.wet(x), m.cell).toBe(false);
        const loc = ville.locate(x, z);
        if (inTunnel(loc.s)) {
          if (Math.abs(loc.lat) < W + 1) expect(m.y, m.cell).toBeGreaterThan(9.4); // au-dessus de la voûte
        } else expect(Math.abs(loc.lat), `${m.cell} (${m.x.toFixed(0)}, ${m.z.toFixed(0)})`).toBeGreaterThan(W + 0.8);
      }
    }
    const alone = maisons.filter((m) => !maisons.some((o) => o !== m && Math.hypot(o.x - m.x, o.z - m.z) < (o.w + m.w) / 2 + 2));
    expect(alone.length / maisons.length).toBeLessThan(0.1);
  });

  it('bouchons, traboules et fresque : enseignes inventées présentes le long du Vieux-Lyon', () => {
    const old = ville.maisons.filter((m) => m.front && m.x < -90 && ville.sAt(m.x, m.z) > 840 && ville.sAt(m.x, m.z) < 1000);
    expect(old.filter((m) => m.cell.startsWith('bouchon') || m.cell === 'saintBrique').length).toBeGreaterThanOrEqual(4);
    expect(old.some((m) => m.cell === 'saintSafran' || m.cell === 'saintGalerie')).toBe(true);
    expect(ville.maisons.filter((m) => m.cell === 'fresque').length).toBe(1);
  });

  it('arbres et passants derrière les murs, hors de l’eau ; plus de 450 passants', () => {
    const e = new THREE.Vector3();
    let people = 0;
    for (const m of pick(track.root, /^passants/) as THREE.InstancedMesh[]) {
      people += m.count;
      for (let i = 0; i < m.count; i++) {
        e.fromArray(m.instanceMatrix.array, i * 16 + 12);
        expect(ville.dist(e.x, e.z), m.name).toBeGreaterThan(W + 0.7);
        if (ville.wet(e.x, -5.2)) throw new Error(`${m.name} dans l'eau (${e.x.toFixed(0)}, ${e.z.toFixed(0)})`);
      }
    }
    expect(people).toBeGreaterThan(450);
    const trees = Object.values(ville.trees).flat();
    expect(trees.length).toBeGreaterThan(180);
    for (const q of trees) {
      expect(ville.dist(q.x, q.z)).toBeGreaterThan(W + 1.8);
      expect(ville.wet(q.x)).toBe(false);
    }
  });

  it('rues fermées : le regard bute sur la ville ou la colline, hors ponts et fleuves', () => {
    const walls = pick(track.root, /^(lyon:town|structures|terrain)$/);
    const ray = new THREE.Raycaster();
    const [eye, dir] = [new THREE.Vector3(), new THREE.Vector3()];
    const holes: string[] = [];
    for (let s = 0; s < L; s += 10)
      for (const side of [-1, 1]) {
        if (inTunnel(s)) continue;
        const [x, z] = ville.at(s, side * (W + 1));
        const [x1, z1] = ville.at(s, side * (W + 2));
        ray.set(eye.set(x, sp.baseY(s) + 2.6, z), dir.set(x1 - x, 0, z1 - z).normalize());
        ray.far = 400;
        const hit = ray.intersectObjects(walls, false)[0];
        const reach = hit?.distance ?? 400;
        if (reach <= 120) continue;
        if (sp.baseY(s) > 3) continue; // depuis Fourvière, le panorama passe au-dessus des toits
        if ([0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1].some((f) => ville.wet(x + dir.x * reach * f, 11))) continue; // fleuve ou promenade du quai
        holes.push(`${s}${side > 0 ? 'D' : 'G'} ${reach.toFixed(0)}`);
      }
    expect(holes).toEqual([]);
  });

  it('rien au-dessus de la chaussée sous 6,8 m, hors tunnel, tremplins et portes de la traboule', () => {
    const bad = new Set<string>();
    const tri = new THREE.Triangle();
    const c = new THREE.Vector3();
    for (const mesh of pick(track.root, /^(structures|lyon:(town|lights|details:props))$/)) {
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.index;
      for (let i = 0; i + 2 < (idx ?? pos).count; i += 3) {
        [tri.a, tri.b, tri.c].forEach((v, j) => v.fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j));
        tri.getMidpoint(c);
        const { s, lat } = ville.locate(c.x, c.z);
        if (Math.abs(lat) > W - 0.8 || inTunnel(s)) continue;
        const h = Math.min(tri.a.y, tri.b.y, tri.c.y) - sp.surfaceY(s, lat);
        if (h < 0.3 || h > 6.8) continue;
        if (track.ramps.some((r) => Math.abs(sp.wrapDelta(s - track.project(r.position).t * L)) < 16)) continue;
        if (lat > 7 && s > TRABOULE.sA - 4 && s < TRABOULE.sB + 4) continue; // vantail et linteaux de la traboule, d'origine
        bad.add(`${mesh.name} s=${s.toFixed(0)} lat=${lat.toFixed(1)} h=${h.toFixed(1)}`);
      }
    }
    expect([...bad].slice(0, 8)).toEqual([]);
  }, 60_000);

  it('panneau de la traboule visible de la caméra, de 45 m à 8 m avant l’entrée, en normal et en miroir', () => {
    const sc = track.shortcuts![0];
    const sIn = sc.entryT * L;
    for (const [t, sg] of [[track, 1], [mirrorTrack(createTrack()), -1]] as const) {
      t.root.updateMatrixWorld(true);
      const post = new THREE.Vector3(sc.path[0].x * sg, sc.path[0].y + 3, sc.path[0].z);
      const walls = pick(t.root, /^(structures|lyon:town|passants)/);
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

  it('funiculaire animé sans quitter sa voie ; budget ≤ 170 k triangles et ≤ 50 maillages, nuit et miroir compris', () => {
    const car = track.root.getObjectByName('lyon:funiculaire') as THREE.Mesh;
    let top = -Infinity;
    for (let k = 0; k < 40; k++) {
      track.update(0.1, k * 0.75);
      top = Math.max(top, car.position.y);
      expect(car.position.y).toBeGreaterThan(track.lyon.heightField.heightAt(car.position.x, car.position.z));
    }
    expect(top).toBeGreaterThan(9);
    for (const root of [track.root, mirrorTrack(createTrack()).root, createTrack({ variant: 'night' }).root]) {
      expect(pick(root, /./).length).toBeLessThanOrEqual(50);
      expect(triangleCount(root)).toBeLessThanOrEqual(170_000);
    }
  });
});
