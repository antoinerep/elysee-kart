/**
 * Marseille, variante « La sardine a bouché le port » (DESIGN §7.0.0 nonies), d'après la célèbre galéjade : la sardine
 * géante en travers de la passe, tout le port qui s'y met (corde, perches, remorqueur, grue à hameçon), et le quai qui
 * raconte déjà l'histoire en l'agrandissant.
 *
 * Purement visuel : tracé, sol, boîtes et raccourci sont ceux de Marseille. Personne à moins de `KEEP_OUT` m du mur de
 * piste, bras ouverts compris ; `person()` refuse toute autre place (tests/unit/track-marseille-sardine.test.ts).
 */
import * as THREE from 'three';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { createToonMaterial, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { PropKit } from '../londres/kit';
import { linen } from '../rome/street';
import { releaseAt } from '../venise/carnavalFx';
import { buildGulls } from './instances';
import { MRS, placeY } from './kit';
import { CHANNEL, CITY_Y, PORT, SEA_Y } from './layout';
import { BODY_RADIUS, figure, SardineFigures, SEAT, type Person, type Pose, type SardineClock } from './sardineChars';
import { bodyAt, GiantSardine, hoppers, SARDINE, SardineWater, smallSardine } from './sardineFish';
import type { MarseilleVille } from './ville';

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** Marge (m) entre le mur de piste et le corps d'un personnage. */
export const KEEP_OUT = 1;
/** Hauteur minimale (m) des guirlandes au-dessus de la chaussée. */
export const OVER_ROAD = 7.6;

type Lot = 'corde' | 'bateaux' | 'pontons' | 'rive' | 'belges';

export interface PointuSpot {
  x: number;
  z: number;
  yaw: number;
  color: number;
}

/** Ce que le décor fixe prépare pour le spectacle : places des personnages et des bateaux coincés. */
export interface SardineStage {
  lots: Map<Lot, Person[]>;
  /** Places refusées car trop près des karts : doit rester à zéro. */
  refused: number;
  /** Point le plus bas (m) de chaque guirlande qui traverse la chaussée (quais : chaussée à y = 0). */
  garlands: number[];
  pointus: PointuSpot[];
}

export interface SardineInfo extends SardineStage {
  figures: number;
  fish: GiantSardine;
  water: SardineWater;
  tug: THREE.Mesh;
  crane: THREE.Mesh;
  hook: THREE.Mesh;
  hops: THREE.InstancedMesh;
}

const HULLS = [0x2f7fc0, 0xd8402e, 0x2f9a6a, 0xf2c230, 0x2a4f8a, 0xe8e3d6, 0x37a7b8] as const;
const FLAGS = [0xd8402e, 0xf2c94c, 0x2f8fd0, 0x3f9a6a, 0xf28c5a, 0xe88aa8] as const;
const WOOD = 0xb98a56;
const ROPE = 0xd9b877;
/** Pont d'un pointu (m) : où l'on se tient debout. */
const DECK = SEA_Y + 0.5;
const PONTOON = SEA_Y + 0.5;
const QUAY = CITY_Y + 0.17;

/** Voiliers retirés du bassin : place aux pointus bloqués, et vue dégagée sur la sardine depuis Rive-Neuve. */
export const cleared = (x: number, z: number): boolean => x < -137 || (x < -112 && z > -25);

/** Vers la sardine, depuis (x, z). */
const toFish = (x: number, z: number): number => Math.atan2(SARDINE.x - x, SARDINE.z - 28 - z);

/** Dalles de quai posées par `decor.ts` (elles couvrent le sol). */
const onSlab = (x: number, z: number): boolean =>
  (x < -179 && x > -335 && ((z > CHANNEL.z1 && z < CHANNEL.z1 + 6) || (z > CHANNEL.z0 - 6 && z < CHANNEL.z0))) ||
  (x > PORT.x0 && x < PORT.x1 && ((z > PORT.z1 && z < PORT.z1 + 3.2) || (z > PORT.z0 - 9 && z < PORT.z0))) ||
  (x > PORT.x1 && x < PORT.x1 + 6.8 && z > PORT.z0 && z < PORT.z1);

/** Hauteur du sol tel qu'on le voit autour du port : les triangles du terrain, pas la formule dont ils sont tirés. */
function visibleGround(soils: ReadonlyArray<THREE.BufferGeometry>): (x: number, z: number) => number {
  const tris: number[] = [];
  for (const g of soils) {
    const p = g.getAttribute('position');
    const at = (i: number): number => (g.index ? g.index.getX(i) : i);
    for (let i = 0, n = g.index ? g.index.count : p.count; i + 2 < n; i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
      if (Math.max(p.getX(a), p.getX(b), p.getX(c)) < -240 || Math.min(p.getX(a), p.getX(b), p.getX(c)) > 0) continue;
      if (Math.max(p.getZ(a), p.getZ(b), p.getZ(c)) < -80 || Math.min(p.getZ(a), p.getZ(b), p.getZ(c)) > 84) continue;
      for (const v of [a, b, c]) tris.push(p.getX(v), p.getY(v), p.getZ(v));
    }
  }
  return (x, z) => {
    let top = onSlab(x, z) ? QUAY : -Infinity;
    for (let i = 0; i < tris.length; i += 9) {
      const [ax, ay, az] = [tris[i], tris[i + 1], tris[i + 2]];
      const [ux, uz, vx, vz] = [tris[i + 3] - ax, tris[i + 5] - az, tris[i + 6] - ax, tris[i + 8] - az];
      const det = ux * vz - uz * vx;
      if (Math.abs(det) < 1e-9) continue;
      const s = ((x - ax) * vz - (z - az) * vx) / det;
      const t = (ux * (z - az) - uz * (x - ax)) / det;
      if (s >= -1e-6 && t >= -1e-6 && s + t <= 1 + 1e-6) top = Math.max(top, ay + s * (tris[i + 4] - ay) + t * (tris[i + 7] - ay));
    }
    return top;
  };
}

/** Décor fixe, versé dans celui de la ville (`k`) : aucun appel de dessin de plus. */
export function stageSardine(k: PropKit, ville: MarseilleVille, soils: ReadonlyArray<THREE.BufferGeometry>, wallHalfWidth: number, cabanon: (x: number, z: number, yaw: number) => void): SardineStage {
  const rand = mulberry32(1780);
  const st: SardineStage = { lots: new Map(), refused: 0, garlands: [], pointus: [] };
  const ground = visibleGround(soils);
  const person = (lot: Lot, x: number, z: number, y: number, yaw: number, pose: Pose, look: Partial<Person> = {}): void => {
    if (ville.dist(x, z) < wallHalfWidth + KEEP_OUT + BODY_RADIUS) {
      st.refused++;
      return;
    }
    const list = st.lots.get(lot);
    const who = figure(rand, x, y, z, yaw, pose, look);
    if (list) list.push(who);
    else st.lots.set(lot, [who]);
  };
  const seated = (lot: Lot, x: number, z: number, seat: number, yaw: number, look: Partial<Person> = {}): void => person(lot, x, z, seat - SEAT, yaw, 'sit', { scale: 1, ...look });
  const tale = (): Pose => {
    const r = rand();
    return r < 0.46 ? 'big' : r < 0.74 ? 'point' : r < 0.88 ? 'cheer' : 'idle';
  };
  /** Filin tendu entre deux points, un peu creusé. */
  const line = (a: THREE.Vector3, b: THREE.Vector3, thick: number, color: number, sag = 0, n = 6): void => {
    let p = a;
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      const q = a.clone().lerp(b, f);
      q.y -= sag * 4 * f * (1 - f);
      k.beam(p, q, thick, color);
      p = q;
    }
  };
  const octa = new THREE.OctahedronGeometry(1, 0);
  const ball = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Matrix4): void => k.batch.add(octa, new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z).premultiply(m), 0xffffff);
  const gull = (x: number, y: number, z: number, yaw: number, thief = false): void => {
    const m = placeY(x, y, z, yaw);
    ball(0, 0.27, 0, 0.17, 0.17, 0.36, m);
    k.prim('cone4', 0, 0.26, -0.36, 0.12, 0.5, 0.08, 0x9aa6b0, 0, m, -1.7);
    ball(0, 0.5, 0.2, 0.12, 0.13, 0.14, m);
    k.prim('cone4', 0, 0.48, 0.4, 0.05, 0.2, 0.05, 0xf2a52a, 0, m, Math.PI / 2);
    for (const s of [-1, 1]) k.box(s * 0.06, 0, 0, 0.03, 0.18, 0.03, 0xf2a52a, 0, m);
    if (thief) smallSardine(k.batch, new THREE.Matrix4().makeRotationY(Math.PI / 2).scale(V(0.6, 0.6, 0.6)).setPosition(0, 0.44, 0.5).premultiply(m));
  };
  const crate = (x: number, y: number, z: number, yaw: number, full = true): void => {
    const m = placeY(x, y, z, yaw);
    k.box(0, 0, 0, 1.1, 0.42, 0.7, WOOD, 0, m);
    k.box(0, 0.42, 0, 1, 0.05, 0.6, 0xd6eef5, 0, m);
    if (full) for (let j = 0; j < 4; j++) smallSardine(k.batch, new THREE.Matrix4().makeRotationY(0.15 * (j % 2)).scale(V(0.55, 0.55, 0.55)).setPosition(-0.36 + j * 0.24, 0.52, 0).premultiply(m));
  };

  // =============================================================== 1. Le quai du museau : corde, cabanons, tablée
  {
    // dalles soulevées par le menton
    for (const [x, z, a, b] of [[-199, 2, 0.3, 0.24], [-189.4, 1, -0.4, -0.2], [-198, 6.6, 0.7, 0.2], [-190.4, 6.4, 0.2, -0.26], [-199.4, -5, 0.1, 0.28], [-188.6, -5, -0.1, -0.24]] as const) k.prim('box', x, ground(x, z) + 0.35, z, 2.6, 0.35, 2.2, MRS.quay, a, undefined, 0.1, b);
    // la corde, nouée au museau, et ses dix hommes et femmes
    const x0 = SARDINE.x;
    const y = (z: number): number => ground(x0, z) + 1.3;
    let p = V(x0, 3.5, SARDINE.z - 0.6);
    for (let z = 9.6; z <= 28.4; z += 2.35) {
      const q = V(x0, y(z), z);
      k.beam(p, q, 0.17, ROPE);
      p = q;
    }
    line(p, V(x0 + 0.7, ground(x0, 30) + 0.1, 30), 0.17, ROPE);
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9;
      k.beam(V(x0 + Math.sin(a) * 1.35, 3.5 + Math.cos(a) * 1.75, 4.2), V(x0 + Math.sin(a + 0.7) * 1.35, 3.5 + Math.cos(a + 0.7) * 1.75, 4.2), 0.24, ROPE);
    }
    for (let i = 0; i < 9; i++) {
      const z = 10.4 + i * 1.95;
      person('corde', x0 + (i % 2 ? 0.34 : -0.34), z, ground(x0, z) - 0.02, Math.PI, 'pull', { phase: 0 });
    }
    person('corde', x0 + 3.2, 14.5, ground(x0 + 3.2, 14.5), -Math.PI / 2 - 0.3, 'cheer', { cloth: 0xc8342c }); // celle qui donne la cadence
    // ils poussent à la main, au ras du flanc
    for (const [z, u] of [[-3.4, 0.12], [-6.2, 0.16], [-9, 0.2], [-11.8, 0.24]] as const) person('corde', SARDINE.x + bodyAt(u).w + 1.35, z, ground(SARDINE.x + bodyAt(u).w + 1.35, z), -Math.PI / 2, 'push', { phase: 0 });
    // cabanons, linge, tablée à l'ombre
    for (const z of [9.4, 15.8, 22.2]) cabanon(-214.5, z, Math.PI / 2);
    linen(k, placeY(-210.6, ground(-210.6, 16), 15.8, Math.PI / 2), -9, 9, 3.9, 0.02, rand);
    for (const z of [6.8, 24.8]) k.box(-210.6, ground(-210.6, z), z, 0.14, 4.1, 0.14, WOOD);
    for (const [i, z] of [11.6, 19.6].entries()) {
      const x = -205.6;
      const g = ground(x, z);
      k.box(x, g + 0.72, z, 1.3, 0.08, 4.6, i ? 0xf7f4ec : 0xd9534a);
      for (let j = 0; j < 5; j++) k.box(x, g + 0.81, z - 1.8 + j * 0.9, 1.31, 0.02, 0.42, i ? 0x8fc9e8 : 0xf7f4ec);
      for (const d of [-1.9, 1.9]) k.box(x, g, z + d, 0.9, 0.72, 0.12, WOOD);
      for (const s of [-1, 1]) k.box(x + s * 1.15, g, z, 0.4, 0.46, 4.4, WOOD);
      k.box(x, g, z, 0.09, 3, 0.09, MRS.white);
      k.prim('cone8', x, g + 3.2, z, 2.7, 0.8, 2.7, i ? 0x2f8fd0 : 0xf2c94c);
      // melon, pain, carafe d'eau ; et dans le plat, une sardine de taille normale
      k.prim('dome', x + 0.2, g + 0.82, z - 1.2, 0.3, 0.32, 0.3, 0xf29a4a);
      k.prim('box', x - 0.2, g + 0.88, z + 1.3, 0.16, 0.13, 0.8, 0xd99a4e, 0.4);
      k.cyl(x + 0.1, g + 0.8, z + 0.5, 0.1, 0.36, 0xbfe3f0, undefined, 6);
      smallSardine(k.batch, new THREE.Matrix4().makeRotationY(0.5).setPosition(x, g + 0.95, z - 0.2));
      for (const s of [-1, 1]) for (const d of [-1.5, 0, 1.5]) if (s < 0 || d !== 0) seated('corde', x + s * 1.15, z + d, g + 0.5, s < 0 ? Math.PI / 2 : -Math.PI / 2);
      person('corde', x + 2.4, z + 0.5, ground(x + 2.4, z + 0.5), -Math.PI / 2, 'big');
    }
    for (const [x, z] of [[-201, 9], [-200.6, 26], [-203, 27.5], [-190, 24.4], [-189.6, 21.4], [-189.4, 10], [-188.6, 12.6]] as const) person('corde', x, z, ground(x, z), x > -192 ? 1.2 : toFish(x, z), x > -192 ? 'big' : tale());
    for (const [x, z] of [[-187.6, 17], [-187.6, 18.6], [-187.8, 20.2]] as const) crate(x, ground(x, z), z, 0.2);
    gull(-187.6, ground(-187.6, 18.6) + 0.5, 18.6, 1, true);
  }

  // =============================================================== 2. L'embouteillage
  {
    const boat = (x: number, z: number, yaw: number, crew: Pose[] = [tale()]): void => {
      st.pointus.push({ x, z, yaw, color: HULLS[st.pointus.length % HULLS.length] });
      crew.forEach((pose, i) => {
        const along = i ? 1.7 : -1.15;
        person('bateaux', x + Math.sin(yaw) * along, z + Math.cos(yaw) * along, DECK, pose === 'push' ? yaw : toFish(x, z) + (rand() - 0.5) * 0.4, pose);
      });
    };
    const west = -Math.PI / 2;
    // au contact : on pousse avec des perches
    for (const [z, u] of [[-18.5, 0.335], [-24, 0.414], [-29.5, 0.49]] as const) {
      const x = SARDINE.x + bodyAt(u).w + 5.4;
      boat(x, z, west + 0.05, ['idle', 'push']);
      const h = V(x - 1.7 - 0.5, DECK + 1.25, z);
      for (const s of [-0.22, 0.22]) k.beam(h.clone().add(V(1.6, -0.35, s)), V(SARDINE.x + bodyAt(u).w - 0.1, 2.6 + s, z + s * 4), 0.1, ROPE);
    }
    // derrière : tout ce qui voulait sortir
    for (const [x, z, a, two] of [
      [-172, -14.8, 0.1, 1], [-178.2, -6.2, -0.1, 0], [-177.4, -0.6, 0.2, 1], [-178.2, 5.4, -0.1, 0],
      [-161, 5.6, -0.1, 1], [-160.4, 0, 0.1, 0], [-161.4, -7, -0.2, 1], [-160, -14.6, 0.12, 0],
      [-170, -20, 0.2, 1], [-160.8, -21.6, -0.12, 1], [-168.6, -26, 0.1, 0], [-159, -28.6, 0.2, 1],
      [-179.4, -47.6, 0.3, 1], [-178, -53.4, -0.1, 0], [-174.8, -60.6, 0.15, 1], [-156, -37, -0.15, 0], [-153, -43.8, 0.1, 1], [-148, -31.6, 0.2, 0],
    ] as const) boat(x, z, west + a, two ? [tale(), tale()] : [tale()]);
    // côté mer : tout ce qui voulait rentrer
    for (const [x, z, a] of [[-231, -22, 0.1], [-233, -29.6, -0.12], [-231.6, -38, 0.15], [-241, -24.6, -0.1], [-243, -34, 0.1], [-241.6, -45, -0.2], [-252, -29, 0.12], [-253, -40, -0.1]] as const) boat(x, z, -west + a, [tale()]);
  }
  // pontons : la foule aux premières loges
  for (const [x, z0, z1] of [[-172, 20.6, -9], [-150, 20.6, -9], [-166, -72, -50], [-140, -72, -50]] as const) {
    const dir = Math.sign(z1 - z0);
    for (let z = z0, i = 0; dir > 0 ? z <= z1 : z >= z1; z += dir * 2.7, i++) {
      const s = i % 2 ? 0.6 : -0.6;
      const pose = tale();
      person('pontons', x + s, z, Math.max(PONTOON, ground(x + s, z)), pose === 'big' && x > -160 ? 0.9 + rand() * 0.5 : toFish(x, z) + (rand() - 0.5) * 0.3, pose);
    }
  }

  // =============================================================== 3. Le minuscule pêcheur, très fier
  {
    const [x, z] = [-138.5, 23.9];
    const top = QUAY + 1.26;
    for (let i = 0; i < 3; i++) crate(x + (i % 2) * 0.06, QUAY + i * 0.42, z, 0.1 * i, false);
    const yaw = 0.95; // face aux karts qui arrivent
    person('rive', x, z, top + 0.04, yaw, 'proud', { scale: 0.74, cloth: 0xd8402e, pants: 0x2a4f8a, hat: 0xf0d48a, brim: 1.55, phase: 0 });
    // canne ployée, fil tendu jusqu'à la gueule de la sardine
    const hand = V(-0.42, 1.2, 0.59).multiplyScalar(0.74).applyAxisAngle(V(0, 1, 0), yaw).add(V(x, top + 0.04, z));
    let p = hand.clone().add(V(0.22, -0.3, 0.16));
    for (let i = 1; i <= 7; i++) {
      const f = i / 7;
      const q = hand.clone().add(V(-3.6 * f, 4.3 * Math.sin(f * 1.9), -2.6 * f));
      k.beam(p, q, 0.07 - 0.035 * f, 0x7a4a24);
      p = q;
    }
    line(p, V(SARDINE.x + 1, 3, SARDINE.z - 0.4), 0.035, 0xffffff, 0.8, 8);
    k.prim('dome', p.x - 3, p.y - 0.4, p.z - 0.85, 0.3, 0.36, 0.3, 0xe23b36);
    k.prim('dome', p.x - 3, p.y - 0.4, p.z - 0.85, 0.3, 0.36, 0.3, 0xffffff, 0, undefined, Math.PI);
    // seau, avec la vraie prise du jour ; et l'ami photographe
    k.cyl(x + 1.4, QUAY, z, 0.26, 0.5, 0x2f8fd0);
    smallSardine(k.batch, new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.3).setPosition(x + 1.4, QUAY + 0.62, z));
    const [px, pz] = [x + 3.4, z + 0.3];
    const py = Math.PI + yaw + 0.55;
    person('rive', px, pz, QUAY, py, 'hold', { cloth: 0xf2c94c, hat: 0x24406e, brim: 0.72 });
    k.prim('box', px + Math.sin(py) * 0.66, QUAY + 1.32, pz + Math.cos(py) * 0.66, 0.34, 0.24, 0.2, 0x2a2a2e, py);
  }

  // =============================================================== 4. Rive-Neuve : badauds, tableau des tailles, pétanque
  {
    for (let x = -126; x < -50; x += 3.4) {
      if (Math.abs(x + 90) < 4.4) continue;
      const pose = tale();
      person('rive', x, 51.7 + rand() * 0.25, ground(x, 52) + 0.02, pose === 'point' ? toFish(x, 52) : Math.PI - 0.35 + rand() * 0.9, pose);
    }
    // le tableau des tailles : à chaque récit, la sardine grandit
    const board = (m: THREE.Matrix4, w: number): void => {
      for (const s of [-1, 1]) k.box(s * (w / 2 - 0.2), -3, -0.08, 0.18, 6.4, 0.14, WOOD, 0, m);
      k.box(0, 0, 0, w, 3.2, 0.12, 0x2f4a44, 0, m);
      k.box(0, -0.08, 0, w + 0.24, 0.14, 0.2, WOOD, 0, m);
      k.box(0, 3.14, 0, w + 0.24, 0.14, 0.2, WOOD, 0, m);
      const fish = (cx: number, cy: number, s: number, hex: number): void => {
        k.prim('circle', cx, cy, 0.09, s, s * 0.34, 1, hex, 0, m);
        const P = (x: number, y: number): THREE.Vector3 => V(cx + x * s, cy + y * s, 0.09).applyMatrix4(m);
        k.batch.tri(P(0.85, 0), P(1.4, 0.36), P(1.4, -0.36), new THREE.Color(hex), V(0, 0, 1).transformDirection(m));
        k.prim('circle', cx - s * 0.62, cy + s * 0.06, 0.1, s * 0.09, s * 0.09, 1, 0x2f4a44, 0, m);
      };
      fish(-w / 2 + 0.55, 0.75, 0.2, 0xffffff);
      fish(-w / 2 + 1.5, 1.05, 0.42, 0xf6e27a);
      fish(-w / 2 + 3.1, 1.35, 0.85, 0x9fe0f0);
      fish(w / 2 - 1.15, 1.7, 1.75, 0xffb3a0); // la dernière déborde du tableau
    };
    board(placeY(-107, ground(-107, 56.4) + 3.6, 56.4, Math.PI), 8.4);

    // boulodrome : la partie s'est arrêtée net
    const [bx, bz] = [-163, 66];
    const by = ville.y(bx, bz) + 0.12; // le terrain de jeu est posé dessus
    for (const [dx, dz, pose] of [[-8.6, -4.6, 'point'], [-1.4, -5, 'big'], [1.2, -4.4, 'cheer'], [8.6, -0.6, 'big'], [-1, -2, 'hold'], [0.4, -0.4, 'point'], [-8.8, 0, 'big']] as const) person('rive', bx + dx, bz + dz, by, pose === 'big' ? -0.6 : toFish(bx + dx, bz + dz), pose);
    // on mesure quand même : mètre ruban géant entre le cochonnet et la boule
    k.box(bx - 0.4, by, bz - 1.2, 5.2, 0.05, 0.16, 0xf2c94c);
    for (let i = 0; i < 9; i++) k.box(bx - 2.8 + i * 0.6, by + 0.05, bz - 1.2, 0.05, 0.02, 0.16, MRS.black);
    for (const d of [-3.2, 2.4]) k.prim('dome', bx + d, by, bz - 1.2, 0.26, 0.3, 0.26, 0xb8c0c6);
    // tablée sous les platanes
    const [tx, tz] = [-141.5, 55.4];
    const g = ground(tx, tz) + 0.04;
    k.box(tx, g + 0.72, tz, 6.4, 0.08, 1.2, 0xf7f4ec);
    for (let j = 0; j < 7; j++) k.box(tx - 2.7 + j * 0.9, g + 0.81, tz, 0.42, 0.02, 1.21, 0x3f9a6a);
    for (const d of [-2.7, 2.7]) k.box(tx + d, g, tz, 0.12, 0.72, 0.9, WOOD);
    for (const s of [-1, 1]) k.box(tx, g, tz + s * 1.1, 6.2, 0.46, 0.4, WOOD);
    for (let j = 0; j < 6; j++) k.prim('dome', tx - 2.4 + j * 0.95, g + 0.82, tz + (j % 2 ? 0.25 : -0.25), 0.24, 0.12, 0.24, [0xf29a4a, 0xd8402e, 0x8fbf5a][j % 3]);
    for (const d of [-2.3, -0.8, 0.8, 2.3]) for (const s of [-1, 1]) if (s < 0 || d < 2) seated('rive', tx + d, tz + s * 1.1, g + 0.5, s < 0 ? 0 : Math.PI);
    for (const [x, z] of [[-131.5, 24.6], [-120.4, 24.6], [-101.5, 24.6], [-74, 24.6]] as const) {
      crate(x, QUAY, z, 0.1);
      crate(x + 1.25, QUAY, z, -0.1);
      crate(x + 0.6, QUAY + 0.48, z, 0.05);
      gull(x + 0.5, QUAY + 0.98, z, 2.4, true);
      gull(x - 1.1, QUAY, z, 1.6);
    }
    for (const [x, pose] of [[-128.8, 'big'], [-126.6, 'point'], [-117.4, 'big'], [-98.6, 'big'], [-96.4, 'point'], [-70.8, 'big'], [-68.6, 'cheer']] as const) person('rive', x, 23.9, QUAY, pose === 'big' ? 0.5 : toFish(x, 24), pose);
  }

  // =============================================================== 5. Quai des Belges : la criée
  {
    const [x0, x1, z0, z1] = [-18.6, -14.2, -58, -41];
    for (const x of [x0, x1]) for (const z of [z0, (z0 + z1) / 2, z1]) k.box(x, QUAY - 0.1, z, 0.2, 4.4, 0.2, 0x2a4f8a);
    for (let i = 0; i < 12; i++) {
      const z = z0 - 0.5 + (i + 0.5) * 1.5;
      k.prim('box', (x0 + x1) / 2, QUAY + 4.55, z, x1 - x0 + 1.4, 0.12, 1.5, i % 2 ? 0xf7f4ec : 0x2f8fd0, 0, undefined, 0, -0.12);
      k.box(x1 + 0.72, QUAY + 3.55, z, 0.08, 0.72, 1.5, i % 2 ? 0x2f8fd0 : 0xf7f4ec);
    }
    // bancs de vente couverts de glace
    for (const z of [-55.5, -51.6, -44.4]) {
      k.box(-16.6, QUAY, z, 1.5, 0.8, 3, 0xe9eef0);
      k.box(-16.6, QUAY + 0.8, z, 1.4, 0.12, 2.9, 0xcdebf4);
      for (let j = 0; j < 6; j++) smallSardine(k.batch, new THREE.Matrix4().makeRotationY(Math.PI / 2 + 0.2 * (j % 2)).setPosition(-16.6, QUAY + 1.06, z - 1.15 + j * 0.46));
    }
    gull(-16.2, QUAY + 0.92, -43.2, 1.5, true);
    gull(-17.4, QUAY + 4.8, -49, 1.2);
    gull(-15.4, QUAY + 4.5, -46, 0.8);
    // le crieur sur sa caisse, sa cloche, et les acheteurs
    crate(-17.6, QUAY, -48, Math.PI / 2, false);
    person('belges', -17.6, -48, QUAY + 0.48, Math.PI / 2, 'big', { cloth: 0xf7f4ec, pants: 0x2a4f8a, hat: 0xc8342c, brim: 0.72 });
    k.beam(V(x1, QUAY + 3.4, -48), V(x1 - 0.7, QUAY + 3.4, -48), 0.08, MRS.black);
    k.cone(x1 - 0.7, QUAY + 2.75, -48, 0.3, 0.55, MRS.gold);
    for (const [x, z, pose] of [[-14.6, -46.6, 'point'], [-14.4, -48.8, 'big'], [-14.7, -50, 'cheer'], [-14.5, -54.2, 'big'], [-14.6, -56.4, 'point'], [-17.9, -55.4, 'idle'], [-17.9, -44.4, 'wave']] as const) person('belges', x, z, QUAY, x < -17 ? Math.PI / 2 : pose === 'big' ? 1.4 : -Math.PI / 2, pose);
    for (const [z, pose] of [[-37.4, 'big'], [-28, 'point'], [-22, 'big'], [-16, 'point'], [-9.6, 'big'], [-4, 'cheer'], [2.4, 'big'], [8, 'point']] as const) {
      const x = z > 5 ? -17.3 : -13.75;
      person('belges', x, z, QUAY, pose === 'big' ? 1.2 : toFish(x, z), pose);
    }
    for (const [x, z] of [[-17.8, -37], [-17.8, -35.6], [-17.6, 6.4], [-17.6, 11.6]] as const) crate(x, QUAY, z, 0.1);
    crate(-17.8, QUAY + 0.48, -36.3, 0.2);
    gull(-17.8, QUAY + 0.98, -36.3, 0.6, true);
  }

  // =============================================================== 6. Esplanade du fort, sous la queue
  for (let i = 0; i < 11; i++) {
    const x = -224 + i * 3.5;
    const z = -61.6 - (i % 3) * 0.9;
    if (Math.abs(x - SARDINE.x) < 4.5) continue; // place à la nageoire
    person('pontons', x, z, ground(x, z), toFish(x, z), tale());
  }

  // =============================================================== 7. Guirlandes de sardines en papier, linge aux fenêtres
  const garland = (a: readonly [number, number], b: readonly [number, number], hi: number, road: boolean): void => {
    const [ya, yb] = [a, b].map(([x, z]) => ground(x, z));
    for (const [[x, z], y] of [[a, ya], [b, yb]] as const) {
      k.box(x, y - 0.3, z, 0.16, hi - y + 0.5, 0.16, MRS.white);
      k.prim('dome', x, hi + 0.2, z, 0.18, 0.24, 0.18, MRS.gold);
    }
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.round(len / 1.25);
    const yaw = Math.atan2(b[0] - a[0], b[1] - a[1]);
    const at = (f: number): THREE.Vector3 => V(a[0] + (b[0] - a[0]) * f, hi - 0.9 * Math.sin(f * Math.PI), a[1] + (b[1] - a[1]) * f);
    let low = Infinity;
    for (let i = 0; i < n; i++) {
      k.beam(at(i / n), at((i + 1) / n), 0.05, 0xf7f4ec);
      const c = at((i + 0.5) / n);
      const m = placeY(c.x, c.y - 0.38, c.z, yaw);
      const hex = FLAGS[(i + st.garlands.length * 2) % FLAGS.length];
      const col = new THREE.Color(hex);
      const P = (y: number, z: number): THREE.Vector3 => V(0, y, z).applyMatrix4(m);
      // losange + queue, deux faces
      for (const s of [-1, 1]) {
        const out = V(s, 0, 0).transformDirection(m);
        k.batch.quad(P(0, 0.5), P(0.24, 0.1), P(0, -0.32), P(-0.24, 0.1), col, out);
        k.batch.tri(P(0, -0.26), P(0.2, -0.54), P(-0.2, -0.54), col, out);
      }
      low = Math.min(low, c.y - 0.62);
    }
    if (road) st.garlands.push(low);
  };
  for (const x of [-58, -98, -126]) garland([x, 25.3], [x, 51.2], 9.4, true);
  garland([-13, -33], [13, -33], 9.4, true);
  garland([-13, -2], [13, -2], 9.4, true);
  garland([-187, 24], [-210.6, 24.8], 6.4, false);
  garland([-185.8, -11], [-185.8, 22], 5.8, false);
  for (const [x, y] of [[-121, 7], [-108.5, 9.6], [-78, 7.2], [-66, 9.8], [-50, 7]] as const) linen(k, placeY(x, ground(x, 57), 57, Math.PI), -4, 4, y, 0.02, rand);

  // mouettes posées sur la sardine : fixes, sur le museau et le quai (le corps bouge sous les autres, qui volent)
  for (const [x, z] of [[PORT.x1 + 2.2, -20], [PORT.x1 + 2.2, -6], [-184.6, 4], [-184.6, 9]] as const) gull(x, QUAY, z, rand() * 6.28);
  return st;
}

