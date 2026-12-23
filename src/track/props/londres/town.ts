/**
 * Londres — « la ville de fond » : façades peintes (terrasses géorgiennes, stuc blanc, ministères, brique à bandeaux,
 * immeubles de la City, verre, entrepôts des docks, mews), pignons à réclame, écrans de Piccadilly, styles d'îlots et
 * silhouettes de l'horizon. Enseignes et réclames inventées. Outils : src/track/props/common/.
 */
import { mulberry32 } from '../../TrackBuilder';
import type { BlockStyle } from '../common/cityBlocks';
import { createFacadeAtlas, type AtlasCell, type FacadeAtlas, type FacadeBrush } from '../common/facadeAtlas';
import type { SkylineLayer } from '../common/skyline';

const SASH = '#fbf8ef';
const GLASS = '#3a4853';
const STUC = '#f7f3e8';
const IRON = '#1d2024';

/** Assises de brique de Londres : joints clairs, briques cuites plus sombres, patine de suie en haut. */
function bricks(p: FacadeBrush, base: string, seed: number, dark = 'rgba(52,26,14,0.17)'): void {
  const { mw, mh } = p;
  p.rect(0, 0, mw, mh, base);
  const rand = mulberry32(seed);
  for (let y = 0.3; y < mh; y += 0.3) p.rect(0, y, mw, y + 0.045, 'rgba(255,240,214,0.2)');
  for (let k = 0, n = mw * mh * 1.5; k < n; k++) {
    const x = rand() * (mw - 0.5);
    const y = Math.floor((rand() * mh) / 0.3) * 0.3;
    p.rect(x, y + 0.045, x + 0.48, y + 0.3, k % 3 ? dark : 'rgba(255,214,160,0.18)');
  }
}

/** Fenêtre à guillotine : linteau, petits bois 3 × 2 par châssis, appui, reflet du ciel. */
function sash(p: FacadeBrush, cx: number, y: number, w: number, h: number, lintel: string | null = '#e9d9bd'): void {
  if (lintel) p.rect(cx - w / 2 - 0.18, y + h + 0.06, cx + w / 2 + 0.18, y + h + 0.36, lintel);
  p.rect(cx - w / 2 - 0.1, y - 0.06, cx + w / 2 + 0.1, y + h + 0.06, SASH);
  p.rect(cx - w / 2, y, cx + w / 2, y + h, GLASS);
  p.rect(cx - w / 2, y + h * 0.5, cx + w / 2, y + h, 'rgba(178,200,214,0.32)');
  for (const f of [1 / 3, 2 / 3]) p.rect(cx - w / 2 + w * f - 0.025, y, cx - w / 2 + w * f + 0.025, y + h, SASH);
  for (const f of [0.25, 0.75]) p.rect(cx - w / 2, y + h * f - 0.025, cx + w / 2, y + h * f + 0.025, SASH);
  p.rect(cx - w / 2, y + h * 0.5 - 0.05, cx + w / 2, y + h * 0.5 + 0.05, SASH);
  p.rect(cx - w / 2 - 0.2, y - 0.2, cx + w / 2 + 0.2, y - 0.04, SASH);
}

function flowers(p: FacadeBrush, cx: number, y: number, w: number, tone: string): void {
  p.rect(cx - w / 2, y, cx + w / 2, y + 0.24, '#4f7d3a');
  for (let q = 0.05; q < w - 0.1; q += 0.24) p.rect(cx - w / 2 + q, y + 0.12, cx - w / 2 + q + 0.14, y + 0.32, tone);
}

/** Porte à panneaux sous imposte en éventail, chambranle blanc, heurtoir doré. */
function door(p: FacadeBrush, cx: number, color: string, w = 1.15, frame = SASH): void {
  p.arch(cx - w / 2 - 0.28, 0, cx + w / 2 + 0.28, 3.35, frame);
  p.arch(cx - w / 2, 2.35, cx + w / 2, 3.1, GLASS);
  for (const a of [-0.3, 0, 0.3]) p.rect(cx + a - 0.025, 2.4, cx + a + 0.025, 2.95, frame);
  p.rect(cx - w / 2, 0.15, cx + w / 2, 2.35, color);
  for (const s of [-1, 1]) for (const [a, b] of [[0.4, 1.1], [1.3, 2.15]]) p.rect(cx + s * w * 0.24 - w * 0.16, a, cx + s * w * 0.24 + w * 0.16, b, 'rgba(255,255,255,0.13)');
  p.rect(cx - 0.05, 1.35, cx + 0.05, 1.55, '#e8c04a');
  p.rect(cx - w / 2 - 0.3, 0, cx + w / 2 + 0.3, 0.15, '#dcd6c8');
}

