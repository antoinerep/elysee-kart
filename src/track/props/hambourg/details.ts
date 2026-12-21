/**
 * Hambourg — props de « détails locaux » (retour product owner : « des détails sur les villes »).
 *
 *  - stands de Fischbrötchen (cabane rouge/blanc + petit pain au hareng géant sur le toit) ;
 *  - étals du Fischmarkt du dimanche devant les Landungsbrücken (bâches rayées, caisses de poisson,
 *    cageots de fruits, anguilles fumées pendues) ;
 *  - kiosque de boulangerie avec Franzbrötchen en vitrine (et un géant en enseigne) ;
 *  - Strandkörbe (fauteuils de plage en osier à capote rayée) sur la berge du port ;
 *  - Barkassen (bateaux de port bas, coque noire, rouf blanc) qui tournent lentement sur l'eau ;
 *  - mouettes qui planent en cercle au-dessus des quais.
 *
 * Aucun texte, aucune marque. Pas de collision (rien n'est ajouté à `movingObstacles`).
 *
 * Draw calls : 3 — props statiques fusionnés (1, matériau `structure`) · Barkassen (1, instancié) ·
 * mouettes (1, instancié). Animations sans allocation (objets temporaires de module).
 *
 * Le placement est générique (`Occupancy` + `Placer`) : la grille d'occupation est rastérisée depuis
 * le décor existant, puis chaque prop au sol vérifie que son empreinte est libre et à
 * |latéral| ≥ W + marge (donc toujours derrière le mur, jamais sur la chaussée).
 * À FACTORISER (candidat pour TrackBuilder) : `Occupancy`, `Placer` — réutilisés par Rome.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { PropKit, inRect, type Rect } from './kit';

// ===================================================================================== Placement

/** Grille d'occupation 2D (cellules de `cell` m) du décor déjà posé. */
export class Occupancy {
  readonly nx: number;
  readonly nz: number;
  private readonly grid: Uint8Array;

  constructor(
    readonly x0: number,
    readonly z0: number,
    x1: number,
    z1: number,
    readonly cell = 1,
  ) {
    this.nx = Math.max(1, Math.ceil((x1 - x0) / cell));
    this.nz = Math.max(1, Math.ceil((z1 - z0) / cell));
    this.grid = new Uint8Array(this.nx * this.nz);
  }

  markBox(minX: number, minZ: number, maxX: number, maxZ: number): void {
    const i0 = Math.max(0, Math.floor((minX - this.x0) / this.cell));
    const i1 = Math.min(this.nx - 1, Math.floor((maxX - this.x0) / this.cell));
    const j0 = Math.max(0, Math.floor((minZ - this.z0) / this.cell));
    const j1 = Math.min(this.nz - 1, Math.floor((maxZ - this.z0) / this.cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.grid[j * this.nx + i] = 1;
  }

  occupied(x: number, z: number): boolean {
    const i = Math.floor((x - this.x0) / this.cell);
    const j = Math.floor((z - this.z0) / this.cell);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return false;
    return this.grid[j * this.nx + i] === 1;
  }
}

const _box = new THREE.Box3();
const _mi = new THREE.Matrix4();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

/**
 * Rastérise (boîtes englobantes XZ) tout ce qui, dans `root`, dépasse `minY` : triangles des
 * maillages, boîtes transformées des instances. Les sols/eaux plats sous `minY` sont ignorés.
 */
export function buildOccupancy(root: THREE.Object3D, bounds: Rect, minY: number, cell = 1): Occupancy {
  const occ = new Occupancy(bounds.x0, bounds.z0, bounds.x1, bounds.z1, cell);
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry as THREE.BufferGeometry;
    const pos = g.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;
    if (o instanceof THREE.InstancedMesh) {
      if (!g.boundingBox) g.computeBoundingBox();
      const bb = g.boundingBox as THREE.Box3;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, _mi);
        _mi.premultiply(o.matrixWorld);
        _box.copy(bb).applyMatrix4(_mi);
        if (_box.max.y < minY) continue;
        occ.markBox(_box.min.x, _box.min.z, _box.max.x, _box.max.z);
      }
      return;
    }
    const idx = g.index;
    const triCount = (idx ? idx.count : pos.count) / 3;
    const mw = o.matrixWorld;
    for (let t = 0; t < triCount; t++) {
      const ia = idx ? idx.getX(t * 3) : t * 3;
      const ib = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const ic = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      _a.fromBufferAttribute(pos, ia).applyMatrix4(mw);
      _b.fromBufferAttribute(pos, ib).applyMatrix4(mw);
      _c.fromBufferAttribute(pos, ic).applyMatrix4(mw);
      if (Math.max(_a.y, _b.y, _c.y) < minY) continue;
      occ.markBox(Math.min(_a.x, _b.x, _c.x), Math.min(_a.z, _b.z, _c.z), Math.max(_a.x, _b.x, _c.x), Math.max(_a.z, _b.z, _c.z));
    }
  });
  return occ;
}

