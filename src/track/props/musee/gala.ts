/**
 * « Vernissage » — ce que le jour ajoute au musée : ruban coupé et ciseaux géants à la porte, nœud de satin sur la pyramide,
 * drapés, fontaine de jus de fruits, buffets de petits fours géants, orchestre de chambre, sculpture en fromage, artiste vexé
 * devant sa toile blanche, plateaux au bord des turbos, invités derrière leurs cordons. Rien sur la piste, aucun texte écrit
 * (les phrases sont dans `talking.ts`).
 */
import * as THREE from 'three';
import type { TrackOrchestra } from '../../../core/types';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import type { BuiltTrack } from '../../TrackBuilder';
import { Crowd, ball, crowdMaterial } from './galaPeople';
import { C, MU, PropKit, Room, V, frame, type Mats, type RoomId } from './kit';
import { FLOOR_Y, GALLERY, HALL_Y, KEEP, MOAT, MOAT_Y, PLAZA, PYRAMID_H, TERRACES, type XZ } from './layout';
import { thiefFrameX, type Site } from './rooms';
import { Talkers, talkFrames } from './talking';

const CORAL = 0xf0566a;
const MINT = 0x35b3a8;
const CREAM = 0xfff4dc;
const PINK = 0xffb3c4;
const SUNNY = 0xffc93c;

/* ── Accessoires ────────────────────────────────────────── */
/** Drapé de tissu entre deux points, creusé en son milieu, visible des deux côtés. */
function drape(r: Room, a: THREE.Vector3, b: THREE.Vector3, sag: number, w: number, color: number, steps = 6): void {
  const side = new THREE.Vector3().subVectors(b, a).setY(0).normalize();
  const u = V(side.z, 0, -side.x).multiplyScalar(w / 2);
  const at = (k: number): THREE.Vector3 => {
    const p = a.clone().lerp(b, k / steps);
    p.y -= sag * 4 * (k / steps) * (1 - k / steps);
    return p;
  };
  const c = C(color);
  const dark = c.clone().multiplyScalar(0.84);
  for (let k = 0; k < steps; k++) {
    const [p, q] = [at(k), at(k + 1)];
    const quad = [p.clone().sub(u), q.clone().sub(u), q.clone().add(u), p.clone().add(u)] as const;
    const [x, y] = k % 2 ? [c, dark] : [dark, c];
    for (const s of [-1, 1]) r.shell.quad(quad[0], quad[1], quad[2], quad[3], p.clone().add(V(0, s * 9, 0)), x, y, y, x);
  }
}

/** Petits fours géants, base en y : macaron, chou, tartelette, cube glacé. */
function petitFour(k: PropKit, m: THREE.Matrix4, i: number, x: number, y: number, z: number, s: number): void {
  const tone = [0xff8fb0, 0x8fd6a8, 0xb48ae0, 0xffd45c, 0xa8704a][i % 5];
  if (i % 4 === 0) {
    k.cyl(x, y, z, 0.5 * s, 0.24 * s, tone, m, 6);
    k.cyl(x, y + 0.24 * s, z, 0.44 * s, 0.12 * s, 0xfffaf0, m, 6);
    k.cyl(x, y + 0.36 * s, z, 0.5 * s, 0.24 * s, tone, m, 6);
  } else if (i % 4 === 1) {
    ball(k, m, x, y + 0.32 * s, z, 0.46 * s, 0.36 * s, 0.46 * s, 0xe0a050);
    ball(k, m, x, y + 0.72 * s, z, 0.28 * s, 0.22 * s, 0.28 * s, 0xfff4e0);
  } else if (i % 4 === 2) {
    k.cyl(x, y, z, 0.5 * s, 0.26 * s, 0xd9964a, m, 6);
    for (let j = 0; j < 3; j++) ball(k, m, x + 0.24 * s * Math.cos(j * 2.1), y + 0.32 * s, z + 0.24 * s * Math.sin(j * 2.1), 0.2 * s, 0.18 * s, 0.2 * s, 0xd8283c);
  } else {
    k.box(x, y, z, 0.8 * s, 0.5 * s, 0.8 * s, tone, 0.3, m);
    ball(k, m, x, y + 0.6 * s, z, 0.16 * s, 0.16 * s, 0.16 * s, 0xd8283c);
  }
}
/** Buffet : longue nappe blanche, petits fours géants et pyramide de choux au milieu. Longueur selon x local. */
function buffet(r: Room, x: number, y: number, z: number, ry: number, len: number): void {
  const m = frame(x, y, z, ry);
  const k = r.solid;
  k.box(0, 0, 0, len, 1.5, 2.6, 0xffffff, 0, m);
  k.box(0, 1.5, 0, len + 0.5, 0.14, 3, CREAM, 0, m);
  for (let i = 0; i < Math.round(len / 2.4); i++) k.prim('cyl8', -len / 2 + 1.2 + i * 2.4, 1.24, 1.34, 1.1, 0.1, 0.5, CORAL, 0, m, Math.PI / 2);
  let j = 0;
  for (let u = -len / 2 + 1; u <= len / 2 - 0.9; u += 1.75) {
    if (Math.abs(u) < 1.9) continue;
    petitFour(k, m, j++, u, 1.64, 0.2, 1.7);
  }
  // pièce montée : trois rangs de choux et un kart en sucre rose
  k.cyl(0, 1.64, 0, 1.5, 0.2, MU.gold, m);
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 6 - row * 2; i++) {
      const a = (i / (6 - row * 2)) * Math.PI * 2 + row;
      ball(k, m, (0.98 - row * 0.32) * Math.cos(a), 2.2 + row * 0.75, (0.98 - row * 0.32) * Math.sin(a), 0.5, 0.45, 0.5, row % 2 ? 0xf0b765 : 0xe0a050);
    }
  k.box(0, 4.05, 0, 1.3, 0.3, 0.7, 0xff6f91, 0, m);
  k.box(-0.15, 4.35, 0, 0.5, 0.35, 0.5, 0xffffff, 0, m);
  for (const s of [-1, 1]) k.prim('cyl8', s * 0.42, 4.05, 0, 0.26, 0.9, 0.26, 0x6a3a24, 0, m, Math.PI / 2);
}

