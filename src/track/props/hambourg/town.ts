/**
 * Hambourg — « la ville peinte » : entrepôts de brique de la Speicherstadt (lésènes, arcs, portes de levage, frises), pignons,
 * maisons de marchands, immeubles colorés du port, Kontorhäuser en clinker, HafenCity, théâtres inventés de la Reeperbahn,
 * hangars du port, murs coupe-feu et fresques, toits de cuivre, enseignes, silhouettes de l'horizon.
 * Enseignes, réclames et fresques : toutes inventées. Outils : src/track/props/common/.
 */
import { mulberry32 } from '../../TrackBuilder';
import type { BlockStyle } from '../common/cityBlocks';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const SAND = '#ecd3a2';
const STONE = '#fbf5e6';
const SHADE = 'rgba(60,34,26,0.36)';
const GLASS = '#3b4b58';
const SKY = 'rgba(178,208,226,0.42)';
const WARM = '#ffd894';
const INK = '#1b1c22';
const GREEN = '#2f6f5c';

const cell = (mw: number, mh: number, k: number, paint: (p: FacadeBrush) => void): AtlasCell => ({ w: Math.round(mw * k), h: Math.round(mh * k), mw, mh, paint });

// ---------------------------------------------------------------------------
// Motifs
// ---------------------------------------------------------------------------

function plaster(p: FacadeBrush, base: string, seed: number): void {
  p.rect(0, 0, p.mw, p.mh, base);
  const rand = mulberry32(seed);
  for (let k = 0; k < 24; k++) {
    const x = rand() * p.mw;
    const y = rand() * p.mh;
    p.rect(x, y, x + 0.6 + rand() * 2.2, y + 0.3 + rand() * 1.2, k % 2 ? 'rgba(255,252,236,0.14)' : 'rgba(60,50,40,0.05)');
  }
}

function bricks(p: FacadeBrush, base: string, seed: number): void {
  p.rect(0, 0, p.mw, p.mh, base);
  const rand = mulberry32(seed);
  for (let y = 0.32; y < p.mh; y += 0.32) p.rect(0, y, p.mw, y + 0.05, 'rgba(255,226,190,0.17)');
  for (let k = 0, n = p.mw * p.mh * 1.1; k < n; k++) {
    const x = rand() * (p.mw - 0.4);
    const y = Math.floor((rand() * p.mh) / 0.32) * 0.32;
    p.rect(x, y + 0.05, x + 0.5, y + 0.32, k % 3 ? 'rgba(60,14,8,0.17)' : 'rgba(255,190,130,0.17)');
  }
}

/** Fenêtre à croisée blanche. */
function win(p: FacadeBrush, cx: number, y: number, w: number, h: number, frame = STONE, lit = false): void {
  p.rect(cx - w / 2 - 0.15, y - 0.14, cx + w / 2 + 0.15, y + h + 0.16, frame);
  p.rect(cx - w / 2, y, cx + w / 2, y + h, lit ? '#e8c27c' : GLASS);
  p.rect(cx - w / 2, y + h * 0.42, cx + w / 2, y + h, lit ? 'rgba(255,240,200,0.4)' : SKY);
  p.rect(cx - 0.05, y, cx + 0.05, y + h, frame);
  p.rect(cx - w / 2, y + h * 0.66, cx + w / 2, y + h * 0.66 + 0.09, frame);
  p.rect(cx - w / 2 - 0.22, y - 0.24, cx + w / 2 + 0.22, y - 0.12, frame);
}

/** Fenêtre d'entrepôt : arc de pierre, vitre à petits bois blancs, appui. */
function lager(p: FacadeBrush, cx: number, y: number, w: number, h: number, trim: string, lit = false): void {
  p.arch(cx - w / 2 - 0.17, y - 0.05, cx + w / 2 + 0.17, y + h + 0.2, trim);
  p.arch(cx - w / 2, y, cx + w / 2, y + h, lit ? '#f0c878' : GLASS);
  p.rect(cx - w / 2, y + h * 0.4, cx + w / 2, y + h * 0.72, lit ? 'rgba(255,244,210,0.4)' : SKY);
  p.rect(cx - 0.045, y, cx + 0.045, y + h - 0.05, '#f4efe2');
  for (const f of [0.33, 0.66]) p.rect(cx - w / 2, y + h * f, cx + w / 2, y + h * f + 0.08, '#f4efe2');
  p.rect(cx - w / 2 - 0.22, y - 0.18, cx + w / 2 + 0.22, y - 0.03, trim);
}

/** Porte de levage à deux vantaux, seuil de fer. */
function luke(p: FacadeBrush, cx: number, y: number, w: number, h: number, trim: string, tone: string): void {
  p.arch(cx - w / 2 - 0.2, y - 0.1, cx + w / 2 + 0.2, y + h + 0.24, trim);
  p.arch(cx - w / 2, y, cx + w / 2, y + h, tone);
  p.rect(cx - 0.05, y, cx + 0.05, y + h, INK);
  for (const s of [-1, 1]) for (const f of [0.2, 0.62]) p.rect(cx + s * w * 0.25 - w * 0.17, y + h * f, cx + s * w * 0.25 + w * 0.17, y + h * f + 0.1, 'rgba(255,255,255,0.3)');
  p.rect(cx - w / 2 - 0.25, y - 0.24, cx + w / 2 + 0.25, y - 0.08, '#3a3f44');
}

function door(p: FacadeBrush, cx: number, color: string, w = 1.4, h = 3): void {
  p.arch(cx - w / 2 - 0.22, 0, cx + w / 2 + 0.22, h + 0.24, STONE);
  p.arch(cx - w / 2, 0, cx + w / 2, h, color);
  p.rect(cx - w / 2, h - 0.95, cx + w / 2, h - 0.84, STONE);
  for (const s of [-1, 1]) p.rect(cx + s * w * 0.25 - w * 0.16, 0.35, cx + s * w * 0.25 + w * 0.16, h - 1.15, 'rgba(255,255,255,0.18)');
}

/** Devanture : bandeau à enseigne, vitrine chaude garnie, porte vitrée. */
function shop(p: FacadeBrush, x0: number, x1: number, h: number, color: string, name: string, goods: ReadonlyArray<string>, seed: number): void {
  p.rect(x0, 0, x1, h, color);
  p.rect(x0, h - 0.04, x1, h + 0.18, STONE);
  p.rect(x0 + 0.1, h - 0.98, x1 - 0.1, h - 0.12, 'rgba(0,0,0,0.26)');
  p.text(name, (x0 + x1) / 2, h - 0.55, 0.74, x1 - x0 - 0.4, '#fff3cf', 'bold', 'Georgia, serif');
  const xd = x1 - 1.45;
  p.rect(x0 + 0.22, 0.6, xd - 0.16, h - 1.12, WARM);
  p.rect(x0 + 0.22, 0.6, xd - 0.16, 1.15, '#7d5634');
  const rand = mulberry32(seed);
  for (let x = x0 + 0.34; x < xd - 0.42; x += 0.42) p.rect(x, 1.15, x + 0.33, 1.4 + rand() * 0.6, goods[Math.floor(rand() * goods.length)]);
  p.rect((x0 + xd) / 2 - 0.04, 0.6, (x0 + xd) / 2 + 0.04, h - 1.12, color);
  p.rect(xd, 0.08, x1 - 0.22, h - 1.12, '#4c5a5e');
  p.rect(xd + 0.12, 0.8, x1 - 0.34, h - 1.26, 'rgba(255,220,150,0.62)');
}

// ---------------------------------------------------------------------------
// Speicherstadt : 13 × 21 m, six niveaux
// ---------------------------------------------------------------------------

export const SPEICHER_CELL = { w: 13, h: 21 } as const;

interface Speicher {
  wall: string;
  trim: string;
  seed: number;
  door: string;
  /** Axes des colonnes de levage et des fenêtres. */
  luken: ReadonlyArray<number>;
  wins: ReadonlyArray<number>;
  /** Lésènes. */
  piers: ReadonlyArray<number>;
  /** Grands arcs réunissant les niveaux 3 à 5 (axes et demi-largeur). */
  arches?: ReadonlyArray<readonly [number, number]>;
  name?: string;
  glaze: string;
}