/** Remorqueur minuscule, gros pare-battage au nez ; proue vers +Z. */
function tugGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  k.box(0, -0.5, -0.3, 3, 1.5, 5.4, 0xd8402e);
  k.prim('cyl8', 0, 0.25, 2.4, 1.5, 1.5, 1.3, 0xd8402e);
  k.box(0, 0.95, -0.3, 3.15, 0.22, 5.5, 0xf7f4ec);
  k.prim('torus', 0, 0.75, 2.5, 1.5, 1.5, 3.2, 0x2a2a2e, 0, undefined, Math.PI / 2);
  k.box(0, 1.1, 0.2, 2, 1.9, 2.1, 0xf7f4ec);
  k.box(0, 3, 0.2, 2.4, 0.2, 2.6, 0x2f8fd0);
  k.box(0, 1.9, 1.27, 1.7, 0.7, 0.05, 0x3b4450);
  for (const s of [-1, 1]) k.box(s * 1.01, 1.9, 0.2, 0.05, 0.7, 1.4, 0x3b4450);
  // joues gonflées par l'effort
  for (const s of [-1, 1]) k.prim('dome', s * 0.75, 1.42, 1.25, 0.3, 0.3, 0.12, 0xf4a3a0, 0, undefined, Math.PI / 2);
  k.cyl(0, 1.1, -1.5, 0.45, 2.7, 0x2a2a2e);
  k.cyl(0, 3, -1.5, 0.47, 0.4, 0xf2c94c);
  return k.build();
}

