/**
 * Monistrol — habillage du sol par-dessus la route générique de TrackBuilder :
 * dalles de la place, pavés des ruelles, sentier de terre + berges moussues des gorges.
 * Un seul mesh (matériau terrain + polygonOffset) → 1 draw call.
 * Les tremplins, pads et le damier de départ sont laissés visibles (trous).
 */
import * as THREE from 'three';
import { createToonMaterial, GeometryBatch } from '../../TrackBuilder';
import { MONISTROL_ZONES, PATH_HALF_WIDTH, ROAD_HALF_WIDTH, WALL_HALF_WIDTH, inRange } from './layout';
import { PAL, type DecorCtx } from './shared';

export function addGroundOverlay(ctx: DecorCtx): void {
  const { spline, track, L } = ctx;
  const W = WALL_HALF_WIDTH;
  const CURB = 1.2;
  const inner = ROAD_HALF_WIDTH - CURB;
  const batch = new GeometryBatch();
  const up = new THREE.Vector3(0, 1, 0);

  // Même segmentation que TrackBuilder (≈ 1 m) pour suivre exactement le profil de la route.
  const stride = Math.max(1, Math.round(1 / spline.ds));
  const nSeg = Math.floor(spline.n / stride);
  const segSample = (j: number): number => ((j % nSeg) * stride) % spline.n;
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const pt = (j: number, lat: number, dy: number, out: THREE.Vector3): THREE.Vector3 => {
    const i = segSample(j);
    return out.set(spline.px[i] - spline.tz[i] * lat, spline.py[i] + dy, spline.pz[i] + spline.tx[i] * lat);
  };

  // Trous (tremplins, pads) : intervalles [s0, s1] × [la, lb]
  const holes: { s0: number; s1: number; la: number; lb: number }[] = [];
  for (const r of track.resolvedRamps) {
    holes.push({ s0: r.s0 - 0.6, s1: r.s0 + r.length + 0.6, la: r.lateral - r.halfWidth - 0.3, lb: r.lateral + r.halfWidth + 0.3 });
  }
  for (const p of track.boostPads) {
    holes.push({ s0: p.s0 - 0.6, s1: p.s0 + p.length + 0.6, la: p.lateral - p.halfWidth - 0.2, lb: p.lateral + p.halfWidth + 0.2 });
  }
  const segHoles: { la: number; lb: number }[] = [];

  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const cWalk = C(0xa79a88);
  const cWalkB = C(0x998c7b);
  const cFlagA = C(0xc9bba3);
  const cFlagB = C(0xb3a58e);
  const cCob = [C(0x8f8479), C(0x9d9184), C(0x7f756c)];
  const cDirt = C(PAL.dirt);
  const cDirtL = C(PAL.dirtLight);
  const cDirtD = C(PAL.dirtDark);
  const cMoss = C(PAL.moss);
  const cGran = C(PAL.graniteLight);
  const cGranD = C(PAL.granite);

  /** Bande [la, lb] du segment j, moins les trous du segment. */
  const strip = (j: number, la: number, lb: number, dy: number, color: THREE.Color): void => {
    let cur = la;
    const emit = (a: number, b: number): void => {
      if (b - a < 0.05) return;
      pt(j, a, dy, v0);
      pt(j + 1, a, dy, v1);
      pt(j + 1, b, dy, v2);
      pt(j, b, dy, v3);
      batch.quad(v0, v1, v2, v3, color, up);
    };
    for (const h of segHoles) {
      if (h.lb <= cur || h.la >= lb) continue;
      emit(cur, Math.max(cur, h.la));
      cur = Math.max(cur, h.lb);
    }
    emit(cur, lb);
  };

  /** Trottoirs de pierre entre le caniveau et les façades (au lieu de l'herbe du bas-côté). */
  const sidewalks = (j: number, sMid: number): void => {
    const c = Math.floor(sMid / 2.5) % 2 === 0 ? cWalk : cWalkB;
    strip(j, -W - 0.5, -ROAD_HALF_WIDTH, 0.035, c);
    strip(j, ROAD_HALF_WIDTH, W + 0.5, 0.035, c);
  };

  const hash = (a: number, b: number): number => {
    const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };

  for (let j = 0; j < nSeg; j++) {
    const sA = segSample(j) * spline.ds;
    const sMid = sA + (stride * spline.ds) / 2;
    if (sMid < 3.5) continue; // damier de la ligne de départ
    const t = sMid / L;
    segHoles.length = 0;
    for (const h of holes) {
      const d0 = spline.wrapDelta(sMid - h.s0);
      if (d0 >= 0 && d0 <= h.s1 - h.s0) segHoles.push({ la: h.la, lb: h.lb });
    }
    segHoles.sort((a, b) => a.la - b.la);

    if (inRange(t, MONISTROL_ZONES.place)) {
      // Grandes dalles de 2,4 m
      const row = Math.floor(sMid / 2.4);
      const cells = 6;
      const w = (2 * inner) / cells;
      for (let c = 0; c < cells; c++) {
        const la = -inner + c * w;
        strip(j, la, la + w, 0.035, (c + row) % 2 === 0 ? cFlagA : cFlagB);
      }
      sidewalks(j, sMid);
    } else if (MONISTROL_ZONES.cobbles.some((r) => inRange(t, r))) {
      // Pavés : cellules ≈ 1,8 m × 1 segment, 3 teintes pseudo-aléatoires
      const row = Math.floor(sMid / 1.1);
      const cells = 8;
      const w = (2 * inner) / cells;
      for (let c = 0; c < cells; c++) {
        const la = -inner + c * w;
        strip(j, la, la + w, 0.035, cCob[Math.floor(hash(row, c) * 3) % 3]);
      }
      sidewalks(j, sMid);
    } else if (inRange(t, MONISTROL_ZONES.dirt)) {
      const P = PATH_HALF_WIDTH;
      const band = Math.floor(sMid / 4) % 2 === 0;
      strip(j, -P, -3.2, 0.06, cDirt);
      strip(j, -3.2, -2.2, 0.06, cDirtD);
      strip(j, -2.2, 2.2, 0.06, band ? cDirtL : cDirt);
      strip(j, 2.2, 3.2, 0.06, cDirtD);
      strip(j, 3.2, P, 0.06, cDirt);
      // Berges : mousse puis granit affleurant (mouchetage par tronçons de 3 m)
      const k = Math.floor(sMid / 3);
      for (const side of [-1, 1]) {
        const a = side * P;
        const b = side * (P + 2.5);
        const c = side * W;
        strip(j, Math.min(a, b), Math.max(a, b), 0.06, cMoss);
        const rock = hash(k, side) > 0.55;
        strip(j, Math.min(b, c), Math.max(b, c), 0.06, rock ? (hash(k, 7) > 0.5 ? cGran : cGranD) : cMoss);
      }
    }
  }

  const mat = createToonMaterial({
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(batch.build(), mat);
  mesh.name = 'groundOverlay';
  mesh.receiveShadow = true;
  track.decor.add(mesh);
}