function speicher(p: FacadeBrush, o: Speicher): void {
  const { mw, mh } = p;
  const rand = mulberry32(o.seed + 40);
  bricks(p, o.wall, o.seed);
  // soubassement de granit et rez-de-chaussée en brique sombre
  p.rect(0, 0, mw, 4.25, 'rgba(50,14,10,0.2)');
  p.rect(0, 0, mw, 0.7, '#a79a88');
  for (let x = 0; x < mw; x += 1.3) p.rect(x, 0, x + 0.06, 0.7, SHADE);
  // panneaux en retrait entre les lésènes, ombre portée à gauche
  for (let i = 0; i + 1 < o.piers.length; i++) {
    const [a, b] = [o.piers[i] + 0.36, o.piers[i + 1] - 0.36];
    p.arch(a, 4.9, b, 19.35, 'rgba(58,14,8,0.2)');
    p.rect(a, 4.9, a + 0.16, 18.2, 'rgba(40,8,4,0.28)');
  }
  if (o.arches) for (const [cx, r] of o.arches) {
    p.arch(cx - r - 0.24, 10.8, cx + r + 0.24, 19.2, o.trim);
    p.arch(cx - r, 10.8, cx + r, 18.95, o.wall);
    p.arch(cx - r, 10.8, cx + r, 18.95, 'rgba(58,14,8,0.24)');
  }
  // rez-de-chaussée : arcs et portes charretières
  for (const cx of o.wins.filter((_, i) => i % 2 === 0)) lager(p, cx + 0.8 * (cx < mw / 2 ? 1 : 0.4), 1.2, 1.7, 2.2, o.trim, rand() < 0.4);
  for (const cx of o.luken) {
    p.arch(cx - 1.35, 0, cx + 1.35, 3.75, o.trim);
    p.arch(cx - 1.1, 0, cx + 1.1, 3.5, o.door);
    p.rect(cx - 0.05, 0, cx + 0.05, 3.45, INK);
    p.rect(cx - 1.1, 2.3, cx + 1.1, 2.4, 'rgba(255,255,255,0.35)');
  }
  p.rect(0, 4.25, mw, 4.6, o.trim);
  p.rect(0, 4.1, mw, 4.25, SHADE);
  for (let x = 0.15; x < mw; x += 0.7) p.rect(x, 4.32, x + 0.36, 4.53, o.glaze);
  for (let f = 0; f < 5; f++) {
    const y = 5.15 + f * 2.8;
    if (f > 0) p.rect(0, y - 0.52, mw, y - 0.4, f === 2 ? o.trim : 'rgba(236,211,162,0.45)');
    for (const cx of o.wins) lager(p, cx, y, 1.05, 1.95, o.trim, rand() < 0.12);
    for (const cx of o.luken) luke(p, cx, y - 0.1, 1.5, 2.05, o.trim, f % 2 ? o.door : o.glaze);
  }
  // lésènes : lumière à gauche, assises claires, chapiteau
  for (const x of o.piers) {
    p.rect(x - 0.36, 4.6, x + 0.36, 19.4, o.wall);
    p.rect(x - 0.36, 4.6, x - 0.22, 19.4, 'rgba(255,214,170,0.3)');
    p.rect(x + 0.22, 4.6, x + 0.38, 19.4, 'rgba(50,10,6,0.35)');
    for (let y = 6.4; y < 19; y += 2.8) p.rect(x - 0.36, y, x + 0.36, y + 0.24, o.trim);
    p.rect(x - 0.5, 19, x + 0.5, 19.4, o.trim);
  }
  if (o.name) {
    p.rect(1, 9.95, mw - 1, 11.05, '#f6ead0');
    p.rect(1, 9.95, mw - 1, 10.03, SHADE);
    p.text(o.name, mw / 2, 10.5, 0.92, mw - 2.6, '#7a2a1e', 'bold', 'Georgia, serif');
  }
  // frise d'arceaux et corniche
  p.rect(0, 19.4, mw, mh, o.wall);
  for (let x = 0.12; x < mw - 0.4; x += 0.86) p.arch(x, 19.5, x + 0.6, 20.35, 'rgba(50,10,6,0.45)');
  p.rect(0, 20.42, mw, 20.62, SHADE);
  p.rect(0, 20.62, mw, mh, o.trim);
}

/** Pignon d'entrepôt : 8 × 8 m, porte de levage, oculus, arcatures aveugles. */
function giebel(p: FacadeBrush, wall: string, trim: string, tone: string, seed: number): void {
  const { mw } = p;
  bricks(p, wall, seed);
  p.rect(0, 0, mw, 0.4, trim);
  luke(p, 4, 0.75, 1.7, 2.5, trim, tone);
  for (const x of [1.4, 6.6]) lager(p, x, 0.8, 0.95, 1.7, trim);
  for (const x of [2.5, 5.5]) p.arch(x - 0.3, 3.3, x + 0.3, 5.3, 'rgba(50,10,6,0.4)');
  p.arch(2.9, 3.5, 5.1, 6.3, trim);
  p.arch(3.15, 3.6, 4.85, 6.05, 'rgba(60,14,8,0.9)');
  lager(p, 4, 3.8, 0.8, 1.5, trim, true);
  for (const x of [0.7, 7.3]) p.rect(x - 0.2, 0.4, x + 0.2, 2.6, trim);
}

// ---------------------------------------------------------------------------
// Maisons de marchands : 7,5 × 19,5 m, façade jusqu'à 13,5 m puis pignon
// ---------------------------------------------------------------------------

export const KAUF = { w: 7.5, h: 19.5, eave: 13.5 } as const;

interface Kauf {
  wall: string;
  trim: string;
  brick?: boolean;
  /** Pans de bois. */
  timber?: boolean;
  seed: number;
  shop?: readonly [string, string, ReadonlyArray<string>];
  door: string;
}

function kaufhaus(p: FacadeBrush, o: Kauf): void {
  const { mw, mh } = p;
  if (o.brick) bricks(p, o.wall, o.seed);
  else plaster(p, o.wall, o.seed);
  if (o.shop) shop(p, 0.15, 5.4, 3.7, o.shop[0], o.shop[1], o.shop[2], o.seed);
  else for (const cx of [1.5, 3.9]) win(p, cx, 0.95, 1.5, 2, o.trim);
  door(p, 6.45, o.door, 1.2, 2.9);
  p.rect(0, 3.88, mw, 4.15, o.trim);
  if (o.timber) {
    const beam = '#4f3426';
    for (const y of [4.15, 7.15, 10.2, 13.2, 16.1]) p.rect(0, y, mw, y + 0.3, beam);
    for (const x of [0, 2.4, 4.9, 7.25]) p.rect(x, 4.15, x + 0.25, 16.2, beam);
    for (const y of [4.45, 7.45, 10.5]) for (const [a, b] of [[0.25, 0], [7.25, 1]] as const) {
      const g = p.g;
      g.strokeStyle = beam;
      g.lineWidth = 0.2 * 16;
      g.beginPath();
      g.moveTo(p.X(a), p.Y(y + 2.6));
      g.lineTo(p.X(b ? a - 0.9 : a + 0.9), p.Y(y));
      g.stroke();
    }
  }
  const rand = mulberry32(o.seed + 7);
  for (const y of [4.8, 7.8, 10.85]) for (const cx of [1.35, 3.75, 6.15]) {
    win(p, cx, y, 1.15, 1.95, o.trim, rand() < 0.14);
    if (!o.timber) p.rect(cx - 0.8, y + 2.2, cx + 0.8, y + 2.36, o.trim);
  }
  if (!o.timber) p.rect(0, 13.3, mw, 13.6, o.trim);
  // pignon : trappe de grenier, fenêtres, oculus
  luke(p, 3.75, 14, 1.2, 1.9, o.trim, o.door);
  for (const cx of [1.9, 5.6]) win(p, cx, 14.1, 0.8, 1.3, o.trim);
  p.arch(3.35, 16.9, 4.15, 18, o.trim);
  p.arch(3.48, 17, 4.02, 17.85, GLASS);
  p.rect(0, 0, 0.06, mh, 'rgba(50,34,16,0.3)');
}

// ---------------------------------------------------------------------------
// Immeubles colorés du port (St. Pauli, Neustadt) : 9 × 17 m
// ---------------------------------------------------------------------------

interface Hafen {
  wall: string;
  accent: string;
  seed: number;
  shop?: readonly [string, string, ReadonlyArray<string>];
  /** Peinture murale : vagues, poissons, soleil. */
  art?: 'wellen' | 'fische' | 'anker';
}

