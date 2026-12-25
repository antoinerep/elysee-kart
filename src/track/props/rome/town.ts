/**
 * Rome — « la ville de fond » : façades peintes (enduits ocre, terre cuite, rose, crème, brique, travertin), persiennes,
 * balcons fleuris, linge, devantures aux enseignes inventées, pignons habités, tuiles, styles d'îlots et silhouettes de
 * l'horizon (coupoles, clochers, pins parasols, collines). Outils : src/track/props/common/.
 */
import { mulberry32 } from '../../TrackBuilder';
import type { BlockStyle } from '../common/cityBlocks';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const TRAV = '#f3e7cb';
const TRAV_SHADE = 'rgba(112,84,52,0.45)';
const GLASS = '#39332c';
const IRON = '#2b2c29';
const BLOOMS = ['#d8343a', '#e8588a', '#f08a3a', '#f6e27a'];
const LINEN = ['#ffffff', '#8fc9e8', '#f29aa8', '#f5e27a', '#d9603e', '#a9cf78'];

/** Enduit patiné : coulures, reprises claires, écailles laissant voir la brique. */
export function plaster(p: FacadeBrush, wall: string, seed: number): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, wall);
  const rand = mulberry32(seed);
  for (let k = 0; k < 26; k++) {
    const x = rand() * mw;
    const y = rand() * mh;
    p.rect(x, y, x + 0.5 + rand() * 2.2, y + 0.3 + rand() * 1.3, k % 2 ? 'rgba(255,236,200,0.1)' : 'rgba(96,48,20,0.07)');
  }
  for (let k = 0; k < 12; k++) {
    const x = rand() * mw;
    const l = 0.8 + rand() * 2.6;
    p.rect(x, mh - 1 - l, x + 0.12 + rand() * 0.2, mh - 1, 'rgba(80,44,22,0.13)');
  }
  for (let k = 0; k < 3; k++) {
    const x = 0.2 + rand() * (mw - 1.2);
    const y = 1 + rand() * 2;
    p.rect(x, y, x + 0.75, y + 0.36, 'rgba(158,82,52,0.6)');
    p.rect(x + 0.2, y + 0.3, x + 0.6, y + 0.52, 'rgba(158,82,52,0.6)');
  }
  p.rect(0, 0, mw, 0.95, 'rgba(70,42,24,0.24)');
}

interface WinOpts {
  shutter: string | null;
  closed?: boolean;
  bloom?: string;
  /** Linteau : bandeau droit, fronton ou aucun. */
  head?: 'flat' | 'gable';
}

/** Fenêtre à persiennes : encadrement, vantaux à lames, reflet, jardinière. */
function shutterWindow(p: FacadeBrush, cx: number, y: number, w: number, h: number, o: WinOpts): void {
  p.rect(cx - w / 2 - 0.17, y - 0.12, cx + w / 2 + 0.17, y + h + 0.17, TRAV);
  p.rect(cx - w / 2, y, cx + w / 2, y + h, GLASS);
  p.rect(cx - w / 2, y + h * 0.5, cx + w / 2, y + h, 'rgba(150,176,190,0.4)');
  p.rect(cx - 0.04, y, cx + 0.04, y + h, '#efe4cc');
  p.rect(cx - w / 2, y + h * 0.62, cx + w / 2, y + h * 0.62 + 0.07, '#efe4cc');
  if (o.shutter) {
    const leaf = (x0: number, x1: number): void => {
      p.rect(x0, y - 0.05, x1, y + h + 0.05, o.shutter as string);
      for (let q = 0.12; q < h; q += 0.24) p.rect(x0 + 0.07, y + q, x1 - 0.07, y + q + 0.09, 'rgba(0,0,0,0.25)');
      p.rect(x0, y - 0.05, x0 + 0.05, y + h + 0.05, 'rgba(255,255,255,0.16)');
    };
    if (o.closed) {
      leaf(cx - w / 2, cx - 0.02);
      leaf(cx + 0.02, cx + w / 2);
    } else {
      leaf(cx - w / 2 - w * 0.52, cx - w / 2 - 0.03);
      leaf(cx + w / 2 + 0.03, cx + w / 2 + w * 0.52);
    }
  }
  if (o.head) {
    p.rect(cx - w / 2 - 0.34, y + h + 0.2, cx + w / 2 + 0.34, y + h + 0.42, TRAV);
    p.rect(cx - w / 2 - 0.3, y + h + 0.12, cx + w / 2 + 0.3, y + h + 0.2, TRAV_SHADE);
    if (o.head === 'gable') for (let i = 0; i < 5; i++) p.rect(cx - (w / 2 + 0.34) * (1 - i / 5), y + h + 0.42 + i * 0.09, cx + (w / 2 + 0.34) * (1 - i / 5), y + h + 0.52 + i * 0.09, TRAV);
  }
  p.rect(cx - w / 2 - 0.26, y - 0.24, cx + w / 2 + 0.26, y - 0.08, TRAV);
  if (o.bloom) {
    p.rect(cx - w / 2 - 0.1, y - 0.08, cx + w / 2 + 0.1, y + 0.24, '#4f7d3a');
    for (let q = 0; q < w; q += 0.22) p.rect(cx - w / 2 + q, y + 0.1, cx - w / 2 + q + 0.13, y + 0.36, o.bloom);
  }
}

