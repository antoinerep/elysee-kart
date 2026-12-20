/**
 * Lyon — décor répété en InstancedMesh (1 draw call par famille) : immeubles à fenêtres (couleur par
 * instance selon le quartier), toits (tuiles / zinc), platanes, réverbères (mât + lanterne lumineuse).
 * Les géométries passent par GeometryBatch : elles ont toujours un attribut `color` (sinon le
 * matériau à vertex colors partagé les rendrait noires).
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

/** Nombre d'immeubles (et de toits) instanciés : 58 triangles par paire. */
export const BUILDING_BUDGET = 620;
export type Quarter = 'vieux' | 'presqu' | 'croix' | 'gauche';
const QUARTERS: readonly Quarter[] = ['vieux', 'presqu', 'croix', 'gauche'];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();

const VIEUX_LYON = [PAL.ocre, PAL.rose, PAL.orange, PAL.yellow, PAL.ochreDark, 0xd98c5f, 0xe7b07a];
const PRESQU_ILE = [PAL.cream, PAL.beige, 0xe9d2b0, 0xe2b98a, 0xeec0b0, 0xf0e2c8];
const RIVE_GAUCHE = [PAL.beige, 0xdcc5a0, 0xc9b28c, PAL.cream, 0xd7a98a, 0xe0cdb0];
const CROIX_ROUSSE = [PAL.ocre, PAL.rose, PAL.yellow, 0xe7b07a, PAL.cream];
const TILES = [PAL.tile, 0xa8472a, 0xc0603a, 0x9c4a30];
const ZINC = [PAL.slate, 0x777d88, 0x5f6672];

/** Immeuble unitaire (1×1×1, base à y = 0) : corps blanc (teinté par instance) + fenêtres sombres. */
function buildingGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  b.add(box, new THREE.Matrix4().makeTranslation(0, 0.5, 0), 0xffffff);
  box.dispose();
  const win = new THREE.Color(PAL.window);
  const corners = (face: number, x: number, y: number, w: number, h: number): THREE.Vector3[] => {
    // face 0:+z 1:-z 2:+x 3:-x ; x = position le long de la face
    const o = 0.503;
    const pts: Array<[number, number]> = [
      [x - w / 2, y - h / 2],
      [x + w / 2, y - h / 2],
      [x + w / 2, y + h / 2],
      [x - w / 2, y + h / 2],
    ];
    return pts.map(([a, yy]) => {
      if (face === 0) return new THREE.Vector3(a, yy, o);
      if (face === 1) return new THREE.Vector3(-a, yy, -o);
      if (face === 2) return new THREE.Vector3(o, yy, -a);
      return new THREE.Vector3(-o, yy, a);
    });
  };
  const normals = [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)];
  for (let f = 0; f < 4; f++) {
    for (const x of [-0.22, 0.22]) {
      for (const y of [0.4, 0.72]) {
        const [a, c, d, e] = corners(f, x, y, 0.17, 0.13);
        b.quad(a, c, d, e, win, normals[f]);
      }
    }
    // rez-de-chaussée (vitrines)
    const [a, c, d, e] = corners(f, 0, 0.09, 0.7, 0.1);
    b.quad(a, c, d, e, win, normals[f]);
  }
  return b.build();
}

/** Toit à deux pans unitaire (largeur x 1, hauteur 1, profondeur z 1), base à y = 0, blanc. */
function roofGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const c = new THREE.Color(0xffffff);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  b.tri(V(-0.5, 0, 0.5), V(0.5, 0, 0.5), V(0, 1, 0.5), c, V(0, 0, 1));
  b.tri(V(-0.5, 0, -0.5), V(0.5, 0, -0.5), V(0, 1, -0.5), c, V(0, 0, -1));
  b.quad(V(-0.5, 0, -0.5), V(-0.5, 0, 0.5), V(0, 1, 0.5), V(0, 1, -0.5), c, V(-1, 0.5, 0));
  b.quad(V(0.5, 0, -0.5), V(0.5, 0, 0.5), V(0, 1, 0.5), V(0, 1, -0.5), c, V(1, 0.5, 0));
  return b.build();
}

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

function lampPostGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const pole = new THREE.CylinderGeometry(0.09, 0.13, 4.2, 5, 1, true);
  const box = new THREE.BoxGeometry(1, 1, 1);
  b.add(pole, new THREE.Matrix4().makeTranslation(0, 2.1, 0), 0x2f3438);
  b.add(box, new THREE.Matrix4().compose(new THREE.Vector3(0, 4.25, 0), new THREE.Quaternion(), new THREE.Vector3(0.5, 0.12, 0.5)), 0x2f3438);
  b.add(box, new THREE.Matrix4().compose(new THREE.Vector3(0, 3.65, 0), new THREE.Quaternion(), new THREE.Vector3(0.3, 0.12, 0.3)), 0x2f3438);
  pole.dispose();
  box.dispose();
  return b.build();
}

function lampHeadGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const box = new THREE.BoxGeometry(0.42, 0.5, 0.42);
  b.add(box, new THREE.Matrix4().makeTranslation(0, 3.95, 0), 0xffe3a6);
  box.dispose();
  return b.build();
}

interface Circle {
  x: number;
  z: number;
  r: number;
}

export interface CityResult {
  meshes: THREE.Object3D[];
  buildingCount: number;
  treeCount: number;
  lampCount: number;
  /** Immeubles par quartier (Vieux-Lyon, Presqu'île, Croix-Rousse, rive gauche). */
  quarterCounts: Record<Quarter, number>;
}