function hafenhaus(p: FacadeBrush, o: Hafen): void {
  const { mw } = p;
  plaster(p, o.wall, o.seed);
  const g = new Mural(p, 15);
  if (o.art === 'wellen') for (let k = 0; k < 4; k++) g.poly([0, 4.3, 0, 6 + k, 2.2, 7.4 - k * 0.7, 4.5, 5.6 + k * 0.6, 6.8, 7.2 - k * 0.7, 9, 5.6 + k * 0.4, 9, 4.3], ['#2f7fa8', '#58b0c8', '#8fd0d8', '#2f6f98'][k]);
  if (o.art === 'anker') {
    g.line([4.5, 15.6, 4.5, 10, 4.5, 5.4], 0.4, o.accent);
    g.line([2.2, 8.2, 2.6, 5.2, 4.5, 5.2, 6.4, 5.2, 6.8, 8.2], 0.4, o.accent);
    g.line([3.2, 13.6, 4.5, 13.6, 5.8, 13.6], 0.4, o.accent);
  }
  if (o.shop) {
    shop(p, 0.2, 6.9, 3.85, o.shop[0], o.shop[1], o.shop[2], o.seed);
    door(p, 7.95, o.accent, 1.15);
  } else {
    p.rect(0, 0, mw, 3.9, 'rgba(255,250,236,0.35)');
    for (const cx of [1.4, 7.6]) win(p, cx, 1, 1.5, 2.1);
    door(p, 4.5, o.accent, 1.6);
    for (const cx of [2.95, 6.05]) win(p, cx, 1, 0.8, 2.1);
  }
  p.rect(0, 3.98, mw, 4.3, STONE);
  const rand = mulberry32(o.seed + 90);
  for (const [f, y] of [5.05, 8.2, 11.35, 14.2].entries()) {
    const h = f === 3 ? 1.5 : 2;
    for (const cx of [1.4, 3.47, 5.53, 7.6]) {
      win(p, cx, y, 1.2, h, STONE, rand() < 0.14);
      if (f < 3) p.rect(cx - 0.82, y + h + 0.24, cx + 0.82, y + h + 0.44, o.accent);
      if (rand() < 0.35) {
        p.rect(cx - 0.65, y - 0.2, cx + 0.65, y + 0.06, '#4d7a38');
        for (let x = cx - 0.6; x < cx + 0.55; x += 0.25) p.rect(x, y - 0.06, x + 0.17, y + 0.16, o.accent);
      }
    }
    if (f === 1) {
      p.rect(2.5, y - 0.3, 6.5, y - 0.1, STONE);
      for (let x = 2.55; x < 6.5; x += 0.24) p.rect(x, y - 0.1, x + 0.08, y + 0.75, '#23292e');
      p.rect(2.5, y + 0.7, 6.5, y + 0.8, '#23292e');
    }
  }
  if (o.art === 'fische') for (const [x, y, c] of [[2.45, 7.65, '#f2c53d'], [6.6, 10.8, '#e8603a'], [4.5, 13.75, '#4fb0c0'], [7.4, 7.65, '#ffffff']] as const) {
    g.oval(x, y, 0.8, 0.28, c, 0.05);
    g.poly([x - 0.7, y, x - 1.2, y + 0.32, x - 1.2, y - 0.32], c, 0.05);
  }
  p.rect(0, 16.1, mw, 17, STONE);
  p.rect(0, 15.98, mw, 16.1, SHADE);
  for (let x = 0.1; x < mw; x += 0.5) p.rect(x, 16.16, x + 0.24, 16.5, SHADE);
  p.rect(0, 0, 0.06, 16, 'rgba(50,34,16,0.35)');
}

/** Kontorhaus : clinker expressionniste, lésènes en dents de scie, bandeaux dorés. 12 × 18 m. */
function kontor(p: FacadeBrush, wall: string, seed: number): void {
  const { mw, mh } = p;
  bricks(p, wall, seed);
  const rand = mulberry32(seed + 5);
  for (let i = 0; i < 4; i++) {
    const cx = 1.5 + i * 3;
    p.arch(cx - 1.15, 0, cx + 1.15, 3.7, SAND);
    p.arch(cx - 0.92, i === 1 ? 0 : 0.6, cx + 0.92, 3.45, i === 1 ? GREEN : WARM);
    p.rect(cx - 0.05, 0, cx + 0.05, 3.3, SAND);
  }
  for (let f = 0; f < 4; f++) for (let i = 0; i < 6; i++) win(p, 1 + i * 2, 5 + f * 3, 1.15, 1.9, '#f3ead6', rand() < 0.12);
  for (let i = 0; i <= 6; i++) {
    p.rect(i * 2 - 0.2, 4.4, i * 2 + 0.2, 16.7, 'rgba(255,196,140,0.32)');
    p.rect(i * 2 + 0.1, 4.4, i * 2 + 0.24, 16.7, 'rgba(40,8,4,0.4)');
  }
  p.rect(0, 4.05, mw, 4.4, SAND);
  for (let x = 0; x < mw; x += 0.8) p.rect(x, 16.8, x + 0.4, 17.4, '#e2b45a');
  p.rect(0, 17.5, mw, mh, SAND);
}

/** HafenCity : tranche répétée 12 × 14,4 m, loggias décalées ou verre à cadres de brique. */
function hafencity(p: FacadeBrush, wall: string, band: string, brick: boolean, seed: number): void {
  const { mw } = p;
  if (brick) bricks(p, wall, seed);
  else plaster(p, wall, seed);
  const rand = mulberry32(seed + 3);
  for (let f = 0; f < 4; f++) {
    const y = f * 3.6;
    p.rect(0, y, mw, y + 0.4, band);
    p.rect(0, y + 0.4, mw, y + 0.52, SHADE);
    for (let i = 0; i < 4; i++) {
      const x = i * 3 + ((f % 2) * 0.7 + 0.25);
      const w = i % 2 === f % 2 ? 1.9 : 1.4;
      p.rect(x - 0.12, y + 0.7, x + w + 0.12, y + 3.3, '#f7f5ee');
      p.rect(x, y + 0.8, x + w, y + 3.2, rand() < 0.14 ? '#f0cc88' : '#5f8ea6');
      p.rect(x, y + 1.9, x + w, y + 3.2, SKY);
      p.rect(x + w / 2 - 0.05, y + 0.8, x + w / 2 + 0.05, y + 3.2, '#f7f5ee');
      if (i % 2 === f % 2) p.rect(x - 0.2, y + 0.55, x + w + 0.2, y + 1.55, 'rgba(214,232,238,0.85)');
    }
  }
}

function hafencityBase(p: FacadeBrush): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, '#c9c4b8');
  p.rect(0.3, 0.3, 7.6, 3.7, WARM);
  p.rect(0.3, 0.3, 7.6, 1.1, '#8a6442');
  for (let x = 0.3; x < 7.8; x += 1.83) p.rect(x - 0.06, 0.3, x + 0.06, 3.7, '#38444c');
  p.rect(8.4, 0, 11.6, 3.4, '#38444c');
  p.rect(8.6, 0, 11.4, 3.2, '#6f9cb0');
  p.rect(9.95, 0, 10.05, 3.2, '#38444c');
  p.rect(0, 3.8, mw, mh, '#f3f0e6');
  p.text('KAFFEE AM KAI', 4, 4.2, 0.62, 6, '#38444c', 'bold', 'sans-serif');
}

// ---------------------------------------------------------------------------
// Reeperbahn : théâtres et cinémas inventés, 14 × 14 m
// ---------------------------------------------------------------------------

interface Buehne {
  wall: string;
  accent: string;
  name: string;
  sub: string;
  seed: number;
  /** Décor de façade. */
  motif: 'rideau' | 'soleil' | 'notes' | 'etoiles' | 'vagues' | 'damier';
}

