/**
 * Lyon — détails locaux (DESIGN.md §7.2, « Détails locaux »), posés hors piste :
 *
 *  - place Bellecour, bord est (le long de la ligne de départ, vus à chaque passage) :
 *    1. théâtre de Guignol : castelet rouge à rideau mi-clos, bâton et bicorne sur la tablette
 *       (aucune marionnette visible), bancs d'enfants ;
 *    2. étal de charcuterie sous auvent : saucissons et rosettes pendus, cervelas, quenelles ;
 *    3. pâtisserie : vitrine de tartes à la praline roses, coussin de pralines, tablier sur le comptoir ;
 *  - Vieux-Lyon (côté extérieur de la courbe, opposé à la traboule) :
 *    4. bouchon lyonnais : devanture de bois rouge, rideaux à carreaux, enseigne pictogramme,
 *       ardoise sur chevalet, terrasse à nappes à carreaux rouges et blancs ;
 *    5. pots lyonnais (bouteilles vertes à fond épais) sur les tables ;
 *  - 6. lumignons du 8 décembre : godets sur le dessus des murets autour de Bellecour, le long des
 *    quais du Rhône et du Vieux-Lyon, et sur les rebords de fenêtres du bouchon. Les flammes
 *    (InstancedMesh, 1 draw call) scintillent via `update` (couleur par instance, sans allocation).
 *
 * Draw calls : 1 maillage fusionné (matériau `structure`) + 1 InstancedMesh de flammes = +2.
 * Aucune marque ni texte réel.
 */
import * as THREE from 'three';
import { GeometryBatch, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { Kit, PAL, placeMatrix } from './kit';
import { BELLECOUR, CITY_Y, COBBLES, TRABOULE } from './layout';

export const LYON_DETAILS_NAME = 'lyon:details';

/**
 * Emprise au sol du bouchon (repère de la piste) : abscisse s au milieu de la traboule, côté
 * extérieur (latéral négatif). `latOffset` = distance au-delà du mur (W) où la façade est posée ;
 * terrasse jusqu'à ~W + 0,5, salle jusqu'à ~W + 7,4 ; 10 m de large le long de la piste.
 * Utilisée par `ville.ts` pour ne pas y poser d'immeubles.
 */
export const BOUCHON_SPOT = {
  s: (TRABOULE.sA + TRABOULE.sB) / 2,
  latOffset: 4.2,
  latInner: 0.5,
  latOuter: 7.4,
  halfAlong: 5.5,
} as const;

const C = {
  red: 0xc8202f,
  redDark: 0x8e1b24,
  white: 0xf7f4ee,
  wood: 0x7a4a2a,
  woodDark: 0x4f2f1c,
  gold: 0xe8b730,
  black: 0x1c1d22,
  chalk: 0xeeeeea,
  saucisson: 0x8a3b2e,
  rosette: 0xa9473a,
  cervelas: 0xd77f7a,
  quenelle: 0xf0dcb0,
  praline: 0xe8508a,
  pralineLight: 0xf39abd,
  crust: 0xd9a35c,
  glass: 0xbcd8e6,
  bottle: 0x2f6b3a,
  wine: 0x6e1f2b,
  cup: 0xf6e7c8,
  green: 0x3f6f4a,
} as const;

/** Repère dont le +Z local regarde la direction monde `yaw` (cf. placeMatrix). */
const F = (x: number, y: number, z: number, yaw: number): THREE.Matrix4 => placeMatrix(x, y, z, yaw);

/** Petit pot lyonnais (bouteille verte à fond épais, 46 cl stylisé). */
function potLyonnais(kit: Kit, f: THREE.Matrix4, x: number, y: number, z: number, wine: boolean): void {
  kit.put(kit.cyl6, x, y + 0.04, z, 0.075, 0.08, 0.075, C.bottle, 0, f);
  kit.put(kit.cyl6, x, y + 0.15, z, 0.065, 0.16, 0.065, wine ? C.wine : C.bottle, 0, f);
  kit.put(kit.cyl6, x, y + 0.27, z, 0.025, 0.08, 0.025, C.bottle, 0, f);
}

/** Nappe à carreaux rouges et blancs (dessus de table carré de côté `a`). */
function checkedCloth(kit: Kit, f: THREE.Matrix4, x: number, y: number, z: number, a: number): void {
  kit.put(kit.box, x, y, z, a, 0.04, a, C.white, 0, f);
  const c = a / 3;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      if ((i + j) % 2) continue;
      kit.put(kit.box, x - a / 2 + c * (i + 0.5), y + 0.025, z - a / 2 + c * (j + 0.5), c, 0.01, c, C.red, 0, f);
    }
  }
}

