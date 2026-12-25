/**
 * Berlin — « la ville peinte » : façades par quartier (Altbauten colorés à oriel et leurs commerces, Unter den Linden,
 * barres de l'Est aux loggias vives, verre et béton blanc du quartier du gouvernement, entrepôts de brique de la Spree),
 * murs coupe-feu à fresques et à réclames, toits, enseignes, styles de rangées et silhouettes de l'horizon.
 * Enseignes, réclames et fresques : toutes inventées. Outils : src/track/props/common/.
 */
import { mulberry32 } from '../../TrackBuilder';
import type { BlockStyle } from '../common/cityBlocks';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const STONE = '#fbf5e6';
const SHADE = 'rgba(70,56,40,0.36)';
const GLASS = '#34434f';
const SKY = 'rgba(170,200,220,0.36)';
const WARM = '#ffd894';
const IRON = '#23292e';
const INK = '#1a1a20';

/** Nuit du 9 novembre 1989 : fenêtres allumées, peintes à demi transparentes (la part manquante d'alpha est lue comme de la lumière, cf. `glowOwn`). */
let nightPaint = false;
let nightDraw = mulberry32(1989);
const LAMPLIGHT = ['255,214,140', '255,196,112', '255,232,186', '246,178,98'];
/** Vitre éclairée de l'intérieur. */
function lamplight(p: FacadeBrush, xa: number, ya: number, xb: number, yb: number, tone = LAMPLIGHT[Math.floor(nightDraw() * 4) % 4]): void {
  p.g.clearRect(p.X(xa), p.Y(yb), p.X(xb) - p.X(xa), p.Y(ya) - p.Y(yb));
  p.rect(xa, ya, xb, yb, `rgba(${tone},0.4)`);
}
const litTonight = (share: number): boolean => nightPaint && nightDraw() < share;

const cell = (mw: number, mh: number, k: number, paint: (p: FacadeBrush) => void): AtlasCell => ({ w: Math.round(mw * k), h: Math.round(mh * k), mw, mh, paint });

// ---------------------------------------------------------------------------
// Motifs
// ---------------------------------------------------------------------------

function plaster(p: FacadeBrush, base: string, seed: number): void {
  p.rect(0, 0, p.mw, p.mh, base);
  const rand = mulberry32(seed);
  for (let k = 0; k < 26; k++) {
    const x = rand() * p.mw;
    const y = rand() * p.mh;
    p.rect(x, y, x + 0.6 + rand() * 2.2, y + 0.3 + rand() * 1.2, k % 2 ? 'rgba(255,252,236,0.14)' : 'rgba(70,50,30,0.05)');
  }
}

function bricks(p: FacadeBrush, base: string, seed: number): void {
  p.rect(0, 0, p.mw, p.mh, base);
  const rand = mulberry32(seed);
  for (let y = 0.32; y < p.mh; y += 0.32) p.rect(0, y, p.mw, y + 0.05, 'rgba(255,230,196,0.2)');
  for (let k = 0, n = p.mw * p.mh * 1.1; k < n; k++) {
    const x = rand() * (p.mw - 0.4);
    const y = Math.floor((rand() * p.mh) / 0.32) * 0.32;
    p.rect(x, y + 0.05, x + 0.5, y + 0.32, k % 3 ? 'rgba(60,18,6,0.15)' : 'rgba(255,200,140,0.17)');
  }
}

/** Fenêtre à croisée : encadrement clair, reflet du ciel, appui saillant. */
function win(p: FacadeBrush, cx: number, y: number, w: number, h: number, frame = STONE, lit = false): void {
  p.rect(cx - w / 2 - 0.15, y - 0.14, cx + w / 2 + 0.15, y + h + 0.16, frame);
  p.rect(cx - w / 2, y, cx + w / 2, y + h, lit ? '#e8c27c' : GLASS);
  p.rect(cx - w / 2, y + h * 0.42, cx + w / 2, y + h, lit ? 'rgba(255,240,200,0.4)' : SKY);
  if (litTonight(0.52)) lamplight(p, cx - w / 2, y, cx + w / 2, y + h);
  p.rect(cx - 0.05, y, cx + 0.05, y + h, frame);
  p.rect(cx - w / 2, y + h * 0.66, cx + w / 2, y + h * 0.66 + 0.09, frame);
  p.rect(cx - w / 2 - 0.24, y - 0.24, cx + w / 2 + 0.24, y - 0.12, frame);
}

function blooms(p: FacadeBrush, x0: number, x1: number, y: number, tone: string): void {
  p.rect(x0, y, x1, y + 0.24, '#4d7a38');
  for (let x = x0 + 0.04; x < x1 - 0.1; x += 0.25) p.rect(x, y + 0.12, x + 0.17, y + 0.36, tone);
}

function balcony(p: FacadeBrush, x0: number, x1: number, y: number, tone: string): void {
  p.rect(x0, y - 0.24, x1, y, STONE);
  p.rect(x0, y - 0.4, x1, y - 0.24, SHADE);
  for (let x = x0 + 0.05; x < x1; x += 0.24) p.rect(x, y, x + 0.08, y + 0.85, IRON);
  p.rect(x0, y + 0.8, x1, y + 0.92, IRON);
  blooms(p, x0 + 0.15, x1 - 0.15, y + 0.72, tone);
}

function door(p: FacadeBrush, cx: number, color: string, w = 1.4, h = 3.1): void {
  p.arch(cx - w / 2 - 0.24, 0, cx + w / 2 + 0.24, h + 0.26, STONE);
  p.arch(cx - w / 2, 0, cx + w / 2, h, color);
  p.rect(cx - w / 2, h - 0.95, cx + w / 2, h - 0.84, STONE);
  for (const s of [-1, 1]) p.rect(cx + s * w * 0.25 - w * 0.16, 0.35, cx + s * w * 0.25 + w * 0.16, h - 1.15, 'rgba(255,255,255,0.16)');
}

/** Devanture : bandeau à enseigne, vitrine chaude garnie, porte vitrée. */
function shop(p: FacadeBrush, x0: number, x1: number, h: number, color: string, name: string, goods: ReadonlyArray<string>, seed: number): void {
  p.rect(x0, 0, x1, h, color);
  p.rect(x0, h - 0.04, x1, h + 0.18, STONE);
  p.rect(x0 + 0.12, h - 1, x1 - 0.12, h - 0.12, 'rgba(0,0,0,0.26)');
  p.text(name, (x0 + x1) / 2, h - 0.56, 0.74, x1 - x0 - 0.5, '#fff3cf', 'bold', 'Georgia, serif');
  const xd = x1 - 1.5;
  p.rect(x0 + 0.25, 0.6, xd - 0.18, h - 1.14, WARM);
  if (nightPaint) lamplight(p, x0 + 0.25, 0.6, xd - 0.18, h - 1.14, LAMPLIGHT[0]);
  p.rect(x0 + 0.25, 0.6, xd - 0.18, 1.15, '#7d5634');
  const rand = mulberry32(seed);
  for (let x = x0 + 0.38; x < xd - 0.46; x += 0.42) p.rect(x, 1.15, x + 0.33, 1.42 + rand() * 0.62, goods[Math.floor(rand() * goods.length)]);
  for (const f of [1 / 3, 2 / 3]) p.rect(x0 + 0.25 + (xd - x0 - 0.43) * f - 0.04, 0.6, x0 + 0.25 + (xd - x0 - 0.43) * f + 0.04, h - 1.14, color);
  p.rect(xd, 0.08, x1 - 0.25, h - 1.14, '#4c5a5e');
  p.rect(xd + 0.13, 0.8, x1 - 0.38, h - 1.28, 'rgba(255,220,150,0.62)');
}

// ---------------------------------------------------------------------------
// Altbau : 9 × 18,5 m, cinq niveaux, oriel au milieu (relief ajouté par ville.ts : x 2,45 à 6,55, y 4,7 à 14,7)
// ---------------------------------------------------------------------------

export const ALT = { w: 9, h: 18.5, erker: [2.45, 4.7, 6.55, 14.7] } as const;

interface Alt {
  wall: string;
  trim?: string;
  brick?: boolean;
  seed: number;
  shop?: readonly [string, string, ReadonlyArray<string>];
  /** Porche ouvert sur une cour plantée. */
  hof?: boolean;
  door?: string;
  bloom: string;
}

