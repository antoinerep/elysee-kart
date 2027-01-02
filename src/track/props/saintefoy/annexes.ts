/**
 * Sainte-Foy-lès-Lyon : ce que chaque maison relevée a de particulier (auvent, belvédère, pergola, devanture…) et le mobilier
 * des rues : place à l'horloge, glissière de l'épingle, abribus, arbres gainés de rouge. Enseignes : couleurs et formes seules.
 */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { Face, UP } from '../caventou/kit';
import type { P2 } from './layout';
import { toPath, type Bourg } from './bourg';
import { balcon, C } from './maisons';
import { lieu, LIGNE } from './facades';
import { degage } from './carrefours';
import { STREETS } from './plan';

const shade = (c: number, k: number): number => new THREE.Color(c).multiplyScalar(k).getHex();
const DOWN = new THREE.Vector3(0, -1, 0);

/** Bâche ou auvent incliné, de `y` au mur à `y - drop` au bord ; `b` : couleur des rayures. */
function bache(f: Face, u0: number, u1: number, y: number, out: number, drop: number, color: number, b = color, n = 1): void {
  for (let i = 0; i < n; i++) {
    const [a, e] = [u0 + ((u1 - u0) * i) / n, u0 + ((u1 - u0) * (i + 1)) / n];
    const c = i % 2 ? b : color;
    f.mass.poly([f.p(a, y, 0.08), f.p(e, y, 0.08), f.p(e, y - drop, out), f.p(a, y - drop, out)], c, UP);
    f.rect(a, e, y - drop - 0.28, y - drop, out, shade(c, 0.9));
  }
  f.mass.poly([f.p(u0, y, 0.06), f.p(u1, y, 0.06), f.p(u1, y - drop - 0.02, out), f.p(u0, y - drop - 0.02, out)], shade(color, 0.6), DOWN);
}
/** Devanture vitrée : soubassement, glaces, porte à `door`, bandeau. */
function vitrine(f: Face, u0: number, u1: number, cadre: number, bandeau: number, door: number, top = 2.55, glaces = 3): void {
  f.rect(u0, u1, -0.1, top, 0.05, cadre);
  const w = (u1 - u0 - 0.15) / glaces;
  for (let i = 0; i < glaces; i++) {
    const a = u0 + 0.15 + i * w;
    const isDoor = i === door;
    f.rect(a, a + w - 0.15, isDoor ? 0.1 : 0.55, top - 0.15, 0.07, isDoor ? 0x5b6b75 : 0x86a0aa);
    if (isDoor) f.rect(a + w * 0.42, a + w * 0.45, 0.1, top - 0.15, 0.08, cadre);
  }
  f.block(u0 - 0.05, u1 + 0.05, top, top + 0.6, 0, 0.14, bandeau);
}
/** Enseigne en drapeau, sans texte : une forme de couleur. */
function drapeau(f: Face, u: number, y: number, color: number, inner: number, forme: 'carre' | 'losange' | 'croix' | 'boucle'): void {
  f.mass.tube(f.p(u, y + 0.55, 0), f.p(u, y + 0.55, 1), 0.025, 0x3a3f42, 3);
  for (const dir of [1, -1] as const) {
    // repère perpendiculaire au mur : x vers la rue
    const g = new Face(f.mass, f.p(u + 0.03 * dir, y, 0.55), f.n.clone(), f.t.clone().multiplyScalar(dir));
    if (forme === 'carre') {
      g.rect(-0.4, 0.4, -0.4, 0.4, 0, color);
      g.rect(-0.25, 0.25, -0.12, 0.25, 0.01, inner);
    } else if (forme === 'losange') {
      g.shape([[-0.32, 0], [0, -0.55], [0.32, 0], [0, 0.55]], 0, color);
      g.shape([[-0.16, 0], [0, -0.28], [0.16, 0], [0, 0.28]], 0.01, inner);
    } else if (forme === 'croix') {
      g.rect(-0.45, 0.45, -0.16, 0.16, 0, color);
      g.rect(-0.16, 0.16, -0.45, 0.45, 0.01, color);
    } else {
      for (const [x, yy] of [[-0.2, 0.08], [0.2, 0.08], [0, -0.16]] as const)
        for (const [r, z, c] of [[0.25, 0, color], [0.13, 0.01, inner]] as const) g.shape(Array.from({ length: 7 }, (_, i) => [x + r * Math.cos(i * 0.898), yy + r * Math.sin(i * 0.898)] as const), z, c);
    }
  }
}
function lanterne(f: Face, u: number, y: number): void {
  f.mass.tube(f.p(u, y + 0.5, 0), f.p(u, y + 0.5, 0.7), 0.03, 0x23282c, 3);
  f.mass.add(new THREE.CylinderGeometry(0.2, 0.1, 0.45, 5), new THREE.Matrix4().setPosition(f.p(u, y + 0.2, 0.7)), 0xe9e0c0);
  f.mass.add(new THREE.ConeGeometry(0.25, 0.2, 5), new THREE.Matrix4().setPosition(f.p(u, y + 0.52, 0.7)), 0x23282c);
}

