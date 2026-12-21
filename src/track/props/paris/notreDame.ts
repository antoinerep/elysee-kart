/**
 * Notre-Dame de Paris (restaurée, 2024) — monument héros low-poly toon, refait (retour PO : « Notre-Dame
 * n'est pas très belle »). Silhouette visée (vue depuis les quais et la boucle du parvis) :
 *  - façade occidentale : deux tours carrées à sommet PLAT (balustrade, pinacles d'angle), trois portails en
 *    ogive à voussures, galerie des rois (28 statues), grande rosace (disque de verre coloré à remplages),
 *    grande galerie ajourée, contreforts ;
 *  - nef longue à bas-côtés, toit en bâtière de plomb gris-bleu, fenêtres hautes en lancettes ;
 *  - arcs-boutants (culées à pinacles + volées) le long de la nef et rayonnants autour du chevet ;
 *  - transept à roses latérales, flèche fine (réplique Viollet-le-Duc reconstruite) et coq doré.
 *
 * Repère local DIRECT (x = largeur, y = haut, z = vers l'avant de la façade) : façade en z ≈ 0, regard +z, nef
 * vers −z. Échelle ≈ 0,73 (façade 30 m pour 41 m réels) ; tours 50 m, flèche 70 m, longueur ≈ 88 m.
 * Pierre beige clair, plomb gris-bleu ; le verre (rosaces, lancettes) va dans un lot non éclairé à part.
 *
 * Budget : version détaillée ≈ 6 k triangles (+ contour sur la version simplifiée, + verre) ; LOD lointain
 * ≈ 0,3 k triangles. 3 draw calls de près, 1 de loin.
 */
import * as THREE from 'three';
import { GeometryBatch } from '../../TrackBuilder';
import { PARIS, type ParisKit } from './kit';

/** Palette propre à la cathédrale. */
export const NOTRE_DAME = {
  stone: 0xeae0c8,
  stoneLight: 0xf4ecda,
  stoneShade: 0xd2c4a3,
  stoneDeep: 0xb9a985,
  lead: 0x74859a,
  leadDark: 0x5d6d81,
  dark: 0x3a3a46,
  glassBlue: 0x2f57b8,
  glassDeep: 0x1d2f7a,
  glassRed: 0xb1304a,
  glassPurple: 0x7a3a8f,
  glassGold: 0xf2c14e,
  gold: PARIS.gold,
} as const;

/** Dimensions clés (m, repère local). */
export const ND_DIM = {
  facadeHalf: 15,
  bodyTop: 33.6,
  towerTop: 50.4,
  towerHalf: 5.5,
  towerX: 9.6,
  naveHalf: 6.5,
  naveTop: 24,
  ridge: 33,
  naveEnd: -64,
  transeptZ: -36,
  transeptHalf: 22,
  spireTop: 70,
} as const;

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** Profil d'ogive (arc brisé) : largeur w, naissance hs, sommet ht, base y = 0. */
function ogiveShape(w: number, hs: number, ht: number): THREE.Shape {
  const a = w / 2;
  const s = new THREE.Shape();
  s.moveTo(-a, 0);
  s.lineTo(a, 0);
  s.lineTo(a, hs);
  s.quadraticCurveTo(a, hs + (ht - hs) * 0.62, 0, ht);
  s.quadraticCurveTo(-a, hs + (ht - hs) * 0.62, -a, hs);
  s.lineTo(-a, 0);
  return s;
}

/** Cache de géométries d'ogive (clé w/hs/ht/épaisseur). */
class OgiveCache {
  private readonly map = new Map<string, THREE.BufferGeometry>();
  /** Ogive plate (face +z seulement) ou extrudée (épaisseur d > 0, de z = 0 à z = d). */
  get(w: number, hs: number, ht: number, d = 0): THREE.BufferGeometry {
    const key = `${w}|${hs}|${ht}|${d}`;
    let g = this.map.get(key);
    if (!g) {
      const shape = ogiveShape(w, hs, ht);
      g = d > 0 ? new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 3 }) : new THREE.ShapeGeometry(shape, 3);
      this.map.set(key, g);
    }
    return g;
  }
  dispose(): void {
    for (const g of this.map.values()) g.dispose();
  }
}

