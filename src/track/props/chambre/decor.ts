/**
 * La Chambre — assemblage du décor : pièce et meubles (`room.ts`), jouets (`toys.ts`), textes et affiches
 * (`panels.ts`), et tout ce qui borde la piste : règle, piliers, étagère, vol, passage secret, urne-tirelire, réveil.
 *
 * Budget (draw calls) : pièce 1 + murs 1 + jouets 1 + panneaux 1 + lueurs 1 + verre 1 + livres 1 + moutons 1 + réveil 2 +
 * avions 1 + menus détails 1 (coupé de loin, deux fois plus tôt en qualité Basse) = 12.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createToonMaterial, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import type { ShortcutCorridor } from '../../shortcutHints';
import { CH, PropKit, TOYS, TRICOLORE, UP, V, addGeo, placeY } from './kit';
import { BED_Y, BOOK_RAMP, DESK_Y, FLY_Z, NARROW, PILLARS, PILLOW, SHELF_Y } from './layout';
import { compactMesh } from '../common/compact';
import { buildNoel, nightWalls, type NoelInfo } from './noel';
import { PanelKit } from './panels';
import { FLOOR_Y, buildRoom } from './room';
import { ball, bookStack, buildBedToys, buildDeskToys, buildFloorToys, pencil } from './toys';
import type { Steps } from '../../../core/steps';

export interface ChambreDecorSpec {
  track: BuiltTrack;
  /** Abscisse (m) du pied du tremplin de vol et réception (m depuis le pied). */
  footS: number;
  landing: readonly [number, number];
  corridor: ShortcutCorridor;
  /** Variante « Nuit de Noël ». */
  noel?: boolean;
}

export interface ChambreDecor {
  update(dt: number, time: number): void;
  /** Un kart survole l'arrivée sur le lit : le réveil sonne (appelé par la requête de sol, sans allocation). */
  wakeUp(): void;
  /** Le réveil est-il en train de sonner ? */
  ringing(): boolean;
  noel?: NoelInfo;
  stats: { books: number; dust: number; triangles: number };
}

/** Demi-largeur de la chaussée, vibreurs compris (m). */
const CHAUSSEE = 8.2;
/** Réveil : durée de la sonnerie et silence nécessaire avant la suivante (s). */
const RING_TIME = 3.5;
const RING_REST = 9;

function ruler(kit: PropKit, panels: PanelKit, track: BuiltTrack): void {
  const sp = track.spline;
  const at = (z: number): number => sp.baseY(sp.project(V(-150, 0, z)).t * track.length);
  // Épaisseur du plat de la règle : chants et dessous
  for (let i = 0; i < 12; i++) {
    const z0 = 45 - i * 10;
    const z1 = z0 - 10;
    const y0 = at(z0) - 0.02;
    const y1 = at(z1) - 0.02;
    const t = 0.9;
    for (const s of [-1, 1]) {
      const x = -150 + s * 11.55;
      kit.quad(V(x, y0 - t, z0), V(x, y1 - t, z1), V(x, y1, z1), V(x, y0, z0), i % 2 ? CH.rulerDark : CH.ruler, V(s, 0, 0));
    }
    kit.quad(V(-161.5, y0 - t, z0), V(-138.5, y0 - t, z0), V(-138.5, y1 - t, z1), V(-161.5, y1 - t, z1), CH.rulerDark, V(0, -1, 0));
    // Un gros chiffre tous les 10 m, lisible dans le sens de la course
    const zc = z0 - 4.6;
    panels.floor('digits', -154.4, at(zc) + 0.07, zc, 3.9, 6, Math.PI, [i, 13], (y1 - y0) / 10);
  }
  // Piles de livres et cube qui portent la règle
  bookStack(kit, -150, FLOOR_Y, -42, 27, 17, [2.2, 1.7, 2, 1.8], 0.06, 0);
  bookStack(kit, -150, FLOOR_Y, -8, 26, 15, [1.7, 1.4, 1.1], -0.08, 2);
  kit.box(-150, FLOOR_Y, 22, 25.5, 1.1, 8, CH.green, 0.05);
}