type Plus = (f: Face, w: number, d: number, H: number, t: Bourg) => void;
const plus = <K extends string>(o: Record<K, Plus>): Record<K, Plus> => o;
export const extras = plus({
  /** Jardin d'enfants : trampoline à filet, cabane orange. */
  trampoline: (f, w, _d, _H, t) => {
    const P = (u: number, v: number, h: number): THREE.Vector3 => {
      const p = f.p(u, 0, v);
      return p.setY(t.ground(p.x, p.z) + h);
    };
    const [u, v] = [w * 0.55, 9];
    t.mass.add(new THREE.CylinderGeometry(1.9, 1.9, 0.15, 10), new THREE.Matrix4().setPosition(P(u, v, 0.85)), 0x2f3b46);
    for (let i = 0; i < 6; i++) {
      const [x, z] = [Math.cos(i * 1.047) * 1.9, Math.sin(i * 1.047) * 1.9];
      t.mass.tube(P(u + x, v + z, 0), P(u + x, v + z, 2.7), 0.04, 0x23282c, 3);
      const [x1, z1] = [Math.cos(i * 1.047 + 1.047) * 1.9, Math.sin(i * 1.047 + 1.047) * 1.9];
      t.mass.tube(P(u + x, v + z, 2.65), P(u + x1, v + z1, 2.65), 0.03, 0x23282c, 3);
    }
    const c = P(w * 0.05, 7, 0.9);
    t.box(c.x, c.y, c.z, 1.8, 1.8, 1.6, 0.6, 0xe0812f);
    t.mass.add(new THREE.ConeGeometry(1.5, 0.9, 4), new THREE.Matrix4().makeRotationY(1.38).setPosition(c.x, c.y + 1.35, c.z), 0x3f7a5a);
  },
  triangles: (f, w, _d, H) => {
    for (const x of [-0.45, 0, 0.45]) f.shape([[w / 2 + x - 0.16, H + 1.1], [w / 2 + x + 0.16, H + 1.1], [w / 2 + x, H + 1.4]], 0.04, 0x5a4636);
  },
  /** Auvent de tuiles au-dessus du garage, prolongé en abri de bois. */
  auventTuiles: (f, w) => {
    f.mass.poly([f.p(-2.5, 2.55, 2.1), f.p(w * 0.62, 2.55, 2.1), f.p(w * 0.62, 3.2, 0), f.p(-2.5, 3.2, 0)], 0xb45a3c, UP, 'tile');
    f.rect(-2.5, w * 0.62, 2.4, 2.56, 2.11, 0x7a5a42);
    for (const u of [-2.4, 0.2, w * 0.6]) f.block(u, u + 0.14, -0.3, 2.45, 1.9, 2.04, 0x7a5a42);
  },
  belvedere: (f, w, d, H) => {
    const g = f.at(w * 0.34, -d * 0.36);
    f.mass.keep(() => {
      for (const [q, l] of [[g, 3.4], [g.side(3.4, 1), 2.4], [g.side(0, -1), 2.4]] as const) {
        q.rect(0, l, H, H + 2.9, 0, 0xd9ccaa);
        q.rect(0.2, l - 0.2, H + 1.7, H + 2.7, 0.02, 0x6f8a98);
      }
      g.block(-0.3, 3.7, H + 2.9, H + 3.08, -2.7, 0.3, C.tile2, 'none', true);
    });
  },
  pergola: (f, w) => {
    const g = f.at(-2.6, 0);
    for (const u of [0, 2.5, 5]) g.block(u, u + 0.14, -0.4, 2.6, 2.3, 2.44, 0x7a5a42);
    for (let v = 0.2; v < 2.5; v += 0.55) g.block(-0.2, 5.3, 2.62, 2.74, v, v + 0.1, 0x7a5a42);
    for (let i = 0; i < 4; i++) f.shape([[w * 0.55 + i * 0.5, 0.2], [w * 0.55 + i * 0.5 + 0.1, 0.2], [w * 0.42 + i * 1.1, 4.4]], 0.03, 0x5f4a38);
  },
  /** Portique de jeux bleu. */
  portique: (f, w, _d, _H, t) => {
    const P = (u: number, v: number, h: number): THREE.Vector3 => {
      const p = f.p(u, 0, v);
      return p.setY(t.ground(p.x, p.z) + h);
    };
    for (const u of [w * 0.6, w * 0.6 + 3.4]) for (const v of [5.4, 7]) t.mass.tube(P(u, v, 0), P(u, 6.2, 2.5), 0.05, 0x3f78b8, 4);
    t.mass.tube(P(w * 0.6, 6.2, 2.5), P(w * 0.6 + 3.4, 6.2, 2.5), 0.05, 0x3f78b8, 4);
    for (const u of [0.9, 1.3, 2.1, 2.5]) t.mass.tube(P(w * 0.6 + u, 6.2, 2.5), P(w * 0.6 + u, 6.2, 0.6), 0.02, 0x9aa1a6, 3);
  },
  bandeauOrange: (f, w) => f.rect(0, w, 2.75, 3.05, 0.04, 0xd88a4a),
  /** Trace plus claire au-dessus du soubassement, soupirail grillé. */
  soupirail: (f, w) => {
    f.rect(w * 0.62, w * 0.62 + 0.7, 0.5, 0.95, 0.05, 0x3a342e);
    f.rect(0, w, 2.15, 2.25, 0.06, 0xc7b184);
  },
  marquise: (f, w) => {
    f.mass.poly([f.p(w * 0.28 - 0.95, 2.6, 0), f.p(w * 0.28 - 0.95, 2.35, 0.9), f.p(w * 0.28, 2.85, 0.9), f.p(w * 0.28, 3.1, 0)], C.tile3, UP);
    f.mass.poly([f.p(w * 0.28 + 0.95, 2.6, 0), f.p(w * 0.28 + 0.95, 2.35, 0.9), f.p(w * 0.28, 2.85, 0.9), f.p(w * 0.28, 3.1, 0)], C.tile3, UP);
    f.shape([[w * 0.28 - 0.95, 2.35], [w * 0.28 + 0.95, 2.35], [w * 0.28, 2.85]], 0.9, 0xe6e1d2);
  },
  gouttiere: (f, w, _d, H) => {
    f.block(-0.1, w + 0.1, H - 0.12, H, 0.26, 0.38, 0x8f9498);
    f.block(w - 0.3, w - 0.18, 0, H, 0, 0.12, 0x8f9498);
    f.rect(0, w, 0, 0.55, 0.03, 0xb9b4a5, 'rough');
  },
  /** Un seul volet brun, appuis de pierre, descente de zinc. */
  voletSeul: (f, w, _d, H) => {
    f.rect(w * 0.8 + 0.58, w * 0.8 + 1.08, 4.3, 5.75, 0.08, 0x7a5238);
    f.block(w - 0.35, w - 0.22, 0, H, 0, 0.12, 0x8f9498);
    for (let u = 0.4; u < w; u += 0.9) f.block(u, u + 0.16, H - 0.28, H - 0.1, 0, 0.7, 0x6a4a36);
    f.rect(w * 0.15, w * 0.33, 1.3, 2.6, 0.02, 0xc2b08c, 'rough');
  },
  // ---- rue droite
  /** Atelier : bardage gris à joints debout au-dessus des baies, bande claire muette. */
  bardage: (f, w, d, H) => {
    for (const [g, l] of [[f, w], [f.side(w, 1), d], [f.side(0, -1), d]] as const) {
      g.block(-0.15, l + 0.15, H - 0.1, H + 2.3, -0.3, 0.18, 0xaeb4b9, 'none', true);
      for (let u = 0.6; u < l; u += 1.1) g.rect(u, u + 0.07, H - 0.1, H + 2.3, 0.2, 0x8d949a);
    }
    f.rect(1, w * 0.42, H + 0.7, H + 1.7, 0.22, 0xdfe2e4);
  },
  arcades: (f, w) => {
    for (const k of [0, 1, 2]) {
      const u = w * (0.2 + k * 0.3);
      for (const [r, z, c] of [[1.2, 0.04, 0xf7f0d8], [0.95, 0.06, 0x5d4a38]] as const)
        f.shape([[u - r, 0.2], [u + r, 0.2], ...Array.from({ length: 9 }, (_, i) => [u + r * Math.cos((i * Math.PI) / 8), 2.2 + r * 0.8 * Math.sin((i * Math.PI) / 8)] as const)], z, c);
    }
    f.block(0, w, 0, 0.35, 0, 1.6, 0xe9dcb4, 'rough', true);
  },
  veranda: (f, w) => {
    f.block(0, w * 0.45, 0, 2.3, 0, 2.2, 0x9fb9c4, 'none', true);
    for (let k = 0; k <= 4; k++) f.rect((w * 0.45 * k) / 4, (w * 0.45 * k) / 4 + 0.08, 0, 2.3, 2.22, 0x3c464c);
    f.mass.poly([f.p(-0.1, 2.3, 2.3), f.p(w * 0.46, 2.3, 2.3), f.p(w * 0.46, 3, 0), f.p(-0.1, 3, 0)], 0x7f9aa6, UP);
  },
  /** Grande grille noire du rez-de-chaussée, et la même sur le flanc qu'on voit en arrivant. */
  grilleNoire: (f, w, d) => {
    for (const [g, u] of [[f, w * 0.55], [f.side(w, 1), d * 0.35]] as const) {
      g.rect(u - 1.3, u + 1.3, 0.75, 2.5, 0.04, 0xd9dbd8);
      g.rect(u - 1.15, u + 1.15, 0.9, 2.35, 0.06, C.glass);
      for (let k = 0; k < 9; k++) g.rect(u - 1.2 + k * 0.29, u - 1.14 + k * 0.29, 0.8, 2.45, 0.12, 0x1d1f22);
      for (const y of [0.85, 1.6, 2.38]) g.rect(u - 1.25, u + 1.25, y, y + 0.06, 0.13, 0x1d1f22);
    }
  },
  /** Panneaux solaires sur le pan qu'on voit en arrivant (pignon sur rue). */
  solaireFlanc: (f, w, _d, H) => {
    for (const v of [-2.2, -4.4]) f.mass.poly([f.p(0.5, H + 0.72, v), f.p(0.5, H + 0.72, v - 2), f.p(w * 0.42, H + 0.72 + (w * 0.42 - 0.5) * 0.48, v - 2), f.p(w * 0.42, H + 0.72 + (w * 0.42 - 0.5) * 0.48, v)], 0x26384f, UP);
  },
  // ---- devantures de la grande rue
  boulangerie: (f, w) => {
    f.rect(0, w * 0.62, -0.2, 3.3, 0.03, 0xd9a48c);
    vitrine(f, w * 0.05, w * 0.57, 0x7a5236, 0xefe3c8, 1, 2.45);
    bache(f, w * 0.05, w * 0.57, 2.5, 0.9, 0.3, 0x4a4440);
    drapeau(f, w * 0.01, 3.7, 0xb8742c, 0xe9c98a, 'boucle');
    lanterne(f, w * 0.97, 5);
  },
  boucherie: (f, w) => {
    vitrine(f, w * 0.03, w * 0.63, 0x7d1d24, 0x8a1f28, 2, 2.4, 4);
    bache(f, w * 0.03, w * 0.63, 2.95, 1.45, 0.6, 0x8a1f28, 0xa83a40, 5);
    f.rect(w * 0.08, w * 0.58, 3.08, 3.42, 0.1, 0xd9382f); // filet rouge en relief
    vitrine(f, w * 0.68, w * 0.98, 0x2b2b2e, 0x35353a, 0, 2.4, 2);
    // store noir en demi-lune
    f.shape(Array.from({ length: 7 }, (_, i) => [w * 0.83 + Math.cos((i * Math.PI) / 6) * w * 0.15, 2.45 + Math.sin((i * Math.PI) / 6) * 0.85] as const), 0.7, 0x26262a);
    drapeau(f, w * 0.655, 3.4, 0x3f8a5a, 0xf4f1e8, 'carre');
  },
  chocolat: (f, w) => {
    vitrine(f, w * 0.04, w * 0.96, 0x4a2f22, 0x5a3a2a, 2, 2.6, 4);
    f.rect(w * 0.3, w * 0.7, 2.82, 2.96, 0.16, 0xe9dcc0);
    lanterne(f, w * 0.02, 3.2);
    f.block(w * 0.08, w * 0.55, 0, 0.5, 0.35, 0.9, 0x6a5a4a);
    f.mass.add(new THREE.IcosahedronGeometry(1, 0), new THREE.Matrix4().makeScale(0.4, 0.45, 0.4).setPosition(f.p(w * 0.2, 0.75, 0.62)), 0x6fa83f);
    f.mass.add(new THREE.IcosahedronGeometry(1, 0), new THREE.Matrix4().makeScale(0.45, 0.5, 0.45).setPosition(f.p(w * 0.4, 0.78, 0.62)), 0x7fb84a);
  },
  /** Bar : auvent de tuiles saillant, bandeau rouge, losange jaune. */
  bar: (f, w) => {
    vitrine(f, 0.2, w - 0.2, 0x3a342e, 0xb5302a, 1, 2.35);
    for (let u = 0.5; u < w - 0.4; u += 0.3) if (Math.abs(u - w / 2) > 1.2) f.rect(u, u + 0.04, 0.55, 2.2, 0.09, 0x23282c);
    f.mass.poly([f.p(-0.2, 2.95, 1.5), f.p(w + 0.2, 2.95, 1.5), f.p(w + 0.2, 3.6, 0), f.p(-0.2, 3.6, 0)], 0x9a5240, UP, 'tile');
    f.rect(-0.2, w + 0.2, 2.8, 2.96, 1.51, 0x6f4a38);
    drapeau(f, w * 0.12, 3.9, 0xf2c53d, 0xcf2e2a, 'losange');
  },
  bandeauVert: (f, w) => {
    vitrine(f, 0.3, w - 0.3, 0xe9e7df, 0x3fa84a, 0, 2.4, 2);
    bache(f, 0.3, w - 0.3, 2.9, 1.1, 0.45, 0xf0d9cc);
  },
  /** Agence grise à distributeur, puis restaurant à bandeau anthracite. */
  grise: (f, w) => {
    f.rect(w * 0.06, w * 0.3, 0.9, 2.2, 0.05, 0x3f4650);
    f.rect(w * 0.1, w * 0.2, 1.2, 1.7, 0.07, 0x9ac0d8);
    drapeau(f, w * 0.03, 3, 0xcf2e2a, 0x23282c, 'carre');
    vitrine(f, w * 0.36, w * 0.98, 0x55595f, 0x3f4349, 1, 2.45);
    f.rect(w * 0.45, w * 0.89, 2.68, 2.84, 0.16, 0xe9e7df);
  },
  lunettes: (f, w) => {
    vitrine(f, 0.4, w - 0.4, 0xe6dcc4, 0x26282c, 2, 2.5);
    drapeau(f, w * 0.9, 3, 0xf4f4f0, 0x3a3f46, 'carre');
  },
  /** Avant-corps à toit-terrasse : volet blanc, porte, claustra de bois en arrondi, panneau blanc, boîte jaune. */
  atelier: (f, w, d, H) => {
    f.rect(w * 0.55, w * 0.93, 0.5, 2.5, 0.04, 0xf4f4f1);
    for (let k = 1; k < 7; k++) f.rect(w * 0.55, w * 0.93, 0.5 + k * 0.29, 0.52 + k * 0.29, 0.06, 0xd3d5d3);
    f.rect(w * 0.26, w * 0.43, 0.2, 2.35, 0.05, 0x7a4a2a);
    f.rect(w * 0.06, w * 0.17, 1.5, 2.2, 0.05, 0x5a4030);
    f.mass.keep(() => {
      const pt = (i: number, y: number, r: number): THREE.Vector3 => f.p(w * 0.55 + r * Math.cos((i * Math.PI) / 8), y, -d * 0.42 + r * Math.sin((i * Math.PI) / 8));
      for (let i = 0; i < 8; i++) {
        const out = pt(i + 0.5, 0, 1).sub(pt(i + 0.5, 0, 0));
        f.mass.poly([pt(i, H, 1.9), pt(i + 1, H, 1.9), pt(i + 1, H + 1.5, 1.9), pt(i, H + 1.5, 1.9)], i % 2 ? 0xa9743f : 0x94622f, out);
      }
      f.rect(w * 0.5, w * 0.98, H + 0.1, H + 0.95, 0.12, 0xf3f2ec);
    });
    f.block(w + 0.15, w + 0.7, 0.9, 1.6, 0, 0.5, 0xe8b93a);
  },
  climatiseur: (f, w) => f.block(w * 0.46, w * 0.46 + 0.85, 3.5, 4.1, 0, 0.32, 0xf1f1ee),
  velux: (f, w, _d, H) => {
    for (const u of [0.3, 0.62]) f.mass.poly([f.p(w * u, H + 0.72, -0.8), f.p(w * u + 0.9, H + 0.72, -0.8), f.p(w * u + 0.9, H + 1.24, -2), f.p(w * u, H + 1.24, -2)], 0x86a4b2, UP);
  },
  /** Lambrequin de bois blanc dentelé sous le pignon. */
  lambrequin: (f, w, _d, H) => {
    const half = w / 2 + 0.9;
    for (let i = -6; i < 6; i++) {
      const x = ((i + 0.5) * half) / 6;
      const y = H + 0.14 + 0.42 * (half - Math.abs(x)) - 0.25;
      f.shape([[w / 2 + x - 0.42, y - 0.02], [w / 2 + x + 0.42, y - 0.02], [w / 2 + x, y - 0.5]], 0.9, 0xf6f4ee);
    }
  },
  conduitInox: (f, w, d, H) => {
    f.mass.keep(() => {
      f.mass.tube(f.p(w * 0.35, H + 0.5, -d * 0.4), f.p(w * 0.35, H + 3.9, -d * 0.4), 0.17, 0xc6ccd0, 6);
      f.mass.add(new THREE.ConeGeometry(0.3, 0.25, 6), new THREE.Matrix4().setPosition(f.p(w * 0.35, H + 4.1, -d * 0.4)), 0xaab0b4);
    });
  },
  balconHaut: (f, w) => {
    balcon(f, w * 0.08, w * 0.45, 0.25 + 2 * 2.9, 1.1, 0x9aa0a4);
    f.block(w * 0.58, w, 0, 9.1, 0, 0.7, 0xeadfc4, 'rough');
    f.rect(w * 0.7, w * 0.88, 7, 8.4, 0.74, C.glass);
    f.rect(w * 0.7, w * 0.88, 4.1, 5.5, 0.74, C.glass);
  },
  /** Petite marquise vitrée, rosier grimpant rose. */
  rosier: (f, w) => {
    f.rect(w * 0.45, w * 0.55, 0.9, 3, 0.05, 0x8a8f92);
    f.mass.poly([f.p(w * 0.4, 3.25, 0), f.p(w * 0.6, 3.25, 0), f.p(w * 0.6, 3.05, 1), f.p(w * 0.4, 3.05, 1)], 0x9fb8c2, UP);
    for (const [u, y, r] of [[0.06, 1.2, 0.7], [0.1, 2.2, 0.65], [0.16, 3, 0.55], [0.9, 1, 0.6]] as const) f.mass.add(new THREE.IcosahedronGeometry(r, 0), new THREE.Matrix4().setPosition(f.p(w * u, y, 0.35)), y > 2 ? 0xe87fa8 : 0x5a8240);
    for (let i = 0; i < 9; i++) f.mass.add(new THREE.OctahedronGeometry(0.16, 0), new THREE.Matrix4().setPosition(f.p(w * 0.04 + (i % 3) * 0.55, 0.9 + i * 0.3, 0.95)), 0xf08ab4);
  },
});

