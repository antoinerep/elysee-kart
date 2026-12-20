/**
 * Château des Évêques du Puy (monument héros, research-cities-3 §A1) — v3, retour PO « pas ressemblant ».
 *
 * Le vrai château est BAS, MASSIF et SOBRE : un vaste quadrilatère autour d'une cour (que la piste
 * traverse), sans tourelle pointue ni drapeau :
 *  - grand corps de logis XVIIe côté bourg (est) : 3 niveaux, enduit clair, fenêtres
 *    rectangulaires régulières à meneaux et encadrement de pierre claire, toit en croupe de tuiles
 *    brun-rouge à faible pente, 3 lucarnes, cheminées ; escalier d'accès monumental EN FER À CHEVAL
 *    (deux rampes courbes symétriques, rampe de fer forgé) devant sa porte ;
 *  - aile ouest plus basse (2 niveaux) ;
 *  - aile sud (face aux gorges) : porche en arc brisé (XIVe, goulet de la piste) surmonté de la
 *    grande GALERIE MÉRIDIONALE à arcades en plein cintre ;
 *  - « grosse tour » RONDE de Jean de Bourbon (angle sud-est), trapue et arasée : dépasse le logis
 *    d'un seul étage, bandeau de corbeaux et toit conique très bas ; tour du Buisson (sud-ouest),
 *    ronde, plus modeste ;
 *  - aile nord simple, porte de sortie ;
 *  - socle de granit gris-rose (éperon) sous tout le quadrilatère.
 * Tout est fusionné dans `ctx.props` (aucun draw call supplémentaire). Détails de façade = quads
 * (2 triangles) plutôt que des boîtes (12) : budget triangles du circuit.
 */
import * as THREE from 'three';
import type { GeometryBatch } from '../../TrackBuilder';
import { CHATEAU_GATE_HALF, CHATEAU_GATE_OFFSET, WALL_HALF_WIDTH } from './layout';
import { PAL, PRIM, addGable, put, trackFrame, type DecorCtx } from './shared';

/** Profondeur des fondations sous la cour (couvre le talus de la butte). */
const FOUND = -17;
const WING_OUT = WALL_HALF_WIDTH + 9; // bord extérieur des ailes (m)
const WING_IN = WALL_HALF_WIDTH + 1; // bord intérieur (côté cour)
/** Signe du x local (repère `castleFrame`) du côté est / bourg : la piste monte vers le nord (+Z monde). */
const EAST = 1;
const MIRROR_X = new THREE.Matrix4().makeScale(-1, 1, 1);

/**
 * Repère DIRECT aligné sur la piste à l'abscisse s : x = gauche (−right), y = haut, z = tangente.
 * (`trackFrame` = (right, up, tangente) est indirect : ses primitives Three seraient retournées —
 * faces arrière visibles, intérieur des tours apparent.)
 */
export function castleFrame(ctx: DecorCtx, s: number, out: THREE.Matrix4): THREE.Matrix4 {
  return trackFrame(ctx, s, out).multiply(MIRROR_X);
}

/** Couleurs propres au château (⚠️ plausibles : enduit clair, pierre beige, granit). */
const CH = {
  render: 0xe4d6bb, // enduit clair du logis
  renderShade: 0xd6c6a8,
  stone: 0xc2b195, // pierre beige des tours et encadrements
  trim: 0xeae2d0, // encadrements de fenêtres (pierre claire)
  plinth: PAL.granite,
  iron: 0x2e2c2b,
  roof: 0xa94f30, // tuile brun-rouge
  roofDark: 0x8a3f26,
};

// Géométries propres (créées une fois) : cylindre/cône ouverts à 16 pans pour les tours rondes.
const TOWER_CYL = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true);
const TOWER_CONE = new THREE.ConeGeometry(1, 1, 16, 1, true);
/** Talus (base évasée) des tours : tronc de cône ouvert. */
const TOWER_BATTER = new THREE.CylinderGeometry(1, 1.15, 1, 16, 1, true);

// ---------------------------------------------------------------------------
// Aides de façade (quads plats, exportées pour la ville)
// ---------------------------------------------------------------------------

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _f = new THREE.Vector3();
const _col = new THREE.Color();

/**
 * Panneau rectangulaire plat (2 triangles) centré en (x, y, z) du repère `m`, de normale locale
 * (nx, 0, nz) normalisée ; largeur `w` dans le plan horizontal, hauteur `h` verticale.
 */
