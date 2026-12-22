/**
 * Marseille — décor complet de la « Corniche de la Bonne Mère ».
 *
 * Budget (draw calls) : 1 décor statique fusionné (monuments, quais, pontons, ponts, étals, terrasses,
 * escaliers, linge, gags) + 1 lot doré émissif (Vierge, croix) + 7 InstancedMesh (maisons du Panier ×2,
 * immeubles haussmanniens, villas, platanes, pins parasols, voiliers, pointus → 8) + 1 ferry-boat animé
 * + 1 banderole (navigateur seulement) = 12 maillages.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { mulberry32 } from '../../TrackBuilder';
import { MRS, PropKit, inBox, marseilleMaterial, triCountOf, whiteVertexColors } from './kit';
import {
  haussmannGeometry,
  panierHouseGeometry,
  planeTreeGeometry,
  pointuGeometry,
  sailboatGeometry,
  umbrellaPineGeometry,
  villaGeometry,
} from './instances';
import { AUFFES, CHANNEL, CITY_Y, MARSEILLE, PORT, SEA_Y, coastX } from './layout';
import { calanques, chateauIf, fortSaintJean, frioul, laMajor, mucem, notreDameDeLaGarde, ombriere, reformes, saintNicolas } from './monuments';
import type { MarseilleTerrain, StairBand } from './terrain';
import { FLIGHT_POINTUS, flightSigns } from './flight';

export interface MarseilleDecorInput {
  track: BuiltTrack;
  terrain: MarseilleTerrain;
  /** Ponts : plages d'abscisse [s0, s1] (viaduc des Auffes, pont de la passe). */
  auffes: [number, number];
  passe: [number, number];
  /** Abscisse (m) du pied du tremplin de vol plané. */
  flightRampS: number;
  stairs: StairBand;
}

export interface MarseilleDecor {
  meshes: THREE.Object3D[];
  ferry: THREE.Mesh;
  /** Trajet du ferry-boat (traversée nord-sud du Vieux-Port). */
  ferryPath: { x: number; zMin: number; zMax: number };
  stats: { staticTriangles: number; houses: number; trees: number; boats: number };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();

interface Inst {
  x: number;
  y: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
  color?: number;
}

function instanced(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, list: Inst[], shadow: boolean): THREE.InstancedMesh {
  whiteVertexColors(geo);
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  mesh.name = name;
  list.forEach((it, i) => {
    _e.set(0, it.yaw, 0);
    _q.setFromEuler(_e);
    _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(it.sx, it.sy, it.sz));
    mesh.setMatrixAt(i, _m);
    mesh.setColorAt(i, _c.setHex(it.color ?? 0xffffff));
  });
  mesh.count = list.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** Teintes pastel des façades (multiplient les couleurs de sommets). */
const FACADES = [0xf2c98e, 0xf5d7a8, 0xf0b98a, 0xf6e2b5, 0xe9a97f, 0xf7e9cf, 0xf3cf9c, 0xeec0a8, 0xf8dfa0];
const CREAMS = [0xf3e6c8, 0xefdcb8, 0xf6ecd6, 0xe8d6b0];
const HULLS = [0x2f7fc0, 0xd8402e, 0x2f9a6a, 0xf2c230, 0x2a4f8a, 0xe8e3d6, 0x37a7b8];

export function buildMarseilleDecor(input: MarseilleDecorInput): MarseilleDecor {
  const { track, terrain, stairs } = input;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const rand = mulberry32(1660);
  const k = new PropKit();
  const gold = new PropKit();
  const hAt = (x: number, z: number): number => terrain.heightAt(x, z);
  const trackDist = (x: number, z: number): number => Math.abs(spline.lateralOf(x, z));
  const frame = (s: number): { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3 } => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(((s % L) + L) % L, p, t, r);
    return { p, t, r };
  };
  const inS = (s: number, r: [number, number]): boolean => s >= r[0] && s <= r[1];

