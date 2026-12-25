/**
 * Caventou : rue Berthelot, façades relevées d'ouest en est, des deux côtés, chacune différente (docs/lieux-3.md). Les
 * maisons basses proches de l'école se ressemblent vraiment ; teintes, haies et clôtures changent. Aucun numéro, aucune
 * plaque, aucune marque.
 */
import * as THREE from 'three';
import { climber, dormer, garageDoor, shell, W2 } from './facades';
import { doorAt, ivyAt, PAL, UP, windowAt, type Face, type Opening } from './kit';
import { FACADE, type P2 } from './layout';
import { facades, type Build } from './terraces';
import { STREET, type Town } from './town';

const at3 = (p: P2, y: number): [number, number, number] => [p[0], y, p[1]];
const STONE = 0xd3c7b0;
const CREAM2 = [PAL.cream, PAL.cream] as const;

/** Entre Caventou et Le Fort, au nord, d'ouest en est. */
export const NORTH_WEST: readonly Build[] = [
  // maison rouge à arcs crème, damier et jardinière
  [4.9, (_t, f) => {
    shell(f, { w: 4.9, eaves: 7.1, brick: 0xb0563e, tiles: PAL.tileBrown, trim: W2, plinth: 0xc9bda6 });
    const o: Opening = { rise: 0.34, trim: CREAM2, sill: STONE };
    windowAt(f, 0.45, 1.05, 2.3, 1.55, { ...o, shutter: 0.35 });
    doorAt(f, 3.5, 1, 2.55, 0xa8672f, o);
    windowAt(f, 0.6, 4.6, 1.8, 1.55, o);
    windowAt(f, 3.55, 4.6, 0.95, 1.55, o);
    for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) if ((i + j) % 2) f.rect(0.7 + i * 0.24, 0.94 + i * 0.24, 3.75 + j * 0.18, 3.93 + j * 0.18, 0.03, PAL.cream);
    f.block(0.8, 2.3, 4.5, 4.7, 0.1, 0.36, 0x7a4a33);
    for (let i = 0; i < 4; i++) f.block(0.85 + i * 0.36, 1.12 + i * 0.36, 4.7, 4.9, 0.12, 0.34, i % 2 ? 0x6f9a45 : 0xd8455c);
    f.rect(0, 4.9, 6.3, 6.5, 0.03, PAL.cream);
  }],
  // maison à garage : large baie cintrée à l'étage, porte grise sous capuchon
  [4.8, (_t, f) => {
    shell(f, { w: 4.8, eaves: 6.9, brick: 0x8c5846, tiles: 0x8a4a3a, trim: W2, dormer: false });
    dormer(f, 2, 1.4, 6.9);
    f.rect(0, 4.8, 0, 0.8, 0.055, 0xd8d6cf);
    garageDoor(f, 1.75, 4.4, 2.75, PAL.shutter, 9, 0xc3c5c4);
    f.rect(1.6, 4.55, 2.75, 3.02, 0.05, PAL.cream);
    doorAt(f, 0.35, 0.95, 2.4, 0x7b8790, { rise: 0.4, trim: CREAM2 });
    windowAt(f, 2.1, 4.1, 2, 1.55, { rise: 0.3, trim: CREAM2, panes: 4, frame: PAL.white });
    for (let k = 0; k <= 9; k++) f.rect(2.05 + k * 0.23, 2.08 + k * 0.23, 3.9, 4.5, 0.12, PAL.black);
    f.block(2, 4.2, 4.5, 4.55, 0.08, 0.13, PAL.black);
    windowAt(f, 0.5, 4, 0.55, 1.4, { rise: 0.1, trim: CREAM2 });
    for (const y of [3.35, 6.25]) f.rect(0, 4.8, y, y + 0.14, 0.03, PAL.cream);
    for (let k = 0; k < 9; k++) f.rect(0.15 + k * 0.53, 0.4 + k * 0.53, 6.5, 6.75, 0.06, PAL.cream);
  }],
  // haute maison de trois niveaux à bas blanc, volets baissés
  [5, (_t, f) => {
    shell(f, { w: 5, floors: 3, eaves: 10, brick: 0xa3604c, trim: W2, roof: 'parapet' });
    f.rect(0, 5, 0, 1.7, 0.052, 0xe9e6de, 'brick');
    f.rect(0.25, 1.75, 0.05, 2.5, 0.07, 0xf0efe9);
    f.rect(0.2, 1.8, 2.5, 3.2, 0.06, 0xc9beab);
    f.rect(0.2, 1.8, 3.2, 3.55, 0.05, 0xded6c6);
    windowAt(f, 2.35, 1.15, 0.95, 1.5, { shutter: 1 });
    windowAt(f, 3.55, 1.15, 0.95, 1.5, { shutter: 1 });
    f.rect(2.2, 4.65, 2.65, 2.95, 0.05, 0xb9b2a5);
    windowAt(f, 0.35, 4.15, 1.4, 1.8, { shutter: 1, trim: W2 });
    windowAt(f, 2.9, 4.15, 1.5, 1.8, { trim: W2, shutter: 0.12 });
    windowAt(f, 0.35, 7.1, 1.3, 1.8, { trim: W2, glass: 0x9fc0d8 });
    windowAt(f, 2.9, 7.1, 1.4, 1.8, { trim: W2, shutter: 1 });
  }],
];