export function buildCity(
  spline: TrackSpline,
  hf: HeightField,
  trab: Traboule,
  bridges: BridgeSpan[],
  structureMat: THREE.Material,
  glowMat: THREE.Material,
): CityResult {
  const rand = mulberry32(1793);
  const W = spline.wallHalfWidth;
  const L = spline.length;
  const exclusions: Circle[] = [
    { x: OPERA_POS.x, z: OPERA_POS.z, r: 24 },
    { x: BASILICA_POS.x, z: BASILICA_POS.z, r: 40 },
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
  const quarterCounts: Record<Quarter, number> = { vieux: 0, presqu: 0, croix: 0, gauche: 0 };

  // --- Immeubles + toits
  // 1) Candidats sur une grille couvrant toute l'emprise (aucun plafond pendant le balayage, sinon
  //    les colonnes ouest épuisent le budget) ; 2) tirage pondéré sans remise (clé u^(1/w),
  //    Efraimidis–Spirakis) : poids fort près du tracé et dans les quartiers clés.
  const maxB = BUILDING_BUDGET;
  const bGeo = buildingGeometry();
  const rGeo = roofGeometry();
  const buildings = new THREE.InstancedMesh(bGeo, structureMat, maxB);
  const roofs = new THREE.InstancedMesh(rGeo, structureMat, maxB);
  buildings.name = 'lyon:buildings';
  roofs.name = 'lyon:roofs';
  interface Cand {
    x: number;
    z: number;
    w: number;
    d: number;
    base: number;
    hC: number;
    dist: number;
    yaw: number;
    zone: Quarter;
    key: number;
  }
  const cands: Cand[] = [];
  const cell = 12;
  for (let gx = -430; gx <= 470; gx += cell) {
    for (let gz = -420; gz <= 420; gz += cell) {
      const x = gx + (rand() - 0.5) * 3;
      const z = gz + (rand() - 0.5) * 3;
      const w = 7.5 + rand() * 3.5;
      const d = 7.5 + rand() * 3.5;
      const u = rand();
      const half = Math.hypot(w, d) / 2;
      const pr = spline.project(tmp.set(x, 0, z));
      const dist = Math.abs(pr.lateral);
      if (dist < W + 2.5 + half || dist > 300) continue;
      if (excluded(x, z, half)) continue;
      const hC = hf.heightAt(x, z);
      const westBank = x < SAONE.x;
      if (westBank && hC > 3) continue; // pentes boisées de Fourvière
      let base = hC;
      for (const [dx, dz] of [
        [-w / 2, -d / 2],
        [w / 2, -d / 2],
        [w / 2, d / 2],
        [-w / 2, d / 2],
      ] as const) {
        base = Math.min(base, hf.heightAt(x + dx, z + dz));
      }
      base -= 0.4;
      const zone: Quarter = westBank ? 'vieux' : x > RHONE.x ? 'gauche' : hC > 1 ? 'croix' : 'presqu';
      // poids : quartier × proximité du tracé (× rives)
      // (Vieux-Lyon : seulement la bande entre Saône et Fourvière ; au-delà, faubourgs ordinaires)
      let wt = zone === 'gauche' || (zone === 'vieux' && x < -200) ? 1 : zone === 'croix' ? 2.5 : 4;
      wt *= dist < 45 ? 3 : dist < 90 ? 1.8 : dist < 160 ? 1 : 0.25;
      for (const r of RIVERS) if (Math.abs(Math.abs(x - r.x) - r.halfWidth) < 30) wt *= 1.6;
      cands.push({ x, z, w, d, base, hC, dist, yaw: Math.atan2(pr.tangent.x, pr.tangent.z), zone, key: Math.log(Math.max(u, 1e-9)) / wt });
    }
  }
  cands.sort((a, b) => b.key - a.key);
  const chosen = cands.slice(0, maxB);
  let nb = 0;
  for (const c of chosen) {
    let palette: readonly number[];
    let h: number;
    let tiles: boolean;
    if (c.zone === 'vieux') {
      palette = VIEUX_LYON;
      h = 12 + rand() * 5;
      tiles = true;
    } else if (c.zone === 'gauche') {
      palette = RIVE_GAUCHE;
      h = 14 + rand() * 10;
      tiles = rand() < 0.35;
    } else if (c.zone === 'croix') {
      palette = CROIX_ROUSSE;
      h = 10 + rand() * 5;
      tiles = true;
    } else {
      palette = PRESQU_ILE;
      h = 15 + rand() * 6;
      tiles = rand() < 0.45;
    }
    if (c.dist > 120) h += rand() * 10;
    h += c.hC - c.base;
    _e.set(0, c.yaw, 0);
    _q.setFromEuler(_e);
    _m.compose(_p.set(c.x, c.base, c.z), _q, _s.set(c.w, h, c.d));
    buildings.setMatrixAt(nb, _m);
    buildings.setColorAt(nb, _c.setHex(palette[Math.floor(rand() * palette.length)]));
    _m.compose(_p.set(c.x, c.base + h, c.z), _q, _s.set(c.w + 0.7, 2.2 + rand() * 1.6, c.d + 0.7));
    roofs.setMatrixAt(nb, _m);
    const rp = tiles ? TILES : ZINC;
    roofs.setColorAt(nb, _c.setHex(rp[Math.floor(rand() * rp.length)]));
    nb++;
  }
  for (const q of QUARTERS) quarterCounts[q] = chosen.filter((c) => c.zone === q).length;
  for (const im of [buildings, roofs]) {
    im.count = nb;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = false;
    im.receiveShadow = true;
  }

  // --- Platanes et arbres des collines
  const maxT = 520;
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
  const posts = new THREE.InstancedMesh(lampPostGeometry(), structureMat, spots.length);
  const heads = new THREE.InstancedMesh(lampHeadGeometry(), glowMat, spots.length);
  posts.name = 'lyon:lampPosts';
  heads.name = 'lyon:lampHeads';
  spots.forEach((sp, i) => {
    _m.makeTranslation(sp.x, sp.y, sp.z);
    posts.setMatrixAt(i, _m);
    heads.setMatrixAt(i, _m);
  });
  for (const im of [posts, heads]) {
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  }
  posts.castShadow = true;

  return { meshes: [buildings, roofs, trees, posts, heads], buildingCount: nb, treeCount: nt, lampCount: spots.length, quarterCounts };
}