function altbau(p: FacadeBrush, o: Alt): void {
  const { mw } = p;
  const trim = o.trim ?? STONE;
  if (o.brick) bricks(p, o.wall, o.seed);
  else plaster(p, o.wall, o.seed);
  if (o.shop) {
    shop(p, 0.2, 6.9, 3.95, o.shop[0], o.shop[1], o.shop[2], o.seed);
    door(p, 7.95, o.door ?? '#5a3a26', 1.15);
  } else {
    p.rect(0, 0, mw, 4, 'rgba(255,248,228,0.42)');
    for (let y = 0.7; y < 4; y += 0.66) p.rect(0, y, mw, y + 0.08, SHADE);
    if (o.hof) {
      // porche cocher : cour pavée, arbre, façade du fond au soleil
      p.arch(2.7, 0, 6.3, 3.85, trim);
      p.arch(3, 0, 6, 3.6, '#4a4038');
      p.arch(3.35, 0, 5.65, 3.25, '#f2dba0');
      p.rect(3.35, 0, 5.65, 0.75, '#a59a88');
      for (const x of [3.6, 4.9]) p.rect(x, 1.7, x + 0.45, 2.5, GLASS);
      p.rect(4.42, 0.7, 4.56, 1.6, '#6a4a32');
      p.arch(3.95, 1.3, 5.05, 2.6, '#5f9a3f');
      p.rect(3.45, 0.55, 3.85, 1, '#2b5d9a');
      p.rect(5.1, 0.55, 5.5, 1, '#f2c200');
      for (const cx of [1.35, 7.65]) win(p, cx, 1.1, 1.5, 2, trim);
    } else {
      door(p, 4.5, o.door ?? '#2f5a4a', 1.6);
      for (const cx of [1.3, 7.7]) win(p, cx, 1.05, 1.6, 2.1, trim);
      win(p, 2.95, 1.05, 0.9, 2.1, trim);
      win(p, 6.05, 1.05, 0.9, 2.1, trim);
    }
  }
  p.rect(0, 4.1, mw, 4.42, trim);
  p.rect(0, 3.98, mw, 4.1, SHADE);
  const rand = mulberry32(o.seed + 90);
  // oriel : panneau plus clair, trois baies jointives
  const [ex0, ey0, ex1, ey1] = ALT.erker;
  p.rect(ex0, ey0, ex1, ey1, 'rgba(255,250,232,0.4)');
  for (const [f, [y, h]] of ([[5.25, 2.15], [8.6, 2.15], [11.95, 2.05], [15.35, 1.75]] as const).entries()) {
    for (const cx of [1.25, 7.75]) {
      win(p, cx, y, 1.35, h, trim, rand() < 0.12);
      if (f < 2) {
        p.rect(cx - 0.95, y + h + 0.26, cx + 0.95, y + h + 0.44, trim);
        p.rect(cx - 0.6, y + h + 0.44, cx + 0.6, y + h + 0.58, trim);
      }
    }
    if (f < 3) {
      for (const cx of [3.15, 4.5, 5.85]) win(p, cx, y, 1.02, h, trim, rand() < 0.1);
      p.rect(ex0, y - 0.72, ex1, y - 0.4, trim);
      p.rect(ex0 + 0.2, y - 0.64, ex1 - 0.2, y - 0.48, o.wall);
    } else for (const cx of [3.4, 5.6]) win(p, cx, y, 1.3, h, trim);
  }
  balcony(p, 0.15, 2.3, 8.35, o.bloom);
  balcony(p, 6.7, 8.85, 11.7, o.bloom);
  // corniche à modillons
  p.rect(0, 17.55, mw, 18.5, trim);
  p.rect(0, 17.42, mw, 17.55, SHADE);
  for (let x = 0.1; x < mw; x += 0.5) p.rect(x, 17.6, x + 0.24, 17.95, SHADE);
  p.rect(0, 0, 0.06, 17.4, 'rgba(50,34,16,0.35)');
}

/** Unter den Linden : hôtels et ministères néoclassiques, pilastres et balustrade. 12 × 18 m. */
function linden(p: FacadeBrush, wall: string, doorColor: string, seed: number): void {
  const { mw } = p;
  plaster(p, wall, seed);
  for (let y = 0.8; y < 5; y += 0.8) p.rect(0, y, mw, y + 0.09, SHADE);
  for (let i = 0; i < 4; i++) {
    const cx = 1.5 + i * 3;
    p.arch(cx - 1.05, 0, cx + 1.05, 4.2, STONE);
    p.arch(cx - 0.8, i === 1 ? 0 : 0.6, cx + 0.8, 3.95, i === 1 ? doorColor : WARM);
    if (nightPaint && i !== 1) lamplight(p, cx - 0.8, 0.6, cx + 0.8, 3.1, LAMPLIGHT[1]);
    p.rect(cx - 0.05, 0, cx + 0.05, 3.8, STONE);
    p.rect(cx - 0.8, 2.5, cx + 0.8, 2.6, STONE);
    win(p, cx, 6.1, 1.4, 2.9);
    p.rect(cx - 1.1, 9.2, cx + 1.1, 9.42, STONE);
    p.rect(cx - 0.7, 9.42, cx + 0.7, 9.6, STONE);
    win(p, cx, 10.5, 1.35, 2.3);
    win(p, cx, 13.7, 1.3, 1.5);
  }
  p.rect(0, 5, mw, 5.5, STONE);
  p.rect(0, 4.86, mw, 5, SHADE);
  for (const x of [0, 2.78, 5.78, 8.78, 11.55]) {
    p.rect(x, 5.5, x + 0.45, 15.7, '#fffaf0');
    p.rect(x + 0.4, 5.5, x + 0.48, 15.7, SHADE);
    p.rect(x - 0.06, 15.3, x + 0.52, 15.7, '#e9c766');
  }
  balcony(p, 3.2, 8.8, 5.75, '#d8343a');
  p.rect(0, 15.8, mw, 16.5, STONE);
  p.rect(0, 16.5, mw, 16.64, SHADE);
  for (let x = 0.15; x < mw; x += 0.46) p.rect(x, 16.64, x + 0.26, 17.6, '#fffaf0');
  p.rect(0, 17.6, mw, 18, '#fffaf0');
}

/** Travée du Reichstag : bossages, hautes baies entre colonnes engagées. 10 × 15 m. */
function reich(p: FacadeBrush): void {
  const { mw, mh } = p;
  plaster(p, '#e2d3b2', 33);
  for (let y = 0.7; y < 4; y += 0.7) p.rect(0, y, mw, y + 0.1, SHADE);
  for (const cx of [2.5, 7.5]) {
    win(p, cx, 1.1, 1.7, 2.1, '#f3e8cc');
    p.arch(cx - 1.35, 4.9, cx + 1.35, 10.4, '#f3e8cc');
    p.arch(cx - 1.05, 5.1, cx + 1.05, 10.1, GLASS);
    p.rect(cx - 1.05, 7.4, cx + 1.05, 9, SKY);
    if (nightPaint) lamplight(p, cx - 1.05, 5.1, cx + 1.05, 9.1, LAMPLIGHT[1]);
    p.rect(cx - 0.06, 5.1, cx + 0.06, 10, '#f3e8cc');
    p.rect(cx - 1.05, 7.3, cx + 1.05, 7.42, '#f3e8cc');
    win(p, cx, 11.1, 1.6, 1.6, '#f3e8cc');
  }
  for (const x of [-0.45, 4.55, 9.55]) {
    p.rect(x, 4.4, x + 0.9, 13, '#efe2c2');
    p.rect(x + 0.72, 4.4, x + 0.92, 13, SHADE);
    p.rect(x - 0.1, 12.5, x + 1, 13, '#f8eed4');
  }
  p.rect(0, 4, mw, 4.4, '#f8eed4');
  p.rect(0, 13.2, mw, 13.9, '#f8eed4');
  p.rect(0, 13.9, mw, 14.05, SHADE);
  p.rect(0, 14.3, mw, mh, '#f3e8cc');
}

