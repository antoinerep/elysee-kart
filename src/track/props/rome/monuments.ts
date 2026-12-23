/**
 * Rome — monuments secondaires (fusionnés dans le batch de props) : Fontaine de Trevi,
 * Piazza Navona + Sant'Agnese, Castel Sant'Angelo, pont des Anges, place Saint-Pierre
 * (obélisque, fontaines, colonnade du Bernin), basilique, Forum, colonne Trajane, Circo Massimo.
 * Lecture par la silhouette (DESIGN.md §7.7), primitives composées, palette limitée.
 */
import * as THREE from 'three';
import type { GeometryBatch } from '../../TrackBuilder';
import { GEO, Kit, ROME, placeY, waterDisc } from './kit';

/** Colonne isolée pour l'InstancedMesh partagé (fût unitaire : rayon 1, hauteur 1). */
export interface ColumnInstance {
  matrix: THREE.Matrix4;
  color: number;
}

const obeliskShaft = new THREE.CylinderGeometry(0.62, 1, 1, 4, 1);
obeliskShaft.rotateY(Math.PI / 4);

/** Obélisque égyptien (socle + fût effilé + pyramidion), hauteur totale ≈ h. */
export function obelisk(kit: Kit, m: THREE.Matrix4, x: number, z: number, h: number, color: number = ROME.stone): void {
  const base = h * 0.16;
  kit.block(m, x, 0, z, h * 0.2, base * 0.4, h * 0.2, ROME.travertineDark);
  kit.block(m, x, base * 0.4, z, h * 0.13, base * 0.6, h * 0.13, ROME.travertine);
  const shaftH = h * 0.78;
  kit.put(m, obeliskShaft, x, base + shaftH / 2, z, h * 0.045, shaftH, h * 0.045, color);
  kit.put(m, GEO.cone4, x, base + shaftH + h * 0.03, z, h * 0.04, h * 0.06, h * 0.04, color, Math.PI / 4);
}

/** Fontaine ronde : margelle, eau, vasque centrale. */
function roundFountain(kit: Kit, water: GeometryBatch, m: THREE.Matrix4, x: number, z: number, r: number): void {
  kit.basin(m, x, z, r, ROME.travertine, 14);
  waterDisc(water, m, x, 0.5, z, r - 0.2, ROME.turquoise, 14);
  kit.put(m, GEO.cyl8, x, 1.4, z, 0.5, 2.8, 0.5, ROME.travertine);
  kit.put(m, GEO.cyl8, x, 2.9, z, r * 0.35, 0.35, r * 0.35, ROME.travertine);
}

// ---------------------------------------------------------------------------
// Fontaine de Trevi (façade vers +z, bassin z ∈ [0, 13])
// ---------------------------------------------------------------------------

