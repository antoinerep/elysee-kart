/**
 * Repas présidentiel — signalétique de la zone de vol « D'une table à l'autre » : arche dorée à pictogramme de
 * parachute au pied du tremplin, manches à air (rouge et or, le long de la réception), panneaux à chevrons vers la
 * gauche à l'extérieur du virage, chevrons au sol de la réception. Tout est fusionné dans le lot des pièces de
 * service : aucun draw call de plus.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { PropKit, REP, placeY } from './kit';

export interface RepasFlightSpec {
  track: BuiltTrack;
  /** Abscisse (m) du pied du tremplin. */
  footS: number;
  /** Zone de réception : distances (m) depuis le pied, du poser le plus court au plus long. */
  landing: readonly [number, number];
}

const RED = new THREE.Color(REP.napkinRed);
const GOLD = new THREE.Color(REP.gold);
const WHITE = new THREE.Color(REP.porcelain);
const UP = new THREE.Vector3(0, 1, 0);

/** Pictogramme « parachute » (disque de 2 × r m), face au −Z local de `m`. */
function parachuteSign(kit: PropKit, m: THREE.Matrix4, y: number, r: number): void {
  const P = (x: number, yy: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y + yy, z).applyMatrix4(m);
  const face = new THREE.Vector3(0, 0, -1).transformDirection(m);
  const disc = (rad: number, z: number, c: THREE.Color): void => {
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      kit.batch.tri(P(0, 0, z), P(Math.cos(a) * rad, Math.sin(a) * rad, z), P(Math.cos(b) * rad, Math.sin(b) * rad, z), c, face);
    }
  };
  disc(r, 0, GOLD);
  disc(r * 0.88, -0.08, WHITE);
  // Toile à fuseaux, suspentes, kart
  const R = r * 0.62;
  const cy = r * 0.1;
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI;
    const b = ((i + 1) / n) * Math.PI;
    kit.batch.tri(P(0, cy, -0.16), P(Math.cos(a) * R, cy + Math.sin(a) * R, -0.16), P(Math.cos(b) * R, cy + Math.sin(b) * R, -0.16), i % 2 ? GOLD : RED, face);
  }
  const w = r * 0.035;
  for (const x of [-R, -R / 3, R / 3, R]) {
    const x1 = x * 0.3;
    const y1 = -r * 0.42;
    kit.quad(P(x - w, cy, -0.16), P(x + w, cy, -0.16), P(x1 + w, y1, -0.16), P(x1 - w, y1, -0.16), REP.black, face);
  }
  kit.quad(P(-r * 0.3, -r * 0.42, -0.2), P(r * 0.3, -r * 0.42, -0.2), P(r * 0.36, -r * 0.62, -0.2), P(-r * 0.36, -r * 0.62, -0.2), REP.napkinRed, face);
}

/** Manche à air : mât doré, cône rayé rouge et blanc soufflé dans le sens `dir` (yaw). */
function windsock(kit: PropKit, x: number, z: number, yaw: number, h: number): void {
  kit.cyl(x, 0, z, 1.1, 0.5, REP.gold);
  kit.cyl(x, 0, z, 0.22, h, REP.goldDark, undefined, 6);
  const m = placeY(x, h - 0.8, z, yaw);
  const n = 5;
  const len = 1.5;
  for (let i = 0; i < n; i++) {
    const r0 = 1.25 - i * 0.16;
    const r1 = r0 - 0.16;
    const c = i % 2 ? WHITE : RED;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const b = ((k + 1) / 6) * Math.PI * 2;
      const P = (r: number, ang: number, u: number): THREE.Vector3 => new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r - u * u * 0.03, 0.3 + u * len).applyMatrix4(m);
      const f = new THREE.Vector3(Math.cos((a + b) / 2), Math.sin((a + b) / 2), 0).transformDirection(m);
      kit.batch.quad(P(r0, a, i), P(r0, b, i), P(r1, b, i + 1), P(r1, a, i + 1), c, f);
    }
  }
}