/** Mur de la cathédrale : pilastres géants, baies cintrées, médaillons. 10 × 18 m. */
function domWall(p: FacadeBrush): void {
  const { mw } = p;
  plaster(p, '#ddceb0', 34);
  for (let y = 0.8; y < 3.4; y += 0.8) p.rect(0, y, mw, y + 0.1, SHADE);
  p.rect(0, 3.4, mw, 3.9, '#f1e6cb');
  p.arch(3, 4.6, 7, 13.4, '#f1e6cb');
  p.arch(3.45, 4.9, 6.55, 13, '#41586a');
  for (let k = 0; k < 14; k++) p.rect(3.5 + (k % 3) * 1.02, 5.1 + Math.floor(k / 3) * 1.45, 4.4 + (k % 3) * 1.02, 6.4 + Math.floor(k / 3) * 1.45, ['#5f8fae', '#d7a84a', '#7a5a9a', '#5fa08a'][k % 4]);
  for (const x of [0.6, 8]) {
    p.rect(x, 3.9, x + 1.4, 15, '#eadfc4');
    p.rect(x + 1.2, 3.9, x + 1.42, 15, SHADE);
    p.rect(x - 0.15, 14.3, x + 1.55, 15, '#e9c766');
  }
  p.rect(0, 15.2, mw, 16.2, '#f1e6cb');
  p.rect(0, 16.2, mw, 16.4, SHADE);
  for (let x = 0.2; x < mw; x += 0.7) p.rect(x, 16.5, x + 0.4, 17.6, '#f1e6cb');
  p.rect(0, 17.6, mw, 18, '#f1e6cb');
}

// ---------------------------------------------------------------------------
// Barres de l'Est : tranche répétée 12 × 11,2 m (quatre étages) et rez-de-chaussée
// ---------------------------------------------------------------------------

function platte(p: FacadeBrush, panel: string, a: string, b: string, seed: number): void {
  const { mw, mh } = p;
  const rand = mulberry32(seed);
  for (let y = 0; y < mh - 0.1; y += 2.8) {
    p.rect(0, y, mw, y + 2.8, panel);
    // allèges colorées sous les bandeaux de fenêtres
    for (const x0 of [0, 9]) {
      p.rect(x0, y, x0 + 3, y + 1, rand() < 0.5 ? a : b);
      p.rect(x0 + 0.25, y + 1.1, x0 + 2.75, y + 2.45, '#f6f4ec');
      p.rect(x0 + 0.38, y + 1.2, x0 + 1.45, y + 2.35, rand() < 0.14 ? '#f3d692' : GLASS);
      p.rect(x0 + 1.55, y + 1.2, x0 + 2.62, y + 2.35, rand() < 0.14 ? '#f3d692' : GLASS);
      p.rect(x0 + 0.38, y + 1.75, x0 + 2.62, y + 2.35, SKY);
      for (const d of [0.38, 1.55]) if (litTonight(0.45)) lamplight(p, x0 + d, y + 1.2, x0 + d + 1.07, y + 2.35);
    }
    // deux loggias profondes au milieu : garde-corps vif, parasol ou linge
    for (const [i, x0] of [3.1, 6.1].entries()) {
      p.rect(x0, y + 0.15, x0 + 2.8, y + 2.6, '#6f6a66');
      p.rect(x0 + 0.5, y + 0.3, x0 + 2.4, y + 2.35, GLASS);
      p.rect(x0 + 0.5, y + 1.4, x0 + 2.4, y + 2.35, SKY);
      if (litTonight(0.5)) lamplight(p, x0 + 0.5, y + 0.3, x0 + 2.4, y + 2.35);
      const r = rand();
      if (r < 0.3) p.rect(x0 + 0.2, y + 1.9, x0 + 1.9, y + 2.5, ['#e2572b', '#f2c200', '#3f9a8a'][Math.floor(r * 10)]);
      else if (r < 0.5) for (let q = 0; q < 4; q++) p.rect(x0 + 0.4 + q * 0.5, y + 1.3, x0 + 0.75 + q * 0.5, y + 1.95, ['#ffffff', '#e8588a', '#5fb0d8', '#f6e27a'][q]);
      p.rect(x0, y + 0.1, x0 + 2.8, y + 1.15, i ? a : b);
      p.rect(x0, y + 1.1, x0 + 2.8, y + 1.22, '#ffffff');
    }
    p.rect(0, y - 0.03, mw, y + 0.08, 'rgba(60,56,50,0.4)');
  }
  for (const x of [0, 3, 9]) p.rect(x - 0.04, 0, x + 0.05, mh, 'rgba(60,56,50,0.35)');
}

function platteBase(p: FacadeBrush): void {
  p.rect(0, 0, 12, 3.4, '#8f9499');
  p.rect(0, 3, 12, 3.4, '#f4f1e8');
  shop(p, 0.3, 5.1, 2.95, '#c8502e', 'KIOSK 24', ['#e2572b', '#f2c53d', '#5fa341', '#3f7fb0'], 5);
  p.rect(6.2, 0, 8.6, 2.7, '#f2c200');
  p.rect(6.45, 0, 8.35, 2.5, '#3f5563');
  p.rect(7.35, 0, 7.45, 2.5, '#f2c200');
  for (const x of [9.3, 10.7]) win(p, x + 0.2, 1, 1.05, 1.4, '#f4f1e8');
}

/** Pignon de barre : grand motif géométrique. 12 × 15 m. */
function platteGable(p: FacadeBrush): void {
  const { mw, mh } = p;
  const g = new Mural(p, 14);
  p.rect(0, 0, mw, mh, '#f4ead0');
  g.poly([0, 0, 12, 0, 12, 5, 0, 9], '#2f8f9a');
  g.poly([0, 0, 12, 0, 12, 2, 0, 5.4], '#23566f');
  g.oval(8.2, 10.2, 2.9, 2.9, '#f08a3a');
  g.oval(8.2, 10.2, 1.8, 1.8, '#f6cf4a');
  g.poly([0, 9, 4.2, 15, 0, 15], '#e2574a');
  g.poly([1, 6.6, 3.4, 5.8, 4.4, 13, 3, 13.4], '#f6cf4a');
  for (let i = 0; i < 4; i++) g.oval(2 + i * 2.7, 2.6 - i * 0.35, 0.65, 0.65, i % 2 ? '#f4ead0' : '#f08a3a');
  for (const y of [3.75, 7.5, 11.25]) p.rect(0, y, mw, y + 0.08, 'rgba(60,56,50,0.3)');
}

// ---------------------------------------------------------------------------
// Entrepôts de la Spree : 10 × 16 m
// ---------------------------------------------------------------------------

function speicher(p: FacadeBrush, wall: string, name: string | null, seed: number): void {
  const { mw, mh } = p;
  bricks(p, wall, seed);
  const buff = '#e9c58c';
  for (const cx of [1.75, 8.25]) {
    p.arch(cx - 1.2, 0, cx + 1.2, 3.4, buff);
    p.arch(cx - 0.95, 0.5, cx + 0.95, 3.15, GLASS);
    p.rect(cx - 0.95, 1.8, cx + 0.95, 2.6, SKY);
    if (litTonight(0.6)) lamplight(p, cx - 0.95, 0.5, cx + 0.95, 2.4);
    p.rect(cx - 0.05, 0.5, cx + 0.05, 3.1, buff);
  }
  p.arch(3.6, 0, 6.4, 3.8, buff);
  p.arch(3.85, 0, 6.15, 3.55, '#2f6b62');
  p.rect(4.95, 0, 5.05, 3.5, '#1f4a44');
  for (const [f, y] of [4.8, 8.2, 11.6].entries()) {
    p.rect(0, y - 0.55, mw, y - 0.3, buff);
    for (const cx of [1.4, 3.2, 6.8, 8.6]) {
      p.arch(cx - 0.72, y - 0.1, cx + 0.72, y + 2.4, buff);
      p.arch(cx - 0.55, y, cx + 0.55, y + 2.2, GLASS);
      p.rect(cx - 0.55, y + 0.9, cx + 0.55, y + 1.7, SKY);
      if (litTonight(0.45)) lamplight(p, cx - 0.55, y, cx + 0.55, y + 1.85);
      p.rect(cx - 0.04, y, cx + 0.04, y + 2.1, '#e8e0d0');
      p.rect(cx - 0.55, y + 1, cx + 0.55, y + 1.08, '#e8e0d0');
    }
    // portes de levage
    p.rect(4.2, y - 0.1, 5.8, y + 2.3, buff);
    p.rect(4.35, y, 5.65, y + 2.2, f === 1 ? '#c8502e' : '#2f6b62');
    p.rect(4.97, y, 5.03, y + 2.2, INK);
  }
  if (name) {
    p.rect(0.5, 14.2, 9.5, 15.6, '#f4e6c4');
    p.text(name, 5, 14.9, 1.05, 8.4, '#8a3a24', 'bold', 'Georgia, serif');
  } else for (let x = 0.3; x < mw; x += 1) p.arch(x, 14.1, x + 0.7, 15.2, buff);
  p.rect(0, mh - 0.35, mw, mh, buff);
}

