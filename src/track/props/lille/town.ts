/**
 * Lille — « la ville de fond » : façades peintes (maisons flamandes de brique ou d'enduit, casernes, filatures,
 * rempart), styles d'îlots et silhouettes de l'horizon. Outils : src/track/props/common/.
 */
import { mulberry32 } from '../../TrackBuilder';
import type { BlockStyle } from '../common/cityBlocks';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const STONE = '#efe8d6';
const GLASS = '#36424d';

/** Assises de brique : joints clairs et quelques briques cuites plus sombres. */
function bricks(p: FacadeBrush, x0: number, y0: number, x1: number, y1: number, base: string, seed = 1, course = 0.32): void {
  p.rect(x0, y0, x1, y1, base);
  const rand = mulberry32(seed);
  for (let y = y0 + course; y < y1; y += course) p.rect(x0, y, x1, y + 0.05, 'rgba(255,226,196,0.2)');
  const n = Math.round((x1 - x0) * (y1 - y0) * 1.4);
  for (let k = 0; k < n; k++) {
    const x = x0 + rand() * (x1 - x0 - 0.5);
    const y = y0 + Math.floor((rand() * (y1 - y0)) / course) * course;
    if (y + course > y1) continue;
    p.rect(x, y + 0.05, x + 0.5, y + course, k % 3 ? 'rgba(70,20,10,0.16)' : 'rgba(255,190,140,0.14)');
  }
}

/** Part de la cellule réservée à la façade ; au-dessus, le mur du pignon. */
const FACADE_H = 10;
const CELL_H = 14;

/** Maison flamande : 6,4 m, trois niveaux, rez-de-chaussée commerçant ou porte, puis le pignon (10 à 14 m). */
function flamande(p: FacadeBrush, wall: string, brick: boolean, shop: string | null, seed: number): void {
  const w = p.mw;
  const trim = brick ? STONE : '#fbf7ec';
  if (brick) bricks(p, 0, 0, w, CELL_H, wall, seed);
  else {
    p.rect(0, 0, w, CELL_H, wall);
    p.rect(0, 0, w, 0.7, 'rgba(90,80,70,0.35)');
  }
  // chaînes d'angle (harpes) et limite de mitoyenneté
  for (let y = 3.7; y < FACADE_H; y += 0.9) {
    p.rect(0, y, 0.42, y + 0.45, trim);
    p.rect(w - 0.42, y, w, y + 0.45, trim);
  }
  p.rect(0, 0, 0.07, CELL_H, 'rgba(40,20,16,0.4)');
  if (shop) {
    p.rect(0.3, 0, w - 0.3, 3.1, shop);
    p.rect(0.6, 0.6, w - 2, 2.35, '#4c6270');
    p.rect(0.6, 1.5, w - 2, 2.35, 'rgba(255,224,160,0.45)');
    p.rect(w - 1.7, 0, w - 0.7, 2.4, '#2c353d');
    p.rect(0.5, 2.6, w - 0.5, 2.9, '#d8b35a');
    // store rayé
    for (let k = 0; k < 8; k++) p.rect(0.4 + k * 0.7, 2.95, 1.1 + k * 0.7, 3.5, k % 2 ? '#f7f3ea' : shop);
  } else {
    p.arch(0.7, 0, 2.1, 2.9, trim);
    p.arch(0.88, 0, 1.92, 2.7, '#4e2f22');
    p.window(4.4, 1, 1.5, 1.6, trim, GLASS);
  }
  p.rect(0, 3.45, w, 3.72, trim);
  for (const [y, h] of [[4.4, 1.75], [7.2, 1.6]] as const) {
    for (const cx of [1.25, 3.2, 5.15]) p.window(cx, y, 0.95, h, trim, GLASS);
    if (brick) p.rect(0, y - 0.45, w, y - 0.25, 'rgba(239,232,214,0.75)');
  }
  p.rect(0, FACADE_H - 0.55, w, FACADE_H - 0.05, trim);
  p.rect(0, FACADE_H - 0.68, w, FACADE_H - 0.55, 'rgba(30,16,12,0.45)');
  // pignon : baie haute, rives de pierre à chaque redent
  p.window(w / 2, 11, 0.95, 1.3, trim, GLASS);
  for (let k = 1; k <= 4; k++) p.rect(0, FACADE_H + k - 0.16, w, FACADE_H + k, trim);
}

