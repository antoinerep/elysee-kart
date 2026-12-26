/**
 * Monistrol-sur-Loire / Haute-Loire — détails locaux (DESIGN.md §7.4, « Détails locaux »), hors piste :
 *
 *  - marché de la place du Vallat (côté droit, juste après la ligne de départ), posé sur le dallage
 *    de la place (town.ts, PLACE_PAVING_TOP), devant les Ursulines, sous parasols :
 *    1. sacs de toile de lentilles vertes du Puy ;
 *    2. dentelle du Puy : napperons sur l'étal + guirlande ajourée blanche tendue au-dessus du marché ;
 *    3. plateau de fromages fermiers (tommes, fourme) sur planche ;
 *    4. vitrine de verveine du Velay : bouteilles vertes + bouquets séchés ;
 *    + cagettes ;
 *  - prés de la remontée (sur les hauteurs) : 5. vaches Aubrac (froment) et Salers (acajou), immobiles ;
 *  - lisière du sous-bois avant les gorges : 6. ruches colorées et 7. balles de foin rondes / bottes carrées.
 *
 * À appeler AVANT `addTown` / `addCountryside` : les zones occupées sont ajoutées à `ctx.keepOut`
 * (les maisons, arbres et champs les évitent). RNG propre : la séquence de `ctx.rand` est inchangée.
 * Tout est fusionné dans un maillage dédié → +1 draw call.
 */
import * as THREE from 'three';
import { GeometryBatch, mulberry32 } from '../../TrackBuilder';
import { MONISTROL_ZONES, WALL_HALF_WIDTH } from './layout';
import { PAL, PRIM, addGable, isKeptOut, put, roadsideFrame, type DecorCtx } from './shared';
import { PLACE_PAVING_TOP } from './town';

export const MONISTROL_DETAILS_NAME = 'monistrol:details';

const C = {
  canvas: 0xc8ad7f,
  canvasDark: 0xa98d62,
  lentil: 0x4d6a3c,
  lace: 0xfbfaf5,
  wood: 0x8a5a36,
  woodDark: 0x5e3b22,
  tomme: 0xb9a88c,
  cheese: 0xf1e4bf,
  fourme: 0xe9dfc4,
  blueVein: 0x6d7f9a,
  verveine: 0x63b52f,
  verveineDark: 0x2f7a2a,
  dried: 0x8fa66a,
  glass: 0xcfe3ea,
  red: 0xc8352b,
  yellow: 0xe2b23c,
  blue: 0x2f62a8,
  white: 0xf6f3ea,
  aubrac: 0xc9a46a,
  salers: 0x7e2a1b,
  muzzle: 0x3a2a22,
  horn: 0xeee3c8,
  hornTip: 0x2b2522,
  pink: 0xe2a0a0,
  hive: [0xe2b23c, 0x3f7f8f, 0xf6f3ea, 0x9b3b32, 0x6e8f3a],
  hay: 0xd8b85a,
  hayDark: 0xc9a24a,
} as const;

/** Parasol (mât + toile 8 pans) centré en (x, z) local. */
function parasol(b: GeometryBatch, f: THREE.Matrix4, x: number, z: number, color: number): void {
  put(b, f, PRIM.box, x, 1.35, z, 0.08, 2.7, 0.08, C.woodDark);
  put(b, f, PRIM.cone8, x, 2.9, z, 1.9, 0.6, 1.9, color);
  put(b, f, PRIM.cyl8, x, 2.58, z, 1.9, 0.06, 1.9, C.white);
}

/** Étal générique : tréteaux + plateau ; façade +Z. */
function stallTable(b: GeometryBatch, f: THREE.Matrix4, cloth: number): void {
  put(b, f, PRIM.box, 0, 0.86, 0.6, 3.0, 0.06, 1.2, cloth);
  for (const x of [-1.3, 1.3]) for (const z of [0.15, 1.05]) put(b, f, PRIM.box, x, 0.42, z, 0.08, 0.84, 0.08, C.woodDark);
}