/** Fontaine de jus de fruits à trois vasques, tranches d'orange et pailles. */
function fountain(r: Room, x: number, y: number, z: number): void {
  const k = r.solid;
  const juice = 0xff9b2e;
  k.cyl(x, y, z, 6, 1.3, MU.white);
  k.cyl(x, y + 1.3, z, 6.2, 0.2, MU.gold);
  k.cyl(x, y, z, 0.7, 11, MU.gold);
  r.glow.prim('cyl8', x, y + 1.42, z, 5.5, 0.2, 5.5, juice);
  for (const [h, rad] of [[4.6, 3.9], [7.8, 2.6], [10.6, 1.4]] as const) {
    k.prim('cone8', x, y + h - 0.6, z, rad, 1.2, rad, MU.goldPale, 0, undefined, Math.PI);
    r.glow.prim('cyl8', x, y + h + 0.02, z, rad * 0.95, 0.14, rad * 0.95, juice);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + h;
      const drop = h > 9 ? 2.8 : 3.2;
      r.glow.prim('box', x + rad * Math.cos(a), y + h - drop / 2, z + rad * Math.sin(a), 0.16, drop, 0.8, i % 2 ? 0xffb347 : juice, -a);
    }
  }
  r.glow.prim('cone8', x, y + 12, z, 0.7, 2.6, 0.7, 0xffb347);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.571 + 0.4;
    const m = frame(x + 5.6 * Math.cos(a), y + 2.6, z + 5.6 * Math.sin(a), Math.PI / 2 - a);
    k.prim('cyl8', 0, 0, 0, 1.5, 0.3, 1.5, 0xff8a1f, 0, m, Math.PI / 2);
    k.prim('cyl8', 0, 0, 0.05, 1.25, 0.3, 1.25, 0xffd27a, 0, m, Math.PI / 2);
  }
  for (const s of [-1, 1]) k.beam(V(x + s * 1.6, y + 9, z), V(x + s * 3.2, y + 14.4, z), 0.34, s > 0 ? CORAL : MINT, true);
}

/** Cordon de velours le long de la piste, à `d` m de l'axe. */
function cordon(r: Room, site: Site, i0: number, i1: number, side: 1 | -1, d: number, y: number): void {
  const sp = site.spline;
  const step = Math.round(7.2 / sp.ds);
  let last: THREE.Vector3 | null = null;
  for (let i = i0; i <= i1; i += step) {
    const p = V(sp.px[i] - sp.tz[i] * d * side, y, sp.pz[i] + sp.tx[i] * d * side);
    r.solid.box(p.x, y, p.z, 0.22, 1.5, 0.22, MU.gold);
    if (last) {
      const mid = last.clone().lerp(p, 0.5).setY(y + 1.02);
      r.solid.beam(last.clone().setY(y + 1.36), mid, 0.16, 0xc22744);
      r.solid.beam(mid, p.clone().setY(y + 1.36), 0.16, 0xc22744);
    }
    last = p;
  }
}