/** Table de bouchon + 2 chaises (le long de X local). */
function bouchonTable(kit: Kit, f: THREE.Matrix4, x: number, z: number, wine: boolean): void {
  kit.put(kit.box, x, 0.37, z, 0.1, 0.74, 0.1, C.black, 0, f);
  checkedCloth(kit, f, x, 0.76, z, 0.8);
  potLyonnais(kit, f, x + 0.15, 0.78, z - 0.1, wine);
  kit.put(kit.cyl8, x - 0.18, 0.8, z + 0.12, 0.14, 0.02, 0.14, C.white, 0, f);
  for (const s of [-1, 1]) {
    kit.put(kit.box, x + s * 0.7, 0.45, z, 0.42, 0.05, 0.42, C.wood, 0, f);
    kit.put(kit.box, x + s * 0.9, 0.75, z, 0.05, 0.6, 0.42, C.wood, 0, f);
    kit.put(kit.box, x + s * 0.7, 0.22, z, 0.3, 0.44, 0.3, C.woodDark, 0, f);
  }
}

/** Ardoise « menu du jour » sur chevalet (lignes de craie, pas de texte). */
function ardoise(kit: Kit, f: THREE.Matrix4, x: number, z: number): void {
  kit.put(kit.box, x, 0.85, z, 0.8, 1.1, 0.05, C.black, 0, f, -0.2);
  for (let k = 0; k < 4; k++) kit.put(kit.box, x, 1.15 - k * 0.2, z + 0.03 + k * 0.04, 0.55 - (k % 2) * 0.18, 0.035, 0.02, C.chalk, 0, f, -0.2);
  kit.put(kit.box, x, 0.6, z - 0.3, 0.05, 1.2, 0.05, C.wood, 0, f, 0.35);
}

/** Auvent rayé incliné au-dessus d'un étal (largeur w, profondeur d), façade +Z. */
function awning(kit: Kit, f: THREE.Matrix4, w: number, y: number, d: number, a: number, b: number): void {
  const n = Math.max(3, Math.round(w / 0.6));
  for (let k = 0; k < n; k++) kit.put(kit.box, -w / 2 + (k + 0.5) * (w / n), y, d / 2, w / n, 0.05, d, k % 2 ? a : b, 0, f, 0.3);
  for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) kit.put(kit.box, x, y / 2, d - 0.1, 0.08, y, 0.08, C.woodDark, 0, f);
}

/** 1. Castelet de Guignol (rouge, rideau mi-clos, bâton + bicorne), bancs. Façade +Z. */
function guignol(kit: Kit, f: THREE.Matrix4): void {
  kit.put(kit.box, 0, 1.0, 0, 3.4, 2.0, 1.0, C.red, 0, f);
  kit.put(kit.box, -1.35, 2.6, 0, 0.7, 1.2, 1.0, C.red, 0, f);
  kit.put(kit.box, 1.35, 2.6, 0, 0.7, 1.2, 1.0, C.red, 0, f);
  kit.put(kit.box, 0, 2.6, -0.3, 2.0, 1.2, 0.2, 0x1d1420, 0, f);
  kit.put(kit.box, 0, 3.55, 0, 3.6, 0.7, 1.1, C.red, 0, f);
  kit.put(kit.box, 0, 3.55, 0.56, 3.0, 0.4, 0.04, C.gold, 0, f);
  kit.put(kit.cone4, 0, 4.25, 0, 1.9, 0.7, 0.6, C.gold, Math.PI / 4, f);
  // rideau mi-clos (deux pans pourpres) + tablette
  kit.put(kit.box, -0.7, 2.6, 0.2, 0.65, 1.2, 0.06, 0x7d1d4f, 0, f);
  kit.put(kit.box, 0.75, 2.6, 0.2, 0.55, 1.2, 0.06, 0x7d1d4f, 0, f);
  kit.put(kit.box, 0, 2.02, 0.55, 2.2, 0.08, 0.3, C.wood, 0, f);
  // bâton et bicorne posés sur la tablette
  kit.put(kit.box, -0.4, 2.1, 0.58, 0.9, 0.06, 0.06, 0xc99a5c, 0.25, f);
  kit.put(kit.halfCyl, 0.45, 2.08, 0.58, 0.22, 0.12, 0.1, C.black, 0, f, -Math.PI / 2);
  // panneaux décoratifs (losanges dorés) + bancs d'enfants
  for (const x of [-1.1, 0, 1.1]) kit.put(kit.box, x, 1.0, 0.51, 0.4, 0.4, 0.02, C.gold, 0, f, 0, Math.PI / 4);
  for (const z of [1.6, 2.5]) {
    kit.put(kit.box, 0, 0.4, z, 3.0, 0.08, 0.35, C.green, 0, f);
    for (const x of [-1.3, 1.3]) kit.put(kit.box, x, 0.18, z, 0.1, 0.36, 0.3, C.woodDark, 0, f);
  }
}