/** Cagette de légumes posée au sol. */
function crate(b: GeometryBatch, f: THREE.Matrix4, x: number, z: number, fill: number): void {
  put(b, f, PRIM.box, x, 0.16, z, 0.6, 0.32, 0.4, C.wood);
  put(b, f, PRIM.box, x, 0.33, z, 0.52, 0.06, 0.32, fill);
}

/** 1. Lentilles vertes du Puy : sacs de toile ouverts (dessus vert) + pelle. */
function lentilStall(b: GeometryBatch, f: THREE.Matrix4): void {
  stallTable(b, f, C.canvasDark);
  for (let k = 0; k < 4; k++) {
    const x = -1.2 + k * 0.8;
    put(b, f, PRIM.cyl8, x, 1.13, 0.6, 0.28, 0.5, 0.28, C.canvas);
    put(b, f, PRIM.cyl8, x, 1.39, 0.6, 0.27, 0.04, 0.27, C.lentil);
    put(b, f, PRIM.cyl8, x, 1.41, 0.6, 0.31, 0.06, 0.31, C.canvasDark);
  }
  // gros sacs au sol devant l'étal + pelle
  for (const x of [-0.9, 0, 0.9]) {
    put(b, f, PRIM.cyl8, x, 0.4, 1.7, 0.36, 0.8, 0.36, C.canvas);
    put(b, f, PRIM.cyl8, x, 0.81, 1.7, 0.35, 0.04, 0.35, C.lentil);
  }
  put(b, f, PRIM.box, 0.15, 0.95, 1.7, 0.08, 0.05, 0.5, 0x9aa0a6, 0, -0.5);
}

/** 2. Dentelle du Puy : napperons (blancs ajourés stylisés) sur l'étal et sur un pupitre. */
function laceStall(b: GeometryBatch, f: THREE.Matrix4): void {
  stallTable(b, f, 0x4a5f8a);
  for (let k = 0; k < 5; k++) {
    put(b, f, PRIM.cyl12, -1.2 + k * 0.6, 0.9, 0.7, 0.25, 0.01, 0.25, C.lace);
    put(b, f, PRIM.cyl12, -1.2 + k * 0.6, 0.91, 0.7, 0.13, 0.01, 0.13, 0x4a5f8a);
    put(b, f, PRIM.cyl12, -1.2 + k * 0.6, 0.92, 0.7, 0.07, 0.01, 0.07, C.lace);
  }
  // pupitre incliné garni de napperons
  put(b, f, PRIM.box, 0, 1.45, 0.15, 2.6, 1.1, 0.06, C.woodDark, 0, -0.35);
  for (let k = 0; k < 3; k++) {
    put(b, f, PRIM.cyl12, -0.85 + k * 0.85, 1.47, 0.21, 0.33, 0.01, 0.33, C.lace, 0, Math.PI / 2 - 0.35);
  }
}

/** 3. Fromages fermiers : planche de bois, tommes (une entamée), fourmes. */
function cheeseStall(b: GeometryBatch, f: THREE.Matrix4): void {
  stallTable(b, f, C.white);
  put(b, f, PRIM.box, 0, 0.92, 0.6, 2.6, 0.06, 0.9, C.wood);
  for (let k = 0; k < 3; k++) put(b, f, PRIM.cyl12, -1 + k * 0.7, 1.03, 0.55, 0.26, 0.16, 0.26, C.tomme);
  // tomme entamée : part crème
  put(b, f, PRIM.box, -1 + 0.7, 1.03, 0.85, 0.12, 0.16, 0.12, C.cheese, Math.PI / 4);
  for (let k = 0; k < 2; k++) {
    put(b, f, PRIM.cyl8, 0.9 + k * 0.35, 1.12, 0.6, 0.12, 0.34, 0.12, C.fourme);
    put(b, f, PRIM.cyl8, 0.9 + k * 0.35, 1.3, 0.6, 0.11, 0.02, 0.11, C.blueVein);
  }
  // petits fromages de chèvre
  for (let k = 0; k < 4; k++) put(b, f, PRIM.cyl8, -1.1 + k * 0.25, 0.99, 0.95, 0.08, 0.08, 0.08, C.lace);
}