/* ── Orchestre de chambre ───────────────────────────────── */
export const BAND: XZ = [162, -80];
function band(): PropKit {
  const k = new PropKit();
  const [bx, bz] = BAND;
  const y = FLOOR_Y;
  k.cyl(bx, y, bz, 8.6, 0.7, 0xffffff);
  k.cyl(bx, y + 0.7, bz, 8.2, 0.12, 0x9b3fae);
  const wood = 0xb5622a;
  const seat = (x: number, z: number, hue: number, play: (m: THREE.Matrix4) => void): void => {
    const m = frame(bx + x, y + 0.82, bz + z, Math.atan2(-x * 0.5, -10 - z), 1.45);
    k.box(0, 0, -0.1, 0.6, 0.5, 0.5, MU.gold, 0, m);
    k.box(0, 0.5, 0.1, 0.5, 0.22, 0.8, 0x23253a, 0, m);
    k.box(0, 0, 0.42, 0.44, 0.55, 0.16, 0x23253a, 0, m);
    k.cyl(0, 0.6, -0.1, 0.3, 0.72, 0x23253a, m, 6);
    k.box(0, 0.75, 0.14, 0.24, 0.5, 0.1, 0xffffff, 0, m);
    k.box(0, 1.2, 0.2, 0.32, 0.12, 0.08, hue, 0, m);
    ball(k, m, 0, 1.52, -0.06, 0.22, 0.26, 0.22, 0xf0c49a);
    ball(k, m, 0, 1.62, -0.16, 0.34, 0.26, 0.28, 0xf4f1ea); // perruque poudrée
    play(m);
  };
  const violin = (m: THREE.Matrix4): void => {
    k.prim('box', -0.36, 1.32, 0.34, 0.3, 0.1, 0.62, wood, 0.5, m, 0.1);
    k.prim('box', -0.6, 1.32, 0.78, 0.07, 0.07, 0.5, 0x3a2016, 0.5, m, 0.1);
    k.prim('box', 0.1, 1.42, 0.56, 1.1, 0.04, 0.04, 0xf3e4c4, 0.5, m);
  };
  const cello = (s: number) => (m: THREE.Matrix4): void => {
    k.prim('box', 0, 0.7 * s, 0.62, 0.62 * s, 1.1 * s, 0.26, wood, 0, m, -0.18);
    k.prim('box', 0, 1.6 * s, 0.44, 0.1, 0.9 * s, 0.08, 0x3a2016, 0, m, -0.18);
    k.prim('box', 0.15, 0.85 * s, 0.84, 1.2, 0.05, 0.05, 0xf3e4c4, 0, m, 0, 0.15);
  };
  seat(-5.6, -2.6, CORAL, violin);
  seat(-3.4, 0.6, SUNNY, violin);
  seat(3.4, 0.6, MINT, cello(1));
  seat(5.8, -2.4, 0x8a4fc0, cello(1.3));
  // clavecin rose et sa claveciniste
  const h = frame(bx, y + 0.82, bz + 3.4, Math.PI, 1.5);
  k.box(0, 0.9, 0, 2.4, 0.4, 1.2, PINK, 0, h);
  k.box(-0.4, 0.9, -1.1, 1.6, 0.4, 1.4, PINK, 0, h);
  k.prim('box', -0.3, 1.9, -1, 2, 1.7, 0.08, 0xffe3ea, 0, h, 0.5);
  for (const [x, z] of [[-1, 0.4], [1, 0.4], [-0.6, -1.5]] as const) k.box(x, 0, z, 0.14, 0.9, 0.14, MU.gold, 0, h);
  // chef d'orchestre, bras au ciel, mèche au vent
  const m = frame(bx, y + 0.82, bz - 4.6, 0, 1.6);
  k.box(0, 0, 0, 1.1, 0.3, 1.1, 0xc22744, 0, m);
  k.box(0, 0.3, 0, 0.42, 0.8, 0.28, 0x23253a, 0, m);
  k.cyl(0, 1.05, 0, 0.3, 0.72, 0x23253a, m, 6);
  k.box(0, 0.55, -0.26, 0.42, 0.8, 0.08, 0x23253a, 0, m);
  ball(k, m, 0, 2, 0, 0.21, 0.25, 0.21, 0xf0c49a);
  for (let i = 0; i < 4; i++) k.prim('cone4', -0.24 + i * 0.16, 2.3, -0.06, 0.12, 0.6, 0.12, 0xf4f1ea, 0, m, -0.3, 0.45 - i * 0.3);
  for (const s of [-1, 1]) k.prim('box', s * 0.52, 1.95, 0.1, 0.13, 0.85, 0.13, 0x23253a, 0, m, 0, s * -0.7);
  k.prim('box', 1, 2.6, 0.1, 0.04, 0.8, 0.04, 0xffffff, 0, m, 0, -0.4);
  return k;
}

