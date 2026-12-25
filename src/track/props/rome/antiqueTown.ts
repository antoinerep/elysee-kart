/**
 * Rome antique — la ville de fond : immeubles à boutiques (insulae) aux enduits peints, portiques, vigne, fresques et
 * horizon de temples et d'aqueducs. Mêmes noms de cellules que l'atlas d'aujourd'hui (`town.ts`) : la ville se
 * construit avec les mêmes rangées, seules les façades changent. Enseignes en latin, d'un mot.
 */
import { mulberry32 } from '../../TrackBuilder';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';
import { CELLS, WALLS, pine, plaster, ridge, roofs } from './town';

const CREAM = '#fbf0d6';
const RED = '#b23a2a';
const WOOD = '#7d4f2c';
const DARK = '#4a2f24';
const SHADE = 'rgba(80,40,20,0.35)';

/** Petite fenêtre carrée à volet de bois rabattu. */
function lucarne(p: FacadeBrush, cx: number, y: number, w: number, h: number, shut: string): void {
  p.rect(cx - w / 2 - 0.16, y - 0.16, cx + w / 2 + 0.16, y + h + 0.16, CREAM);
  p.rect(cx - w / 2, y, cx + w / 2, y + h, DARK);
  p.rect(cx - w / 2, y, cx - 0.05, y + h, shut);
  p.rect(cx - w / 2 + 0.06, y + h * 0.45, cx - 0.1, y + h * 0.55, SHADE);
  p.rect(cx - w / 2 - 0.26, y - 0.28, cx + w / 2 + 0.26, y - 0.14, CREAM);
}

/** Grecque : crochets carrés sur une bande. */
function meander(p: FacadeBrush, x0: number, x1: number, y: number, h: number, band: string, ink: string): void {
  p.rect(x0, y, x1, y + h, band);
  const s = h * 1.15;
  const t = h * 0.14;
  for (let x = x0 + 0.05; x + s * 0.9 < x1; x += s) {
    p.rect(x, y + t, x + t, y + h - t, ink);
    p.rect(x, y + h - 2 * t, x + s * 0.75, y + h - t, ink);
    p.rect(x + s * 0.75 - t, y + h * 0.35, x + s * 0.75, y + h - t, ink);
    p.rect(x + s * 0.35, y + h * 0.35, x + s * 0.75, y + h * 0.35 + t, ink);
    p.rect(x, y + t, x + s, y + 2 * t, ink);
  }
}

/** Boutique voûtée : comptoir percé de jarres, étagère, enseigne peinte. */
function taberna(p: FacadeBrush, x0: number, x1: number, tone: string, name: string, seed: number): void {
  const rand = mulberry32(seed);
  p.rect(x0 - 0.2, 0, x1 + 0.2, 3.9, tone);
  p.rect(x0, 0, x1, 2.75, DARK);
  p.rect(x0 + 0.1, 0.9, x1 - 0.1, 2.6, '#e9a85a');
  for (const y of [1.35, 1.95]) {
    p.rect(x0 + 0.2, y, x1 - 0.2, y + 0.08, WOOD);
    for (let x = x0 + 0.35; x < x1 - 0.5; x += 0.42) p.rect(x, y + 0.08, x + 0.24, y + 0.26 + rand() * 0.24, ['#c9693a', '#8a3f2a', '#e9d3a0', '#5f9a3c', '#d8343a'][Math.floor(rand() * 5)]);
  }
  p.rect(x0, 0, x1 - 1.3, 0.95, CREAM);
  p.rect(x0, 0.12, x1 - 1.3, 0.72, RED);
  for (let x = x0 + 0.5; x < x1 - 1.6; x += 0.9) p.arch(x - 0.22, 0.2, x + 0.22, 0.64, '#f0b62e');
  p.rect(x0 - 0.2, 2.85, x1 + 0.2, 3.75, CREAM);
  p.text(name, (x0 + x1) / 2, 3.28, 0.78, x1 - x0 - 0.2, RED, 'bold');
}

interface Insula {
  wall: string;
  dado: string;
  seed: number;
  shop?: readonly [string, string];
  balcony?: boolean;
  vine?: boolean;
}

