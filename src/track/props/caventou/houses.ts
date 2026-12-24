/**
 * Caventou : maisons de ville mitoyennes des années 1910 à 1930 (docs/lieux-3.md §1.6) : brique, linteaux cintrés à
 * claveaux alternés, bandeaux clairs, toit à la Mansart en tuiles avec lucarne blanche, pignons à redents ; et les
 * maisons-repères (meulière à oriel bleu, angle à oriel blanc, maison à damiers, immeuble crème).
 */
import * as THREE from 'three';
import { doorAt, Face, ivyAt, PAL, UP, windowAt, type Opening, type Skin } from './kit';

export interface HouseSpec {
  w: number;
  depth?: number;
  /** Hauteur à la gouttière. */
  eaves?: number;
  floors?: 2 | 3;
  brick?: number;
  skin?: Skin;
  trim?: readonly [number, number];
  rise?: number;
  tiles?: number;
  /** Porte à gauche (sinon à droite). */
  doorLeft?: boolean;
  door?: number;
  oval?: boolean;
  roof?: 'mansard' | 'gable' | 'parapet';
  bands?: boolean;
  chequer?: boolean;
  shutters?: readonly number[];
  ivy?: boolean;
  garage?: boolean;
  /** Côtés visibles : gauche, droite. */
  sideWindows?: readonly [boolean, boolean];
  flowers?: boolean;
  frame?: number;
  /** Soubassement peint, haut de 95 cm. */
  plinth?: number;
  /** Bandeaux, claveaux et ancres en briques vernissées bleu-vert. */
  frieze?: boolean;
  /** Grande baie droite d'après-guerre au rez-de-chaussée et à l'étage. */
  big?: boolean;
  /** Chaînes d'angle claires. */
  quoins?: boolean;
  /** Hauteur du faîte, pour un grand pignon latéral. */
  peak?: number;
  /** Brique des côtés et de l'arrière. */
  sideBrick?: number;
  /** Couleur de la porte de garage. */
  garageDoor?: number;
  /** Coque seule : murs et toit, sans aucune baie (façades relevées, facades.ts). */
  bare?: boolean;
  /** false : pas de lucarne. */
  dormer?: boolean;
}

const DOORS = [0x5b3b2a, 0x2f3a3f, 0x24472f, 0xf0efe9, 0x6b4a35, 0x39424c];

export function randomHouse(rand: () => number, w: number, tall = 0): HouseSpec {
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rand() * a.length)];
  const painted = rand() < 0.13;
  const style = rand();
  const brick = painted ? pick(PAL.painted) : pick(PAL.bricks);
  const trim: readonly [number, number] = style < 0.4 ? [PAL.cream, brick] : style < 0.75 ? [PAL.cream, PAL.stone] : style < 0.88 ? [PAL.turquoise, PAL.cream] : [PAL.white, PAL.white];
  const floors = rand() < tall ? 3 : 2;
  return {
    w,
    floors,
    eaves: (floors === 3 ? 9.2 : 6.6) + rand() * 0.9,
    brick,
    trim,
    rise: style < 0.88 ? 0.16 + rand() * 0.14 : 0,
    tiles: rand() < 0.55 ? PAL.tileRed : rand() < 0.7 ? PAL.tileBrown : PAL.slate,
    doorLeft: rand() < 0.5,
    door: pick(DOORS),
    roof: rand() < 0.13 ? 'gable' : rand() < 0.14 ? 'parapet' : 'mansard',
    bands: rand() < 0.6,
    shutters: [0, 1, 2, 3].map(() => (rand() < 0.5 ? 0 : rand() < 0.5 ? 1 : 0.45)),
    ivy: rand() < 0.09,
    garage: rand() < 0.07,
  };
}