export function panel(
  b: GeometryBatch,
  m: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  nx: number,
  nz: number,
  color: number,
): void {
  const ux = -nz * (w / 2);
  const uz = nx * (w / 2);
  const hh = h / 2;
  _a.set(x - ux, y - hh, z - uz).applyMatrix4(m);
  _b.set(x + ux, y - hh, z + uz).applyMatrix4(m);
  _c.set(x + ux, y + hh, z + uz).applyMatrix4(m);
  _d.set(x - ux, y + hh, z - uz).applyMatrix4(m);
  _f.set(nx, 0, nz).transformDirection(m);
  b.quad(_a, _b, _c, _d, _col.set(color), _f);
}

/** Baie en plein cintre plate : rectangle + demi-disque (6 secteurs) ; (x, y) = centre du bas. */
export function archPanel(
  b: GeometryBatch,
  m: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  nx: number,
  nz: number,
  color: number,
): void {
  const r = w / 2;
  const rect = Math.max(0.01, h - r);
  panel(b, m, x, y + rect / 2, z, w, rect, nx, nz, color);
  const tx = -nz;
  const tz = nx;
  const cy = y + rect;
  _col.set(color);
  _f.set(nx, 0, nz).transformDirection(m);
  const N = 6;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI;
    const a1 = ((i + 1) / N) * Math.PI;
    _a.set(x, cy, z).applyMatrix4(m);
    _b.set(x + tx * r * Math.cos(a0), cy + r * Math.sin(a0), z + tz * r * Math.cos(a0)).applyMatrix4(m);
    _c.set(x + tx * r * Math.cos(a1), cy + r * Math.sin(a1), z + tz * r * Math.cos(a1)).applyMatrix4(m);
    b.tri(_a, _b, _c, _col, _f);
  }
}

/** Fenêtre XVIIe à meneau et traverse : encadrement de pierre claire, vitrage sombre, croisée. */
export function mullionWindow(
  b: GeometryBatch,
  m: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  nx: number,
  nz: number,
  w = 1.5,
  h = 2.2,
): void {
  const e = 0.03;
  panel(b, m, x, y, z, w + 0.5, h + 0.5, nx, nz, CH.trim);
  panel(b, m, x + nx * e, y, z + nz * e, w, h, nx, nz, PAL.window);
  panel(b, m, x + nx * 2 * e, y, z + nz * 2 * e, 0.16, h, nx, nz, CH.trim);
  panel(b, m, x + nx * 2 * e, y + h * 0.18, z + nz * 2 * e, w, 0.16, nx, nz, CH.trim);
}

/**
 * Toit en croupe (4 pans) de base w × d (x × z) posé à y = 0 du repère `m`, faîtage selon z.
 * 6 triangles : plus léger qu'un pignon + gouttereaux, et typique des toits bas de tuile.
 */
export function addHip(b: GeometryBatch, m: THREE.Matrix4, w: number, h: number, d: number, color: number): void {
  const hw = w / 2;
  const hd = d / 2;
  const r = Math.max(0, hd - hw); // demi-longueur du faîtage
  _col.set(color);
  const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
  const r0 = P(0, h, -r);
  const r1 = P(0, h, r);
  const c00 = P(-hw, 0, -hd);
  const c10 = P(hw, 0, -hd);
  const c11 = P(hw, 0, hd);
  const c01 = P(-hw, 0, hd);
  b.quad(c00, c01, r1, r0, _col, D(-h, hw, 0));
  b.quad(c10, c11, r1, r0, _col, D(h, hw, 0));
  b.tri(c00, c10, r0, _col, D(0, hw, -h));
  b.tri(c01, c11, r1, _col, D(0, hw, h));
}

// ---------------------------------------------------------------------------
// Château
// ---------------------------------------------------------------------------

/** Mur percé d'un arc brisé : remplissage entre l'arc et `top`, faces avant/arrière + intrados. */
function addPointedArch(
  batch: GeometryBatch,
  frame: THREE.Matrix4,
  half: number,
  spring: number,
  apex: number,
  top: number,
  z0: number,
  z1: number,
  wallColor: number,
  soffitColor: number,
): void {
  const cw = new THREE.Color(wallColor);
  const cs = new THREE.Color(soffitColor);
  const P = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(frame);
  const D = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(frame);
  const N = 6;
  const k = Math.sin(Math.PI / 3);
  for (const sd of [-1, 1]) {
    for (let i = 0; i < N; i++) {
      const u0 = i / N;
      const u1 = (i + 1) / N;
      const x0 = sd * half * (1 - u0);
      const x1 = sd * half * (1 - u1);
      const y0 = spring + ((apex - spring) * Math.sin((u0 * Math.PI) / 3)) / k;
      const y1 = spring + ((apex - spring) * Math.sin((u1 * Math.PI) / 3)) / k;
      batch.quad(P(x0, y0, z0), P(x1, y1, z0), P(x1, top, z0), P(x0, top, z0), cw, D(0, 0, -1));
      batch.quad(P(x0, y0, z1), P(x1, y1, z1), P(x1, top, z1), P(x0, top, z1), cw, D(0, 0, 1));
      const mx = (x0 + x1) / 2;
      const my = (y0 + y1) / 2;
      batch.quad(P(x0, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y0, z1), cs, D(-mx, spring - 2 - my, 0));
    }
  }
}

