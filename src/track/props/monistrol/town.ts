/**
 * Petit centre ancien de Monistrol (research-cities-3 §A2) — v3, retour PO « fais un petit centre
 * qui ressemble au petit centre de Monistrol ».
 *
 *  - Ruelles étroites en pente bordées de maisons mitoyennes de 2 à 4 niveaux : enduits beige,
 *    ocre, rose pâle, gris rosé, volets de bois (vert-gris, bleu-gris, brun), génoise sous l'avant-toit,
 *    appuis et linteaux de pierre, quelques boutiques en rez-de-chaussée, toits à 2 pans de tuiles
 *    rouge-brun à faible pente ; alignement et hauteurs irréguliers.
 *  - Église Saint-Marcellin (XIIe, clocher de 1657) : nef + bas-côtés, abside, contreforts, clocher
 *    carré de pierre à baies géminées et toit pyramidal bas.
 *  - Tour de l'Arbret : tour RONDE, seul vestige du rempart, avec un pan de courtine et sa poterne.
 *  - Place du Vallat (côté droit de la ligne) : dallage de granit, façade classique du couvent des
 *    Ursulines (avant-corps à fronton, baies régulières, clocheton), fontaine-bassin, platanes,
 *    terrasse de café ; le marché aux lentilles et à la dentelle (details.ts) s'y installe.
 *  - Portique de départ.
 * Tout est fusionné dans `ctx.props` (aucun draw call en plus) : les maisons ne sont pas des
 * InstancedMesh mais un seul maillage fusionné à couleurs de sommet (variation par maison, 0 draw
 * call supplémentaire) ; les détails de façade sont des quads (2 triangles).
 */
import * as THREE from 'three';
import { MONISTROL_ZONES, WALL_HALF_WIDTH, inRange } from './layout';
import { PAL, PRIM, addGable, isKeptOut, put, roadsideFrame, type DecorCtx } from './shared';
import { addHip, archPanel, castleFrame, mullionWindow, panel } from './chateau';

/** Cote (m, au-dessus de la chaussée) du dallage de la place du Vallat — le marché s'y pose. */
export const PLACE_PAVING_TOP = 0.06;
/** Étendue de la place (abscisses relatives à la ligne, m) et latéral intérieur (côté droit). */
export const PLACE_S0 = -34;
export const PLACE_S1 = 50;

/** Enduits (⚠️ plausibles) : beige, ocre, rose pâle, gris rosé, gris, pierre. */
const HOUSE_COLORS = [0xe3cfa8, 0xd9b27a, 0xe8d6b5, 0xcdb2a8, 0xdcc0b0, 0xbfb6aa, 0xd2a46a, PAL.stone, 0xc9b9a0];
/** Volets de bois peints : vert-gris, bleu-gris, brun, vert d'eau, sang-de-bœuf (rare). */
const SHUTTERS = [0x6f8a7e, 0x6d7f94, 0x7a5a3c, 0x8fa09a, 0x6f8a7e, 0x6d7f94, 0x9b3b32];
export const ROOFS = [PAL.tile, PAL.tileDark, 0xa65a3a, 0xb8623e];
const GENOISE = 0xeadfc8;
const SILL = 0xd9d0c0;
const DOOR = 0x5a3a26;
const SHOP_SIGNS = [0x2f5f74, 0x7a2a3a, 0x3f6b3a, 0x8a6a2a];
const CHURCH_STONE = 0xb8ab97;
const BELFRY_STONE = 0xaaa092;
const URSULINE = 0xeee2c8;
const URSULINE_TRIM = 0xf7f1e4;

export function addTown(ctx: DecorCtx): void {
  addChurch(ctx);
  addArbret(ctx);
  addPlaceDuVallat(ctx);
  addStartGantry(ctx);
  addHouses(ctx);
}

