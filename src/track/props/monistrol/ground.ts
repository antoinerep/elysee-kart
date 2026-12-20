/**
 * Monistrol — chaussée pavée sur tout le tracé (retour PO : « mets un circuit pavé »).
 *
 *  - Pavés de granit gris-beige : texture procédurale (pavés en rangs décalés, joints sombres,
 *    teinte variable par pavé), UV en mètres (1 motif = 2 m × 2 m), teinte de zone par sommet
 *    (place plus claire et chaude, gorges plus froides et moussues). 1 draw call.
 *  - Trottoirs de dalles dans le bourg (entre le caniveau et les façades). 1 draw call.
 * Les bordures de pierre sont les vibreurs de TrackBuilder (palette granit). Les tremplins, pads
 * et le damier de départ restent visibles (trous).
 */
import * as THREE from 'three';
import { createToonMaterial, GeometryBatch } from '../../TrackBuilder';
import { CURB_WIDTH, MONISTROL_ZONES, ROAD_HALF_WIDTH, WALL_HALF_WIDTH, inRange } from './layout';
import type { DecorCtx } from './shared';

/** Côté du motif de pavés (m). */
const TILE = 2;

/** Texture de pavés (128 px = 2 m) : 6 rangs de 4 pavés décalés d'un demi-pavé. */
export function createSettTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const rows = 6;
  const perRow = 4;
  const rowH = size / rows;
  const w = size / perRow;
  const hash = (a: number, b: number): number => {
    const h = Math.sin(a * 91.7 + b * 47.3) * 43758.5453;
    return h - Math.floor(h);
  };
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / rowH);
    const fy = y - row * rowH;
    const off = row % 2 === 0 ? 0 : w / 2;
    for (let x = 0; x < size; x++) {
      const xx = (x + off) % size;
      const col = Math.floor(xx / w);
      const fx = xx - col * w;
      const o = (y * size + x) * 4;
      const joint = fx < 2 || fy < 2;
      const edge = fx < 4 || fy < 4 || fx > w - 3 || fy > rowH - 3;
      const r = hash(col + row * 13, row);
      // granit gris-beige : base 150..185, légère dominante chaude ou froide par pavé
      let base = 150 + r * 35;
      if (edge) base -= 14; // bords arrondis plus sombres
      base += (hash(x, y) - 0.5) * 10; // grain
      const warm = (hash(row, col + 7) - 0.5) * 18;
      if (joint) {
        data[o] = 70;
        data[o + 1] = 66;
        data[o + 2] = 60;
      } else {
        data[o] = Math.max(0, Math.min(255, base + warm));
        data[o + 1] = Math.max(0, Math.min(255, base + warm * 0.4));
        data[o + 2] = Math.max(0, Math.min(255, base - warm * 0.3 - 6));
      }
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function addGroundOverlay(ctx: DecorCtx): void {
  const { spline, track, L } = ctx;
  const W = WALL_HALF_WIDTH;
  const inner = ROAD_HALF_WIDTH - CURB_WIDTH;
  const walks = new GeometryBatch();
  const up = new THREE.Vector3(0, 1, 0);

  // Segments de 2 m (la texture porte le détail) ; même échantillonnage que TrackBuilder.
  const stride = Math.max(1, Math.round(2 / spline.ds));
  const nSeg = Math.floor(spline.n / stride);
  const segSample = (j: number): number => ((j % nSeg) * stride) % spline.n;
  const pt = (j: number, lat: number, dy: number, out: THREE.Vector3): THREE.Vector3 => {
    const i = segSample(j);
    return out.set(spline.px[i] - spline.tz[i] * lat, spline.py[i] + dy, spline.pz[i] + spline.tx[i] * lat);
  };
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();

  // Trous (tremplins, pads) : intervalles [s0, s1] × [la, lb]
  const holes: { s0: number; s1: number; la: number; lb: number }[] = [];
  for (const r of track.resolvedRamps) {
    holes.push({ s0: r.s0 - 0.6, s1: r.s0 + r.length + 0.6, la: r.lateral - r.halfWidth - 0.3, lb: r.lateral + r.halfWidth + 0.3 });
  }
  for (const p of track.boostPads) {
    holes.push({ s0: p.s0 - 0.6, s1: p.s0 + p.length + 0.6, la: p.lateral - p.halfWidth - 0.2, lb: p.lateral + p.halfWidth + 0.2 });
  }
  const segHoles: { la: number; lb: number }[] = [];

  // Chaussée texturée
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const tint = new THREE.Color();
  const tPlace = new THREE.Color(1.08, 1.03, 0.95);
  const tTown = new THREE.Color(1, 1, 1);
  const tGorge = new THREE.Color(0.86, 0.92, 0.88);
  const tWoods = new THREE.Color(0.92, 0.95, 0.9);
  const tintAt = (t: number, out: THREE.Color): THREE.Color => {
    if (inRange(t, MONISTROL_ZONES.place)) return out.copy(tPlace);
    if (inRange(t, MONISTROL_ZONES.gorge)) return out.copy(tGorge);
    if (inRange(t, MONISTROL_ZONES.woods)) return out.copy(tWoods);
    return out.copy(tTown);
  };
  const cA = new THREE.Color();
  const cB = new THREE.Color();
  const push = (p: THREE.Vector3, u: number, v: number, c: THREE.Color): void => {
    pos.push(p.x, p.y, p.z);
    uv.push(u, v);
    col.push(c.r, c.g, c.b);
  };
  const emitRoad = (j: number, a: number, b: number, sA: number, sB: number): void => {
    if (b - a < 0.05) return;
    pt(j, a, 0.035, v0);
    pt(j + 1, a, 0.035, v1);
    pt(j + 1, b, 0.035, v2);
    pt(j, b, 0.035, v3);
    const ua = a / TILE;
    const ub = b / TILE;
    const va = sA / TILE;
    const vb = sB / TILE;
    // orientation vers le haut : (v0, v1, v2) doit avoir une normale +y
    const e1x = v1.x - v0.x;
    const e1z = v1.z - v0.z;
    const e2x = v2.x - v0.x;
    const e2z = v2.z - v0.z;
    const ny = e1z * e2x - e1x * e2z;
    const q: Array<[THREE.Vector3, number, number, THREE.Color]> = [
      [v0, ua, va, cA],
      [v1, ua, vb, cB],
      [v2, ub, vb, cB],
      [v3, ub, va, cA],
    ];
    const order = ny >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const k of order) push(q[k][0], q[k][1], q[k][2], q[k][3]);
  };
  const walkA = new THREE.Color(0xa79a88);
  const walkB = new THREE.Color(0x998c7b);

  for (let j = 0; j < nSeg; j++) {
    const sA = segSample(j) * spline.ds;
    let sB = segSample(j + 1) * spline.ds;
    if (sB < sA) sB += L;
    const sMid = (sA + sB) / 2;
    if (sMid < 3.5) continue; // damier de la ligne de départ
    const t = sMid / L;
    tintAt(sA / L, cA);
    tintAt((sB % L) / L, cB);
    segHoles.length = 0;
    for (const h of holes) {
      const d0 = spline.wrapDelta(sMid - h.s0);
      if (d0 >= -1 && d0 <= h.s1 - h.s0 + 1) segHoles.push({ la: h.la, lb: h.lb });
    }
    segHoles.sort((a, b) => a.la - b.la);
    let cur = -inner;
    for (const h of segHoles) {
      if (h.lb <= cur || h.la >= inner) continue;
      emitRoad(j, cur, Math.min(inner, Math.max(cur, h.la)), sA, sB);
      cur = Math.max(cur, h.lb);
    }
    if (cur < inner) emitRoad(j, cur, inner, sA, sB);

    // Trottoirs de dalles dans le bourg et sur la place
    const town = inRange(t, MONISTROL_ZONES.place) || MONISTROL_ZONES.town.some((r) => inRange(t, r));
    if (town) {
      const c = Math.floor(sMid / 2.5) % 2 === 0 ? walkA : walkB;
      for (const [a, b] of [
        [-W - 0.5, -ROAD_HALF_WIDTH],
        [ROAD_HALF_WIDTH, W + 0.5],
      ]) {
        pt(j, a, 0.04, v0);
        pt(j + 1, a, 0.04, v1);
        pt(j + 1, b, 0.04, v2);
        pt(j, b, 0.04, v3);
        walks.quad(v0, v1, v2, v3, c, up);
      }
    }
  }
  void tint;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.computeBoundingSphere();
  const tex = createSettTexture();
  const mat = createToonMaterial({
    map: tex,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'pavés';
  mesh.receiveShadow = true;
  track.decor.add(mesh);

  const wm = new THREE.Mesh(
    walks.build(),
    createToonMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  );
  wm.name = 'trottoirs';
  wm.receiveShadow = true;
  track.decor.add(wm);
}