/** Entrée du domaine : labour et lavandes clos de fil de fer, massifs fleuris, bancs, réverbères, rideau d'arbres au fond. */
function prairie(t: Bourg): void {
  const ok = (x: number, z: number, r: number): boolean => t.toTrack(x, z) > 8.2 + r && t.free(x, z, r) && !STREETS.some((s) => toPath(x, z, s.pts) < s.half + r);
  // parcelle de terre violacée en sillons, un rang de lavande sur deux
  for (let l = 17; l < 33; l += 2) for (let s = 388; s < 430; s += 6) {
    const [x, z] = t.at(s + 3, -l - 1);
    if (!ok(x, z, 2)) continue;
    t.drape([t.at(s, -l), t.at(s + 6, -l), t.at(s + 6, -l - 2), t.at(s, -l - 2)], 0.07, l % 4 === 1 ? 0x80636a : 0x6f5660);
    if (l % 4 === 1) for (const q of [1.5, 4.5]) {
      const [a, b] = t.at(s + q, -l - 1);
      t.bush(a, t.ground(a, b) + 0.3, b, 1.3, 0.5, 0.6, s % 12 ? 0x8d78b4 : 0x7c6aa2, 0);
    }
  }
  for (let s = 386; s < 432; s += 4) {
    const [x, z] = t.at(s, -16);
    if (ok(x, z, 0.3)) t.box(x, t.ground(x, z) + 0.5, z, 0.09, 1.1, 0.09, 0, 0x4a4038);
  }
  // massifs hauts le long de l'allée : genêt, graminées, érable pourpre, boules vertes
  const FLEURS = [0xb9a04a, 0x6f8a3e, 0xc7b36a, 0x5c2430, 0x7f9a46, 0xa98a4e, 0x4f6f34] as const;
  for (let k = 0; k < 46; k++) {
    const side = k % 3 ? -1 : 1;
    const [x, z] = t.at(374 + k * 1.35, side * (9.6 + ((k * 7) % 11) * 0.42));
    if (!ok(x, z, 0.6)) continue;
    const r = 0.7 + ((k * 5) % 7) * 0.11;
    t.bush(x, t.ground(x, z) + r * 0.55, z, r * 1.25, r, r, FLEURS[(k * 4) % 7], 0);
  }
  // bancs tournés vers l'allée, réverbères
  for (const [s, l] of [[384, -9.3], [404, -9.3], [424, -9.3], [394, 9.3], [414, 9.3]] as const) {
    const [x, z] = t.at(s, l);
    if (!ok(x, z, 0.2)) continue;
    const y = t.ground(x, z);
    t.box(x, y + 0.45, z, 0.5, 0.09, 1.9, t.yaw(s), 0xece8dc);
    const [bx, bz] = t.at(s, l + Math.sign(l) * 0.28);
    t.box(bx, y + 0.8, bz, 0.08, 0.5, 1.9, t.yaw(s), 0xe2ddce);
    for (const q of [-0.7, 0.7]) t.box(...((p: P2): [number, number, number] => [p[0], y + 0.2, p[1]])(t.at(s + q, l)), 0.4, 0.45, 0.1, t.yaw(s), 0x6a655c);
  }
  for (const [s, l] of [[378, -9], [398, 9], [418, -9], [436, 9]] as const) {
    const [x, z] = t.at(s, l);
    if (ok(x, z, 0.2)) t.lamps.push({ x, z, yaw: t.yaw(s) + (l > 0 ? Math.PI : 0) });
  }
  // arbre dans son bac de béton
  const [px, pz] = t.at(408, 15);
  if (ok(px, pz, 1.2)) {
    t.box(px, t.ground(px, pz) + 0.45, pz, 2.2, 0.95, 2.2, t.yaw(408), 0xbdb6ae);
    t.trees.push({ x: px, z: pz, s: 0.7, yaw: 1, color: 0xb9d48c });
  }
  // rideau de marronniers au fond
  for (const l of [-39, -46, 38, 45]) for (let s = 376; s < 446; s += 6.5) {
    const [x, z] = t.at(s + (l % 2) * 3, l);
    if (ok(x, z, 2)) t.trees.push({ x, z, s: 1.25 + ((s * 3) % 5) * 0.07, sy: 1.5, yaw: s, color: 0xa9c890 });
  }
}