function pillars(kit: PropKit): void {
  for (const p of PILLARS) {
    const [x, z] = p.c;
    if (p.kind === 'pencils') {
      kit.cyl(x, p.y, z, 1.55, 1.5, CH.white);
      kit.cyl(x, p.y + 0.5, z, 1.62, 0.5, CH.blue);
      pencil(kit, x - 0.62, p.y + 1, z, 0.72, 13, CH.red, 0.03);
      pencil(kit, x + 0.66, p.y + 1, z - 0.15, 0.72, 11, CH.blue, -0.05);
    } else if (p.kind === 'notebooks') {
      // Pile décalée vers l'extérieur : la partie solide est le bord côté route
      let y = p.y;
      for (let i = 0; i < 7; i++) {
        const m = placeY(x + Math.sin(i * 2.3) * 0.25, y, z - 0.35 + Math.cos(i * 1.9) * 0.2, i * 0.5);
        const w = 2.9 - (i % 3) * 0.2;
        kit.box(0, 0, 0, w, 0.7, w * 0.95, TOYS[(i + 1) % TOYS.length], 0, m);
        kit.box(0.08, 0.12, 0.08, w, 0.46, w * 0.95, CH.page, 0, m);
        y += 0.72;
      }
      ball(kit, undefined, x, y + 0.9, z - 0.35, 1, 1, 1, CH.red, [0, 0, 0], 8); // pomme pour la maîtresse
      kit.cyl(x, y + 1.7, z - 0.35, 0.12, 0.8, CH.deskDark);
    } else {
      // Serre-livres en pions de bois : « les pions du parti »
      const c = z > -60 ? CH.yellow : CH.blue;
      kit.cyl(x, p.y, z, 1.5, 0.8, c);
      kit.cyl(x, p.y + 0.8, z, 1.15, 0.5, c);
      kit.prim('cone8', x, p.y + 2.5, z, 1.05, 3.4, 1.05, c);
      kit.cyl(x, p.y + 3.4, z, 0.85, 0.3, CH.white);
      ball(kit, undefined, x, p.y + 4.4, z, 0.95, 0.95, 0.95, c);
    }
  }
}

function shelfBooks(kit: PropKit, list: THREE.Matrix4[], colors: THREE.Color[]): void {
  const rnd = mulberry32(77);
  const tint = [CH.red, CH.blue, CH.yellow, CH.green, CH.orange, CH.purple, 0x3cb8c9, CH.quiltWhite];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const add = (x: number, y: number, z: number, w: number, h: number, d: number, lean: number, yaw: number): void => {
    e.set(0, yaw, lean, 'YXZ');
    list.push(new THREE.Matrix4().compose(V(x, y + h / 2, z), q.setFromEuler(e), V(w, h, d)));
    colors.push(new THREE.Color(tint[Math.floor(rnd() * tint.length)]));
  };
  // Deux rangées de livres debout : un canyon coloré de part et d'autre de l'étagère
  for (const [z, hMax, hMin] of [[-75.6, 8.3, 6], [-44.2, 15, 9]] as const) {
    for (let x = -69; x < -18; ) {
      const w = 1.9 + rnd() * 2;
      const h = hMin + rnd() * (hMax - hMin);
      const lean = rnd() < 0.14 ? 0.09 : 0;
      add(x + w / 2, FLOOR_Y, z, w, h, 7.4, lean, z < -60 ? 0 : Math.PI);
      x += w + 0.12 + (lean ? 0.7 : 0);
    }
  }
  // Tranches de livres couchés entre la bande roulante et le mur (hors-piste)
  for (const s of [-1, 1])
    for (let x = NARROW.x0; x < NARROW.x1 - 1; ) {
      const w = Math.min(NARROW.x1 - x, 1.8 + rnd() * 1.8);
      const c = TOYS[Math.floor(rnd() * TOYS.length)];
      const z = -60 + s * (NARROW.half + 2.7);
      kit.box(x + w / 2, SHELF_Y - 0.4, z, w - 0.12, 0.62, 5.4, c);
      kit.box(x + w / 2, SHELF_Y + 0.17, z, w * 0.55, 0.08, 3.6, CH.page);
      x += w;
    }
  // Livre ouvert : pages en éventail de chaque côté du tremplin
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const m = placeY(BOOK_RAMP[0] - 2.4, SHELF_Y + 0.05, -60 + s * 10.1, 0);
      kit.prim('box', 0, 0.5 + i * 0.28, 0, 5.6, 0.12, 2.8, i === 0 ? CH.red : CH.page, 0, m, 0, -0.16 - i * 0.09);
    }
}

