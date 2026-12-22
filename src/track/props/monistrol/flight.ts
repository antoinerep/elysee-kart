/**
 * Zone de vol plané « Au-dessus des gorges du Bilhard » (DESIGN §15.6) : habillage doré du tremplin, arche au
 * médaillon parachute, manches à air, balises du couloir et piste d'atterrissage. Tout est statique et fusionné dans
 * `ctx.props` ou les accotements : aucun draw call de plus. Les anneaux sont rendus par le moteur (`TrackData.airRings`).
 */
import * as THREE from 'three';
import type { GeometryBatch, TrackSpline } from '../../TrackBuilder';
import { MARMITE_LANDING_T, MARMITE_RAMP_INDEX, MONISTROL_RAMPS, ROAD_HALF_WIDTH, WALL_HALF_WIDTH } from './layout';
import { PAL, PRIM, put, type DecorCtx } from './shared';

const GOLD = 0xffc72e;
const GOLD_DARK = 0xc98a12;
const CREAM = 0xfff4d0;
const NAVY = 0x1b2a4a;
const RED = 0xe63946;
const WHITE = 0xf8f8f8;

/** Peinture au-dessus de la surface visible du tremplin / de la chaussée (m). */
const PAINT_RAMP = 0.07;
const PAINT_ROAD = 0.1;
/** Balises du couloir de vol : distances (m) après la lèvre. */
const BEACONS = [14, 34, 54] as const;

const UP = new THREE.Vector3(0, 1, 0);
type PointAt = (s: number, lat: number, dy: number) => THREE.Vector3;

/** Point de la chaussée à l'abscisse `s` et au latéral `lat`, relevé de `dy`. */
function pointAt(spline: TrackSpline): PointAt {
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  return (s, lat, dy) => {
    spline.frameAt(s, p, t, r);
    return new THREE.Vector3(p.x + r.x * lat, spline.surfaceY(s, lat) + dy, p.z + r.z * lat);
  };
}

/** Chevron plat (deux quads) pointant dans le sens de la course, demi-largeur `w`. */
function chevron(batch: GeometryBatch, at: PointAt, s: number, w: number, depth: number, thick: number, dy: (s: number) => number, hex: number): void {
  const color = new THREE.Color(hex);
  for (const sd of [-1, 1])
    batch.quad(at(s, sd * w, dy(s)), at(s + depth, 0, dy(s + depth)), at(s + depth + thick, 0, dy(s + depth + thick)), at(s + thick, sd * w, dy(s + thick)), color, UP);
}