export function buildRepasFlight(kit: PropKit, spec: RepasFlightSpec): void {
  const { track, footS } = spec;
  const spline = track.spline;
  const W = track.wallHalfWidth;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  /** Repère à `u` m du pied : +Z local = sens de la course, +X local = gauche. */
  const frame = (u: number, lateral = 0): THREE.Matrix4 => {
    spline.frameAt(footS + u, p, t, r);
    return placeY(p.x + r.x * lateral, 0, p.z + r.z * lateral, Math.atan2(t.x, t.z));
  };

  // ── Arche dorée au pied du tremplin (passage libre : 2 × 12,2 m sur 9 m de haut)
  {
    const m = frame(-3);
    const half = W + 1.2;
    const h = 9.6;
    for (const s of [-1, 1]) {
      kit.cyl(s * half, 0, 0, 1.5, 0.8, REP.goldDark, m);
      kit.cyl(s * half, 0.8, 0, 0.6, h - 0.8, REP.gold, m);
      kit.dome(s * half, h + 0.6, 0, 1, 1.3, REP.gold, m);
    }
    kit.box(0, h - 0.6, 0, 2 * half, 1.2, 0.9, REP.gold, 0, m);
    kit.box(0, h - 0.35, -0.5, 2 * half - 3, 0.7, 0.12, REP.napkinRed, 0, m);
    parachuteSign(kit, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.7)), h + 1.2, 3.4);
  }

  // ── Réception : chevrons au sol (rouge puis or), manches à air au début (extérieur) et à la fin (deux côtés)
  const [u0, u1] = spec.landing;
  const P = (m: THREE.Matrix4, x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, 0.07, z).applyMatrix4(m);
  for (let u = u0, i = 0; u <= u1; u += 9, i++) {
    const m = frame(u);
    const c = i % 2 ? REP.gold : REP.napkinRed;
    for (const s of [-1, 1]) kit.quad(P(m, 0, 1.6), P(m, 0, 3.4), P(m, s * 5.5, -0.4), P(m, s * 5.5, -2.2), c, UP);
  }
  for (const u of [u0, u1]) {
    for (const s of [-1, 1]) {
      if (u === u0 && s < 0) continue; // côté corde : laisse voir les anneaux
      spline.frameAt(footS + u, p, t, r);
      windsock(kit, p.x + r.x * s * (W + 2.6), p.z + r.z * s * (W + 2.6), Math.atan2(t.x, t.z), 8.5);
    }
  }

  // ── Panneaux à chevrons « à gauche », à l'extérieur du virage, dans l'axe du décollage
  for (const u of [34, 46, 58, 70]) {
    const m = frame(u, W + 3.2);
    // légèrement tourné vers le kart qui arrive par le vide
    m.multiply(new THREE.Matrix4().makeRotationY(-0.35));
    for (const s of [-1, 1]) kit.box(s * 2.4, 0, 0.2, 0.3, 3.4, 0.3, REP.goldDark, 0, m);
    kit.box(0, 1.6, 0, 7, 3.2, 0.25, REP.gold, 0, m);
    kit.box(0, 1.85, -0.06, 6.5, 2.7, 0.25, REP.napkinRed, 0, m);
    const Q = (x: number, y: number): THREE.Vector3 => new THREE.Vector3(x, 3.2 + y, -0.24).applyMatrix4(m);
    const f = new THREE.Vector3(0, 0, -1).transformDirection(m);
    for (const x of [-1.9, 0, 1.9]) {
      // pointe vers +X local = gauche
      for (const s of [-1, 1]) kit.quad(Q(x + 0.9, 0), Q(x + 0.1, 0), Q(x - 0.9, s * 1.05), Q(x - 0.1, s * 1.05), REP.porcelain, f);
    }
  }
}