/** Immeuble de rapport : 10 m × 14 m, soubassement peint, fenêtres carrées, balcon de bois, frise. */
function insula(p: FacadeBrush, o: Insula): void {
  plaster(p, o.wall, o.seed);
  const rand = mulberry32(o.seed * 17);
  p.rect(0, 0, 10, 3.9, o.dado);
  p.rect(0, 3.9, 10, 4.2, CREAM);
  if (o.shop) {
    taberna(p, 0.6, 6.2, o.shop[0], o.shop[1], o.seed);
    p.arch(7.2, 0, 9.3, 3.2, CREAM);
    p.arch(7.45, 0, 9.05, 2.95, WOOD);
    p.rect(8.22, 0, 8.28, 2.7, DARK);
  } else for (const x of [1.8, 5, 8.2]) {
    p.arch(x - 1.25, 0, x + 1.25, 3.5, CREAM);
    p.arch(x - 1, 0, x + 1, 3.25, x === 5 ? WOOD : DARK);
    if (x !== 5) p.arch(x - 0.62, 0, x + 0.62, 2.5, '#d98a4a');
  }
  const shut = [WOOD, '#3f7f78', '#a8452f'][o.seed % 3];
  for (const [f, y] of [5.4, 8.2, 10.7].entries()) for (const x of [1.7, 5, 8.3]) {
    if (o.balcony && f === 0 && x === 5) continue;
    lucarne(p, x, y, 1.05, f === 2 ? 1 : 1.35, shut);
  }
  if (o.balcony) {
    p.rect(3.3, 4.9, 6.7, 7.6, DARK);
    p.rect(3.5, 5.7, 6.5, 7.4, '#d98a4a');
    for (let x = 3.2; x < 6.8; x += 0.42) p.rect(x, 4.9, x + 0.13, 6, WOOD);
    p.rect(3, 5.9, 7, 6.1, WOOD);
    p.rect(3, 4.7, 7, 4.92, WOOD);
    p.rect(4, 4.4, 6, 5.85, ['#c43c2c', '#2f6fae', '#f0b62e'][o.seed % 3]);
  }
  if (o.vine) for (let k = 0; k < 120; k++) {
    const y = rand() * 10;
    const x = 9.6 - rand() * (2.2 - y * 0.14);
    p.rect(x, y, x + 0.45, y + 0.36, k % 9 === 0 ? '#7a3f7a' : ['#4f8a34', '#6fa043', '#3f7030'][k % 3]);
  }
  meander(p, 0, 10, 12.55, 0.75, o.dado, CREAM);
  p.rect(0, 13.3, 10, 14, CREAM);
  p.rect(0, 0, 0.06, 13, SHADE);
}

/** Portique à deux étages : colonnes à bas rouge, niches bleues. 12 m × 14,5 m. */
function porticus(p: FacadeBrush): void {
  p.rect(0, 0, 12, 14.5, '#ecc56a');
  for (const [y0, h, n] of [[0, 6, 4], [7.2, 4.8, 4]] as const) {
    p.rect(0, y0, 12, y0 + h, '#8a4a34');
    p.rect(0, y0, 12, y0 + h * 0.3, RED);
    for (let i = 0; i < n; i++) {
      const x = 1.5 + i * 3;
      p.arch(x - 0.75, y0 + 0.4, x + 0.75, y0 + h * 0.82, CREAM);
      p.arch(x - 0.58, y0 + 0.5, x + 0.58, y0 + h * 0.78, '#2f6fae');
      // statue peinte dans sa niche
      p.rect(x - 0.24, y0 + 0.5, x + 0.24, y0 + h * 0.44, ['#f0b62e', '#c43c2c', '#2f9a8c', '#fbf0d6'][(i + n + Math.round(y0)) % 4]);
      p.rect(x - 0.13, y0 + h * 0.44, x + 0.13, y0 + h * 0.52, '#e6b48a');
    }
    for (let i = 0; i <= n; i++) {
      const x = Math.min(11.7, Math.max(0.3, i * 3));
      p.rect(x - 0.32, y0, x + 0.32, y0 + h, CREAM);
      p.rect(x - 0.34, y0, x + 0.34, y0 + h * 0.32, RED);
      p.rect(x + 0.1, y0 + h * 0.32, x + 0.18, y0 + h, SHADE);
      p.rect(x - 0.45, y0 + h - 0.35, x + 0.45, y0 + h, '#f0b62e');
    }
  }
  meander(p, 0, 12, 6.1, 1, '#2f6fae', CREAM);
  p.rect(0, 12, 12, 12.4, CREAM);
  meander(p, 0, 12, 12.45, 1, RED, '#f0b62e');
  p.rect(0, 13.5, 12, 14.5, CREAM);
}