/** Empreinte au sol d'un prop posé (exposée pour les tests : jamais sur la chaussée). */
export interface Footprint {
  kind: string;
  x: number;
  z: number;
  /** Demi-diagonale de l'empreinte (m). */
  radius: number;
  y: number;
}

export interface Spot {
  x: number;
  z: number;
  /** Rotation Y : le +Z local du prop regarde la piste. */
  ry: number;
  /** Abscisse curviligne (m) du pied sur la spline. */
  s: number;
  /** Tangente horizontale de la piste au pied. */
  tx: number;
  tz: number;
}

/** Pose sûre de props au sol : hors chaussée, hors murs, hors décor existant, hors eau. */
export class Placer {
  readonly footprints: Footprint[] = [];
  private readonly fp = new THREE.Vector3();
  private readonly ft = new THREE.Vector3();
  private readonly fr = new THREE.Vector3();

  constructor(
    readonly track: BuiltTrack,
    readonly occ: Occupancy,
    /** Marge minimale au-delà du mur (m) pour tout point de l'empreinte. */
    readonly wallMargin: number,
    readonly blocked: (x: number, z: number) => boolean = () => false,
  ) {}

  /** Rectangle w (x local) × d (z local) centré en (x, z), orienté ry : libre ? */
  fits(x: number, z: number, w: number, d: number, ry: number): boolean {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const W = this.track.wallHalfWidth;
    const nu = Math.max(1, Math.ceil(w / 0.7));
    const nv = Math.max(1, Math.ceil(d / 0.7));
    for (let i = 0; i <= nu; i++) {
      for (let j = 0; j <= nv; j++) {
        const a = -w / 2 + (w * i) / nu;
        const b = -d / 2 + (d * j) / nv;
        // x local = (cos, 0, −sin), z local = (sin, 0, cos)
        const px = x + a * c + b * s;
        const pz = z - a * s + b * c;
        if (this.occ.occupied(px, pz)) return false;
        if (this.blocked(px, pz)) return false;
        if (Math.abs(this.track.spline.lateralOf(px, pz)) < W + this.wallMargin) return false;
      }
    }
    return true;
  }

  /** Réserve l'empreinte (+ marge) et l'enregistre. */
  claim(kind: string, x: number, z: number, w: number, d: number, ry: number, y: number, pad = 0.4): void {
    const c = Math.abs(Math.cos(ry));
    const s = Math.abs(Math.sin(ry));
    const hx = (w * c + d * s) / 2 + pad;
    const hz = (w * s + d * c) / 2 + pad;
    this.occ.markBox(x - hx, z - hz, x + hx, z + hz);
    this.footprints.push({ kind, x, z, radius: Math.hypot(w, d) / 2, y });
  }

  /** Repère au bord de piste (abscisse s, latéral signé lat), +Z local tourné vers la piste. */
  spotAt(s: number, lat: number, out: Spot): Spot {
    const sp = this.track.spline;
    sp.frameAt(((s % sp.length) + sp.length) % sp.length, this.fp, this.ft, this.fr);
    out.x = this.fp.x + this.fr.x * lat;
    out.z = this.fp.z + this.fr.z * lat;
    const sg = lat >= 0 ? -1 : 1;
    out.ry = Math.atan2(this.fr.x * sg, this.fr.z * sg);
    out.s = s;
    out.tx = this.ft.x;
    out.tz = this.ft.z;
    return out;
  }