export function buildTrevi(kit: Kit, water: GeometryBatch, m: THREE.Matrix4): void {
  const palazzo = 0xe8dcc0;
  // Palazzo Poli
  kit.block(m, 0, 0, -6, 52, 20, 12, palazzo);
  kit.block(m, 0, 20, -6, 53, 1.2, 12.8, ROME.travertine);
  // façade et flancs à fenêtres : posés par l'appelant (RomeVille.frontage / flanks)
  // Arc de triomphe central (marbre)
  kit.block(m, 0, 0, -4, 20, 26, 9, ROME.marble);
  kit.block(m, 0, 26, -4, 21, 4, 9.6, ROME.marble);
  kit.block(m, 0, 30, -4, 8, 2.5, 6, ROME.marbleShade);
  // v2 — attique couronné : 4 statues allégoriques au droit des colonnes, deux Renommées ailées
  for (const sx of [-8.6, -4, 4, 8.6]) kit.statue(m, sx, 30, 0, 3.2, ROME.marble);
  for (const sx of [-2.2, 2.2]) kit.statue(m, sx, 32.5, -3.2, 2.6, ROME.marble, true);
  // balustrade du Palazzo Poli
  kit.block(m, 0, 21.2, -0.2, 52.4, 0.9, 0.5, ROME.travertine);
  const archFace = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 0, 0.53));
  kit.archDecal(archFace, 0, 3.5, 6.5, 8.5, new THREE.Color(ROME.marbleShade), 4);
  kit.archDecal(archFace, -6.2, 6, 2.2, 3.2, new THREE.Color(ROME.marbleShade), 3);
  kit.archDecal(archFace, 6.2, 6, 2.2, 3.2, new THREE.Color(ROME.marbleShade), 3);
  for (const cx of [-8.6, -4, 4, 8.6]) kit.column(m, cx, 1, 1.4, 0.8, 19, ROME.marble);
  kit.block(m, 0, 20, 1.1, 20, 1.6, 2.2, ROME.marble);
  // Océan + tritons + rochers (scogli)
  kit.statue(m, 0, 3.5, 1.8, 6.5, ROME.marble);
  kit.statue(m, -6.2, 6, 1, 3.4, ROME.marble);
  kit.statue(m, 6.2, 6, 1, 3.4, ROME.marble);
  const rocks: Array<[number, number, number, number]> = [
    [-6, 0.8, 3.5, 2.6],
    [-2.5, 1.2, 4.5, 2.2],
    [2.6, 1, 4.2, 2.4],
    [6.5, 0.7, 3.2, 2.8],
    [-10, 0.5, 2.5, 2],
    [10, 0.5, 2.6, 2.1],
    [0, 0.6, 6, 1.8],
  ];
  for (const [rx, ry, rz, rs] of rocks) kit.put(m, GEO.dodeca, rx, ry, rz, rs, rs * 0.7, rs, 0xf1ede2, rx * 0.3);
  kit.horse(m, -3.5, 0.8, 6.5, 1.1, ROME.marble, 0.3, 0.4);
  kit.horse(m, 3.5, 0.8, 6.5, 1.1, ROME.marble, -0.3, 0.1);
  // Bassin (demi-cercle + bords droits), eau turquoise
  const R = 12;
  const segs = 10;
  for (let k = 0; k < segs; k++) {
    const a = ((k + 0.5) / segs) * Math.PI;
    const len = 2 * R * Math.sin(Math.PI / (2 * segs)) + 0.2;
    kit.put(m, GEO.box, Math.cos(a) * R, 0.45, 1 + Math.sin(a) * R, 0.7, 0.9, len, ROME.travertine, -a);
  }
  const c = new THREE.Color(ROME.turquoise);
  const up = new THREE.Vector3(0, 1, 0);
  const o = new THREE.Vector3(0, 0.55, 1).applyMatrix4(m);
  for (let k = 0; k < segs; k++) {
    const a0 = (k / segs) * Math.PI;
    const a1 = ((k + 1) / segs) * Math.PI;
    water.tri(
      o,
      new THREE.Vector3(Math.cos(a0) * (R - 0.3), 0.55, 1 + Math.sin(a0) * (R - 0.3)).applyMatrix4(m),
      new THREE.Vector3(Math.cos(a1) * (R - 0.3), 0.55, 1 + Math.sin(a1) * (R - 0.3)).applyMatrix4(m),
      c,
      up,
    );
  }
  // Cascade (bande d'eau verticale devant les rochers)
  kit.put(m, GEO.box, 0, 1.6, 2.2, 5, 2.2, 0.15, 0x9fe3e6);
}

// ---------------------------------------------------------------------------
// Piazza Navona : 3 fontaines + obélisque (axe z), Sant'Agnese (façade vers +z)
// ---------------------------------------------------------------------------

export function buildNavonaFountains(kit: Kit, water: GeometryBatch, m: THREE.Matrix4, spacing: number): void {
  // Fontaine du Maure (sud) et de Neptune (nord)
  for (const z of [-spacing, spacing]) {
    kit.basin(m, 0, z, 5, ROME.travertine, 14);
    waterDisc(water, m, 0, 0.5, z, 4.8, ROME.turquoise, 14);
    kit.put(m, GEO.dodeca, 0, 0.9, z, 1.6, 1, 1.6, 0xf1ede2);
    kit.statue(m, 0, 1.5, z, 3.2, ROME.marble);
  }
  // Fontaine des Quatre-Fleuves (centre) + obélisque
  kit.basin(m, 0, 0, 7, ROME.travertine, 16);
  waterDisc(water, m, 0, 0.5, 0, 6.8, ROME.turquoise, 16);
  kit.put(m, GEO.dodeca, 0, 2.2, 0, 3.4, 2.6, 3.4, 0xf1ede2);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    kit.statue(m, Math.cos(a) * 3.6, 1.2, Math.sin(a) * 3.6, 2.8, ROME.marble, false, -a);
  }
  const top = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 4.4, 0));
  obelisk(kit, top, 0, 0, 17, 0xd9b48a);
}

