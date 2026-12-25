/**
 * Rome antique — palette, sculptures peintes et petites formes réutilisées (temples, portiques, arcs, étals, amphores,
 * torches, bornes). Construction seulement : tout finit fusionné dans le décor du circuit.
 * Repère local : base y = 0, façade vers +z.
 */
import * as THREE from 'three';
import type { PropKit } from '../londres/kit';
import { awning, ledge } from '../londres/street';
import { GEO, Kit, ROME, placeY } from './kit';
import type { ColumnInstance } from './monuments';

/** Couleurs franches des marbres peints. */
export const ANT = {
  red: 0xc43c2c,
  gold: 0xf0b62e,
  blue: 0x2f6fae,
  teal: 0x2f9a8c,
  cream: 0xfbf0d6,
  marble: 0xf4ead2,
  shade: 0xd9c7a0,
  plum: 0x8a3f7a,
  leaf: 0x5f9a3c,
  wood: 0x8a5a34,
  clay: 0xc9693a,
  dark: 0x4a2f24,
  arch: 0x6d3f2c,
} as const;
const ROBES = [ANT.red, ANT.blue, ANT.gold, ANT.teal, ANT.plum, 0xe8804a] as const;
const SKINS = [0xf0c49c, 0xd9a072, 0xa9714a] as const;

const at = (m: THREE.Matrix4, x: number, y: number, z: number, ry = 0): THREE.Matrix4 => new THREE.Matrix4().multiplyMatrices(m, placeY(x, y, z, ry));

/** Manchon sans fond ni couvercle : bandeaux peints des colonnes. */
const SLEEVE = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
const ROBE = new THREE.ConeGeometry(1, 1, 8, 1, true);
const RIBBON = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);

/** Même boîte à outils, mais les statues sont bariolées et les colonnes ont le bas du fût peint. */
export class PaintedKit extends Kit {
  private n = 0;

  override statue(parent: THREE.Matrix4, x: number, y0: number, z: number, h: number, _color: number, _wings = false, rotY = 0): void {
    const m = at(parent, x, y0, z, rotY);
    const robe = ROBES[this.n % ROBES.length];
    const sash = ROBES[(this.n * 2 + 3) % ROBES.length];
    const skin = SKINS[this.n % 3];
    this.n++;
    this.put(m, ROBE, 0, h * 0.34, 0, h * 0.17, h * 0.68, h * 0.15, robe);
    this.put(m, GEO.box, 0, h * 0.47, h * 0.045, h * 0.26, h * 0.06, h * 0.13, sash, 0, 0, 0.7);
    // un bras replié sur la hanche, l'autre levé avec un rameau
    this.put(m, GEO.box, -h * 0.14, h * 0.5, 0, h * 0.05, h * 0.2, h * 0.05, skin, 0, 0, -0.5);
    this.put(m, GEO.box, h * 0.15, h * 0.66, 0, h * 0.05, h * 0.24, h * 0.05, skin, 0, 0, -0.45);
    this.put(m, GEO.cone4, h * 0.21, h * 0.82, 0, h * 0.07, h * 0.18, h * 0.05, ANT.leaf);
    this.put(m, GEO.ico, 0, h * 0.75, 0, h * 0.085, h * 0.1, h * 0.085, skin);
    this.put(m, GEO.box, 0, h * 0.82, 0, h * 0.18, h * 0.05, h * 0.17, ANT.gold);
  }

  override column(parent: THREE.Matrix4, x: number, y0: number, z: number, r: number, h: number, color: number): void {
    super.column(parent, x, y0, z, r, h, color, ANT.gold);
    this.put(parent, SLEEVE, x, y0 + h * 0.17, z, r * 1.07, h * 0.28, r * 1.07, ANT.red);
  }
}

/** Colonne instanciée à bas de fût peint. */
function shaft(kit: Kit, cols: ColumnInstance[], m: THREE.Matrix4, x: number, y: number, z: number, r: number, h: number, tone: number, base: number): void {
  cols.push({ matrix: new THREE.Matrix4().multiplyMatrices(m, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(r, h, r))), color: tone });
  kit.put(m, SLEEVE, x, y + h * 0.17, z, r * 1.07, h * 0.24, r * 1.07, base);
}

