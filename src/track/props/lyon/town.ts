/**
 * Lyon — « la ville de fond » : façades peintes par le code (immeubles de la Presqu'île à lambrequins, maisons Renaissance
 * du Vieux-Lyon, bouchons à rideaux à carreaux, hautes fenêtres des canuts, fresque en trompe-l'œil, maisons de
 * Fourvière), pignons, tuiles, pierre dorée, enseignes inventées, styles de rangées et horizon. Outils : props/common/.
 *
 * Chaque cellule se peint deux fois avec la même recette (`Ink`) : couleurs de jour, puis, pour la Fête des Lumières, un
 * atlas jumeau tout noir où brillent surtout les lumignons des rebords, puis quelques fenêtres et vitrines tamisées (carte
 * émissive, aucun draw call de plus). Les projections animées sont dans fete.ts.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const STONE = '#f1e4c8';
const DORE = '#dcb878';
const SHADE = 'rgba(92,62,40,0.4)';
const GLASS = '#3a4650';
const IRON = '#2c3034';
const WOOD = '#6f4630';
/** Fenêtres et vitrines de nuit : tamisées, elles laissent la vedette aux lumignons. */
const WARM = ['#7a5426', '#6e451c', '#80683a', '#6a3f1c'] as const;
/** Part des fenêtres éclairées (0..1). */
export const LIT_WINDOWS = 0.2;
/** Verres des lumignons : rouge, bleu, vert, jaune, violet. */
export const LUMIGNONS = [0xff2438, 0x2a74ff, 0x22e060, 0xffc81e, 0xae3cff] as const;
/** Écart (m) entre deux lumignons d'un rebord. */
const SILL_STEP = 0.52;
type P2 = readonly [number, number];

