/**
 * Bruxelles — « la ville peinte » : façades par quartier (maisons de guildes dorées, brique à redents, Art nouveau,
 * maisons de maître, ville haute néoclassique, bureaux du quartier européen), galeries, pignons à fresques et à
 * réclames, tapis de fleurs, drapeaux, enseignes, toits, styles d'îlots et silhouettes de l'horizon.
 * Enseignes, réclames et personnages de fresques : tous inventés. Outils : src/track/props/common/.
 */
import { mulberry32 } from '../../TrackBuilder';
import type { BlockStyle } from '../common/cityBlocks';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const STONE = '#f1e8d4';
const STONE_SHADE = 'rgba(96,76,48,0.42)';
const GLASS = '#35424e';
const SKY = 'rgba(168,194,212,0.34)';
const GOLD = '#eec14c';
const GOLD_DEEP = '#b98a24';
const IRON = '#1d2826';
const WARM = '#ffd894';
const INK = '#17171c';

/** Pixels par mètre des façades. */
const PX = 20;
const cell = (mw: number, mh: number, paint: (p: FacadeBrush) => void, k = PX): AtlasCell => ({ w: Math.round(mw * k), h: Math.round(mh * k), mw, mh, paint });

// ---------------------------------------------------------------------------
// Motifs
// ---------------------------------------------------------------------------

function bricks(p: FacadeBrush, base: string, seed: number, y1 = p.mh): void {
  p.rect(0, 0, p.mw, y1, base);
  const rand = mulberry32(seed);
  for (let y = 0.28; y < y1; y += 0.28) p.rect(0, y, p.mw, y + 0.045, 'rgba(255,232,200,0.2)');
  for (let k = 0, n = p.mw * y1 * 1.3; k < n; k++) {
    const x = rand() * (p.mw - 0.4);
    const y = Math.floor((rand() * y1) / 0.28) * 0.28;
    p.rect(x, y + 0.045, x + 0.44, y + 0.28, k % 3 ? 'rgba(60,20,8,0.16)' : 'rgba(255,206,150,0.18)');
  }
}

function plaster(p: FacadeBrush, base: string, seed: number, y1 = p.mh): void {
  p.rect(0, 0, p.mw, y1, base);
  const rand = mulberry32(seed);
  for (let k = 0; k < 22; k++) {
    const x = rand() * p.mw;
    const y = rand() * y1;
    p.rect(x, y, x + 0.5 + rand() * 2, y + 0.3 + rand(), k % 2 ? 'rgba(255,250,232,0.13)' : 'rgba(80,60,34,0.06)');
  }
}

/** Croisée flamande : encadrement de pierre, meneau et traverse, petits bois en partie haute, reflet. */
function croisee(p: FacadeBrush, cx: number, y: number, w: number, h: number, frame = STONE, glass = GLASS): void {
  p.rect(cx - w / 2 - 0.14, y - 0.12, cx + w / 2 + 0.14, y + h + 0.16, frame);
  p.rect(cx - w / 2, y, cx + w / 2, y + h, glass);
  p.rect(cx - w / 2, y + h * 0.45, cx + w / 2, y + h, SKY);
  p.rect(cx - 0.045, y, cx + 0.045, y + h, frame);
  p.rect(cx - w / 2, y + h * 0.6, cx + w / 2, y + h * 0.6 + 0.09, frame);
  for (const s of [-1, 1]) p.rect(cx + s * w * 0.25 - 0.02, y + h * 0.6, cx + s * w * 0.25 + 0.02, y + h, frame);
  p.rect(cx - w / 2 - 0.2, y - 0.22, cx + w / 2 + 0.2, y - 0.1, frame);
}

function blooms(p: FacadeBrush, x0: number, x1: number, y: number, tone: string): void {
  p.rect(x0, y, x1, y + 0.22, '#4d7a38');
  for (let x = x0 + 0.04; x < x1 - 0.1; x += 0.23) p.rect(x, y + 0.1, x + 0.15, y + 0.32, tone);
}

function door(p: FacadeBrush, cx: number, color: string, w = 1.15, h = 2.9, frame = STONE): void {
  p.arch(cx - w / 2 - 0.22, 0, cx + w / 2 + 0.22, h + 0.24, frame);
  p.arch(cx - w / 2, 0, cx + w / 2, h, color);
  p.rect(cx - w / 2, h - 0.85, cx + w / 2, h - 0.75, frame);
  for (const s of [-1, 1]) p.rect(cx + s * w * 0.25 - w * 0.16, 0.35, cx + s * w * 0.25 + w * 0.16, h - 1.05, 'rgba(255,255,255,0.14)');
  p.rect(cx - 0.04, 1.2, cx + 0.05, 1.4, GOLD);
}

/** Devanture : bandeau à enseigne, vitrine chaude et ses étals, porte vitrée. */
function shop(p: FacadeBrush, x0: number, x1: number, h: number, color: string, name: string, goods: ReadonlyArray<string>, seed: number): void {
  p.rect(x0, 0, x1, h, color);
  p.rect(x0, h - 0.04, x1, h + 0.16, STONE);
  p.rect(x0 + 0.12, h - 0.92, x1 - 0.12, h - 0.12, 'rgba(0,0,0,0.3)');
  p.text(name, (x0 + x1) / 2, h - 0.52, 0.64, x1 - x0 - 0.5, '#ffedbd');
  const xd = x1 - 1.35;
  p.rect(x0 + 0.25, 0.62, xd - 0.15, h - 1.08, WARM);
  p.rect(x0 + 0.25, 0.62, xd - 0.15, 1.15, '#7d5634');
  const rand = mulberry32(seed);
  for (let x = x0 + 0.38; x < xd - 0.42; x += 0.38) p.rect(x, 1.15, x + 0.29, 1.4 + rand() * 0.6, goods[Math.floor(rand() * goods.length)]);
  for (const f of [1 / 3, 2 / 3]) p.rect(x0 + 0.25 + (xd - x0 - 0.4) * f - 0.035, 0.62, x0 + 0.25 + (xd - x0 - 0.4) * f + 0.035, h - 1.08, color);
  p.rect(xd, 0.08, x1 - 0.22, h - 1.08, '#4c5a5e');
  p.rect(xd + 0.12, 0.8, x1 - 0.34, h - 1.2, 'rgba(255,220,150,0.6)');
}

const FRITES = ['#f2c04a', '#d9a52e', '#c8302a', '#f7ecd0'];
const CHOCO = ['#5a3220', '#7a4a2c', '#d9b27a', '#c8436a', '#f3e6d0'];
const DENTELLE = ['#ffffff', '#efe6da', '#c9d6dc', '#f3d9df'];
const BIERES = ['#8a4a1c', '#d99a2e', '#3f6b3a', '#c9702a'];

// ---------------------------------------------------------------------------
// Maisons de guildes : 7 m × (14,5 + 5) m, pierre et or
// ---------------------------------------------------------------------------

export const GUILD_FACADE = 14.5;
export const GUILD_GABLE = 5;