/** Balcon de fer forgé débordant de géraniums, devant une porte-fenêtre. */
function balcony(p: FacadeBrush, cx: number, y: number, w: number, bloom: string): void {
  p.rect(cx - w / 2, y - 0.25, cx + w / 2, y, TRAV);
  p.rect(cx - w / 2, y - 0.42, cx + w / 2, y - 0.25, TRAV_SHADE);
  for (let q = 0.05; q < w; q += 0.2) p.rect(cx - w / 2 + q, y, cx - w / 2 + q + 0.06, y + 0.95, IRON);
  p.rect(cx - w / 2, y + 0.9, cx + w / 2, y + 1, IRON);
  p.rect(cx - w / 2 + 0.1, y + 0.45, cx + w / 2 - 0.1, y + 0.75, '#4f7d3a');
  for (let q = 0.12; q < w - 0.2; q += 0.27) p.rect(cx - w / 2 + q, y + 0.55, cx - w / 2 + q + 0.16, y + 0.84, bloom);
}

function washing(p: FacadeBrush, x0: number, x1: number, y: number, seed: number): void {
  const rand = mulberry32(seed);
  p.rect(x0, y, x1, y + 0.04, '#e8e2d4');
  for (let x = x0 + 0.15; x < x1 - 0.6; ) {
    const w = 0.42 + rand() * 0.5;
    const h = 0.6 + rand() * 0.75;
    p.rect(x, y - h, x + w, y, LINEN[Math.floor(rand() * LINEN.length)]);
    p.rect(x + w * 0.62, y - h, x + w * 0.74, y, 'rgba(60,50,60,0.12)');
    x += w + 0.14;
  }
}

/** Portone : chambranle de travertin, vantaux de bois cloutés, imposte grillée. */
function portone(p: FacadeBrush, cx: number, w = 1.9, h = 3.3, wood = '#5b3a22'): void {
  p.arch(cx - w / 2 - 0.36, 0, cx + w / 2 + 0.36, h + 0.36, TRAV);
  p.arch(cx - w / 2, 0, cx + w / 2, h, wood);
  p.rect(cx - 0.035, 0, cx + 0.035, h - 0.1, 'rgba(0,0,0,0.5)');
  for (const s of [-1, 1]) for (const [a, b] of [[0.3, 1.05], [1.25, 2.1]]) p.rect(cx + s * w * 0.25 - w * 0.17, a, cx + s * w * 0.25 + w * 0.17, b, 'rgba(255,214,160,0.16)');
}

