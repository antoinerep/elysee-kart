/**
 * Berlin — décor complet du « Spree Express ».
 *
 * Budget (draw calls) : 1 décor statique fusionné (monuments, ponts, viaduc, East Side Gallery,
 * Checkpoint, Kiez, kiosques) + 1 couche de sol (Spree, pelouses, pistes cyclables, trottoirs, rails,
 * flaques) + 8 InstancedMesh (Altbau ×2, Plattenbau, arbres, vélos, feux piétons, bancs, lanternes) +
 * 1 coque de verre du Reichstag (translucide) + 1 rame U-Bahn animée + 1 bandeau du restaurant
 * tournant = 13 maillages.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { GeometryBatch, mulberry32 } from '../../TrackBuilder';
import { BER, PropKit, berlinMaterial, distToPolyline, placeY, triCountOf, whiteVertexColors } from './kit';
import { ALTBAU, ALTBAU_TINTS, PLATTE, PLATTE_TINTS, altbauA, altbauB, berlinBike, berlinTree, plattenbau } from './buildings';
import { buildKiez, gasLamp, type Placed } from './kiez';
import { BERLIN, SPREE } from './layout';
import {
  berlinerDom,
  brandenburgGate,
  checkpointHut,
  fernsehturm,
  fernsehturmResto,
  potsdamerTowers,
  reichstag,
  trafficTower,
  victoryColumn,
  weltzeituhr,
  TV,
} from './monuments';

/** Abscisses (travers de route) des piles de la Porte et profondeur des piles (m). */
export const GATE_PIERS = [-17.5, -11.5, -6, 6, 11.5, 17.5] as const;
export const GATE_DEPTH = 8;

export interface BerlinDecorInput {
  track: BuiltTrack;
  groundY: number;
  waterY: number;
  /** Abscisses (s) utiles. */
  s: {
    bridge: [number, number];
    oberbaum: [number, number];
    potsdam: [number, number];
    alex: [number, number];
  };
  /** Couloir du raccourci (corde z = cordZ). */
  corridor: { x0: number; x1: number; z: number; half: number };
  puddles: Array<{ x: number; z: number; r: number }>;
  /** Bande des rails de tram (latéral signé du centre de la voie). */
  railLateral: number;
}

export interface BerlinDecor {
  train: THREE.Mesh;
  /** Coque translucide de la coupole du Reichstag. */
  dome: THREE.Mesh;
  resto: THREE.Mesh;
  /** Position de repos de la rame (z du centre) et course. */
  trainPath: { x: number; y: number; zMin: number; zMax: number };
  stats: { staticTriangles: number; buildings: number; trees: number; plattenbau: number };
  /** Kiez (petit centre) : emprise et dent creuse, pour les tests. */
  kiez: { zone: { x0: number; x1: number; z0: number; z1: number }; gap: [number, number] };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

function setInstance(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz = sx): void {
  _e.set(0, yaw, 0);
  _q.setFromEuler(_e);
  _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  mesh.setMatrixAt(i, _m);
}

export function buildBerlinDecor(input: BerlinDecorInput): BerlinDecor {
  const { track, groundY, waterY } = input;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const emb = spline.embankmentWidth;
  const rand = mulberry32(1989);
  const k = new PropKit();
  const ground = new GeometryBatch();
  const tY = (x: number, z: number): number => spline.terrainHeight(x, z);

  // Échantillons de la ligne centrale (tests de dégagement du décor)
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
  const C = (hex: number): THREE.Color => new THREE.Color(hex);

  // =====================================================================================
  // Sol : la Spree (eau + quais), pelouses, pistes cyclables, rails, flaques, place pavée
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
  ribbon(SPREE.pts, SPREE.half + 2.2, groundY + 0.02, BER.stoneShade); // quais de pierre
  ribbon(SPREE.pts, SPREE.half, waterY, BER.water);
  ribbon(SPREE.pts, SPREE.half * 0.45, waterY + 0.01, BER.waterDeep);
  // Tiergarten (pelouse sous la forêt), pelouse du Reichstag, Großer Stern
  flatQuad(-470, -320, -150, -30, groundY + 0.015, BER.lawn);
  flatQuad(BERLIN.reichstag[0] - 60, BERLIN.reichstag[1] - 40, BERLIN.reichstag[0] + 35, BERLIN.reichstag[1] + 40, groundY + 0.015, BER.lawn);
  flatQuad(BERLIN.dom[0] - 40, BERLIN.dom[1] + 18, BERLIN.dom[0] + 22, BERLIN.dom[1] + 45, groundY + 0.015, BER.lawn); // Lustgarten
  flatQuad(-300, 35, -180, 110, groundY + 0.012, 0xb9b3a6); // dalles de Potsdamer Platz
  flatQuad(-60, -40, 40, 40, groundY + 0.012, BER.cobble); // Pariser Platz

  /** Bande parallèle à la route (latéraux lat0..lat1) entre s0 et s1, posée au-dessus de la chaussée. */
  const band = (s0: number, s1: number, lat0: number, lat1: number, dy: number, color: number | ((s: number) => number)): void => {
    const step = 2;
    for (let s = s0; s < s1 - 1e-6; s += step) {
      const sb = Math.min(s1, s + step);
      const A = frame(s);
      const B = frame(sb);
      const col = typeof color === 'number' ? color : color(s);
      ground.quad(
        A.p.clone().addScaledVector(A.r, lat0).setY(A.p.y + dy),
        B.p.clone().addScaledVector(B.r, lat0).setY(B.p.y + dy),
        B.p.clone().addScaledVector(B.r, lat1).setY(B.p.y + dy),
        A.p.clone().addScaledVector(A.r, lat1).setY(A.p.y + dy),
        C(col),
        UP,
      );
    }
  };
  const sAt = (x: number, z: number): number => spline.project(_p.set(x, 0, z)).t * L;
  // Pistes cyclables rouge-brun (East Side Gallery, Unter den Linden), sur le bas-côté
  const bike = (s0: number, s1: number): void => {
    for (const sg of [-1, 1]) {
      band(s0, s1, sg * (R + 1.4), sg * (R + 3.2), 0.03, BER.bikeLane);
      band(s0, s1, sg * (R + 3.2), sg * (R + 3.4), 0.035, BER.white);
    }
  };
  bike(sAt(10, 200), sAt(240, 200));
  bike(sAt(200, 0), sAt(178, 0));
  bike(sAt(130, 0), sAt(10, 0));
  // Rails de tram encastrés (Potsdamer Platz, Alexanderplatz)
  const rails = (s0: number, s1: number): void => {
    for (const d of [-0.72, 0.72]) band(s0, s1, input.railLateral + d - 0.07, input.railLateral + d + 0.07, 0.04, BER.rail);
  };
  rails(input.s.potsdam[0], input.s.potsdam[1]);
  rails(input.s.alex[0], input.s.alex[1]);
  // Rails croisés sur Potsdamer Platz (voie perpendiculaire)
  {
    const mid = frame((input.s.potsdam[0] + input.s.potsdam[1]) / 2);
    for (const d of [-0.72, 0.72]) {
      const c0 = mid.p.clone().addScaledVector(mid.t, d - 0.07);
      const c1 = mid.p.clone().addScaledVector(mid.t, d + 0.07);
      const y = mid.p.y + 0.04;
      ground.quad(
        c0.clone().addScaledVector(mid.r, -W).setY(y),
        c1.clone().addScaledVector(mid.r, -W).setY(y),
        c1.clone().addScaledVector(mid.r, W).setY(y),
        c0.clone().addScaledVector(mid.r, W).setY(y),
        C(BER.rail),
        UP,
      );
    }
  }
  // Flaques (Potsdamer Platz)
  for (const pd of input.puddles) {
    const n = 10;
    const y = tY(pd.x, pd.z) + 0.045;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      ground.tri(
        new THREE.Vector3(pd.x, y, pd.z),
        new THREE.Vector3(pd.x + Math.cos(a0) * pd.r, y, pd.z + Math.sin(a0) * pd.r * 0.7),
        new THREE.Vector3(pd.x + Math.cos(a1) * pd.r, y, pd.z + Math.sin(a1) * pd.r * 0.7),
        C(0x7b93a6),
        UP,
      );
    }
  }