function guild(p: FacadeBrush, wall: string, pil: string, name: string, seed: number): void {
  const { mw } = p;
  plaster(p, wall, seed);
  // rez-de-chaussée : arcade vitrée et enseigne dorée
  p.rect(0, 0, mw, 4, pil);
  for (const [i, cx] of [1.35, 3.5, 5.65].entries()) {
    p.arch(cx - 0.96, 0, cx + 0.96, 3.15, STONE);
    p.arch(cx - 0.78, i === 1 ? 0 : 0.75, cx + 0.78, 2.95, i === 1 ? '#5b3a22' : WARM);
    p.rect(cx - 0.03, 0, cx + 0.03, 2.9, i === 1 ? '#2f1e12' : pil);
    if (i !== 1) p.rect(cx - 0.78, 1.95, cx + 0.78, 2.03, pil);
  }
  p.rect(0.2, 3.22, mw - 0.2, 3.92, 'rgba(24,16,8,0.72)');
  p.text(name, mw / 2, 3.56, 0.52, mw - 0.9, GOLD);
  const rows = [[4.75, 2.45], [8.25, 2.25], [11.45, 1.95]] as const;
  for (const [f, [y, h]] of rows.entries()) {
    // allège à balustres dorés, fenêtres presque jointives, pilastres à chapiteaux d'or
    p.rect(0, y - 0.75, mw, y - 0.6, GOLD);
    p.rect(0, y - 0.84, mw, y - 0.75, STONE_SHADE);
    for (let x = 0.3; x < mw - 0.2; x += 0.34) p.rect(x, y - 0.56, x + 0.14, y - 0.2, f === 0 ? GOLD : pil);
    for (const cx of [1.35, 3.5, 5.65]) {
      croisee(p, cx, y, 1.4, h, f === 1 ? GOLD : STONE);
      p.rect(cx - 0.85, y + h + 0.16, cx + 0.85, y + h + 0.32, GOLD);
      p.arch(cx - 0.3, y + h + 0.3, cx + 0.3, y + h + 0.62, GOLD_DEEP);
    }
    for (const x of [0.02, 2.24, 4.38, mw - 0.4]) {
      p.rect(x, y - 0.6, x + 0.38, y + h + 0.5, pil);
      p.rect(x + 0.08, y - 0.4, x + 0.14, y + h + 0.1, 'rgba(255,255,255,0.3)');
      p.rect(x - 0.02, y + h + 0.1, x + 0.4, y + h + 0.42, GOLD);
      // statue dorée au milieu du fût
      if (f === 1 && x > 1 && x < 6) {
        p.rect(x + 0.06, y + 0.35, x + 0.32, y + 1.25, GOLD);
        p.arch(x + 0.09, y + 1.2, x + 0.29, y + 1.55, GOLD);
      }
    }
  }
  p.rect(0, 14.05, mw, 14.5, GOLD);
  for (let x = 0.08; x < mw; x += 0.36) p.rect(x, 13.86, x + 0.2, 14.1, GOLD_DEEP);
  // pignon : grande baie, médaillon, consoles
  croisee(p, mw / 2, 15.2, 1.5, 1.7, GOLD);
  for (const s of [-1, 1]) {
    p.rect(mw / 2 + s * 1.25 - 0.17, 14.7, mw / 2 + s * 1.25 + 0.17, 17.3, pil);
    p.rect(mw / 2 + s * 1.25 - 0.22, 17.1, mw / 2 + s * 1.25 + 0.22, 17.4, GOLD);
    p.arch(mw / 2 + s * 2.2 - 0.42, 14.7, mw / 2 + s * 2.2 + 0.42, 15.9, GOLD);
    p.arch(mw / 2 + s * 2.2 - 0.24, 14.7, mw / 2 + s * 2.2 + 0.24, 15.6, wall);
  }
  p.rect(0, 17.4, mw, 17.62, GOLD);
  p.g.fillStyle = GOLD;
  p.g.beginPath();
  p.g.arc(p.X(mw / 2), p.Y(18.4), 0.62 * PX, 0, Math.PI * 2);
  p.g.fill();
  p.g.fillStyle = pil;
  p.g.beginPath();
  p.g.arc(p.X(mw / 2), p.Y(18.4), 0.42 * PX, 0, Math.PI * 2);
  p.g.fill();
  p.rect(0, 0, 0.05, 14, 'rgba(50,34,16,0.5)');
}

// ---------------------------------------------------------------------------
// Maisons bruxelloises : 6,4 m × (11,5 + 4,2) m
// ---------------------------------------------------------------------------

export const HOUSE_FACADE = 11.5;
export const HOUSE_GABLE = 4.2;

interface House {
  wall: string;
  brick: boolean;
  seed: number;
  shop?: readonly [string, string, ReadonlyArray<string>];
  door?: string;
  bloom?: string;
}

function house(p: FacadeBrush, o: House): void {
  const { mw } = p;
  if (o.brick) bricks(p, o.wall, o.seed);
  else plaster(p, o.wall, o.seed);
  if (o.shop) shop(p, 0.15, mw - 0.15, 3.65, o.shop[0], o.shop[1], o.shop[2], o.seed);
  else {
    p.rect(0, 0, mw, 0.75, '#8f959b');
    door(p, 1.2, o.door ?? '#2f5a4a');
    for (const cx of [3.2, 5.05]) croisee(p, cx, 1.05, 1.15, 1.95);
    p.rect(0, 3.55, mw, 3.8, STONE);
  }
  const bands = o.brick ? STONE : 'rgba(255,255,255,0.5)';
  for (const [f, [y, h]] of ([[4.55, 2.35], [8.15, 2.1]] as const).entries()) {
    p.rect(0, y + h + 0.16, mw, y + h + 0.36, bands);
    p.rect(0, y - 0.3, mw, y - 0.12, bands);
    if (o.brick) p.rect(0, y + h * 0.6, mw, y + h * 0.6 + 0.12, bands);
    for (const cx of [1.2, 3.2, 5.2]) croisee(p, cx, y, 1.12, h);
    if (o.bloom && f === 0) blooms(p, 0.55, 5.85, y - 0.12, o.bloom);
  }
  // ancres de fer
  if (o.brick) for (const x of [0.3, 2.2, 4.2, 6.1]) p.rect(x - 0.05, 7.3, x + 0.05, 7.9, '#2a2320');
  p.rect(0, 11.1, mw, 11.5, STONE);
  p.rect(0, 10.98, mw, 11.1, STONE_SHADE);
  // pignon : baie double, oculus, chaînes de pierre calées sur les redents
  for (let k = 1; k <= 5; k++) p.rect(0, HOUSE_FACADE + (HOUSE_GABLE * k) / 5 - 0.13, mw, HOUSE_FACADE + (HOUSE_GABLE * k) / 5 + 0.02, STONE);
  for (const cx of [2.45, 3.95]) croisee(p, cx, 11.85, 0.95, 1.4);
  p.arch(2.85, 13.75, 3.55, 14.7, STONE);
  p.arch(2.97, 13.85, 3.43, 14.58, GLASS);
  p.rect(0, 0, 0.05, 11.4, 'rgba(40,18,8,0.4)');
}

// ---------------------------------------------------------------------------
// Art nouveau : 6,8 m × 14 m
// ---------------------------------------------------------------------------

/** Courbe en coup de fouet, en mètres. */
function whip(p: FacadeBrush, pts: ReadonlyArray<number>, color: string, w: number): void {
  const { g } = p;
  g.strokeStyle = color;
  g.lineWidth = w * PX;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(p.X(pts[0]), p.Y(pts[1]));
  for (let i = 2; i + 5 < pts.length + 1; i += 6) g.bezierCurveTo(p.X(pts[i]), p.Y(pts[i + 1]), p.X(pts[i + 2]), p.Y(pts[i + 3]), p.X(pts[i + 4]), p.Y(pts[i + 5]));
  g.stroke();
}

function disc(p: FacadeBrush, x: number, y: number, r: number, color: string): void {
  p.g.fillStyle = color;
  p.g.beginPath();
  p.g.arc(p.X(x), p.Y(y), r * PX, 0, Math.PI * 2);
  p.g.fill();
}

/** Frise en sgraffite : fond d'or, tiges et corolles. */
function sgraffito(p: FacadeBrush, x0: number, x1: number, y0: number, y1: number, bg: string, bloom: string): void {
  p.rect(x0 - 0.08, y0 - 0.08, x1 + 0.08, y1 + 0.08, STONE);
  p.rect(x0, y0, x1, y1, bg);
  const h = y1 - y0;
  for (let x = x0 + 0.2; x + 1.1 < x1 + 0.2; x += 1.15) {
    whip(p, [x, y0 + 0.08, x + 0.1, y0 + h * 0.6, x + 0.8, y0 + h * 0.2, x + 0.75, y0 + h * 0.72], '#3f6b45', 0.09);
    disc(p, x + 0.74, y0 + h * 0.7, h * 0.2, bloom);
    disc(p, x + 0.74, y0 + h * 0.7, h * 0.08, '#fff3c8');
    disc(p, x + 0.2, y0 + h * 0.62, h * 0.1, '#5f8f5a');
  }
}

