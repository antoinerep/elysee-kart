/**
 * Les Marches du pouvoir — le palais du sommet, inventé : façade au bout du dernier bras, grand escalier dont la première
 * marche manque, dôme coiffé d'un fauteuil vide géant, longue galerie au nord. Visible dès la sortie du premier virage.
 * Le couloir du vol final (x = −150 ± 11,4) et l'intérieur du dernier virage restent vides.
 */
import * as THREE from 'three';
import { Kit, PA } from './kit';
import { armchair, pigeon } from './figures';
import { MARCHES_TOP_Y } from './layout';

/** Pied de la façade ; elle regarde l'est, vers le pilote. */
export const PALACE = { x: -181, z: -60, y: MARCHES_TOP_Y } as const;
/** Sommet du dôme central (m au-dessus du pied) et échelle du fauteuil qu'il porte. */
export const DOME_TOP = 52;
export const CHAIR_SCALE = 1.25;
/** Galerie du nord. */
const WING = { x0: -172, x1: -34, z: -104, y: 27 } as const;

function windows(k: Kit, x0: number, x1: number, n: number, y: number, z: number, w: number, h: number, arch: boolean): void {
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    k.pane(x, y - 0.25, z + 0.15, w + 0.7, h + 0.6, PA.gold, arch);
    k.pane(x, y, z + 0.32, w, h, i % 5 === 2 ? PA.glow : PA.glass, arch);
  }
}

export function buildPalace(k: Kit, floor: number): void {
  k.place(PALACE.x, PALACE.y, PALACE.z, Math.PI / 2);
  const base = floor - PALACE.y;

  // Socle : grandes arches aveugles, plus large vers le bas.
  k.box(0, base, -16, 104, -base - 1, 34, PA.stoneShade);
  k.box(0, base, -16, 112, -base - 14, 42, PA.stoneDark);
  k.box(0, -1.4, -15.6, 107, 1.4, 37, PA.stone);
  for (let i = 0; i < 9; i++) k.pane(-46 + i * 11.5, -13, 1.05, 7.5, 10.5, PA.stoneDark, true);

  // Grand escalier : le tapis, les barres dorées, et une première marche qui manque.
  const steps = 9;
  for (let i = 0; i < steps; i++) {
    const z = 15 - i * 1.6;
    const y = i * 0.75 - 1.2;
    k.box(0, y - 2.2, z, 30 - i * 0.7, 2.95, 1.7, i % 2 ? PA.stone : PA.stoneShade);
    k.box(0, y + 0.75, z, 11, 0.1, 1.7, PA.velvet);
    k.box(0, y + 0.8, z - 0.72, 11, 0.16, 0.18, PA.gold);
  }
  k.box(0, -4.6, 7.5, 29, 3, 17, PA.stoneDark);
  k.box(0, -9, 5, 20, 5, 12, PA.stoneDark);
  const stairTop = steps * 0.75 - 1.2;

  // Corps de logis : deux ailes, deux pavillons, l'avant-corps.
  for (const s of [-1, 1]) {
    k.box(s * 27, 0, -14, 32, 17, 22, PA.stone);
    k.box(s * 27, 8.2, -13.8, 32.4, 0.7, 22.4, PA.gold);
    k.box(s * 27, 17, -13.8, 33, 1, 23, PA.stoneShade);
    k.roof(s * 27, 18, -14, 32, 7, 22, 0.35, PA.roof);
    windows(k, s * 27 - 13.5, s * 27 + 13.5, 6, 1.4, -3, 2.5, 5.6, true);
    windows(k, s * 27 - 13.5, s * 27 + 13.5, 6, 10.4, -3, 2.3, 4.6, false);
    // Lucarnes.
    for (const d of [-9, 0, 9]) {
      k.box(s * 27 + d, 18.2, -5, 2.6, 3, 2.6, PA.stone);
      k.pane(s * 27 + d, 18.6, -3.66, 1.5, 2.2, PA.glow, true);
      k.gable(s * 27 + d, 21.2, -5, 3.2, 1.3, 3, PA.roofDark);
    }
    // Pavillon d'angle et son petit dôme.
    k.box(s * 48, 0, -12, 14, 21, 26, PA.stone);
    k.box(s * 48, 21, -12, 15, 1.2, 27, PA.gold);
    windows(k, s * 48 - 5, s * 48 + 5, 2, 1.4, 1, 2.8, 6, true);
    windows(k, s * 48 - 5, s * 48 + 5, 2, 11.5, 1, 2.6, 6, true);
    k.cyl(s * 48, 22.2, -12, 6, 3, PA.stoneShade, 1, 12);
    k.dome(s * 48, 25.2, -12, 6.2, 8, PA.roof);
    k.cyl(s * 48, 33, -12, 0.9, 3, PA.gold, 0.1, 6);
  }
  k.box(0, 0, -12, 26, 24, 28, PA.stone);
  k.box(0, stairTop - 7, 1, 26, 7, 10, PA.stoneShade);
  // Porte immense, entrouverte sur de la lumière ; balcon au-dessus.
  k.pane(0, stairTop, 2.1, 7.6, 12.2, PA.gold, true);
  k.pane(0, stairTop, 2.35, 6.4, 11.4, PA.glow, true);
  for (const s of [-1, 1]) k.box(s * 2.7, stairTop, 3, 0.35, 7.6, 2.4, PA.wood, s * 0.35);
  for (const x of [-11, -7.2, 7.2, 11]) {
    k.cyl(x, stairTop, 4.4, 0.95, 14.6, PA.marble, 0.86, 8);
    k.box(x, stairTop, 4.4, 2.4, 0.6, 2.4, PA.stoneShade);
    k.box(x, stairTop + 14.6, 4.4, 2.4, 0.9, 2.4, PA.gold);
  }
  k.box(0, stairTop + 15.5, 3, 27, 1.8, 6.6, PA.stoneShade);
  k.gable(0, stairTop + 17.3, 3, 28, 6.2, 6.6, PA.stone);
  // Au fronton : un soleil qui dort.
  const fy = stairTop + 19.4;
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI) / 8;
    k.bar([Math.cos(a) * 1.6, fy + Math.sin(a) * 1.6, 6.4], [Math.cos(a) * (i % 2 ? 2.4 : 2.9), fy + Math.sin(a) * (i % 2 ? 2.4 : 2.9), 6.4], 0.28, PA.gold, 0.2, 4);
  }
  k.ball(0, fy, 6.3, 1.6, 1.6, 0.5, PA.gold, true);
  for (const s of [-1, 1]) k.box(s * 0.6, fy + 0.15, 6.8, 0.6, 0.16, 0.1, PA.mouth);
  k.puff(0, fy - 0.65, 6.75, 0.32, 0.36, 0.12, PA.mouth);

  // Dôme, et ce que tout le monde vient chercher.
  k.box(0, 24, -13, 24, 3, 24, PA.stoneShade);
  k.cyl(0, 27, -13, 10.6, 8, PA.stone, 0.97, 16);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 10;
    k.box(Math.sin(a) * 10.4, 28.4, -13 + Math.cos(a) * 10.4, 2, 5, 0.5, PA.glass, a);
  }
  k.cyl(0, 35, -13, 11.6, 1.2, PA.gold, 1, 16);
  k.dome(0, 36.2, -13, 11, 13, PA.roof);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const pt = (f: number): readonly [number, number, number] => [Math.sin(a) * 11.2 * Math.cos(f), 36.2 + 13.2 * Math.sin(f), -13 + Math.cos(a) * 11.2 * Math.cos(f)];
    for (const [f0, f1] of [[0, 0.45], [0.45, 0.9], [0.9, 1.35]]) k.bar(pt(f0), pt(f1), 0.32, PA.gold, 1, 4);
  }
  k.cyl(0, 48.4, -13, 7.6, DOME_TOP - 48.4, PA.gold, 1.15, 12);
  const at = k.at.clone();
  k.at.multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, DOME_TOP, -13), new THREE.Quaternion(), new THREE.Vector3(CHAIR_SCALE, CHAIR_SCALE, CHAIR_SCALE)));
  armchair(k);
  pigeon(k, 1.6, 15.2, -3.4, 0.5, 2.2);
  k.at.copy(at);
}

