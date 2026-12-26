/**
 * Repas présidentiel — décor : salle de réception (parquet, murs à moulures, rideaux rouges, lustres,
 * fanions), table en U (nappe, jupe plissée, bord brodé), grandes pièces de service (bouteille-tunnel,
 * baguette du raccourci, plateau de fromages, pont-couteau, saucière renversée, cloche d'argent, pièce
 * montée, plateau de service sous le grand saut, chandeliers, panier de pain, carafe, serviettes,
 * cartons de placement), vaisselle répétée instanciée et convives.
 *
 * Budget (draw calls) : salle 1 + pièces de service 1 + flammes 1 + turbos du raccourci 1 + 6 InstancedMesh
 * (verres, flûtes, assiettes, couteaux, fourchettes, cuillères) + convives 1 = 11.
 */
import * as THREE from 'three';
import type { BuiltTrack } from '../../TrackBuilder';
import { PropKit, REP, repasMaterial } from './kit';
import { GAP_TRAY_HALF, KNIFE_BRIDGE, NAPKIN_RAMP, PARQUET_Y, PILLARS, PLATES, REPAS, STAINS } from './layout';
import { CONVIVES, CONVIVE_SCALE, buildConvives, type Convives } from './convives';
import { buildRepasFlight } from './flight';
import * as D from './dessertDishes';
import { CAKE_SITE, MOUSE_LANE, SOUTH_MIRROR, WEST_MIRROR } from './dessertSite';
import { fluteGeometry, forkGeometry, instanced, knifeGeometry, plateGeometry, spoonGeometry, wineGlassGeometry, type Placement } from './tableware';
import type { Steps } from '../../../core/steps';

export interface RepasDecorSpec {
  track: BuiltTrack;
  gap: [number, number];
  plates: Array<[number, number]>;
  corridor: { x: number; z0: number; z1: number; half: number };
  turbos: Array<{ center: THREE.Vector3; length: number; half: number }>;
  bottle: { x: number; z0: number; z1: number; r: number };
  plateRise: number;
  /** Zone de vol : pied du tremplin (abscisse) et réception (m depuis le pied). */
  flight: { footS: number; landing: readonly [number, number] };
  /** Variante « Le dessert » : les plats salés et les verres ne sont pas construits, les desserts prennent leur place. */
  dessert?: boolean;
}

export interface RepasDecor {
  update(dt: number, time: number): void;
  /** Verres posés sur la piste : cylindres solides (fixes). */
  obstacles: { position: THREE.Vector3; radius: number }[];
  convives: Convives;
  stats: { glasses: number; flutes: number; plates: number; cutlery: number; chandeliers: number; convives: number; triangles: number };
}

const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

/** Ajoute une géométrie (consommée) au lot, transformée (position, rotation YXZ, échelle). */
function addGeo(kit: PropKit, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): void {
  _e.set(rx, ry, rz, 'YXZ');
  _q.setFromEuler(_e);
  _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
  kit.batch.add(geo, _m, color);
  geo.dispose();
}