function artNouveau(p: FacadeBrush, kind: 0 | 1 | 2 | 3): void {
  const { mw, mh } = p;
  const wall = ['#f2ead6', '#e9e4da', '#d8b27c', '#c5705a'][kind];
  const trim = ['#5f8f7a', '#3f6f8f', '#4f7a4a', '#f1e8d4'][kind];
  plaster(p, wall, 40 + kind);
  // assises vernissées
  for (let y = 0.9; y < mh; y += kind === 1 ? 0.7 : 1.4) p.rect(0, y, mw, y + 0.24, kind === 1 ? 'rgba(63,111,143,0.5)' : kind === 3 ? 'rgba(255,232,200,0.55)' : 'rgba(150,120,76,0.2)');
  p.rect(0, 0, mw, 0.8, '#8b9298');
  // porte asymétrique et baie en fer à cheval
  p.arch(0.3, 0, 2.1, 3.5, trim);
  p.arch(0.5, 0, 1.9, 3.3, kind === 3 ? '#4a3426' : '#6b4526');
  p.arch(0.62, 2.2, 1.78, 3.15, WARM);
  whip(p, [1.2, 0.1, 0.6, 1.2, 1.9, 1.4, 1.2, 2.4], GOLD, 0.07);
  disc(p, 4.5, 2.15, 1.5, trim);
  p.rect(3, 0.8, 6, 2.15, trim);
  disc(p, 4.5, 2.15, 1.3, GLASS);
  p.rect(3.2, 0.95, 5.8, 2.15, GLASS);
  p.rect(3.2, 2, 5.8, 2.1, trim);
  for (const x of [3.95, 5.05]) whip(p, [x, 0.95, x, 1.8, x + (x > 4.5 ? 0.6 : -0.6), 2.4, 4.5, 3.4], trim, 0.08);
  p.rect(3.2, 2.12, 5.8, 3.1, 'rgba(255,216,150,0.28)');
  // bow-window de fer et de verre
  p.rect(1.5, 4.2, 5.9, 8.1, trim);
  for (let i = 0; i < 4; i++) {
    const x = 1.7 + i * 1.05;
    p.arch(x, 4.9, x + 0.9, 7.8, GLASS);
    p.rect(x, 6, x + 0.9, 7.35, SKY);
    p.rect(x, 6.85, x + 0.9, 6.93, trim);
  }
  p.rect(1.5, 4.2, 5.9, 4.75, IRON);
  for (let x = 1.6; x < 5.6; x += 0.62) whip(p, [x, 4.25, x + 0.5, 4.3, x - 0.1, 4.7, x + 0.45, 4.7], GOLD, 0.05);
  p.rect(1.3, 8.1, 6.1, 8.32, STONE);
  // étage : trois baies, ou l'œil rond
  if (kind === 2 || kind === 1) {
    disc(p, 3.7, 10.35, 1.72, trim);
    disc(p, 3.7, 10.35, 1.48, GLASS);
    p.g.save();
    p.g.beginPath();
    p.g.arc(p.X(3.7), p.Y(10.35), 1.48 * PX, 0, Math.PI * 2);
    p.g.clip();
    p.rect(2, 10.3, 5.4, 12, SKY);
    for (const x of [-0.55, 0.55]) p.rect(3.7 + x - 0.05, 8.8, 3.7 + x + 0.05, 12, trim);
    p.rect(2, 9.75, 5.4, 9.85, trim);
    p.g.restore();
    blooms(p, 2.6, 4.8, 8.4, '#e8588a');
  } else {
    for (const cx of [2.2, 3.7, 5.2]) {
      p.arch(cx - 0.62, 8.9, cx + 0.62, 11.7, trim);
      p.arch(cx - 0.48, 9.05, cx + 0.48, 11.55, GLASS);
      p.rect(cx - 0.48, 10, cx + 0.48, 11, SKY);
      p.rect(cx - 0.48, 10.5, cx + 0.48, 10.58, trim);
    }
  }
  p.arch(0.35, 5, 1.1, 7.4, trim);
  p.arch(0.46, 5.12, 0.99, 7.28, GLASS);
  p.arch(0.35, 9, 1.1, 11.3, trim);
  p.arch(0.46, 9.12, 0.99, 11.18, GLASS);
  sgraffito(p, 0.25, mw - 0.25, 12.35, 13.45, kind === 1 ? '#2f5a7a' : '#e0b04a', ['#d8506a', '#f3c84a', '#c8443c', '#f0a0b0'][kind]);
  p.rect(0, 13.62, mw, 14, trim);
  p.rect(0, 0, 0.05, mh, 'rgba(60,44,24,0.35)');
}

// ---------------------------------------------------------------------------
// Maison de maître (7 × 14) et ville haute (12 × 14)
// ---------------------------------------------------------------------------

function balcony(p: FacadeBrush, x0: number, x1: number, y: number): void {
  p.rect(x0, y - 0.22, x1, y, STONE);
  p.rect(x0, y - 0.36, x1, y - 0.22, STONE_SHADE);
  for (let x = x0 + 0.05; x < x1; x += 0.2) p.rect(x, y, x + 0.06, y + 0.85, IRON);
  p.rect(x0, y + 0.8, x1, y + 0.9, IRON);
}

function maitre(p: FacadeBrush, wall: string, doorColor: string, seed: number): void {
  const { mw } = p;
  plaster(p, wall, seed);
  for (let y = 0.6; y < 3.9; y += 0.6) p.rect(0, y, mw, y + 0.07, 'rgba(110,96,70,0.3)');
  p.rect(0, 0, mw, 0.8, '#8b9298');
  door(p, 5.75, doorColor, 1.3, 3.3);
  for (const cx of [1.2, 3.35]) croisee(p, cx, 1.1, 1.25, 2.2);
  p.rect(0, 3.95, mw, 4.2, STONE);
  for (const cx of [1.2, 3.45, 5.7]) {
    croisee(p, cx, 4.75, 1.25, 2.6);
    p.rect(cx - 0.95, 7.55, cx + 0.95, 7.78, STONE);
    croisee(p, cx, 8.5, 1.15, 2.1);
    croisee(p, cx, 11.45, 1.05, 1.15);
  }
  balcony(p, 2.2, 6.8, 4.65);
  blooms(p, 0.5, 1.9, 4.45, '#d8343a');
  p.rect(0, 13.1, mw, 14, STONE);
  p.rect(0, 12.95, mw, 13.1, STONE_SHADE);
  for (let x = 0.1; x < mw; x += 0.42) p.rect(x, 13.12, x + 0.22, 13.36, STONE_SHADE);
  p.rect(0, 0, 0.05, 13, 'rgba(60,44,24,0.35)');
}

function royal(p: FacadeBrush): void {
  const { mw } = p;
  plaster(p, '#f3ecda', 61);
  for (let y = 0.7; y < 4.3; y += 0.7) p.rect(0, y, mw, y + 0.08, 'rgba(120,104,74,0.32)');
  for (let i = 0; i < 4; i++) {
    const cx = 1.5 + i * 3;
    p.arch(cx - 0.95, 0, cx + 0.95, 3.7, STONE);
    p.arch(cx - 0.75, i === 1 ? 0 : 0.6, cx + 0.75, 3.5, i === 1 ? '#2f4a3f' : GLASS);
    p.rect(cx - 0.04, 0, cx + 0.04, 3.4, STONE);
    croisee(p, cx, 5.4, 1.35, 2.9, '#ffffff');
    p.rect(cx - 1, 8.5, cx + 1, 8.72, '#ffffff');
    p.rect(cx - 0.9, 8.38, cx + 0.9, 8.5, STONE_SHADE);
    croisee(p, cx, 9.7, 1.25, 2, '#ffffff');
    p.rect(cx - 0.5, 8.86, cx + 0.5, 9.2, '#d9cba6');
  }
  p.rect(0, 4.35, mw, 4.75, STONE);
  for (const x of [0, 2.75, 5.75, 8.75, 11.6]) {
    p.rect(x, 4.75, x + 0.42, 12.3, '#fffaf0');
    p.rect(x + 0.36, 4.75, x + 0.44, 12.3, STONE_SHADE);
    p.rect(x - 0.05, 12, x + 0.47, 12.35, GOLD);
  }
  p.rect(0, 12.4, mw, 12.9, STONE);
  p.rect(0, 12.9, mw, 13.02, STONE_SHADE);
  for (let x = 0.15; x < mw; x += 0.4) p.rect(x, 13.02, x + 0.22, 13.75, '#fffaf0');
  p.rect(0, 13.75, mw, 14, '#fffaf0');
}

// ---------------------------------------------------------------------------
// Quartier européen : murs-rideaux 12 × 16, hall 12 × 4,6
// ---------------------------------------------------------------------------