/** Entre Le Fort et Michel-Ange, au nord, d'ouest en est. */
export const NORTH_MID: readonly Build[] = [
  // brique orangée, volets de bois bruns, linteaux de brique
  [5.7, (_t, f) => {
    shell(f, { w: 5.7, eaves: 7.2, brick: 0xa8583f, tiles: 0xb0522f, trim: W2, plinth: 0xb39a86 });
    const o: Opening = { rise: 0.12, trim: [0x7f3a2b, 0xb0705a], sill: STONE, frame: 0x5b3a2c };
    windowAt(f, 0.6, 1.1, 1.9, 1.65, { ...o, panes: 2 });
    doorAt(f, 4, 1.05, 2.6, 0x4a3128, o);
    for (const [u, w] of [[0.8, 1.15], [3.9, 1.05]] as const) {
      windowAt(f, u, 4.35, w, 1.8, o);
      for (const s of [u - 0.5, u + w + 0.06]) f.block(s, s + 0.44, 4.3, 6.2, 0, 0.08, 0x7a4326);
    }
    f.rect(0, 5.7, 3.5, 3.66, 0.03, 0x7f3a2b);
  }],
  // maison peinte en blanc
  [5.4, (_t, f) => {
    shell(f, { w: 5.4, eaves: 6.9, brick: 0xecebe7, skin: 'none', sideBrick: 0x9c5746, tiles: 0xb5532e, trim: W2, plinth: 0xd9d8d2 });
    windowAt(f, 1, 1, 1.9, 1.55, { rise: 0.24, trim: [0xf8f7f3, 0xf8f7f3], shutter: 1, slats: true });
    doorAt(f, 4, 1, 2.35, 0xf3f2ee, { rise: 0.16, trim: [0xd5d3cc, 0xd5d3cc] });
    f.rect(0, 5.4, 3.45, 3.55, 0.03, 0xc9c8c2);
    windowAt(f, 1.45, 4.1, 1.45, 1.75, { rise: 0.24, trim: [0xf8f7f3, 0xf8f7f3], sill: 0x9a9da0 });
    f.shape([[4.15, 4.2], [4.85, 4.2], [4.85, 5.6], [4.5, 5.85], [4.15, 5.6]], 0.02, 0xd5d3cc);
    f.block(-0.02, 5.42, 6.35, 6.6, 0, 0.2, 0xf8f7f3);
  }],
  // large maison rouge : portes noires en arc, lierre d'or et de vert, lucarne à deux volets
  [10.6, (_t, f) => {
    shell(f, { w: 10.6, eaves: 7.3, brick: 0x963b2f, tiles: 0x3b3537, trim: W2, dormer: false });
    f.rect(0, 10.6, 0, 0.5, 0.055, 0x6d5148);
    const arch = (u: number, w: number, h: number, n: number): void => {
      const top = h - w / 2;
      const ring = (r: number): [number, number][] => [[u - r, 0.05], [u + w + r, 0.05], ...Array.from({ length: 9 }, (_, k) => [u + w / 2 + (w / 2 + r) * Math.cos((k * Math.PI) / 8), top + (w / 2 + r) * Math.sin((k * Math.PI) / 8)] as [number, number])];
      f.shape(ring(0.16), 0.06, 0x7a3227);
      f.shape(ring(0), 0.075, 0x17181b);
      for (let k = 1; k < n; k++) f.rect(u + (w * k) / n - 0.015, u + (w * k) / n + 0.015, 0.1, top, 0.085, 0x3d4046);
      for (const s of [u - 0.32, u + w - 0.02]) f.rect(s, s + 0.34, top - 0.05, top + 0.5, 0.09, PAL.white);
    };
    arch(0.9, 1.5, 3, 4);
    arch(7.5, 2.4, 3.15, 6);
    windowAt(f, 4.4, 1, 2, 1.5, { rise: 0.35, trim: [0x7a3227, 0xb0603f], frame: 0x17181b, panes: 3 });
    for (const [u, w, sh] of [[0.95, 1.5, 0.15], [4.3, 1.9, 0], [7.7, 1.9, 0.5]] as const) {
      windowAt(f, u, 4.3, w, 1.6, { frame: 0x26282c, shutter: sh, sill: PAL.white });
      f.block(u - 0.25, u + w + 0.25, 5.9, 6.2, 0, 0.09, PAL.white);
    }
    for (const y of [3.55, 4.6]) f.rect(0, 10.6, y, y + 0.09, 0.03, 0x4f7f5c);
    f.block(4, 6.7, 7.3, 9.9, -1.6, 0.1, 0x8a3a2e, 'brick');
    f.block(3.75, 6.95, 9.9, 10.15, -1.7, 0.35, PAL.white);
    for (const u of [4.25, 5.5]) f.rect(u, u + 0.95, 7.6, 9.6, 0.12, PAL.white);
    for (const u of [1.1, 8]) dormer(f, u, 1.5, 7.3, 0x2c2d31);
    // lierre qui vire au jaune, au-dessus de la baie et entre les portes
    for (const [u, w, h, s] of [[3.3, 1.5, 4.7, 1.2], [6.9, 1, 3.9, 3.1]] as const) climber(f, u, w, h, s);
    f.shape([[2.6, 3.4], [7.8, 3.3], [7.5, 4], [5.2, 4.2], [2.9, 4.5]], 0.14, 0x9a9a3a, 'rough');
    f.shape([[3, 3], [4.3, 3.1], [6.2, 3], [7.3, 3.2], [7, 3.7], [3.2, 3.8]], 0.17, 0xb8a63c, 'rough');
  }],
  // maison rouge à linteaux gris, double lucarne ; son haut pignon brun domine la maison de zinc
  [7.1, (_t, f) => {
    shell(f, { w: 7.1, eaves: 7.2, brick: 0x9c4132, sideBrick: 0x7b5240, tiles: 0xb0522f, trim: W2, dormer: false, peak: 13.4 });
    f.rect(0, 7.1, 0, 0.75, 0.055, 0xdcdad4);
    for (const u of [1.4, 3.9]) dormer(f, u, 1.5, 7.2, 0xe4e6e6);
    const g = [0xb3b1aa, 0xb3b1aa] as const;
    windowAt(f, 1.2, 1, 2.1, 1.6, { rise: 0.24, trim: [0x7a3227, 0x9c4132], shutter: 0.5 });
    f.rect(2.1, 2.4, 2.75, 3.2, 0.08, PAL.white);
    doorAt(f, 5.2, 1.05, 2.5, 0xf3f2ee, { rise: 0.24, trim: [0x7a3227, 0x9c4132] });
    windowAt(f, 1.2, 4.2, 2, 1.6, { trim: g, glass: 0xb5414a });
    windowAt(f, 5.1, 4.2, 1.1, 1.6, { trim: g });
    for (const y of [3.5, 4.55]) f.rect(0, 7.1, y, y + 0.09, 0.03, 0x4f7f5c);
  }],
];