/** Boutique : deux baies vitrées, étals, bandeau d'enseigne. */
function shop(p: FacadeBrush, x0: number, x1: number, color: string, name: string, seed: number, h = 3.75): void {
  p.rect(x0, 0, x1, h, color);
  p.rect(x0 + 0.12, h - 0.95, x1 - 0.12, h - 0.1, 'rgba(0,0,0,0.26)');
  p.text(name, (x0 + x1) / 2, h - 0.52, 0.66, x1 - x0 - 0.5, '#fff0c4');
  p.rect(x0, h, x1, h + 0.16, TRAV);
  const rand = mulberry32(seed);
  const xd = x1 - 1.45;
  p.rect(x0 + 0.25, 0.6, xd - 0.15, h - 1.1, '#ffd894');
  p.rect(x0 + 0.25, 0.6, xd - 0.15, 1.2, '#7a5236');
  for (let x = x0 + 0.4; x < xd - 0.45; x += 0.4) p.rect(x, 1.2, x + 0.3, 1.45 + rand() * 0.55, ['#d9502e', '#f2c94c', '#4f8a3a', '#f3ead3', '#c8402e'][Math.floor(rand() * 5)]);
  p.rect((x0 + xd) / 2 - 0.04, 0.6, (x0 + xd) / 2 + 0.06, h - 1.1, color);
  p.rect(xd, 0.08, x1 - 0.25, 2.6, '#54483c');
  p.rect(xd + 0.12, 0.9, x1 - 0.37, 2.45, 'rgba(255,220,150,0.65)');
}

interface Casa {
  wall: string;
  shutter: string;
  seed: number;
  shop?: readonly [string, string];
  /** Couleur des fleurs. */
  bloom?: string;
  balcony?: boolean;
  linen?: boolean;
  ivy?: boolean;
  head?: 'flat' | 'gable';
}

/** Immeuble romain : 10 m × 14 m, trois travées, trois étages sous un cornicione à modillons. */
function casa(p: FacadeBrush, o: Casa): void {
  plaster(p, o.wall, o.seed);
  const rand = mulberry32(o.seed * 31);
  if (o.shop) {
    shop(p, 0.3, 6.35, o.shop[0], o.shop[1], o.seed);
    portone(p, 8.25, 1.7, 3.1);
  } else {
    portone(p, 5, 2.1, 3.4);
    for (const cx of [1.8, 8.2]) {
      p.arch(cx - 1.12, 0, cx + 1.12, 3.05, TRAV);
      p.arch(cx - 0.9, 0, cx + 0.9, 2.82, cx < 5 ? '#5f7a52' : '#6b4a30');
      for (let y = 0.25; y < 2.1; y += 0.3) p.rect(cx - 0.9, y, cx + 0.9, y + 0.08, 'rgba(0,0,0,0.25)');
    }
  }
  p.rect(0, 4.1, 10, 4.35, TRAV);
  p.rect(0, 3.98, 10, 4.1, TRAV_SHADE);
  const rows = [[5.05, 2.15], [8.2, 1.95], [11, 1.35]] as const;
  rows.forEach(([y, h], f) => {
    for (const [i, cx] of [1.8, 5, 8.2].entries()) {
      const french = o.balcony === true && f === 0 && i === 1;
      shutterWindow(p, cx, y, 1.12, h, {
        shutter: o.shutter,
        closed: rand() < 0.24 && !french,
        bloom: o.bloom && !french && (i + f) % 2 === 0 ? o.bloom : undefined,
        head: f === 0 ? (o.head ?? 'flat') : undefined,
      });
      if (french) balcony(p, cx, y - 0.05, 3, o.bloom ?? BLOOMS[0]);
    }
  });
  if (o.balcony) balcony(p, 5, 8.1, 2.4, BLOOMS[1]);
  if (o.linen) washing(p, 2.6, 7.4, 7.95, o.seed);
  if (o.ivy) {
    for (let k = 0; k < 130; k++) {
      const y = rand() * 9.5;
      const x = 10 - rand() * (1.9 - y * 0.12) - 0.25;
      p.rect(x, y, x + 0.5, y + 0.42, ['#3f6a2e', '#55833f', '#6d9a4c'][k % 3]);
    }
  }
  // cornicione : ombre, modillons, bandeau
  p.rect(0, 12.85, 10, 13.2, 'rgba(70,36,18,0.4)');
  for (let x = 0.1; x < 10; x += 0.5) p.rect(x, 12.95, x + 0.24, 13.3, TRAV);
  p.rect(0, 13.3, 10, 14, TRAV);
  p.rect(0, 0, 0.06, 13, 'rgba(70,36,18,0.35)');
}