function curtain(p: FacadeBrush, tones: ReadonlyArray<string>, band: string, mull: string, fins: boolean, seed: number): void {
  const { mw, mh } = p;
  const rand = mulberry32(seed);
  const n = 8;
  const w = mw / n;
  const fh = 3.2;
  for (let y = 0; y < mh - 0.1; y += fh)
    for (let i = 0; i < n; i++) {
      p.rect(i * w, y, (i + 1) * w, y + fh, tones[Math.floor(rand() * tones.length)]);
      p.rect(i * w, y + 1.1 + rand() * 0.8, (i + 1) * w, y + fh, 'rgba(226,240,248,0.28)');
      if (rand() < 0.16) p.rect(i * w + 0.15, y + 0.95, (i + 1) * w - 0.15, y + fh - 0.35, '#f6dfa0');
      else if (rand() < 0.2) p.rect(i * w + 0.1, y + 1.9, (i + 1) * w - 0.1, y + fh - 0.25, '#e8edf0');
    }
  // grand reflet de nuages en biais
  const { g } = p;
  g.fillStyle = 'rgba(255,255,255,0.13)';
  g.beginPath();
  g.moveTo(p.X(1), p.Y(0));
  g.lineTo(p.X(4.6), p.Y(0));
  g.lineTo(p.X(10.6), p.Y(mh));
  g.lineTo(p.X(7), p.Y(mh));
  g.fill();
  for (let y = 0; y < mh - 0.1; y += fh) {
    p.rect(0, y, mw, y + 0.62, band);
    p.rect(0, y + 0.62, mw, y + 0.72, 'rgba(20,34,44,0.4)');
    if (fins) for (const q of [1.45, 2.2]) p.rect(0, y + q, mw, y + q + 0.16, band);
  }
  for (let i = 0; i <= n; i++) p.rect(i * w - 0.05, 0, i * w + 0.05, mh, mull);
}

function hall(p: FacadeBrush): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, '#c9d3d8');
  p.rect(0, 0.3, mw, mh - 0.9, '#3f5563');
  p.rect(0, 0.3, mw, 1.4, '#7a6a52');
  for (let x = 0.4; x < mw; x += 2.4) p.rect(x, 1.4, x + 1.6, 2.9, 'rgba(255,222,150,0.72)');
  for (let x = 0; x <= mw; x += 1.5) p.rect(x - 0.05, 0.3, x + 0.05, mh - 0.9, '#dfe6ea');
  for (const cx of [4.5, 7.5]) {
    p.rect(cx - 0.9, 0, cx + 0.9, 3.1, '#eef3f5');
    p.rect(cx - 0.75, 0, cx + 0.75, 2.95, '#58707e');
    p.rect(cx - 0.03, 0, cx + 0.03, 2.95, '#eef3f5');
  }
  p.rect(0, mh - 0.9, mw, mh, '#e9eef0');
  p.rect(0, mh - 0.95, mw, mh - 0.82, 'rgba(30,44,54,0.45)');
}

// ---------------------------------------------------------------------------
// Galeries : travée de 8 × 13 m, intérieur (boutiques) et extérieur ; tympan vitré
// ---------------------------------------------------------------------------

function gallery(p: FacadeBrush, inside: boolean): void {
  const { mw, mh } = p;
  plaster(p, inside ? '#f6ebcf' : '#ecdfc0', inside ? 71 : 72);
  const names = [['DENTELLES', '#2f5a4a', DENTELLE], ['PRALINES', '#5a2f22', CHOCO]] as const;
  for (const i of [0, 1]) {
    const x0 = i * 4;
    const cx = x0 + 2;
    if (inside) shop(p, x0 + 0.42, x0 + 3.58, 3.9, names[i][1], names[i][0], names[i][2], 73 + i);
    else {
      p.arch(cx - 1.25, 0.6, cx + 1.25, 3.7, STONE);
      p.arch(cx - 1.02, 0.8, cx + 1.02, 3.5, GLASS);
      p.rect(cx - 1.02, 2, cx + 1.02, 3.2, SKY);
      p.rect(cx - 0.05, 0.8, cx + 0.05, 3.4, STONE);
    }
    for (const [y, h] of [[5.2, 2.7], [9, 2.4]] as const) {
      p.arch(cx - 0.95, y - 0.15, cx + 0.95, y + h + 0.2, '#ffffff');
      p.arch(cx - 0.75, y, cx + 0.75, y + h, inside ? '#5a5648' : GLASS);
      p.rect(cx - 0.75, y, cx + 0.75, y + h * 0.7, inside ? 'rgba(255,214,140,0.5)' : SKY);
      p.rect(cx - 0.04, y, cx + 0.04, y + h - 0.05, '#ffffff');
      p.rect(cx - 0.75, y + h * 0.6, cx + 0.75, y + h * 0.6 + 0.08, '#ffffff');
      if (y < 6) for (let x = cx - 1; x < cx + 0.95; x += 0.22) p.rect(x, y - 0.2, x + 0.07, y + 0.5, IRON);
    }
    p.rect(x0, 0, x0 + 0.42, mh, '#fff6df');
    p.rect(x0 + 0.36, 0, x0 + 0.44, mh, STONE_SHADE);
    p.rect(x0 - 0.05, 11.7, x0 + 0.5, 12.1, GOLD);
  }
  p.rect(0, 4.2, mw, 4.6, '#fff6df');
  p.rect(0, 4.06, mw, 4.2, STONE_SHADE);
  p.rect(0, 12.1, mw, mh, '#fff6df');
  p.rect(0, 12.5, mw, 12.6, GOLD_DEEP);
}

/** Tympan de l'entrée : rosace de fer et de verre dans un mur crème. 8,4 × 5 m. */
function fanlight(p: FacadeBrush): void {
  const { g, mw, mh } = p;
  p.rect(0, 0, mw, mh, '#f3e7ca');
  const cx = mw / 2;
  const ring = (r: number, c: string): void => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(p.X(cx), p.Y(0.2), r * PX, Math.PI, 0);
    g.fill();
  };
  ring(4, '#fffaf0');
  ring(3.65, '#a9cbdb');
  ring(1.5, '#d5e7ee');
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * Math.PI;
    g.strokeStyle = IRON;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(p.X(cx), p.Y(0.2));
    g.lineTo(p.X(cx + Math.cos(a) * 3.65), p.Y(0.2 + Math.sin(a) * 3.65));
    g.stroke();
  }
  for (const r of [1.5, 2.6, 3.65]) {
    g.beginPath();
    g.arc(p.X(cx), p.Y(0.2), r * PX, Math.PI, 0);
    g.stroke();
  }
  p.rect(0, 0, mw, 0.24, GOLD);
}

// ---------------------------------------------------------------------------
// Pignons : fenêtres, réclames et fresques à la manière d'une planche dessinée
// ---------------------------------------------------------------------------

function sideWall(p: FacadeBrush, wall: string, brick: boolean, ad: readonly [string, string, string, string] | null, seed: number): void {
  const { mw, mh } = p;
  if (brick) bricks(p, wall, seed);
  else plaster(p, wall, seed);
  p.rect(0, 0, mw, 0.7, '#8b9298');
  const spots = ad ? [[1.5, 1.3], [8.6, 1.3], [1.5, 10], [5, 10], [8.6, 10]] : [[1.9, 1.4], [5, 1.4], [8.1, 1.4], [1.9, 5], [5, 5], [8.1, 5], [1.9, 8.8], [5, 8.8], [8.1, 8.8]];
  for (const [i, [x, y]] of spots.entries()) {
    croisee(p, x, y, 1.1, 1.9);
    if (i % 3 === 1) blooms(p, x - 0.65, x + 0.65, y - 0.1, '#d8343a');
  }
  p.rect(0, 4.1, mw, 4.28, STONE);
  if (ad) {
    p.rect(1, 3.7, 9, 9.5, STONE);
    p.rect(1.15, 3.85, 8.85, 9.35, ad[3]);
    p.text(ad[0], 5, 8.35, 1.25, 7, '#fff0c4');
    p.text(ad[1], 5, 6.65, 1.7, 7, '#ffffff', 'bold', 'Georgia, serif');
    p.text(ad[2], 5, 4.85, 0.72, 7, '#ffe08a', 'italic');
    p.rect(1.6, 5.55, 8.4, 5.64, '#ffe08a');
    const rand = mulberry32(seed);
    for (let k = 0; k < 50; k++) {
      const x = 1.2 + rand() * 7.2;
      const y = 3.9 + rand() * 5.2;
      p.rect(x, y, x + 0.4, y + 0.12, 'rgba(230,190,150,0.28)');
    }
  } else {
    p.rect(0, 8, mw, 8.18, STONE);
    const rand = mulberry32(seed + 1);
    for (let k = 0; k < 90; k++) {
      const y = rand() * 9;
      const x = mw - 0.4 - rand() * (1.5 - y * 0.12);
      p.rect(x, y, x + 0.42, y + 0.36, ['#3f6a2e', '#55833f', '#6d9a4c'][k % 3]);
    }
  }
  p.rect(0, mh - 0.5, mw, mh, STONE);
}