/** Pinceau de jour ou de nuit : de nuit, seuls `glow` et `text` laissent une trace. */
class Ink {
  readonly mw: number;
  readonly mh: number;
  constructor(
    private readonly p: FacadeBrush,
    readonly night: boolean,
  ) {
    this.mw = p.mw;
    this.mh = p.mh;
    if (night) p.rect(0, 0, p.mw, p.mh, '#000000');
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: string): void {
    if (!this.night) this.p.rect(x0, y0, x1, y1, c);
  }
  arch(x0: number, y0: number, x1: number, y1: number, c: string): void {
    if (!this.night) this.p.arch(x0, y0, x1, y1, c);
  }
  poly(pts: ReadonlyArray<P2>, c: string): void {
    if (this.night) return;
    const { g } = this.p;
    g.fillStyle = c;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(this.p.X(x), this.p.Y(y)) : g.moveTo(this.p.X(x), this.p.Y(y))));
    g.fill();
  }
  disc(cx: number, cy: number, r: number, c: string, ry = r): void {
    if (this.night) return;
    const { g } = this.p;
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(this.p.X(cx), this.p.Y(cy), this.p.X(r) - this.p.X(0), Math.abs(this.p.Y(ry) - this.p.Y(0)), 0, 0, Math.PI * 2);
    g.fill();
  }
  /** Lumière, de nuit seulement. */
  glow(x0: number, y0: number, x1: number, y1: number, c: string): void {
    if (this.night) this.p.rect(x0, y0, x1, y1, c);
  }
  /** Rangée de lumignons sur un rebord de fenêtre, de nuit seulement. */
  sill(x0: number, x1: number, y: number): void {
    if (!this.night) return;
    const { g } = this.p;
    const n = Math.max(2, Math.round((x1 - x0) / SILL_STEP));
    const r = this.p.X(0.42) - this.p.X(0);
    for (let i = 0; i < n; i++) {
      const c = `#${LUMIGNONS[(i + Math.round(x0 * 3 + y * 2)) % 5].toString(16).padStart(6, '0')}`;
      const [x, z] = [this.p.X(x0 + ((x1 - x0) * (i + 0.5)) / n), this.p.Y(y + 0.18)];
      g.fillStyle = c;
      g.globalAlpha = 0.3;
      g.beginPath();
      g.arc(x, z, r, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      g.beginPath();
      g.arc(x, z, r * 0.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  text(s: string, cx: number, y: number, h: number, maxW: number, c: string, font = 'bold', family = 'serif'): void {
    this.p.text(s, cx, y, h, maxW, c, font, family);
  }
  /** Projection de couleur sur tout le mur, de nuit (dégradé doux). */
  wash(a: string, b: string): void {
    if (!this.night) return;
    const { g } = this.p;
    const q = g.createLinearGradient(this.p.X(0), this.p.Y(0), this.p.X(this.mw), this.p.Y(this.mh));
    q.addColorStop(0, a);
    q.addColorStop(1, b);
    g.fillStyle = q;
    g.fillRect(this.p.X(0), this.p.Y(this.mh), this.p.X(this.mw) - this.p.X(0), this.p.Y(0) - this.p.Y(this.mh));
  }
}

function plaster(p: Ink, wall: string, seed: number): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, wall);
  const rand = mulberry32(seed);
  for (let k = 0; k < 24; k++) {
    const x = rand() * mw;
    const y = rand() * mh;
    p.rect(x, y, x + 0.4 + rand() * 1.8, y + 0.25 + rand() * 1.2, k % 2 ? 'rgba(255,246,222,0.14)' : 'rgba(110,58,30,0.07)');
  }
  p.rect(0, 0, 0.05, mh, 'rgba(80,50,30,0.35)');
}

interface Win {
  shutter?: string;
  bloom?: string;
  /** Meneau et traverse de pierre (Renaissance). */
  cross?: boolean;
  /** Lambrequin de métal ajouré, signature des immeubles lyonnais. */
  lambrequin?: string;
  frame?: string;
  rail?: boolean;
  /** Petits carreaux (ateliers de canuts). */
  panes?: boolean;
}

/** Fenêtre : base `y`, largeur `w`, hauteur `h`. De nuit, une sur cinq est éclairée ; toutes portent des lumignons. */
function win(p: Ink, cx: number, y: number, w: number, h: number, rand: () => number, o: Win = {}): void {
  const f = o.frame ?? STONE;
  const [a, b] = [cx - w / 2, cx + w / 2];
  const lit = rand();
  p.rect(a - 0.16, y - 0.14, b + 0.16, y + h + 0.18, f);
  p.rect(a, y, b, y + h, GLASS);
  p.rect(a, y + h * 0.48, b, y + h, 'rgba(160,190,208,0.4)');
  if (rand() < 0.5) for (const x of [a, b - w * 0.24]) p.rect(x, y, x + w * 0.24, y + h, 'rgba(250,240,216,0.72)'); // rideaux
  if (lit < LIT_WINDOWS) {
    p.glow(a, y, b, y + h, WARM[Math.floor(lit * 20) % 4]);
    p.glow(cx - 0.05, y, cx + 0.05, y + h, '#000000');
    p.glow(a, y + h * 0.62, b, y + h * 0.62 + 0.09, '#000000');
  }
  p.sill(a - 0.1, b + 0.1, y);
  if (o.cross) {
    p.rect(cx - 0.1, y, cx + 0.1, y + h, f);
    p.rect(a, y + h * 0.6, b, y + h * 0.6 + 0.17, f);
    p.rect(a - 0.26, y + h + 0.16, b + 0.26, y + h + 0.34, f);
    p.rect(a - 0.26, y + h + 0.08, b + 0.26, y + h + 0.16, SHADE);
  } else {
    p.rect(cx - 0.04, y, cx + 0.04, y + h, '#f4ecda');
    if (o.panes) for (let q = 0.45; q < h; q += 0.45) p.rect(a, y + q, b, y + q + 0.05, '#f4ecda');
    else p.rect(a, y + h * 0.7, b, y + h * 0.7 + 0.07, '#f4ecda');
  }
  if (o.shutter)
    for (const [l, r] of [[a - w * 0.55, a - 0.04], [b + 0.04, b + w * 0.55]] as const) {
      p.rect(l, y - 0.04, r, y + h + 0.04, o.shutter);
      for (let q = 0.1; q < h; q += 0.24) p.rect(l + 0.05, y + q, r - 0.05, y + q + 0.08, 'rgba(0,0,0,0.22)');
    }
  if (o.lambrequin) {
    p.rect(a - 0.05, y + h - 0.32, b + 0.05, y + h + 0.05, o.lambrequin);
    for (let q = a; q < b - 0.05; q += 0.2) p.disc(q + 0.1, y + h - 0.34, 0.1, o.lambrequin);
  }
  if (o.rail) {
    for (let q = a - 0.1; q < b + 0.1; q += 0.15) p.rect(q, y - 0.05, q + 0.05, y + 0.72, IRON);
    p.rect(a - 0.14, y + 0.68, b + 0.14, y + 0.77, IRON);
  }
  if (o.bloom) {
    p.rect(a - 0.1, y - 0.08, b + 0.1, y + 0.2, '#4f7d3a');
    for (let q = 0; q < w; q += 0.2) p.rect(a + q, y + 0.08, a + q + 0.13, y + 0.34, o.bloom);
  }
}

function door(p: Ink, cx: number, w: number, h: number, wood: string): void {
  p.arch(cx - w / 2 - 0.24, 0, cx + w / 2 + 0.24, h + 0.24, STONE);
  p.arch(cx - w / 2, 0, cx + w / 2, h, wood);
  p.rect(cx - 0.035, 0, cx + 0.035, h * 0.72, 'rgba(0,0,0,0.4)');
  p.rect(cx - w * 0.36, h * 0.72, cx + w * 0.36, h * 0.72 + 0.3, GLASS);
  p.glow(cx - w * 0.36, h * 0.72, cx + w * 0.36, h * 0.72 + 0.3, WARM[0]);
}

/** Porte de traboule : voûte profonde, cour claire et escalier à vis au fond. */
function passage(p: Ink, cx: number, w: number, h: number): void {
  p.arch(cx - w / 2 - 0.35, 0, cx + w / 2 + 0.35, h + 0.35, DORE);
  p.arch(cx - w / 2, 0, cx + w / 2, h, '#33261e');
  p.arch(cx - w * 0.28, 0, cx + w * 0.28, h * 0.68, '#f0c07a');
  p.glow(cx - w * 0.28, 0, cx + w * 0.28, h * 0.62, WARM[1]);
  for (let k = 0; k < 4; k++) p.rect(cx - w * 0.26 + k * w * 0.08, k * 0.3, cx + w * 0.28, k * 0.3 + 0.12, '#a9784a');
}

/** Boutique : devanture de bois, bandeau d'enseigne, vitrine garnie. */
function shop(p: Ink, x0: number, x1: number, color: string, name: string, seed: number, h = 3.2): void {
  p.rect(x0, 0, x1, h, color);
  p.rect(x0 + 0.1, h - 0.86, x1 - 0.1, h - 0.1, 'rgba(0,0,0,0.26)');
  p.rect(x0, h, x1, h + 0.14, STONE);
  const rand = mulberry32(seed);
  const xd = x1 - 1.2;
  p.rect(x0 + 0.2, 0.55, xd - 0.12, h - 1, '#ffe2aa');
  p.glow(x0 + 0.2, 0.55, xd - 0.12, h - 1, WARM[2]);
  p.rect(x0 + 0.2, 0.55, xd - 0.12, 0.98, '#8a5f3e');
  for (let x = x0 + 0.3; x < xd - 0.4; x += 0.36) p.rect(x, 0.98, x + 0.28, 1.2 + rand() * 0.6, ['#c8443c', '#e8a0b0', '#4f7d9a', '#e9c06c', '#6a8a4a'][Math.floor(rand() * 5)]);
  p.rect(xd, 0.05, x1 - 0.18, h - 1, '#46505a');
  p.rect(xd + 0.1, 0.7, x1 - 0.28, h - 1.1, 'rgba(255,226,170,0.6)');
  p.glow(xd + 0.1, 0.7, x1 - 0.28, h - 1.1, WARM[1]);
  p.sill(x0 + 0.3, x1 - 0.3, h + 0.14);
  p.text(name, (x0 + x1) / 2, h - 0.47, 0.6, x1 - x0 - 0.4, '#fff1cc');
}

/** Devanture de bouchon : bois rouge, rideaux à carreaux à mi-vitre, ardoise du jour. */
function bouchonFront(p: Ink, x0: number, x1: number, wood: string, name: string, h = 3.2): void {
  p.rect(x0, 0, x1, h, wood);
  p.rect(x0, h, x1, h + 0.16, STONE);
  p.rect(x0 + 0.12, h - 0.9, x1 - 0.12, h - 0.1, '#f7ecd0');
  p.glow(x0 + 0.12, h - 0.9, x1 - 0.12, h - 0.1, '#5a3a18');
  const xm = (x0 + x1) / 2;
  for (const [a, b] of [[x0 + 0.25, xm - 0.7], [xm + 0.7, x1 - 0.25]] as const) {
    p.rect(a, 0.75, b, h - 1.05, '#ffd58c');
    p.glow(a, 0.75, b, h - 1.05, WARM[0]);
    for (let i = 0, x = a; x < b - 0.01; x += 0.2, i++)
      for (let j = 0; j < 4; j++) {
        const c = (i + j) % 2 ? '#ffffff' : '#c8202f';
        p.rect(x, 0.75 + j * 0.2, Math.min(b, x + 0.2), 0.95 + j * 0.2, c);
        p.glow(x, 0.75 + j * 0.2, Math.min(b, x + 0.2), 0.95 + j * 0.2, (i + j) % 2 ? '#80623a' : '#6a1410');
      }
    p.rect(a, 1.55, b, 1.6, '#c9a13a');
  }
  p.rect(xm - 0.5, 0.05, xm + 0.5, h - 1.05, '#4b2219');
  p.rect(xm - 0.35, 0.95, xm + 0.35, h - 1.2, '#ffd58c');
  p.glow(xm - 0.35, 0.95, xm + 0.35, h - 1.2, WARM[1]);
  p.text(name, xm, h - 0.5, 0.62, x1 - x0 - 0.5, p.night ? '#ffd27a' : '#8e1b24', 'bold italic');
}

type Shop = readonly [color: string, name: string];

/** Immeuble de la Presqu'île : 10 × 18 m, trois travées, cinq niveaux, lambrequins et garde-corps de fonte. */
function presqu(p: Ink, wall: string, seed: number, trim: string, s?: Shop, shutter?: string): void {
  plaster(p, wall, seed);
  const rand = mulberry32(seed * 17);
  p.rect(0, 0, 10, 3.9, 'rgba(255,248,230,0.35)');
  for (let y = 0.65; y < 3.8; y += 0.65) p.rect(0, y, 10, y + 0.06, 'rgba(110,80,50,0.28)');
  if (s) {
    shop(p, 0.35, 7.3, s[0], s[1], seed, 3.4);
    door(p, 8.65, 1.4, 2.9, WOOD);
  } else {
    for (const x of [1.8, 8.2]) {
      p.arch(x - 1.15, 0, x + 1.15, 3.3, STONE);
      p.arch(x - 0.9, 0, x + 0.9, 3.05, '#5b6670');
      p.glow(x - 0.9, 0.4, x + 0.9, 2.2, WARM[3]);
    }
    door(p, 5, 1.6, 3.1, WOOD);
  }
  p.rect(0, 3.9, 10, 4.2, STONE);
  p.rect(0, 3.78, 10, 3.9, SHADE);
  for (const [i, [y, h]] of ([[4.75, 2.35], [7.95, 2.15], [10.95, 1.95], [13.7, 1.6]] as const).entries())
    for (const x of [1.8, 5, 8.2]) win(p, x, y, 1.15, h, rand, { lambrequin: trim, rail: i < 3, shutter: i > 1 ? shutter : undefined });
  p.rect(0, 7.35, 10, 7.5, STONE);
  p.rect(0, 16.1, 10, 16.3, SHADE);
  for (let x = 0.15; x < 10; x += 0.55) p.rect(x, 16.2, x + 0.26, 16.6, STONE);
  p.rect(0, 16.6, 10, 18, STONE);
  p.rect(0, 17.2, 10, 17.3, SHADE);
}

/** Maison Renaissance du Vieux-Lyon : 7,5 × 13 m, croisées de pierre, enduits vifs ; commerce, bouchon ou traboule. */
function saint(p: Ink, wall: string, seed: number, o: { shop?: Shop; bouchon?: Shop; traboule?: boolean; bloom?: string; gallery?: boolean }): void {
  plaster(p, wall, seed);
  const rand = mulberry32(seed * 29);
  if (o.bouchon) bouchonFront(p, 0.3, 7.2, o.bouchon[0], o.bouchon[1]);
  else if (o.shop) shop(p, 0.3, 7.2, o.shop[0], o.shop[1], seed);
  else {
    if (o.traboule) passage(p, 2.1, 1.9, 3);
    else door(p, 1.9, 1.4, 2.7, ['#4f6b4a', '#7a3a2a', '#34566e'][seed % 3]);
    p.arch(3.9, 0, 6.9, 3, DORE);
    p.arch(4.15, 0.5, 6.65, 2.8, GLASS);
    p.glow(4.15, 0.5, 6.65, 2, WARM[2]);
  }
  for (const [f, y] of [4.05, 7.1, 10].entries()) {
    p.rect(0, y - 0.4, 7.5, y - 0.24, DORE);
    if (o.gallery && f < 2)
      for (let i = 0; i < 3; i++) {
        p.arch(0.45 + i * 2.3, y - 0.2, 2.45 + i * 2.3, y + 2.35, DORE);
        p.arch(0.65 + i * 2.3, y + 0.5, 2.25 + i * 2.3, y + 2.15, '#4a382c');
        if ((i + f) % 3 === 0) p.glow(0.65 + i * 2.3, y + 0.5, 2.25 + i * 2.3, y + 1.6, WARM[(i + f) % 4]);
        p.sill(0.65 + i * 2.3, 2.25 + i * 2.3, y + 0.5);
      }
    else for (const [i, x] of [1.95, 5.55].entries()) win(p, x, y, 1.45, f === 2 ? 1.45 : 1.95, rand, { cross: true, frame: DORE, bloom: o.bloom && (i + f) % 2 === 0 ? o.bloom : undefined });
  }
  p.rect(0, 12.2, 7.5, 12.4, SHADE);
  p.rect(0, 12.4, 7.5, 13, '#a5633c');
  for (let x = 0.1; x < 7.5; x += 0.5) p.rect(x, 12.25, x + 0.2, 12.7, '#7a4a30');
}

/** Immeuble de canuts : 9 × 18 m, fenêtres démesurées pour les métiers à tisser, presque pas de mur. */
function canut(p: Ink, wall: string, seed: number, s?: Shop): void {
  plaster(p, wall, seed);
  const rand = mulberry32(seed * 7);
  if (s) shop(p, 0.4, 6.4, s[0], s[1], seed, 3.3);
  else for (const x of [1.6, 4.6]) {
    p.arch(x - 0.9, 0, x + 0.9, 2.9, STONE);
    p.arch(x - 0.7, 0, x + 0.7, 2.7, '#56616a');
  }
  passage(p, 7.7, 1.4, 2.8);
  p.rect(0, 3.6, 9, 3.8, STONE);
  for (const y of [4.3, 7.85, 11.4, 14.7]) for (const x of [1.6, 4.5, 7.4]) win(p, x, y, 1.35, y > 14 ? 2.2 : 2.85, rand, { panes: true, frame: '#f3e6cc' });
  p.rect(0, 17.3, 9, 18, STONE);
  p.rect(0, 17.15, 9, 17.3, SHADE);
}

/** Immeuble bourgeois de la rive gauche : 10 × 20 m. */
function gauche(p: Ink, wall: string, seed: number, s?: Shop): void {
  plaster(p, wall, seed);
  const rand = mulberry32(seed * 11);
  for (let y = 0.7; y < 4; y += 0.7) p.rect(0, y, 10, y + 0.06, 'rgba(90,80,64,0.28)');
  if (s) shop(p, 0.4, 7.2, s[0], s[1], seed, 3.4);
  else for (const x of [1.8, 5]) win(p, x, 0.8, 1.4, 2.4, rand);
  door(p, 8.6, 1.5, 3, '#3f5a4c');
  for (const [i, y] of [4.8, 8.1, 11.2, 14.2, 17].entries()) for (const x of [1.8, 5, 8.2]) win(p, x, y, 1.2, i === 4 ? 1.3 : 2.1, rand, { rail: i < 4 });
  for (const y of [4.55, 14]) {
    p.rect(0.2, y - 0.3, 9.8, y - 0.05, STONE);
    for (let q = 0.3; q < 9.8; q += 0.2) p.rect(q, y - 0.05, q + 0.06, y + 0.8, IRON);
    p.rect(0.2, y + 0.75, 9.8, y + 0.85, IRON);
  }
  p.rect(0, 18.9, 10, 20, STONE);
  p.rect(0, 18.75, 10, 18.9, SHADE);
}

/**
 * Fresque en trompe-l'œil (sujet inventé) : l'escalier d'une cour qui n'existe pas, un métier à tisser qui déroule sa soie
 * de fenêtre en fenêtre, un chat, un funiculaire de carton. 16 × 18 m.
 */
function fresque(p: Ink): void {
  plaster(p, '#efcf9a', 91);
  p.wash('#1a1238', '#3a1a30');
  const rand = mulberry32(92);
  // ciel et collines peints dans l'arche centrale
  p.arch(4.6, 0, 11.4, 13.4, DORE);
  p.arch(5.1, 0, 10.9, 12.9, '#8fcbe8');
  p.glow(5.1, 0, 10.9, 10, '#1f5a86');
  p.disc(9.4, 10.6, 0.8, '#fff0b0');
  p.disc(6.2, 5.4, 2.6, '#7fa85a', 2);
  p.disc(9.8, 5, 2.4, '#6a9450', 1.8);
  p.rect(5.1, 0, 10.9, 5, '#7fa85a');
  // escalier en perspective
  for (let k = 0; k < 12; k++) {
    const y = k * 0.5;
    const w = 2.8 - k * 0.15;
    p.rect(8 - w, y, 8 + w, y + 0.28, k % 2 ? '#f7ead0' : '#e6d2aa');
    p.rect(8 - w, y + 0.28, 8 + w, y + 0.5, '#bd9a66');
    p.glow(8 - w, y, 8 + w, y + 0.2, '#e0a050');
  }
  // ruban de soie
  const silk = ['#d8344a', '#f2b632', '#3f8fc8'];
  for (let q = 0; q < 60; q++) {
    const x = 0.6 + q * 0.25;
    const y = 14.6 + Math.sin(q * 0.32) * 1.1;
    for (let k = 0; k < 3; k++) {
      p.rect(x, y + k * 0.42, x + 0.27, y + k * 0.42 + 0.44, silk[k]);
      p.glow(x, y + k * 0.42, x + 0.27, y + k * 0.42 + 0.44, silk[k]);
    }
  }
  for (const x of [2.3, 13.7]) {
    for (const [i, y] of [4.6, 8.4, 11.6].entries()) win(p, x, y, 1.7, i === 2 ? 1.6 : 2.4, rand, { rail: i < 2, bloom: i === 1 ? '#e0489a' : undefined, shutter: '#4f7a8c' });
  }
  shop(p, 0.4, 4.2, '#2f6b5a', 'LE FIL DE SOIE', 93, 3.3);
  shop(p, 11.8, 15.6, '#8a3a54', 'FAUX-SEMBLANTS', 94, 3.3);
  // chat noir sur la corniche
  p.disc(6, 13.7, 0.5, '#26222a', 0.36);
  p.disc(6.45, 14.1, 0.27, '#26222a');
  p.poly([[6.25, 14.25], [6.35, 14.55], [6.45, 14.3]], '#26222a');
  p.poly([[6.48, 14.3], [6.6, 14.55], [6.68, 14.2]], '#26222a');
  p.rect(5.3, 13.7, 5.6, 13.8, '#26222a');
  p.rect(0, 17.2, 16, 18, STONE);
}

/** Maison de Fourvière : 8 × 8 m, volets, treille, jardin d'hiver selon la graine. */
function colline(p: Ink, wall: string, shutter: string, seed: number): void {
  plaster(p, wall, seed);
  const rand = mulberry32(seed * 5);
  p.rect(0, 0, 8, 0.9, '#cdb083');
  door(p, 4, 1.3, 2.5, shutter);
  for (const x of [1.6, 6.4]) win(p, x, 0.95, 1.05, 1.6, rand, { shutter, bloom: '#d8343a' });
  p.rect(0, 3.6, 8, 3.78, STONE);
  for (const x of [1.6, 4, 6.4]) win(p, x, 4.5, 1, 1.75, rand, { shutter });
  for (let k = 0; k < 70; k++) {
    const y = rand() * 6;
    const x = (seed % 2 ? 0.1 : 6.9) + rand() * 0.9;
    p.rect(x, y, x + 0.36, y + 0.3, ['#4f7d3a', '#6a9a48', '#5a8a40', '#9a5ab0'][k % 4]);
  }
  p.rect(0, 7.3, 8, 7.45, SHADE);
  p.rect(0, 7.45, 8, 8, '#a5633c');
}

function gable(p: Ink, wall: string, ad: boolean, seed: number): void {
  plaster(p, wall, seed);
  const rand = mulberry32(seed);
  for (const [x, y] of ad ? [[1.2, 9.4], [1.2, 1.6]] : [[2.2, 1.4], [6.6, 4.4], [2.2, 4.4], [6.6, 7.6], [2.2, 7.6]]) win(p, x, y, 0.85, 1.4, rand, { shutter: '#5f7f78' });
  if (!ad) return;
  p.rect(2.3, 3, 8.4, 9.6, '#c8502e');
  p.rect(2.5, 3.2, 8.2, 9.4, '#f3dfb0');
  p.glow(2.5, 3.2, 8.2, 9.4, '#2a1a0c');
  p.text('BUGNES', 5.35, 8.4, 1.2, 5, '#a8321f', 'bold', 'sans-serif');
  p.text('DU GONE', 5.35, 7.2, 1, 4.6, '#c8781e', 'bold', 'sans-serif');
  for (const [x, y] of [[4, 5], [5.4, 4.6], [6.7, 5.1], [5, 5.7]] as const) {
    p.disc(x, y, 0.75, '#e0a24a', 0.42);
    p.disc(x, y + 0.08, 0.5, '#f8e8c0', 0.22);
  }
}

function tiles(p: Ink): void {
  p.rect(0, 0, 6, 3, '#f8e6da');
  for (let x = 0; x < 6; x += 0.3) {
    p.rect(x, 0, x + 0.11, 3, 'rgba(96,34,14,0.34)');
    p.rect(x + 0.17, 0, x + 0.24, 3, 'rgba(255,255,255,0.36)');
  }
  const rand = mulberry32(5);
  for (let k = 0; k < 60; k++) {
    const x = Math.floor(rand() * 20) * 0.3;
    const y = Math.floor(rand() * 7) * 0.42;
    p.rect(x, y, x + 0.3, y + 0.42, ['rgba(96,34,14,0.2)', 'rgba(255,226,176,0.4)', 'rgba(200,110,64,0.28)'][k % 3]);
  }
  for (let y = 0; y < 3; y += 0.42) p.rect(0, y, 6, y + 0.06, 'rgba(96,34,14,0.22)');
}

function masonry(p: Ink, base: string, a: string, b: string, foot: boolean): void {
  p.rect(0, 0, 8, 4, base);
  const rand = mulberry32(8);
  for (let y = 0, r = 0; y < 4; y += 0.5, r++)
    for (let x = -0.5 * (r % 2); x < 8; ) {
      const w = 0.7 + rand() * 0.7;
      p.rect(x + 0.03, y + 0.03, x + w - 0.03, y + 0.47, rand() < 0.5 ? a : b);
      x += w;
    }
  if (!foot) return;
  for (let k = 0; k < 46; k++) {
    const x = rand() * 8;
    const y = 4 - rand() * rand() * 3.4;
    p.rect(x, y - 0.3, x + 0.42, y, ['#5f8a42', '#4f7a38', '#7aa050'][k % 3]);
  }
}

/** Nappe à carreaux rouges et blancs. */
function gingham(p: Ink): void {
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    p.rect(i / 6, j / 6, (i + 1) / 6, (j + 1) / 6, i % 2 && j % 2 ? '#c8202f' : i % 2 || j % 2 ? '#e88a8e' : '#fffaf0');
    p.glow(i / 6, j / 6, (i + 1) / 6, (j + 1) / 6, i % 2 && j % 2 ? '#4a0c0c' : '#4a3220');
  }
}