export function buildSantAgnese(kit: Kit, m: THREE.Matrix4): void {
  const T = ROME.travertine;
  kit.block(m, 0, 0, -7, 34, 17, 10, T);
  kit.block(m, 0, 17, -7, 35, 1, 10.6, ROME.marble);
  kit.block(m, 0, 0, -1.5, 14, 18, 3, ROME.marble);
  kit.pediment(m, 18, 0, 14.5, 3.4, 3, ROME.marble);
  for (const cx of [-5.5, -2, 2, 5.5]) kit.column(m, cx, 0.5, 0.6, 0.7, 16, ROME.marble);
  const face = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(0, 0, 0.03));
  kit.archDecal(face, 0, 0.5, 3, 4, new THREE.Color(ROME.arch), 3);
  // Campaniles
  for (const side of [-1, 1]) {
    kit.block(m, side * 13, 18, -6, 6.5, 9, 6.5, T);
    kit.block(m, side * 13, 27, -6, 5, 4, 5, ROME.marble);
    kit.put(m, GEO.cone8, side * 13, 31.8, -6, 2.4, 1.6, 2.4, 0x9aa3a0);
    kit.put(m, GEO.cyl8, side * 13, 33.6, -6, 0.25, 2, 0.25, ROME.bronze);
  }
  // Tambour + dôme + lanterne
  kit.put(m, GEO.cyl16, 0, 22, -14, 7.4, 8, 7.4, T);
  kit.put(m, GEO.cyl16, 0, 26.3, -14, 7.8, 0.8, 7.8, ROME.marble);
  kit.put(m, GEO.dome, 0, 26.6, -14, 7.6, 8.5, 7.6, 0x9aa3a0);
  kit.put(m, GEO.cyl8, 0, 36.4, -14, 1.3, 3, 1.3, ROME.marble);
  kit.put(m, GEO.cone8, 0, 38.8, -14, 1.4, 1.8, 1.4, 0x9aa3a0);
}

// ---------------------------------------------------------------------------
// Castel Sant'Angelo (cylindre trapu brun-ocre, ange de bronze au sommet)
// ---------------------------------------------------------------------------

export const CASTEL_RADIUS = 13.5;

export function buildCastel(kit: Kit, m: THREE.Matrix4): void {
  const body = 0xa86a3e;
  const R = CASTEL_RADIUS;
  kit.put(m, GEO.cyl24, 0, 11, 0, R, 22, R, body);
  kit.put(m, GEO.cyl24, 0, 22.4, 0, R + 0.4, 0.8, R + 0.4, ROME.travertine);
  kit.put(m, GEO.cyl24, 0, 5, 0, R + 0.25, 0.6, R + 0.25, ROME.travertineDark);
  // créneaux
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    kit.put(m, GEO.box, Math.cos(a) * (R - 0.2), 23.5, Math.sin(a) * (R - 0.2), 0.8, 1.6, 2, ROME.travertineDark, -a);
  }
  // fenêtres sombres
  const cWin = new THREE.Color(ROME.arch);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.2;
    const pos = new THREE.Vector3(Math.cos(a) * (R + 0.05), 0, Math.sin(a) * (R + 0.05));
    const zAxis = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    const xAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), zAxis);
    const fm = new THREE.Matrix4().makeBasis(xAxis, new THREE.Vector3(0, 1, 0), zAxis).setPosition(pos);
    kit.archDecal(new THREE.Matrix4().multiplyMatrices(m, fm), 0, 13 + (k % 2) * 3, 1.4, 1.6, cWin, 2);
  }
  // Palais papal + terrasse de l'Ange
  kit.block(m, 1, 22.8, 1, 15, 7, 13, ROME.ocreLight);
  kit.put(m, GEO.box, 1, 30.1, 1, 15.6, 0.6, 13.6, ROME.terracotta);
  kit.block(m, 0, 30.4, -1, 7, 3, 7, ROME.ocre);
  kit.block(m, -5, 29.8, 5, 4, 5, 4, ROME.ocreLight);
  kit.statue(m, 0, 33.4, -1, 7, ROME.bronze, true);
}