/** Maison à étage de briques en losange et loggia. 8 m × 11 m. */
function reticulata(p: FacadeBrush): void {
  p.rect(0, 0, 8, 11, '#d9925c');
  for (let r = 0; r < 34; r++) for (let x = (r % 2) * 0.2; x < 8; x += 0.4) p.rect(x, r * 0.32, x + 0.2, r * 0.32 + 0.16, r % 3 ? 'rgba(120,50,24,0.2)' : 'rgba(255,230,180,0.22)');
  taberna(p, 0.5, 5, '#2f9a8c', 'OLEVM', 9);
  p.arch(5.8, 0, 7.5, 3, CREAM);
  p.arch(6, 0, 7.3, 2.8, WOOD);
  for (const x of [2, 5.8]) lucarne(p, x, 5, 1.1, 1.4, WOOD);
  for (let i = 0; i < 4; i++) {
    p.arch(0.7 + i * 1.7, 7.6, 2.2 + i * 1.7, 9.6, CREAM);
    p.arch(0.9 + i * 1.7, 7.6, 2 + i * 1.7, 9.4, '#6d3f2c');
  }
  meander(p, 0, 8, 10.2, 0.75, RED, CREAM);
}

/** Pignon : quelques lucarnes et, si `fresco`, une grande treille peinte. */
function sideWall(p: FacadeBrush, wall: string, fresco: boolean, seed: number): void {
  plaster(p, wall, seed);
  p.rect(0, 0, 10, 3, RED);
  p.rect(0, 3, 10, 3.25, CREAM);
  for (const [x, y] of fresco ? [[1.4, 9.4], [8.6, 9.4]] : [[2.5, 5.4], [7.5, 5.4], [2.5, 8.6], [7.5, 8.6]]) lucarne(p, x, y, 0.95, 1.2, WOOD);
  if (fresco) {
    p.rect(2.5, 3.9, 7.5, 9.8, CREAM);
    p.rect(2.7, 4.1, 7.3, 9.6, '#8a2f3a');
    p.text('VINVM', 5, 8.6, 1.2, 4, '#f0b62e');
    // grappe
    for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++) p.arch(5 + (i - r / 2) * 0.55 - 0.26, 4.5 + r * 0.52, 5 + (i - r / 2) * 0.55 + 0.26, 5.02 + r * 0.52, i % 2 ? '#7a4fa0' : '#9a6fc0');
    p.rect(4.9, 7.1, 5.1, 7.8, WOOD);
    p.rect(5.1, 7.2, 6.2, 7.7, '#5f9a3c');
  }
  p.rect(0, 11.4, 10, 12, CREAM);
}

const hex = (cell: string): string => `#${WALLS[cell].toString(16).padStart(6, '0')}`;
const casa = (cell: string, o: Omit<Insula, 'wall'>): AtlasCell => ({ w: 200, h: 280, mw: 10, mh: 14, paint: (p) => insula(p, { wall: hex(cell), ...o }) });

export const antiqueAtlas = (): FacadeAtlas => createFacadeAtlas({
  ...CELLS,
  ocreTrattoria: casa('ocreTrattoria', { dado: '#a83a2c', seed: 1, shop: ['#a83a2c', 'PANIS'] }),
  terreCuite: casa('terreCuite', { dado: '#7a2f2a', seed: 2, balcony: true }),
  roseGelato: casa('roseGelato', { dado: '#2f8a80', seed: 3, shop: ['#2f8a80', 'GARVM'] }),
  cremeLinge: casa('cremeLinge', { dado: '#b2482f', seed: 4, vine: true }),
  pompeiOsteria: casa('pompeiOsteria', { dado: '#5a2a2a', seed: 5, shop: ['#f0b62e', 'VINVM'] }),
  gialloBalcon: casa('gialloBalcon', { dado: '#b23a2a', seed: 6, balcony: true }),
  arancioPizza: casa('arancioPizza', { dado: '#2f6fae', seed: 7, shop: ['#2f6fae', 'POMA'] }),
  saumonLierre: casa('saumonLierre', { dado: '#8a3f4a', seed: 8, vine: true }),
  siennaCaffe: casa('siennaCaffe', { dado: '#6d3f2c', seed: 10, shop: ['#8a3f7a', 'LIBRI'], balcony: true }),
  cremeForno: casa('cremeForno', { dado: '#c0643a', seed: 11, shop: ['#c0643a', 'PISCES'] }),
  roseBalcon: casa('roseBalcon', { dado: '#7a2f3a', seed: 12, balcony: true, vine: true }),
  palazzo: { ...CELLS.palazzo, paint: porticus },
  medieval: { ...CELLS.medieval, paint: reticulata },
  pignon: { ...CELLS.pignon, paint: (p) => sideWall(p, '#e2b88c', false, 21) },
  pignonPub: { ...CELLS.pignonPub, paint: (p) => sideWall(p, '#dba47c', true, 22) },
});