function flight(kit: PropKit, glow: PropKit, spec: ChambreDecorSpec): void {
  const Y = DESK_Y;
  // Portique : deux crayons géants, banderole tricolore et avion en papier (passage libre : 2 × 12,4 m sur 10 m)
  const x = -13.5;
  for (const s of [-1, 1]) {
    pencil(kit, x, Y - 0.1, FLY_Z + s * 13.4, 1.15, 19, s > 0 ? CH.red : CH.blue);
    kit.cyl(x, Y - 0.1, FLY_Z + s * 13.4, 2, 1.1, CH.yellow);
  }
  kit.box(x, Y + 10.6, FLY_Z, 0.6, 3.4, 26.4, CH.yellow);
  TRICOLORE.forEach((c, i) => kit.box(x - 0.35, Y + 11, FLY_Z - 8.4 + i * 8.4, 0.2, 2.6, 8.4, c));
  {
    const tip = V(x + 6, Y + 18.4, FLY_Z);
    const back = V(x - 5, Y + 16.4, FLY_Z);
    for (const s of [-1, 1]) {
      const w = V(x - 6, Y + 18.2, FLY_Z + s * 6);
      kit.batch.tri(tip, back, w, new THREE.Color(CH.white), UP);
    }
    kit.beam(V(x, Y + 14, FLY_Z), V(x, Y + 17, FLY_Z), 0.4, CH.steel, true);
  }
  // Réception : chevrons blancs puis or sur la couette
  const sp = spec.track.spline;
  const p = V(0, 0, 0);
  const t = V(0, 0, 0);
  const r = V(0, 0, 0);
  const [u0, u1] = spec.landing;
  for (let u = u0, i = 0; u <= u1; u += 11, i++) {
    sp.frameAt(spec.footS + u, p, t, r);
    const m = placeY(p.x, BED_Y + 0.07, p.z, Math.atan2(t.x, t.z));
    const P = (a: number, b: number): THREE.Vector3 => V(a, 0, b).applyMatrix4(m);
    for (const s of [-1, 1]) glow.quad(P(0, 1.6), P(0, 3.6), P(s * 5.5, -0.4), P(s * 5.5, -2.4), i % 2 ? CH.yellow : CH.white, UP);
  }
  // Fanions sur ressorts au début de la réception
  for (const s of [-1, 1]) {
    const z = FLY_Z + s * 13;
    kit.cyl(41, BED_Y - 0.2, z, 1.6, 0.8, CH.yellow);
    kit.cyl(41, BED_Y, z, 0.3, 9, CH.white);
    kit.batch.tri(V(41, BED_Y + 9, z), V(41, BED_Y + 5, z), V(47, BED_Y + 7, z), new THREE.Color(s > 0 ? CH.red : CH.blue), V(0, 0, s));
  }
}

/** Bourrelet de l'oreiller, posé sur la chaussée relevée : les roues s'y enfoncent. */
function pillowEdge(kit: PropKit, track: BuiltTrack): void {
  const n = 14;
  const lat = [PILLOW.latIn, -4, -6, -8.4];
  const h = [0.03, 0.34, 0.42, 0.06];
  const cols = [CH.pillow, CH.pillowShade, CH.pillow];
  const P = (i: number, k: number): THREE.Vector3 => {
    const a = ((PILLOW.a0 + ((PILLOW.a1 - PILLOW.a0) * i) / n) * Math.PI) / 180;
    const d = PILLOW.r - lat[k];
    const v = V(PILLOW.c[0] + Math.cos(a) * d, 0, PILLOW.c[1] + Math.sin(a) * d);
    const pr = track.spline.project(v);
    v.y = track.spline.surfaceY(pr.t * track.length, pr.lateral) + 0.02 + h[k] * Math.min(1, i / 2, (n - i) / 2);
    return v;
  };
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) kit.quad(P(i, k), P(i + 1, k), P(i + 1, k + 1), P(i, k + 1), cols[k], UP);
}