/** Devanture peinte : pilastres, bandeau à enseigne, vitrine éclairée, soubassement. */
function shopfront(p: FacadeBrush, color: string, name: string, x0: number, x1: number, h = 3.7): void {
  p.rect(x0, 0, x1, h, color);
  p.rect(x0, h - 0.05, x1, h + 0.14, '#f3e6c6');
  p.rect(x0 + 0.25, h - 0.85, x1 - 0.25, h - 0.15, 'rgba(0,0,0,0.22)');
  p.text(name, (x0 + x1) / 2, h - 0.5, 0.52, x1 - x0 - 0.8, '#f8e6b4');
  const xd = x1 - 1.45;
  p.rect(x0 + 0.35, 0.75, xd - 0.2, h - 1.05, '#ffd894');
  p.rect(x0 + 0.35, 0.75, xd - 0.2, 1.35, '#6e5236');
  const rand = mulberry32(name.length * 7);
  for (let x = x0 + 0.5; x < xd - 0.5; x += 0.42) p.rect(x, 1.35, x + 0.28, 1.6 + rand() * 0.5, ['#c8443c', '#3f8f6b', '#e9e2cf', '#2f6db3'][Math.floor(rand() * 4)]);
  for (let x = x0 + 0.35; x < xd - 0.3; x += (xd - x0 - 0.55) / 3) p.rect(x, 0.75, x + 0.07, h - 1.05, color);
  p.rect(xd, 0.1, x1 - 0.35, 2.6, '#50626c');
  p.rect(xd + 0.05, 0.1, x1 - 0.4, 0.8, color);
}

interface House {
  wall: string;
  door?: string;
  shop?: readonly [string, string];
  bloom?: string;
  seed: number;
}

/** Terrasse géorgienne : 6 m × 12,5 m, trois étages de guillotines sous un parapet. */
function georgian(p: FacadeBrush, o: House): void {
  bricks(p, o.wall, o.seed);
  if (o.shop) shopfront(p, o.shop[0], o.shop[1], 0.12, 5.88);
  else {
    p.rect(0, 0, 6, 3.7, STUC);
    for (let y = 0.62; y < 3.6; y += 0.62) p.rect(0, y, 6, y + 0.06, 'rgba(120,108,88,0.35)');
    sash(p, 1.75, 0.95, 1.35, 2, null);
    door(p, 4.4, o.door ?? '#15161a');
    p.rect(0, 3.7, 6, 3.95, SASH);
  }
  for (const [y, h] of [[4.65, 2.35], [7.75, 1.95], [10.35, 1.25]] as const) for (const x of [1.6, 4.4]) sash(p, x, y, 1.15, h);
  if (o.bloom) for (const x of [1.6, 4.4]) flowers(p, x, 4.42, 1.35, o.bloom);
  p.rect(0, 12, 6, 12.5, '#efe7d4');
  p.rect(0, 11.9, 6, 12, 'rgba(40,24,14,0.4)');
  p.rect(0, 0, 0.05, 12.5, 'rgba(40,24,14,0.35)');
}

/** Maison de stuc : 6 m × 12,5 m, blanche (teintée par maison), balcon de fonte, frontons, corniche. */
function stucco(p: FacadeBrush, doorColor: string, shop: readonly [string, string] | null): void {
  p.rect(0, 0, 6, 12.5, STUC);
  if (shop) shopfront(p, shop[0], shop[1], 0.12, 5.88);
  else {
    for (let y = 0.6; y < 3.9; y += 0.6) p.rect(0, y, 6, y + 0.07, 'rgba(128,120,104,0.3)');
    sash(p, 1.7, 0.95, 1.45, 2.1, null);
    door(p, 4.35, doorColor, 1.2, '#ffffff');
  }
  for (const x of [1.6, 4.4]) {
    sash(p, x, 4.55, 1.3, 2.5, null);
    p.rect(x - 0.95, 7.2, x + 0.95, 7.42, '#ffffff');
    p.rect(x - 0.85, 7.08, x + 0.85, 7.2, 'rgba(120,112,98,0.35)');
    sash(p, x, 8.05, 1.2, 1.8, null);
    sash(p, x, 10.35, 1.1, 1.1, null);
  }
  p.rect(0, 4.1, 6, 4.32, '#ffffff');
  p.rect(0, 3.95, 6, 4.1, 'rgba(110,100,84,0.4)');
  p.rect(0, 5.18, 6, 5.27, IRON);
  for (let x = 0.08; x < 6; x += 0.24) p.rect(x, 4.32, x + 0.07, 5.2, IRON);
  p.rect(0, 7.7, 6, 7.82, 'rgba(128,120,104,0.3)');
  p.rect(0, 11.85, 6, 12.5, '#ffffff');
  p.rect(0, 11.7, 6, 11.85, 'rgba(110,100,84,0.45)');
  for (let x = 0.1; x < 6; x += 0.4) p.rect(x, 11.87, x + 0.2, 12.08, 'rgba(120,112,98,0.4)');
}