export interface TempleLook {
  /** Mur de la cella, fronton, bas des colonnes. */
  wall: number;
  tympanum: number;
  base: number;
  roof?: number;
}
export const LOOKS: readonly TempleLook[] = [
  { wall: 0xe07a4a, tympanum: ANT.blue, base: ANT.red },
  { wall: 0x5aa79c, tympanum: ANT.red, base: ANT.blue },
  { wall: 0xe9b84a, tympanum: ANT.plum, base: ANT.teal },
  { wall: 0xc8553c, tympanum: ANT.teal, base: ANT.gold },
  { wall: 0x7a9fd0, tympanum: ANT.gold, base: ANT.red },
];

/** Temple peint : podium à emmarchement, colonnade sur trois côtés, frise à triglyphes, fronton au soleil d'or. Façade en z = 0, profondeur `d` vers −z. */
export function temple(kit: Kit, cols: ColumnInstance[], m: THREE.Matrix4, w: number, d: number, h: number, look: TempleLook, podium = 2, n = 6): void {
  const roof = look.roof ?? ROME.terracotta;
  kit.block(m, 0, 0, -d / 2, w, podium, d, ANT.marble);
  const steps = Math.max(2, Math.round(podium / 0.55));
  for (let i = 0; i < steps; i++) kit.block(m, 0, 0, (steps - i) * 0.35, w * 0.72, (podium * (i + 1)) / (steps + 1), 0.7 * (steps - i), i % 2 ? ANT.shade : ANT.cream);
  const colH = h * 0.66;
  const r = Math.min(0.95, colH * 0.075);
  const inset = r * 1.7;
  const span = w - inset * 2;
  for (let i = 0; i < n; i++) shaft(kit, cols, m, -span / 2 + (span * i) / (n - 1), podium, -inset, r, colH, ANT.cream, look.base);
  const side = Math.max(2, Math.round((d - inset * 2) / (span / (n - 1)) / 1.25));
  for (let k = 1; k <= side; k++) for (const s of [-1, 1]) shaft(kit, cols, m, (s * span) / 2, podium, -inset - ((d - inset * 2) * k) / side, r, colH, ANT.cream, look.base);
  const cw = span - r * 5;
  const front = -inset - Math.min(4, d * 0.2);
  kit.block(m, 0, podium, (front - d + r * 3) / 2, cw, colH, d + front - r * 3, look.wall);
  kit.block(m, 0, podium, (front - d + r * 3) / 2, cw + 0.1, colH * 0.22, d + front - r * 3 + 0.1, look.base);
  kit.block(m, 0, podium, front + 0.05, cw * 0.3, colH * 0.72, 0.2, ANT.gold);
  kit.block(m, 0, podium, front + 0.12, cw * 0.24, colH * 0.67, 0.2, ANT.dark);
  // architrave, frise bleue ou rouge à plaques claires, corniche
  const y = podium + colH;
  kit.block(m, 0, y, -d / 2, w, h * 0.05, d, ANT.cream);
  kit.block(m, 0, y + h * 0.05, -d / 2, w - 0.2, h * 0.07, d - 0.2, look.tympanum);
  const plates = n * 2 - 1;
  for (let i = 0; i < plates; i++) kit.block(m, -span / 2 + (span * i) / (plates - 1), y + h * 0.05, 0, w * 0.035, h * 0.07, 0.24, ANT.gold);
  kit.block(m, 0, y + h * 0.12, -d / 2, w + 0.7, h * 0.03, d + 0.7, ANT.cream);
  const top = y + h * 0.15;
  const rh = h * 0.2;
  const g = at(m, 0, top, -d / 2);
  kit.gable(g, w + 1.1, rh, d + 0.8, roof);
  kit.gable(at(m, 0, top, -0.05), w + 0.5, rh * 0.98, 1.1, ANT.cream);
  kit.gable(at(m, 0, top + rh * 0.1, 0.06), w * 0.8, rh * 0.72, 1.1, look.tympanum);
  kit.put(m, GEO.cyl16, 0, top + rh * 0.38, 0.6, rh * 0.22, 0.16, rh * 0.22, ANT.gold, 0, Math.PI / 2);
  for (const s of [-1, 1]) kit.put(m, GEO.cone4, (s * w) / 2, top + rh * 0.22, 0.2, 0.45, rh * 0.45, 0.45, ANT.gold);
  kit.put(m, GEO.ico, 0, top + rh * 1.22, 0.2, rh * 0.2, rh * 0.26, rh * 0.2, ANT.gold);
}

