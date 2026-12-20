/**
 * Marseille — géométries des props répétés (InstancedMesh) : maisons du Panier (volets verts / bleus),
 * immeubles haussmanniens crème, villas de la Corniche, platanes, pins parasols, voiliers, pointus.
 * Les couleurs de sommets sont « neutres » (façades blanches) : la teinte pastel vient de `instanceColor`.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { MRS } from './kit';

const FRONT = new THREE.Vector3(0, 0, 1);
const BACK = new THREE.Vector3(0, 0, -1);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
const CYL8 = new THREE.CylinderGeometry(1, 1, 1, 8);
const CONE4 = new THREE.ConeGeometry(1, 1, 4);
const ICO = new THREE.IcosahedronGeometry(1, 0);

function put(b: GeometryBatch, g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, ry = 0, rx = 0, rz = 0): void {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  _m.compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz));
  b.add(g, _m, color);
}

/** Quad vertical dans le plan z = zf (face vers ±z). */
function facadeQuad(b: GeometryBatch, x0: number, x1: number, y0: number, y1: number, zf: number, color: number, back = false): void {
  const c = new THREE.Color(color);
  b.quad(new THREE.Vector3(x0, y0, zf), new THREE.Vector3(x1, y0, zf), new THREE.Vector3(x1, y1, zf), new THREE.Vector3(x0, y1, zf), c, back ? BACK : FRONT);
}

/** Pignon (toit à deux pans, faîte parallèle à la façade, axe x). */
function roof(b: GeometryBatch, w: number, d: number, y: number, h: number, color: number): void {
  const c = new THREE.Color(color);
  const hw = w / 2 + 0.3;
  const hd = d / 2 + 0.4;
  const A = (x: number, yy: number, z: number): THREE.Vector3 => new THREE.Vector3(x, yy, z);
  b.quad(A(-hw, y, hd), A(hw, y, hd), A(hw, y + h, 0), A(-hw, y + h, 0), c, new THREE.Vector3(0, hd, h));
  b.quad(A(-hw, y, -hd), A(hw, y, -hd), A(hw, y + h, 0), A(-hw, y + h, 0), c, new THREE.Vector3(0, hd, -h));
  b.tri(A(-hw, y, -hd), A(-hw, y, hd), A(-hw, y + h, 0), c, new THREE.Vector3(-1, 0, 0));
  b.tri(A(hw, y, -hd), A(hw, y, hd), A(hw, y + h, 0), c, new THREE.Vector3(1, 0, 0));
}

/**
 * Maison étroite du Panier (8 × 9 m, `floors` étages de 3,2 m), façade avant +z, base à y = 0 (socle
 * enterré jusqu'à −6 m). Volets `shutter` ; rez-de-chaussée : porte ou boutique à store.
 */
export function panierHouseGeometry(floors: number, shutter: number, awning: number | null): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const w = 8;
  const d = 9;
  const h = floors * 3.2 + 0.6;
  put(b, BOX, 0, (h - 6) / 2, 0, w, h + 6, d, 0xffffff);
  roof(b, w, d, h, 1.6, MRS.terracotta);
  for (const side of [1, -1]) {
    const zf = side * (d / 2 + 0.02);
    const back = side < 0;
    for (let f = 1; f < floors; f++) {
      const y = f * 3.2 + 0.7;
      for (const x of [-2, 2]) {
        facadeQuad(b, x - 1.15, x + 1.15, y, y + 1.7, zf, shutter, back);
        facadeQuad(b, x - 0.5, x + 0.5, y + 0.05, y + 1.6, zf + side * 0.02, MRS.window, back);
      }
    }
    if (side > 0) {
      facadeQuad(b, -1.2, 1.2, 0, 2.4, zf, awning === null ? 0x5a3e2a : MRS.window, back);
      if (awning !== null) put(b, BOX, 0, 2.9, d / 2 + 0.7, 4.6, 0.12, 1.4, awning, 0, 0.35);
    }
  }
  return b.build();
}