/** Palais de travertin : 12 m × 14,5 m, bossages, fenêtres à frontons, blason muet. */
function palazzo(p: FacadeBrush): void {
  p.rect(0, 0, 12, 14.5, '#e6d6b2');
  for (let y = 0.7; y < 4.4; y += 0.7) p.rect(0, y, 12, y + 0.08, 'rgba(112,84,52,0.38)');
  for (let y = 0.7, r = 0; y < 4.4; y += 0.7, r++) for (let x = (r % 2) * 0.7; x < 12; x += 1.4) p.rect(x, y - 0.62, x + 0.06, y, 'rgba(112,84,52,0.22)');
  for (let i = 0; i < 4; i++) {
    const cx = 1.5 + i * 3;
    if (i === 1) portone(p, cx, 2, 3.6, '#4d3220');
    else {
      p.rect(cx - 0.85, 1.25, cx + 0.85, 3.55, TRAV);
      p.rect(cx - 0.62, 1.45, cx + 0.62, 3.35, GLASS);
      for (let x = -0.45; x < 0.6; x += 0.3) p.rect(cx + x - 0.03, 1.45, cx + x + 0.03, 3.35, '#8a8478');
      for (const y of [1.95, 2.6]) p.rect(cx - 0.62, y, cx + 0.62, y + 0.06, '#8a8478');
    }
    shutterWindow(p, cx, 5.7, 1.25, 2.4, { shutter: null, head: 'gable' });
    shutterWindow(p, cx, 9.8, 1.15, 1.9, { shutter: null, head: 'flat' });
  }
  p.rect(0, 4.5, 12, 4.95, TRAV);
  p.rect(0, 4.38, 12, 4.5, TRAV_SHADE);
  p.rect(0, 8.95, 12, 9.2, TRAV);
  for (const x of [0, 11.55]) for (let y = 4.95; y < 12.6; y += 0.9) p.rect(x, y, x + (Math.round(y) % 2 ? 0.45 : 0.3), y + 0.78, TRAV);
  p.rect(0, 12.75, 12, 13.2, 'rgba(90,60,34,0.45)');
  for (let x = 0.1; x < 12; x += 0.55) p.rect(x, 12.85, x + 0.3, 13.25, TRAV);
  p.rect(0, 13.25, 12, 14.5, TRAV);
  p.rect(0, 13.7, 12, 13.78, TRAV_SHADE);
}

/** Maison médiévale : 8 m × 11 m, brique, arcs murés, loggia. */
function medieval(p: FacadeBrush): void {
  p.rect(0, 0, 8, 11, '#b87350');
  const rand = mulberry32(9);
  for (let y = 0.28; y < 11; y += 0.28) p.rect(0, y, 8, y + 0.045, 'rgba(255,226,180,0.24)');
  for (let k = 0; k < 170; k++) {
    const x = rand() * 7.6;
    const y = Math.floor(rand() * 38) * 0.28;
    p.rect(x, y + 0.045, x + 0.44, y + 0.28, k % 3 ? 'rgba(80,30,12,0.17)' : 'rgba(255,214,160,0.2)');
  }
  portone(p, 2, 1.7, 3, '#6b4226');
  p.arch(4, 0, 7.2, 3.2, TRAV);
  p.arch(4.25, 0, 6.95, 2.95, '#3d2e22');
  p.rect(4.5, 0.6, 6.7, 1.5, '#e7b45c');
  for (const x of [2, 5.6]) shutterWindow(p, x, 4.7, 1.05, 1.8, { shutter: '#6b4a32', bloom: x < 3 ? BLOOMS[0] : undefined });
  for (let i = 0; i < 4; i++) {
    p.arch(0.75 + i * 1.7, 7.7, 2.2 + i * 1.7, 9.7, TRAV);
    p.arch(0.92 + i * 1.7, 7.85, 2.03 + i * 1.7, 9.5, '#4a3626');
  }
  p.rect(0.5, 7.5, 7.5, 7.75, TRAV);
  p.rect(0, 10.4, 8, 11, '#8f4e32');
}