/** Couleur de mur de chaque façade : pignons, murs mitoyens. */
export const WALLS: Readonly<Record<string, number>> = {
  presquOcre: 0xe6bd80, presquRose: 0xf0b4aa, presquBeige: 0xf4e9d0, presquCreme: 0xf7eed6, presquSaumon: 0xe99f84, presquSable: 0xe9d3a4,
  bouchonRouge: 0xe2a05a, bouchonVert: 0xe59a86, saintSafran: 0xecbf62, saintRose: 0xe39b8f, saintBrique: 0xc9744f, saintGalerie: 0xf0d49a, saintOrange: 0xdc8a4e, saintSoie: 0xeab08f,
  canutOcre: 0xe2b277, canutRose: 0xe0a893, canutPaille: 0xead2a0, fresque: 0xefcf9a,
  gaucheSable: 0xeedfbe, gaucheRose: 0xe8b8a4, gauchePierre: 0xf3ecdc,
  collineOcre: 0xecc588, collineRose: 0xe9b09c, collineCreme: 0xf4e6c8, pignon: 0xe6c195, pignonPub: 0xe0b48a,
};
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

type Recipe = Omit<AtlasCell, 'paint'> & { paint(p: Ink): void };
const cell = (w: number, h: number, mw: number, mh: number, paint: (p: Ink) => void): Recipe => ({ w, h, mw, mh, paint });
const P = (k: string, seed: number, trim: string, s?: Shop, shutter?: string): Recipe => cell(188, 324, 10, 18, (p) => presqu(p, hex(WALLS[k]), seed, trim, s, shutter));
const S = (k: string, seed: number, o: Parameters<typeof saint>[3]): Recipe => cell(180, 304, 7.5, 13, (p) => saint(p, hex(WALLS[k]), seed, o));
const C = (k: string, seed: number, s?: Shop): Recipe => cell(166, 324, 9, 18, (p) => canut(p, hex(WALLS[k]), seed, s));
const G = (k: string, seed: number, s?: Shop): Recipe => cell(160, 310, 10, 20, (p) => gauche(p, hex(WALLS[k]), seed, s));
const M = (k: string, shutter: string, seed: number): Recipe => cell(160, 160, 8, 8, (p) => colline(p, hex(WALLS[k]), shutter, seed));
const sign = (text: string, bg: string, fg: string): Recipe =>
  cell(250, 44, 7, 1.2, (p) => {
    p.rect(0, 0, 7, 1.2, fg);
    p.rect(0.08, 0.08, 6.92, 1.12, bg);
    p.glow(0.08, 0.08, 6.92, 1.12, '#24140a');
    p.text(text, 3.5, 0.6, 0.72, 6.5, fg);
  });