/* ── Salle par salle ────────────────────────────────────── */
function plaza(r: Room): void {
  const k = r.solid;
  // ciseaux d'or géants et ruban tout juste coupé
  const g = frame(0, 12.4, 23.2, 0);
  for (const s of [-1, 1]) {
    k.prim('box', s * 1.7, 2.6, s * 0.12, 0.85, 7.2, 0.3, 0xe9eef5, 0, g, 0, s * -0.5);
    k.prim('box', s * -1.55, -1.7, s * 0.12, 0.7, 2.9, 0.34, MU.gold, 0, g, 0, s * -0.62);
    k.prim('torus', s * -2.9, -3.1, s * 0.12, 1.35, 1.35, 2.2, MU.gold, 0, g);
  }
  k.prim('cyl8', 0, 0, 0.1, 0.5, 0.7, 0.5, MU.goldDark, 0, g, Math.PI / 2);
  for (const s of [-1, 1]) {
    // les deux bouts du ruban, noués aux montants
    k.box(s * 11.6, 1, 22.6, 1.7, 7.6, 0.16, 0xe2394c);
    k.prim('box', s * 12.6, 1.4, 22.9, 1.5, 3.6, 0.16, 0xc22744, 0, undefined, 0, s * 0.35);
    for (const t of [-1, 1]) k.prim('cone4', s * 11.8 + t * 1.35, 8.4, 22.8, 1.05, 2.4, 0.5, 0xe2394c, 0, undefined, 0, t * 1.571);
    k.box(s * 11.8, 7.8, 22.8, 1, 1.2, 0.9, 0xff7a88);
  }
  // nœud de satin au sommet de la pyramide, drapés jusqu'aux toits
  const top = V(0, PYRAMID_H, -15);
  for (const s of [-1, 1]) {
    k.prim('cone4', s * 4.2, top.y + 1.8, top.z, 3.4, 7.6, 1.9, 0xe2394c, Math.PI / 4, undefined, 0, s * 1.571);
    k.prim('box', s * 2, top.y - 3, top.z + 1.2, 1.8, 7, 0.4, 0xc22744, 0, undefined, 0, s * 0.42);
  }
  ball(k, new THREE.Matrix4(), 0, top.y + 1.8, top.z, 1.9, 2.1, 1.9, 0xff7a88);
  const ends: readonly THREE.Vector3[] = [V(PLAZA.x0, 21, -40), V(PLAZA.x0, 21, 30), V(PLAZA.x0, 21, 88), V(PLAZA.x1, 21, 88), V(PLAZA.x1, 21, 30), V(PLAZA.x1, 21, -40)];
  ends.forEach((e, i) => drape(r, top.clone().setY(top.y - 0.4), e, 7, 3.2, [CORAL, CREAM, MINT, CREAM, CORAL, SUNNY][i], 8));
  buffet(r, -25, 0, 58, Math.PI / 2, 15);
  buffet(r, 26, 0, 68, -Math.PI / 2, 13);
}
function hall(r: Room): void {
  fountain(r, 28, HALL_Y, -76);
  buffet(r, -30, HALL_Y, -92, Math.PI / 2, 14);
  for (const [x0, x1, z, c] of [[-42, 1, -76, CORAL], [1, 44, -76, CREAM], [-42, 1, -98, CREAM], [1, 44, -98, MINT]] as const) drape(r, V(x0, 7.4, z), V(x1, 7.4, z), 2.4, 4, c);
}
function stairs(r: Room): void {
  [56, 80, 104, 128, 152, 176].forEach((x, i) => {
    drape(r, V(x, 20.5, -125.4), V(x, 24.5, -99), 1.6, 5, i % 2 ? CREAM : CORAL, 4);
    drape(r, V(x, 24.5, -99), V(x, 20.5, -72.6), 1.6, 5, i % 2 ? CREAM : CORAL, 4);
  });
  for (const x of [112, 134, 156]) r.sun(x, FLOOR_Y + 0.12, -104, 7, 18, 6);
}
function salon(r: Room): void {
  buffet(r, 157, FLOOR_Y, 98, Math.PI / 2 - 0.12, 17);
  // le chef-d'œuvre signature : cordon doré en arc et cartel sans texte
  for (let i = 0; i < 6; i++) {
    const p = (j: number): THREE.Vector3 => V(191 + 7 * Math.cos(Math.PI * (1.1 + j * 0.16)), FLOOR_Y, 172 + 7 * Math.sin(Math.PI * (1.1 + j * 0.16)));
    const a = p(i);
    r.solid.box(a.x, a.y, a.z, 0.24, 1.6, 0.24, MU.gold);
    if (i < 5) r.solid.beam(a.setY(FLOOR_Y + 1.4), p(i + 1).setY(FLOOR_Y + 1.4), 0.18, 0xc22744);
  }
  const m = frame(184, FLOOR_Y, 164.4, Math.PI + 0.25);
  r.solid.box(0, 0, 0, 0.3, 2.6, 0.3, MU.gold, 0, m);
  r.solid.prim('box', 0, 3.1, 0, 2.4, 1.5, 0.14, 0xfffdf4, 0, m, -0.2);
  for (let i = 0; i < 3; i++) r.solid.prim('box', i === 2 ? -0.4 : 0, 3.45 - i * 0.34, 0.12, i === 2 ? 1 : 1.8, 0.12, 0.06, i ? 0x9a94a8 : MU.goldDark, 0, m, -0.2);
  for (const [z, c] of [[92, CREAM], [117, 0xffc2cc], [142, CREAM]] as const) drape(r, V(141, 16.2, z), V(211, 16.2, z), 1.8, 5, c, 8);
  for (const z of [84, 110, 136, 160]) r.sun(176, FLOOR_Y + 0.12, z, 26, 9, 5);
}
function gallery(r: Room): void {
  const L = (GALLERY.x1 - GALLERY.x0) / 20;
  for (let i = 1; i < 20; i += 2) {
    const x = GALLERY.x0 + (i + 0.5) * L;
    if (Math.abs(x - 73) < 6 || Math.abs(x + 44) < 6) continue;
    const c = [CORAL, CREAM, MINT, CREAM, SUNNY][((i - 1) / 2) % 5];
    drape(r, V(x, 15, 151), V(x, 19.6, 165), 1.5, 4, c, 4);
    drape(r, V(x, 19.6, 165), V(x, 15, 179), 1.5, 4, c, 4);
  }
  for (let i = 0; i < 20; i += 2) r.sun(GALLERY.x0 + (i + 0.5) * L, FLOOR_Y + 0.12, 165, 6, 13, 5);
  // l'artiste vexé : bras croisés, béret, dos à sa toile blanche
  const k = r.solid;
  const m = frame(thiefFrameX() + 5.2, FLOOR_Y, 152.6, 0.75, 2.1);
  for (const s of [-1, 1]) k.box(s * 0.14, 0, 0, 0.2, 0.8, 0.26, 0x3a5fae, 0, m);
  k.cone(0, 0.55, 0, 0.52, 1.5, 0xfff1d0, m);
  k.cyl(0, 1.05, 0, 0.3, 0.5, 0xfff1d0, m, 6);
  for (const [x, y, c] of [[-0.2, 0.75, CORAL], [0.18, 0.95, MINT], [0.05, 0.7, SUNNY]] as const) k.box(x, y, 0.36, 0.14, 0.14, 0.1, c, 0.4, m);
  k.prim('box', 0, 1.3, 0.36, 0.86, 0.15, 0.16, 0xfff1d0, 0, m, 0, 0.12);
  k.prim('box', 0, 1.24, 0.42, 0.8, 0.15, 0.14, 0xf0c49a, 0, m, 0, -0.14);
  k.box(0, 1.48, 0.12, 0.6, 0.12, 0.3, 0xe2394c, 0, m);
  ball(k, m, 0, 1.82, 0, 0.27, 0.3, 0.26, 0xf2b89a);
  k.prim('cyl8', 0.08, 2.1, -0.04, 0.44, 0.12, 0.42, 0xc22744, 0, m, 0, -0.16);
  k.box(0.1, 2.16, -0.04, 0.06, 0.14, 0.06, 0xc22744, 0, m);
  for (const s of [-1, 1]) {
    k.box(s * 0.1, 1.82, 0.25, 0.07, 0.07, 0.05, MU.black, 0, m);
    k.prim('box', s * 0.11, 1.94, 0.26, 0.18, 0.05, 0.05, MU.black, 0, m, 0, s * 0.55);
    k.prim('box', s * 0.1, 1.68, 0.27, 0.2, 0.05, 0.06, MU.black, 0, m, 0, s * -0.5);
  }
  k.prim('box', 0.34, 1.86, 0.05, 0.05, 0.05, 0.8, 0xb5622a, 0, m, -0.2); // pinceau derrière l'oreille
}
function blue(r: Room): void {
  // deux œuvres modernes absurdes : chaussette monumentale, pile de pneus au canard
  const k = r.solid;
  k.box(-158, FLOOR_Y, 142, 7, 1.6, 7, 0xffffff);
  const m = frame(-158, FLOOR_Y + 1.6, 142, -0.9, 1.5);
  k.box(-0.6, 0, 0, 3.6, 1.5, 1.5, CORAL, 0, m);
  k.prim('cyl8', -2.3, 0.75, 0, 0.8, 1.5, 0.8, 0xffffff, 0, m, Math.PI / 2);
  k.box(0.7, 1.4, 0, 1.6, 4.2, 1.5, CORAL, 0, m);
  for (let i = 0; i < 3; i++) k.box(0.7, 2.2 + i * 1.2, 0, 1.66, 0.5, 1.56, i % 2 ? MINT : 0xffffff, 0, m);
  k.box(0.7, 5.5, 0, 1.9, 0.6, 1.8, 0xffffff, 0, m);
  k.box(-207, FLOOR_Y, 128, 5, 1.4, 5, 0xffffff);
  for (let i = 0; i < 4; i++) {
    k.cyl(-207 + 0.5 * Math.sin(i * 2.2), FLOOR_Y + 1.4 + i * 0.95, 128 + 0.5 * Math.cos(i * 2.2), 1.7, 0.9, 0x34364a);
    k.cyl(-207 + 0.5 * Math.sin(i * 2.2), FLOOR_Y + 1.7 + i * 0.95, 128 + 0.5 * Math.cos(i * 2.2), 1.75, 0.25, [CORAL, SUNNY, MINT, PINK][i]);
  }
  const d = frame(-207, FLOOR_Y + 5.2, 128, 1.9, 1.3);
  ball(k, d, 0, 0.6, 0, 0.85, 0.65, 1.15, 0xffd23e);
  ball(k, d, 0, 1.6, 0.6, 0.55, 0.55, 0.55, 0xffd23e);
  k.prim('cone4', 0, 1.5, 1.3, 0.3, 0.6, 0.16, 0xf08a2e, 0, d, Math.PI / 2);
  for (const [z, c] of [[60, CREAM], [108, PINK], [156, CREAM]] as const) drape(r, V(-213, 29, z), V(-149, 29, z), 4, 7, c, 8);
}
export const CHEESE: XZ = [-137.6, 62];
function court(r: Room): void {
  const k = r.solid;
  const [x, z] = CHEESE;
  const y = TERRACES[2];
  // le fromage : une part géante, trous compris, et une souris en nœud papillon qui l'admire
  k.box(x, y, z, 8, 1.8, 11, 0xffffff);
  k.box(x, y + 1.8, z, 8.4, 0.3, 11.4, MU.gold);
  const c = C(0xffcf3a);
  const rind = C(0xf0a22e);
  const P = (a: number, h: number, b: number): THREE.Vector3 => V(x + a, y + 2.1 + h, z + b);
  const [h0, h1] = [5.6, 5.6];
  const tri = [[-2.8, -4.8], [3, -4.6], [2.2, 4.8]] as const;
  const mid = P(0.6, 2, -1.4);
  for (let i = 0; i < 3; i++) {
    const [a, b] = [tri[i], tri[(i + 1) % 3]];
    const out = P((a[0] + b[0]) / 2, 2, (a[1] + b[1]) / 2).sub(mid).multiplyScalar(6).add(mid);
    r.shell.quad(P(a[0], 0, a[1]), P(b[0], 0, b[1]), P(b[0], h1, b[1]), P(a[0], h0, a[1]), out, i ? c : rind);
  }
  r.shell.quad(P(tri[0][0], h0, tri[0][1]), P(tri[1][0], h0, tri[1][1]), P(tri[2][0], h0, tri[2][1]), P(tri[2][0], h0, tri[2][1]), P(0, 30, 0), C(0xffdf70));
  const hole = (from: (typeof tri)[number], to: (typeof tri)[number], u: number, h: number, rad: number): void => {
    const [px, pz] = [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u];
    const n = V(to[1] - from[1], 0, from[0] - to[0]).normalize();
    if (n.x * (px - 0.6) + n.z * (pz + 1.4) < 0) n.negate();
    const m = frame(x + px + n.x * 0.04, y + 2.1 + h, z + pz + n.z * 0.04, Math.atan2(n.x, n.z));
    k.prim('circle', 0, 0, 0, rad, rad, 1, 0xd98a1c, 0, m);
    k.prim('circle', 0.1 * rad, -0.14 * rad, 0.03, rad * 0.78, rad * 0.78, 1, 0xb86e12, 0, m);
  };
  for (const [u, h, rad] of [[0.2, 1.5, 0.95], [0.42, 3.9, 1.15], [0.62, 1.8, 0.8], [0.8, 3.8, 0.65]] as const) hole(tri[1], tri[2], u, h, rad);
  for (const [u, h, rad] of [[0.22, 3.9, 0.8], [0.45, 1.6, 1.1], [0.7, 3.7, 0.95]] as const) hole(tri[2], tri[0], u, h, rad);
  const m = frame(x + 1.2, y + 7.7, z - 2.6, 0.7, 1.5);
  ball(k, m, 0, 0.7, 0, 0.55, 0.75, 0.5, 0x9a94a8);
  ball(k, m, 0, 1.65, 0.12, 0.42, 0.4, 0.45, 0xb0aabd);
  for (const s of [-1, 1]) {
    k.prim('cyl8', s * 0.42, 2.05, 0, 0.34, 0.1, 0.34, PINK, 0, m, Math.PI / 2);
    k.box(s * 0.16, 1.7, 0.55, 0.1, 0.12, 0.05, MU.black, 0, m);
    k.prim('cone4', s * 0.2, 1.2, 0.48, 0.18, 0.36, 0.12, 0xe2394c, 0, m, 0, s * 1.571);
  }
  buffet(r, -103.4, y, 61, -Math.PI / 2, 12);
  for (let i = 0; i < 6; i++) {
    const zz = -34 + i * 23;
    drape(r, V(-145, 18.4, zz), V(-120, 26, zz), 2, 4.4, i % 2 ? CREAM : [CORAL, MINT, SUNNY][i >> 1], 4);
    drape(r, V(-120, 26, zz), V(-95, 18.4, zz), 2, 4.4, i % 2 ? CREAM : [CORAL, MINT, SUNNY][i >> 1], 4);
  }
}
function keep(r: Room): void {
  const [x, z] = KEEP.c;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    // jusqu'au mur du fossé, dans cette direction
    const reach = Math.min(((c > 0 ? MOAT.x1 : MOAT.x0) - x) / c, ((s > 0 ? MOAT.z1 : MOAT.z0) - z) / s) - 0.4;
    drape(r, V(x + 13 * c, 6.6, z + 13 * s), V(x + reach * c, 10.6, z + reach * s), 1.2, 3.4, [CORAL, CREAM, MINT, CREAM, SUNNY, CREAM, CORAL, MINT][i], 5);
  }
}
const DRESS: Readonly<Partial<Record<RoomId, (r: Room) => void>>> = { esplanade: plaza, hall, escalier: stairs, salon, galerie: gallery, bleue: blue, donjon: keep, cour: court };