/** Matrice locale : translation + rotation Y (repère direct). */
function at(x: number, y: number, z: number, rotY = 0): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationY(rotY).setPosition(x, y, z);
}

/** Ajoute une géométrie dans le lot avec la matrice parent × locale. */
function addGeo(b: GeometryBatch, parent: THREE.Matrix4, geo: THREE.BufferGeometry, local: THREE.Matrix4, color: number): void {
  b.add(geo, new THREE.Matrix4().multiplyMatrices(parent, local), color);
}

/** Toit en appentis (bas-côtés) : pente de (xIn, yIn) vers (xOut, yOut), le long de z ∈ [z0, z1]. */
function leanTo(b: GeometryBatch, m: THREE.Matrix4, xIn: number, yIn: number, xOut: number, yOut: number, z0: number, z1: number, color: number): void {
  const c = new THREE.Color(color);
  const P = (x: number, y: number, z: number): THREE.Vector3 => V(x, y, z).applyMatrix4(m);
  const up = V(yIn - yOut, Math.abs(xOut - xIn), 0).multiplyScalar(Math.sign(xOut - xIn)).setY(Math.abs(xOut - xIn)).transformDirection(m);
  b.quad(P(xIn, yIn, z0), P(xIn, yIn, z1), P(xOut, yOut, z1), P(xOut, yOut, z0), c, up);
  // pignons
  const n0 = V(0, 0, -1).transformDirection(m);
  const n1 = V(0, 0, 1).transformDirection(m);
  const lo = Math.min(yIn, yOut);
  b.tri(P(xIn, lo, z0), P(xOut, lo, z0), P(xIn, yIn, z0), c, n0);
  b.tri(P(xIn, lo, z1), P(xOut, lo, z1), P(xIn, yIn, z1), c, n1);
}

export interface NotreDameGeometry {
  /** Pierre, plomb, ouvertures sombres (toon, ombres). */
  solid: THREE.BufferGeometry;
  /** Vitraux (rosaces, lancettes) : matériau non éclairé, couleurs vives. */
  glass: THREE.BufferGeometry;
  /** Coque simplifiée (masses pleines seulement) pour le contour « inverted hull ». */
  hull: THREE.BufferGeometry;
  /** LOD lointain : coque + rosace. */
  low: THREE.BufferGeometry;
}

/** LOD lointain : couleurs de la coque conservées (GeometryBatch.add recolorerait en blanc). */
function mergeLow(hull: THREE.BufferGeometry, extra: GeometryBatch): THREE.BufferGeometry {
  const e = extra.build();
  const parts = [hull, e];
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  for (const g of parts) {
    const src = g.index ? g.toNonIndexed() : g;
    const p = src.getAttribute('position');
    const n = src.getAttribute('normal');
    const c = src.getAttribute('color');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.getX(i), c.getY(i), c.getZ(i));
    }
  }
  e.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

