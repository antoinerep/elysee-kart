/**
 * Caventou : fresque des trois longs murs de l'école, fresque de la maison d'Abélard, pancartes et banderole de la petite manif,
 * panneaux du passage et du chantier. Un seul atlas peint au chargement, un maillage, un appel de dessin. Tous les motifs
 * sont dessinés pour le jeu.
 */
import * as THREE from 'three';
import { createToonMaterial, mulberry32 } from '../../TrackBuilder';
import type { ManifClock } from '../paris/manifFigures';

type Cell = readonly [x: number, y: number, w: number, h: number];
type G = CanvasRenderingContext2D;
const S = 1024;
const CARD = { w: 200, h: 126 } as const;
/** Pancartes : quatre pour l'école d'ici, deux pour la neuve, puis deux dessins sans texte. */
export const PLACARDS = ['Touche pas|à mon préau', 'On est|bien ici', 'Une école, pas|un rond-point', 'Ma marelle|reste là', 'Vive|le neuf !', 'Des toilettes|qui ferment !'] as const;
export const BANNER = 'L’école reste au cœur du quartier';
const CELLS = {
  ronds: [0, 0, 1024, 170],
  chenille: [0, 172, 1024, 170],
  oiseaux: [0, 344, 1024, 170],
  banderole: [0, 516, 768, 84],
  bois: [772, 520, 24, 24],
  verso: [800, 520, 24, 24],
  carte0: [0, 602, CARD.w, CARD.h],
  carte1: [204, 602, CARD.w, CARD.h],
  carte2: [408, 602, CARD.w, CARD.h],
  carte3: [612, 602, CARD.w, CARD.h],
  carte4: [816, 602, CARD.w, CARD.h],
  carte5: [0, 732, CARD.w, CARD.h],
  carte6: [204, 732, CARD.w, CARD.h],
  carte7: [408, 732, CARD.w, CARD.h],
  maison: [612, 732, 326, 288],
  passage: [0, 862, 420, 80],
  chantier: [0, 944, 300, 76],
  signatures: [424, 862, 184, 76],
} as const satisfies Record<string, Cell>;
export type MuralId = keyof typeof CELLS;

const TAU = Math.PI * 2;

function atlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, S, S);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const cell = (id: MuralId, bg: string | null, draw: (w: number, h: number) => void): void => {
    const [x, y, w, h] = CELLS[id];
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
    }
    draw(w, h);
    g.restore();
  };
  cell('ronds', '#17181c', (w, h) => rounds(g, w, h));
  cell('chenille', '#16244f', (w, h) => caterpillar(g, w, h));
  cell('oiseaux', '#e6d3ae', (w, h) => birds(g, w, h));
  cell('bois', '#8a6238', () => undefined);
  cell('verso', '#d9cfb8', () => undefined);
  cell('banderole', '#fbf7ea', (w, h) => {
    g.fillStyle = '#c8313a';
    g.font = '900 40px sans-serif';
    g.fillText(BANNER, w / 2, h / 2 + 2, w - 40);
    g.strokeStyle = '#2f6db3';
    g.lineWidth = 6;
    g.strokeRect(6, 6, w - 12, h - 12);
  });
  const INK = ['#1d2a5a', '#a5232c', '#17181a', '#245c36', '#ffffff', '#1d2a5a'];
  const BG = ['#ffe169', '#fdf8ea', '#bfe3f2', '#fdf8ea', '#2f8f5a', '#f7b9cf'];
  PLACARDS.forEach((s, i) =>
    cell(`carte${i}` as MuralId, BG[i], (w, h) => {
      g.fillStyle = INK[i];
      const lines = s.split('|');
      const size = Math.max(...lines.map((l) => l.length)) > 12 ? 28 : 34;
      g.font = `900 ${size}px sans-serif`;
      lines.forEach((l, k) => g.fillText(l, w / 2, h / 2 + (k - (lines.length - 1) / 2) * 42, w - 16));
    }),
  );
  cell('carte6', '#fdf8ea', () => {
    g.fillStyle = '#d7354a';
    heart(g, 100, 60, 44);
  });
  cell('carte7', '#ffe9a8', () => {
    // un préau et son soleil
    g.fillStyle = '#23a79c';
    g.fillRect(30, 46, 120, 16);
    for (const x of [38, 88, 136]) g.fillRect(x, 60, 8, 48);
    g.fillStyle = '#f28c1e';
    g.beginPath();
    g.arc(168, 28, 15, 0, TAU);
    g.fill();
  });
  cell('maison', null, (w, h) => houseMural(g, w, h));
  cell('passage', '#1f3f7d', (w, h) => {
    g.fillStyle = '#ffffff';
    g.font = '900 46px sans-serif';
    g.fillText('PASSAGE', w / 2, h / 2 + 2, 230);
    g.fillStyle = '#ffcf3a';
    for (const x of [48, w - 48]) {
      g.beginPath();
      for (const [a, b] of [[-26, -8], [0, -28], [26, -8], [10, -8], [10, 26], [-10, 26], [-10, -8]]) g.lineTo(x + a, h / 2 + b);
      g.fill();
    }
  });
  cell('chantier', '#f0b428', (w, h) => {
    g.fillStyle = '#17181a';
    g.font = '900 34px sans-serif';
    g.fillText('ICI, UN CHANTIER', w / 2, h / 2 + 2, w - 24);
  });
  cell('signatures', '#fdf8ea', (w) => {
    g.fillStyle = '#1d2a5a';
    g.font = '900 24px sans-serif';
    g.fillText('SIGNEZ ICI', w / 2, 24, w - 16);
    g.strokeStyle = '#8b8f98';
    g.lineWidth = 3;
    for (const y of [46, 60]) {
      g.beginPath();
      g.moveTo(16, y);
      g.lineTo(w - 16, y);
      g.stroke();
    }
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function heart(g: G, x: number, y: number, r: number): void {
  g.beginPath();
  g.moveTo(x, y + r * 0.95);
  g.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.15, x, y - r * 0.35);
  g.bezierCurveTo(x + r * 0.7, y - r * 1.15, x + r * 1.5, y - r * 0.1, x, y + r * 0.95);
  g.fill();
}

const disc = (g: G, x: number, y: number, r: number, c: string): void => {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
};
const shape = (g: G, pts: readonly (readonly [number, number])[], c: string, edge = 0): void => {
  g.beginPath();
  for (const [x, y] of pts) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = c;
  g.fill();
  if (edge) {
    g.strokeStyle = '#17181c';
    g.lineWidth = edge;
    g.stroke();
  }
};

/** Mur noir : cercles emboîtés, chacun autour d'un animal ou d'un paysage. */
function rounds(g: G, w: number, h: number): void {
  const RINGS = [['#e8453c', '#ffd23f', '#2bb0ab'], ['#3f7fd0', '#f7b9cf', '#ff9b3d'], ['#8f55c0', '#a9e06a', '#f3f0e4'], ['#ff7f50', '#2f5fa8', '#ffe169'], ['#2fa866', '#f06a9b', '#bfe3f2']];
  const eyes = (x: number, y: number, d: number, r: number): void => {
    for (const s of [-1, 1]) {
      disc(g, x + s * d, y, r, '#ffffff');
      disc(g, x + s * d, y + 1, r * 0.5, '#17181c');
    }
  };
  const heads: ((x: number, y: number) => void)[] = [
    (x, y) => { // hérisson
      for (let k = 0; k < 11; k++) {
        const a = Math.PI + (k * Math.PI) / 10;
        shape(g, [[x + 26 * Math.cos(a - 0.2), y + 26 * Math.sin(a - 0.2)], [x + 43 * Math.cos(a), y + 43 * Math.sin(a)], [x + 26 * Math.cos(a + 0.2), y + 26 * Math.sin(a + 0.2)]], '#7a4b32');
      }
      disc(g, x, y + 4, 27, '#e8c79a');
      eyes(x, y, 11, 6);
      disc(g, x, y + 14, 5, '#17181c');
    },
    (x, y) => { // montagnes et lune
      shape(g, [[x - 44, y + 26], [x - 16, y - 24], [x + 6, y + 26]], '#5b7fb8');
      shape(g, [[x - 14, y + 26], [x + 16, y - 10], [x + 44, y + 26]], '#2f4f7a');
      disc(g, x + 20, y - 26, 9, '#fff3c0');
    },
    (x, y) => { // baleine
      g.fillStyle = '#3f7fd0';
      g.beginPath();
      g.ellipse(x - 4, y + 6, 34, 21, 0, 0, TAU);
      g.fill();
      shape(g, [[x + 26, y + 2], [x + 46, y - 18], [x + 42, y + 10]], '#3f7fd0');
      disc(g, x - 20, y, 4, '#ffffff');
      g.strokeStyle = '#bfe3f2';
      g.lineWidth = 4;
      for (const s of [-1, 1]) {
        g.beginPath();
        g.moveTo(x - 8, y - 16);
        g.quadraticCurveTo(x - 8, y - 36, x - 8 + s * 14, y - 32);
        g.stroke();
      }
    },
    (x, y) => { // mouton
      for (let k = 0; k < 9; k++) disc(g, x + 26 * Math.cos(k * 0.698), y + 24 * Math.sin(k * 0.698), 13, '#f3f0e4');
      g.fillStyle = '#4a4038';
      g.beginPath();
      g.ellipse(x, y + 4, 18, 23, 0, 0, TAU);
      g.fill();
      eyes(x, y - 2, 8, 5);
    },
    (x, y) => { // tournesol
      for (let k = 0; k < 12; k++) disc(g, x + 27 * Math.cos(k * 0.5236), y + 27 * Math.sin(k * 0.5236), 9, '#ffcf2b');
      disc(g, x, y, 20, '#7a4b32');
      eyes(x, y - 3, 8, 5);
    },
    (x, y) => { // tigre
      for (const s of [-1, 1]) disc(g, x + s * 24, y - 22, 10, '#f28c1e');
      disc(g, x, y, 31, '#f28c1e');
      disc(g, x, y + 13, 14, '#f8ead0');
      for (const [a, b] of [[-26, -4], [-26, 6], [26, -4], [26, 6]]) shape(g, [[x + a, y + b - 3], [x + a * 0.55, y + b], [x + a, y + b + 3]], '#17181c');
      shape(g, [[x - 4, y - 30], [x, y - 12], [x + 4, y - 30]], '#17181c');
      eyes(x, y - 6, 12, 6);
      disc(g, x, y + 9, 5, '#17181c');
    },
    (x, y) => { // voilier
      g.fillStyle = '#2f6db3';
      g.fillRect(x - 46, y + 16, 92, 40);
      shape(g, [[x - 26, y + 8], [x + 26, y + 8], [x + 16, y + 22], [x - 16, y + 22]], '#c8313a');
      shape(g, [[x - 2, y - 34], [x - 2, y + 4], [x - 26, y + 4]], '#f3f0e4');
      shape(g, [[x + 3, y - 26], [x + 3, y + 4], [x + 22, y + 4]], '#ffe169');
    },
    (x, y) => { // éléphant
      for (const s of [-1, 1]) disc(g, x + s * 27, y - 4, 19, '#8fa3b8');
      disc(g, x, y - 4, 23, '#a9bccf');
      g.strokeStyle = '#a9bccf';
      g.lineWidth = 13;
      g.beginPath();
      g.moveTo(x, y + 6);
      g.quadraticCurveTo(x, y + 36, x + 18, y + 32);
      g.stroke();
      eyes(x, y - 8, 10, 5);
    },
  ];
  const at = [68, 190, 318, 438, 562, 690, 816, 946];
  const rnd = mulberry32(77);
  for (let k = 0; k < 90; k++) disc(g, rnd() * w, rnd() * h, 2 + rnd() * 3, RINGS[k % 5][k % 3]);
  at.forEach((x, i) => {
    const y = h / 2 + (i % 2 ? 9 : -5);
    const R = i % 2 ? 58 : 73;
    const c = RINGS[i % 5];
    [1, 0.88, 0.78].forEach((k, j) => disc(g, x, y, R * k, c[j]));
    disc(g, x, y, R * 0.7, ['#26304a', '#f3dfa8', '#d8f0e4', '#5a3b6b'][i % 4]);
    g.save();
    g.beginPath();
    g.arc(x, y, R * 0.7, 0, TAU);
    g.clip();
    g.translate(x, y);
    g.scale(R / 73, R / 73);
    heads[i](0, 0);
    g.restore();
  });
}

/** Mur bleu nuit : une chenille à bottines, tout le long, sous les étoiles. */
function caterpillar(g: G, w: number, h: number): void {
  const rnd = mulberry32(41);
  for (let k = 0; k < 60; k++) disc(g, rnd() * w, rnd() * h * 0.7, 1.4 + rnd() * 2, '#fff3c0');
  disc(g, 930, 36, 24, '#ffe9a8');
  disc(g, 941, 30, 20, '#16244f');
  // herbes au pied
  for (let x = 0; x < w; x += 13) shape(g, [[x, h], [x + 5, h - 14 - 16 * rnd()], [x + 11, h]], ['#2fa38f', '#1f7f8a', '#3fb77a'][Math.floor(rnd() * 3)]);
  const y = (x: number): number => h * 0.53 + 27 * Math.sin(x / 74);
  const COL = ['#2f8fd0', '#53c9c0', '#1f6fb8', '#8fe0cf', '#3f58c8'];
  const n = 26;
  for (let k = 0; k < n; k++) {
    const x = 34 + k * 32.5;
    const cy = y(x);
    for (const s of [-7, 7]) {
      g.strokeStyle = '#0c1634';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(x + s, cy + 20);
      g.lineTo(x + s, cy + 37);
      g.stroke();
      shape(g, [[x + s - 4, cy + 34], [x + s + 4, cy + 34], [x + s + 9, cy + 43], [x + s - 4, cy + 43]], k % 2 ? '#ffcf3a' : '#f06a9b');
    }
    disc(g, x, cy, 27, COL[k % 5]);
    disc(g, x, cy, 18, COL[(k + 2) % 5]);
    disc(g, x, cy, 8, k % 3 ? '#fdf8ea' : '#ffcf3a');
  }
  const [hx, hy] = [34 + n * 32.5 + 8, y(34 + n * 32.5) - 8];
  g.strokeStyle = '#8fe0cf';
  g.lineWidth = 5;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(hx + s * 10, hy - 30);
    g.quadraticCurveTo(hx + s * 12, hy - 50, hx + s * 24, hy - 50);
    g.stroke();
    disc(g, hx + s * 25, hy - 50, 6, '#ffcf3a');
  }
  disc(g, hx, hy, 38, '#53c9c0');
  for (const s of [-1, 1]) {
    disc(g, hx + s * 14, hy - 6, 11, '#ffffff');
    disc(g, hx + s * 14 + 3, hy - 5, 5, '#0c1634');
    disc(g, hx + s * 25, hy + 11, 6, '#f7a8c4');
  }
  g.strokeStyle = '#0c1634';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(hx, hy + 6, 14, 0.4, Math.PI - 0.4);
  g.stroke();
}