  /**
   * Cherche le premier emplacement libre entre s0 et s1 (pas `step`), du côté `side`, en essayant
   * les retraits `lats` (m au-delà du mur W) du bord de l'empreinte côté piste. Empreinte w (x local)
   * × d (z local). Par défaut le +Z local regarde la piste ; `alongTrack` : le +Z local suit la
   * tangente (voitures garées en long), la profondeur côté piste est alors w.
   */
  search(s0: number, s1: number, step: number, side: number, lats: number[], w: number, d: number, alongTrack = false): Spot | null {
    const out: Spot = { x: 0, z: 0, ry: 0, s: 0, tx: 0, tz: 1 };
    for (let s = s0; s <= s1; s += step) {
      for (const l of lats) {
        const depth = alongTrack ? w : d;
        this.spotAt(s, side * (this.track.wallHalfWidth + l + depth / 2), out);
        const ry = alongTrack ? Math.atan2(out.tx, out.tz) : out.ry;
        if (this.fits(out.x, out.z, w, d, ry)) {
          out.ry = ry;
          return out;
        }
      }
    }
    return null;
  }

  /** Hauteur du sol visuel en (x, z). */
  groundY(x: number, z: number): number {
    return this.track.spline.terrainHeight(x, z);
  }
}

/** Matrice de placement monde (position + rotation Y). */
export function placeAt(x: number, y: number, z: number, ry: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  return out.makeRotationY(ry).setPosition(x, y, z);
}

/** Nombre de triangles d'un maillage (instances comprises). */
export function meshTriangles(m: THREE.Mesh): number {
  const g = m.geometry as THREE.BufferGeometry;
  const tri = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  return tri * (m instanceof THREE.InstancedMesh ? m.count : 1);
}

// ===================================================================================== Palette

const C = {
  wood: 0x8a5a3b,
  woodDark: 0x5e3b26,
  red: 0xc8102e,
  white: 0xf4f6f8,
  navy: 0x1f3550,
  blue: 0x2e6fb7,
  green: 0x3f8f5a,
  bun: 0xd9a35b,
  bunDark: 0xb7793a,
  herring: 0x9fb4c2,
  herringBack: 0x4d6678,
  lettuce: 0x7cbf4a,
  onion: 0xf0e6f0,
  ice: 0xe8f1f4,
  orange: 0xf08a24,
  apple: 0xd8432f,
  banana: 0xf2d13a,
  eel: 0x7a5a2e,
  glass: 0x9cc3da,
  pastry: 0xc98a3e,
  pastryDark: 0x8e5426,
  sugar: 0xf3e1c0,
  wicker: 0xd8c08a,
  sand: 0xe3cf9e,
  hull: 0x1d2228,
  deck: 0x8a5a3b,
  roof: 0xf2f0ea,
  window: 0x2a3440,
  gull: 0xf7f7f2,
  gullGrey: 0xa9b3ba,
  beak: 0xf2b134,
  pavement: 0x8a8174,
} as const;

// ===================================================================================== Props

/** Stand de Fischbrötchen : origine au sol, +Z = comptoir (face au public). ≈ 3,6 × 2,6 m. */
function fischbroetchenStand(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, 0, 3.6, 2.5, 2.4, C.white, 0, m);
  for (let i = 0; i < 6; i++) k.box(-1.5 + i * 0.6, 0, 1.21, 0.3, 1.0, 0.02, C.red, 0, m); // planches peintes
  k.box(0, 1.0, 1.15, 3.2, 1.1, 0.12, C.window, 0, m); // ouverture
  k.box(0, 1.0, 1.35, 3.6, 0.12, 0.5, C.wood, 0, m); // comptoir
  // auvent rayé rouge/blanc
  for (let i = 0; i < 6; i++) k.prim('box', -1.5 + i * 0.6, 2.42, 1.75, 0.6, 0.08, 1.2, i % 2 === 0 ? C.red : C.white, 0, m, -0.35);
  k.box(0, 2.5, 0, 3.8, 0.18, 2.6, C.red, 0, m); // toit
  // petit pain au hareng géant (enseigne) : pain, salade, hareng, oignons, pain
  k.prim('cyl8', 0, 2.86, 0, 1.3, 0.35, 0.55, C.bunDark, 0, m);
  k.prim('box', 0, 3.08, 0, 2.7, 0.1, 1.0, C.lettuce, 0, m);
  k.prim('cone8', 0, 3.3, 0, 0.3, 3.0, 0.28, C.herring, 0, m, 0, Math.PI / 2); // corps (tête vers +X)
  k.prim('cone4', -1.65, 3.3, 0, 0.32, 0.4, 0.1, C.herringBack, 0, m, 0, -Math.PI / 2); // queue
  for (const x of [-0.4, 0.15, 0.6]) k.prim('torus', x, 3.5, 0.2, 0.22, 0.22, 1.5, C.onion, 0, m, Math.PI / 2);
  k.prim('dome', 0, 3.5, 0, 1.3, 0.5, 0.55, C.bun, 0, m);
  // mange-debout
  k.cyl(1.2, 0, 1.9, 0.08, 1.05, C.navy, m, 6);
  k.cyl(1.2, 1.05, 1.9, 0.4, 0.06, C.white, m, 8);
}