/**
 * Tour ronde trapue arasée : fût de pierre sur socle de granit, bandeau de corbeaux, toit conique
 * très bas (pas de flèche), quelques baies rectangulaires tournées vers `faces` (angles en rad).
 */
function addRoundTower(
  b: GeometryBatch,
  f: THREE.Matrix4,
  x: number,
  z: number,
  r: number,
  h: number,
  faces: number[],
): void {
  put(b, f, TOWER_CYL, x, (FOUND + h) / 2, z, r, h - FOUND, r, CH.stone);
  // talus (base évasée en granit)
  put(b, f, TOWER_BATTER, x, 0.5, z, r, 3, r, CH.plinth);
  put(b, f, TOWER_CYL, x, -5, z, r * 1.15, 12, r * 1.15, CH.plinth);
  // bandeau de corbeaux (mâchicoulis bouchés, XVe) puis toit conique bas en tuile
  put(b, f, TOWER_CYL, x, h - 0.7, z, r + 0.45, 1.4, r + 0.45, PAL.stoneDark);
  put(b, f, TOWER_CONE, x, h + (r * 0.55) / 2, z, r + 0.7, r * 0.55, r + 0.7, CH.roof);
  // baies rectangulaires (2 niveaux), plus un cordon de pierre claire à mi-hauteur
  put(b, f, TOWER_CYL, x, h * 0.5, z, r + 0.06, 0.35, r + 0.06, CH.trim);
  for (const a of faces) {
    const nx = Math.cos(a);
    const nz = Math.sin(a);
    for (const y of [h * 0.34, h * 0.7]) {
      panel(b, f, x + nx * (r + 0.05), y, z + nz * (r + 0.05), 1.4, 2.0, nx, nz, CH.trim);
      panel(b, f, x + nx * (r + 0.09), y, z + nz * (r + 0.09), 0.9, 1.6, nx, nz, PAL.window);
    }
  }
}

/** Escalier monumental en fer à cheval contre une façade de normale +x (mur en x = xw), porte au centre z = 0. */
function addHorseshoeStair(b: GeometryBatch, f: THREE.Matrix4, xw: number, top: number): void {
  const R = 4.6;
  const width = 2.0;
  const land = 1.8; // profondeur du palier
  // palier (plein sur toute la hauteur) + garde-corps
  put(b, f, PRIM.box, xw + land / 2, (FOUND / 4 + top) / 2, 0, land, top - FOUND / 4, 4.4, CH.stone);
  put(b, f, PRIM.box, xw + land - 0.05, top + 0.5, 0, 0.08, 1.0, 4.4, CH.iron);
  // porte d'honneur + armoiries de l'évêque au-dessus
  archPanel(b, f, xw + 0.02, top, 0, 1.8, 3.2, 1, 0, PAL.stoneDark);
  archPanel(b, f, xw + 0.05, top, 0, 1.4, 2.9, 1, 0, 0x4a3426);
  panel(b, f, xw + 0.04, top + 4.3, 0, 1.4, 1.6, 1, 0, 0x7a2a3a);
  panel(b, f, xw + 0.07, top + 4.4, 0, 0.45, 0.8, 1, 0, 0xe2b23c);
  // deux rampes en quart de cercle : partent du palier selon ±z et descendent vers +x
  const N = 9;
  for (const sd of [-1, 1]) {
    for (let i = 0; i < N; i++) {
      const u = (i + 0.5) / N;
      const a = u * (Math.PI / 2);
      const cx = xw + land - 0.2 + R * (1 - Math.cos(a));
      const cz = sd * (2.2 + R * Math.sin(a));
      const y = top * (1 - u);
      const yaw = sd > 0 ? a : -a; // tangente : de ±z vers +x
      const seg = (R * Math.PI) / 2 / N + 0.15;
      const hh = y - FOUND / 4;
      put(b, f, PRIM.box, cx, FOUND / 4 + hh / 2, cz, width, hh, seg, CH.stone, yaw);
      // rampe de fer forgé (côté extérieur)
      const ox = -Math.cos(a) * (width / 2 - 0.05);
      const oz = sd * Math.sin(a) * (width / 2 - 0.05);
      put(b, f, PRIM.box, cx + ox, y + 0.55, cz + oz, 0.07, 0.9, seg, CH.iron, yaw);
    }
    // pied de rampe : bornes de pierre
    put(b, f, PRIM.box, xw + land - 0.2 + R + 0.3, 0.5, sd * (2.2 + R + 0.2), 0.7, 1.0, 0.7, PAL.stoneDark);
  }
}