/** Grue sur chenilles : pivot au pied avant, flèche vers +Z. */
const TIP = { y: 27, z: 25 } as const;
function craneGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const yellow = 0xf2b52b;
  for (const s of [-1, 1]) k.box(s * 1.7, 0, -2.6, 0.9, 1, 6, 0x3c3f44);
  k.box(0, 0.8, -2.6, 3, 0.7, 4.6, 0x5a5e64);
  k.box(0, 1.5, -2.9, 3.2, 2.3, 4.6, yellow);
  k.box(0, 1.5, -5.8, 3.4, 2, 1.4, 0x3c3f44);
  k.box(1, 1.7, 0, 1.3, 2.3, 1.5, 0xf7f4ec);
  k.box(1, 2.6, 0.77, 1.1, 1, 0.05, 0x3b4450);
  // flèche en treillis
  const a = V(0, 2.4, -0.8);
  const b = V(0, TIP.y, TIP.z);
  const at = (f: number, x: number, y: number): THREE.Vector3 => {
    const w = (1 - f) * 0.9 + 0.28;
    return a.clone().lerp(b, f).add(V(x * w, y * w * 0.72, -y * w * 0.72));
  };
  const N = 9;
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) k.beam(at(0, x, y), at(1, x, y), 0.2, yellow);
  for (let i = 0; i < N; i++) {
    const [f, g] = [i / N, (i + 1) / N];
    k.beam(at(f, -1, -1), at(g, -1, 1), 0.12, yellow);
    k.beam(at(f, 1, 1), at(g, 1, -1), 0.12, yellow);
    k.beam(at(f, -1, 1), at(g, 1, 1), 0.12, yellow);
    k.beam(at(f, 1, -1), at(g, -1, -1), 0.12, yellow);
  }
  // hauban et mât arrière
  k.beam(V(0, 3.6, -3), V(0, 9.5, -5.2), 0.22, yellow);
  k.beam(V(0, 9.5, -5.2), b, 0.07, 0x3c3f44);
  k.beam(V(0, 9.5, -5.2), V(0, 3.2, -6), 0.07, 0x3c3f44);
  return k.build();
}

