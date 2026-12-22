/**
 * Paris — « la ville de fond » : cellules de façades peintes (haussmannien allégé, palais, maisons de Montmartre,
 * pignons à fenêtres, à lierre ou à vieille publicité), styles d'îlots et silhouettes de l'horizon.
 * Les publicités peintes sont inventées. Outils : src/track/props/common/ (facadeAtlas, cityBlocks, skyline).
 */
import { mulberry32 } from '../../TrackBuilder';
import type { BlockStyle } from '../common/cityBlocks';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const STONE = '#eee3cb';
const TRIM = '#f8f0df';
const IRON = '#23262c';

/** Façade haussmannienne allégée : 12 m × 18 m, 4 travées, commerces, deux balcons filants. */
function haussmann(p: FacadeBrush, shops: ReadonlyArray<string>, wall: string): void {
  p.rect(0, 0, 12, 18, wall);
  for (let y = 0.6; y < 6.2; y += 0.6) p.rect(0, y, 12, y + 0.08, 'rgba(120,98,62,0.4)');
  for (let i = 0; i < 4; i++) {
    const cx = 1.5 + i * 3;
    const shop = shops[i % shops.length];
    if (shop === 'porte') {
      p.arch(cx - 1.15, 0, cx + 1.15, 3.7, '#d6c6a4');
      p.arch(cx - 0.9, 0, cx + 0.9, 3.4, '#4a3324');
      p.rect(cx - 0.04, 0, cx + 0.04, 2.6, '#2b1c12');
    } else {
      p.rect(cx - 1.35, 0, cx + 1.35, 3.75, shop);
      p.rect(cx - 1.1, 0.55, cx + 1.1, 2.75, '#33424e');
      p.rect(cx - 1.1, 1.8, cx + 1.1, 2.75, 'rgba(255,226,160,0.35)');
      p.rect(cx - 0.8, 3.1, cx + 0.8, 3.45, 'rgba(246,226,170,0.9)');
    }
    p.window(cx, 4.3, 1.2, 1.3, TRIM);
    for (const [y, h] of [[6.5, 2.3], [9.5, 2.0], [12.2, 1.9], [15, 1.7]] as const) p.window(cx, y, 1.25, h, TRIM);
  }
  for (const y of [9.1, 11.85]) p.rect(0, y, 12, y + 0.22, TRIM);
  // balcons filants : dalle, garde-corps ajouré, ombre
  for (const y of [6.2, 14.7]) {
    p.rect(0, y - 0.55, 12, y - 0.2, 'rgba(80,64,40,0.35)');
    p.rect(0, y - 0.2, 12, y + 0.05, TRIM);
    p.rect(0, y + 0.88, 12, y + 0.98, IRON);
    for (let x = 0.1; x < 12; x += 0.27) p.rect(x, y + 0.05, x + 0.09, y + 0.9, IRON);
  }
  p.rect(0, 17.15, 12, 18, TRIM);
  for (let x = 0.15; x < 12; x += 0.5) p.rect(x, 17.2, x + 0.25, 17.5, '#cdbd98');
}

/** Façade de palais classique : 12 m × 14 m, arcades, étage noble à pilastres, balustrade. */
function palais(p: FacadeBrush): void {
  p.rect(0, 0, 12, 14, '#ece2cc');
  for (let y = 0.7; y < 6; y += 0.7) p.rect(0, y, 12, y + 0.07, 'rgba(120,98,62,0.35)');
  for (let i = 0; i < 3; i++) {
    const cx = 2 + i * 4;
    p.arch(cx - 1.3, 0, cx + 1.3, 5.2, TRIM);
    p.arch(cx - 1, 0, cx + 1, 4.9, '#3a4650');
    p.rect(cx - 0.05, 0, cx + 0.05, 4.8, '#cbbf9f');
    p.window(cx, 7, 1.7, 3.3, TRIM);
    p.rect(cx - 1.2, 10.6, cx + 1.2, 10.9, TRIM);
    for (const s of [-1, 1]) {
      p.rect(cx + s * 2 - 0.32, 6.4, cx + s * 2 + 0.32, 11.6, '#f7f0e0');
      p.rect(cx + s * 2 + 0.25, 6.4, cx + s * 2 + 0.38, 11.6, 'rgba(110,90,60,0.35)');
    }
  }
  p.rect(0, 5.9, 12, 6.4, TRIM);
  p.rect(0, 5.75, 12, 5.9, 'rgba(110,90,60,0.4)');
  p.rect(0, 11.6, 12, 12.6, TRIM);
  p.rect(0, 11.45, 12, 11.6, 'rgba(110,90,60,0.4)');
  p.rect(0, 12.6, 12, 14, '#d9cdb1');
  for (let x = 0.2; x < 12; x += 0.55) p.rect(x, 12.7, x + 0.28, 13.6, TRIM);
  p.rect(0, 13.6, 12, 14, TRIM);
}