type Pts = ReadonlyArray<number>;
/** Pinceau de fresque : aplats cernés d'un trait épais. */
class Comic {
  constructor(private readonly p: FacadeBrush) {
    p.g.lineJoin = 'round';
  }
  private done(fill: string, line: number): void {
    const { g } = this.p;
    g.fillStyle = fill;
    g.fill();
    if (line > 0) {
      g.strokeStyle = INK;
      g.lineWidth = line * PX;
      g.stroke();
    }
  }
  oval(x: number, y: number, rx: number, ry: number, fill: string, line = 0.12, rot = 0): void {
    const { g } = this.p;
    g.beginPath();
    g.ellipse(this.p.X(x), this.p.Y(y), rx * PX, ry * PX, rot, 0, Math.PI * 2);
    this.done(fill, line);
  }
  poly(pts: Pts, fill: string, line = 0.12): void {
    const { g } = this.p;
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, this.p.X(pts[i]), this.p.Y(pts[i + 1]));
    g.closePath();
    this.done(fill, line);
  }
  stroke(pts: Pts, w: number, color = INK): void {
    whip(this.p, pts, color, w);
  }
  /** Bulle et sa pointe vers (tx, ty). */
  bubble(x: number, y: number, rx: number, ry: number, tx: number, ty: number, lines: ReadonlyArray<string>): void {
    this.poly([x - 0.5, y - ry * 0.7, tx, ty, x + 0.5, y - ry * 0.7], '#ffffff');
    this.oval(x, y, rx, ry, '#ffffff');
    this.poly([x - 0.42, y - ry * 0.6, tx + (x - tx) * 0.3, ty + (y - ty) * 0.3, x + 0.42, y - ry * 0.6], '#ffffff', 0);
    lines.forEach((t, i) => this.p.text(t, x, y + ((lines.length - 1) / 2 - i) * 0.72, 0.68, rx * 1.7, INK, 'bold', 'sans-serif'));
  }
  /** Toits à redents en silhouette. */
  roofs(y: number, color: string, seed: number): void {
    const rand = mulberry32(seed);
    for (let x = 0; x < this.p.mw; ) {
      const w = 1.3 + rand() * 0.9;
      const h = y + rand() * 1.4;
      this.p.rect(x, 0, x + w, h, color);
      for (let k = 1; k < 4; k++) this.p.rect(x + (w * k) / 8, h, x + w - (w * k) / 8, h + k * 0.3, color);
      for (let q = 0.5; q < h - 0.6; q += 0.9) for (const u of [0.25, 0.62]) if (rand() < 0.6) this.p.rect(x + w * u, q, x + w * u + 0.25, q + 0.42, '#ffd76a');
      x += w;
    }
  }
  frame(): void {
    const { mw, mh } = this.p;
    for (const [a, b, c, d] of [[0, 0, mw, 0.32], [0, mh - 0.32, mw, mh], [0, 0, 0.32, mh], [mw - 0.32, 0, mw, mh]]) this.p.rect(a, b, c, d, '#f6efdc');
  }
}

/** Fresque 1 — un chou masqué à cape rouge survole les toits. */
function muralSprout(p: FacadeBrush): void {
  p.rect(0, 0, p.mw, p.mh, '#2b4f8c');
  const c = new Comic(p);
  c.oval(9.2, 10.4, 1.7, 1.7, '#ffe9a0', 0);
  for (const [x, y] of [[1.4, 9], [3.4, 6.2], [10.4, 7.6], [6.2, 12], [1.3, 5.2]]) c.oval(x, y, 0.1, 0.1, '#ffffff', 0);
  c.roofs(2.2, '#1a2f57', 5);
  c.poly([6.6, 6.4, 1.2, 7.3, 0.9, 5.7, 2.2, 5.9, 1.7, 4.4, 6.4, 5.1], '#d8262e');
  c.stroke([6.3, 4.4, 5.6, 4, 5.2, 3.6, 4.6, 3.5], 0.42, '#5f9a3f');
  c.stroke([7, 4.2, 6.6, 3.6, 6.2, 3.2, 5.8, 3], 0.42, '#5f9a3f');
  c.oval(7, 6, 1.95, 1.85, '#86b84a');
  c.stroke([5.4, 6.8, 6.4, 7.6, 7.6, 7.2, 8, 5], 0.1, '#4f7f30');
  c.stroke([5.3, 5.2, 6.2, 5, 7, 4.8, 7.4, 4.3], 0.1, '#4f7f30');
  c.stroke([8.6, 6.8, 9.4, 7.5, 9.9, 7.9, 10.5, 8.4], 0.42, '#5f9a3f');
  c.oval(10.7, 8.6, 0.42, 0.42, '#f3f0e6');
  c.poly([6, 6.9, 8.7, 6.9, 8.6, 5.9, 7.6, 6.1, 7.3, 6.1, 6.1, 5.9], INK, 0);
  c.oval(6.75, 6.4, 0.34, 0.3, '#ffffff', 0);
  c.oval(7.95, 6.4, 0.34, 0.3, '#ffffff', 0);
  c.oval(6.85, 6.38, 0.12, 0.14, INK, 0);
  c.oval(8.05, 6.38, 0.12, 0.14, INK, 0);
  c.stroke([6.5, 5.2, 7, 4.8, 7.8, 4.8, 8.2, 5.3], 0.14);
  c.bubble(4.3, 11, 3.5, 1.35, 6.2, 8, ['PAS DE PANIQUE,', 'JE SUIS VERT !']);
  c.frame();
}

/** Fresque 2 — un pigeon en imperméable enquête à la loupe sur une frite. */
function muralPigeon(p: FacadeBrush): void {
  p.rect(0, 0, p.mw, p.mh, '#f2b63c');
  const c = new Comic(p);
  for (let k = 0; k < 9; k++) c.poly([10.4, 11.4, -2 + k * 1.9, 0, -1.1 + k * 1.9, 0], 'rgba(255,236,170,0.5)', 0);
  c.roofs(3, '#b9662c', 12);
  p.rect(0, 0, p.mw, 1.6, '#6b5a4a');
  for (let x = 0.2; x < p.mw; x += 0.9) p.rect(x, 0.8, x + 0.8, 1.5, '#85715c');
  c.stroke([4.2, 1.6, 4.2, 2.2, 4.2, 2.6, 4.2, 3], 0.2, '#e8762c');
  c.stroke([5.3, 1.6, 5.3, 2.2, 5.3, 2.6, 5.3, 3], 0.2, '#e8762c');
  c.poly([2.6, 2.6, 6.9, 2.6, 6.3, 7.4, 3.3, 7.4], '#c9a26a');
  c.stroke([4.8, 2.7, 4.8, 4, 4.8, 6, 4.8, 7], 0.08);
  p.rect(3, 4.5, 6.6, 4.95, '#8a6438');
  c.oval(4.8, 8.3, 1.35, 1.25, '#93a3b4');
  c.poly([3.3, 7, 4.8, 7.6, 6.3, 7, 5.9, 8, 3.7, 8], '#4f8a78');
  c.oval(5.35, 8.6, 0.42, 0.42, '#ffffff');
  c.oval(5.5, 8.55, 0.17, 0.2, INK, 0);
  c.poly([6, 8.4, 7.4, 7.9, 6, 7.8], '#e8762c');
  c.poly([2.9, 9.2, 6.9, 9.2, 6.3, 9.6, 5.9, 10.8, 3.8, 10.8, 3.5, 9.6], '#6b4a32');
  p.rect(3.65, 9.65, 6.05, 9.95, '#c8302a');
  c.stroke([6.2, 6.4, 7.2, 6.2, 7.8, 5.4, 8.2, 4.6], 0.5, '#c9a26a');
  c.stroke([8.2, 4.6, 8.4, 4.2, 8.5, 4, 8.7, 3.7], 0.2, '#5a3a22');
  c.oval(9.2, 2.9, 1.15, 1.15, 'rgba(214,238,246,0.9)', 0.2);
  c.poly([8.7, 2.4, 9.5, 3.5, 9.8, 3.3, 9, 2.2], '#ffd84a');
  c.bubble(8.2, 11.1, 2.9, 1.25, 6.6, 9, ['UNE FRITE…', 'ENCORE TIÈDE.']);
  c.frame();
}