/** Mur beige : oiseaux et petites bêtes en formes simples, cernés de noir. */
function birds(g: G, w: number, h: number): void {
  const COL = [['#e8453c', '#ffcf2b'], ['#2f7fd0', '#f7b9cf'], ['#2fa866', '#ff9b3d'], ['#8f55c0', '#a9e06a'], ['#ff7f50', '#2bb0ab'], ['#f0b428', '#c8313a']];
  g.strokeStyle = '#6f5a3a';
  g.lineWidth = 6;
  g.beginPath();
  for (let x = 0; x <= w; x += 16) g.lineTo(x, h - 30 + 7 * Math.sin(x / 60));
  g.stroke();
  for (let x = 20; x < w; x += 62) shape(g, [[x, h - 26], [x + 16, h - 42], [x + 26, h - 24]], '#4f9a5a', 3);
  const edge = (): void => {
    g.strokeStyle = '#17181c';
    g.lineWidth = 5;
    g.stroke();
  };
  for (let k = 0; k < 8; k++) {
    const x = 66 + k * 128;
    const y = 74 + 12 * Math.sin(k * 2.1);
    const [a, b] = COL[k % 6];
    const s = k % 3 === 1 ? -1 : 1;
    const long = k % 2 === 0;
    g.save();
    g.translate(x, y);
    g.scale(s, 1);
    // pattes, queue en éventail, corps, aile, huppe, bec
    g.strokeStyle = '#17181c';
    g.lineWidth = 4;
    for (const d of [-6, 8]) {
      g.beginPath();
      g.moveTo(d, 26);
      g.lineTo(d, h - 30 - y + 4);
      g.stroke();
    }
    for (const t of [-0.35, 0, 0.35]) shape(g, [[-22, 0], [-54 - 6 * Math.cos(t * 4), -22 + t * 50], [-50, -6 + t * 50]], t ? b : a, 4);
    g.beginPath();
    g.ellipse(0, 4, 32, long ? 25 : 30, 0, 0, TAU);
    g.fillStyle = a;
    g.fill();
    edge();
    if (long) shape(g, [[12, -6], [22, -44], [38, -44], [30, 2]], a, 4);
    const [hx, hy] = long ? [30, -46] : [26, -20];
    g.beginPath();
    g.arc(hx, hy, 16, 0, TAU);
    g.fillStyle = b;
    g.fill();
    edge();
    shape(g, [[hx + 14, hy - 5], [hx + 32, hy + 2], [hx + 14, hy + 8]], '#ffcf2b', 4);
    for (const t of [-8, 0, 8]) shape(g, [[hx + t - 3, hy - 14], [hx + t - 5, hy - 26], [hx + t + 4, hy - 14]], a, 3);
    disc(g, hx + 4, hy - 2, 4, '#17181c');
    g.beginPath();
    g.arc(-4, 4, 17, 0.1, Math.PI);
    g.closePath();
    g.fillStyle = b;
    g.fill();
    edge();
    g.restore();
    // entre deux oiseaux : coccinelle ou papillon
    const ix = x + 64;
    if (k % 2) {
      disc(g, ix, 34, 14, '#17181c');
      disc(g, ix, 34, 11, '#e8453c');
      for (const [p, q] of [[-4, 30], [5, 32], [0, 40]]) disc(g, ix + p, q, 2.6, '#17181c');
    } else
      for (const d of [-1, 1]) {
        shape(g, [[ix, 32], [ix + d * 20, 16], [ix + d * 22, 34]], b, 3);
        shape(g, [[ix, 34], [ix + d * 16, 50], [ix + d * 20, 36]], a, 3);
      }
  }
}

