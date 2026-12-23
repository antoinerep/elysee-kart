/**
 * Berlin — ouvrages d'art et East Side Gallery : tabliers au-dessus de la Spree, viaduc gothique de l'Oberbaumbrücke et mur
 * aux fresques génériques. Géométrie d'origine du circuit, conservée telle quelle.
 */
import * as THREE from 'three';
import { mulberry32, type TrackSpline } from '../../TrackBuilder';
import { BER, PropKit, placeY } from './kit';
import { BERLIN } from './layout';

const C = (hex: number): THREE.Color => new THREE.Color(hex);
/** Niveau des fondations (sol d'origine, sous la ville). */
const groundY = -1.2;
/** Dessus du tablier du viaduc. */
export const DECK_TOP = 8.8;

/** Pont : tablier sous la chaussée, garde-corps, piles et statues, entre les abscisses s0 et s1. */
export function deckUnder(k: PropKit, spline: TrackSpline, waterY: number, s0: number, s1: number, color: number, side: number, statues: boolean): void {
  const W = spline.wallHalfWidth;
  const frame = (s: number): { p: THREE.Vector3 } => {
    const p = new THREE.Vector3();
    spline.frameAt(s, p, new THREE.Vector3(), new THREE.Vector3());
    return { p };
  };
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
}

/** Oberbaumbrücke : viaduc U-Bahn au-dessus de la route (cap nord), arches gothiques en brique, deux tours. */
export function oberbaumViaduct(k: PropKit, W: number): void {
  const ob = BERLIN.oberbaum;
  const deckY = 7.6;
  const deckTop = DECK_TOP;
  const ox = ob.x;
  const latV = W + 1.7; // piles hors des murs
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

/**
 * East Side Gallery : mur de 3,6 m le long du tronçon est (côté nord). Fresques génériques de 5 à 11 m (fond et grands
 * motifs), joints des éléments de béton tous les 1,2 m, chaperon arrondi. Aucune œuvre réelle reproduite.
 */
export function eastSideGallery(k: PropKit, W: number): void {
  const rand = mulberry32(1989);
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