/** Fresque 3 — une gaufre en baskets poursuivie par une moule amoureuse. */
function muralWaffle(p: FacadeBrush): void {
  p.rect(0, 0, p.mw, p.mh, '#e4574a');
  const c = new Comic(p);
  for (let k = 0; k < 11; k++) c.poly([6, 6, -3 + k * 2, 14, -2.1 + k * 2, 14], 'rgba(255,190,120,0.4)', 0);
  p.rect(0, 0, p.mw, 2.4, '#3f6f8f');
  for (const y of [0.9, 1.6]) for (let x = 0.4; x < p.mw; x += 1.6) p.rect(x, y, x + 0.9, y + 0.1, '#9fc4d6');
  c.stroke([8.2, 4.2, 8.9, 3.6, 9.6, 3.6, 10, 3], 0.28, '#7a4a22');
  c.stroke([7.2, 4.2, 6.8, 3.4, 6, 3.6, 5.6, 4.1], 0.28, '#7a4a22');
  c.poly([9.6, 2.5, 11, 2.5, 10.9, 3, 9.9, 3.3], '#ffffff');
  c.poly([5.1, 3.6, 5.9, 4.6, 5.4, 4.9, 4.7, 4.1], '#ffffff');
  c.poly([6.2, 4.2, 9.6, 4.6, 9.2, 8.4, 5.8, 8], '#e0a03c');
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (!(j === 1 && i !== 0)) {
    const x = 6.4 + i * 1.02 - j * 0.1;
    const y = 4.7 + j * 1.18 + i * 0.12;
    c.poly([x, y, x + 0.72, y + 0.08, x + 0.65, y + 0.85, x - 0.07, y + 0.77], '#b8741f', 0);
  }
  c.oval(7.6, 6.7, 0.42, 0.5, '#ffffff');
  c.oval(8.6, 6.8, 0.42, 0.5, '#ffffff');
  c.oval(7.75, 6.65, 0.16, 0.2, INK, 0);
  c.oval(8.75, 6.75, 0.16, 0.2, INK, 0);
  c.poly([5.7, 7.9, 9.4, 8.3, 9, 9.2, 8, 8.8, 7.2, 9.4, 6.4, 8.7], '#fffdf4');
  c.stroke([9.3, 6.2, 10, 6.6, 10.4, 7, 10.9, 6.4], 0.26, '#7a4a22');
  c.oval(2.6, 4.2, 1.85, 1.1, '#26324f', 0.12, 0.2);
  c.oval(2.75, 4.7, 1.45, 0.55, '#f08a3a', 0.08, 0.2);
  c.oval(2.3, 5.4, 0.36, 0.42, '#ffffff');
  c.oval(3.2, 5.3, 0.36, 0.42, '#ffffff');
  c.oval(2.45, 5.4, 0.14, 0.18, INK, 0);
  c.oval(3.35, 5.3, 0.14, 0.18, INK, 0);
  for (const [x, y] of [[1.4, 7], [3.1, 7.9]]) {
    c.oval(x - 0.24, y, 0.3, 0.3, '#ffd0da', 0.07);
    c.oval(x + 0.24, y, 0.3, 0.3, '#ffd0da', 0.07);
    c.poly([x - 0.5, y - 0.1, x + 0.5, y - 0.1, x, y - 0.75], '#ffd0da', 0);
  }
  c.bubble(4, 11.2, 3.2, 1.2, 3, 6.4, ['ATTENDS-MOI,', 'MA CROUSTILLANTE !']);
  c.frame();
}

// ---------------------------------------------------------------------------
// Toits, drapeaux, tapis de fleurs, enseignes
// ---------------------------------------------------------------------------

function slates(p: FacadeBrush, dormers: boolean): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, '#f2f4f6');
  let r = 0;
  for (let y = 0; y < mh; y += 0.4, r++) {
    p.rect(0, y, mw, y + 0.07, 'rgba(26,34,46,0.34)');
    for (let x = (r % 2) * 0.32; x < mw; x += 0.64) p.rect(x, y, x + 0.06, y + 0.4, 'rgba(26,34,46,0.26)');
  }
  if (dormers) for (const cx of [1.7, 5.1]) {
    p.rect(cx - 0.75, 0.55, cx + 0.75, 2.5, '#fffaf0');
    p.rect(cx - 0.5, 0.75, cx + 0.5, 2.2, GLASS);
    p.rect(cx - 0.5, 1.4, cx + 0.5, 2.2, SKY);
    p.rect(cx - 0.04, 0.75, cx + 0.04, 2.2, '#fffaf0');
    p.rect(cx - 0.95, 2.5, cx + 0.95, 2.75, '#dfe3e6');
  }
  p.rect(0, 0, mw, 0.2, 'rgba(0,0,0,0.3)');
}

function euFlag(p: FacadeBrush): void {
  p.rect(0, 0, p.mw, p.mh, '#1f3f9a');
  const { g } = p;
  g.fillStyle = '#ffcc00';
  const k = 24;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const x = p.X(p.mw / 2) + Math.cos(a) * p.mh * 0.33 * k;
    const y = p.Y(p.mh / 2) + Math.sin(a) * p.mh * 0.33 * k;
    g.beginPath();
    for (let q = 0; q < 10; q++) {
      const b = (q / 10) * Math.PI * 2 - Math.PI / 2;
      const r = q % 2 ? 1.5 : 3.6;
      g.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r);
    }
    g.fill();
  }
}

/** Tapis de fleurs de la Grand-Place : 12 × 24 m, rinceaux et rosaces. */
function carpet(p: FacadeBrush): void {
  const { g, mw, mh } = p;
  const K = 12;
  p.rect(0, 0, mw, mh, '#3f7a35');
  p.rect(0.4, 0.4, mw - 0.4, mh - 0.4, '#d8343a');
  p.rect(1, 1, mw - 1, mh - 1, '#f6e9c8');
  p.rect(1.4, 1.4, mw - 1.4, mh - 1.4, '#7a2f7a');
  const spot = (x: number, y: number, r: number, c: string): void => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(p.X(x), p.Y(y), r * K, 0, Math.PI * 2);
    g.fill();
  };
  for (const y of [5, 12, 19]) {
    const R = y === 12 ? 3.6 : 2.7;
    spot(mw / 2, y, R, '#f3c53d');
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      spot(mw / 2 + Math.cos(a) * R * 0.78, y + Math.sin(a) * R * 0.78, R * 0.2, i % 2 ? '#e8588a' : '#ffffff');
    }
    spot(mw / 2, y, R * 0.52, '#e8762c');
    spot(mw / 2, y, R * 0.34, '#ffffff');
    spot(mw / 2, y, R * 0.18, '#d8343a');
  }
  for (const y of [2.6, 8.4, 15.6, 21.4]) for (const x of [2.6, mw - 2.6]) {
    spot(x, y, 1.05, '#4f9a45');
    for (let i = 0; i < 6; i++) spot(x + Math.cos(i * 1.047) * 0.62, y + Math.sin(i * 1.047) * 0.62, 0.32, '#ff9ab8');
    spot(x, y, 0.3, '#ffe27a');
  }
  const rand = mulberry32(3);
  for (let k = 0; k < 900; k++) {
    const x = rand() * (mw - 0.2);
    const y = rand() * (mh - 0.2);
    p.rect(x, y, x + 0.16, y + 0.16, k % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(40,20,30,0.18)');
  }
}

const sign = (text: string, bg: string, fg: string): AtlasCell =>
  cell(6, 1.5, (p) => {
    p.rect(0, 0, 6, 1.5, bg);
    p.rect(0.12, 0.12, 5.88, 1.38, fg);
    p.rect(0.2, 0.2, 5.8, 1.3, bg);
    p.text(text, 3, 0.74, 1, 5.2, fg, 'bold', 'Georgia, serif');
  }, 26);

const maison = (o: House): AtlasCell => cell(6.4, HOUSE_FACADE + HOUSE_GABLE, (p) => house(p, o));
const guilde = (wall: string, pil: string, name: string, seed: number): AtlasCell => cell(7, GUILD_FACADE + GUILD_GABLE, (p) => guild(p, wall, pil, name, seed));