/** Colonnade de place royale : 12 m × 18 m (hôtels de la Concorde, frontons de quai). */
function colonnade(p: FacadeBrush): void {
  p.rect(0, 0, 12, 18, '#e9dfc8');
  for (let y = 0.7; y < 6; y += 0.7) p.rect(0, y, 12, y + 0.07, 'rgba(120,98,62,0.35)');
  p.rect(0, 6.6, 12, 14.4, '#8f8672'); // fond de galerie, à l'ombre
  for (let i = 0; i < 4; i++) {
    const cx = 1.5 + i * 3;
    p.arch(cx - 1, 0, cx + 1, 5, '#4b545c');
    p.window(cx, 7.4, 1.3, 2.6, '#c9bfa6');
    p.window(cx, 11.2, 1.3, 1.6, '#c9bfa6');
    p.rect(i * 3 - 0.45, 6.6, i * 3 + 0.45, 14.4, '#f8f1e2');
    p.rect(i * 3 + 0.25, 6.6, i * 3 + 0.45, 14.4, '#cfc3a8');
    p.rect(i * 3 - 0.6, 13.8, i * 3 + 0.6, 14.4, TRIM);
  }
  p.rect(11.55, 6.6, 12, 14.4, '#f8f1e2');
  p.rect(0, 6, 12, 6.6, TRIM);
  p.rect(0, 14.4, 12, 15.8, TRIM);
  p.rect(0, 14.3, 12, 14.42, 'rgba(110,90,60,0.5)');
  p.rect(0, 15.8, 12, 18, '#d9cdb1');
  for (let x = 0.2; x < 12; x += 0.55) p.rect(x, 16, x + 0.28, 17.5, TRIM);
  p.rect(0, 17.5, 12, 18, TRIM);
}

/** Maison de Montmartre : 8 m × 9,5 m, crépi clair (teinté par maison), volets, commerce ou porte. */
function village(p: FacadeBrush, shutter: string, kind: 'cafe' | 'porte' | 'atelier'): void {
  p.rect(0, 0, 8, 9.5, '#fbf4e4');
  const rand = mulberry32(9);
  for (let k = 0; k < 40; k++) {
    const x = rand() * 7.6;
    const y = rand() * 9.3;
    p.rect(x, y, x + 0.5, y + 0.12, 'rgba(140,112,76,0.12)');
  }
  p.rect(0, 0, 8, 0.7, '#cdbfa4');
  if (kind === 'cafe') {
    p.rect(0.3, 0, 7.7, 3.2, shutter);
    p.rect(0.7, 0.8, 4.6, 2.5, '#ffdf9e');
    p.rect(0.7, 0.8, 4.6, 1.3, '#43545c');
    p.rect(5.3, 0, 6.9, 2.5, '#4d5f66');
    p.rect(1.2, 2.7, 6.8, 3.05, '#f6e6b8');
  } else if (kind === 'porte') {
    p.arch(3, 0, 5, 2.9, '#8d7a5c');
    p.arch(3.2, 0, 4.8, 2.7, shutter);
    p.window(1.4, 1.1, 1.1, 1.5);
    p.window(6.6, 1.1, 1.1, 1.5);
  } else {
    p.rect(0.8, 0, 2.4, 2.6, shutter);
    p.window(5.2, 0.9, 3, 1.8);
  }
  if (kind === 'atelier') {
    // verrière d'atelier d'artiste sur deux niveaux
    p.rect(1.1, 4, 6.9, 8.6, TRIM);
    p.rect(1.4, 4.3, 6.6, 8.3, '#5d7683');
    p.rect(1.4, 6.3, 6.6, 8.3, 'rgba(210,228,236,0.4)');
    for (let x = 1.4; x <= 6.7; x += 1.3) p.rect(x - 0.06, 4.3, x + 0.06, 8.3, '#33424b');
    for (const y of [5.3, 6.3, 7.3]) p.rect(1.4, y - 0.05, 6.6, y + 0.05, '#33424b');
  } else {
    for (const y of [3.9, 6.6])
      for (const cx of [2, 6]) {
        p.window(cx, y, 1.15, 1.75);
        for (const s of [-1, 1]) {
          p.rect(cx + s * 1.05 - 0.38, y - 0.05, cx + s * 1.05 + 0.38, y + 1.85, shutter);
          for (let q = 0.15; q < 1.8; q += 0.3) p.rect(cx + s * 1.05 - 0.3, y + q, cx + s * 1.05 + 0.3, y + q + 0.07, 'rgba(0,0,0,0.25)');
        }
        // jardinières de géraniums
        p.rect(cx - 0.65, y - 0.35, cx + 0.65, y - 0.1, '#5f7f3c');
        for (let q = -0.55; q < 0.6; q += 0.25) p.rect(cx + q, y - 0.22, cx + q + 0.13, y - 0.05, '#d8453f');
      }
  }
  p.rect(0, 9.15, 8, 9.5, '#d8c9a8');
}