/** Immeuble haussmannien (12 × 12 m, 5 étages) : pierre crème, balcons filants, toit de tuiles. */
export function haussmannGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const w = 12;
  const d = 12;
  const h = 18.5;
  put(b, BOX, 0, (h - 6) / 2, 0, w, h + 6, d, 0xffffff);
  roof(b, w, d, h, 2.2, MRS.terracotta);
  for (const side of [1, -1]) {
    const zf = side * (d / 2 + 0.02);
    const back = side < 0;
    for (let f = 1; f < 6; f++) {
      const y = f * 3.2;
      for (const x of [-4, 0, 4]) facadeQuad(b, x - 0.6, x + 0.6, y, y + 1.9, zf, MRS.window, back);
      if (f === 2 || f === 5) facadeQuad(b, -w / 2 + 0.3, w / 2 - 0.3, y - 0.1, y + 0.55, zf + side * 0.03, MRS.black, back);
    }
    facadeQuad(b, -5.4, 5.4, 0, 2.6, zf, 0x6c5a44, back);
  }
  return b.build();
}

/** Villa de la Corniche (10 × 9 m, 2 niveaux, toit à 4 pans, volets bleus). */
export function villaGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, BOX, 0, 0.6, 0, 10, 9.2, 9, 0xffffff);
  put(b, CONE4, 0, 6.2 + 1.1, 0, 7.8, 2.2, 7.2, MRS.terracotta, Math.PI / 4);
  for (const x of [-2.6, 2.6]) {
    for (const y of [1.2, 4.0]) {
      facadeQuad(b, x - 1.05, x + 1.05, y, y + 1.5, 4.52, MRS.shutterBlue);
      facadeQuad(b, x - 0.45, x + 0.45, y + 0.05, y + 1.45, 4.54, MRS.window);
    }
  }
  return b.build();
}

/** Platane : tronc clair tacheté, houppier arrondi. */
export function planeTreeGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, CYL6, 0, 2.2, 0, 0.35, 5.4, 0.35, 0xbfb59a);
  put(b, ICO, 0, 6.6, 0, 3.4, 2.8, 3.4, 0x6f9a3e);
  put(b, ICO, 1.2, 7.6, -0.6, 2.2, 1.9, 2.2, 0x7fa84a);
  return b.build();
}

/** Pin parasol : tronc incliné, couronne plate et large. */
export function umbrellaPineGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, BOX, 0.6, 3, 0, 0.5, 6.6, 0.5, MRS.trunk, 0, 0, -0.18);
  put(b, CYL8, 1.3, 6.8, 0, 3.8, 1.5, 3.4, MRS.pine);
  put(b, CONE4, 1.3, 7.9, 0, 2.6, 0.8, 2.4, MRS.pineDark, Math.PI / 8);
  return b.build();
}

/** Voilier au mouillage : coque blanche, pont, mât (≈ 11 m) et voile ferlée. Proue vers +z. */
export function sailboatGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, BOX, 0, -0.2, 0, 2.6, 1.4, 7.5, MRS.white);
  put(b, CONE4, 0, -0.2, 4.6, 1.85, 1.8, 1.4, MRS.white, Math.PI / 4, Math.PI / 2);
  put(b, BOX, 0, 0.65, -0.8, 1.8, 0.5, 2.6, 0xd9d2c0);
  put(b, BOX, 0, 5.8, 0.6, 0.14, 11.5, 0.14, 0xe8ecef);
  put(b, BOX, 0, 1.6, -0.9, 0.32, 0.32, 3.0, 0x2c4f7c);
  return b.build();
}

/** Pointu (barque marseillaise) : coque colorée (teinte d'instance), liston blanc, petit tabernacle. */
export function pointuGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, BOX, 0, -0.25, 0, 1.9, 0.9, 5, 0xffffff);
  put(b, CONE4, 0, -0.25, 3.0, 1.3, 1.1, 1.0, 0xffffff, Math.PI / 4, Math.PI / 2);
  put(b, CONE4, 0, -0.25, -3.0, 1.3, 1.1, 1.0, 0xffffff, Math.PI / 4, -Math.PI / 2);
  put(b, BOX, 0, 0.25, 0, 2.0, 0.12, 5.2, 0xf0f0f0);
  put(b, BOX, 0, 0.6, 1.0, 1.0, 0.6, 1.2, 0xe9e3d3);
  return b.build();
}