const CELLS: Record<string, Recipe> = {
  presquOcre: P('presquOcre', 1, '#6f7f86', ['#2f5f6b', 'LIBRAIRIE DES GONES']),
  presquRose: P('presquRose', 2, '#f3ead6', ['#7a2f45', 'SOIERIE BOBINOT'], '#8fa39a'),
  presquBeige: P('presquBeige', 3, '#7d7468', undefined, '#9aa88f'),
  presquCreme: P('presquCreme', 4, '#5f7484', ['#c0567a', 'PRALINES & FOLIES']),
  presquSaumon: P('presquSaumon', 5, '#f3ead6', ['#3f5f3a', 'CAFÉ DU LION ASSIS']),
  presquSable: P('presquSable', 6, '#6a5f56', undefined, '#7f95a0'),
  bouchonRouge: S('bouchonRouge', 11, { bouchon: ['#8e1b24', 'La Mère Tablier'], bloom: '#d8343a' }),
  bouchonVert: S('bouchonVert', 12, { bouchon: ['#2f5a40', 'Au Pot Bien Plein'], bloom: '#f2c53d' }),
  saintSafran: S('saintSafran', 13, { traboule: true, bloom: '#d8343a' }),
  saintRose: S('saintRose', 14, { shop: ['#34566e', 'MARIONNETTES'] }),
  saintBrique: S('saintBrique', 15, { bouchon: ['#a8431f', 'La Quenelle Joyeuse'] }),
  saintGalerie: S('saintGalerie', 16, { traboule: true, gallery: true }),
  saintOrange: S('saintOrange', 17, { bloom: '#e0489a' }),
  saintSoie: S('saintSoie', 18, { shop: ['#6a3a5a', 'BUGNES CHAUDES'] }),
  canutOcre: C('canutOcre', 21, ['#4a5f7a', 'ATELIER NAVETTE']),
  canutRose: C('canutRose', 22),
  canutPaille: C('canutPaille', 23, ['#7a3f2a', 'LE GROS CAILLOU']),
  fresque: cell(288, 324, 16, 18, fresque),
  gaucheSable: G('gaucheSable', 31, ['#3f5f7a', 'VÉLOS DU RHÔNE']),
  gaucheRose: G('gaucheRose', 32),
  gauchePierre: G('gauchePierre', 33, ['#8a4a2a', 'BRASSERIE DES QUAIS']),
  collineOcre: M('collineOcre', '#4f7a5a', 41),
  collineRose: M('collineRose', '#5f7f98', 42),
  collineCreme: M('collineCreme', '#9a4f3a', 43),
  pignon: cell(160, 213, 9, 12, (p) => gable(p, hex(WALLS.pignon), false, 51)),
  pignonPub: cell(160, 213, 9, 12, (p) => gable(p, hex(WALLS.pignonPub), true, 52)),
  tuiles: cell(168, 84, 6, 3, tiles),
  doree: cell(192, 96, 8, 4, (p) => masonry(p, '#a98a58', '#dcb878', '#cda768', false)),
  lierre: cell(192, 96, 8, 4, (p) => masonry(p, '#a08a62', '#d3b888', '#c4a878', true)),
  nappe: cell(48, 48, 1, 1, gingham),
  ensFuni: sign('FUNICULAIRE', '#8e1b24', '#fff1cc'),
  ensGuignol: sign('THÉÂTRE DU GONE DE BOIS', '#7d1d4f', '#ffd76a'),
  ensMarche: sign('MARCHÉ DU QUAI', '#2f5f4a', '#fff1cc'),
  ensGuinguette: sign('LA GUINGUETTE QUI PENCHE', '#1f5f86', '#ffe9b0'),
  ensPot: sign('LE POT ET LA QUENELLE', '#f7ecd0', '#8e1b24'),
};

