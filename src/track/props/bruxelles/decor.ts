/**
 * Bruxelles — décor complet du « Rallye de la Grand-Place ».
 *
 * Budget (draw calls) : 1 décor statique fusionné (monuments, Grand-Place, Galeries, Mont des Arts,
 * Cinquantenaire, Atomium, friterie, fresques…) + 1 couche de sol (pavages, pelouses, bassins) +
 * 5 InstancedMesh (maisons à pignons, arbres, réverbères, drapeaux européens, potelets) = 7 maillages.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { GeometryBatch, createToonMaterial, mulberry32 } from '../../TrackBuilder';
import { BXP, PropKit, placeY, triCountOf, whiteVertexColors } from './kit';
import { BXL } from './layout';
import {
  atomium,
  berlaymont,
  carillon,
  cinquantenaire,
  euFlag,
  guildHouse,
  kingHouse,
  mannekenPis,
  palaisJustice,
  placeRoyaleChurch,
  townHall,
} from './monuments';

export interface BruxellesDecorInput {
  track: BuiltTrack;
  groundY: number;
  upperY: number;
  /** Couloir du raccourci (axe x, de z0 = entrée à z1 = sortie). */
  corridor: { x: number; z0: number; z1: number; half: number };
  /** Abscisses de la montée du Mont des Arts. */
  mont: [number, number];
}

