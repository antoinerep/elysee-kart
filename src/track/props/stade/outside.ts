/** Le Grand Stade — le parvis : friterie que traverse le raccourci, cornet géant, lampadaires, drapeaux, ville et ciel. */
import * as THREE from 'three';
import type { Steps } from '../../../core/steps';
import { mulberry32 } from '../../TrackBuilder';
import type { Site } from './bowl';
import { concertVillage, CONCERT_STANDS } from './concertVillage';
import { C, CLUBS, frame, LAMPPOSTS, Part, person, ST, V, type Mats } from './kit';
import { BOWL, TIER } from './layout';
import type { Signs } from './signs';

/** Portique de la friterie : milieu du raccourci et cap de la piste à cet endroit. */
export interface Gate {
  readonly x: number;
  readonly z: number;
  readonly ry: number;
}
const FRONT = BOWL.z1 + TIER.facade;

/** Cornet de frites : rayon `r` en haut, hauteur `h`. */
export function fries(p: Part, m: THREE.Matrix4, r: number, h: number, seed: number): void {
  const rng = mulberry32(seed);
  const n = 10;
  const at = (a: number, y: number, k: number): THREE.Vector3 => V(Math.cos(a) * k, y, Math.sin(a) * k).applyMatrix4(m);
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const c = C(i % 2 ? ST.white : ST.red);
    const eye = at((a + b) / 2, h * 0.6, r * 4);
    p.shell.quad(at(a, 0, r * 0.42), at(b, 0, r * 0.42), at(b, h * 0.62, r), at(a, h * 0.62, r), eye, c);
  }
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4;
    const k = r * 0.8 * Math.sqrt(i / 17);
    const lean = 0.25 * (rng() - 0.3);
    p.solid.beam(at(a, h * 0.42, k * 0.8), at(a + lean * 0.4, h * (0.8 + rng() * 0.28), k * (1.15 + lean)), r * 0.24, i % 3 ? ST.fry : ST.fryDark, true);
  }
}

