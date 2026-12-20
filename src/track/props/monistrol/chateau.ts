/**
 * Château des Évêques du Puy (monument héros) : quadrilatère autour d'une cour que la piste
 * traverse, façade d'entrée flanquée de deux tours rondes massives (arasées, crénelées ;
 * la « grande tour » plus haute), porche en arc brisé (ogival) formant goulet, porte nord,
 * toits de tuiles à faible pente. Les piliers des porches sont des cylindres solides.
 * Silhouette : research-cities-2 §1.1 (dimensions sur-échelonnées pour le kart).
 */
import * as THREE from 'three';
import type { GeometryBatch } from '../../TrackBuilder';
import { CHATEAU_GATE_HALF, CHATEAU_GATE_OFFSET, WALL_HALF_WIDTH } from './layout';
import { PAL, PRIM, addGable, put, trackFrame, type DecorCtx } from './shared';

/** Profondeur des fondations sous la cour (couvre le talus de la butte). */
const FOUND = -17;
const WING_OUT = WALL_HALF_WIDTH + 9; // bord extérieur des ailes (m)
const WING_IN = WALL_HALF_WIDTH + 1; // bord intérieur (côté cour)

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

/** Tour ronde massive, arasée, mâchicoulis + merlons. */
function addTower(batch: GeometryBatch, frame: THREE.Matrix4, x: number, z: number, r: number, h: number): void {
  put(batch, frame, PRIM.cyl12, x, (FOUND + h) / 2, z, r, h - FOUND, r, PAL.stoneDark);
  put(batch, frame, PRIM.cyl12, x, h - 0.6, z, r + 0.7, 1.4, r + 0.7, PAL.stone);
  const nM = 12;
  for (let i = 0; i < nM; i += 1) {
    if (i % 2) continue;
    const a = (i / nM) * Math.PI * 2;
    put(batch, frame, PRIM.box, x + Math.cos(a) * (r + 0.3), h + 0.7, z + Math.sin(a) * (r + 0.3), 1.8, 1.3, 1.1, PAL.stone, -a + Math.PI / 2);
  }
  // archères (côté extérieur −z)
  for (const y of [h * 0.35, h * 0.6]) put(batch, frame, PRIM.box, x, y, z - r - 0.02, 0.5, 1.8, 0.2, PAL.window);
}

export function addChateau(ctx: DecorCtx): void {
  const { props, lay, spline } = ctx;
  const GH = CHATEAU_GATE_HALF;
  const frame = new THREE.Matrix4();
  const wingLen = 2 * CHATEAU_GATE_OFFSET - 8;
  const wingTop = 11;

  // --- Ailes latérales (parallèles à la cour)
  trackFrame(ctx, lay.chateauS, frame);
  for (const sd of [-1, 1]) {
    const cx = sd * (WING_IN + WING_OUT) / 2;
    const w = WING_OUT - WING_IN;
    put(props, frame, PRIM.box, cx, (FOUND + wingTop) / 2, 0, w, wingTop - FOUND, wingLen, PAL.stone);
    put(props, frame, PRIM.box, cx, wingTop + 0.15, 0, w + 0.6, 0.3, wingLen + 0.6, PAL.stoneDark); // corniche
    const roof = new THREE.Matrix4().multiplyMatrices(frame, new THREE.Matrix4().makeTranslation(cx, wingTop + 0.3, 0));
    addGable(props, roof, w + 1, 2.6, wingLen + 1, PAL.tile);
    // fenêtres à meneaux (côté cour), 2 niveaux + lucarnes
    for (let z = -wingLen / 2 + 3.5; z <= wingLen / 2 - 3; z += 5.2) {
      for (const y of [3.2, 7.4]) {
        put(props, frame, PRIM.box, sd * (WING_IN - 0.02), y, z, 0.2, 2.2, 1.5, PAL.window);
        put(props, frame, PRIM.box, sd * (WING_IN - 0.06), y, z, 0.2, 0.2, 1.7, PAL.stoneDark);
      }
    }
    // chaînes d'angle
    for (const z of [-wingLen / 2, wingLen / 2]) {
      put(props, frame, PRIM.box, sd * WING_IN, (FOUND + wingTop) / 2, z, 0.6, wingTop - FOUND, 0.6, PAL.stoneDark);
    }
  }
  // Galerie sud (arcades) dans la cour, côté droit : piliers + toit en appentis
  {
    const sd = 1;
    for (let z = -wingLen / 2 + 3; z <= wingLen / 2 - 3; z += 4) {
      put(props, frame, PRIM.box, sd * (WING_IN - 0.1), 2.2, z, 0.8, 4.4, 0.8, PAL.stoneDark);
    }
  }

  // --- Ailes des porches (entrée au sud avec l'arc brisé, sortie au nord)
  const gates: Array<{ s: number; entry: boolean }> = [
    { s: lay.chateauS - CHATEAU_GATE_OFFSET, entry: true },
    { s: lay.chateauS + CHATEAU_GATE_OFFSET, entry: false },
  ];
  const gp = new THREE.Vector3();
  for (const g of gates) {
    trackFrame(ctx, g.s, frame);
    const depth = 8;
    const top = g.entry ? 13 : 11.5;
    const bw = WING_OUT - GH;
    for (const sd of [-1, 1]) {
      put(props, frame, PRIM.box, sd * (GH + bw / 2), (FOUND + top) / 2, 0, bw, top - FOUND, depth, PAL.stone);
    }
    addPointedArch(props, frame, GH, g.entry ? 6.5 : 6, g.entry ? 11 : 9, top, -depth / 2, depth / 2, PAL.stone, PAL.stoneDark);
    // encadrement sombre de l'arc (claveaux) côté extérieur
    put(props, frame, PRIM.box, 0, top + 0.15, 0, 2 * WING_OUT + 0.6, 0.3, depth + 0.6, PAL.stoneDark);
    const roof = new THREE.Matrix4().multiplyMatrices(
      frame,
      new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, top + 0.3, 0),
    );
    addGable(props, roof, depth + 1, 2.4, 2 * WING_OUT + 1, PAL.tile);
    // blason au-dessus du porche d'entrée
    if (g.entry) {
      put(props, frame, PRIM.box, 0, 12, -depth / 2 - 0.1, 1.6, 1.8, 0.2, 0x7a2a3a);
      put(props, frame, PRIM.box, 0, 12.2, -depth / 2 - 0.2, 0.5, 0.9, 0.1, 0xe2b23c);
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
    // Tours massives flanquant la façade d'entrée (la « grande tour » à gauche, plus haute)
    if (g.entry) {
      addTower(props, frame, -WING_OUT, -2, 6.2, 27);
      addTower(props, frame, WING_OUT, -2, 5.6, 21);
      // escalier en fer à cheval stylisé devant la tour droite (décor bas)
      put(props, frame, PRIM.box, WING_OUT - 1, 0.4 + FOUND / 20, -9.5, 6, 0.8, 3, PAL.stoneDark);
    } else {
      // tourelles d'angle au nord
      addTower(props, frame, -WING_OUT, 2, 3.2, 15);
      addTower(props, frame, WING_OUT, 2, 3.2, 15);
    }
    const c = new THREE.Vector3(0, 0, 0).applyMatrix4(frame);
    ctx.keepOut.push({ x: c.x, z: c.z, r: WING_OUT + 10 });
  }
  const cc = new THREE.Vector3(0, 0, 0).applyMatrix4(trackFrame(ctx, lay.chateauS, frame));
  ctx.keepOut.push({ x: cc.x, z: cc.z, r: WING_OUT + 14 });
}