/** Pont des Anges : tablier selon +x local (0..length), 5 arches, 10 anges. */
export function buildPonte(kit: Kit, m: THREE.Matrix4, length: number): void {
  const T = ROME.travertine;
  kit.block(m, length / 2, -0.6, 0, length, 5.1, 9, T);
  kit.block(m, length / 2, 4.5, -4.25, length, 1.1, 0.5, ROME.marble);
  kit.block(m, length / 2, 4.5, 4.25, length, 1.1, 0.5, ROME.marble);
  const cArch = new THREE.Color(ROME.arch);
  const span = length / 5;
  for (const side of [-1, 1]) {
    const fm = new THREE.Matrix4().multiplyMatrices(
      m,
      new THREE.Matrix4().makeBasis(new THREE.Vector3(side, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, side)).setPosition(0, 0, side * 4.53),
    );
    for (let k = 0; k < 5; k++) kit.archDecal(fm, side * (k + 0.5) * span, -0.5, span * 0.62, 0.4, cArch, 4);
    for (let k = 1; k < 5; k++) kit.put(m, GEO.box, k * span, 0.6, side * 4.6, 2.2, 2.4, 2.2, ROME.travertineDark, Math.PI / 4);
  }
  for (let k = 0; k < 5; k++) {
    const x = (k + 0.5) * span;
    for (const side of [-1, 1]) {
      kit.block(m, x, 5.6, side * 4.25, 1, 1.2, 1, T);
      kit.statue(m, x, 6.8, side * 4.25, 3.4, ROME.marble, true, side > 0 ? Math.PI : 0);
    }
  }
}

/**
 * v2 — Ponte Sisto : 4 arches de travertin à tympans de brique et le célèbre « occhialone » (oculus)
 * au-dessus de la pile centrale. Tablier selon +x local (0..length).
 */
export function buildPonteSisto(kit: Kit, m: THREE.Matrix4, length: number): void {
  const T = ROME.travertine;
  const brick = 0xb9785a;
  kit.block(m, length / 2, -0.8, 0, length, 4.8, 8, brick);
  kit.block(m, length / 2, 4.0, 0, length + 0.4, 0.4, 8.6, T);
  kit.block(m, length / 2, 4.4, -3.9, length, 1.0, 0.4, T);
  kit.block(m, length / 2, 4.4, 3.9, length, 1.0, 0.4, T);
  const cArch = new THREE.Color(ROME.arch);
  const cTrav = new THREE.Color(T);
  const span = length / 4;
  for (const side of [-1, 1]) {
    const fm = new THREE.Matrix4().multiplyMatrices(
      m,
      new THREE.Matrix4().makeBasis(new THREE.Vector3(side, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, side)).setPosition(0, 0, side * 4.03),
    );
    for (let k = 0; k < 4; k++) {
      // claveaux de travertin puis ouverture sombre
      kit.archDecal(fm, side * (k + 0.5) * span, -0.8, span * 0.72, 0.6, cTrav, 5);
      const in2 = new THREE.Matrix4().multiplyMatrices(fm, new THREE.Matrix4().makeTranslation(0, 0, 0.02));
      kit.archDecal(in2, side * (k + 0.5) * span, -0.8, span * 0.6, 0.6, cArch, 5);
    }
    // occhialone : disque sombre cerclé de travertin au-dessus de la pile centrale
    const o = new THREE.Matrix4().multiplyMatrices(fm, new THREE.Matrix4().makeTranslation(side * 2 * span, 2.6, 0.03));
    const f = new THREE.Vector3(0, 0, 1).transformDirection(o);
    const c0 = new THREE.Vector3(0, 0, 0).applyMatrix4(o);
    for (const [r, col, dzz] of [
      [1.3, cTrav, 0],
      [0.95, cArch, 0.02],
    ] as const) {
      const cc = c0.clone().addScaledVector(f, dzz);
      for (let k = 0; k < 10; k++) {
        const a0 = (k / 10) * Math.PI * 2;
        const a1 = ((k + 1) / 10) * Math.PI * 2;
        kit.batch.tri(
          cc,
          new THREE.Vector3(Math.cos(a0) * r, Math.sin(a0) * r, dzz).applyMatrix4(o),
          new THREE.Vector3(Math.cos(a1) * r, Math.sin(a1) * r, dzz).applyMatrix4(o),
          col,
          f,
        );
      }
    }
    for (let k = 1; k < 4; k++) kit.put(m, GEO.box, k * span, 0.2, side * 4.2, 2.0, 2.0, 2.0, ROME.travertineDark, Math.PI / 4);
  }
}