function buehne(p: FacadeBrush, o: Buehne): void {
  const { mw, mh } = p;
  plaster(p, o.wall, o.seed);
  const g = new Mural(p, 15);
  // étage décoré
  if (o.motif === 'soleil') for (let k = 0; k < 9; k++) g.poly([7, 5.6, 7 + Math.cos(k * 0.36 + 0.05) * 9, 5.6 + Math.sin(k * 0.36 + 0.05) * 9, 7 + Math.cos(k * 0.36 + 0.22) * 9, 5.6 + Math.sin(k * 0.36 + 0.22) * 9], o.accent);
  if (o.motif === 'damier') for (let i = 0; i < 14; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) p.rect(i, 5.4 + j, i + 1, 6.4 + j, 'rgba(255,255,255,0.16)');
  if (o.motif === 'vagues') for (let k = 0; k < 4; k++) g.line([0, 6.2 + k * 1.9, 1.75, 7.8 + k * 1.9, 3.5, 6.2 + k * 1.9, 5.25, 4.6 + k * 1.9, 7, 6.2 + k * 1.9, 8.75, 7.8 + k * 1.9, 10.5, 6.2 + k * 1.9, 12.25, 4.6 + k * 1.9, 14, 6.2 + k * 1.9], 0.34, o.accent);
  const rand = mulberry32(o.seed);
  if (o.motif === 'etoiles') for (let k = 0; k < 26; k++) star(g, rand() * 14, 5.6 + rand() * 7.4, 0.2 + rand() * 0.34, k % 3 ? '#ffe27a' : '#ffffff');
  if (o.motif === 'notes') for (const [x, y] of [[1.4, 11.6], [12.6, 11.4], [1.2, 6.6], [12.8, 6.4]]) {
    g.oval(x, y, 0.5, 0.38, o.accent);
    p.rect(x + 0.3, y, x + 0.46, y + 1.6, o.accent);
    p.rect(x + 0.3, y + 1.3, x + 1, y + 1.6, o.accent);
  }
  if (o.motif === 'rideau') for (const s of [-1, 1]) for (let k = 0; k < 5; k++) p.rect(7 + s * (6.8 - k * 0.42) - 0.21, 5.4, 7 + s * (6.8 - k * 0.42) + 0.21, 13, k % 2 ? '#c8283a' : '#a01c30');
  for (const cx of [3.4, 5.8, 8.2, 10.6]) {
    p.arch(cx - 0.9, 9.4, cx + 0.9, 12.5, STONE);
    p.arch(cx - 0.68, 9.55, cx + 0.68, 12.25, WARM);
    p.rect(cx - 0.05, 9.55, cx + 0.05, 12.2, STONE);
    p.rect(cx - 0.68, 11, cx + 0.68, 11.1, STONE);
  }
  // enseigne
  p.rect(1.6, 6, 12.4, 8.8, INK);
  p.rect(1.8, 6.2, 12.2, 8.6, o.accent);
  p.rect(2, 6.4, 12, 8.4, INK);
  p.text(o.name, 7, 7.42, 1.75, 9.4, '#fff3cf', 'bold', 'Georgia, serif');
  for (let x = 1.7; x < 12.4; x += 0.5) for (const y of [6.1, 8.7]) g.oval(x, y, 0.1, 0.1, '#fff6d0');
  // marquise et entrée
  p.rect(0, 4.2, mw, 5.3, '#f8f1de');
  p.rect(0, 4.1, mw, 4.22, SHADE);
  p.text(o.sub, 7, 4.75, 0.78, 12.6, '#b0202c', 'bold', 'sans-serif');
  p.rect(0, 0, mw, 4.1, '#4a2c34');
  for (const x of [4.4, 6.3, 8.2]) {
    p.rect(x, 0, x + 1.6, 3.2, '#c8963c');
    p.rect(x + 0.14, 0.2, x + 1.46, 3.05, WARM);
    p.rect(x + 0.74, 0, x + 0.86, 3.2, '#c8963c');
  }
  // affiches abstraites
  for (const [i, x] of [0.6, 2.4, 10.4, 12.2].entries()) {
    p.rect(x - 0.08, 0.9, x + 1.38, 3.3, '#f2dfae');
    p.rect(x, 1, x + 1.3, 3.2, ['#2f8fa8', '#e8603a', '#7a4a9a', '#3f9a6a'][(i + o.seed) % 4]);
    g.oval(x + 0.65, 2.3, 0.42, 0.42, ['#ffe27a', '#ffffff', '#ffb0c4', '#f2c53d'][(i + o.seed) % 4]);
    p.rect(x + 0.15, 1.2, x + 1.15, 1.45, '#ffffff');
  }
  p.rect(0, 13, mw, mh, STONE);
  p.rect(0, 12.88, mw, 13, SHADE);
  for (let x = 0.2; x < mw; x += 0.8) p.rect(x, 13.2, x + 0.4, 13.7, o.accent);
}

function star(g: Mural, x: number, y: number, r: number, c: string): void {
  const q: number[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const s = i % 2 ? r * 0.42 : r;
    q.push(x + Math.cos(a) * s, y + Math.sin(a) * s);
  }
  g.poly(q, c);
}

// ---------------------------------------------------------------------------
// Port : hangars 14 × 8 m
// ---------------------------------------------------------------------------

function schuppen(p: FacadeBrush, wall: string, tone: string, name: string, seed: number): void {
  const { mw, mh } = p;
  bricks(p, wall, seed);
  p.rect(0, 0, mw, 1, '#a8a196');
  for (const [i, x] of [0.7, 5.2, 9.7].entries()) {
    p.rect(x - 0.15, 0.95, x + 3.75, 4.75, SAND);
    p.rect(x, 1, x + 3.6, 4.6, i === 1 ? '#3a3230' : tone);
    if (i === 1) for (const [u, w, c] of [[0.3, 1, '#c89a5a'], [1.4, 0.9, '#d8b070'], [2.4, 1, '#a87a44']] as const) p.rect(x + u, 1, x + u + w, 1.9 + w * 0.6, c);
    else for (let u = 0.6; u < 3.6; u += 0.6) p.rect(x + u, 1, x + u + 0.07, 4.6, 'rgba(0,0,0,0.25)');
  }
  p.rect(0, 5.1, mw, 5.35, SAND);
  for (let x = 0.7; x < mw - 1; x += 1.62) win(p, x + 0.6, 5.75, 1.15, 0.95, '#f3ead6');
  p.rect(3.6, 5.25, 10.4, 6.9, '#f6ead0');
  p.text(name, 7, 6.05, 1.15, 6.2, '#23384f', 'bold', 'sans-serif');
  p.rect(0, mh - 0.5, mw, mh, SAND);
}

// ---------------------------------------------------------------------------
// Murs coupe-feu, réclames, fresques
// ---------------------------------------------------------------------------

function brandwand(p: FacadeBrush, wall: string, brick: boolean, ad: readonly [string, string, string, string] | null, seed: number): void {
  const { mw, mh } = p;
  if (brick) bricks(p, wall, seed);
  else plaster(p, wall, seed);
  const spots = ad ? [[1.5, 1.4], [8.5, 1.4], [1.5, 13.2], [8.5, 13.2]] : [[2, 1.4], [5, 1.4], [8, 1.4], [2, 5.2], [5, 5.2], [8, 5.2], [2, 9], [5, 9], [8, 9], [2, 12.6], [5, 12.6], [8, 12.6]];
  for (const [i, [x, y]] of spots.entries()) win(p, x, y, 1.1, 1.8, STONE, i === 4);
  if (ad) {
    p.rect(0.8, 4.3, 9.2, 12.2, STONE);
    p.rect(1, 4.5, 9, 12, ad[3]);
    p.text(ad[0], 5, 10.6, 1.5, 7.2, '#fff0c4', 'bold', 'Georgia, serif');
    p.text(ad[1], 5, 8.3, 2.1, 7.2, '#ffffff', 'bold', 'Georgia, serif');
    p.text(ad[2], 5, 5.7, 0.9, 7.2, '#ffe08a', 'italic', 'Georgia, serif');
    p.rect(1.6, 6.7, 8.4, 6.82, '#ffe08a');
  }
  p.rect(0, mh - 0.4, mw, mh, STONE);
}