/** Où se tiennent les invités : tronçon de piste (deux points), côtés, sol, écart entre deux, distance à l'axe. */
interface Row {
  readonly room: RoomId;
  readonly from: XZ;
  readonly to: XZ;
  readonly sides: readonly (1 | -1)[];
  readonly y: number;
  readonly gap: number;
  readonly d: number;
}
const ROWS: readonly Row[] = [
  { room: 'esplanade', from: [0, 74], to: [0, 27], sides: [1, -1], y: 0, gap: 5, d: 13.4 },
  { room: 'hall', from: [0, -56], to: [2, -86], sides: [-1], y: HALL_Y, gap: 5, d: 13.6 },
  { room: 'hall', from: [14, -100], to: [38, -105], sides: [-1], y: HALL_Y, gap: 4.4, d: 13.2 },
  { room: 'escalier', from: [112, -105], to: [150, -105], sides: [1, -1], y: FLOOR_Y, gap: 6.4, d: 13.4 },
  { room: 'salon', from: [188, 72], to: [180, 112], sides: [-1], y: FLOOR_Y, gap: 6, d: 13.4 },
  { room: 'salon', from: [184, 88], to: [180, 124], sides: [1], y: FLOOR_Y, gap: 6, d: 13.4 },
  { room: 'galerie', from: [132, 165], to: [-104, 165], sides: [1, -1], y: FLOOR_Y, gap: 17, d: 12.6 },
  { room: 'bleue', from: [-178, 118], to: [-184, 40], sides: [-1], y: FLOOR_Y, gap: 9, d: 13 },
  { room: 'donjon', from: [-178, -84], to: [-126, -90], sides: [-1], y: MOAT_Y, gap: 9, d: 13 },
  { room: 'cour', from: [-120, -30], to: [-120, -10], sides: [1, -1], y: TERRACES[0], gap: 6.6, d: 13 },
  { room: 'cour', from: [-120, 6], to: [-120, 30], sides: [1, -1], y: TERRACES[1], gap: 6.6, d: 13 },
  { room: 'cour', from: [-120, 40], to: [-120, 86], sides: [1, -1], y: TERRACES[2], gap: 7, d: 13 },
];