function secret(kit: PropKit, glow: PropKit, panels: PanelKit, dust: Array<readonly [number, number, number, number, boolean]>, c: ShortcutCorridor): void {
  const p = V(0, 0, 0);
  const q = V(0, 0, 0);
  const len = c.length;
  // Points phosphorescents au ras du sol : les deux bords se lisent à plus de 30 m
  for (let u = 1.5, i = 0; u < len - 1; u += 2.6, i++)
    for (const s of [-1, 1]) {
      c.pointAt(u, s * (c.halfWidth + 0.15), p);
      glow.prim('dome', p.x, 0, p.z, 0.34, 0.3, 0.34, i % 5 === 0 ? CH.yellow : CH.glow);
    }
  // Étoiles phosphorescentes collées sous le sommier
  for (let u = 14, i = 0; u < len - 12; u += 7, i++) {
    c.pointAt(u, Math.sin(i * 2.3) * 3, p);
    const r = 0.75;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + i;
      const P = (rr: number, b: number): THREE.Vector3 => V(p.x + Math.cos(b) * rr, 5.42, p.z + Math.sin(b) * rr);
      glow.batch.tri(P(r, a), P(r * 0.42, a + 0.63), P(r * 0.42, a - 0.63), new THREE.Color(CH.glow), V(0, -1, 0));
      glow.batch.tri(P(0, 0), P(r * 0.42, a + 0.63), P(r * 0.42, a - 0.63), new THREE.Color(CH.glow), V(0, -1, 0));
    }
  }
  // Objets perdus, tous au bord : bille, pièce de puzzle, bulletin oublié, cartons, petite cuillère
  const at = (u: number, v: number): THREE.Vector3 => c.pointAt(u, v, q).clone();
  const a1 = at(30, 8.2);
  kit.box(a1.x, 0, a1.z, 6, 4.6, 5, 0x9a7a55, 0.4);
  panels.wall('caution', a1.x + 2.56 * Math.sin(0.4), 2.4, a1.z + 2.56 * Math.cos(0.4), 2.6, 2.6, 0.4);
  const a2 = at(44, -6.3);
  ball(kit, undefined, a2.x, 1.8, a2.z, 1.8, 1.8, 1.8, 0x5ad1ff, [0, 0, 0], 12);
  const a3 = at(58, 6.2);
  {
    const m = placeY(a3.x, 0.02, a3.z, 0.7);
    kit.box(0, 0, 0, 3.6, 0.5, 3.6, CH.orange, 0, m);
    kit.cyl(2.4, 0, 0, 0.8, 0.5, CH.orange, m);
    kit.cyl(0, 0, 2.4, 0.8, 0.5, CH.orange, m);
  }
  const a4 = at(74, -6);
  panels.floor('ballot', a4.x, 0.02, a4.z, 6, 3.6, -2.3);
  const a5 = at(88, 8.8);
  kit.box(a5.x, 0, a5.z, 7, 3.8, 5, 0x8a6a48, -0.5);
  // Les yeux du monstre sous le lit : il attend juste qu'on lui dise bonne nuit
  const a6 = at(66, 13);
  for (const s of [-1, 1]) {
    glow.prim('dome', a6.x + s * 1.3, 2.2, a6.z, 0.9, 1.1, 0.5, CH.yellow);
    glow.prim('dome', a6.x + s * 1.3, 2.35, a6.z + 0.35, 0.34, 0.5, 0.34, CH.black);
  }
  ball(kit, undefined, a6.x, 1.6, a6.z - 1.6, 4.2, 3.2, 2.2, CH.purple, [0, 0, 0], 10);
  // Moutons de poussière : gris sous le lit, dorés de la route à l'entrée
  const rnd = mulberry32(5);
  for (let u = 13; u < len - 14; u += 4.2) {
    const s = rnd() < 0.5 ? -1 : 1;
    c.pointAt(u, s * (5.6 + rnd() * 3.4), p);
    dust.push([p.x, 0.55, p.z, 0.8 + rnd() * 0.9, false]);
  }
  for (const [u, v] of [[-13, 6.5], [-8, 5.8], [-3, 5.6], [2, 5.4], [4, -5.4], [6, 5], [9, -5.1], [len - 7, -5.6], [len - 7, 5.6]] as const) {
    const d = c.pointAt(u < 0 ? 0 : u, v, p);
    if (u < 0) {
      const e = c.pointAt(1, v, q).sub(p);
      d.addScaledVector(e.normalize(), u);
    }
    dust.push([d.x, 0.5, d.z, 0.85, true]);
  }
  // Chaussette rayée qui dépasse de l'entrée, en travers du bas-côté amont
  {
    const e = at(5, 12.5);
    const m = placeY(e.x, 0, e.z, -0.5);
    for (let i = 0; i < 9; i++) addGeo(kit, new THREE.CylinderGeometry(1.5, 1.5, 1.25, 10), i % 2 ? CH.white : CH.red, [0, 1.1, -5 + i * 1.2], [Math.PI / 2, 0, 0], [1, 1, 0.75], m);
    ball(kit, m, -1.4, 1.1, 6.2, 3, 1.15, 1.7, CH.red, [0, 0, 0], 10);
    ball(kit, m, -3.8, 1.1, 6.3, 1.4, 1, 1.5, CH.blue, [0, 0, 0], 8);
    addGeo(kit, new THREE.CylinderGeometry(1.65, 1.65, 1.6, 10), CH.blue, [0, 1.15, -6.2], [Math.PI / 2, 0, 0], [1, 1, 0.78], m);
  }
  // Ourlet lumineux au-dessus de l'entrée et de la sortie
  for (const u of [9.6, len - 7.4]) {
    glow.beam(c.pointAt(u, -5.4, p).setY(5.35).clone(), c.pointAt(u, 5.4, q).setY(5.35).clone(), 0.28, CH.glow);
  }
}