/** Câble, bouchon rouge et blanc, hameçon géant. Origine au bout de la flèche, longueur 1 = `HOOK` m. */
const HOOK = 13;
function hookGeometry(): THREE.BufferGeometry {
  const k = new PropKit();
  const steel = 0xc9d3da;
  k.beam(V(0, 0, 0), V(0, -HOOK + 4, 0), 0.12, 0x3c3f44);
  k.prim('dome', 0, -HOOK + 7.4, 0, 1.05, 1.3, 1.05, 0xe23b36);
  k.prim('dome', 0, -HOOK + 7.4, 0, 1.05, 1.3, 1.05, 0xffffff, 0, undefined, Math.PI);
  k.prim('torus', 0, -HOOK + 4.3, 0, 0.42, 0.42, 1.5, steel);
  k.beam(V(0, -HOOK + 4, 0), V(0, -HOOK + 1.6, 0), 0.34, steel, true);
  let p = V(0, -HOOK + 1.6, 0);
  for (let i = 1; i <= 8; i++) {
    const w = (i / 8) * Math.PI * 1.08;
    const q = V(0, -HOOK + 1.6 - Math.sin(w) * 1.6, 1.6 * (1 - Math.cos(w)));
    k.beam(p, q, 0.34, steel, true);
    p = q;
  }
  k.prim('cone4', 0, p.y + 0.7, p.z, 0.34, 1.6, 0.34, steel);
  k.beam(p.clone().add(V(0, 0.5, 0)), p.clone().add(V(0, -0.3, -0.75)), 0.2, steel);
  return k.build();
}

