/**
 * Centre ancien de Monistrol : place de la Victoire (église Saint-Marcellin, romane, XIIe,
 * collégiale en 1309 ; fontaine ; platanes), ruelles bordées de maisons de pierre et de crépi
 * ocre aux volets colorés et toits de tuiles ou de lauzes, en terrasses le long de la descente, tour de l'Arbret (seul vestige des remparts),
 * portique de départ. Tout est fusionné dans `ctx.props`.
 */
import * as THREE from 'three';
import { MONISTROL_ZONES, WALL_HALF_WIDTH, inRange } from './layout';
import { PAL, PRIM, addGable, isKeptOut, put, roadsideFrame, trackFrame, type DecorCtx } from './shared';

/** Façades : pierre (granit gris-beige), crépis ocre. Les maisons de pierre ont des toits de lauzes. */
const STONE_HOUSES = [PAL.stone, 0xb3a898, 0x9e958a];
const HOUSE_COLORS = [...STONE_HOUSES, PAL.ochre, PAL.ochreLight, 0xd8c3a5, 0xc9a77c];
const SHUTTERS = [PAL.shutterA, PAL.shutterB, PAL.shutterC, 0x5b6f8f];
const CHURCH_STONE = 0xb5a48a;

export function addTown(ctx: DecorCtx): void {
  const { props, L, spline, rand, lay } = ctx;
  const W = WALL_HALF_WIDTH;
  const frame = new THREE.Matrix4();
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();

  // --- Église Saint-Marcellin (côté gauche de la place, avant la ligne)
  {
    const s = 0.972 * L;
    roadsideFrame(ctx, s, -(W + 15), frame);
    // repère : z vers la route, x le long de la route (sens course pour le côté gauche)
    put(props, frame, PRIM.box, 0, 5.5 - 1, 0, 24, 13, 11, CHURCH_STONE);
    put(props, frame, PRIM.box, 0, 4, 0, 24.2, 0.6, 11.2, PAL.stoneDark); // bandeau
    const nave = new THREE.Matrix4().multiplyMatrices(frame, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 11.5, 0));
    addGable(props, nave, 11.8, 3.4, 24.8, PAL.tile);
    // abside semi-circulaire (est = +x) + toit en demi-cône
    put(props, frame, PRIM.halfCyl, 12, 3.5 - 1, 0, 5, 9, 5, CHURCH_STONE);
    put(props, frame, PRIM.halfCone, 12, 8.4, 0, 5.4, 2.8, 5.4, PAL.tile);
    // clocher carré roman, toit pyramidal bas
    put(props, frame, PRIM.box, -8, 12 - 1, 0, 7, 26, 7, CHURCH_STONE);
    put(props, frame, PRIM.box, -8, 23.4, 0, 7.6, 0.5, 7.6, PAL.stoneDark);
    put(props, frame, PRIM.cone4, -8, 26.2, 0, 5.6, 5, 5.6, PAL.tileDark, Math.PI / 4);
    for (const dz of [3.52, -3.52]) {
      for (const o of [-1.4, 1.4]) {
        put(props, frame, PRIM.box, -8 + o, 20.5, dz, 1, 2.4, 0.2, PAL.window);
        put(props, frame, PRIM.cyl8, -8 + o, 21.7, dz, 0.5, 0.2, 0.5, PAL.window, 0, Math.PI / 2);
      }
    }
    // portail roman côté place : porte + tympan en plein cintre + voussure
    put(props, frame, PRIM.cyl8, 2, 4.2, 5.55, 2.2, 0.3, 2.2, PAL.stoneDark, 0, Math.PI / 2);
    put(props, frame, PRIM.cyl8, 2, 4.2, 5.65, 1.5, 0.3, 1.5, PAL.window, 0, Math.PI / 2);
    put(props, frame, PRIM.box, 2, 2.1, 5.65, 3, 4.2, 0.3, PAL.window);
    // baies hautes
    for (const x of [-3, 6, 9.5]) {
      put(props, frame, PRIM.box, x, 7.5, 5.56, 1, 2.2, 0.2, PAL.window);
      put(props, frame, PRIM.cyl8, x, 8.6, 5.56, 0.5, 0.2, 0.5, PAL.window, 0, Math.PI / 2);
    }
    const c = new THREE.Vector3().setFromMatrixPosition(frame);
    ctx.keepOut.push({ x: c.x, z: c.z, r: 20 });
  }

  // --- Fontaine de la place (côté droit) + platanes
  {
    const s = 0.985 * L;
    roadsideFrame(ctx, s, W + 9, frame);
    put(props, frame, PRIM.cyl12, 0, 0.4, 0, 3.4, 0.8, 3.4, PAL.stoneDark);
    put(props, frame, PRIM.cyl12, 0, 0.85, 0, 2.9, 0.1, 2.9, PAL.water);
    put(props, frame, PRIM.cyl8, 0, 2, 0, 0.45, 3, 0.45, PAL.stone);
    put(props, frame, PRIM.cyl8, 0, 3.6, 0, 1, 0.3, 1, PAL.stone);
    const c = new THREE.Vector3().setFromMatrixPosition(frame);
    ctx.keepOut.push({ x: c.x, z: c.z, r: 6 });
    for (const [ds, lat] of [
      [-30, W + 4],
      [-14, W + 4],
      [14, W + 4],
      [-22, -(W + 4)],
      [28, -(W + 4)],
      [44, W + 4],
    ] as const) {
      spline.frameAt(s + ds, P, T, R);
      const x = P.x + R.x * lat;
      const z = P.z + R.z * lat;
      if (isKeptOut(ctx, x, z, 2)) continue;
      ctx.trees.push({ x, y: ctx.height(x, z), z, scale: 1.25, kind: 'broadleaf' });
      ctx.keepOut.push({ x, z, r: 4 });
    }
  }

  // --- Tour de l'Arbret (donjon carré) sur la descente du château
  {
    const s = 0.918 * L;
    roadsideFrame(ctx, s, W + 9, frame);
    const h = 20;
    put(props, frame, PRIM.box, 0, (h - 8) / 2, 0, 7, h + 8, 7, PAL.stoneDark);
    put(props, frame, PRIM.box, 0, h + 0.6, 0, 8.2, 1.4, 8.2, PAL.stone); // mâchicoulis
    put(props, frame, PRIM.cone4, 0, h + 3, 0, 6, 3.4, 6, PAL.tile, Math.PI / 4);
    for (const y of [6, 11, 16]) put(props, frame, PRIM.box, 0, y, 3.52, 0.45, 1.6, 0.2, PAL.window);
    put(props, frame, PRIM.box, 0, 1.6, 3.52, 1.6, 3.2, 0.2, PAL.window);
    const c = new THREE.Vector3().setFromMatrixPosition(frame);
    ctx.keepOut.push({ x: c.x, z: c.z, r: 9 });
  }

  // --- Portique de départ (piliers de pierre + bannière jaune / rouge / damier)
  {
    trackFrame(ctx, 0, frame);
    const span = W + 0.9;
    put(props, frame, PRIM.box, -span, 3.5, 0, 1.2, 7.5, 1.2, PAL.stone);
    put(props, frame, PRIM.box, span, 3.5, 0, 1.2, 7.5, 1.2, PAL.stone);
    put(props, frame, PRIM.box, 0, 7.4, 0, 2 * span + 1.2, 0.7, 0.9, PAL.stoneDark);
    const cols = [0xe2b23c, 0xc8352b, 0x1d4fbf];
    const bw = (2 * span) / 3;
    for (let k = 0; k < 3; k++) put(props, frame, PRIM.box, -bw + k * bw, 6.3, 0, bw, 1.4, 0.25, cols[k]);
    for (let k = 0; k < 12; k++) {
      put(props, frame, PRIM.box, -span + bw / 4 + (k * (2 * span)) / 12, 5.35, 0, (2 * span) / 12, 0.5, 0.26, k % 2 ? 0x111111 : 0xffffff);
    }
  }

  // --- Maisons des ruelles et de la place
  const ranges = [MONISTROL_ZONES.place, ...MONISTROL_ZONES.town];
  const box = PRIM.box;
  for (let s = 6; s < L; s += 0) {
    const t = s / L;
    const inTown = ranges.some((r) => inRange(t, r));
    if (!inTown || Math.abs(spline.wrapDelta(s - lay.chateauS)) < 45) {
      s += 5;
      continue;
    }
    const w = 7 + rand() * 3;
    for (const sd of [-1, 1]) {
      if (rand() < 0.12) continue;
      const d = 8 + rand() * 2.5;
      const h = 6.5 + rand() * 5;
      const lat = sd * (W + 1.6 + d / 2);
      spline.frameAt(s, P, T, R);
      const x = P.x + R.x * lat;
      const z = P.z + R.z * lat;
      if (Math.abs(spline.lateralOf(x, z)) < W + d / 2 + 0.8) continue;
      if (isKeptOut(ctx, x, z, d / 2)) continue;
      roadsideFrame(ctx, s, lat, frame, P.y);
      const drop = 8;
      const col = HOUSE_COLORS[Math.floor(rand() * HOUSE_COLORS.length)];
      put(props, frame, box, 0, (h - drop) / 2, 0, w, h + drop, d, col);
      const roof = new THREE.Matrix4().multiplyMatrices(frame, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, h, 0));
      // toits : tuiles rouges ou lauzes de schiste gris-bleu (maisons de pierre)
      const roofCol = STONE_HOUSES.includes(col) ? (rand() < 0.6 ? PAL.lauze : PAL.lauzeLight) : rand() < 0.25 ? PAL.tileDark : PAL.tile;
      addGable(props, roof, d + 0.9, 2 + rand() * 0.8, w + 0.5, roofCol);
      // façade : porte + fenêtres à volets
      const shutter = SHUTTERS[Math.floor(rand() * SHUTTERS.length)];
      put(props, frame, box, -w / 2 + 1.6, 1.2, d / 2 + 0.02, 1.2, 2.3, 0.12, 0x5a3a26);
      const floors = Math.min(3, Math.floor((h - 0.5) / 3));
      for (let f = 1; f <= floors; f++) {
        for (const wx of [0.6, w / 2 - 1.6]) {
          const y = f * 3 - 0.6;
          put(props, frame, box, wx, y, d / 2 + 0.03, 2.1, 1.5, 0.1, shutter);
          put(props, frame, box, wx, y, d / 2 + 0.06, 0.9, 1.4, 0.1, PAL.window);
        }
      }
    }
    s += w + 0.6 + rand() * 1.5;
  }
}