/** Urne-tirelire géante, à l'extérieur du dernier virage. */
function urn(kit: PropKit, glass: PropKit, panels: PanelKit): void {
  const x = -113;
  const z = -64;
  const yaw = 0.95;
  const top = bookStack(kit, x, FLOOR_Y, z, 14, 12, [2.4, 1.8, 2.2], yaw, 4);
  const m = placeY(x, top, z, yaw);
  kit.box(0, 0, 0, 12.6, 0.8, 11, CH.white, 0, m);
  glass.box(0, 0.8, 0, 12, 12, 10.4, 0xd5f0ff, 0, m);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box(sx * 6, 0.8, sz * 5.2, 0.5, 12, 0.5, CH.white, 0, m);
  for (const s of [-1, 1]) kit.box(0, 12.8, s * 3.5, 12.6, 0.9, 4.4, CH.blue, 0, m);
  kit.box(-4.2, 12.8, 0, 4.2, 0.9, 3, CH.blue, 0, m);
  kit.box(4.2, 12.8, 0, 4.2, 0.9, 3, CH.blue, 0, m);
  // Pièces de 1 € : un tas dedans, une dans la fente
  const rnd = mulberry32(3);
  for (let i = 0; i < 46; i++) {
    const r = 4.6 * Math.sqrt(rnd());
    const a = rnd() * Math.PI * 2;
    const h = 1.3 + (1 - r / 4.8) * 5 * rnd();
    addGeo(kit, new THREE.CylinderGeometry(1.35, 1.35, 0.3, 10), i % 3 ? CH.gold : 0xffd95e, [Math.cos(a) * r, h, Math.sin(a) * r * 0.85], [rnd() * 0.9 - 0.45, 0, rnd() * 0.9 - 0.45], [1, 1, 1], m);
  }
  addGeo(kit, new THREE.CylinderGeometry(2.4, 2.4, 0.5, 18), CH.gold, [0, 14.6, 0], [Math.PI / 2, 0, 0], [1, 1, 1], m);
  for (const s of [-1, 1]) {
    const c = V(0, 14.6, s * 0.28).applyMatrix4(m);
    panels.wall('euro', c.x, c.y, c.z, 3.3, 3.3, yaw + (s > 0 ? 0 : Math.PI));
  }
  // Médaille « Meilleur perdant » pendue à l'urne
  const med = V(3.4, 7.4, 5.7).applyMatrix4(m);
  panels.wall('medal', med.x, med.y, med.z, 5, 5, yaw);
  const rib = V(3.4, 10, 5.6).applyMatrix4(m);
  kit.box(rib.x, rib.y, rib.z, 1.6, 3, 0.12, CH.red, yaw);
}