  // =====================================================================================
  // Monuments
  // =====================================================================================
  const gateM = placeY(BERLIN.gate[0], 0, BERLIN.gate[1], Math.PI / 2); // +z local = est (quadrige vers la ville)
  brandenburgGate(k, gateM, GATE_PIERS, GATE_DEPTH, -groundY + 0.3);
  // Reichstag : portique vers l'ouest (Platz der Republik)
  const glass = new PropKit();
  reichstag(k, placeY(BERLIN.reichstag[0], groundY, BERLIN.reichstag[1], -Math.PI / 2), glass);
  victoryColumn(k, placeY(BERLIN.stern[0], groundY, BERLIN.stern[1], 0));
  const tvY = fernsehturm(k, placeY(BERLIN.fernsehturm[0], groundY, BERLIN.fernsehturm[1], 0));
  // Alexanderplatz : dalles claires + horloge universelle
  flatQuad(212, 15.5, 274, 58, groundY + 0.012, 0xc2beb4);
  weltzeituhr(k, placeY(BERLIN.alexClock[0], groundY, BERLIN.alexClock[1], 0.4));
  berlinerDom(k, placeY(BERLIN.dom[0], groundY, BERLIN.dom[1], 0));
  potsdamerTowers(k, placeY(BERLIN.potsdam[0], groundY, BERLIN.potsdam[1], 0.15));
  {
    const f = frame(input.s.potsdam[0] + 18);
    const q = f.p.clone().addScaledVector(f.r, W + 4);
    trafficTower(k, placeY(q.x, groundY, q.z, 0));
  }

  // --- Ponts : tablier sous la chaussée au-dessus de la Spree
  const deckUnder = (s0: number, s1: number, color: number, side: number, statues: boolean): void => {
    const A = frame(s0);
    const B = frame(s1);
    const mid = A.p.clone().add(B.p).multiplyScalar(0.5);
    const len = A.p.distanceTo(B.p);
    const yaw = Math.atan2(B.p.x - A.p.x, B.p.z - A.p.z);
    const m = placeY(mid.x, 0, mid.z, yaw);
    const half = W + 2.6;
    k.box(0, waterY - 0.2, 0, 2 * half, -0.05 - (waterY - 0.2), len, color, 0, m);
    k.box(-half + 0.4, -0.05, 0, 0.8, 1.15, len, side, 0, m); // garde-corps
    k.box(half - 0.4, -0.05, 0, 0.8, 1.15, len, side, 0, m);
    for (const z of [-len / 4, len / 4]) k.box(0, groundY - 0.5, z, 2 * half - 4, waterY - groundY + 0.4, 2.5, side, 0, m); // piles
    if (statues) {
      for (const x of [-half + 0.5, half - 0.5]) {
        for (let i = 0; i < 4; i++) {
          const z = -len / 2 + 3 + (i * (len - 6)) / 3;
          k.box(x, 1.1, z, 1.2, 1.8, 1.2, 0xc9c1b0, 0, m);
          k.cone(x, 2.9, z, 0.5, 1.9, 0xeeeae2, m);
          k.dome(x, 4.7, z, 0.28, 0.4, 0xeeeae2, m);
          k.prim('box', x, 4.4, z + 0.5, 0.15, 1.3, 0.7, 0xeeeae2, 0, m, 0.4); // aile / bras levé
        }
      }
    }
  };
  deckUnder(input.s.bridge[0], input.s.bridge[1], BER.stone, BER.stoneShade, true);