/** 4. Verveine du Velay : vitrine vitrée à 3 étagères de bouteilles vertes + bouquets séchés. */
function verveineStall(b: GeometryBatch, f: THREE.Matrix4): void {
  stallTable(b, f, C.yellow);
  // vitrine (cadre bois, fond clair, façade vitrée)
  put(b, f, PRIM.box, 0, 1.7, 0.1, 2.4, 1.7, 0.5, C.woodDark);
  put(b, f, PRIM.box, 0, 1.7, 0.36, 2.2, 1.5, 0.04, C.glass);
  for (let row = 0; row < 3; row++) {
    const y = 1.0 + row * 0.5;
    put(b, f, PRIM.box, 0, y, 0.15, 2.2, 0.04, 0.4, C.wood);
    for (let k = 0; k < 6; k++) {
      const x = -0.9 + k * 0.36;
      const col = (k + row) % 3 === 0 ? C.verveineDark : C.verveine;
      put(b, f, PRIM.cyl8, x, y + 0.15, 0.2, 0.07, 0.26, 0.07, col);
      put(b, f, PRIM.box, x, y + 0.33, 0.2, 0.04, 0.1, 0.04, col);
    }
  }
  // bouquets séchés dans un pot, sur l'étal
  put(b, f, PRIM.cyl8, 1.1, 1.0, 0.9, 0.14, 0.22, 0.14, C.red);
  for (let k = 0; k < 4; k++) put(b, f, PRIM.cone4, 1.1 + (k - 1.5) * 0.08, 1.35, 0.9, 0.08, 0.5, 0.08, C.dried, 0, 0, (k - 1.5) * 0.18);
  for (let k = 0; k < 3; k++) {
    put(b, f, PRIM.cyl8, -1.1 + k * 0.3, 1.02, 0.95, 0.07, 0.26, 0.07, C.verveine);
    put(b, f, PRIM.box, -1.1 + k * 0.3, 1.2, 0.95, 0.04, 0.1, 0.04, C.verveine);
  }
}

/** 5. Vache (Aubrac ou Salers), corps selon +X local, posée à y = 0. */
export function cow(b: GeometryBatch, f: THREE.Matrix4, salers: boolean): void {
  const coat = salers ? C.salers : C.aubrac;
  put(b, f, PRIM.box, 0, 1.15, 0, 2.0, 0.95, 0.9, coat);
  put(b, f, PRIM.box, 0.75, 1.3, 0, 0.5, 0.9, 0.95, coat);
  for (const x of [-0.75, 0.7]) for (const z of [-0.3, 0.3]) put(b, f, PRIM.box, x, 0.36, z, 0.2, 0.72, 0.2, coat);
  for (const x of [-0.75, 0.7]) for (const z of [-0.3, 0.3]) put(b, f, PRIM.box, x, 0.04, z, 0.22, 0.08, 0.22, C.muzzle);
  put(b, f, PRIM.box, 1.25, 1.35, 0, 0.55, 0.5, 0.45, coat);
  put(b, f, PRIM.box, 1.55, 1.25, 0, 0.18, 0.3, 0.38, salers ? 0xc98b7a : C.muzzle);
  if (!salers) put(b, f, PRIM.box, 1.38, 1.45, 0, 0.3, 0.12, 0.47, 0xe6d3a8); // tour des yeux clair (Aubrac)
  for (const s of [-1, 1]) {
    put(b, f, PRIM.box, 1.2, 1.55, s * 0.28, 0.08, 0.1, 0.2, coat);
    // cornes en lyre (Aubrac : courtes, pointes noires ; Salers : longues)
    const len = salers ? 0.55 : 0.4;
    put(b, f, PRIM.cone4, 1.25, 1.75, s * (0.3 + len * 0.3), 0.06, len, 0.06, C.horn, 0, s * 0.6, 0);
    put(b, f, PRIM.cone4, 1.25, 1.75 + len * 0.55, s * (0.3 + len * 0.55), 0.03, 0.12, 0.03, C.hornTip, 0, s * 0.2, 0);
  }
  put(b, f, PRIM.box, -1.05, 1.0, 0, 0.06, 0.8, 0.06, coat, 0, 0, -0.2);
  put(b, f, PRIM.box, -0.2, 0.62, 0, 0.35, 0.16, 0.3, C.pink);
}