export class Gala {
  private readonly crowds = new Map<RoomId, Crowd>();
  private readonly fabric = crowdMaterial();
  private readonly talkers = new Talkers();
  private readonly musicians: THREE.Mesh;

  constructor(private readonly site: Site, mats: Mats) {
    this.musicians = new THREE.Mesh(band().batch.build(), mats.toon);
    this.musicians.name = 'musee:orchestre';
  }
  /** Invités (position au sol), pour les tests. */
  get guests(): { x: number; z: number }[] {
    return [...this.crowds.values()].flatMap((c) => c.spots);
  }

  /** Décor de gala de la salle `r`, à appeler avant qu'elle ne soit bâtie. */
  into(r: Room, free: (x: number, z: number) => boolean): void {
    DRESS[r.id]?.(r);
    talkFrames(r);
    const sp = this.site.spline;
    const crowd = new Crowd(r.id, 7 + r.id.length * 13);
    for (const w of ROWS) {
      if (w.room !== r.id) continue;
      const i0 = this.site.at(w.from[0], w.from[1]);
      const at1 = this.site.at(w.to[0], w.to[1]);
      const i1 = at1 < i0 ? at1 + sp.n : at1;
      for (const side of w.sides) {
        if (r.id !== 'galerie') cordonIn(r, this.site, i0, i1, side, w.d - 1.5, w.y);
        const step = Math.round(w.gap / sp.ds);
        for (let i = i0 + (side > 0 ? 0 : step >> 1); i <= i1; i += step) {
          const j = i % sp.n;
          const x = sp.px[j] - sp.tz[j] * w.d * side;
          const z = sp.pz[j] + sp.tx[j] * w.d * side;
          if (!free(x, z)) continue;
          // vers la piste, un peu tournés vers les karts qui arrivent
          crowd.add(x, w.y, z, Math.atan2(sp.tz[j] * side - sp.tx[j] * 0.7, -sp.tx[j] * side - sp.tz[j] * 0.7));
        }
      }
    }
    if (r.id === 'salon') for (const [x, z] of [[183, 170], [198.6, 164.4], [201, 172]] as const) crowd.add(x, FLOOR_Y, z, Math.atan2(191 - x, 172 - z), 'extase', 1.5);
    if (r.id === 'galerie') for (const x of [-8.5, -4.8]) crowd.add(thiefFrameX() + x, FLOOR_Y, 153, 2.2, 'bravo');
    if (r.id === 'cour') for (const [x, z] of [[-131.6, 66.5], [-131.4, 57]] as const) crowd.add(x, TERRACES[2], z, -Math.PI / 2, 'extase');
    if (crowd.spots.length) this.crowds.set(r.id, crowd);
  }
  /** Maillage des invités de la salle, une fois celle-ci bâtie. */
  crowdOf(id: RoomId): THREE.Mesh | null {
    const c = this.crowds.get(id);
    return c ? c.mesh(this.fabric.material) : null;
  }