/** Étal du Fischmarkt : tréteaux + bâche rayée. Origine au sol, +Z = côté clients. 4,4 × 2,8 m. */
function marketStall(k: PropKit, m: THREE.Matrix4, variant: number): void {
  const stripe = variant % 3 === 0 ? C.blue : variant % 3 === 1 ? C.green : C.red;
  for (const x of [-2, 2]) for (const z of [-1.2, 1.2]) k.box(x, 0, z, 0.1, 2.6, 0.1, C.white, 0, m);
  for (let i = 0; i < 6; i++) k.prim('box', -1.85 + i * 0.74, 2.75, 0, 0.74, 0.1, 2.9, i % 2 === 0 ? stripe : C.white, 0, m, 0.12);
  k.box(0, 0.8, 0.5, 4.0, 0.12, 1.3, C.woodDark, 0, m); // table
  if (variant % 2 === 0) {
    // poissonnier : caisses de glace pilée + poissons
    for (const x of [-1.4, 0, 1.4]) {
      k.box(x, 0.92, 0.5, 1.2, 0.22, 1.0, C.ice, 0, m);
      for (let f = 0; f < 3; f++) k.prim('cone4', x - 0.3 + f * 0.3, 1.2, 0.5, 0.12, 0.8, 0.12, f === 1 ? C.orange : C.herring, 0, m, Math.PI / 2);
    }
    // anguilles fumées pendues
    for (let i = 0; i < 5; i++) k.box(-1.6 + i * 0.8, 1.6, 1.15, 0.08, 0.9, 0.08, C.eel, 0, m);
  } else {
    // primeur : cageots de fruits
    const fruits = [C.orange, C.apple, C.banana, C.lettuce];
    for (let i = 0; i < 4; i++) {
      const x = -1.5 + i;
      k.box(x, 0.92, 0.5, 0.9, 0.3, 0.9, C.wood, 0, m);
      for (let f = 0; f < 4; f++) k.dome(x - 0.2 + (f % 2) * 0.4, 1.22, 0.3 + Math.floor(f / 2) * 0.4, 0.2, 0.2, fruits[i], m);
    }
  }
  k.box(-1.4, 0, -0.8, 0.8, 0.6, 0.8, C.wood, 0, m); // cageots empilés
  k.box(-1.4, 0.6, -0.8, 0.8, 0.6, 0.8, C.wood, 0.3, m);
}

/** Franzbrötchen : spirale feuilletée (deux tores aplatis + bosse sucrée). Origine = base. */
function franzbroetchen(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, s: number): void {
  k.prim('cyl8', x, y + 0.08 * s, z, 0.42 * s, 0.16 * s, 0.32 * s, C.pastry, 0, m);
  k.prim('torus', x, y + 0.18 * s, z, 0.3 * s, 0.24 * s, 1.5 * s, C.pastryDark, 0, m, Math.PI / 2);
  k.prim('torus', x, y + 0.2 * s, z, 0.16 * s, 0.13 * s, 1.5 * s, C.pastryDark, 0.3, m, Math.PI / 2);
  k.prim('dome', x, y + 0.16 * s, z, 0.2 * s, 0.1 * s, 0.16 * s, C.sugar, 0, m);
}

/** Kiosque de boulangerie (brique, vitrine) : origine au sol, +Z = vitrine. 4 × 2,4 m. */
function bakeryKiosk(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0, 0, 4.0, 2.9, 2.2, 0xa5452f, 0, m);
  k.box(0, 0, 1.12, 3.4, 0.9, 0.06, 0x6e241b, 0, m);
  k.box(0, 0.9, 1.12, 3.4, 1.4, 0.05, C.glass, 0, m); // vitrine
  // étagères avec Franzbrötchen
  for (const yy of [0.95, 1.55]) {
    k.box(0, yy, 1.0, 3.2, 0.06, 0.5, C.wood, 0, m);
    for (let i = 0; i < 6; i++) {
      // petits Franzbrötchen de vitrine : galette + bosse sucrée (la spirale est réservée à l'enseigne)
      const x = -1.3 + i * 0.52;
      k.prim('cyl6', x, yy + 0.1, 1.05, 0.22, 0.09, 0.17, C.pastry, i * 0.7, m);
      k.prim('cone4', x, yy + 0.18, 1.05, 0.15, 0.07, 0.12, C.pastryDark, i * 0.7, m);
    }
  }
  // marquise blanc/bleu + bandeau
  for (let i = 0; i < 6; i++) k.prim('box', -1.75 + i * 0.7, 2.6, 1.55, 0.7, 0.07, 1.0, i % 2 === 0 ? C.blue : C.white, 0, m, -0.3);
  k.box(0, 2.9, 0, 4.2, 0.25, 2.4, 0x6e241b, 0, m);
  franzbroetchen(k, m, 0, 3.15, 0, 3.2); // enseigne géante
}