/** Teinte des murs latéraux nus (différences de hauteur entre voisins). */
export const WALLS: Readonly<Record<string, number>> = {
  guilde1: 0xe9dcb8, guilde2: 0x6a5444, guilde3: 0xcdb485, guilde4: 0xa85c3e,
  brique1: 0xa9492f, briqueFrites: 0x9a4029, briqueBiere: 0xb85a38, briqueSombre: 0x86382a, briqueRose: 0xc0705a, enduitCreme: 0xeee0be, enduitOcre: 0xdcae64, enduitBleu: 0xaec4cc, enduitChoco: 0xe6c9a4,
  nouveau1: 0xf2ead6, nouveau2: 0xe9e4da, nouveau3: 0xd8b27c, nouveau4: 0xc5705a,
  maitre1: 0xf0e8d6, maitre2: 0xe4cfa6, royal: 0xf3ecda, verre: 0xb9cfda, lames: 0xd5dde2, grille: 0xdccfb4,
};

const CELLS: Record<string, AtlasCell> = {
  guilde1: guilde('#e9dcb8', '#d3bf8e', 'À LA FRITE D’OR', 1),
  guilde2: guilde('#6a5444', '#463729', 'LE SANGLIER PRESSÉ', 2),
  guilde3: guilde('#cdb485', '#a98a55', 'AU PIGEON DODU', 3),
  guilde4: guilde('#a85c3e', '#ead9b0', 'LA BONNE LOUCHE', 4),
  brique1: maison({ wall: '#a9492f', brick: true, seed: 11, door: '#2f5a4a', bloom: '#e8e2f4' }),
  briqueFrites: maison({ wall: '#9a4029', brick: true, seed: 12, shop: ['#a8231f', 'CHEZ FRITZ & FRITE', FRITES] }),
  briqueBiere: maison({ wall: '#b85a38', brick: true, seed: 13, shop: ['#274a34', 'ESTAMINET DU COIN', BIERES], bloom: '#f2c53d' }),
  briqueSombre: maison({ wall: '#86382a', brick: true, seed: 14, door: '#c9a23a' }),
  briqueRose: maison({ wall: '#c0705a', brick: true, seed: 15, shop: ['#3a4a6b', 'AU FIL BLANC', DENTELLE] }),
  enduitCreme: maison({ wall: '#eee0be', brick: false, seed: 16, door: '#7a2433', bloom: '#d8343a' }),
  enduitOcre: maison({ wall: '#dcae64', brick: false, seed: 17, shop: ['#5a2f1e', 'LE COMPTOIR FLOU', BIERES] }),
  enduitBleu: maison({ wall: '#aec4cc', brick: false, seed: 18, door: '#23456b', bloom: '#f4f0ff' }),
  enduitChoco: maison({ wall: '#e6c9a4', brick: false, seed: 19, shop: ['#4a2618', 'PRALINES TIMIDES', CHOCO] }),
  nouveau1: cell(6.8, 14, (p) => artNouveau(p, 0)),
  nouveau2: cell(6.8, 14, (p) => artNouveau(p, 1)),
  nouveau3: cell(6.8, 14, (p) => artNouveau(p, 2)),
  nouveau4: cell(6.8, 14, (p) => artNouveau(p, 3)),
  maitre1: cell(7, 14, (p) => maitre(p, '#f0e8d6', '#23382f', 31)),
  maitre2: cell(7, 14, (p) => maitre(p, '#e4cfa6', '#5a2430', 32)),
  royal: cell(12, 14, royal, 18),
  verre: cell(12, 16, (p) => curtain(p, ['#5f8ea6', '#6f9db3', '#557f97', '#7badc0'], '#d3e0e6', '#c3d3da', false, 41), 15),
  lames: cell(12, 16, (p) => curtain(p, ['#6b8c9a', '#7a9aa6', '#5f7f8d'], '#f3f5f4', '#aebbc2', true, 42), 15),
  grille: cell(12, 16, (p) => curtain(p, ['#4f6a78', '#5b7684', '#46606e'], '#e6d9bd', '#efe4cb', false, 43), 15),
  hall: cell(12, 4.6, hall, 15),
  galerieInt: cell(8, 13, (p) => gallery(p, true)),
  galerieExt: cell(8, 13, (p) => gallery(p, false), 16),
  verriere: cell(8.4, 5, fanlight),
  pignonBrique: cell(10, 12.5, (p) => sideWall(p, '#a5503a', true, null, 51), 17),
  pignonEnduit: cell(10, 12.5, (p) => sideWall(p, '#eadcba', false, null, 52), 17),
  pubBiere: cell(10, 12.5, (p) => sideWall(p, '#b0603f', true, ['BIÈRE DU', 'CONSENSUS', 'brassée à la majorité', '#24503a'], 53), 19),
  pubChoco: cell(10, 12.5, (p) => sideWall(p, '#ead6b0', false, ['CHOCOLAT', 'COMPROMIS', 'il fond pour tout le monde', '#6b2e1e'], 54), 19),
  fresqueChou: cell(12, 13.4, muralSprout),
  fresquePigeon: cell(12, 13.4, muralPigeon),
  fresqueGaufre: cell(12, 13.4, muralWaffle),
  ardoise: cell(6.8, 3.4, (p) => slates(p, false)),
  lucarnes: cell(6.8, 3.4, (p) => slates(p, true)),
  drapeauUE: cell(3, 2, euFlag, 24),
  drapeauBE: cell(3, 2, (p) => ['#1c1c1f', '#f6cf3a', '#e0283a'].forEach((c, i) => p.rect(i, 0, i + 1, 2, c)), 16),
  tapis: cell(12, 24, carpet, 12),
  frites: sign('FRITES', '#c8231f', '#ffe08a'),
  gaufres: sign('GAUFRES', '#2f5f8f', '#fff3d0'),
  pralines: sign('PRALINES', '#4a2618', '#f3cf7a'),
  arret: sign('ARRÊT', '#1f3f8f', '#ffffff'),
};

export const bxlAtlas = (): FacadeAtlas => createFacadeAtlas(CELLS, 1536);

// ---------------------------------------------------------------------------
// Styles de rangées et d'îlots
// ---------------------------------------------------------------------------

export type RoofKind = 'redents' | 'cloche' | 'toit' | 'plat';
export interface TownStyle extends BlockStyle {
  h: readonly [number, number];
}

const SLATE = [0x59636f, 0x646e7a, 0x4f5863];
const TILE = [0xa5583e, 0x955040, 0x5f6873];
const TINTS = [0xffffff, 0xfff8ec, 0xf6eee4, 0xfff2e2];
const style = (facades: ReadonlyArray<string>, h: readonly [number, number], more: Partial<TownStyle> = {}): TownStyle => ({
  facades, bay: 6.6, roof: 'mansard', roofCell: 'ardoise', roofColors: SLATE, roofHeight: 2.8, tints: TINTS, chimneys: 1, chimneyColor: 0xa85c42, h, ...more,
});
const REDENTS: Partial<TownStyle> = { roof: 'stepped', gableSplit: HOUSE_FACADE / (HOUSE_FACADE + HOUSE_GABLE), gableShare: 0.75, roofHeight: 4.2, chimneys: 2, roofColors: [...SLATE, ...TILE] };

/** Grand-Place : pierre et or. */
export const GUILDES = style(['guilde1', 'guilde2', 'guilde3', 'guilde4'], [14.2, 16.2], { bay: 7 });
/** Îlot sacré : estaminets, devantures, une façade enduite sur trois. */
export const ILOT = style(['briqueBiere', 'enduitCreme', 'brique1', 'briqueFrites', 'enduitOcre', 'briqueSombre', 'briqueRose', 'enduitBleu', 'enduitChoco'], [11, 14.6], { bay: 6.2, ...REDENTS });
/** Petit centre : brique dominante. */
export const CENTRE = style(['brique1', 'briqueFrites', 'enduitChoco', 'briqueSombre', 'briqueBiere', 'enduitCreme', 'briqueRose', 'brique1', 'enduitOcre'], [10.8, 13.8], { bay: 6.2, ...REDENTS });
/** Faubourg : Art nouveau et maisons de maître. */
export const NOUVEAU = style(['nouveau1', 'maitre1', 'nouveau2', 'nouveau3', 'maitre2', 'nouveau4', 'nouveau1', 'brique1'], [13, 15.6], { roofCell: 'lucarnes' });
/** Ville haute : pierre blanche, balustrades. */
export const ROYAL = style(['royal'], [14, 15.4], { bay: 12, roofCell: 'lucarnes', roofHeight: 3 });
/** Quartier européen. */
export const EUROPE = style(['verre', 'lames', 'grille'], [22, 38], { bay: 13, roof: 'flat', chimneys: 0 });

