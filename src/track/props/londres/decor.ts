/**
 * Londres — décor complet du « Thames Tour » : marquages au sol, monuments, ponts et bascules, puis la ville continue
 * (cf. ville.ts : rangées mitoyennes, quartiers, fleuve, jardins, passants) et son mobilier.
 *
 * Budget (draw calls) : décor fusionné avec les murs, sols fusionnés avec la chaussée (cf. cities/londres.ts), ville
 * (atlas de façades), marquages, textes peints, horizon, arbres, foules (dessinées de près seulement), roue du London
 * Eye, 2 bascules, bateau, bruine ≈ 16 maillages.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { createToonMaterial, mulberry32 } from '../../TrackBuilder';
import { createRain, type Rain } from '../../variants/weather';
import { cullBeyond } from '../common/sectors';
import { treeRound } from '../common/trees';
import { dropUndersides } from '../common/groundDetail';
import { CORONATION_HATS, dressCoronation, installCoronation, reserveCoronation, type CoronationInfo } from './couronnement';
import { DirectBatch, LON, PropKit, placeY, triCountOf } from './kit';
import { LONDON } from './layout';
import {
  abbey,
  elizabethTower,
  erosFountain,
  farBridge,
  gherkin,
  londonEyeSupport,
  londonEyeWheel,
  parish,
  parliament,
  shard,
  stPaul,
  suspensionChain,
  towerBridgeTower,
  towerBridgeWalkways,
  whiteTower,
} from './monuments';
import { belisha, blackCab, doubleDecker, embankmentLamp, fishAndChips, giantTeapot, guardAndBox, phoneBox, pillarBox, pub } from './street';
import { CITY, CRESCENT, DOCKS, GEORGIAN, HIGH_STREET, MANSIONS, WHITEHALL } from './town';
import { LAND_Y, LondonVille, type Slot } from './ville';
import type { Steps } from '../../../core/steps';

export interface LondonDecorInput {
  track: BuiltTrack;
  groundY: number;
  waterY: number;
  /** Abscisses (m) des ponts au-dessus de la Tamise. */
  s: { westminster: [number, number]; tower: [number, number] };
  /** Bascules : charnière 1, pointes (milieu), charnière 2 (abscisses), longueur d'un tablier. */
  bascule: { sHinge1: number; sTip: number; sHinge2: number; leaf: number };
  /** Couloir du raccourci (mews) : corde z = z entre x0 (entrée, est) et x1 (sortie, ouest). */
  corridor: { x0: number; x1: number; z: number; half: number };
  /** Abscisse du pied du tremplin (skate-park). */
  rampS: number;
  /** Variante « Couronnement » (`couronnement.ts`). */
  couronnement?: boolean;
}

export interface LondonDecor {
  eye: THREE.Mesh;
  /** Pivots des deux bascules (rotation.x = −angle lève la pointe). */
  leaves: [THREE.Object3D, THREE.Object3D];
  boat: THREE.Mesh;
  rain: Rain;
  /** Maillage des textes peints (null hors navigateur). */
  texts: THREE.Mesh | null;
  /** Décor fixe et sols de la ville, à fondre dans les murs et la chaussée une fois le circuit complet. */
  statics: THREE.Mesh;
  land: THREE.BufferGeometry;
  couronnement?: CoronationInfo;
  stats: { staticTriangles: number; houses: number; blocks: number; trees: number; people: number };
}

const UP = new THREE.Vector3(0, 1, 0);

/** Atlas des marquages peints puis des enseignes (512 × 512, 8 bandes de 64 px), fond transparent. Noms inventés. */
const TEXT_ROWS = ['LOOK RIGHT \u2192', 'KEEP LEFT', 'MIND THE GAP', 'SLOW', 'THE SOGGY CROWN', 'THE POLITE LION', 'COD ALMIGHTY', 'THE TIPSY TEAPOT'] as const;
type TextId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
const ROWS = TEXT_ROWS.length;

function createTextAtlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = ROWS * 64;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, 512, ROWS * 64);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  TEXT_ROWS.forEach((txt, i) => {
    g.fillStyle = i === 2 ? '#ffd21f' : i > 3 ? '#fff3cf' : '#f4f2ea';
    let fs = 58;
    g.font = `bold ${fs}px sans-serif`;
    while (g.measureText(txt).width > 490 && fs > 20) {
      fs -= 2;
      g.font = `bold ${fs}px sans-serif`;
    }
    g.fillText(txt, 256, i * 64 + 34);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function* buildLondonDecor(input: LondonDecorInput): Steps<LondonDecor> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _p = new THREE.Vector3();
  const { track, groundY, waterY } = input;
  const fete = input.couronnement === true;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const rand = mulberry32(1894);
  const k = new PropKit();
  const ground = new DirectBatch();
  const tY = (x: number, z: number): number => spline.terrainHeight(x, z);
  yield;
  const ville = new LondonVille(track, k, waterY, rand, fete ? CORONATION_HATS : null);
  yield;
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const sAt = (x: number, z: number): number => spline.project(_p.set(x, 0, z)).t * L;
  const wrapS = (s: number): number => ((s % L) + L) % L;

  const frame = (s: number): { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3 } => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(wrapS(s), p, t, r);
    return { p, t, r };
  };
  /** Point au sol à `lat` du centre (côté signé), orienté vers la route. */
  const roadside = (s: number, lat: number): { x: number; y: number; z: number; yaw: number; along: number } => {
    const f = frame(s);
    const q = f.p.clone().addScaledVector(f.r, lat);
    const toRoad = f.r.clone().multiplyScalar(-Math.sign(lat));
    return { x: q.x, y: tY(q.x, q.z), z: q.z, yaw: Math.atan2(toRoad.x, toRoad.z), along: Math.atan2(f.t.x, f.t.z) };
  };
  // =====================================================================================
  // Marquages britanniques (la Tamise, les quais et les sols sont dans ville.ts)
  // =====================================================================================
  /** Bande parallèle à la route (latéraux lat0..lat1) entre s0 et s1, posée sur la chaussée (dévers compris). */
  const band = (s0: number, s1: number, lat0: number, lat1: number, dy: number, color: number, step = 2): void => {
    const c = C(color);
    for (let s = s0; s < s1 - 1e-6; s += step) {
      const sb = Math.min(s1, s + step);
      const A = frame(s);
      const B = frame(sb);
      const y = (ss: number, lat: number): number => spline.surfaceY(wrapS(ss), lat) + dy;
      ground.quad(
        A.p.clone().addScaledVector(A.r, lat0).setY(y(s, lat0)),
        B.p.clone().addScaledVector(B.r, lat0).setY(y(sb, lat0)),
        B.p.clone().addScaledVector(B.r, lat1).setY(y(sb, lat1)),
        A.p.clone().addScaledVector(A.r, lat1).setY(y(s, lat1)),
        c,
        UP,
      );
    }
  };
  // double ligne jaune le long des bordures (Whitehall, City, petit centre)
  const yellow = (s0: number, s1: number): void => {
    for (const sg of [-1, 1]) {
      band(s0, s1, sg * (R - 0.55), sg * (R - 0.42), 0.035, LON.yellowLine, 3);
      band(s0, s1, sg * (R - 0.8), sg * (R - 0.67), 0.035, LON.yellowLine, 3);
    }
  };
  const sWhite0 = sAt(-130, -300);
  const sWhite1 = sAt(-130, -45);
  yellow(sWhite0, L);
  yellow(0, sWhite1);
  yellow(sAt(380, -340), sAt(262, -341));
  yellow(sAt(50, -341), sAt(-70, -340));
  // flèches « keep left » sur la voie de gauche (on roule à gauche)
  const arrow = (s: number, lat: number): void => {
    const f = frame(s);
    const c = C(LON.white);
    const at = (along: number, side: number): THREE.Vector3 => {
      const q = f.p.clone().addScaledVector(f.t, along).addScaledVector(f.r, lat + side);
      return q.setY(spline.surfaceY(wrapS(s + along), lat + side) + 0.04);
    };
    ground.quad(at(-3, -0.18), at(-3, 0.18), at(0.6, 0.18), at(0.6, -0.18), c, UP);
    ground.tri(at(0.6, -0.7), at(0.6, 0.7), at(2.2, 0), c, UP);
  };
  const arrowsAt = [sAt(-130, -190), sAt(-130, -60), sAt(60, -60), sAt(150, -150), sAt(330, -150), sAt(440, -290), sAt(340, -340), sAt(-30, -340)];
  for (const s of arrowsAt) arrow(s, -R / 2);
  // passages « zebra » : bandes blanches parallèles à la route, balises Belisha
  const zebra = (s: number): void => {
    for (let lat = -R + 0.6; lat < R - 0.5; lat += 1.2) band(s - 1.6, s + 1.6, lat, lat + 0.6, 0.04, LON.white, 3.2);
    // lignes d'arrêt pointillées et zigzags
    for (const ds of [-3.4, 3.4]) band(s + ds - 0.15, s + ds + 0.15, -R + 0.3, R - 0.3, 0.04, LON.white, 0.3);
    for (const sg of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const z0 = s - 4 - i * 1.5;
        const z1 = s + 4 + i * 1.5;
        band(z0 - 0.75, z0, sg * (R - 1.4 + (i % 2) * 0.5), sg * (R - 1.25 + (i % 2) * 0.5), 0.04, LON.white, 0.75);
        band(z1, z1 + 0.75, sg * (R - 1.4 + (i % 2) * 0.5), sg * (R - 1.25 + (i % 2) * 0.5), 0.04, LON.white, 0.75);
      }
      const o = roadside(s, sg * (W + 0.9));
      belisha(k, placeY(o.x, o.y, o.z, 0));
    }
  };
  const zebras = [sAt(-130, -150), sAt(300, -150), sAt(-10, -340)];
  for (const s of zebras) zebra(s);

  // flaques : le ciel se reflète par taches sur le bitume mouillé
  if (!fete) {
    const rnd = mulberry32(77);
    const inBridge = (s: number): boolean => s > input.s.tower[0] && s < input.s.tower[1];
    for (let i = 0; i < 74; i++) {
      const s = ((i + rnd()) * L) / 74;
      const lat = (rnd() * 2 - 1) * (W - 1.6);
      const rx = 0.7 + rnd() * 1.5;
      const rs = 1.2 + rnd() * 2.6;
      if (inBridge(s) || Math.abs(s - input.rampS) < 12) continue;
      const f = frame(s);
      const n = 12;
      const ph = rnd() * 6;
      const ring = (k0: number, q: number, dy: number): THREE.Vector3 => {
        const a = (q / n) * Math.PI * 2;
        const b = k0 * (1 + 0.17 * Math.sin(a * 2 + ph) + 0.09 * Math.sin(a * 3 + ph * 2));
        const l = Math.max(-W + 0.3, Math.min(W - 0.3, lat + Math.cos(a) * rx * b));
        const d = Math.sin(a) * rs * b;
        return f.p.clone().addScaledVector(f.r, l).addScaledVector(f.t, d).setY(spline.surfaceY(wrapS(s + d), l) + dy);
      };
      const edge = C(Math.abs(lat) > R ? 0xa5a7a4 : 0x5c666f);
      const heart = C(Math.abs(lat) > R ? 0xb4bcbe : 0x6d7a85);
      for (let q = 0; q < n; q++) {
        ground.quad(ring(1, q, 0.03), ring(1, q + 1, 0.03), ring(0.7, q + 1, 0.03), ring(0.7, q, 0.03), edge, UP);
        if (q > 0 && q < n - 1) ground.tri(ring(0.7, 0, 0.03), ring(0.7, q, 0.03), ring(0.7, q + 1, 0.03), heart, UP);
      }
    }
  }

  // =====================================================================================
  // Monuments
  // =====================================================================================
  const pa = LONDON.parliament;
  const GY = LAND_Y - 0.05;
  elizabethTower(k, placeY(LONDON.bigBen[0], GY, LONDON.bigBen[1], 0));
  parliament(k, placeY((pa.x0 + pa.x1) / 2, GY, (pa.z0 + pa.z1) / 2, 0), pa.x1 - pa.x0, pa.z1 - pa.z0);
  londonEyeSupport(k, placeY(LONDON.eye[0], GY, LONDON.eye[1], 0), LONDON.eyeHub);
  shard(k, placeY(LONDON.shard[0], GY, LONDON.shard[1], 0.3));
  gherkin(k, placeY(LONDON.gherkin[0], GY, LONDON.gherkin[1], 0));
  yield;
  stPaul(k, placeY(LONDON.stPaul[0], GY, LONDON.stPaul[1], -Math.PI / 2));
  whiteTower(k, placeY(LONDON.whiteTower[0], GY, LONDON.whiteTower[1], 0));
  erosFountain(k, placeY(LONDON.eros[0], LAND_Y, LONDON.eros[1], 0));

  // --- Ponts : tablier sous la chaussée au-dessus de la Tamise
  const deckUnder = (s0: number, s1: number, color: number, side: number, lamps: boolean): void => {
    const A = frame(s0);
    const B = frame(s1);
    const mid = A.p.clone().add(B.p).multiplyScalar(0.5);
    const len = A.p.distanceTo(B.p);
    const yaw = Math.atan2(B.p.x - A.p.x, B.p.z - A.p.z);
    const m = placeY(mid.x, 0, mid.z, yaw);
    const half = W + 2.2;
    k.box(0, waterY - 0.2, 0, 2 * half, -0.05 - (waterY - 0.2), len, color, 0, m);
    for (const sx of [-1, 1]) {
      k.box(sx * (half - 0.4), -0.05, 0, 0.8, 1.1, len, side, 0, m); // parapet
      if (lamps) {
        for (let z = -len / 2 + 4; z <= len / 2 - 4; z += 12) {
          k.cyl(sx * (half - 0.4), 1.05, z, 0.14, 4, 0x2f4a3a, m, 6);
          k.box(sx * (half - 0.4), 5.0, z, 1.4, 0.1, 0.12, 0x2f4a3a, 0, m);
          for (const dx of [-0.6, 0, 0.6]) k.box(sx * (half - 0.4) + dx, 5.1, z, 0.3, 0.45, 0.3, 0xfff0c0, 0, m);
        }
      }
    }
    for (let z = -len / 2 + len / 6; z < len / 2; z += len / 3) k.box(0, groundY - 0.5, z, 2 * half - 4, waterY - groundY + 0.4, 3, LON.granite, 0, m); // piles
  };
  // pont de Westminster (vert, comme les bancs des Communes)
  deckUnder(input.s.westminster[0], input.s.westminster[1], 0x40694c, 0x4f7d5a, true);

  // --- Tower Bridge
  const tb = LONDON.towerBridge;
  const towerHalfDepth = tb.towerDepth / 2;
  const gap = W + 0.5;
  for (const z of [tb.zSouthTower, tb.zNorthTower]) towerBridgeTower(k, placeY(tb.x, 0, z, 0), gap, tb.towerDepth, 0, waterY - 1.5);
  {
    const zMid = (tb.zSouthTower + tb.zNorthTower) / 2;
    const len = Math.abs(tb.zSouthTower - tb.zNorthTower) - tb.towerDepth;
    towerBridgeWalkways(k, placeY(tb.x, 0, zMid, 0), len, 35);
    // chaînes vers les culées (sud : +z, nord : −z)
    const sx = gap + 3;
    for (const [z0, yaw] of [
      [tb.zSouthTower + towerHalfDepth, 0],
      [tb.zNorthTower - towerHalfDepth, Math.PI],
    ] as const) {
      const m = placeY(tb.x, 0, z0, yaw);
      for (const x of [-sx, sx]) suspensionChain(k, m, x, 22, 33, 11, 0);
      // culées sur la rive : petites tours de pierre
      for (const x of [-sx, sx]) {
        k.box(x, groundY, 24, 6, 11 - groundY, 6, LON.bridgeStone, 0, m);
        k.prim('cone4', x, 14.5, 24, 4.6, 7, 4.6, LON.slate, Math.PI / 4, m);
      }
    }
    // tablier des travées latérales (hors bascules)
    const [s0, s1] = input.s.tower;
    const b = input.bascule;
    deckUnder(s0, b.sHinge1 - towerHalfDepth + 0.5, LON.bridgeStoneShade, LON.bridgeBlue, false);
    deckUnder(b.sHinge2 + towerHalfDepth - 0.5, s1, LON.bridgeStoneShade, LON.bridgeBlue, false);
  }

  // --- Bascules (maillages séparés, animés) : pivot à la charnière, +z local = vers la pointe
  const leaves: THREE.Object3D[] = [];
  {
    const b = input.bascule;
    const lk = new PropKit();
    const Ld = b.leaf;
    const zc = Ld / 2;
    lk.box(0, -1.3, zc, 2 * (W + 0.6), 1.3, Ld, 0x5b6470); // caisson
    lk.box(0, -0.02, zc, 2 * R, 0.06, Ld, LON.asphaltWet); // chaussée
    for (const sx of [-1, 1]) {
      lk.box(sx * ((R + W + 0.6) / 2), -0.02, zc, W + 0.6 - R, 0.1, Ld, LON.pavement);
      lk.box(sx * (W + 0.3), 0, zc, 0.35, 0.3, Ld, LON.bridgeBlue);
      lk.box(sx * (W + 0.3), 1.05, zc, 0.35, 0.18, Ld, LON.bridgeBlue);
      for (let i = 0; i <= 5; i++) lk.box(sx * (W + 0.3), 0, (Ld * i) / 5, 0.22, 1.2, 0.22, LON.bridgeBlueDark);
      for (let i = 0; i < 5; i++) lk.beam(new THREE.Vector3(sx * (W + 0.3), 0.2, (Ld * i) / 5), new THREE.Vector3(sx * (W + 0.3), 1.05, (Ld * (i + 1)) / 5), 0.12, LON.white);
      for (let i = 0; i < 4; i++) lk.box(sx * (R - 0.6), 0.02, 1.2 + i * 2.6, 0.13, 0.04, 1.5, LON.yellowLine);
    }
    for (let z = 0.5; z < Ld - 1; z += 3) lk.box(0, 0.02, z + 0.8, 0.15, 0.04, 1.6, LON.white);
    for (let i = 0; i < 2 * R; i += 1.2) lk.box(-R + i + 0.3, 0.02, Ld - 0.35, 0.6, 0.06, 0.5, Math.round(i / 1.2) % 2 === 0 ? 0xffd21f : 0x1b1b1b); // nez rayé
    const geo = lk.build();
    for (const [sh, back] of [
      [b.sHinge1, false],
      [b.sHinge2, true],
    ] as const) {
      const f = frame(sh);
      const fwd = back ? f.t.clone().negate() : f.t.clone();
      const left = new THREE.Vector3().crossVectors(UP, fwd).normalize(); // x local tel que (x, y, z) soit direct
      const root = new THREE.Group();
      root.name = back ? 'towerBridgeLeafNorth' : 'towerBridgeLeafSouth';
      root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, UP, fwd));
      root.position.set(f.p.x, f.p.y, f.p.z);
      const pivot = new THREE.Group();
      pivot.name = 'leafPivot';
      const mesh = new THREE.Mesh(geo, track.materials.structure);
      mesh.name = 'towerBridgeLeaf';
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      pivot.add(mesh);
      root.add(pivot);
      track.decor.add(root);
      leaves.push(pivot);
    }
  }
  yield;

  // =====================================================================================
  // La ville : emprises réservées, rangées mitoyennes, quartiers, jardins
  // =====================================================================================
  yield* ville.buildGround([input.bascule.sHinge1, input.bascule.sHinge2]);
  const cor = input.corridor;
  const block = (x0: number, z0: number, x1: number, z1: number): void => ville.reserve([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
  block(LONDON.bigBen[0] - 7, LONDON.bigBen[1] - 7, LONDON.bigBen[0] + 7, LONDON.bigBen[1] + 7);
  block(pa.x0 - 2, pa.z0 - 2, pa.x1 + 2, pa.z1 + 2);
  block(LONDON.shard[0] - 20, LONDON.shard[1] - 20, LONDON.shard[0] + 20, LONDON.shard[1] + 20);
  block(LONDON.gherkin[0] - 15, LONDON.gherkin[1] - 15, LONDON.gherkin[0] + 15, LONDON.gherkin[1] + 15);
  block(LONDON.stPaul[0] - 46, LONDON.stPaul[1] - 46, LONDON.stPaul[0] + 48, LONDON.stPaul[1] + 46);
  block(LONDON.whiteTower[0] - 24, LONDON.whiteTower[1] - 14, LONDON.whiteTower[0] + 24, LONDON.whiteTower[1] + 21);
  block(LONDON.eros[0] - 5.4, LONDON.eros[1] - 5.4, LONDON.eros[0] + 5.4, LONDON.eros[1] + 5.4);
  block(LONDON.square[0] - 4, LONDON.square[1] - 4, LONDON.square[0] + 4, LONDON.square[1] + 4);
  block(Math.min(cor.x0, cor.x1) - 12, cor.z - cor.half - 1.6, Math.max(cor.x0, cor.x1) + 12, cor.z + cor.half + 1.6);
  for (const sx of [-1, 1]) for (const z of [tb.zSouthTower + 29, tb.zNorthTower - 29]) block(tb.x + sx * 17.5 - 4, z - 4, tb.x + sx * 17.5 + 4, z + 4);
  abbey(k, placeY(-196, GY, -20, Math.PI / 2));
  block(-242, -36, -190, -4);
  for (const [x, z, yaw, h] of [[-2, -388, 0, 46], [-192, -176, Math.PI / 2, 44], [186, -96, Math.PI, 48], [512, -330, -Math.PI / 2, 42]] as const) {
    parish(k, placeY(x, GY, z, yaw), h);
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    const P = (u: number, v: number): [number, number] => [x + dz * u + dx * v, z - dx * u + dz * v];
    ville.reserve([P(-8, -24), P(8, -24), P(8, 5), P(-8, 5)]);
  }
  // tours de la City et de la rive sud
  for (const [x, z, w, d, h, yaw, tint] of [
    [268, -410, 22, 20, 60, 0.1, 0xffffff],
    [303, -432, 20, 24, 76, -0.15, 0xe6f0ee],
    [384, -420, 24, 22, 66, 0.2, 0xf2f6f8],
    [420, -400, 20, 20, 46, 0, 0xffeedd],
    [370, -474, 26, 22, 92, 0.35, 0xe0ecf4],
    [252, -470, 22, 22, 54, -0.3, 0xfff6e6],
    [226, -30, 24, 20, 48, 0.1, 0xf2f6f8],
    [352, -28, 22, 22, 56, -0.2, 0xe6f0ee],
  ] as const)
    ville.tower(x, z, w, d, h, yaw, tint);
  // ponts lointains : le fleuve ne se perd pas dans l'horizon
  farBridge(k, placeY(-40, waterY, 318, 0), 66, 0xa8323a);
  farBridge(k, placeY(640, waterY, -224, Math.PI / 2), 66, 0x3f7a5c);

  if (fete) reserveCoronation(ville);

  const signs: Array<{ m: THREE.Matrix4; y: number; z: number; w: number; h: number; id: TextId }> = [];
  const back = new THREE.Matrix4().makeTranslation(0, 0, -5);
  const pubSlot = (x: number, z: number, paint: number, id: TextId): Slot => ({
    s: sAt(x, z),
    w: 9.3,
    build: (f) => {
      pub(k, f.clone().multiply(back), paint);
      signs.push({ m: f, y: 3.12, z: 0.42, w: 6.4, h: 0.66, id });
    },
  });
  const wrap1 = (o: Slot): Slot => ({ ...o, s: o.s + L });
  const A = { setback: 4.5, depth: 12 } as const;
  const onEros = (deg: number): number => sAt(LONDON.eros[0] + 35 * Math.cos((deg * Math.PI) / 180), LONDON.eros[1] + 35 * Math.sin((deg * Math.PI) / 180));
  yield;
  ville.mews(Math.min(cor.x0, cor.x1) + 10, Math.max(cor.x0, cor.x1) - 10, cor.z, cor.half);

  // Piccadilly : façade courbe à écrans (publicités inventées)
  {
    const [ex, ez] = LONDON.eros;
    const rad = 35 + W + A.setback;
    const ads = ['ecranThe', 'ecranFile', 'ecranPluie', 'ecranPardon'];
    const P = (deg: number, r: number): [number, number] => [ex + Math.cos((deg * Math.PI) / 180) * r, ez + Math.sin((deg * Math.PI) / 180) * r];
    for (let i = 0; i < 6; i++) {
      const a = -182 + i * 14;
      const poly = [P(a, rad), P(a + 14, rad), P(a + 14, rad + 12), P(a, rad + 12)];
      ville.blocks.block(poly, LAND_Y, 17.5, CITY, { under: 0, facades: ['city'], skip: (e) => (e === 1 && i < 5) || (e === 3 && i > 0) });
      ville.reserve(poly);
      const [x, z] = P(a + 7, rad * Math.cos((7 * Math.PI) / 180));
      const m = placeY(x, LAND_Y, z, Math.atan2(ex - x, ez - z));
      k.box(0, 5.4, 0.1, 12.4, 9.2, 0.35, 0x15171b, 0, m);
      k.box(0, 4.7, 0.5, 12.6, 0.35, 1, 0x2a2d33, 0, m);
      const at = (u: number, v: number): [number, number] => {
        const q = new THREE.Vector3(u, 0, v).applyMatrix4(m);
        return [q.x, q.z];
      };
      for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) ville.blocks.panel(at(-6 + c * 6.05, 0.3), at(-0.05 + c * 6.05, 0.3), 5.6 + r * 4.5, 9.95 + r * 4.5, ads[(i * 3 + r * 2 + c) % 4]);
    }
  }
  yield;

  const dress = ville.dress;
  // Whitehall
  ville.row({ ...A, s0: onEros(-183), s1: L + sAt(-130, -64), side: 1, style: WHITEHALL, relief: dress, slots: [wrap1(pubSlot(-130, -110, 0x1f3550, 5))] });
  ville.row({ ...A, s0: sAt(-130, -270), s1: L + sAt(-130, -74), side: -1, style: WHITEHALL, relief: dress });
  // South Bank
  ville.row({ ...A, s0: sAt(-6, 0), s1: sAt(60, -59), side: 1, style: MANSIONS, relief: dress });
  const teaRoom: Slot = {
    s: sAt(306, -150),
    w: 9.4,
    build: (f) => {
      const m = f.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -3.2));
      k.box(0, 0, 0, 9.3, 4.4, 6, 0xf6eede, 0, m);
      k.box(0, 0.7, 3.02, 7, 2, 0.05, 0xffdc9c, 0, m);
      for (let i = 0; i < 9; i++) k.prim('box', -4 + i, 3.25, 3.6, 1, 0.08, 1.4, i % 2 ? 0xffffff : 0x2f7d4f, 0, m, 0.4);
      giantTeapot(k, m.clone().multiply(new THREE.Matrix4().makeRotationY(0.5).setPosition(0, 4.3, 0)), 1.1);
      signs.push({ m: f, y: 3.62, z: 0.02, w: 6.2, h: 0.66, id: 7 });
    },
  };
  ville.row({ ...A, setback: 8.5, s0: sAt(134, -150), s1: sAt(326, -150), side: 1, style: HIGH_STREET, relief: dress, slots: [teaRoom] });
  ville.row({ ...A, setback: 5, s0: sAt(328, -150), s1: sAt(440, -186), side: 1, style: DOCKS, relief: dress });
  yield;
  // rive nord : docks, City, croissant blanc, petit centre
  ville.row({ ...A, s0: sAt(440, -276), s1: sAt(396, -340), side: 1, style: DOCKS, relief: dress });
  ville.row({ ...A, s0: sAt(396, -340), s1: sAt(262, -341), side: 1, style: CITY, relief: dress, slots: [pubSlot(330, -340, 0x23262e, 4)] });
  ville.row({ ...A, s0: sAt(380, -340), s1: sAt(264, -341), side: -1, style: CITY, relief: dress });
  yield;
  ville.row({ ...A, setback: 7.5, s0: sAt(262, -341), s1: sAt(232, -341), side: -1, style: GEORGIAN, relief: dress });
  ville.row({ ...A, setback: 7, s0: sAt(262, -341), s1: sAt(42, -340), side: 1, style: CRESCENT, relief: dress });
  ville.row({ ...A, s0: sAt(42, -340), s1: onEros(-98), side: 1, style: HIGH_STREET, relief: dress, slots: [pubSlot(12, -340, 0x1f4a35, 5)] });
  const chippy: Slot = {
    s: sAt(-12, -340),
    w: 9,
    build: (f) => {
      fishAndChips(k, f.clone().multiply(new THREE.Matrix4().makeTranslation(-0.6, 0, -3.1)));
      signs.push({ m: f.clone().multiply(new THREE.Matrix4().makeTranslation(-0.6, 0, 0)), y: 3.4, z: 0.02, w: 5.4, h: 0.62, id: 6 });
    },
  };
  ville.row({ ...A, s0: sAt(48, -340), s1: sAt(-66, -340), side: -1, style: HIGH_STREET, relief: dress, slots: [pubSlot(-30, -340, 0x7a1f2b, 4), chippy] });
  const filled = yield* ville.fill();
  ville.gardens();
  ville.quays();
  ville.market(sAt(176, -150), sAt(204, -150), W + 5.4);
  ville.market(sAt(232, -150), sAt(248, -150), W + 5.4);
  if (!fete) for (const [x, z] of [[20, -340], [-8, -340], [-36, -340], [-130, -186], [-130, -128], [-130, -96]] as const) ville.bunting(sAt(x, z));

  // =====================================================================================
  // Mobilier : cabines, taxis, bus, gardes, réverbères
  // =====================================================================================
  const put = (x: number, z: number, lat: number, turn = 0): THREE.Matrix4 => ville.frame(sAt(x, z), lat, turn);
  /** Repère orienté dans le sens de la course. */
  const road = (x: number, z: number, lat: number): THREE.Matrix4 => put(x, z, lat, lat > 0 ? Math.PI / 2 : -Math.PI / 2);
  for (const z of [-196, -178, -166]) guardAndBox(k, put(-130, z, W + 2.8));
  for (const [x, z, lat] of [
    [-130, -84, -1], [-130, -85.4, -1], [-130, -226, 1], [30, -340, -1], [31.4, -340, -1], [262, -150, 1], [-60, -340, 1], [350, -340, 1], [60, -30, 1],
  ] as const)
    phoneBox(k, put(x, z, lat * (W + 1.8)));
  for (const [x, z, lat] of [[-130, -92, -1], [26, -340, -1], [214, -150, 1], [376, -340, 1], [60, -48, 1]] as const) pillarBox(k, put(x, z, lat * (W + 1.8)));
  for (const [x, z, lat] of [[-130, -262, -1], [-130, -256, -1], [-130, -250, -1], [300, -340, -1], [294, -340, -1], [0, -340, 1], [-6, -340, 1]] as const) if (!fete || x < -60 || x > 60) blackCab(k, road(x, z, lat * (W + 2)));
  /** Arrêt de bus : impériale à quai, abribus derrière elle, file d'attente sous les parapluies. */
  const busStop = (x: number, z: number, side: 1 | -1, zone: 'ouest' | 'sud' | 'nord' | 'centre', people: number): void => {
    const s = sAt(x, z);
    doubleDecker(k, ville.frame(s, side * (W + 2.3), (side * Math.PI) / 2));
    const m = ville.frame(s - 9.5, side * (W + 3));
    k.box(0, 0, -0.7, 4.2, 2.5, 0.08, 0xa9c0ca, 0, m);
    k.box(0, 2.5, -0.1, 4.4, 0.12, 1.5, LON.black, 0, m);
    for (const u of [-2.1, 2.1]) k.box(u, 0, 0.5, 0.1, 2.5, 0.1, LON.black, 0, m);
    k.box(0, 0.4, -0.45, 3.2, 0.1, 0.4, LON.red, 0, m);
    ville.queue(zone, s - 12.5 - people * 1.05, side * (W + 2.4), people);
  };
  busStop(284, -150, 1, 'sud', 11);
  busStop(284, -340, 1, 'nord', 8);
  if (!fete) busStop(-46, -340, -1, 'centre', 9); // les tables de thé prennent sa place
  busStop(-130, -236, 1, 'ouest', 8);
  for (const [s0, s1, side, step] of [
    [sAt(-130, -240), L + sAt(-130, -70), 1, 24], [sAt(-130, -228), L + sAt(-130, -70), -1, 24],
    [sAt(60, -40), sAt(60, -112), -1, 18], [sAt(120, -150), sAt(385, -150), -1, 23], [sAt(380, -340), sAt(262, -341), -1, 24], [sAt(40, -340), sAt(-60, -340), 1, 22],
  ] as const)
    for (let s = s0; s < s1; s += step) {
      embankmentLamp(k, ville.frame(s, side * (W + 1.1)));
      if (fete) ville.block(...ville.at(s, side * (W + 1.1)), 0.6);
    }
  // grilles et kiosque à musique du square géorgien (un gâteau géant le jour du couronnement)
  {
    const [sx, sz] = LONDON.square;
    if (!fete) {
      k.cyl(sx, LAND_Y, sz, 3.2, 0.6, 0xe6e1d4);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        k.cyl(sx + Math.cos(a) * 2.8, LAND_Y + 0.6, sz + Math.sin(a) * 2.8, 0.1, 2.6, LON.black, undefined, 6);
      }
      k.cone(sx, LAND_Y + 3.2, sz, 3.6, 1.8, 0x2f6a4a);
      ville.path([[sx - 28, sz - 2], [sx - 4, sz], [sx + 4, sz], [sx + 28, sz - 2]], 1.2);
    }
    ville.grove(sx - 36, sz - 16, sx + 36, sz + 8, 9, (x, z) => Math.hypot(x - sx, z - sz) < 7 || Math.abs(z - sz + 1) < 2.4 || (x > sx + 20 && z > sz + 4));
  }
  yield;

  // =====================================================================================
  // Passants
  // =====================================================================================
  const party = fete ? dressCoronation(track, k, ground, ville) : null;
  yield;
  for (const side of [-1, 1] as const) {
    if (fete) {
      // derrière la haie de gardes et les tables de thé
      ville.fans('ouest', L - 58, L + 66, side, 46, 2, 2.2);
      ville.walkers('ouest', ville.kerb(L + 70, L + sAt(-130, -72), side * (W + 3)), 9, 1.1);
    } else {
      ville.fans('ouest', L - 58, L + 40, side, 24);
      ville.walkers('ouest', ville.kerb(L - 70, L + sAt(-130, -72), side * (W + 3)), 20, 1.1);
      ville.fans('centre', sAt(36, -340), sAt(-60, -340), side, 14);
      ville.walkers('centre', ville.kerb(sAt(40, -340), sAt(-62, -340), side * (W + 3)), 17, 1.1);
    }
    ville.fans('nord', sAt(380, -340), sAt(270, -341), side, 9);
    ville.walkers('nord', ville.kerb(sAt(384, -340), sAt(266, -341), side * (W + 3)), 13, 1.1);
  }
  ville.fans('sud', input.rampS - 16, input.rampS + 44, 1, 18, 2);
  ville.fans('sud', input.rampS - 16, input.rampS + 44, -1, 16, 2);
  ville.walkers('sud', ville.kerb(sAt(130, -150), sAt(320, -150), W + 3.4), 24, 1.4);
  ville.walkers('sud', ville.kerb(sAt(118, -150), sAt(fete ? 366 : 388, -150), -(W + (fete ? 10.6 : 9.5))), 34, fete ? 0.6 : 2.4);
  ville.walkers('sud', [[31, -144], [31, -70], [38, -40]], 12, 1.2);
  ville.walkers('sud', [[76, -70], [100, -88], [128, -96]], 8, 1.2);
  ville.walkers('ouest', [[-96, -66], [-96, -20]], 5, 1.1);
  ville.walkers('ouest', [[-168, -56], [-168, 22]], 6, 1.2);
  ville.walkers('centre', [[-104, -318], [-80, -312], [-78, -296], [-104, -290]], 14, 3);
  ville.walkers('nord', ville.kerb(sAt(240, -341), sAt(60, -342), W + (fete ? 5.4 : 4.6)), 22, fete ? 0.8 : 1.6);
  yield;
  let people = 0;
  for (const [zone, x, z, reach] of [['ouest', -130, -150, 250], ['sud', 210, -150, 260], ['nord', 230, -350, 270], ['centre', -30, -335, 230]] as const) {
    people += ville.crowds[zone].count;
    const c = ville.crowds[zone].build(`passants:${zone}`);
    track.decor.add(cullBeyond(c.mesh, x, z, reach));
    track.addUpdater((_dt, time) => c.update(time));
  }

  // =====================================================================================
  // Textes peints (navigateur) : enseignes, LOOK RIGHT aux passages, KEEP LEFT, MIND THE GAP avant les bascules
  // =====================================================================================
  let texts: THREE.Mesh | null = null;
  const vOf = (id: TextId): [number, number] => [1 - (id + 1) / ROWS, 1 - id / ROWS];
  yield;
  {
    const atlas = createTextAtlas();
    yield;
    if (atlas) {
      const pos: number[] = [];
      const uv: number[] = [];
      const nor: number[] = [];
      const paint = (s: number, lat: number, width: number, length: number, id: TextId): void => {
        const f = frame(s);
        const [v0, v1] = vOf(id);
        const corner = (along: number, side: number): THREE.Vector3 => {
          const q = f.p.clone().addScaledVector(f.t, along).addScaledVector(f.r, lat + side);
          return q.setY(spline.surfaceY(wrapS(s + along), lat + side) + 0.045);
        };
        // bas du texte vers le pilote (along −), haut vers l'avant (along +) ; gauche du texte = gauche de la route
        const a = corner(-length / 2, -width / 2);
        const b = corner(-length / 2, width / 2);
        const c = corner(length / 2, width / 2);
        const d = corner(length / 2, -width / 2);
        const push = (p: THREE.Vector3, u: number, v: number): void => {
          pos.push(p.x, p.y, p.z);
          uv.push(u, v);
          nor.push(0, 1, 0);
        };
        // triangles orientés vers le haut : (a, b, c) et (a, c, d)
        push(a, 0, v0);
        push(b, 1, v0);
        push(c, 1, v1);
        push(a, 0, v0);
        push(c, 1, v1);
        push(d, 0, v1);
      };
      for (const s of zebras) {
        paint(s - 6.5, 0, 2 * R - 2, 3.2, 0);
      }
      paint(sAt(-130, -205), -R / 2, R - 1, 3, 1);
      paint(sAt(440, -278), -R / 2, R - 1, 3, 1);
      paint(sAt(40, -60), -R / 2, R - 1, 3, 1);
      paint(input.bascule.sHinge1 - 14, 0, 2 * R - 2, 3.6, 2);
      paint(input.rampS - 18, 0, 2 * R - 4, 3, 3);
      // enseignes des commerces, à plat sur les bandeaux
      for (const o of signs) {
        const [v0, v1] = vOf(o.id);
        const n = new THREE.Vector3(0, 0, 1).transformDirection(o.m);
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
          const q = new THREE.Vector3((u - 0.5) * o.w, o.y + v * o.h, o.z).applyMatrix4(o.m);
          pos.push(q.x, q.y, q.z);
          uv.push(u, v ? v1 : v0);
          nor.push(n.x, n.y, n.z);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      const mat = createToonMaterial({ map: atlas, transparent: true, alphaTest: 0.25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -3 });
      texts = new THREE.Mesh(g, mat);
      texts.name = 'londonPaintedTexts';
      texts.receiveShadow = true;
      track.decor.add(texts);
    }
  }

  // =====================================================================================
  // Maillages : décor fixe, sols, ville, arbres, horizon, marquages, roue, bateau, bruine
  // =====================================================================================
  const mat = track.materials.structure;
  const propsGeo = k.build();
  yield;
  dropUndersides(propsGeo, () => LAND_Y, 0.4);
  yield;
  const statics = new THREE.Mesh(propsGeo, mat);
  statics.name = 'londonStatic';
  const land = ville.ground.build();
  {
    const town = ville.blocks.build('londonTown');
    town.userData.bankAware = true;
    town.castShadow = true;
    track.decor.add(town);
    const sky = ville.skyline();
    yield;
    if (sky) track.decor.add(sky);
  }
  {
    const trees = new THREE.InstancedMesh(treeRound({ trunk: 0x8d8570, light: 0x7bb04e, mid: 0x639a42, dark: 0x4c8038 }), mat, Math.max(1, ville.trees.length));
    trees.name = 'londonTrees';
    trees.castShadow = true;
    trees.receiveShadow = true;
    const q = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    ville.trees.forEach((t, i) => {
      q.setFromAxisAngle(UP, rand() * Math.PI * 2);
      m.compose(new THREE.Vector3(t.x, LAND_Y - 0.05, t.z), q, new THREE.Vector3(t.s, t.s * (0.92 + rand() * 0.22), t.s));
      trees.setMatrixAt(i, m);
      const g = 0.88 + rand() * 0.2;
      trees.setColorAt(i, c.setRGB(g, g, g * 0.94));
    });
    trees.computeBoundingSphere();
    track.decor.add(trees);
  }
  const groundMesh = new THREE.Mesh(ground.build(), createToonMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  groundMesh.name = 'londonGround';
  groundMesh.receiveShadow = true;
  track.decor.add(groundMesh);

  const wheelKit = new PropKit();
  londonEyeWheel(wheelKit, LONDON.eyeRadius);
  const eye = new THREE.Mesh(wheelKit.build(), mat);
  eye.name = 'londonEyeWheel';
  eye.castShadow = true;
  eye.position.set(LONDON.eye[0], GY + LONDON.eyeHub, LONDON.eye[1]);
  eye.rotation.set(0, Math.PI / 2, 0);
  track.decor.add(eye);

  // bateau-mouche (coque blanche, cabine vitrée, liseré rouge)
  const boatKit = new PropKit();
  boatKit.box(0, -0.6, 0, 4.4, 1.4, 16, 0xf2f2ee);
  boatKit.prim('cone4', 0, 0.1, 9, 2.2, 3, 1.4, 0xf2f2ee, Math.PI / 4, undefined, Math.PI / 2);
  boatKit.box(0, 0.5, 0, 4.46, 0.25, 16.02, LON.red);
  boatKit.box(0, 0.8, -1, 3.6, 1.8, 10, 0x9fbccc);
  boatKit.box(0, 2.6, -1, 3.8, 0.15, 10.4, 0xf2f2ee);
  boatKit.box(0, 0.8, 5, 3.4, 0.9, 2.5, 0x2f3842);
  const boat = new THREE.Mesh(boatKit.build(), mat);
  boat.name = 'londonBoat';
  boat.castShadow = true;
  boat.position.set(100, waterY + 0.6, -231);
  track.decor.add(boat);

  const rain = createRain({ count: 500, color: 0xd4dce4, opacity: 0.26, speed: 15, length: 0.7, seed: 1951 });
  rain.mesh.name = 'londonDrizzle';
  if (!fete) track.decor.add(rain.mesh);
  yield;
  const couronnement = party ? installCoronation(track, ville, party) : undefined;
  yield;

  return {
    eye,
    leaves: [leaves[0], leaves[1]],
    boat,
    rain,
    texts,
    statics,
    land,
    couronnement,
    stats: { staticTriangles: triCountOf(statics.geometry), houses: ville.houses, blocks: filled, trees: ville.trees.length, people },
  };
}
