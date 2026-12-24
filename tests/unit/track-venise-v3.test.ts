/**
 * Venise — ville continue : canaux visibles depuis la piste, rangées mitoyennes hors de la piste et de l'eau, bateaux et pieux
 * dans l'eau, passants derrière les murs, rues fermées, chaussée libre, panneau de la calle visible, budget de rendu.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTrack } from '../../src/track/cities/venise';
import { triCountOf } from '../../src/track/props/venise/kit';
import { waterDist } from '../../src/track/props/venise/layout';
import { mirrorTrack } from '../../src/track/variants/mirror';

const track = createTrack();
const sp = track.spline;
const L = track.length;
const W = track.wallHalfWidth;
const { decor, bridgeCrests, gap } = track.features;
const { ville } = decor;
track.root.updateMatrixWorld(true);
const pick = (root: THREE.Object3D, re: RegExp): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && re.test(o.name)) out.push(o as THREE.Mesh);
  });
  return out;
};

describe('Venise — ville continue', () => {
  it('l’eau borde la piste sur plus de 500 m, derrière un garde-corps à la place exacte du mur', () => {
    expect(decor.waterSides.reduce((n, w) => n + w.s1 - w.s0, 0)).toBeGreaterThan(500);
    const walls = pick(track.root, /^structures/);
    const ray = new THREE.Raycaster();
    const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const { s0, s1, side } of decor.waterSides)
      for (let s = s0 + 3; s < s1 - 3; s += 7) {
        sp.frameAt(s, p, t, r);
        const eye = p.clone().addScaledVector(r, side * (W - 2)).setY(sp.surfaceY(s, side * W) + 0.8);
        ray.set(eye, r.clone().multiplyScalar(side));
        ray.far = 3;
        const hit = ray.intersectObjects(walls, false)[0];
        expect(hit?.distance ?? 9, `garde-corps à s=${s.toFixed(0)}`).toBeCloseTo(2, 0);
      }
  });

  it('plus de 400 maisons mitoyennes, hors de la piste et de l’eau, très peu isolées', () => {
    const { maisons } = ville;
    expect(maisons.length).toBeGreaterThan(400);
    expect(maisons.filter((m) => m.wet).length).toBeGreaterThan(120);
    for (const m of maisons) {
      for (const [px, pz] of m.lot) {
        // coins rentrés de 10 %
        const [x, z] = [px + (m.x - px) * 0.1, pz + (m.z - pz) * 0.1];
        const at = `${m.cell} (${m.x.toFixed(0)}, ${m.z.toFixed(0)})`;
        expect(waterDist(x, z), at).toBeGreaterThan(m.wet ? -1.6 : -0.1); // façades de canal : les pieds dans l'eau
        expect(ville.dist(x, z), at).toBeGreaterThan(W + 0.8);
      }
    }
    const alone = maisons.filter((m) => !maisons.some((o) => o !== m && Math.hypot(o.x - m.x, o.z - m.z) < (o.w + m.w) / 2 + 3));
    expect(alone.length / maisons.length).toBeLessThan(0.1);
  });

  it('passants et arbres derrière les murs ; plus de 450 passants', () => {
    const e = new THREE.Vector3();
    let people = 0;
    for (const m of pick(track.root, /^(passants|veniseTrees)/) as THREE.InstancedMesh[]) {
      if (m.name.startsWith('passants')) people += m.count;
      for (let i = 0; i < m.count; i++) {
        e.fromArray(m.instanceMatrix.array, i * 16 + 12);
        expect(ville.dist(e.x, e.z), m.name).toBeGreaterThan(W + 0.7);
      }
    }
    expect(people).toBeGreaterThan(450);
  });

  it('rues fermées : le regard bute sur la ville, hors ponts, canaux et lagune', () => {
    const walls = pick(track.root, /^(venise:town|structures|terrain)/);
    const ray = new THREE.Raycaster();
    const [eye, dir] = [new THREE.Vector3(), new THREE.Vector3()];
    const holes: string[] = [];
    for (let s = 0; s < L; s += 10)
      for (const side of [-1, 1]) {
        const [x, z] = ville.at(s, side * (W + 1));
        const [x1, z1] = ville.at(s, side * (W + 2));
        ray.set(eye.set(x, sp.baseY(s) + 2.6, z), dir.set(x1 - x, 0, z1 - z).normalize());
        ray.far = 400;
        const reach = ray.intersectObjects(walls, false)[0]?.distance ?? 400;
        if (reach <= 120) continue;
        if ([0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1].some((f) => waterDist(x + dir.x * reach * f, z + dir.z * reach * f) < 0)) continue;
        holes.push(`${s}${side > 0 ? 'D' : 'G'} ${reach.toFixed(0)}`);
      }
    expect(holes).toEqual([]);
  });

  it('rien au-dessus de la chaussée sous 6,5 m, hors ponts et grand saut', () => {
    const bad = new Set<string>();
    const tri = new THREE.Triangle();
    const c = new THREE.Vector3();
    for (const mesh of pick(track.root, /^(structures|venise:town)/)) {
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.index;
      for (let i = 0; i + 2 < (idx ?? pos).count; i += 3) {
        [tri.a, tri.b, tri.c].forEach((v, j) => v.fromBufferAttribute(pos, idx ? idx.getX(i + j) : i + j));
        tri.getMidpoint(c);
        const lat = sp.lateralOf(c.x, c.z);
        if (Math.abs(lat) > W - 0.8) continue;
        const s = track.project(c).t * L;
        const h = Math.min(tri.a.y, tri.b.y, tri.c.y) - sp.surfaceY(s, lat);
        if (h < 0.3 || h > 6.5) continue;
        if (bridgeCrests.some((b) => Math.abs(sp.wrapDelta(s - b)) < 32) || (s > gap[0] - 16 && s < gap[1] + 4)) continue;
        if (track.ramps.some((q) => Math.abs(sp.wrapDelta(s - track.project(q.position).t * L)) < 16)) continue;
        if (c.x > 98 && c.x < 106 && c.z > 82 && c.z < 88 && h > 4) continue; // angle du palais des Doges, d'origine : au-dessus du muret
        bad.add(`${mesh.name} s=${s.toFixed(0)} lat=${lat.toFixed(1)} h=${h.toFixed(1)}`);
      }
    }
    expect([...bad].slice(0, 8)).toEqual([]);
  }, 60_000);

  it('panneau de la calle visible de la caméra, de 45 m à 8 m avant l’entrée, en normal et en miroir', () => {
    const sc = track.shortcuts![0];
    const sIn = sc.entryT * L;
    for (const [t, sg] of [[track, 1], [mirrorTrack(createTrack()), -1]] as const) {
      t.root.updateMatrixWorld(true);
      const post = new THREE.Vector3(sc.path[0].x * sg, sc.path[0].y + 3, sc.path[0].z);
      const walls = pick(t.root, /^(structures|venise:town|passants|veniseTrees)/);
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

  it('budget ≤ 170 k triangles et ≤ 50 maillages, miroir compris', () => {
    for (const root of [track.root, mirrorTrack(createTrack()).root]) {
      expect(pick(root, /./).length).toBeLessThanOrEqual(50);
      let n = 0;
      for (const m of pick(root, /^(?!.*:suite$)/)) n += triCountOf(m.geometry) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
      expect(n).toBeLessThanOrEqual(170_000);
    }
  });
});