/** Réveil numérique (tremble en bloc) : boîtier et chiffres « 49.3 » à sept segments. Face vers −x. */
function clock(): { group: THREE.Group; led: THREE.MeshBasicMaterial } {
  const body = new PropKit();
  body.box(0, 0, 0, 9, 21, 42, CH.blue);
  body.box(-4.4, 2.6, 0, 1, 15.6, 37, CH.black);
  for (const s of [-1, 1]) {
    body.box(0, -2, s * 15, 7, 2.2, 4, CH.yellow);
    addGeo(body, new THREE.SphereGeometry(6.6, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), CH.yellow, [0, 23.4, s * 11], [s * 0.35, 0, 0]);
    body.cyl(0, 20.6, s * 11, 0.9, 3.4, CH.steel);
  }
  body.cyl(0, 21, 0, 0.8, 6.4, CH.steel);
  body.box(0, 26.6, 0, 3, 3, 7, CH.red);
  const led = new PropKit();
  const SEG: Record<string, string> = { '4': 'bcfg', '9': 'abcdfg', '3': 'abcdg' };
  // z croissant = droite vue de l'ouest (regard vers +x) : droite = +z
  const digit = (ch: string, zc: number): void => {
    const w = 7.2;
    const h = 11.6;
    const y0 = 4.8;
    const bar = (z: number, y: number, horiz: boolean): void => led.box(-5.05, y - (horiz ? 0.75 : 2.35), z, 0.3, horiz ? 1.5 : 4.7, horiz ? w - 1.4 : 1.5, 0xff4a36);
    for (const s of SEG[ch]) {
      if (s === 'a') bar(zc, y0 + h, true);
      else if (s === 'g') bar(zc, y0 + h / 2, true);
      else if (s === 'd') bar(zc, y0, true);
      else bar(zc + (s === 'b' || s === 'c' ? 1 : -1) * (w / 2 - 0.2), y0 + (s === 'b' || s === 'f' ? 0.75 : 0.25) * h, false);
    }
  };
  digit('4', -11.5);
  digit('9', -1);
  led.box(-5.05, 4.1, 4.9, 0.3, 1.7, 1.7, 0xff4a36);
  digit('3', 11);
  const ledMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const g = new THREE.Group();
  g.name = 'chambreClock';
  const a = new THREE.Mesh(body.build(), createToonMaterial({ vertexColors: true }));
  const b = new THREE.Mesh(led.build(), ledMat);
  a.name = 'chambreClockBody';
  b.name = 'chambreClockLed';
  a.userData.bankAware = b.userData.bankAware = true;
  g.add(a, b);
  return { group: g, led: ledMat };
}