/** Retourne une géométrie (faces et normales vers l'intérieur) : tunnels vus de dedans. */
function insideOut(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 3) {
    for (const a of [pos, nor]) {
      const x = a.getX(i + 1);
      const y = a.getY(i + 1);
      const z = a.getZ(i + 1);
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  if (g !== geo) geo.dispose();
  return g;
}

export function* buildRepasDecor(spec: RepasDecorSpec): Steps<RepasDecor> {
  // propres à cette construction : une autre peut avancer entre deux étapes (core/steps.ts)
  const _p = new THREE.Vector3();
  const { track, dessert = false } = spec;
  const linen = dessert ? D.SWEET : REP;
  const spline = track.spline;
  const W = track.wallHalfWidth;
  const T = REPAS.tableHalf;
  const VH = REPAS.voidHalf;
  const Z0 = REPAS.baseZ0;
  const Z1 = REPAS.baseZ1;
  const TIP = REPAS.tipZ;
  const latAbs = (x: number, z: number): number => Math.abs(spline.lateralOf(x, z));
  const clearOfTrack = (x: number, z: number, r: number): boolean => latAbs(x, z) > W + 1 + r;

  const room = new PropKit();
  const props = new PropKit();
  const glow = new PropKit();

  // ══════════════════════════════════════════════════════════ Salle
  const HALL_X = REPAS.hallX;
  const HZ0 = REPAS.hallZ0;
  const HZ1 = REPAS.hallZ1;
  const CEIL = 235;
  const wallH = CEIL - PARQUET_Y;
  // Parquet : lames de 8 m
  {
    const step = 8;
    for (let x = -HALL_X, i = 0; x < HALL_X; x += step, i++) {
      room.quad(V(x, PARQUET_Y, HZ0), V(x + step, PARQUET_Y, HZ0), V(x + step, PARQUET_Y, HZ1), V(x, PARQUET_Y, HZ1), i % 2 === 0 ? REP.parquetA : REP.parquetB, UP);
    }
    // Tapis rouge sous la table
    room.quad(V(-T - 30, PARQUET_Y + 0.1, Z0 - 30), V(T + 30, PARQUET_Y + 0.1, Z0 - 30), V(T + 30, PARQUET_Y + 0.1, TIP + 30), V(-T - 30, PARQUET_Y + 0.1, TIP + 30), REP.curtainDark, UP);
  }
  // Plafond à caissons (vu d'en dessous)
  room.quad(V(-HALL_X, CEIL, HZ0), V(HALL_X, CEIL, HZ0), V(HALL_X, CEIL, HZ1), V(-HALL_X, CEIL, HZ1), REP.wallCream, V(0, -1, 0));
  for (let x = -HALL_X + 40; x < HALL_X; x += 80) {
    for (let z = HZ0 + 40; z < HZ1; z += 80) {
      room.prim('box', x, CEIL - 1.5, z, 60, 2, 60, REP.wallGold);
      room.prim('box', x, CEIL - 3, z, 46, 2, 46, REP.moulding);
    }
  }
  // Murs : lambris, pilastres, cadres de moulure, fenêtres à rideaux rouges, corniche
  const wall = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, windows: boolean): void => {
    const n = V(nx, 0, nz);
    room.quad(V(ax, PARQUET_Y, az), V(bx, PARQUET_Y, bz), V(bx, CEIL, bz), V(ax, CEIL, az), REP.wallCream, n);
    const len = Math.hypot(bx - ax, bz - az);
    const ux = (bx - ax) / len;
    const uz = (bz - az) / len;
    const ry = Math.atan2(nx, nz);
    const at = (u: number, off: number): [number, number] => [ax + ux * u + nx * off, az + uz * u + nz * off];
    // lambris bas + corniche
    {
      const [cx, cz] = at(len / 2, 1);
      room.prim('box', cx, PARQUET_Y + 15, cz, len, 30, 2, REP.wallGold, ry);
      room.prim('box', cx, CEIL - 8, cz, len, 16, 4, REP.moulding, ry);
      room.prim('box', cx, CEIL - 18, cz, len, 4, 3, REP.wallGold, ry);
    }
    const bay = 60;
    for (let u = 0; u <= len + 0.1; u += bay) {
      const [px, pz] = at(u, 2);
      room.prim('box', px, PARQUET_Y + wallH / 2, pz, 8, wallH, 4, REP.moulding, ry);
      room.prim('box', px, PARQUET_Y + 34, pz, 10, 6, 5, REP.wallGold, ry);
      if (u + bay > len + 0.1) break;
      const [mx, mz] = at(u + bay / 2, 1.2);
      if (windows && Math.floor(u / bay) % 2 === 0) {
        // Fenêtre (nuit bleutée) + rideaux de velours rouge drapés
        room.prim('box', mx, PARQUET_Y + 130, mz, 30, 150, 0.6, REP.window, ry);
        room.prim('box', mx, PARQUET_Y + 207, mz, 40, 6, 3, REP.wallGold, ry);
        for (const side of [-1, 1]) {
          const [qx, qz] = at(u + bay / 2 + side * 17, 3);
          for (let k = 0; k < 3; k++) {
            const [kx, kz] = [qx + ux * side * (k - 1) * 2.2, qz + uz * side * (k - 1) * 2.2];
            room.prim('cyl8', kx, PARQUET_Y + 103, kz, 2.2, 206, 2.2, k === 1 ? REP.curtainDark : REP.curtain, 0);
          }
          const [tx, tz] = at(u + bay / 2 + side * 15, 4);
          room.prim('box', tx, PARQUET_Y + 70, tz, 4, 3, 4, REP.gold, ry); // embrasse dorée
        }
        room.prim('box', mx, PARQUET_Y + 200, mz + 0, 42, 14, 4, REP.curtain, ry); // lambrequin
      } else {
        // Panneau à moulure dorée (cadre)
        room.prim('box', mx, PARQUET_Y + 70, mz, 36, 2, 1, REP.wallGold, ry);
        room.prim('box', mx, PARQUET_Y + 190, mz, 36, 2, 1, REP.wallGold, ry);
        const [lx, lz] = at(u + bay / 2 - 17, 1.2);
        const [rx2, rz2] = at(u + bay / 2 + 17, 1.2);
        room.prim('box', lx, PARQUET_Y + 130, lz, 2, 120, 1, REP.wallGold, ry);
        room.prim('box', rx2, PARQUET_Y + 130, rz2, 2, 120, 1, REP.wallGold, ry);
        room.dome(mx, PARQUET_Y + 190, mz, 6, 5, REP.gold);
      }
    }
  };
  wall(HALL_X, HZ0, HALL_X, HZ1, -1, 0, true);
  wall(-HALL_X, HZ1, -HALL_X, HZ0, 1, 0, true);
  wall(-HALL_X, HZ0, HALL_X, HZ0, 0, 1, false);
  wall(HALL_X, HZ1, -HALL_X, HZ1, 0, -1, false);
  // Grand miroir doré derrière l'hôte (mur nord)
  room.prim('box', 0, PARQUET_Y + 140, HZ0 + 2, 90, 150, 1, REP.gold);
  room.prim('box', 0, PARQUET_Y + 140, HZ0 + 2.8, 80, 140, 1, 0x9fb4c8);
  if (dessert) {
    // Miroirs des murs sud et ouest : les reflets de la pièce montée y sont posés par `dessert.ts`
    const { x, y0, w, h } = SOUTH_MIRROR;
    room.prim('box', x, y0 + h / 2, HZ1 - 2, w + 10, h + 10, 1, REP.gold);
    room.prim('box', x, y0 + h / 2, HZ1 - 2.8, w, h, 1, 0xb4c3cc);
    const m = WEST_MIRROR;
    room.prim('box', -HALL_X + 5.5, m.y0 + m.h / 2, m.z, 1, m.h + 10, m.w + 10, REP.gold);
    room.prim('box', -HALL_X + 6.3, m.y0 + m.h / 2, m.z, 1, m.h, m.w, 0xb4c3cc);
  }

  // ══════════════════════════════════════════════════════════ Table en U : nappe et jupe
  const CY = -0.12;
  const top = (x0: number, z0: number, x1: number, z1: number, c: number): void => room.quad(V(x0, CY, z0), V(x1, CY, z0), V(x1, CY, z1), V(x0, CY, z1), c, UP);
  top(-T, Z0, T, Z1, REP.underClothTop);
  top(VH, Z1, T, TIP, REP.underClothTop);
  top(-T, Z1, -VH, TIP, REP.underClothTop);
  // Bord brodé (bande dorée) le long des bords
  const BW = 2.2;
  const BY = -0.08;
  const band = (x0: number, z0: number, x1: number, z1: number): void => room.quad(V(x0, BY, z0), V(x1, BY, z0), V(x1, BY, z1), V(x0, BY, z1), REP.embroidery, UP);
  band(-T, Z0, T, Z0 + BW);
  band(T - BW, Z0, T, TIP);
  band(-T, Z0, -T + BW, TIP);
  band(VH, TIP - BW, T, TIP);
  band(-T, TIP - BW, -VH, TIP);
  band(VH, Z1, VH + BW, TIP);
  band(-VH - BW, Z1, -VH, TIP);
  band(-VH, Z1 - BW, VH, Z1);
  // Jupe plissée : bandes verticales (plis de 6 m), ourlet doré en haut
  const skirt = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number): void => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / 6));
    const f = V(nx, 0, nz);
    for (let i = 0; i < n; i++) {
      const u0 = i / n;
      const u1 = (i + 1) / n;
      const x0 = ax + (bx - ax) * u0;
      const z0 = az + (bz - az) * u0;
      const x1 = ax + (bx - ax) * u1;
      const z1 = az + (bz - az) * u1;
      room.quad(V(x0, -2.5, z0), V(x1, -2.5, z1), V(x1, PARQUET_Y + 2, z1), V(x0, PARQUET_Y + 2, z0), i % 2 === 0 ? linen.cloth : linen.clothShade, f);
      room.quad(V(x0 + nx * 0.4, 0, z0 + nz * 0.4), V(x1 + nx * 0.4, 0, z1 + nz * 0.4), V(x1 + nx * 0.4, -2.5, z1 + nz * 0.4), V(x0 + nx * 0.4, -2.5, z0 + nz * 0.4), REP.embroidery, f);
    }
  };
  skirt(T, Z0, T, TIP, 1, 0);
  skirt(-T, TIP, -T, Z0, -1, 0);
  skirt(-T, Z0, T, Z0, 0, -1);
  skirt(VH, TIP, T, TIP, 0, 1);
  skirt(-T, TIP, -VH, TIP, 0, 1);
  skirt(VH, Z1, VH, TIP, -1, 0);
  skirt(-VH, TIP, -VH, Z1, 1, 0);
  skirt(-VH, Z1, VH, Z1, 0, 1);

  // ══════════════════════════════════════════════════════════ Lustres et fanions
  const chandeliers: Array<[number, number, number?]> = [
    [0, -205],
    [-72, -60],
    [72, -60],
    [-72, 120],
    [72, 120],
    // Deux lustres descendus au-dessus du vol : on passe dessous (bas des pampilles ≥ 24 m, sans collision)
    [-3, REPAS.jumpZ + 2, 36],
    [-46, REPAS.jumpZ + 52, 38],
  ];
  yield;
  const HIGH_Y = 95;
  for (const [cx, cz, low] of chandeliers) {
    const CH_Y = low ?? HIGH_Y;
    room.prim('cyl6', cx, (CH_Y + CEIL) / 2 + 10, cz, 0.6, CEIL - CH_Y - 20, 0.6, REP.goldDark); // chaîne
    room.prim('cone8', cx, CH_Y + 18, cz, 5, 10, 5, REP.gold, 0, undefined, Math.PI); // coupe haute
    room.prim('cyl8', cx, CH_Y + 6, cz, 1.6, 24, 1.6, REP.gold); // fût
    room.dome(cx, CH_Y - 6, cz, 4, -5, REP.gold); // cul-de-lampe
    for (const [r, y, n] of [
      [16, CH_Y, 10],
      [10, CH_Y + 12, 7],
    ] as const) {
      room.prim('torus', cx, y, cz, r, r, 4, REP.gold, 0, undefined, Math.PI / 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const px = cx + Math.cos(a) * r;
        const pz = cz + Math.sin(a) * r;
        room.beam(V(cx, y + 3, cz), V(px, y, pz), 0.6, REP.gold);
        room.prim('cyl6', px, y + 2.2, pz, 0.7, 4, 0.7, REP.candle);
        glow.prim('cone8', px, y + 5, pz, 0.6, 1.8, 0.6, REP.flame);
        // pampilles de cristal
        glow.prim('cone4', px, y - 2.4, pz, 0.5, 2.2, 0.5, 0xdff4ff, 0, undefined, Math.PI);
      }
    }
  }
  // Guirlandes de fanions entre les lustres (couleurs génériques, aucun drapeau)
  const garland = (a: [number, number], b: [number, number]): void => {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const u0 = (i + 0.15) / n;
      const u1 = (i + 0.85) / n;
      const sag = (u: number): number => HIGH_Y + 22 - 14 * Math.sin(Math.PI * u);
      const p0 = V(a[0] + (b[0] - a[0]) * u0, sag(u0), a[1] + (b[1] - a[1]) * u0);
      const p1 = V(a[0] + (b[0] - a[0]) * u1, sag(u1), a[1] + (b[1] - a[1]) * u1);
      const um = (u0 + u1) / 2;
      const tip = V(a[0] + (b[0] - a[0]) * um, sag(um) - 5, a[1] + (b[1] - a[1]) * um);
      const c = new THREE.Color(REP.pennants[i % REP.pennants.length]);
      const nrm = V(-(b[1] - a[1]), 0, b[0] - a[0]).normalize();
      room.batch.tri(p0, p1, tip, c, nrm);
      room.batch.tri(p0, p1, tip, c, nrm.clone().negate());
    }
  };
  garland([0, -205], [72, -60]);
  garland([0, -205], [-72, -60]);
  garland([72, -60], [72, 120]);
  garland([-72, -60], [-72, 120]);
  garland([72, 120], [-72, 120]);

  // ══════════════════════════════════════════════════════════ Grandes pièces de service
  // Bouteille couchée en tunnel (allée extérieure est)
  if (dessert) D.biscuitTunnel(props, spec.bottle, insideOut);
  else {
    const B = spec.bottle;
    const len = B.z1 - B.z0;
    const zc = (B.z0 + B.z1) / 2;
    const yc = B.r - 2.6;
    const body = (): THREE.CylinderGeometry => new THREE.CylinderGeometry(B.r, B.r, len, 18, 1, true);
    addGeo(props, body(), REP.bottle, B.x, yc, zc, Math.PI / 2);
    addGeo(props, insideOut(body()), REP.bottleDark, B.x, yc, zc, Math.PI / 2);
    addGeo(props, new THREE.CylinderGeometry(B.r + 0.15, B.r + 0.15, 14, 18, 1, true), REP.label, B.x, yc, zc + 2, Math.PI / 2);
    addGeo(props, new THREE.CylinderGeometry(B.r + 0.2, B.r + 0.2, 2.2, 18, 1, true), REP.gold, B.x, yc, zc - 6, Math.PI / 2);
    addGeo(props, new THREE.TorusGeometry(B.r, 0.7, 4, 18), REP.bottleDark, B.x, yc, B.z0, 0);
    // épaulement à la sortie (anneau évasé)
    addGeo(props, new THREE.CylinderGeometry(B.r * 0.97, B.r, 4, 18, 1, true), REP.bottle, B.x, yc, B.z1 + 2, Math.PI / 2);
    addGeo(props, new THREE.TorusGeometry(B.r * 0.97, 0.9, 4, 18), REP.gold, B.x, yc, B.z1 + 4, 0);
    // bouchon tombé à côté
    addGeo(props, new THREE.CylinderGeometry(2.2, 2.0, 5, 10), 0xc8a06a, B.x + 18, 2.2, B.z1 + 8, Math.PI / 2, 0.6);
  }

  // Baguette du raccourci : demi-tube creux au-dessus du couloir de miettes
  {
    const C = spec.corridor;
    let za = C.z0;
    let zb = C.z1;
    for (let z = (C.z0 + C.z1) / 2; z > C.z0; z -= 0.5) if (latAbs(C.x, z) > W + 7) za = z;
    for (let z = (C.z0 + C.z1) / 2; z < C.z1; z += 0.5) if (latAbs(C.x, z) > W + 7) zb = z;
    const len = zb - za;
    const zc = (za + zb) / 2;
    const r = C.half + 2.3;
    const arch = (): THREE.CylinderGeometry => new THREE.CylinderGeometry(r, r, len, 14, 1, true, -Math.PI / 2, Math.PI);
    addGeo(props, arch(), REP.crust, C.x, 0, zc, -Math.PI / 2);
    addGeo(props, insideOut(arch()), REP.cheeseWhite, C.x, 0, zc, -Math.PI / 2);
    if (dessert) D.chocolateChips(props, C.x, r, za, zb);
    // grignes (entailles dorées) et quignons
    for (let i = 0; i < 6; i++) {
      const z = za + ((i + 0.5) / 6) * len;
      addGeo(props, new THREE.BoxGeometry(1.6, 0.5, 7), REP.bread, C.x + (i % 2 ? 0.8 : -0.8), r - 0.05, z, 0, 0.35);
    }
    for (const z of [za, zb]) addGeo(props, new THREE.TorusGeometry(r, 0.9, 4, 10, Math.PI), REP.breadDark, C.x, 0, z, 0);
    // miettes éparpillées
    for (let i = 0; i < 14; i++) {
      const z = za - 6 + ((i * 37) % 100) / 100 * (len + 12);
      const x = C.x + (i % 2 ? 1 : -1) * (r + 1 + (i % 3));
      addGeo(props, new THREE.DodecahedronGeometry(0.5 + (i % 3) * 0.2, 0), REP.crumbs, x, 0.3, z, i, i * 0.7);
    }
  }

  // Plateau de fromages dans la poche du détour (entre la piste et la baguette)
  {
    const C = spec.corridor;
    const bx = (C.x - C.half - 2.5 + 73) / 2;
    const bz = -26;
    const bw = 9;
    const bl = 40;
    if (dessert) D.sweetBoard(props, bx, bz, bw, bl);
    else {
    addGeo(props, new THREE.BoxGeometry(bw, 1, bl), 0x9a6a3a, bx, 0.5, bz);
    addGeo(props, new THREE.CylinderGeometry(3.4, 3.4, 2, 12), REP.cheeseWhite, bx, 2, bz - 12); // camembert
    addGeo(props, new THREE.CylinderGeometry(3.42, 3.42, 0.3, 12), 0xd8c89a, bx, 3.05, bz - 12);
    addGeo(props, new THREE.CylinderGeometry(3.2, 3.2, 3.2, 3), REP.cheeseYellow, bx, 2.6, bz - 1, 0, 0.4); // comté
    addGeo(props, new THREE.BoxGeometry(5, 3.6, 5), REP.cheeseBlue, bx, 2.8, bz + 8); // bleu
    for (let i = 0; i < 7; i++) addGeo(props, new THREE.SphereGeometry(0.9, 6, 4), REP.grape, bx + (i % 3) - 1, 1.6 + Math.floor(i / 3) * 0.9, bz + 15 + (i % 2));
    }
  }
  yield;

  // Assiettes plates traversées (la piste passe dessus ; le rebord dépasse des murs)
  for (const p of PLATES) {
    const [cx, cz] = p.c;
    const r = p.r;
    const lat = new THREE.LatheGeometry(
      [V(0.01, 0.0, 0), V(r * 0.7, 0.0, 0), V(r * 0.82, spec.plateRise * 0.6, 0), V(r * 1.0, spec.plateRise * 0.95, 0), V(r * 1.03, spec.plateRise * 0.6, 0), V(r * 0.95, -0.1, 0)].map((v) => new THREE.Vector2(v.x, v.y)),
      28,
    );
    addGeo(props, lat, REP.porcelain, cx, -0.05, cz);
    addGeo(props, new THREE.TorusGeometry(r * 0.98, 0.12, 3, 28), REP.gold, cx, spec.plateRise * 0.95 - 0.02, cz, Math.PI / 2);
  }

  // Assiettes creuses (épingles relevées) : lèvre de porcelaine sur la demi-couronne extérieure
  const bowlCenters: Array<[number, number]> = [
    [REPAS.hairpinX, REPAS.hairpinZ],
    [-REPAS.hairpinX, REPAS.hairpinZ],
  ];
  for (const [cx, cz] of bowlCenters) {
    const ro = REPAS.hairpinR + W;
    const prof = [
      [ro + 0.3, -0.1],
      [ro + 0.9, 3.6],
      [ro + 3, 4.1],
      [ro + 4.6, 3.6],
      [ro + 5, 0],
    ].map(([a, b]) => new THREE.Vector2(a, b));
    addGeo(props, new THREE.LatheGeometry(prof, 20, -Math.PI / 2, Math.PI), REP.porcelain, cx, 0, cz);
    addGeo(props, new THREE.TorusGeometry(ro + 3, 0.15, 3, 20, Math.PI), REP.gold, cx, 4.15, cz, Math.PI / 2);
    // fond de l'assiette creuse (centre de l'épingle)
    addGeo(props, new THREE.CylinderGeometry(REPAS.hairpinR - W - 0.5, REPAS.hairpinR - W - 0.5, 0.2, 20), dessert ? D.SWEET.custard : REP.porcelainShade, cx, 0.05, cz);
  }
  // Cloche d'argent (centre de l'épingle est) et pièce montée (centre de l'épingle ouest)
  {
    const [cx, cz] = bowlCenters[0];
    const rr = REPAS.hairpinR - W - 1.5;
    if (dessert) D.floatingIsland(props, cx, cz, rr);
    else {
    addGeo(props, new THREE.SphereGeometry(rr, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), REP.silver, cx, 0.1, cz, 0, 0, 0, 1, 0.85, 1);
    addGeo(props, new THREE.TorusGeometry(rr, 0.35, 4, 18), REP.silverDark, cx, 0.3, cz, Math.PI / 2);
    addGeo(props, new THREE.SphereGeometry(1.3, 8, 5), REP.silverDark, cx, rr * 0.85 + 0.9, cz);
    }
  }
  yield;
  if (dessert) D.charlotte(props, -REPAS.hairpinX, REPAS.hairpinZ, REPAS.hairpinR - W - 1.5);
  else {
    const [cx, cz] = bowlCenters[1];
    const rb = REPAS.hairpinR - W - 1.5;
    const tiers = 9;
    const h = 30;
    for (let i = 0; i < tiers; i++) {
      const y = 0.9 + (i / tiers) * h;
      const r = rb * (1 - i / tiers) + 0.6;
      const n = Math.max(3, Math.round(r * 1.6));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + i * 0.4;
        addGeo(props, new THREE.SphereGeometry(1.4, 6, 4), i % 3 === 2 ? REP.caramel : REP.choux, cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
      }
    }
    addGeo(props, new THREE.ConeGeometry(rb * 0.75, h, 10), REP.caramel, cx, h / 2, cz);
    addGeo(props, new THREE.OctahedronGeometry(1.6, 0), REP.gold, cx, h + 2.5, cz);
  }

  buildRepasFlight(props, { track, ...spec.flight });

  // Plateau de service incliné + desserte sous le vol (traversé en biais : plus profond que la piste)
  {
    const z = REPAS.jumpZ;
    const drop = -6;
    const span = 2 * VH;
    const ang = Math.atan2(-drop, span);
    const L = Math.hypot(span, drop);
    const D = GAP_TRAY_HALF;
    addGeo(props, new THREE.BoxGeometry(L, 0.4, 2 * D), REP.silver, 0, drop / 2 - 0.25, z, 0, 0, -ang);
    for (const s of [-1, 1]) addGeo(props, new THREE.BoxGeometry(L, 0.9, 0.5), REP.gold, 0, drop / 2 + 0.1, z + s * D, 0, 0, -ang);
    for (const [lx, lz] of [
      [-VH + 1, z - D + 1],
      [VH - 1, z - D + 1],
      [-VH + 1, z + D - 1],
      [VH - 1, z + D - 1],
    ] as const) {
      const yTop = drop + ((VH - lx) / span) * -drop - 0.6;
      addGeo(props, new THREE.CylinderGeometry(0.5, 0.5, yTop - PARQUET_Y - 3, 6), REP.goldDark, lx, (yTop + PARQUET_Y + 3) / 2, lz);
      addGeo(props, new THREE.SphereGeometry(1.4, 8, 5), REP.black, lx, PARQUET_Y + 1.4, lz);
    }
    addGeo(props, new THREE.BoxGeometry(span - 1, 0.6, 2 * D - 2), REP.silverDark, 0, PARQUET_Y + 14, z);
    addGeo(props, new THREE.CylinderGeometry(5, 6, 6, 10), REP.choux, 0, PARQUET_Y + 17.3, z); // gâteau de secours
  }

  // Pont-couteau sur deux tasses retournées (allée extérieure ouest)
  {
    const zc = KNIFE_BRIDGE.z;
    const pr = spline.project(_p.set(KNIFE_BRIDGE.x, 0, zc));
    const cx = pr.point.x;
    const off = W + 5;
    for (const s of [-1, 1]) {
      addGeo(props, new THREE.CylinderGeometry(3.2, 4.2, 6.5, 12), REP.porcelain, cx + s * off, 3.25, zc);
      addGeo(props, new THREE.TorusGeometry(2.2, 0.5, 4, 8), REP.porcelain, cx + s * off, 3.2, zc + 4.2 * s, 0, Math.PI / 2);
      addGeo(props, new THREE.TorusGeometry(4.0, 0.15, 3, 14), REP.gold, cx + s * off, 0.6, zc, Math.PI / 2);
    }
    if (dessert) D.waferBridge(props, cx, zc, off);
    else {
      addGeo(props, new THREE.BoxGeometry(2 * off + 10, 0.5, 3.4), REP.steel, cx - 3, 6.8, zc);
      addGeo(props, new THREE.BoxGeometry(14, 1.6, 2.6), REP.silverDark, cx + off + 9, 7.3, zc);
    }
  }

  // Saucière renversée et sa coulée (entre l'allée intérieure ouest et l'allée extérieure)
  {
    const st = STAINS.find((s) => s.kind === 'sauce');
    if (st && dessert) D.chocolatePot(props, st.c[0] - 22, st.c[1] - 4, -REPAS.innerX - W - 1 - (st.c[0] - 22));
    else if (st) {
      const sx = st.c[0] - 22;
      const sz = st.c[1] - 4;
      addGeo(props, new THREE.SphereGeometry(4.5, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), REP.porcelain, sx, 2.3, sz, 0, 0.2, -1.35, 1.6, 1, 1);
      addGeo(props, new THREE.ConeGeometry(1.4, 4, 6), REP.porcelain, sx + 3, 1.6, sz + 5, 0, 0, -1.2);
      addGeo(props, new THREE.TorusGeometry(2, 0.5, 4, 8, Math.PI), REP.porcelain, sx - 2.5, 4, sz - 4, 0, 0, Math.PI / 2);
      // coulée de sauce sur la nappe jusqu'à la piste
      for (let i = 0; i < 6; i++) {
        const u = i / 5;
        const x = sx + 6 + (st.c[0] - sx - 6) * u;
        const z = sz + (st.c[1] - sz) * u + Math.sin(i * 2) * 1.2;
        addGeo(props, new THREE.CircleGeometry(2.6 - u, 8), REP.sauce, x, -0.04, z, -Math.PI / 2);
      }
    }
  }

  // Serviettes pliées « en mitre » de part et d'autre du tremplin-serviette
  {
    const pr = spline.project(_p.set(NAPKIN_RAMP[0], 0, NAPKIN_RAMP[1]));
    const t = pr.tangent;
    for (const s of [-1, 1]) {
      const x = pr.point.x - t.z * s * (W + 4);
      const z = pr.point.z + t.x * s * (W + 4);
      addGeo(props, new THREE.ConeGeometry(3.6, 9, 4), REP.napkinRed, x, 4.5, z, 0, Math.PI / 4, 0, 1, 1, 0.45);
      addGeo(props, new THREE.BoxGeometry(5.2, 0.6, 5.2), REP.napkinRed, x, 0.3, z);
    }
  }

  // Chandeliers de table (bougies allumées), carafe, panier de pain, coupe de fruits, cartons de placement
  const tableSpots: Array<[number, number]> = [];
  const candelabra = (x: number, z: number): void => {
    addGeo(props, new THREE.CylinderGeometry(3, 3.6, 1, 10), REP.gold, x, 0.5, z);
    addGeo(props, new THREE.CylinderGeometry(0.6, 0.9, 14, 8), REP.gold, x, 7.5, z);
    for (const a of [0, (2 * Math.PI) / 3, (4 * Math.PI) / 3]) {
      const px = x + Math.cos(a) * 4.5;
      const pz = z + Math.sin(a) * 4.5;
      props.beam(V(x, 13, z), V(px, 15.5, pz), 0.6, REP.gold);
      addGeo(props, new THREE.CylinderGeometry(1, 1, 1, 8), REP.gold, px, 15.8, pz);
      addGeo(props, new THREE.CylinderGeometry(0.6, 0.6, 6, 8), REP.candle, px, 19.3, pz);
      glow.prim('cone8', px, 23.2, pz, 0.55, 1.8, 0.55, REP.flame);
    }
    addGeo(props, new THREE.CylinderGeometry(0.6, 0.6, 7, 8), REP.candle, x, 17.5, z);
    glow.prim('cone8', x, 21.9, z, 0.55, 1.8, 0.55, REP.flame);
    tableSpots.push([x, z]);
  };
  const carafe = (x: number, z: number): void => {
    addGeo(props, new THREE.LatheGeometry([[0.01, 0], [4, 0], [4.6, 3], [4.2, 7], [1.6, 11], [1.4, 15], [1.9, 16]].map(([a, b]) => new THREE.Vector2(a, b)), 12), REP.glass, x, 0, z);
    addGeo(props, new THREE.LatheGeometry([[0.01, 0.2], [3.9, 0.2], [4.4, 3], [4.0, 6.2], [0.01, 6.2]].map(([a, b]) => new THREE.Vector2(a, b)), 12), REP.wine, x, 0, z, 0, 0, 0, 0.97, 1, 0.97);
    tableSpots.push([x, z]);
  };
  const breadBasket = (x: number, z: number): void => {
    addGeo(props, new THREE.CylinderGeometry(8, 6, 4, 12, 1, true), 0xb88a4a, x, 2, z);
    addGeo(props, new THREE.CylinderGeometry(6, 6, 0.4, 12), 0xa47a3e, x, 0.2, z);
    addGeo(props, new THREE.TorusGeometry(8, 0.5, 4, 12), 0x9a6c34, x, 4, z, Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addGeo(props, new THREE.SphereGeometry(2.4, 8, 5), i % 2 ? REP.bread : REP.crust, x + Math.cos(a) * 3.6, 3.8, z + Math.sin(a) * 3.6, 0, a, 0, 1.3, 0.8, 1);
    }
    addGeo(props, new THREE.CapsuleGeometry(1.4, 16, 2, 8), REP.bread, x + 1, 6, z, 0, 0.5, 1.1);
    tableSpots.push([x, z]);
  };
  const sugar = (x: number, z: number): void => {
    D.sugarBowl(props, x, z);
    tableSpots.push([x, z]);
  };
  const puffs = (x: number, z: number): void => {
    D.puffBasket(props, x, z);
    tableSpots.push([x, z]);
  };
  const fruitBowl = (x: number, z: number): void => {
    addGeo(props, new THREE.SphereGeometry(7, 12, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), REP.porcelain, x, 6.5, z);
    addGeo(props, new THREE.CylinderGeometry(2, 3, 2.5, 10), REP.porcelain, x, 1.2, z);
    const cols = [0xd8402c, 0xf0b030, 0x6aa84f, REP.grape, 0xe8742c];
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const rr = i < 6 ? 4 : 1.6;
      addGeo(props, new THREE.SphereGeometry(2.1, 8, 5), cols[i % cols.length], x + Math.cos(a) * rr, i < 6 ? 6.4 : 8.6, z + Math.sin(a) * rr);
    }
    tableSpots.push([x, z]);
  };
  const placeCard = (x: number, z: number, ry: number, colorIdx: number): void => {
    // carton plié en tente, liseré doré, pastille de couleur générique (pas de nom ni de drapeau)
    for (const s of [-1, 1]) addGeo(props, new THREE.BoxGeometry(6, 0.2, 3.6), REP.porcelain, x + Math.sin(ry) * s * 0.9, 1.6, z + Math.cos(ry) * s * 0.9, s * 1.05, ry, 0);
    addGeo(props, new THREE.BoxGeometry(6.1, 0.25, 0.3), REP.gold, x, 3.3, z, 0, ry, 0);
    addGeo(props, new THREE.CylinderGeometry(0.7, 0.7, 0.2, 8), REP.pennants[colorIdx % REP.pennants.length], x + Math.sin(ry) * 1.6, 1.8, z + Math.cos(ry) * 1.6, Math.PI / 2 - 0.5, ry, 0);
  };

  const tryPlace = (fn: (x: number, z: number) => void, x: number, z: number, r: number): void => {
    if (clearOfTrack(x, z, r)) fn(x, z);
  };
  tryPlace(candelabra, 34, -18, 5);
  tryPlace(candelabra, -32, -10, 5);
  tryPlace(candelabra, -40, -228, 5);
  tryPlace(candelabra, 118, 20, 5);
  tryPlace(candelabra, -118, 20, 5);
  const [basket, jug] = dessert ? [puffs, sugar] : [breadBasket, carafe];
  tryPlace(basket, 30, -70, 9);
  tryPlace(jug, 30, -125, 5);
  tryPlace(fruitBowl, -35, -80, 8);
  tryPlace(jug, -30, -130, 5);
  tryPlace(basket, -118, 110, 9);
  tryPlace(fruitBowl, 118, 110, 8);

  // ══════════════════════════════════════════════════════════ Couverts des convives (instanciés)
  const wine: Placement[] = [];
  const flutes: Placement[] = [];
  const platesI: Placement[] = [];
  const knives: Placement[] = [];
  const forks: Placement[] = [];
  const spoons: Placement[] = [];
  const reach = 0.55 * CONVIVE_SCALE;
  CONVIVES.forEach((c, i) => {
    const fx = Math.sin(c.yaw);
    const fz = Math.cos(c.yaw);
    const rx = Math.cos(c.yaw);
    const rz = -Math.sin(c.yaw);
    const px = c.x + fx * reach;
    const pz = c.z + fz * reach;
    if (!clearOfTrack(px, pz, 8)) return;
    platesI.push({ x: px, y: 0, z: pz, ry: c.yaw });
    // fourchette à gauche, couteau + cuillère à droite (le +Z local des couverts pointe vers la table)
    forks.push({ x: px - rx * 11, y: 0, z: pz - rz * 11, ry: c.yaw });
    knives.push({ x: px + rx * 11, y: 0, z: pz + rz * 11, ry: c.yaw });
    spoons.push({ x: px + rx * 14, y: 0, z: pz + rz * 14, ry: c.yaw });
    const gx = px + fx * 6 + rx * 9;
    const gz = pz + fz * 6 + rz * 9;
    if (clearOfTrack(gx, gz, 3)) wine.push({ x: gx, y: 0, z: gz, ry: 0 });
    const hx = px + fx * 3 + rx * 16;
    const hz = pz + fz * 3 + rz * 16;
    if (clearOfTrack(hx, hz, 2)) flutes.push({ x: hx, y: 0, z: hz, ry: 0 });
    const kx = px + fx * 5 - rx * 9;
    const kz = pz + fz * 5 - rz * 9;
    if (clearOfTrack(kx, kz, 4)) placeCard(kx, kz, c.yaw + Math.PI, i);
  });
  // Verres-piliers sur la piste
  const obstacles: { position: THREE.Vector3; radius: number }[] = [];
  for (const p of PILLARS) {
    const [x, z] = p.c;
    const pr = spline.project(_p.set(x, 0, z));
    const y = spline.surfaceY(pr.t * track.length, pr.lateral);
    (p.kind === 'wine' ? wine : flutes).push({ x, y, z, ry: 0, s: 1.15 });
    obstacles.push({ position: new THREE.Vector3(x, y, z), radius: p.r });
  }
  // Verres et flûtes éparpillés sur la nappe, hors piste (déterministe)
  {
    let seed = 7;
    const rnd = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    let tries = 0;
    let placed = 0;
    while (placed < 34 && tries < 2000) {
      tries++;
      const east = rnd() < 0.5;
      const x = (east ? 1 : -1) * (VH + 4 + rnd() * (T - VH - 8));
      const z = Z0 + 6 + rnd() * (TIP - Z0 - 12);
      if (!clearOfTrack(x, z, 4)) continue;
      if (tableSpots.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 14)) continue;
      if (Math.hypot(x - spec.corridor.x, 0) < spec.corridor.half + 6 && z > spec.corridor.z0 - 5 && z < spec.corridor.z1 + 5) continue;
      if (x > 70 && x < 92 && z > -60 && z < 8) continue; // plateau de fromages
      const spot = { x, y: 0, z, ry: rnd() * 6.28 };
      placed++;
      // même tirage dans la variante ; la pièce montée et la course des souris prennent la place de quelques verres
      if (dessert && (Math.hypot(x - CAKE_SITE.x, z - CAKE_SITE.z) < CAKE_SITE.r + 3 || MOUSE_LANE.some((l) => Math.abs(z - l.z) < 5 && x > l.x0 - 6 && x < l.x1 + 6))) continue;
      ((placed - 1) % 3 === 0 ? flutes : wine).push(spot);
    }
  }
  // Couverts géants en barrière (couchés le long de la table d'honneur) et fourchettes dressées en grille au bord du vide
  for (let x = -60; x <= 60; x += 20) {
    const z = REPAS.startZ - W - 9;
    if (clearOfTrack(x, z, 8)) (Math.abs(x) % 40 === 0 ? knives : forks).push({ x, y: 0, z, ry: Math.PI / 2 });
  }
  for (let x = -60; x <= 60; x += 20) {
    const z = REPAS.startZ + W + 9;
    if (clearOfTrack(x, z, 8)) (Math.abs(x) % 40 === 0 ? spoons : knives).push({ x, y: 0, z, ry: -Math.PI / 2 });
  }
  for (const s of [-1, 1]) {
    for (const dz of [-34, -26, 26, 34]) {
      const x = s * (VH + 2.5);
      const z = REPAS.jumpZ + dz;
      if (clearOfTrack(x, z, 2)) forks.push({ x, y: 11.6, z, ry: s > 0 ? -Math.PI / 2 : Math.PI / 2, rx: -Math.PI / 2 });
    }
  }

  // ══════════════════════════════════════════════════════════ Turbos du raccourci (chevrons animés partagés)
  const turboMesh = (() => {
    const pos: number[] = [];
    const uv: number[] = [];
    const nor: number[] = [];
    for (const t of spec.turbos) {
      const { x, z } = t.center;
      const x0 = x - t.half;
      const x1 = x + t.half;
      const z0 = z - t.length / 2;
      const z1 = z + t.length / 2;
      const y = 0.06;
      // sens de la course : +z (v croissant) ; normales vers le haut
      const q = [
        [x0, y, z0, 0, 0],
        [x1, y, z0, 1, 0],
        [x1, y, z1, 1, t.length / 2],
        [x0, y, z1, 0, t.length / 2],
      ];
      for (const k of [0, 2, 1, 0, 3, 2]) {
        pos.push(q[k][0], q[k][1], q[k][2]);
        uv.push(q[k][3], q[k][4]);
        nor.push(0, 1, 0);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, track.materials.pad);
    m.name = 'repasShortcutTurbos';
    m.receiveShadow = true;
    m.userData.bankAware = true;
    return m;
  })();

  // ══════════════════════════════════════════════════════════ Assemblage
  const decorGroup = track.decor;
  const [glassName, fluteName, plateName] = dessert ? ['repas:dessert:coupes', 'repas:dessert:macarons', 'repas:dessert:tartes'] : ['repasWineGlasses', 'repasFlutes', 'repasPlates'];
  const sideMat = repasMaterial({ side: THREE.DoubleSide });
  const roomMesh = new THREE.Mesh(room.build(), repasMaterial());
  roomMesh.name = 'repasRoom';
  roomMesh.receiveShadow = true;
  roomMesh.userData.bankAware = true;
  const propsMesh = new THREE.Mesh(props.build(), sideMat);
  propsMesh.name = 'repasProps';
  propsMesh.castShadow = true;
  propsMesh.receiveShadow = true;
  propsMesh.userData.bankAware = true;
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  yield;
  const glowMesh = new THREE.Mesh(glow.build(), glowMat);
  glowMesh.name = 'repasFlames';
  glowMesh.userData.bankAware = true;
  decorGroup.add(roomMesh, propsMesh, glowMesh, turboMesh);
  const instMat = repasMaterial({ side: THREE.DoubleSide });
  yield;
  const inst = [
    instanced(glassName, dessert ? D.sundaeGeometry() : wineGlassGeometry(), instMat, wine),
    instanced(fluteName, dessert ? D.macaronTowerGeometry() : fluteGeometry(), instMat, flutes),
    instanced(plateName, dessert ? D.tartGeometry() : plateGeometry(), instMat, platesI, false),
    instanced('repasKnives', knifeGeometry(), instMat, knives, false),
    instanced('repasForks', forkGeometry(), instMat, forks),
    instanced('repasSpoons', spoonGeometry(), instMat, spoons, false),
  ];
  for (const m of inst) if (m) decorGroup.add(m);
  yield;

  const convives = buildConvives(dessert);
  yield;
  decorGroup.add(convives.mesh);

  let triangles = 0;
  decorGroup.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry;
    const tri = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    triangles += tri * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1);
  });

  // Flammes : léger vacillement de l'intensité, zéro allocation
  const update = (dt: number, time: number): void => {
    glowMat.color.setScalar(0.9 + 0.1 * Math.sin(time * 13) * Math.sin(time * 5.3));
    convives.update(dt, time);
  };

  return {
    update,
    obstacles,
    convives,
    stats: {
      glasses: wine.length,
      flutes: flutes.length,
      plates: platesI.length,
      cutlery: knives.length + forks.length + spoons.length,
      chandeliers: chandeliers.length,
      convives: CONVIVES.length,
      triangles,
    },
  };
}