const SIZE = 1536;
const paintAll = (night: boolean): Record<string, AtlasCell> => Object.fromEntries(Object.entries(CELLS).map(([k, c]) => [k, { ...c, paint: (p: FacadeBrush) => c.paint(new Ink(p, night)) }]));

export const lyonAtlas = (): FacadeAtlas => createFacadeAtlas(paintAll(false), SIZE);

/** Atlas jumeau de la nuit (mêmes emplacements) : noir, fenêtres et vitrines allumées. Nul sans DOM. */
export function lyonNightTexture(): THREE.Texture | null {
  const a = createFacadeAtlas(paintAll(true), SIZE);
  if (!a.texture) return null;
  // la cellule blanche des outils communs (murs unis) ne doit pas briller
  const [u0, , , v1] = a.uv('white');
  const g = (a.texture.image as HTMLCanvasElement).getContext('2d');
  if (g) {
    g.fillStyle = '#000000';
    g.fillRect(Math.round(u0 * SIZE) - 12, Math.round((1 - v1) * SIZE) - 12, 32, 32);
  }
  return a.texture;
}

/** Noms des façades peintes de l'atlas (motifs de la Fête des Lumières). */
export const CELL_NAMES: ReadonlyArray<string> = Object.keys(CELLS);

/** Rebord de fenêtre : bornes et hauteur (m, coin bas gauche de la façade peinte). */
export interface Sill {
  x0: number;
  x1: number;
  y: number;
}