type Pts = ReadonlyArray<number>;
/** Pinceau de fresque : grands aplats, cernés ou non. */
class Mural {
  constructor(
    private readonly p: FacadeBrush,
    private readonly k: number,
  ) {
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

const PM = 16;

/** Fresque 1 — une mouette file avec un sandwich au poisson. */
function muralMoewe(p: FacadeBrush): void {
  const c = new Mural(p, PM);
  p.rect(0, 0, 12, 16, '#3f9cc0');
  c.oval(9, 12.8, 1.7, 1.7, '#ffe27a');
  for (const [x, y] of [[2.6, 13.8], [6, 14.6]]) for (const d of [-0.8, 0, 0.8]) c.oval(x + d, y, 0.85, 0.5, '#ffffff');
  c.poly([0, 0, 12, 0, 12, 2.6, 9, 3.4, 6, 2.4, 3, 3.4, 0, 2.6], '#23566f');
  c.poly([0, 0, 12, 0, 12, 1.4, 9, 2, 6, 1.2, 3, 2, 0, 1.4], '#2f7a94');
  c.poly([5, 8.6, 0.6, 13.4, 1.4, 10.6, 3.4, 7.8], '#dfe8ec', 0.14);
  c.poly([6.4, 8.8, 8.6, 14, 9.4, 11.4, 8.2, 8], '#dfe8ec', 0.14);
  c.poly([0.6, 13.4, 1.4, 10.6, 2.2, 11.6], INK);
  c.poly([8.6, 14, 9.4, 11.4, 8.4, 12.2], INK);
  c.oval(5.6, 7.8, 3, 1.7, '#ffffff', 0.16, 0.12);
  c.oval(8.6, 8.6, 1.3, 1.2, '#ffffff', 0.16);
  c.oval(9, 8.9, 0.2, 0.24, INK);
  c.poly([9.7, 8.9, 11.4, 8.2, 9.6, 7.9], '#f2a82a', 0.12);
  c.oval(10.2, 6.6, 1.5, 0.45, '#d98a3a', 0.12);
  c.oval(10.2, 7, 1.7, 0.24, '#7cbf4a');
  c.oval(10.2, 7.2, 1.7, 0.28, '#b8ccd8', 0.08);
  c.oval(10.2, 7.65, 1.5, 0.45, '#e8a850', 0.12);
  for (const x of [4.6, 5.8]) c.line([x, 6.3, x - 0.4, 5.6, x - 1, 5.2], 0.2, '#f2a82a');
  p.text('MOIN MOIN', 6, 3.9, 1.6, 10, '#ffffff', 'bold', 'sans-serif');
  c.frame();
}

/** Fresque 2 — un poulpe au bonnet de marin sert le café à huit bras. */
function muralKrake(p: FacadeBrush): void {
  const c = new Mural(p, PM);
  p.rect(0, 0, 12, 16, '#f6cf6a');
  for (let k = 0; k < 10; k += 2) c.poly([6, 8, -8 + k * 3, 18, -5 + k * 3, 18], '#f8dc92');
  p.rect(0, 0, 12, 3, '#2f7f8f');
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) c.line([6 + s * (0.6 + i * 0.5), 6, 6 + s * (2 + i), 5.4 - i * 0.5, 6 + s * (2.4 + i * 0.95), 3 + i * 1.7], 0.72 - i * 0.06, i % 2 ? '#d8503a' : '#e8644a');
  c.oval(6, 8.8, 2.9, 3.2, '#e8644a', 0.16);
  for (const s of [-1, 1]) {
    c.oval(6 + s * 1.05, 8.9, 0.7, 0.85, '#ffffff', 0.1);
    c.oval(6 + s * 0.95, 8.8, 0.3, 0.4, INK);
  }
  c.line([4.8, 7.2, 6, 6.2, 7.2, 7.2], 0.18);
  c.poly([3.6, 11, 8.4, 11, 8, 12.6, 4, 12.6], '#ffffff', 0.14);
  c.oval(6, 12.7, 2.4, 0.7, '#ffffff', 0.14);
  p.rect(3.7, 11, 8.3, 11.5, '#23384f');
  for (const [x, y] of [[1.2, 8.6], [10.8, 8.6], [2, 5.2], [10, 5.2]]) {
    c.poly([x - 0.6, y + 0.9, x + 0.6, y + 0.9, x + 0.45, y, x - 0.45, y], '#ffffff', 0.1);
    c.oval(x, y + 0.9, 0.6, 0.18, '#6a3f22', 0.08);
  }
  p.text('KAFFEE FÜR ALLE', 6, 14.5, 1.2, 10.4, '#8a2a1e', 'bold', 'sans-serif');
  c.frame();
}

/** Fresque 3 — un phare rayé, voilier de papier et grandes vagues. */
function muralLeuchtturm(p: FacadeBrush): void {
  const c = new Mural(p, PM);
  p.rect(0, 0, 12, 16, '#23486f');
  const rand = mulberry32(8);
  for (let k = 0; k < 24; k++) c.oval(rand() * 12, 6 + rand() * 9.6, 0.09, 0.09, '#ffffff');
  c.poly([4.2, 12.6, 12, 15.6, 12, 11, 4.2, 12], '#ffe08a');
  c.poly([2.2, 3, 5.8, 3, 5, 11.4, 3, 11.4], '#f7f1e2', 0.14);
  for (const y of [4, 6.6, 9.2]) c.poly([2.4 + (y - 4) * 0.09, y, 5.6 - (y - 4) * 0.09, y, 5.48 - (y - 4) * 0.09, y + 1.3, 2.52 + (y - 4) * 0.09, y + 1.3], '#d8343a');
  c.poly([2.6, 11.4, 5.4, 11.4, 5.4, 11.8, 2.6, 11.8], INK);
  c.poly([3.1, 11.8, 4.9, 11.8, 4.9, 13.2, 3.1, 13.2], '#ffe08a', 0.12);
  c.poly([2.8, 13.2, 5.2, 13.2, 4, 14.6], '#d8343a', 0.12);
  c.poly([0, 0, 12, 0, 12, 3.6, 9.5, 5, 7, 3.4, 4.5, 4.4, 2, 3, 0, 4.2], '#2f9aa8', 0.12);
  c.poly([0, 0, 12, 0, 12, 2, 9, 3, 6, 1.8, 3, 2.8, 0, 1.8], '#7fd0d0');
  c.poly([7.2, 5, 11.4, 5, 10.6, 3.9, 8, 3.9], '#ffffff', 0.12);
  c.poly([9.3, 5, 9.3, 8.4, 7.4, 5], '#fff3d8', 0.12);
  c.poly([9.3, 5, 9.3, 8.4, 11.2, 5], '#f2b84a', 0.12);
  c.frame();
}

// ---------------------------------------------------------------------------
// Toits, drapeaux, enseignes
// ---------------------------------------------------------------------------

function tiles(p: FacadeBrush, dormers: boolean): void {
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

/** Couverture de cuivre à joints debout, coulures de patine, lucarnes. */
function kupfer(p: FacadeBrush): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, '#eef6f0');
  const rand = mulberry32(12);
  for (let k = 0; k < 34; k++) {
    const x = rand() * mw;
    const y = rand() * mh;
    p.rect(x, y - rand() * 3, x + 0.2 + rand() * 0.6, y, k % 3 ? 'rgba(30,90,76,0.16)' : 'rgba(255,255,255,0.4)');
  }
  for (let x = 0; x < mw; x += 0.75) {
    p.rect(x, 0, x + 0.08, mh, 'rgba(20,70,60,0.42)');
    p.rect(x + 0.08, 0, x + 0.16, mh, 'rgba(255,255,255,0.5)');
  }
  for (let y = 1.9; y < mh; y += 2.2) p.rect(0, y, mw, y + 0.07, 'rgba(20,70,60,0.3)');
  for (const cx of [2, 7]) {
    p.arch(cx - 0.8, 1, cx + 0.8, 3, '#dfeae2');
    p.arch(cx - 0.55, 1.1, cx + 0.55, 2.7, GLASS);
    p.rect(cx - 0.05, 1.1, cx + 0.05, 2.6, '#f4efe2');
  }
}

const sign = (text: string, bg: string, fg: string): AtlasCell =>
  cell(6, 1.5, 24, (p) => {
    p.rect(0, 0, 6, 1.5, fg);
    p.rect(0.12, 0.12, 5.88, 1.38, bg);
    p.text(text, 3, 0.74, 1.06, 5.3, fg, 'bold', 'Georgia, serif');
  });

const TEE = ['#3f7a5a', '#c89a4a', '#8a3a2a', '#f3ead4', '#2f6f9e'];
const BROT = ['#d9a04a', '#b8742e', '#f0d49a', '#8a5226'];
const BUNT = ['#e2572b', '#3f9a5a', '#f2c200', '#3f7fb0', '#f3ead4'];
const FISCH = ['#b8ccd8', '#8fa9bc', '#e88a5a', '#ffffff', '#5f8fae'];