/** 2. Étal de charcuterie : comptoir, auvent, saucissons et rosettes pendus, quenelles. Façade +Z. */
function charcuterie(kit: Kit, f: THREE.Matrix4, rand: () => number): void {
  kit.put(kit.box, 0, 0.5, 0, 3.6, 1.0, 1.1, C.wood, 0, f);
  kit.put(kit.box, 0, 1.02, 0.05, 3.7, 0.05, 1.2, C.white, 0, f);
  kit.put(kit.box, 0, 1.25, -0.9, 3.6, 2.5, 0.12, C.woodDark, 0, f);
  awning(kit, f, 3.8, 2.5, 1.5, C.red, C.white);
  // tringle + saucissons / rosettes pendus
  kit.put(kit.box, 0, 2.15, 0.25, 3.4, 0.05, 0.05, C.black, 0, f);
  for (let k = 0; k < 10; k++) {
    const x = -1.55 + k * 0.345;
    const big = k % 3 === 1;
    const h = big ? 0.6 : 0.4 + rand() * 0.15;
    kit.put(kit.cyl6, x, 2.12 - h / 2, 0.25, big ? 0.1 : 0.06, h, big ? 0.1 : 0.06, big ? C.rosette : C.saucisson, 0, f);
  }
  // cervelas (rose) et quenelles (crème) sur plats
  for (let k = 0; k < 3; k++) {
    kit.put(kit.cyl8, -1.1 + k * 1.1, 1.07, 0.2, 0.4, 0.03, 0.3, C.white, 0, f);
  }
  for (let k = 0; k < 3; k++) kit.put(kit.cyl6, -1.25 + k * 0.15, 1.13, 0.2, 0.06, 0.32, 0.06, C.cervelas, 0, f, Math.PI / 2);
  for (let k = 0; k < 4; k++) kit.put(kit.ico, -0.2 + (k % 2) * 0.22, 1.12, 0.12 + Math.floor(k / 2) * 0.16, 0.13, 0.07, 0.07, C.quenelle, 0, f);
  for (let k = 0; k < 3; k++) kit.put(kit.cyl8, 1.0 + k * 0.12, 1.12, 0.2, 0.09, 0.08, 0.09, C.rosette, 0, f, 0, Math.PI / 2);
  // ardoise de prix (lignes) et cochon pictogramme rose sur le fronton
  kit.put(kit.box, 0, 2.95, 1.25, 1.6, 0.6, 0.06, C.black, 0, f);
  kit.put(kit.ico, 0, 2.95, 1.3, 0.35, 0.2, 0.05, C.cervelas, 0, f);
}

/** 3. Pâtisserie : vitrine de tartes à la praline, coussin de pralines, tablier. Façade +Z. */
function patisserie(kit: Kit, f: THREE.Matrix4): void {
  kit.put(kit.box, 0, 1.6, -0.3, 3.4, 3.2, 1.6, C.pralineLight, 0, f);
  kit.put(kit.box, 0, 3.3, -0.3, 3.6, 0.2, 1.8, C.white, 0, f);
  kit.put(kit.box, 0, 2.85, 0.52, 3.0, 0.5, 0.05, C.praline, 0, f);
  kit.put(kit.ico, 0, 2.85, 0.56, 0.3, 0.2, 0.05, C.white, 0, f);
  // vitrine (comptoir vitré) avec 2 étagères de tartes roses
  kit.put(kit.box, 0, 0.45, 0.85, 3.2, 0.9, 0.8, C.white, 0, f);
  kit.put(kit.box, 0, 1.25, 0.85, 3.2, 0.7, 0.8, C.glass, 0, f);
  for (let k = 0; k < 4; k++) {
    const x = -1.2 + k * 0.8;
    kit.put(kit.cyl8, x, 0.95, 0.85, 0.3, 0.07, 0.3, C.crust, 0, f);
    kit.put(kit.cyl8, x, 0.99, 0.85, 0.26, 0.03, 0.26, C.praline, 0, f);
  }
  // coussin de pralines roses (pyramide de petites boules) + tablier de mâchon plié
  for (let k = 0; k < 6; k++) {
    const row = k < 3 ? 0 : k < 5 ? 1 : 2;
    const i = row === 0 ? k : row === 1 ? k - 3 : 0;
    kit.put(kit.ico, -1.2 + i * 0.16 + row * 0.08, 1.67 + row * 0.11, 0.85, 0.08, 0.07, 0.08, C.praline, 0, f);
  }
  kit.put(kit.box, 1.1, 1.63, 0.85, 0.6, 0.04, 0.4, 0x2a4f86, 0, f);
  kit.put(kit.box, 1.1, 1.66, 0.85, 0.5, 0.02, 0.08, C.white, 0, f);
}

