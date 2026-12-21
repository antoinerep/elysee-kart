/**
 * Rome — kit de construction low-poly : primitives partagées posées dans une GeometryBatch
 * (vertex colors ⇒ 1 draw call par batch), palette §7.7 et petites formes composées.
 * Utilisé uniquement à la construction (les allocations sont sans importance ici).
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';

/** Palette « Circuito dei Sette Colli » (DESIGN.md §7.7). */
export const ROME = {
  travertine: 0xe3d5b8,
  travertineDark: 0xc9b894,
  travertineShade: 0x8a7a60,
  ocre: 0xc9783e,
  ocreLight: 0xe0a467,
  terracotta: 0xb5562f,
  brick: 0xa45a3a,
  marble: 0xf7f5ef,
  marbleShade: 0xd9d6cc,
  bronze: 0x4f7d6b,
  pine: 0x3f6b3a,
  pineLight: 0x55833f,
  trunk: 0x7a5236,
  tiber: 0x6e8b6a,
  turquoise: 0x3fc1c9,
  /** v2 : bleu romain intense (≠ ciel rose doré de Venise). */
  sky: 0x5ea8e6,
  arch: 0x5e4a36,
  window: 0x3a3127,
  shutter: 0x4d6a45,
  stone: 0xbdb39c,
  dirt: 0xb98f5a,
  grass: 0x8fae58,
  basalt: 0x5d5853,
} as const;

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Primitive unitaire partagée (centrée, taille 1). */
export const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6, 1),
  cyl8: new THREE.CylinderGeometry(1, 1, 1, 8, 1),
  cyl16: new THREE.CylinderGeometry(1, 1, 1, 16, 1),
  cyl24: new THREE.CylinderGeometry(1, 1, 1, 24, 1),
  cone4: new THREE.ConeGeometry(1, 1, 4, 1),
  cone8: new THREE.ConeGeometry(1, 1, 8, 1),
  /** Demi-sphère (dôme) basse résolution, base à y = 0. */
  dome: new THREE.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2),
  ico: new THREE.IcosahedronGeometry(1, 0),
  dodeca: new THREE.DodecahedronGeometry(1, 0),
};

/** Matrice de placement (position, rotation Y, échelle) — objet retourné neuf. */
export function placeY(x: number, y: number, z: number, rotY = 0, scale = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY),
    new THREE.Vector3(scale, scale, scale),
  );
}

/**
 * Pose des primitives dans un repère parent. Les coordonnées passées à `put` sont locales au parent.
 */
export class Kit {
  constructor(readonly batch: GeometryBatch) {}

  put(
    parent: THREE.Matrix4,
    geo: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: number | THREE.Color,
    rotY = 0,
    rotX = 0,
    rotZ = 0,
  ): void {
    _e.set(rotX, rotY, rotZ, 'YXZ');
    _q.setFromEuler(_e);
    _m2.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    _m.multiplyMatrices(parent, _m2);
    this.batch.add(geo, _m, color);
  }

  /** Boîte posée au sol : (x, z) centre, y0 base, dimensions w (x) × h × d (z). */
  block(parent: THREE.Matrix4, x: number, y0: number, z: number, w: number, h: number, d: number, color: number, rotY = 0): void {
    this.put(parent, GEO.box, x, y0 + h / 2, z, w, h, d, color, rotY);
  }

  /** Colonne : fût + base + chapiteau, posée en (x, y0, z). */
  column(parent: THREE.Matrix4, x: number, y0: number, z: number, r: number, h: number, color: number, capColor = color): void {
    this.put(parent, GEO.box, x, y0 + r * 0.3, z, r * 2.6, r * 0.6, r * 2.6, capColor);
    this.put(parent, GEO.cyl8, x, y0 + h / 2, z, r, h - r * 1.2, r, color);
    this.put(parent, GEO.box, x, y0 + h - r * 0.3, z, r * 2.8, r * 0.6, r * 2.8, capColor);
  }