/** Ministère de Whitehall : 12 m × 14 m, pierre de Portland, soubassement à bossages, colonnes engagées, balustrade. */
function ministry(p: FacadeBrush): void {
  p.rect(0, 0, 12, 14, '#ece6d6');
  for (let y = 0.65; y < 4.6; y += 0.65) p.rect(0, y, 12, y + 0.09, 'rgba(110,102,86,0.4)');
  for (let i = 0; i < 4; i++) {
    const cx = 1.5 + i * 3;
    if (i === 1) {
      p.arch(cx - 1.15, 0, cx + 1.15, 4, '#fbf7ea');
      p.arch(cx - 0.9, 0, cx + 0.9, 3.7, '#1f3a63');
      p.rect(cx - 0.04, 0, cx + 0.04, 2.7, '#14284a');
      p.rect(cx - 0.9, 2.7, cx + 0.9, 2.82, '#e2b93e');
    } else {
      p.arch(cx - 0.85, 0.7, cx + 0.85, 3.8, '#fbf7ea');
      p.arch(cx - 0.65, 0.9, cx + 0.65, 3.6, GLASS);
      p.rect(cx - 0.04, 0.9, cx + 0.04, 3.5, '#fbf7ea');
      p.rect(cx - 0.65, 2.3, cx + 0.65, 2.38, '#fbf7ea');
    }
    sash(p, cx, 5.7, 1.3, 2.7, '#fbf7ea');
    p.rect(cx - 1, 8.85, cx + 1, 9.05, '#fbf7ea');
    sash(p, cx, 9.7, 1.2, 1.7, '#fbf7ea');
  }
  for (let x = 0; x <= 12; x += 3) {
    p.rect(x - 0.32, 5, x + 0.32, 11.8, '#fbf8ee');
    p.rect(x + 0.18, 5, x + 0.34, 11.8, 'rgba(110,102,86,0.35)');
    p.rect(x - 0.45, 11.4, x + 0.45, 11.8, '#fbf8ee');
  }
  p.rect(0, 4.6, 12, 5.05, '#fbf8ee');
  p.rect(0, 11.8, 12, 12.6, '#fbf8ee');
  p.rect(0, 11.7, 12, 11.82, 'rgba(110,102,86,0.45)');
  p.rect(0, 12.6, 12, 14, '#cfc8b6');
  for (let x = 0.15; x < 12; x += 0.5) p.rect(x, 12.7, x + 0.26, 13.65, '#fbf8ee');
  p.rect(0, 13.65, 12, 14, '#fbf8ee');
}

/** Brique rouge à bandeaux de pierre : 12 m × 14 m. */
function banded(p: FacadeBrush): void {
  bricks(p, '#b2492f', 14);
  for (let y = 4; y < 13; y += 1.15) p.rect(0, y, 12, y + 0.4, '#f1e6cf');
  p.rect(0, 0, 12, 3.9, '#e9dcc2');
  for (let y = 0.65; y < 3.8; y += 0.65) p.rect(0, y, 12, y + 0.08, 'rgba(120,96,66,0.4)');
  for (let i = 0; i < 4; i++) {
    const cx = 1.5 + i * 3;
    if (i === 2) door(p, cx, '#1f5a3a', 1.5, '#fbf4e2');
    else sash(p, cx, 0.9, 1.5, 2.2, '#fbf4e2');
    for (const [y, h] of [[4.8, 2.3], [8, 2.1], [11.1, 1.5]] as const) {
      p.rect(cx - 1, y - 0.2, cx + 1, y + h + 0.35, '#f1e6cf');
      sash(p, cx - 0.42, y, 0.68, h, null);
      sash(p, cx + 0.42, y, 0.68, h, null);
    }
  }
  p.rect(0, 13.3, 12, 14, '#f1e6cf');
  p.rect(0, 13.2, 12, 13.32, 'rgba(60,20,10,0.5)');
}