/** Strandkorb : base en osier, dossier haut, capote rayée. Origine au sol, +Z = ouverture. */
function strandkorb(k: PropKit, m: THREE.Matrix4, stripe: number): void {
  k.box(0, 0, 0, 1.3, 0.5, 0.9, C.wicker, 0, m); // repose-pieds/coffre
  k.box(0, 0.5, -0.2, 1.3, 0.12, 0.6, C.white, 0, m); // coussin
  k.box(0, 0.5, -0.47, 1.3, 1.1, 0.16, C.wicker, 0, m); // dossier
  for (const x of [-0.6, 0.6]) k.box(x, 0.5, -0.15, 0.12, 0.55, 0.7, C.wicker, 0, m); // accoudoirs
  // capote : demi-cylindre rayé
  for (let i = 0; i < 5; i++) {
    const x = -0.52 + i * 0.26;
    k.prim('cyl8', x, 1.6, -0.2, 0.36, 0.26, 0.36, i % 2 === 0 ? stripe : C.white, 0, m, 0, Math.PI / 2);
  }
  k.box(0, 1.2, -0.2, 1.3, 0.4, 0.75, stripe, 0, m);
}

// ===================================================================================== Géométries instanciées

/** Barkasse (bateau de port bas) : coque noire, liston rouge, rouf blanc, origine à la ligne d'eau, +Z = proue. */
function barkasseGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const I = new THREE.Matrix4();
  k.box(0, -0.6, 0, 3.4, 1.2, 12, C.hull, 0, I);
  k.prim('cone4', 0, -0.6, 7.2, 1.7, 2.4, 0.6, C.hull, 0, I, Math.PI / 2); // proue
  k.box(0, 0.6, 0, 3.5, 0.18, 12.1, C.red, 0, I); // liston
  k.box(0, 0.6, 0, 3.2, 0.05, 11.6, C.deck, 0, I); // pont
  k.box(0, 0.65, -0.8, 2.7, 1.1, 7.2, C.roof, 0, I); // rouf
  for (const sx of [-1, 1]) k.box(sx * 1.36, 1.0, -0.8, 0.04, 0.5, 6.6, C.window, 0, I); // fenêtres
  k.box(0, 1.75, -0.8, 2.9, 0.1, 7.6, C.roof, 0, I); // toit
  k.box(0, 1.85, 2.4, 1.4, 0.6, 1.0, C.window, 0, I); // poste de barre
  k.cyl(0, 1.85, -4.0, 0.08, 1.4, C.woodDark, I, 6); // mât de pavillon
  k.box(0.35, 2.85, -4.0, 0.7, 0.4, 0.03, C.red, 0, I);
  return k.build();
}

/** Mouette : corps blanc, ailes en V gris clair à bouts sombres, bec jaune. +Z = tête. */
function gullGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const I = new THREE.Matrix4();
  k.prim('cone8', 0, 0, 0.1, 0.16, 0.7, 0.16, C.gull, 0, I, Math.PI / 2);
  k.prim('cone4', 0, 0, -0.35, 0.1, 0.3, 0.1, C.gull, 0, I, -Math.PI / 2);
  k.prim('cone4', 0, 0, 0.5, 0.04, 0.14, 0.04, C.beak, 0, I, Math.PI / 2);
  for (const sx of [-1, 1]) {
    k.prim('box', sx * 0.42, 0.1, 0.02, 0.7, 0.03, 0.26, C.gullGrey, 0, I, 0, sx * 0.3);
    k.prim('box', sx * 0.9, 0.2, -0.02, 0.32, 0.03, 0.18, 0x3a3f44, 0, I, 0, sx * 0.2);
  }
  return k.build();
}