/** Fond de pignon : crépi patiné, conduits de cheminée. */
function gableBase(p: FacadeBrush): void {
  const rand = mulberry32(3);
  p.rect(0, 0, p.mw, p.mh, '#e9dcc2');
  for (let k = 0; k < 60; k++) {
    const x = rand();
    const y = rand();
    p.rect(x * p.mw, y * p.mh, x * p.mw + 0.7, y * p.mh + 0.2, k % 2 ? 'rgba(120,96,62,0.13)' : 'rgba(255,250,236,0.4)');
  }
  p.rect(p.mw * 0.9, 0, p.mw * 0.94, p.mh, 'rgba(110,86,56,0.3)');
}

function gableAd(p: FacadeBrush, lines: ReadonlyArray<string>, bg: string, fg: string, accent: string): void {
  gableBase(p);
  const rand = mulberry32(11);
  const { mw, mh } = p;
  p.rect(mw * 0.08, mh * 0.3, mw * 0.86, mh * 0.92, accent);
  p.rect(mw * 0.11, mh * 0.325, mw * 0.83, mh * 0.895, bg);
  p.text(lines[0], mw * 0.47, mh * 0.78, mh * 0.13, mw * 0.64, fg);
  p.text(lines[1], mw * 0.47, mh * 0.6, mh * 0.17, mw * 0.64, accent);
  p.text(lines[2], mw * 0.47, mh * 0.42, mh * 0.08, mw * 0.62, fg, 'italic');
  // patine : la peinture s'efface
  for (let k = 0; k < 70; k++) {
    const x = rand();
    const y = rand();
    p.rect(mw * (0.08 + x * 0.76), mh * (0.3 + y * 0.6), mw * (0.1 + x * 0.76), mh * (0.315 + y * 0.6), 'rgba(233,220,194,0.55)');
  }
}

function roof(p: FacadeBrush, base: string, seam: string, dormers: boolean): void {
  p.rect(0, 0, p.mw, p.mh, base);
  for (let x = 0; x < p.mw; x += 0.75) p.rect(x, 0, x + 0.07, p.mh, seam);
  p.rect(0, 0, p.mw, 0.25, 'rgba(0,0,0,0.28)');
  if (!dormers) return;
  for (let i = 0; i < 4; i++) {
    const cx = 1.5 + i * 3;
    p.rect(cx - 0.95, 0.3, cx + 0.95, 2.6, '#f6eedd');
    p.rect(cx - 0.55, 0.5, cx + 0.55, 2.1, '#3b4853');
    p.rect(cx - 0.04, 0.5, cx + 0.04, 2.1, '#f6eedd');
    p.rect(cx - 1.1, 2.5, cx + 1.1, 2.8, '#8d9aa6');
  }
}