  install(track: BuiltTrack): void {
    track.decor.add(this.talkers.mesh, this.musicians);
    track.orchestra = BAND_INFO();
    const base = track.updateCrowd;
    track.updateCrowd = (time, karts, count) => {
      base?.(time, karts, count);
      this.talkers.update(time, karts, count);
      const calm = reducedMotionActive();
      this.fabric.time.value = time;
      this.fabric.sway.value = calm ? 0 : 1;
      this.musicians.position.y = calm ? 0 : 0.07 * Math.abs(Math.sin(time * 6.8)); // ils battent la mesure
    };
  }
}
const BAND_INFO = (): TrackOrchestra => ({ name: 'Les Archets pressés', position: V(BAND[0], FLOOR_Y + 2.4, BAND[1]), facing: V(0, 0, -1), radius: 14, playsTheme: true });

/** `cordon` qui passe la ligne de départ sans sortir du tableau. */
function cordonIn(r: Room, site: Site, i0: number, i1: number, side: 1 | -1, d: number, y: number): void {
  const n = site.spline.n;
  if (i1 < n) cordon(r, site, i0, i1, side, d, y);
  else {
    cordon(r, site, i0, n - 1, side, d, y);
    cordon(r, site, 0, i1 - n, side, d, y);
  }
}

/** Plateaux d'argent sous les turbos : bords garnis de petits fours, assez bas pour qu'on roule dessus. */
export function padTrays(track: BuiltTrack): THREE.Mesh {
  const k = new PropKit();
  const sp = track.spline;
  const [p, f, right] = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
  const pads = sp.pads;
  const at = (s: number, lat: number, up: number): THREE.Vector3 => {
    sp.frameAt(s, p, f, right);
    return V(p.x + right.x * lat, sp.surfaceY(s, lat) + up, p.z + right.z * lat);
  };
  const tones = [0xff8fb0, 0xfff2dc, 0x8fd6a8, 0xffd45c, 0xb48ae0];
  let j = 0;
  for (const pad of pads) {
    const steps = 8;
    for (const s of [-1, 1]) {
      const [a, b] = [pad.lateral + s * pad.halfWidth, pad.lateral + s * (pad.halfWidth + 1.15)];
      for (let i = -1; i <= steps; i++) {
        const [s0, s1] = [pad.s0 + (pad.length * i) / steps, pad.s0 + (pad.length * (i + 1)) / steps];
        const q = at(s0, a, 9);
        k.quad(at(s0, a, 0.07), at(s1, a, 0.07), at(s1, b, 0.07), at(s0, b, 0.07), i % 2 ? 0xf4f8fc : 0xdde6ee, q);
      }
      for (let i = 0; i < 5; i++) {
        const c = at(pad.s0 + (pad.length * (i + 0.15)) / 4.4, (a + b) / 2, 0.07);
        k.cyl(c.x, c.y, c.z, 0.5, 0.13, tones[j % 5], undefined, 6);
        k.box(c.x, c.y + 0.12, c.z, 0.22, 0.06, 0.22, tones[(j++ + 2) % 5], 0.6);
      }
    }
  }
  const m = new THREE.Mesh(k.batch.build(), track.materials.terrain);
  m.name = 'musee:plateaux';
  m.userData.bankAware = true;
  return m;
}