/** Galerie ouverte au nord du dernier bras : elle accompagne le pilote jusqu'au palais et se voit depuis tout le bas. */
export function buildGallery(k: Kit, floor: number): void {
  const len = WING.x1 - WING.x0;
  const n = 15;
  const step = len / n;
  k.place((WING.x0 + WING.x1) / 2, WING.y, WING.z);
  const x = (i: number): number => -len / 2 + i * step;
  k.box(0, -3, 0, len + 3, 3, 12, PA.stone);
  k.box(0, 9.4, 0, len + 2, 1.6, 11, PA.stone);
  k.box(0, 11, 0, len + 3, 0.6, 12, PA.gold);
  k.roof(0, 11.6, 0, len + 2, 4, 11, 0.3, PA.roof);
  k.box(0, 0, -4, len, 9.4, 1, PA.stoneShade);
  for (let i = 0; i <= n; i++) {
    k.cyl(x(i), 0, 4, 0.62, 9.4, PA.marble, 0.88, 6);
    if (i < n) k.pane(x(i) + step / 2, 0.4, -3.4, 4.2, 7.4, i % 4 === 1 ? PA.glow : PA.glass, true);
    if (i % 2 === 0) k.box(x(i), floor - WING.y, 0, 4, -3 - floor + WING.y, 9, PA.stoneShade);
  }
  // Arcs entre les piles du soubassement.
  const c = new THREE.Color(PA.stoneShade);
  const front = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < n; i += 2) {
    const [a, b] = [x(i) + 2, x(Math.min(n, i + 2)) - 2];
    for (let j = 0; j < 8; j++) {
      const v = (u: number, top: boolean): THREE.Vector3 =>
        new THREE.Vector3(a + (b - a) * u, top ? -3 : -4 - 8 * (1 - Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2))), 4.4).applyMatrix4(k.at);
      k.batch.quad(v(j / 8, false), v((j + 1) / 8, false), v((j + 1) / 8, true), v(j / 8, true), c, front);
    }
  }
  // Pavillon de tête, à l'est : premier repère du sommet quand on lève les yeux depuis le bas.
  k.box(len / 2 + 5, -3, 0, 14, 20, 15, PA.stone);
  k.box(len / 2 + 5, floor - WING.y, 0, 12, -3 - floor + WING.y, 13, PA.stoneShade);
  k.box(len / 2 + 5, 17, 0, 15, 1, 16, PA.gold);
  windows(k, len / 2, len / 2 + 10, 2, 2, 7.5, 2.8, 7, true);
  k.cyl(len / 2 + 5, 18, 0, 5.8, 2.6, PA.stoneShade, 1, 12);
  k.dome(len / 2 + 5, 20.6, 0, 6, 7.4, PA.roof);
  k.cyl(len / 2 + 5, 27.6, 0, 0.9, 3.4, PA.gold, 0.1, 6);
}
