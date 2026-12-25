/**
 * « Parachute doré » — un parachute par pilote (DESIGN §15.7), géométrie fusionnée à couleurs de sommet :
 * 1 draw call par parachute, visible seulement en vol, sans ombre. Suspentes et ourlet dorés pour tous.
 * Motifs maison : aucun logo ni slogan réel. Purement visuel. Construction hors boucle chaude, mise en cache par pilote.
 *
 * Repère : celui du kart (+Z devant, +X à gauche, y = 0 au sol). `u` ∈ [−1, 1] d'un bout à l'autre, `v` ∈ [0, 1] de
 * l'avant vers l'arrière.
 */
import * as THREE from 'three';
import type { CharacterDef } from '../../core/types';
import { PartBuilder, GOLD, WHITE, DARK, CHROME, characterGradient } from './builder';
import { customLook, lookRevision, onCustomLookChange } from './customLooks';

type Paint = (u: number, v: number, i: number, j: number) => number;

interface Cloth {
  /** Envergure et profondeur (m), hauteur du sommet, ouverture de l'arc (rad, 0 = plat), centre. */
  w: number;
  d: number;
  y: number;
  arc: number;
  x?: number;
  z?: number;
  /** Avant relevé (rad). */
  tilt?: number;
  nu: number;
  nv: number;
  /** Largeur relative à la profondeur v (forme de la voile). Défaut 1. */
  taper?: (v: number) => number;
  hem?: boolean;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _n = new THREE.Vector3();
const _col = new THREE.Color();

/** Point de la toile ; `lift` = écart au-dessus de la surface (motifs posés). */
function point(c: Cloth, u: number, v: number, out: THREE.Vector3, lift = 0): THREE.Vector3 {
  const half = (c.w / 2) * (c.taper ? c.taper(v) : 1);
  let x: number;
  let y: number;
  if (c.arc > 0.01) {
    const R = half / Math.sin(c.arc);
    const a = u * c.arc;
    x = Math.sin(a) * (R + lift);
    y = Math.cos(a) * (R + lift) - R;
  } else {
    x = u * half;
    y = lift;
  }
  const z = (0.5 - v) * c.d;
  const t = c.tilt ?? 0.4;
  return out.set(x + (c.x ?? 0), c.y + y + z * Math.sin(t), z * Math.cos(t) + (c.z ?? -0.1));
}

/** Quadrilatères colorés → BufferGeometry (position, normal, color). */
class Quads {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly col: number[] = [];
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: number): void {
    _n.subVectors(b, a).cross(_col3.subVectors(d, a)).normalize();
    if (_n.y < 0) _n.negate();
    _col.setHex(color);
    for (const p of [a, b, c, a, c, d]) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(_col.r, _col.g, _col.b);
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}
const _col3 = new THREE.Vector3();

/** Toile peinte cellule par cellule, ourlet doré devant et derrière. */
function cloth(b: PartBuilder, c: Cloth, paint: Paint): void {
  const q = new Quads();
  const cell = (u0: number, u1: number, v0: number, v1: number, color: number): void =>
    q.quad(point(c, u0, v0, _a), point(c, u1, v0, _b), point(c, u1, v1, _c), point(c, u0, v1, _d), color);
  for (let i = 0; i < c.nu; i++) {
    const u0 = -1 + (2 * i) / c.nu;
    const u1 = -1 + (2 * (i + 1)) / c.nu;
    for (let j = 0; j < c.nv; j++) cell(u0, u1, j / c.nv, (j + 1) / c.nv, paint((u0 + u1) / 2, (j + 0.5) / c.nv, i, j));
    if (c.hem !== false) {
      const h = 0.07 / c.d;
      cell(u0, u1, -h, 0, GOLD);
      cell(u0, u1, 1, 1 + h, GOLD);
    }
  }
  b.addRaw(q.build());
}

/** Rectangle posé sur la toile (motifs, lettres). */
function patch(q: Quads, c: Cloth, u0: number, u1: number, v0: number, v1: number, color: number, lift = 0.025): void {
  q.quad(point(c, u0, v0, _a, lift), point(c, u1, v0, _b, lift), point(c, u1, v1, _c, lift), point(c, u0, v1, _d, lift), color);
}

/** Étoile à 5 branches posée sur la toile, centrée en (u, v), rayon en mètres. */
function star(q: Quads, c: Cloth, u: number, v: number, r: number, color: number): void {
  const P = (k: number, rad: number, out: THREE.Vector3): THREE.Vector3 => {
    const a = Math.PI / 2 + (k * Math.PI) / 5;
    return point(c, u + (Math.cos(a) * rad * 2) / c.w, v - (Math.sin(a) * rad) / c.d, out, 0.03);
  };
  for (let k = 0; k < 5; k++)
    q.quad(P(2 * k - 1, r * 0.42, _a), P(2 * k, r, _b), P(2 * k + 1, r * 0.42, _c), point(c, u, v, _d, 0.03), color);
}

/** Suspentes dorées, du kart vers les points (u, v) de la toile. */
function lines(b: PartBuilder, c: Cloth, us: readonly number[], color = GOLD, r = 0.022): void {
  for (const u of us)
    for (const v of [0.12, 0.88]) {
      const p = point(c, u, v, new THREE.Vector3());
      b.limb(color, r, Math.sign(u) * 0.42, 1.05, v < 0.5 ? 0.35 : -0.55, p.x, p.y, p.z, 4);
    }
}

/** Police 3×5 : lignes de haut en bas, bits de gauche à droite. */
const FONT: Readonly<Record<string, readonly number[]>> = {
  A: [2, 5, 7, 5, 5], E: [7, 4, 6, 4, 7], G: [7, 4, 5, 5, 7], I: [7, 2, 2, 2, 7], L: [4, 4, 4, 4, 7],
  M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], R: [6, 5, 6, 5, 5], V: [5, 5, 5, 5, 2], "'": [2, 2, 0, 0, 0], ',': [0, 0, 0, 2, 4],
};

/** Texte lisible depuis l'arrière du kart (+X = gauche du pilote). */
function text(q: Quads, c: Cloth, s: string, v0: number, v1: number, uMax: number, color: number, accent = -1): void {
  const step = (2 * uMax) / (s.length * 4 - 1);
  for (let k = 0; k < s.length; k++) {
    const glyph = FONT[s[k]];
    if (!glyph) continue;
    // Accent de la lettre `accent` : petite barre au-dessus.
    if (k === accent) patch(q, c, uMax - (k * 4 + 2) * step, uMax - (k * 4 + 1) * step, v0 - (v1 - v0) * 0.28, v0 - (v1 - v0) * 0.08, color);
    for (let row = 0; row < 5; row++)
      for (let col = 0; col < 3; col++) {
        if (!(glyph[row] & (4 >> col))) continue;
        const u = uMax - (k * 4 + col) * step;
        patch(q, c, u - step, u, v0 + ((v1 - v0) * row) / 5, v0 + ((v1 - v0) * (row + 1)) / 5, color);
      }
  }
}

const WING: Cloth = { w: 3.7, d: 1.7, y: 3.75, arc: 0.95, nu: 12, nv: 5 };
const SHROUDS = [-0.9, 0.9] as const;

interface Dome {
  /** Fuseaux, rangs, hauteur du bord, flèche, rayon, creux du bord entre deux baleines, évent (0..1 du rayon). */
  n: number;
  rows: number;
  y: number;
  h: number;
  r: number;
  dip: number;
  vent?: number;
}
/** Coupole en fuseaux, bord doré ; suspentes à ajouter. */
function dome(b: PartBuilder, o: Dome, paint: (k: number, row: number) => number): void {
  const q = new Quads();
  const P = (a: number, t: number, out: THREE.Vector3, drop = 0): THREE.Vector3 => {
    const m = a % 1 ? 1 : 0;
    const r = Math.sin((t * Math.PI) / 2) * o.r * (1 - m * o.dip * 0.35 * t);
    return out.set(Math.sin((a * 2 * Math.PI) / o.n) * r, o.y + Math.cos((t * Math.PI) / 2) * o.h + m * o.dip * t * t - drop, Math.cos((a * 2 * Math.PI) / o.n) * r * 0.85 - 0.1);
  };
  const t0 = o.vent ?? 0.001;
  for (let k = 0; k < o.n; k++)
    for (const a of [k, k + 0.5]) {
      for (let j = 0; j < o.rows; j++) {
        const [u, v] = [t0 + ((1 - t0) * j) / o.rows, t0 + ((1 - t0) * (j + 1)) / o.rows];
        q.quad(P(a, u, _a), P(a, v, _b), P(a + 0.5, v, _c), P(a + 0.5, u, _d), paint(k, j));
      }
      q.quad(P(a, 1, _a), P(a, 1, _b, 0.09), P(a + 0.5, 1, _c, 0.09), P(a + 0.5, 1, _d), GOLD);
    }
  b.addRaw(q.build());
}

/** Mélange deux couleurs hexadécimales. */
function mix(a: number, b: number, k: number): number {
  return new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
}