/** Relève les rebords au lieu de peindre : la même recette donne la place exacte des lumignons en volume. */
class SillFinder extends Ink {
  readonly found: Sill[] = [];
  constructor(mw: number, mh: number) {
    super({ mw, mh, rect: () => undefined } as unknown as FacadeBrush, true);
  }
  override glow(): void {}
  override text(): void {}
  override wash(): void {}
  override sill(x0: number, x1: number, y: number): void {
    this.found.push({ x0, x1, y });
  }
}

/** Rebords de fenêtre d'une façade peinte, avec ses dimensions peintes (m). */
export function facadeSills(cell: string): { mw: number; mh: number; sills: ReadonlyArray<Sill> } {
  const { mw, mh, paint } = CELLS[cell];
  const s = new SillFinder(mw, mh);
  paint(s);
  return { mw, mh, sills: s.found };
}

export interface TownStyle {
  facades: ReadonlyArray<string>;
  /** Largeur visée d'une maison, hauteurs, toit à deux pans, profondeur (m). */
  bay: number;
  h: readonly [number, number];
  roof: number;
  depth: number;
  /** Part des emplacements laissés en jardin (0..1). */
  garden: number;
}

export const PRESQU: TownStyle = { facades: ['presquOcre', 'presquRose', 'presquBeige', 'presquCreme', 'presquSaumon', 'presquSable'], bay: 10, h: [15.5, 19], roof: 2.2, depth: 11, garden: 0 };
export const VIEUX: TownStyle = {
  facades: ['bouchonRouge', 'saintSafran', 'saintRose', 'bouchonVert', 'saintGalerie', 'saintBrique', 'saintOrange', 'saintSoie'],
  bay: 7.8, h: [11.5, 14.8], roof: 2.1, depth: 9.5, garden: 0,
};
export const CANUTS: TownStyle = { facades: ['canutOcre', 'canutRose', 'canutPaille'], bay: 9.5, h: [15.5, 19], roof: 1.8, depth: 10, garden: 0 };
export const GAUCHE: TownStyle = { facades: ['gaucheSable', 'gaucheRose', 'gauchePierre', 'presquCreme'], bay: 10.5, h: [17, 21.5], roof: 2.2, depth: 12, garden: 0 };
export const COLLINE: TownStyle = { facades: ['collineOcre', 'collineRose', 'collineCreme'], bay: 9, h: [6.6, 9], roof: 2, depth: 8.5, garden: 0.2 };