function instanced(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
  mesh.name = name;
  mesh.count = count;
  mesh.frustumCulled = false; // instances animées : la sphère englobante n'est pas recalculée
  const white = new THREE.Color(0xffffff);
  for (let i = 0; i < count; i++) mesh.setColorAt(i, white);
  return mesh;
}

// ===================================================================================== Assemblage

export interface HambourgDetailsInput {
  water: Rect[];
  waterY: number;
  rand: () => number;
}

interface BoatPath {
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  /** Vitesse angulaire (rad/s, signe = sens de rotation). */
  w: number;
  phase: number;
}

interface GullPath {
  cx: number;
  cz: number;
  y: number;
  r: number;
  w: number;
  phase: number;
}

export interface HambourgDetails {
  root: THREE.Group;
  /** Props au sol posés (pour les tests : jamais sur la chaussée). */
  footprints: Footprint[];
  boats: THREE.InstancedMesh;
  gulls: THREE.InstancedMesh;
  boatPaths: ReadonlyArray<Readonly<BoatPath>>;
  stats: { drawCalls: number; triangles: number; stands: number; stalls: number; bakeries: number; strandkoerbe: number; boats: number; gulls: number };
  /** Animation (appelée par l'updater de la piste ; sans allocation). */
  update(time: number): void;
}

/** Barkassen : ellipses lentes (≈ 4 m/s) dans le port (départ) et sur l'Elbe (port à conteneurs). */
const BOAT_PATHS: BoatPath[] = [
  // Bassin de HafenCity, au large de l'Elbphilharmonie (v2 : le bâtiment est en (134, −112)).
  { cx: 180, cz: -188, rx: 80, rz: 18, w: 4 / 47, phase: 0 },
  { cx: 180, cz: -188, rx: 80, rz: 18, w: 4 / 47, phase: Math.PI },
  { cx: -235, cz: 455, rx: 85, rz: 9, w: -4 / 47, phase: 0.6 },
  { cx: -235, cz: 455, rx: 85, rz: 9, w: -4 / 47, phase: 0.6 + Math.PI },
];
/** Vols de mouettes : (centre, altitude, rayon, nombre). */
const GULL_FLOCKS: Array<{ x: number; z: number; y: number; r: number; n: number }> = [
  { x: 40, z: 352, y: 17, r: 22, n: 6 },
  { x: 70, z: -32, y: 13, r: 18, n: 5 },
  { x: -235, z: 398, y: 24, r: 30, n: 5 },
  { x: 150, z: 112, y: 15, r: 14, n: 4 },
];

const _o = new THREE.Object3D();
/** Strandkörbe agrandis pour rester lisibles à vitesse de course. */
const STRANDKORB_SCALE = new THREE.Vector3(1.25, 1.25, 1.25);