// ------------------------------------------------------------------ Vers l'école : maisons basses

interface LowSpec {
  w: number;
  brick: number;
  painted?: boolean;
  tiles?: number;
  door: number;
  flip?: boolean;
  /** Volets de bois. */
  blinds?: number;
  canopy?: number;
  garage?: number;
  /** Devant : haie, muret blanc et haie, clôture pleine, claire-voie. */
  front: 'hedge' | 'wall' | 'solid' | 'picket' | 'open';
  frontColor?: number;
  frame?: number;
  h?: number;
}

/** Maison basse à un étage, toit de tuile à faible pente, trois petites baies en bande à l'étage ; jardinet et clôture. */
function lowHouse(t: Town, f: Face, s: LowSpec): void {
  const m = t.mass;
  const w = s.w;
  const H = s.h ?? 5.2;
  const D = 8;
  if (!t.fits(f, 0, w, D)) return;
  const skin = s.painted ? 'none' : 'brick';
  const dark = new THREE.Color(s.brick).multiplyScalar(0.88).getHex();
  f.rect(0, w, 0, H, 0, s.brick, skin);
  const peak = H + 1.45;
  for (const S of [f.side(0, -1), f.side(w, 1)]) S.shape([[0, 0], [D, 0], [D, H], [D / 2, peak], [0, H]], 0, dark, skin);
  const tiles = s.tiles ?? 0xb0563a;
  m.poly([f.p(-0.1, H - 0.05, 0.35), f.p(w + 0.1, H - 0.05, 0.35), f.p(w + 0.1, peak, -D / 2), f.p(-0.1, peak, -D / 2)], tiles, UP, 'tile');
  m.poly([f.p(-0.1, H, -D - 0.2), f.p(w + 0.1, H, -D - 0.2), f.p(w + 0.1, peak, -D / 2), f.p(-0.1, peak, -D / 2)], tiles, UP, 'tile');
  f.block(-0.1, w + 0.1, H - 0.2, H, 0, 0.36, PAL.white);
  f.block(w - 0.9, w - 0.3, peak - 0.6, peak + 0.7, -D / 2 - 0.3, -D / 2 + 0.3, 0x9a5a44, 'brick', true);
  const X = (u: number, a: number): number => (s.flip ? w - u - a : u);
  const frame = s.frame ?? PAL.white;
  const win = (u: number, y: number, a: number, h: number, shutter = 0): void => {
    windowAt(f, X(u, a), y, a, h, { frame, sill: PAL.white, shutter });
    if (s.blinds !== undefined) for (const d of [X(u, a) - 0.36, X(u, a) + a + 0.04]) f.rect(d, d + 0.32, y - 0.05, y + h + 0.05, 0.05, s.blinds);
  };
  win(0.6, 3.15, 1.3, 1.3);
  if (w > 6) for (const k of [0, 1, 2]) win(w - 3.1 + k * 0.85, 3.15, 0.62, 1.3, k === 1 && s.garage ? 1 : 0);
  else win(w - 2.1, 3.15, 1.2, 1.3);
  if (s.garage) {
    const u = X(0.5, 2.3);
    garageDoor(f, u, u + 2.3, 2.15, s.garage, 5);
  } else win(0.6, 0.95, 1.7, 1.25);
  const du = X(w - 2.4, 0.95);
  doorAt(f, du, 0.95, 2.2, s.door, { frame });
  if (s.canopy !== undefined) {
    m.poly([f.p(du - 0.5, 2.5, 1.1), f.p(du + 1.5, 2.5, 1.1), f.p(du + 1.5, 2.95, 0), f.p(du - 0.5, 2.95, 0)], s.canopy, UP, 'tile');
    f.block(du - 0.5, du + 1.5, 2.42, 2.5, 0, 1.1, PAL.white);
  }
  // jardinet
  const g = f.at(0, 3);
  const c = s.frontColor;
  const gate = s.flip ? 1.2 : w - 2.5;
  const parts = [[0.05, gate], [gate + 1.1, w - 0.05]].filter(([a, b]) => b - a > 0.3);
  for (const [a, b] of parts) {
    if (s.front === 'hedge') g.block(a, b, 0, 1.3 + 0.2 * Math.sin(w * 7), -0.85, 0, c ?? 0x5a8438, 'rough', true);
    else if (s.front === 'wall') {
      g.block(a, b, 0, 0.55, -0.2, 0, PAL.white, 'none', true);
      g.block(a + 0.1, b - 0.1, 0.4, 1.6, -0.9, -0.22, c ?? 0x4f7a34, 'rough', true);
    } else if (s.front === 'solid') {
      g.block(a, b, 0, 1.45, -0.08, 0, c ?? 0x26282c, 'none', true);
      for (let u = a + 0.3; u < b; u += 0.5) g.rect(u, u + 0.03, 0.08, 1.38, 0.01, 0x44474c);
    } else if (s.front === 'picket') {
      for (const y of [0.25, 0.75]) g.block(a, b, y, y + 0.07, -0.03, 0.02, c ?? PAL.white, 'none', true);
      for (let u = a; u < b; u += 0.3) g.bar(u, 1.05, c ?? PAL.white, 0, 0.14);
    }
  }
}

