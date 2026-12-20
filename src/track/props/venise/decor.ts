/**
 * Venise — décor complet du « Gran Premio dei Canali ».
 *
 * Budget (draw calls) : 1 décor statique fusionné (monuments, ponts, Rialto, boutiques, étals, lampadaires)
 * + 1 sol (fondamenta, place dallée, molo, campiello, quais du saut) + 1 eau animée + 1 nappe d'acqua alta
 * + 4 InstancedMesh de maisons (corps teintés + détails, 2 gabarits) + pieux rayés + gondoles + vaporetti
 * + linge + pigeons (+ bulle du gondolier, navigateur seulement) = 13 maillages.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { GeometryBatch, mulberry32 } from '../../TrackBuilder';
import { PropKit, VEN, distToPolyline, placeY, veniseMaterial } from './kit';
import { GRAND_CANAL, LAGOON_Z, RII, RIO_HALF, RIO_Z0, RIO_Z1, VENISE } from './layout';
import { FACADE_TINTS, casaGeos, palazzoGeos, type HouseGeos } from './houses';
import {
  arcadeBuilding,
  basilica,
  bridgeOfSighs,
  campanile,
  dogePalace,
  gothicWindow,
  piazzaBuildings,
  salute,
  sanGiorgio,
  sottoportego,
  wellHead,
} from './monuments';
import { buildWaterPlanes } from './water';

export interface VeniseDecorInput {
  track: BuiltTrack;
  s: { gap: [number, number]; ford: [number, number]; rialto: [number, number]; bridgeCrests: number[] };
  /** Calle stretta (raccourci) : z constant, de x0 (ouest) à x1 (est). */
  corridor: { x0: number; x1: number; z: number; half: number };
  rialtoRise: number;
}

export interface VeniseDecor {
  obstacles: { position: THREE.Vector3; radius: number }[];
  /** Gondoles et vaporetti en mouvement (positions monde, tests). */
  boats: THREE.Vector3[];
  stats: { staticTriangles: number; houses: number; palazzi: number; gondolas: number; pali: number; pigeons: number };
  update(dt: number, time: number): void;
}

export const WATER_Y = -0.9;
/** Volée de pigeons qui tourne au-dessus de la place. */
const FLOCK = 12;
const GROUND_Y = -1.2;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