// ---------------------------------------------------------------------------
// Place Saint-Pierre (origine = obélisque) : obélisque, 2 fontaines, colonnade 2 rangs
// ---------------------------------------------------------------------------

export interface ColonnadeArm {
  /** Angle de départ / fin (rad, repère monde : (cos a, sin a) dans le plan x-z). */
  a0: number;
  a1: number;
}

export function buildStPeterPiazza(
  kit: Kit,
  water: GeometryBatch,
  cols: ColumnInstance[],
  m: THREE.Matrix4,
  arms: ColonnadeArm[],
  radius: number,
): void {
  obelisk(kit, m, 0, 0, 25, 0xc7a27a);
  for (const fx of [-15, 15]) roundFountain(kit, water, m, fx, 0, 4.2);
  const T = ROME.travertine;
  const colH = 12;
  for (const arm of arms) {
    const span = arm.a1 - arm.a0;
    const n = Math.max(2, Math.round((Math.abs(span) * radius) / 4));
    for (const rr of [radius, radius + 5]) {
      for (let i = 0; i <= n; i++) {
        const a = arm.a0 + (span * i) / n;
        const p = new THREE.Vector3(Math.cos(a) * rr, 0, Math.sin(a) * rr).applyMatrix4(m);
        cols.push({ matrix: new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(0.85, colH, 0.85)), color: T });
      }
    }
    // entablement + toiture + statues
    const segs = Math.max(2, Math.round((Math.abs(span) * radius) / 8));
    for (let i = 0; i < segs; i++) {
      const a = arm.a0 + (span * (i + 0.5)) / segs;
      const rm = radius + 2.5;
      const len = (Math.abs(span) * (radius + 6)) / segs + 0.4;
      kit.put(m, GEO.box, Math.cos(a) * rm, colH + 1, Math.sin(a) * rm, 8, 2, len, T, -a);
      kit.put(m, GEO.box, Math.cos(a) * rm, colH + 2.4, Math.sin(a) * rm, 7, 0.8, len, ROME.travertineDark, -a);
      kit.statue(m, Math.cos(a) * radius, colH + 2.8, Math.sin(a) * radius, 2.6, T, false, -a + Math.PI / 2);
    }
  }
}