/** Portique : colonnade ouverte vers +z, mur de fond peint, toit de tuiles. Longueur `w`, profondeur `d`. */
export function stoa(kit: Kit, cols: ColumnInstance[], m: THREE.Matrix4, w: number, d: number, h: number, look: TempleLook): void {
  kit.block(m, 0, 0, -d / 2, w, 0.5, d + 0.6, ANT.marble);
  kit.block(m, 0, 0.5, -d + 0.4, w, h - 0.5, 0.8, look.wall);
  kit.block(m, 0, 0.5, -d + 0.86, w, (h - 0.5) * 0.3, 0.1, look.base);
  const n = Math.max(3, Math.round(w / 4.2));
  for (let i = 0; i <= n; i++) shaft(kit, cols, m, -w / 2 + 0.7 + ((w - 1.4) * i) / n, 0.5, -0.5, 0.42, h - 0.5, ANT.cream, look.base);
  kit.block(m, 0, h, -d / 2, w + 0.3, 0.5, d + 0.3, ANT.cream);
  kit.block(m, 0, h + 0.5, -d / 2, w + 0.1, 0.55, d + 0.1, look.tympanum);
  kit.gable(new THREE.Matrix4().multiplyMatrices(at(m, 0, h + 1.05, -d / 2), new THREE.Matrix4().makeRotationY(Math.PI / 2)), d + 1, d * 0.24, w + 0.8, ROME.terracotta);
}

/** Arc de triomphe neuf (axe x), char d'or tiré par des ânes au sommet. */
export function triumph(kit: Kit, m: THREE.Matrix4, w: number, d: number): void {
  kit.block(m, 0, 0, 0, w, 16, d, ANT.marble);
  kit.block(m, 0, 16, 0, w + 0.9, 0.7, d + 0.9, ANT.gold);
  kit.block(m, 0, 16.7, 0, w, 4.4, d, 0xe07a4a);
  kit.block(m, 0, 21.1, 0, w + 0.8, 0.6, d + 0.8, ANT.cream);
  for (const side of [-1, 1]) {
    const f = at(m, 0, 0, 0, side > 0 ? 0 : Math.PI);
    const face = at(f, 0, 0, d / 2 + 0.03);
    kit.archDecal(at(face, 0, 0, 0), 0, 0, w * 0.32, 7, new THREE.Color(ANT.gold), 6);
    kit.archDecal(at(face, 0, 0, 0.03), 0, 0, w * 0.27, 7, new THREE.Color(ANT.arch), 6);
    for (const x of [-w * 0.32, w * 0.32]) {
      kit.archDecal(face, x, 0, w * 0.15, 4.2, new THREE.Color(ANT.blue), 4);
      kit.archDecal(at(face, 0, 0, 0.03), x, 0, w * 0.12, 4.2, new THREE.Color(ANT.arch), 4);
      kit.put(f, GEO.cyl16, x, 10.6, d / 2 + 0.05, 1.5, 0.12, 1.5, ANT.red, 0, Math.PI / 2);
      kit.put(f, GEO.cyl16, x, 10.6, d / 2 + 0.1, 1, 0.14, 1, ANT.gold, 0, Math.PI / 2);
    }
    for (const x of [-w * 0.43, -w * 0.2, w * 0.2, w * 0.43]) {
      kit.column(f, x, 0, d / 2 + 0.7, 0.6, 15, ANT.cream);
      kit.statue(f, x, 16.8, d / 2 + 0.5, 3.4, 0);
    }
    kit.block(f, 0, 17.3, d / 2, w * 0.3, 3.2, 0.3, ANT.cream);
  }
  for (let i = 0; i < 4; i++) kit.horse(m, -2.4 + i * 1.6, 21.7, 1.2, 1.3, ANT.gold, 0, 0.2);
  kit.block(m, 0, 21.7, -1.2, 3.6, 1.8, 1.8, ANT.gold);
  kit.statue(m, 0, 23, -1.3, 3.2, 0);
}