/** 4–5. Bouchon : devanture de bois rouge, étage ocre, terrasse à carreaux, ardoise. Façade +Z. */
function bouchon(kit: Kit, f: THREE.Matrix4, sills: THREE.Vector3[]): void {
  const w = 10;
  kit.put(kit.box, 0, 3.5, -1.6, w, 8, 3.2, PAL.ocre, 0, f);
  kit.gable(new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeTranslation(0, 7.5, -1.6)), w + 0.6, 2, 3.8, PAL.tile);
  // devanture (rez-de-chaussée) en bois rouge sombre, porte, 2 vitrines à rideaux à carreaux
  kit.put(kit.box, 0, 1.7, 0.08, w - 0.6, 3.4, 0.16, C.redDark, 0, f);
  kit.put(kit.box, 0, 1.15, 0.18, 1.1, 2.3, 0.05, C.woodDark, 0, f);
  for (const x of [-2.9, 2.9]) {
    kit.put(kit.box, x, 1.7, 0.18, 2.6, 1.9, 0.05, 0x2a2f3a, 0, f);
    for (let k = 0; k < 6; k++) kit.put(kit.box, x - 1.08 + k * 0.43, 1.05, 0.21, 0.43, 0.55, 0.03, k % 2 ? C.white : C.red, 0, f);
  }
  // enseigne : bandeau or + pictogramme pot lyonnais
  kit.put(kit.box, 0, 3.15, 0.2, 5, 0.55, 0.08, C.gold, 0, f);
  kit.put(kit.cyl6, 0, 3.15, 0.27, 0.13, 0.4, 0.06, C.bottle, 0, f);
  kit.put(kit.box, 0, 3.4, 0.27, 0.05, 0.12, 0.05, C.bottle, 0, f);
  // étage : 3 fenêtres à volets + rebords (lumignons)
  for (const x of [-3, 0, 3]) {
    kit.put(kit.box, x, 5.2, 0.02, 1.0, 1.6, 0.06, PAL.window, 0, f);
    for (const s of [-1, 1]) kit.put(kit.box, x + s * 0.75, 5.2, 0.03, 0.5, 1.6, 0.06, C.green, 0, f);
    kit.put(kit.box, x, 4.35, 0.12, 1.2, 0.08, 0.25, PAL.stone, 0, f);
    for (const dx of [-0.35, 0, 0.35]) sills.push(new THREE.Vector3(x + dx, 4.39, 0.14).applyMatrix4(f));
  }
  // terrasse : 4 tables le long de la devanture + ardoise
  for (let k = 0; k < 4; k++) bouchonTable(kit, f, -3.9 + k * 2.6, 2.0, k % 2 === 0);
  ardoise(kit, f, 1.0, 0.75);
}

export interface LyonDetails {
  group: THREE.Group;
  /** Nombre de lumignons (flammes instanciées). */
  candleCount: number;
}