/** Immeuble victorien : 9 m × 13 m, terre cuite et bow-windows blancs, commerces au pied. */
function mansion(p: FacadeBrush): void {
  bricks(p, '#a84834', 23);
  shopfront(p, '#274a52', 'CRUMPET & CO', 0.1, 4.45);
  shopfront(p, '#7a2433', 'BROLLY CLINIC', 4.55, 8.9);
  for (const cx of [2.2, 6.8]) {
    p.rect(cx - 1.45, 4.1, cx + 1.45, 11, '#f7f0df');
    for (const y of [4.7, 7, 9.25]) {
      for (const [dx, w] of [[-0.95, 0.55], [0, 1], [0.95, 0.55]] as const) sash(p, cx + dx, y, w, 1.45, null);
      p.rect(cx - 1.45, y - 0.42, cx + 1.45, y - 0.3, 'rgba(120,96,66,0.35)');
    }
    p.rect(cx - 1.6, 11, cx + 1.6, 11.3, '#f7f0df');
  }
  for (const y of [4.9, 7.2, 9.45]) sash(p, 4.5, y, 0.75, 1.4);
  p.rect(0, 11.9, 9, 12.2, '#f1e6cf');
  p.rect(0, 12.7, 9, 13, '#f1e6cf');
}

/** Immeuble de la City : 9 m × 15 m, pierre claire, arcades de banque, fenêtres groupées. */
function cityStone(p: FacadeBrush): void {
  p.rect(0, 0, 9, 15, '#e3d9c3');
  p.rect(0, 0, 9, 4.6, '#cfc3a9');
  for (let y = 0.7; y < 4.5; y += 0.7) p.rect(0, y, 9, y + 0.08, 'rgba(96,84,62,0.4)');
  for (let i = 0; i < 3; i++) {
    const cx = 1.5 + i * 3;
    p.arch(cx - 1.1, 0, cx + 1.1, 4.2, '#f2ead8');
    p.arch(cx - 0.85, 0, cx + 0.85, 3.95, i === 1 ? '#5b2030' : '#3f5563');
    p.rect(cx - 0.85, 2.7, cx + 0.85, 2.82, '#dcb347');
    p.rect(cx - 0.04, 0, cx + 0.04, 3.9, i === 1 ? '#3c121d' : '#dcb347');
    for (const y of [5.5, 8.2, 10.9]) {
      p.rect(cx - 1.12, y - 0.15, cx + 1.12, y + 1.95, '#f4eddc');
      for (const dx of [-0.52, 0.52]) sash(p, cx + dx, y, 0.8, 1.75, null);
    }
    p.rect(i * 3 - 0.2, 4.6, i * 3 + 0.2, 13.4, '#f4eddc');
  }
  p.rect(0, 4.6, 9, 5, '#f4eddc');
  p.rect(0, 13.4, 9, 14.1, '#f4eddc');
  p.rect(0, 13.28, 9, 13.42, 'rgba(96,84,62,0.5)');
  p.rect(0, 14.1, 9, 15, '#c9bda3');
}

/** Mur-rideau : 8 m × 16 m, quatre niveaux, bureaux allumés. */
function glassWall(p: FacadeBrush): void {
  p.rect(0, 0, 8, 16, '#8fb4c4');
  const rand = mulberry32(30);
  for (let y = 0; y < 16; y += 2)
    for (let x = 0; x < 8; x += 1) {
      const r = rand();
      p.rect(x + 0.06, y + 0.3, x + 0.94, y + 1.94, r > 0.87 ? '#ffe3a0' : r > 0.6 ? '#a9ccd9' : r > 0.3 ? '#7ba4b6' : '#6892a6');
    }
  for (let y = 0; y < 16; y += 2) p.rect(0, y, 8, y + 0.26, '#d8e4e8');
  for (let x = 0; x < 8; x += 2) p.rect(x, 0, x + 0.13, 16, '#d8e4e8');
}

/** Entrepôt des docks : 10 m × 13 m, brique claire ou brune, portes de levage superposées, nom peint. */
function warehouse(p: FacadeBrush, wall: string, paint: string, name: string, seed: number): void {
  bricks(p, wall, seed);
  p.rect(0, 0, 10, 0.8, '#8d8374');
  for (const y of [3.95, 7.05]) p.rect(0, y, 10, y + 0.22, '#d9c7a4');
  for (const y of [0.9, 4.5, 7.6]) {
    for (const cx of [1.8, 8.2]) {
      p.arch(cx - 1.2, y, cx + 1.2, y + 2.6, '#e6d3ae');
      p.arch(cx - 1, y + 0.1, cx + 1, y + 2.4, '#4a6370');
      p.rect(cx - 1, y + 1.3, cx + 1, y + 2, 'rgba(190,212,222,0.35)');
      for (let x = -0.66; x < 0.9; x += 0.33) p.rect(cx + x - 0.03, y + 0.1, cx + x + 0.03, y + 2.2, paint);
      for (let q = 0.55; q < 2.2; q += 0.55) p.rect(cx - 1, y + q, cx + 1, y + q + 0.06, paint);
    }
    p.rect(3.75, y - 0.05, 6.25, y + 2.75, '#e6d3ae');
    p.rect(3.95, y, 6.05, y + 2.6, paint);
    p.rect(4.97, y, 5.03, y + 2.6, 'rgba(0,0,0,0.45)');
    for (const s of [-1, 1]) p.rect(5 + s * 0.52 - 0.32, y + 1.4, 5 + s * 0.52 + 0.32, y + 2.3, 'rgba(255,240,200,0.35)');
    for (const q of [0.3, 1.2]) p.rect(3.95, y + q, 6.05, y + q + 0.08, 'rgba(0,0,0,0.3)');
  }
  p.rect(0.4, 10.75, 9.6, 12.25, '#f3e8cd');
  p.text(name, 5, 11.5, 1.15, 8.6, '#2a2f38', 'bold', 'sans-serif');
  p.rect(0, 12.5, 10, 13, '#d9c7a4');
}