const SP: ReadonlyArray<Speicher> = [
  { wall: '#b9533a', trim: SAND, seed: 1, door: GREEN, luken: [6.5], wins: [1.35, 3.2, 9.8, 11.65], piers: [0.3, 4.75, 8.25, 12.7], name: 'BLOCK N · TEE & GEWÜRZE', glaze: '#4f9a86' },
  { wall: '#a8432f', trim: '#e8c890', seed: 2, door: '#2f5f7a', luken: [], wins: [1.5, 3.2, 5.6, 7.4, 9.8, 11.5], piers: [0.3, 4.4, 8.6, 12.7], arches: [[2.35, 1.6], [6.5, 1.65], [10.65, 1.6]], glaze: '#3f8a9a' },
  { wall: '#c2624a', trim: '#f1dfb8', seed: 3, door: '#7a2f28', luken: [2.5, 10.5], wins: [5.1, 6.5, 7.9], piers: [0.3, 4.2, 8.8, 12.7], glaze: '#d8a04a' },
  { wall: '#94392d', trim: SAND, seed: 4, door: '#3a6a4f', luken: [4.4], wins: [1.5, 7.3, 9.4, 11.5], piers: [0.3, 2.8, 6, 12.7], name: 'KAFFEELAGER 9', glaze: '#5fa38f' },
];

const CELLS: Record<string, AtlasCell> = {
  speicherN: cell(13, 21, 15, (p) => speicher(p, SP[0])),
  speicherB: cell(13, 21, 15, (p) => speicher(p, SP[1])),
  speicherL: cell(13, 21, 15, (p) => speicher(p, SP[2])),
  speicherK: cell(13, 21, 15, (p) => speicher(p, SP[3])),
  giebelRot: cell(8, 8, 16, (p) => giebel(p, '#b9533a', SAND, GREEN, 5)),
  giebelDunkel: cell(8, 8, 16, (p) => giebel(p, '#9c3e2f', '#e8c890', '#2f5f7a', 6)),
  kaufRot: cell(KAUF.w, KAUF.h, 16, (p) => kaufhaus(p, { wall: '#b4513a', trim: STONE, brick: true, seed: 11, door: GREEN, shop: ['#24504a', 'TEEKONTOR', TEE] })),
  kaufWeiss: cell(KAUF.w, KAUF.h, 16, (p) => kaufhaus(p, { wall: '#f6f1e4', trim: '#d8c49a', seed: 12, door: '#7a2f28', shop: ['#23486f', 'SEEKARTEN', BUNT] })),
  kaufGelb: cell(KAUF.w, KAUF.h, 16, (p) => kaufhaus(p, { wall: '#f2cf7e', trim: STONE, seed: 13, door: '#2f5f7a' })),
  kaufFach: cell(KAUF.w, KAUF.h, 16, (p) => kaufhaus(p, { wall: '#f4e8cc', trim: '#fffaf0', timber: true, seed: 14, door: GREEN, shop: ['#6a3a22', 'BACKSTUBE', BROT] })),
  kaufGruen: cell(KAUF.w, KAUF.h, 16, (p) => kaufhaus(p, { wall: '#a9cbb8', trim: STONE, seed: 15, door: '#8a3a2a' })),
  kaufDunkel: cell(KAUF.w, KAUF.h, 16, (p) => kaufhaus(p, { wall: '#8f3b2e', trim: SAND, brick: true, seed: 16, door: '#23486f', shop: ['#a8382e', 'LABSKAUS', FISCH] })),
  hafenTuerkis: cell(9, 17, 15, (p) => hafenhaus(p, { wall: '#7cc4c0', accent: '#d8503a', seed: 21, shop: ['#23566f', 'FISCHKÜCHE', FISCH] })),
  hafenRosa: cell(9, 17, 15, (p) => hafenhaus(p, { wall: '#f2a898', accent: '#2f7a94', seed: 22, art: 'wellen' })),
  hafenGelb: cell(9, 17, 15, (p) => hafenhaus(p, { wall: '#f6cc5c', accent: '#b8382e', seed: 23, shop: ['#2f6f5a', 'KAFFEE LUV & LEE', BROT] })),
  hafenBlau: cell(9, 17, 15, (p) => hafenhaus(p, { wall: '#6fa8d0', accent: '#f2c53d', seed: 24, art: 'fische' })),
  hafenCreme: cell(9, 17, 15, (p) => hafenhaus(p, { wall: '#f6ead0', accent: '#2f8a8a', seed: 25, shop: ['#7a3f6a', 'SEEMANNSGARN', BUNT] })),
  hafenRot: cell(9, 17, 15, (p) => hafenhaus(p, { wall: '#d8674a', accent: '#ffffff', seed: 26, art: 'anker' })),
  kontor1: cell(12, 18, 14, (p) => kontor(p, '#a24a38', 31)),
  kontor2: cell(12, 18, 14, (p) => kontor(p, '#bb6a50', 32)),
  cityKlinker: cell(12, 14.4, 14, (p) => hafencity(p, '#b8664c', '#f3ead6', true, 41)),
  cityWeiss: cell(12, 14.4, 14, (p) => hafencity(p, '#f4f2ea', '#d8dcd8', false, 42)),
  citySand: cell(12, 14.4, 14, (p) => hafencity(p, '#e4c898', '#fffaf0', false, 43)),
  cityBase: cell(12, 4.6, 14, hafencityBase),
  buehneKoralle: cell(14, 14, 15, (p) => buehne(p, { wall: '#e8604e', accent: '#ffe27a', name: 'KORALLE', sub: 'DAS THEATER FÜR GROSS UND KLEIN', seed: 51, motif: 'rideau' })),
  buehneNord: cell(14, 14, 15, (p) => buehne(p, { wall: '#3a4f9a', accent: '#5fe0e8', name: 'NORDLICHT', sub: 'KINO · HEUTE: DER FLIEGENDE HERING', seed: 52, motif: 'etoiles' })),
  buehneSwing: cell(14, 14, 15, (p) => buehne(p, { wall: '#2f9a8c', accent: '#ffd24a', name: 'SWINGHAFEN', sub: 'TANZTEE AB 15 UHR', seed: 53, motif: 'notes' })),
  buehneSonne: cell(14, 14, 15, (p) => buehne(p, { wall: '#f0a030', accent: '#e8503a', name: 'SONNENDECK', sub: 'MUSICAL · DIE KLABAUTERBANDE', seed: 54, motif: 'soleil' })),
  buehnePuppen: cell(14, 14, 15, (p) => buehne(p, { wall: '#8a5ab0', accent: '#ff9ac0', name: 'PUPPENKISTE 7', sub: 'KASPER UND DER KNURRHAHN', seed: 55, motif: 'damier' })),
  buehneWelle: cell(14, 14, 15, (p) => buehne(p, { wall: '#c8487a', accent: '#ffc0d8', name: 'FLUTWELLE', sub: 'KONZERT · DIE MATROSENPOPS', seed: 56, motif: 'vagues' })),
  schuppen50: cell(14, 8, 14, (p) => schuppen(p, '#b0563e', '#2f7a6a', 'SCHUPPEN 12', 61)),
  schuppen51: cell(14, 8, 14, (p) => schuppen(p, '#9c4634', '#2f5f9e', 'BANANENHALLE', 62)),
  wandZiegel: cell(10, 16, 13, (p) => brandwand(p, '#ab4f3a', true, null, 71)),
  wandPutz: cell(10, 16, 13, (p) => brandwand(p, '#f0e0ba', false, null, 72)),
  werbungTee: cell(10, 16, 15, (p) => brandwand(p, '#b4573f', true, ['TEE', 'STURMFLUT', 'zieht wie die Elbe', '#24504a'], 73)),
  freskeMoewe: cell(12, 16, PM, muralMoewe),
  freskeKrake: cell(12, 16, PM, muralKrake),
  freskeTurm: cell(12, 16, PM, muralLeuchtturm),
  ziegel: cell(9, 3.6, 14, (p) => tiles(p, false)),
  gauben: cell(9, 3.6, 14, (p) => tiles(p, true)),
  kupfer: cell(9, 7, 14, kupfer),
  arkaden: cell(12, 11.4, 14, (p) => {
    plaster(p, '#fbf6e8', 81);
    for (const x of [2, 6, 10]) {
      p.arch(x - 1.6, 0, x + 1.6, 4.9, '#dccfae');
      p.arch(x - 1.35, 0, x + 1.35, 4.6, '#5a4a40');
      p.rect(x - 1, 0.5, x + 1, 3.2, WARM);
      p.rect(x - 1, 0.5, x + 1, 1, '#8a5a36');
      p.rect(x - 1.35, 3.3, x + 1.35, 3.75, x === 6 ? '#b8382e' : GREEN);
    }
    p.rect(0, 5.3, 12, 5.65, '#dccfae');
    for (const x of [1, 3, 5, 7, 9, 11]) for (const [y, h] of [[6.3, 2], [9, 1.5]] as const) win(p, x, y, 0.95, h, '#e4d8ba', (x + y) % 5 < 0.6);
    p.rect(0, 10.95, 12, 11.4, '#dccfae');
  }),
  bogen: cell(1.6, 3.6, 22, (p) => {
    p.rect(0, 0, 1.6, 3.6, '#d8c49a');
    p.arch(0.2, 0.2, 1.4, 3.3, GLASS);
    p.rect(0.2, 1.3, 1.4, 2.5, SKY);
    p.rect(0.76, 0.2, 0.84, 3.2, STONE);
    for (const y of [1.2, 2.2]) p.rect(0.2, y, 1.4, y + 0.08, STONE);
  }),
  elbtunnel: cell(15, 3.8, 18, (p) => {
    p.rect(0, 0, 15, 3.8, '#2f7f8f');
    p.rect(0.25, 0.25, 14.75, 3.55, '#f6ead0');
    p.rect(0.4, 0.4, 14.6, 3.4, '#2f7f8f');
    p.text('ELBTUNNEL', 7.5, 2.2, 2, 13, '#fff3cf', 'bold', 'Georgia, serif');
    for (let x = 0.8; x < 14; x += 1.2) p.arch(x, 0.55, x + 0.9, 1.05, '#7fd0d0');
  }),
  flaggeHH: cell(3, 2, 20, (p) => {
    p.rect(0, 0, 3, 2, '#d8202c');
    p.rect(0.85, 0.35, 2.15, 0.95, '#ffffff');
    for (const [x, h] of [[0.8, 1.35], [1.32, 1.65], [1.84, 1.35]]) p.rect(x, 0.35, x + 0.36, h, '#ffffff');
    p.arch(1.33, 0.35, 1.67, 0.8, '#d8202c');
  }),
  flaggeD: cell(3, 2, 14, (p) => ['#f2c200', '#d2232a', '#1c1c1f'].forEach((c, i) => p.rect(0, (i * 2) / 3, 3, ((i + 1) * 2) / 3, c))),
  fischbrot: sign('FISCHBRÖTCHEN', '#b8232c', '#fff3cf'),
  fischmarkt: sign('FISCHMARKT', '#23566f', '#ffe27a'),
  rundfahrt: sign('HAFENRUNDFAHRT', '#f6ead0', '#23486f'),
  franz: sign('FRANZBRÖTCHEN', '#7a4a22', '#ffe9b8'),
  eis: sign('EIS', '#e8588a', '#ffffff'),
  brezeln: sign('WAFFELN', '#7a4a22', '#ffe9b8'),
  halt: sign('ANLEGER 3', '#f2c200', '#23292e'),
};