/** Ajoute les détails locaux de Lyon dans `track.decor` et enregistre le scintillement. */
export function addLyonDetails(track: BuiltTrack): LyonDetails {
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const rand = mulberry32(1208);
  const batch = new GeometryBatch();
  const kit = new Kit(batch);
  const y0 = CITY_Y + 0.05;
  const candles: THREE.Vector3[] = [];

  // --- Bellecour, bord est (façades vers +X, la ligne de départ)
  const east = BELLECOUR.x1 - 2.6;
  patisserie(kit, F(east, y0, -5, Math.PI / 2));
  charcuterie(kit, F(east, y0, 4.5, Math.PI / 2), rand);
  guignol(kit, F(east - 0.5, y0, 33, Math.PI / 2));

  // --- Vieux-Lyon : bouchon côté extérieur de la courbe (gauche), opposé aux bouches de la traboule
  {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(BOUCHON_SPOT.s, p, t, r);
    const lat = -(W + BOUCHON_SPOT.latOffset);
    const zAx = r.clone(); // vers la route
    const xAx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), zAx);
    const f = new THREE.Matrix4().makeBasis(xAx, new THREE.Vector3(0, 1, 0), zAx).setPosition(p.x + r.x * lat, y0, p.z + r.z * lat);
    bouchon(kit, f, candles);
  }

  // --- Lumignons sur le dessus des murets
  {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const B = BELLECOUR;
    const inBellecour = (x: number, z: number): boolean => x > B.x0 - 3 && x < B.x1 + 3 && z > B.z0 - 3 && z < B.z1 + 3;
    const wallTop = (s: number, side: number): void => {
      spline.frameAt(s, p, t, r);
      const lat = side * (W + 0.25);
      candles.push(new THREE.Vector3(p.x + r.x * lat, p.y + 0.9, p.z + r.z * lat));
    };
    // autour de Bellecour (côté place uniquement)
    for (let s = 0; s < L; s += 1.8) {
      for (const side of [-1, 1]) {
        spline.frameAt(s, p, t, r);
        const x = p.x + r.x * side * (W + 0.25);
        const z = p.z + r.z * side * (W + 0.25);
        if (inBellecour(x, z)) wallTop(s, side);
      }
    }
    // Vieux-Lyon (côté extérieur) et quais du Rhône (côté ville)
    for (let s = COBBLES.s0 + 4; s < COBBLES.s1 - 18; s += 2) wallTop(s, -1);
    for (let s = 296; s < 500; s += 2.6) wallTop(s, -1);
  }
  // godets (statiques)
  for (const c of candles) kit.put(kit.box, c.x, c.y + 0.06, c.z, 0.13, 0.12, 0.13, C.cup);
  kit.dispose();

  const mesh = new THREE.Mesh(batch.build(), track.materials.structure);
  mesh.name = 'lyon:details:props';
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  // --- Flammes : InstancedMesh, couleur par instance animée
  const flameBatch = new GeometryBatch();
  const cone = new THREE.ConeGeometry(0.045, 0.16, 4);
  flameBatch.add(cone, new THREE.Matrix4().makeTranslation(0, 0.2, 0), 0xffffff);
  cone.dispose();
  const flameMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const flames = new THREE.InstancedMesh(flameBatch.build(), flameMat, Math.max(1, candles.length));
  flames.name = 'lyon:details:flames';
  const m = new THREE.Matrix4();
  const col = new THREE.Color(1, 0.62, 0.2);
  const phase = new Float32Array(candles.length);
  const freq = new Float32Array(candles.length);
  candles.forEach((c, i) => {
    m.makeTranslation(c.x, c.y, c.z);
    flames.setMatrixAt(i, m);
    flames.setColorAt(i, col);
    phase[i] = rand() * Math.PI * 2;
    freq[i] = 7 + rand() * 6;
  });
  flames.count = candles.length;
  flames.instanceMatrix.needsUpdate = true;
  flames.computeBoundingSphere();
  const colors = flames.instanceColor;
  if (colors) {
    colors.needsUpdate = true;
    const arr = colors.array as Float32Array;
    let acc = 0;
    track.addUpdater((dt, time) => {
      // ~30 Hz suffisent pour un scintillement de bougie
      acc += dt;
      if (acc < 1 / 30) return;
      acc = 0;
      for (let i = 0; i < phase.length; i++) {
        const k = 0.72 + 0.18 * Math.sin(time * freq[i] + phase[i]) + 0.1 * Math.sin(time * 2.3 * freq[i] + phase[i] * 1.7);
        arr[i * 3] = k;
        arr[i * 3 + 1] = 0.6 * k;
        arr[i * 3 + 2] = 0.18 * k;
      }
      colors.needsUpdate = true;
    });
  }

  const group = new THREE.Group();
  group.name = LYON_DETAILS_NAME;
  group.add(mesh, flames);
  track.decor.add(group);
  return { group, candleCount: candles.length };
}