/** Passage entre deux maisons basses : sol clair, portillon, garage au fond. */
function drive(t: Town, f: Face, w: number, color: number): void {
  const g = f.at(0, 3);
  for (let u = 0.2; u < w - 0.2; u += 0.32) g.bar(u, 1.05, color, 0, 0.15);
  for (const y of [0.25, 0.8]) g.block(0.1, w - 0.1, y, y + 0.07, -0.05, 0, color, 'none', true);
  if (!t.fits(f, 0.3, w - 0.6, 6)) return;
  f.block(0.3, w - 0.3, 0, 2.6, -11, -6, 0xc9beab, 'none', true);
  f.rect(0.8, Math.min(w - 0.8, 3.2), 0.05, 2.1, -5.95, 0x9a9da0);
  f.block(0.3, w - 0.3, 0, 1.6, -5, -4.4, 0x5d8a38, 'rough', true);
}

const LOW: ReadonlyArray<LowSpec | number> = [
  { w: 7.6, brick: 0xc3c5c4, door: 0x23303a, canopy: 0xb0563a, front: 'solid' },
  { w: 7, brick: 0xe3d9c2, painted: true, door: 0xd8d2c4, front: 'wall', flip: true, garage: 0xf0efe9 },
  { w: 6.8, brick: 0xcfcac0, door: 0xa8672f, front: 'hedge', frontColor: 0x4f7a34, tiles: 0x9c4f38 },
  { w: 6.4, brick: 0xe9dfc6, painted: true, door: 0xa8672f, front: 'open', tiles: 0x8a4a3a, garage: 0xe6e4dc },
  4.6,
  { w: 7.2, brick: 0xc07f6c, door: 0xf3f2ee, front: 'hedge', frontColor: 0x7d9440, tiles: 0xc26038 },
  { w: 7, brick: 0xb8735f, door: 0x4a2f28, blinds: 0x8a4a34, frame: 0x8a4a34, canopy: 0x3a3a3e, front: 'hedge', frontColor: 0xa8a845, flip: true, tiles: 0x7b4a3c },
  { w: 7.3, brick: 0xd4d6d6, door: 0xf3f2ee, front: 'wall', frontColor: 0x6d8f42 },
  { w: 6.6, brick: 0xcbb68c, door: 0x2f5a4a, front: 'solid', frontColor: 0x3d5a4a, flip: true, garage: 0xd6d3c8, tiles: 0x8a4a3a },
  5.2,
  { w: 7.6, brick: 0xb9bbb9, door: 0x3f5a6a, front: 'hedge', frontColor: 0x416b2e, tiles: 0xb5532e },
  { w: 7, brick: 0xc9c6be, door: 0xf3f2ee, front: 'picket', flip: true, canopy: 0x8f979c, tiles: 0x9c4f38 },
  { w: 7.2, brick: 0xf1efea, painted: true, door: 0x5a2c34, front: 'hedge', garage: 0xd8455c },
  { w: 6.4, brick: 0xc88f80, door: 0x39424c, front: 'wall', flip: true, tiles: 0x7b4a3c },
  4.2,
  { w: 7.4, brick: 0xd9cba8, door: 0x6b4a35, front: 'open', canopy: 0xb0563a },
  { w: 7, brick: 0xc6c8c8, door: 0x24472f, front: 'hedge', frontColor: 0x6d8f42, flip: true, blinds: 0x3f6a58 },
  { w: 7, brick: 0xd8b9a4, door: 0xa8672f, front: 'picket', tiles: 0xb5532e },
  { w: 6.6, brick: 0xe9e4d6, painted: true, door: 0x39424c, front: 'wall', garage: 0xf0efe9 },
];
const LOW_EAST: ReadonlyArray<LowSpec | number> = [
  { w: 7.2, brick: 0xc98b7c, door: 0xf3f2ee, front: 'hedge', tiles: 0xb5532e },
  { w: 7.2, brick: 0xe6e3dc, painted: true, door: 0x2f5a4a, front: 'picket', flip: true, garage: 0xb9bdc0 },
  { w: 7, brick: 0xc4bda9, door: 0x5b3b2a, front: 'wall', tiles: 0x8a4a3a },
  4.4,
  { w: 7.4, brick: 0xbabdbd, door: 0xa8672f, front: 'solid', frontColor: 0x5c6166, canopy: 0x3a3a3e },
  { w: 7, brick: 0xddc89c, door: 0x39424c, front: 'hedge', frontColor: 0x4f7a34, flip: true },
];