/** Construit la cathédrale (repère local, cf. en-tête). */
export function buildNotreDame(kit: ParisKit): NotreDameGeometry {
  const C = NOTRE_DAME;
  const D = ND_DIM;
  const b = new GeometryBatch();
  const glass = new GeometryBatch();
  const I = new THREE.Matrix4();
  const og = new OgiveCache();
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number, rotY = 0, batch = b): void =>
    kit.put(batch, I, kit.box, x, y, z, sx, sy, sz, color, rotY);

  // ───────────────────────── Façade occidentale ─────────────────────────
  const F = D.facadeHalf;
  // massif de façade (de z = −7 à 0) jusqu'à la grande galerie
  box(0, D.bodyTop / 2, -3.5, 2 * F, D.bodyTop, 7, C.stone);
  // contreforts (4) en saillie, jusqu'à la grande galerie
  for (const x of [-14.4, -5.2, 5.2, 14.4]) {
    box(x, 14.6, 0.55, 1.7, 29.2, 1.1, C.stoneShade);
    box(x, 29.6, 0.4, 1.5, 0.8, 0.8, C.stoneShade);
  }
  // Trois portails à voussures : ogive de cadre (saillante), ogive sombre (embrasure), tympan, trumeau
  for (const [px, w, hs, ht] of [
    [0, 7.4, 8, 12.8],
    [-10, 5.8, 7, 10.8],
    [10, 5.8, 7, 10.8],
  ] as const) {
    addGeo(b, I, og.get(w + 2.4, hs, ht + 1.6, 0.5), at(px, 0, 0), C.stoneShade);
    addGeo(b, I, og.get(w + 1.2, hs, ht + 0.8, 0.75), at(px, 0, 0), C.stoneDeep);
    addGeo(b, I, og.get(w, hs, ht, 0.9), at(px, 0, 0), C.dark);
    // tympan sculpté (registres clairs) au-dessus du linteau
    addGeo(b, I, og.get(w - 0.6, hs - 4.4, ht - 4.8, 0.95), at(px, 4.6, 0), C.stoneShade);
    box(px, 4.5, 0.97, w - 0.4, 0.35, 0.1, C.stoneLight); // linteau
    box(px, 2.2, 0.97, 0.5, 4.4, 0.12, C.stoneShade); // trumeau
    // gâble pointu au-dessus du portail central (léger)
    if (px === 0) box(0, ht + 1.9, 0.45, 0.5, 1.2, 0.3, C.stoneShade);
  }
  // Galerie des rois : bandeau sombre + 28 statues
  box(0, 16.1, 0.35, 2 * F, 3.0, 0.7, C.dark);
  box(0, 14.45, 0.5, 2 * F + 0.4, 0.4, 1.0, C.stoneShade);
  box(0, 17.75, 0.5, 2 * F + 0.4, 0.4, 1.0, C.stoneShade);
  for (let k = 0; k < 28; k++) {
    const x = -F + 0.55 + (k * (2 * F - 1.1)) / 27;
    box(x, 15.95, 0.62, 0.62, 2.2, 0.5, C.stoneLight);
    box(x, 17.25, 0.64, 0.34, 0.35, 0.34, C.gold); // couronnes
  }
  // Niveau de la rose : grande rosace centrale (cadre de pierre + verre coloré concentrique + remplages)
  {
    const ry = 24.2;
    const frame = at(0, ry, 0.05);
    kit.put(b, frame, kit.box, 0, 0, 0, 10.4, 10.4, 0.5, C.stoneShade);
    kit.put(b, frame, kit.cyl12, 0, 0, 0.3, 4.6, 0.2, 4.6, C.stoneLight, 0, Math.PI / 2);
    const rings: Array<[number, number]> = [
      [4.0, C.glassDeep],
      [3.5, C.glassBlue],
      [2.4, C.glassPurple],
      [1.5, C.glassRed],
      [0.7, C.glassGold],
    ];
    rings.forEach(([r, col], k) => kit.put(glass, frame, kit.cyl12, 0, 0, 0.42 + k * 0.03, r, 0.04, r, col, 0, Math.PI / 2));
    // remplages : 16 rayons + 2 cercles de pierre
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      kit.put(b, frame, kit.box, Math.cos(a) * 2.25, Math.sin(a) * 2.25, 0.6, 3.5, 0.16, 0.08, C.stoneLight, 0, 0, a);
    }
    for (const r of [1.5, 3.0]) {
      for (let k = 0; k < 12; k++) {
        const a = ((k + 0.5) / 12) * Math.PI * 2;
        kit.put(b, frame, kit.box, Math.cos(a) * r, Math.sin(a) * r, 0.62, 0.16, (2 * Math.PI * r) / 12, 0.08, C.stoneLight, 0, 0, a);
      }
    }
    // baies jumelles en lancettes sous les tours (niveau de la rose)
    for (const sx of [-1, 1]) {
      for (const dx of [-1.3, 1.3]) {
        addGeo(b, I, og.get(2.0, 5.2, 7.4, 0.4), at(sx * D.towerX + dx, 19.6, 0), C.stoneShade);
        addGeo(glass, I, og.get(1.5, 5.0, 6.9), at(sx * D.towerX + dx, 19.8, 0.45), C.glassDeep);
      }
    }
  }
  // Grande galerie ajourée (colonnettes sur fond sombre), balustrade
  box(0, 31.3, 0.15, 2 * F, 4.2, 0.1, C.dark);
  for (let k = 0; k < 30; k++) {
    const x = -F + 0.5 + (k * (2 * F - 1)) / 29;
    box(x, 31.3, 0.45, 0.42, 4.2, 0.42, C.stoneLight);
  }
  box(0, 29.1, 0.2, 2 * F + 0.3, 0.4, 1.0, C.stoneShade);
  box(0, 33.6, 0.1, 2 * F + 0.4, 0.5, 1.2, C.stoneShade);
  // Pignon central entre les tours (ange, balustrade) devant le toit de la nef
  box(0, 34.6, -2.6, 2 * (D.towerX - D.towerHalf) + 0.2, 1.6, 5, C.stone);

  // ───────────────────────── Tours carrées (sommets plats) ─────────────────────────
  for (const sx of [-1, 1]) {
    const cx = sx * D.towerX;
    const h0 = D.bodyTop;
    const h1 = D.towerTop;
    const th = D.towerHalf;
    box(cx, (h0 + h1) / 2, -5, 2 * th, h1 - h0, 10.5, C.stone);
    // contreforts d'angle (saillie) jusqu'au sommet
    for (const ex of [-1, 1]) {
      for (const ez of [-1, 1]) box(cx + ex * (th - 0.2), (h0 + h1) / 2 - 0.5, -5 + ez * 5.05, 1.1, h1 - h0 - 1, 1.1, C.stoneShade);
    }
    // abat-sons : 2 hautes baies en ogive par face (avant, arrière, extérieur, intérieur)
    for (const face of [0, 1, 2, 3]) {
      const rot = (face * Math.PI) / 2;
      // repère de face : centre de la tour, rotation, décalage vers l'extérieur de la face
      const half = face % 2 === 0 ? 5.25 : th;
      for (const dx of [-1.6, 1.6]) {
        const local = at(cx, 0, -5, rot).multiply(at(dx, h0 + 2.2, half + 0.02));
        addGeo(b, I, og.get(2.2, 9.0, 12.4, 0.12), local, C.stoneShade);
        addGeo(b, I, og.get(1.5, 8.6, 11.6, 0.2), local, C.dark);
      }
    }
    // corniche, balustrade du sommet plat, pinacles d'angle
    box(cx, h1 + 0.25, -5, 2 * th + 0.8, 0.5, 11.3, C.stoneShade);
    for (const [ox, oz, w, d] of [
      [0, 5.5, 2 * th + 0.6, 0.35],
      [0, -5.5, 2 * th + 0.6, 0.35],
      [th + 0.15, 0, 0.35, 10.8],
      [-th - 0.15, 0, 0.35, 10.8],
    ] as const)
      box(cx + ox, h1 + 1.0, -5 + oz, w, 1.0, d, C.stoneLight);
    for (const ex of [-1, 1]) {
      for (const ez of [-1, 1]) {
        kit.put(b, I, kit.cone4, cx + ex * (th + 0.05), h1 + 2.2, -5 + ez * 5.4, 0.45, 2.4, 0.45, C.stoneLight, Math.PI / 4);
      }
    }
    box(cx, h1 + 0.6, -5, 2 * th - 1.2, 0.2, 9.4, C.lead); // terrasse
  }

  // ───────────────────────── Nef, bas-côtés, transept, chœur, chevet ─────────────────────────
  const nh = D.naveHalf;
  const z0 = -7;
  const z1 = D.naveEnd;
  const nLen = z0 - z1;
  const zMid = (z0 + z1) / 2;
  box(0, D.naveTop / 2, zMid, 2 * nh, D.naveTop, nLen, C.stone);
  box(0, D.naveTop + 0.2, zMid, 2 * nh + 0.5, 0.4, nLen, C.stoneShade); // corniche
  kit.gable(b, at(0, D.naveTop + 0.4, zMid), 2 * nh + 0.6, D.ridge - D.naveTop - 0.4, nLen, C.lead);
  kit.put(b, I, kit.box, 0, D.ridge + 0.1, zMid, 0.25, 0.25, nLen, C.gold); // crête de faîtage dorée
  // bas-côtés (doubles) à toit en appentis
  for (const sx of [-1, 1]) {
    box(sx * (nh + 3.6), 6, zMid, 7.2, 12, nLen - 2, C.stoneShade);
    leanTo(b, at(0, 0, 0), sx * nh, 15, sx * (nh + 7.4), 12, z1 + 1, z0 - 1, C.leadDark);
  }
  // fenêtres hautes (lancettes, verre) et baies des bas-côtés
  for (const sx of [-1, 1]) {
    const rot = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (let k = 0; k < 9; k++) {
      const z = -11 - k * 5.6;
      if (Math.abs(z - D.transeptZ) < 7) continue;
      addGeo(glass, I, og.get(1.7, 4.0, 6.2), at(sx * (nh + 0.04), 16, z, rot), C.glassDeep);
      addGeo(b, I, og.get(1.5, 2.8, 4.4), at(sx * (nh + 7.24), 3.4, z, rot), C.dark);
    }
  }
  // transept (bras nord et sud) : pignons à roses
  {
    const tz = D.transeptZ;
    const tw = D.transeptHalf;
    box(0, D.naveTop / 2, tz, 2 * tw, D.naveTop, 12, C.stone);
    kit.gable(b, at(0, D.naveTop, tz, Math.PI / 2), 12.6, D.ridge - D.naveTop, 2 * tw + 0.6, C.lead);
    for (const sx of [-1, 1]) {
      const rot = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      const face = at(sx * (tw + 0.02), 0, tz, rot);
      // pignon de pierre devant le toit
      kit.gable(b, new THREE.Matrix4().multiplyMatrices(face, at(0, D.naveTop, 0.3)), 12, D.ridge - D.naveTop + 1, 0.6, C.stone);
      kit.put(b, face, kit.cyl12, 0, 15, 0.15, 3.6, 0.3, 3.6, C.stoneShade, 0, Math.PI / 2);
      for (const [r, col, k] of [
        [3.0, C.glassBlue, 0],
        [2.0, C.glassPurple, 1],
        [0.9, C.glassRed, 2],
      ] as const)
        kit.put(glass, face, kit.cyl12, 0, 15, 0.32 + k * 0.03, r, 0.04, r, col, 0, Math.PI / 2);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI;
        kit.put(b, face, kit.box, 0, 15, 0.45, 6, 0.14, 0.06, C.stoneLight, 0, 0, a);
      }
      // portail du transept
      addGeo(b, face, og.get(5.2, 6.4, 9.6, 0.4), at(0, 0, 0), C.stoneShade);
      addGeo(b, face, og.get(4, 6, 8.6, 0.6), at(0, 0, 0), C.dark);
      // contreforts d'angle + pinacles
      for (const ex of [-1, 1]) {
        kit.put(b, face, kit.box, ex * 6.4, 12, 0.4, 1.2, 24, 1.2, C.stoneShade);
        kit.put(b, face, kit.cone4, ex * 6.4, 26, 0.4, 0.6, 4, 0.6, C.stoneLight, Math.PI / 4);
      }
    }
  }
  // chevet : abside (cylindre) + déambulatoire + toit conique
  {
    const cz = z1;
    kit.put(b, I, kit.cyl12, 0, D.naveTop / 2, cz, nh, D.naveTop, nh, C.stone);
    kit.put(b, I, kit.cone8, 0, D.naveTop + 3.8, cz, nh + 0.4, 7.6, nh + 0.4, C.lead);
    kit.put(b, I, kit.cyl12, 0, 6, cz - 1, nh + 7, 12, nh + 7, C.stoneShade);
    kit.put(b, I, kit.cone8, 0, 13.2, cz - 1, nh + 7.4, 2.4, nh + 7.4, C.leadDark);
  }

  // ───────────────────────── Arcs-boutants ─────────────────────────
  const flyer = (px: number, pz: number, tx: number, tz: number): void => {
    // culée (pile) + pinacle, volée double (extrados + intrados) jusqu'au mur haut
    box(px, 8.5, pz, 1.6, 17, 2.2, C.stoneShade, Math.atan2(tx - px, tz - pz));
    kit.put(b, I, kit.cone4, px, 19.2, pz, 0.95, 4.4, 0.95, C.stoneLight, Math.PI / 4);
    kit.beam(b, I, V(px, 16.6, pz), V(tx, 22.2, tz), 0.7, C.stone);
    const mx = px + (tx - px) * 0.5;
    const mz = pz + (tz - pz) * 0.5;
    kit.beam(b, I, V(px, 13.8, pz), V(mx, 17.4, mz), 0.45, C.stoneShade);
    kit.beam(b, I, V(mx, 17.4, mz), V(tx, 19.6, tz), 0.45, C.stoneShade);
  };
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const z = -12 - k * 7.4;
      if (Math.abs(z - D.transeptZ) < 7) continue;
      flyer(sx * (nh + 10.5), z, sx * (nh + 0.3), z);
    }
  }
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + ((k - 2) * Math.PI) / 5.5;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    flyer(ca * (nh + 11), z1 + sa * (nh + 11), ca * (nh - 0.2), z1 + sa * (nh - 0.2));
  }

  // ───────────────────────── Flèche (Viollet-le-Duc, reconstruite) ─────────────────────────
  {
    const tz = D.transeptZ;
    kit.put(b, I, kit.cyl, 0, D.ridge + 2.2, tz, 2.3, 4.4, 2.3, C.leadDark);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      kit.put(b, I, kit.cone4, Math.cos(a) * 2.5, D.ridge + 5.6, tz + Math.sin(a) * 2.5, 0.35, 3.2, 0.35, C.lead, Math.PI / 4);
    }
    kit.put(b, I, kit.cyl, 0, D.ridge + 6.6, tz, 1.7, 4.4, 1.7, C.lead);
    kit.put(b, I, kit.cone8, 0, (D.ridge + 8.8 + D.spireTop) / 2, tz, 1.55, D.spireTop - D.ridge - 8.8, 1.55, C.lead);
    // bagues de la flèche (lisibles de loin)
    for (const y of [D.ridge + 14, D.ridge + 22]) {
      const f = 1 - (y - D.ridge - 8.8) / (D.spireTop - D.ridge - 8.8);
      kit.put(b, I, kit.cyl, 0, y, tz, 1.55 * f + 0.12, 0.35, 1.55 * f + 0.12, C.leadDark);
    }
    kit.put(b, I, kit.box, 0, D.spireTop + 0.2, tz, 0.12, 1.2, 0.12, C.gold);
    kit.put(b, I, kit.box, 0, D.spireTop + 0.9, tz, 0.5, 0.5, 0.2, C.gold); // coq
  }

  // Parvis : marches devant les portails
  box(0, 0.15, 1.8, 2 * F + 2, 0.3, 2.2, C.stoneShade);

  // ───────────────────────── Coque simplifiée (contour + LOD) ─────────────────────────
  const hullB = new GeometryBatch();
  const hb = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number): void =>
    kit.put(hullB, I, kit.box, x, y, z, sx, sy, sz, color);
  hb(0, D.bodyTop / 2, -3.5, 2 * F, D.bodyTop, 7, C.stone);
  for (const sx of [-1, 1]) {
    hb(sx * D.towerX, (D.bodyTop + D.towerTop) / 2, -5, 2 * D.towerHalf, D.towerTop - D.bodyTop, 10.5, C.stone);
    hb(sx * (nh + 3.6), 6, zMid, 7.2, 12, nLen - 2, C.stoneShade);
  }
  hb(0, D.naveTop / 2, zMid, 2 * nh, D.naveTop, nLen, C.stone);
  kit.gable(hullB, at(0, D.naveTop, zMid), 2 * nh + 0.6, D.ridge - D.naveTop, nLen, C.lead);
  hb(0, D.naveTop / 2, D.transeptZ, 2 * D.transeptHalf, D.naveTop, 12, C.stone);
  kit.gable(hullB, at(0, D.naveTop, D.transeptZ, Math.PI / 2), 12.6, D.ridge - D.naveTop, 2 * D.transeptHalf + 0.6, C.lead);
  kit.put(hullB, I, kit.cyl12, 0, D.naveTop / 2, z1, nh, D.naveTop, nh, C.stone);
  kit.put(hullB, I, kit.cyl, 0, D.ridge + 4.4, D.transeptZ, 2.0, 8.8, 2.0, C.leadDark);
  kit.put(hullB, I, kit.cone8, 0, (D.ridge + 8.8 + D.spireTop) / 2, D.transeptZ, 1.5, D.spireTop - D.ridge - 8.8, 1.5, C.lead);
  const hull = hullB.build();
  // LOD lointain = coque + rosace (le contour, lui, suit la coque seule : rien ne doit dépasser du détail)
  const lowB = new GeometryBatch();
  kit.put(lowB, I, kit.cyl12, 0, 24.2, 0.15, 4.0, 0.3, 4.0, C.glassBlue, 0, Math.PI / 2);

  og.dispose();
  return { solid: b.build(), glass: glass.build(), hull, low: mergeLow(hull, lowB) };
}