/** Pied avant de la grue, sur le quai du museau ; point du dos où l'hameçon s'accroche (m derrière le museau). */
const CRANE = { x: -209, z: -4.5 } as const;
const GRAB = 28;
/** Point d'appui du remorqueur (m derrière le museau), son demi-corps (m). */
const PUSH = 38;
const TUG_NOSE = 3.9;
/** Un effort de grue toutes les 8 s. */
const HAUL = 8;

export function addSardine(track: BuiltTrack, st: SardineStage): SardineInfo {
  const clock: SardineClock = { uT: { value: 0 }, uCalm: { value: 1 }, uFree: { value: 0 } };
  const figures = new SardineFigures(clock);
  let count = 0;
  for (const [lot, list] of st.lots) {
    // mélangée, sauf l'équipe de la corde : éclaircie, la foule reste partout
    const first = lot === 'corde' ? 14 : lot === 'rive' ? 2 : 0;
    const mixed = [...list.slice(0, first), ...list.slice(first).map((who, i) => ({ who, i: (i * 0.618034) % 1 })).sort((a, b) => a.i - b.i).map(({ who }) => who)];
    track.decor.add(figures.build(`marseille:sardine:foule:${lot}`, mixed, first));
    count += list.length;
  }
  const fish = new GiantSardine(track.spline);
  const water = new SardineWater(clock);
  const rand = mulberry32(13);
  const spots: [number, number][] = [];
  // tout autour d'elle, dans l'eau libre
  for (let i = 0; i < 44; i++) spots.push(i % 3 ? [-186 + rand() * 38, -52 + rand() * 60] : [-228 + rand() * 18, -50 + rand() * 30]);
  const hops = hoppers(clock, spots);
  const mat = createToonMaterial({ vertexColors: true });
  const mesh = (g: THREE.BufferGeometry, name: string, shadow = false): THREE.Mesh => {
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.castShadow = shadow;
    return m;
  };
  const tug = mesh(tugGeometry(), 'marseille:sardine:remorqueur');
  const crane = mesh(craneGeometry(), 'marseille:sardine:grue');
  const hook = mesh(hookGeometry(), 'marseille:sardine:hamecon');
  crane.position.set(CRANE.x, CITY_Y + 0.05, CRANE.z);
  crane.rotation.order = 'YXZ';
  hook.rotation.order = 'YXZ';
  const gulls = buildGulls([[SARDINE.x + 2, 17, -20, 9], [SARDINE.x + 6, 20, -44, 13], [-17, 8, -48, 5], [-120, 8, 14, 9]], 4, rand);
  gulls.mesh.name = 'marseille:sardine:gulls';
  track.decor.add(fish.group, water.mesh, hops, tug, crane, hook, gulls.mesh);

  let calmAt = -1;
  let calm = 1;
  track.addUpdater((_dt, now) => {
    if (now < calmAt && now > calmAt - 2) return;
    calmAt = now + 1;
    calm = reducedMotionActive() ? 0.3 : 1;
  });
  const tip = V(0, 0, 0);
  const grab = bodyAt(GRAB / SARDINE.length);
  // tout suit l'horloge de course : figé en pause, identique chez tous les joueurs
  track.updateShow = (raceTime, leadLaps, laps) => {
    const free = releaseAt(leadLaps, laps);
    clock.uT.value = raceTime;
    clock.uCalm.value = calm;
    clock.uFree.value = free;
    fish.show(raceTime, leadLaps, free, calm);
    const s = fish.state;
    const c = Math.cos(s.yaw);
    const si = Math.sin(s.yaw);
    water.show(s);
    // remorqueur : il pousse, recule d'un rien, repousse
    const push = 0.45 * calm * Math.abs(Math.sin(raceTime * 1.9));
    const lx = bodyAt(PUSH / SARDINE.length).w + TUG_NOSE + push + s.swing * 0.12;
    tug.position.set(SARDINE.x + lx * c - PUSH * si, SEA_Y + 0.1 + 0.08 * calm * Math.sin(raceTime * 3.3), SARDINE.z - lx * si - PUSH * c);
    tug.rotation.set((0.07 * Math.sin(raceTime * 1.9) - 0.05) * calm, s.yaw - Math.PI / 2, 0.05 * calm * Math.sin(raceTime * 7), 'YXZ');
    water.uTug.value.copy(tug.position).setY(0);
    // grue : elle tire, et c'est elle qui se soulève ; au dernier tour l'hameçon a lâché
    const gx = SARDINE.x - GRAB * si;
    const gz = SARDINE.z - GRAB * c;
    const u = (((raceTime % HAUL) + HAUL) % HAUL) / HAUL;
    const haul = calm * (1 - free) * (u < 0.7 ? (u / 0.7) ** 2 : u < 0.78 ? 1 - (u - 0.7) / 0.08 : 0);
    crane.rotation.set(0.085 * haul + 0.004 * calm * Math.sin(raceTime * 5), Math.atan2(gx - CRANE.x, gz - CRANE.z), 0);
    tip.set(0, TIP.y, TIP.z).applyEuler(crane.rotation).add(crane.position);
    hook.position.copy(tip);
    const drop = tip.y - (grab.y + grab.h + 0.4) - 5.5 * free;
    hook.scale.set(1, drop / HOOK, 1);
    hook.rotation.set(calm * (0.015 + 0.13 * free) * Math.sin(raceTime * 1.5), crane.rotation.y, calm * 0.1 * free * Math.sin(raceTime * 1.1));
    gulls.update(raceTime);
  };
  track.updateShow(0, 0, 0);
  return { ...st, figures: count, fish, water, tug, crane, hook, hops };
}