function lowRow(t: Town, u0: number, list: ReadonlyArray<LowSpec | number>): void {
  let u = u0;
  for (const s of list) {
    const w = typeof s === 'number' ? s : s.w;
    const f = STREET.berthelotFar.face(t.mass, u, u + w, -FACADE - 3);
    if (typeof s === 'number') drive(t, f, w, u % 2 < 1 ? PAL.white : 0x5c6166);
    else lowHouse(t, f, s);
    u += w;
  }
}

/** Église → école : nord (maison à bandeaux, mur à vigne, maisons basses), sud (maison bordeaux, résidence, allée, salle). */
export function buildBerthelotFar(t: Town): void {
  const B = STREET.berthelotFar;
  const m = t.mass;
  const F = FACADE;
  // --- nord
  {
    const w = 5.8;
    const f = B.face(m, 20.4, 26.2, -F);
    shell(f, { w, eaves: 7.4, brick: 0x9c4a3c, tiles: PAL.tileBrown, trim: W2, roof: 'parapet', sideBrick: 0x96503f });
    for (const y of [1.5, 2.1, 4.3, 4.9, 5.5, 6.6]) f.rect(0, w, y, y + 0.17, 0.02, 0xe2dccb);
    windowAt(f, 0.6, 4.2, 0.95, 1.8, { frame: 0x3a3f46, trim: W2 });
    windowAt(f, 2.6, 4.2, 1.8, 1.8, { frame: 0x3a3f46, trim: W2 });
    doorAt(f, 0.5, 1.1, 2.6, 0x23272b, { rise: 0.24, trim: [0xb0603f, 0x9fae5a] });
    windowAt(f, 2.6, 0.9, 1.9, 1.7, { rise: 0.24, trim: [0xb0603f, 0x9fae5a], shutter: 1, slats: true });
    // mur à vigne, petite porte claire
    const g = B.face(m, 26.2, 35, -F);
    g.block(0, 8.8, 0, 2.5, -0.3, 0, 0xa5604c, 'brick', true);
    g.block(-0.05, 8.85, 2.5, 2.64, -0.36, 0.06, 0x8f8a82);
    g.rect(0.3, 1.25, 0.05, 2.2, 0.03, 0xcfe0c4);
    g.rect(0.42, 1.13, 0.2, 2.05, 0.045, 0x5d6f5a);
    for (const [u, w2, h, s] of [[2.4, 1.6, 2.5, 0.7], [4.1, 1.9, 2.7, 2.9], [6, 1.8, 2.4, 5.2], [7.8, 1.3, 2.6, 8.1]] as const) ivyAt(g, u, w2, h, s);
    for (const k of [2.2, 4.4, 6.6, 8]) {
      const p = g.p(k, 2.6, -0.1);
      t.bush(p.x, p.y, p.z, 1, 0.4, 0.5, 0x7d9440, 0);
    }
  }
  lowRow(t, 35.2, LOW);
  lowRow(t, 190, LOW_EAST);
  // --- sud
  burgundy(B.face(m, 24, 31, F));
  residence(t);
  hall(t, B.face(m, 101.6, 114.2, F));
  garden(t);
  t.signs.wall('berthelot', B.face(m, 24, 31, F).p(6.2, 3.1, 0.1), B.face(m, 24, 31, F).n, 0.95, 0.48);
  t.zebra(B, 24);
  t.zebra(B, 108);
  t.signs.ground('thirty', ...B.at(48, 0), B.d, 3, 1.7);
}