/**
 * Maison d'Abélard, autour de la porte (100 unités par mètre ; fond transparent : la brique et la porte restent) : deux
 * grandes tiges à feuilles, vagues bleu ciel en haut et en bas, soleils, pots jaunes. Aplats larges, lus de biais et vite.
 */
function houseMural(g: G, w: number, h: number): void {
  const SKY = '#7fb4e6';
  const PALE = '#bcd9f4';
  const LEAF = ['#5fae3c', '#86c946', '#3f8f34'];
  const YELLOW = '#ffd447';
  const wave = (y: number, x0: number, x1: number, t: number, c: string, p: number): void => {
    g.beginPath();
    for (let x = x0; x <= x1; x += 6) g.lineTo(x, y + 9 * Math.sin(x / 24 + p));
    for (let x = x1; x >= x0; x -= 6) g.lineTo(x, y + t * (0.72 + 0.28 * Math.sin(x / 38 + p)) + 7 * Math.sin(x / 31 + p + 1));
    g.closePath();
    g.fillStyle = c;
    g.fill();
  };
  // ciel ondulé au-dessus de la porte, eau au pied
  wave(48, 80, w - 4, 54, SKY, 0.4);
  wave(70, 108, w - 34, 15, PALE, 1.2);
  wave(192, 70, w - 4, 60, SKY, 2.2);
  wave(212, 120, w - 20, 15, PALE, 0.2);
  // soleils
  const sun = (x: number, y: number, r: number): void => {
    for (let k = 0; k < 10; k++) {
      const a = (k * TAU) / 10;
      shape(g, [[x + r * 1.02 * Math.cos(a - 0.2), y + r * 1.02 * Math.sin(a - 0.2)], [x + r * 1.42 * Math.cos(a), y + r * 1.42 * Math.sin(a)], [x + r * 1.02 * Math.cos(a + 0.2), y + r * 1.02 * Math.sin(a + 0.2)]], '#f7b52c');
    }
    disc(g, x, y, r, YELLOW);
    disc(g, x - r * 0.22, y - r * 0.2, r * 0.45, '#ffe58a');
  };
  sun(196, 130, 33);
  sun(282, 172, 13);
  // feuille : du pied (x, y), longueur l, angle a
  const leaf = (x: number, y: number, l: number, a: number, c: string, fat = 0.5): void => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.45, -l * fat, l, 0);
    g.quadraticCurveTo(l * 0.45, l * fat, 0, 0);
    g.fillStyle = c;
    g.fill();
    g.strokeStyle = 'rgba(30,80,35,0.55)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(l * 0.1, 0);
    g.lineTo(l * 0.85, 0);
    g.stroke();
    g.restore();
  };
  // deux grandes tiges
  const stem = (x0: number, foot: number, top: number, bend: number, size: number, n: number, p: number): void => {
    const at = (k: number): [number, number] => [x0 + bend * Math.sin(k * 3.4 + p), foot + (top - foot) * k];
    g.strokeStyle = '#3f8f34';
    g.lineWidth = 11;
    g.beginPath();
    for (let k = 0; k <= 1.001; k += 0.05) g.lineTo(...at(k));
    g.stroke();
    for (let k = 0; k < n; k++) {
      const q = 0.08 + (0.84 * k) / (n - 1);
      const [x, y] = at(q);
      const s = k % 2 ? 1 : -1;
      leaf(x, y, size * (1.08 - 0.3 * q), s > 0 ? -0.62 : Math.PI + 0.62, LEAF[k % 3]);
    }
    leaf(...at(0.97), size * 0.75, -Math.PI / 2 + 0.1, LEAF[1]);
  };
  stem(66, 250, 46, 10, 74, 9, 0.4);
  stem(w - 38, 252, 38, 8, 54, 9, 2);
  leaf(178, 216, 62, -0.62, LEAF[0], 0.4);
  leaf(196, 224, 40, 0.1, LEAF[1], 0.4);
  // pots jaunes, larges feuilles au pied
  leaf(66, 262, 64, Math.PI - 0.12, LEAF[2]);
  const pot = (x: number, r: number, k: number): void => {
    shape(g, [[x - r, h - k], [x + r, h - k], [x + r * 0.78, h - 2], [x - r * 0.78, h - 2]], YELLOW);
    shape(g, [[x - r * 1.12, h - k - 9], [x + r * 1.12, h - k - 9], [x + r * 1.12, h - k + 3], [x - r * 1.12, h - k + 3]], '#f7b52c');
    shape(g, [[x + r * 0.25, h - k + 3], [x + r * 0.62, h - k + 3], [x + r * 0.5, h - 2], [x + r * 0.2, h - 2]], '#e9a92a');
  };
  pot(66, 48, 54);
  pot(126, 21, 32);
  pot(w - 36, 31, 48);
}