/** Pignon mitoyen : enduit usé, vraies fenêtres, lierre ou vieille réclame peinte. */
function gable(p: FacadeBrush, wall: string, ad: readonly [string, string, string] | null, seed: number): void {
  plaster(p, wall, seed);
  const spots = ad ? [[1.5, 9.3], [8.5, 9.3], [1.5, 2]] : [[2, 2.2], [5, 5.6], [2, 5.6], [8, 5.6], [2, 9], [5, 9], [8, 9]];
  for (const [i, [x, y]] of spots.entries()) shutterWindow(p, x, y, 0.95, 1.55, { shutter: i % 3 === 1 ? '#6b4a32' : '#4a7a4f', closed: i % 4 === 2, bloom: i % 3 === 0 ? BLOOMS[i % 4] : undefined });
  if (ad) {
    p.rect(2.7, 3.6, 7.3, 10.2, TRAV);
    p.rect(2.85, 3.75, 7.15, 10.05, ad[2]);
    p.text(ad[0], 5, 8.5, 1.3, 3.9, '#f8e6b4');
    p.text(ad[1], 5, 6.5, 0.9, 3.9, '#ffffff', 'italic');
    p.arch(4.2, 4.1, 5.8, 5.7, '#f2c94c');
    const rand = mulberry32(seed);
    for (let k = 0; k < 60; k++) {
      const x = 2.8 + rand() * 4;
      const y = 3.7 + rand() * 6.2;
      p.rect(x, y, x + 0.42, y + 0.12, 'rgba(226,170,120,0.5)');
    }
  } else washing(p, 2.9, 7.2, 8.4, seed);
  p.rect(0, 11.5, 10, 12, TRAV);
}

/** Tuiles canal : rangs d'ondes claires et sombres. */
export function tiles(p: FacadeBrush): void {
  p.rect(0, 0, 6, 3, '#f6e6da');
  for (let x = 0; x < 6; x += 0.3) {
    p.rect(x, 0, x + 0.11, 3, 'rgba(90,30,12,0.36)');
    p.rect(x + 0.17, 0, x + 0.24, 3, 'rgba(255,255,255,0.35)');
  }
  for (let y = 0; y < 3; y += 0.42) p.rect(0, y, 6, y + 0.07, 'rgba(90,30,12,0.24)');
  const rand = mulberry32(5);
  for (let k = 0; k < 40; k++) {
    const x = Math.floor(rand() * 20) * 0.3;
    const y = Math.floor(rand() * 7) * 0.42;
    p.rect(x, y, x + 0.3, y + 0.42, k % 2 ? 'rgba(90,30,12,0.2)' : 'rgba(255,220,170,0.3)');
  }
  p.rect(0, 0, 6, 0.16, 'rgba(60,20,8,0.5)');
}

/** Muraglione du Tibre : gros blocs de travertin, lierre et traces d'eau. */
function embankment(p: FacadeBrush): void {
  p.rect(0, 0, 6, 3, '#d3c09a');
  for (let y = 0, r = 0; y < 2.6; y += 0.52, r++) for (let x = -0.6 * (r % 2); x < 6; x += 1.2) p.rect(x + 0.04, y + 0.04, x + 1.16, y + 0.48, r % 2 ? '#e0cfab' : '#d8c6a0');
  p.rect(0, 0, 6, 0.6, 'rgba(70,96,60,0.5)');
  p.rect(0, 2.65, 6, 3, TRAV);
  const rand = mulberry32(3);
  for (let k = 0; k < 34; k++) {
    const x = rand() * 1.6 + (k % 2) * 3.4;
    const y = 2.6 - rand() * (1.6 - (x % 1.7) * 0.5);
    p.rect(x, y, x + 0.3, y + 0.24, k % 3 ? '#55833f' : '#6d9a4c');
  }
}