/** Maisonnette de mews : 5,4 m × 6,4 m, brique peinte, portes d'écurie colorées, jardinières. */
function mews(p: FacadeBrush, paint: string, bloom: string, left: boolean): void {
  p.rect(0, 0, 5.4, 6.4, '#fdfaf2');
  for (let y = 0.3; y < 6.4; y += 0.3) p.rect(0, y, 5.4, y + 0.04, 'rgba(150,140,120,0.25)');
  const g = left ? 1.75 : 3.65;
  const d = left ? 4.3 : 1.1;
  p.rect(g - 1.4, 0, g + 1.4, 2.75, '#e8e0cf');
  p.rect(g - 1.25, 0, g + 1.25, 2.6, paint);
  for (let x = -1.05; x < 1.2; x += 0.35) p.rect(g + x, 0.1, g + x + 0.05, 2.5, 'rgba(0,0,0,0.25)');
  p.rect(g - 0.03, 0, g + 0.03, 2.6, 'rgba(0,0,0,0.5)');
  p.rect(d - 0.6, 0, d + 0.6, 2.5, '#e8e0cf');
  p.rect(d - 0.45, 0, d + 0.45, 2.3, paint);
  p.rect(d - 0.3, 1.4, d + 0.3, 2.05, GLASS);
  for (const x of [1.4, 4]) {
    sash(p, x, 3.75, 1.2, 1.5, null);
    flowers(p, x, 3.42, 1.45, bloom);
  }
  p.rect(0, 5.95, 5.4, 6.4, '#ded5c2');
}

/** Pignon mitoyen : brique sombre, fenêtres rares ou réclame peinte à demi effacée. */
function gable(p: FacadeBrush, ad: readonly [string, string, string, string] | null): void {
  const { mw, mh } = p;
  bricks(p, '#93694c', 31);
  p.rect(mw * 0.47, 0, mw * 0.54, mh, 'rgba(50,26,14,0.22)');
  if (!ad) {
    for (const [x, y] of [[2.4, 4.4], [2.4, 7.6], [7.2, 7.6]] as const) sash(p, x, y, 1, 1.6);
    return;
  }
  const [a, b, c, bg] = ad;
  p.rect(mw * 0.07, mh * 0.34, mw * 0.93, mh * 0.93, '#efe3c4');
  p.rect(mw * 0.095, mh * 0.36, mw * 0.905, mh * 0.91, bg);
  p.text(a, mw / 2, mh * 0.8, mh * 0.12, mw * 0.72, '#f6e9c6');
  p.text(b, mw / 2, mh * 0.63, mh * 0.16, mw * 0.72, '#ffd45e');
  p.text(c, mw / 2, mh * 0.46, mh * 0.075, mw * 0.72, '#f6e9c6', 'italic');
  const rand = mulberry32(17);
  for (let k = 0; k < 70; k++) {
    const x = mw * (0.08 + rand() * 0.78);
    const y = mh * (0.35 + rand() * 0.56);
    p.rect(x, y, x + 0.45, y + 0.1, 'rgba(147,105,76,0.5)');
  }
}

/** Écran de Piccadilly : 6 m × 4 m, publicité inventée. */
function screen(p: FacadeBrush, bg: string, fg: string, a: string, b: string, blob: string): void {
  p.rect(0, 0, 6, 4, bg);
  for (let i = 0; i < 6; i++) p.rect(i, 0, i + 0.5, 0.35, blob);
  const g = p.g;
  g.fillStyle = blob;
  g.beginPath();
  g.ellipse(p.X(4.9), p.Y(2.9), p.X(0.85) - p.X(0), p.X(0.85) - p.X(0), 0, 0, Math.PI * 2);
  g.fill();
  p.text(a, 2.9, 2.55, 1.5, 5.4, fg, 'bold', 'sans-serif');
  p.text(b, 3, 1.05, 0.7, 5.2, fg, 'bold', 'sans-serif');
}