/** Maison bordeaux et crème : bas de brique crème, soubassement sombre, grande baie cintrée noire, arbuste taillé. */
function burgundy(f: Face): void {
  const w = 7;
  const red = 0x8a3a35;
  const cream = 0xe0d5bb;
  shell(f, { w, eaves: 7.6, brick: red, sideBrick: 0x8f4c40, tiles: PAL.slate, trim: W2 });
  f.rect(0, w, 0.75, 3.1, 0.03, cream, 'brick');
  f.rect(0, w, 0, 0.75, 0.056, 0x3c3f45);
  for (const y of [3.3, 3.65, 5.2, 6.4]) f.rect(0, w, y, y + 0.14, 0.03, cream);
  const o: Opening = { rise: 0.36, trim: CREAM2, frame: 0x1f2226, sill: 0x3c3f45 };
  windowAt(f, 3.6, 1, 2.4, 1.6, { ...o, panes: 3 });
  doorAt(f, 1.3, 1, 2.7, 0x23262b, o);
  for (const [u, a] of [[0.9, 1.2], [3.8, 2.1]] as const) windowAt(f, u, 4.35, a, 1.75, { frame: 0x1f2b3a, glass: 0x2f4560, trim: CREAM2, shutter: 0 });
  f.rect(4.65, 4.95, 3.1, 4.2, 0.045, cream);
  f.block(2.6, 3.35, 0, 2.3, 0.02, 0.75, 0x47702f, 'rough');
}