const VERT = '#3f6b45';
const VERT2 = '#55805a';
const BRUN = '#6b4a32';
const BLEU = '#6f8f9a';

/** Couleur d'enduit de chaque façade : sert aussi aux pignons et aux murs mitoyens. */
export const WALLS: Readonly<Record<string, number>> = {
  ocreTrattoria: 0xdda650,
  terreCuite: 0xc8643f,
  roseGelato: 0xe6a894,
  cremeLinge: 0xf0dcb2,
  pompeiOsteria: 0xb04c33,
  gialloBalcon: 0xeac46c,
  arancioPizza: 0xdd8e57,
  saumonLierre: 0xe0a088,
  siennaCaffe: 0xe2b482,
  cremeForno: 0xf2e2bf,
  roseBalcon: 0xdb8d7c,
  palazzo: 0xe6d6b2,
  medieval: 0xb87350,
};
const hex = (cell: string): string => `#${WALLS[cell].toString(16).padStart(6, '0')}`;
const maison = (cell: string, o: Omit<Casa, 'wall'>): AtlasCell => ({ w: 200, h: 280, mw: 10, mh: 14, paint: (p) => casa(p, { wall: hex(cell), ...o }) });

export const CELLS: Record<string, AtlasCell> = {
  ocreTrattoria: maison('ocreTrattoria', { shutter: VERT, seed: 1, shop: ['#7a2433', 'DA ZIA PINA'], bloom: BLOOMS[0] }),
  terreCuite: maison('terreCuite', { shutter: VERT2, seed: 2, bloom: BLOOMS[3], head: 'gable' }),
  roseGelato: maison('roseGelato', { shutter: VERT, seed: 3, shop: ['#3f9a8a', 'GELATO LUNATICO'] }),
  cremeLinge: maison('cremeLinge', { shutter: BRUN, seed: 4, linen: true, bloom: BLOOMS[1] }),
  pompeiOsteria: maison('pompeiOsteria', { shutter: VERT, seed: 5, shop: ['#2f5a3a', 'OSTERIA DEL GATTO'], bloom: BLOOMS[2] }),
  gialloBalcon: maison('gialloBalcon', { shutter: VERT2, seed: 6, balcony: true, bloom: BLOOMS[0], head: 'gable' }),
  arancioPizza: maison('arancioPizza', { shutter: BRUN, seed: 7, shop: ['#a8321f', 'PIZZA E PACE'], linen: true }),
  saumonLierre: maison('saumonLierre', { shutter: VERT, seed: 8, ivy: true, bloom: BLOOMS[3] }),
  siennaCaffe: maison('siennaCaffe', { shutter: BLEU, seed: 10, shop: ['#4a3426', 'CAFFÈ SOSPESO'], balcony: true, bloom: BLOOMS[1] }),
  cremeForno: maison('cremeForno', { shutter: VERT, seed: 11, shop: ['#b8762c', 'FORNO ROTONDO'], bloom: BLOOMS[0] }),
  roseBalcon: maison('roseBalcon', { shutter: BRUN, seed: 12, balcony: true, bloom: BLOOMS[2] }),
  palazzo: { w: 224, h: 280, mw: 12, mh: 14.5, paint: palazzo },
  medieval: { w: 160, h: 220, mw: 8, mh: 11, paint: medieval },
  pignon: { w: 176, h: 212, mw: 10, mh: 12, paint: (p) => gable(p, '#e2b88c', null, 21) },
  pignonPub: { w: 176, h: 212, mw: 10, mh: 12, paint: (p) => gable(p, '#dba47c', ['SPICCHIO', 'aranciata', '#c8542e'], 22) },
  tuiles: { w: 160, h: 80, mw: 6, mh: 3, paint: tiles },
  quai: { w: 120, h: 60, mw: 6, mh: 3, paint: embankment },
};

