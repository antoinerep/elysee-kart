/** Caventou : rue Louis Spriet et le fond de la rue Abélard, de part et d'autre de l'accès (inventé) à la voie ferrée. */
import { house } from './houses';
import { Face, PAL } from './kit';
import { FACADE } from './layout';
import { Axis, STREET, type Town } from './town';

const ORANGE = 0xb5603f;

export function buildSpriet(t: Town): void {
  const S = STREET.spriet;
  const A = STREET.abelard;
  const m = t.mass;
  const orange = (i: number): { brick: number; frame: number; trim: readonly [number, number]; garage: boolean; garageDoor: number; tiles: number } => ({
    brick: [ORANGE, 0xa9563a, 0xbe6b47][i % 3], frame: PAL.white, trim: [PAL.white, PAL.white], garage: i % 2 === 0, garageDoor: PAL.white, tiles: [PAL.tileRed, PAL.tileBrown][i % 2],
  });
  // gauche : immeuble de brique rouge à lucarnes, puis maisons
  redBlock(S.face(m, 14, 46, -FACADE));
  t.row(S, -FACADE, 46.4, 98, { tall: 0.1, style: orange });
  archHouse(S.face(m, 98.4, 107.4, -FACADE));
  t.row(S, -FACADE, 107.8, 176, { tall: 0.15, style: orange });
  // droite
  t.row(S, FACADE, 10, 82, { tall: 0.1, style: (i) => orange(i + 1) });
  octagonHouse(S.face(m, 82.4, 90.4, FACADE));
  t.row(S, FACADE, 90.8, 172, { tall: 0.1, style: orange });
  // au bout : rangée basse de brique de part et d'autre de l'accès, bouts de rue fermés
  t.row(A, -FACADE, 294, 320, { tall: 0 });
  t.row(A, -FACADE, 338, 366, { tall: 0 });
  t.row(A, FACADE, 294, 324, { tall: 0 });
  t.row(A, FACADE, 340, 366, { tall: 0 });
  t.row(new Axis(A.at(290, -14), A.at(290, 14)), 4, 0, 28);
  t.row(new Axis(A.at(371, -14), A.at(371, 14)), -4, 0, 28);
  const B = STREET.berthelotFar;
  t.row(B, -FACADE, 150, 172, {});
  t.row(new Axis(B.at(222, -16), B.at(222, 6)), -4, 0, 22);
  t.row(B, -FACADE, 192, 214, {});
}

/** Immeuble de trois niveaux, brique rouge, grandes lucarnes blanches. */
function redBlock(f: Face): void {
  const w = 32;
  f.block(0, w, 0, 9, -9, 0, 0x8e3b31, 'brick', true);
  f.block(-0.2, w + 0.2, 9, 9.35, -9.2, 0.35, PAL.white, 'none', true);
  f.shape([[0, 9.35], [w, 9.35], [w - 1, 12], [1, 12]], -0.4, PAL.slate, 'tile');
  f.block(1, w - 1, 9.35, 12, -8, -0.45, PAL.slate, 'tile', true);
  for (let k = 0; k < 8; k++) {
    const u = 1.2 + k * 3.85;
    for (const y of [1, 4.1, 6.9]) {
      if (y < 2 && k === 4) {
        f.rect(u, u + 2.3, 0, 2.7, 0.03, PAL.white);
        f.rect(u + 0.2, u + 2.1, 0.1, 2.5, 0.05, 0x2f3a44);
        continue;
      }
      f.rect(u - 0.1, u + 2.1, y - 0.1, y + 1.6, 0.03, PAL.white);
      f.rect(u + 0.05, u + 0.95, y, y + 1.5, 0.05, PAL.glass);
      f.rect(u + 1.05, u + 1.95, y, y + 1.5, 0.05, (k + y) % 3 < 1 ? PAL.curtain : PAL.glass);
    }
    if (k % 2) continue;
    f.block(u - 0.2, u + 2.2, 9.35, 11.6, -1.4, 0.05, PAL.white, 'none', true);
    f.rect(u + 0.1, u + 1.9, 9.7, 11.2, 0.08, PAL.glass);
  }
}

/** Maison à arcs de brique, bandeaux crème en créneaux, comble mansardé sombre. */
function archHouse(f: Face): void {
  const w = 9;
  house(f, { w, eaves: 6.4, brick: 0x8c4b3d, bare: true, roof: 'mansard', tiles: 0x3a3d44, rise: 0, depth: 9 });
  for (const y of [3.1, 6]) for (let k = 0; k < 18; k++) f.rect(k * 0.5, k * 0.5 + 0.5, y + (k % 2 ? 0 : 0.14), y + 0.34, 0.04, PAL.cream);
  for (const [u, b, h, c] of [[0.6, 0, 2.5, PAL.white], [4, 0.7, 1.9, PAL.glass], [6.7, 0.7, 1.9, PAL.glass], [0.8, 3.7, 1.8, PAL.glass], [3.8, 3.7, 1.8, PAL.glass], [6.7, 3.7, 1.8, PAL.glass]] as const) {
    const ww = b ? 1.6 : 2.4;
    const arc = (r: number, w0: number, col: number): void => {
      const top = b + h - 0.5;
      f.shape([[u - r, b], [u + ww + r, b], ...Array.from({ length: 9 }, (_, i) => [u + ww / 2 + (ww / 2 + r) * Math.cos((i * Math.PI) / 8), top + (0.5 + r) * Math.sin((i * Math.PI) / 8)] as const)], w0, col);
    };
    arc(0.2, 0.03, 0xc9674a);
    arc(0, 0.05, PAL.white);
    if (c !== PAL.white) arc(-0.12, 0.06, c);
  }
}

/** Maison grise à fenêtre octogonale. */
function octagonHouse(f: Face): void {
  const w = 8;
  house(f, { w, eaves: 6, brick: 0xb3b6b6, skin: 'none', sideBrick: 0xa5a8a8, bare: true, roof: 'gable', tiles: PAL.slate, depth: 9 });
  const oct = (r: number, d: number, c: number): void => f.shape(Array.from({ length: 8 }, (_, i) => [2.1 + r * Math.cos(((i + 0.5) * Math.PI) / 4), 4.5 + r * Math.sin(((i + 0.5) * Math.PI) / 4)] as const), d, c);
  oct(0.95, 0.03, PAL.white);
  oct(0.75, 0.05, PAL.glass);
  f.rect(2.05, 2.15, 3.8, 5.2, 0.06, PAL.white);
  f.rect(4.4, 7.2, 3.6, 5.2, 0.03, PAL.white);
  f.rect(4.55, 7.05, 3.75, 5.05, 0.05, PAL.glass);
  f.rect(0.8, 1.9, 0, 2.3, 0.04, 0x3f5a6a);
  f.rect(3.6, 7.2, 0, 2.4, 0.03, PAL.white);
  for (let k = 0; k < 5; k++) f.rect(3.7, 7.1, 0.12 + k * 0.45, 0.5 + k * 0.45, 0.05, 0xe4e4e0);
}