export const hambourgAtlas = (): FacadeAtlas => createFacadeAtlas(CELLS, 1536);

/** Teinte des murs nus (différences de hauteur, flancs de toit). */
export const WALLS: Readonly<Record<string, number>> = {
  speicherN: 0xb9533a, speicherB: 0xa8432f, speicherL: 0xc2624a, speicherK: 0x94392d,
  kaufRot: 0xb4513a, kaufWeiss: 0xf6f1e4, kaufGelb: 0xf2cf7e, kaufFach: 0xf4e8cc, kaufGruen: 0xa9cbb8, kaufDunkel: 0x8f3b2e,
  hafenTuerkis: 0x7cc4c0, hafenRosa: 0xf2a898, hafenGelb: 0xf6cc5c, hafenBlau: 0x6fa8d0, hafenCreme: 0xf6ead0, hafenRot: 0xd8674a,
  kontor1: 0xa24a38, kontor2: 0xbb6a50, cityKlinker: 0xb8664c, cityWeiss: 0xf4f2ea, citySand: 0xe4c898,
  buehneKoralle: 0xe8604e, buehneNord: 0x3a4f9a, buehneSwing: 0x2f9a8c, buehneSonne: 0xf0a030, buehnePuppen: 0x8a5ab0, buehneWelle: 0xc8487a,
  schuppen50: 0xb0563e, schuppen51: 0x9c4634,
};

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

export interface TownStyle extends BlockStyle {
  h: readonly [number, number];
  /** Toit des rangées : à brisis, à deux pans parallèles à la rue, ou pignon sur rue. */
  top: 'brisis' | 'faitage' | 'pignon' | 'plat';
  /** Tranche répétée en hauteur au-dessus d'un socle. */
  tier?: { h: number; base: string; baseH: number };
}

const SLATE = [0x66717d, 0x73808c];
const TILE = [0xb8583a, 0xa84e36, 0xc46a48];
/** Cuivre vert-de-gris. */
export const COPPER = [0x7cc0a6, 0x6fb39c, 0x88c8b0];
const TINTS = [0xffffff, 0xfffaf0, 0xf8f2e8];
const style = (facades: ReadonlyArray<string>, h: readonly [number, number], top: TownStyle['top'], more: Partial<TownStyle> = {}): TownStyle => ({
  facades, bay: 9, roof: 'mansard', roofCell: 'gauben', roofColors: [...TILE, ...SLATE], roofHeight: 3.2, tints: TINTS, chimneys: 1, chimneyColor: 0xa8553c, h, top, ...more,
});

export const SPEICHER = style(['speicherN', 'speicherB', 'speicherL', 'speicherK'], [19.6, 22.4], 'faitage', { bay: 13, roofCell: 'kupfer', roofColors: COPPER, roofHeight: 5.6 });
export const KAUFLEUTE = style(['kaufRot', 'kaufWeiss', 'kaufGelb', 'kaufFach', 'kaufGruen', 'kaufDunkel'], [12.6, 14.8], 'pignon', { bay: 7.4, roofCell: 'ziegel', roofColors: [...TILE, 0x66717d, 0x7cc0a6], roofHeight: 6 });
export const HAFENSTRASSE = style(['hafenTuerkis', 'hafenRosa', 'hafenGelb', 'hafenBlau', 'hafenCreme', 'hafenRot'], [16, 18.4], 'brisis');
export const KONTOR = style(['kontor1', 'kontor2'], [17, 19], 'brisis', { bay: 12, roofColors: [0x7cc0a6, ...SLATE] });
export const HAFENCITY = style(['cityKlinker', 'cityWeiss', 'citySand'], [19, 26.2], 'plat', { bay: 13, roof: 'flat', chimneys: 0, tier: { h: 14.4, base: 'cityBase', baseH: 4.6 } });
export const REEPERBAHN = style(['buehneKoralle', 'hafenGelb', 'buehneNord', 'hafenTuerkis', 'buehneSwing', 'buehneSonne', 'hafenRosa', 'buehnePuppen', 'buehneWelle', 'hafenBlau'], [13.4, 16], 'brisis', { bay: 13 });
export const SCHUPPEN = style(['schuppen50', 'schuppen51'], [7.6, 8.8], 'faitage', { bay: 14, roofCell: 'ziegel', roofHeight: 2.8, chimneys: 0 });

export const FILL: Readonly<Record<'speicher' | 'stadt' | 'neustadt' | 'hafen', TownStyle>> = {
  speicher: { ...SPEICHER, h: [18, 21], roofHeight: 4.4, roofCell: 'kupfer' },
  stadt: { ...KONTOR, facades: ['kontor1', 'kontor2', 'kaufWeiss', 'kaufRot', 'hafenCreme'], bay: 10, h: [15, 19], chimneys: 2, roofColors: [...TILE, 0x7cc0a6, ...SLATE] },
  neustadt: { ...HAFENSTRASSE, h: [14, 18], chimneys: 2 },
  hafen: { ...SCHUPPEN, h: [7, 9], roof: 'mansard', roofColors: [...TILE, ...SLATE] },
};

// ---------------------------------------------------------------------------
// Horizon
// ---------------------------------------------------------------------------

type G = CanvasRenderingContext2D;
const pickOf = <T>(a: ReadonlyArray<T>, rand: () => number): T => a[Math.min(a.length - 1, Math.floor(rand() * a.length))];

