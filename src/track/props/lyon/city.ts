/**
 * Lyon — ville instanciée (1 draw call par famille) : immeubles à façades procédurales (facades.ts),
 * toits en croupe basse de tuile canal, platanes ; réverbères fusionnés dans les maillages statiques.
 *
 * v2 (retour PO) : la ville n'est plus un semis de cubes isolés mais des fronts bâtis continus —
 *  1) rangées mitoyennes le long des quais de Saône (façades ocre / rose / jaune, Vieux-Lyon en face
 *     de la Presqu'île), des quais du Rhône, de la traversée de la Presqu'île et de la rive gauche ;
 *  2) îlots (3 × 3 parcelles, rues de 7 m) pour remplir le reste, tirés au sort avec un poids fort
 *     près du tracé et dans les quartiers clés.
 * Les géométries passent par GeometryBatch : elles ont toujours un attribut `color`.
 */
import * as THREE from 'three';
import { GeometryBatch, mulberry32, type TrackSpline } from '../../TrackBuilder';
import { PAL } from './kit';
import {
  BASILICA_POS,
  BELLECOUR,
  CONFLUENCE_POS,
  CRAYON_POS,
  METAL_TOWER_POS,
  OPERA_POS,
  RHONE,
  RIVERS,
  SAONE,
  PUDDLES,
} from './layout';
import type { HeightField } from './terrain';
import type { Traboule } from './surfaces';
import type { BridgeSpan } from './structures';
import { BOUCHON_SPOT } from './details';
import { FacadeKind, createFacadeMaterial, facadeBoxGeometry, facadeHeight, hipRoofGeometry } from './facades';
import { PASSERELLE_Z, VIEUX_LYON_KEEP_OUT } from './vieuxLyon';

/** Nombre maximal d'immeubles (et de toits) instanciés : 10 + 6 triangles par paire. */
export const BUILDING_BUDGET = 900;
export type Quarter = 'vieux' | 'presqu' | 'croix' | 'gauche';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();

/** Enduits : quais de Saône / Vieux-Lyon (ocre, rose, jaune, orange, brique, saumon). */
const VIEUX_LYON = [0xe0a15e, 0xe39b8f, 0xe9c06c, 0xdc8a4e, 0xc9744f, 0xeab08f, 0xf0d49a, 0xd8a77a, 0xe58f6f];
const PRESQU_ILE = [0xeedcb8, 0xe6cfa6, 0xe9c39a, 0xf0d9c4, 0xe2bd8f, 0xd9a978, 0xf2e6cf, 0xe8b98f];
const RIVE_GAUCHE = [0xe6d6b8, 0xdcc5a0, 0xd8c3a5, 0xeadfca, 0xd7b394, 0xcfc0a8];
const CROIX_ROUSSE = [0xe0a15e, 0xe7b07a, 0xe3a493, 0xecd09a, 0xd99a6c, 0xeadcc0];
/** Tuile canal (rouge-orangé, variations de cuisson) ; un peu de zinc sur la rive gauche seulement. */
const TILES = [0xc0603a, 0xb5502e, 0xcf6d42, 0xa8472a, 0xd27a4e, 0xbb5a36];
const ZINC = [0x7d838c, 0x6f7681];

const ZONE_KIND: Record<Quarter, FacadeKind> = {
  vieux: FacadeKind.Vieux,
  presqu: FacadeKind.Presqu,
  croix: FacadeKind.Canut,
  gauche: FacadeKind.Gauche,
};
const ZONE_PALETTE: Record<Quarter, readonly number[]> = { vieux: VIEUX_LYON, presqu: PRESQU_ILE, croix: CROIX_ROUSSE, gauche: RIVE_GAUCHE };
/** Étages au-dessus du rez-de-chaussée [min, max]. */
const ZONE_FLOORS: Record<Quarter, readonly [number, number]> = { vieux: [3, 4], presqu: [4, 5], croix: [3, 5], gauche: [4, 6] };

function treeGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const trunk = new THREE.CylinderGeometry(0.28, 0.38, 2.6, 5, 1, true);
  const crown = new THREE.IcosahedronGeometry(1, 0);
  b.add(trunk, new THREE.Matrix4().makeTranslation(0, 1.3, 0), PAL.trunk);
  b.add(crown, new THREE.Matrix4().compose(new THREE.Vector3(0, 4, 0), new THREE.Quaternion(), new THREE.Vector3(2.7, 2.3, 2.7)), PAL.green);
  trunk.dispose();
  crown.dispose();
  return b.build();
}

/** Réverbère lyonnais (mât noir, lanterne) posé en (x, y, z) dans les lots statiques. */
function addLamp(statics: GeometryBatch, glow: GeometryBatch, x: number, y: number, z: number, pole: THREE.BufferGeometry, box: THREE.BufferGeometry): void {
  const q = new THREE.Quaternion();
  const iron = 0x2f3438;
  statics.add(pole, _m.makeTranslation(x, y + 2.1, z), iron);
  statics.add(box, _m.compose(_p.set(x, y + 4.25, z), q, _s.set(0.5, 0.12, 0.5)), iron);
  statics.add(box, _m.compose(_p.set(x, y + 3.65, z), q, _s.set(0.3, 0.12, 0.3)), iron);
  glow.add(box, _m.compose(_p.set(x, y + 3.95, z), q, _s.set(0.42, 0.5, 0.42)), 0xffe3a6);
}

interface Circle {
  x: number;
  z: number;
  r: number;
}

export interface CityResult {
  meshes: THREE.Object3D[];
  buildingCount: number;
  /** Immeubles posés en rangées mitoyennes (quais, rues). */
  rowBuildingCount: number;
  treeCount: number;
  lampCount: number;
  /** Positions des lanternes (centre de la lanterne) : halos au sol de la variante nuit. */
  lampSpots: THREE.Vector3[];
  /** Immeubles par quartier (Vieux-Lyon, Presqu'île, Croix-Rousse, rive gauche). */
  quarterCounts: Record<Quarter, number>;
  /** Matériau des façades (uniforme nuit). */
  facadeMaterial: THREE.Material;
}

interface Bld {
  x: number;
  z: number;
  /** Profondeur (x local) et front bâti (z local, le long de la rue). */
  depth: number;
  front: number;
  yaw: number;
  zone: Quarter;
  /** Bonus d'étages (lointain). */
  extra: number;
}