/** Ardoise de Galles et lucarnes blanches. */
function slates(p: FacadeBrush): void {
  p.rect(0, 0, 6, 3, '#f0f2f5');
  for (let y = 0, r = 0; y < 3; y += 0.36, r++) {
    p.rect(0, y, 6, y + 0.06, 'rgba(30,36,46,0.34)');
    for (let x = (r % 2) * 0.3; x < 6; x += 0.6) p.rect(x, y, x + 0.05, y + 0.36, 'rgba(30,36,46,0.24)');
  }
  p.rect(0, 0, 6, 0.2, 'rgba(0,0,0,0.3)');
  p.rect(2.1, 0.4, 3.9, 2.4, '#ffffff');
  p.rect(2.35, 0.6, 3.65, 2.1, '#55626d');
  p.rect(2.97, 0.6, 3.03, 2.1, '#ffffff');
}

/** Mur de quai : granit, algues au ras de l'eau, couronnement clair. */
function quay(p: FacadeBrush): void {
  p.rect(0, 0, 4, 1.4, '#a29c90');
  for (let y = 0, r = 0; y < 1.1; y += 0.36, r++) for (let x = -0.5 * (r % 2); x < 4; x += 1) p.rect(x + 0.04, y + 0.04, x + 0.96, y + 0.33, r % 2 ? '#b5aea0' : '#aaa395');
  p.rect(0, 0, 4, 0.4, 'rgba(58,86,62,0.6)');
  p.rect(0, 1.12, 4, 1.4, '#d9d3c5');
}

const georg = (o: House): AtlasCell => ({ w: 144, h: 288, mw: 6, mh: 12.5, paint: (p) => georgian(p, o) });
const stuc = (d: string, shop: readonly [string, string] | null = null): AtlasCell => ({ w: 144, h: 288, mw: 6, mh: 12.5, paint: (p) => stucco(p, d, shop) });
const ecran = (bg: string, fg: string, a: string, b: string, blob: string): AtlasCell => ({ w: 168, h: 112, mw: 6, mh: 4, paint: (p) => screen(p, bg, fg, a, b, blob) });

const CELLS: Record<string, AtlasCell> = {
  geoJaune: georg({ wall: '#cda868', door: '#c8102e', bloom: '#e2466f', seed: 1 }),
  geoBrune: georg({ wall: '#96603f', door: '#1f4f9c', seed: 2 }),
  geoRouge: georg({ wall: '#ae5136', door: '#1f6b45', bloom: '#f2c53d', seed: 3 }),
  geoThe: georg({ wall: '#cda868', shop: ['#1f5a4a', 'FOG & SONS'], seed: 4 }),
  geoLivres: georg({ wall: '#96603f', shop: ['#2b3f7a', 'DAMP BOOKS'], bloom: '#e2466f', seed: 5 }),
  geoFleurs: georg({ wall: '#ae5136', shop: ['#b8324a', 'PETAL & MUD'], bloom: '#f6a13a', seed: 6 }),
  stucNoir: stuc('#15161a'),
  stucCafe: stuc('#15161a', ['#d9702c', 'SCONE ALONE']),
  ministere: { w: 240, h: 288, mw: 12, mh: 14, paint: ministry },
  bandeaux: { w: 240, h: 288, mw: 12, mh: 14, paint: banded },
  victorien: { w: 192, h: 288, mw: 9, mh: 13, paint: mansion },
  city: { w: 192, h: 288, mw: 9, mh: 15, paint: cityStone },
  dockJaune: { w: 208, h: 256, mw: 10, mh: 13, paint: (p) => warehouse(p, '#c79f63', '#2c5f8a', 'MARMALADE WHARF', 7) },
  dockBrun: { w: 208, h: 256, mw: 10, mh: 13, paint: (p) => warehouse(p, '#a05f41', '#2f6b4f', 'BISCUIT WHARF', 8) },
  verre: { w: 128, h: 256, mw: 8, mh: 16, paint: glassWall },
  pignon: { w: 160, h: 176, mw: 10, mh: 12, paint: (p) => gable(p, null) },
  pignonPub: { w: 160, h: 176, mw: 10, mh: 12, paint: (p) => gable(p, ['TAKE', 'MORE TEA', 'it is only drizzle', '#23456b']) },
  mewsA: { w: 128, h: 160, mw: 5.4, mh: 6.4, paint: (p) => mews(p, '#2f6fae', '#e2466f', true) },
  mewsB: { w: 128, h: 160, mw: 5.4, mh: 6.4, paint: (p) => mews(p, '#2f7a55', '#f2c53d', false) },
  ecranThe: ecran('#e8255f', '#ffffff', 'TEA', "O'CLOCK", '#ffd21f'),
  ecranFile: ecran('#16a3c9', '#fff6cf', 'QUEUE', 'HERE, PLEASE', '#0b4f86'),
  ecranPluie: ecran('#5a2fc2', '#d8f6ff', 'RAIN+', 'now in colour', '#ff8a1f'),
  ecranPardon: ecran('#ffcf1c', '#1b1b1b', 'SORRY', 'the musical', '#e8255f'),
  ardoise: { w: 160, h: 96, mw: 6, mh: 3, paint: slates },
  quai: { w: 64, h: 64, mw: 4, mh: 1.4, paint: quay },
};