/** Caserne / arsenal : 8 m × 8 m, brique, baies cintrées, chaînages de pierre. */
function caserne(p: FacadeBrush): void {
  bricks(p, 0, 0, 8, 8, '#a5482f', 4);
  for (const cx of [2, 6]) {
    p.arch(cx - 0.85, 0.9, cx + 0.85, 3.4, STONE);
    p.arch(cx - 0.62, 1.05, cx + 0.62, 3.2, GLASS);
    p.window(cx, 4.8, 1.15, 1.8, STONE, GLASS);
  }
  p.rect(0, 0, 8, 0.6, '#d9cfb8');
  p.rect(0, 4, 8, 4.3, STONE);
  p.rect(0, 7.4, 8, 8, STONE);
  for (let y = 0.6; y < 7.2; y += 0.9) p.rect(0, y, 0.5, y + 0.45, STONE);
}

/** Filature : 12 m × 12 m, grandes baies à petits carreaux entre des pilastres de brique. */
function filature(p: FacadeBrush): void {
  bricks(p, 0, 0, 12, 12, '#9a4630', 6);
  for (let i = 0; i < 3; i++) {
    const cx = 2 + i * 4;
    for (const y of [0.8, 4.5, 8.2]) {
      p.arch(cx - 1.35, y, cx + 1.35, y + 3, '#d99a68');
      p.arch(cx - 1.15, y + 0.1, cx + 1.15, y + 2.8, '#5a707c');
      for (let x = -0.77; x < 1; x += 0.38) p.rect(cx + x - 0.03, y + 0.1, cx + x + 0.03, y + 2.5, '#2c3338');
      for (let yy = 0.6; yy < 2.6; yy += 0.5) p.rect(cx - 1.15, y + yy, cx + 1.15, y + yy + 0.06, '#2c3338');
    }
    p.rect(i * 4 - 0.25, 0, i * 4 + 0.25, 12, '#b2593d');
  }
  p.rect(0, 11.5, 12, 12, '#d9a070');
}

/** Rempart de Vauban : 16 m × 7,6 m, soubassement de grès, brique, chaînes de pierre, cordon, embrasures. */
function rempart(p: FacadeBrush): void {
  bricks(p, 0, 0, 16, 7.6, '#a9492f', 8, 0.36);
  const rand = mulberry32(21);
  for (let y = 0; y < 1.6; y += 0.53)
    for (let x = -0.5 * ((y / 0.53) % 2); x < 16; x += 1.33) p.rect(x + 0.04, y + 0.04, x + 1.29, y + 0.5, ['#cfc4ac', '#bfb49b', '#d9cfb8'][Math.floor(rand() * 3)]);
  for (let y = 1.6; y < 5.6; y += 0.8) {
    p.rect(0, y, y % 1.6 < 0.8 ? 1.3 : 0.8, y + 0.8, STONE);
    p.rect(0, y, 1.3, y + 0.05, 'rgba(110,90,70,0.5)');
  }
  p.rect(0, 5.6, 16, 6, STONE);
  p.rect(0, 5.45, 16, 5.6, 'rgba(50,20,12,0.5)');
  p.rect(0, 7.3, 16, 7.6, STONE);
  for (const x of [5, 11.5]) {
    p.rect(x - 0.9, 6.35, x + 0.9, 7.6, STONE);
    p.rect(x - 0.6, 6.5, x + 0.6, 7.6, '#2b2f33');
  }
  // mousses et coulures
  for (let k = 0; k < 26; k++) {
    const x = rand() * 15.4;
    p.rect(x, 0, x + 0.6, 0.3 + rand() * 0.9, 'rgba(74,104,52,0.4)');
  }
}