export function buildCity(
  spline: TrackSpline,
  hf: HeightField,
  trab: Traboule,
  bridges: BridgeSpan[],
  structureMat: THREE.Material,
  statics: GeometryBatch,
  glow: GeometryBatch,
): CityResult {
  const rand = mulberry32(1793);
  const W = spline.wallHalfWidth;
  const L = spline.length;
  const exclusions: Circle[] = [
    { x: OPERA_POS.x, z: OPERA_POS.z, r: 24 },
    { x: BASILICA_POS.x, z: BASILICA_POS.z, r: 48 },
    { x: METAL_TOWER_POS.x, z: METAL_TOWER_POS.z, r: 13 },
    { x: CRAYON_POS.x, z: CRAYON_POS.z, r: 28 },
    { x: CONFLUENCE_POS.x, z: CONFLUENCE_POS.z, r: 34 },
  ];
  const bouchon = (() => {
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    spline.frameAt(BOUCHON_SPOT.s, p, t, r);
    return { x: p.x, z: p.z, tx: t.x, tz: t.z, rx: r.x, rz: r.z };
  })();
  const excluded = (x: number, z: number, pad: number): boolean => {
    for (const c of exclusions) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + pad) ** 2) return true;
    for (const r of RIVERS) if (Math.abs(x - r.x) < r.halfWidth + 3 + pad) return true;
    if (x > BELLECOUR.x0 - 2 - pad && x < BELLECOUR.x1 + 2 + pad && z > BELLECOUR.z0 - 2 - pad && z < BELLECOUR.z1 + 2 + pad) return true;
    for (const k of VIEUX_LYON_KEEP_OUT) if (x > k.x0 - pad && x < k.x1 + pad && z > k.z0 - pad && z < k.z1 + pad) return true;
    // couloir de la traboule
    trab.locate(x, z);
    if (trab.u > -pad - 2 && trab.u < trab.len + pad + 2 && Math.abs(trab.v) < trab.halfWidth + 1 + pad) return true;
    // bouchon du Vieux-Lyon (details.ts) : rectangle dans le repère de la piste, + 1 m de marge
    const bu = (x - bouchon.x) * bouchon.tx + (z - bouchon.z) * bouchon.tz;
    const bv = (x - bouchon.x) * bouchon.rx + (z - bouchon.z) * bouchon.rz;
    if (Math.abs(bu) < BOUCHON_SPOT.halfAlong + 1 + pad && bv > -(W + BOUCHON_SPOT.latOuter) - 1 - pad && bv < -(W + BOUCHON_SPOT.latInner) + 1 + pad) return true;
    return false;
  };
  const tmp = new THREE.Vector3();
  const zoneOf = (x: number, z: number): Quarter => (x < SAONE.x ? 'vieux' : x > RHONE.x ? 'gauche' : hf.heightAt(x, z) > 1 ? 'croix' : 'presqu');

  // --- Occupation (grille de 2 m) des rangées, pour que les îlots ne les chevauchent pas
  const OX = -460;
  const OZ = -460;
  const CELL = 2;
  const NX = 480;
  const occ = new Uint8Array(NX * NX);
  const occIdx = (x: number, z: number): number => {
    const i = Math.floor((x - OX) / CELL);
    const j = Math.floor((z - OZ) / CELL);
    return i < 0 || j < 0 || i >= NX || j >= NX ? -1 : j * NX + i;
  };
  /** Parcourt l'emprise (rectangle tourné, marge `pad`) et marque (mark) ou teste l'occupation. */
  const footprint = (b: Bld, pad: number, mark: boolean): boolean => {
    const cx = Math.cos(b.yaw);
    const sx = Math.sin(b.yaw);
    const hd = b.depth / 2 + pad;
    const hf2 = b.front / 2 + pad;
    for (let a = -hd; a <= hd + 1e-6; a += CELL * 0.7) {
      for (let c = -hf2; c <= hf2 + 1e-6; c += CELL * 0.7) {
        // x local = (cos yaw, −sin yaw), z local = (sin yaw, cos yaw)
        const k = occIdx(b.x + a * cx + c * sx, b.z - a * sx + c * cx);
        if (k < 0) continue;
        if (mark) occ[k] = 1;
        else if (occ[k]) return true;
      }
    }
    return false;
  };
  const fits = (b: Bld): boolean => {
    const half = Math.hypot(b.depth, b.front) / 2;
    if (Math.abs(spline.lateralOf(b.x, b.z)) < W + 2.5 + half) return false;
    if (excluded(b.x, b.z, half * 0.75)) return false;
    if (b.x < SAONE.x && hf.heightAt(b.x, b.z) > 3) return false; // pentes boisées de Fourvière
    return true;
  };

  const rows: Bld[] = [];
  /** Rangée mitoyenne : front bâti de a vers b, façades tournées vers (fx, fz). */
  const lineRow = (ax: number, az: number, bx: number, bz: number, fx: number, fz: number, zone: Quarter | null, depth = 10): void => {
    const len = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / len;
    const dz = (bz - az) / len;
    const yaw = Math.atan2(dx, dz);
    let t = 0;
    while (t < len) {
      const w = 6.5 + rand() * 3.5;
      if (t + w > len) break;
      const back = depth / 2 + rand() * 0.6;
      const x = ax + dx * (t + w / 2) - fx * back;
      const z = az + dz * (t + w / 2) - fz * back;
      const b: Bld = { x, z, depth, front: w, yaw, zone: zone ?? zoneOf(x, z), extra: 0 };
      if (fits(b)) {
        rows.push(b);
        footprint(b, 0.2, true);
      }
      t += w;
    }
  };
  const qs = SAONE.halfWidth + 6; // quai haut : 6 m de chaussée entre le parapet et les façades
  const qr = RHONE.halfWidth + 6;
  // Quais de Saône : Vieux-Lyon (rive droite) face à la Presqu'île (quais Saint-Antoine / Célestins)
  lineRow(SAONE.x - qs, -330, SAONE.x - qs, 330, 1, 0, 'vieux');
  lineRow(SAONE.x + qs, -330, SAONE.x + qs, 330, -1, 0, 'vieux');
  // Quais du Rhône : Presqu'île (quai Jean-Moulin) et rive gauche
  lineRow(RHONE.x - qr, -330, RHONE.x - qr, 330, 1, 0, 'presqu');
  // (rive gauche : pas entre le fleuve et les berges de la course, qui doivent voir le Rhône)
  lineRow(RHONE.x + qr, -330, RHONE.x + qr, -175, -1, 0, 'gauche');
  lineRow(RHONE.x + qr, 130, RHONE.x + qr, 330, -1, 0, 'gauche');
  // Rive gauche face aux berges (de l'autre côté de la piste)
  lineRow(235, -130, 235, 90, -1, 0, 'gauche');
  // Traversée de la Presqu'île (rue commerçante) : deux fronts bâtis face à la chaussée
  lineRow(125, 87.5, -22, 87.5, 0, 1, 'presqu');
  lineRow(125, 122.5, -22, 122.5, 0, -1, 'presqu');
  // Ligne de départ, côté est (après l'Opéra) et rue Saint-Jean (2e rang du Vieux-Lyon)
  lineRow(57, 2, 57, 60, -1, 0, 'presqu');
  lineRow(-108, -14, -108, 100, 1, 0, 'vieux', 9);

  // --- Îlots : candidats sur une grille de blocs 3 × 3 parcelles (rues de 7 m), tirage pondéré sans
  //     remise (clé u^(1/w), Efraimidis–Spirakis) : poids fort près du tracé et dans les quartiers clés.
  interface Cand {
    b: Bld;
    dist: number;
    key: number;
  }
  const cands: Cand[] = [];
  const lot = 10;
  const period = 3 * lot + 7;
  for (let gx = -430; gx <= 470; gx += period) {
    for (let gz = -420; gz <= 420; gz += period) {
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          const x = gx + (i + 0.5) * lot;
          const z = gz + (j + 0.5) * lot;
          const depth = 8.6 + rand() * 1.2;
          const front = 8.6 + rand() * 1.2;
          const u = rand();
          const pr = spline.project(tmp.set(x, 0, z));
          const dist = Math.abs(pr.lateral);
          if (dist > 300) continue;
          const b: Bld = { x, z, depth, front, yaw: 0, zone: zoneOf(x, z), extra: dist > 120 ? Math.floor(rand() * 3) : 0 };
          if (!fits(b) || footprint(b, 0.3, false)) continue;
          const zone = b.zone;
          let wt = zone === 'gauche' || (zone === 'vieux' && x < -200) ? 1 : zone === 'croix' ? 2.5 : 4;
          wt *= dist < 45 ? 3 : dist < 90 ? 1.8 : dist < 160 ? 1 : 0.25;
          for (const r of RIVERS) if (Math.abs(Math.abs(x - r.x) - r.halfWidth) < 30) wt *= 1.6;
          cands.push({ b, dist, key: Math.log(Math.max(u, 1e-9)) / wt });
        }
      }
    }
  }
  cands.sort((a, b) => b.key - a.key);
  const all = rows.slice(0, BUILDING_BUDGET);
  for (const c of cands) {
    if (all.length >= BUILDING_BUDGET) break;
    all.push(c.b);
  }

  // --- Instances
  const facadeMat = createFacadeMaterial();
  const buildings = new THREE.InstancedMesh(facadeBoxGeometry(), facadeMat, BUILDING_BUDGET);
  const roofs = new THREE.InstancedMesh(hipRoofGeometry(), structureMat, BUILDING_BUDGET);
  buildings.name = 'lyon:buildings';
  roofs.name = 'lyon:roofs';
  const style = new Float32Array(BUILDING_BUDGET * 4);
  const quarterCounts: Record<Quarter, number> = { vieux: 0, presqu: 0, croix: 0, gauche: 0 };
  let nb = 0;
  for (const b of all) {
    const kind = ZONE_KIND[b.zone];
    const [f0, f1] = ZONE_FLOORS[b.zone];
    const floors = f0 + Math.floor(rand() * (f1 - f0 + 1)) + b.extra;
    // base : point le plus bas de l'emprise (pentes), le mur descend sous le sol
    const hC = hf.heightAt(b.x, b.z);
    let base = hC;
    const cy = Math.cos(b.yaw);
    const sy = Math.sin(b.yaw);
    for (const [a, c] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const lx = (a * b.depth) / 2;
      const lz = (c * b.front) / 2;
      base = Math.min(base, hf.heightAt(b.x + lx * cy + lz * sy, b.z - lx * sy + lz * cy));
    }
    base -= 0.4;
    const under = hC - base;
    const h = facadeHeight(kind, floors) + under;
    _e.set(0, b.yaw, 0);
    _q.setFromEuler(_e);
    _m.compose(_p.set(b.x, base, b.z), _q, _s.set(b.depth, h, b.front));
    buildings.setMatrixAt(nb, _m);
    const pal = ZONE_PALETTE[b.zone];
    buildings.setColorAt(nb, _c.setHex(pal[Math.floor(rand() * pal.length)]));
    const shutters = b.zone === 'vieux' ? (rand() < 0.25 ? 1 : 0) : rand() < 0.55 ? 1 : 0;
    style.set([kind, Math.floor(rand() * 997), under, shutters], nb * 4);
    _m.compose(_p.set(b.x, base + h - 0.05, b.z), _q, _s.set(b.depth + 0.9, 1.3 + rand() * 0.8, b.front + 0.9));
    roofs.setMatrixAt(nb, _m);
    const zinc = b.zone === 'gauche' && rand() < 0.15;
    const rp = zinc ? ZINC : TILES;
    roofs.setColorAt(nb, _c.setHex(rp[Math.floor(rand() * rp.length)]));
    quarterCounts[b.zone]++;
    nb++;
  }
  buildings.geometry.setAttribute('aStyle', new THREE.InstancedBufferAttribute(style, 4));
  for (const im of [buildings, roofs]) {
    im.count = nb;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = false;
    im.receiveShadow = true;
  }

  // --- Platanes et arbres des collines
  const maxT = 620;
  const trees = new THREE.InstancedMesh(treeGeometry(), structureMat, maxT);
  trees.name = 'lyon:trees';
  let nt = 0;
  const addTree = (x: number, z: number, sc: number): void => {
    if (nt >= maxT) return;
    const y = hf.heightAt(x, z);
    _e.set(0, rand() * Math.PI * 2, 0);
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y - 0.1, z), _q, _s.set(sc, sc * (0.85 + rand() * 0.35), sc));
    trees.setMatrixAt(nt, _m);
    const g = 0.82 + rand() * 0.18;
    trees.setColorAt(nt, _c.setRGB(g, g * (0.95 + rand() * 0.05), g * 0.9));
    nt++;
  };
  const pnt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const rgt = new THREE.Vector3();
  // berges du Rhône (côté fleuve = droite du pilote, cap sud) et côté ville
  for (let s = 290; s <= 505; s += 9) {
    spline.frameAt(s, pnt, tan, rgt);
    for (const lat of [W + 4.5, W + 12, -(W + 5)]) {
      const x = pnt.x + rgt.x * lat;
      const z = pnt.z + rgt.z * lat;
      if (Math.abs(x - RHONE.x) < RHONE.halfWidth + 2) continue;
      addTree(x, z, 0.95 + rand() * 0.3);
    }
  }
  // Bellecour : alignements sur les bords sud et ouest
  for (let x = BELLECOUR.x0 + 2; x <= BELLECOUR.x1 - 2; x += 7) addTree(x, BELLECOUR.z1 - 1.5, 0.8);
  for (let z = BELLECOUR.z0 + 2; z <= BELLECOUR.z1 - 6; z += 7) addTree(BELLECOUR.x0 + 1.5, z, 0.8);
  // Platanes des quais de Saône (au bord du parapet), hors piste et hors place Saint-Jean
  for (const x of [SAONE.x - SAONE.halfWidth - 2, SAONE.x + SAONE.halfWidth + 2]) {
    for (let z = -300; z <= 300; z += 11) {
      if (Math.abs(spline.lateralOf(x, z)) < W + 4) continue;
      if (VIEUX_LYON_KEEP_OUT.some((k) => x > k.x0 && x < k.x1 && z > k.z0 && z < k.z1)) continue;
      if (Math.abs(z - PASSERELLE_Z) < 6) continue;
      addTree(x, z, 0.75 + rand() * 0.2);
    }
  }
  // Fourvière boisée
  for (let a = 0; a < 4000 && nt < maxT; a++) {
    const x = -340 + rand() * 240;
    const z = -270 + rand() * 300;
    const y = hf.heightAt(x, z);
    if (y < 2.5) continue;
    if (Math.abs(spline.lateralOf(x, z)) < W + 4) continue;
    let bad = false;
    for (const c of exclusions) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r - 4) ** 2) bad = true;
    if (bad) continue;
    addTree(x, z, 0.8 + rand() * 0.6);
  }
  trees.count = nt;
  trees.instanceMatrix.needsUpdate = true;
  if (trees.instanceColor) trees.instanceColor.needsUpdate = true;
  trees.computeBoundingSphere();
  trees.castShadow = true;

  // --- Réverbères : ponts (sur le parapet), berges, ligne droite de départ, traversée de la Presqu'île
  const spots: Array<{ x: number; y: number; z: number }> = [];
  const lampAt = (s: number, lat: number, onWall: boolean): void => {
    spline.frameAt(((s % L) + L) % L, pnt, tan, rgt);
    spots.push({ x: pnt.x + rgt.x * lat, y: onWall ? pnt.y + 0.9 : pnt.y - 0.05, z: pnt.z + rgt.z * lat });
  };
  for (const br of bridges) {
    for (let s = br.s0; s <= br.s1 + 0.1; s += (br.s1 - br.s0) / 3) {
      lampAt(s, W + 0.25, true);
      lampAt(s, -(W + 0.25), true);
    }
  }
  const puddleFree = (s: number): boolean => PUDDLES.every((p) => Math.abs(s - p.s) > 2);
  for (let s = 290; s <= 505; s += 18) if (puddleFree(s)) lampAt(s, W + 2, false);
  for (let s = 8; s <= 40; s += 16) {
    lampAt(s, W + 2, false);
    lampAt(s, -(W + 2), false);
  }
  for (let s = 615; s <= 790; s += 22) lampAt(s, (Math.round(s / 22) % 2 === 0 ? 1 : -1) * (W + 2), false);
  for (let s = 1500; s <= 1700; s += 24) lampAt(s, W + 2, false);
  // Fusionnés dans les maillages statiques (structure + lumières) : 0 draw call propre.
  const pole = new THREE.CylinderGeometry(0.09, 0.13, 4.2, 5, 1, true);
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const sp of spots) addLamp(statics, glow, sp.x, sp.y, sp.z, pole, box);
  pole.dispose();
  box.dispose();
  const lampSpots = spots.map((sp) => new THREE.Vector3(sp.x, sp.y + 3.95, sp.z));

  return {
    meshes: [buildings, roofs, trees],
    buildingCount: nb,
    rowBuildingCount: Math.min(rows.length, nb),
    treeCount: nt,
    lampCount: spots.length,
    lampSpots,
    quarterCounts,
    facadeMaterial: facadeMat,
  };
}