// ---------------------------------------------------------------------------
// Verre et béton blanc : tranches répétées 12 × 14,4 m, hall 12 × 4,6 m
// ---------------------------------------------------------------------------

function curtain(p: FacadeBrush, tones: ReadonlyArray<string>, band: string, mull: string, seed: number, accents: ReadonlyArray<string> = []): void {
  const { mw, mh, g } = p;
  const rand = mulberry32(seed);
  const n = 8;
  const w = mw / n;
  for (let y = 0; y < mh - 0.1; y += 3.6)
    for (let i = 0; i < n; i++) {
      p.rect(i * w, y, (i + 1) * w, y + 3.6, tones[Math.floor(rand() * tones.length)]);
      p.rect(i * w, y + 1.4 + rand() * 0.8, (i + 1) * w, y + 3.6, 'rgba(230,244,252,0.3)');
      if (accents.length && rand() < 0.3) p.rect(i * w + 0.1, y + 0.75, (i + 1) * w - 0.1, y + 3.4, accents[Math.floor(rand() * accents.length)]);
      else if (rand() < 0.13) p.rect(i * w + 0.15, y + 1, (i + 1) * w - 0.15, y + 3.2, '#f8e0a0');
    }
  g.fillStyle = 'rgba(255,255,255,0.14)';
  g.beginPath();
  for (const [i, [x, y]] of ([[1, 0], [4.6, 0], [10.6, mh], [7, mh]] as const).entries()) (i ? g.lineTo : g.moveTo).call(g, p.X(x), p.Y(y));
  g.fill();
  for (let y = 0; y < mh - 0.1; y += 3.6) {
    p.rect(0, y, mw, y + 0.6, band);
    p.rect(0, y + 0.6, mw, y + 0.7, 'rgba(20,34,44,0.36)');
  }
  for (let i = 0; i <= n; i++) p.rect(i * w - 0.06, 0, i * w + 0.06, mh, mull);
}

/** Quartier du gouvernement : béton blanc percé de grandes baies et d'une ouverture ronde. */
function regierung(p: FacadeBrush): void {
  const { mw, mh } = p;
  plaster(p, '#f7f5ef', 71);
  for (const x of [0.5, 9.3]) for (let y = 0.7; y < mh; y += 3.6) {
    p.rect(x, y, x + 2.2, y + 2.6, '#5f95ae');
    p.rect(x, y + 1.3, x + 2.2, y + 2.6, 'rgba(230,244,252,0.35)');
    p.rect(x + 1.05, y, x + 1.15, y + 2.6, '#ffffff');
  }
  const g = new Mural(p, 14);
  g.oval(6, 7.2, 2.75, 2.75, '#cfd9dc');
  g.oval(6, 7.2, 2.5, 2.5, '#6ba3bb');
  for (const x of [4.6, 6, 7.4]) p.rect(x - 0.06, 4.8, x + 0.06, 9.6, '#eef3f4');
  p.rect(3.6, 7.1, 8.4, 7.22, '#eef3f4');
  p.rect(3.2, 0.7, 8.8, 3.3, '#5f95ae');
  p.rect(3.2, 11.3, 8.8, 13.7, '#5f95ae');
  for (const x of [4.6, 6, 7.4]) for (const y of [0.7, 11.3]) p.rect(x - 0.05, y, x + 0.05, y + 2.6, '#ffffff');
  p.rect(0, 0, mw, 0.12, SHADE);
}

function hall(p: FacadeBrush): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, '#d6dfe2');
  p.rect(0, 0.3, mw, mh - 0.9, '#476272');
  p.rect(0, 0.3, mw, 1.4, '#86725a');
  for (let x = 0.4; x < mw; x += 2.4) p.rect(x, 1.4, x + 1.6, 3, 'rgba(255,222,150,0.78)');
  for (let x = 0; x <= mw; x += 1.5) p.rect(x - 0.05, 0.3, x + 0.05, mh - 0.9, '#eef3f5');
  p.rect(5, 0, 7, 3.2, '#f2c200');
  p.rect(5.2, 0, 6.8, 3, '#58707e');
  p.rect(5.96, 0, 6.04, 3, '#f2c200');
  p.rect(0, mh - 0.9, mw, mh, '#f3f6f7');
  p.rect(0, mh - 0.98, mw, mh - 0.84, 'rgba(30,44,54,0.45)');
}

/** Tour de brique sombre de Potsdamer Platz : lésènes verticales. */
function klinker(p: FacadeBrush): void {
  const { mw, mh } = p;
  bricks(p, '#8f4a36', 81);
  for (let x = 0; x < mw; x += 2) {
    for (let y = 0.5; y < mh; y += 3.6) {
      p.rect(x + 0.45, y, x + 1.75, y + 2.6, GLASS);
      p.rect(x + 0.45, y + 1.2, x + 1.75, y + 2.6, SKY);
      p.rect(x + 1.06, y, x + 1.14, y + 2.6, '#e9c58c');
    }
    p.rect(x, 0, x + 0.3, mh, '#b0634a');
  }
}

// ---------------------------------------------------------------------------
// Murs coupe-feu : lierre, réclames, fresques inventées
// ---------------------------------------------------------------------------

function brandwand(p: FacadeBrush, wall: string, brick: boolean, ad: readonly [string, string, string, string] | null, seed: number): void {
  const { mw, mh } = p;
  if (brick) bricks(p, wall, seed);
  else plaster(p, wall, seed);
  const spots = ad ? [[1.5, 1.4], [8.5, 1.4], [1.5, 13.2], [8.5, 13.2]] : [[2, 1.4], [5, 1.4], [8, 1.4], [2, 5.2], [8, 5.2], [2, 9], [5, 9], [8, 12.6], [2, 12.6]];
  for (const [i, [x, y]] of spots.entries()) win(p, x, y, 1.1, 1.8, STONE, i === 4);
  if (ad) {
    p.rect(0.8, 4.3, 9.2, 12.2, STONE);
    p.rect(1, 4.5, 9, 12, ad[3]);
    p.text(ad[0], 5, 10.6, 1.5, 7.2, '#fff0c4', 'bold', 'Georgia, serif');
    p.text(ad[1], 5, 8.3, 2.1, 7.2, '#ffffff', 'bold', 'Georgia, serif');
    p.text(ad[2], 5, 5.7, 0.9, 7.2, '#ffe08a', 'italic', 'Georgia, serif');
    p.rect(1.6, 6.7, 8.4, 6.82, '#ffe08a');
  } else {
    const rand = mulberry32(seed + 1);
    for (let k = 0; k < 170; k++) {
      const y = rand() * 14;
      const x = mw - 0.4 - rand() * (3.4 - y * 0.2);
      p.rect(x, y, x + 0.55, y + 0.45, ['#3f6a2e', '#55833f', '#7aa652'][k % 3]);
    }
  }
  p.rect(0, mh - 0.4, mw, mh, STONE);
}

type Pts = ReadonlyArray<number>;
/** Pinceau de fresque : grands aplats, cernés ou non. */
export class Mural {
  constructor(private readonly p: FacadeBrush, private readonly k: number) {
    p.g.lineJoin = 'round';
    p.g.lineCap = 'round';
  }
  private done(fill: string, line: number): void {
    const { g } = this.p;
    g.fillStyle = fill;
    g.fill();
    if (line <= 0) return;
    g.strokeStyle = INK;
    g.lineWidth = line * this.k;
    g.stroke();
  }
  oval(x: number, y: number, rx: number, ry: number, fill: string, line = 0, rot = 0): void {
    const { g } = this.p;
    g.beginPath();
    g.ellipse(this.p.X(x), this.p.Y(y), rx * this.k, ry * this.k, rot, 0, Math.PI * 2);
    this.done(fill, line);
  }
  poly(pts: Pts, fill: string, line = 0): void {
    const { g } = this.p;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, this.p.X(pts[i]), this.p.Y(pts[i + 1]));
    g.closePath();
    this.done(fill, line);
  }
  /** Trait épais : départ puis points de contrôle et d'arrivée de courbes quadratiques. */
  line(pts: Pts, w: number, color = INK): void {
    const { g } = this.p;
    g.strokeStyle = color;
    g.lineWidth = w * this.k;
    g.beginPath();
    g.moveTo(this.p.X(pts[0]), this.p.Y(pts[1]));
    for (let i = 2; i + 3 < pts.length; i += 4) g.quadraticCurveTo(this.p.X(pts[i]), this.p.Y(pts[i + 1]), this.p.X(pts[i + 2]), this.p.Y(pts[i + 3]));
    g.stroke();
  }
  frame(): void {
    const { mw, mh } = this.p;
    for (const [a, b, c, d] of [[0, 0, mw, 0.3], [0, mh - 0.3, mw, mh], [0, 0, 0.3, mh], [mw - 0.3, 0, mw, mh]]) this.p.rect(a, b, c, d, STONE);
  }
}