/** Colonne honorifique à ruban peint et statue. */
export function honorColumn(kit: Kit, m: THREE.Matrix4, h: number, tone: number): void {
  const r = h * 0.05;
  kit.block(m, 0, 0, 0, r * 4, h * 0.12, r * 4, ANT.marble);
  kit.put(m, GEO.cyl16, 0, h * 0.5, 0, r, h * 0.76, r, ANT.cream);
  for (let k = 0; k < 6; k++) kit.put(m, RIBBON, 0, h * (0.2 + k * 0.115), 0, r * 1.09, h * 0.036, r * 1.09, k % 2 ? tone : ANT.gold, 0, 0.12, 0.12);
  kit.block(m, 0, h * 0.88, 0, r * 2.8, h * 0.025, r * 2.8, ANT.gold);
  kit.statue(m, 0, h * 0.905, 0, h * 0.14, 0);
}

/** Aqueduc à deux rangs d'arches ouvertes le long de x : `bays` arches de 9 m, eau vive au sommet. */
export function aqueduct(kit: Kit, m: THREE.Matrix4, bays: number): void {
  const S = 9;
  const L = bays * S;
  const stone = new THREE.Color(0xe6cb98);
  const under = new THREE.Color(0xb98a5a);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyMatrix4(m);
  const N = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).transformDirection(m);
  /** Rang d'arches : naissance `spring`, rayon `r`, dessus `top`. */
  const tier = (y0: number, spring: number, top: number, r: number, hz: number): void => {
    for (let k = 0; k < bays; k++) {
      const cx = -L / 2 + (k + 0.5) * S;
      kit.block(m, cx - S / 2, y0, 0, S - 2 * r, spring - y0, hz * 2, 0xe6cb98);
      kit.block(m, cx - S / 2, spring - 0.5, 0, S - 2 * r + 0.4, 0.5, hz * 2 + 0.4, ANT.clay);
      const seg = 4;
      for (let j = 0; j < seg; j++) {
        const [a, b] = [(Math.PI * j) / seg, (Math.PI * (j + 1)) / seg];
        const [xa, xb] = [Math.cos(a) * r, Math.cos(b) * r];
        const [ya, yb] = [spring + Math.sin(a) * r, spring + Math.sin(b) * r];
        const [ua, ub] = [j === 0 ? S / 2 : xa, j === seg - 1 ? -S / 2 : xb];
        for (const s of [-1, 1]) kit.batch.quad(V(cx + xa, ya, s * hz), V(cx + xb, yb, s * hz), V(cx + ub, top, s * hz), V(cx + ua, top, s * hz), stone, N(0, 0, s));
        kit.batch.quad(V(cx + xa, ya, -hz), V(cx + xb, yb, -hz), V(cx + xb, yb, hz), V(cx + xa, ya, hz), under, N(-Math.cos((a + b) / 2), -Math.sin((a + b) / 2), 0));
      }
      for (const s of [-1, 1]) for (const e of [-1, 1]) kit.batch.tri(V(cx + e * r, spring, s * hz), V(cx + (e * S) / 2, spring, s * hz), V(cx + (e * S) / 2, top, s * hz), stone, N(0, 0, s));
    }
  };
  tier(0, 8, 13, 3.4, 1.5);
  kit.block(m, 0, 13, 0, L, 0.7, 3.6, ANT.cream);
  tier(13.7, 17.4, 21.6, 3.3, 1.1);
  kit.block(m, 0, 21.6, 0, L, 0.7, 3, ANT.cream);
  kit.block(m, 0, 22.3, 0, L, 0.9, 1.8, ANT.clay);
  kit.block(m, 0, 23.2, 0, L, 0.1, 1.2, 0x5cc4d6);
}

