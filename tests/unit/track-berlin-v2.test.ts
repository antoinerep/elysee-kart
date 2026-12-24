/**
 * Berlin — ville continue : rangées mitoyennes hors de la piste et de la Spree, Kiez et sa cour, rues fermées, arbres et
 * passants derrière les murs, chaussée dégagée, panneau du raccourci visible, coupole de verre, tramway, budget de rendu.
 */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BERLIN_WALL_HALF_WIDTH, createTrack, type BerlinTrack } from '../../src/track/cities/berlin';
import { getTrackEntry } from '../../src/track/registry';
import { GATE_PIERS, KIEZ_FRONT } from '../../src/track/props/berlin/decor';
import { BERLIN } from '../../src/track/props/berlin/layout';
import { TIERGARTEN } from '../../src/track/props/berlin/ville';
import { inPolygon } from '../../src/track/props/common/occupancy';
import { mirrorTrack } from '../../src/track/variants/mirror';

const track: BerlinTrack = createTrack();
const sp = track.spline;
const L = track.length;
const W = BERLIN_WALL_HALF_WIDTH;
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

describe('Berlin — ville continue', () => {
  it('plus de 330 immeubles mitoyens et variés, hors de la piste et de la Spree', () => {
    const { maisons } = ville;
    expect(maisons.length).toBeGreaterThan(330);
    expect(new Set(maisons.map((m) => m.cell)).size).toBeGreaterThanOrEqual(18);
    for (const m of maisons) {
      const [c, s] = [Math.cos(m.rotY), Math.sin(m.rotY)];
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const x = m.x + (c * u * m.w + s * v * m.d) * 0.46;
        const z = m.z + (-s * u * m.w + c * v * m.d) * 0.46;
        expect(ville.dist(x, z)).toBeGreaterThan(W + 1);
        expect(ville.wet(x, z)).toBe(false);
      }
    }
    const alone = maisons.filter((m) => !maisons.some((o) => o !== m && Math.hypot(o.x - m.x, o.z - m.z) < (o.w + m.w) / 2 + 1.5));
    expect(alone.length / maisons.length).toBeLessThan(0.1);
  });

  it('Kiez : front bâti continu face à l’East Side Gallery, une seule ouverture (la cour)', () => {
    const fronts = ville.maisons
      .filter((m) => Math.abs(m.z - m.d / 2 - KIEZ_FRONT.z) < 1 && m.x > KIEZ_FRONT.x0 && m.x < KIEZ_FRONT.x1)
      .map((m) => [m.x - m.w / 2, m.x + m.w / 2])
      .sort((a, b) => a[0] - b[0]);
    expect(fronts.length).toBeGreaterThanOrEqual(16);
    const holes = fronts.slice(1).map((f, i) => [fronts[i][1], f[0]]).filter(([a, b]) => b - a > 0.3);
    expect(holes).toHaveLength(1);
    expect(Math.abs(holes[0][0] - KIEZ_FRONT.gap[0])).toBeLessThan(1);
    expect(Math.abs(holes[0][1] - KIEZ_FRONT.gap[1])).toBeLessThan(1);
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
    expect(ville.trees.length).toBeGreaterThan(250);
    for (const q of ville.trees) {
      expect(ville.dist(q.x, q.z)).toBeGreaterThan(W + 2.3);
      expect(ville.wet(q.x, q.z)).toBe(false);
    }
  });

  it('rues fermées : le regard bute sur la ville des deux côtés, à moins de 110 m hors parc et Spree', () => {
    const walls: THREE.Object3D[] = [];
    track.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && /Town|structures/.test(o.name)) walls.push(o);
    });
    const ray = new THREE.Raycaster();
    const eye = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const holes: string[] = [];
    let far = 0;
    let n = 0;
    for (let s = 0; s < L; s += 10)
      for (const side of [-1, 1]) {
        const [x, z] = ville.at(s, side * (W + 1));
        const [x1, z1] = ville.at(s, side * (W + 2));
        ray.set(eye.set(x, 6.5, z), dir.set(x1 - x, 0, z1 - z).normalize());
        ray.far = 330;
        n++;
        const hit = ray.intersectObjects(walls, false)[0];
        if (hit && hit.distance <= 110) continue;
        // vues ouvertes à dessein : le parc et le fil de la Spree (quais compris), fermés plus loin par la ville puis par l'horizon
        const reach = hit?.distance ?? 330;
        const open = [0.05, 0.1, 0.15, 0.2, 0.3, 0.5, 0.7].some((f) => {
          const [a, b] = [x + dir.x * reach * f, z + dir.z * reach * f];
          return ville.wet(a, b, 9) || inPolygon(TIERGARTEN, a, b);
        });
        if (open) continue;
        if (hit) far++;
        else holes.push(`${s}${side > 0 ? 'D' : 'G'}`);
      }
    expect(holes).toEqual([]);
    expect(far / n).toBeLessThan(0.03);
  });

  it('rien au-dessus de la chaussée sous 7,3 m, hors Porte et tremplin', () => {
    const bad = new Set<string>();
    const tri = new THREE.Triangle();
    const c = new THREE.Vector3();
    const e = new THREE.Matrix4();
    const gateS = sp.project(c.set(BERLIN.gate[0], 0, 0)).t * L;
    expect(GATE_PIERS).toHaveLength(6);
    track.root.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isMesh || /^(terrain|boostPads|skyline|berlinUBahn|shortcut)/.test(mesh.name) || mesh.name.endsWith(':lo')) return;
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
          const h = Math.min(tri.a.y, tri.b.y, tri.c.y) - sp.surfaceY(s, pr.lateral);
          if (h < 0.3 || h > 7.3) continue;
          if (Math.abs(sp.wrapDelta(s - gateS)) < 7 || Math.abs(sp.wrapDelta(s - track.features.rampT * L)) < 12) continue;
          bad.add(`${mesh.name} s=${s.toFixed(0)} lat=${pr.lateral.toFixed(1)} h=${h.toFixed(1)}`);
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
        if ((o as THREE.Mesh).isMesh && /Town|structures|Trees|passants/.test(o.name) && !o.name.endsWith(':lo')) walls.push(o);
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

  it('coupole de verre translucide, restaurant tournant, tramway en marche hors de la piste', () => {
    const { dome, resto, tram } = track.features.decor;
    const mat = dome.material as THREE.Material;
    expect(mat.transparent).toBe(true);
    expect(mat.opacity).toBeLessThan(0.6);
    expect(mat.depthWrite).toBe(false);
    const box = new THREE.Box3().setFromObject(dome);
    expect(box.max.y - box.min.y).toBeGreaterThan(12);
    track.update(0.016, 0);
    const [r0, z0] = [resto.rotation.y, tram.position.z];
    let moved = 0;
    for (let time = 1; time < 42; time++) {
      track.update(0.016, time);
      moved = Math.max(moved, Math.abs(tram.position.z - z0));
      for (const end of [-11, 11]) expect(ville.dist(tram.position.x, tram.position.z + end)).toBeGreaterThan(W + 2);
    }
    expect(moved).toBeGreaterThan(100);
    expect(resto.rotation.y).not.toBe(r0);
    expect(resto.position.y).toBeGreaterThan(80);
  });

  it('budget : ≤ 46 maillages et ≤ 170 k triangles, variante miroir comprise', () => {
    const mirror = getTrackEntry('berlin')?.create?.({ variant: 'mirror' });
    for (const root of [track.root, mirror?.root]) {
      if (!root) throw new Error('variante absente');
      const { calls, triangles } = renderStats(root);
      expect(calls).toBeLessThanOrEqual(46);
      expect(triangles).toBeLessThanOrEqual(170_000);
    }
  });
});