/** `concert` : casque et disque géants au lieu du chausson et de la moustache, stand de bouchons d'oreilles, toilettes. */
export function* outsideSteps(site: Site, signs: Signs, gate: Gate, concert = false): Steps<Part[]> {
  const p = new Part('parvis', 'parvis');
  // dalles : damier large, dégagé de la chaussée par la hauteur
  const [nx, nz] = [16, 17];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const [x0, z0] = [-140 + i * 16, FRONT - 2 + j * 14];
      p.flat(x0, x0 + 16, z0, z0 + 14, -0.12, (i + j) % 2 ? 0x8a90b8 : 0x767ca6);
    }
  for (const [x0, x1, z0, z1] of [[-520, 520, 415, 640], [-520, -140, -520, 415], [116, 520, -520, 415], [-140, 116, -520, -178]] as const) p.flat(x0, x1, z0, z1, -0.5, 0x3d4a78);
  yield;
  for (const [x, z] of LAMPPOSTS) {
    if (Math.abs(site.road(x, z).lat) < 11.2) continue;
    p.solid.cyl(x, -0.1, z, 0.22, 7, ST.steelDark, undefined, 6);
    p.glow.box(x, 6.8, z, 1.5, 0.7, 1.5, ST.lampHot);
    p.pool(x, -0.04, z, 8, 0xffd08a, 0.34);
  }
  // drapeaux des deux clubs, en haie
  let f = 0;
  for (const [x0, z0, dx, dz, n] of [[53.5, 186, 0, 11, 6], [-66, 190, 3, 13, 5], [-18, 200, 0, 12, 5], [-90, 306, 0, 13, 5], [-52, 387, 14, 0, 11], [107, 312, 0, 12, 5]] as const)
    for (let i = 0; i < n; i++) {
      const [x, z] = [x0 + dx * i, z0 + dz * i];
      if (Math.abs(site.road(x, z).lat) < 12) continue;
      const [a, b] = CLUBS[f++ % 2];
      p.solid.cyl(x, -0.1, z, 0.14, 10, ST.steel, undefined, 6);
      const face = Math.abs(dx) > Math.abs(dz) ? 0 : Math.PI / 2;
      p.solid.box(x + 1.6 * Math.cos(face), 6.6, z - 1.6 * Math.sin(face), 3.2, 1.6, 0.12, a, face);
      p.solid.box(x + 1.6 * Math.cos(face), 8.2, z - 1.6 * Math.sin(face), 3.2, 1.6, 0.12, b, face);
    }
  yield;
  friterie(p, signs, gate);
  // cornet géant, repère du parvis
  fries(p, frame(-22, -0.1, 318), 6.4, 21, 7);
  p.pool(-22, -0.03, 318, 13, 0xffd08a, 0.5);
  fries(p, frame(68, -0.1, 238), 4, 13, 9);
  // guérite des billets, barrières des files d'attente
  for (const [x, z] of [[12, 187], [-22, 187]] as const) {
    p.solid.box(x, -0.1, z, 9, 4.4, 4.4, CLUBS[x > 0 ? 0 : 1][0]);
    p.solid.box(x, 4.3, z, 10.2, 0.7, 5.6, CLUBS[x > 0 ? 0 : 1][1]);
    p.glow.face(x, 1.4, z + 2.25, 7, 1.7, ST.lampHot);
  }
  for (let i = 0; i < 4; i++) for (const s of [0, 1]) p.solid.box(-4 + s * 1 - 9 * i + 14, 0.9, 199 + (i % 2), 6, 0.2, 0.2, ST.yellow);
  yield;
  // arbres ronds du parvis, ville basse au loin
  const rng = mulberry32(77);
  for (const [x, z] of [[72, 200], [76, 222], [96, 270], [112, 296], [114, 372], [84, 392], [58, 396], [-70, 396], [-96, 372], [-104, 330], [-100, 290], [-84, 270], [-78, 240], [-82, 212], [-4, 206], [8, 220], [4, 254], [-10, 272], [40, 346], [64, 330]] as const) {
    if (Math.abs(site.road(x, z).lat) < 14) continue;
    p.solid.cyl(x, -0.1, z, 0.45, 3, ST.wood, undefined, 6);
    p.solid.prim('dome', x, 4.6, z, 2.7, 3, 2.7, 0x3f9d6a);
    p.solid.prim('dome', x, 4.7, z, 2.7, 1.8, 2.7, 0x2f7d57, 0, undefined, Math.PI);
  }
  const roofs = [0xb8573f, 0x8f4a58, 0x5a5f92];
  for (let i = 0; i < 46; i++) {
    const a = 0.12 + (i / 46) * (Math.PI - 0.24);
    const r = 176 + rng() * 60;
    const [x, z] = [-16 + Math.cos(a) * r, 270 + Math.sin(a) * r * 0.86];
    const [w, h] = [11 + rng() * 8, 9 + rng() * 13];
    const m = frame(x, -0.5, z, Math.atan2(-16 - x, 300 - z));
    p.solid.box(0, 0, 0, w, h, 9, [0xa85c4a, 0xc48a6a, 0x8890b8][i % 3], 0, m);
    p.solid.gable(m, 0, h, 0, w + 0.8, 5, 9.8, roofs[i % 3]);
    for (let k = 0; k < 4; k++) if (rng() < 0.7) p.glow.face(-w * 0.28 + (k % 2) * w * 0.56, 2.5 + (k >> 1) * 4, 4.6, 1.7, 2.2, k % 3 ? ST.lamp : 0xffc46b, 0, m);
  }
  yield;
  const village = new Part('village', 'parvis');
  yield* villageSteps(village, site, concert ? signs : null);
  return [p, village];
}