/** Église Saint-Marcellin (côté gauche de la place, avant la ligne). */
function addChurch(ctx: DecorCtx): void {
  const { props, L } = ctx;
  const W = WALL_HALF_WIDTH;
  const f = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const s = 0.972 * L;
  roadsideFrame(ctx, s, -(W + 16), f);
  // repère : z vers la route (côté place), x le long de la route ; clocher à l'ouest (−x), abside à l'est (+x)
  // nef + bas-côtés
  put(props, f, PRIM.box, 1, 5, 0, 22, 14, 9, CHURCH_STONE);
  for (const sz of [-1, 1]) {
    put(props, f, PRIM.box, 1, 2, sz * 6.2, 22, 8, 3.4, CHURCH_STONE);
    m.multiplyMatrices(f, new THREE.Matrix4().makeTranslation(1, 6, sz * 6.2));
    addHip(props, m, 3.9, 1.2, 22.6, PAL.tileDark);
    // contreforts
    for (const x of [-8, -2.5, 3, 8.5]) put(props, f, PRIM.box, x, 2, sz * 8.1, 0.9, 6, 0.8, BELFRY_STONE);
  }
  m.multiplyMatrices(f, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(1, 12, 0));
  addGable(props, m, 9.8, 3.2, 22.6, PAL.tile);
  // baies hautes (plein cintre) de la nef + baies des bas-côtés, côté place
  for (const x of [-6, -1, 4, 9]) {
    archPanel(props, f, x, 8.4, 4.52, 1, 2.2, 0, 1, PAL.window);
    archPanel(props, f, x + 1.2, 2.2, 7.92, 0.9, 2, 0, 1, PAL.window);
  }
  // abside semi-circulaire (est) + toit en demi-cône
  put(props, f, PRIM.halfCyl, 12, 3.2, 0, 4.4, 10, 4.4, CHURCH_STONE);
  put(props, f, PRIM.halfCone, 12, 9.3, 0, 4.8, 2.4, 4.8, PAL.tile);
  // portail roman sur le bas-côté côté place : voussures + porte
  archPanel(props, f, 1.5, 0, 7.93, 3.6, 4.6, 0, 1, BELFRY_STONE);
  archPanel(props, f, 1.5, 0, 7.96, 2.6, 3.9, 0, 1, DOOR);
  // clocher carré de 1657 (pierre) : cordons, baies géminées, toit pyramidal bas
  const cx = -12.5;
  const ch = 23;
  put(props, f, PRIM.box, cx, (ch - 4) / 2, 0, 7, ch + 4, 7, BELFRY_STONE);
  for (const y of [8.5, 15.5]) put(props, f, PRIM.box, cx, y, 0, 7.4, 0.4, 7.4, CHURCH_STONE);
  put(props, f, PRIM.box, cx, ch + 0.2, 0, 7.8, 0.6, 7.8, CHURCH_STONE);
  put(props, f, PRIM.cone4, cx, ch + 0.5 + 2.4, 0, 5.8, 4.8, 5.8, PAL.tileDark, Math.PI / 4);
  for (const [nx, nz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    for (const o of [-1.1, 1.1]) {
      const x = cx + nx * 3.52 + (nz !== 0 ? o : 0);
      const z = nz * 3.52 + (nx !== 0 ? o : 0);
      archPanel(props, f, x, 17.6, z, 1.3, 3.6, nx, nz, PAL.window);
    }
    panel(props, f, cx + nx * 3.52, 11.5, nz * 3.52, 0.4, 1.6, nx, nz, PAL.window); // fente
  }
  // cadran d'horloge côté place
  put(props, f, PRIM.cyl12, cx, 12.6, 3.55, 1.2, 0.1, 1.2, 0xf3eee2, 0, Math.PI / 2);
  put(props, f, PRIM.box, cx, 12.8, 3.62, 0.12, 0.8, 0.05, 0x222222);
  const c = new THREE.Vector3().setFromMatrixPosition(f);
  ctx.keepOut.push({ x: c.x, z: c.z, r: 20 });
  const c2 = new THREE.Vector3(cx, 0, 0).applyMatrix4(f);
  ctx.keepOut.push({ x: c2.x, z: c2.z, r: 7 });
}

/** Tour de l'Arbret : tour ronde de l'enceinte, pan de courtine et poterne (descente du château). */
function addArbret(ctx: DecorCtx): void {
  const { props, L } = ctx;
  const W = WALL_HALF_WIDTH;
  const f = new THREE.Matrix4();
  const s = 0.918 * L;
  roadsideFrame(ctx, s, W + 9, f);
  const r = 4.2;
  const h = 17;
  put(props, f, PRIM.cyl12, 0, (h - 8) / 2, 0, r, h + 8, r, PAL.stoneDark);
  put(props, f, PRIM.cyl12, 0, 0.4, 0, r + 0.7, 2.4, r + 0.7, PAL.granite); // talus
  put(props, f, PRIM.cyl12, 0, h - 0.5, 0, r + 0.4, 1.2, r + 0.4, PAL.stone); // corbeaux
  put(props, f, PRIM.cone8, 0, h + 1.6, 0, r + 0.9, 3.2, r + 0.9, PAL.tile, Math.PI / 8);
  for (const y of [5, 9.5, 13.5]) panel(props, f, 0, y, r + 0.04, 0.4, 1.6, 0, 1, PAL.window);
  panel(props, f, 0, h - 2.5, r + 0.04, 1, 1.3, 0, 1, PAL.window);
  // pan de courtine (rempart) de part et d'autre, chemin de ronde à merlons
  for (const sx of [-1, 1]) {
    const x = sx * (r + 6);
    put(props, f, PRIM.box, x, 1.5, -1, 12.5, 15, 2.4, PAL.stoneDark);
    for (let k = 0; k < 4; k++) put(props, f, PRIM.box, x - 4.5 + k * 3, 9.4, -1, 1.4, 0.9, 2.4, PAL.stone);
  }
  // poterne en plein cintre dans la courtine
  archPanel(props, f, r + 5.5, 0, 0.22, 2.4, 3.6, 0, 1, DOOR);
  archPanel(props, f, 0, 0, r + 0.05, 1.8, 3, 0, 1, DOOR);
  const c = new THREE.Vector3().setFromMatrixPosition(f);
  ctx.keepOut.push({ x: c.x, z: c.z, r: 13 });
}

/** Place du Vallat : dallage, couvent des Ursulines, fontaine, platanes, terrasse de café. */
function addPlaceDuVallat(ctx: DecorCtx): void {
  const { props, spline } = ctx;
  const W = WALL_HALF_WIDTH;
  const f = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const at = (s: number, lat: number, yOff = PLACE_PAVING_TOP): THREE.Matrix4 => {
    spline.frameAt(s, P, T, R);
    return roadsideFrame(ctx, s, lat, f, P.y + yOff);
  };

  // dallage de granit clair (2 dalles alignées sur la piste), bordure sombre côté rue
  for (const [s0, s1] of [
    [PLACE_S0, 0],
    [0, PLACE_S1],
  ] as const) {
    const len = s1 - s0 + 0.4;
    at((s0 + s1) / 2, W + 9, 0);
    put(props, f, PRIM.box, 0, PLACE_PAVING_TOP - 0.6, 0, len, 1.2, 17, 0xc9bfae);
    put(props, f, PRIM.box, 0, PLACE_PAVING_TOP + 0.01, 8.2, len, 0.04, 0.6, PAL.stoneDark);
  }
  for (let s = PLACE_S0; s <= PLACE_S1; s += 7) {
    spline.frameAt(s, P, T, R);
    const lat = W + 9;
    ctx.keepOut.push({ x: P.x + R.x * lat, z: P.z + R.z * lat, r: 9.5 });
  }

  // --- Couvent des Ursulines : façade classique au fond de la place
  {
    const fw = 40;
    const fd = 11;
    const fh = 12.6;
    at(17, W + 22.5);
    const F = f.clone();
    const zf = fd / 2; // façade (vers la place)
    put(props, F, PRIM.box, 0, (fh - 6) / 2, 0, fw, fh + 6, fd, URSULINE);
    put(props, F, PRIM.box, 0, 0.5, 0.15, fw + 0.3, 1.0, fd + 0.3, PAL.granite); // soubassement
    put(props, F, PRIM.box, 0, fh - 0.2, 0, fw + 0.5, 0.45, fd + 0.5, URSULINE_TRIM); // corniche
    m.multiplyMatrices(F, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, fh, 0));
    addHip(props, m, fd + 1.2, 3.4, fw + 1.2, PAL.tile);
    // avant-corps central à fronton triangulaire + pilastres
    const aw = 11;
    put(props, F, PRIM.box, 0, (fh + 1.4 - 6) / 2, zf, aw, fh + 1.4 + 6, 1.2, URSULINE_TRIM);
    m.multiplyMatrices(F, new THREE.Matrix4().makeTranslation(0, fh + 1.4, zf));
    addGable(props, m, aw + 0.8, 2.8, 1.4, URSULINE_TRIM);
    put(props, F, PRIM.cyl12, 0, fh + 2.3, zf + 0.72, 0.8, 0.05, 0.8, 0x9aa1a8, 0, Math.PI / 2); // oculus
    for (const x of [-aw / 2 + 0.4, aw / 2 - 0.4, -fw / 2 + 0.5, fw / 2 - 0.5]) {
      const z = Math.abs(x) < aw ? zf + 0.62 : zf + 0.02;
      panel(props, F, x, fh / 2, z, 0.8, fh, 0, 1, URSULINE_TRIM);
    }
    // clocheton de la chapelle (sur le toit, derrière le fronton)
    put(props, F, PRIM.box, 0, fh + 4.2, -1, 2.2, 3, 2.2, URSULINE);
    archPanel(props, F, 0, fh + 3.3, 0.12, 1.1, 1.9, 0, 1, PAL.window);
    put(props, F, PRIM.cone4, 0, fh + 6.4, -1, 1.9, 1.6, 1.9, PAL.tileDark, Math.PI / 4);
    // portail en plein cintre + baies régulières (3 niveaux), encadrements de pierre
    archPanel(props, F, 0, 0, zf + 0.64, 3.2, 5, 0, 1, URSULINE_TRIM);
    archPanel(props, F, 0, 0, zf + 0.67, 2.4, 4.4, 0, 1, 0x4a3426);
    for (let x = -fw / 2 + 2.6; x <= fw / 2 - 2.5; x += 3.5) {
      const inAv = Math.abs(x) < aw / 2;
      const z = inAv ? zf + 0.62 : zf + 0.02;
      for (const y of [2.4, 6.4, 10.2]) {
        if (inAv && Math.abs(x) < 2.5 && y < 6) continue;
        if (y < 3) {
          archPanel(props, F, x, 1.1, z, 1.7, 2.8, 0, 1, URSULINE_TRIM);
          archPanel(props, F, x, 1.2, z + 0.03, 1.2, 2.5, 0, 1, PAL.window);
        } else {
          mullionWindow(props, F, x, y, z, 0, 1, 1.2, 2.1);
          panel(props, F, x, y - 1.35, z + 0.05, 1.8, 0.18, 0, 1, URSULINE_TRIM);
        }
      }
    }
    const c = new THREE.Vector3().setFromMatrixPosition(F);
    ctx.keepOut.push({ x: c.x, z: c.z, r: 22 });
  }

  // --- Fontaine-bassin octogonale (granit) au centre de la place
  {
    at(-12, W + 9);
    put(props, f, PRIM.cyl8, 0, 0.45, 0, 3.2, 0.9, 3.2, PAL.granite, Math.PI / 8);
    put(props, f, PRIM.cyl8, 0, 0.88, 0, 2.8, 0.06, 2.8, PAL.water, Math.PI / 8);
    put(props, f, PRIM.cyl8, 0, 2, 0, 0.45, 3, 0.45, PAL.graniteLight);
    put(props, f, PRIM.cyl8, 0, 3.3, 0, 1.1, 0.35, 1.1, PAL.granite);
    put(props, f, PRIM.cyl8, 0, 3.55, 0, 0.95, 0.05, 0.95, PAL.water);
    put(props, f, PRIM.cone8, 0, 4.2, 0, 0.35, 1, 0.35, PAL.graniteLight);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      put(props, f, PRIM.box, Math.cos(a) * 0.6, 2.6, Math.sin(a) * 0.6, 0.6, 0.12, 0.12, 0x8d8f91, -a);
    }
  }

  // --- Terrasse de café (maison du café au fond, auvent rayé, tables et chaises)
  {
    at(-25, W + 19.5);
    const hw = 12;
    const hd = 9;
    const hh = 10.2;
    put(props, f, PRIM.box, 0, (hh - 6) / 2, 0, hw, hh + 6, hd, 0xd9b27a);
    m.multiplyMatrices(f, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, hh, 0));
    addGable(props, m, hd + 1, 2.2, hw + 0.6, PAL.tile);
    panel(props, f, 0, hh - 0.25, hd / 2 + 0.03, hw, 0.5, 0, 1, GENOISE);
    panel(props, f, 0, 1.6, hd / 2 + 0.02, hw - 2, 3, 0, 1, 0x2c3440); // vitrine
    panel(props, f, 0, 3.7, hd / 2 + 0.02, hw - 2, 0.8, 0, 1, 0x7a2a3a); // enseigne
    for (let k = 0; k < 4; k++) panel(props, f, -3.6 + k * 2.4, 3.7, hd / 2 + 0.05, 1.2, 0.35, 0, 1, 0xf0d890);
    for (const y of [5.6, 8.4]) {
      for (const x of [-3.5, 0, 3.5]) {
        panel(props, f, x, y, hd / 2 + 0.02, 2.2, 1.5, 0, 1, SHUTTERS[1]);
        panel(props, f, x, y, hd / 2 + 0.05, 0.95, 1.45, 0, 1, PAL.window);
      }
    }
    // auvent rayé (bandes rouges/crème, incliné)
    for (let k = 0; k < 8; k++) {
      put(props, f, PRIM.box, -hw / 2 + 0.75 + k * 1.5, 3.05, hd / 2 + 1.3, 1.5, 0.08, 2.8, k % 2 ? 0xf3ead6 : 0xb8352b, 0, -0.32);
    }
    // tables rondes + chaises
    for (let i = 0; i < 6; i++) {
      const x = -4.5 + (i % 3) * 4.5;
      const z = hd / 2 + 3.6 + Math.floor(i / 3) * 3.2;
      put(props, f, PRIM.cyl8, x, 0.38, z, 0.06, 0.76, 0.06, 0x333333);
      put(props, f, PRIM.cyl8, x, 0.78, z, 0.45, 0.05, 0.45, 0xeeeeee);
      for (const dx of [-0.75, 0.75]) {
        put(props, f, PRIM.box, x + dx, 0.24, z, 0.45, 0.48, 0.45, 0x2f5f74);
        put(props, f, PRIM.box, x + dx * 1.25, 0.7, z, 0.06, 0.5, 0.45, 0x2f5f74);
      }
    }
    // parasol crème
    put(props, f, PRIM.box, 0, 1.4, hd / 2 + 6.8, 0.08, 2.8, 0.08, 0x5e3b22);
    put(props, f, PRIM.cone8, 0, 3, hd / 2 + 6.8, 2.2, 0.6, 2.2, 0xf3ead6);
  }

  // --- Platanes de la place (+ deux sur le trottoir d'en face)
  for (const [s, lat] of [
    [-31, W + 3.5],
    [-1, W + 12.5],
    [9, W + 13],
    [31, W + 12.5],
    [47, W + 4],
    [-22, -(W + 4)],
    [28, -(W + 4)],
  ] as const) {
    spline.frameAt(s, P, T, R);
    const x = P.x + R.x * lat;
    const z = P.z + R.z * lat;
    if (lat < 0 && isKeptOut(ctx, x, z, 2)) continue;
    if (ctx.fete && Math.abs(lat) < W + 5) continue; // place des chars
    ctx.trees.push({ x, y: lat > 0 ? P.y + PLACE_PAVING_TOP : ctx.height(x, z), z, scale: 1.2, kind: 'broadleaf' });
    ctx.keepOut.push({ x, z, r: 4 });
  }
}