  // ------------------------------------------------------------------ Zones interdites au décor générique
  const g = MARSEILLE.garde;
  const blockedCircles: Array<[number, number, number]> = [
    [g.x, g.z, 34],
    [MARSEILLE.major.x, MARSEILLE.major.z, 32],
    [MARSEILLE.reformes.x, MARSEILLE.reformes.z, 28],
    [MARSEILLE.saintNicolas.x, MARSEILLE.saintNicolas.z, 36],
    [-180, -252, 26], // Vieille Charité
  ];
  const blockedBoxes = [
    MARSEILLE.fort,
    MARSEILLE.j4,
    { x0: -20, x1: 20, z0: -90, z1: -36 }, // ombrière
    { x0: MARSEILLE.canebiere.x0 - 4, x1: MARSEILLE.canebiere.x1 + 20, z0: MARSEILLE.canebiere.z - 12, z1: MARSEILLE.canebiere.z + 12 }, // chaussée de la Canebière
  ];
  const occupied: Array<[number, number, number]> = [];
  const free = (x: number, z: number, r: number, margin = 1.5, ignoreStairs = false): boolean => {
    if (trackDist(x, z) < W + margin + r) return false;
    if (!ignoreStairs && x > stairs.x0 - r - 2 && x < stairs.x1 + r + 2 && Math.abs(z - stairs.z) < stairs.half + 1.2 + r) return false;
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] as const) if (terrain.isWater(x + dx, z + dz)) return false;
    for (const [cx, cz, cr] of blockedCircles) if (Math.hypot(x - cx, z - cz) < cr + r) return false;
    for (const b of blockedBoxes) if (inBox(b, x, z, r)) return false;
    for (const [ox, oz, or] of occupied) if (Math.hypot(x - ox, z - oz) < (or + r) * 0.86) return false;
    return true;
  };
  const groundMin = (x: number, z: number, r: number): number =>
    Math.min(hAt(x, z), hAt(x + r, z + r), hAt(x - r, z + r), hAt(x + r, z - r), hAt(x - r, z - r));

  // ------------------------------------------------------------------ Bâtiments (instances)
  const housesA: Inst[] = [];
  const housesB: Inst[] = [];
  const haussmann: Inst[] = [];
  const villas: Inst[] = [];
  const planes: Inst[] = [];
  const pines: Inst[] = [];
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length) % arr.length];

  type Kind = 'panier' | 'haussmann' | 'villa';
  const RADIUS: Record<Kind, number> = { panier: 5.6, haussmann: 8, villa: 6.6 };
  const addBuilding = (kind: Kind, x: number, z: number, yaw: number, scale = 1, margin = 1.5, ignoreStairs = false): boolean => {
    const r = RADIUS[kind] * scale;
    if (!free(x, z, r, margin, ignoreStairs)) return false;
    const y = Math.max(groundMin(x, z, r * 0.7), hAt(x, z) - 3.5) - 0.15;
    occupied.push([x, z, r]);
    if (kind === 'panier') {
      const it: Inst = { x, y, z, yaw, sx: scale, sy: 0.85 + rand() * 0.35, sz: scale, color: pick(FACADES) };
      (rand() < 0.5 ? housesA : housesB).push(it);
    } else if (kind === 'haussmann') {
      haussmann.push({ x, y, z, yaw, sx: scale, sy: 0.9 + rand() * 0.2, sz: scale, color: pick(CREAMS) });
    } else {
      villas.push({ x, y, z, yaw, sx: scale, sy: 1, sz: scale, color: pick([...FACADES, 0xffffff, 0xffffff]) });
    }
    return true;
  };
  /** Rangée le long de la piste (façades vers la route). */
  const rowAlong = (s0: number, s1: number, side: 1 | -1, kind: Kind, setback: number, spacing: number): void => {
    for (let s = s0; s < s1; s += spacing * (0.9 + rand() * 0.25)) {
      const f = frame(s);
      const scale = 0.95 + rand() * 0.15;
      const off = W + setback + RADIUS[kind] * scale + 0.2;
      const x = f.p.x + f.r.x * side * off;
      const z = f.p.z + f.r.z * side * off;
      const yaw = Math.atan2(-f.r.x * side, -f.r.z * side);
      addBuilding(kind, x, z, yaw, scale, setback);
    }
  };
  /** Semis libre dans une zone rectangulaire (orientation sur une grille de rues). */
  const scatter = (kind: Kind, x0: number, x1: number, z0: number, z1: number, n: number, yaw0 = 0, scale = 1): void => {
    let placed = 0;
    for (let tries = 0; tries < n * 6 && placed < n; tries++) {
      const x = x0 + rand() * (x1 - x0);
      const z = z0 + rand() * (z1 - z0);
      const yaw = yaw0 + Math.floor(rand() * 4) * (Math.PI / 2);
      if (addBuilding(kind, x, z, yaw, scale * (0.9 + rand() * 0.25), 3)) placed++;
    }
  };

  const sAt = (x: number, z: number): number => spline.project(_p.set(x, 0, z)).t * L;
  // Quai des Belges (côté est, terrasses entre deux) et Rive-Neuve (côté sud) : immeubles crème
  const sBelges0 = sAt(0, -40);
  rowAlong(sAt(-50, 38), sAt(-150, 38), -1, 'haussmann', 11, 15);
  rowAlong(sBelges0 + 40, sBelges0 + 52, -1, 'haussmann', 14, 14);
  // Panier : rues bordées de maisons pastel (les deux côtés), boucle comprise
  const sPanier0 = sAt(-330, -140);
  const sPanier1 = sAt(-40, -140);
  rowAlong(sPanier0 + 10, sPanier1, 1, 'panier', 1.5, 9.5);
  rowAlong(sPanier0 + 10, sPanier1, -1, 'panier', 1.5, 9.5);
  // Montée de la Bonne Mère et Corniche : villas
  rowAlong(sAt(-202, 90), sAt(-130, 200), 1, 'villa', 3, 16);
  rowAlong(sAt(-360, 180), sAt(-360, 30), -1, 'villa', 11, 18);
  // Façades du quai du Port (nord du bassin, face au port) et rue du Panier (au-dessus)
  for (let x = -176; x < -26; x += 13.5) {
    addBuilding('haussmann', x, PORT.z0 - 18, 0, 1, 0);
  }
  // Escalier du raccourci : maisons serrées des deux côtés, façades vers les marches
  for (let x = stairs.x0 + 12; x < stairs.x1 - 10; x += 9.2) {
    addBuilding('panier', x, stairs.z - stairs.half - 6.4, 0, 1, 2, true);
    addBuilding('panier', x + 3, stairs.z + stairs.half + 6.4, Math.PI, 1, 2, true);
  }
  // Ville dense : Panier, Canebière, quartiers est, colline
  const cb = MARSEILLE.canebiere;
  for (let x = cb.x0 + 8; x < cb.x1; x += 13) {
    addBuilding('haussmann', x, cb.z - cb.half - 6, 0, 1, 2);
    addBuilding('haussmann', x, cb.z + cb.half + 6, Math.PI, 1, 2);
  }
  scatter('panier', -330, -20, -330, -150, 70);
  scatter('haussmann', 30, 520, -360, 340, 64);
  scatter('haussmann', -150, 30, 70, 330, 26);
  scatter('villa', -340, -150, 60, 400, 40, 0.3);
  scatter('villa', -150, 60, 330, 520, 24, -0.2);

  // ------------------------------------------------------------------ Arbres
  const addTree = (list: Inst[], x: number, z: number, scale: number, r = 2.5): boolean => {
    if (!free(x, z, r, 1)) return false;
    occupied.push([x, z, r * 0.6]);
    list.push({ x, y: hAt(x, z) - 0.2, z, yaw: rand() * Math.PI * 2, sx: scale, sy: scale * (0.9 + rand() * 0.2), sz: scale });
    return true;
  };
  for (let x = cb.x0 + 4; x < cb.x1; x += 14) {
    addTree(planes, x, cb.z - cb.half + 2.5, 1, 1.2);
    addTree(planes, x + 7, cb.z + cb.half - 2.5, 1, 1.2);
  }
  for (let z = 30; z < 70; z += 13) addTree(planes, 26, z, 1, 1.2);
  for (let i = 0, tries = 0; i < 90 && tries < 900; tries++) {
    const x = -360 + rand() * 330;
    const z = 60 + rand() * 330;
    if (hAt(x, z) < 4) continue;
    if (addTree(pines, x, z, 0.9 + rand() * 0.5, 3)) i++;
  }
  for (let i = 0, tries = 0; i < 26 && tries < 300; tries++) {
    const x = -345 + rand() * 30;
    const z = -40 + rand() * 230;
    if (addTree(pines, x, z, 0.9 + rand() * 0.4, 3)) i++;
  }

  // ------------------------------------------------------------------ Monuments
  notreDameDeLaGarde(k, gold, MARSEILLE.garde.y);
  const fortY = Math.max(CITY_Y, hAt((MARSEILLE.fort.x0 + MARSEILLE.fort.x1) / 2, (MARSEILLE.fort.z0 + MARSEILLE.fort.z1) / 2));
  const fortTop = fortSaintJean(k, fortY);
  mucem(k, fortTop + 1);
  laMajor(k, hAt(MARSEILLE.major.x, MARSEILLE.major.z) - 0.3);
  ombriere(k, 0);
  reformes(k, CITY_Y);
  chateauIf(k);
  frioul(k);
  saintNicolas(k, hAt(MARSEILLE.saintNicolas.x, MARSEILLE.saintNicolas.z));
  calanques(k, coastX);
  // Vieille Charité (chapelle à coupole ovale au cœur du Panier)
  {
    const cx = -180;
    const cz = -252;
    const y = groundMin(cx, cz, 18) - 0.2;
    for (const [dx, dz, sx, sz] of [[0, -16, 34, 4], [0, 16, 34, 4], [-15, 0, 4, 28], [15, 0, 4, 28]] as const) k.box(cx + dx, y - 3, cz + dz, sx, 14, sz, 0xe6b89a);
    k.prim('cyl8', cx, y + 3.5, cz, 6.5, 13, 5, 0xecc8ad);
    k.prim('dome', cx, y + 10, cz, 6.5, 5.5, 5, 0xd9a68a);
  }

  // ------------------------------------------------------------------ Vieux-Port : quais, pontons, bateaux
  const quaySlab = (x0: number, x1: number, z0: number, z1: number): void => {
    const xm = (x0 + x1) / 2;
    const zm = (z0 + z1) / 2;
    const y = Math.max(CITY_Y + 0.05, Math.min(hAt(xm, zm), 1.2));
    k.box(xm, SEA_Y - 1.5, zm, x1 - x0, y - SEA_Y + 1.5, z1 - z0, MRS.quay);
    k.box(xm, y, zm, x1 - x0 + 0.1, 0.12, z1 - z0 + 0.1, MRS.quayEdge);
  };
  // pourtour du bassin
  for (let x = PORT.x0; x < PORT.x1; x += 12) {
    quaySlab(x, Math.min(PORT.x1, x + 12), PORT.z0 - 9, PORT.z0);
    quaySlab(x, Math.min(PORT.x1, x + 12), PORT.z1, PORT.z1 + 3.2);
  }
  for (let z = PORT.z0; z < PORT.z1; z += 12) quaySlab(PORT.x1, PORT.x1 + 6.8, z, Math.min(PORT.z1, z + 12));
  // rives de la passe (jusqu'au pied de la Corniche)
  for (let x = -335; x < CHANNEL.x1; x += 12) {
    quaySlab(x, x + 12, CHANNEL.z0 - 6, CHANNEL.z0);
    quaySlab(x, x + 12, CHANNEL.z1, CHANNEL.z1 + 6);
  }
  // pontons + bateaux (la voie du ferry, x ≈ −108, reste libre)
  const boats: Inst[] = [];
  const pointus: Inst[] = [];
  const ferryX = -108;
  const pontoon = (x: number, z0: number, z1: number): void => {
    k.box(x, SEA_Y - 0.4, (z0 + z1) / 2, 2.2, 0.9, Math.abs(z1 - z0), 0x9b8466);
    const dir = Math.sign(z1 - z0);
    for (let z = z0 + dir * 5; dir > 0 ? z < z1 - 2 : z > z1 + 2; z += dir * 4.4) {
      for (const side of [-1, 1]) {
        if (rand() < 0.12) continue;
        const bx = x + side * 5.4;
        if (Math.abs(bx - ferryX) < 9) continue;
        boats.push({ x: bx, y: SEA_Y, z, yaw: side > 0 ? Math.PI / 2 : -Math.PI / 2, sx: 0.85 + rand() * 0.3, sy: 0.8 + rand() * 0.45, sz: 0.85 + rand() * 0.3 });
      }
    }
  };
  for (const x of [-172, -150, -128, -86, -64, -42]) pontoon(x, PORT.z1, PORT.z1 - 34);
  for (const x of [-166, -140, -80, -54, -30]) pontoon(x, PORT.z0, PORT.z0 + 28);
  // pointus le long du quai des Belges (devant les poissonniers) et dans le Vallon des Auffes
  for (let z = PORT.z0 + 8; z < PORT.z1 - 6; z += 6.5) {
    if (rand() < 0.25) continue;
    pointus.push({ x: PORT.x1 - 3.2, y: SEA_Y, z, yaw: Math.PI / 2 + (rand() - 0.5) * 0.2, sx: 1, sy: 1, sz: 1, color: pick(HULLS) });
  }
  for (let i = 0; i < 9; i++) {
    const x = AUFFES.x1 - 4 - (i % 3) * 4.5;
    const z = AUFFES.z0 + 5 + Math.floor(i / 3) * 9.5;
    if (trackDist(x, z) < W + 1) continue;
    pointus.push({ x, y: SEA_Y, z, yaw: Math.PI / 2 + (rand() - 0.5) * 0.4, sx: 1, sy: 1, sz: 1, color: pick(HULLS) });
  }

  FLIGHT_POINTUS.forEach(([x, z, yaw], i) => pointus.push({ x, y: SEA_Y, z, yaw, sx: 1, sy: 1, sz: 1, color: HULLS[i % HULLS.length] }));

  // ------------------------------------------------------------------ Ponts : viaduc des Auffes, pont de la passe
  const bridge = (range: [number, number], arches: number, stone: boolean): void => {
    const [s0, s1] = range;
    const n = Math.ceil((s1 - s0) / 3);
    for (let i = 0; i < n; i++) {
      const sa = s0 + ((s1 - s0) * i) / n;
      const sb = s0 + ((s1 - s0) * (i + 1)) / n;
      const fa = frame(sa);
      const fb = frame(sb);
      const ya = spline.surfaceY(sa, 0);
      const yb = spline.surfaceY(sb, 0);
      const mid = fa.p.clone().lerp(fb.p, 0.5);
      const yaw = Math.atan2(fb.p.x - fa.p.x, fb.p.z - fa.p.z);
      const len = fa.p.distanceTo(fb.p) + 0.05;
      const ym = (ya + yb) / 2;
      // tablier (sous la chaussée) + corniches latérales
      k.prim('box', mid.x, ym - 1.0, mid.z, 2 * (W + 0.6), 1.9, len, stone ? MRS.limestone : 0xe9eef1, yaw);
      k.prim('box', mid.x, ym - 2.2, mid.z, 2 * (W - 1.5), 0.6, len, stone ? MRS.limestoneShade : MRS.navy, yaw);
    }
    // piles / arches
    for (let a = 0; a <= arches; a++) {
      const s = s0 + 4 + ((s1 - s0 - 8) * a) / arches;
      const f = frame(s);
      const y = spline.surfaceY(s, 0);
      const yaw = Math.atan2(f.t.x, f.t.z);
      if (stone) {
        k.prim('box', f.p.x, (y - 2 + SEA_Y - 3) / 2, f.p.z, 2 * W, y - SEA_Y + 1, 3, MRS.limestoneShade, yaw);
        if (a < arches) {
          const sm = s + (s1 - s0 - 8) / arches / 2;
          const fm = frame(sm);
          const ym = spline.surfaceY(sm, 0);
          const span = (s1 - s0 - 8) / arches;
          // voûte (demi-cylindre couché, en travers de la route)
          k.prim('cyl8', fm.p.x, ym - 2.2 - span * 0.5, fm.p.z, span * 0.5, 2 * W - 0.6, span * 0.5, MRS.limestone, yaw, undefined, 0, Math.PI / 2);
        }
      } else {
        for (const sd of [-1, 1]) {
          k.prim('cyl8', f.p.x + f.r.x * sd * (W - 3), (y - 2.5 + SEA_Y - 3) / 2, f.p.z + f.r.z * sd * (W - 3), 1.1, y - SEA_Y + 0.5, 1.1, 0xdfe5e8, yaw);
        }
      }
    }
  };
  bridge(input.auffes, 5, true);
  bridge(input.passe, 2, false);
  // Cabanons du Vallon des Auffes
  {
    const cols = [0xf2c98e, 0xe9a97f, 0xf6e2b5, 0xf7f4ec, 0x9cc7d8, 0xf0b98a];
    let i = 0;
    for (const z of [AUFFES.z0 - 6, AUFFES.z1 + 6]) {
      for (let x = AUFFES.x1 + 4; x > -347; x -= 6.5) {
        if (!free(x, z, 3, 0.5)) continue;
        const y = groundMin(x, z, 3) - 0.1;
        k.box(x, y - 2, z, 5.6, 6.2, 5.4, cols[i++ % cols.length]);
        k.gable(new THREE.Matrix4(), x, y + 4.2, z, 5.9, 1.4, 5.8, MRS.terracotta);
      }
    }
    // quais de la crique
    k.box(AUFFES.x1 + 3, SEA_Y - 1, (AUFFES.z0 + AUFFES.z1) / 2, 6, 1.9, AUFFES.z1 - AUFFES.z0, MRS.quay);
  }

  // ------------------------------------------------------------------ Vol plané : portique, réception
  flightSigns(k, gold, spline, input.flightRampS, hAt);

  // ------------------------------------------------------------------ Corniche : le « plus long banc du monde »
  {
    const sN = sAt(-360, 20);
    const sS = sAt(-360, 180);
    for (let s = sS; s < sN; s += 6) {
      if (inS(s, input.auffes) || inS(s + 6, input.auffes)) continue;
      const fa = frame(s);
      const fb = frame(s + 6);
      const side = -1; // côté mer (ouest = gauche en remontant vers le nord)
      for (const [off, y0, y1, th, col] of [
        [W + 1.5, -2.6, -0.45, 0.9, MRS.white],
        [W + 2.0, -0.45, 0.35, 0.15, MRS.white],
      ] as const) {
        const ax = fa.p.x + fa.r.x * side * off;
        const az = fa.p.z + fa.r.z * side * off;
        const bx = fb.p.x + fb.r.x * side * off;
        const bz = fb.p.z + fb.r.z * side * off;
        const ym = (spline.surfaceY(s, -W) + spline.surfaceY(s + 6, -W)) / 2;
        const yaw = Math.atan2(bx - ax, bz - az);
        const len = Math.hypot(bx - ax, bz - az) + 0.05;
        k.prim('box', (ax + bx) / 2, ym + (y0 + y1) / 2, (az + bz) / 2, th, y1 - y0, len, col, yaw);
      }
    }
  }

  // ------------------------------------------------------------------ Escalier du Panier (raccourci)
  {
    const n = Math.floor((stairs.x1 - stairs.x0) / 1.5);
    const y = (x: number): number => stairs.y0 + ((stairs.y1 - stairs.y0) * (x - stairs.x0)) / (stairs.x1 - stairs.x0);
    for (let i = 0; i < n; i++) {
      const x = stairs.x0 + i * 1.5 + 0.75;
      if (trackDist(x, stairs.z) < W + 0.6) continue;
      // nez de marche (bande sombre) — les marches « descendent » vers l'est
      k.prim('box', x + 0.55, y(x) - 0.02, stairs.z, 0.35, 0.18, 2 * stairs.half - 0.4, i % 2 ? 0xc9b896 : 0xbfae8c);
    }
    // rampes / murets latéraux + lampadaires, linge entre les façades
    for (let x = stairs.x0 + 6; x < stairs.x1 - 4; x += 4) {
      if (trackDist(x, stairs.z) < W + 1.5) continue;
      for (const sd of [-1, 1]) k.box(x, y(x) - 0.4, stairs.z + sd * (stairs.half + 0.4), 4.05, 1.2, 0.5, 0xd8c4a0);
    }
    const clothes = [0xffffff, 0xe63946, 0x2f8fd0, 0xf2c230, 0x7fbf6a, 0xf5a3c7, 0xffffff];
    for (let x = stairs.x0 + 16; x < stairs.x1 - 10; x += 14) {
      const yy = y(x) + 7.5;
      k.box(x, yy, stairs.z, 0.05, 0.05, 2 * stairs.half + 10, MRS.black);
      for (let j = 0; j < 6; j++) {
        const z = stairs.z - stairs.half - 3 + j * ((2 * stairs.half + 6) / 5);
        k.box(x, yy - 0.75, z, 0.06, 1.1 + (j % 2) * 0.4, 0.9, clothes[(j + Math.abs(Math.round(x))) % clothes.length]);
      }
    }
  }
  // Linge au-dessus de la route dans la boucle du Panier
  {
    const clothes = [0xffffff, 0xe63946, 0x2f8fd0, 0xf2c230, 0xf5a3c7];
    const sLoop0 = sAt(-228, -175);
    for (let s = sLoop0; s < sLoop0 + 130; s += 24) {
      const f = frame(s);
      const y = spline.surfaceY(s, 0) + 8.5;
      const yaw = Math.atan2(f.t.x, f.t.z);
      k.prim('box', f.p.x, y, f.p.z, 2 * W + 6, 0.05, 0.05, MRS.black, yaw);
      for (let j = 0; j < 7; j++) {
        const lat = -W + 1 + j * ((2 * W - 2) / 6);
        k.prim('box', f.p.x + f.r.x * lat, y - 0.7, f.p.z + f.r.z * lat, 0.9, 1.2, 0.06, clothes[j % clothes.length], yaw);
      }
    }
  }

  // ------------------------------------------------------------------ Quai des Belges : poissonniers ; terrasses
  {
    // étals (côté eau, entre le muret et le quai)
    for (let z = -30; z < 16; z += 7.5) {
      const x = -15.3;
      const y = CITY_Y + 0.1;
      k.box(x, y, z, 1.6, 0.9, 2.6, 0xdfe7ea);
      k.box(x, y + 0.9, z, 1.4, 0.15, 2.4, 0x9fd0e6); // glace
      for (let j = 0; j < 4; j++) k.prim('box', x - 0.3 + (j % 2) * 0.6, y + 1.1, z - 0.8 + j * 0.5, 0.35, 0.12, 0.9, MRS.sardine, 0.3 * (j - 1.5));
      k.cyl(x + 0.9, y, z, 0.05, 2.6, MRS.steel);
      k.cone(x + 0.9, y + 2.6, z, 1.7, 0.7, j0(z) ? MRS.azure : MRS.white);
    }
    // terrasses (tables, parasols, verres jaunes + carafe : l'apéritif anisé, sans marque)
    const table = (x: number, z: number, parasol: number): void => {
      const y = hAt(x, z) + 0.02;
      k.cyl(x, y, z, 0.08, 0.75, MRS.black);
      k.cyl(x, y + 0.75, z, 0.5, 0.06, MRS.white);
      for (const [dx, dz] of [[0.75, 0], [-0.75, 0]] as const) k.box(x + dx, y, z + dz, 0.45, 0.45, 0.45, 0x9a6b3e);
      k.cyl(x - 0.2, y + 0.81, z + 0.1, 0.07, 0.22, MRS.pastis, undefined, 6);
      k.cyl(x + 0.18, y + 0.81, z - 0.12, 0.07, 0.22, MRS.pastis, undefined, 6);
      k.cyl(x + 0.05, y + 0.81, z + 0.25, 0.1, 0.3, 0xcfe6ee, undefined, 6);
      k.cyl(x, y, z, 0.05, 2.5, MRS.white);
      k.cone(x, y + 2.5, z, 1.6, 0.6, parasol);
    };
    for (let z = 4; z < 26; z += 4.5) table(15.5, z, z % 9 < 4.5 ? MRS.white : MRS.red);
    for (let x = -146; x < -40; x += 5.5) {
      if (Math.abs(x + 98) < 8) continue; // bouillabaisse
      table(x, 53.5, x % 11 < 5.5 ? MRS.azure : MRS.white);
    }
    // Gag : la bouillabaisse géante (chaudron, queues de poissons)
    const bx = -98;
    const bz = 55;
    const by = hAt(bx, bz);
    k.cyl(bx, by, bz, 2.2, 2.2, MRS.black);
    k.cyl(bx, by + 2.1, bz, 2.0, 0.12, 0xe07a2e);
    for (let j = 0; j < 5; j++) {
      const a = j * 1.3;
      k.prim('cone4', bx + Math.cos(a) * 1.1, by + 2.7, bz + Math.sin(a) * 1.1, 0.35, 0.9, 0.12, j % 2 ? MRS.red : MRS.sardine, a, undefined, 0, 0.4);
    }
    k.cyl(bx - 2.4, by, bz, 0.5, 0.8, 0x6b6b6b); // feu
    k.cone(bx - 2.4, by + 0.8, bz, 0.45, 0.9, 0xf28c28);
  }

  // ------------------------------------------------------------------ Gags et détails locaux
  {
    // Pétanque sur le bord de piste (Rive-Neuve) : terrain sablé, joueurs à béret, boules, cochonnet
    const px = -125;
    const pz = 60;
    const py = hAt(px, pz);
    k.box(px, py - 0.25, pz, 16, 0.32, 5, MRS.sand);
    for (const [dx, dz, c] of [[-6, -1, 0x2f8fd0], [-5.2, 1.2, 0xf7f4ec], [6.2, 0.4, 0xe63946]] as const) {
      k.cyl(px + dx, py, pz + dz, 0.38, 1.15, 0x3a3e45); // jambes
      k.cyl(px + dx, py + 1.15, pz + dz, 0.45, 0.75, c); // maillot
      k.prim('dome', px + dx, py + 1.9, pz + dz, 0.3, 0.32, 0.3, 0xe0b48f);
      k.cyl(px + dx, py + 2.18, pz + dz, 0.34, 0.08, MRS.black); // béret
    }
    for (const [dx, dz] of [[1.2, 0.3], [2.1, -0.6], [1.6, 1.0], [-0.4, 0.4]] as const) k.prim('dome', px + dx, py + 0.06, pz + dz, 0.2, 0.2, 0.2, 0x9aa3ab);
    k.prim('dome', px + 1.4, py + 0.06, pz - 0.1, 0.08, 0.08, 0.08, 0xd9a43a);
    // Savonnerie (Panier) : pyramide de cubes de savon olive et crème + store
    const sx0 = -284;
    const sz0 = -160;
    const sy = hAt(sx0, sz0);
    let n = 0;
    for (let lvl = 0; lvl < 4; lvl++) {
      for (let i = 0; i < 4 - lvl; i++) {
        k.box(sx0 - 3 + i * 1.75 + lvl * 0.87, sy + lvl * 1.6, sz0, 1.6, 1.6, 1.6, n++ % 2 ? MRS.soap : MRS.soapCream);
      }
    }
    k.prim('box', sx0 + 0.5, sy + 5.2, sz0 - 1.2, 8, 0.12, 2.6, MRS.shutterGreen, 0, undefined, 0.3);
    // Four à navettes (biscuits en forme de barque), sortie du Panier
    const nx = -64;
    const nz = -158;
    const ny = hAt(nx, nz);
    k.box(nx, ny, nz - 2, 7, 3.2, 3, 0xe9d2a8);
    for (let i = 0; i < 3; i++) {
      const y = ny + 3.4 + i * 0.9;
      k.prim('box', nx - 1.4 + i * 1.4, y, nz - 2, 1.0, 0.7, 2.6, 0xd6924a, 0.2 * i);
      k.prim('cone4', nx - 1.4 + i * 1.4, y, nz - 2 + 1.7, 0.5, 0.9, 0.36, 0xd6924a, 0, undefined, Math.PI / 2);
      k.prim('cone4', nx - 1.4 + i * 1.4, y, nz - 2 - 1.7, 0.5, 0.9, 0.36, 0xd6924a, 0, undefined, -Math.PI / 2);
    }
    // Gag : la sardine qui a bouché le port (posée en travers de la passe)
    const fx = -236;
    const fz = (CHANNEL.z0 + CHANNEL.z1) / 2;
    const segs = [4.6, 6.6, 7.4, 7.0, 5.8, 4.0, 2.4];
    for (let i = 0; i < segs.length; i++) {
      const z = fz - 15 + i * 4.6;
      const r = segs[i];
      k.prim('cyl8', fx, SEA_Y + r * 0.55, z, r * 0.55, 4.8, r, MRS.sardine, 0, undefined, Math.PI / 2);
      k.prim('cyl8', fx, SEA_Y + r * 0.2, z, r * 0.5, 4.85, r * 0.75, MRS.sardineBelly, 0, undefined, Math.PI / 2);
      k.prim('cyl8', fx, SEA_Y + r * 0.62, z, r * 0.42, 4.9, r * 0.9, 0x3f78a8, 0, undefined, Math.PI / 2);
    }
    k.prim('cone4', fx, SEA_Y + 3.2, fz + 19.5, 0.6, 7, 7.5, 0x3f78a8, Math.PI / 4, undefined, Math.PI / 2);
    for (const sd of [-1, 1]) {
      k.prim('dome', fx + sd * 2.45, SEA_Y + 3.2, fz - 13.4, 1.1, 0.35, 1.1, MRS.white, 0, undefined, 0, -sd * Math.PI / 2);
      k.prim('dome', fx + sd * 2.7, SEA_Y + 3.2, fz - 13.4, 0.55, 0.25, 0.55, MRS.black, 0, undefined, 0, -sd * Math.PI / 2);
    }
    // Lampadaires du Vieux-Port
    for (let x = -170; x < -30; x += 22) {
      k.cyl(x, CITY_Y, PORT.z1 + 1.6, 0.09, 4.6, MRS.black);
      k.box(x, CITY_Y + 4.6, PORT.z1 + 1.6, 0.5, 0.5, 0.5, 0xffe7a8);
    }
    // Canebière : chaussée sombre, trottoirs, tramway
    const yC = CITY_Y + 0.04;
    k.box((cb.x0 + cb.x1) / 2 + 10, yC - 0.3, cb.z, cb.x1 - cb.x0 + 20, 0.34, 2 * cb.half - 8, 0x6e6a66);
    for (let x = cb.x0 + 8; x < cb.x1 + 10; x += 6) k.box(x, yC + 0.01, cb.z, 3, 0.04, 0.25, 0xf2f0ea);
    k.box(140, yC, cb.z + 3.5, 30, 3.4, 2.6, 0x3a77a8);
    k.box(140, yC + 3.4, cb.z + 3.5, 29, 0.4, 2.4, MRS.white);
  }

  // ------------------------------------------------------------------ Banderole de la montée : poteaux
  const bannerPos = new THREE.Vector3(-130 + W + 4, 0, 176);
  const bannerYaw = -2.3;
  {
    bannerPos.y = hAt(bannerPos.x, bannerPos.z) + 0.6;
    const ax = Math.cos(bannerYaw);
    const az = -Math.sin(bannerYaw);
    for (const sd of [-1, 1]) {
      const x = bannerPos.x + ax * sd * 11.2;
      const z = bannerPos.z + az * sd * 11.2;
      const y0 = Math.min(hAt(x, z), bannerPos.y) - 1;
      k.cyl(x, y0, z, 0.14, bannerPos.y + 3.2 - y0, MRS.steel);
    }
  }

  // ------------------------------------------------------------------ Ferry-boat (animé)
  const ferryGeo = (() => {
    const fk = new PropKit();
    fk.box(0, -0.6, 0, 6, 1.4, 12, MRS.white);
    fk.box(0, 0.8, 0, 6.1, 0.35, 12.1, 0x3a77a8);
    fk.box(0, 1.15, 0, 4.2, 2.2, 6, MRS.white);
    fk.box(0, 3.35, 0, 4.6, 0.25, 6.6, 0x3a77a8);
    for (const z of [-2.3, -0.8, 0.8, 2.3]) for (const sd of [-1, 1]) fk.box(sd * 2.11, 2, z, 0.04, 0.9, 1, MRS.window);
    fk.cyl(0, 3.6, 0, 0.3, 1.8, MRS.red);
    return fk.build();
  })();
  const ferry = new THREE.Mesh(ferryGeo, marseilleMaterial());
  ferry.name = 'marseille:ferry';
  ferry.castShadow = true;
  ferry.position.set(ferryX, SEA_Y + 0.4, PORT.z1 - 12);

  // ------------------------------------------------------------------ Assemblage
  const statics = new THREE.Mesh(k.build(), marseilleMaterial());
  statics.name = 'marseille:static';
  statics.castShadow = true;
  statics.receiveShadow = true;
  const goldMat = marseilleMaterial({ emissive: new THREE.Color(0xb07a10), emissiveIntensity: 0.55 });
  const goldMesh = new THREE.Mesh(gold.build(), goldMat);
  goldMesh.name = 'marseille:gold';
  goldMesh.castShadow = true;

  const mat = marseilleMaterial();
  const meshes: THREE.Object3D[] = [
    statics,
    goldMesh,
    ferry,
    instanced('marseille:housesGreen', panierHouseGeometry(4, MRS.shutterGreen, null), mat, housesA, true),
    instanced('marseille:housesBlue', panierHouseGeometry(3, MRS.shutterBlue, MRS.red), mat, housesB, true),
    instanced('marseille:haussmann', haussmannGeometry(), mat, haussmann, true),
    instanced('marseille:villas', villaGeometry(), mat, villas, true),
    instanced('marseille:planes', planeTreeGeometry(), mat, planes, true),
    instanced('marseille:pines', umbrellaPineGeometry(), mat, pines, true),
    instanced('marseille:sailboats', sailboatGeometry(), mat, boats, false),
    instanced('marseille:pointus', pointuGeometry(), mat, pointus, false),
  ];

  const banner = bonneMereBanner(bannerPos, bannerYaw);
  if (banner) meshes.push(banner);

  return {
    meshes,
    ferry,
    ferryPath: { x: ferryX, zMin: PORT.z0 + 9, zMax: PORT.z1 - 9 },
    stats: {
      staticTriangles: triCountOf(statics.geometry),
      houses: housesA.length + housesB.length + haussmann.length + villas.length,
      trees: planes.length + pines.length,
      boats: boats.length + pointus.length,
    },
  };
}

function j0(z: number): boolean {
  return Math.round(z / 7.5) % 2 === 0;
}

/**
 * Banderole « La Bonne Mère te regarde » sur le mur de soutènement de la 2e épingle (texte : canvas,
 * navigateur uniquement ; absente sous Node). Le miroir ré-inverse automatiquement les textes canvas.
 */
function bonneMereBanner(pos: THREE.Vector3, yaw: number): THREE.Mesh | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 128;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#f7f4ec';
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#2f8fd0';
  g.fillRect(0, 0, 1024, 14);
  g.fillRect(0, 114, 1024, 14);
  g.fillStyle = '#1d4f7c';
  g.font = 'bold 66px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('LA BONNE MÈRE TE REGARDE', 512, 66);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(22, 2.75);
  const mat = new THREE.MeshToonMaterial({ map: tex, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'marseille:banner';
  mesh.position.set(pos.x, pos.y + 1.6, pos.z);
  mesh.rotation.y = yaw;
  return mesh;
}