export function londonAtlas(): FacadeAtlas {
  return createFacadeAtlas(CELLS);
}

const SLATE = [0x5d6672, 0x68717c, 0x525b66];
const POT = 0x8f5a42;

export type TownStyle = BlockStyle & { h: readonly [number, number] };

const terrace = (facades: ReadonlyArray<string>, tints: ReadonlyArray<number>, more: Partial<TownStyle> = {}): TownStyle => ({
  facades,
  bay: 6,
  roof: 'mansard',
  roofCell: 'ardoise',
  roofColors: SLATE,
  roofHeight: 2.6,
  tints,
  chimneys: 2,
  chimneyColor: POT,
  h: [11.6, 13.4],
  ...more,
});

const BRICK_TINTS = [0xffffff, 0xf6ede2, 0xfff4e4, 0xebdfd2];
/** Couleurs de stuc : blanc dominant, pastels de rue commerçante. */
const PASTELS = [0xffffff, 0xf7cdd2, 0xffffff, 0xbfdcec, 0xf9e3a4, 0xffffff, 0xcfe5c8, 0xe3d2ee];

export const GEORGIAN: TownStyle = terrace(['geoJaune', 'geoBrune', 'geoRouge', 'geoJaune', 'geoRouge', 'geoLivres'], BRICK_TINTS);
export const CRESCENT: TownStyle = terrace(['stucNoir'], [0xffffff, 0xfdf8ee, 0xffffff, 0xf8f1e2], { h: [12.6, 12.6] });
export const HIGH_STREET: TownStyle = terrace(['geoThe', 'stucCafe', 'geoFleurs', 'stucNoir', 'geoLivres', 'geoRouge', 'stucCafe', 'geoJaune'], PASTELS);
export const WHITEHALL: TownStyle = terrace(['ministere', 'bandeaux', 'ministere'], [0xffffff, 0xfaf4e6], { bay: 12, roofHeight: 2.2, chimneys: 1, h: [13.4, 15.6] });
export const MANSIONS: TownStyle = terrace(['victorien', 'victorien', 'city'], [0xffffff, 0xfaf0e2, 0xffe9d6], { bay: 9, h: [12.6, 14.6] });
export const CITY: TownStyle = terrace(['city', 'city', 'bandeaux', 'victorien', 'verre'], [0xffffff, 0xf5efe2, 0xfffaf0], { bay: 9.5, roofHeight: 1.8, chimneys: 1, h: [14, 18.5] });
export const DOCKS: TownStyle = terrace(['dockJaune', 'dockBrun'], [0xffffff, 0xf6ead8, 0xffeedd], { bay: 10, roofHeight: 1.8, chimneys: 0, h: [12.4, 14.4] });
export const MEWS: TownStyle = terrace(['mewsA', 'mewsB'], [0xffffff, 0xf9dfe2, 0xd9e8f2, 0xfaeebf, 0xffffff, 0xdcebd5], { bay: 5.4, h: [6, 6.7], roofHeight: 1.6, chimneys: 1 });

// ---------------------------------------------------------------------------
// Horizon
// ---------------------------------------------------------------------------

interface RowInk {
  walls: ReadonlyArray<string>;
  roofs: ReadonlyArray<string>;
  win: string;
  pot: string;
}