/** Mobilier des rues relevé. */
export function* buildAnnexes(t: Bourg): Steps<void> {
  prairie(t);
  // îlot d'herbe à bordure claire, à l'entrée des places
  for (const [g, h, col] of [[0, 0.13, 0xcfcac0], [0.35, 0.16, 0x7fa646]] as const)
    t.drape(([[1054 + g, 8.6 + g], [1065 - g, 8.6 + g], [1063 - g, 15 - g], [1057 + g, 15 - g]] as const).map(([q, l]) => t.at(lieu(q), -l)), h, col);
  const V = (m: number, lat: number, h: number): THREE.Vector3 => t.atY(lieu(m), lat, h);
  const mur = (m: number, lat: number, l: number, toward = 0): Face => t.face(t.at(lieu(m), lat), t.at(lieu(m) + l, lat), t.at(lieu(m), toward), t.y(lieu(m)));

  yield;

  // ---- place à l'horloge ronde : dallage, bac de briquettes fleuri, mât à deux crosses, arceaux
  const sol = (a: number, b: number, l0: number, l1: number, c: number, dy: number): void => t.drape(([[a, l0], [b, l0], [b, l1], [a, l1]] as const).map(([m, l]) => t.at(lieu(m), l)), dy, c);
  // la place borde la grande rue au nord, derrière les deux chaussées qui s'y rejoignent
  const place = (m: number, l: number): P2 => t.at(lieu(m) + 5, l - 19);
  t.drape(([[893, -7.5], [905, -7.5], [905, -16], [893, -16]] as const).map(([m, l]) => place(m, l)), 0.07, 0xcbbfa9);
  const [bx, bz] = place(900, -10.6);
  const by = t.ground(bx, bz);
  const yaw = t.yaw(lieu(900));
  t.mass.keep(() => {
    t.box(bx, by + 0.35, bz, 2.8, 0.75, 7, yaw, 0xc2a07c);
    t.box(bx, by + 0.76, bz, 3, 0.1, 7.2, yaw, 0xdccfb2);
    for (let i = 0; i < 13; i++) {
      const [u, v] = [((i * 7) % 5) * 0.5 - 1, i * 0.52 - 3.1];
      const [x, z] = [bx + Math.cos(yaw) * u + Math.sin(yaw) * v, bz - Math.sin(yaw) * u + Math.cos(yaw) * v];
      if (i % 3 === 0) t.mass.add(new THREE.ConeGeometry(0.3, 1.1, 5), new THREE.Matrix4().makeRotationX(Math.PI).setPosition(x, by + 1.3, z), 0xb7b86a);
      else t.bush(x, by + 1, z, 0.42, 0.36, 0.42, [0x8b6bc0, 0xf4f1e6, 0x6f9440, 0xb58ad0][i % 4]);
    }
    // horloge, cadran des deux côtés
    const [hx, hz] = place(895.5, -8.6);
    const hy = t.ground(hx, hz);
    t.mass.tube(new THREE.Vector3(hx, hy, hz), new THREE.Vector3(hx, hy + 3.7, hz), 0.09, 0x2f4a44, 6);
    for (const k of [1, -1]) {
      const dir = t.atY(lieu(895.5) - 3 * k, -8.6 + 2.2, 0).sub(new THREE.Vector3(hx, t.y(lieu(895.5)), hz)).setY(0);
      const n = dir.normalize();
      const f = new Face(t.mass, new THREE.Vector3(hx, hy + 4.35, hz).addScaledVector(n, 0.12), new THREE.Vector3(n.z, 0, -n.x), n);
      const rond = (r: number, w: number, c: number): void => f.shape(Array.from({ length: 16 }, (_, i) => [r * Math.cos(i * 0.3927), r * Math.sin(i * 0.3927)] as const), w, c);
      rond(0.72, 0, 0x2f4a44);
      rond(0.6, 0.02, 0xf8f6ee);
      for (let i = 0; i < 12; i++) {
        const [c, s] = [Math.cos(i * 0.5236), Math.sin(i * 0.5236)];
        f.shape([[c * 0.46 - s * 0.03, s * 0.46 + c * 0.03], [c * 0.55 - s * 0.03, s * 0.55 + c * 0.03], [c * 0.55 + s * 0.03, s * 0.55 - c * 0.03], [c * 0.46 + s * 0.03, s * 0.46 - c * 0.03]], 0.03, 0x23282c);
      }
      f.shape([[-0.035, -0.06], [0.035, -0.06], [0.02, 0.45], [-0.02, 0.45]], 0.04, 0x23282c);
      f.shape([[-0.05, 0.04], [-0.05, -0.04], [0.32, 0.12], [0.3, 0.18]], 0.04, 0x23282c);
    }
    const [lx, lz] = place(904.5, -8.7);
    const ly = t.ground(lx, lz);
    t.mass.tube(new THREE.Vector3(lx, ly, lz), new THREE.Vector3(lx, ly + 7, lz), 0.09, 0x9aa1a6, 5, 0.06);
    for (const k of [1, -1]) {
      const e = new THREE.Vector3(lx + Math.sin(yaw) * 1.3 * k, ly + 7.2, lz + Math.cos(yaw) * 1.3 * k);
      t.mass.tube(new THREE.Vector3(lx, ly + 6.6, lz), e, 0.045, 0x9aa1a6, 4);
      t.box(e.x, e.y - 0.05, e.z, 0.3, 0.14, 0.6, yaw, 0xf1f0ea);
    }
  });
  for (let i = 0; i < 4; i++) {
    const f = t.face(place(892.5 + i * 0.9, -12.6), place(893.5 + i * 0.9, -12.6), t.at(lieu(895), 0), t.ground(...place(893, -12.6)));
    for (const u of [0, 0.7]) t.mass.tube(f.p(0.1, 0, u), f.p(0.1, 0.8, u), 0.03, 0x8b9298, 3);
    t.mass.tube(f.p(0.1, 0.8, 0), f.p(0.1, 0.8, 0.7), 0.03, 0x8b9298, 3);
  }
  yield;

  // ---- trottoir de la grande rue : bancs de pierre, conteneur à verre, croix de Saint-André, abribus
  sol(912, 941, -7, -11.2, 0xb9a594, 0.06);
  for (const m of [938.5, 957.6, 961.5]) {
    const [x, z] = t.at(lieu(m), -8.3);
    t.box(x, t.ground(x, z) + 0.28, z, 0.7, 0.6, 1.9, t.yaw(lieu(m)), 0xd9cfb8);
  }
  {
    const [x, z] = t.at(lieu(966), -8.6);
    t.mass.add(new THREE.SphereGeometry(0.95, 8, 5), new THREE.Matrix4().makeScale(1, 1.05, 1).setPosition(x, t.ground(x, z) + 1, z), 0x4a5055);
    for (let m = 969; m < 977; m += 2) {
      const f = mur(m, -7.05, 1.7);
      for (const [a, b] of [[[0, 0.1], [1.6, 1]], [[0, 1], [1.6, 0.1]], [[0, 1], [1.6, 1]]] as const) t.mass.tube(f.p(a[0], a[1]), f.p(b[0], b[1]), 0.03, 0x8b9298, 3);
      for (const u of [0, 1.6]) t.mass.tube(f.p(u, 0), f.p(u, 1.05), 0.04, 0x8b9298, 4);
    }
    // abribus vitré
    const f = mur(979, -8.9, 4.4);
    t.mass.keep(() => {
      f.block(-0.2, 4.6, 2.5, 2.66, -0.3, 1.5, 0x4a5055, 'none', true);
      f.rect(0, 3.1, 0.3, 2.4, 0, 0xa9c4cc);
      f.block(3.2, 4.4, 0.3, 2.3, -0.1, 0.1, 0xc2382f, 'none', true);
      for (const u of [0, 3.1, 4.4]) f.block(u, u + 0.08, 0, 2.5, -0.06, 0.04, 0x4a5055);
      f.block(0.3, 2.8, 0.4, 0.5, 0, 0.45, 0x8a6442);
    });
  }
  // ---- au fond de la voie privée : long immeuble blanc
  {
    const s = lieu(958);
    const f = t.face(t.at(s - 13, -33), t.at(s + 13, -33), t.at(s, 0), t.ground(...t.at(s, -33)) - 0.3);
    const poly = [f.p(0, 0), f.p(26, 0), f.p(26, 0, -10), f.p(0, 0, -10)].map((p) => [p.x, p.z] as P2);
    t.claim(poly);
    t.releve.push(poly);
    t.mass.keep(() => {
      for (const [g, l] of [[f, 26], [f.side(26, 1), 10], [f.side(0, -1), 10]] as const) {
        g.rect(0, l, 0, 12, 0, 0xeeece4, 'rough');
        for (let k = 0; k < 4; k++) g.rect(1, l - 1, 1 + k * 2.9, 2.5 + k * 2.9, 0.05, 0x6a7a84);
        for (let u = 2.6; u < l - 1; u += 2.9) g.rect(u, u + 1.1, 1, 11.2, 0.07, 0xeeece4);
      }
      f.block(-0.2, 26.2, 12, 12.4, -10.2, 0.2, 0xcfccc2, 'none', true);
    });
  }
  yield;

  // ---- immeuble neuf : deux arbres aux fûts gainés de rouge, massifs de pierre, totem muet
  for (const m of [998, 1012]) {
    const [x, z] = t.at(lieu(m), 8.1);
    const y = t.ground(x, z);
    t.mass.keep(() => t.mass.tube(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + 3.6, z), 0.26, 0xb93a30, 6, 0.22));
    t.trees.push({ x, z, y: y + 0.6, s: 1.05, sy: 1.25, yaw: m, color: 0xe6f0c8 });
  }
  {
    const [x, z] = t.at(lieu(1044), 9.2);
    const y = t.ground(x, z);
    t.mass.keep(() => {
      t.box(x, y + 2.6, z, 0.28, 5.2, 0.28, 0, 0x2f4a3c);
      const n = t.atY(lieu(1030), 2, 0).sub(new THREE.Vector3(x, 0, z)).setY(0).normalize();
      const f = new Face(t.mass, new THREE.Vector3(x, y + 5.9, z), new THREE.Vector3(n.z, 0, -n.x), n);
      f.block(-1.1, 1.1, -1.1, 1.1, -0.15, 0.15, 0xf4f3ee, 'none', true);
      f.shape([[-0.8, -0.7], [0.8, -0.7], [0, 0.8]], 0.17, 0x2f5fae);
      f.shape([[-0.4, -0.5], [0.8, -0.7], [0.2, 0.35]], 0.18, 0xcf3a30);
    });
  }
  // ---- dernier carrefour : haut pilier de pierre du chemin de gravier, bornes rouges, boîtes aux lettres
  {
    const f = mur(1371.2, -LIGNE, 2);
    t.mass.keep(() => {
      f.block(0, 0.9, 0, 2.5, -0.9, 0, 0x9a9284, 'rubble');
      f.block(-0.08, 0.98, 2.5, 2.68, -0.98, 0.08, 0xb0a793);
    });
  }
  for (const [m, lat] of [[1416.5, -6.95], [1058, -8.2], [329, 6.95]] as const) {
    const p = t.atY(degage(t, lat > 0 ? 1 : -1, lieu(m), Math.abs(lat), 0.3), lat, 0);
    t.mass.tube(p, p.clone().setY(p.y + 0.75), 0.13, 0xcf2e2a, 6);
    t.box(p.x, p.y + 0.8, p.z, 0.36, 0.14, 0.2, 0, 0xcf2e2a);
  }
  // poteau habillé de lierre à la fourche
  {
    const p = V(333, -8.6, 0);
    t.mass.tube(p, p.clone().setY(p.y + 7.5), 0.55, 0x3a5530, 6, 0.28);
  }
}