  // --- Oberbaumbrücke : viaduc U-Bahn au-dessus de la route (cap nord), arches gothiques en brique
  const ob = BERLIN.oberbaum;
  const deckY = 7.6;
  const deckTop = 8.8;
  const ox = ob.x;
  const latV = W + 1.7; // piles hors des murs
  {
    const z0 = ob.zNorth;
    const z1 = ob.zSouth;
    const len = z1 - z0;
    const m = placeY(ox, 0, (z0 + z1) / 2, 0); // repère : x = est, z = sud
    const spanStep = len / 11;
    const riverZ = 100;
    for (let i = 0; i <= 11; i++) {
      const z = -len / 2 + i * spanStep;
      for (const sx of [-1, 1]) {
        k.box(sx * latV, groundY - 0.4, z, 1.8, deckY - groundY + 0.4, 2.2, BER.brick, 0, m);
        k.box(sx * latV, deckY - 1.6, z, 2.2, 0.5, 2.6, BER.brickDark, 0, m);
      }
    }
    // remplissage des arches : écoinçons au-dessus d'ogives (arcs brisés à 4 segments par côté)
    const archTop = deckY - 1.6;
    const archSpring = 1.4;
    const apex = archTop - 0.45;
    const brick = C(BER.brick);
    const trim = C(0xe4d8c4);
    for (let i = 0; i < 11; i++) {
      const za = (z0 + z1) / 2 - len / 2 + i * spanStep + 1.1;
      const zb = za + spanStep - 2.2;
      const span = zb - za;
      const zm = (za + zb) / 2;
      // demi-arc gauche (centre au pied opposé), écrasé verticalement pour tenir sous le tablier
      const arcPt = (u: number, left: boolean): [number, number] => {
        const th = (u * Math.PI) / 3;
        const dz = span * (1 - Math.cos(th));
        const y = archSpring + ((apex - archSpring) * Math.sin(th)) / Math.sin(Math.PI / 3);
        return [left ? za + dz : zb - dz, y];
      };
      for (const sx of [-1, 1]) {
        for (const face of [-0.9, 0.9]) {
          const x = ox + sx * latV + face;
          const n = new THREE.Vector3(face > 0 ? 1 : -1, 0, 0);
          for (const left of [true, false]) {
            const cz = left ? za : zb;
            for (let j = 0; j < 4; j++) {
              const [z1a, y1a] = arcPt(j / 4, left);
              const [z2a, y2a] = arcPt((j + 1) / 4, left);
              k.batch.tri(new THREE.Vector3(x, archTop, cz), new THREE.Vector3(x, y1a, z1a), new THREE.Vector3(x, y2a, z2a), brick, n);
            }
            k.batch.tri(new THREE.Vector3(x, archTop, cz), new THREE.Vector3(x, apex, zm), new THREE.Vector3(x, archTop, zm), brick, n);
          }
          // bandeau de pierre claire sous le tablier
          const xo = x + (face > 0 ? 0.02 : -0.02);
          k.batch.quad(new THREE.Vector3(xo, archTop - 0.25, za - 1.1), new THREE.Vector3(xo, archTop - 0.25, zb + 1.1), new THREE.Vector3(xo, archTop + 0.15, zb + 1.1), new THREE.Vector3(xo, archTop + 0.15, za - 1.1), trim, n);
        }
      }
    }
    // bandeaux longitudinaux et tablier (section centrale en acier au-dessus de la Spree)
    for (const sx of [-1, 1]) k.box(sx * latV, archTop, 0, 2.0, deckY - archTop, len + 2.2, BER.brick, 0, m);
    const steel0 = riverZ - 14 - (z0 + z1) / 2;
    const steel1 = riverZ + 14 - (z0 + z1) / 2;
    k.box(0, deckY, (-len / 2 + steel0) / 2, 2 * latV + 2, deckTop - deckY, steel0 + len / 2, BER.brickDark, 0, m);
    k.box(0, deckY, (steel1 + len / 2) / 2, 2 * latV + 2, deckTop - deckY, len / 2 - steel1, BER.brickDark, 0, m);
    k.box(0, deckY + 0.2, (steel0 + steel1) / 2, 2 * latV + 2, deckTop - deckY - 0.2, steel1 - steel0, 0x5d6a73, 0, m);
    for (let z = steel0; z <= steel1; z += 4) {
      for (const sx of [-1, 1]) k.box(sx * (latV - 0.2), deckY - 1.2, z, 0.3, 1.4, 0.3, 0x5d6a73, 0, m);
    }
    // parapets crénelés, rails
    for (const sx of [-1, 1]) {
      k.box(sx * (latV + 0.6), deckTop, 0, 0.8, 1.1, len + 2, BER.brick, 0, m);
      for (let z = -len / 2; z <= len / 2; z += 3) k.box(sx * (latV + 0.6), deckTop + 1.1, z, 0.9, 0.5, 1.2, BER.brickDark, 0, m);
    }
    for (const lx of [-3.7, -2.3, 2.3, 3.7]) k.box(lx, deckTop, 0, 0.18, 0.2, len + 2, BER.rail, 0, m);
    // deux tours gothiques sur la Spree (bandes claires, toit pointu)
    for (const sx of [-1, 1]) {
      const z = riverZ - (z0 + z1) / 2;
      const x = sx * (latV + 3.4);
      k.box(x, groundY - 0.4, z, 5.6, 26, 5.6, BER.brick, 0, m);
      for (const y of [6, 12, 18]) k.box(x, y, z, 5.8, 0.6, 5.8, 0xe4d8c4, 0, m);
      k.box(x, 25.2, z, 6.6, 1.4, 6.6, BER.brickDark, 0, m);
      for (const [dx, dz] of [
        [-2.8, -2.8],
        [2.8, -2.8],
        [-2.8, 2.8],
        [2.8, 2.8],
      ]) {
        k.cone(x + dx, 26.6, z + dz, 0.6, 2.4, BER.verdigris, m);
      }
      k.cone(x, 26.6, z, 3.4, 8.5, BER.verdigris, m, true, Math.PI / 4);
      for (const y of [9, 15, 21]) k.box(x, y, z + 2.85, 1, 2, 0.1, BER.window, 0, m);
    }
  }
  deckUnder(input.s.oberbaum[0], input.s.oberbaum[1], BER.brickDark, BER.brick, false);