/** Résidence moderne sombre à balcons, en retrait derrière sa grille ; portail à barreaux. */
function residence(t: Town): void {
  const B = STREET.berthelotFar;
  const m = t.mass;
  const F = FACADE;
  const fence = B.face(m, 31, 77, F);
  const bars = (a: number, b: number, h: number): void => {
    for (const y of [0.12, h - 0.18]) fence.block(a, b, y, y + 0.08, -0.04, 0.04, 0x3b3e44, 'none', true);
    for (let u = a; u <= b; u += 0.42) fence.bar(u, h, 0x3b3e44, 0.05, 0.06);
  };
  bars(0, 6.6, 1.9);
  bars(7.2, 46, 1.7);
  for (const u of [-0.1, 6.6]) fence.block(u, u + 0.35, 0, 2.2, -0.2, 0.15, 0x3b3e44, 'none', true);
  for (let u = 8; u < 45; u += 4.6) fence.block(u, u + 4.1, 0, 1.25 + 0.15 * Math.sin(u), -1.4, -0.4, u % 9 < 5 ? 0x4f7a34 : 0x466e30, 'rough', true);
  const block = (u0: number, u1: number, lat: number, h: number, c: number): void => {
    const f = B.face(m, u0, u1, lat);
    const w = u1 - u0;
    f.block(0, w, 0, h, -9, 0, c, 'brick', true);
    f.block(-0.15, w + 0.15, h, h + 0.35, -9.15, 0.15, 0x2c2628, 'none', true);
    const n = Math.max(2, Math.round(w / 5));
    for (let y = 0.6; y + 2.4 < h; y += 3)
      for (let k = 0; k < n; k++) {
        const u = ((k + 0.5) * w) / n - 1.5;
        f.rect(u, u + 2.9, y, y + 2, 0.03, 0x1f2226);
        for (const d of [0.12, 1.55]) f.rect(u + d, u + d + 1.25, y + 0.1, y + 1.9, 0.05, 0x8fa9ba);
        if (y > 2 && (k + Math.round(y)) % 2 === 0) {
          f.block(u - 0.4, u + 3.3, y - 0.3, y - 0.12, 0, 1.35, 0x57504f);
          f.block(u - 0.4, u + 3.3, y - 0.12, y + 0.75, 1.27, 1.35, 0x8b9094, 'none', true);
        } else if (k % 2) for (let j = 0; j < 4; j++) f.rect(u - 0.7, u - 0.1, y + 0.1 + j * 0.45, y + 0.3 + j * 0.45, 0.03, 0xd2cabb);
      }
  };
  block(38.6, 54, F + 2.6, 9.6, 0x5a4744);
  block(54, 75.6, F + 5.4, 12.6, 0x4a3a39);
  for (const [u, l] of [[34, F + 17], [57, F + 2.8]] as const) t.conifers.push({ x: B.at(u, l)[0], z: B.at(u, l)[1], yaw: u, s: 1 });
  t.flat([B.at(31, F), B.at(76, F), B.at(76, F + 18), B.at(31, F + 18)], -0.03, PAL.grass, m);
  t.flat([B.at(31.4, F - 1), B.at(37.4, F - 1), B.at(37.4, F + 18), B.at(31.4, F + 18)], -0.01, 0xb9b4aa, m);
}