/** Mur de quai : 8 m × 2 m, grès et couronnement. */
function quai(p: FacadeBrush): void {
  p.rect(0, 0, 8, 2, '#a79c88');
  const rand = mulberry32(5);
  for (let y = 0, r = 0; y < 1.6; y += 0.4, r++) for (let x = -0.5 * (r % 2); x < 8; x += 1) p.rect(x + 0.04, y + 0.04, x + 0.97, y + 0.37, ['#b9ad97', '#a89c86', '#c4b9a3'][Math.floor(rand() * 3)]);
  p.rect(0, 0, 8, 0.45, 'rgba(60,84,58,0.55)');
  p.rect(0, 1.65, 8, 2, '#dcd2bc');
}

/** Pignon latéral de brique : fenêtres rares ou réclame peinte (marque inventée). */
function pignon(p: FacadeBrush, ad: boolean): void {
  const { mw, mh } = p;
  bricks(p, 0, 0, mw, mh, '#a5482f', 12);
  if (ad) {
    p.rect(mw * 0.09, mh * 0.36, mw * 0.91, mh * 0.93, '#d8b35a');
    p.rect(mw * 0.12, mh * 0.385, mw * 0.88, mh * 0.905, '#22405c');
    p.text('CHICORÉE', mw / 2, mh * 0.8, mh * 0.13, mw * 0.68, '#f3e7c4');
    p.text('DU BEFFROI', mw / 2, mh * 0.64, mh * 0.11, mw * 0.68, '#e9c25a');
    p.text('réveille même les bancs', mw / 2, mh * 0.48, mh * 0.07, mw * 0.68, '#f3e7c4', 'italic');
    const rand = mulberry32(17);
    for (let k = 0; k < 60; k++) {
      const x = mw * (0.1 + rand() * 0.76);
      const y = mh * (0.37 + rand() * 0.54);
      p.rect(x, y, x + 0.45, y + 0.12, 'rgba(165,72,47,0.5)');
    }
  } else {
    for (const y of [4.6, 7.6]) for (const x of [2.4, 6.4]) if (y > 5 || x > 3) p.window(x, y, 0.95, 1.6, STONE, GLASS);
    p.rect(mw * 0.46, 0, mw * 0.54, mh, 'rgba(60,20,12,0.25)');
  }
  p.rect(0, 0, mw, 0.6, '#cfc4ac');
  p.rect(0, mh - 0.3, mw, mh, STONE);
}

function slates(p: FacadeBrush, base: string, line: string): void {
  p.rect(0, 0, p.mw, p.mh, base);
  let r = 0;
  for (let y = 0; y < p.mh; y += 0.42, r++) {
    p.rect(0, y, p.mw, y + 0.07, line);
    for (let x = (r % 2) * 0.35; x < p.mw; x += 0.7) p.rect(x, y, x + 0.06, y + 0.42, line);
  }
  p.rect(0, 0, p.mw, 0.22, 'rgba(0,0,0,0.3)');
}

const maison = (wall: string, brick: boolean, shop: string | null, seed: number): AtlasCell => ({
  w: 160, h: 350, mw: 6.4, mh: CELL_H, paint: (p) => flamande(p, wall, brick, shop, seed),
});

const CELLS: Record<string, AtlasCell> = {
  brique1: maison('#b04a31', true, null, 1),
  brique2: maison('#a23f29', true, '#2f5d50', 2),
  brique3: maison('#bd5c3b', true, '#6b2737', 3),
  brique4: maison('#8f3a28', true, null, 4),
  enduit1: maison('#e8cf8c', false, '#283a5c', 5),
  enduit2: maison('#dfb1a2', false, null, 6),
  enduit3: maison('#b4c8d2', false, '#6b2737', 7),
  enduit4: maison('#ece2cb', false, '#2f5d50', 8),
  sable1: maison('#c9a076', true, null, 9),
  caserne: { w: 192, h: 192, mw: 8, mh: 8, paint: caserne },
  filature: { w: 224, h: 224, mw: 12, mh: 12, paint: filature },
  rempart: { w: 384, h: 192, mw: 16, mh: 7.6, paint: rempart },
  pignon: { w: 160, h: 192, mw: 9, mh: 11, paint: (p) => pignon(p, false) },
  pignonPub: { w: 176, h: 192, mw: 9, mh: 11, paint: (p) => pignon(p, true) },
  quai: { w: 160, h: 64, mw: 8, mh: 2, paint: quai },
  ardoise: { w: 160, h: 96, mw: 6.4, mh: 4, paint: (p) => slates(p, '#f2f4f6', 'rgba(30,36,46,0.32)') },
};