  // --- East Side Gallery : mur de 3,6 m le long du tronçon est (côté nord). Fresques génériques de 5 à
  // 11 m (fond + grands motifs : soleil, vagues, montagnes, arc-en-ciel, bandes, pois, cœurs), joints des
  // éléments de béton tous les 1,2 m, chaperon arrondi. Aucune œuvre réelle reproduite.
  {
    const e = BERLIN.esg;
    const zf = e.z - (W + 0.75); // face peinte (vers la route)
    const thick = 0.35;
    const top = 3.6;
    const yb = groundY - 0.2;
    const bgs = [0xf7f3e8, 0xfdf0c4, 0xcfe8f3, 0xf9d5d3, 0x2a9d8f, 0x264653, 0xe9c46a, 0x1d3557, 0xf4a261, 0xdcefd6];
    const ink = [0xe63946, 0xf4a261, 0x2a9d8f, 0x264653, 0xe9c46a, 0x8ab17d, 0x6a4c93, 0xff8fab, 0x4cc9f0, 0x1d3557, 0xffd166, 0x111111];
    const nF = new THREE.Vector3(0, 0, 1);
    const pick = (list: readonly number[]): THREE.Color => C(list[Math.floor(rand() * list.length)]);
    const v = (x: number, y: number, dz = 0.01): THREE.Vector3 => new THREE.Vector3(x, y, zf + dz);
    const rect = (xa: number, xb: number, ya: number, yc: number, c: THREE.Color, dz = 0.02): void => k.batch.quad(v(xa, ya, dz), v(xb, ya, dz), v(xb, yc, dz), v(xa, yc, dz), c, nF);
    const disc = (x: number, y: number, rx: number, ry: number, c: THREE.Color, n = 10, a0 = 0, a1 = Math.PI * 2, dz = 0.03): void => {
      for (let i = 0; i < n; i++) {
        const u0 = a0 + ((a1 - a0) * i) / n;
        const u1 = a0 + ((a1 - a0) * (i + 1)) / n;
        k.batch.tri(v(x, y, dz), v(x + Math.cos(u0) * rx, y + Math.sin(u0) * ry, dz), v(x + Math.cos(u1) * rx, y + Math.sin(u1) * ry, dz), c, nF);
      }
    };
    let x: number = e.x0;
    while (x < e.x1 - 1e-6) {
      const len = Math.min(e.x1 - x, 5 + rand() * 6);
      const xa = x;
      const xb = x + len;
      const xm = (xa + xb) / 2;
      rect(xa, xb, yb, top, pick(bgs), 0.01);
      const motif = Math.floor(rand() * 7);
      const c1 = pick(ink);
      const c2 = pick(ink);
      if (motif === 0) {
        // soleil levant + rayons
        disc(xm, 0.4, Math.min(2.2, len * 0.3), 2.2, c1, 8, 0, Math.PI);
        for (let i = 0; i < 5; i++) {
          const u = (0.1 + i * 0.2) * Math.PI;
          k.batch.tri(v(xm + Math.cos(u) * 2.6, 0.4 + Math.sin(u) * 2.6, 0.03), v(xm + Math.cos(u - 0.07) * 4.2, 0.4 + Math.sin(u - 0.07) * 3.1, 0.03), v(xm + Math.cos(u + 0.07) * 4.2, 0.4 + Math.sin(u + 0.07) * 3.1, 0.03), c2, nF);
        }
      } else if (motif === 1) {
        // vagues (dents de scie)
        rect(xa, xb, 0.2, 1.1, c1);
        for (let xx = xa; xx < xb - 0.5; xx += 1.2) k.batch.tri(v(xx, 1.1, 0.03), v(xx + 1.2, 1.1, 0.03), v(xx + 0.6, 2.0, 0.03), c1, nF);
        rect(xa, xb, 2.6, 2.9, c2);
      } else if (motif === 2) {
        // montagnes
        k.batch.tri(v(xa, 0.2, 0.03), v(xm + 0.5, 3.2, 0.03), v(xb - 1, 0.2, 0.03), c1, nF);
        k.batch.tri(v(xm - 1, 0.2, 0.04), v(xb - 1.2, 2.3, 0.04), v(xb, 0.2, 0.04), c2, nF);
        disc(xa + 1.2, 2.8, 0.45, 0.45, C(0xffd166), 8);
      } else if (motif === 3) {
        // arc-en-ciel
        const cols = [0xe63946, 0xf4a261, 0xffd166, 0x2a9d8f, 0x1d3557];
        cols.forEach((c, i) => disc(xm, 0.2, Math.min(len * 0.45, 3.6) - i * 0.45, 3.0 - i * 0.45, C(c), 9, 0, Math.PI, 0.03 + i * 0.005));
      } else if (motif === 4) {
        // grandes bandes obliques
        for (let xx = xa; xx < xb - 0.8; xx += 2.2) k.batch.quad(v(xx, 0.2, 0.03), v(xx + 0.9, 0.2, 0.03), v(Math.min(xb, xx + 2.4), 3.2, 0.03), v(Math.min(xb, xx + 1.5), 3.2, 0.03), c1, nF);
      } else if (motif === 5) {
        // pois
        for (let i = 0; i < Math.floor(len / 1.6); i++) disc(xa + 0.9 + i * 1.6, 1.2 + (i % 2) * 1.2, 0.55, 0.55, i % 2 ? c1 : c2, 8);
      } else {
        // cœurs
        for (let i = 0; i < Math.floor(len / 2.6); i++) {
          const hx = xa + 1.4 + i * 2.6;
          disc(hx - 0.42, 2.0, 0.5, 0.5, c1, 8);
          disc(hx + 0.42, 2.0, 0.5, 0.5, c1, 8);
          k.batch.tri(v(hx - 0.92, 1.9, 0.03), v(hx + 0.92, 1.9, 0.03), v(hx, 0.7, 0.03), c1, nF);
        }
      }
      x = xb;
    }
    for (let xx = e.x0 + 1.2; xx < e.x1; xx += 1.2) rect(xx - 0.03, xx + 0.03, yb, top, C(0x8f8b84), 0.05); // joints
    // dos, chaperon arrondi
    const mid = (e.x0 + e.x1) / 2;
    const len = e.x1 - e.x0;
    k.box(mid, yb, zf - thick / 2 - 0.02, len, top - yb, thick - 0.04, BER.concrete, 0);
    k.prim('cyl8', mid, top, zf - thick / 2, 0.22, len, 0.22, BER.concrete, 0, undefined, 0, Math.PI / 2);
  }