function rowOfHouses(g: G, w: number, h: number, rand: () => number, base: number, amp: number, walls: ReadonlyArray<string>, roofs: ReadonlyArray<string>, glass: string): void {
  for (let x = 0; x < w; ) {
    const bw = Math.min(w - x, 16 + rand() * 22);
    const y = h - base - (rand() - 0.5) * amp;
    g.fillStyle = pickOf(roofs, rand);
    g.beginPath();
    g.moveTo(x - 1, y + 1);
    if (rand() < 0.4) g.lineTo(x + bw / 2, y - 13);
    else {
      g.lineTo(x + 3, y - 8);
      g.lineTo(x + bw - 3, y - 8);
    }
    g.lineTo(x + bw + 1, y + 1);
    g.fill();
    g.fillStyle = pickOf(walls, rand);
    g.fillRect(x, y, bw + 1, h);
    g.fillStyle = glass;
    for (let yy = y + 4; yy < h; yy += 7.5) for (let xx = x + 3; xx < x + bw - 3; xx += 5.4) g.fillRect(xx, yy, 2.4, 4.3);
    x += bw;
  }
}

/** Clocher hanséatique : fût de brique, flèche de cuivre très effilée. */
function kirche(g: G, x: number, h: number, tower: number, point: number, w: number, body: string, top: string): void {
  g.fillStyle = body;
  g.fillRect(x - w / 2, h - tower, w, tower);
  g.fillStyle = top;
  g.beginPath();
  g.moveTo(x - w / 2 - 1.5, h - tower + 1);
  g.quadraticCurveTo(x - 1.5, h - tower - point * 0.3, x, h - tower - point);
  g.quadraticCurveTo(x + 1.5, h - tower - point * 0.3, x + w / 2 + 1.5, h - tower + 1);
  g.fill();
  g.fillStyle = '#f0e2b8';
  g.beginPath();
  g.arc(x, h - tower + 7, w * 0.26, 0, 7);
  g.fill();
}

/** Portique à conteneurs, flèche levée ou baissée. */
function kran(g: G, x: number, h: number, H: number, dir: 1 | -1, up: boolean, color: string): void {
  g.strokeStyle = color;
  g.lineWidth = 2.6;
  g.beginPath();
  for (const d of [-9, 9]) {
    g.moveTo(x + d, h);
    g.lineTo(x + d, h - H);
  }
  g.moveTo(x - 9, h - H * 0.45);
  g.lineTo(x + 9, h - H * 0.45);
  g.moveTo(x - dir * 24, h - H);
  g.lineTo(x + dir * 9, h - H);
  if (up) g.lineTo(x + dir * 24, h - H - 26);
  else g.lineTo(x + dir * 48, h - H);
  g.moveTo(x + dir * 9, h - H);
  g.lineTo(x, h - H - 16);
  g.lineTo(x - dir * 22, h - H);
  g.stroke();
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(x, h - H - 16);
  g.lineTo(up ? x + dir * 22 : x + dir * 42, up ? h - H - 24 : h - H);
  g.stroke();
}

function frachter(g: G, x: number, h: number, w: number, hull: string, rand: () => number): void {
  g.fillStyle = hull;
  g.beginPath();
  g.moveTo(x, h - 32);
  g.lineTo(x + w, h - 34);
  g.lineTo(x + w - 8, h);
  g.lineTo(x + 4, h);
  g.fill();
  for (let u = x + 26; u < x + w - 14; u += 11) for (let k = 0, n = 2 + Math.floor(rand() * 4); k < n; k++) {
    g.fillStyle = pickOf(['#d98a76', '#7fa6c8', '#e0b478', '#8fb79a', '#c4c8cc'], rand);
    g.fillRect(u, h - 39 - k * 6, 10, 5.4);
  }
  g.fillStyle = '#eef1f2';
  g.fillRect(x + 6, h - 64, 15, 34);
  g.fillStyle = '#7f93a2';
  g.fillRect(x + 7, h - 60, 13, 3);
}

function windrad(g: G, x: number, y: number, r: number, a: number): void {
  g.strokeStyle = '#eef3f5';
  g.lineWidth = 1.7;
  g.beginPath();
  g.moveTo(x, 200);
  g.lineTo(x, y);
  for (let k = 0; k < 3; k++) {
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a + k * 2.094) * r, y + Math.sin(a + k * 2.094) * r);
  }
  g.stroke();
}

/** Au loin : éoliennes, portiques, cargos, tour de télévision ; plus près : clochers de cuivre et toits de brique. */
export const HAMBOURG_SKYLINE: ReadonlyArray<SkylineLayer> = [
  {
    radius: 760,
    y0: -14,
    y1: 104,
    repeat: 2,
    paint: (g, w, h, rand) => {
      g.fillStyle = '#a9bdb8';
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, h - 42 - 5 * Math.sin((x / w) * Math.PI * 6) - 2 * Math.sin((x / w) * Math.PI * 14 + 1));
      g.lineTo(w, h);
      g.fill();
      for (const [x, y, r, a] of [[90, 44, 17, 0.3], [140, 54, 15, 1.1], [196, 40, 18, 0.8], [1330, 48, 16, 0.2], [1388, 42, 18, 1.4]] as const) windrad(g, x, y, r, a);
      // tour de télévision
      g.fillStyle = '#93a5b0';
      g.beginPath();
      g.moveTo(752, h);
      g.lineTo(757, 18);
      g.lineTo(761, 18);
      g.lineTo(766, h);
      g.fill();
      g.fillRect(745, 46, 28, 5);
      g.fillRect(748, 38, 22, 5);
      g.fillRect(758, 2, 2, 20);
      for (const [x, H, d, up, c] of [[330, 84, 1, false, '#7f9fbe'], [392, 84, 1, true, '#7f9fbe'], [448, 88, 1, false, '#d0907e'], [980, 84, -1, false, '#d0907e'], [1044, 84, -1, true, '#7f9fbe'], [1106, 90, -1, false, '#7f9fbe'], [1700, 86, 1, true, '#d0907e'], [1764, 86, 1, false, '#7f9fbe']] as const) kran(g, x, h, H, d, up, c);
      frachter(g, 520, h, 190, '#7d8fa6', rand);
      frachter(g, 1170, h, 150, '#b07f74', rand);
      frachter(g, 1810, h, 170, '#7f9a90', rand);
      kirche(g, 1500, h, 70, 40, 11, '#c09a8a', '#8fbcac');
      kirche(g, 1600, h, 64, 44, 10, '#b8a292', '#93b8ac');
      rowOfHouses(g, w, h, rand, 34, 10, ['#cfa596', '#d9bfa6', '#c4c9c6', '#c49484', '#e0d6c0'], ['#8fbcac', '#a3acb4', '#b8897a'], '#98a2ac');
    },
  },
  {
    radius: 600,
    y0: -14,
    y1: 62,
    repeat: 3,
    paint: (g, w, h, rand) => {
      kirche(g, 250, h, 74, 50, 16, '#b0604a', '#6fb09a');
      kirche(g, 800, h, 80, 44, 18, '#c0725a', '#5fa38f');
      kirche(g, 1430, h, 72, 52, 15, '#a85a46', '#7cb8a4');
      kran(g, 540, h, 88, 1, true, '#3f7fb8');
      kran(g, 1130, h, 86, -1, false, '#d8604a');
      kran(g, 1210, h, 86, -1, true, '#d8604a');
      for (const [x, bw] of [[1720, 120], [1850, 96]] as const) {
        // entrepôts à pignons
        g.fillStyle = '#b4583f';
        g.fillRect(x, h - 76, bw, 80);
        for (let u = x; u < x + bw - 10; u += 24) {
          g.beginPath();
          g.moveTo(u, h - 76);
          g.lineTo(u + 12, h - 96);
          g.lineTo(u + 24, h - 76);
          g.fill();
        }
        g.fillStyle = '#5f4a4a';
        for (let yy = h - 70; yy < h; yy += 9) for (let u = x + 4; u < x + bw - 4; u += 7) g.fillRect(u, yy, 3, 5.4);
      }
      rowOfHouses(g, w, h, rand, 54, 16, ['#b9583f', '#c87258', '#f0e4c8', '#a04a38', '#e8c078', '#8fc4c0', '#d8967e'], ['#6fb09a', '#b5583f', '#74808c', '#7cbca6'], '#5f6a74');
    },
  },
];