function compose(x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number, rx = 0, rz = 0): THREE.Matrix4 {
  _e.set(rx, yaw, rz, 'YXZ');
  _q.setFromEuler(_e);
  return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
const inRect = (r: Rect, x: number, z: number, margin = 0): boolean => x >= r.x0 - margin && x <= r.x1 + margin && z >= r.z0 - margin && z <= r.z1 + margin;

/** Point et tangente d'une polyligne à l'abscisse u (m), bouclée. */
function polyAt(pts: ReadonlyArray<readonly [number, number]>, cum: number[], u: number, out: THREE.Vector3, tan: THREE.Vector3): void {
  const total = cum[cum.length - 1];
  u = ((u % total) + total) % total;
  let i = 0;
  while (i < cum.length - 2 && cum[i + 1] < u) i++;
  const f = (u - cum[i]) / (cum[i + 1] - cum[i] || 1);
  const [ax, az] = pts[i];
  const [bx, bz] = pts[i + 1];
  out.set(ax + (bx - ax) * f, 0, az + (bz - az) * f);
  tan.set(bx - ax, 0, bz - az).normalize();
}

export function buildVeniseDecor(input: VeniseDecorInput): VeniseDecor {
  const { track } = input;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const rand = mulberry32(1797);
  const mat = veniseMaterial();
  const k = new PropKit();
  const ground = new GeometryBatch();
  const C = (hex: number): THREE.Color => new THREE.Color(hex);

  // ----------------------------------------------------------------------------- utilitaires
  const cx: number[] = [];
  const cz: number[] = [];
  {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    for (let s = 0; s < L; s += 3) {
      spline.frameAt(s, p, t, r);
      cx.push(p.x);
      cz.push(p.z);
    }
  }
  const trackDist = (x: number, z: number): number => {
    let best = Infinity;
    for (let i = 0; i < cx.length; i++) {
      const d = (cx[i] - x) ** 2 + (cz[i] - z) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  const frame = (s: number): { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3 } => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(s, p, t, r);
    return { p, t, r };
  };
  const sAt = (x: number, z: number): number => spline.project(_p.set(x, 0, z)).t * L;
  const cor = input.corridor;
  const inCorridor = (x: number, z: number, margin: number): boolean => x > cor.x0 - 4 && x < cor.x1 + 4 && Math.abs(z - cor.z) < cor.half + margin;

  const inRio = (x: number, z: number, m = 0): boolean => RII.some((r) => Math.abs(x - r.x) < RIO_HALF + m && z > RIO_Z0 - m && z < RIO_Z1);
  const inCanal = (x: number, z: number, m = 0): boolean => distToPolyline(GRAND_CANAL.pts, x, z) < GRAND_CANAL.half + m;
  const inLagoon = (x: number, z: number, m = 0): boolean => z > LAGOON_Z - m && x > 20 && !inRect(VENISE.molo, x, z, -m);
  const isWater = (x: number, z: number, m = 0): boolean => inRio(x, z, m) || inCanal(x, z, m) || inLagoon(x, z, m);

  const campiello = VENISE.campiello;
  const reserved: Rect[] = [
    VENISE.piazza,
    VENISE.molo,
    VENISE.doge,
    VENISE.prisons,
    VENISE.library,
    VENISE.basilica,
    { x0: 140, x1: 157, z0: 20, z1: 90 },
    // abords du Rialto dégagés (campo + vue sur les boutiques)
    { x0: -105, x1: -14, z0: -222, z1: -168 },
  ];
  const isReserved = (x: number, z: number, m = 0): boolean => {
    if (reserved.some((r) => inRect(r, x, z, m))) return true;
    if (Math.hypot(x - campiello[0], z - campiello[1]) < 17 + m) return true;
    return false;
  };

  // =====================================================================================
  // Sol : fondamenta (rubans le long de la piste), place Saint-Marc, molo, campiello
  // =====================================================================================
  const quayA = C(VEN.quay);
  const quayB = C(0xc2b6a2);
  const ford = input.s.ford;
  {
    const step = 2.5;
    for (let s = 0; s < L; s += step) {
      const A = frame(s);
      const B = frame(Math.min(L, s + step));
      const inFord = s > ford[0] - 6 && s < ford[1] + 6;
      const yA = Math.min(A.p.y, 0) - (inFord ? 0.02 : 0.04);
      const yB = Math.min(B.p.y, 0) - (inFord ? 0.02 : 0.04);
      for (const sg of [-1, 1]) {
        for (const [l0, l1] of [
          [W + 0.45, W + 8],
          [W + 8, W + 24],
        ]) {
          const mid = A.p.clone().addScaledVector(A.r, (sg * (l0 + l1)) / 2);
          if (isWater(mid.x, mid.z, 1)) continue;
          if (Math.abs(spline.lateralOf(mid.x, mid.z)) < W) continue;
          const col = Math.floor(s / 10) % 2 === 0 ? quayA : quayB;
          ground.quad(
            A.p.clone().addScaledVector(A.r, sg * l0).setY(yA),
            B.p.clone().addScaledVector(B.r, sg * l0).setY(yB),
            B.p.clone().addScaledVector(B.r, sg * l1).setY(yB),
            A.p.clone().addScaledVector(A.r, sg * l1).setY(yA),
            col,
            UP,
          );
        }
      }
    }
  }
  const flatQuad = (ax: number, az: number, bx: number, bz: number, y: number, color: number): void => {
    ground.quad(new THREE.Vector3(ax, y, az), new THREE.Vector3(bx, y, az), new THREE.Vector3(bx, y, bz), new THREE.Vector3(ax, y, bz), C(color), UP);
  };
  {
    const p = VENISE.piazza;
    flatQuad(p.x0, p.z0, p.x1, p.z1, -0.03, VEN.piazza);
    // liserés de pierre d'Istrie (motif en bandes de la place)
    for (let x = p.x0 + 6; x < p.x1; x += 9) flatQuad(x, p.z0, x + 0.7, p.z1, -0.02, VEN.istria);
    for (const z of [-30, -20, 20, 30]) flatQuad(p.x0, z, p.x1, z + 0.7, -0.02, VEN.istria);
    const mo = VENISE.molo;
    flatQuad(mo.x0, mo.z0, mo.x1, mo.z1, -0.035, VEN.piazza);
    flatQuad(mo.x0, mo.z1 - 0.8, mo.x1, mo.z1, -0.02, VEN.istria);
    flatQuad(campiello[0] - 18, campiello[1] - 18, campiello[0] + 18, campiello[1] + 18, -0.03, 0xc4b49b);
    for (let i = -2; i <= 2; i++) flatQuad(campiello[0] + i * 6 - 0.3, campiello[1] - 18, campiello[0] + i * 6 + 0.3, campiello[1] + 18, -0.02, VEN.istria);
    // bord de quai blanc le long de la lagune (Riva)
    flatQuad(VENISE.molo.x1, LAGOON_Z - 0.6, 470, LAGOON_Z + 0.4, 0.02, VEN.istria);
  }

  // =====================================================================================
  // Monuments
  // =====================================================================================
  basilica(k);
  campanile(k);
  dogePalace(k);
  piazzaBuildings(k);
  bridgeOfSighs(k, RII[0].x);
  salute(k);
  sanGiorgio(k);
  wellHead(k, campiello[0], 0, campiello[1]);
  // arbre du campiello + bancs
  k.cyl(campiello[0] + 9, 0, campiello[1] - 7, 0.3, 3.2, VEN.wood, undefined, 6);
  k.prim('dome', campiello[0] + 9, 3.2, campiello[1] - 7, 3.0, 3.0, 3.0, 0x6f9a4a);
  // Café sur la place : tables, chaises et petit kiosque d'orchestre (piano !)
  {
    const tables: Array<[number, number]> = [];
    for (let x = -36; x <= 30; x += 6) for (const z of [-17, 17]) tables.push([x, z + (rand() - 0.5) * 2]);
    for (const [x, z] of tables) {
      k.cyl(x, 0, z, 0.55, 0.75, VEN.white, undefined, 6);
      for (const a of [0, Math.PI]) k.box(x + Math.cos(a) * 0.9, 0, z + Math.sin(a) * 0.9, 0.45, 0.85, 0.45, 0x6b4a2e);
    }
    k.box(-6, 0, -19, 7, 0.4, 5, VEN.wood);
    for (const [px, pz] of [
      [-9.2, -21.2],
      [-2.8, -21.2],
      [-9.2, -16.8],
      [-2.8, -16.8],
    ]) k.cyl(px, 0.4, pz, 0.08, 3.2, 0xe8e0cc, undefined, 6);
    k.prim('cone4', -6, 4.1, -19, 5, 1.2, 3.8, 0xb9302a, Math.PI / 4);
    k.box(-6, 0.4, -20, 2, 1.0, 0.8, VEN.black); // piano
  }

  // =====================================================================================
  // Ponts : petits ponts (arc de pierre), Rialto, pont de bois, quais du grand saut
  // =====================================================================================
  /** Côtés d'un pont : faces verticales entre l'arc et le tablier, anneau de pierre, intrados. */
  const bridgeSides = (sc: number, halfAlong: number, spanHalf: number, latOut: number, faceCol: number, ringCol: number, deckThick: number): void => {
    const n = 10;
    const yArch = (u: number): number => {
      const crest = spline.surfaceY(sc, 0) - deckThick;
      const a = Math.abs(u) / spanHalf;
      if (a >= 1) return WATER_Y;
      return WATER_Y + (crest - WATER_Y) * Math.sqrt(1 - a * a);
    };
    for (let i = 0; i < n; i++) {
      const u0 = -halfAlong + (2 * halfAlong * i) / n;
      const u1 = -halfAlong + (2 * halfAlong * (i + 1)) / n;
      const A = frame(sc + u0);
      const B = frame(sc + u1);
      for (const sg of [-1, 1]) {
        const a0 = A.p.clone().addScaledVector(A.r, sg * latOut);
        const b0 = B.p.clone().addScaledVector(B.r, sg * latOut);
        const ya0 = spline.surfaceY(sc + u0, sg * Math.min(latOut, W));
        const yb0 = spline.surfaceY(sc + u1, sg * Math.min(latOut, W));
        const face = A.r.clone().multiplyScalar(sg);
        k.quad(a0.clone().setY(yArch(u0)), b0.clone().setY(yArch(u1)), b0.clone().setY(yb0), a0.clone().setY(ya0), faceCol, face);
        // anneau (voussoirs)
        if (Math.abs(u0) < spanHalf || Math.abs(u1) < spanHalf) {
          const off = face.clone().multiplyScalar(0.12);
          k.quad(
            a0.clone().add(off).setY(yArch(u0) - 0.05),
            b0.clone().add(off).setY(yArch(u1) - 0.05),
            b0.clone().add(off).setY(yArch(u1) + 0.55),
            a0.clone().add(off).setY(yArch(u0) + 0.55),
            ringCol,
            face,
          );
        }
      }
      // intrados (dessous de l'arche)
      if (Math.abs(u0) < spanHalf && Math.abs(u1) < spanHalf) {
        const down = new THREE.Vector3(0, -1, 0);
        k.quad(
          A.p.clone().addScaledVector(A.r, -latOut).setY(yArch(u0)),
          B.p.clone().addScaledVector(B.r, -latOut).setY(yArch(u1)),
          B.p.clone().addScaledVector(B.r, latOut).setY(yArch(u1)),
          A.p.clone().addScaledVector(A.r, latOut).setY(yArch(u0)),
          0x9d9384,
          down,
        );
      }
    }
  };
  const crests = input.s.bridgeCrests;
  const rialtoS = (input.s.rialto[0] + input.s.rialto[1]) / 2;
  const accademiaS = crests[crests.length - 1];
  for (const sc of crests) {
    if (Math.abs(sc - rialtoS) < 20) continue;
    const wood = sc === accademiaS;
    if (wood) {
      // Pont de bois : poutres en arc (treillis) de chaque côté, poteaux
      bridgeSides(sc, 20, 17, W + 0.5, VEN.wood, VEN.woodLight, 0.6);
      for (const sg of [-1, 1]) {
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 10; i++) {
          const u = -18 + 3.6 * i;
          const f = frame(sc + u);
          const y = spline.surfaceY(sc + u, sg * W) + 1.0 + 1.6 * Math.cos((u / 18) * (Math.PI / 2));
          pts.push(f.p.clone().addScaledVector(f.r, sg * (W + 0.3)).setY(y));
        }
        for (let i = 0; i < pts.length - 1; i++) k.beam(pts[i], pts[i + 1], 0.35, VEN.woodLight);
        for (const p of pts) k.beam(p, p.clone().setY(p.y - 2.2), 0.22, VEN.wood);
      }
    } else {
      bridgeSides(sc, 14, RIO_HALF + 0.6, W + 0.5, 0xc98e6e, VEN.istria, 0.5);
    }
  }
  // Rialto : grande arche, deux rangées de boutiques, portique central, balustrade
  {
    const sc = sAt(VENISE.rialto[0], VENISE.rialto[1]);
    const half = (input.s.rialto[1] - input.s.rialto[0]) / 2;
    const latOut = W + 5.5;
    bridgeSides(sc, half, GRAND_CANAL.half + 1, latOut, VEN.istria, VEN.istriaShade, 1.2);
    const goods = [VEN.red, VEN.gold, 0x2e86de, 0x27ae60, 0xf5f5f5, 0x8e44ad, 0xff8fab];
    for (let u = -half + 5; u <= half - 4; u += 3.2) {
      if (Math.abs(u) < 4) continue;
      const f = frame(sc + u);
      const yaw = Math.atan2(f.t.x, f.t.z);
      for (const sg of [-1, 1]) {
        const c = f.p.clone().addScaledVector(f.r, sg * (W + 3.1));
        const y = spline.surfaceY(sc + u, sg * W) - 0.1;
        const m = placeY(c.x, y, c.z, yaw);
        k.box(0, 0, 0, 4.6, 3.6, 3.2, VEN.istria, Math.PI / 2, m);
        // vitrine en arc tournée vers la chaussée (masques, verre de Murano)
        const face = placeY(c.x - f.r.x * sg * 1.62, y, c.z - f.r.z * sg * 1.62, Math.atan2(-f.r.x * sg, -f.r.z * sg));
        k.prim('plane', 0, 1.4, 0, 2.2, 2.2, 1, 0x4a3328, 0, face);
        k.prim('circle', 0, 2.5, -0.005, 1.1, 1.1, 1, 0x4a3328, 0, face);
        for (let g = 0; g < 3; g++) k.box(-0.6 + g * 0.6, 0.9, 0.12, 0.35, 0.5 + rand() * 0.4, 0.2, goods[Math.floor(rand() * goods.length)], 0, face);
        // toit de plomb à deux pans
        k.gable(m, 0, 3.6, 0, 3.4, 1.3, 4.8, 0x7d8285, 0);
      }
    }
    // portique central : piles et arc à fronton au-dessus de la chaussée
    const f = frame(sc);
    const y = spline.surfaceY(sc, 0);
    const m = placeY(f.p.x, y, f.p.z, Math.atan2(f.t.x, f.t.z));
    // piles massives (au-delà des murs), arc surbaissé en voussoirs, entablement et fronton
    for (const sx of [-1, 1]) {
      k.box(sx * (W + 2.6), -0.1, 0, 4.6, 7.6, 5.6, VEN.istria, 0, m);
      k.box(sx * (W + 2.6), 7.4, 0, 5.2, 0.4, 6.0, VEN.istriaShade, 0, m);
    }
    {
      const n = 8;
      const half = W + 0.6;
      for (let sz = -1; sz <= 1; sz += 2) {
        let prev: THREE.Vector3 | null = null;
        for (let i = 0; i <= n; i++) {
          const a = Math.PI * (i / n);
          const lp = new THREE.Vector3(-Math.cos(a) * half, 7.3 + Math.sin(a) * 3.2, sz * 2.4).applyMatrix4(m);
          if (prev) k.beam(prev, lp, 1.1, VEN.istria);
          prev = lp;
        }
      }
    }
    k.box(0, 10.4, 0, 2 * (W + 4.9), 1.4, 5.8, VEN.istria, 0, m);
    k.box(0, 11.8, 0, 2 * (W + 5.2), 0.4, 6.2, VEN.istriaShade, 0, m);
    k.gable(m, 0, 12.2, 0, 2 * (W + 4.6), 3.6, 6.0, VEN.istria, 0);
    for (const sz of [-1, 1]) k.prim('circle', 0, 13.3, sz * 3.02, 1.0, 1.0, 1, VEN.gold, sz > 0 ? 0 : Math.PI, m); // médaillon
    k.prim('cone4', 0, 16.4, 0, 0.5, 1.2, 0.5, VEN.gold, Math.PI / 4, m);
    // balustrade extérieure
    for (let u = -half; u < half; u += 3) {
      for (const sg of [-1, 1]) {
        const a = frame(sc + u);
        const b = frame(sc + u + 3);
        const pa = a.p.clone().addScaledVector(a.r, sg * (latOut - 0.2)).setY(spline.surfaceY(sc + u, sg * W) + 0.9);
        const pb = b.p.clone().addScaledVector(b.r, sg * (latOut - 0.2)).setY(spline.surfaceY(sc + u + 3, sg * W) + 0.9);
        k.beam(pa, pb, 0.3, VEN.istria);
      }
    }
  }
  // Grand saut : murs de quai aux deux bords du rio + pieux rouge et blanc d'avertissement
  {
    for (const [s, dir] of [
      [input.s.gap[0], 1],
      [input.s.gap[1], -1],
    ] as const) {
      const f = frame(s);
      const y = spline.surfaceY(s, 0);
      const face = f.t.clone().multiplyScalar(dir);
      const a = f.p.clone().addScaledVector(f.r, -(W + 3));
      const b = f.p.clone().addScaledVector(f.r, W + 3);
      k.quad(a.clone().setY(y + 0.02), b.clone().setY(y + 0.02), b.clone().setY(GROUND_Y), a.clone().setY(GROUND_Y), 0xa39784, face);
      const top = f.t.clone().multiplyScalar(-dir * 0.6);
      k.quad(a.clone().setY(y + 0.03), b.clone().setY(y + 0.03), b.clone().add(top).setY(y + 0.03), a.clone().add(top).setY(y + 0.03), VEN.istria, UP);
      for (const sg of [-1, 1]) {
        const q = f.p.clone().addScaledVector(f.r, sg * (W + 1.2)).addScaledVector(f.t, dir * 0.8);
        for (let i = 0; i < 5; i++) k.cyl(q.x, GROUND_Y + i * 1.1, q.z, 0.22, 1.1, i % 2 === 0 ? VEN.red : VEN.white, undefined, 6);
      }
    }
  }

  // =====================================================================================
  // Petit centre : sottoportego de la calle stretta, étals, kiosques, lampadaires
  // =====================================================================================
  const sottoX = (cor.x0 + cor.x1) / 2;
  sottoportego(k, sottoX, cor.z, 0, 2 * cor.half + 0.6, VEN.rust);
  // Gelato (cornet géant sur chariot) : Riva et campiello
  const gelato = (x: number, z: number, yaw: number): void => {
    const m = placeY(x, 0, z, yaw);
    k.box(0, 0.4, 0, 2.6, 1.1, 1.4, VEN.white, 0, m);
    k.box(0, 1.5, 0, 2.7, 0.12, 1.5, 0xf29bc1, 0, m);
    for (const sx of [-1, 1]) k.prim('torus', sx * 1.0, 0.4, 0, 0.4, 0.4, 3, VEN.black, Math.PI / 2, m);
    k.prim('cone8', 0, 2.9, 0, 0.55, 2.4, 0.55, 0xd9a35b, 0, m, Math.PI); // cornet
    k.prim('dome', 0, 3.9, 0, 0.7, 0.8, 0.7, 0xf7c6d9, 0, m);
    k.prim('dome', 0, 4.5, 0, 0.55, 0.65, 0.55, 0x9fdc9a, 0, m);
    k.prim('dome', 0, 5.0, 0, 0.42, 0.5, 0.42, 0xfff1c9, 0, m);
    k.box(0.1, 5.4, 0, 0.12, 0.5, 0.12, VEN.red, 0, m); // cerise
    k.cyl(-0.9, 1.6, 0, 0.05, 1.6, 0xdadada, m, 6);
    k.prim('cone8', -0.9, 3.3, 0, 1.2, 0.6, 1.2, 0xf29bc1, 0, m);
  };
  // Étal de masques de carnaval (blancs, dorés, à long nez)
  const masks = (x: number, z: number, yaw: number): void => {
    const m = placeY(x, 0, z, yaw);
    k.box(0, 0, 0, 3.6, 2.6, 0.5, VEN.wood, 0, m);
    k.box(0, 2.6, 0.4, 4.0, 0.15, 1.4, 0x7b2d42, 0, m);
    const cols = [VEN.white, VEN.gold, 0xc0392b, 0x1f3a93, VEN.white, 0x16a085];
    for (let i = 0; i < 6; i++) {
      const mx = -1.3 + (i % 3) * 1.3;
      const my = 0.9 + Math.floor(i / 3) * 0.95;
      k.prim('dome', mx, my, 0.3, 0.42, 0.5, 0.42, cols[i], 0, m, Math.PI / 2);
      for (const ex of [-0.15, 0.15]) k.prim('plane', mx + ex, my + 0.1, 0.55, 0.13, 0.08, 1, VEN.black, 0, m);
      if (i % 2 === 0) k.prim('cone4', mx, my - 0.05, 0.75, 0.08, 0.6, 0.08, cols[i], 0, m, Math.PI / 2); // nez de médecin de peste
    }
  };
  // Étal de verre de Murano (vases et chevaux de couleurs vives)
  const murano = (x: number, z: number, yaw: number): void => {
    const m = placeY(x, 0, z, yaw);
    k.box(0, 0, 0, 3.2, 1.0, 1.2, VEN.white, 0, m);
    const cols = [0x29b6f6, 0xff4081, 0xffd740, 0x69f0ae, 0xe040fb, 0xff6e40];
    for (let i = 0; i < 6; i++) {
      const vx = -1.25 + i * 0.5;
      const c = cols[i];
      k.prim('dome', vx, 1.0, 0, 0.2, 0.35, 0.2, c, 0, m);
      k.cyl(vx, 1.3, 0, 0.08, 0.35 + (i % 3) * 0.2, c, m, 6);
      k.prim('cone8', vx, 1.8 + (i % 3) * 0.2, 0, 0.18, 0.3, 0.18, c, 0, m, Math.PI);
    }
    k.cyl(-1.4, 1.0, 0.4, 0.05, 1.6, 0xdadada, m, 6);
    k.prim('cone8', -1.4, 2.8, 0.4, 1.1, 0.5, 1.1, 0x3b7bd1, 0, m);
  };
  const along = (x: number, z: number, lat: number): { x: number; z: number; yaw: number } => {
    const s = sAt(x, z);
    const f = frame(s);
    const q = f.p.clone().addScaledVector(f.r, lat);
    return { x: q.x, z: q.z, yaw: Math.atan2(-f.r.x * Math.sign(lat), -f.r.z * Math.sign(lat)) };
  };
  {
    const g1 = along(190, VENISE.rivaZ, -(W + 3));
    gelato(g1.x, g1.z, g1.yaw);
    gelato(campiello[0] - 6, campiello[1] + 8, -Math.PI / 2);
    const m1 = along(40, VENISE.northZ, -(W + 2.6));
    masks(m1.x, m1.z, m1.yaw);
    const m2 = along(462, -30, W + 2.6);
    masks(m2.x, m2.z, m2.yaw);
    const v1 = along(-113, -40, -(W + 2.6));
    murano(v1.x, v1.z, v1.yaw);
    const v2 = along(310, VENISE.rivaZ, -(W + 3));
    murano(v2.x, v2.z, v2.yaw);
  }
  // Lampadaires en fonte (Riva, piazzetta, rue du nord)
  {
    const lamp = (x: number, y: number, z: number): void => {
      k.box(x, y, z, 0.4, 0.5, 0.4, 0x1e1e22);
      k.box(x, y + 0.5, z, 0.16, 3.6, 0.16, 0x1e1e22);
      k.box(x, y + 4.1, z, 0.5, 0.6, 0.5, 0xfff0c2);
      k.cone(x, y + 4.7, z, 0.42, 0.45, 0x1e1e22, undefined, true, Math.PI / 4);
    };
    for (let s = sAt(118, VENISE.rivaZ); s < sAt(410, VENISE.rivaZ); s += 22) {
      const f = frame(s);
      if (crests.some((c) => Math.abs(c - s) < 16)) continue;
      if (s > input.s.gap[0] - 14 && s < input.s.gap[1] + 6) continue;
      const q = f.p.clone().addScaledVector(f.r, -(W + 1.3));
      lamp(q.x, Math.min(0, f.p.y), q.z);
    }
    for (let s = sAt(372, VENISE.northZ); s < sAt(60, VENISE.northZ); s += 26) {
      const f = frame(s);
      const q = f.p.clone().addScaledVector(f.r, W + 1.3);
      if (inCorridor(q.x, q.z, 3)) continue;
      lamp(q.x, 0, q.z);
    }
  }

  // =====================================================================================
  // InstancedMesh : maisons (casa / palazzo), corps teintés + détails
  // =====================================================================================
  const finish = (m: THREE.InstancedMesh, cast: boolean): THREE.InstancedMesh => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    track.decor.add(m);
    return m;
  };
  interface Placed {
    x: number;
    z: number;
    yaw: number;
    sx: number;
    sy: number;
    tint: number;
    r: number;
  }
  const casas: Placed[] = [];
  const palazzi: Placed[] = [];
  const all: Placed[] = [];
  const casa = casaGeos();
  const palazzo = palazzoGeos();
  /** Essaie de poser une maison (centre, orientation façade → (fx, fz)). */
  const tryPlace = (g: HouseGeos, list: Placed[], x: number, z: number, fx: number, fz: number, sx: number, sy: number, minTrack: number): boolean => {
    const w = g.w * sx;
    const d = g.d;
    const r = Math.hypot(w, d) / 2;
    if (isReserved(x, z, r * 0.6)) return false;
    // la fondamenta de la rive ouest reste ouverte sur le Grand Canal (vue sur l'eau)
    if (list === casas && distToPolyline(GRAND_CANAL.pts, x, z) < GRAND_CANAL.half + 14) return false;
    if (inCorridor(x, z, d / 2 + 0.6)) return false;
    // coins : hors de l'eau, hors piste
    const rx = fz;
    const rz = -fx;
    for (const [a, b] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
      [0, 0],
    ]) {
      const qx = x + (rx * a * w) / 2 + (fx * b * d) / 2;
      const qz = z + (rz * a * w) / 2 + (fz * b * d) / 2;
      if (isWater(qx, qz, 0.2) && !(list === palazzi && b > 0)) return false;
      if (trackDist(qx, qz) < minTrack) return false;
    }
    if (all.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < ((o.r + r) * 0.72) ** 2)) return false;
    const p: Placed = { x, z, yaw: Math.atan2(fx, fz), sx, sy, tint: FACADE_TINTS[Math.floor(rand() * FACADE_TINTS.length)], r };
    list.push(p);
    all.push(p);
    return true;
  };
  // 1. Rangées le long de la piste (façades sur la fondamenta), puis 2e rangée plus haute
  for (const row of [0, 1]) {
    for (let s = 0; s < L; s += 6.2) {
      const f = frame(s);
      for (const sg of [-1, 1]) {
        if (row === 1 && rand() < 0.6) continue;
        const g = row === 1 && rand() < 0.25 ? palazzo : casa;
        const sx = 0.85 + rand() * 0.35;
        const sy = row === 0 ? 0.85 + rand() * 0.35 : 1.05 + rand() * 0.35;
        const lat = sg * (W + 1.3 + g.d / 2 + row * (casa.d + 0.4));
        const c = f.p.clone().addScaledVector(f.r, lat);
        tryPlace(g, g === casa ? casas : palazzi, c.x, c.z, -sg * f.r.x, -sg * f.r.z, sx, sy, W + 1.0);
      }
    }
  }
  // 2. Calle stretta : façades des deux côtés de la ruelle
  for (let x = cor.x0 + 4; x < cor.x1 - 4; x += 6.6) {
    for (const sg of [-1, 1]) {
      if (Math.abs(x - sottoX) < 9) continue;
      const z = cor.z + sg * (cor.half + 0.9 + casa.d / 2);
      const sx = 0.9 + rand() * 0.15;
      // ignore la contrainte de couloir pour cette rangée (elle le borde)
      const w = casa.w * sx;
      const r = Math.hypot(w, casa.d) / 2;
      if (all.some((o) => (o.x - x) ** 2 + (z - o.z) ** 2 < ((o.r + r) * 0.72) ** 2)) continue;
      if (trackDist(x, z) < W + 1 + casa.d / 2) continue;
      const p: Placed = { x, z, yaw: Math.atan2(0, -sg), sx, sy: 0.95 + rand() * 0.3, tint: FACADE_TINTS[Math.floor(rand() * FACADE_TINTS.length)], r };
      casas.push(p);
      all.push(p);
    }
  }
  // 3. Palais du Grand Canal (deux rives, façades sur l'eau)
  {
    const pts = GRAND_CANAL.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const tx = (bx - ax) / len;
      const tz = (bz - az) / len;
      for (let u = 6; u < len; u += 23) {
        for (const sg of [-1, 1]) {
          const nx = -tz * sg;
          const nz = tx * sg;
          const off = GRAND_CANAL.half + palazzo.d / 2 + 0.2;
          const x = ax + tx * u + nx * off;
          const z = az + tz * u + nz * off;
          if (z > 140 && x > 0) continue; // lagune
          tryPlace(palazzo, palazzi, x, z, -nx, -nz, 0.9 + rand() * 0.25, 0.9 + rand() * 0.3, W + 3);
        }
      }
    }
  }
  // 4. Arrière-plan : îlots serrés derrière les rangées (silhouette de toits et cheminées)
  {
    let guard = 0;
    while (casas.length < 190 && guard++ < 5000) {
      const x = -200 + rand() * 720;
      const z = -300 + rand() * 410;
      const d = trackDist(x, z);
      if (d < W + 14 || d > 70) continue;
      const a = Math.floor(rand() * 4) * (Math.PI / 2);
      tryPlace(casa, casas, x, z, Math.sin(a), Math.cos(a), 0.9 + rand() * 0.3, 1.0 + rand() * 0.4, W + 6);
    }
  }
  const houseMeshes = (g: HouseGeos, list: Placed[], name: string): void => {
    const body = new THREE.InstancedMesh(g.body, mat, Math.max(1, list.length));
    body.name = `${name}Body`;
    const det = new THREE.InstancedMesh(g.detail, mat, Math.max(1, list.length));
    det.name = `${name}Detail`;
    const col = new THREE.Color();
    list.forEach((p, i) => {
      compose(p.x, 0, p.z, p.yaw, p.sx, p.sy, 1);
      body.setMatrixAt(i, _m);
      det.setMatrixAt(i, _m);
      body.setColorAt(i, col.setHex(p.tint));
    });
    body.count = list.length;
    det.count = list.length;
    finish(body, false);
    finish(det, false);
  };
  houseMeshes(casa, casas, 'veniseCasa');
  houseMeshes(palazzo, palazzi, 'venisePalazzo');

  // =====================================================================================
  // Pieux d'amarrage rayés (pali), gondoles, vaporetti, linge, pigeons
  // =====================================================================================
  const palo = (() => {
    const b = new PropKit();
    b.cyl(0, GROUND_Y, 0, 0.17, 4.8, VEN.white, undefined, 6);
    b.cyl(0, GROUND_Y + 2.6, 0, 0.18, 1.1, VEN.blue, undefined, 6);
    b.cone(0, GROUND_Y + 4.8, 0, 0.24, 0.45, VEN.blue, undefined, true);
    return b.build();
  })();
  const paliPos: Array<[number, number]> = [];
  // Riva : rangées de pieux devant la lagune (hors bouches des rii)
  for (let x = 122; x < 445; x += 8) {
    if (RII.some((r) => Math.abs(r.x - x) < RIO_HALF + 3)) continue;
    paliPos.push([x + (rand() - 0.5), LAGOON_Z + 2.5 + rand()]);
    if (rand() < 0.25) paliPos.push([x + 1.2, LAGOON_Z + 9 + rand()]);
  }
  // Grand Canal : pieux devant les palais (les deux rives)
  {
    const pts = GRAND_CANAL.pts;
    for (let i = 1; i < 7; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const tx = (bx - ax) / len;
      const tz = (bz - az) / len;
      for (let u = 5; u < len; u += 18) {
        for (const sg of [-1, 1]) {
          const off = GRAND_CANAL.half - 2;
          const x = ax + tx * u - tz * sg * off;
          const z = az + tz * u + tx * sg * off;
          if (trackDist(x, z) < W + 1) continue;
          paliPos.push([x, z]);
          if (rand() < 0.5) paliPos.push([x + tx * 1.4, z + tz * 1.4]);
        }
      }
    }
  }
  {
    const m = new THREE.InstancedMesh(palo, mat, paliPos.length);
    m.name = 'venisePali';
    paliPos.forEach(([x, z], i) => {
      compose(x, 0, z, rand() * 6, 1, 0.9 + rand() * 0.25, 1, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.08);
      m.setMatrixAt(i, _m);
    });
    finish(m, false);
  }

  // --- Gondoles (noires, fer de proue, coussin rouge, gondolier en marinière et canotier)
  const gondolaGeo = (() => {
    const b = new PropKit();
    b.box(0, -0.25, 0, 1.4, 0.55, 7.0, VEN.gondola);
    b.prim('box', 0, 0.25, 4.2, 0.9, 0.35, 2.2, VEN.gondola, 0, undefined, -0.35);
    b.prim('box', 0, 0.3, -4.1, 0.9, 0.35, 2.0, VEN.gondola, 0, undefined, 0.35);
    // fer de proue (« ferro ») et ses dents
    b.box(0, 0.6, 5.25, 0.1, 1.3, 0.25, 0xd8d8d8);
    for (let i = 0; i < 3; i++) b.box(0, 0.78 + i * 0.2, 5.45, 0.08, 0.07, 0.35, 0xd8d8d8);
    b.box(0, 1.25, 5.25, 0.1, 0.3, 0.55, 0xd8d8d8);
    // coussin rouge et dorures
    b.box(0, 0.05, 0.3, 1.0, 0.35, 1.6, 0xb3202a);
    b.box(0, 0.05, -0.6, 1.0, 0.65, 0.2, VEN.gold);
    // gondolier (poupe) : jambes, marinière, tête, canotier à ruban rouge, rame
    const gz = -3.0;
    b.box(0, 0.05, gz, 0.4, 0.9, 0.3, VEN.black);
    b.box(0, 0.95, gz, 0.52, 0.8, 0.36, VEN.white);
    b.box(0, 1.25, gz, 0.54, 0.2, 0.38, 0x1f3a93); // marinière
    b.box(0, 1.75, gz, 0.3, 0.32, 0.3, 0xf1c9a5);
    b.cyl(0, 2.05, gz, 0.4, 0.04, 0xf2d27a, undefined, 6);
    b.box(0, 2.09, gz, 0.34, 0.16, 0.34, VEN.red);
    b.beam(new THREE.Vector3(0.35, 1.4, gz + 0.2), new THREE.Vector3(0.6, -0.8, gz - 2.2), 0.08, VEN.wood);
    return b.build();
  })();
  const canalCum: number[] = [0];
  for (let i = 1; i < GRAND_CANAL.pts.length; i++) {
    const [ax, az] = GRAND_CANAL.pts[i - 1];
    const [bx, bz] = GRAND_CANAL.pts[i];
    canalCum.push(canalCum[i - 1] + Math.hypot(bx - ax, bz - az));
  }
  /** Bateau en va-et-vient sur [a, b] (abscisses du Grand Canal) : aucun ne passe sous un pont. */
  interface Mover {
    a: number;
    b: number;
    off: number;
    speed: number;
    lat: number;
  }
  const moored: Array<[number, number, number]> = [];
  for (let x = 128; x < 440; x += 8.5) {
    if (RII.some((r) => Math.abs(r.x - x) < RIO_HALF + 5)) continue;
    if (rand() < 0.45) continue;
    moored.push([x, LAGOON_Z + 5.5 + rand() * 0.6, Math.PI / 2 + (rand() - 0.5) * 0.15]);
  }
  // amarrées au pied des palais du Grand Canal (rive est, face à la fondamenta)
  for (let u = 160; u < 520; u += 30) {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    polyAt(GRAND_CANAL.pts, canalCum, u, p, t);
    const x = p.x - t.z * -(GRAND_CANAL.half - 3.2);
    const z = p.z + t.x * -(GRAND_CANAL.half - 3.2);
    if (trackDist(x, z) < W + 2) continue;
    moored.push([x, z, Math.atan2(t.x, t.z)]);
  }
  const movers: Mover[] = [
    { a: 395, b: 540, off: 40, speed: 2.4, lat: 5 }, // entre le Rialto et le pont de bois (gondolier chanteur)
    { a: 120, b: 345, off: 0, speed: 2.2, lat: -6 },
    { a: 590, b: 860, off: 90, speed: 2.8, lat: 4 },
  ];
  const gondolas = new THREE.InstancedMesh(gondolaGeo, mat, moored.length + movers.length);
  gondolas.name = 'veniseGondolas';
  gondolas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  moored.forEach(([x, z, yaw], i) => {
    compose(x, WATER_Y + 0.15, z, yaw, 1, 1, 1);
    gondolas.setMatrixAt(i, _m);
  });
  finish(gondolas, true);
  gondolas.frustumCulled = false;

  // --- Vaporetti (bus d'eau génériques : coque blanche, cabine vitrée, toit)
  const vapGeo = (() => {
    const b = new PropKit();
    b.box(0, -0.6, 0, 4.4, 1.3, 18, VEN.white);
    b.prim('box', 0, 0.2, 9.4, 3.4, 0.7, 2.0, VEN.white, 0, undefined, -0.25);
    b.box(0, 0.65, 0, 4.5, 0.3, 18.2, 0x3a3a3a); // liston
    b.box(0, 0.7, -1.5, 4.0, 2.0, 11, 0xf3efe4); // cabine
    b.box(0, 1.25, -1.5, 4.06, 0.8, 10.6, 0x3b5566); // vitrage
    b.box(0, 2.7, -1.5, 4.4, 0.25, 12, 0xf2c94c); // toit jaune
    b.box(0, 2.95, 5.6, 1.6, 1.0, 1.6, VEN.white); // timonerie
    b.box(0, 3.2, 5.6, 1.66, 0.45, 1.66, 0x3b5566);
    for (const sx of [-1, 1]) b.prim('torus', sx * 2.25, 1.3, 3.5, 0.45, 0.45, 3, 0xe8463c, Math.PI / 2);
    return b.build();
  })();
  const vapMovers: Mover[] = [
    { a: 120, b: 340, off: 100, speed: 5.5, lat: -1.5 },
    { a: 720, b: 1140, off: 0, speed: 6, lat: 2 },
  ];
  const vaporetti = new THREE.InstancedMesh(vapGeo, mat, vapMovers.length);
  vaporetti.name = 'veniseVaporetti';
  vaporetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  finish(vaporetti, true);
  vaporetti.frustumCulled = false;
  const boats: THREE.Vector3[] = [...movers, ...vapMovers].map(() => new THREE.Vector3());
  const bp = new THREE.Vector3();
  const bt = new THREE.Vector3();
  const placeMover = (mv: Mover, time: number, mesh: THREE.InstancedMesh, i: number, out: THREE.Vector3): void => {
    const len = mv.b - mv.a;
    const ph = (((mv.off + mv.speed * time) % (2 * len)) + 2 * len) % (2 * len);
    const fwd = ph < len;
    const u = fwd ? mv.a + ph : mv.b - (ph - len);
    polyAt(GRAND_CANAL.pts, canalCum, u, bp, bt);
    const lat = fwd ? mv.lat : -mv.lat; // on tient sa droite
    const x = bp.x - bt.z * lat;
    const z = bp.z + bt.x * lat;
    const yaw = fwd ? Math.atan2(bt.x, bt.z) : Math.atan2(-bt.x, -bt.z);
    out.set(x, WATER_Y + 0.15 + Math.sin(time * 1.7 + i) * 0.05, z);
    compose(out.x, out.y, out.z, yaw, 1, 1, 1, Math.sin(time * 1.3 + i) * 0.03, Math.sin(time * 0.9 + i * 2) * 0.04);
    mesh.setMatrixAt(i, _m);
  };

  // --- Bulle du gondolier chanteur (sprite, navigateur seulement)
  let bubble: THREE.Sprite | null = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 128;
    const g = cv.getContext('2d');
    if (g) {
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#1b1b1b';
      g.lineWidth = 6;
      g.beginPath();
      g.ellipse(128, 54, 118, 46, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(96, 94);
      g.lineTo(80, 124);
      g.lineTo(122, 98);
      g.fill();
      g.fillStyle = '#c8102e';
      g.font = 'bold 34px serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('\u266A O sole miooo \u266B', 128, 54);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      bubble.scale.set(7, 3.5, 1);
      bubble.name = 'veniseGondolierBubble';
      track.decor.add(bubble);
    }
  }

  // --- Linge tendu au-dessus des calli (fil + vêtements colorés)
  const laundryGeo = (() => {
    const b = new PropKit();
    const span = 2 * (W + 1.3);
    b.box(0, 0, 0, span, 0.05, 0.05, 0xe8e4dc);
    let x = -span / 2 + 2;
    let i = 0;
    while (x < span / 2 - 2) {
      const c = VEN.laundry[i % VEN.laundry.length];
      const kind = i % 3;
      if (kind === 0) b.box(x, -1.1, 0, 0.9, 1.1, 0.06, c); // drap
      else if (kind === 1) {
        b.box(x, -0.7, 0, 0.8, 0.7, 0.06, c); // tee-shirt
        b.box(x, -0.3, 0, 1.3, 0.25, 0.06, c);
      } else {
        for (const lx of [-0.2, 0.2]) b.box(x + lx, -1.0, 0, 0.28, 1.0, 0.06, c); // pantalon
      }
      x += 2.1 + (i % 2) * 0.8;
      i++;
    }
    return b.build();
  })();
  const lines: Array<{ x: number; y: number; z: number; yaw: number; sx: number }> = [];
  {
    // calli (cap nord) et rue du nord
    const s0 = sAt(465, 50);
    const s1 = sAt(435, -88);
    for (let s = s0; s < s1; s += 13) {
      const f = frame(s);
      lines.push({ x: f.p.x, y: 7.5 + rand() * 2, z: f.p.z, yaw: Math.atan2(f.r.x, f.r.z) - Math.PI / 2, sx: 1 });
    }
    for (let s = sAt(160, VENISE.northZ); s < sAt(80, VENISE.northZ); s += 26) {
      const f = frame(s);
      lines.push({ x: f.p.x, y: 8 + rand() * 2, z: f.p.z, yaw: Math.atan2(f.r.x, f.r.z) - Math.PI / 2, sx: 1 });
    }
    // calle stretta : fils courts
    for (let x = cor.x0 + 10; x < cor.x1 - 8; x += 14) {
      if (Math.abs(x - sottoX) < 10) continue;
      lines.push({ x, y: 6.5 + rand() * 1.5, z: cor.z, yaw: Math.PI / 2, sx: (2 * cor.half + 1.8) / (2 * (W + 1.3)) });
    }
  }
  {
    const m = new THREE.InstancedMesh(laundryGeo, mat, Math.max(1, lines.length));
    m.name = 'veniseLaundry';
    lines.forEach((l, i) => {
      compose(l.x, l.y, l.z, l.yaw, l.sx, 1, 1);
      m.setMatrixAt(i, _m);
    });
    m.count = lines.length;
    finish(m, false);
  }

  // --- Pigeons de la place Saint-Marc (au sol + une volée qui tourne au-dessus de la place)
  const pigeonGeo = (() => {
    const b = new PropKit();
    b.prim('box', 0, 0.22, 0, 0.22, 0.2, 0.4, VEN.pigeon, 0, undefined, -0.25);
    b.prim('box', 0, 0.38, 0.17, 0.14, 0.14, 0.14, 0x6f7b8c);
    b.box(0, 0.33, 0.26, 0.04, 0.04, 0.08, 0xe0a040);
    b.prim('box', 0, 0.27, -0.02, 0.6, 0.04, 0.26, 0x9aa1ad);
    return b.build();
  })();
  const pigeons: Array<{ x: number; z: number; yaw: number; fly: boolean; a: number; r: number; h: number }> = [];
  {
    const p = VENISE.piazza;
    let guard = 0;
    while (pigeons.length < 64 && guard++ < 3000) {
      const x = p.x0 + 4 + rand() * (90 - p.x0);
      const z = p.z0 + 4 + rand() * (p.z1 - p.z0 - 8);
      const lat = Math.abs(spline.lateralOf(x, z));
      if (lat < W + 0.8 && lat > R) {
        pigeons.push({ x, z, yaw: rand() * 6.3, fly: false, a: 0, r: 0, h: 0 });
      } else if (lat > W + 1.5 && Math.abs(z) < 22) {
        pigeons.push({ x, z, yaw: rand() * 6.3, fly: false, a: 0, r: 0, h: 0 });
      }
    }
    for (let i = 0; i < FLOCK; i++) pigeons.push({ x: 20, z: 0, yaw: 0, fly: true, a: rand() * 6.3, r: 14 + rand() * 10, h: 16 + rand() * 6 });
  }
  const pigeonMesh = new THREE.InstancedMesh(pigeonGeo, mat, pigeons.length);
  pigeonMesh.name = 'venisePigeons';
  pigeonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  pigeons.forEach((pg, i) => {
    compose(pg.x, 0, pg.z, pg.yaw, 1.4, 1.4, 1.4);
    pigeonMesh.setMatrixAt(i, _m);
  });
  finish(pigeonMesh, false);
  pigeonMesh.frustumCulled = false;

  // =====================================================================================
  // Eau (lagune + canaux) et nappe d'acqua alta
  // =====================================================================================
  let floodGeo: THREE.BufferGeometry | null = null;
  {
    const fb = new GeometryBatch();
    const step = 2;
    const pad = 5;
    for (let s = ford[0] - pad; s < ford[1] + pad; s += step) {
      const A = frame(s);
      const B = frame(s + step);
      const y = Math.max(A.p.y, B.p.y) + 0.12;
      const yy = Math.min(y, -0.25);
      fb.quad(
        A.p.clone().addScaledVector(A.r, -(W + 8)).setY(yy),
        B.p.clone().addScaledVector(B.r, -(W + 8)).setY(yy),
        B.p.clone().addScaledVector(B.r, W + 0.6).setY(yy),
        A.p.clone().addScaledVector(A.r, W + 0.6).setY(yy),
        C(0xffffff),
        UP,
      );
    }
    floodGeo = fb.build();
    floodGeo.deleteAttribute('color');
    // UV planaires (monde) pour le défilement
    const pos = floodGeo.getAttribute('position');
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i);
      uv[i * 2 + 1] = pos.getZ(i);
    }
    floodGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  const center = new THREE.Vector3(180, 0, -20);
  const water = buildWaterPlanes(center, 2400, WATER_Y, floodGeo);
  track.decor.add(water.lagoon);
  if (water.flood) track.decor.add(water.flood);

  // =====================================================================================
  // Assemblage
  // =====================================================================================
  const staticTriangles = k.triangles;
  const staticMesh = new THREE.Mesh(k.build(), mat);
  staticMesh.name = 'veniseStatic';
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  track.decor.add(staticMesh);
  const groundMesh = new THREE.Mesh(ground.build(), mat);
  groundMesh.name = 'veniseGround';
  groundMesh.receiveShadow = true;
  track.decor.add(groundMesh);

  const bubbleOffset = new THREE.Vector3(0, 4.6, 0);
  return {
    obstacles: [],
    boats,
    stats: { staticTriangles, houses: casas.length, palazzi: palazzi.length, gondolas: moored.length + movers.length, pali: paliPos.length, pigeons: pigeons.length },
    update(_dt: number, time: number): void {
      water.update(time);
      for (let i = 0; i < movers.length; i++) placeMover(movers[i], time, gondolas, moored.length + i, boats[i]);
      gondolas.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < vapMovers.length; i++) placeMover(vapMovers[i], time, vaporetti, i, boats[movers.length + i]);
      vaporetti.instanceMatrix.needsUpdate = true;
      if (bubble) {
        bubble.position.copy(boats[0]).add(bubbleOffset);
        const s = 1 + Math.sin(time * 4) * 0.06;
        bubble.scale.set(7 * s, 3.5 * s, 1);
      }
      // volée de pigeons au-dessus de la place
      const base = pigeons.length - FLOCK;
      for (let i = base; i < pigeons.length; i++) {
        const pg = pigeons[i];
        const a = pg.a + time * (0.5 + (i % 5) * 0.06);
        const x = 20 + Math.cos(a) * pg.r;
        const z = Math.sin(a) * pg.r;
        const flap = Math.sin(time * 18 + i) * 0.5;
        compose(x, pg.h + Math.sin(time * 2 + i) * 0.6, z, a + Math.PI, 1.4, 1.4, 1.4, 0, flap);
        pigeonMesh.setMatrixAt(i, _m);
      }
      pigeonMesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export { gothicWindow, arcadeBuilding };