/** Portique de départ (piliers de pierre + bannière jaune / rouge / damier). */
function addStartGantry(ctx: DecorCtx): void {
  const { props } = ctx;
  const W = WALL_HALF_WIDTH;
  const frame = new THREE.Matrix4();
  castleFrame(ctx, 0, frame);
  const span = W + 0.9;
  put(props, frame, PRIM.box, -span, 3.5, 0, 1.2, 7.5, 1.2, PAL.stone);
  put(props, frame, PRIM.box, span, 3.5, 0, 1.2, 7.5, 1.2, PAL.stone);
  put(props, frame, PRIM.box, 0, 7.4, 0, 2 * span + 1.2, 0.7, 0.9, PAL.stoneDark);
  // (repère direct : x = gauche ⇒ ordre inversé pour garder jaune à gauche, bleu à droite)
  const cols = [0x1d4fbf, 0xc8352b, 0xe2b23c];
  const bw = (2 * span) / 3;
  for (let k = 0; k < 3; k++) put(props, frame, PRIM.box, -bw + k * bw, 6.3, 0, bw, 1.4, 0.25, cols[k]);
  for (let k = 0; k < 12; k++) {
    put(props, frame, PRIM.box, -span + bw / 4 + (k * (2 * span)) / 12, 5.35, 0, (2 * span) / 12, 0.5, 0.26, k % 2 ? 0x111111 : 0xffffff);
  }
}