export const TILES = [0xc0603a, 0xb5502e, 0xcf6d42, 0xbb5a36, 0xd27a4e] as const;
export const TINTS = [0xffffff, 0xfff5e6, 0xffeedd, 0xf6ecdc, 0xfffaf0] as const;

// ---------------------------------------------------------------------------
// Horizon : monts du Lyonnais, Alpes pâles à l'est, toits de tuiles tout autour
// ---------------------------------------------------------------------------

function roofs(g: CanvasRenderingContext2D, w: number, h: number, rand: () => number, walls: ReadonlyArray<string>, tile: ReadonlyArray<string>, base: number, dark: string): void {
  for (let x = 0; x < w; ) {
    const bw = Math.min(w - x, 20 + rand() * 34);
    const y = h - base - rand() * 34;
    g.fillStyle = tile[Math.floor(rand() * tile.length)];
    g.beginPath();
    g.moveTo(x - 1, y + 1);
    g.lineTo(x + 5, y - 7);
    g.lineTo(x + bw - 5, y - 7);
    g.lineTo(x + bw + 1, y + 1);
    g.fill();
    if (rand() < 0.5) g.fillRect(x + bw * 0.6, y - 13, 4, 8);
    g.fillStyle = walls[Math.floor(rand() * walls.length)];
    g.fillRect(x, y, bw + 1, h);
    g.fillStyle = dark;
    for (let yy = y + 5; yy < h; yy += 10) for (let xx = x + 4; xx < x + bw - 4; xx += 8) g.fillRect(xx, yy, 3.2, 6);
    x += bw;
  }
}