const PM = 17;

/** Fresque 1 — un ours à vélo, écharpe au vent, un ballon accroché au guidon. */
function muralBear(p: FacadeBrush): void {
  const c = new Mural(p, PM);
  p.rect(0, 0, 12, 16, '#4fb0d0');
  c.oval(9.4, 13, 1.5, 1.5, '#ffe27a');
  for (const [x, y] of [[2.6, 13.6], [5.4, 12.6]]) for (const d of [-0.8, 0, 0.8]) c.oval(x + d, y, 0.85, 0.5, '#ffffff');
  p.rect(0, 0, 12, 2, '#f08a4a');
  for (const x of [3.2, 8.8]) {
    c.oval(x, 3.3, 1.75, 1.75, INK);
    c.oval(x, 3.3, 1.42, 1.42, '#cfeaf2');
    c.line([x - 1.4, 3.3, x, 3.3, x + 1.4, 3.3], 0.1);
    c.line([x, 1.9, x, 3, x, 4.7], 0.1);
  }
  c.line([3.2, 3.3, 4, 5, 4.6, 5.8], 0.3, '#d8262e');
  c.line([4.6, 5.8, 6, 5.9, 8, 6], 0.3, '#d8262e');
  c.line([8.8, 3.3, 8.4, 5, 8, 7], 0.3, '#d8262e');
  c.line([4.4, 5.6, 5.4, 4, 6, 3.3], 0.3, '#d8262e');
  c.poly([0.5, 9.2, 3.8, 9, 4.6, 8.2, 3.6, 7.8, 0.9, 8.1], '#f2c200', 0.14);
  c.oval(4.9, 7.4, 1.75, 2.35, '#8a5a36', 0.16, 0.25);
  c.oval(5.3, 7.2, 1, 1.5, '#d9a872', 0, 0.25);
  c.line([5, 5.8, 6.8, 5.6, 6.1, 3.5], 0.95, '#7a4c2c');
  c.line([5.8, 8.6, 7.2, 8.4, 8, 7.2], 0.75, '#8a5a36');
  for (const x of [4.6, 6.5]) c.oval(x, 11.7, 0.55, 0.55, '#8a5a36', 0.16);
  c.oval(5.6, 10.5, 1.55, 1.4, '#8a5a36', 0.16);
  c.oval(6.4, 10.1, 0.85, 0.65, '#e6c092', 0.12);
  c.oval(6.9, 10.35, 0.28, 0.22, INK);
  c.oval(5.75, 10.95, 0.17, 0.2, INK);
  c.poly([4.2, 9.5, 6.4, 8.9, 6.5, 8.3, 4.1, 8.7], '#f2c200', 0.12);
  c.line([8, 7.2, 8.8, 8.5, 9, 9.5], 0.08);
  c.oval(9.1, 10.6, 1, 1.2, '#e8486a', 0.14);
  p.text('IMMER MIT DER RUHE', 6, 1.05, 1.1, 10.8, '#ffffff', 'bold', 'sans-serif');
  c.frame();
}

/** Fresque 2 — une saucisse à lunettes de soleil surfe sur une vague de sauce. */
function muralWurst(p: FacadeBrush): void {
  const c = new Mural(p, PM);
  p.rect(0, 0, 12, 16, '#ffd34a');
  for (let k = 0; k < 10; k += 2) c.poly([6, 7, -8 + k * 3, 18, -5 + k * 3, 18], '#ffb938');
  c.poly([0, 0, 12, 0, 12, 4.2, 9.5, 3.4, 7, 4.6, 4.5, 3.6, 2, 5, 0, 7.4], '#c8321f', 0.16);
  c.poly([0, 0, 12, 0, 12, 2.2, 9, 1.6, 6, 2.6, 3, 1.8, 0, 3.6], '#e8542c');
  for (const [x, y] of [[1.6, 7.6], [3, 6.3], [2.4, 8.6], [8.6, 5.4]]) c.oval(x, y, 0.3, 0.3, '#e8542c', 0.08);
  c.oval(6.4, 5, 4.3, 0.6, '#3fa8b8', 0.16, -0.1);
  c.line([5.4, 5.4, 5.2, 6.4, 5.8, 7], 0.42, '#8a3f22');
  c.line([7.6, 5.6, 7.8, 6.6, 7.2, 7.2], 0.42, '#8a3f22');
  c.oval(6.4, 9.3, 1.5, 3.3, '#b8592f', 0.18, 0.12);
  for (const y of [7.6, 8.9]) c.line([5.6, y, 6.4, y + 0.6, 7.3, y + 0.1], 0.16, '#7a3218');
  c.line([5.1, 9.4, 3.8, 10, 2.8, 11.2], 0.42, '#8a3f22');
  c.line([7.9, 9.2, 9, 9.2, 10, 10.4], 0.42, '#8a3f22');
  c.poly([5.2, 11.4, 6.6, 11.5, 6.4, 10.6, 5.5, 10.5], INK);
  c.poly([6.8, 11.5, 8, 11.5, 7.8, 10.6, 6.9, 10.6], INK);
  c.line([5.2, 11.4, 6.6, 11.5, 8, 11.5], 0.14);
  c.line([5.9, 9.9, 6.7, 9.3, 7.4, 10], 0.16);
  p.text('ALLES WURST!', 6, 14.2, 1.8, 10.6, '#c8321f', 'bold', 'sans-serif');
  c.frame();
}

/** Fresque 3 — un héron en bottes de caoutchouc, roseaux et soleil couchant sur la Spree. */
function muralHeron(p: FacadeBrush): void {
  const c = new Mural(p, PM);
  p.rect(0, 0, 12, 16, '#f49a7a');
  p.rect(0, 0, 12, 5, '#2f7f8f');
  c.oval(6, 5, 4.2, 4.2, '#ffd76a');
  c.oval(6, 5, 3, 3, '#fff0b8');
  p.rect(0, 0, 12, 5, '#2f7f8f');
  for (const [x, y, w] of [[2, 4.1, 3], [5.4, 3.3, 4.4], [1.4, 2.4, 2.8], [7.4, 1.6, 3.4]]) p.rect(x, y, x + w, y + 0.28, '#ffd76a');
  c.line([5.4, 7, 5.3, 5, 5.2, 2.6], 0.26, '#3a4a5a');
  c.line([6.9, 7, 7.1, 5, 7, 2.6], 0.26, '#3a4a5a');
  for (const x of [5.1, 6.9]) c.poly([x - 0.45, 4.4, x + 0.55, 4.4, x + 0.5, 2.4, x + 1.35, 2.1, x + 1.35, 1.5, x - 0.5, 1.5], '#e8d23a', 0.14);
  c.oval(5.8, 8.3, 2.7, 1.6, '#8fa9bc', 0.16, 0.3);
  c.poly([2.4, 6.6, 6.4, 8.4, 5.2, 9.6, 3.4, 9], '#5a768c', 0.12);
  c.line([7.4, 9.2, 9.6, 10.6, 7.8, 11.8], 0.85, '#a9c0d0');
  c.line([7.8, 11.8, 6.8, 12.6, 7.6, 13.3], 0.75, '#a9c0d0');
  c.oval(8, 13.4, 0.85, 0.65, '#dfeaf0', 0.14);
  c.poly([8.6, 13.7, 11.4, 13, 8.6, 13], '#f2a82a', 0.12);
  c.line([7.9, 13.9, 6.8, 14.4, 5.6, 14], 0.22, '#2a3a4a');
  c.oval(8.2, 13.5, 0.14, 0.16, INK);
  for (const x of [1, 1.7, 2.5, 10, 10.9]) {
    c.line([x, 1, x + 0.1, 4, x + 0.3, 6.5], 0.14, '#3f7a4a');
    c.oval(x + 0.3, 6.9, 0.2, 0.7, '#7a4a2a');
  }
  c.frame();
}