/** Salle de brique au toit courbe : verrière en biais, pile inclinée de métal du côté de l'allée. */
function hall(t: Town, f: Face): void {
  const w = 12.6;
  const m = t.mass;
  const D = 15;
  const brick = 0xb97650;
  /** Hauteur du toit : basse à l'est, au plus haut près de la pile. */
  const top = (u: number): number => 4.15 + 1.35 * Math.sin(Math.PI * Math.min(1, 1.08 - (u / w) * 0.92));
  const N = 10;
  f.shape([[0, 0], [w, 0], ...Array.from({ length: N + 1 }, (_, k) => [w - (k * w) / N, top(w - (k * w) / N) - 0.35] as const)], 0, brick, 'brick');
  for (let k = 0; k < N; k++) {
    const [a, b] = [(k * w) / N, ((k + 1) * w) / N];
    m.poly([f.p(a, top(a), 0.5), f.p(b, top(b), 0.5), f.p(b, top(b), -D), f.p(a, top(a), -D)], 0xaeb6ba, UP);
    f.shape([[a, top(a) - 0.42], [b, top(b) - 0.42], [b, top(b)], [a, top(a)]], 0.5, 0xc9ced0);
  }
  for (const [u, d] of [[0, -1], [w, 1]] as const) f.side(u, d).rect(0, D, 0, top(u) - 0.1, 0, 0xa86a48, 'brick');
  for (let y = 0.8; y < 3; y += 0.7) f.rect(w - 2.2, w, y, y + 0.22, 0.02, 0xd8bd92);
  // verrière : bord bas en biais, qui descend vers la pile
  const low = (u: number): number => 1 + ((u - 2.9) / (w - 4)) * 2.9;
  const [g0, g1] = [2.9, w - 1.2];
  const pane = (a: number, b: number, z: number, c: number, e: number): void => f.shape([[a + e, low(a) + e], [b - e, low(b) + e], [b - e, top(b) - 0.55 - e], [a + e, top(a) - 0.55 - e]], z, c);
  pane(g0 - 0.15, g1 + 0.1, 0.03, 0x1f2329, 0);
  for (let k = 0; k < 4; k++) pane(g0 + ((g1 - g0) * k) / 4, g0 + ((g1 - g0) * (k + 1)) / 4, 0.05, k % 2 ? 0x6f8796 : 0x86a0ae, 0.09);
  f.shape([[g0, 2.95], [g1 - 1.5, 3.3], [g1 - 1.5, 3.4], [g0, 3.05]], 0.07, 0x1f2329);
  // pile inclinée
  f.block(-0.1, 1.05, 0, 5.2, -0.6, 0.16, 0xaab2b6, 'none', true);
  f.shape([[-0.1, 0], [1.75, 0], [1.05, 5.2], [-0.1, 5.2]], 0.17, 0xbcc4c8);
  f.shape([[1.75, 0.05], [2.6, 1.1], [2.5, 4.9], [1.05, 5.1]], 0.02, brick, 'brick');
  for (let k = 0; k < 5; k++) {
    const p = f.p(1 + k * 2.6, 0, 1.6);
    t.bollards.push({ x: p.x, z: p.z });
  }
}

/** Placette plantée devant le parking : massifs roses, jeune arbre, grille verte, pins au fond. */
function garden(t: Town): void {
  const B = STREET.berthelotFar;
  const spots: ReadonlyArray<readonly [number, number, number]> = [[116.5, 12.6, 1.1], [118.8, 13.4, 0.9], [121, 15.2, 1], [117.6, 16.6, 1.2], [120.6, 18.6, 0.9]];
  for (const [i, [u, l, r]] of spots.entries()) {
    const [x, z] = B.at(u, l);
    if (!t.free(x, z, 9, 6)) continue;
    t.bush(x, 0.55, z, r * 1.25, 0.8, r, [0x4f7a34, 0x5d8a38, 0x6d8f42][i % 3], 0);
    t.tuft(x, z, r * 1.2, 1, 8, [0xe06a9b, 0xd98ab8, 0x6a8f42, 0xf0b428], 0.35);
  }
  for (const [u, l] of [[117.5, 22], [120.5, 26], [116, 27]] as const) {
    const [x, z] = B.at(u, l);
    if (t.free(x, z, 9.5, 6.5)) t.conifers.push({ x, z, yaw: u, s: 1.2 });
  }
  // au-delà de l'entrée du parking, devant la barre
  for (const [u, l, r] of [[142, 13, 1.3], [146, 14.6, 1.1], [150, 12.8, 1.4], [154, 14.2, 1.1], [159, 13, 1.2]] as const) {
    const p = B.at(u, l);
    if (!t.free(p[0], p[1], 9.4, 6)) continue;
    t.bush(...at3(p, 0.6), r * 1.3, 0.9, r, u % 4 ? 0x4f7a34 : 0x5d8a38, 0);
    t.tuft(...p, r * 1.2, 1, 9, [0xe06a9b, 0xf3f2ee, 0x6a8f42, 0xd98ab8], 0.3);
  }
  const p = B.at(148, 17);
  if (t.free(...p, 9.5, 6)) t.trees.push({ x: p[0], z: p[1], yaw: 1, s: 0.9 });
}

/** Entre Caventou et Le Fort, puis entre Le Fort et Michel-Ange : suites relevées. */
export function buildBerthelotNorth(t: Town): void {
  facades(t, STREET.berthelotW, -FACADE, 19.2, 1, NORTH_WEST);
  facades(t, STREET.berthelotE, -FACADE, 18, 1, NORTH_MID);
}