// ------------------------------------------------------------------ rue

/** Amphore à deux anses, `s` : hauteur (m). */
export function amphora(k: PropKit, m: THREE.Matrix4, x: number, y: number, z: number, s: number, tone: number = ANT.clay): void {
  k.prim('cone8', x, y + s * 0.3, z, s * 0.24, s * 0.6, s * 0.24, tone, 0, m, Math.PI);
  k.prim('cone8', x, y + s * 0.68, z, s * 0.24, s * 0.17, s * 0.24, tone, 0, m);
  k.box(x, y + s * 0.66, z, s * 0.13, s * 0.28, s * 0.13, tone, 0, m);
  k.box(x, y + s * 0.92, z, s * 0.24, s * 0.08, s * 0.24, ANT.cream, 0, m);
}

/** Étal de marché de 2,6 m : comptoir peint, auvent rayé, fruits, poissons ou amphores. */
export function stall(k: PropKit, m: THREE.Matrix4, i: number): void {
  const tone = [ANT.red, ANT.teal, ANT.gold, ANT.blue][i % 4];
  ledge(k, m, -1.3, 1.3, 0, 0.85, -0.35, 0.35, [0xe07a4a, 0x5aa79c, 0xe9b84a][i % 3]);
  ledge(k, m, -1.38, 1.38, 0.85, 0.95, -0.42, 0.42, ANT.cream, true);
  for (const x of [-1.3, 1.3]) for (const z of [-0.95, 0.3]) k.box(x, 0, z, 0.09, z < 0 ? 2.65 : 2.25, 0.09, ANT.wood, 0, m);
  const roof = new THREE.Matrix4().multiplyMatrices(m, placeY(0, 0, -0.95));
  awning(k, roof, -1.45, 1.45, tone, 2.75);
  k.box(0, 2.35, -0.98, 2.9, 0.42, 0.07, tone, 0, m); // retombée arrière : l'auvent se voit aussi de dos
  if (i % 3 === 0) for (const x of [-0.85, 0, 0.85]) amphora(k, m, x, 0.95, 0, 0.7, x > 0 ? ANT.clay : 0xb5502f);
  else for (const x of [-0.85, 0, 0.85]) {
    k.box(x, 0.95, 0, 0.72, 0.12, 0.6, ANT.wood, 0, m);
    const c = i % 3 === 1 ? [0xd8343a, 0x8a3f7a, 0xf0a52e, 0x5f9a3c] : [0x8fb0c4, 0xe8b27a, 0x9cc4cf, 0xd9d2c0];
    for (const [a, b] of [[-0.17, -0.08], [0.17, 0.08]]) k.box(x + a, 1.05, b, 0.27, 0.2, i % 3 === 1 ? 0.27 : 0.42, c[Math.round(x / 0.85) + 1 + (a > 0 ? 1 : 0)], a * 2, m);
  }
  amphora(k, m, 1.75, 0, 0.1, 1.05);
}

/** Torche sur trépied : vasque de bronze et flamme. */
export function torch(k: PropKit, m: THREE.Matrix4): void {
  k.prim('cone4', 0, 1.35, 0, 0.17, 2.7, 0.17, ANT.wood, 0, m);
  k.box(0, 1.5, 0, 0.26, 0.12, 0.26, ANT.gold, 0, m);
  k.prim('cone8', 0, 2.65, 0, 0.36, 0.5, 0.36, 0x9a6a34, 0, m, Math.PI);
  k.prim('cone4', 0, 3.25, 0, 0.26, 0.85, 0.26, 0xf08a2a, 0.4, m);
  k.prim('cone4', 0.02, 3.12, 0, 0.16, 0.6, 0.16, 0xffe07a, 0, m);
}

/** Banc de marbre à pieds de lion simplifiés. */
export function marbleBench(k: PropKit, m: THREE.Matrix4): void {
  k.box(0, 0.42, 0, 1.9, 0.13, 0.55, ANT.marble, 0, m);
  for (const s of [-1, 1]) k.box(s * 0.72, 0, 0, 0.24, 0.42, 0.46, ANT.red, 0, m);
}