export const romeAtlas = (): FacadeAtlas => createFacadeAtlas(CELLS);

export type TownStyle = BlockStyle & { h: readonly [number, number] };

const TILES = [0xc2643a, 0xb5562f, 0xcc7447, 0xae5a3a];
const TINTS = [0xffffff, 0xfff4e6, 0xffeedd, 0xf6ebdc, 0xfff8ee];
const style = (facades: ReadonlyArray<string>, h: readonly [number, number], more: Partial<TownStyle> = {}): TownStyle => ({
  facades, bay: 10, gables: ['pignon', 'pignonPub'], roof: 'mansard', roofCell: 'tuiles', roofColors: TILES, roofHeight: 1.3, tints: TINTS, chimneys: 1, chimneyColor: 0xd9a878, h, ...more,
});

/** Centre historique : tous les enduits, une devanture sur deux. */
export const CENTRO = style(
  ['ocreTrattoria', 'terreCuite', 'roseGelato', 'cremeLinge', 'pompeiOsteria', 'gialloBalcon', 'arancioPizza', 'saumonLierre', 'siennaCaffe', 'cremeForno', 'roseBalcon', 'palazzo'],
  [12.2, 16.4],
);
/** Rue calme : logements, linge et balcons. */
export const RIONE = style(['terreCuite', 'cremeLinge', 'gialloBalcon', 'saumonLierre', 'roseBalcon', 'ocreTrattoria', 'medieval', 'siennaCaffe'], [11.6, 15.4]);
/** Avenues et quais : palais et immeubles hauts. */
export const LUNGO = style(['palazzo', 'gialloBalcon', 'roseBalcon', 'cremeForno', 'terreCuite', 'palazzo', 'siennaCaffe', 'saumonLierre'], [13.4, 17.4], { bay: 11 });
/** Borgo, au pied de la place : travertin et crème. */
export const BORGO = style(['palazzo', 'cremeLinge', 'cremeForno', 'palazzo', 'gialloBalcon', 'siennaCaffe'], [12.4, 15.2], { bay: 11 });
/** Fonds d'îlots : sans boutiques, vus par-dessus les toits. */
export const COLLI = style(['terreCuite', 'cremeLinge', 'gialloBalcon', 'saumonLierre', 'roseBalcon', 'palazzo'], [13, 19.5], { bay: 11 });

// ---------------------------------------------------------------------------
// Horizon
// ---------------------------------------------------------------------------

function dome(g: CanvasRenderingContext2D, x: number, y: number, r: number, body: string, lead: string): void {
  g.fillStyle = body;
  g.fillRect(x - r * 1.5, y - r * 0.75, r * 3, 200);
  g.fillRect(x - r, y - r * 1.45, r * 2, r * 0.9);
  g.fillRect(x - r * 0.16, y - r * 2.95, r * 0.32, r * 0.6);
  g.fillStyle = lead;
  g.beginPath();
  g.ellipse(x, y - r * 1.4, r * 0.96, r * 1.2, 0, Math.PI, 0);
  g.fill();
  g.beginPath();
  g.moveTo(x - r * 0.2, y - r * 2.9);
  g.lineTo(x, y - r * 3.25);
  g.lineTo(x + r * 0.2, y - r * 2.9);
  g.fill();
}

function campanile(g: CanvasRenderingContext2D, x: number, y: number, H: number, body: string, dark: string): void {
  g.fillStyle = body;
  g.fillRect(x - 5, y - H, 10, H + 100);
  g.beginPath();
  g.moveTo(x - 6, y - H);
  g.lineTo(x, y - H - 9);
  g.lineTo(x + 6, y - H);
  g.fill();
  g.fillStyle = dark;
  for (let q = 5; q < H - 6; q += 10) for (const d of [-3, 1]) g.fillRect(x + d, y - H + q, 2, 5);
}