export function buildHambourgDetails(track: BuiltTrack, inp: HambourgDetailsInput): HambourgDetails {
  const sp = track.spline;
  const L = track.length;
  const rand = inp.rand;
  const bounds: Rect = { x0: -520, x1: 320, z0: -170, z1: 520 };
  const occ = buildOccupancy(track.decor, bounds, 0.35);
  // Obstacles fixes et mobiles (cavaliers, pieds de portique) : rayon de sécurité de 22 m.
  const obstacles = track.movingObstacles ?? [];
  const blocked = (x: number, z: number): boolean => {
    for (const r of inp.water) if (inRect(r, x, z, 1)) return true;
    for (const o of obstacles) if ((o.position.x - x) ** 2 + (o.position.z - z) ** 2 < 22 * 22) return true;
    return false;
  };
  const placer = new Placer(track, occ, 0.6, blocked);
  const kit = new PropKit();
  const m = new THREE.Matrix4();
  const _p = new THREE.Vector3();
  const sAt = (x: number, z: number): number => sp.project(_p.set(x, 0, z)).t * L;

  /** Socle de pavés sous un prop posé sur le talus (y = point le plus haut de l'empreinte). */
  const site = (kind: string, x: number, z: number, w: number, d: number, ry: number): number => {
    let yMax = -Infinity;
    let yMin = Infinity;
    for (const [a, b] of [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
      [0, 0],
    ]) {
      const px = x + a * Math.cos(ry) + b * Math.sin(ry);
      const pz = z - a * Math.sin(ry) + b * Math.cos(ry);
      const h = placer.groundY(px, pz);
      yMax = Math.max(yMax, h);
      yMin = Math.min(yMin, h);
    }
    const y = yMax + 0.05;
    kit.box(0, yMin - 0.3, 0, w + 0.4, y - yMin + 0.3, d + 0.4, C.pavement, 0, placeAt(x, 0, z, ry, m));
    placer.claim(kind, x, z, w, d, ry, y);
    return y;
  };

  // ---------------------------------------------------------------- Fischmarkt + Fischbrötchen (Landungsbrücken)
  let stalls = 0;
  let stands = 0;
  {
    const s0 = sAt(96, 320);
    const s1 = sAt(-20, 320);
    // Les Landungsbrücken sont du côté de l'Elbe : signe du latéral d'un point au nord du tracé.
    const side = Math.sign(sp.lateralOf(40, 345)) || -1;
    const spot: Spot = { x: 0, z: 0, ry: 0, s: 0, tx: 0, tz: 1 };
    let s = s0;
    let k = 0;
    while (s < s1 && stalls + stands < 12) {
      const isStand = k % 5 === 2;
      const w = isStand ? 3.8 : 4.6;
      const d = isStand ? 4.8 : 3.0;
      let placed = false;
      for (const l of [3.2, 5, 7]) {
        placer.spotAt(s + w / 2, side * (track.wallHalfWidth + l + d / 2), spot);
        if (!placer.fits(spot.x, spot.z, w, d, spot.ry)) continue;
        const y = site(isStand ? 'fischbroetchen' : 'fischmarkt', spot.x, spot.z, w, d, spot.ry);
        placeAt(spot.x, y, spot.z, spot.ry, m);
        if (isStand) {
          fischbroetchenStand(kit, m);
          stands++;
        } else {
          marketStall(kit, m, stalls);
          stalls++;
        }
        placed = true;
        break;
      }
      k++;
      s += placed ? w + 1.2 : 3;
    }
  }

  // ---------------------------------------------------------------- Départ : stand, Strandkörbe, boulangerie
  let strandkoerbe = 0;
  let bakeries = 0;
  {
    const harbourSide = Math.sign(sp.lateralOf(60, -30)) || 1;
    const sA = sAt(5, 0);
    const sB = sAt(92, 0);
    // Stand de Fischbrötchen côté port
    const st = placer.search(sA + 18, sB, 4, harbourSide, [3, 6, 9], 3.8, 4.8);
    if (st) {
      const y = site('fischbroetchen', st.x, st.z, 3.8, 4.8, st.ry);
      fischbroetchenStand(kit, placeAt(st.x, y, st.z, st.ry, m));
      stands++;
    }
    // Strandkörbe sur la berge du port (dos à la piste, face à l'eau), sur un banc de sable
    const stripes = [C.blue, C.red, C.green, C.blue, 0xf2c230, C.red, C.blue, C.green];
    const spot: Spot = { x: 0, z: 0, ry: 0, s: 0, tx: 0, tz: 1 };
    const beachLat = harbourSide * (track.wallHalfWidth + 21);
    let first: Spot | null = null;
    let last: Spot | null = null;
    for (let s = sAt(74, 0); s < sB + 60 && strandkoerbe < 8; s += 3.1) {
      placer.spotAt(s, beachLat, spot);
      const ry = spot.ry + Math.PI + (rand() - 0.5) * 0.4; // ouverture vers l'eau
      if (!placer.fits(spot.x, spot.z, 2.4, 2.0, ry)) continue;
      const y = placer.groundY(spot.x, spot.z);
      placer.claim('strandkorb', spot.x, spot.z, 2.4, 2.0, ry, y);
      strandkorb(kit, placeAt(spot.x, y + 0.05, spot.z, ry, m).scale(STRANDKORB_SCALE), stripes[strandkoerbe % stripes.length]);
      if (!first) first = { ...spot };
      last = { ...spot };
      strandkoerbe++;
    }
    if (first && last) {
      // banc de sable continu sous la rangée
      const cx = (first.x + last.x) / 2;
      const cz = (first.z + last.z) / 2;
      const len = Math.hypot(last.x - first.x, last.z - first.z) + 4.5;
      const y = placer.groundY(cx, cz);
      kit.box(0, y - 0.25, 0, len, 0.3, 4.2, C.sand, 0, placeAt(cx, 0, cz, Math.atan2(last.z - first.z, first.x - last.x) + Math.PI, m));
    }
    // Boulangerie : Reeperbahn d'abord, sinon autour de la ligne de départ
    const tries: Array<[number, number, number]> = [
      [sAt(-300, -10), sAt(-90, -3), 1],
      [sAt(-300, -10), sAt(-90, -3), -1],
      [sA, sB, -harbourSide],
      [sA, sB, harbourSide],
    ];
    for (const [a, b, side] of tries) {
      if (bakeries >= 1) break;
      const bk = placer.search(a, b, 5, side, [0.8, 2, 4, 7], 4.2, 4.2);
      if (!bk) continue;
      const y = site('baeckerei', bk.x, bk.z, 4.2, 4.2, bk.ry);
      bakeryKiosk(kit, placeAt(bk.x, y, bk.z, bk.ry, m));
      bakeries++;
    }
  }

  const staticMesh = new THREE.Mesh(kit.build(), track.materials.structure);
  staticMesh.name = 'hamburg-details';
  staticMesh.castShadow = false; // décor de détail : pas d'ombre portée (budget ombres)
  staticMesh.receiveShadow = true;

  // ---------------------------------------------------------------- Barkassen + mouettes (instanciés, animés)
  const boats = instanced('barkassen', barkasseGeometry(), track.materials.structure, BOAT_PATHS.length);
  const tints = [0xffffff, 0xf2e6cf, 0xffffff, 0xe3ecf2];
  const tc = new THREE.Color();
  for (let i = 0; i < BOAT_PATHS.length; i++) boats.setColorAt(i, tc.setHex(tints[i % tints.length]));
  const gullPaths: GullPath[] = [];
  for (const f of GULL_FLOCKS) {
    for (let i = 0; i < f.n; i++) {
      gullPaths.push({
        cx: f.x + (rand() - 0.5) * 8,
        cz: f.z + (rand() - 0.5) * 8,
        y: f.y + (rand() - 0.5) * 5,
        r: f.r * (0.55 + rand() * 0.5),
        w: (rand() < 0.5 ? -1 : 1) * (0.35 + rand() * 0.25),
        phase: rand() * Math.PI * 2,
      });
    }
  }
  const gulls = instanced('gulls', gullGeometry(), track.materials.structure, gullPaths.length);
  const waterY = inp.waterY;

  const update = (time: number): void => {
    for (let i = 0; i < BOAT_PATHS.length; i++) {
      const b = BOAT_PATHS[i];
      const a = b.phase + b.w * time;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Tangente de l'ellipse dans le sens du mouvement
      const dx = -b.rx * sa * Math.sign(b.w);
      const dz = b.rz * ca * Math.sign(b.w);
      _o.position.set(b.cx + b.rx * ca, waterY + 0.05 + 0.08 * Math.sin(time * 1.7 + i), b.cz + b.rz * sa);
      _o.rotation.set(0.02 * Math.sin(time * 1.3 + i * 2), Math.atan2(dx, dz), 0.03 * Math.sin(time * 1.1 + i));
      _o.scale.set(1, 1, 1);
      _o.updateMatrix();
      boats.setMatrixAt(i, _o.matrix);
    }
    boats.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < gullPaths.length; i++) {
      const g = gullPaths[i];
      const a = g.phase + g.w * time;
      const sg = g.w >= 0 ? 1 : -1;
      _o.position.set(g.cx + g.r * Math.cos(a), g.y + 0.8 * Math.sin(time * 0.9 + i), g.cz + g.r * Math.sin(a));
      // Cap tangent au cercle, inclinaison vers l'intérieur, battement lent (roulis)
      _o.rotation.set(0, Math.atan2(-Math.sin(a) * sg, Math.cos(a) * sg), sg * (0.35 + 0.12 * Math.sin(time * 4 + i)), 'YXZ');
      _o.scale.setScalar(1.6);
      _o.updateMatrix();
      gulls.setMatrixAt(i, _o.matrix);
    }
    gulls.instanceMatrix.needsUpdate = true;
  };
  update(0);

  const root = new THREE.Group();
  root.name = 'hamburg-local-details';
  root.add(staticMesh, boats, gulls);
  track.decor.add(root);

  return {
    root,
    footprints: placer.footprints,
    boats,
    gulls,
    boatPaths: BOAT_PATHS,
    stats: {
      drawCalls: 3,
      triangles: meshTriangles(staticMesh) + meshTriangles(boats) + meshTriangles(gulls),
      stands,
      stalls,
      bakeries,
      strandkoerbe,
      boats: BOAT_PATHS.length,
      gulls: gullPaths.length,
    },
    update,
  };
}