/** Basilique Saint-Pierre (façade vers +z, dôme en arrière). */
export function buildBasilica(kit: Kit, m: THREE.Matrix4): void {
  const T = ROME.travertine;
  kit.block(m, 0, 0, -8, 72, 28, 16, T);
  kit.block(m, 0, 28, -8, 73, 5, 16.6, ROME.travertineDark);
  for (let k = 0; k < 8; k++) kit.column(m, -24.5 + k * 7, 0, 0.8, 1.3, 27, ROME.marble);
  kit.pediment(m, 28, 1, 22, 5, 2, ROME.marble);
  for (let k = 0; k < 13; k++) kit.statue(m, -30 + k * 5, 33, -1, 4, ROME.marble);
  kit.block(m, 0, 0, -50, 60, 30, 70, 0xd8c9a8);
  // v2 — dôme de Michel-Ange : tambour à contreforts-colonnes, calotte SURHAUSSÉE à 16 nervures
  // claires sur plomb gris-bleu, lanterne + boule dorée (silhouette lisible depuis tout le circuit)
  const dz = -45;
  const lead = 0x93a6b0;
  kit.put(m, GEO.cyl24, 0, 36, dz, 17, 12, 17, T);
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 16) * Math.PI * 2;
    kit.put(m, GEO.box, Math.cos(a) * 17.3, 36, dz + Math.sin(a) * 17.3, 1.7, 11.4, 1.0, ROME.marble, -a);
  }
  kit.put(m, GEO.cyl24, 0, 42.6, dz, 17.8, 1.2, 17.8, ROME.marble);
  const DH = 25;
  kit.put(m, GEO.dome, 0, 43, dz, 17, DH, 17, lead);
  {
    const cRib = new THREE.Color(0xe9e2d0);
    const P = (a: number, th: number, off: number): THREE.Vector3 =>
      new THREE.Vector3(Math.cos(a) * (17 + off) * Math.cos(th), 43 + (DH + off) * Math.sin(th), dz + Math.sin(a) * (17 + off) * Math.cos(th)).applyMatrix4(m);
    const steps = [0, 0.3, 0.62, 0.95, 1.28];
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const hw = 0.55 / 17;
      for (let j = 0; j + 1 < steps.length; j++) {
        const f = new THREE.Vector3(Math.cos(a), 0.6, Math.sin(a)).transformDirection(m);
        kit.batch.quad(P(a - hw, steps[j], 0.25), P(a + hw, steps[j], 0.25), P(a + hw, steps[j + 1], 0.25), P(a - hw, steps[j + 1], 0.25), cRib, f);
      }
    }
  }
  kit.put(m, GEO.cyl8, 0, 70.5, dz, 2.8, 5.5, 2.8, T);
  kit.put(m, GEO.cyl8, 0, 73.4, dz, 3.3, 0.4, 3.3, ROME.marble);
  kit.put(m, GEO.cone8, 0, 75.2, dz, 2.9, 3.2, 2.9, lead);
  kit.put(m, GEO.ico, 0, 77.3, dz, 0.9, 0.9, 0.9, 0xd9b04a);
  for (const side of [-1, 1]) {
    kit.put(m, GEO.cyl8, side * 26, 31, -30, 5, 6, 5, T);
    kit.put(m, GEO.dome, side * 26, 34, -30, 5, 6, 5, 0x9fb0b8);
  }
}

// ---------------------------------------------------------------------------
// Forum romain (repère local : x le long de la Via dei Fori Imperiali)
// ---------------------------------------------------------------------------