/** Fresque 4 — une renarde au casque audio danse la nuit devant une lune-disque. */
function muralFox(p: FacadeBrush): void {
  const c = new Mural(p, PM);
  p.rect(0, 0, 12, 16, '#5a3a8f');
  const rand = mulberry32(8);
  for (let k = 0; k < 26; k++) c.oval(rand() * 12, 5 + rand() * 11, 0.09, 0.09, '#ffffff');
  c.oval(6.2, 9, 5, 5, '#ff8fb0');
  c.oval(6.2, 9, 4.2, 4.2, '#f2638f');
  c.oval(6.2, 9, 3.2, 3.2, '#ff8fb0');
  for (let k = 0; k < 9; k++) {
    const h = 1.6 + rand() * 2.6;
    p.rect(k * 1.4, 0, k * 1.4 + 1.3, h, '#33225a');
    for (let y = 0.5; y < h - 0.5; y += 0.8) if (rand() < 0.7) p.rect(k * 1.4 + 0.3, y, k * 1.4 + 0.65, y + 0.4, '#ffd76a');
  }
  c.poly([3.6, 3, 1, 5.6, 1.6, 8.4, 3.2, 7, 4.8, 5.4], '#e8702a', 0.14);
  c.poly([1, 5.8, 1.6, 8.4, 2.6, 7.4], '#fff3e0', 0.12);
  c.poly([4.2, 3, 8, 3, 7.4, 8.4, 4.9, 8.4], '#2fb0a8', 0.16);
  c.line([5, 3.2, 4.4, 2, 3.6, 1.4], 0.6, '#c8581c');
  c.line([7.2, 3.2, 8, 2.4, 8, 1.2], 0.6, '#c8581c');
  c.line([5, 8, 3.2, 9, 3, 11], 0.6, '#e8702a');
  c.line([7.3, 8, 9.2, 8.4, 10, 10.4], 0.6, '#e8702a');
  c.poly([4.2, 11, 3.9, 13.8, 5.6, 12.4, 7, 12.4, 8.7, 13.8, 8.3, 11, 6.3, 8.6], '#e8702a', 0.16);
  c.poly([4.3, 10.8, 6, 10.4, 6.3, 8.7], '#fff3e0');
  c.poly([8.2, 10.8, 6.6, 10.4, 6.3, 8.7], '#fff3e0');
  c.oval(6.3, 8.9, 0.32, 0.25, INK);
  for (const x of [5.3, 7.3]) c.line([x - 0.4, 11, x, 11.35, x + 0.4, 11], 0.15);
  c.line([4, 11.4, 6.2, 15.2, 8.5, 11.4], 0.3, '#ffe27a');
  for (const x of [4, 8.5]) c.oval(x, 11.2, 0.5, 0.75, '#ffe27a', 0.14);
  c.frame();
}

/** Fresque 5 — feuilles de tilleul et fleurs en grands aplats. */
function muralLinde(p: FacadeBrush): void {
  const c = new Mural(p, PM);
  p.rect(0, 0, 12, 16, '#f6e6c0');
  c.poly([0, 0, 12, 0, 12, 6, 0, 3], '#e2574a');
  c.poly([0, 16, 12, 16, 12, 12.6, 0, 14.6], '#3f8fb0');
  c.line([1, 0.6, 7, 6, 6, 15], 0.45, '#2f5a4a');
  const leaf = (x: number, y: number, s: number, tone: string, flip: number): void => {
    const q = [0, -1.6, 1.4, -0.4, 1.3, 0.9, 0.4, 1.4, 0, 1, -0.5, 1.4, -1.3, 0.8, -1.4, -0.4].map((v, i) => (i % 2 ? y + v * s : x + v * s * flip));
    c.poly(q, tone);
    c.line([x, y - 1.5 * s, x + 0.1, y, x, y + s], 0.12, '#f6e6c0');
    for (const d of [-0.5, 0.2]) c.line([x, y + d * s, x + 0.5 * s, y + (d + 0.3) * s, x + 0.9 * s, y + (d + 0.5) * s], 0.09, '#f6e6c0');
  };
  leaf(3, 6.4, 1.7, '#3f9a5a', 1);
  leaf(9, 8.4, 1.8, '#2f7a5f', -1);
  leaf(3.3, 11.4, 1.6, '#7ab648', 1);
  leaf(8.6, 13, 1.3, '#3f9a5a', -1);
  leaf(8.8, 3.6, 1.4, '#7ab648', -1);
  for (const [x, y, r] of [[5.6, 8.8, 0.9], [6.2, 12.2, 0.75], [4.9, 4.4, 0.8]]) {
    for (let i = 0; i < 6; i++) c.oval(x + Math.cos(i * 1.047) * r, y + Math.sin(i * 1.047) * r, r * 0.5, r * 0.5, '#ffd23f');
    c.oval(x, y, r * 0.5, r * 0.5, '#e2574a');
  }
  c.frame();
}

// ---------------------------------------------------------------------------
// Toits, drapeaux, enseignes
// ---------------------------------------------------------------------------

function roof(p: FacadeBrush, dormers: boolean): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, '#f4f2ee');
  let r = 0;
  for (let y = 0; y < mh; y += 0.42, r++) {
    p.rect(0, y, mw, y + 0.08, 'rgba(40,28,24,0.32)');
    for (let x = (r % 2) * 0.35; x < mw; x += 0.7) p.rect(x, y, x + 0.07, y + 0.42, 'rgba(40,28,24,0.2)');
  }
  if (dormers) for (const cx of [2.2, 6.8]) {
    p.rect(cx - 0.95, 0.5, cx + 0.95, 2.6, '#fffaf0');
    p.rect(cx - 0.68, 0.7, cx + 0.68, 2.3, GLASS);
    p.rect(cx - 0.68, 1.4, cx + 0.68, 2.3, SKY);
    p.rect(cx - 0.05, 0.7, cx + 0.05, 2.3, '#fffaf0');
    p.rect(cx - 1.15, 2.6, cx + 1.15, 2.86, '#dfe3e6');
  }
}

const sign = (text: string, bg: string, fg: string): AtlasCell =>
  cell(6, 1.5, 24, (p) => {
    p.rect(0, 0, 6, 1.5, fg);
    p.rect(0.12, 0.12, 5.88, 1.38, bg);
    p.text(text, 3, 0.74, 1.06, 5.3, fg, 'bold', 'Georgia, serif');
  });

const BROT = ['#d9a04a', '#b8742e', '#f0d49a', '#8a5226'];
const BLUMEN = ['#e8486a', '#f6cf3a', '#ffffff', '#9a5fc0', '#f08a3a'];
const BUNT = ['#e2572b', '#3f9a5a', '#f2c200', '#3f7fb0', '#f3ead4'];
const BUCH = ['#2f6f9e', '#c8302a', '#e9c46a', '#f3ead4', '#3f7a5a'];
const alt = (o: Alt): AtlasCell => cell(ALT.w, ALT.h, 16, (p) => altbau(p, o));

