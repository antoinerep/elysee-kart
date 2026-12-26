/**
 * Venise — décor complet du « Gran Premio dei Canali » : place Saint-Marc dallée, café, pigeons et carnaval ; Riva et sa
 * lagune (gondoles, pontons, station flottante) ; calli à linge, campiello ; rio de la ronde bordé de façades les pieds dans
 * l'eau ; anse nord et ses îles ; marché avant le Rialto ; Grand Canal. La ville elle-même est dans `ville.ts`, les sols dans
 * `ground.ts`, l'eau dans `water.ts`. Monuments d'origine conservés (`monuments.ts`). Affichage seulement.
 */
import { ACQUA_CLEAR, ACQUA_WATER, dressAcqua, floodGeometry, type AcquaInfo } from './acqua';
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { GeometryBatch, mulberry32 } from '../../TrackBuilder';
import { boatRoute, type BoatPose, type BoatRoute } from '../common/boatRoute';
import { cullBeyond } from '../common/sectors';
import { dropUndersides } from '../common/groundDetail';
import { createSkyline } from '../common/skyline';
import { treeRound } from '../common/trees';
import { ledge } from '../londres/street';
import { planter, table } from '../rome/street';
import { CARNAVAL_WATER, dressCarnaval, flowerBoat, paradeBarge, PIAZZA_STALLS, type CarnavalInfo } from './carnaval';
import { landSteps } from './ground';
import { DirectBatch, PropKit, VEN, placeY, veniseMaterial } from './kit';
import { CANALS, GRAND_CANAL, LAGOON_Z, RII, RIO_HALF, VENISE, offsetLine, waterDist, type XZ } from './layout';
import { basilica, bridgeOfSighs, campanile, dogePalace, piazzaBuildings, salute, sanGiorgio, sottoportego, wellHead } from './monuments';
import { boatStop, furnace, gondola, jetty, lantern, launch, palo, reveller, stall, stoneBridge, topo } from './street';
import { GRANDE, QUIET, RIO, STREET, VENISE_SKYLINE } from './town';
import { VeniseVille, rect, type CrowdZone } from './ville';
import { buildWaterPlanes } from './water';
import type { Steps } from '../../../core/steps';

export interface VeniseDecorInput {
  /** Mode « Acqua alta ». */
  acqua?: boolean;
  track: BuiltTrack;
  s: { gap: [number, number]; ford: [number, number]; rialto: [number, number]; bridgeCrests: number[] };
  /** Calle stretta (raccourci) : z constant, de x0 (ouest) à x1 (est). */
  corridor: { x0: number; x1: number; z: number; half: number };
  rialtoRise: number;
  /** Soir de carnaval : abscisse (m) de l'entrée du raccourci, dont le panneau reste dégagé. */
  carnaval?: { shortcutS: number };
}

/** Tronçon de mur au bord de l'eau, dessiné en garde-corps à colonnettes. */
export interface WaterSide {
  s0: number;
  s1: number;
  side: 1 | -1;
}

export interface VeniseDecor {
  acqua?: AcquaInfo;
  obstacles: { position: THREE.Vector3; radius: number }[];
  /** Gondoles et vaporetti en mouvement (positions monde, tests). */
  boats: THREE.Vector3[];
  ville: VeniseVille;
  waterSides: WaterSide[];
  carnaval?: CarnavalInfo;
  /** Décor fixe et sol de la ville, versés avec les murs et la chaussée en fin de construction. */
  props: THREE.BufferGeometry;
  fine: THREE.BufferGeometry;
  ground: THREE.BufferGeometry;
  stats: { staticTriangles: number; houses: number; palazzi: number; gondolas: number; pali: number; pigeons: number; people: number };
  update(dt: number, time: number): void;
}

/** Niveau de l'eau : assez haut pour se voir depuis la chaussée, sous l'acqua alta (−0,55 m). */
export const WATER_Y = -0.62;
/** Dessus du terre-plein. */
const LAND_Y = -0.04;
/** Volée de pigeons qui tourne au-dessus de la place. */
const FLOCK = 12;
const GROUND_Y = -1.2;
const PI = Math.PI;

/** Teintes de sol → appareillage (cf. `veniseGroundKind`). */
const PIAZZA = VEN.piazza;
const SLAB = VEN.slab;
const BRICK = VEN.chevrons;
const QUAY = VEN.quay;

/** Appareillage d'une teinte de sol de la ville. */
export const groundPaving = (hex: number): 'piazza' | 'istria' | 'chevrons' | 'masegni' | null =>
  hex === PIAZZA ? 'piazza' : hex === SLAB ? 'istria' : hex === BRICK ? 'chevrons' : hex === QUAY ? 'masegni' : null;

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

/** Tronçons de mur qui longent l'eau (au moins 14 m, hors ponts et grand saut). */
function findWaterSides(track: BuiltTrack, gap: readonly [number, number]): WaterSide[] {
  const { spline } = track;
  const L = track.length;
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const out: WaterSide[] = [];
  const STEP = 1.2;
  const n = Math.floor(L / STEP);
  for (const side of [-1, 1] as const) {
    let from = -1;
    for (let i = 0; i <= n; i++) {
      const s = i * STEP;
      spline.frameAt(Math.min(s, L - 0.01), p, t, r);
      const d = side * (track.wallHalfWidth + 3.6);
      const wet = i < n && p.y < 0.35 && (s < gap[0] - 3 || s > gap[1] + 3) && waterDist(p.x + r.x * d, p.z + r.z * d) < 0;
      if (wet && from < 0) from = s;
      if (!wet && from >= 0) {
        if (s - from >= 14) out.push({ s0: from, s1: s, side });
        from = -1;
      }
    }
  }
  return out;
}