/** 6. Ruche Dadant (pied, corps, hausse, toit) — couleurs vives. */
function hive(b: GeometryBatch, f: THREE.Matrix4, x: number, z: number, color: number): void {
  put(b, f, PRIM.box, x, 0.2, z, 0.5, 0.4, 0.5, C.woodDark);
  put(b, f, PRIM.box, x, 0.65, z, 0.62, 0.5, 0.55, color);
  put(b, f, PRIM.box, x, 1.05, z, 0.62, 0.3, 0.55, color === C.hive[2] ? C.hive[0] : C.white);
  put(b, f, PRIM.box, x, 1.27, z, 0.74, 0.12, 0.68, 0x8f9aa3);
  put(b, f, PRIM.box, x, 0.47, z + 0.29, 0.3, 0.04, 0.04, C.muzzle);
}

export interface MonistrolDetails {
  group: THREE.Group;
  cowCount: number;
}

export function addMonistrolDetails(ctx: DecorCtx): MonistrolDetails {
  const { spline, L, track } = ctx;
  const W = WALL_HALF_WIDTH;
  const b = new GeometryBatch();
  const rand = mulberry32(43121);
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const f = new THREE.Matrix4();
  const keep = (m: THREE.Matrix4, r: number): void => {
    const c = new THREE.Vector3().setFromMatrixPosition(m);
    ctx.keepOut.push({ x: c.x, z: c.z, r });
  };

  // --- Marché de la place (côté droit, s ≈ 10 → 42 m après la ligne) ; les conscrits y mettent leurs tablées
  if (!ctx.fete) {
    const stalls = [lentilStall, laceStall, cheeseStall, verveineStall];
    const parasols = [C.red, C.white, C.yellow, C.blue];
    const lat = W + 5;
    stalls.forEach((build, i) => {
      const s = 11 + i * 9.5;
      spline.frameAt(s, P, T, R);
      // posé sur le dallage de la place du Vallat (town.ts)
      roadsideFrame(ctx, s, lat, f, P.y + PLACE_PAVING_TOP);
      build(b, f);
      parasol(b, f, 0, 0.7, parasols[i]);
      crate(b, f, 1.9 - (i % 2) * 3.8, 1.5, i % 2 ? 0xd9572b : 0x7fae3e);
      keep(f, 6.5);
    });
    // guirlande de dentelle ajourée au-dessus du marché (mâts aux extrémités, losanges blancs)
    const sA = 6.6;
    const sB = 43.6;
    const pts: THREE.Vector3[] = [];
    for (const s of [sA, sB]) {
      spline.frameAt(s, P, T, R);
      roadsideFrame(ctx, s, lat + 1.4, f, P.y + PLACE_PAVING_TOP);
      put(b, f, PRIM.box, 0, 1.8, 0, 0.12, 3.6, 0.12, C.woodDark);
      pts.push(new THREE.Vector3(0, 3.55, 0).applyMatrix4(f));
    }
    const n = 40;
    const dir = new THREE.Vector3().subVectors(pts[1], pts[0]);
    const yaw = Math.atan2(dir.x, dir.z);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const sc = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      p.lerpVectors(pts[0], pts[1], u);
      p.y -= 0.9 * Math.sin(u * Math.PI);
      // cordon
      if (k < n) {
        m.compose(p.clone().addScaledVector(dir, 0.5 / n), q.setFromEuler(e.set(0, yaw, 0)), sc.set(0.03, 0.03, dir.length() / n));
        b.add(PRIM.box, m, C.lace);
      }
      // losange de dentelle (plaque fine tournée à 45°) + petit jour central
      m.compose(p.clone().setY(p.y - 0.28), q.setFromEuler(e.set(0, yaw + Math.PI / 2, Math.PI / 4, 'YXZ')), sc.set(0.32, 0.32, 0.02));
      b.add(PRIM.box, m, C.lace);
    }
  }

  // --- Vaches dans les prés de la remontée
  let cowCount = 0;
  {
    const range = MONISTROL_ZONES.climb;
    for (let attempt = 0; attempt < 60 && cowCount < 7 && !ctx.hiver; attempt++) {
      const s = (range[0] + (range[1] - range[0]) * (0.08 + 0.84 * rand())) * L;
      const side = rand() < 0.5 ? -1 : 1;
      const lat = side * (W + 6.5 + rand() * 9);
      spline.frameAt(s, P, T, R);
      const x = P.x + R.x * lat;
      const z = P.z + R.z * lat;
      if (Math.abs(spline.lateralOf(x, z)) < W + 5) continue;
      if (isKeptOut(ctx, x, z, 3.5)) continue;
      const y = ctx.height(x, z);
      const yaw = rand() * Math.PI * 2;
      f.makeRotationY(yaw).scale(new THREE.Vector3(1.3, 1.3, 1.3)).setPosition(x, y, z);
      cow(b, f, cowCount % 3 === 1);
      ctx.keepOut.push({ x, z, r: 3.5 });
      cowCount++;
    }
  }

  // --- Ruches au bord d'un pré, balles de foin
  {
    const range = MONISTROL_ZONES.woods;
    const sH = (range[0] + (range[1] - range[0]) * 0.35) * L;
    roadsideFrame(ctx, sH, -(W + 7), f);
    for (let k = 0; k < 5; k++) hive(b, f, -3 + k * 1.5, 0, C.hive[k % C.hive.length]);
    keep(f, 5);

    const sF = (range[0] + (range[1] - range[0]) * 0.7) * L;
    roadsideFrame(ctx, sF, W + 8, f);
    for (let k = 0; k < 3; k++) put(b, f, PRIM.cyl8, -2.4 + k * 1.7, 0.75, 0, 0.75, 1.3, 0.75, k % 2 ? C.hayDark : C.hay, 0, Math.PI / 2);
    put(b, f, PRIM.cyl8, -1.55, 2.0, 0, 0.75, 1.3, 0.75, C.hay, 0, Math.PI / 2);
    for (let k = 0; k < 3; k++) put(b, f, PRIM.box, 3.2, 0.25 + k * 0.5, -0.6 + (k % 2) * 0.3, 1.1, 0.5, 0.5, C.hay);
    keep(f, 5.5);
    // petit abri à ruches (toit de tuiles) derrière les ruches
    roadsideFrame(ctx, sH, -(W + 9.2), f);
    for (const x of [-3.8, 3.8]) put(b, f, PRIM.box, x, 0.9, 0, 0.15, 1.8, 0.15, C.woodDark);
    const roof = new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 1.8, 0.8));
    addGable(b, roof, 2.2, 0.6, 8.2, PAL.tile);
  }

  const mesh = new THREE.Mesh(b.build(), track.materials.structure);
  mesh.name = 'monistrol:details:props';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.name = MONISTROL_DETAILS_NAME;
  group.add(mesh);
  track.decor.add(group);
  return { group, cowCount };
}