const CELLS: Record<string, AtlasCell> = {
  altCreme: alt({ wall: '#f6e3b4', seed: 1, door: '#2f5a4a', bloom: '#d8343a' }),
  altSpaeti: alt({ wall: '#f0b64e', seed: 2, shop: ['#2f5f86', 'SPÄTI UMS ECK', BUNT], bloom: '#e8486a' }),
  altCafe: alt({ wall: '#f2ada0', seed: 3, shop: ['#2f6f5a', 'CAFÉ KOMMA', BROT], bloom: '#ffffff' }),
  altBlumen: alt({ wall: '#a6d0ae', seed: 4, shop: ['#7a3f6a', 'BLUMEN BRUNO', BLUMEN], bloom: '#f6cf3a' }),
  altBlau: alt({ wall: '#93c3e0', seed: 5, door: '#7a2f3a', bloom: '#f08a3a' }),
  altBrot: alt({ wall: '#e07c58', seed: 6, shop: ['#5a3420', 'BÄCKEREI KRUSTE', BROT], bloom: '#fff0a0' }),
  altBuch: alt({ wall: '#f8f3e6', seed: 7, trim: '#d8c49a', shop: ['#a8382e', 'BUCH & STABE', BUCH], bloom: '#d8343a' }),
  altHof: alt({ wall: '#c6aede', seed: 8, hof: true, bloom: '#fff0a0' }),
  altGelb: alt({ wall: '#fad766', seed: 9, hof: true, bloom: '#d8343a' }),
  altKlinker: alt({ wall: '#b85c3c', seed: 10, trim: '#f2dcae', brick: true, shop: ['#24403a', 'PLATTEN KNISTER', BUCH], bloom: '#ffffff' }),
  linden1: cell(12, 18, 15, (p) => linden(p, '#f7ebcc', '#2f4a3f', 21)),
  linden2: cell(12, 18, 15, (p) => linden(p, '#f2cf86', '#6b2e1e', 22)),
  reich: cell(10, 15, 15, reich),
  domWall: cell(10, 18, 15, domWall),
  speicher1: cell(10, 16, 15, (p) => speicher(p, '#b0502f', 'SPEICHER N° 7', 25)),
  speicher2: cell(10, 16, 15, (p) => speicher(p, '#c2683c', null, 26)),
  verre: cell(12, 14.4, 14, (p) => curtain(p, ['#5f9dbd', '#72b0cc', '#5590b0', '#83bfd6'], '#e2edf1', '#d3e0e6', 41)),
  bunt: cell(12, 14.4, 14, (p) => curtain(p, ['#6aa0b8', '#7db2c6', '#5c91aa'], '#f6f3ea', '#f6f3ea', 42, ['#e2574a', '#f2c200', '#f08a3a', '#3f9a8a'])),
  regierung: cell(12, 14.4, 14, regierung),
  klinker: cell(12, 14.4, 14, klinker),
  hall: cell(12, 4.6, 14, hall),
  platteOrange: cell(12, 11.2, 14, (p) => platte(p, '#f3ead6', '#f07f34', '#f6b93a', 51)),
  platteTuerkis: cell(12, 11.2, 14, (p) => platte(p, '#eef1ea', '#2fa39a', '#7ccfc2', 52)),
  plattePink: cell(12, 11.2, 14, (p) => platte(p, '#f6ecdf', '#d8508a', '#8a5fc0', 53)),
  platteBlau: cell(12, 11.2, 14, (p) => platte(p, '#f4efe0', '#3a7fc4', '#f2c200', 54)),
  platteBase: cell(12, 3.4, 14, platteBase),
  platteGiebel: cell(12, 15, 14, platteGable),
  wandZiegel: cell(10, 16, 14, (p) => brandwand(p, '#b5603f', true, null, 61)),
  wandPutz: cell(10, 16, 14, (p) => brandwand(p, '#f0dcae', false, null, 62)),
  werbungKaffee: cell(10, 16, 16, (p) => brandwand(p, '#c06a48', true, ['KAFFEE', 'KRAWALL', 'weckt sogar Beamte', '#23566f'], 63)),
  werbungSenf: cell(10, 16, 16, (p) => brandwand(p, '#f0dcae', false, ['SENF', '& SÖHNE', 'scharf seit gestern', '#a8382e'], 64)),
  freskeBaer: cell(12, 16, PM, muralBear),
  freskeWurst: cell(12, 16, PM, muralWurst),
  freskeReiher: cell(12, 16, PM, muralHeron),
  freskeFuchs: cell(12, 16, PM, muralFox),
  freskeLinde: cell(12, 16, PM, muralLinde),
  ziegel: cell(9, 3.6, 14, (p) => roof(p, false)),
  gauben: cell(9, 3.6, 14, (p) => roof(p, true)),
  flaggeD: cell(3, 2, 16, (p) => ['#f2c200', '#d2232a', '#1c1c1f'].forEach((c, i) => p.rect(0, (i * 2) / 3, 3, ((i + 1) * 2) / 3, c))),
  flaggeB: cell(3, 2, 16, (p) => {
    p.rect(0, 0, 3, 2, '#ffffff');
    p.rect(0, 0, 3, 0.36, '#e2303a');
    p.rect(0, 1.64, 3, 2, '#e2303a');
  }),
  wurst: sign('CURRYWURST', '#c8231f', '#ffe08a'),
  brezeln: sign('BREZELN', '#7a4a22', '#ffe9b8'),
  eis: sign('EIS', '#e8588a', '#ffffff'),
  biergarten: sign('BIERGARTEN', '#2f6f4a', '#fff0c4'),
  flohmarkt: sign('FLOHMARKT', '#3a5fa8', '#ffe27a'),
  halt: sign('HALTESTELLE', '#f2c200', '#23292e'),
  strand: sign('SPREESTRAND', '#2f9aa8', '#fff6dc'),
};

export const berlinAtlas = (): FacadeAtlas => createFacadeAtlas(CELLS, 1536);

/** Peints après 1989, ou d'une autre saison : absents de la nuit du 9 novembre. */
const TODAY = /^(freske|verre|bunt|regierung|klinker|hall|eis|strand|biergarten)/;

/** Même ville, fenêtres allumées, `more` à la place des façades et des fresques d'aujourd'hui. */
export function berlinNightAtlas(more: Readonly<Record<string, AtlasCell>>): FacadeAtlas {
  const cells: Record<string, AtlasCell> = {};
  for (const [name, c] of Object.entries(CELLS)) if (!TODAY.test(name)) cells[name] = c;
  nightPaint = true;
  nightDraw = mulberry32(1989);
  try {
    return createFacadeAtlas({ ...cells, ...more }, 1536);
  } finally {
    nightPaint = false;
  }
}