export function buildForum(kit: Kit, cols: ColumnInstance[], m: THREE.Matrix4, rand: () => number): void {
  const T = ROME.travertine;
  const col = (x: number, y: number, z: number, r: number, h: number, color: number = T): void => {
    cols.push({ matrix: new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(r, h, r))), color });
  };
  // Temple de Saturne : podium + 8 colonnes + entablement
  kit.block(m, -50, 0, 6, 16, 5, 11, ROME.travertineDark);
  for (let k = 0; k < 6; k++) col(-57 + k * 2.8, 5, 1.6, 0.75, 11);
  col(-57, 5, 4.6, 0.75, 11);
  col(-43, 5, 4.6, 0.75, 11);
  kit.block(m, -50, 16, 3, 16, 2.2, 4.4, T);
  // Temple des Dioscures : 3 hautes colonnes et un fragment d'entablement
  kit.block(m, 8, 0, 8, 14, 6, 10, ROME.travertineDark);
  for (let k = 0; k < 3; k++) col(3.5 + k * 3.2, 6, 5, 0.8, 13, 0xeee6d4);
  kit.block(m, 6.8, 19, 5, 8.6, 2, 2.6, 0xeee6d4);
  // Arc de Septime Sévère
  kit.block(m, -22, 0, 0, 23, 17, 11, T);
  kit.block(m, -22, 17, 0, 23, 4, 11, ROME.travertineDark);
  for (const side of [-1, 1]) {
    const fm = new THREE.Matrix4().multiplyMatrices(
      m,
      new THREE.Matrix4().makeBasis(new THREE.Vector3(side, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, side)).setPosition(-22, 0, side * 5.53),
    );
    kit.archDecal(fm, 0, 0, 7, 7.5, new THREE.Color(ROME.arch), 4);
    kit.archDecal(fm, -7.3, 0, 3.4, 4.4, new THREE.Color(ROME.arch), 3);
    kit.archDecal(fm, 7.3, 0, 3.4, 4.4, new THREE.Color(ROME.arch), 3);
  }
  // flancs de l'arc : pilastres, niche et panneau, sur toute la hauteur
  archFlanks(kit, m, -22, 0, 23, 11);
  // Curie (brique, toit à deux pans) : contreforts, trois hautes fenêtres, arcs de décharge sur les flancs
  kit.block(m, 34, 0, 16, 18, 20, 24, ROME.brick);
  kit.gable(new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(34, 20, 16)), 18.4, 4, 24.4, ROME.terracotta);
  kit.block(m, 34, 19.2, 16, 19, 0.8, 25, T);
  kit.block(m, 34, 0, 16, 18.6, 1.2, 24.6, ROME.travertineDark);
  for (const [w, d, ry] of [[18, 24, 0], [18, 24, Math.PI], [24, 18, Math.PI / 2], [24, 18, -Math.PI / 2]] as const) {
    const f = new THREE.Matrix4().multiplyMatrices(m, placeY(34, 0, 16, ry));
    const face = new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeTranslation(0, 0, d / 2 + 0.05));
    const over = new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeTranslation(0, 0, d / 2 + 0.1));
    for (const x of [-w / 2 + 0.8, w / 2 - 0.8]) kit.block(f, x, 0, d / 2 + 0.2, 1.4, 19.2, 0.7, 0xb4694a);
    const n = w > 20 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 5;
      kit.archDecal(face, x, 9.6, 3, 4.4, new THREE.Color(0xcb8a62), 5);
      kit.archDecal(over, x, 10, 2.2, 4, new THREE.Color(ROME.arch), 5);
      if (w > 20) {
        kit.archDecal(face, x, 1.2, 3.4, 3.4, new THREE.Color(0xcb8a62), 5);
        kit.archDecal(over, x, 1.2, 2.6, 3.1, new THREE.Color(0x7c4630), 5);
      }
    }
    if (w < 20) {
      kit.archDecal(face, 0, 1.2, 4, 4.6, new THREE.Color(T), 4);
      kit.archDecal(over, 0, 1.2, 3, 4.2, new THREE.Color(0x4f6d5a), 4);
    }
    kit.block(f, 0, 7.6, d / 2 + 0.12, w - 3, 0.5, 0.4, T);
  }
  // Basilique Julia : alignement de piliers bas
  for (let k = 0; k < 9; k++) kit.block(m, -40 + k * 6, 0, 22, 2, 2.5 + (k % 3) * 1.2, 2, ROME.travertineDark);
  // Murs bas de brique et tambours de colonnes épars
  for (let k = 0; k < 10; k++) {
    const x = -65 + rand() * 120;
    const z = 10 + rand() * 18;
    kit.block(m, x, 0, z, 4 + rand() * 8, 0.8 + rand() * 1.6, 1, ROME.brick, rand() * Math.PI);
  }
  for (let k = 0; k < 14; k++) {
    const x = -65 + rand() * 120;
    const z = 2 + rand() * 26;
    if (rand() < 0.5) {
      col(x, 0, z, 0.7, 1 + rand() * 4);
    } else {
      // colonne couchée
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rand() * Math.PI, Math.PI / 2, 'YXZ'));
      cols.push({ matrix: new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.7, z), q, new THREE.Vector3(0.7, 3 + rand() * 4, 0.7))), color: T });
    }
  }
}

/** Petits côtés d'un arc de triomphe (axe x) : pilastres, niche à statue, corniches et panneau d'attique. */
export function archFlanks(kit: Kit, m: THREE.Matrix4, x: number, z: number, w: number, d: number): void {
  kit.block(m, x, 15.9, z, w + 0.9, 0.7, d + 0.9, 0xf0e6cf);
  kit.block(m, x, 0, z, w + 0.6, 1.4, d + 0.6, ROME.travertineDark);
  kit.block(m, x, 20.6, z, w + 0.8, 0.7, d + 0.8, 0xf0e6cf);
  for (const s of [-1, 1]) {
    const f = new THREE.Matrix4().multiplyMatrices(m, placeY(x + s * (w / 2), 0, z, (s * Math.PI) / 2));
    for (const px of [-d / 2 + 0.7, d / 2 - 0.7]) kit.block(f, px, 1.4, 0.15, 1.1, 14.5, 0.5, 0xeee6d4);
    const face = new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeTranslation(0, 0, 0.05));
    kit.archDecal(face, 0, 3.2, Math.min(3, d * 0.36), 4.4, new THREE.Color(ROME.travertineShade), 5);
    kit.statue(f, 0, 3.2, 0.35, 4.2, 0xf4ecda);
    kit.block(f, 0, 10.4, 0.1, d - 3.4, 3.4, 0.3, 0xcdbb94);
    kit.block(f, 0, 17.4, 0.1, d - 2.6, 2.4, 0.3, 0xf0e6cf);
  }
}