/** Maison posée sur la façade `f` (u de 0 à w). */
export function house(f: Face, s: HouseSpec): void {
  const m = f.mass;
  const w = s.w;
  const d = s.depth ?? 8.5;
  const H = s.eaves ?? 7;
  const floors = s.floors ?? 2;
  const brick = s.brick ?? PAL.bricks[0];
  const skin = s.skin ?? 'brick';
  const trim = s.trim ?? (s.frieze ? [PAL.turquoise, PAL.glazedPale] : [PAL.cream, brick]);
  const rise = s.big ? 0 : (s.rise ?? 0.2);
  const o = (k: number): Opening => ({ rise, trim, shutter: s.shutters?.[k] ?? 0, frame: s.frame });
  const L = f.side(0, -1);
  const R = f.side(w, 1);
  const back = new Face(m, f.p(0, 0, -d), f.t, f.n.clone().negate());

  // murs
  f.rect(0, w, 0, H, 0, brick, skin);
  const darker = s.sideBrick ?? new THREE.Color(brick).multiplyScalar(0.86).getHex();
  back.rect(0, w, 0, H, 0, darker, 'brick');
  if (s.plinth !== undefined) f.block(0, w, 0, 0.95, 0, 0.05, s.plinth);
  else f.block(0, w, 0, 0.5, 0, 0.05, s.skin === 'rubble' ? PAL.stone : PAL.grey);

  // rez-de-chaussée et étages
  const dw = 0.98;
  const du = s.doorLeft ? 0.4 : w - 0.4 - dw;
  const ww = Math.min(s.big ? 2.8 : 2, w - dw - 1.55);
  const wu = s.doorLeft ? w - 0.5 - ww : 0.5;
  const fh = (H - 0.5) / floors;
  if (s.bare) {
    // baies posées par l'appelant
  } else if (s.garage) {
    f.rect(wu - 0.2, wu + ww + 0.2, 0.05, 2.5, 0.04, s.garageDoor ?? PAL.white);
    for (let k = 1; k < 5; k++) f.rect(wu - 0.2, wu + ww + 0.2, k * 0.5, k * 0.5 + 0.04, 0.05, PAL.grey);
    f.rect(wu - 0.35, wu + ww + 0.35, 2.5, 2.8, 0.05, trim[0]);
  } else {
    windowAt(f, wu, 1.0, ww, 1.6, o(0));
    f.rect(wu + ww * 0.3, wu + ww * 0.62, 0.14, 0.38, 0.07, PAL.black); // soupirail
  }
  if (!s.bare) doorAt(f, du, dw, 2.55, s.door ?? DOORS[0], { rise, trim, oval: s.oval });
  for (let k = 1; k < floors && !s.bare; k++) {
    const y = 0.5 + k * fh + 0.45;
    const h = Math.min(1.75, fh - 1.25);
    windowAt(f, wu + 0.1, y, ww - 0.2, h, o(k));
    windowAt(f, du + 0.05, y, dw - 0.1, h, { ...o(k + 1), panes: 1 });
    if (s.chequer)
      for (const [cu, cw] of [[wu + ww / 2 - 0.6, 1.2], [du + dw / 2 - 0.45, 0.9]] as const)
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) f.rect(cu + (cw * i) / 5, cu + (cw * (i + 1)) / 5, y - 0.75 + j * 0.17, y - 0.58 + j * 0.17, 0.04, (i + j) % 2 ? PAL.cream : 0x8a3a30);
    if (s.flowers) {
      f.block(wu + 0.2, wu + ww - 0.2, y - 0.02, y + 0.16, 0.1, 0.36, 0x7a4a33);
      for (let i = 0; i < 4; i++) f.block(wu + 0.25 + i * 0.4, wu + 0.5 + i * 0.4, y + 0.16, y + 0.36, 0.12, 0.34, [0xd8455c, 0x6f9a45, 0xe88aa0, 0x5a8a3c][i]);
    }
  }
  if (s.frieze) {
    // assises vernissées : bleu-vert, puis tirets pâles
    const open = [[du, du + dw], [wu, wu + ww]].sort((a, b) => a[0] - b[0]);
    const gaps: [number, number][] = [[0, open[0][0] - 0.22], [open[0][1] + 0.22, open[1][0] - 0.22], [open[1][1] + 0.22, w]];
    const line = (a: number, b: number, y: number): void => {
      if (b - a < 0.12) return;
      f.rect(a, b, y, y + 0.17, 0.025, PAL.turquoise);
      for (let u = a + 0.12; u + 0.2 < b; u += 0.62) f.rect(u, u + 0.24, y, y + 0.17, 0.035, PAL.glazedPale);
    };
    line(0, w, 0.5 + fh + 0.05);
    for (const [a, b] of gaps) {
      line(a, b, 2.2);
      line(a, b, 0.5 + fh + 1.75);
    }
    // ancres en croix entre les travées
    const x = (open[0][1] + open[1][0]) / 2;
    for (const y of [0.5 + fh * 0.72, 0.5 + fh * 1.42]) {
      f.rect(x - 0.07, x + 0.07, y - 0.5, y + 0.5, 0.045, PAL.turquoise);
      f.rect(x - 0.24, x + 0.24, y - 0.09, y + 0.09, 0.05, PAL.glazedPale);
    }
  }
  if (s.quoins) for (let k = 0; k * 0.42 < H - 1; k++) for (const [a, b] of [[0, k % 2 ? 0.5 : 0.3], [w - (k % 2 ? 0.5 : 0.3), w - 0.1]] as const) f.rect(a, b, 0.6 + k * 0.42, 0.9 + k * 0.42, 0.02, trim[0]);
  if (s.bands) {
    for (const y of [0.5 + fh, 0.5 + fh + 0.2]) f.rect(0, w, y, y + 0.09, 0.02, trim[0]);
    if (skin === 'brick') for (const y of [1.55, 2.1]) for (const [a, b] of [[0, Math.min(du, wu)], [Math.max(du + dw, wu + ww), w]] as const) if (b - a > 0.15) f.rect(a, b, y, y + 0.08, 0.02, trim[0]);
  }
  // descente d'eaux pluviales en limite, câble en façade
  f.block(w - 0.1, w, 0.3, H, 0, 0.12, PAL.grey);
  f.rect(0, w, 0.5 + fh - 0.16, 0.5 + fh - 0.12, 0.03, PAL.black);
  if (s.ivy) {
    // plante grimpante : large au pied, un brin plus haut
    const u = s.doorLeft ? du + dw + 0.35 : du - 0.35;
    ivyAt(f, u, 0.8, H * 0.74, w * 10);
    ivyAt(f, u + 0.12, 1.5, H * 0.42, w * 7 + 2, 0.12);
    ivyAt(f, u - 0.25, 0.9, H * 0.56, w * 5 + 1, 0.06);
  }

  // toit
  const tiles = s.tiles ?? PAL.tileRed;
  const sides = (pts: readonly (readonly [number, number])[]): void => {
    // pts : (profondeur, hauteur)
    for (const S of [L, R]) S.shape(pts, 0, darker, 'brick');
  };
  if (s.roof === 'gable') {
    // pignon à redents sur la rue
    const steps = 4;
    const G = w * 0.52;
    for (let k = 0; k < steps; k++) {
      const a = (k * w) / 2 / (steps + 0.6);
      f.rect(a, w - a, H + (G * k) / steps, H + (G * (k + 1)) / steps, 0, brick, skin);
      for (const u of [a, w - a - 0.5]) f.block(u, u + 0.5, H + (G * (k + 1)) / steps, H + (G * (k + 1)) / steps + 0.12, -0.3, 0.08, trim[0]);
    }
    f.block(w / 2 - 0.6, w / 2 + 0.6, H + G, H + G + 0.12, -0.3, 0.08, trim[0]);
    windowAt(f, w / 2 - 0.55, H + 0.35, 1.1, 1.2, o(1));
    sides([[0, 0], [d, 0], [d, H], [0, H]]);
    const ridge = H + G * 0.86;
    for (const [u, n] of [[0, f.t.clone().negate()], [w, f.t.clone()]] as const)
      m.poly([f.p(u, H, -0.05), f.p(u, H, -d), f.p(w / 2, ridge, -d), f.p(w / 2, ridge, -0.05)], tiles, n.add(UP), 'tile');
    back.shape([[0, H], [w, H], [w / 2, ridge]], 0, darker, 'brick');
  } else if (s.roof === 'parapet') {
    f.block(-0.02, w + 0.02, H, H + 0.3, -0.3, 0.22, PAL.white);
    sides([[0, 0], [d, 0], [d, H], [0, H]]);
    m.poly([f.p(0, H + 0.05, 0), f.p(w, H + 0.05, 0), f.p(w, H + 0.05, -d), f.p(0, H + 0.05, -d)], PAL.darkGrey, UP);
  } else {
    const h2 = H + 2.15;
    const peak = s.peak ?? h2 + 0.9;
    f.block(-0.02, w + 0.02, H - 0.05, H + 0.16, 0, 0.32, PAL.white); // gouttière
    m.poly([f.p(0, H, 0.05), f.p(w, H, 0.05), f.p(w, h2, -0.85), f.p(0, h2, -0.85)], tiles, f.n, 'tile');
    m.poly([f.p(0, h2, -0.85), f.p(w, h2, -0.85), f.p(w, peak, -d / 2), f.p(0, peak, -d / 2)], tiles, UP, 'tile');
    m.poly([f.p(0, peak, -d / 2), f.p(w, peak, -d / 2), f.p(w, H, -d), f.p(0, H, -d)], tiles, UP, 'tile');
    sides([[0, 0], [d, 0], [d, H], [d / 2, peak], [0.85, h2], [0, H]]);
    // lucarne
    if (s.dormer !== false) {
      const lw = Math.min(1.9, w * 0.4);
      const lu = s.doorLeft ? w * 0.56 - lw / 2 : w * 0.44 - lw / 2;
      f.block(lu, lu + lw, H + 0.35, H + 1.95, -0.9, -0.02, PAL.white);
      f.block(lu - 0.2, lu + lw + 0.2, H + 1.95, H + 2.1, -1.1, 0.16, PAL.white);
      const pw = (lw - 0.36) / 2;
      for (let k = 0; k < 2; k++) f.rect(lu + 0.12 + k * (pw + 0.12), lu + 0.12 + k * (pw + 0.12) + pw, H + 0.6, H + 1.75, 0, PAL.glass);
    }
    // souche de cheminée en limite
    const c = f.at(w - 0.35, -d * 0.42);
    c.block(-0.05, 0.75, peak - 1.2, peak + 1, -0.6, 0.25, darker, 'brick', true);
    for (const a of [0.05, 0.42]) c.block(a, a + 0.22, peak + 1, peak + 1.35, -0.25, 0, 0xb5674c, 'none', true);
  }
  for (const [S, on] of [[L, s.sideWindows?.[0]], [R, s.sideWindows?.[1]]] as const)
    if (on)
      for (let k = 0; k < floors; k++)
        for (const a of [1.4, 5]) windowAt(S, a, 1.0 + k * fh, 1.4, 1.5, { trim: [trim[0], trim[0]], shutter: k ? 0.4 : 1 });
}