export function* buildVeniseDecor(input: VeniseDecorInput): Steps<VeniseDecor> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _p = new THREE.Vector3();
  const { track } = input;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const rand = mulberry32(1797);
  const mat = veniseMaterial();
  const k = new PropKit();
  /** Petit relief (balcons, stores, barques, pieux, tables…) : secteurs à part, non dessinés de loin. */
  const fine = new PropKit();
  yield;
  const ville = new VeniseVille(track, k, fine, rand, WATER_Y, input.carnaval !== undefined, input.acqua === true);
  yield;
  const fete = input.carnaval !== undefined;
  yield* ville.markGround();
  const { skin } = ville;
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const frame = (s: number): { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3 } => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(((s % L) + L) % L, p, t, r);
    return { p, t, r };
  };
  const sAt = (x: number, z: number): number => spline.project(_p.set(x, 0, z)).t * L;
  const cor = input.corridor;
  const campiello = VENISE.campiello;
  const canal = (id: string): (typeof CANALS)[number] => CANALS.find((c) => c.id === id) as (typeof CANALS)[number];
  /** Panneau peint, face +z. */
  const sign = (m: THREE.Matrix4, y: number, z: number, w: number, h: number, cell: string): void => skin.panel(m, -w / 2, w / 2, y, y + h, z, cell);

  // =====================================================================================
  // Sol de la ville, margelles et murs de quai
  // =====================================================================================
  const ground = new DirectBatch();
  yield* landSteps(
    ground,
    k.batch,
    {
      bounds: [-225, -321, 585, 261], cell: 3, water: waterDist, track: ville.dist, edge: W + 0.45, coast: 98, y: LAND_Y, waterY: WATER_Y,
      color: (x, z) => {
        if (x > -63 && x < 105 && z > -40 && z < 42) return PIAZZA;
        if ((x > 27 && x < 118 && z > 41) || (x > -110 && x < 34 && z < -166)) return SLAB;
        if (x > 392 || (x > 196 && x < 336 && z < -76)) return BRICK;
        return QUAY;
      },
    },
    VEN.istria, 0xc9b79c, 0x7d8a68,
  );

  // =====================================================================================
  // Monuments
  // =====================================================================================
  basilica(k);
  campanile(k);
  dogePalace(k);
  piazzaBuildings(k, input.carnaval !== undefined);
  bridgeOfSighs(k, RII[0].x);
  salute(k);
  sanGiorgio(k);
  wellHead(k, campiello[0], 0, campiello[1]);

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
  // Emprises réservées, puis rangées de maisons
  // =====================================================================================
  const sottoX = (cor.x0 + cor.x1) / 2;
  sottoportego(k, sottoX, cor.z, 0, 2 * cor.half + 0.6, VEN.rust);
  const sFurnace = sAt(141, VENISE.northZ);
  const [sm0, sm1] = [sAt(19, -166), sAt(-24, -195)];
  const near = (s0: number, s1: number, side: 1 | -1, a: number, b: number): XZ[] => {
    const out: XZ[] = [];
    for (let i = 0; i <= 6; i++) out.push(ville.at(s0 + ((s1 - s0) * i) / 6, side * (W + a)));
    for (let i = 6; i >= 0; i--) out.push(ville.at(s0 + ((s1 - s0) * i) / 6, side * (W + b)));
    return out;
  };
  yield;
  ville.reserve(
    rect(-62, -35, -50, 35), // aile du fond de la place
    rect(-50, -38.5, 100, 38.5), // Procuratie et place
    rect(66, 14, 106, 92), // Piazzetta
    rect(28, 92, 117, 128), // molo
    rect(103, -32, 145, 20), // basilique
    rect(98, 16, 157, 88), // palais des Doges et rio des Soupirs
    rect(156, 28, 191, 88), // prisons
    rect(37, 53, 71, 93), // bibliothèque
    rect(-96, -215, -24, -176), // Rialto et ses abords
    rect(cor.x0 - 6, cor.z - cor.half - 0.8, cor.x1 + 6, cor.z + cor.half + 0.8), // calle stretta
    rect(sottoX - 6, cor.z - cor.half - 7, sottoX + 6, cor.z + cor.half + 7), // sottoportego
    near(sFurnace - 6, sFurnace + 6, 1, 0, 7),
    near(sm0, sm1, 1, 0, 8.4),
  );
  ville.occ.markDisk(campiello[0], campiello[1], 16.5);
  // petits ponts et ruelles qui y mènent : [x, z, cap, portée, largeur]
  const bridges = [
    [388, -67, PI / 2, 21, 3.4], [104, -67, PI / 2, 21, 3.4], [420.5, -15, 0, 20.5, 3.4], [6, -116, -0.42, 21, 3.4],
    [215, 46, 0, 17.5, 3.2], [275, 40, 0, 17.5, 3.2], [335, 50, 0, 17.5, 3.2], [185, -67, PI / 2, 21, 3.2],
  ] as const;
  for (const [x, z, yaw, len, w] of bridges) {
    const m = placeY(x, 0, z, yaw);
    stoneBridge(k, m, len, w, 2.3, WATER_Y);
    const P = (a: number, b: number): XZ => {
      _p.set(a, 0, b).applyMatrix4(m);
      return [_p.x, _p.z];
    };
    for (const s of [-1, 1]) ville.reserve([P((s * len) / 2 - s, -1.9), P((s * len) / 2 + s * 11, -1.9), P((s * len) / 2 + s * 11, 1.9), P((s * len) / 2 - s, 1.9)]);
  }
  // --- Rangées au bord des fondamenta (les tronçons occupés par un monument, une place ou l'eau restent libres)
  const [sRiva, sEst, sCalli, sNord] = [sAt(150, VENISE.rivaZ), sAt(425, VENISE.rivaZ), sAt(465, 40), sAt(435, VENISE.northZ)];
  const [sBoucle, sBout, sOuest, sBois] = [sAt(352, -94), sAt(186, -94), sAt(-104, -190), sAt(-98, -1)];
  ville.roadRow(sRiva, sEst, -1, 3.7, STREET);
  ville.roadRow(sEst, sCalli, -1, 2, STREET);
  ville.roadRow(sEst - 6, sCalli, 1, 2.6, STREET);
  ville.roadRow(sCalli, sNord, 1, 1.9, STREET);
  ville.roadRow(sCalli, sNord, -1, 1.9, STREET);
  ville.roadRow(sNord, sBoucle, 1, 2.6, STREET);
  yield;
  ville.roadRow(sBoucle, sBout, 1, 2, STREET);
  yield;
  ville.roadRow(sBoucle, sBout, -1, 2, QUIET);
  ville.roadRow(sBout, sFurnace - 5, 1, 2.6, STREET);
  ville.roadRow(sFurnace - 5, sFurnace + 5, 1, 7.6, STREET);
  ville.roadRow(sFurnace + 5, sm0, 1, 2.6, STREET);
  ville.roadRow(sm0, sm1, 1, 9, STREET);
  ville.roadRow(sOuest - 8, sBois, 1, 2.8, { ...STREET, facades: [...STREET.facades, 'palazzoRose', 'palazzoMarbre'] });
  // --- Calle stretta : façades des deux côtés de la ruelle
  for (const g of [-1, 1] as const) {
    ville.lineRow([[cor.x0 + 2, cor.z], [sottoX - 6.2, cor.z]], g, cor.half + 1.1, QUIET);
    ville.lineRow([[sottoX + 6.2, cor.z], [cor.x1 - 2, cor.z]], g, cor.half + 1.1, QUIET);
  }
  yield;
  // --- Les pieds dans l'eau : deux rives de chaque canal, puis la rive est de la lagune
  for (const c of CANALS) {
    if (c.id === 'ouest') continue;
    for (const g of [-1, 1] as const) ville.lineRow(c.pts, g, c.half + 0.12, c.id === 'grande' ? GRANDE : RIO, { wet: true, dress: true });
  }
  yield;
  ville.lineRow([[446, 119], [446, 190]], -1, 0.12, GRANDE, { wet: true, dress: true });
  for (const [x, g] of [[206, 1], [328, -1]] as const) ville.lineRow([[x, -258], [x, -176]], g, 0.12, RIO, { wet: true, dress: true });
  yield* ville.fill(92);

  // =====================================================================================
  // Place Saint-Marc : café, estrade, carnaval ; Piazzetta et molo
  // =====================================================================================
  const TONES = [0xc8302c, 0x2f8f7a, 0x5a2a6a, 0x2f6fa8, 0xd0782e, 0x8a2a4a] as const;
  const TRIMS = [0xe3b23c, 0xfff4dc, 0xe3b23c, 0xf2d27a] as const;
  let costumed = 0;
  const mask = (x: number, z: number, yaw: number): void => {
    if (ville.dist(x, z) < W + 1) return;
    // un matin d'acqua alta, personne n'est costumé
    if (!input.acqua) reveller(fine, placeY(x, 0, z, yaw), TONES[costumed % TONES.length], TRIMS[costumed % TRIMS.length], costumed % 3 === 1);
    costumed++;
  };
  for (let x = -44; x <= 38; x += 4.6)
    for (const z of [-19.6, 19.6]) {
      if (z < 0 && Math.abs(x + 6) < 6) continue;
      if (z > 0 && x > 34) continue;
      if (input.acqua && (ACQUA_CLEAR(x, z) || Math.round(x / 4.6) % 2)) continue;
      if (fete && PIAZZA_STALLS.some(([sx, sz]) => sz * z > 0 && Math.abs(sx - x) < 3.4)) continue;
      const m = placeY(x, 0, z + (rand() - 0.5), rand() * 0.6);
      const i = Math.round(x / 4.6);
      table(fine, m, 0, 0, i % 2 ? [0xf4ead2, 0x2f7f6a, 0xc8503a][Math.abs(i) % 3] : null, [0x2f7f6a, 0xc8503a][Math.abs(i) % 2]);
      ville.person('piazza', x + 0.95, z + 0.6, -1.6, 'idle', {}, true);
    }
  if (!input.acqua) {
    k.box(-6, 0, -19, 7, 0.4, 5, VEN.wood);
    for (const px of [-9.2, -2.8]) for (const pz of [-21.2, -16.8]) k.box(px, 0.4, pz, 0.14, 3.2, 0.14, 0xe8e0cc);
    k.prim('cone4', -6, 4.1, -19, 5, 1.2, 3.8, 0xb9302a, PI / 4);
    k.box(-6, 0.4, -20.2, 2, 1.0, 0.8, VEN.black); // piano
    for (const [i, x] of [-8.2, -6, -3.8].entries()) ville.crowds.piazza.add(x, 0.4, -18.4 - (i % 2) * 0.6, 0, 'idle', { cloth: 0x1e1e22, pants: 0x1e1e22 });
  }
  // dos de l'aile du fond et bouts des Procuratie : façades d'eau sur le Grand Canal
  for (const g of [-1, 1]) {
    skin.panel(placeY(-61.05, 0, g * 24, -PI / 2), -11, 11, 0, 14.6, 0, 'palazzoMarbre', [0, 0.05, 1, 1]);
    skin.panel(placeY(-61.05, 0, g * 24, -PI / 2), -11, 11, 2 * WATER_Y - 14.6, 2 * WATER_Y, 0, 'palazzoMarbre', [0, 1, 1, 0.05], 0xc8d6d0);
  }
  for (const [x, z, yaw, w, cell] of [[-50.05, -31, -PI / 2, 14, 'palazzoRose'], [-50.05, 31, -PI / 2, 14, 'palazzoOcre'], [44.05, 31, PI / 2, 14, 'palazzoMarbre'], [-56, -35.05, PI, 10, 'casaRose'], [-56, 35.05, 0, 10, 'casaOcre']] as const) skin.panel(placeY(x, 0, z, yaw), -w / 2, w / 2, 0, 14.4, 0, cell);
  for (const x of [-37, -11, 15, 41, 67]) skin.panel(placeY(x, 0, -38.05, PI), -13, 13, 0, 14.4, 0, x % 2 ? 'casaOcre' : 'palazzoRose', [0, 0, 1, 1]);
  skin.panel(placeY(-61.1, 0, 0, -PI / 2), -13.4, 13.4, 8.7, 14.4, 0, 'palazzoMarbre', [0, 0.55, 1, 0.98]);
  sign(placeY(24, 0, -23.7, 0), 4.45, 0.35, 8, 1.2, 'ensCaffe');
  // bannières d'Arlequin entre les arcades
  for (const [i, x] of [-41.2, -19.6, 2, 45.2, 66.8].entries()) skin.panel(placeY(x, 0, -23.6, 0), -0.95, 0.95, 5.6, 11.2, 0.2, i % 2 ? 'arlequin1' : 'arlequin2');
  for (const [i, x] of [-38, -16.4, 5.2, 30].entries()) skin.panel(placeY(x, 0, 23.6, PI), -0.95, 0.95, 5.6, 11.2, 0.2, i % 2 ? 'arlequin2' : 'arlequin1');
  for (const [x, z] of [[-30, -14.6], [-28.6, -15.2], [12, -14.8], [40, -15.5], [41.4, -14.9], [58, -16.5], [-14, 14.8], [18, 15], [19.4, 15.6], [34, 14.8], [62, 13], [48, 17], [96, -13], [97, -11.6]] as const) if (!fete) mask(x, z, z < 0 ? rand() * 0.8 : PI + rand() * 0.8);
  for (const [x, z, y] of [[74, 60, 1.6], [74.2, 62, 1.4], [97.6, 96, -2.4], [80, 119, 2.8], [81.6, 119.6, 2.6], [104, 119, -3]] as const) mask(x, z, y);
  for (let i = 0; i < (input.acqua ? 38 : 46); i++) {
    const x = -46 + rand() * 146;
    const z = (rand() < 0.5 ? -1 : 1) * (13.4 + rand() * 4.4);
    if (x > 44 && z > 0 && Math.hypot(x - 55, z - 30) < 8) continue;
    ville.person('piazza', x, z, rand() * 6.3, rand() < 0.55 ? 'walk' : 'idle', { range: 2 }, true);
  }
  for (let i = 0; i < (input.acqua ? 22 : 34); i++) {
    const x = 32 + rand() * 82;
    const z = 95 + rand() * 31;
    ville.person('piazza', x, z, rand() * 6.3, rand() < 0.5 ? 'walk' : 'idle', { range: 2.5 }, true);
  }
  ville.fans('piazza', sAt(20, 0), sAt(82, 16), -1, 26);
  ville.fans('piazza', sAt(85, 46), sAt(108, 101), 1, 22);

  // =====================================================================================
  // Riva : commerces, gondoles à l'amarre, pontons, station flottante
  // =====================================================================================
  /** Repère sur la fondamenta, à `lat` m derrière le mur, tourné vers la chaussée. */
  const quayside = (s: number, side: 1 | -1, lat: number): THREE.Matrix4 => ville.frame(s, side * (W + lat));
  // Gelato (cornet géant sur chariot) : Riva et campiello
  const gelato = (m: THREE.Matrix4): void => {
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
  const masks = (m: THREE.Matrix4): void => {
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
  // Étal de verre soufflé (vases et chevaux de couleurs vives)
  const glassStall = (m: THREE.Matrix4): void => {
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
  gelato(quayside(sAt(190, VENISE.rivaZ), -1, 1.9));
  masks(quayside(sAt(244, VENISE.rivaZ), -1, 1.2));
  glassStall(quayside(sAt(310, VENISE.rivaZ), -1, 1.5));
  gelato(quayside(sAt(384, VENISE.rivaZ), -1, 1.9));
  gelato(placeY(campiello[0] - 7, 0, campiello[1] + 9, -PI / 2));
  masks(placeY(campiello[0] + 2, 0, campiello[1] - 13, 0));
  masks(quayside(sAt(164, VENISE.northZ), 1, 1.1));
  const pali: Array<[number, number]> = [];
  const PALI = [VEN.blue, VEN.red, 0x2f7f6a] as const;
  const pole = (x: number, z: number, h = 3.4 + rand() * 0.9): void => {
    palo(fine, x, z, WATER_Y, h, PALI[pali.length % 3], (rand() - 0.5) * 0.12);
    pali.push([x, z]);
  };
  let moored = 0;
  const moor = (x: number, z: number, yaw: number, kind: 'gondole' | 'topo' | 'canot' = 'gondole'): void => {
    const m = placeY(x, WATER_Y + (kind === 'gondole' ? 0.12 : 0.15), z, yaw);
    if (kind === 'gondole') {
      gondola(fine, m, false);
      if (fete && moored % 3 === 0) flowerBoat(fine, m, false, moored);
    } else if (kind === 'topo') topo(fine, m, [0x2f7f98, 0xb5483a, 0x3f7f5a, 0xd9a03c][moored % 4], rand);
    else launch(fine, m);
    moored++;
  };
  let berths = 0;
  /** Place à quai et direction : l'embouchure du rio de la ronde reste libre, ses barques vont dans l'anse nord. */
  const berth = (x: number, z: number, dx: number, dz: number): readonly [number, number, number, number] =>
    x < -43 && z < -156 && z > -178 ? [223 + 9 * berths++, -183.5, 0, 1] : [x, z, dx, dz];
  // gondoles perpendiculaires au quai, entre deux rangs de pieux
  for (const [x0, n] of [[166, 6], [232, 5], [292, 5], [352, 5], [404, 6]] as const) {
    for (let i = 0; i <= n; i++) pole(x0 + i * 3, LAGOON_Z + 1.5 + (i % 2) * 0.3);
    for (let i = 0; i < n; i++) moor(x0 + 1.5 + i * 3, LAGOON_Z + 7.2 + rand() * 0.8, (rand() - 0.5) * 0.12 + PI);
    pole(x0, LAGOON_Z + 12);
    pole(x0 + n * 3, LAGOON_Z + 12);
  }
  sign(placeY(174.5, 0, LAGOON_Z + 0.4, PI), 2.4, 0, 5, 0.85, 'ensGondole');
  sign(placeY(174.5, 0, LAGOON_Z + 0.42, 0), 2.4, 0, 5, 0.85, 'ensGondole');
  for (const x of [172.1, 176.9]) k.box(x, 0, LAGOON_Z + 0.41, 0.12, 3.3, 0.12, 0x7a5236);
  for (const x of [198, 258, 322, 388]) {
    jetty(fine, placeY(x, 0, LAGOON_Z, 0), 2.6, 11, WATER_Y);
    pole(x - 1.8, LAGOON_Z + 11.4);
    pole(x + 1.8, LAGOON_Z + 11.4);
    moor(x + 3.4, LAGOON_Z + 6.4, 0.04, x % 4 ? 'canot' : 'topo');
  }
  {
    const m = placeY(316, 0, LAGOON_Z + 15, PI);
    boatStop(k, m, WATER_Y);
    sign(m, WATER_Y + 3.35, 2.2, 5.4, 0.9, 'ensFermata');
    jetty(fine, placeY(316, 0, LAGOON_Z, 0), 2.4, 13, WATER_Y);
    for (const x of [309.6, 322.4]) for (const z of [12, 18]) pole(x, LAGOON_Z + z, 4);
    for (let i = 0; i < 5; i++) ville.crowds.riva.add(312.6 + i * 1.7, WATER_Y + 0.55, LAGOON_Z + 14.4, PI + rand(), 'idle');
  }
  // chenal balisé et barques au large, au-delà de la ronde de la gondole
  for (const [x, z] of [[190, 160], [236, 164], [284, 168], [332, 172], [380, 176], [140, 150]] as const) {
    for (const [dx, dz] of [[0, 0], [0.7, 0.3], [0.3, 0.8]]) k.box(x + dx, WATER_Y - 1.5, z + dz, 0.26, 4.6, 0.26, 0x6a4a34);
    k.box(x + 0.3, WATER_Y + 2.2, z + 0.3, 1.3, 0.2, 1.3, 0x6a4a34);
  }
  for (const [x, z, y, kind] of [[212, 152, 1.4, 'topo'], [268, 155, 1.7, 'canot'], [352, 154, 1.3, 'topo'], [402, 157, 1.9, 'canot'], [150, 138, 1.2, 'topo'], [96, 147, 1.7, 'canot']] as const) moor(x, z, y, kind);
  for (let x = 40; x < 114; x += 3.4) {
    if (Math.abs(x - 78) < 6) continue;
    moor(x, 134.4, PI + (rand() - 0.5) * 0.1);
    if (Math.round(x) % 2) pole(x + 1.7, 129.8);
  }
  ville.strollers('riva', sAt(158, VENISE.rivaZ), sAt(425, VENISE.rivaZ), -1, 2.4, 42);
  ville.fans('riva', sAt(158, VENISE.rivaZ), sAt(420, VENISE.rivaZ), -1, 24);
  for (let i = 0; i < 12; i++) {
    // gondoliers en marinière au bord du quai
    const x = [166, 184, 232, 247, 292, 307, 352, 367, 404, 414, 199.6, 259.6][i];
    ville.person('riva', x + 0.6, LAGOON_Z - 1.1, PI + (rand() - 0.5), i % 3 ? 'idle' : 'cheer', { cloth: 0x2f4f9a, pants: 0x1e1e22, hair: 0xe8c878 }, true);
  }

  // =====================================================================================
  // Calli et campiello : linge, puits, arbre, masques
  // =====================================================================================
  const laundry = (m: THREE.Matrix4, span: number): void => {
    const two = (a: number, b: number, y0: number, y1: number, c: number): void => {
      k.face((a + b) / 2, y0, 0, b - a, y1 - y0, c, 0, m);
      k.face((a + b) / 2, y0, 0, b - a, y1 - y0, c, PI, m);
    };
    two(-span / 2, span / 2, 0, 0.06, 0xe8e4dc);
    let i = Math.floor(rand() * 6);
    for (let x = -span / 2 + 1; x < span / 2 - 1.4; x += 1.5 + (i % 3) * 0.35, i++) {
      const c = VEN.laundry[i % VEN.laundry.length];
      const cloth = (a: number, b: number, y0: number): void => two(a, b, y0, 0, c);
      if (i % 3 === 0) cloth(x, x + 1.05, -1.1);
      else if (i % 3 === 1) {
        cloth(x + 0.2, x + 0.85, -0.85);
        cloth(x, x + 1.05, -0.3);
      } else for (const g of [0, 0.42]) cloth(x + g, x + g + 0.32, -1);
    }
  };
  {
    const built = (s: number, side: 1 | -1): boolean => {
      const [x, z] = ville.at(s, side * (W + 5));
      return ville.occ.at(x, z) && waterDist(x, z) > 1;
    };
    const across = (s: number, y: number): void => {
      if (!built(s, 1) || !built(s, -1)) return;
      const f = frame(s);
      if (!fete) laundry(placeY(f.p.x, y, f.p.z, Math.atan2(f.r.x, f.r.z) - PI / 2), 2 * (W + 2));
    };
    for (let s = sAt(465, 62); s < sNord; s += input.acqua ? 16 : 11) across(s, 8.6 + rand() * 1.8);
    for (let s = sBoucle + 24; s < sBout - 20; s += 27) across(s, 9 + rand() * 1.5);
    for (let x = cor.x0 + 10; x < cor.x1 - 8; x += 13) {
      if (Math.abs(x - sottoX) < 10) continue;
      laundry(placeY(x, 6.7 + rand() * 1.5, cor.z, PI / 2), 2 * cor.half + 2.2);
    }
  }
  for (const [dx, dz, y] of [[-5, 4, -1.2], [-6.2, -5, -1.7], [5, 6, -2.4], [6.5, -1, -1.5], [-2.5, 9, -2.6]] as const) mask(campiello[0] + dx, campiello[1] + dz, y);
  for (let i = 0; i < 8; i++) table(fine, placeY(campiello[0] + 9 + (i % 2) * 3, 0, campiello[1] - 5 + Math.floor(i / 2) * 3.4, i), 0, 0, i % 3 ? null : 0xc8503a, 0x2f7f6a);
  for (let i = 0; i < 26; i++) {
    const a = rand() * 6.3;
    const r = 4 + rand() * 11;
    ville.person('calli', campiello[0] + Math.cos(a) * r, campiello[1] + Math.sin(a) * r, rand() * 6.3, rand() < 0.4 ? 'walk' : 'idle', { range: 1.5 }, true);
  }
  ville.fans('calli', sAt(465, 20), sAt(452, -34), 1, 22);
  ville.fans('calli', sEst, sCalli, 1, 18);
  ville.strollers('calli', sCalli, sNord, 1, 0.9, 12);

  // =====================================================================================
  // Rio de la ronde : barques et pieux au pied des façades ; rue du nord, souffleur, carnaval ; anse nord
  // =====================================================================================
  {
    const ronde = canal('ronde');
    const far = offsetLine(ronde.pts, -(ronde.half - 2.1)); // rive opposée à la piste
    yield;
    let n = 0;
    for (let i = 3; i + 1 < far.length; i++) {
      const [ax, az] = far[i];
      const [bx, bz] = far[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      for (let u = 5; u < len - 3; u += 11.5) {
        const x = ax + ((bx - ax) * u) / len;
        const z = az + ((bz - az) * u) / len;
        if (bridges.some(([px, pz]) => Math.hypot(px - x, pz - z) < 11)) continue;
        const [mx, mz, dx, dz] = berth(x, z, (bx - ax) / len, (bz - az) / len);
        moor(mx, mz, Math.atan2(dx, dz) + (n % 2 ? PI : 0), n % 3 === 1 ? 'topo' : n % 5 === 2 ? 'canot' : 'gondole');
        pole(mx + dx * 5.7, mz + dz * 5.7);
        n++;
      }
    }
    // rii vus depuis les ponts de la Riva
    for (const x of [215, 275, 335]) for (const [i, z] of [68, 56, 26, 8].entries()) {
      moor(x + (i % 2 ? -5.6 : 5.6), z, i % 3 ? 0 : PI, i % 4 === 2 ? 'topo' : 'gondole');
      pole(x + (i % 2 ? -6.8 : 6.8), z + 6);
    }
  }
  {
    const m = ville.frame(sFurnace, W + 4.6);
    furnace(k, m);
    sign(m, 3.45, 2.3, 5.6, 0.95, 'ensFornace');
    glassStall(quayside(sFurnace - 7.6, 1, 1.5));
    for (let i = 0; i < 9; i++) {
      const [x, z] = ville.at(sFurnace - 4 + i, W + 1.4 + (i % 3) * 0.3);
      ville.person('nord', x, z, 0 + rand() - 0.5 + PI, i % 3 ? 'idle' : 'cheer', {}, true);
    }
  }
  for (let i = 0; i < 9; i++) {
    const [x, z] = ville.at(sAt(108, VENISE.northZ) + i * 1.5, W + 1.5);
    mask(x, z, 0.3 - rand() * 0.6);
  }
  ville.strollers('nord', sNord, sBoucle, 1, 0.9, 24);
  ville.strollers('nord', sBout, sFurnace - 12, 1, 0.9, 14);
  ville.strollers('nord', sFurnace + 12, sm0, 1, 0.9, 24);
  ville.fans('nord', sAt(318, -130), sAt(214, -130), 1, 26);
  ville.fans('nord', sNord, sBoucle, 1, 12);
  // îles de l'anse nord : clos de brique et cyprès ; verriers et leurs cheminées
  {
    const wy = WATER_Y;
    const mirrored = (x: number, z: number, sx: number, h: number, sz: number, c: number, low: number): void => {
      k.box(x, wy, z, sx, h, sz, c);
      k.box(x, wy - h, z, sx, h, sz, low);
    };
    mirrored(262, -290, 64, 4.4, 40, 0xc47a5e, 0x8a8a78);
    mirrored(262, -290, 64.6, 0.7, 40.6, VEN.istria, 0xb8c4b4);
    k.box(262, wy + 4.2, -290, 65, 0.5, 41, VEN.istria);
    mirrored(262, -271, 9, 9, 6, 0xf0e8d8, 0xa8b4a4);
    k.gable(placeY(262, wy + 9, -271, 0), 0, 0, 0, 9.6, 3, 6.4, VEN.istria);
    k.face(262, wy, -267.9, 2.6, 5, 0x4a3a34);
    for (let i = 0; i < 26; i++) {
      const x = 234 + (i % 13) * 4.7 + rand() * 2;
      if (Math.abs(x - 262) < 6) continue;
      const h = 9 + rand() * 6;
      k.prim('cone8', x, wy + 3 + h / 2, -276 - (i > 12 ? 9 : 0) - rand() * 4, 1.5, h, 1.5, i % 2 ? 0x4a6f4a : 0x3f6244);
    }
    for (const [x, z, y, kind] of [[238, -196, 1.3, 'gondole'], [282, -204, 1.8, 'topo'], [300, -190, 0.4, 'gondole'], [254, -222, 1.5, 'canot'], [226, -214, 0.2, 'topo']] as const) moor(x, z, y, kind);
    for (let x = 214; x < 324; x += 9) pole(x, -176.4);
    for (const [x, z] of [[246, -212], [272, -232], [298, -216]] as const) for (const [dx, dz] of [[0, 0], [0.7, 0.3], [0.3, 0.8]]) k.box(x + dx, wy - 1.5, z + dz, 0.26, 4.6, 0.26, 0x6a4a34);
  }

  // =====================================================================================
  // Marché du Rialto, Grand Canal
  // =====================================================================================
  {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const s = sm0 + ((sm1 - sm0) * (i + 0.5)) / n;
      const m = ville.frame(s, W + 4.6);
      stall(fine, m, [0xc8302c, 0x2f7f6a, 0x2f6fa8, 0xd0782e][i % 4], i < 4 ? 'fruits' : 'poisson', rand);
      if (i === 1 || i === 5) sign(m, 2.95, 0.4, 4.6, 0.8, i === 1 ? 'ensFrutta' : 'ensMercato');
      for (const u of [-1.2, 0.9]) {
        _p.set(u, 0, 2.2 + rand() * 0.7).applyMatrix4(m);
        ville.person('rialto', _p.x, _p.z, Math.atan2(m.elements[8], m.elements[10]) + PI, 'idle', {}, true);
      }
      _p.set(0.3, 0, -1.2).applyMatrix4(m);
      ville.person('rialto', _p.x, _p.z, Math.atan2(m.elements[8], m.elements[10]), i % 2 ? 'cheer' : 'idle', { cloth: 0xf4f0e6 }, true);
    }
    ville.strollers('rialto', sm0, sm1, 1, 1, 14);
    ville.strollers('rialto', sOuest, sBois, 1, 0.9, 30);
    ville.fans('rialto', sOuest + 10, sBois, 1, 14);
    glassStall(quayside(sAt(-113, -134), 1, 1.6));
    gelato(quayside(sAt(-113, -36), 1, 1.8));
    const east = offsetLine(GRAND_CANAL.pts, -(GRAND_CANAL.half - 2.2));
    for (let i = 1; i < 6; i++) {
      const [ax, az] = east[i];
      const [bx, bz] = east[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      for (let u = 6; u < len; u += 10.5) {
        const x = ax + ((bx - ax) * u) / len;
        const z = az + ((bz - az) * u) / len;
        if (ville.dist(x, z) < W + 7 || waterDist(x, z) > -1) continue;
        const [mx, mz, dx, dz] = berth(x, z, (bx - ax) / len, (bz - az) / len);
        moor(mx, mz, Math.atan2(dx, dz), Math.floor(u / 10.5) % 3 === 1 ? 'topo' : 'gondole');
        pole(mx + dx * 5.4, mz + dz * 5.4);
        if (i > 1) pole(mx - 1.2, mz + 1.8);
      }
    }
    // pieux le long de la fondamenta inondée
    for (let z = -146; z < -40; z += 9) pole(-97.6, z, 3);
  }

  // =====================================================================================
  // Garde-corps au bord de l'eau, lanternes, jardinières
  // =====================================================================================
  const waterSides = findWaterSides(track, input.s.gap);
  for (const { s0, s1, side } of waterSides) {
    const n = Math.max(4, Math.round((s1 - s0) / 2.9));
    const pt = (s: number, lat: number, y: number): THREE.Vector3 => {
      const f = frame(s);
      return f.p.clone().addScaledVector(f.r, side * lat).setY(spline.surfaceY(((s % L) + L) % L, side * W) + y);
    };
    const [stone, shade] = [C(VEN.istria), C(VEN.istriaShade)];
    for (let i = 0; i < n; i++) {
      const [a, b] = [s0 + ((s1 - s0) * i) / n, s0 + ((s1 - s0) * (i + 1)) / n];
      const inn = frame((a + b) / 2).r.multiplyScalar(-side);
      const band = (y0: number, y1: number, c: THREE.Color): void => {
        k.quad(pt(a, W, y0), pt(b, W, y0), pt(b, W, y1), pt(a, W, y1), c, inn);
        k.quad(pt(a, W, y1), pt(b, W, y1), pt(b, W + 0.5, y1), pt(a, W + 0.5, y1), stone, UP);
      };
      band(-0.1, 0.2, shade);
      band(0.72, 0.9, stone);
      const f = frame(a);
      const m = placeY(0, 0, 0, Math.atan2(inn.x, inn.z));
      m.setPosition(pt(a, W + 0.25, 0));
      ledge(k, m, -0.24, 0.24, 0.1, 1.02, -0.3, 0.3, i % 2 ? VEN.istria : VEN.istriaShade);
      for (const u of [0.26, 0.5, 0.74]) {
        m.setPosition(pt(a + (b - a) * u, W + 0.2, 0));
        k.face(0, 0.2, 0, 0.26, 0.54, VEN.istria, 0, m);
      }
      if (i % 11 === 5) lantern(fine, placeY(f.p.x + f.r.x * side * (W + 0.25), spline.surfaceY(((a % L) + L) % L, side * W) + 0.95, f.p.z + f.r.z * side * (W + 0.25), Math.atan2(inn.x, inn.z)));
    }
  }
  for (const [s0, s1, side, step] of [[sRiva + 14, sEst, -1, 24], [sNord, sBoucle, 1, 26], [sBout, sm0, 1, 26], [sOuest + 14, sBois - 6, 1, 24], [sBoucle + 14, sBout - 10, 1, 28]] as const)
    for (let s = s0; s < s1; s += step) {
      const [x, z] = ville.at(s, side * (W + 0.95));
      if (waterDist(x, z) < 0.6 || Math.abs(s - sFurnace) < 8 || input.s.bridgeCrests.some((c) => Math.abs(c - s) < 15)) continue;
      if (Math.abs(s - input.s.gap[0]) < 14 || Math.abs(z - cor.z) < cor.half + 3 && x > cor.x0 - 14 && x < cor.x1 + 14) continue;
      lantern(fine, ville.frame(s, side * (W + 0.95)));
      if (rand() < 0.7) planter(fine, ville.frame(s + 4, side * (W + 1.1)), 0, 0, [0xd8343a, 0xe0489a, 0xffffff][Math.floor(rand() * 3)]);
    }

  // sous-couche des vibreurs : sans elle, un filet d'eau apparaît entre la chaussée et la bordure
  {
    const c = C(0x8d857a);
    const n = Math.round(L / 3);
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i * L) / n, ((i + 1) * L) / n];
      if (b > input.s.gap[0] - 0.2 && a < input.s.gap[1] + 0.2) continue;
      const [fa, fb] = [frame(a), frame(b)];
      for (const g of [-1, 1]) {
        const v = (f: typeof fa, s: number, lat: number): THREE.Vector3 => f.p.clone().addScaledVector(f.r, g * lat).setY(spline.surfaceY(s % L, g * lat) - 0.05);
        ground.quad(v(fa, a, R - 1.7), v(fb, b, R - 1.7), v(fb, b, R + 0.5), v(fa, a, R + 0.5), c, UP);
      }
    }
  }

  // --- Arbres : campiello, jardins du molo, îlots
  const trees: Array<[number, number, number]> = [[campiello[0] + 10, campiello[1] - 9, 0.95], [campiello[0] + 11, campiello[1] + 11, 0.8]];
  for (let i = 0; i < 9; i++) trees.push([32 + (i % 3) * 5, 98 + Math.floor(i / 3) * 9 + rand() * 2, 0.8 + rand() * 0.25]);
  for (let i = 0; i < 22; i++) {
    const a = i * 1.3;
    trees.push([VENISE.sanGiorgio[0] + 34 + Math.cos(a) * 22, VENISE.sanGiorgio[1] - 12 + (i % 4) * 4, 0.9 + rand() * 0.3]);
  }
  const treeMesh = new THREE.InstancedMesh(treeRound({ trunk: 0x6a4f38, light: 0x9ab85a, mid: 0x7d9f4a, dark: 0x5f8240 }), mat, trees.length);
  treeMesh.name = 'veniseTrees';
  trees.forEach(([x, z, s], i) => treeMesh.setMatrixAt(i, compose(x, 0, z, i * 2.1, s, s, s)));
  yield;
  treeMesh.castShadow = true;
  treeMesh.computeBoundingSphere();
  track.decor.add(treeMesh);

  // =====================================================================================
  // En mouvement : gondoles menées, vaporetti, pigeons
  // =====================================================================================
  const finish = (m: THREE.InstancedMesh, cast: boolean): void => {
    m.instanceMatrix.needsUpdate = true;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.computeBoundingSphere();
    track.decor.add(m);
  };
  yield;
  /** Boucles fermées, vrais demi-tours aux bouts (rayon = demi-écart des voies) : aucune ne passe sous un pont. `off` : avance (s). */
  interface Mover {
    route: BoatRoute;
    off: number;
  }
  const gondole = { turn: 0.42, half: 4 };
  // carnaval : plus de bateaux dans les virages du rio, la boucle s'écarte un peu du quai
  const rioZ = fete ? -73.6 : -73.9;
  const movers: Mover[] = [
    // entre le Rialto et le pont de bois (gondolier chanteur)
    { route: boatRoute([[-75, -166, 6.5], [-87, -60, 40], [-84, -21, 6.5], [-71, -21, 6.5], [-73.5, -60, 40], [-61, -166, 6.5]], { speed: 2.4, ...gondole }), off: 17 },
    // rio de la ronde, le long de la rue du nord
    { route: boatRoute([[372, rioZ, 3.6], [206, rioZ, 3.6], [206, -66.7, 3.6], [372, -66.7, 3.6]], { speed: 2.2, ...gondole }), off: 2 },
    // au ras de la Riva, en contournant la station flottante
    { route: boatRoute([[166, 144.5, 5.5], [418, 144.5, 5.5], [418, 133.5, 5.5], [348, 133.5, 40], [330, 138.6, 40], [303, 138.6, 40], [285, 133.5, 40], [166, 133.5, 5.5]], { speed: 2.8, ...gondole }), off: 32 },
  ];
  // carnaval : d'autres bateaux sur les mêmes boucles, à intervalles réguliers (jamais deux au même endroit)
  const parade: Mover[] = [];
  if (fete)
    for (const [i, count] of [2, 3, 5].entries()) {
      const { route, off } = movers[i];
      for (let j = 1; j < count; j++) (i > 0 && j % 2 ? parade : movers).push({ route, off: off + (route.period * j) / count });
    }
  const gondolaGeo = (() => {
    const b = new PropKit();
    gondola(b, new THREE.Matrix4(), true);
    if (fete) flowerBoat(b, new THREE.Matrix4(), true, 0);
    return b.build();
  })();
  const gondolas = new THREE.InstancedMesh(gondolaGeo, mat, movers.length);
  gondolas.name = 'veniseGondolas';
  gondolas.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  finish(gondolas, true);
  gondolas.frustumCulled = false;

  let barges: THREE.InstancedMesh | null = null;
  if (parade.length) {
    const b = new PropKit();
    paradeBarge(b, new THREE.Matrix4());
    barges = new THREE.InstancedMesh(b.build(), mat, parade.length);
    barges.name = 'veniseGondolas:parade';
    barges.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    finish(barges, true);
    barges.frustumCulled = false;
  }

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
    // Grand Canal, au nord du Rialto
    { route: boatRoute([[-45, -430, 6], [-56, -270, 60], [-61, -234, 6], [-49, -234, 6], [-44, -270, 60], [-33, -430, 6]], { speed: 5.5, turn: 0.4, half: 7 }), off: 20 },
    // lagune, de la Salute à San Giorgio
    { route: boatRoute([[20, 164, 9], [55, 177, 60], [150, 198, 60], [414, 212, 11], [414, 190, 11], [150, 177, 60], [54, 155, 60], [28, 146, 9]], { speed: 6, turn: 0.4, half: 7 }), off: 0 },
  ];
  const vaporetti = new THREE.InstancedMesh(vapGeo, mat, vapMovers.length);
  vaporetti.name = 'veniseVaporetti';
  vaporetti.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  finish(vaporetti, true);
  vaporetti.frustumCulled = false;
  const boats: THREE.Vector3[] = [...movers, ...vapMovers, ...parade].map(() => new THREE.Vector3());
  const pose: BoatPose = { x: 0, z: 0, yaw: 0 };
  const placeMover = (mv: Mover, time: number, mesh: THREE.InstancedMesh, i: number, out: THREE.Vector3): void => {
    mv.route.place(time + mv.off, pose);
    out.set(pose.x, WATER_Y + 0.15 + Math.sin(time * 1.7 + i) * 0.05, pose.z);
    compose(out.x, out.y, out.z, pose.yaw, 1, 1, 1, Math.sin(time * 1.3 + i) * 0.03, Math.sin(time * 0.9 + i * 2) * 0.04);
    mesh.setMatrixAt(i, _m);
  };

  // --- Bulle du gondolier chanteur (sprite, navigateur seulement)
  let bubble: THREE.Sprite | null = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 128;
    const g = cv.getContext('2d');
    yield;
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
  yield;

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
    while (pigeons.length < (fete ? 22 : input.acqua ? 0 : 64) && guard++ < 3000) {
      const x = p.x0 + 4 + rand() * (90 - p.x0);
      const z = p.z0 + 4 + rand() * (p.z1 - p.z0 - 8);
      const lat = Math.abs(spline.lateralOf(x, z));
      if (lat < W + 0.8 && lat > R) {
        pigeons.push({ x, z, yaw: rand() * 6.3, fly: false, a: 0, r: 0, h: 0 });
      } else if (!fete && lat > W + 1.5 && Math.abs(z) < 22) {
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
  let floodGeo: THREE.BufferGeometry;
  let piazzaWater = 0;
  if (input.acqua) ({ geometry: floodGeo, piazza: piazzaWater } = floodGeometry(track));
  else {
    const ford = input.s.ford;
    const fb = new GeometryBatch();
    const step = 2;
    const pad = 5;
    for (let s = ford[0] - pad; s < ford[1] + pad; s += step) {
      const A = frame(s);
      const B = frame(s + step);
      const y = Math.max(A.p.y, B.p.y) + 0.12;
      const yy = Math.min(y, -0.25);
      fb.quad(
        A.p.clone().addScaledVector(A.r, -(W + 0.6)).setY(yy),
        B.p.clone().addScaledVector(B.r, -(W + 0.6)).setY(yy),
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
  const water = buildWaterPlanes(center, 2400, WATER_Y, floodGeo, fete ? CARNAVAL_WATER : input.acqua ? ACQUA_WATER : undefined);
  track.decor.add(water.lagoon);
  if (water.flood) track.decor.add(water.flood);

  // =====================================================================================
  // Assemblage
  // =====================================================================================
  const carnaval = input.carnaval && (yield* dressCarnaval({ track, k, fine, ville, waterY: WATER_Y, s: input.s, shortcutS: input.carnaval.shortcutS }));
  const acqua = input.acqua && (yield* dressAcqua({ track, k, fine, ville, waterY: WATER_Y, material: mat, piazza: piazzaWater }));
  const town = ville.buildTown();
  track.decor.add(town);
  let people = carnaval?.people ?? 0;
  const zones: ReadonlyArray<readonly [CrowdZone, number, number, number]> = [['piazza', 40, 30, 190], ['riva', 290, 105, 200], ['calli', 470, 0, 170], ['nord', 230, -120, 230], ['rialto', -70, -120, 200]];
  if (!carnaval) for (const [zone, x, z, far] of zones) {
    const crowd = ville.crowds[zone];
    people += crowd.count;
    const c = crowd.build(`passants:${zone}`);
    track.decor.add(cullBeyond(c.mesh, x, z, far));
    track.addUpdater((_dt, time) => c.update(time));
  }
  yield;
  const horizon = createSkyline(180, -20, VENISE_SKYLINE, 421);
  yield;
  if (horizon) track.decor.add(horizon);
  const props = k.build();
  const details = fine.build();
  yield;
  for (const g of [props, details]) dropUndersides(g, () => 0, 0.4);
  yield;

  const bubbleOffset = new THREE.Vector3(0, 4.6, 0);
  return {
    obstacles: [],
    boats,
    ville,
    waterSides,
    carnaval,
    ...(acqua ? { acqua: acqua.info } : {}),
    props,
    fine: details,
    ground: ground.build(),
    stats: { staticTriangles: (props.getAttribute('position').count + details.getAttribute('position').count) / 3, houses: ville.maisons.length, palazzi: ville.maisons.filter((m) => m.cell.startsWith('palazzo')).length, gondolas: moored + movers.length, pali: pali.length, pigeons: pigeons.length, people },
    update(_dt: number, time: number): void {
      water.update(time);
      if (acqua) acqua.update(time);
      for (let i = 0; i < movers.length; i++) placeMover(movers[i], time, gondolas, i, boats[i]);
      gondolas.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < vapMovers.length; i++) placeMover(vapMovers[i], time, vaporetti, i, boats[movers.length + i]);
      vaporetti.instanceMatrix.needsUpdate = true;
      if (barges) {
        for (let i = 0; i < parade.length; i++) placeMover(parade[i], time, barges, i, boats[movers.length + vapMovers.length + i]);
        barges.instanceMatrix.needsUpdate = true;
      }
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