/** Teinte des murs nus (différences de hauteur, flancs de toit). */
export const WALLS: Readonly<Record<string, number>> = {
  altCreme: 0xf6e3b4, altSpaeti: 0xf0b64e, altCafe: 0xf2ada0, altBlumen: 0xa6d0ae, altBlau: 0x93c3e0, altBrot: 0xe07c58, altBuch: 0xf8f3e6, altHof: 0xc6aede, altGelb: 0xfad766, altKlinker: 0xb85c3c,
  linden1: 0xf7ebcc, linden2: 0xf2cf86, speicher1: 0xb0502f, speicher2: 0xc2683c, verre: 0xb8d6e2, bunt: 0xe9e6da, regierung: 0xf7f5ef,
  platteOrange: 0xf3ead6, platteTuerkis: 0xeef1ea, plattePink: 0xf6ecdf, platteBlau: 0xf4efe0,
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

export interface TownStyle extends BlockStyle {
  h: readonly [number, number];
  /** Tranche répétée en hauteur au-dessus d'un socle (barres, immeubles de verre). */
  tier?: { h: number; base: string; baseH: number };
}

const SLATE = [0x66717d, 0x73808c];
const TILE = [0xb8583a, 0xa84e36, 0xc46a48];
const TINTS = [0xffffff, 0xfffaf0, 0xf8f2e8];
const style = (facades: ReadonlyArray<string>, h: readonly [number, number], more: Partial<TownStyle> = {}): TownStyle => ({
  facades, bay: 9, roof: 'mansard', roofCell: 'gauben', roofColors: [...TILE, ...TILE, ...SLATE], roofHeight: 3.2, tints: TINTS, chimneys: 1, chimneyColor: 0xb0603f, h, ...more,
});

const SHOPS = ['altSpaeti', 'altCafe', 'altBlumen', 'altBrot', 'altBuch', 'altKlinker'];
/** Rue d'Altbauten : corniches presque alignées (Traufhöhe), une boutique sur deux. */
export const KIEZ = style([...SHOPS, 'altCreme', 'altBlau', 'altHof', 'altGelb'], [17.6, 19.4]);
/** Unter den Linden. */
export const LINDEN = style(['linden1', 'linden2'], [17.4, 18.6], { bay: 12, roofColors: [0x7f9a8e, 0x73808c, 0x8aa89a] });
/** Barres de l'Est. */
export const PLATTE = style(['platteOrange', 'platteTuerkis', 'plattePink', 'platteBlau'], [25.8, 37], { bay: 24, roof: 'flat', chimneys: 0, tier: { h: 11.2, base: 'platteBase', baseH: 3.4 } });
/** Quartier du gouvernement et Potsdamer Platz. */
export const GLAS = style(['regierung', 'verre', 'regierung', 'bunt'], [19, 26.2], { bay: 13, roof: 'flat', chimneys: 0, tier: { h: 14.4, base: 'hall', baseH: 4.6 } });
/** Entrepôts de la Spree. */
export const SPEICHER = style(['speicher1', 'speicher2'], [15.4, 18], { bay: 10, roofCell: 'ziegel', roofColors: TILE, roofHeight: 3.6 });

export const FILL: Readonly<Record<'kiez' | 'ost' | 'spree', TownStyle>> = {
  kiez: { ...KIEZ, facades: ['altCreme', 'altBlau', 'altHof', 'altGelb', 'altCafe', 'altBrot', 'altBlumen'], h: [17, 21.5], chimneys: 2 },
  ost: { ...PLATTE, h: [11.2, 11.2] },
  spree: { ...SPEICHER, h: [14, 19] },
};

// ---------------------------------------------------------------------------
// Horizon
// ---------------------------------------------------------------------------

type G = CanvasRenderingContext2D;
const pickOf = <T>(a: ReadonlyArray<T>, rand: () => number): T => a[Math.min(a.length - 1, Math.floor(rand() * a.length))];

function rowOfHouses(g: G, w: number, h: number, rand: () => number, base: number, amp: number, walls: ReadonlyArray<string>, roofs: ReadonlyArray<string>, glass: string): void {
  for (let x = 0; x < w; ) {
    const bw = Math.min(w - x, 18 + rand() * 20);
    const y = h - base - (rand() - 0.5) * amp;
    g.fillStyle = pickOf(roofs, rand);
    g.beginPath();
    g.moveTo(x - 1, y + 1);
    g.lineTo(x + 3, y - 8);
    g.lineTo(x + bw - 3, y - 8);
    g.lineTo(x + bw + 1, y + 1);
    g.fill();
    g.fillRect(x + bw * 0.3, y - 12, 4, 8);
    g.fillStyle = pickOf(walls, rand);
    g.fillRect(x, y, bw + 1, h);
    g.fillStyle = glass;
    for (let yy = y + 4; yy < h; yy += 7.5) for (let xx = x + 3; xx < x + bw - 3; xx += 5.4) g.fillRect(xx, yy, 2.4, 4.3);
    x += bw;
  }
}

function slab(g: G, x: number, h: number, w: number, H: number, wall: string, tone: string): void {
  g.fillStyle = wall;
  g.fillRect(x, h - H, w, H);
  g.fillRect(x + w * 0.4, h - H - 4, 8, 5);
  g.fillStyle = 'rgba(70,90,110,0.55)';
  for (let y = h - H + 3; y < h; y += 5) g.fillRect(x + 1.5, y, w - 3, 2);
  g.fillStyle = tone;
  for (let u = x + 7; u < x + w - 5; u += 15) g.fillRect(u, h - H + 1.5, 4.5, H);
}

function church(g: G, x: number, h: number, tower: number, point: number, w: number, body: string, top: string): void {
  g.fillStyle = body;
  g.fillRect(x - w / 2, h - tower, w, tower);
  g.fillStyle = top;
  g.beginPath();
  g.moveTo(x - w / 2 - 1.5, h - tower + 1);
  g.lineTo(x, h - tower - point);
  g.lineTo(x + w / 2 + 1.5, h - tower + 1);
  g.fill();
}

function cupola(g: G, x: number, y: number, r: number, body: string, lead: string): void {
  g.fillStyle = body;
  g.fillRect(x - r * 1.6, y - r * 0.5, r * 3.2, 200);
  g.fillRect(x - r, y - r * 1.3, r * 2, r);
  g.fillStyle = lead;
  g.beginPath();
  g.ellipse(x, y - r * 1.25, r * 0.95, r * 1.05, 0, Math.PI, 0);
  g.fill();
  g.fillRect(x - 1, y - r * 2.8, 2, r * 0.6);
}

/** Tour hertzienne en treillis. */
function mast(g: G, x: number, h: number, H: number, color: string): void {
  g.strokeStyle = color;
  g.lineWidth = 1.6;
  g.beginPath();
  for (const s of [-1, 1]) {
    g.moveTo(x + s * 9, h);
    g.quadraticCurveTo(x + s * 2.6, h - H * 0.45, x + s * 1.4, h - H * 0.86);
  }
  for (let k = 0; k < 9; k++) {
    const y = h - H * 0.09 * k;
    const w = 9 * (1 - k / 10) ** 1.7 + 1.4;
    g.moveTo(x - w, y);
    g.lineTo(x + w * 0.8, y - H * 0.09);
    g.moveTo(x + w, y);
    g.lineTo(x - w * 0.8, y - H * 0.09);
  }
  g.stroke();
  g.fillStyle = color;
  g.fillRect(x - 5, h - H * 0.5, 10, 5);
  g.fillRect(x - 3.4, h - H * 0.88, 6.8, 4);
  g.fillRect(x - 0.8, h - H, 1.6, H * 0.14);
}

function crane(g: G, x: number, h: number, H: number, dir: 1 | -1, color: string): void {
  g.fillStyle = color;
  g.fillRect(x - 1.2, h - H, 2.4, H);
  g.fillRect(dir > 0 ? x - 11 : x - 40, h - H + 3, 51, 2);
  g.fillRect(x + dir * -11 - 2.5, h - H + 3, 5, 6);
  g.fillRect(x + dir * 28, h - H + 5, 0.9, 14);
}

function woods(g: G, w: number, h: number, rand: () => number, y: number, n: number, tones: ReadonlyArray<string>): void {
  for (let k = 0; k < n; k++) {
    g.fillStyle = tones[k % tones.length];
    g.beginPath();
    g.ellipse(22 + rand() * (w - 44), h - y, 12 + rand() * 10, 9 + rand() * 6, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** Au loin : bois de Grunewald, treillis hertzien, barres, grues ; plus près : toits colorés, clochers, coupoles. */
export const BERLIN_SKYLINE: ReadonlyArray<SkylineLayer> = [
  {
    radius: 760,
    y0: -14,
    y1: 104,
    repeat: 2,
    paint: (g, w, h, rand) => {
      g.fillStyle = '#a3c1bd';
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) {
        const a = (x / w) * Math.PI * 2;
        g.lineTo(x, h - 50 - 6 * Math.sin(a * 3) - 3 * Math.sin(a * 7 + 1));
      }
      g.lineTo(w, h);
      g.fill();
      mast(g, 300, h, 122, '#8199ab');
      for (const [x, bw, H] of [[520, 46, 72], [574, 40, 84], [624, 52, 66], [1240, 50, 78], [1300, 44, 88], [1356, 54, 70]] as const) slab(g, x, h, bw, H, '#cbd3d2', ['#d9a27e', '#86b8b6', '#c897ae'][x % 3]);
      for (const [x, bw, H] of [[880, 24, 104], [910, 30, 86], [946, 20, 112]] as const) slab(g, x, h, bw, H, '#a9c6d6', '#c6dbe5');
      crane(g, 760, h, 100, 1, '#d8b25a');
      crane(g, 1520, h, 92, -1, '#cf9a6a');
      cupola(g, 1720, h - 60, 14, '#cbbda2', '#86b5a2');
      church(g, 1900, h, 66, 32, 12, '#b58a78', '#8fb0a4');
      church(g, 120, h, 62, 28, 11, '#c0a896', '#93a6b2');
      rowOfHouses(g, w, h, rand, 40, 12, ['#d9c3a6', '#d3aa94', '#b9c9c4', '#e0d2b2', '#c3b4c8'], ['#c08a74', '#a3acb4', '#b57f6c'], '#98a2ac');
    },
  },
  {
    radius: 600,
    y0: -14,
    y1: 58,
    repeat: 3,
    paint: (g, w, h, rand) => {
      church(g, 260, h, 86, 32, 17, '#b5694c', '#6fa48c');
      church(g, 1240, h, 80, 40, 14, '#d9c6a0', '#7f8c98');
      cupola(g, 1640, h - 68, 15, '#e2d0a8', '#74ab96');
      for (const [x, bw, H] of [[560, 74, 92], [648, 66, 84], [1840, 76, 96]] as const) slab(g, x, h, bw, H, '#ece5d4', ['#ec8a4a', '#45a59c', '#d8628e'][x % 3]);
      woods(g, w, h, rand, 58, 40, ['#79a55c', '#6b9851', '#8ab068']);
      rowOfHouses(g, w, h, rand, 56, 16, ['#edc573', '#e8a592', '#a5cbb0', '#9cc3da', '#f0e0b8', '#d98560', '#c5b0d8', '#f2ead6'], ['#b5603f', '#a5553a', '#74808c'], '#6a7480');
    },
  },
];