/** Rue Le Fort, côté est, vue de la rue de gauche (nord) à droite : maison en meulière, oriel bleu à pans sous un toit débordant, frise turquoise, deux grandes arches. */
export function meuliere(f: Face): number {
  const w = 11;
  const H = 8.6;
  const d = 9;
  const m = f.mass;
  const stone = 0x9a7850;
  const arc = [PAL.stone, 0xbfb198] as const;
  const T2 = [PAL.turquoise, 0x2f6e6c] as const;
  f.rect(0, w, 0, H, 0, stone, 'rubble');
  for (const S of [f.side(0, -1), f.side(w, 1)]) S.shape([[0, 0], [d, 0], [d, H], [0, H]], 0, 0x8a3a30, 'brick');
  new Face(m, f.p(0, 0, -d), f.t, f.n.clone().negate()).rect(0, w, 0, H, 0, 0x8a3a30, 'brick');
  f.block(0, w, 0, 0.45, 0, 0.06, PAL.stone);
  // arche-garage, porte, grande baie en arc
  const round = (u: number, r: number, y: number, fill: number): void => {
    const pts: [number, number][] = [[u - r, y], [u + r, y]];
    for (let i = 0; i <= 8; i++) pts.push([u + r * Math.cos((i * Math.PI) / 8), 1.25 + r * Math.sin((i * Math.PI) / 8)]);
    f.shape(pts, 0.05, fill);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 8;
      const b = ((i + 1) * Math.PI) / 8;
      const q = (g: number, k: number): [number, number] => [u + k * Math.cos(g), 1.25 + k * Math.sin(g)];
      f.shape([q(a, r), q(b, r), q(b, r + 0.38), q(a, r + 0.38)], 0.08, arc[i % 2]);
    }
    for (const x of [u - r - 0.38, u + r]) f.rect(x, x + 0.38, 0.1, 1.25, 0.08, PAL.stone);
  };
  round(2.1, 1.3, 0.1, 0x9b5a2d);
  // vantaux de bois à panneaux rayonnants
  f.rect(2.07, 2.13, 0.1, 2.5, 0.07, 0x5e3419);
  for (const e of [-1, 1]) {
    for (const [a, b] of [[0.35, 1.05], [0.75, 0.75]] as const) f.shape([[2.1 + e * 0.1, 0.95], [2.1 + e * 0.17, 0.95], [2.1 + e * (a + 0.05), 1.3 + b], [2.1 + e * (a - 0.03), 1.3 + b]], 0.07, 0x6a3c1e);
    f.rect(2.1 + Math.min(e * 0.12, e * 1.2), 2.1 + Math.max(e * 0.12, e * 1.2), 0.86, 0.92, 0.07, 0x6a3c1e);
  }
  // large baie en arc, volet roulant brun
  round(8.6, 1.5, 0.75, 0x7a4529);
  for (let k = 0; k < 6; k++) f.rect(7.2, 10, 0.95 + k * 0.24, 0.98 + k * 0.24, 0.06, 0x5e3419);
  f.block(6.8, 10.4, 0.62, 0.8, 0, 0.2, PAL.stone);
  for (const u of [7.7, 9]) f.rect(u, u + 0.6, 0.12, 0.34, 0.07, PAL.black);
  f.rect(4.35, 5.95, 0.1, 2.9, 0.06, PAL.stone);
  doorAt(f, 4.65, 1, 2.6, 0x8a4f28);
  // frise en damier turquoise
  f.rect(0, 0.45, 3.5, 3.9, 0.05, PAL.turquoise);
  for (let i = 0; i < 26; i++) for (let j = 0; j < 2; j++) f.rect(3.4 + i * 0.29, 3.69 + i * 0.29, 3.5 + j * 0.2, 3.7 + j * 0.2, 0.05, T2[(i + j) % 2]);
  // grande baie de l'étage, petites fenêtres sous le toit
  windowAt(f, 7.5, 4.15, 2.3, 1.55, { rise: 0.5, trim: T2, frame: 0x8a4f28, panes: 3, sill: PAL.stone });
  for (const [u, ww] of [[4.3, 1], [7.2, 1.5], [9, 1.3]] as const) windowAt(f, u, 6.55, ww, 1.1, { trim: [PAL.stone, PAL.stone], frame: 0x8a4f28, sill: PAL.stone });
  for (const u of [4.2, 6, 8.2]) for (let k = 0; k < 3; k++) f.rect(u + k * 0.45, u + k * 0.45 + 0.42, 8 + (k % 2) * 0.14, 8.12 + (k % 2) * 0.14, 0.04, PAL.turquoise);
  // balcon sous l'oriel, puis oriel bleu à pans
  f.block(0.45, 3.15, 3.45, 3.7, 0, 0.7, PAL.stone);
  // loggia crème, porte sombre au fond
  f.rect(0.45, 3.15, 3.7, 5.15, 0.03, 0xd9ccb2);
  f.rect(0.45, 0.95, 3.7, 5.15, 0.035, 0xb3a68d);
  f.rect(1.9, 2.8, 3.7, 4.95, 0.04, 0x4a2020);
  for (let k = 0; k < 9; k++) f.block(0.55 + k * 0.3, 0.63 + k * 0.3, 3.7, 4.35, 0.58, 0.64, 0x8a4f28);
  const B = PAL.blueWood;
  const bay: [number, number][] = [[0.4, 0], [0.95, 1.05], [2.65, 1.05], [3.2, 0]];
  for (let i = 0; i < 3; i++) {
    const [a, b] = [bay[i], bay[i + 1]];
    const A = f.p(a[0], 0, a[1]);
    const Bp = f.p(b[0], 0, b[1]);
    const g = Face.on(m, [A.x, A.z], [Bp.x, Bp.z], [f.p(1.8, 0, 9).x, f.p(1.8, 0, 9).z]);
    const lw = Math.hypot(Bp.x - A.x, Bp.z - A.z);
    g.rect(0, lw, 5.15, 9.7, 0, B);
    g.rect(0.12, lw - 0.12, 5.4, 6.1, 0.03, 0xd2a07c);
    for (let k = 0; k < 4; k++) g.rect(0.12 + ((lw - 0.3) * k) / 4, 0.2 + ((lw - 0.3) * k) / 4, 5.4, 6.1, 0.05, B);
    const n = i === 1 ? 2 : 1;
    for (const [y0, y1] of [[6.35, 7.65], [8.5, 9.4]] as const) for (let k = 0; k < n; k++) g.rect(0.14 + (k * (lw - 0.14)) / n, ((k + 1) * (lw - 0.14)) / n, y0, y1, 0.04, PAL.curtain);
    g.rect(0.1, lw - 0.1, 7.95, 8.25, 0.03, 0xd2a07c);
  }
  m.poly([f.p(0.4, 5.15, 0), f.p(0.95, 5.15, 1.05), f.p(2.65, 5.15, 1.05), f.p(3.2, 5.15, 0)], PAL.stone, new THREE.Vector3(0, -1, 0));
  // toits débordants
  f.block(3, w + 0.35, H, H + 0.16, -1, 0.95, 0x34406a);
  for (let k = 0; k < 6; k++) f.block(3.6 + k * 1.4, 3.75 + k * 1.4, H - 0.28, H, 0, 0.8, 0xc98a4a);
  m.poly([f.p(3, H + 0.16, 0.95), f.p(w + 0.35, H + 0.16, 0.95), f.p(w + 0.35, H + 1.5, -d / 2), f.p(3, H + 1.5, -d / 2)], PAL.tileBrown, UP, 'tile');
  m.poly([f.p(0, H + 1.5, -d / 2), f.p(w, H + 1.5, -d / 2), f.p(w, H, -d), f.p(0, H, -d)], PAL.tileBrown, UP, 'tile');
  f.block(-0.35, 3.85, 9.7, 9.86, -1.4, 1.75, 0x34406a);
  const c = f.p(1.75, 10.9, -0.4);
  const e = [f.p(-0.35, 9.86, 1.75), f.p(3.85, 9.86, 1.75), f.p(3.85, 9.86, -2.5), f.p(-0.35, 9.86, -2.5)];
  for (let i = 0; i < 4; i++) m.poly([e[i], e[(i + 1) % 4], c], PAL.tileBrown, UP, 'tile');
  f.block(w - 0.12, w, 0.3, H, 0, 0.14, B);
  return w;
}