/** Ciel de jour : soleil et nuages ronds. */
export function buildDaySky(mats: Mats): THREE.Mesh {
  const k = new PropKit();
  const eye = V(0, 0, 40);
  const disk = (az: number, el: number, dx: number, dy: number, rad: number, color: number, far: number): void => {
    const p = V(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).multiplyScalar(far).add(eye);
    const n = eye.clone().sub(p).normalize();
    const u = V(n.z, 0, -n.x).normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    k.prim('circle', 0, 0, 0, rad, rad, 1, color, 0, new THREE.Matrix4().makeBasis(u, v, n).setPosition(p.addScaledVector(u, dx).addScaledVector(v, dy)));
  };
  disk(-0.52, 0.42, 0, 0, 34, 0xffe9a0, 446);
  disk(-0.52, 0.42, 0, 0, 25, 0xfffbe2, 444);
  for (const [az, el, s] of [[0.35, 0.36, 1], [1.2, 0.3, 1.2], [2.1, 0.42, 0.9], [3, 0.3, 1.2], [4, 0.38, 1], [4.9, 0.27, 1.2], [-0.05, 0.62, 0.8]] as const)
    for (const [dx, dy, rad] of [[-34, 0, 16], [-14, 9, 23], [12, 6, 20], [34, -1, 14], [0, -4, 18]] as const) disk(az, el, dx * s, dy * s, rad * s, 0xffffff, 438 + dy);
  const mat = mats.glow.clone();
  mat.fog = false;
  const m = new THREE.Mesh(k.batch.build(), mat);
  m.name = 'musee:ciel';
  return m;
}