  /** Prisme de toit à deux pans (faîtage selon z local), base à y = 0 du repère `m`. */
  gable(m: THREE.Matrix4, w: number, h: number, d: number, color: number): void {
    const c = new THREE.Color(color);
    const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
    const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
    const hw = w / 2;
    const hd = d / 2;
    this.batch.tri(P(-hw, 0, hd), P(hw, 0, hd), P(0, h, hd), c, D(0, 0, 1));
    this.batch.tri(P(-hw, 0, -hd), P(hw, 0, -hd), P(0, h, -hd), c, D(0, 0, -1));
    this.batch.quad(P(-hw, 0, -hd), P(-hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(-h, hw, 0));
    this.batch.quad(P(hw, 0, -hd), P(hw, 0, hd), P(0, h, hd), P(0, h, -hd), c, D(h, hw, 0));
  }

  /** Fronton triangulaire plat (façade de temple) dans le plan z = zf du repère `m`, face vers +z. */
  pediment(m: THREE.Matrix4, y0: number, zf: number, w: number, h: number, depth: number, color: number): void {
    const local = new THREE.Matrix4().makeTranslation(0, y0, zf - depth / 2);
    const mm = new THREE.Matrix4().multiplyMatrices(m, local);
    // gable() : faîtage selon z, pignons (largeur w) face à ±z.
    this.gable(mm, w, h, depth, color);
  }

  /** Arc plein cintre « peint » (ouverture sombre) : rectangle + demi-disque, dans le plan local z = 0, face +z. */
  archDecal(m: THREE.Matrix4, cx: number, y0: number, w: number, hRect: number, color: THREE.Color, segs = 4): void {
    const P = (x: number, y: number): THREE.Vector3 => new THREE.Vector3(x, y, 0).applyMatrix4(m);
    const f = new THREE.Vector3(0, 0, 1).transformDirection(m);
    const hw = w / 2;
    this.batch.quad(P(cx - hw, y0), P(cx + hw, y0), P(cx + hw, y0 + hRect), P(cx - hw, y0 + hRect), color, f);
    const yc = y0 + hRect;
    const c0 = P(cx, yc);
    for (let k = 0; k < segs; k++) {
      const a0 = (Math.PI * k) / segs;
      const a1 = (Math.PI * (k + 1)) / segs;
      this.batch.tri(c0, P(cx + Math.cos(a0) * hw, yc + Math.sin(a0) * hw), P(cx + Math.cos(a1) * hw, yc + Math.sin(a1) * hw), color, f);
    }
  }

  /** Statue stylisée (socle + corps + tête [+ ailes]) ; hauteur totale ≈ h. */
  statue(parent: THREE.Matrix4, x: number, y0: number, z: number, h: number, color: number, wings = false, rotY = 0): void {
    const m = new THREE.Matrix4().multiplyMatrices(parent, placeY(x, y0, z, rotY));
    this.put(m, GEO.cone8, 0, h * 0.32, 0, h * 0.16, h * 0.64, h * 0.16, color);
    this.put(m, GEO.ico, 0, h * 0.72, 0, h * 0.09, h * 0.1, h * 0.09, color);
    this.put(m, GEO.box, 0, h * 0.5, 0, h * 0.42, h * 0.07, h * 0.07, color);
    if (wings) {
      this.put(m, GEO.box, -h * 0.14, h * 0.62, -h * 0.06, h * 0.05, h * 0.42, h * 0.2, color, 0, 0.35, 0.5);
      this.put(m, GEO.box, h * 0.14, h * 0.62, -h * 0.06, h * 0.05, h * 0.42, h * 0.2, color, 0, 0.35, -0.5);
    }
  }

  /** Cheval stylisé (corps, cou, tête, 4 pattes), orienté selon +z local, hauteur ≈ s·2. */
  horse(parent: THREE.Matrix4, x: number, y0: number, z: number, s: number, color: number, rotY = 0, rearing = 0): void {
    const m = new THREE.Matrix4().multiplyMatrices(parent, placeY(x, y0, z, rotY));
    this.put(m, GEO.box, 0, s * 1.1, 0, s * 0.6, s * 0.6, s * 1.5, color, 0, -rearing);
    this.put(m, GEO.box, 0, s * 1.55, s * 0.75, s * 0.32, s * 0.9, s * 0.4, color, 0, 0.5 - rearing);
    this.put(m, GEO.box, 0, s * 1.95, s * 1.05, s * 0.28, s * 0.3, s * 0.6, color, 0, 0.2 - rearing);
    for (const lx of [-0.2, 0.2]) {
      for (const lz of [-0.55, 0.55]) {
        const lift = lz > 0 ? rearing * s * 0.8 : 0;
        this.put(m, GEO.box, lx * s, s * 0.45 + lift, lz * s, s * 0.14, s * 0.9, s * 0.14, color);
      }
    }
  }

  /** Bassin de fontaine circulaire (margelle basse) ; l'eau est posée à part (`waterDisc`). */
  basin(parent: THREE.Matrix4, x: number, z: number, r: number, color: number, segs = 12): void {
    const m = new THREE.Matrix4().multiplyMatrices(parent, placeY(x, 0, z));
    for (let k = 0; k < segs; k++) {
      const a = ((k + 0.5) / segs) * Math.PI * 2;
      const len = 2 * r * Math.sin(Math.PI / segs) + 0.15;
      this.put(m, GEO.box, Math.cos(a) * r, 0.4, Math.sin(a) * r, 0.6, 0.8, len, color, -a);
    }
  }
}

/** Disque d'eau (n segments) dans un batch d'eau, à la hauteur y. */
export function waterDisc(batch: GeometryBatch, parent: THREE.Matrix4, x: number, y: number, z: number, r: number, color: number, segs = 12): void {
  const c = new THREE.Color(color);
  const up = new THREE.Vector3(0, 1, 0);
  const o = new THREE.Vector3(x, y, z).applyMatrix4(parent);
  for (let k = 0; k < segs; k++) {
    const a0 = (k / segs) * Math.PI * 2;
    const a1 = ((k + 1) / segs) * Math.PI * 2;
    batch.tri(
      o,
      new THREE.Vector3(x + Math.cos(a0) * r, y, z + Math.sin(a0) * r).applyMatrix4(parent),
      new THREE.Vector3(x + Math.cos(a1) * r, y, z + Math.sin(a1) * r).applyMatrix4(parent),
      c,
      up,
    );
  }
}

/** Quad horizontal (décalque au sol / eau) aligné sur les axes, dans un batch. */
export function flatQuad(batch: GeometryBatch, x0: number, z0: number, x1: number, z1: number, y: number, color: number): void {
  const c = new THREE.Color(color);
  batch.quad(
    new THREE.Vector3(x0, y, z0),
    new THREE.Vector3(x1, y, z0),
    new THREE.Vector3(x1, y, z1),
    new THREE.Vector3(x0, y, z1),
    c,
    new THREE.Vector3(0, 1, 0),
  );
}