/** Rue Michel-Ange : grand immeuble crème, porche à grille au bout, pilastres, garde-corps vert sombre arrondis. */
export function creamBlock(f: Face): number {
  const w = 19;
  const H = 10.2;
  const d = 10;
  const cream = 0xc9b79c;
  const shade = 0xb5a388;
  const rail = 0x1f4f47;
  const wood = 0x6f8a72;
  f.rect(0, w, 0, H, 0, cream);
  for (const S of [f.side(0, -1), f.side(w, 1)]) S.shape([[0, 0], [d, 0], [d, H], [0, H]], 0, shade);
  new Face(f.mass, f.p(0, 0, -d), f.t, f.n.clone().negate()).rect(0, w, 0, H, 0, shade);
  f.block(0, w, 3.85, 4.05, 0, 0.16, 0xd8c8ae);
  for (const u of [4.7, 12]) {
    f.block(u, u + 0.6, 0, 3.85, 0, 0.2, 0xd2c1a6);
    f.block(u - 0.08, u + 0.68, 1.2, 1.32, 0, 0.26, 0xd2c1a6);
  }
  // porche : fond clair au bout du passage, joues, grille
  f.rect(0.7, 4.1, 0, 3.2, 0.03, 0x54483c);
  f.shape([[1.9, 0.1], [3.3, 0.1], [3.3, 1.7], [2.6, 2.1], [1.9, 1.7]], 0.04, 0xa89b86);
  f.rect(0.7, 4.1, 2.85, 3.2, 0.05, 0x8d7b66);
  for (let k = 0; k <= 12; k++) f.rect(0.75 + k * 0.27, 0.8 + k * 0.27, 0.05, 2.85, 0.07, PAL.black);
  for (const y of [0.35, 1.9]) f.rect(0.7, 4.1, y, y + 0.08, 0.08, PAL.black);
  for (const [i, u] of [6.6, 13.6].entries()) {
    f.rect(u, u + 3.4, 0.9, 3.4, 0.03, wood);
    for (let k = 0; k < 3; k++) f.rect(u + 0.1 + k * 1.1, u + 1.1 + k * 1.1, 2.45, 3.3, 0.05, 0x3d4a4c);
    f.rect(u + 0.1, u + 3.3, 0.95, i ? 1.0 : 2.2, 0.06, PAL.shutter);
    if (i) for (let k = 0; k < 3; k++) f.rect(u + 0.1 + k * 1.1, u + 1.1 + k * 1.1, 1, 2.1, 0.05, 0x3d4a4c);
    f.block(u - 0.12, u + 3.52, 0.78, 0.9, 0, 0.16, 0xd8c8ae);
  }
  for (const y of [4.6, 7.4])
    for (const [i, u] of [0.9, 5.4, 10, 14.7].entries()) {
      const ww = i ? 3 : 2.4;
      windowAt(f, u, y, ww, 1.9, { panes: 2, shutter: y > 7 || i < 3 ? 0.62 : 0.4, sill: shade });
      f.rect(u - 0.12, u + ww + 0.12, y + 1.9, y + 2, 0.12, shade);
      // garde-corps à deux lisses, barreaux
      for (const v of [0.12, 0.82, 0.98]) f.rect(u - 0.1, u + ww + 0.1, y + v, y + v + 0.06, 0.2, rail);
      for (let k = 0; k <= 9; k++) f.rect(u - 0.1 + (k * (ww + 0.15)) / 9, u - 0.06 + (k * (ww + 0.15)) / 9, y + 0.12, y + 0.86, 0.19, rail);
    }
  f.block(-0.05, w + 0.05, H, H + 0.25, 0, 0.75, 0xe0d2c0);
  f.mass.poly([f.p(0, H + 0.25, 0.6), f.p(w, H + 0.25, 0.6), f.p(w, H + 2.4, -2), f.p(0, H + 2.4, -2)], PAL.tileBrown, f.n, 'tile');
  f.mass.poly([f.p(0, H + 2.4, -2), f.p(w, H + 2.4, -2), f.p(w, H, -d), f.p(0, H, -d)], PAL.tileBrown, UP, 'tile');
  return w;
}