const CELLS: Record<string, AtlasCell> = {
  haussA: { w: 256, h: 384, mw: 12, mh: 18, paint: (p) => haussmann(p, ['#5f2226', 'porte', '#23405e', '#355036'], STONE) },
  haussB: { w: 256, h: 384, mw: 12, mh: 18, paint: (p) => haussmann(p, ['#2d4a3c', '#7a4a20', 'porte', '#3b2f52'], '#f1e8d6') },
  haussC: { w: 256, h: 384, mw: 12, mh: 18, paint: (p) => haussmann(p, ['porte', '#8a2f2f', '#274a52', '#5b3f2a'], '#e6d8bb') },
  colonnade: { w: 256, h: 384, mw: 12, mh: 18, paint: colonnade },
  adChoco: { w: 224, h: 224, mw: 10, mh: 10, paint: (p) => gableAd(p, ['CHOCOLAT', 'MARIANNE', 'le bon goût de la majorité'], '#f0dba6', '#6b2f1c', '#a8392d') },
  adSavon: { w: 224, h: 224, mw: 10, mh: 10, paint: (p) => gableAd(p, ['SAVON', 'DU SÉNAT', 'lave plus blanc en 2e lecture'], '#cfe0df', '#24425c', '#1f5a78') },
  villageA: { w: 192, h: 224, mw: 8, mh: 9.5, paint: (p) => village(p, '#3f6f5a', 'cafe') },
  villageB: { w: 192, h: 224, mw: 8, mh: 9.5, paint: (p) => village(p, '#4a6d8c', 'porte') },
  villageC: { w: 192, h: 224, mw: 8, mh: 9.5, paint: (p) => village(p, '#8c4038', 'atelier') },
  palais: { w: 256, h: 192, mw: 12, mh: 14, paint: palais },
  gableWin: {
    w: 192, h: 192, mw: 10, mh: 10,
    paint: (p) => {
      gableBase(p);
      for (const y of [1.5, 4.4, 7.2]) for (const x of [2.6, 6]) if (!(x === 6 && y === 1.5)) p.window(x, y, 1, 1.4, '#d9c9a6');
    },
  },
  gableIvy: {
    w: 192, h: 192, mw: 10, mh: 10,
    paint: (p) => {
      gableBase(p);
      p.window(7.2, 6.6, 1, 1.4, '#d9c9a6');
      const rand = mulberry32(5);
      const tones = ['#3f6b33', '#4f8240', '#5d9449', '#35592c'];
      for (let k = 0; k < 700; k++) {
        const u = rand();
        const v = rand();
        const top = 8.6 - Math.abs(u - 0.35) * 7.5 + Math.sin(u * 19) * 0.9;
        if (v * 10 > top) continue;
        p.rect(u * 9.6, v * 10, u * 9.6 + 0.55, v * 10 + 0.45, tones[k % 4]);
      }
    },
  },
  roofZinc: { w: 256, h: 96, mw: 12, mh: 3.4, paint: (p) => roof(p, '#eef2f5', 'rgba(60,76,92,0.35)', true) },
  roofPlain: { w: 256, h: 96, mw: 12, mh: 3.4, paint: (p) => roof(p, '#f3f5f6', 'rgba(60,76,92,0.3)', false) },
};

export function parisAtlas(): FacadeAtlas {
  return createFacadeAtlas(CELLS);
}

const ZINCS = [0x8c9cab, 0x8293a3, 0x97a5b1];

export const HAUSSMANN_STYLE: BlockStyle = {
  facades: ['haussA', 'haussB', 'haussC'],
  bay: 12,
  roof: 'mansard',
  roofCell: 'roofZinc',
  roofColors: ZINCS,
  roofHeight: 3.4,
  tints: [0xffffff, 0xfaf3e4, 0xf3ead6, 0xffffff, 0xf6efe6],
  chimneys: 2,
};

export const PALAIS_STYLE: BlockStyle = {
  ...HAUSSMANN_STYLE,
  facades: ['palais'],
  tints: [0xffffff],
  roofColors: [0x6d7884],
  roofCell: 'roofZinc',
  roofHeight: 4,
};

export const COLONNADE_STYLE: BlockStyle = { ...PALAIS_STYLE, facades: ['colonnade'], roofHeight: 1.6, roofCell: 'roofPlain', chimneys: 0 };

export const VILLAGE_STYLE: BlockStyle = {
  facades: ['villageA', 'villageB', 'villageB', 'villageC'],
  gables: ['gableWin', 'gableIvy', 'gableWin', 'adChoco', 'gableIvy', 'adSavon'],
  bay: 8,
  roof: 'gable',
  roofCell: 'roofPlain',
  roofColors: [0x8c9cab, 0xb9694a, 0x8293a3, 0xc27a55],
  roofHeight: 2.6,
  tints: [0xf6e4bf, 0xf1cfb4, 0xffffff, 0xe4ead6, 0xf4dfae, 0xecd9dd, 0xd9e4ea],
  chimneys: 1,
};