export const FILL: Readonly<Record<'centre' | 'faubourg' | 'royal', TownStyle>> = {
  centre: { ...CENTRE, facades: ['brique1', 'briqueSombre', 'enduitCreme', 'briqueRose', 'enduitBleu', 'briqueBiere', 'enduitOcre'], h: [11, 16.5] },
  faubourg: { ...NOUVEAU, facades: ['maitre1', 'nouveau1', 'maitre2', 'nouveau3', 'nouveau2', 'nouveau4'], h: [13, 17.5], bay: 7, chimneys: 2 },
  royal: { ...ROYAL, facades: ['royal', 'maitre1', 'maitre2'], h: [14, 19], bay: 9.5, chimneys: 2 },
};

// ---------------------------------------------------------------------------
// Horizon
// ---------------------------------------------------------------------------

type G = CanvasRenderingContext2D;

function rowOfHouses(g: G, w: number, h: number, rand: () => number, base: number, amp: number, walls: ReadonlyArray<string>, roofs: ReadonlyArray<string>, win: string): void {
  let x = 0;
  while (x < w) {
    const bw = Math.min(w - x, 14 + rand() * 16);
    const bh = base + (rand() - 0.5) * amp;
    const y = h - bh;
    const gab = rand() < 0.55;
    g.fillStyle = roofs[Math.floor(rand() * roofs.length)];
    g.beginPath();
    g.moveTo(x - 1, y + 1);
    g.lineTo(x + 3, y - 8);
    g.lineTo(x + bw - 3, y - 8);
    g.lineTo(x + bw + 1, y + 1);
    g.fill();
    if (!gab) g.fillRect(x + 4, y - 14, 4, 8);
    g.fillStyle = walls[Math.floor(rand() * walls.length)];
    g.fillRect(x, y, bw + 1, bh);
    if (gab) for (let k = 0; k < 5; k++) g.fillRect(x + (bw / 2) * (k / 5.4), y - 2.7 * (k + 1), bw * (1 - k / 5.4), 3.6);
    g.fillStyle = win;
    for (let yy = y + 4; yy < h; yy += 7.5) for (let xx = x + 3; xx < x + bw - 3; xx += 5.4) g.fillRect(xx, yy, 2.4, 4.3);
    x += bw;
  }
}

function spire(g: G, x: number, h: number, tower: number, point: number, tw: number, body: string, top: string): void {
  g.fillStyle = body;
  g.fillRect(x - tw / 2, h - tower, tw, tower);
  g.fillStyle = top;
  g.beginPath();
  g.moveTo(x - tw / 2 - 1.5, h - tower + 1);
  g.lineTo(x, h - tower - point);
  g.lineTo(x + tw / 2 + 1.5, h - tower + 1);
  g.fill();
}

/** Beffroi gothique ajouré, étages en retrait. */
function lace(g: G, x: number, h: number, H: number, body: string, dark: string): void {
  g.fillStyle = body;
  g.fillRect(x - 6, h - H * 0.6, 12, H);
  g.fillRect(x - 4.4, h - H * 0.74, 8.8, H * 0.2);
  g.fillRect(x - 3, h - H * 0.84, 6, H * 0.2);
  for (const d of [-6, 4.6]) g.fillRect(x + d, h - H * 0.66, 1.6, H * 0.1);
  g.beginPath();
  g.moveTo(x - 3, h - H * 0.83);
  g.lineTo(x, h - H);
  g.lineTo(x + 3, h - H * 0.83);
  g.fill();
  g.fillStyle = dark;
  for (const [f, w] of [[0.55, 4], [0.45, 4], [0.71, 3], [0.81, 2]]) g.fillRect(x - w / 2, h - H * f, w, H * 0.055);
}

/** Dôme sur tambour, flanqué de deux clochetons. */
function dome(g: G, x: number, y: number, r: number, body: string, lead: string): void {
  g.fillStyle = body;
  g.fillRect(x - r * 1.7, y - r * 0.6, r * 3.4, 200);
  g.fillRect(x - r, y - r * 1.3, r * 2, r);
  for (const s of [-1.5, 1.5]) g.fillRect(x + s * r - r * 0.2, y - r * 1.5, r * 0.4, r);
  g.fillStyle = lead;
  g.beginPath();
  g.ellipse(x, y - r * 1.25, r * 0.95, r * 1.05, 0, Math.PI, 0);
  g.fill();
  g.fillRect(x - 1, y - r * 2.75, 2, r * 0.6);
  for (const s of [-1.5, 1.5]) {
    g.beginPath();
    g.ellipse(x + s * r, y - r * 1.5, r * 0.24, r * 0.3, 0, Math.PI, 0);
    g.fill();
  }
}

function tower(g: G, x: number, h: number, w: number, H: number, body: string, line: string): void {
  g.fillStyle = body;
  g.fillRect(x, h - H, w, H);
  g.fillStyle = line;
  for (let y = h - H + 4; y < h; y += 5) g.fillRect(x + 2, y, w - 4, 1.6);
}

/** Au loin : hauteurs boisées, tours de bureaux, basilique, cathédrale ; plus près : pignons à redents et clochers. */
export const BXL_SKYLINE: ReadonlyArray<SkylineLayer> = [
  {
    radius: 720,
    y0: -14,
    y1: 96,
    repeat: 2,
    paint: (g, w, h, rand) => {
      g.fillStyle = '#a9bcc0';
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) {
        const a = (x / w) * Math.PI * 2;
        g.lineTo(x, h - 58 - 9 * Math.sin(a * 2) - 5 * Math.sin(a * 5 + 1) - 2 * Math.sin(a * 13));
      }
      g.lineTo(w, h);
      g.fill();
      for (const [x, tw, H] of [[210, 26, 108], [242, 20, 88], [268, 30, 98], [304, 18, 78], [1180, 22, 84], [1206, 28, 72]] as const) tower(g, x, h, tw, H, '#aec3cf', '#94acba');
      dome(g, 640, h - 62, 15, '#b9a99a', '#86ab9b');
      for (const x of [930, 954]) {
        g.fillStyle = '#c3bcae';
        g.fillRect(x, h - 92, 13, 92);
        g.fillRect(x - 1, h - 95, 3, 6);
        g.fillRect(x + 11, h - 95, 3, 6);
      }
      g.fillRect(925, h - 66, 50, 66);
      spire(g, 1480, h, 66, 26, 12, '#b9b0a6', '#93a0ac');
      lace(g, 1740, h, 116, '#c0b8a6', '#8f8c86');
      spire(g, 60, h, 62, 30, 11, '#b9b0a6', '#93a0ac');
      rowOfHouses(g, w, h, rand, 42, 14, ['#c4a89c', '#cfc2b0', '#b99c90', '#d3c8b6'], ['#9ba5b0', '#a8a0a2'], '#a59a98');
    },
  },
  {
    radius: 590,
    y0: -14,
    y1: 56,
    repeat: 3,
    paint: (g, w, h, rand) => {
      spire(g, 330, h, 82, 34, 16, '#b98e78', '#6f7b88');
      lace(g, 860, h, 124, '#d2c4a2', '#7d7564');
      dome(g, 1330, h - 66, 14, '#d8c9a8', '#7fa694');
      spire(g, 1760, h, 88, 26, 15, '#c9b896', '#6f7b88');
      for (let k = 0; k < 34; k++) {
        g.fillStyle = k % 2 ? '#7f9a68' : '#728f5f';
        g.beginPath();
        g.ellipse(20 + rand() * (w - 40), h - 60, 12 + rand() * 9, 9 + rand() * 6, 0, 0, Math.PI * 2);
        g.fill();
      }
      rowOfHouses(g, w, h, rand, 58, 20, ['#b5654c', '#c27d60', '#a4573f', '#e2d3b0', '#d9b47c', '#c9927a', '#ece0c6'], ['#66717d', '#5d6874', '#96604f'], '#6f625c');
    },
  },
];