export function addFlightZone(ctx: DecorCtx): void {
  const { props, spline, L } = ctx;
  const W = WALL_HALF_WIDTH;
  const ramp = MONISTROL_RAMPS[MARMITE_RAMP_INDEX];
  const s0 = ramp.t * L;
  const lip = s0 + ramp.length;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  /** Repère direct : x = droite, y = haut, z = vers le pilote qui arrive. */
  const frame = (s: number, lat = 0): THREE.Matrix4 => {
    spline.frameAt(s, p, t, r);
    return new THREE.Matrix4().makeBasis(r, UP, t.clone().negate()).setPosition(p.x + r.x * lat, p.y, p.z + r.z * lat);
  };
  const at = pointAt(spline);

  // --- Tremplin : tapis doré, liserés crème et deux grands chevrons (recouvre les bandes des tremplins ordinaires)
  {
    const h = (s: number): number => (ramp.height * (s - s0)) / ramp.length;
    const w = ramp.halfWidth;
    const strip = (a: number, b: number, dy: number, hex: number): void =>
      props.quad(at(s0, a, h(s0) + dy), at(lip, a, h(lip) + dy), at(lip, b, h(lip) + dy), at(s0, b, h(s0) + dy), new THREE.Color(hex), UP);
    strip(-w, w, PAINT_RAMP, GOLD);
    for (const sd of [-1, 1]) strip(Math.min(sd * w, sd * (w - 0.5)), Math.max(sd * w, sd * (w - 0.5)), PAINT_RAMP + 0.03, CREAM);
    for (const d of [1, 3.8]) chevron(props, at, s0 + d, w - 1.1, 1.6, 1.1, (s) => h(s) + PAINT_RAMP + 0.03, NAVY);
    // face arrière dorée
    put(props, frame(lip + 0.05), PRIM.box, 0, ramp.height / 2, 0, 2 * w, ramp.height, 0.06, GOLD_DARK);
  }

  // --- Arche dorée au pied du tremplin : passage libre de 7 m, médaillon « parachute » au-dessus
  {
    const g = frame(s0 - 2);
    for (const sd of [-1, 1]) {
      put(props, g, PRIM.box, sd * (W + 1), 3.6, 0, 0.9, 7.2, 0.9, GOLD);
      put(props, g, PRIM.box, sd * (W + 1), 0.6, 0, 1.4, 1.2, 1.4, PAL.graniteLight);
    }
    put(props, g, PRIM.box, 0, 7.5, 0, 2 * W + 3.4, 1, 0.7, GOLD);
    for (let k = -4; k <= 4; k++) if (Math.abs(k) > 1) put(props, g, PRIM.box, k * 2.6, 7.5, 0.37, 1.3, 0.4, 0.04, NAVY);
    const y = 9.4;
    put(props, g, PRIM.cyl12, 0, y, 0, 3, 0.5, 3, GOLD, 0, Math.PI / 2);
    put(props, g, PRIM.cyl12, 0, y, 0.27, 2.6, 0.06, 2.6, NAVY, 0, Math.PI / 2);
    // pictogramme : trois fuseaux, suspentes, kart
    const face = t.clone().negate();
    const v = (a: number, rad: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a) * rad, y + 0.2 + Math.sin(a) * rad, 0.34).applyMatrix4(g);
    for (let k = 0; k < 6; k++) {
      const col = new THREE.Color(k === 2 || k === 3 ? CREAM : GOLD);
      props.tri(v(0, 0), v((k * Math.PI) / 6, 1.9), v(((k + 1) * Math.PI) / 6, 1.9), col, face);
    }
    for (const sd of [-1, 1]) put(props, g, PRIM.box, sd * 0.95, y - 0.5, 0.34, 0.12, 2.1, 0.04, CREAM, 0, 0, sd * -0.8);
    put(props, g, PRIM.box, 0, y - 1.3, 0.37, 1.2, 0.6, 0.06, RED);
  }

  // --- Manches à air de part et d'autre de l'arche
  for (const sd of [-1, 1]) {
    const f = frame(s0 - 8, sd * (W + 2.2));
    put(props, f, PRIM.cyl8, 0, 3.5, 0, 0.1, 7, 0.1, 0xdddddd);
    for (let k = 0; k < 4; k++) put(props, f, PRIM.cyl8, 0, 6.6 - k * 0.12, -0.5 - k * 0.9, 0.55 - k * 0.08, 0.9, 0.55 - k * 0.08, k % 2 === 0 ? RED : WHITE, 0, Math.PI / 2 - 0.13);
  }

  // --- Balises du couloir de vol : hauts mâts dorés à fanion, derrière les murs
  for (const d of BEACONS)
    for (const sd of [-1, 1]) {
      const f = frame(lip + d, sd * (W + 1.2));
      put(props, f, PRIM.cyl8, 0, 5, 0, 0.12, 10, 0.12, GOLD);
      put(props, f, PRIM.box, 0, 9.2, -0.9, 0.06, 1.3, 1.8, sd < 0 ? RED : CREAM);
    }

  // --- Réception : fanions tricolores sur 40 m (peinture au sol : `addLandingMarks`)
  const cols = [0x1d4fbf, WHITE, RED];
  for (let k = 0; k < 6; k++)
    for (const sd of [-1, 1]) {
      const f = frame(MARMITE_LANDING_T * L + k * 8, sd * (W + 1.2));
      put(props, f, PRIM.cyl8, 0, 2, 0, 0.08, 4, 0.08, GOLD);
      put(props, f, PRIM.box, 0, 3.5, -0.6, 0.04, 0.9, 1.2, cols[k % 3]);
    }
}

/**
 * Piste d'atterrissage peinte : seuil à damier et chevrons dorés. Dans `batch` (accotements de ground.ts), dont le
 * décalage de profondeur est celui de la chaussée : le matériau `structure` passerait dessous aux angles rasants.
 */
export function addLandingMarks(ctx: DecorCtx, batch: GeometryBatch): void {
  const sl = MARMITE_LANDING_T * ctx.L;
  const at = pointAt(ctx.spline);
  const half = ROAD_HALF_WIDTH - 1.2;
  const n = 10;
  for (let row = 0; row < 2; row++)
    for (let k = 0; k < n; k++) {
      const a = -half + (2 * half * k) / n;
      const b = a + (2 * half) / n;
      const sA = sl + row * 1.6;
      batch.quad(at(sA, a, PAINT_ROAD), at(sA + 1.6, a, PAINT_ROAD), at(sA + 1.6, b, PAINT_ROAD), at(sA, b, PAINT_ROAD), new THREE.Color((k + row) % 2 ? GOLD : CREAM), UP);
    }
  for (let k = 0; k < 3; k++) chevron(batch, at, sl + 8 + k * 11, 4.2, 3, 2, () => PAINT_ROAD, GOLD);
}