/** Maisons mitoyennes des ruelles (2 à 4 niveaux), façades en quads. */
function addHouses(ctx: DecorCtx): void {
  const { props, L, spline, rand, lay } = ctx;
  const W = WALL_HALF_WIDTH + (ctx.fete?.setback ?? 0);
  const frame = new THREE.Matrix4();
  const roof = new THREE.Matrix4();
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
  const ranges = [MONISTROL_ZONES.place, ...MONISTROL_ZONES.town];
  for (let s = 6; s < L; s += 0) {
    const t = s / L;
    const inTown = ranges.some((r) => inRange(t, r));
    // pas de maison isolée dans les prés au pied du château (montée) ni contre ses ailes
    const dc = spline.wrapDelta(s - lay.chateauS);
    if (!inTown || (dc > -64 && dc < 45)) {
      s += 5;
      continue;
    }
    const w = 6.5 + rand() * 3;
    for (const sd of [-1, 1]) {
      if (rand() < 0.1) continue;
      const d = 8 + rand() * 2;
      const floors = 2 + Math.floor(rand() * 2.6); // 2 à 4 niveaux (3 le plus souvent)
      const h = 0.8 + floors * 3;
      const setback = rand() * 0.7;
      const lat = sd * (W + 1.6 + setback + d / 2);
      spline.frameAt(s, P, T, R);
      const x = P.x + R.x * lat;
      const z = P.z + R.z * lat;
      if (Math.abs(spline.lateralOf(x, z)) < W + d / 2 + 0.8) continue;
      if (isKeptOut(ctx, x, z, d / 2)) continue;
      roadsideFrame(ctx, s, lat, frame, P.y);
      const drop = 8;
      const col = pick(HOUSE_COLORS);
      put(props, frame, PRIM.box, 0, (h - drop) / 2, 0, w, h + drop, d, col);
      // toit à 2 pans (faîtage parallèle à la rue), tuiles rouge-brun, faible pente ; génoise
      roof.multiplyMatrices(frame, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, h, 0));
      addGable(props, roof, d + 1.1, 1.7 + rand() * 0.7, w + 0.3, pick(ROOFS));
      if (ctx.hiver) {
        put(props, frame, PRIM.box, w * 0.28, h + 1.5, -d * 0.12, 0.8, 2.6, 0.8, PAL.stoneDark);
        ctx.hiver.chimneys.push(new THREE.Vector3(w * 0.28, h + 2.9, -d * 0.12).applyMatrix4(frame));
      }
      const zf = d / 2;
      panel(props, frame, 0, h - 0.22, zf + 0.02, w, 0.44, 0, 1, GENOISE);
      // rez-de-chaussée : porte à linteau de pierre, ou boutique
      const doorX = (rand() < 0.5 ? -1 : 1) * (w / 2 - 1.3);
      panel(props, frame, doorX, 1.15, zf + 0.02, 1.15, 2.3, 0, 1, DOOR);
      panel(props, frame, doorX, 2.45, zf + 0.03, 1.5, 0.3, 0, 1, SILL);
      if (rand() < 0.3) {
        panel(props, frame, -doorX * 0.35, 1.3, zf + 0.02, w * 0.45, 1.9, 0, 1, 0x2c3440);
        panel(props, frame, -doorX * 0.35, 2.6, zf + 0.03, w * 0.5, 0.5, 0, 1, pick(SHOP_SIGNS));
      } else {
        panel(props, frame, -doorX * 0.45, 1.5, zf + 0.02, 0.9, 1.2, 0, 1, PAL.window);
      }
      // étages : fenêtres à volets de bois ouverts, appui de pierre
      const shutter = pick(SHUTTERS);
      const nWin = w > 8.3 ? 3 : 2;
      for (let fl = 1; fl < floors; fl++) {
        const y = 0.8 + fl * 3 + 0.9;
        for (let k = 0; k < nWin; k++) {
          const wx = -w / 2 + ((k + 0.5) * w) / nWin;
          panel(props, frame, wx, y, zf + 0.02, 2.0, 1.45, 0, 1, shutter);
          panel(props, frame, wx, y, zf + 0.04, 0.9, 1.4, 0, 1, PAL.window);
          panel(props, frame, wx, y - 0.8, zf + 0.05, 1.1, 0.14, 0, 1, SILL);
        }
      }
      // dernier niveau des maisons hautes : petites baies de grenier
      if (floors >= 3) {
        const y = 0.8 + floors * 3 - 0.9;
        for (let k = 0; k < nWin; k++) panel(props, frame, -w / 2 + ((k + 0.5) * w) / nWin, y, zf + 0.04, 0.7, 0.6, 0, 1, PAL.window);
      }
    }
    s += w + 0.3 + rand() * 1.2;
  }
}