// ---------------------------------------------------------------------------
// Horizon
// ---------------------------------------------------------------------------

/** Temple vu de loin : podium, colonnes, fronton. */
function farTemple(g: CanvasRenderingContext2D, x: number, y: number, w: number, tone: string): void {
  const h = w * 0.42;
  g.fillStyle = '#e6d3a8';
  g.fillRect(x - w * 0.56, y - h * 0.25, w * 1.12, 200);
  g.fillStyle = tone;
  g.fillRect(x - w * 0.45, y - h, w * 0.9, h);
  g.fillStyle = '#fbf0d6';
  for (let i = 0; i < 6; i++) g.fillRect(x - w * 0.48 + (i * w * 0.9) / 5, y - h, w * 0.06, h);
  g.fillRect(x - w * 0.54, y - h * 1.14, w * 1.08, h * 0.16);
  g.fillStyle = '#c8643a';
  g.beginPath();
  g.moveTo(x - w * 0.58, y - h * 1.14);
  g.lineTo(x, y - h * 1.7);
  g.lineTo(x + w * 0.58, y - h * 1.14);
  g.fill();
}

function farAqueduct(g: CanvasRenderingContext2D, x0: number, x1: number, y: number, h: number): void {
  g.fillStyle = '#dfc08c';
  g.fillRect(x0, y - h, x1 - x0, h * 0.24);
  for (let x = x0; x < x1; x += 13) {
    g.fillRect(x, y - h, 4, h + 80);
    g.beginPath();
    g.moveTo(x + 4, y - h * 0.76);
    g.quadraticCurveTo(x + 8.5, y - h * 0.86, x + 13, y - h * 0.5);
    g.lineTo(x + 13, y - h * 0.8);
    g.lineTo(x + 4, y - h * 0.8);
    g.fill();
  }
}

/** Mêmes plans que l'horizon d'aujourd'hui, sans coupoles ni clochers. */
export const ANTIQUE_SKYLINE: ReadonlyArray<SkylineLayer> = [
  {
    radius: 700, y0: -12, y1: 104, repeat: 2,
    paint: (g, w, h, rand) => {
      ridge(g, w, h, 74, 26, 2, '#a9bfcf');
      const f = ridge(g, w, h, 50, 22, 3, '#8fa98a');
      for (let x = 14; x < w - 14; x += 18 + rand() * 40) pine(g, x, f(x) + 2, 7 + rand() * 6, rand() < 0.5 ? '#6f9068' : '#7a9a70');
      for (const [x, s, t] of [[330, 40, '#d98a5a'], [860, 34, '#7aa8a0'], [1240, 46, '#d9a84a'], [1700, 36, '#c8705a']] as const) farTemple(g, x, f(x) + 6, s, t);
      farAqueduct(g, 480, 760, h - 24, 34);
      farAqueduct(g, 1400, 1600, h - 24, 34);
      roofs(g, w, h, rand, 22, 12, ['#e2b078', '#d98a5e', '#e9cf98', '#cf7a5a'], ['#bf6a44', '#b8603c'], '#9a7050');
    },
  },
  {
    radius: 560, y0: -12, y1: 56, repeat: 3,
    paint: (g, w, h, rand) => {
      for (const [x, s, t] of [[250, 66, '#c43c2c'], [820, 80, '#2f8a80'], [1420, 62, '#e0a03a'], [1850, 70, '#4f7fb0']] as const) farTemple(g, x, h - 58, s, t);
      for (let k = 0; k < 26; k++) pine(g, 20 + rand() * (w - 40), h - 56, 11 + rand() * 6, k % 2 ? '#4f7a42' : '#5f8a4a');
      roofs(g, w, h, rand, 54, 18, ['#dda650', '#cf6a42', '#e6a48c', '#f0dcb2', '#b9492c', '#eac46c', '#dd8a56'], ['#b5562f', '#a64a2a', '#c2643a'], '#5b3a28');
    },
  },
];