export function lilleAtlas(): FacadeAtlas {
  return createFacadeAtlas(CELLS);
}

const SLATE = [0x59606b, 0x646b76, 0x4e555f];
const TILE = [0x9b5a44, 0x8a4f3d, 0x59606b];

/** Vieux-Lille et centre : brique et badigeons mêlés. */
export const VIEUX_STYLE: BlockStyle = {
  facades: ['brique1', 'brique2', 'brique3', 'brique4', 'brique1', 'enduit1', 'enduit2', 'enduit3', 'enduit4', 'sable1'],
  bay: 6.2,
  roof: 'stepped',
  gableSplit: FACADE_H / CELL_H,
  gableShare: 0.68,
  roofCell: 'ardoise',
  roofColors: SLATE,
  roofHeight: 4.4,
  tints: [0xffffff, 0xf6efe6, 0xfff6ea, 0xeee4da],
  chimneys: 3,
  chimneyColor: 0x9c4a34,
};

/** Quartier Vauban et faubourgs : brique dominante, tuiles et ardoises. */
export const VAUBAN_STYLE: BlockStyle = {
  ...VIEUX_STYLE,
  facades: ['brique1', 'brique3', 'brique4', 'sable1', 'brique2', 'enduit4', 'brique1'],
  gableShare: 0.45,
  roofColors: TILE,
};

export const CASERNE_STYLE: BlockStyle = {
  facades: ['caserne'],
  bay: 8,
  roof: 'mansard',
  roofCell: 'ardoise',
  roofColors: [0x565d68],
  roofHeight: 3.6,
  tints: [0xffffff, 0xf8f0e6],
  chimneys: 2,
  chimneyColor: 0x9c4a34,
};

export const FILATURE_STYLE: BlockStyle = {
  facades: ['filature'],
  bay: 12,
  roof: 'mansard',
  roofCell: 'ardoise',
  roofColors: [0x6b5a52, 0x565d68],
  roofHeight: 1.4,
  tints: [0xffffff, 0xf4e8dc],
  chimneys: 0,
};

// ---------------------------------------------------------------------------
// Horizon
// ---------------------------------------------------------------------------

interface RowInk {
  walls: ReadonlyArray<string>;
  roofs: ReadonlyArray<string>;
  win: string;
}

/** Rangée de maisons vues de loin : pignons à redents, pans d'ardoise, cheminées. Couvre toute la largeur. */
function houseRow(g: CanvasRenderingContext2D, w: number, h: number, rand: () => number, base: number, amp: number, ink: RowInk): void {
  let x = 0;
  while (x < w) {
    const bw = Math.min(w - x, 15 + rand() * 15);
    const bh = base + (rand() - 0.5) * amp;
    const y = h - bh;
    const wall = ink.walls[Math.floor(rand() * ink.walls.length)];
    const u = rand();
    g.fillStyle = ink.roofs[Math.floor(rand() * ink.roofs.length)];
    g.beginPath();
    g.moveTo(x, y + 1);
    g.lineTo(x + 3, y - 9);
    g.lineTo(x + bw - 3, y - 9);
    g.lineTo(x + bw + 1, y + 1);
    g.fill();
    if (u > 0.75) g.fillRect(x + 4, y - 15, 4, 8);
    g.fillStyle = wall;
    g.fillRect(x, y, bw + 1, bh);
    if (u < 0.6) for (let k = 0; k < 4; k++) g.fillRect(x + (bw / 2) * (k / 4.6), y - 3 * (k + 1), bw * (1 - k / 4.6), 4);
    g.fillStyle = ink.win;
    for (let yy = y + 4; yy < h; yy += 8) for (let xx = x + 3; xx < x + bw - 3; xx += 5.5) g.fillRect(xx, yy, 2.4, 4.5);
    x += bw;
  }
}