/** Village des supporters : arches gonflables au-dessus de la piste, chausson et moustache géants, étals, guirlandes. */
function* villageSteps(p: Part, site: Site, concert: Signs | null): Steps<void> {
  const sp = site.spline;
  const [q, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const probe = new THREE.Vector3();
  const at = (x: number, z: number): number => sp.project(probe.set(x, 0, z)).t * sp.length;
  // arches : boudin rayé aux couleurs d'un club, une bande sur deux
  [[-37, 212], [-72, 312], [44, 372], [66, 292]].forEach(([x, z], k) => {
    sp.frameAt(at(x, z), q, t, r);
    const [rx, ry, n] = [13, 10.5, 16];
    const pt = (i: number): THREE.Vector3 => {
      const a = (i / n) * Math.PI;
      return q.clone().addScaledVector(r, Math.cos(a) * rx).setY(-0.1 + Math.pow(Math.sin(a), 0.75) * ry);
    };
    for (let i = 0; i < n; i++) p.solid.beam(pt(i), pt(i + 1), 1.9, CLUBS[k % 2][i % 2], true);
    for (const e of [0, n]) p.solid.cyl(pt(e).x, -0.1, pt(e).z, 1.7, 0.7, ST.black);
  });
  yield;
  if (concert) concertVillage(p, concert, site);
  else {
    slipper(p, frame(62, 0, 334, -2.1, 2.1));
    moustache(p, V(8, 0, 286), 2.4);
  }
  // étals rayés le long de la piste, dos au vide
  let k = 0;
  for (const [x, z, lat] of [[-60, 294, 17], [-73, 330, 17.5], [-58, 368, 17.5], [-24, 372, 17], [6, 372, 17], [34, 372, 17], [76, 368, 17.5], [90, 345, 17.5], [80, 298, 17.5], [48, 288, 17.5], [-29, 230, -17], [-34, 252, -17], [-30, 238, 17]] as const) {
    sp.frameAt(at(x, z), q, t, r);
    const c = q.clone().addScaledVector(r, lat);
    if (Math.abs(site.road(c.x, c.z).lat) < 14.5) continue;
    if (concert && CONCERT_STANDS.some(([sx, sz]) => Math.hypot(sx - c.x, sz - c.z) < 13)) continue;
    const m = frame(c.x, -0.1, c.z, Math.atan2(-r.x * lat, -r.z * lat));
    const [a, b] = CLUBS[k % 2];
    p.solid.box(0, 0, 0, 8, 1.5, 2.6, a, 0, m);
    p.solid.box(0, 1.5, 0, 8.4, 0.2, 3, ST.white, 0, m);
    p.solid.box(0, 0, -2.2, 8.4, 4.4, 0.3, b, 0, m);
    p.glow.box(0, 3.5, -1.9, 7, 0.4, 0.2, ST.lampHot, 0, m);
    for (const s of [-4, 4]) p.solid.box(s, 0, 1.4, 0.25, 4.4, 0.25, ST.white, 0, m);
    for (let i = 0; i < 7; i++) p.solid.prim('box', -3.6 + i * 1.2, 4.7, -0.2, 1.2, 0.25, 4.6, i % 2 ? ST.white : a, 0, m, 0.16);
    // marchandise : ballons, chaussons, moustaches en vrac
    for (let i = 0; i < 6; i++) p.solid.box(-3 + i * 1.2, 1.7, 0.3, 0.7, 0.75, 0.7, [ST.fry, ST.pink, ST.mint, ST.red, ST.white, ST.teal][(i + k) % 6], i, m);
    person(p.solid, m.clone().multiply(frame(k % 3 - 1, 0.2, -1, 0, 1.3)), { shirt: b, pants: ST.black, hat: a, skin: [0xf0c49a, 0x8a5a3a, 0xd9a37a][k % 3] });
    p.pool(c.x + 0.01, 0, c.z, 7, 0xffc070, 0.3);
    // bouquet de ballons
    for (let i = 0; i < 4; i++) {
      const o = V(4.6 + Math.cos(i * 2.4) * 0.9, 6.4 + (i % 3) * 1.1, Math.sin(i * 2.4) * 0.9).applyMatrix4(m);
      for (const f of [0, Math.PI]) p.solid.prim('cone8', o.x, o.y + (f ? -0.35 : 0.35), o.z, 0.85, 0.8, 0.85, [ST.violet, ST.orange, ST.mint, ST.fry][i], 0, undefined, f);
    }
    p.solid.beam(V(4.4, 4.4, 0).applyMatrix4(m), V(4.6, 6.6, 0).applyMatrix4(m), 0.08, ST.white);
    k++;
  }
  yield;
  // guirlandes d'ampoules, d'un mât à l'autre, au-dessus de la piste
  for (const [x, z] of [[-34, 256], [-60, 290], [-74, 326], [-56, 370], [0, 372], [80, 364], [90, 330], [84, 304], [44, 282], [40, 256], [-31, 232]] as const) {
    sp.frameAt(at(x, z), q, t, r);
    const [a, b] = [q.clone().addScaledVector(r, -12.4).setY(9), q.clone().addScaledVector(r, 12.4).setY(9)];
    for (const e of [a, b]) p.solid.cyl(e.x, -0.1, e.z, 0.18, 9.2, ST.steel, undefined, 6);
    for (let i = 0; i <= 12; i++) {
      const c = a.clone().lerp(b, i / 12);
      c.y -= 1.7 * Math.sin((i / 12) * Math.PI);
      p.glow.box(c.x, c.y, c.z, 0.55, 0.55, 0.55, [ST.fry, ST.pink, ST.mint, 0x4fd8ff][i % 4]);
    }
  }
  yield;
}
/** Chausson géant gonflable (pompon compris). */
function slipper(p: Part, m: THREE.Matrix4): void {
  p.solid.box(0, 0, 0, 4.4, 0.7, 11, ST.violetDark, 0, m);
  p.solid.prim('dome', 0, 0.6, 2.4, 2.4, 3.6, 3.4, ST.violet, 0, m);
  p.solid.box(0, 0.7, -2.6, 4.3, 1.9, 5.2, ST.violet, 0, m);
  p.solid.box(0, 2.6, -2.9, 4.7, 0.8, 5.6, ST.mint, 0, m);
  p.solid.box(0, 3.35, -2.9, 3.2, 0.12, 4, ST.violetDark, 0, m);
  for (const f of [0, Math.PI]) p.solid.prim('dome', 0, 4.4, 2.2, 1.3, 1.3, 1.3, ST.mint, 0, m, f);
}
/** Moustache géante sur son mât, tournée vers le nord (les karts en descendent). */
function moustache(p: Part, c: THREE.Vector3, s: number): void {
  p.solid.cyl(c.x, -0.1, c.z, 0.5, 11, ST.steel);
  p.solid.cyl(c.x, -0.1, c.z, 2.6, 0.8, ST.teal);
  for (const side of [-1, 1])
    for (let i = 0; i < 7; i++) {
      const a = (i / 6) * 2.4;
      const pt = (b: number): THREE.Vector3 => V(c.x + side * s * (0.3 + b * 1.7), 11 + s * (0.5 * Math.cos(b * 1.9) + b * 0.25), c.z);
      p.solid.beam(pt(a), pt(a + 0.42), s * (1.15 - i * 0.15), i % 2 ? ST.orange : ST.orangeDark, true);
    }
}

/** La friterie enjambe le raccourci : on passe entre les deux comptoirs, sous l'auvent rayé. */
function friterie(p: Part, signs: Signs, g: Gate): void {
  const m = frame(g.x, -0.1, g.z, g.ry);
  const [half, top, deep] = [5.3, 6.4, 10];
  for (const s of [-1, 1]) {
    p.solid.box(s * (half + 2), 0, 0, 4, 1.5, deep, ST.red, 0, m);
    p.solid.box(s * (half + 2), 1.5, 0, 4.3, 0.25, deep + 0.5, ST.white, 0, m);
    p.solid.box(s * (half + 3.8), 1.7, 0, 0.3, 4.8, deep, ST.fry, 0, m);
    for (const z of [-deep / 2 + 0.3, deep / 2 - 0.3]) p.solid.box(s * (half + 0.3), 0, z, 0.5, top, 0.5, ST.white, 0, m);
    p.glow.box(s * (half + 3.5), 3.4, 0, 0.2, 1.2, deep * 0.8, ST.lampHot, 0, m);
    person(p.solid, m.clone().multiply(frame(s * (half + 2.4), 0.6, 1.8, -s * Math.PI / 2, 1.35)), { shirt: ST.white, shirt2: ST.red, pants: ST.black, hat: ST.white, skin: s > 0 ? 0xd9a37a : 0x7a4b32 });
    fries(p, m.clone().multiply(frame(s * (half + 1.7), 1.75, -2.6)), 0.95, 3, 3 + s);
    for (const z of [-0.6, 0.9]) p.solid.cyl(s * (half + 1.4), 1.75, z, 0.22, 0.9, z > 0 ? ST.red : ST.fry, m, 6);
  }
  for (let i = 0; i < 9; i++) p.solid.box(-9.9 + i * 2.475, top, 0, 2.475, 0.5, deep + 1.6, i % 2 ? ST.white : ST.red, 0, m);
  for (const z of [-1, 1]) {
    p.solid.box(0, top + 0.5, z * (deep / 2 + 0.2), 17, 3.9, 0.5, ST.red, 0, m);
    for (let i = 0; i < 12; i++) p.glow.box(-8.25 + i * 1.5, top + 4.4, z * (deep / 2 + 0.2), 0.4, 0.4, 0.4, i % 2 ? ST.fry : ST.white, 0, m);
    const c = V(0, top + 2.4, z * (deep / 2 + 0.55)).applyMatrix4(m);
    signs.add('friterie', c.x, c.y, c.z, g.ry + (z > 0 ? 0 : Math.PI), 14);
  }
  fries(p, m.clone().multiply(frame(0, top + 0.5, 0)), 2.6, 9, 21);
  p.pool(g.x, 0.12, g.z, 9, 0xffd08a, 0.35);
}

/** Étoiles, lune souriante, sans brume. */
export function buildSky(mats: Mats): THREE.Mesh {
  const p = new Part('ciel');
  const rng = mulberry32(41);
  const eye = V(0, 0, 0);
  for (let i = 0; i < 190; i++) {
    const a = rng() * Math.PI * 2;
    const e = 0.1 + rng() * 1.4;
    const c = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(560);
    const n = eye.clone().sub(c).normalize();
    const size = 1.6 + rng() * 2.8;
    p.pane(c, n, V(-n.z, 0, n.x).normalize(), size, size, i % 5 ? ST.white : ST.lamp);
  }
  // une lune au zénith nord (vue par le toit ouvert), une autre moitié du ciel laissée aux étoiles
  const c = V(-70, 380, -300);
  const n = eye.clone().sub(c).normalize();
  const u = V(n.z, 0, -n.x).normalize();
  const look = new THREE.Matrix4().makeBasis(u, new THREE.Vector3().crossVectors(n, u), n).setPosition(c);
  const disk = (x: number, y: number, z: number, r: number, col: number, sy = r): void => p.glow.prim('dome', x, y, z, r, sy, 0.4, col, 0, look);
  for (const flip of [0, Math.PI]) p.glow.prim('dome', 0, 0, 0, 34, 34, 1, 0xfff0c4, 0, look, 0, flip);
  for (const s of [-1, 1]) disk(s * 11, 5, 3, 4, 0x6a5a80, 6);
  p.glow.prim('dome', 0, -6, 3, 14, 11, 0.4, 0x6a5a80, 0, look, 0, Math.PI);
  const mesh = new THREE.Mesh(p.glow.batch.build(), mats.glow.clone());
  (mesh.material as THREE.MeshBasicMaterial).fog = false;
  mesh.name = 'stade:ciel';
  mesh.userData.bankAware = true;
  return mesh;
}