/**
 * Carrefour Berthelot × Le Fort : maison à pan coupé, oriel blanc et beige à l'étage, tuiles brunes et grande lucarne ;
 * `lf` façade sur Le Fort (u depuis l'angle), `be` façade sur Berthelot (u depuis l'angle).
 */
export function cornerOriel(lf: Face, be: Face): void {
  const m = lf.mass;
  const H = 7.2;
  const brick = 0x8c4b3d;
  const beige = 0xb99a80;
  const cut = 2.2;
  const A = lf.p(cut, 0);
  const B = be.p(cut, 0);
  const out = lf.p(-8, 0, 8);
  const c = Face.on(m, [A.x, A.z], [B.x, B.z], [out.x, out.z]);
  const cw = Math.hypot(B.x - A.x, B.z - A.z);
  const lin: Opening = { trim: [PAL.white, PAL.white], sill: PAL.white };
  const tall = 5.2; // partie à trois niveaux sur Le Fort
  const u1 = cut + 3.6;
  lf.rect(cut, u1, 0, H, 0, brick, 'brick');
  lf.rect(u1, u1 + tall, 0, H + 2.2, 0, brick, 'brick');
  lf.shape([[u1, H + 2.2], [u1 + tall, H + 2.2], [u1 + 1.6, H + 4.4]], 0, brick, 'brick');
  be.rect(cut, 7.4, 0, H, 0, brick, 'brick');
  c.rect(0, cw, 0, H, 0, brick, 'brick');
  for (const [f, a, b] of [[lf, cut, u1 + tall], [c, 0, cw], [be, cut, 7.4]] as const) f.block(a, b, 0, 0.75, 0, 0.06, beige);
  // angle : devanture murée à volets blancs, oriel à l'étage
  c.block(-0.1, cw + 0.1, 2.75, 3.1, 0, 0.2, PAL.white);
  c.rect(0.15, cw - 0.15, 0.85, 2.75, 0.05, PAL.white);
  windowAt(lf, cut + 0.12, 0.95, 1.15, 1.75, { ...lin, shutter: 1 });
  lf.block(u1 - 0.06, u1 + 0.06, 0.2, H, 0, 0.12, 0xd9cdb8); // descente
  c.block(0.25, cw - 0.25, 3.55, 4.35, 0, 1, beige);
  c.block(0.2, cw - 0.2, 4.35, 4.5, 0, 1.1, PAL.white);
  c.block(0.25, cw - 0.25, 4.5, 6.3, 0, 1, brick, 'brick');
  c.rect(0.45, cw - 0.45, 4.6, 6.2, 1.02, PAL.white);
  const pw = (cw - 1.2) / 3;
  for (let k = 0; k < 3; k++) c.rect(0.55 + k * (pw + 0.05), 0.55 + k * (pw + 0.05) + pw, 4.7, 6.1, 1.04, PAL.curtain);
  for (const S of [new Face(m, c.p(0.25, 0, 0), c.n, c.t.clone().negate()), new Face(m, c.p(cw - 0.25, 0, 0), c.n, c.t)]) {
    S.rect(0.15, 0.85, 4.6, 6.2, 0.02, PAL.white);
    S.rect(0.25, 0.75, 4.7, 6.1, 0.04, PAL.curtain);
  }
  c.block(-0.15, cw + 0.15, 6.3, 6.75, 0, 1.35, PAL.white);
  // autres baies
  windowAt(lf, u1 + 1.4, 0.95, 2.1, 1.75, { ...lin, shutter: 1, slats: true });
  windowAt(lf, u1 + 1.5, 4.2, 1.9, 1.6, { ...lin, panes: 3, glass: 0x7f8b96 });
  windowAt(lf, u1 + 1.6, 7.3, 1.4, 1.2, lin);
  windowAt(be, 3.6, 4.4, 0.8, 1.5, lin);
  doorAt(be, 3.4, 1, 2.5, PAL.white, { trim: [PAL.white, PAL.white] });
  windowAt(be, 5.2, 4.2, 1.5, 1.6, { ...lin, shutter: 0.5 });
  // toit
  const inner = lf.p(5.5, H + 2.9, -5);
  const eave = [lf.p(u1, H, 0.4), lf.p(cut, H, 0.4), be.p(cut, H, 0.4), be.p(7.4, H, 0.4)];
  const in2 = [lf.p(u1, H + 2.4, -1), lf.p(cut + 1, H + 2.4, -1), be.p(cut + 1, H + 2.4, -1), be.p(7.4, H + 2.4, -1)];
  for (let i = 0; i < 3; i++) {
    m.poly([eave[i], eave[i + 1], in2[i + 1], in2[i]], PAL.tileBrown, new THREE.Vector3().addVectors(lf.n, be.n).add(UP), 'tile');
    m.poly([in2[i], in2[i + 1], inner], PAL.tileBrown, UP, 'tile');
  }
  for (const [f, a, b] of [[lf, cut, u1], [c, -0.1, cw + 0.1], [be, cut, 7.4]] as const) f.block(a, b, H - 0.05, H + 0.2, 0, 0.55, PAL.white);
  for (const [f, u] of [[be, 4.2]] as const) {
    f.block(u, u + 2.2, H + 0.45, H + 2.1, -1.2, 0, 0xb9b5ac);
    f.rect(u + 0.2, u + 2, H + 0.65, H + 1.9, 0.02, PAL.curtain);
  }
  const gable = new Face(m, lf.p(u1, 0, 0), lf.n.clone().negate(), lf.t.clone().negate());
  gable.rect(0, 7, H, H + 2.2, 0, brick, 'brick');
  const far = new Face(m, lf.p(u1 + tall, 0, 0), lf.n.clone().negate(), lf.t);
  far.rect(0, 7, 0, H + 2.2, 0, brick, 'brick');
  m.poly([lf.p(u1 + 1.6, H + 4.4, 0), lf.p(u1 + tall, H + 2.2, 0), lf.p(u1 + tall, H + 2.2, -7), lf.p(u1 + 1.6, H + 4.4, -7)], PAL.tileBrown, UP, 'tile');
  m.poly([lf.p(u1 + 1.6, H + 4.4, 0), lf.p(u1, H + 2.2, 0), lf.p(u1, H + 2.2, -7), lf.p(u1 + 1.6, H + 4.4, -7)], PAL.tileBrown, UP, 'tile');
  new Face(m, be.p(7.4, 0, 0), be.n.clone().negate(), be.t).rect(0, 7, 0, H, 0, brick, 'brick');
}

/** Garages bas en brique, portes blanches (rue Le Fort). */
export function garages(f: Face, w: number): void {
  const brick = 0x9c4c3d;
  f.block(0, w, 0, 3, -6, 0, brick, 'brick', true);
  f.block(0, w, 2.35, 2.6, 0, 0.12, PAL.white);
  f.block(-0.02, w + 0.02, 3, 3.14, -6, 0.1, PAL.darkGrey);
  const k = Math.floor(w / 2.6);
  for (let i = 0; i < k; i++) {
    const a = 0.35 + (i * (w - 0.4)) / k;
    f.rect(a, a + (w - 0.4) / k - 0.4, i === 0 ? 0.9 : 0.05, 2.35, 0.04, PAL.white);
  }
}