/** Peintures et panneaux posés dans le décor. */
export class Murals {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  /** Balancement : direction (x, z), phase, 1 si l'objet est tenu. */
  private readonly sway: number[] = [];
  readonly placed: MuralId[] = [];

  quad(id: MuralId, c: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, held?: number): void {
    const [x, y, w, h] = CELLS[id];
    const n = new THREE.Vector3().crossVectors(right, up).normalize();
    const d = right.clone().setY(0).normalize();
    const e = 1.5;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      this.pos.push(c.x + right.x * a + up.x * b, c.y + right.y * a + up.y * b, c.z + right.z * a + up.z * b);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push((a < 0 ? x + e : x + w - e) / S, 1 - (b < 0 ? y + h - e : y + e) / S);
      this.sway.push(d.x, d.z, held ?? 0, held === undefined ? 0 : 1);
    }
    this.placed.push(id);
  }

  /** Rectangle vertical tourné vers `n`. */
  wall(id: MuralId, c: THREE.Vector3, n: THREE.Vector3, w: number, h: number, held?: number): void {
    this.quad(id, c, new THREE.Vector3(n.z, 0, -n.x).normalize().multiplyScalar(w / 2), new THREE.Vector3(0, h / 2, 0), held);
  }

  /** À plat, `dir` : haut du dessin. */
  ground(id: MuralId, x: number, z: number, dir: readonly [number, number], w: number, h: number): void {
    const l = Math.hypot(dir[0], dir[1]);
    const [dx, dz] = [dir[0] / l, dir[1] / l];
    this.quad(id, new THREE.Vector3(x, 0.05, z), new THREE.Vector3((-dz * w) / 2, 0, (dx * w) / 2), new THREE.Vector3((dx * h) / 2, 0, (dz * h) / 2));
  }

  /** Pancarte tenue à bout de bras par un figurant au cap `yaw` : deux faces et un manche, qui suivent son balancement. */
  held(id: MuralId, x: number, z: number, yaw: number, y0: number, cy: number, w: number, h: number, phase: number): void {
    const n = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const c = new THREE.Vector3(x, cy, z).addScaledVector(n, 0.5);
    this.wall(id, c.clone().addScaledVector(n, 0.02), n, w, h, phase);
    // le dos porte le même texte ; le balancement garde le sens de la face avant
    const at = this.sway.length;
    this.wall(id, c.clone().addScaledVector(n, -0.02), n.clone().negate(), w, h, phase);
    if (y0 < cy) for (const s of [1, -1]) this.wall('bois', c.clone().setY((y0 + cy - h / 2) / 2), n.clone().multiplyScalar(s), 0.06, cy - h / 2 - y0, phase);
    for (let i = at; i < this.sway.length; i += 4) {
      this.sway[i] = n.z;
      this.sway[i + 1] = -n.x;
    }
  }

  build(clock: ManifClock): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 4));
    const mat = createToonMaterial({ map: atlas(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = clock.uT;
      sh.uniforms.uCalm = clock.uCalm;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT;\nuniform float uCalm;\nattribute vec4 aSway;')
        // même balancement que la silhouette qui tient l'objet (manifFigures.ts)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += aSway.xy * aSway.w * sin( ( uT + aSway.z * 6.2831 ) * 2.0 ) * 0.03 * position.y * uCalm;');
    };
    mat.customProgramCacheKey = () => 'ek-caventou-fresque';
    const m = new THREE.Mesh(g, mat);
    m.name = 'caventou:fresque';
    m.receiveShadow = true;
    return m;
  }
}