/** Pin parasol vu de loin. */
export function pine(g: CanvasRenderingContext2D, x: number, y: number, s: number, leaf: string): void {
  g.fillStyle = '#7d6a52';
  g.fillRect(x - 0.7, y - s * 1.5, 1.4, s * 1.6);
  g.fillStyle = leaf;
  g.beginPath();
  g.ellipse(x, y - s * 1.45, s, s * 0.42, 0, 0, Math.PI * 2);
  g.fill();
}

/** Crête de colline fermée sur elle-même d'un bord à l'autre de la bande. */
export function ridge(g: CanvasRenderingContext2D, w: number, h: number, base: number, amp: number, k: number, color: string): (x: number) => number {
  const f = (x: number): number => {
    const a = (x / w) * Math.PI * 2;
    return h - base - amp * (0.5 * Math.sin(a * k) + 0.3 * Math.sin(a * (k + 3) + 1.3) + 0.2 * Math.sin(a * (2 * k + 5) + 0.6));
  };
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) g.lineTo(x, f(x));
  g.lineTo(w, h);
  g.fill();
  return f;
}

export function roofs(g: CanvasRenderingContext2D, w: number, h: number, rand: () => number, base: number, amp: number, walls: ReadonlyArray<string>, tile: ReadonlyArray<string>, win: string): void {
  let x = 0;
  while (x < w) {
    const bw = Math.min(w - x, 20 + rand() * 34);
    const y = h - base - (rand() - 0.5) * amp;
    g.fillStyle = tile[Math.floor(rand() * tile.length)];
    g.beginPath();
    g.moveTo(x - 1, y + 1);
    g.lineTo(x + 5, y - 5);
    g.lineTo(x + bw - 5, y - 5);
    g.lineTo(x + bw + 1, y + 1);
    g.fill();
    g.fillStyle = walls[Math.floor(rand() * walls.length)];
    g.fillRect(x, y, bw + 1, h);
    g.fillStyle = win;
    for (let yy = y + 5; yy < h; yy += 8) for (let xx = x + 4; xx < x + bw - 4; xx += 7) g.fillRect(xx, yy, 2.8, 4.4);
    x += bw;
  }
}

/** Trois plans sur deux couronnes : monts bleutés et pins des collines, puis toits, coupoles et campaniles. */
export const ROME_SKYLINE: ReadonlyArray<SkylineLayer> = [
  {
    radius: 700,
    y0: -12,
    y1: 104,
    repeat: 2,
    paint: (g, w, h, rand) => {
      ridge(g, w, h, 74, 26, 2, '#a9bfcf');
      const f = ridge(g, w, h, 50, 22, 3, '#8fa98a');
      for (let x = 14; x < w - 14; x += 16 + rand() * 38) pine(g, x, f(x) + 2, 7 + rand() * 6, rand() < 0.5 ? '#6f9068' : '#7a9a70');
      for (const [x, r] of [[330, 13], [1010, 16], [1640, 12]] as const) dome(g, x, f(x) + 6, r, '#cdbd9e', '#a2b1b6');
      roofs(g, w, h, rand, 26, 12, ['#dcc199', '#d3ab84', '#cf9d80', '#e2d0ac'], ['#bf8264', '#b87a5c'], '#b39a80');
    },
  },
  {
    radius: 560,
    y0: -12,
    y1: 56,
    repeat: 3,
    paint: (g, w, h, rand) => {
      for (const [x, r] of [[250, 17], [820, 22], [1420, 16], [1850, 19]] as const) dome(g, x, h - 58, r, '#e3d2ae', '#93a6b0');
      for (const [x, H] of [[96, 48], [560, 56], [1100, 46], [1236, 58], [1640, 50]] as const) campanile(g, x, h - 54, H, '#b9785a', '#6a4532');
      for (let k = 0; k < 26; k++) pine(g, 20 + rand() * (w - 40), h - 56, 11 + rand() * 6, k % 2 ? '#4f7a42' : '#5f8a4a');
      roofs(g, w, h, rand, 56, 20, ['#dda650', '#cf7a52', '#e6b49c', '#f0dcb2', '#b9593c', '#eac46c', '#dd9a66'], ['#b5562f', '#a64a2a', '#c2643a'], '#5b4a38');
    },
  },
];