type CanopyBuilder = (b: PartBuilder, def: CharacterDef) => void;

const BUILDERS: Readonly<Record<string, CanopyBuilder>> = {
  // Trois pales d'éolienne en toile, bleu marine et blanc
  lepen(b) {
    const hub = new THREE.Vector3(0, 3.55, -0.1);
    for (let k = 0; k < 3; k++) {
      const q = new PartBuilder();
      cloth(q, { w: 0.78, d: 2.05, y: 0, arc: 0.5, z: -1.15, tilt: 0.06, nu: 4, nv: 6, taper: (v) => 0.45 + 0.55 * Math.sin(Math.PI * (0.25 + v * 0.7)) }, (_u, v) =>
        v > 0.68 && v < 0.84 ? 0x0d378a : WHITE,
      );
      const g = q.build();
      g.rotateY((k * 2 * Math.PI) / 3 + Math.PI / 6);
      g.translate(hub.x, hub.y, hub.z);
      b.addRaw(g);
      const a = (k * 2 * Math.PI) / 3 + Math.PI / 6;
      b.limb(GOLD, 0.024, Math.sign(-Math.sin(a) || 1) * 0.35, 1.05, -0.1, hub.x - Math.sin(a) * 1.7, hub.y, hub.z - Math.cos(a) * 1.7, 4);
    }
    b.cyl(0x0d378a, 0.2, 0.26, 0.22, 8, hub.x, hub.y + 0.04, hub.z);
    b.limb(GOLD, 0.05, 0, 1.6, -0.55, hub.x, hub.y, hub.z, 5);
  },
  // Écran de téléphone géant, tenu par une perche à selfie
  bardella(b) {
    const c: Cloth = { ...WING, w: 3.4, d: 1.75, arc: 0.55, nu: 10, nv: 6 };
    cloth(b, c, (u, v) => (Math.abs(u) > 0.88 || v < 0.1 || v > 0.9 ? DARK : mix(0x2e5fbf, 0x9ec5ff, v)));
    const q = new Quads();
    // Cadre de visée du selfie + bouton rond (icônes génériques)
    for (const [u0, u1, v0, v1] of [[-0.5, -0.46, 0.22, 0.45], [-0.5, -0.36, 0.22, 0.26], [0.46, 0.5, 0.22, 0.45], [0.36, 0.5, 0.22, 0.26], [-0.5, -0.46, 0.55, 0.78], [-0.5, -0.36, 0.74, 0.78], [0.46, 0.5, 0.55, 0.78], [0.36, 0.5, 0.74, 0.78]])
      patch(q, c, u0, u1, v0, v1, WHITE);
    patch(q, c, -0.07, 0.07, 0.42, 0.6, 0xff4d5e);
    b.addRaw(q.build());
    lines(b, c, SHROUDS);
    b.limb(DARK, 0.05, 0, 1.3, -0.5, 0, 3.7, -0.15, 6);
  },
  // Voile de port bleu et jaune, bouées aux suspentes
  philippe(b) {
    cloth(b, WING, (_u, _v, i) => (i % 4 < 2 ? 0x0000ba : 0xffc83d));
    lines(b, WING, SHROUDS);
    for (const s of [-1, 1]) {
      b.torus(0xff6a2b, 0.2, 0.075, 5, 8, s * 0.95, 2.05, 0.05, 0, Math.PI / 2, 0);
      b.torus(WHITE, 0.2, 0.08, 5, 3, s * 0.95, 2.05, 0.05, 0, Math.PI / 2, 0);
    }
  },
  // Store de bistrot rayé jaune et marine, lambrequin festonné
  attal(b) {
    cloth(b, { ...WING, arc: 0.6, tilt: 0.42 }, (_u, _v, i) => (i % 2 ? 0x0a2d6e : 0xffd600));
    const c: Cloth = { ...WING, arc: 0.6, tilt: 0.42 };
    for (let i = 0; i < 12; i++) {
      const p = point(c, -1 + (i + 0.5) / 6, 1.02, _a);
      b.cyl(i % 2 ? 0x0a2d6e : 0xffd600, 0.15, 0.15, 0.03, 8, p.x, p.y - 0.06, p.z, Math.PI / 2);
    }
    lines(b, c, SHROUDS);
  },
  // Voile de char à voile bleue, liseré rouge
  retailleau(b) {
    const c: Cloth = { ...WING, d: 2.1, arc: 0.7, nu: 12, nv: 7, taper: (v) => 0.35 + 0.65 * v };
    cloth(b, c, (u, v, _i, j) => (Math.abs(u) > 0.84 || v > 0.86 ? 0xe1000f : j % 3 === 2 ? 0x0b7ae0 : 0x0066cc));
    lines(b, c, SHROUDS);
    b.limb(CHROME, 0.035, 0, 1.4, -0.4, 0, 3.75, -0.1, 5);
  },
  // Parasol de plage turquoise et orange
  lisnard(b) {
    const q = new Quads();
    const top = new THREE.Vector3(0, 3.95, -0.1);
    for (let k = 0; k < 12; k++) {
      const P = (a: number, r: number, y: number): THREE.Vector3 => new THREE.Vector3(Math.sin((a * Math.PI) / 6) * r, y, top.z + Math.cos((a * Math.PI) / 6) * r * 0.8);
      const color = k % 2 ? 0xff8a00 : 0x00a0b0;
      q.quad(top, P(k, 0.95, 3.72), P(k + 0.5, 0.97, 3.72), P(k + 1, 0.95, 3.72), color);
      q.quad(P(k, 0.95, 3.72), P(k, 1.8, 3.2), P(k + 1, 1.8, 3.2), P(k + 1, 0.95, 3.72), color);
      q.quad(P(k, 1.8, 3.2), P(k, 1.82, 3.08), P(k + 1, 1.82, 3.08), P(k + 1, 1.8, 3.2), GOLD);
    }
    b.addRaw(q.build());
    b.limb(WHITE, 0.045, 0, 1.4, -0.5, 0, 3.95, -0.1, 6);
    b.sphere(GOLD, 0.1, 0, 4.0, -0.1, 1, 1, 1, 6, 4);
    for (const s of [-1, 1]) b.limb(GOLD, 0.022, s * 0.42, 1.05, -0.2, s * 1.75, 3.15, -0.1, 4);
  },
  // Hologramme : toile pâle à lignes de balayage, doublée d'un reflet décalé
  melenchon(b) {
    cloth(b, WING, (_u, _v, i, j) => ((i + j) % 2 ? 0xb9a6e8 : 0xd9ccff));
    cloth(b, { ...WING, w: 3.3, d: 1.5, y: 4.12, x: 0.28, z: -0.3, nv: 7, hem: false }, (_u, _v, _i, j) => (j % 2 ? 0x8fe6ff : 0xc9b8ff));
    lines(b, WING, SHROUDS);
  },
  // Toile rose, cercle de 12 étoiles
  glucksmann(b) {
    const c: Cloth = { ...WING, d: 1.9, arc: 0.75 };
    cloth(b, c, (u) => (Math.abs(u) > 0.82 ? 0x8a1f5c : 0xff8080));
    const q = new Quads();
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      star(q, c, (Math.sin(a) * 0.68 * 2) / c.w, 0.5 - (Math.cos(a) * 0.68) / c.d, 0.14, 0xffe45c);
    }
    b.addRaw(q.build());
    lines(b, c, SHROUDS);
  },
  // Nappe à carreaux rouges et blancs, cloche à fromage en lest
  roussel(b) {
    cloth(b, { ...WING, nu: 14, nv: 6 }, (_u, _v, i, j) => (i % 2 && j % 2 ? 0xdd0000 : i % 2 || j % 2 ? 0xf08a8a : WHITE));
    lines(b, WING, SHROUDS);
    b.limb(GOLD, 0.02, 0, 3.7, -0.85, 0, 2.6, -1.05, 4);
    b.cyl(0xffd23f, 0.2, 0.2, 0.1, 8, 0, 2.32, -1.05);
    b.add(new THREE.SphereGeometry(0.3, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xdff1ff, 0, 2.3, -1.05);
    b.cyl(0x8b5a2b, 0.33, 0.33, 0.05, 10, 0, 2.26, -1.05);
  },
  // Grand livre ouvert, bleu nuit
  zemmour(b) {
    for (const s of [-1, 1]) {
      const g = new PartBuilder();
      g.box(0x170066, 1.9, 0.07, 1.85, s * 0.95, -0.06, 0);
      g.box(0xf5edd6, 1.78, 0.08, 1.7, s * 0.9, 0.02, 0);
      for (let k = 0; k < 6; k++) g.box(0x8d86a8, 1.3, 0.02, 0.06, s * 0.92, 0.07, 0.62 - k * 0.24);
      g.box(GOLD, 0.07, 0.09, 1.87, s * 1.88, -0.05, 0);
      const m = g.build();
      m.rotateZ(s * 0.3);
      m.rotateX(-0.4);
      m.translate(0, 3.35, -0.1);
      b.addRaw(m);
      b.limb(GOLD, 0.022, s * 0.42, 1.05, 0.3, s * 1.5, 3.95, 0.5, 4);
      b.limb(GOLD, 0.022, s * 0.42, 1.05, -0.5, s * 1.5, 3.5, -0.8, 4);
    }
  },
  // Long parchemin de discours, filets or
  villepin(b) {
    const c: Cloth = { ...WING, w: 3.0, d: 1.45, arc: 0.7, nu: 10, nv: 5 };
    cloth(b, c, (u) => (Math.abs(u) > 0.88 ? 0xe2cf9d : 0xf6ecd0));
    const q = new Quads();
    for (let k = 0; k < 6; k++) patch(q, c, -0.72, k === 5 ? 0.1 : 0.72, 0.12 + k * 0.14, 0.16 + k * 0.14, k === 0 ? 0xc9a24b : 0x4a4a5a);
    b.addRaw(q.build());
    for (const s of [-1, 1]) {
      const p = point(c, s, 0.5, _a).clone();
      b.cyl(0xe2cf9d, 0.17, 0.17, 1.5, 8, p.x, p.y, p.z, Math.PI / 2 - 0.4);
      b.cyl(0xc9a24b, 0.09, 0.09, 1.8, 6, p.x, p.y, p.z, Math.PI / 2 - 0.4);
    }
    lines(b, c, SHROUDS);
  },
  // Banderole rouge (blague de jeu, aucun slogan réel)
  arthaud(b) {
    const c: Cloth = { ...WING, w: 4.0, d: 1.6, arc: 0.5, tilt: 0.5, nu: 10, nv: 4 };
    cloth(b, c, () => 0xc00000);
    const q = new Quads();
    text(q, c, 'EN GREVE,', 0.14, 0.48, 0.8, WHITE, 5);
    text(q, c, "MEME EN L'AIR", 0.62, 0.9, 0.86, WHITE, 1);
    b.addRaw(q.build());
    for (const s of [-1, 1]) {
      const p = point(c, s * 0.98, 0.5, _a).clone();
      b.cyl(0x8b5a2b, 0.05, 0.05, 1.9, 5, p.x, p.y, p.z, Math.PI / 2 - 0.5);
    }
    lines(b, c, SHROUDS);
  },
  // « En même temps » : deux petites voiles jumelles, une rouge, une bleue
  macron(b) {
    for (const s of [-1, 1]) {
      const c: Cloth = { ...WING, w: 1.85, x: s * 1.02, y: 3.6, arc: 0.8, nu: 8 };
      cloth(b, c, (u) => (Math.abs(u) < 0.3 ? WHITE : s > 0 ? 0x1f3fb0 : 0xe1000f));
      for (const u of [-0.9, 0.9]) {
        const p = point(c, u, 0.5, _a).clone();
        b.limb(GOLD, 0.022, s * 0.4, 1.05, -0.1, p.x, p.y, p.z, 4);
      }
    }
  },
  // Losange turquoise parfait
  merkel(b) {
    const c: Cloth = { ...WING, w: 3.6, d: 2.3, arc: 0.45, nu: 10, nv: 8, taper: (v) => Math.max(0.04, 1 - Math.abs(v - 0.5) * 2) };
    cloth(b, c, (u, v) => (Math.abs(u) > 0.78 ? GOLD : v < 0.5 ? 0x25bdae : 0x1fa89a));
    lines(b, { ...c, taper: undefined, w: 2.0 }, [-0.7, 0.7]);
  },
  // Aile orange à damier noir, petite hélice
  merz(b) {
    cloth(b, { ...WING, w: 4.0, d: 1.35, arc: 0.45, nu: 16, nv: 5 }, (u, _v, i, j) => (Math.abs(u) > 0.6 && (i + j) % 2 ? 0x151518 : 0xff8c00));
    lines(b, { ...WING, w: 4.0, d: 1.35, arc: 0.45 }, SHROUDS);
    b.cone(0x151518, 0.13, 0.3, 8, 0, 3.92, 0.85, Math.PI / 2);
    b.box(CHROME, 1.0, 0.1, 0.03, 0, 3.92, 0.9, 0, 0, 0.5);
    b.box(CHROME, 1.0, 0.1, 0.03, 0, 3.92, 0.9, 0, 0, 0.5 + Math.PI / 2);
  },
  // Grande veste de judogi blanche, ceinture noire en suspente
  riner(b) {
    const c: Cloth = { ...WING, w: 3.9, d: 1.9, arc: 0.8, nu: 14, nv: 6, taper: (v) => (v < 0.42 ? 1 : 0.62) };
    cloth(b, c, (u, v) => (v > 0.68 && v < 0.84 ? 0x111114 : Math.abs(u) > 0.92 ? 0xd9dde6 : 0xfafafa));
    const q = new Quads();
    // Revers croisés
    for (let k = 0; k < 5; k++) for (const s of [-1, 1]) patch(q, c, s * (0.3 - k * 0.07) - 0.05, s * (0.3 - k * 0.07) + 0.05, k * 0.13, (k + 1) * 0.13, 0xc9cfdb);
    patch(q, c, -0.08, 0.08, 0.64, 0.88, 0x2a2a30, 0.05);
    b.addRaw(q.build());
    lines(b, c, [-0.85, 0.85], 0x111114, 0.05);
    for (const s of [-1, 1]) b.box(GOLD, 0.13, 0.14, 0.13, s * 0.42, 1.12, -0.5);
  },
  // Grand parapluie rose et blanc, manche à crosse
  hollande(b) {
    dome(b, { n: 10, y: 3.05, h: 0.95, r: 1.9, dip: 0.2, rows: 4 }, (k) => (k % 2 ? 0xfdf4f6 : 0xe75480));
    b.limb(0x8b5a2b, 0.045, 0, 1.95, -0.95, 0, 4.0, -0.1, 6);
    b.add(new THREE.TorusGeometry(0.15, 0.045, 5, 9, Math.PI), 0x8b5a2b, -0.15, 1.96, -0.95, Math.PI);
    b.cone(GOLD, 0.06, 0.26, 6, 0, 4.12, -0.1);
  },
  // Grand t-shirt gris : encolure derrière, manches en suspentes
  poutou(b) {
    const c: Cloth = { ...WING, w: 2.9, d: 2.3, arc: 0.5, tilt: 0.5, nu: 12, nv: 7 };
    cloth(b, { ...c, hem: false }, (u, v) => (v < 0.09 ? 0x8d959e : Math.abs(u) > 0.93 ? 0x99a1aa : 0xb7bec6));
    const q = new Quads();
    // Encolure ronde et patte de boutonnage
    for (let k = 0; k < 8; k++) {
      const [a0, a1] = [(k * Math.PI) / 8, ((k + 1) * Math.PI) / 8];
      const P = (a: number, r: number, out: THREE.Vector3): THREE.Vector3 => point(c, Math.cos(a) * r, 1 - Math.sin(a) * r * 0.85, out, 0.03);
      q.quad(P(a0, 0.32, _a), P(a1, 0.32, _b), P(a1, 0.42, _c), P(a0, 0.42, _d), 0x6d7681);
      q.quad(P(a0, 0.001, _a), P(a1, 0.001, _b), P(a1, 0.32, _c), P(a0, 0.32, _d), 0x2f353f);
    }
    patch(q, c, -0.06, 0.06, 0.36, 0.66, 0x8d959e);
    for (const v of [0.42, 0.54]) patch(q, c, -0.018, 0.018, v, v + 0.03, 0x353b45, 0.04);
    b.addRaw(q.build());
    for (const s of [-1, 1]) {
      // Manche, revers, puis la suspente dorée
      const p = point(c, s * 0.9, 0.84, new THREE.Vector3());
      const e = new THREE.Vector3(s * 1.45, 1.95, -0.75);
      b.limb(0xb7bec6, 0.3, p.x, p.y, p.z, e.x, e.y, e.z, 8);
      b.limb(0x7e868f, 0.34, e.x + s * 0.01, e.y + 0.12, e.z, e.x, e.y - 0.06, e.z, 8);
      b.limb(GOLD, 0.03, e.x, e.y, e.z, s * 0.42, 1.05, -0.5, 4);
      const f = point(c, s * 0.94, 0.12, new THREE.Vector3());
      b.limb(GOLD, 0.022, f.x, f.y, f.z, s * 0.42, 1.05, 0.35, 4);
    }
  },
  // Toit bleu à deux pans, tuiles, pignon crème et cheminée
  boutin(b) {
    const g = new PartBuilder();
    const slope = 0.62;
    for (const s of [-1, 1]) {
      const m = new PartBuilder();
      m.box(0x3f8cc4, 2.0, 0.07, 2.05, s * 0.98, 0, 0);
      for (let k = 0; k < 5; k++) m.box(k % 2 ? 0x7cc4ee : 0x5aaee0, 0.4, 0.05, 2.0, s * (0.2 + k * 0.39), 0.05, 0, 0, 0, s * 0.09);
      m.box(GOLD, 0.07, 0.1, 2.1, s * 1.98, 0, 0);
      const r = m.build();
      r.rotateZ(-s * slope);
      g.addRaw(r);
    }
    g.box(0x2f6ea8, 0.16, 0.12, 2.12, 0, 0.06, 0);
    // Pignons crème et œil-de-bœuf
    for (const z of [-0.85, 0.85]) {
      g.add(new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2).scale(1.68, 0.72, 0.05), 0xfff1da, 0, -0.76, z);
      g.cyl(0x7cc4ee, 0.2, 0.2, 0.09, 12, 0, -0.62, z, Math.PI / 2);
      g.torus(WHITE, 0.2, 0.04, 4, 12, 0, -0.62, z);
    }
    g.box(0xb5533c, 0.3, 0.7, 0.3, 0.95, -0.2, -0.35);
    g.box(0x8f3f2d, 0.38, 0.1, 0.38, 0.95, 0.18, -0.35);
    const m = g.build();
    m.rotateX(-0.22);
    m.translate(0, 4.2, -0.1);
    b.addRaw(m);
    for (const s of [-1, 1]) for (const z of [0.7, -0.9]) b.limb(GOLD, 0.022, s * 0.42, 1.05, z > 0 ? 0.35 : -0.55, s * 1.55, z > 0 ? 3.28 : 2.92, z, 4);
  },
  // Toile de laine crème, mèches bouclées, cloches au bord arrière
  lassalle(b) {
    const c: Cloth = { ...WING, d: 1.9, arc: 0.85, nu: 12, nv: 6 };
    cloth(b, c, (_u, _v, i, j) => ((i * 5 + j * 3) % 4 === 0 ? 0xe6dab6 : (i + j) % 2 ? 0xf6eed6 : 0xf0e6ca));
    // Bourrelets de laine devant et sur les côtés
    for (let i = 0; i < 9; i++) {
      const p = point(c, -1 + i / 4, 0.02, _a);
      b.sphere(0xfaf5e6, 0.2, p.x, p.y + 0.02, p.z, 1, 0.8, 0.8, 6, 4);
    }
    for (let i = 0; i < 6; i++) {
      const p = point(c, -0.9 + i * 0.36, 1.02, _a);
      b.limb(0x8b5a2b, 0.018, p.x, p.y, p.z, p.x, p.y - 0.16, p.z, 3);
      b.cyl(GOLD, 0.05, 0.13, 0.19, 7, p.x, p.y - 0.25, p.z);
      b.sphere(0x4a3a20, 0.04, p.x, p.y - 0.36, p.z, 1, 1, 1, 4, 3);
    }
    lines(b, c, SHROUDS);
  },
  // Coupole de capsule spatiale, fuseaux rouges et blancs, évent au sommet
  cheminade(b) {
    dome(b, { n: 16, y: 2.75, h: 1.4, r: 1.75, dip: 0.04, rows: 6, vent: 0.14 }, (k, j) => (j === 3 ? 0x2b3142 : k % 4 < 2 ? 0xc1440e : 0xf4f6fa));
    b.torus(0x2b3142, 0.26, 0.035, 4, 12, 0, 4.12, -0.1, Math.PI / 2);
    b.cyl(0xc9cfda, 0.16, 0.3, 0.2, 10, 0, 1.95, -0.15); // attache des suspentes
    for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) * Math.PI) / 4;
      b.limb(GOLD, 0.018, 0, 2.0, -0.15, Math.sin(a) * 1.74, 2.78, -0.1 + Math.cos(a) * 1.74 * 0.85, 3);
    }
    for (const s of [-1, 1]) for (const z of [0.35, -0.55]) b.limb(GOLD, 0.026, s * 0.42, 1.05, z, s * 0.1, 1.95, -0.15, 4);
  },
  // Voile carrée chamois à treize étoiles, entre deux vergues de bois
  washington(b) {
    const c: Cloth = { ...WING, w: 3.3, d: 2.2, arc: 0.42, tilt: 0.5, nu: 10, nv: 5 };
    cloth(b, { ...c, hem: false }, (u, _v, i) => (Math.abs(u) > 0.8 ? 0x24407a : i % 2 ? 0xe3c58a : 0xead09c));
    const q = new Quads();
    for (let k = 0; k < 13; k++) {
      const a = (k * 2 * Math.PI) / 13;
      star(q, c, (Math.sin(a) * 0.74 * 2) / c.w, 0.5 - (Math.cos(a) * 0.74) / c.d, 0.15, 0x24407a);
    }
    b.addRaw(q.build());
    for (const v of [-0.01, 1.01]) {
      const ps = [-1.08, -0.5, 0, 0.5, 1.08].map((u) => point(c, u, v, new THREE.Vector3()));
      for (let i = 1; i < ps.length; i++) b.limb(0x7a5230, 0.055, ps[i - 1].x, ps[i - 1].y, ps[i - 1].z, ps[i].x, ps[i].y, ps[i].z, 6);
      for (const p of [ps[0], ps[4]]) b.sphere(GOLD, 0.085, p.x, p.y, p.z, 1, 1, 1, 6, 4);
    }
    lines(b, c, SHROUDS);
  },
  // Muraille rose : assises de pierre, bord prune, merlons devant et derrière
  royal(b) {
    const c: Cloth = { ...WING, d: 1.75, arc: 0.8, nu: 14, nv: 6 };
    cloth(b, c, (_u, v, i, j) => (v < 0.16 ? 0xfcd6e4 : (Math.floor((i + (j % 2)) / 2) + j) % 2 ? 0xf7b6cf : 0xeda0bf));
    const q = new Quads();
    for (let j = 1; j < 6; j++)
      for (let i = 0; i < 14; i++) patch(q, c, -1 + i / 7, -1 + (i + 1) / 7, j / 6 - 0.012, j / 6 + 0.012, 0xd98aa9, 0.012);
    // Merlons : languettes de toile devant et derrière, liserées de rose soutenu
    for (let i = 0; i < 8; i++) {
      const u = -0.93 + (i * 1.86) / 7;
      for (const [v0, v1] of [[-0.2, 0], [1, 1.2]] as const) {
        patch(q, c, u - 0.07, u + 0.07, v0, v1, 0xd98aa9, 0);
        patch(q, c, u - 0.055, u + 0.055, v0 + (v0 < 0 ? 0.025 : 0), v1 - (v0 < 0 ? 0 : 0.025), v0 < 0 ? 0xf7b6cf : 0xfcd6e4, 0.02);
      }
    }
    // Écu prune, liseré blanc
    for (const [k, color] of [[1, 0xffffff], [0.8, 0x7a1f4b]] as const) {
      const half = (t: number): number => 0.2 * k * (t < 0.45 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.45) / 0.55) ** 2)));
      for (let r = 0; r < 8; r++) {
        const [v0, v1] = [0.54 + (r / 8 - 0.5) * 0.5 * k, 0.54 + ((r + 1) / 8 - 0.5) * 0.5 * k];
        const [h0, h1] = [half(r / 8), half((r + 1) / 8)];
        const lift = k === 1 ? 0.03 : 0.045;
        q.quad(point(c, -h0, v0, _a, lift), point(c, h0, v0, _b, lift), point(c, h1, v1, _c, lift), point(c, -h1, v1, _d, lift), color);
      }
    }
    b.addRaw(q.build());
    lines(b, c, SHROUDS);
  },
  // Serviette de sport bleue et blanche à franges, deux empreintes de basket
  sarkozy(b) {
    const c: Cloth = { ...WING, w: 3.5, d: 1.9, arc: 0.62, tilt: 0.5, nu: 14, nv: 6 };
    cloth(b, c, (u, _v, i, j) => {
      const a = Math.abs(u);
      if (a > 0.86 || (a > 0.57 && a < 0.72)) return 0xffffff;
      return (i + j) % 2 ? 0x4fa3ff : 0x4599f5; // maille éponge
    });
    const q = new Quads();
    for (const s of [-1, 1]) {
      // Empreinte : avant-pied en trois barres, talon
      const [u, v] = [s * 0.2, s > 0 ? 0.32 : 0.56];
      for (let k = 0; k < 3; k++) patch(q, c, u - 0.1 + (k === 0 ? 0.03 : 0), u + 0.1 - (k === 0 ? 0.03 : 0), v - 0.16 + k * 0.1, v - 0.09 + k * 0.1, 0xffffff);
      patch(q, c, u - 0.075, u + 0.075, v + 0.16, v + 0.27, 0xffffff);
    }
    b.addRaw(q.build());
    for (const s of [-1, 1])
      for (let k = 0; k < 9; k++) {
        const p = point(c, s, 0.03 + k * 0.1175, new THREE.Vector3());
        b.limb(0xffffff, 0.028, p.x, p.y, p.z, p.x + s * 0.06, p.y - 0.24, p.z, 4);
      }
    lines(b, c, SHROUDS);
  },
  // Bâche orange à œillets, trois épis de blé
  bayrou(b) {
    const c: Cloth = { ...WING, w: 3.6, d: 1.95, arc: 0.72, tilt: 0.46, nu: 12, nv: 5 };
    cloth(b, c, (_u, _v, i) => (i % 3 === 0 ? 0xc9520f : 0xe0601a));
    const q = new Quads();
    for (const u of [-0.56, 0, 0.56]) {
      patch(q, c, u - 0.012, u + 0.012, 0.3, 0.92, 0xfff3c4);
      for (let k = 0; k < 5; k++)
        for (const s of [-1, 1]) {
          const v = 0.2 + k * 0.095;
          const [p0, p1, p2, p3] = [point(c, u + s * 0.012, v + 0.1, _a, 0.03), point(c, u + s * 0.075, v + 0.045, _b, 0.03), point(c, u + s * 0.085, v - 0.045, _c, 0.03), point(c, u + s * 0.02, v + 0.02, _d, 0.03)];
          const color = k % 2 ? 0xffd970 : 0xffe9a0;
          if (s > 0) q.quad(p3, p2, p1, p0, color);
          else q.quad(p0, p1, p2, p3, color);
        }
      q.quad(point(c, u, 0.08, _a, 0.03), point(c, u + 0.03, 0.15, _b, 0.03), point(c, u, 0.22, _c, 0.03), point(c, u - 0.03, 0.15, _d, 0.03), 0xffe9a0);
    }
    b.addRaw(q.build());
    for (let k = 0; k < 7; k++)
      for (const v of [0.05, 0.95]) {
        const p = point(c, -0.94 + (k * 1.88) / 6, v, _a, 0.02);
        b.torus(CHROME, 0.055, 0.018, 3, 8, p.x, p.y, p.z, Math.PI / 2);
      }
    lines(b, c, SHROUDS);
  },
  // La même toile en deux morceaux : deux tiers pervenche à gauche, un tiers blanc à droite, comme la berline
  pecresse(b) {
    const c: Cloth = { ...WING, nu: 12, nv: 5 };
    cloth(b, c, (u, _v, i) => (u > -1 / 3 ? (i % 4 < 2 ? 0x5b6fb5 : 0x6a7fc6) : i % 4 < 2 ? 0xffffff : 0xe9ebf5));
    const q = new Quads();
    patch(q, c, -1 / 3 - 0.014, -1 / 3 + 0.014, 0, 1, GOLD);
    // Graduation : une case par tiers
    for (let k = 0; k < 3; k++) {
      const u = 2 / 3 - (k * 2) / 3;
      patch(q, c, u - 0.2, u + 0.2, 0.36, 0.64, 0x1c2340, 0.02);
      patch(q, c, u - 0.17, u + 0.17, 0.41, 0.59, k < 2 ? 0x9db2ff : 0xffffff, 0.035);
    }
    b.addRaw(q.build());
    lines(b, c, SHROUDS);
  },
  // Pièce verte géante, cœur rouge au milieu
  hamon(b) {
    const g = new PartBuilder();
    g.cyl(0x17a673, 1.62, 1.62, 0.14, 32, 0, 0, 0);
    g.torus(0xb8f5d8, 1.6, 0.13, 6, 32, 0, 0, 0, Math.PI / 2);
    g.torus(0x0f7f57, 1.22, 0.045, 3, 28, 0, 0.075, 0, Math.PI / 2);
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      g.box(0xb8f5d8, 0.07, 0.05, 0.16, Math.sin(a) * 1.38, 0.08, Math.cos(a) * 1.38, 0, a);
    }
    const h = new THREE.Shape();
    h.moveTo(0, -0.72);
    h.bezierCurveTo(-1.1, 0, -0.65, 0.86, 0, 0.34);
    h.bezierCurveTo(0.65, 0.86, 1.1, 0, 0, -0.72);
    g.add(new THREE.ExtrudeGeometry(h, { depth: 0.08, bevelEnabled: false, curveSegments: 9 }), 0xe4344a, 0, 0.06, 0.05, -Math.PI / 2, 0, Math.PI);
    const m = g.build();
    m.rotateX(-0.62);
    m.translate(0, 3.6, -0.1);
    b.addRaw(m);
    for (const s of [-1, 1]) for (const z of [0.75, -0.85]) b.limb(GOLD, 0.022, s * 0.42, 1.05, z > 0 ? 0.35 : -0.55, s * 1.28, 3.6 + z * 0.62, z * 0.85 - 0.1, 4);
  },
  // Rideau de scène bleu-violet à plis, entrouvert au milieu, lambrequin et glands dorés
  dupontaignan(b) {
    const c: Cloth = { ...WING, w: 3.6, d: 2.0, arc: 0.66, tilt: 0.52, nu: 1, nv: 1 };
    const q = new Quads();
    const N = 28;
    const fold = (k: number): number => (k % 2 ? 0.07 : -0.03);
    // Chaque pan s'écarte du milieu vers l'arrière : la sortie est ouverte
    const at = (k: number, v: number, out: THREE.Vector3): THREE.Vector3 => {
      const t = -1 + (2 * k) / N;
      const gap = Math.max(0, v - 0.3) ** 1.2 * 0.62;
      const s = k < N / 2 || (k === N / 2 && out === _b) || (k === N / 2 && out === _c) ? -1 : 1;
      return point(c, s * gap + t * (1 - gap), v, out, fold(k));
    };
    for (let k = 0; k < N; k++)
      for (let j = 0; j < 5; j++) q.quad(at(k, j / 5, _a), at(k + 1, j / 5, _b), at(k + 1, (j + 1) / 5, _c), at(k, (j + 1) / 5, _d), j === 4 ? GOLD : k % 2 ? 0x5a55d6 : 0x4540b4);
    // Lambrequin festonné
    for (let k = 0; k < 7; k++)
      for (let i = 0; i < 4; i++) {
        const U = (n: number): number => -1 + (2 * (k + n / 4)) / 7;
        const V = (n: number): number => 0.17 + 0.13 * Math.sin((n * Math.PI) / 4);
        q.quad(point(c, U(i), -0.03, _a, 0.13), point(c, U(i + 1), -0.03, _b, 0.13), point(c, U(i + 1), V(i + 1), _c, 0.13), point(c, U(i), V(i), _d, 0.13), 0x3a35a0);
        q.quad(point(c, U(i), V(i), _a, 0.135), point(c, U(i + 1), V(i + 1), _b, 0.135), point(c, U(i + 1), V(i + 1) + 0.05, _c, 0.135), point(c, U(i), V(i) + 0.05, _d, 0.135), GOLD);
      }
    b.addRaw(q.build());
    for (let k = 1; k < 7; k++) {
      const p = point(c, -1 + (2 * k) / 7, 0.24, new THREE.Vector3(), 0.16);
      b.cone(GOLD, 0.06, 0.16, 6, p.x, p.y, p.z);
    }
    lines(b, c, SHROUDS);
  },
  // Grande feuille de salade : bord frisé, côte et nervures claires
  tondelier(b) {
    const c: Cloth = { ...WING, w: 3.7, d: 2.3, arc: 0.72, tilt: 0.5, nu: 1, nv: 1 };
    const q = new Quads();
    const [N, M] = [20, 7];
    const half = (v: number): number => 0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, 0.1 + (1 - v) * 0.72)) ** 0.8;
    const at = (i: number, j: number, out: THREE.Vector3): THREE.Vector3 => {
      const u = -1 + (2 * i) / N;
      const v = j / M;
      const edge = Math.abs(u) ** 3;
      return point(c, u * half(v) * (1 + 0.05 * edge * Math.cos(j * 2.6)), v + (j === 0 ? 0.05 * Math.cos(i * 1.9) - 0.12 * u * u + 0.05 : 0), out, edge * 0.17 * (((i + j) % 2) * 2 - 1) + 0.12 * u * u);
    };
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const u = Math.abs(-1 + (2 * i + 1) / N);
        q.quad(at(i, j, _a), at(i + 1, j, _b), at(i + 1, j + 1, _c), at(i, j + 1, _d), mix(0xc9f27a, 0x3fa836, Math.min(1, u * 1.1 + (i % 2) * 0.1)));
      }
    const rib = (u0: number, v0: number, u1: number, v1: number, w: number): void => {
      const [h0, h1] = [half(v0), half(v1)];
      // Du fond vers l'avant (v décroît) : points dans le même sens que la feuille, sinon le dessus serait dans l'ombre.
      q.quad(point(c, u1 * h1 - w * 0.4, v1, _a, 0.06 + 0.12 * u1 * u1), point(c, u1 * h1 + w * 0.4, v1, _b, 0.06 + 0.12 * u1 * u1), point(c, u0 * h0 + w, v0, _c, 0.05 + 0.12 * u0 * u0), point(c, u0 * h0 - w, v0, _d, 0.05 + 0.12 * u0 * u0), 0xf2fbd2);
    };
    rib(0, 1.06, 0, 0.12, 0.07);
    for (const s of [-1, 1])
      for (const v of [0.86, 0.66, 0.46]) {
        rib(0, v, s * 0.42, v - 0.14, 0.028);
        rib(s * 0.42, v - 0.14, s * 0.8, v - 0.22, 0.018);
      }
    b.addRaw(q.build());
    lines(b, c, [-0.62, 0.62]);
  },
  // Paire de lunettes : deux coupoles claires cerclées de vert, un pont, deux branches
  joly(b) {
    for (const s of [-1, 1]) {
      const g = new PartBuilder();
      dome(g, { n: 10, rows: 3, y: 0, h: 0.42, r: 0.98, dip: 0 }, (k) => (k % 2 ? 0xe9fdf0 : 0xd2f5de));
      g.torus(0x14c84b, 0.98, 0.1, 6, 26, 0, 0, -0.1, Math.PI / 2);
      const m = g.build();
      m.rotateX(-0.5);
      m.translate(s * 1.16, 3.5, -0.1);
      b.addRaw(m);
      b.limb(0x14c84b, 0.06, s * 2.12, 3.52, -0.1, s * 2.02, 3.3, -1.35, 6);
      for (const z of [0.6, -0.75]) b.limb(GOLD, 0.022, s * 0.42, 1.05, z > 0 ? 0.35 : -0.55, s * 1.16, 3.5 + z * 0.5, z * 0.95 - 0.1, 4);
    }
    b.add(new THREE.TorusGeometry(0.2, 0.08, 6, 10, Math.PI), 0x14c84b, 0, 3.52, -0.1);
  },
  // Torchon de ferme à gros carreaux olive et paille, noué aux quatre coins
  bove(b) {
    const c: Cloth = { ...WING, w: 3.5, d: 2.1, arc: 0.85, nu: 8, nv: 5, hem: false };
    cloth(b, c, (_u, _v, i, j) => ((i + j) % 2 ? 0x8a8f2a : 0xf3e2a4));
    for (const u of [-1, 1])
      for (const v of [0, 1]) {
        const p = point(c, u, v, new THREE.Vector3());
        b.sphere(GOLD, 0.13, p.x, p.y, p.z, 1, 1, 1, 7, 5);
        b.cone(0x8a8f2a, 0.13, 0.36, 6, p.x + u * 0.2, p.y - 0.06, p.z + (0.5 - v) * 0.3, 0, 0, u * 1.9);
        b.limb(GOLD, 0.022, u * 0.42, 1.05, v ? -0.55 : 0.35, p.x, p.y, p.z, 4);
      }
  },
  // Enveloppe géante, rabat et cachet rouge
  besancenot(b) {
    const c: Cloth = { ...WING, w: 3.6, d: 2.05, arc: 0.6, tilt: 0.55, nu: 12, nv: 7 };
    cloth(b, c, (u, v) => (Math.abs(u) > 0.92 || v < 0.08 || v > 0.93 ? 0xd7263d : v < 0.55 - Math.abs(u) * 0.5 ? 0xfffaf0 : 0xf2e6cb));
    const q = new Quads();
    // Plis : rabat en V, puis les deux plis du bas
    const N = 10;
    for (const s of [-1, 1])
      for (let i = 0; i < N; i++) {
        const [u0, u1] = [i / N, (i + 1) / N];
        const f = (u: number): number => 0.62 - u * 0.52;
        q.quad(point(c, s * u0 * 0.92, f(u0), _a, 0.03), point(c, s * u1 * 0.92, f(u1), _b, 0.03), point(c, s * u1 * 0.92, f(u1) + 0.045, _c, 0.03), point(c, s * u0 * 0.92, f(u0) + 0.045, _d, 0.03), 0xb39a6b);
        const g = (u: number): number => 0.55 + (u - 0.35) * 0.62;
        const [w0, w1] = [0.35 + u0 * 0.55, 0.35 + u1 * 0.55];
        q.quad(point(c, s * w0, g(w0), _a, 0.028), point(c, s * w1, g(w1), _b, 0.028), point(c, s * w1, g(w1) + 0.035, _c, 0.028), point(c, s * w0, g(w0) + 0.035, _d, 0.028), 0xcdb98f);
      }
    b.addRaw(q.build());
    const p = point(c, 0, 0.64, new THREE.Vector3(), 0.03);
    b.cyl(0xd7263d, 0.26, 0.28, 0.07, 14, p.x, p.y, p.z, 0.55);
    b.cyl(0xf0606e, 0.16, 0.17, 0.09, 12, p.x, p.y + 0.01, p.z, 0.55);
    lines(b, c, SHROUDS);
  },
  // Grand tract : bandeau rouge, colonnes de lignes grises, coin corné (aucun texte)
  laguiller(b) {
    const c: Cloth = { ...WING, w: 3.0, d: 2.3, arc: 0.55, tilt: 0.55, nu: 10, nv: 8 };
    cloth(b, c, () => 0xfffdf4);
    const q = new Quads();
    const bar = (u0: number, u1: number, v0: number, v1: number, col: number): void => {
      const N = 6;
      for (let i = 0; i < N; i++) patch(q, c, u0 + ((u1 - u0) * i) / N, u0 + ((u1 - u0) * (i + 1)) / N, v0, v1, col);
    };
    bar(-0.86, 0.86, 0.07, 0.25, 0xe03127);
    bar(-0.6, 0.6, 0.31, 0.37, 0x1e1e1e);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) bar(s * 0.45 - 0.38, s * 0.45 + (i === 5 ? 0.1 : 0.38), 0.45 + i * 0.085, 0.48 + i * 0.085, 0xa3a3a8);
    q.quad(point(c, 0.72, 1.03, _a, 0.05), point(c, 1.0, 0.8, _b, 0.05), point(c, 0.84, 0.82, _c, 0.22), point(c, 0.72, 0.9, _d, 0.18), 0xe3dcc6);
    b.addRaw(q.build());
    lines(b, c, SHROUDS);
  },
  // Nappe de crémerie à petits carreaux bleus, une meule de brie posée au milieu
  cope(b) {
    const c: Cloth = { ...WING, w: 3.6, d: 1.95, arc: 0.8, nu: 18, nv: 9 };
    cloth(b, c, (_u, _v, i, j) => (i % 2 && j % 2 ? 0x2457c5 : i % 2 || j % 2 ? 0x9db7ec : WHITE));
    const g = new PartBuilder();
    g.add(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 20, 1, false, 0.5, 2 * Math.PI - 0.6), 0xf7d879, 0, 0, 0);
    g.add(new THREE.CylinderGeometry(0.51, 0.51, 0.04, 20, 1, false, 0.5, 2 * Math.PI - 0.6), 0xfffaec, 0, 0.08, 0);
    const m = g.build();
    const p = point(c, 0, 0.5, new THREE.Vector3(), 0.08);
    m.rotateX(-0.4);
    m.translate(p.x, p.y, p.z);
    b.addRaw(m);
    lines(b, c, SHROUDS);
  },
  // Deux ailes de papillon rouge brique, ocelles et bord sombre
  hue(b) {
    const q = new Quads();
    const at = (s: number, a: number, k: number, out: THREE.Vector3): THREE.Vector3 => {
      // Contour d'une aile : grand lobe devant, petit derrière.
      const r = (1.25 + 0.55 * Math.cos(a - 0.55) - 0.32 * Math.max(0, Math.cos(2 * a - 3.4))) * k;
      const x = Math.max(0.02, 0.1 + Math.cos(a) * r * 1.05);
      const z = Math.sin(a) * r * 0.92;
      return out.set(s * x, 3.45 + x * 0.42 - x * x * 0.09 + z * 0.35, z - 0.1);
    };
    const N = 14;
    for (const s of [-1, 1])
      for (let i = 0; i < N; i++) {
        const [a0, a1] = [-1.5 + (3 * i) / N, -1.5 + (3 * (i + 1)) / N];
        const rows: [number, number, number][] = [[0, 0.42, 0xffd9a0], [0.42, 0.68, 0xf08a4e], [0.68, 0.9, 0xb93d36], [0.9, 1, 0x3a2430]];
        for (const [k0, k1, col] of rows) q.quad(at(s, a0, k0, _a), at(s, a0, k1, _b), at(s, a1, k1, _c), at(s, a1, k0, _d), k0 === 0.9 && i % 2 ? 0xffd9a0 : col);
      }
    b.addRaw(q.build());
    for (const s of [-1, 1]) {
      for (const [a, k, r] of [[0.55, 0.68, 0.2], [-0.8, 0.62, 0.14]]) {
        const p = at(s, a, k, new THREE.Vector3());
        b.cyl(0x3a2430, r, r, 0.05, 12, p.x, p.y + 0.05, p.z, 0.36, 0, s * 0.25);
        b.cyl(0xffd9a0, r * 0.55, r * 0.55, 0.07, 10, p.x, p.y + 0.055, p.z, 0.36, 0, s * 0.25);
      }
      for (const a of [0.75, -0.75]) {
        const p = at(s, a, 0.85, new THREE.Vector3());
        b.limb(GOLD, 0.022, s * 0.42, 1.05, a > 0 ? 0.35 : -0.55, p.x, p.y, p.z, 4);
      }
      b.limb(0x3a2430, 0.02, s * 0.05, 3.85, 0.95, s * 0.35, 4.15, 1.35, 4);
      b.sphere(0x3a2430, 0.05, s * 0.35, 4.15, 1.35, 1, 1, 1, 6, 4);
    }
    b.add(new THREE.CapsuleGeometry(0.11, 1.6, 3, 8), 0x3a2430, 0, 3.5, -0.1, Math.PI / 2 - 0.36);
  },
  // Page géante : marge, lignes sans texte, grande plume dorée en travers
  taubira(b) {
    const c: Cloth = { ...WING, w: 3.5, d: 1.95, arc: 0.75, nu: 12, nv: 7 };
    cloth(b, c, (u) => (Math.abs(u) > 0.9 ? 0x283a8f : 0xfbf3dc));
    const q = new Quads();
    const N = 8;
    for (let k = 0; k < 6; k++)
      for (let i = 0; i < N; i++) {
        const u0 = -0.8 + (1.6 * i) / N;
        if (k === 5 && i > 4) continue;
        patch(q, c, u0, u0 + 1.6 / N, 0.14 + k * 0.14, 0.165 + k * 0.14, 0x9aa6d6);
      }
    patch(q, c, 0.62, 0.645, 0.04, 0.96, 0xc8506a);
    b.addRaw(q.build());
    // Plume : barbes de part et d'autre du tuyau, posée en diagonale
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const u = 0.42 - t * 0.95;
      const v = 0.8 - t * 0.6;
      const w = 0.09 + 0.17 * Math.sin(Math.min(1, t * 1.08) * Math.PI) ** 0.7;
      const p = point(c, u, v, new THREE.Vector3(), 0.07);
      if (i > 1) for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(1, 6, 4), i % 2 ? 0xe8b93b : 0xf6d271, p.x + s * w * 0.45, p.y + s * w * 0.12, p.z + s * w * 0.75, -0.35, s * 0.35 + 0.5, 0, 0.12, 0.03, w);
    }
    const [p0, p1] = [point(c, 0.52, 0.86, new THREE.Vector3(), 0.09), point(c, -0.55, 0.18, new THREE.Vector3(), 0.09)];
    b.limb(0xfff3cf, 0.028, p0.x, p0.y, p0.z, p1.x, p1.y + 0.02, p1.z, 5);
    b.sphere(0x283a8f, 0.06, p0.x, p0.y, p0.z, 1, 1, 1, 6, 4);
    lines(b, c, SHROUDS);
  },
  // Ciel étoilé : nuit violette plus claire vers l'arrière, étoiles dorées et crème
  durif(b) {
    const c: Cloth = { ...WING, w: 3.8, d: 1.95, arc: 0.95, nu: 14, nv: 6 };
    const night = [0x1b1440, 0x261b57, 0x32246c, 0x3f2f84, 0x51409b, 0x6654b2];
    cloth(b, c, (_u, _v, _i, j) => night[j]);
    const q = new Quads();
    for (const [u, v, r, col] of [[0, 0.5, 0.42, GOLD], [-0.52, 0.3, 0.24, GOLD], [0.5, 0.68, 0.26, GOLD], [-0.4, 0.78, 0.15, 0xf4f1e8], [0.36, 0.22, 0.16, 0xf4f1e8], [-0.82, 0.62, 0.17, 0xf4f1e8], [0.8, 0.32, 0.18, GOLD], [-0.2, 0.14, 0.1, 0xf4f1e8], [0.24, 0.86, 0.1, 0xf4f1e8], [0.68, 0.12, 0.09, 0xf4f1e8], [-0.68, 0.1, 0.09, GOLD], [-0.62, 0.92, 0.08, GOLD]]) star(q, c, u, v, r, col);
    b.addRaw(q.build());
    lines(b, c, SHROUDS);
  },
  // Filet de pêche sarcelle à mailles en losange, bouées orange tout autour
  jmlepen(b) {
    const c: Cloth = { ...WING, w: 3.6, d: 1.95, arc: 0.85, nu: 12, nv: 6, hem: false };
    cloth(b, c, (_u, _v, i, j) => ((i + j) % 2 ? 0x1f6f73 : 0x2a8286));
    const q = new Quads();
    const N = 12;
    for (let i = 0; i < N; i++)
      for (let j = 0; j < 6; j++) {
        const [u0, u1, v0, v1] = [-1 + (2 * i) / N, -1 + (2 * (i + 1)) / N, j / 6, (j + 1) / 6];
        const [a, e] = (i + j) % 2 ? [v0, v1] : [v1, v0];
        q.quad(point(c, u0, a - 0.012, _a, 0.03), point(c, u1, e - 0.012, _b, 0.03), point(c, u1, e + 0.012, _c, 0.03), point(c, u0, a + 0.012, _d, 0.03), 0xf3e2bd);
      }
    b.addRaw(q.build());
    for (const v of [0, 1])
      for (let i = 0; i <= 6; i++) {
        const p = point(c, -1 + i / 3, v, new THREE.Vector3());
        b.sphere(i % 2 ? WHITE : 0xf28c28, 0.13, p.x, p.y, p.z, 1, 1, 1, 8, 5);
      }
    lines(b, c, SHROUDS);
  },
  // Grand torchon à carreaux rouges et blancs, liteau aux deux bouts
  coluche(b) {
    const c: Cloth = { ...WING, w: 3.5, d: 2.1, arc: 0.7, nu: 14, nv: 8 };
    cloth(b, c, (u, _v, i, j) => (Math.abs(u) > 0.86 ? 0xfaf6ea : i % 2 && j % 2 ? 0xd7263d : (i + j) % 2 ? 0xee8f93 : 0xfaf6ea));
    lines(b, c, SHROUDS);
  },
  // Rideau ivoire à plis, cantonnière ardoise, embrasses dorées aux deux bouts
  balladur(b) {
    const c: Cloth = { ...WING, w: 3.7, d: 1.95, arc: 0.85, nu: 20, nv: 6 };
    cloth(b, c, (_u, v, i) => (v < 0.2 ? (i % 2 ? 0x4a6a8f : 0x3b577a) : i % 2 ? 0xf3ebd8 : 0xdccfb2));
    const q = new Quads();
    for (let i = 0; i < 10; i++) patch(q, c, -1 + i * 0.2 + 0.03, -1 + (i + 1) * 0.2 - 0.03, 0.2, i % 2 ? 0.27 : 0.32, 0x4a6a8f, 0.02);
    for (const s of [-1, 1]) patch(q, c, Math.min(s * 0.62, s * 0.72), Math.max(s * 0.62, s * 0.72), 0.2, 1, GOLD, 0.03);
    b.addRaw(q.build());
    for (const s of [-1, 1]) {
      const p = point(c, s * 0.67, 1.03, new THREE.Vector3());
      b.sphere(GOLD, 0.09, p.x, p.y - 0.04, p.z, 1, 1, 1, 7, 5);
      b.cone(GOLD, 0.09, 0.26, 7, p.x, p.y - 0.2, p.z);
    }
    lines(b, c, SHROUDS);
  },
  // Mire de réglage : bandes grises et de couleur, cercle clair au milieu ; aucun texte
  degaulle(b) {
    const c: Cloth = { ...WING, w: 3.7, d: 2.0, arc: 0.8, nu: 14, nv: 6 };
    const bars = [0xf0ead8, 0xd9b93a, 0x5aa7b0, 0x5f9a5a, 0xa8659a, 0xb8473f, 0x3f568f];
    cloth(b, c, (_u, _v, i, j) => (j === 0 || j === 5 ? (i % 2 ? 0x2b2d33 : 0xe6e1d2) : bars[Math.floor(i / 2)]));
    const q = new Quads();
    for (let k = 0; k < 20; k++) {
      const P = (a: number, r: number, out: THREE.Vector3): THREE.Vector3 => point(c, (Math.cos(a) * r * 2) / c.w, 0.5 - (Math.sin(a) * r) / c.d, out, 0.035);
      const [a0, a1] = [(k * Math.PI) / 10, ((k + 1) * Math.PI) / 10];
      q.quad(P(a0, 0.5, _a), P(a0, 0.6, _b), P(a1, 0.6, _c), P(a1, 0.5, _d), 0xf7f4ea);
    }
    b.addRaw(q.build());
    lines(b, c, SHROUDS);
  },
  // Grande feuille de pommier : pointe devant, nervures claires
  chirac(b) {
    const c: Cloth = { ...WING, w: 3.5, d: 2.5, arc: 0.7, nu: 12, nv: 10, hem: false, taper: (v) => 0.12 + 0.9 * Math.sin(Math.min(1, 0.06 + v * 0.98) ** 0.8 * Math.PI) ** 0.75 };
    cloth(b, c, (u, _v, i, j) => (Math.abs(u) > 0.8 ? 0x4f9429 : (i + j) % 2 ? 0x6db33f : 0x78bf49));
    const q = new Quads();
    patch(q, c, -0.03, 0.03, 0.02, 0.98, 0xc9e8a4);
    for (const s of [-1, 1])
      for (let k = 0; k < 5; k++) {
        const v = 0.26 + k * 0.15;
        q.quad(point(c, 0, v - 0.012, _a, 0.03), point(c, s * 0.78, v - 0.14, _b, 0.03), point(c, s * 0.78, v - 0.125, _c, 0.03), point(c, 0, v + 0.02, _d, 0.03), 0xc9e8a4);
      }
    b.addRaw(q.build());
    const p = point(c, 0, 0.99, new THREE.Vector3());
    b.limb(0x7d5430, 0.05, p.x, p.y, p.z, p.x + 0.12, p.y - 0.3, p.z - 0.45, 6);
    lines(b, c, [-0.7, 0.7]);
  },
  // Soufflet d'accordéon ouvert en éventail : plis en relief, deux joues bleu ciel
  giscard(b) {
    const c: Cloth = { ...WING, w: 3.7, d: 1.9, arc: 1.0, nu: 20, nv: 1, hem: false };
    const q = new Quads();
    const lift = (i: number): number => (i % 2 ? 0.14 : 0);
    for (let i = 1; i < 19; i++) {
      const [u0, u1] = [-1 + i / 10, -1 + (i + 1) / 10];
      const col = i % 2 ? 0x3f6f9c : 0xf4f0ea;
      q.quad(point(c, u0, 0, _a, lift(i)), point(c, u1, 0, _b, lift(i + 1)), point(c, u1, 1, _c, lift(i + 1)), point(c, u0, 1, _d, lift(i)), col);
      for (const [v0, v1] of [[-0.03, 0.03], [0.97, 1.03]]) q.quad(point(c, u0, v0, _a, lift(i) + 0.02), point(c, u1, v0, _b, lift(i + 1) + 0.02), point(c, u1, v1, _c, lift(i + 1) + 0.02), point(c, u0, v1, _d, lift(i) + 0.02), 0x4fb3e8);
    }
    b.addRaw(q.build());
    for (const s of [-1, 1]) {
      const [p, r] = [point(c, s * 0.95, 0.5, new THREE.Vector3()), s * -0.95];
      b.box(0x4fb3e8, 0.4, 0.18, 2.0, p.x, p.y, p.z, -0.4, 0, r);
      for (let i = 0; i < 6; i++) {
        const k = point(c, s * 0.95, 0.14 + i * 0.145, new THREE.Vector3(), 0.1);
        b.sphere(WHITE, 0.055, k.x, k.y, k.z, 1, 1, 1, 6, 4);
      }
    }
    lines(b, c, SHROUDS);
  },
  // Verrière : triangles de verre de plusieurs bleus, montants clairs
  mitterrand(b) {
    const c: Cloth = { ...WING, w: 3.6, d: 2.0, arc: 0.8, nu: 10, nv: 4 };
    cloth(b, c, () => 0x7f9db3);
    const q = new Quads();
    const glass = [0xcfe3ee, 0xa9cfe2, 0xe6f3f8, 0x8fbdd6];
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 4; j++) {
        const [u0, u1, v0, v1] = [-1 + i / 5 + 0.014, -1 + (i + 1) / 5 - 0.014, j / 4 + 0.02, (j + 1) / 4 - 0.02];
        const f = (i + j) % 2;
        q.quad(point(c, u0, f ? v0 : v1, _a, 0.03), point(c, u1, f ? v0 : v1, _b, 0.03), point(c, u1, f ? v0 : v1, _c, 0.03), point(c, (u0 + u1) / 2, f ? v1 : v0, _d, 0.03), glass[(i * 3 + j) % 4]);
        const h = 0.014;
        q.quad(point(c, (u0 + u1) / 2 + (f ? h : h) * 1.4, f ? v1 : v0, _a, 0.028), point(c, u1, f ? v0 + 0.03 : v1 - 0.03, _b, 0.028), point(c, u1, f ? v1 : v0, _c, 0.028), point(c, (u0 + u1) / 2 + h * 1.4, f ? v1 : v0, _d, 0.028), glass[(i * 3 + j + 1) % 4]);
      }
    b.addRaw(q.build());
    lines(b, c, SHROUDS);
  },
  // Cravate rouge dépliée en travers : nœud d'un côté, pointe de l'autre, fines rayures dorées
  trump(b) {
    const c: Cloth = { ...WING, w: 4.2, d: 2.1, arc: 0.8, nu: 14, nv: 4, hem: false };
    const q = new Quads();
    // Demi-largeur (fraction de la profondeur) selon l'envergure.
    const half = (u: number): number => (u < -0.78 ? 0.17 - (u + 1) * 0.2 : u < 0.62 ? 0.14 + (u + 0.78) * 0.25 : 0.49 * Math.max(0, (1 - u) / 0.38));
    const strip = (u0: number, u1: number, k0: number, k1: number, color: number, lift: number): void => {
      q.quad(point(c, u0, 0.5 + half(u0) * k0, _a, lift), point(c, u1, 0.5 + half(u1) * k0, _b, lift), point(c, u1, 0.5 + half(u1) * k1, _c, lift), point(c, u0, 0.5 + half(u0) * k1, _d, lift), color);
    };
    const cuts = [-1, -0.89, -0.78, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.62, 0.75, 0.88, 1];
    for (let i = 0; i < cuts.length - 1; i++) {
      const [u0, u1] = [cuts[i], cuts[i + 1]];
      const col = i < 2 ? 0xa8161f : 0xd0202c;
      strip(u0, u1, -1, 0, col, 0);
      strip(u0, u1, 0, 1, i < 2 ? 0x961019 : 0xbd1b26, 0);
      if (i >= 2) for (const s of [-1, 1]) strip(u0, u1, s * 0.86, s, GOLD, 0.02);
      if (i > 2 && i < 9) strip(u0 + 0.05, u0 + 0.09, -0.86, 0.86, GOLD, 0.03);
    }
    b.addRaw(q.build());
    lines(b, c, [-0.7, 0.6]);
  },
};