/** Couches de l'horizon ; `night` : silhouettes bleu nuit piquées de fenêtres. */
export const lyonSkyline = (night: boolean): ReadonlyArray<SkylineLayer> => [
  {
    radius: 740, y0: -10, y1: 130, repeat: 1,
    paint: (g, w, h) => {
      for (let x = 0; x < w; x += 2) {
        const a = (x / w) * Math.PI * 2;
        const hills = 34 + 12 * Math.sin(a * 3 + 1) + 7 * Math.sin(a * 7) + 4 * Math.sin(a * 13 + 2);
        const alps = Math.max(0, Math.cos(a)) * (36 + 16 * Math.abs(Math.sin(a * 21)) + 9 * Math.abs(Math.sin(a * 47 + 1)));
        if (alps > hills * 0.4) {
          g.fillStyle = night ? '#1b2444' : '#dfe4ea';
          g.fillRect(x, h - hills * 0.5 - alps, 2, h);
        }
        g.fillStyle = night ? '#121a36' : '#a9bda6';
        g.fillRect(x, h - hills, 2, hills);
      }
    },
  },
  {
    radius: 560, y0: -8, y1: 44, repeat: 3,
    paint: (g, w, h, rand) => {
      if (!night) return roofs(g, w, h, rand, ['#ecd3ae', '#e4bd9a', '#f0e0c2', '#dfb08a'], ['#c0704a', '#b5623e', '#cb7d56'], 50, '#8d7d6e');
      roofs(g, w, h, rand, ['#1c2240', '#20264a', '#181e3a'], ['#141a34', '#181e3c'], 50, '#10142a');
      const glass = ['#8a6a3a', '#d83a4a', '#3a78e0', '#30b85a', '#e0b030', '#9a48d8'];
      for (let k = 0; k < 620; k++) {
        g.fillStyle = glass[k % 6];
        g.fillRect(Math.floor(rand() * w), h - 3 - Math.floor(rand() * 44), 3, 3);
      }
    },
  },
];