export interface BruxellesDecor {
  /** Centres des sphères de l'Atomium (monde) et rayon. */
  atomium: { centers: THREE.Vector3[]; radius: number; top: number };
  /** Galerie couverte : étendue z de la verrière. */
  gallery: { z0: number; z1: number; roofY: number };
  stats: { staticTriangles: number; houses: number; trees: number; lamps: number; flags: number };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

function setInstance(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz = sx): void {
  _e.set(0, yaw, 0);
  _q.setFromEuler(_e);
  _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  mesh.setMatrixAt(i, _m);
}

type Rect = [number, number, number, number]; // x0, x1, z0, z1
type Circle = [number, number, number];
const inRect = (r: Rect, x: number, z: number, m = 0): boolean => x >= r[0] - m && x <= r[1] + m && z >= r[2] - m && z <= r[3] + m;

export function buildBruxellesDecor(input: BruxellesDecorInput): BruxellesDecor {
  const { track, groundY, upperY } = input;
  const spline = track.spline;
  const L = track.length;
  const W = track.wallHalfWidth;
  const emb = spline.embankmentWidth;
  const rand = mulberry32(1958);
  const k = new PropKit();
  const ground = new GeometryBatch();
  const tY = (x: number, z: number): number => spline.terrainHeight(x, z);
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const cor = input.corridor;
  const plazaY = -0.05;
  /** Emprises réservées (décor spécial) : exclues du placement des maisons. */
  const reserved: Circle[] = [];

  // Échantillons de la ligne centrale (tests de dégagement du décor)
  const cx: number[] = [];
  const cz: number[] = [];
  {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    for (let s = 0; s < L; s += 3) {
      spline.frameAt(s, p, t, r);
      cx.push(p.x);
      cz.push(p.z);
    }
  }
  const trackDist = (x: number, z: number): number => {
    let best = Infinity;
    for (let i = 0; i < cx.length; i++) {
      const d = (cx[i] - x) ** 2 + (cz[i] - z) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  const frame = (s: number): { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3 } => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(s, p, t, r);
    return { p, t, r };
  };
  const sAt = (x: number, z: number): number => spline.project(_p.set(x, 0, z)).t * L;
  /** Point au bord de la route (latéral signé) à l'abscisse s ; orienté vers la route. */
  const roadside = (s: number, lat: number): { x: number; y: number; z: number; yaw: number } => {
    const f = frame(s);
    const q = f.p.clone().addScaledVector(f.r, lat);
    const toRoad = f.r.clone().multiplyScalar(-Math.sign(lat));
    return { x: q.x, y: tY(q.x, q.z), z: q.z, yaw: Math.atan2(toRoad.x, toRoad.z) };
  };

  // =====================================================================================
  // Sol : dalles de la Grand-Place, pelouses (Mont des Arts, Cinquantenaire, Heysel), bassins
  // =====================================================================================
  const flatQuad = (ax: number, az: number, bx: number, bz: number, y: number, color: number): void => {
    ground.quad(new THREE.Vector3(ax, y, az), new THREE.Vector3(bx, y, az), new THREE.Vector3(bx, y, bz), new THREE.Vector3(ax, y, bz), C(color), UP);
  };
  const disc = (x: number, z: number, r: number, y: number, color: number, n = 16): void => {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      ground.tri(
        new THREE.Vector3(x, y, z),
        new THREE.Vector3(x + Math.cos(a0) * r, y, z + Math.sin(a0) * r),
        new THREE.Vector3(x + Math.cos(a1) * r, y, z + Math.sin(a1) * r),
        C(color),
        UP,
      );
    }
  };
  const sq = BXL.square;
  // Grand-Place : socle pavé (masque le talus) + motif de dalles claires en losanges
  k.box((sq.x0 + sq.x1) / 2, groundY - 0.2, (sq.z0 + sq.z1) / 2, sq.x1 - sq.x0 + 26, plazaY - groundY + 0.2, sq.z1 - sq.z0 + 6, BXP.cobbleWarm, 0);
  for (const side of [-1, 1]) {
    for (let z = sq.z0 + 6; z < sq.z1 - 4; z += 9) {
      for (let x = 17; x < sq.x1 - 2; x += 9) {
        const px = side * x;
        const r = 2.6;
        ground.quad(
          new THREE.Vector3(px, plazaY + 0.012, z - r),
          new THREE.Vector3(px + r, plazaY + 0.012, z),
          new THREE.Vector3(px, plazaY + 0.012, z + r),
          new THREE.Vector3(px - r, plazaY + 0.012, z),
          C(0xc8bba4),
          UP,
        );
      }
    }
  }
  // Mont des Arts : parterres et bassins en bas du talus (côté sud) ; Cinquantenaire, Heysel : pelouses
  flatQuad(BXL.montX0, BXL.montZ + W + emb, BXL.montX1 + 10, BXL.montZ + W + emb + 34, groundY + 0.015, BXP.lawn);
  for (let x = BXL.montX0 + 20; x < BXL.montX1; x += 46) disc(x, BXL.montZ + W + emb + 17, 5.5, groundY + 0.03, BXP.water);
  flatQuad(BXL.cinqX - W - emb - 60, -150, BXL.cinqX - W - emb, 30, groundY + 0.015, BXP.lawn);
  flatQuad(BXL.cinqX + W + emb, -150, BXL.cinqX + W + emb + 70, 30, groundY + 0.015, BXP.lawn);
  disc(BXL.atomium[0], BXL.atomium[1], 46, groundY + 0.015, BXP.lawn, 20);
  disc(BXL.atomium[0], BXL.atomium[1], 14, groundY + 0.03, 0xc9c2b4, 16);

  // =====================================================================================
  // Grand-Place : hôtel de ville, Maison du Roi, maisons des corporations
  // =====================================================================================
  townHall(k, placeY(sq.x0 - 13, plazaY, -8, Math.PI / 2), 70);
  kingHouse(k, placeY(sq.x1 + 11, plazaY, -12, -Math.PI / 2), 32);
  const guildColors = [0xe8dcc0, 0x3b3530, 0xd9c89a, 0xb98a5e, 0xf0e8d6, 0x8f5a3c, 0xcbb994, 0x4a4038];
  let gi = 0;
  /** Rangée de maisons des corporations de (ax, az) à (bx, bz), façades tournées vers `yaw`. */
  const guildRow = (ax: number, az: number, bx: number, bz: number, yaw: number): void => {
    const len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    let u = 0;
    while (u < len - 4) {
      const w = Math.min(len - u, 6.5 + rand() * 3);
      const d = 12;
      const h = 13 + rand() * 6;
      const px = ax + ux * (u + w / 2) - fx * (d / 2);
      const pz = az + uz * (u + w / 2) - fz * (d / 2);
      guildHouse(k, placeY(px, plazaY, pz, yaw), w - 0.15, h, d, guildColors[gi % guildColors.length], gi % 3);
      gi++;
      u += w;
    }
  };
  const gap = W + 2;
  guildRow(sq.x0 - 2, sq.z0, -gap, sq.z0, 0); // nord (façades vers le sud)
  guildRow(gap, sq.z0, sq.x1 + 2, sq.z0, 0);
  guildRow(-gap, sq.z1, sq.x0 - 2, sq.z1, Math.PI); // sud
  guildRow(sq.x1 + 2, sq.z1, gap, sq.z1, Math.PI);
  guildRow(sq.x1 + 4, sq.z0, sq.x1 + 4, -29, -Math.PI / 2); // est, de part et d'autre de la Maison du Roi
  guildRow(sq.x1 + 4, 5, sq.x1 + 4, sq.z1, -Math.PI / 2);
  guildRow(sq.x0 - 4, sq.z1, sq.x0 - 4, 28, Math.PI / 2); // ouest, autour de l'hôtel de ville
  guildRow(sq.x0 - 4, -44, sq.x0 - 4, sq.z0, Math.PI / 2);
  // fleurs (tapis de fleurs miniature) devant l'hôtel de ville + potelets
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 3; j++) {
      const colors = [BXP.beRed, BXP.beYellow, 0xe86aa6, 0xf2f2f2];
      k.box(sq.x0 + 6 + j * 2.2, plazaY, -26 + i * 6, 1.8, 0.18, 4.6, colors[(i + j) % colors.length], 0);
    }
  }

  // =====================================================================================
  // Galeries royales Saint-Hubert : façades crème, boutiques, verrière, portails
  // =====================================================================================
  // étendue couverte : là où le couloir est bien dégagé des murs de la route
  let gz0 = cor.z0;
  let gz1 = cor.z1;
  for (let z = cor.z0; z > cor.z1; z -= 0.5) {
    if (Math.abs(spline.lateralOf(cor.x, z)) > W + cor.half + 12) {
      gz0 = z;
      break;
    }
  }
  for (let z = cor.z1; z < cor.z0; z += 0.5) {
    if (Math.abs(spline.lateralOf(cor.x, z)) > W + cor.half + 12) {
      gz1 = z;
      break;
    }
  }
  const roofY = 13;
  {
    const gx = cor.x;
    const inner = cor.half + 0.4;
    const len = gz0 - gz1;
    const mid = (gz0 + gz1) / 2;
    const cream = BXP.cream;
    const creamShade = 0xd6c6a2;
    for (const sx of [-1, 1]) {
      const xf = gx + sx * inner; // face intérieure
      const xb = gx + sx * (inner + 8);
      k.box((xf + xb) / 2, groundY, mid, 8, roofY - groundY, len, cream, 0);
      // corniche et attique
      k.box((xf + xb) / 2, roofY, mid, 8.6, 0.8, len + 0.6, creamShade, 0);
      // travées : vitrines, pilastres, fenêtres cintrées
      for (let z = gz1 + 2; z < gz0 - 1; z += 4) {
        const n = new THREE.Vector3(-sx, 0, 0);
        const fx = xf - sx * 0.05;
        k.quad(new THREE.Vector3(fx, 0.1, z - 1.4), new THREE.Vector3(fx, 0.1, z + 1.4), new THREE.Vector3(fx, 3.4, z + 1.4), new THREE.Vector3(fx, 3.4, z - 1.4), C(rand() < 0.3 ? 0xf6c46a : BXP.windowWarm), n);
        k.box(fx - sx * 0.1, 3.4, z, 0.3, 0.5, 3.4, BXP.gold, 0); // enseigne dorée (vierge)
        k.box(fx - sx * 0.05, 0, z + 2, 0.3, roofY - 0.5, 0.6, creamShade, 0); // pilastre
        for (const y of [5.2, 9]) {
          k.quad(new THREE.Vector3(fx, y, z - 0.8), new THREE.Vector3(fx, y, z + 0.8), new THREE.Vector3(fx, y + 2.4, z + 0.8), new THREE.Vector3(fx, y + 2.4, z - 0.8), C(BXP.window), n);
        }
      }
      // façade extérieure (rue) : fenêtres
      for (let z = gz1 + 2; z < gz0 - 1; z += 4) {
        for (const y of [1.2, 5.2, 9]) k.box(xb + sx * 0.03, y, z, 0.06, 2.2, 1.6, BXP.window, 0);
      }
    }
    // verrière : arcs de fer (polygone à 6 pans) et vitrage bleuté
    const span = inner;
    const N = 6;
    const arcPt = (i: number): [number, number] => {
      const a = Math.PI - (i / N) * Math.PI;
      return [gx + Math.cos(a) * span, roofY + Math.sin(a) * 3.6];
    };
    for (let i = 0; i < N; i++) {
      const [x0, y0] = arcPt(i);
      const [x1, y1] = arcPt(i + 1);
      const nrm = new THREE.Vector3(-(y1 - y0), x1 - x0, 0).normalize();
      if (nrm.y < 0) nrm.multiplyScalar(-1);
      k.quad(new THREE.Vector3(x0, y0, gz1), new THREE.Vector3(x1, y1, gz1), new THREE.Vector3(x1, y1, gz0), new THREE.Vector3(x0, y0, gz0), C(0xb7d3e0), nrm);
      k.quad(new THREE.Vector3(x0, y0 - 0.02, gz1), new THREE.Vector3(x1, y1 - 0.02, gz1), new THREE.Vector3(x1, y1 - 0.02, gz0), new THREE.Vector3(x0, y0 - 0.02, gz0), C(0xa6c7d6), nrm.clone().multiplyScalar(-1));
      for (let z = gz1; z <= gz0 + 1e-6; z += 4) k.beam(new THREE.Vector3(x0, y0 + 0.05, z), new THREE.Vector3(x1, y1 + 0.05, z), 0.22, 0x3a4048);
    }
    k.box(gx, roofY + 3.6, mid, 0.4, 0.3, len, 0x3a4048, 0); // faîtage
    // sol dallé du passage (de la route à la route) : socle + damier de marbre crème / gris
    const fz0 = cor.z1;
    const fz1 = cor.z0;
    k.box(gx, groundY - 0.1, (fz0 + fz1) / 2, 2 * inner + 0.4, -0.03 - groundY + 0.1, fz1 - fz0, 0xd9cfbd, 0);
    const tile = 2.3;
    for (let z = fz0; z < fz1 - 1e-6; z += tile) {
      for (let i = 0; i < 3; i++) {
        const x0 = gx - inner + (i * 2 * inner) / 3;
        const x1 = x0 + (2 * inner) / 3;
        const odd = (Math.round((z - fz0) / tile) + i) % 2 === 1;
        if (odd) flatQuad(x0, z, x1, Math.min(fz1, z + tile), -0.02, 0x9d978c);
      }
    }
    // portails néoclassiques aux deux extrémités (baie cintrée, colonnes, fronton, bandeau vierge)
    for (const zp of [gz0, gz1]) {
      const sz = zp === gz0 ? 1 : -1;
      const z = zp + sz * 0.6;
      for (const sx of [-1, 1]) {
        k.box(gx + sx * (inner + 4), groundY, z, 8, roofY + 3 - groundY, 1.4, cream, 0);
        k.cyl(gx + sx * (inner + 0.8), 0, z + sz * 0.9, 0.5, 9, creamShade);
        k.cyl(gx + sx * (inner + 2.6), 0, z + sz * 0.9, 0.5, 9, creamShade);
      }
      k.box(gx, 9.5, z, 2 * inner + 0.2, roofY + 3 - 9.5, 1.4, cream, 0);
      k.gable(new THREE.Matrix4(), gx, roofY + 3, z, 2 * inner + 18, 3.6, 1.6, creamShade);
      k.box(gx, 11.4, z + sz * 0.75, 9, 1.4, 0.08, 0xc8b88f, 0);
      k.box(gx, roofY + 3.9, z + sz * 0.8, 3, 0.9, 0.1, BXP.gold, 0);
    }
  }

  // =====================================================================================
  // Mont des Arts : carillon, Place Royale, haies et escaliers du talus, Palais de Justice
  // =====================================================================================
  carillon(k, placeY(BXL.carillon[0], groundY, BXL.carillon[1] - 5, 0), 0.6);
  placeRoyaleChurch(k, placeY(BXL.placeRoyale[0], upperY - 0.3, BXL.placeRoyale[1], 0), upperY + 0.6);
  {
    // haies au bord haut du talus et escaliers descendant vers les jardins (côté sud)
    const [m0, m1] = input.mont;
    for (let s = m0; s < m1; s += 6) {
      const f = frame(s);
      for (const sg of [-1, 1]) {
        const q = f.p.clone().addScaledVector(f.r, sg * (W + 0.8));
        k.box(q.x, tY(q.x, q.z) - 0.1, q.z, 0.9, 0.9, 5.4, BXP.hedge, Math.atan2(f.t.x, f.t.z));
      }
    }
    for (const s of [m0 + 40, m0 + 110]) {
      const f = frame(s);
      const top = f.p.y;
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        const lat = W + 0.6 + (i * emb) / steps;
        const q = f.p.clone().addScaledVector(f.r, lat);
        const y = top + ((groundY - top) * (i + 1)) / steps;
        k.box(q.x, groundY, q.z, emb / steps + 0.05, y - groundY + 0.05, 4, BXP.stone, Math.atan2(f.t.x, f.t.z));
      }
    }
  }
  palaisJustice(k, placeY(BXL.justice[0], groundY, BXL.justice[1], 0.5));

  // =====================================================================================
  // Quartier européen : Berlaymont sur son îlot, bureaux de verre
  // =====================================================================================
  const sc = BXL.schuman;
  const islandR = BXL.schumanR - W - 1.2;
  k.cyl(sc[0], groundY, sc[1], islandR, upperY - 0.25 - groundY, 0xc8c2b4, undefined, 8);
  berlaymont(k, placeY(sc[0], upperY - 0.25, sc[1], 0.2));
  for (const [ox, oz, h, yaw] of [
    [455, -300, 38, 0.1],
    [450, -225, 30, -0.2],
    [370, -175, 26, 0],
    [455, -370, 44, 0.3],
  ] as const) {
    k.box(ox, groundY, oz, 18, h, 18, BXP.glass, yaw);
    for (let y = 3; y < h; y += 3.2) k.box(ox, groundY + y, oz, 18.3, 0.5, 18.3, 0xdfe5ea, yaw);
    k.box(ox, groundY + h, oz, 18.6, 0.7, 18.6, 0xcfd6dc, yaw);
  }

  // =====================================================================================
  // Cinquantenaire, Atomium
  // =====================================================================================
  cinquantenaire(k, placeY(BXL.cinqX, 0, BXL.cinqZ, 0), 0.6 - groundY);
  const at = atomium(k, placeY(BXL.atomium[0], groundY, BXL.atomium[1], 0.4));

  // =====================================================================================
  // Petit centre : Manneken-Pis, friterie, gaufres, chocolatier, fresques BD
  // =====================================================================================
  {
    const [mx, mz] = BXL.manneken;
    k.box(mx, groundY - 0.1, mz - 2, 18, plazaY - groundY + 0.1, 14, BXP.cobbleWarm, 0);
    mannekenPis(k, placeY(mx, plazaY, mz - 3, 0));
    // maisons d'angle encadrant la fontaine
    for (const sx of [-1, 1]) guildHouse(k, placeY(mx + sx * 9.5, plazaY, mz - 7, 0), 7, 12, 10, sx < 0 ? 0xc99a6a : 0xe6dac0, 1);
  }
  const street = BXL.streetZ;
  const side = (x: number, sgn: number): { x: number; z: number; y: number; yaw: number } => {
    const z = street + sgn * (W + 4.5);
    return { x, z, y: tY(x, z), yaw: sgn > 0 ? Math.PI : 0 };
  };
  // Friterie : cabanon rayé, auvent, cornet géant sur le toit (frites dorées)
  const friterie = (x: number, z: number, y: number, yaw: number): void => {
    const m = placeY(x, y, z, yaw);
    reserved.push([x, z, 7]);
    k.box(0, -0.3, 0, 5, 3.2, 3.4, 0xf4efe2, 0, m);
    for (let i = 0; i < 5; i++) k.box(-2 + i, -0.3, 1.72, 0.5, 3.2, 0.06, BXP.beRed, 0, m);
    k.box(0, 0.9, 1.78, 3.6, 1.4, 0.06, 0x3a2b22, 0, m); // guichet
    k.box(0, 0.8, 2.1, 4, 0.2, 0.9, 0xd9d2c0, 0, m); // comptoir
    for (let i = 0; i < 7; i++) k.prim('box', -2.4 + i * 0.8, 2.8, 2.15, 0.8, 0.08, 1.3, i % 2 === 0 ? BXP.beRed : BXP.white, 0, m, 0.35);
    k.box(0, 2.9, 0, 5.4, 0.25, 3.8, 0x5a5048, 0, m);
    // cornet géant
    k.prim('cone8', 0, 4.7, 0, 1.4, 3.2, 1.4, BXP.beRed, 0, m, Math.PI);
    k.cyl(0, 6.2, 0, 1.42, 0.25, BXP.white, m);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rand() * 0.3;
      const rr = 0.3 + rand() * 0.9;
      k.prim('box', Math.cos(a) * rr, 6.6 + rand() * 0.6, Math.sin(a) * rr, 0.28, 1.6 + rand() * 0.6, 0.28, BXP.fries, 0, m, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5);
    }
    k.prim('dome', 0.5, 6.9, 0.3, 0.5, 0.3, 0.5, 0xfff5dc, 0, m); // sauce (mayonnaise)
    k.box(0, 3.15, 1.6, 3.2, 0.9, 0.12, BXP.beYellow, 0, m); // enseigne générique
    // mange-debout
    for (const dx of [-3.6, 3.8]) {
      k.cyl(dx, -0.1, 2.6, 0.08, 1.1, 0x555a60, m, 6);
      k.cyl(dx, 1.0, 2.6, 0.45, 0.06, 0xe8e2d4, m);
    }
  };
  // Gaufres : chariot + parasol + gaufre géante (quadrillage, sucre glace, fraises)
  const gaufres = (x: number, z: number, y: number, yaw: number): void => {
    const m = placeY(x, y, z, yaw);
    reserved.push([x, z, 5]);
    k.box(0, 0.2, 0, 3, 1.1, 1.6, 0x6e8fb0, 0, m);
    for (const dx of [-1.1, 1.1]) k.prim('cyl8', dx, 0.25, 0.85, 0.3, 0.1, 0.3, BXP.black, 0, m, Math.PI / 2);
    k.cyl(0, 1.3, 0, 0.05, 1.8, 0x777777, m, 6);
    k.cone(0, 3.0, 0, 1.9, 0.8, 0xf2e6c8, m);
    const gy = 3.5;
    k.box(0, gy, 0.2, 2.4, 1.7, 0.35, BXP.waffle, 0, m);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.box(-0.9 + i * 0.6, gy + 0.2 + j * 0.5, 0.39, 0.38, 0.32, 0.04, 0xb57a2e, 0, m);
    k.box(0, gy + 1.55, 0.2, 2.3, 0.15, 0.3, 0xfbfbf6, 0, m); // sucre
    for (const dx of [-0.7, 0.1, 0.8]) k.prim('cone8', dx, gy + 1.9, 0.25, 0.18, 0.35, 0.18, 0xd8283a, 0, m, Math.PI);
  };
  // Chocolatier : vitrine sombre à bandeau doré, praline géante
  const chocolatier = (x: number, z: number, y: number, yaw: number): void => {
    const m = placeY(x, y, z, yaw);
    reserved.push([x, z, 7]);
    k.box(0, -0.4, -2, 7, 7.5, 4, BXP.chocolate, 0, m);
    k.box(0, 0.3, 0.02, 5.4, 2.4, 0.1, BXP.windowWarm, 0, m);
    k.box(0, 3, 0.08, 7.2, 0.5, 0.2, BXP.gold, 0, m);
    for (const dx of [-1.6, 0, 1.6]) k.box(dx, 4.2, 0.04, 1, 1.6, 0.08, BXP.window, 0, m);
    k.prim('dome', 0, 7.1, -2, 1.6, 1.4, 1.6, 0x6b3b22, 0, m);
    k.prim('dome', 0, 7.1, -2, 1.6, 0.4, 1.6, 0x4a2816, 0, m, Math.PI);
    k.prim('torus', 0, 8.2, -2, 0.9, 0.9, 1.2, BXP.gold, 0, m, Math.PI / 2);
  };
  /** Fresque BD générique (cases colorées, bulles vides, onomatopée en étoile) sur un pignon aveugle. */
  const fresque = (x: number, z: number, y: number, yaw: number, w: number, h: number): void => {
    const m = placeY(x, y, z, yaw);
    const n = new THREE.Vector3(0, 0, 1).transformDirection(m);
    const P = (a: number, b: number, c = 0.05): THREE.Vector3 => new THREE.Vector3(a, b, c).applyMatrix4(m);
    reserved.push([x, z, w / 2 + 4]);
    k.box(0, -0.4, -2, w + 1, h + 2, 4, 0xd8c7a8, 0, m);
    k.gable(m, 0, h + 1.6, -2, w + 1, 4, 4, 0xb4623f);
    const cols = 2;
    const rows = 3;
    const pw = w / cols;
    const ph = h / rows;
    const bgs = [0x7ec8e3, 0xf6d55c, 0xed553b, 0x3caea3, 0xf2a7c4, 0xa5d36e];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = -w / 2 + c * pw + 0.2;
        const x1 = x0 + pw - 0.4;
        const y0 = 1 + r * ph + 0.2;
        const y1 = y0 + ph - 0.4;
        k.quad(P(x0 - 0.12, y0 - 0.12, 0.03), P(x1 + 0.12, y0 - 0.12, 0.03), P(x1 + 0.12, y1 + 0.12, 0.03), P(x0 - 0.12, y1 + 0.12, 0.03), C(0x1b1b1b), n);
        k.quad(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), C(bgs[(r * cols + c) % bgs.length]), n);
        const style = (r * cols + c + Math.floor(x)) % 3;
        const xm = (x0 + x1) / 2;
        if (style === 0) {
          // paysage : collines + soleil
          k.batch.tri(P(x0, y0, 0.07), P(xm, y0 + ph * 0.45, 0.07), P(x1, y0, 0.07), C(0x4f8a3b), n);
          for (let i = 0; i < 8; i++) {
            const a0 = (i / 8) * Math.PI * 2;
            const a1 = ((i + 1) / 8) * Math.PI * 2;
            k.batch.tri(P(x1 - 0.8, y1 - 0.8, 0.07), P(x1 - 0.8 + Math.cos(a0) * 0.45, y1 - 0.8 + Math.sin(a0) * 0.45, 0.07), P(x1 - 0.8 + Math.cos(a1) * 0.45, y1 - 0.8 + Math.sin(a1) * 0.45, 0.07), C(0xffe066), n);
          }
        } else if (style === 1) {
          // onomatopée : étoile d'impact
          for (let i = 0; i < 10; i++) {
            const a0 = (i / 10) * Math.PI * 2;
            const a1 = ((i + 1) / 10) * Math.PI * 2;
            const r0 = i % 2 === 0 ? 1.2 : 0.55;
            const r1 = i % 2 === 0 ? 0.55 : 1.2;
            const cyy = (y0 + y1) / 2;
            k.batch.tri(P(xm, cyy, 0.07), P(xm + Math.cos(a0) * r0, cyy + Math.sin(a0) * r0, 0.07), P(xm + Math.cos(a1) * r1, cyy + Math.sin(a1) * r1, 0.07), C(0xffd23f), n);
          }
        }
        // bulle (vide, lignes de « texte » grises) + pointe
        const bx = xm - 0.2;
        const by = y1 - 0.9;
        for (let i = 0; i < 10; i++) {
          const a0 = (i / 10) * Math.PI * 2;
          const a1 = ((i + 1) / 10) * Math.PI * 2;
          k.batch.tri(P(bx, by, 0.09), P(bx + Math.cos(a0) * 1.0, by + Math.sin(a0) * 0.55, 0.09), P(bx + Math.cos(a1) * 1.0, by + Math.sin(a1) * 0.55, 0.09), C(0xffffff), n);
        }
        k.batch.tri(P(bx - 0.2, by - 0.45, 0.09), P(bx + 0.3, by - 0.45, 0.09), P(bx - 0.4, by - 1.0, 0.09), C(0xffffff), n);
        k.quad(P(bx - 0.6, by + 0.1, 0.1), P(bx + 0.6, by + 0.1, 0.1), P(bx + 0.6, by + 0.18, 0.1), P(bx - 0.6, by + 0.18, 0.1), C(0x777777), n);
        k.quad(P(bx - 0.5, by - 0.15, 0.1), P(bx + 0.4, by - 0.15, 0.1), P(bx + 0.4, by - 0.07, 0.1), P(bx - 0.5, by - 0.07, 0.1), C(0x777777), n);
      }
    }
  };
  {
    const a = side(168, -1);
    friterie(a.x, a.z, a.y, a.yaw);
    const b = side(132, 1);
    gaufres(b.x, b.z, b.y, b.yaw);
    const c = side(78, 1);
    chocolatier(c.x, c.z - 1, c.y, c.yaw);
    const d = side(196, 1);
    fresque(d.x, d.z + 2, d.y, d.yaw, 9, 9);
    // seconde fresque sur l'avenue du Cinquantenaire (côté ouest, face à la route)
    const fs = sAt(BXL.cinqX, 80);
    const o = roadside(fs, -(W + 6));
    fresque(o.x, o.z, o.y, o.yaw, 8, 9);
    // friterie de la Grand-Place (côté nord-ouest du petit centre) et sur la rue de la Loi
    const g = roadside(sAt(330, -235), W + 5);
    friterie(g.x, g.z, g.y, g.yaw);
  }

  // =====================================================================================
  // InstancedMesh : maisons à pignons, arbres, réverbères, drapeaux, potelets
  // =====================================================================================
  const mat = track.materials.structure;
  const inst = (geo: THREE.BufferGeometry, count: number, name: string, cast: boolean): THREE.InstancedMesh => {
    const mm = new THREE.InstancedMesh(whiteVertexColors(geo), mat, Math.max(1, count));
    mm.name = name;
    mm.count = count;
    mm.castShadow = cast;
    mm.receiveShadow = true;
    track.decor.add(mm);
    return mm;
  };
  const finish = (mm: THREE.InstancedMesh): void => {
    mm.instanceMatrix.needsUpdate = true;
    if (mm.instanceColor) mm.instanceColor.needsUpdate = true;
    mm.computeBoundingSphere();
  };

  // --- exclusions communes
  const rects: Rect[] = [
    [sq.x0 - 26, sq.x1 + 26, sq.z0 - 16, sq.z1 + 16], // Grand-Place et ses façades
    [cor.x - 16, cor.x + 16, gz1 - 14, gz0 + 14], // Galeries
    [BXL.montX0 - 6, BXL.montX1 + 10, BXL.montZ - 46, BXL.montZ + 60], // Mont des Arts
    [BXL.placeRoyale[0] - 18, BXL.placeRoyale[0] + 18, BXL.placeRoyale[1] - 26, BXL.placeRoyale[1] + 16],
    [BXL.cinqX - 104, BXL.cinqX + 104, BXL.cinqZ - 16, BXL.cinqZ + 16], // Cinquantenaire
    [BXL.cinqX - W - emb - 62, BXL.cinqX + W + emb + 72, -152, 32], // parc
    [BXL.justice[0] - 70, BXL.justice[0] + 70, BXL.justice[1] - 60, BXL.justice[1] + 60],
    [425, 470, -385, -160], // bureaux européens
    [BXL.atomium[0] - 120, BXL.atomium[0] + 90, 165, BXL.atomium[1] + 70], // parc du Heysel (Atomium dégagé)
  ];
  const circles: Circle[] = [
    [sc[0], sc[1], islandR + 2],
    [BXL.atomium[0], BXL.atomium[1], 50],
    [BXL.manneken[0], BXL.manneken[1], 16],
    ...reserved,
  ];
  const freeAt = (x: number, z: number, r: number): boolean => {
    for (const rc of rects) if (inRect(rc, x, z, r)) return false;
    for (const [ex, ez, er] of circles) if (Math.hypot(x - ex, z - ez) < er + r) return false;
    return true;
  };

  // --- Maisons étroites à pignon à gradins (pignon sur rue, ±x local), base y = 0, hauteur 1
  const houseGeo = (() => {
    const b = new PropKit();
    const body = 0.74;
    b.box(0, 0, 0, 1, body, 1, 0xffffff);
    // toit d'ardoise entre les pignons (faîtage le long de x)
    b.gable(new THREE.Matrix4(), 0, body, 0, 0.96, 0.24, 0.94, 0x6a7078, Math.PI / 2);
    // pignons à gradins aux deux bouts ; façade (+x, tournée vers la rue) : fenêtres, bandeaux, porte en quads
    const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
    for (const sx of [-1, 1]) {
      const n = V(sx, 0, 0);
      for (let i = 0; i < 3; i++) {
        const w = 0.92 - i * 0.3;
        b.box(sx * 0.47, body + i * 0.085, 0, 0.06, 0.085, w, 0xffffff);
      }
      if (sx < 0) continue; // façade détaillée côté rue (+x) seulement
      const fx = sx * 0.502;
      const rect = (y0: number, y1: number, z0: number, z1: number, c: number): void => b.quad(V(fx, y0, z0), V(fx, y0, z1), V(fx, y1, z1), V(fx, y1, z0), c, n);
      for (let f = 0; f < 3; f++) {
        for (const z of [-0.26, 0, 0.26]) rect(0.12 + f * 0.2, 0.23 + f * 0.2, z - 0.065, z + 0.065, 0x3a4450);
        rect(0.1 + f * 0.2, 0.112 + f * 0.2, -0.47, 0.47, 0xe8e2d6); // bandeaux de pierre
      }
      rect(0, 0.1, -0.1, 0.1, 0x4a3226); // porte
      rect(body + 0.07, body + 0.13, -0.06, 0.06, 0x3a4450); // lucarne de pignon
    }
    return b.build();
  })();
  const houseTints = [0xb4623f, 0x9a4a32, 0xa9573a, 0x8c4a3a, 0xe6dcc8, 0xd8c39a, 0xc98f62, 0xeee4d0, 0x7e4a3a, 0xcfb08a];
  const houses: Array<{ x: number; z: number; yaw: number; w: number; d: number; h: number; c: number; r: number; y: number }> = [];
  for (const row of [0, 13]) {
    for (let s = 0; s < L; s += 8.5) {
      for (const sg of [-1, 1]) {
        const w = 6 + rand() * 3; // largeur de façade (étroite)
        const d = 11 + rand() * 3;
        const h = 11 + rand() * 7 + (row > 0 ? rand() * 4 : 0);
        const f = frame(s + rand() * 1.5);
        const lat = sg * (W + emb + 2.5 + d / 2 + row);
        const c = f.p.clone().addScaledVector(f.r, lat);
        const r = Math.hypot(w, d) / 2;
        if (!freeAt(c.x, c.z, r)) continue;
        let ok = trackDist(c.x, c.z) > W + emb + 1.5;
        for (const [a, b] of [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ]) {
          if (!ok) break;
          const q = c.clone().addScaledVector(f.t, (a * w) / 2).addScaledVector(f.r, (b * d) / 2);
          if (trackDist(q.x, q.z) < W + emb + 0.5) ok = false;
        }
        if (!ok) continue;
        if (houses.some((o) => Math.hypot(o.x - c.x, o.z - c.z) < (o.r + r) * 0.72)) continue;
        houses.push({
          x: c.x,
          z: c.z,
          yaw: Math.atan2(f.t.x, f.t.z) + (sg < 0 ? Math.PI : 0), // +x local vers la route
          w,
          d,
          h,
          c: houseTints[Math.floor(rand() * houseTints.length)],
          r,
          y: groundY - 0.6,
        });
      }
    }
  }
  {
    const mm = inst(houseGeo, houses.length, 'bxlHouses', true);
    const col = new THREE.Color();
    houses.forEach((b, i) => {
      setInstance(mm, i, b.x, b.y, b.z, b.yaw, b.d, b.h + 0.6, b.w);
      mm.setColorAt(i, col.setHex(b.c));
    });
    finish(mm);
  }

  // --- Arbres : jardins du Mont des Arts, parc du Cinquantenaire, Heysel, quelques places
  const treeGeo = (() => {
    const b = new PropKit();
    b.cyl(0, 0, 0, 0.22, 2.8, BXP.trunk, undefined, 6);
    b.prim('cone8', 0, 4.6, 0, 2.1, 3.4, 2.1, 0x6f9a4c);
    b.prim('cone8', 0, 2.55, 0, 2.1, 0.8, 2.1, 0x5d8840, 0, undefined, Math.PI);
    return b.build();
  })();
  const trees: Array<{ x: number; z: number; s: number; tint: number }> = [];
  const treeFree = (x: number, z: number): boolean => trackDist(x, z) > W + emb + 1 && !trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 26);
  const scatter = (x0: number, x1: number, z0: number, z1: number, n: number, sMin: number, extra?: (x: number, z: number) => boolean): void => {
    let guard = 0;
    let placed = 0;
    while (placed < n && guard++ < n * 30) {
      const x = x0 + rand() * (x1 - x0);
      const z = z0 + rand() * (z1 - z0);
      if (!treeFree(x, z)) continue;
      if (extra && !extra(x, z)) continue;
      trees.push({ x, z, s: sMin + rand() * 0.5, tint: 0.85 + rand() * 0.2 });
      placed++;
    }
  };
  // Mont des Arts : allées régulières (2 rangées) dans les jardins bas
  for (let x = BXL.montX0 + 8; x < BXL.montX1; x += 11) {
    for (const z of [BXL.montZ + W + emb + 4, BXL.montZ + W + emb + 30]) if (treeFree(x, z)) trees.push({ x, z, s: 0.85, tint: 0.95 });
  }
  scatter(BXL.cinqX - W - emb - 58, BXL.cinqX - W - emb - 2, -148, 28, 40, 1.0, (_x, z) => Math.abs(z - BXL.cinqZ) > 14);
  scatter(BXL.cinqX + W + emb + 2, BXL.cinqX + W + emb + 68, -148, 28, 45, 1.0, (_x, z) => Math.abs(z - BXL.cinqZ) > 14);
  scatter(BXL.atomium[0] - 46, BXL.atomium[0] + 46, BXL.atomium[1] - 46, BXL.atomium[1] + 46, 26, 1.0, (x, z) => {
    const d = Math.hypot(x - BXL.atomium[0], z - BXL.atomium[1]);
    return d > 32 && d < 46;
  });
  // bois au loin (sud-est, forêt de Soignes stylisée)
  scatter(360, 560, 40, 300, 40, 1.3, (x, z) => freeAt(x, z, 2) && Math.hypot(x - BXL.atomium[0], z - BXL.atomium[1]) > 50);
  {
    const mm = inst(treeGeo, trees.length, 'bxlTrees', true);
    const col = new THREE.Color();
    trees.forEach((t, i) => {
      setInstance(mm, i, t.x, tY(t.x, t.z) - 0.1, t.z, rand() * Math.PI * 2, t.s, t.s * (0.9 + rand() * 0.25));
      mm.setColorAt(i, col.setRGB(t.tint, t.tint * (0.98 + rand() * 0.05), t.tint * 0.95));
    });
    finish(mm);
  }

  // --- Réverbères bruxellois (fût vert-noir, lanterne à 4 vitres chaudes, couronne)
  const lampGeo = (() => {
    const b = new PropKit();
    b.cyl(0, 0, 0, 0.09, 4.1, 0x22302a, undefined, 6);
    b.box(0, 4.0, 0, 0.5, 0.08, 0.5, 0x22302a);
    b.prim('cone4', 0, 4.4, 0, 0.36, 0.7, 0.36, BXP.windowWarm, Math.PI / 4, undefined, Math.PI);
    b.cone(0, 4.75, 0, 0.42, 0.5, 0x22302a, undefined, true, Math.PI / 4);
    b.cone(0, 5.2, 0, 0.06, 0.3, BXP.gold);
    return b.build();
  })();
  const lamps: Array<{ x: number; y: number; z: number }> = [];
  const lampLine = (s0: number, s1: number, step: number, lat: number): void => {
    for (let s = s0; s < s1; s += step) {
      for (const sg of [-1, 1]) {
        const f = frame(s);
        const q = f.p.clone().addScaledVector(f.r, sg * lat);
        if (Math.abs(spline.lateralOf(q.x, q.z)) < W + 0.6) continue;
        lamps.push({ x: q.x, y: Math.max(tY(q.x, q.z), inRect([sq.x0, sq.x1, sq.z0, sq.z1], q.x, q.z) ? plazaY : -Infinity), z: q.z });
      }
    }
  };
  lampLine(sAt(0, 44), L, 16, W + 1.8);
  lampLine(0, sAt(0, -60), 16, W + 1.8);
  lampLine(input.mont[0], input.mont[1], 18, W + 1.4);
  lampLine(sAt(215, street), sAt(48, 152), 15, W + 1.8);
  lampLine(sAt(BXL.cinqX, -130), sAt(BXL.cinqX, 40), 24, W + 1.2);
  {
    // galerie : lanternes au milieu (suspendues : posées sur un fût court au-dessus des boutiques)
    for (let z = gz1 + 6; z < gz0 - 4; z += 12) for (const sx of [-1, 1]) lamps.push({ x: cor.x + sx * (cor.half + 0.2), y: 3.6, z });
  }
  {
    const mm = inst(lampGeo, lamps.length, 'bxlLamps', false);
    lamps.forEach((l, i) => setInstance(mm, i, l.x, l.y, l.z, 0, 1, 1));
    finish(mm);
  }

  // --- Drapeaux européens (îlot Schuman, rue de la Loi)
  const flagGeo = (() => {
    const b = new PropKit();
    euFlag(b, 8);
    return b.build();
  })();
  const flags: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = sc[0] + Math.cos(a) * (islandR - 1.5);
    const z = sc[1] + Math.sin(a) * (islandR - 1.5);
    flags.push({ x, y: upperY - 0.25, z, yaw: a + Math.PI / 2 });
  }
  for (let s = sAt(370, -235); s < sAt(300, -232); s += 12) {
    const o = roadside(s, W + 2.2);
    flags.push({ x: o.x, y: o.y, z: o.z, yaw: o.yaw + Math.PI / 2 });
  }
  {
    const mm = inst(flagGeo, flags.length, 'bxlFlags', false);
    flags.forEach((f, i) => setInstance(mm, i, f.x, f.y, f.z, f.yaw, 1, 1));
    finish(mm);
  }

  // --- Potelets en fonte (Grand-Place, petit centre) au ras des murs
  const bollardGeo = (() => {
    const b = new PropKit();
    b.cyl(0, 0, 0, 0.13, 0.9, 0x2a2f2c, undefined, 6);
    b.cone(0, 0.9, 0, 0.15, 0.14, BXP.gold, undefined, true);
    return b.build();
  })();
  const bollards: Array<{ x: number; y: number; z: number }> = [];
  for (const [s0, s1] of [
    [sAt(0, 44), L],
    [0, sAt(0, -58)],
    [sAt(200, street), sAt(60, 152)],
  ] as const) {
    for (let s = s0; s < s1; s += 6) {
      for (const sg of [-1, 1]) {
        const f = frame(s);
        const q = f.p.clone().addScaledVector(f.r, sg * (W + 0.7));
        bollards.push({ x: q.x, y: Math.max(tY(q.x, q.z), plazaY), z: q.z });
      }
    }
  }
  {
    const mm = inst(bollardGeo, bollards.length, 'bxlBollards', false);
    bollards.forEach((b, i) => setInstance(mm, i, b.x, b.y, b.z, 0, 1, 1));
    finish(mm);
  }

  // =====================================================================================
  // Assemblage : décor statique, sol
  // =====================================================================================
  const staticGeo = k.build();
  const staticMesh = new THREE.Mesh(staticGeo, mat);
  staticMesh.name = 'bxlStatic';
  staticMesh.castShadow = true;
  staticMesh.receiveShadow = true;
  track.decor.add(staticMesh);

  const groundMesh = new THREE.Mesh(
    ground.build(),
    createToonMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }),
  );
  groundMesh.name = 'bxlGround';
  groundMesh.receiveShadow = true;
  track.decor.add(groundMesh);

  return {
    atomium: { centers: at.centers, radius: at.radius, top: at.top },
    gallery: { z0: gz0, z1: gz1, roofY },
    stats: {
      staticTriangles: triCountOf(staticGeo) + triCountOf(groundMesh.geometry),
      houses: houses.length,
      trees: trees.length,
      lamps: lamps.length,
      flags: flags.length,
    },
  };
}