/** Pilote de l'Atelier (ou inconnu) : les deux couleurs du kart et le motif du capot. */
function generic(b: PartBuilder, def: CharacterDef): void {
  const { body, accent } = def.colors;
  const decal = customLook(def.id)?.decal ?? 0;
  const c: Cloth = { ...WING, nu: 14, nv: 6 };
  cloth(b, c, (u, _v, i, j) => {
    if (decal === 4) return (i + j) % 2 ? accent : body; // damier
    if (decal === 5) return i % 4 < 2 ? body : accent; // bandes
    if (decal === 7) return i % 3 === 1 && j % 2 === 1 ? accent : body; // pois
    return Math.abs(u) > 0.7 ? accent : body;
  });
  const q = new Quads();
  if (decal === 2) star(q, c, 0, 0.5, 0.55, accent);
  else if (decal === 1) patch(q, c, -0.08, 0.08, 0.15, 0.85, accent);
  else if (decal === 3) for (let k = 0; k < 4; k++) patch(q, c, 0.12 - k * 0.09, 0.26 - k * 0.09, 0.1 + k * 0.2, 0.32 + k * 0.2, accent);
  else if (decal === 6) [[1, 2, 4, 5], [0, 1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5], [2, 3, 4], [3]].forEach((r, y) => r.forEach((x) => patch(q, c, (x - 3.5) * 0.08, (x - 2.5) * 0.08, 0.18 + y * 0.13, 0.31 + y * 0.13, accent)));
  if (decal === 1 || decal === 2 || decal === 3 || decal === 6) b.addRaw(q.build());
  lines(b, WING, SHROUDS);
}

const cache = new Map<string, THREE.BufferGeometry>();
onCustomLookChange((id) => {
  for (const [k, g] of cache)
    if (k.startsWith(`${id}|`)) {
      g.dispose();
      cache.delete(k);
    }
});

/** Géométrie du parachute d'un pilote (cache par pilote, partagée : ne pas libérer). */
export function canopyGeometry(def: CharacterDef): THREE.BufferGeometry {
  const key = `${def.id}|${lookRevision(def.id)}|${def.colors.body}|${def.colors.accent}`;
  let g = cache.get(key);
  if (!g) {
    const b = new PartBuilder();
    (BUILDERS[def.id] ?? generic)(b, def);
    g = b.build();
    cache.set(key, g);
  }
  return g;
}

/** Pilotes ayant un parachute dédié (tests). */
export const CANOPY_IDS: readonly string[] = Object.keys(BUILDERS);

let mat: THREE.MeshToonMaterial | null = null;
/** Toile vue des deux côtés : un seul matériau pour tous les parachutes. */
export function canopyMaterial(): THREE.MeshToonMaterial {
  mat ??= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: characterGradient(), side: THREE.DoubleSide });
  return mat;
}