  // --- Checkpoint Charlie symbolique (au bord du couloir-raccourci)
  const cor = input.corridor;
  {
    const plat0 = cor.x0 + 10;
    const plat1 = cor.x1 - 10;
    // plate-forme pavée du passage (le sol du couloir est au niveau de la route)
    k.box((plat0 + plat1) / 2, groundY, cor.z - 3, plat1 - plat0, -0.06 - groundY, 2 * cor.half + 8, BER.cobbleDark, 0);
    // barrières de chantier (jersey) rouge/blanc le long du couloir, hors du corridor principal
    for (let x = cor.x0; x < cor.x1; x += 2) {
      for (const sg of [-1, 1]) {
        const z = cor.z + sg * (cor.half + 0.3);
        if (Math.abs(spline.lateralOf(x + 1, z)) < W + 1.2) continue;
        k.box(x + 1, -0.06, z, 1.9, 0.8, 0.5, Math.floor(x / 2) % 2 === 0 ? BER.red : BER.white, 0);
      }
    }
    const hx = BERLIN.checkpointHut[0];
    const hz = cor.z - cor.half - 3.2;
    checkpointHut(k, placeY(hx, -0.06, hz, 0));
    // barrière rayée relevée à l'entrée du passage
    const bx = cor.x0 + 34;
    const bz = cor.z + cor.half + 0.9;
    k.box(bx, -0.06, bz, 0.5, 1.1, 0.5, BER.white, 0);
    const a = 1.25; // ≈ 72° : relevée
    for (let i = 0; i < 6; i++) {
      const d0 = 0.2 + i * 0.7;
      const d1 = d0 + 0.7;
      const p0 = new THREE.Vector3(bx, 1.0 + Math.sin(a) * d0, bz - Math.cos(a) * d0);
      const p1 = new THREE.Vector3(bx, 1.0 + Math.sin(a) * d1, bz - Math.cos(a) * d1);
      k.beam(p0, p1, 0.18, i % 2 === 0 ? BER.red : BER.white);
    }
    // panneau générique (sans texte) sur deux poteaux
    const px = hx + 14;
    const pz = cor.z - cor.half - 1.6;
    for (const dx of [-1.6, 1.6]) k.cyl(px + dx, -0.06, pz, 0.08, 3.4, 0x8d949b);
    k.box(px, 2.0, pz, 4.2, 1.5, 0.12, BER.white, 0);
    k.box(px, 2.15, pz + 0.07, 3.8, 0.3, 0.02, BER.red, 0);
    k.box(px, 2.65, pz + 0.07, 3.8, 0.12, 0.02, BER.black, 0);
    k.box(px, 2.0 - 0.75 + 0.15, pz + 0.07, 3.8, 0.12, 0.02, BER.black, 0);
  }

  // =====================================================================================
  // Détails locaux : kiosque à currywurst, Späti, ours générique
  // =====================================================================================
  /** Point sur le sol plat, à `lat` du centre (côté signé), à l'abscisse s ; orienté vers la route. */
  const roadside = (s: number, lat: number): { x: number; y: number; z: number; yaw: number } => {
    const f = frame(s);
    const q = f.p.clone().addScaledVector(f.r, lat);
    const toRoad = f.r.clone().multiplyScalar(-Math.sign(lat));
    return { x: q.x, y: tY(q.x, q.z), z: q.z, yaw: Math.atan2(toRoad.x, toRoad.z) };
  };
  const kiosk = (s: number, lat: number): void => {
    const o = roadside(s, lat);
    const m = placeY(o.x, o.y, o.z, o.yaw);
    k.box(0, -0.3, 0, 3.4, 2.9, 2.4, 0xf4f1e6, 0, m);
    k.box(0, 0, 1.25, 3.0, 1.0, 0.3, 0xc8102e, 0, m); // comptoir
    k.box(0, 2.6, 0, 3.8, 0.2, 2.8, 0x3b3b3b, 0, m);
    for (let i = 0; i < 6; i++) k.prim('box', -1.6 + i * 0.64, 2.3, 1.75, 0.64, 0.08, 1.2, i % 2 === 0 ? BER.red : BER.white, 0, m, 0.35);
    k.box(0, 2.8, 0, 2.6, 0.8, 0.12, BER.yellow, 0, m); // enseigne générique
    k.prim('cyl8', 0, 3.2, 0.1, 0.16, 1.5, 0.16, 0xa4542e, 0, m, 0, Math.PI / 2 - 0.15); // la saucisse
    k.box(-0.15, 3.15, 0.1, 0.5, 0.06, 0.06, 0xe8c840, 0, m); // pique-frite
    for (const x of [-2.6, 2.8]) {
      k.cyl(x, 0, 2.2, 0.08, 1.05, 0x6a6f75, m);
      k.cyl(x, 1.05, 2.2, 0.42, 0.06, 0xe6e2d8, m);
    }
  };
  const spati = (s: number, lat: number): void => {
    const o = roadside(s, lat);
    const m = placeY(o.x, o.y, o.z, o.yaw);
    k.box(0, -0.3, -1.5, 6, 3.6, 3.4, 0x4a6b8a, 0, m);
    k.box(0, 0.2, 0.25, 4.4, 1.9, 0.1, 0x9fd0e0, 0, m); // vitrine
    k.box(0, 2.6, 0.3, 5.6, 0.5, 0.2, 0xffd23f, 0, m); // bandeau générique
    for (let i = 0; i < 4; i++) {
      // caisses de bouteilles
      const x = -2.4 + (i % 2) * 0.7;
      const y = Math.floor(i / 2) * 0.32;
      k.box(x, y, 1.1, 0.6, 0.32, 0.45, i % 3 === 0 ? 0x2f7d4a : 0xd9822b, 0, m);
    }
    k.box(1.5, 0, 1.3, 1.8, 0.45, 0.45, 0x7a5a3a, 0, m); // banc de bois
    for (const x of [0.8, 2.3]) k.cyl(x, 0, 2.2, 0.22, 0.42, 0xe8e8e8, m, 6);
  };
  const bear = (x: number, z: number, yaw: number): void => {
    const m = placeY(x, tY(x, z), z, yaw);
    k.box(0, 0, 0, 1.6, 0.6, 1.6, 0xdddddd, 0, m);
    k.cyl(0, 0.6, 0, 0.75, 1.7, 0x2b7bd6, m);
    k.dome(0, 2.3, 0, 0.75, 0.5, 0x2b7bd6, m);
    k.dome(0, 2.75, 0, 0.55, 0.55, 0xffd23f, m);
    k.prim('dome', 0, 2.75, 0, 0.55, 0.45, 0.55, 0xffd23f, 0, m, Math.PI);
    for (const sx of [-1, 1]) {
      k.cyl(sx * 0.42, 3.15, 0, 0.18, 0.12, 0xffd23f, m, 6);
      k.prim('box', sx * 0.95, 2.6, 0, 0.3, 1.1, 0.3, 0x2b7bd6, 0, m, 0, sx * -0.6); // bras levés
      k.box(sx * 0.35, 0.6, 0.45, 0.35, 0.3, 0.6, 0xe63946, 0, m);
    }
    k.box(0, 2.6, 0.5, 0.25, 0.2, 0.18, 0x222222, 0, m);
  };
  kiosk(sAt(120, 0), -(W + 6));
  kiosk(sAt(-326, 0), W + 6.5);
  spati(sAt(-60, 0), -(W + 6.5));
  bear(BERLIN.potsdam[0] + 30, BERLIN.potsdam[1] - 30, 1.2);
  bear(40, -30, -0.6);