export function addChateau(ctx: DecorCtx): void {
  const { props, lay, spline } = ctx;
  const GH = CHATEAU_GATE_HALF;
  const frame = new THREE.Matrix4();
  const tmp = new THREE.Matrix4();
  const wingLen = 2 * CHATEAU_GATE_OFFSET - 8;
  const w = WING_OUT - WING_IN;

  // --- Ailes latérales : grand logis XVIIe à l'est (côté bourg), aile basse à l'ouest
  castleFrame(ctx, lay.chateauS, frame);
  for (const sd of [-1, 1]) {
    const logis = sd === EAST;
    const top = logis ? 14 : 9.5;
    const cx = (sd * (WING_IN + WING_OUT)) / 2;
    const col = logis ? CH.render : CH.renderShade;
    // Le logis est prolongé de 4 m au sud : la piste tourne de ≈ 14° entre la cour et le porche
    // sud, l'angle sud-est du logis rejoint ainsi l'aile du porche et la grosse tour (pas de jour).
    const ext = logis ? 4 : 0;
    const len = wingLen + ext;
    const zc = -ext / 2;
    put(props, frame, PRIM.box, cx, (FOUND + top) / 2, zc, w, top - FOUND, len, col);
    // socle de granit (éperon) et corniche moulurée
    put(props, frame, PRIM.box, cx + sd * 0.25, (FOUND + 1.2) / 2, zc, w + 0.5, 1.2 - FOUND, len + 0.4, CH.plinth);
    put(props, frame, PRIM.box, cx, top - 0.2, zc, w + 0.5, 0.4, len + 0.5, CH.trim);
    // toit en croupe de tuiles, faible pente
    tmp.multiplyMatrices(frame, new THREE.Matrix4().makeTranslation(cx, top, zc));
    addHip(props, tmp, w + 1.4, logis ? 3.0 : 2.4, len + 1.4, CH.roof);
    // fenêtres régulières à meneaux (cour + extérieur)
    const floors = logis ? [2.6, 6.6, 10.6] : [2.6, 6.4];
    for (let z = -wingLen / 2 + 3; z <= wingLen / 2 - 2.5; z += 4.2) {
      for (const y of floors) {
        mullionWindow(props, frame, sd * (WING_IN - 0.02), y, z, -sd, 0);
        // côté extérieur : la porte d'honneur et l'escalier occupent le centre du logis
        if (logis && Math.abs(z) < 3 && y < 8) continue;
        mullionWindow(props, frame, sd * (WING_OUT + 0.02), y, z, sd, 0);
      }
    }
    if (logis) {
      // repère tourné de π (x local = vers l'extérieur du logis ; symétrique en z)
      const lf = new THREE.Matrix4().multiplyMatrices(frame, new THREE.Matrix4().makeRotationY(sd > 0 ? 0 : Math.PI));
      // lucarnes à fronton côté bourg + souches de cheminée
      for (const z of [-13.5, 0, 13.5]) {
        put(props, lf, PRIM.box, WING_OUT - 0.6, top + 1.1, z, 1.6, 2.2, 1.8, CH.render);
        mullionWindow(props, lf, WING_OUT + 0.22, top + 1.15, z, 1, 0, 0.9, 1.1);
        tmp.multiplyMatrices(lf, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(WING_OUT - 0.6, top + 2.2, z));
        addGable(props, tmp, 2.2, 1.0, 2.2, CH.roofDark);
      }
      for (const z of [-17, 8]) put(props, lf, PRIM.box, Math.abs(cx), top + 2.6, z, 1.1, 2.6, 1.8, CH.renderShade);
      addHorseshoeStair(props, lf, WING_OUT, 4.4);
    }
  }

  // --- Ailes des porches : sud (galerie méridionale + porche ogival), nord (sortie)
  const gates: Array<{ s: number; entry: boolean }> = [
    { s: lay.chateauS - CHATEAU_GATE_OFFSET, entry: true },
    { s: lay.chateauS + CHATEAU_GATE_OFFSET, entry: false },
  ];
  const gp = new THREE.Vector3();
  for (const g of gates) {
    castleFrame(ctx, g.s, frame);
    const depth = 8;
    const top = g.entry ? 15.5 : 10.5;
    const bw = WING_OUT - GH;
    const out = g.entry ? -1 : 1; // normale de la façade extérieure (−z au sud)
    const zo = (out * depth) / 2;
    for (const sd of [-1, 1]) {
      put(props, frame, PRIM.box, sd * (GH + bw / 2), (FOUND + top) / 2, 0, bw, top - FOUND, depth, CH.render);
      put(props, frame, PRIM.box, sd * (GH + bw / 2), (FOUND + 1.2) / 2, 0, bw, 1.2 - FOUND, depth + 0.5, CH.plinth);
    }
    addPointedArch(props, frame, GH, g.entry ? 6.5 : 5.5, g.entry ? 10.2 : 8.6, top, -depth / 2, depth / 2, CH.render, PAL.stoneDark);
    put(props, frame, PRIM.box, 0, top - 0.2, 0, 2 * WING_OUT + 0.5, 0.4, depth + 0.5, CH.trim);
    tmp.multiplyMatrices(frame, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, top, 0));
    addHip(props, tmp, depth + 1.4, 2.4, 2 * WING_OUT + 1.4, CH.roof);
    if (g.entry) {
      // grande galerie méridionale : arcades en plein cintre sur toute la façade sud, au-dessus du porche
      panel(props, frame, 0, 11.6, zo + out * 0.03, 29, 0.35, 0, out, CH.trim); // appui
      panel(props, frame, 0, 14.85, zo + out * 0.03, 29, 0.3, 0, out, CH.trim); // cordon
      for (let k = -5; k <= 5; k++) {
        const x = k * 2.7;
        archPanel(props, frame, x, 11.8, zo + out * 0.05, 1.9, 2.75, 0, out, CH.trim);
        archPanel(props, frame, x, 11.8, zo + out * 0.08, 1.5, 2.5, 0, out, 0x3b3530);
        // balustre de la galerie
        panel(props, frame, x, 12.2, zo + out * 0.11, 1.5, 0.12, 0, out, CH.trim);
      }
      // baies basses régulières de part et d'autre du porche
      for (const sd of [-1, 1]) {
        for (const xx of [GH + 2.6, GH + 5.6]) mullionWindow(props, frame, sd * xx, 4.2, zo + out * 0.02, 0, out, 1.3, 2.0);
      }
      // « grosse tour » ronde (sud-est, trapue, arasée) et tour du Buisson (sud-ouest), plus basse,
      // accolées aux extrémités de l’aile (le toit de l’aile vient buter contre elles)
      // baies tournées vers le sud, le sud-est et l'est (grosse tour), le sud-ouest et l'ouest (Buisson)
      addRoundTower(props, frame, EAST * (WING_OUT + 5.5), 0, 8, 18.5, [-Math.PI / 2, -Math.PI / 4, 0, Math.PI / 4]);
      addRoundTower(props, frame, -EAST * (WING_OUT + 3.6), 0, 6, 13, [-Math.PI / 2, (-3 * Math.PI) / 4, Math.PI]);
    } else {
      for (const sd of [-1, 1]) {
        for (const xx of [GH + 3.5, GH + 9]) {
          for (const y of [3, 7]) mullionWindow(props, frame, sd * xx, y, zo + out * 0.02, 0, out, 1.3, 2.0);
        }
      }
    }
    // Piliers solides du goulet (le kart ne peut pas passer au-delà de ±GH)
    for (const sd of [-1, 1]) {
      for (const lat of [GH + 1.2, GH + 3.5]) {
        for (const dz of [-2.8, 0, 2.8]) {
          gp.set(sd * lat, 0, dz).applyMatrix4(frame);
          const hit = spline.sampleGround(gp.x, gp.z);
          gp.y = hit ? hit.height : gp.y;
          ctx.obstacles.push({ position: gp.clone(), radius: 1.25 });
        }
      }
    }
    const c = new THREE.Vector3(0, 0, 0).applyMatrix4(frame);
    ctx.keepOut.push({ x: c.x, z: c.z, r: WING_OUT + 10 });
  }
  const cc = new THREE.Vector3(0, 0, 0).applyMatrix4(castleFrame(ctx, lay.chateauS, frame));
  ctx.keepOut.push({ x: cc.x, z: cc.z, r: WING_OUT + 14 });
}
