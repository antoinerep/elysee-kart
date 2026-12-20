/**
 * Londres — décor complet du « Thames Tour ».
 *
 * Budget (draw calls) : 1 décor statique fusionné (monuments, ponts, mobilier, bus, taxis, pubs…) +
 * 1 couche de sol (Tamise, pelouses, marquages au sol britanniques) + 1 couche de textes peints
 * (« LOOK RIGHT », « KEEP LEFT », « MIND THE GAP » ; navigateur uniquement) + 5 InstancedMesh (maisons
 * géorgiennes ×3 couches, immeubles, platanes) + roue du London Eye + 2 bascules de Tower Bridge +
 * bateau-mouche + bruine = 14 maillages.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { GeometryBatch, createToonMaterial, mulberry32 } from '../../TrackBuilder';
import { createRain, type Rain } from '../../variants/weather';
import { LON, PropKit, distToPolyline, placeY, triCountOf, whiteVertexColors } from './kit';
import { LONDON, THAMES } from './layout';
import {
  elizabethTower,
  erosFountain,
  gherkin,
  londonEyeSupport,
  londonEyeWheel,
  parliament,
  shard,
  stPaul,
  suspensionChain,
  towerBridgeTower,
  towerBridgeWalkways,
  whiteTower,
} from './monuments';
import {
  HOUSE,
  belisha,
  blackCab,
  doubleDecker,
  embankmentLamp,
  fishAndChips,
  georgianHouseGeometries,
  giantTeapot,
  guardAndBox,
  officeGeometry,
  phoneBox,
  pillarBox,
  planeTreeGeometry,
  pub,
  umbrellaPerson,
} from './street';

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
}

export interface LondonDecor {
  eye: THREE.Mesh;
  /** Pivots des deux bascules (rotation.x = −angle lève la pointe). */
  leaves: [THREE.Object3D, THREE.Object3D];
  boat: THREE.Mesh;
  rain: Rain;
  /** Maillage des textes peints (null hors navigateur). */
  texts: THREE.Mesh | null;
  stats: { staticTriangles: number; houses: number; offices: number; trees: number };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

/** Atlas des marquages peints (512 × 256, 4 bandes de 64 px), blanc / jaune sur fond transparent. */
const TEXT_ROWS = ['LOOK RIGHT \u2192', 'KEEP LEFT', 'MIND THE GAP', 'SLOW'] as const;
type TextId = 0 | 1 | 2 | 3;

function createTextAtlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 256;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, 512, 256);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  TEXT_ROWS.forEach((txt, i) => {
    g.fillStyle = i === 2 ? '#ffd21f' : '#f4f2ea';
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

export function buildLondonDecor(input: LondonDecorInput): LondonDecor {
  const { track, groundY, waterY } = input;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const emb = spline.embankmentWidth;
  const rand = mulberry32(1894);
  const k = new PropKit();
  const ground = new GeometryBatch();
  const tY = (x: number, z: number): number => spline.terrainHeight(x, z);
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const sAt = (x: number, z: number): number => spline.project(_p.set(x, 0, z)).t * L;
  const wrapS = (s: number): number => ((s % L) + L) % L;

  // Échantillons de la ligne centrale (dégagement du décor)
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
  const cor = input.corridor;
  const corridorDist = (x: number, z: number): number => {
    const xc = Math.max(Math.min(cor.x0, cor.x1), Math.min(Math.max(cor.x0, cor.x1), x));
    return Math.hypot(x - xc, z - cor.z);
  };

  // =====================================================================================
  // Sol : Tamise (quais de granit, eau brun-gris), pelouses, marquages britanniques
  // =====================================================================================
  const flatQuad = (ax: number, az: number, bx: number, bz: number, y: number, color: number): void => {
    ground.quad(new THREE.Vector3(ax, y, az), new THREE.Vector3(bx, y, az), new THREE.Vector3(bx, y, bz), new THREE.Vector3(ax, y, bz), C(color), UP);
  };
  const ribbon = (pts: ReadonlyArray<readonly [number, number]>, half: number, y: number, color: number): void => {
    const n = pts.length;
    const off: Array<[number, number]> = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const l = Math.hypot(dx, dz) || 1;
      off.push([(-dz / l) * half, (dx / l) * half]);
    }
    const c = C(color);
    for (let i = 0; i < n - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      ground.quad(
        new THREE.Vector3(ax - off[i][0], y, az - off[i][1]),
        new THREE.Vector3(bx - off[i + 1][0], y, bz - off[i + 1][1]),
        new THREE.Vector3(bx + off[i + 1][0], y, bz + off[i + 1][1]),
        new THREE.Vector3(ax + off[i][0], y, az + off[i][1]),
        c,
        UP,
      );
    }
  };
  ribbon(THAMES.pts, THAMES.half + 3, groundY + 0.02, LON.granite);
  ribbon(THAMES.pts, THAMES.half, waterY, LON.water);
  ribbon(THAMES.pts, THAMES.half * 0.5, waterY + 0.01, LON.waterDeep);
  // reflets clairs (courant) sur la Tamise
  for (let i = 0; i < THAMES.pts.length - 1; i++) {
    const [ax, az] = THAMES.pts[i];
    const [bx, bz] = THAMES.pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    for (let d = 6; d < len - 6; d += 23) {
      const off = ((Math.floor(d * 7.3 + i * 13) % 9) - 4) * 4.5;
      const px = ax + ux * d - uz * off;
      const pz = az + uz * d + ux * off;
      const l = 5 + ((d * 3) % 6);
      ground.quad(
        new THREE.Vector3(px - uz * 0.25, waterY + 0.02, pz + ux * 0.25),
        new THREE.Vector3(px + ux * l - uz * 0.25, waterY + 0.02, pz + uz * l + ux * 0.25),
        new THREE.Vector3(px + ux * l + uz * 0.25, waterY + 0.02, pz + uz * l - ux * 0.25),
        new THREE.Vector3(px + uz * 0.25, waterY + 0.02, pz - ux * 0.25),
        C(0x93a4a2),
        UP,
      );
    }
  }
  // pelouses : Victoria Tower Gardens, Jubilee Gardens (sous l'Eye), Parliament Square, square géorgien
  const pa = LONDON.parliament;
  flatQuad(pa.x0 - 6, pa.z0 - 4, pa.x1 + 4, pa.z1 + 30, groundY + 0.015, LON.lawn);
  flatQuad(LONDON.eye[0] + 14, LONDON.eye[1] - 36, 45, LONDON.eye[1] + 50, groundY + 0.015, LON.lawn);
  flatQuad(-175, -60, -150, 20, groundY + 0.015, LON.lawnDark);
  flatQuad(LONDON.square[0] - 30, LONDON.square[1] - 9, LONDON.square[0] + 30, LONDON.square[1] + 9, groundY + 0.02, LON.lawn);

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

  // =====================================================================================
  // Textes peints (navigateur) : LOOK RIGHT aux passages, KEEP LEFT, MIND THE GAP avant les bascules
  // =====================================================================================
  let texts: THREE.Mesh | null = null;
  {
    const atlas = createTextAtlas();
    if (atlas) {
      const pos: number[] = [];
      const uv: number[] = [];
      const nor: number[] = [];
      const paint = (s: number, lat: number, width: number, length: number, id: TextId): void => {
        const f = frame(s);
        const v0 = 1 - ((id + 1) * 64) / 256;
        const v1 = 1 - (id * 64) / 256;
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
  // Monuments
  // =====================================================================================
  elizabethTower(k, placeY(LONDON.bigBen[0], groundY, LONDON.bigBen[1], 0));
  parliament(k, placeY((pa.x0 + pa.x1) / 2, groundY, (pa.z0 + pa.z1) / 2, 0), pa.x1 - pa.x0, pa.z1 - pa.z0);
  londonEyeSupport(k, placeY(LONDON.eye[0], groundY, LONDON.eye[1], 0), LONDON.eyeHub);
  shard(k, placeY(LONDON.shard[0], groundY, LONDON.shard[1], 0.3));
  gherkin(k, placeY(LONDON.gherkin[0], groundY, LONDON.gherkin[1], 0));
  stPaul(k, placeY(LONDON.stPaul[0], groundY, LONDON.stPaul[1], -Math.PI / 2));
  whiteTower(k, placeY(LONDON.whiteTower[0], groundY, LONDON.whiteTower[1], 0));
  erosFountain(k, placeY(LONDON.eros[0], tY(LONDON.eros[0], LONDON.eros[1]), LONDON.eros[1], 0));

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
  // parapets de granit des quais (Victoria Embankment, South Bank), interrompus aux ponts
  for (let i = 0; i < THAMES.pts.length - 1; i++) {
    const [ax, az] = THAMES.pts[i];
    const [bx, bz] = THAMES.pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    const step = 22;
    for (let d = 0; d < len; d += step) {
      const l = Math.min(step, len - d);
      for (const sg of [-1, 1]) {
        const off = sg * (THAMES.half + 0.4);
        const mx = ax + ux * (d + l / 2) - uz * off;
        const mz = az + uz * (d + l / 2) + ux * off;
        if (mx < -300 || mx > 900 || mz < -600 || mz > 450) continue;
        if (trackDist(mx, mz) < W + l / 2 + 3) continue;
        k.box(mx, groundY, mz, 0.8, 1.9, l + 0.1, LON.granite, Math.atan2(ux, uz));
      }
    }
  }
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
    lk.box(0, -0.02, zc, 2 * R, 0.06, Ld, LON.asphalt); // chaussée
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

  // =====================================================================================
  // Mobilier et petit centre (décor statique)
  // =====================================================================================
  const at = (x: number, z: number, lat: number): { x: number; y: number; z: number; yaw: number; along: number } => roadside(sAt(x, z), lat);
  // Whitehall : gardes à bonnet en poil devant leurs guérites (côté ouest = droite), cabines, taxis
  for (const z of [-178, -166]) {
    const o = at(-130, z, W + 2.6);
    guardAndBox(k, placeY(o.x, o.y, o.z, o.yaw));
  }
  for (const dz of [0, 1.4]) {
    const o = at(-130, -84 - dz, -(W + 2));
    phoneBox(k, placeY(o.x, o.y, o.z, o.yaw));
  }
  {
    const o = at(-130, -92, -(W + 2));
    pillarBox(k, placeY(o.x, o.y, o.z, o.yaw));
  }
  for (const z of [-262, -256, -250]) {
    const o = at(-130, z, -(W + 4.5));
    blackCab(k, placeY(o.x, o.y, o.z, o.along));
  }
  // South Bank : réverbères de quai côté Tamise, arrêt de bus + file de parapluies, salon de thé
  for (let s = sAt(110, -150); s < sAt(385, -150); s += 16) {
    const o = roadside(s, -(W + 1.4));
    embankmentLamp(k, placeY(o.x, o.y, o.z, 0));
  }
  for (let s = sAt(60, -40); s < sAt(60, -105); s += 16) {
    const o = roadside(s, -(W + 1.4));
    embankmentLamp(k, placeY(o.x, o.y, o.z, 0));
  }
  const busStop = (x: number, z: number, lat: number, people: number): void => {
    const o = at(x, z, lat);
    const m = placeY(o.x, o.y, o.z, o.along);
    doubleDecker(k, m);
    // abribus + file d'attente sous les parapluies
    const side = Math.sign(lat);
    const sh = at(x, z, lat + side * 3.4);
    const ms = placeY(sh.x, sh.y, sh.z, sh.yaw);
    k.box(0, 0, -0.6, 4.2, 2.5, 0.08, 0x9fb6c0, 0, ms);
    k.box(0, 2.5, 0, 4.4, 0.12, 1.6, LON.black, 0, ms);
    for (const x2 of [-2.1, 2.1]) k.box(x2, 0, 0, 0.1, 2.5, 0.1, LON.black, 0, ms);
    const coats = [0x2b3a55, 0x6b4a2e, 0x7a1f2b, 0x3c3c3c, 0x2f5a3a];
    const umbs = [LON.black, LON.black, LON.red, 0x2a62b8, LON.black, 0xf2c200];
    for (let i = 0; i < people; i++) {
      const p = at(x, z, lat + side * (2.2 - (i % 2) * 0.4));
      const f = frame(sAt(x, z) + 6 + i * 1.3);
      const q = new THREE.Vector3(p.x, p.y, p.z).addScaledVector(f.t, 6 + i * 1.3);
      umbrellaPerson(k, placeY(q.x, tY(q.x, q.z), q.z, p.yaw + (rand() - 0.5) * 0.6), coats[i % coats.length], umbs[i % umbs.length]);
    }
  };
  busStop(255, -150, W + 4.2, 5);
  busStop(285, -340, W + 4.2, 4);
  busStop(-40, -340, -(W + 4.2), 6);
  {
    const o = at(360, -150, W + 7);
    const m = placeY(o.x, o.y, o.z, o.yaw);
    // salon de thé (crème, store rayé) coiffé d'une théière géante
    k.box(0, -0.3, -2, 9, 4.6, 6, 0xf1e9da, 0, m);
    k.box(0, 0.6, 1.02, 7, 2.2, 0.05, 0xf3dca8, 0, m);
    for (let i = 0; i < 9; i++) k.prim('box', -4 + i, 3.6, 1.7, 1, 0.08, 1.5, i % 2 ? 0xffffff : 0x2f7d4f, 0, m, 0.4);
    giantTeapot(k, placeY(o.x, o.y + 4.3, o.z, o.yaw + 0.5).multiply(new THREE.Matrix4().makeTranslation(0, 0, -2)), 1.1);
  }
  // City → petit centre : pubs, fish & chips, cabines, boîtes aux lettres, taxis
  const pubAt = (x: number, z: number, lat: number, paint: number): void => {
    const o = at(x, z, lat);
    pub(k, placeY(o.x, o.y, o.z, o.yaw), paint);
  };
  pubAt(12, -340, W + emb + 6, 0x1f4a35);
  pubAt(-30, -340, -(W + emb + 6), 0x6b1f2a);
  pubAt(330, -340, W + emb + 6, 0x1b1d24);
  pubAt(-130, -110, W + emb + 6, 0x1f3550);
  {
    const o = at(-12, -340, -(W + emb + 4));
    fishAndChips(k, placeY(o.x, o.y, o.z, o.yaw));
  }
  for (const [x, z, lat] of [
    [30, -340, -(W + 2)],
    [31.4, -340, -(W + 2)],
    [300, -150, W + 2],
    [-60, -340, W + 2],
  ] as const) {
    const o = at(x, z, lat);
    phoneBox(k, placeY(o.x, o.y, o.z, o.yaw));
  }
  for (const [x, z, lat] of [
    [26, -340, -(W + 2)],
    [200, -150, W + 2],
    [380, -340, W + 2],
  ] as const) {
    const o = at(x, z, lat);
    pillarBox(k, placeY(o.x, o.y, o.z, o.yaw));
  }
  for (const [x, z, lat] of [
    [370, -340, -(W + 4.5)],
    [364, -340, -(W + 4.5)],
    [5, -340, W + 4.5],
    [-1, -340, W + 4.5],
  ] as const) {
    const o = at(x, z, lat);
    blackCab(k, placeY(o.x, o.y, o.z, o.along));
  }
  // Piccadilly : façade courbe à écrans génériques (couleurs vives, sans marques), bus et taxis
  {
    const [ex, ez] = LONDON.eros;
    const rad = 35 + W + emb + 9;
    const cols = [0xff3d7f, 0x23c4e8, 0xffd21f, 0x7a3cff, 0x31d15a, 0xff7a1a, 0xf2f2f2];
    for (let i = 0; i < 6; i++) {
      const a = (((-175 + i * 14) * Math.PI) / 180) as number;
      const x = ex + Math.cos(a) * rad;
      const z = ez + Math.sin(a) * rad;
      const yaw = Math.atan2(ex - x, ez - z);
      const m = placeY(x, groundY, z, yaw);
      k.box(0, 0, -5, 13.6, 20, 10, i % 2 ? 0xd9cbb0 : 0xcbbd9f, 0, m);
      k.box(0, 0, 0.05, 13.6, 4, 0.2, 0x2a2a2a, 0, m);
      k.box(0, 6, 0.12, 12.6, 9, 0.12, 0x101216, 0, m);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          k.box(-3.1 + c * 6.2, 6.4 + r * 4.3, 0.2, 5.8, 3.9, 0.06, cols[(i * 3 + r * 2 + c) % cols.length], 0, m);
          k.box(-3.1 + c * 6.2 + (r ? 1 : -1), 7.6 + r * 4.3, 0.24, 2.2, 1.2, 0.04, cols[(i * 5 + r + c + 3) % cols.length], 0, m);
        }
      }
      k.box(0, 19.6, -5, 14, 0.8, 10.4, 0xb8a988, 0, m);
    }
    const o = at(-130, -292, W + 4.5);
    doubleDecker(k, placeY(o.x, o.y, o.z, o.along));
  }

  // =====================================================================================
  // InstancedMesh : maisons géorgiennes (3 couches), immeubles, platanes
  // =====================================================================================
  const mat = track.materials.structure;
  const inst = (geo: THREE.BufferGeometry, count: number, name: string, cast: boolean): THREE.InstancedMesh => {
    const m = new THREE.InstancedMesh(whiteVertexColors(geo), mat, Math.max(1, count));
    m.name = name;
    m.count = count;
    m.castShadow = cast;
    m.receiveShadow = true;
    track.decor.add(m);
    return m;
  };
  const finish = (m: THREE.InstancedMesh): void => {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  };

  type Circle = [number, number, number];
  const keepOut: Circle[] = [
    [LONDON.bigBen[0], LONDON.bigBen[1], 14],
    [LONDON.eye[0], LONDON.eye[1], 36],
    [LONDON.shard[0], LONDON.shard[1], 30],
    [LONDON.gherkin[0], LONDON.gherkin[1], 22],
    [LONDON.stPaul[0], LONDON.stPaul[1], 52],
    [LONDON.whiteTower[0], LONDON.whiteTower[1], 30],
    [LONDON.eros[0], LONDON.eros[1], 10],
    [LONDON.square[0], LONDON.square[1], 20],
    [tb.x, (tb.zSouthTower + tb.zNorthTower) / 2, 62],
    [LONDON.eros[0] - 48, LONDON.eros[1] - 48, 34], // écrans de Piccadilly
  ];
  const inRect = (x: number, z: number, r: number): boolean => x > pa.x0 - 8 - r && x < pa.x1 + 6 + r && z > pa.z0 - 30 - r && z < pa.z1 + 36 + r;
  const freeAt = (x: number, z: number, r: number): boolean => {
    for (const [ex, ez, er] of keepOut) if (Math.hypot(x - ex, z - ez) < er + r) return false;
    if (distToPolyline(THAMES.pts, x, z) < THAMES.half + 14 + r) return false;
    if (corridorDist(x, z) < cor.half + 2 + r) return false;
    if (inRect(x, z, r)) return false;
    return true;
  };
  /** Zones de style : petit centre géorgien (City ouest + boucle + Piccadilly), Whitehall, City, South Bank. */
  const zoneOf = (x: number, z: number): 'georgian' | 'whitehall' | 'city' | 'southbank' => {
    if (z < -290 && x < 262) return 'georgian';
    if (x < -60) return 'whitehall';
    if (z < -265) return 'city';
    return 'southbank';
  };

  // --- placement : rangées le long de la piste (façade vers la route)
  const houses: Array<{ x: number; z: number; yaw: number; sy: number; sx: number; brick: number; door: number }> = [];
  const offices: Array<{ x: number; z: number; yaw: number; w: number; d: number; h: number; c: number; r: number }> = [];
  const brickCols = [LON.brick, LON.brickDark, LON.brickYellow, LON.brickYellowDark, 0x9c6248, 0xb79466];
  const doorCols = [0xc8102e, 0x1f3f8f, 0x1f5a3a, 0x15161a, 0xf2c200, 0x2a8a8a, 0x7a2a5a, 0xe86a2a];
  const cornersClear = (c: THREE.Vector3, t: THREE.Vector3, r: THREE.Vector3, w: number, d: number, margin: number): boolean => {
    if (trackDist(c.x, c.z) < W + emb + margin) return false;
    for (const [a, b] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ]) {
      const q = c.clone().addScaledVector(t, (a * w) / 2).addScaledVector(r, (b * d) / 2);
      if (trackDist(q.x, q.z) < W + emb + margin - 1) return false;
    }
    return true;
  };
  // maisons géorgiennes en terrasses (pas = largeur de façade)
  for (const sg of [-1, 1]) {
    for (let s = 0; s < L; s += HOUSE.w + 0.05) {
      const f = frame(s);
      const lat = sg * (W + emb + 1.5 + HOUSE.d / 2);
      const c = f.p.clone().addScaledVector(f.r, lat);
      if (zoneOf(c.x, c.z) !== 'georgian') continue;
      if (!freeAt(c.x, c.z, 5)) continue;
      if (!cornersClear(c, f.t, f.r, HOUSE.w, HOUSE.d, 0.5)) continue;
      if (houses.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < HOUSE.w * 0.95)) continue;
      const toRoad = f.r.clone().multiplyScalar(-sg);
      houses.push({
        x: c.x,
        z: c.z,
        yaw: Math.atan2(toRoad.x, toRoad.z),
        sy: 0.9 + rand() * 0.25,
        sx: 1,
        brick: brickCols[Math.floor(rand() * brickCols.length)],
        door: doorCols[Math.floor(rand() * doorCols.length)],
      });
    }
  }
  // mews : maisonnettes basses de part et d'autre de la ruelle du raccourci
  {
    const xa = Math.min(cor.x0, cor.x1) + 10;
    const xb = Math.max(cor.x0, cor.x1) - 10;
    for (const sg of [-1, 1]) {
      for (let x = xa; x <= xb; x += HOUSE.w * 0.9) {
        const z = cor.z + sg * (cor.half + 2.2 + HOUSE.d * 0.4);
        if (trackDist(x, z) < W + emb + 4) continue;
        if (Math.hypot(x - LONDON.square[0], z - LONDON.square[1]) < 16) continue;
        houses.push({ x, z, yaw: sg > 0 ? Math.PI : 0, sy: 0.62, sx: 0.9, brick: brickCols[Math.floor(rand() * brickCols.length)], door: doorCols[Math.floor(rand() * doorCols.length)] });
      }
    }
  }
  // immeubles (hors petit centre) : pierre de Portland à Whitehall, verre/pierre dans la City, béton/brique sur la South Bank
  const palette: Record<string, number[]> = {
    whitehall: [0xe6e1d4, 0xdcd5c4, 0xd2cab6, 0xe9e2cf],
    city: [0xa9c0cc, 0x8fa9b8, 0xd8d2c4, 0xbfc6cc, 0x9fb5a8, 0xc9c1ae],
    southbank: [0xb5b1a8, 0x9e9a92, 0xa86a50, 0xc4b59c, 0x8f8a82],
  };
  for (const row of [0, 22]) {
    for (let s = 0; s < L; s += 21) {
      for (const sg of [-1, 1]) {
        const w = 15 + rand() * 8;
        const d = 13 + rand() * 4;
        const f = frame(s + rand() * 4);
        const lat = sg * (W + emb + 3 + d / 2 + row);
        const c = f.p.clone().addScaledVector(f.r, lat);
        const zone = zoneOf(c.x, c.z);
        if (zone === 'georgian' && row === 0) continue;
        const r = Math.hypot(w, d) / 2;
        if (!freeAt(c.x, c.z, r * 0.8)) continue;
        if (!cornersClear(c, f.t, f.r, w, d, 2)) continue;
        if (offices.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < (o.r + r) * 0.8)) continue;
        if (houses.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < r + 5)) continue;
        const pal = palette[zone === 'georgian' ? 'whitehall' : zone];
        const base = zone === 'city' ? 22 : zone === 'whitehall' ? 13 : 14;
        const h = base + rand() * (zone === 'city' ? 26 : zone === 'whitehall' ? 5 : 10) + row * 0.4;
        offices.push({ x: c.x, z: c.z, yaw: Math.atan2(f.t.x, f.t.z), w, d, h, c: pal[Math.floor(rand() * pal.length)], r });
      }
    }
  }
  {
    const geos = georgianHouseGeometries();
    const body = inst(geos.body, houses.length, 'londonHousesBody', true);
    const trims = inst(geos.trims, houses.length, 'londonHousesTrims', false);
    const doors = inst(geos.door, houses.length, 'londonHousesDoors', false);
    const col = new THREE.Color();
    houses.forEach((h, i) => {
      _e.set(0, h.yaw, 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(h.x, groundY, h.z), _q, _s.set(h.sx, h.sy, 1));
      body.setMatrixAt(i, _m);
      trims.setMatrixAt(i, _m);
      doors.setMatrixAt(i, _m);
      body.setColorAt(i, col.setHex(h.brick));
      trims.setColorAt(i, col.setRGB(1, 1, 1));
      doors.setColorAt(i, col.setHex(h.door));
    });
    finish(body);
    finish(trims);
    finish(doors);
  }
  {
    const m = inst(officeGeometry(), offices.length, 'londonOffices', false);
    const col = new THREE.Color();
    offices.forEach((b, i) => {
      _e.set(0, b.yaw, 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(b.x, groundY - 0.5, b.z), _q, _s.set(b.d, b.h + 0.5, b.w));
      m.setMatrixAt(i, _m);
      m.setColorAt(i, col.setHex(b.c));
    });
    finish(m);
  }

  // --- Platanes : quais (Victoria Embankment, South Bank), Parliament Square, Jubilee Gardens, square
  const trees: Array<{ x: number; z: number; s: number }> = [];
  const treeOk = (x: number, z: number): boolean =>
    trackDist(x, z) > W + 2.2 && distToPolyline(THAMES.pts, x, z) > THAMES.half + 3.5 && corridorDist(x, z) > cor.half + 2 && !trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 36);
  for (let s = sAt(105, -150); s < sAt(390, -150); s += 13) {
    for (const lat of [-(W + 4.5), -(W + 11)]) {
      const o = roadside(s, lat);
      if (Math.abs(s - input.rampS) < 10) continue;
      if (treeOk(o.x, o.z)) trees.push({ x: o.x, z: o.z, s: 0.95 + rand() * 0.2 });
    }
  }
  for (let s = sAt(60, -30); s < sAt(60, -110); s += 12) {
    const o = roadside(s, W + 4.5);
    if (treeOk(o.x, o.z)) trees.push({ x: o.x, z: o.z, s: 1 });
  }
  {
    let guard = 0;
    const zones: Array<[number, number, number, number, number]> = [
      [LONDON.eye[0] + 16, LONDON.eye[1] - 30, 44, LONDON.eye[1] + 48, 10],
      [-174, -58, -152, 18, 8],
      [pa.x0 - 5, pa.z1 + 6, pa.x1 + 2, pa.z1 + 28, 6],
      [LONDON.square[0] - 28, LONDON.square[1] - 7, LONDON.square[0] + 28, LONDON.square[1] + 7, 8],
    ];
    for (const [x0, z0, x1, z1, n] of zones) {
      let made = 0;
      while (made < n && guard++ < 3000) {
        const x = x0 + rand() * (x1 - x0);
        const z = z0 + rand() * (z1 - z0);
        if (!treeOk(x, z)) continue;
        if (Math.hypot(x - LONDON.eye[0], z - LONDON.eye[1]) < 14) continue;
        trees.push({ x, z, s: 0.9 + rand() * 0.35 });
        made++;
      }
    }
  }
  {
    const m = inst(planeTreeGeometry(), trees.length, 'londonTrees', true);
    const col = new THREE.Color();
    trees.forEach((t, i) => {
      _e.set(0, rand() * Math.PI * 2, 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(t.x, tY(t.x, t.z) - 0.1, t.z), _q, _s.set(t.s, t.s * (0.9 + rand() * 0.25), t.s));
      m.setMatrixAt(i, _m);
      const g = 0.85 + rand() * 0.2;
      m.setColorAt(i, col.setRGB(g, g, g * 0.95));
    });
    finish(m);
  }
  // grilles noires du square géorgien
  {
    const [sx, sz] = LONDON.square;
    for (const [ax, az, bx, bz] of [
      [sx - 30, sz - 9, sx + 30, sz - 9],
      [sx - 30, sz + 9, sx + 30, sz + 9],
      [sx - 30, sz - 9, sx - 30, sz + 9],
      [sx + 30, sz - 9, sx + 30, sz + 9],
    ] as const) {
      const a = new THREE.Vector3(ax, groundY + 1.1, az);
      const b = new THREE.Vector3(bx, groundY + 1.1, bz);
      k.beam(a, b, 0.07, LON.black);
      const n = Math.round(a.distanceTo(b) / 3);
      for (let i = 0; i <= n; i++) {
        const q = a.clone().lerp(b, i / n);
        k.box(q.x, groundY, q.z, 0.06, 1.25, 0.06, LON.black, 0);
      }
    }
    // kiosque à musique au centre du square
    k.cyl(sx, groundY, sz, 3.2, 0.6, 0xe6e1d4);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.cyl(sx + Math.cos(a) * 2.8, groundY + 0.6, sz + Math.sin(a) * 2.8, 0.1, 2.6, LON.black, undefined, 6);
    }
    k.cone(sx, groundY + 3.2, sz, 3.6, 1.8, 0x2f6a4a);
  }

  // =====================================================================================
  // Assemblage : décor statique, sol, roue de l'Eye, bateau-mouche, bruine
  // =====================================================================================
  const staticTriangles = k.triangles;
  const staticMesh = new THREE.Mesh(k.build(), mat);
  staticMesh.name = 'londonStatic';
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  track.decor.add(staticMesh);

  const groundMesh = new THREE.Mesh(ground.build(), createToonMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  groundMesh.name = 'londonGround';
  groundMesh.receiveShadow = true;
  track.decor.add(groundMesh);

  const wheelKit = new PropKit();
  londonEyeWheel(wheelKit, LONDON.eyeRadius);
  const eye = new THREE.Mesh(wheelKit.build(), mat);
  eye.name = 'londonEyeWheel';
  eye.castShadow = true;
  eye.position.set(LONDON.eye[0], groundY + LONDON.eyeHub, LONDON.eye[1]);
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
  track.decor.add(rain.mesh);

  return {
    eye,
    leaves: [leaves[0], leaves[1]],
    boat,
    rain,
    texts,
    stats: { staticTriangles: staticTriangles + triCountOf(groundMesh.geometry), houses: houses.length, offices: offices.length, trees: trees.length },
  };
}