  // =====================================================================================
  // Kiez (petit centre) face à l'East Side Gallery : trottoir, front bâti, cour, commerces
  // =====================================================================================
  const kiez = buildKiez(k, ground, W, groundY, rand);
  const inKiez = (x: number, z: number, r = 0): boolean =>
    x > kiez.zone.x0 - r && x < kiez.zone.x1 + r && z > kiez.zone.z0 - r && z < kiez.zone.z1 + r;

  // =====================================================================================
  // InstancedMesh : immeubles, arbres (tilleuls + Tiergarten), vélos, feux piétons, bancs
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

  // --- exclusions communes
  type Circle = [number, number, number];
  const keepOut: Circle[] = [
    [BERLIN.reichstag[0], BERLIN.reichstag[1], 44],
    [BERLIN.stern[0], BERLIN.stern[1], 26],
    [BERLIN.fernsehturm[0], BERLIN.fernsehturm[1], 22],
    [BERLIN.dom[0], BERLIN.dom[1], 34],
    [BERLIN.potsdam[0], BERLIN.potsdam[1], 42],
    [BERLIN.gate[0], BERLIN.gate[1], 30],
  ];
  const inTiergarten = (x: number, z: number): boolean => x > -470 && x < -150 && z > -320 && z < -30;
  const corridorDist = (x: number, z: number): number => {
    const xc = Math.max(cor.x0, Math.min(cor.x1, x));
    return Math.hypot(x - xc, z - cor.z);
  };
  const freeAt = (x: number, z: number, r: number): boolean => {
    for (const [ex, ez, er] of keepOut) if (Math.hypot(x - ex, z - ez) < er + r) return false;
    if (distToPolyline(SPREE.pts, x, z) < SPREE.half + 3 + r) return false;
    if (corridorDist(x, z) < cor.half + 7 + r) return false;
    // Platz der Republik : pelouse dégagée devant le Reichstag (visible depuis le virage)
    if (x > -140 - r && x < -14 + r && z > -128 - r && z < -36 + r) return false;
    if (Math.abs(x - ox) < latV + 8 + r && z > ob.zNorth - 5 && z < ob.zSouth + 5) return false;
    // derrière l'East Side Gallery : bande de berge libre
    if (z > BERLIN.esg.z - W - 14 - r && z < BERLIN.esg.z && x > BERLIN.esg.x0 - 5 && x < BERLIN.esg.x1 + 5) return false;
    return true;
  };