/** Mobile d'avions en papier : tourne lentement au-dessus du vol (jamais sous y = 27). */
function mobile(): THREE.Mesh {
  const k = new PropKit();
  k.beam(V(0, 0, 0), V(0, 91, 0), 0.25, CH.steel, true);
  k.beam(V(-15, 0, 0), V(15, 0, 0), 0.5, CH.deskLight, true);
  k.beam(V(0, -0.4, -15), V(0, -0.4, 15), 0.5, CH.deskLight, true);
  const plane = (x: number, y: number, z: number, yaw: number, c: number): void => {
    k.prim('cyl6', x, y / 2, z, 0.08, -y, 0.08, CH.steel);
    const m = placeY(x, y, z, yaw);
    const P = (a: number, b: number, d: number): THREE.Vector3 => V(a, b, d).applyMatrix4(m);
    const col = new THREE.Color(c);
    const col2 = new THREE.Color(CH.sheetA);
    for (const s of [-1, 1]) {
      k.batch.tri(P(0, 0, 5), P(s * 4, 0.7, -4), P(s * 0.5, 0, -4), col, UP);
      k.batch.tri(P(0, 0, 5), P(s * 0.5, 0, -4), P(0, -1.8, -4), col2, V(Math.cos(yaw) * s, 0, -Math.sin(yaw) * s));
    }
  };
  plane(15, -7, 0, Math.PI, CH.white);
  plane(-15, -9, 0, 0, CH.yellow);
  plane(0, -5, 15, Math.PI / 2, CH.pink);
  plane(0, -10, -15, -Math.PI / 2, CH.white);
  const mesh = new THREE.Mesh(k.build(), createToonMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.name = 'chambreMobile';
  mesh.userData.bankAware = true;
  return mesh;
}

export function* buildChambreDecor(spec: ChambreDecorSpec): Steps<ChambreDecor> {
  const { track } = spec;
  const flat = new PropKit();
  const noel = spec.noel === true;
  const lit = noel ? new PropKit() : flat;
  const room = buildRoom(flat, lit, noel);
  yield;
  const toys = new PropKit();
  const glow = new PropKit();
  const glass = new PropKit();
  const small = new PropKit();
  const panels = new PanelKit();

  buildFloorToys(toys, small, panels, noel);
  yield;
  buildDeskToys(toys, small, panels);
  yield;
  buildBedToys(toys, small, panels);
  ruler(toys, panels, track);
  pillars(toys);
  const bookM: THREE.Matrix4[] = [];
  const bookC: THREE.Color[] = [];
  shelfBooks(toys, bookM, bookC);
  flight(toys, glow, spec);
  urn(toys, glass, panels);
  yield;
  const dust: Array<readonly [number, number, number, number, boolean]> = [];
  const lint: typeof dust = [];
  secret(toys, glow, panels, lint, spec.corridor);
  // Aucun mouton sur la chaussée (le passage longe la route à ses deux bouts)
  for (const [i, d] of lint.entries()) if (!(noel && !d[4] && i % 2) && Math.abs(track.spline.lateralOf(d[0], d[2])) - d[3] * 1.2 > CHAUSSEE) dust.push(d);

  pillowEdge(toys, track);

  // Affiches de campagne : trois grandes le long du vol, les mêmes ailleurs dans la chambre
  const poster = (id: 'doudou' | 'sieste' | 'recre', x: number, y: number, z: number, w: number, yaw: number, tilt = 0): void => {
    const h = w * 1.382;
    const n = V(Math.sin(yaw), 0, Math.cos(yaw));
    toys.box(x - n.x * 0.35, y - h / 2 - 1, z - n.z * 0.35, w + 2, h + 2, 0.5, CH.white, yaw);
    panels.wall(id, x, y, z, w, h, yaw, undefined, tilt);
  };
  poster('doudou', 6, 46, -168.9, 46, 0);
  poster('sieste', 66, 46, -168.9, 46, 0);
  poster('recre', 126, 46, -168.9, 46, 0);
  poster('doudou', 198.9, 42, 2, 38, -Math.PI / 2);
  poster('recre', 198.9, 42, 76, 38, -Math.PI / 2);
  poster('sieste', 40, 44, 163.9, 38, Math.PI);
  poster('recre', -12, 44, 163.9, 38, Math.PI);
  poster('sieste', -188.9, 42, 78, 38, Math.PI / 2);
  poster('doudou', -188.9, 48, -96, 38, Math.PI / 2);

  // Lumière de la lampe : cône pâle au-dessus du virage
  addGeo(glass, new THREE.CylinderGeometry(9, 14, 30, 16, 1, true), 0xffe9a0, [-140, DESK_Y + 15, -109.5], [0.03, 0, -0.03]);
  // Étoiles phosphorescentes du plafond
  {
    const rnd = mulberry32(9);
    for (let i = 0; i < 34; i++) {
      const x = -175 + rnd() * 360;
      const z = -155 + rnd() * 305;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + i;
        glow.batch.tri(V(x, 129.5, z), V(x + Math.cos(a) * 4, 129.5, z + Math.sin(a) * 4), V(x + Math.cos(a + 0.5) * 1.6, 129.5, z + Math.sin(a + 0.5) * 1.6), new THREE.Color(0xfff2a0), V(0, -1, 0));
      }
    }
  }

  // Tablette du réveil
  toys.box(192, 54.2, FLY_Z + 8, 15, 1.8, 52, CH.frame);
  for (const z of [-12, 28]) toys.beam(V(199, 46, FLY_Z + z), V(187, 54, FLY_Z + z), 1.4, CH.frameShade);
  yield;

  const fete = noel ? buildNoel({ track, toys, glow: lit, glass }) : undefined;
  yield;

  // ── Maillages
  const group = track.decor;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string, cast: boolean): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.userData.bankAware = true;
    group.add(m);
    return m;
  };
  const toon = createToonMaterial({ vertexColors: true });
  add(room.build(), toon, 'chambreRoom', false);
  const toysMesh = add(toys.build(), createToonMaterial({ vertexColors: true, side: THREE.DoubleSide }), 'chambreToys', true);
  yield;
  group.add(panels.build());
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  add(glow.build(), glowMat, 'chambreGlow', false);
  let walls = flat.build();
  if (noel) {
    nightWalls(walls);
    walls = mergeGeometries([walls, lit.build()]);
    yield;
    compactMesh(toysMesh);
  }
  add(walls, glowMat, 'chambreWalls', false).receiveShadow = false;
  const glassMesh = add(glass.build(), createToonMaterial({ vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }), 'chambreGlass', false);
  glassMesh.renderOrder = 3;

  // Menus détails : coupés au loin (la distance est divisée par deux en qualité Basse)
  const lod = new THREE.LOD();
  lod.name = 'chambreDetails';
  lod.position.set(-40, 0, -10);
  const geo = small.build();
  geo.translate(40, 0, 10);
  const smallMesh = new THREE.Mesh(geo, toon);
  smallMesh.name = 'chambreSmall';
  smallMesh.userData.bankAware = true;
  lod.addLevel(smallMesh, 0);
  lod.addLevel(new THREE.Object3D(), 260);
  group.add(lod);

  // Livres debout (instanciés) : couverture teintée, tranche des pages claire
  const bookKit = new PropKit();
  bookKit.box(0, -0.5, 0, 1, 1, 1, CH.white);
  bookKit.box(0, -0.3, 0.505, 0.72, 0.09, 0.02, 0xffe9a8);
  bookKit.box(0, 0.2, 0.505, 0.72, 0.09, 0.02, 0xffe9a8);
  const books = new THREE.InstancedMesh(bookKit.build(), toon, bookM.length);
  books.name = 'chambreBooks';
  bookM.forEach((m, i) => {
    books.setMatrixAt(i, m);
    books.setColorAt(i, bookC[i]);
  });
  books.castShadow = books.receiveShadow = true;
  books.userData.bankAware = true;
  books.computeBoundingSphere();
  group.add(books);

  // Moutons de poussière (instanciés)
  const dustKit = new PropKit();
  ball(dustKit, undefined, 0, 0, 0, 1, 0.72, 1, CH.white, [0, 0, 0], 7);
  for (const [a, b] of [[0.3, 0.7], [2.4, 0.6], [4.2, 0.75]] as const) ball(dustKit, undefined, Math.cos(a) * b, 0.1, Math.sin(a) * b, 0.55, 0.5, 0.55, CH.white, [0, 0, 0], 6);
  const fluff = new THREE.InstancedMesh(dustKit.build(), toon, dust.length);
  fluff.name = 'chambreDust';
  const mm = new THREE.Matrix4();
  const grey = new THREE.Color(CH.dust);
  const gold = new THREE.Color(CH.dustGold);
  dust.forEach(([x, y, z, s, g], i) => {
    mm.makeRotationY(i * 1.7).scale(V(s, s, s)).setPosition(x, y * s, z);
    fluff.setMatrixAt(i, mm);
    fluff.setColorAt(i, g ? gold : grey);
  });
  fluff.receiveShadow = true;
  fluff.userData.bankAware = true;
  fluff.computeBoundingSphere();
  group.add(fluff);
  yield;

  // Réveil sur sa tablette, mur est, dans l'axe du vol
  const ck = clock();
  const CX = 191;
  const CY = 58;
  ck.group.position.set(CX, CY, FLY_Z + 8);
  group.add(ck.group);
  const mob = mobile();
  mob.position.set(20, 38, FLY_Z - 4);
  group.add(mob);

  let triangles = 0;
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    triangles += ((g.index ? g.index.count : g.getAttribute('position').count) / 3) * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });

  let seen = false;
  let quiet = RING_REST;
  let ring = 0;
  return {
    wakeUp(): void {
      seen = true;
    },
    ringing: () => ring > 0,
    update(dt: number, time: number): void {
      if (seen) {
        if (quiet >= RING_REST) ring = RING_TIME;
        quiet = 0;
        seen = false;
      } else quiet += dt;
      if (ring > 0) {
        ring = Math.max(0, ring - dt);
        const a = Math.min(1, ring);
        ck.group.position.y = CY + Math.abs(Math.sin(time * 24)) * 1.6 * a;
        ck.group.rotation.x = Math.sin(time * 31) * 0.07 * a;
        ck.led.color.setScalar(0.75 + 0.25 * Math.sin(time * 9)); // < 2 Hz : pas de clignotement franc
      } else {
        ck.group.position.y = CY;
        ck.group.rotation.x = 0;
        ck.led.color.setScalar(1);
      }
      mob.rotation.y = time * 0.22;
    },
    noel: fete,
    stats: { books: bookM.length, dust: dust.length, triangles },
  };
}