/** Colonne Trajane (spirale suggérée par des anneaux sombres) + statue de bronze. */
export function buildTrajanColumn(kit: Kit, m: THREE.Matrix4): void {
  kit.block(m, 0, 0, 0, 6, 5, 6, ROME.travertine);
  kit.put(m, GEO.cyl16, 0, 5 + 13, 0, 1.9, 26, 1.9, ROME.marble);
  for (let k = 0; k < 9; k++) kit.put(m, GEO.cyl16, 0, 7 + k * 2.7, 0, 1.96, 0.35, 1.96, ROME.marbleShade, 0, 0.08, 0.08);
  kit.put(m, GEO.box, 0, 31.4, 0, 4.4, 0.8, 4.4, ROME.marble);
  kit.statue(m, 0, 31.8, 0, 4, ROME.bronze);
}

/** Circo Massimo : gradins herbeux (repère : x le long de la piste, +z vers l'extérieur) + tour. */
export function buildCircoTerraces(kit: Kit, m: THREE.Matrix4, length: number): void {
  for (let k = 0; k < 3; k++) {
    kit.block(m, 0, -0.3, 8 + k * 6, length - k * 10, 1.4 + k * 1.6, 6.5, k % 2 === 0 ? ROME.grass : 0x9bba62);
  }
  kit.block(m, length / 2 - 4, -0.3, 4, 8, 16, 8, ROME.brick);
  kit.block(m, length / 2 - 4, 15.7, 4, 8.6, 1, 8.6, ROME.travertineDark);
  // tour médiévale : baies cintrées, bandeaux de travertin
  for (let q = 0; q < 4; q++) {
    const f = new THREE.Matrix4().multiplyMatrices(m, placeY(length / 2 - 4, -0.3, 4, (q * Math.PI) / 2));
    const face = new THREE.Matrix4().multiplyMatrices(f, new THREE.Matrix4().makeTranslation(0, 0, 4.05));
    kit.archDecal(face, 0, 0, 2.6, 2.6, new THREE.Color(ROME.arch), 4);
    for (const y of [6.4, 11]) for (const x of [-1.9, 1.9]) kit.archDecal(face, x, y, 1.5, 1.7, new THREE.Color(ROME.arch), 4);
    for (const y of [5.2, 10]) kit.block(f, 0, y, 4, 8.2, 0.4, 0.3, ROME.travertine);
    for (const x of [-3.2, -1.1, 1.1, 3.2]) kit.block(f, x, 17, 3.9, 1.2, 1.1, 0.7, ROME.brick);
  }
  // Spina : alignement de blocs bas
  for (let k = 0; k < 8; k++) kit.block(m, -length / 2 + 15 + k * ((length - 30) / 7), -0.3, 1.5, 3, 1.1, 2, ROME.travertineDark);
}

/** Ruines du Palatin (arcades de brique) sur un tertre herbeux. */
export function buildPalatine(kit: Kit, m: THREE.Matrix4): void {
  kit.put(m, GEO.cyl16, 0, 1.2, 0, 24, 3, 18, ROME.grass);
  kit.put(m, GEO.cyl16, 0, 3.2, 0, 17, 1.2, 12, 0x9bba62);
  const cArch = new THREE.Color(ROME.arch);
  for (let k = 0; k < 3; k++) {
    const fm = new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().makeTranslation(-10 + k * 9, 3.8, 0));
    kit.block(fm, 0, 0, 0, 7, 9 - k * 2, 3, ROME.brick);
    const face = new THREE.Matrix4().multiplyMatrices(fm, new THREE.Matrix4().makeTranslation(0, 0, 1.53));
    kit.archDecal(face, 0, 0, 3.4, 3, cArch, 3);
  }
  kit.block(m, 6, 3.8, -7, 14, 3, 2, ROME.brick);
}