/** Clocher : tour et flèche. */
function spire(g: CanvasRenderingContext2D, x: number, h: number, tower: number, flec: number, tw: number, body: string, top: string): void {
  g.fillStyle = body;
  g.fillRect(x - tw / 2, h - tower, tw, tower);
  g.fillRect(x - tw / 2 - 26, h - tower * 0.62, 26, tower);
  g.fillStyle = top;
  g.beginPath();
  g.moveTo(x - tw / 2 - 1, h - tower + 1);
  g.lineTo(x, h - tower - flec);
  g.lineTo(x + tw / 2 + 1, h - tower + 1);
  g.fill();
  g.beginPath();
  g.moveTo(x - tw / 2 - 30, h - tower * 0.62 + 1);
  g.lineTo(x - tw / 2 - 26, h - tower * 0.62 - 9);
  g.lineTo(x - tw / 2, h - tower * 0.62 - 9);
  g.lineTo(x - tw / 2, h - tower * 0.62 + 1);
  g.fill();
}

/** Beffroi : fût, chambre des cloches en retrait, bulbe et flèche. */
function belfry(g: CanvasRenderingContext2D, x: number, h: number, H: number, body: string, top: string): void {
  g.fillStyle = body;
  g.fillRect(x - 6, h - H * 0.72, 12, H);
  g.fillRect(x - 7.5, h - H * 0.74, 15, 3);
  g.fillRect(x - 4, h - H * 0.86, 8, H * 0.2);
  g.fillStyle = top;
  g.beginPath();
  g.ellipse(x, h - H * 0.86, 5, 5, 0, Math.PI, 0);
  g.fill();
  g.fillRect(x - 1, h - H, 2, H * 0.14);
}

/** Deux couronnes : au loin les tours du quartier de la gare, beffrois et clochers ; plus près, les toits du faubourg. */
export const LILLE_SKYLINE: ReadonlyArray<SkylineLayer> = [
  {
    radius: 700,
    y0: -12,
    y1: 84,
    repeat: 2,
    paint: (g, w, h, rand) => {
      const far = '#b9bcc4';
      const top = '#a3a9b4';
      // quartier de la gare : tour « en botte », dalles vitrées
      g.fillStyle = '#b3c1cc';
      g.beginPath();
      g.moveTo(300, h);
      g.lineTo(296, h - 104);
      g.lineTo(322, h - 110);
      g.lineTo(326, h - 58);
      g.lineTo(350, h - 50);
      g.lineTo(352, h);
      g.fill();
      for (const [x, tw, th] of [[232, 22, 82], [262, 18, 64], [372, 26, 74]] as const) g.fillRect(x, h - th, tw, th);
      g.fillStyle = '#a4b4c1';
      for (let y = h - 100; y < h; y += 7) g.fillRect(299, y, 24, 2);
      for (const [x, tw, th] of [[232, 22, 82], [262, 18, 64], [372, 26, 74]] as const) for (let y = h - th + 4; y < h; y += 7) g.fillRect(x + 2, y, tw - 4, 2);
      belfry(g, 720, h, 104, far, top);
      spire(g, 980, h, 62, 34, 13, far, top);
      spire(g, 1330, h, 66, 26, 15, far, top);
      belfry(g, 1620, h, 88, far, top);
      spire(g, 1880, h, 58, 38, 12, far, top);
      spire(g, 80, h, 60, 30, 13, far, top);
      houseRow(g, w, h, rand, 42, 14, { walls: ['#c6bcb8', '#c2b3ae', '#cbc4be'], roofs: ['#a9adb7', '#b0abb0'], win: '#b0aeb4' });
    },
  },
  {
    radius: 560,
    y0: -12,
    y1: 50,
    repeat: 3,
    paint: (g, w, h, rand) => {
      spire(g, 520, h, 84, 30, 17, '#bf8d7c', '#7c838f');
      // cheminées de filature
      g.fillStyle = '#b98472';
      for (const x of [1180, 1212]) {
        g.fillRect(x, h - 112, 8, 112);
        g.fillRect(x - 1.5, h - 114, 11, 4);
      }
      belfry(g, 1700, h, 116, '#bf8d7c', '#7c838f');
      houseRow(g, w, h, rand, 60, 22, { walls: ['#bd8674', '#c69482', '#b57a68', '#d8ccba', '#cdb49a'], roofs: ['#868c97', '#7d8490', '#a37c6e'], win: '#8f8a8c' });
    },
  },
];