  // --- Immeubles : Altbau (Gründerzeit, 2 variantes) partout, Plattenbau à l'est (Alexanderplatz,
  // Friedrichshain). Façade (+z local) tournée vers la route ; corniches alignées (Traufhöhe berlinoise).
  const altA: Placed[] = [...kiez.altbauA];
  const altB: Placed[] = [...kiez.altbauB];
  const platte: Placed[] = [];
  const placed: Array<{ x: number; z: number; r: number }> = [];
  const tintA = (): number => ALTBAU_TINTS[Math.floor(rand() * ALTBAU_TINTS.length)];
  for (const row of [0, 24]) {
    for (let s = 0; s < L; s += 23) {
      for (const sg of [-1, 1]) {
        const f = frame(s + rand() * 4);
        const east = f.p.x > 165 || (f.p.x > 60 && f.p.z > 120 && row > 0);
        const isPlatte = east && rand() < 0.7;
        const w = isPlatte ? 30 + rand() * 14 : 17 + rand() * 6;
        const d = isPlatte ? PLATTE.d : ALTBAU.d;
        const lat = sg * (W + emb + 3 + d / 2 + row);
        const c = f.p.clone().addScaledVector(f.r, lat);
        const r = Math.hypot(w, d) / 2;
        if (inTiergarten(c.x, c.z)) continue;
        if (!freeAt(c.x, c.z, r)) continue;
        if (inKiez(c.x, c.z, r)) continue;
        // coins dégagés de toute portion de piste
        let ok = trackDist(c.x, c.z) > W + emb + 2;
        for (const [a, b] of [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ]) {
          if (!ok) break;
          const q = c.clone().addScaledVector(f.t, (a * w) / 2).addScaledVector(f.r, (b * d) / 2);
          if (trackDist(q.x, q.z) < W + emb + 1) ok = false;
        }
        if (!ok) continue;
        if (placed.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < (o.r + r) * 0.8)) continue;
        placed.push({ x: c.x, z: c.z, r });
        const toRoad = f.r.clone().multiplyScalar(-sg);
        const yaw = Math.atan2(toRoad.x, toRoad.z);
        if (isPlatte) {
          platte.push({ x: c.x, z: c.z, yaw, sx: w / PLATTE.w, sy: 0.78 + rand() * 0.25, tint: PLATTE_TINTS[Math.floor(rand() * PLATTE_TINTS.length)] });
        } else {
          (rand() < 0.5 ? altA : altB).push({ x: c.x, z: c.z, yaw, sx: w / ALTBAU.w, sy: row === 0 ? 0.94 + rand() * 0.1 : 1 + rand() * 0.12, tint: tintA() });
        }
      }
    }
  }
  const instBuildings = (geo: THREE.BufferGeometry, list: Placed[], name: string): void => {
    const m = inst(geo, list.length, name, false);
    const col = new THREE.Color();
    list.forEach((b, i) => {
      _e.set(0, b.yaw, 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(b.x, groundY - 0.3, b.z), _q, _s.set(b.sx, b.sy, 1));
      m.setMatrixAt(i, _m);
      m.setColorAt(i, col.setHex(b.tint));
    });
    finish(m);
  };
  instBuildings(altbauA(), altA, 'berlinAltbauA');
  instBuildings(altbauB(), altB, 'berlinAltbauB');
  instBuildings(plattenbau(), platte, 'berlinPlattenbau');
  const buildingCount = altA.length + altB.length + platte.length;

  // --- Arbres : tilleuls d'Unter den Linden (doubles rangées) + forêt du Tiergarten + quelques alignements
  const treeGeo = berlinTree();
  const trees: Array<{ x: number; z: number; s: number; tint: number }> = [];
  const treeFree = (x: number, z: number): boolean => trackDist(x, z) > W + 2.2 && distToPolyline(SPREE.pts, x, z) > SPREE.half + 2.5;
  {
    // Unter den Linden : x ∈ [12, 196], hors du pont
    const sL0 = sAt(196, 0);
    const sL1 = sAt(12, 0);
    for (let s = sL0; s < sL1; s += 9) {
      const f = frame(s);
      if (f.p.x > 132 && f.p.x < 178) continue;
      for (const lat of [-(W + 2.6), -(W + 8), W + 2.6, W + 8]) {
        const q = f.p.clone().addScaledVector(f.r, lat);
        trees.push({ x: q.x, z: q.z, s: 0.95 + rand() * 0.15, tint: 0.95 });
      }
    }
    // Tiergarten : forêt dense
    let guard = 0;
    while (trees.length < 270 && guard++ < 4000) {
      const x = -460 + rand() * 300;
      const z = -310 + rand() * 270;
      if (!treeFree(x, z)) continue;
      if (Math.hypot(x - BERLIN.stern[0], z - BERLIN.stern[1]) < 12) continue;
      if (Math.hypot(x - BERLIN.reichstag[0], z - BERLIN.reichstag[1]) < 40) continue;
      if (trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 30)) continue;
      trees.push({ x, z, s: 1.1 + rand() * 0.7, tint: 0.8 + rand() * 0.25 });
    }
    // alignements le long de l'East Side Gallery (côté sud) et de Potsdamer
    for (const t of kiez.trees) trees.push({ x: t.x, z: t.z, s: t.s, tint: 0.92 + rand() * 0.1 });
  }
  {
    const m = inst(treeGeo, trees.length, 'berlinTrees', true);
    const col = new THREE.Color();
    trees.forEach((t, i) => {
      setInstance(m, i, t.x, tY(t.x, t.z) - 0.1, t.z, rand() * Math.PI * 2, t.s, t.s * (0.9 + rand() * 0.25));
      m.setColorAt(i, col.setRGB(t.tint, t.tint * (0.98 + rand() * 0.06), t.tint * 0.95));
    });
    finish(m);
  }

  // --- Vélos (cadre teinté par instance, roues noires)
  const bikeGeo = berlinBike();
  const bikes: Array<{ x: number; y: number; z: number; yaw: number; c: number }> = [];
  {
    const racks: Array<[number, number, number]> = [
      [sAt(80, 0), -(W + 4.5), 8],
      [sAt(-40, 0), W + 4.5, 6],
      [sAt(290, 120), -(W + 4.5), 5],
      [sAt(-300, 90), W + 4.5, 6],
      [sAt(-200, -170), W + 4.5, 5],
    ];
    const cols = [0x1b1b1b, 0x2b5d9a, 0xc8102e, 0x2f7d4a, 0xe8e8e8, 0xf2c200];
    for (const [s, lat, n] of racks) {
      for (let i = 0; i < n; i++) {
        const f = frame(s + i * 0.9);
        const q = f.p.clone().addScaledVector(f.r, lat);
        if (corridorDist(q.x, q.z) < cor.half + 2) continue;
        bikes.push({ x: q.x, y: tY(q.x, q.z), z: q.z, yaw: Math.atan2(f.r.x, f.r.z) + (rand() - 0.5) * 0.2, c: cols[Math.floor(rand() * cols.length)] });
      }
    }
    for (const b of kiez.bikes) bikes.push({ x: b.x, y: -0.04, z: b.z, yaw: b.yaw, c: cols[Math.floor(rand() * cols.length)] });
  }
  {
    const m = inst(bikeGeo, bikes.length, 'berlinBikes', false);
    const col = new THREE.Color();
    bikes.forEach((b, i) => {
      setInstance(m, i, b.x, b.y, b.z, b.yaw, 1, 1);
      m.setColorAt(i, col.setHex(b.c));
    });
    finish(m);
  }

  // --- Feux piétons stylisés : bonhomme à chapeau (rouge, bras écartés) / (vert, qui marche). Sans texte.
  const ampelGeo = (() => {
    const b = new PropKit();
    b.cyl(0, 0, 0, 0.07, 3.2, 0x4a4f55, undefined, 6);
    b.box(0, 2.1, 0.1, 0.42, 1.1, 0.3, 0x2b2d31);
    for (const [y, c, walk] of [
      [2.95, BER.red, false],
      [2.4, 0x31d15a, true],
    ] as const) {
      b.box(0, y - 0.25, 0.26, 0.34, 0.48, 0.02, 0x111214);
      b.box(0, y - 0.15, 0.28, 0.08, 0.18, 0.02, c); // corps
      b.box(0, y + 0.02, 0.28, 0.07, 0.07, 0.02, c); // tête
      b.box(0, y + 0.07, 0.28, 0.17, 0.025, 0.02, c); // bord du chapeau
      b.box(0, y + 0.09, 0.28, 0.08, 0.06, 0.02, c); // calotte
      if (walk) {
        b.prim('box', -0.04, y - 0.3, 0.28, 0.035, 0.14, 0.02, c, 0, undefined, 0, 0.4);
        b.prim('box', 0.04, y - 0.3, 0.28, 0.035, 0.14, 0.02, c, 0, undefined, 0, -0.4);
      } else {
        b.box(0, y - 0.1, 0.28, 0.24, 0.03, 0.02, c); // bras écartés
        b.box(0, y - 0.33, 0.28, 0.1, 0.1, 0.02, c);
      }
    }
    return b.build();
  })();
  const ampels: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  {
    const spots: Array<[number, number]> = [
      [sAt(30, 0), W + 1.6],
      [sAt(30, 0), -(W + 1.6)],
      [sAt(-75, 0), W + 1.6],
      [sAt(-75, 0), -(W + 1.6)],
      [input.s.potsdam[0] + 6, W + 1.6],
      [input.s.potsdam[0] + 6, -(W + 1.6)],
      [input.s.potsdam[1] - 6, W + 1.6],
      [sAt(-230, 201), -(W + 1.6)],
      [sAt(20, 200), W + 1.6],
      [sAt(200, 200), W + 1.6],
      [input.s.alex[0] + 8, W + 1.6],
      [input.s.alex[1] - 8, -(W + 1.6)],
      [sAt(200, 0), -(W + 1.6)],
      [sAt(110, 0), W + 1.6],
    ];
    for (const [s, lat] of spots) {
      const o = roadside(s, lat);
      ampels.push({ x: o.x, y: o.y, z: o.z, yaw: o.yaw });
    }
  }
  {
    const m = inst(ampelGeo, ampels.length, 'berlinAmpel', false);
    ampels.forEach((a, i) => setInstance(m, i, a.x, a.y, a.z, a.yaw, 1, 1));
    finish(m);
  }

  // --- Bancs
  const benchGeo = (() => {
    const b = new PropKit();
    for (const x of [-0.75, 0.75]) b.box(x, 0, 0, 0.08, 0.45, 0.5, 0x3a3d42);
    for (let i = 0; i < 3; i++) b.box(0, 0.42, -0.18 + i * 0.16, 1.8, 0.05, 0.12, 0x8a5a36);
    for (let i = 0; i < 2; i++) b.prim('box', 0, 0.62 + i * 0.16, -0.3, 1.8, 0.1, 0.04, 0x8a5a36, 0, undefined, -0.15);
    return b.build();
  })();
  const benches: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  for (let s = sAt(190, 0); s < sAt(15, 0); s += 26) {
    for (const lat of [-(W + 5.3), W + 5.3]) {
      const o = roadside(s, lat);
      if (o.x > 128 && o.x < 182) continue;
      benches.push({ x: o.x, y: o.y, z: o.z, yaw: o.yaw });
    }
  }
  for (let s = sAt(-200, -170); s < sAt(-290, -170); s += 30) {
    const o = roadside(s, W + 3.5);
    benches.push({ x: o.x, y: o.y, z: o.z, yaw: o.yaw });
  }
  {
    const m = inst(benchGeo, benches.length, 'berlinBenches', false);
    benches.forEach((b, i) => setInstance(m, i, b.x, b.y, b.z, b.yaw, 1, 1));
    finish(m);
  }

  // --- Lanternes à gaz berlinoises : Kiez + Unter den Linden (côté trottoir) + Pariser Platz
  const lamps: Array<{ x: number; y: number; z: number; yaw: number }> = kiez.lamps.map((l) => ({ ...l, y: -0.04 }));
  for (let s = sAt(196, 0); s < sAt(12, 0); s += 26) {
    for (const lat of [-(W + 3.6), W + 3.6]) {
      const o = roadside(s, lat);
      if (o.x > 128 && o.x < 182) continue;
      if (Math.abs(o.x - BERLIN.gate[0]) < 12) continue;
      lamps.push({ x: o.x, y: o.y, z: o.z, yaw: o.yaw });
    }
  }
  {
    const m = inst(gasLamp(), lamps.length, 'berlinLamps', false);
    lamps.forEach((l, i) => setInstance(m, i, l.x, l.y, l.z, l.yaw, 1, 1));
    finish(m);
  }

  // =====================================================================================
  // Assemblage : décor statique, sol, coque de verre, rame U-Bahn, restaurant tournant
  // =====================================================================================
  const staticTriangles = k.triangles;
  const staticMesh = new THREE.Mesh(k.build(), mat);
  staticMesh.name = 'berlinStatic';
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  track.decor.add(staticMesh);

  const groundMesh = new THREE.Mesh(
    ground.build(),
    berlinMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
  );
  groundMesh.name = 'berlinGround';
  groundMesh.receiveShadow = true;
  track.decor.add(groundMesh);

  // Coque de verre du Reichstag : translucide, sans écriture de profondeur (nervures et cône visibles)
  const dome = new THREE.Mesh(
    glass.build(),
    berlinMaterial({ transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide, emissive: 0x9fc4cf, emissiveIntensity: 0.25 }),
  );
  dome.name = 'berlinReichstagGlass';
  dome.renderOrder = 2;
  track.decor.add(dome);

  // Rame U-Bahn jaune (2 voitures), sur la voie est du viaduc, cap nord-sud
  const trainKit = new PropKit();
  for (const z of [-8.3, 8.3]) {
    trainKit.box(0, 0.4, z, 2.6, 2.7, 16, BER.yellow);
    trainKit.box(0, 1.55, z, 2.64, 0.9, 14.6, 0x30363d); // bandeau de fenêtres
    trainKit.box(0, 3.1, z, 2.3, 0.15, 15.4, 0xd8d8d8);
    for (const dz of [-5.5, 5.5]) trainKit.box(0, 0, z + dz, 2.0, 0.5, 2.4, 0x2b2b2b); // bogies
  }
  for (const z of [-16.35, 16.35]) trainKit.box(0, 1.6, z, 2.0, 0.6, 0.05, 0xfff3b0); // phares
  const train = new THREE.Mesh(trainKit.build(), mat);
  train.name = 'berlinUBahn';
  train.castShadow = true;
  const trainPath = { x: ox + 3, y: deckTop, zMin: ob.zNorth + 18, zMax: ob.zSouth - 18 };
  train.position.set(trainPath.x, trainPath.y, (trainPath.zMin + trainPath.zMax) / 2);
  track.decor.add(train);

  const restoKit = new PropKit();
  fernsehturmResto(restoKit, TV.sphereR + 0.12);
  const resto = new THREE.Mesh(restoKit.build(), mat);
  resto.name = 'berlinResto';
  resto.position.set(BERLIN.fernsehturm[0], groundY + tvY, BERLIN.fernsehturm[1]);
  track.decor.add(resto);

  return {
    train,
    dome,
    resto,
    trainPath,
    stats: { staticTriangles: staticTriangles + triCountOf(groundMesh.geometry), buildings: buildingCount, trees: trees.length, plattenbau: platte.length },
    kiez: { zone: kiez.zone, gap: kiez.gap },
  };
}