/** Îlots de Montmartre vus de loin : mêmes crépis, îlots plus petits. */
export const FAUBOURG_STYLE: BlockStyle = { ...VILLAGE_STYLE, roof: 'mansard', chimneys: 1, roofHeight: 2.6 };

// ---------------------------------------------------------------------------
// Horizon
// ---------------------------------------------------------------------------

/** Rangée de toits en zinc : immeubles, brisis, cheminées à mitrons. Se raccorde aux deux bords. */
function roofRow(g: CanvasRenderingContext2D, w: number, h: number, rand: () => number, base: number, amp: number, wall: string, win: string, zinc: string, pot: string): void {
  let x = 0;
  while (x < w) {
    const bw = Math.min(w - x, 34 + rand() * 46);
    const bh = base + (rand() - 0.5) * amp;
    const y = h - bh;
    g.fillStyle = wall;
    g.fillRect(x, y, bw + 1, bh);
    g.fillStyle = win;
    for (let yy = y + 5; yy < h; yy += 9) for (let xx = x + 4; xx < x + bw - 4; xx += 8) g.fillRect(xx, yy, 3, 5);
    g.fillStyle = zinc;
    g.beginPath();
    g.moveTo(x, y + 1);
    g.lineTo(x + 5, y - 10);
    g.lineTo(x + bw - 5, y - 10);
    g.lineTo(x + bw + 1, y + 1);
    g.fill();
    g.fillStyle = pot;
    for (let k = 0; k < 2; k++) g.fillRect(x + 6 + rand() * Math.max(1, bw - 20), y - 17, 8, 9);
    x += bw;
  }
}

function dome(g: CanvasRenderingContext2D, x: number, y: number, r: number, body: string, top: string): void {
  g.fillStyle = body;
  g.fillRect(x - r * 1.5, y + r * 0.7, r * 3, 60);
  g.fillRect(x - r, y - 2, r * 2, r);
  g.fillStyle = top;
  g.beginPath();
  g.ellipse(x, y, r, r * 1.15, 0, Math.PI, 0);
  g.fill();
  g.fillRect(x - r * 0.18, y - r * 1.6, r * 0.36, r * 0.6);
  g.fillRect(x - 1, y - r * 2.1, 2, r * 0.6);
}

/** Deux couronnes : grande ville bleutée au loin (tours, dômes), toits plus proches. */
export const PARIS_SKYLINE: ReadonlyArray<SkylineLayer> = [
  {
    radius: 700,
    y0: -12,
    y1: 88,
    repeat: 2,
    paint: (g, w, h, rand) => {
      const far = '#b9c5d3';
      // quartier d'affaires, tour isolée, dômes et clochers
      for (const [x, tw, th] of [[150, 26, 92], [184, 22, 76], [214, 34, 104], [256, 20, 84], [284, 28, 66], [1240, 26, 112]] as const) {
        g.fillStyle = far;
        g.fillRect(x, h - th, tw, th);
        g.fillStyle = '#aab8c8';
        for (let y = h - th + 4; y < h; y += 7) g.fillRect(x + 2, y, tw - 4, 2);
      }
      dome(g, 620, h - 62, 17, far, '#cdbf94'); // coupole dorée
      dome(g, 1560, h - 66, 19, far, '#a9b7c6');
      dome(g, 1010, h - 50, 12, far, '#a9b7c6');
      g.fillStyle = far;
      for (const [x, t] of [[820, 82], [846, 82], [1790, 90], [430, 78]] as const) {
        g.fillRect(x, h - t + 18, 11, t);
        g.beginPath();
        g.moveTo(x - 1, h - t + 18);
        g.lineTo(x + 5.5, h - t - 6);
        g.lineTo(x + 12, h - t + 18);
        g.fill();
      }
      roofRow(g, w, h, rand, 40, 12, '#c3cdd8', '#b3bfcc', '#aebbc9', '#c6b4ac');
    },
  },
  {
    radius: 560,
    y0: -12,
    y1: 52,
    repeat: 3,
    paint: (g, w, h, rand) => {
      dome(g, 700, h - 74, 20, '#cfcfc6', '#93a5b4');
      roofRow(g, w, h, rand, 58, 22, '#d6d2c5', '#a9b1b7', '#98a8b6', '#c08f79');
    },
  },
];