/** Terrasses vues de loin : parapets, brisis d'ardoise, souches de cheminées à chaque mitoyenneté. */
function terraceRow(g: CanvasRenderingContext2D, w: number, h: number, rand: () => number, base: number, amp: number, ink: RowInk): void {
  let x = 0;
  while (x < w) {
    const bw = Math.min(w - x, 22 + rand() * 40);
    const bh = base + (rand() - 0.5) * amp;
    const y = h - bh;
    g.fillStyle = ink.roofs[Math.floor(rand() * ink.roofs.length)];
    g.beginPath();
    g.moveTo(x, y + 1);
    g.lineTo(x + 3, y - 7);
    g.lineTo(x + bw - 3, y - 7);
    g.lineTo(x + bw + 1, y + 1);
    g.fill();
    g.fillStyle = ink.pot;
    for (let q = 0; q < bw - 6; q += 14) {
      g.fillRect(x + q, y - 13, 5, 13);
      g.fillRect(x + q + 0.5, y - 15, 1.4, 3);
      g.fillRect(x + q + 3, y - 15, 1.4, 3);
    }
    g.fillStyle = ink.walls[Math.floor(rand() * ink.walls.length)];
    g.fillRect(x, y, bw + 1, bh);
    g.fillStyle = ink.win;
    for (let yy = y + 5; yy < h; yy += 8) for (let xx = x + 3; xx < x + bw - 3; xx += 6) g.fillRect(xx, yy, 2.6, 4.6);
    x += bw;
  }
}

/** Clocher baroque à étages et flèche. */
function steeple(g: CanvasRenderingContext2D, x: number, h: number, H: number, body: string, top: string): void {
  g.fillStyle = body;
  g.fillRect(x - 6, h - H * 0.6, 12, H);
  g.fillRect(x - 7, h - H * 0.62, 14, 2);
  g.fillRect(x - 4, h - H * 0.74, 8, H * 0.2);
  g.fillStyle = top;
  g.beginPath();
  g.moveTo(x - 4, h - H * 0.74);
  g.lineTo(x, h - H);
  g.lineTo(x + 4, h - H * 0.74);
  g.fill();
}

function tower(g: CanvasRenderingContext2D, x: number, w: number, y: number, H: number, body: string, line: string, slant = 0): void {
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - H + slant);
  g.lineTo(x + w, y - H);
  g.lineTo(x + w, y);
  g.fill();
  g.fillStyle = line;
  for (let q = y - H + slant + 5; q < y; q += 6) g.fillRect(x + 2, q, w - 4, 1.6);
}

/** Deux couronnes : au loin tours de la City et de Canary, dômes et clochers ; plus près, les terrasses. */
export const LONDON_SKYLINE: ReadonlyArray<SkylineLayer> = [
  {
    radius: 700,
    y0: -12,
    y1: 96,
    repeat: 2,
    paint: (g, w, h, rand) => {
      const far = '#aebcc9';
      const line = '#9dadbc';
      for (const [x, tw, th, sl] of [[180, 24, 92, 0], [212, 18, 108, 16], [238, 26, 84, 0], [272, 16, 72, 0], [296, 22, 98, 12], [1220, 24, 104, 0], [1252, 26, 88, 0], [1286, 20, 76, 10]] as const) tower(g, x, tw, h, th, far, line, sl);
      g.fillStyle = far;
      g.beginPath();
      g.moveTo(1240 - 9, h - 104);
      g.lineTo(1232, h - 116);
      g.lineTo(1244, h - 104);
      g.fill();
      for (const [x, H] of [[60, 78], [430, 88], [640, 74], [860, 92], [1060, 80], [1480, 90], [1700, 76], [1930, 86]] as const) steeple(g, x, h, H, '#b9bfc6', '#a4aeb9');
      // dôme lointain
      g.fillStyle = '#b4bec6';
      g.fillRect(742, h - 62, 36, 62);
      g.beginPath();
      g.ellipse(760, h - 62, 16, 19, 0, Math.PI, 0);
      g.fill();
      g.fillRect(758.5, h - 92, 3, 14);
      terraceRow(g, w, h, rand, 40, 12, { walls: ['#c2bcb6', '#c9c4bc', '#bcb0a8'], roofs: ['#a6adb7', '#aeb2ba'], win: '#a9acb2', pot: '#b5a29a' });
    },
  },
  {
    radius: 560,
    y0: -12,
    y1: 54,
    repeat: 3,
    paint: (g, w, h, rand) => {
      steeple(g, 420, h, 122, '#d5cfbf', '#8a959f');
      steeple(g, 1330, h, 112, '#c9a98e', '#7f8a95');
      tower(g, 850, 44, h, 104, '#b8c6cd', '#98aab5');
      tower(g, 1760, 40, h, 96, '#c4bcae', '#a39f98');
      terraceRow(g, w, h, rand, 60, 20, {
        walls: ['#b98f74', '#c9ad84', '#a97b65', '#dcd5c5', '#c49a80', '#d2bd98'],
        roofs: ['#7e8893', '#88919b', '#757f8b'],
        win: '#7d8289',
        pot: '#a56f57',
      });
    },
  },
];
