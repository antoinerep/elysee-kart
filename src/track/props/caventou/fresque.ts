/**
 * Caventou : murs peints de l'école, fresque de la maison d'Abélard, pancartes et banderole de la petite manif,
 * panneaux du passage et du chantier. Un seul atlas peint au chargement, un maillage, un appel de dessin. Les motifs
 * sont dessinés pour le jeu ; l'oiseau au bec violet reprend celui de l'artiste, avec son accord.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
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
  tete: [0, 172, 512, 170],
  anneaux: [514, 172, 350, 170],
  queue: [866, 172, 158, 170],
  ronds2: [0, 344, 1024, 170],
  enseigne: [828, 518, 194, 48],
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
const NIGHT = '#16244f';
const COAL = '#17181c';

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
  cell('ronds', COAL, (w, h) => rounds(g, w, h, 0));
  cell('ronds2', COAL, (w, h) => rounds(g, w, h, 7));
  cell('tete', NIGHT, (w, h) => caterpillarHead(g, w, h));
  cell('anneaux', NIGHT, (w, h) => rings(g, w / 4, h, -1, 5));
  cell('queue', NIGHT, (w, h) => caterpillarTail(g, w, h));
  cell('enseigne', '#f3e9a0', (w, h) => {
    g.fillStyle = '#23306a';
    g.font = '900 34px sans-serif';
    g.fillText('ÉCOLE', w / 2 - 14, h / 2 + 2, w - 60);
    g.fillStyle = '#c8313a';
    heart(g, w - 28, h / 2, 13);
  });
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

/** Un œil : blanc, iris noir, reflet. */
const eye = (g: G, x: number, y: number, r: number): void => {
  disc(g, x, y, r, '#ffffff');
  disc(g, x, y, r * 0.55, COAL);
  disc(g, x + r * 0.18, y - r * 0.18, r * 0.18, '#ffffff');
};
const oval = (g: G, x: number, y: number, a: number, b: number, c: string, turn = 0): void => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, a, b, turn, 0, TAU);
  g.fill();
};
const line = (g: G, c: string, w: number, path: () => void): void => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.beginPath();
  path();
  g.stroke();
};

/** Médaillons (rayon 66, centrés) : fond, puis aplats de couleur découpés comme du papier. */
const MEDALS: readonly (readonly [bg: string, draw: (g: G) => void])[] = [
  ['#7a4fb0', (g) => { // hibou
    oval(g, 0, 14, 40, 52, '#f28c1e');
    oval(g, -34, 24, 15, 34, '#2bb0ab', 0.25);
    oval(g, 34, 24, 15, 34, '#2bb0ab', -0.25);
    for (const s of [-1, 1]) {
      disc(g, s * 17, -14, 18, '#ffe169');
      eye(g, s * 17, -14, 12);
    }
    shape(g, [[-8, 0], [8, 0], [0, 16]], '#e8453c');
  }],
  ['#cf2f3e', (g) => { // oiseau bleu au gros bec jaune, perché
    line(g, '#8a5a2e', 9, () => { g.moveTo(-70, 48); g.lineTo(70, 40); });
    shape(g, [[26, 18], [60, 50], [44, 62], [14, 40]], '#1f8a45');
    oval(g, 8, 18, 30, 32, '#3f7fc4');
    oval(g, -2, 25, 17, 22, '#ffffff');
    oval(g, 22, 18, 13, 25, '#1f8a45', -0.45);
    disc(g, -8, -20, 24, '#3f7fc4');
    for (const x of [-6, 4, 14]) shape(g, [[x - 5, -38], [x + 6, -58], [x + 7, -34]], '#6fc3dc');
    shape(g, [[-26, -32], [-56, -20], [-60, -4], [-26, -8]], '#ffb52e');
    eye(g, -13, -24, 10);
  }],
  ['#f28fb1', (g) => { // soleil derrière la colline
    for (let k = 0; k < 9; k++) {
      const a = Math.PI + (k * Math.PI) / 8;
      shape(g, [[34 * Math.cos(a - 0.12), 18 + 34 * Math.sin(a - 0.12)], [64 * Math.cos(a), 18 + 64 * Math.sin(a)], [34 * Math.cos(a + 0.12), 18 + 34 * Math.sin(a + 0.12)]], '#e8453c');
    }
    disc(g, 0, 18, 33, '#ffd23f');
    oval(g, -34, 66, 62, 40, '#2fa866');
    oval(g, 44, 70, 52, 38, '#1f7a5a');
  }],
  ['#1b7f37', (g) => { // oiseau au bec violet, d'après le médaillon réel, avec l'accord de l'artiste
    const fill = (c: string, path: () => void): void => {
      g.fillStyle = c;
      g.beginPath();
      path();
      g.fill();
    };
    fill('#d9c7a0', () => {
      g.moveTo(-16, -23);
      g.quadraticCurveTo(22, -22, 72, -4);
      g.lineTo(72, 72);
      g.lineTo(44, 72);
      g.quadraticCurveTo(32, 30, 3, 18);
      g.quadraticCurveTo(-10, 12, -23, 4);
    });
    fill('#5f4596', () => {
      g.moveTo(-56, -34);
      g.quadraticCurveTo(-34, -36, -16, -23);
      g.quadraticCurveTo(-21, -10, -23, 4);
      g.quadraticCurveTo(-46, -8, -56, -34);
    });
    fill('#ffffff', () => g.ellipse(18, -11, 11.5, 11.5, 0.12, -0.75, Math.PI + 0.75));
    disc(g, 14.5, -12.5, 4.6, COAL);
  }],
  ['#d7354a', (g) => { // fleur
    shape(g, [[-70, 20], [70, 20], [70, 70], [-70, 70]], '#1f7a5a');
    line(g, '#86c946', 9, () => { g.moveTo(0, 0); g.lineTo(0, 66); });
    oval(g, 20, 42, 22, 9, '#86c946', -0.5);
    for (let k = 0; k < 6; k++) oval(g, 25 * Math.cos(k * 1.047), -12 + 25 * Math.sin(k * 1.047), 19, 13, k % 2 ? '#ffffff' : '#f7b9cf', k * 1.047);
    disc(g, 0, -12, 15, '#ffd23f');
  }],
  ['#ffd23f', (g) => { // escargot
    oval(g, -2, 42, 52, 12, '#2fa866');
    shape(g, [[-52, 42], [-46, -8], [-30, -8], [-28, 42]], '#2fa866');
    for (const x of [-46, -31]) disc(g, x, -14, 7, '#ffffff');
    for (const x of [-46, -31]) disc(g, x, -14, 3.5, COAL);
    for (const [r, c] of [[37, '#8f55c0'], [27, '#f28fb1'], [17, '#3f7fd0'], [8, '#ffffff']] as const) disc(g, 14 + (37 - r) * 0.2, 6, r, c);
  }],
  ['#f28c1e', (g) => { // visage, un côté jour, un côté nuit
    g.fillStyle = '#274690';
    g.fillRect(0, -70, 70, 140);
    disc(g, 0, 4, 44, '#f3dfa8');
    g.fillStyle = '#6fa3e0';
    g.beginPath();
    g.arc(0, 4, 44, -Math.PI / 2, Math.PI / 2);
    g.fill();
    eye(g, -18, -4, 11);
    line(g, COAL, 4, () => g.arc(18, -6, 10, 0.2, Math.PI - 0.2));
    line(g, '#c8313a', 5, () => g.arc(0, 12, 20, 0.4, Math.PI - 0.4));
    disc(g, 50, -38, 7, '#fff3c0');
  }],
  ['#bfe3f2', (g) => { // baleine
    g.fillStyle = '#2bb0ab';
    g.fillRect(-70, 26, 140, 50);
    shape(g, [[28, 8], [54, -26], [58, 6]], '#274690');
    oval(g, -6, 14, 44, 28, '#3f58c8');
    oval(g, -14, 28, 34, 12, '#f3f0e4');
    eye(g, -30, 6, 7);
    for (const s of [-1, 1]) line(g, '#ffffff', 6, () => { g.moveTo(-8, -16); g.quadraticCurveTo(-8, -44, -8 + s * 20, -40); });
  }],
  ['#26304a', (g) => { // nuit sur la montagne
    disc(g, 24, -30, 17, '#ffe9a8');
    disc(g, 33, -36, 14, '#26304a');
    shape(g, [[-70, 40], [-24, -26], [16, 40]], '#8f55c0');
    shape(g, [[-10, 44], [30, -4], [74, 44]], '#3f7fd0');
    shape(g, [[-36, -8], [-24, -26], [-12, -7], [-24, 0]], '#ffffff');
    oval(g, 0, 72, 80, 38, '#2fa866');
  }],
  ['#ff7f50', (g) => { // tortue
    oval(g, -44, 14, 16, 13, '#a9e06a');
    for (const x of [-22, 24]) oval(g, x, 36, 11, 15, '#a9e06a');
    g.fillStyle = '#1f7a5a';
    g.beginPath();
    g.arc(4, 28, 42, Math.PI, 0);
    g.fill();
    for (const [x, y, c] of [[-14, 12, '#ffd23f'], [6, -2, '#e6f0c0'], [26, 12, '#2bb0ab']] as const) disc(g, x, y, 9, c);
    eye(g, -47, 10, 6);
  }],
  ['#2fa866', (g) => { // papillon
    for (const s of [-1, 1]) {
      oval(g, s * 28, -18, 27, 23, '#f06a9b', s * 0.5);
      oval(g, s * 23, 25, 20, 18, '#ffd23f', -s * 0.4);
      disc(g, s * 30, -18, 10, '#ffffff');
      disc(g, s * 23, 26, 7, '#e8453c');
      line(g, COAL, 3, () => { g.moveTo(0, -30); g.quadraticCurveTo(s * 4, -50, s * 16, -52); });
    }
    oval(g, 0, 2, 7, 35, '#274690');
  }],
  ['#3f7fd0', (g) => { // renard
    for (const s of [-1, 1]) shape(g, [[s * 48, -46], [s * 46, 0], [s * 8, -22]], '#e8641e');
    shape(g, [[-48, -10], [48, -10], [0, 52]], '#f28c1e');
    oval(g, 0, -12, 46, 16, '#f28c1e');
    for (const s of [-1, 1]) shape(g, [[s * 46, -2], [s * 14, 14], [0, 52]], '#fdf8ea');
    eye(g, -18, -4, 9);
    eye(g, 18, -4, 9);
    disc(g, 0, 46, 8, COAL);
  }],
  ['#ffe169', (g) => { // voilier
    oval(g, -20, 70, 80, 42, '#2f6db3');
    oval(g, 40, 76, 60, 40, '#53c9c0');
    shape(g, [[-34, 18], [36, 18], [22, 38], [-22, 38]], '#c8313a');
    shape(g, [[-3, -52], [-3, 12], [-38, 12]], '#ffffff');
    shape(g, [[4, -40], [4, 12], [34, 12]], '#8f55c0');
  }],
  ['#f3f0e4', (g) => { // coccinelle
    oval(g, 0, 60, 80, 22, '#86c946');
    disc(g, 0, -26, 20, COAL);
    disc(g, 0, 8, 40, '#e8453c');
    line(g, COAL, 5, () => { g.moveTo(0, -30); g.lineTo(0, 48); });
    for (const [x, y] of [[-20, -6], [20, -6], [-22, 20], [22, 20]] as const) disc(g, x, y, 8, COAL);
    for (const s of [-1, 1]) disc(g, s * 9, -30, 6, '#ffffff');
  }],
];

/** Mur noir : sept grands médaillons multicolores, à partir du numéro `from`. */
function rounds(g: G, w: number, h: number, from: number): void {
  for (let k = 0; k < 7; k++) {
    const [bg, draw] = MEDALS[from + k];
    g.save();
    g.translate(((k + 0.5) * w) / 7, h / 2);
    g.beginPath();
    g.arc(0, 0, 67, 0, TAU);
    g.clip();
    g.fillStyle = bg;
    g.fillRect(-70, -70, 140, 140);
    draw(g);
    g.restore();
  }
}

const BLUE = '#5aa9ea';
const TEAL = '#69b3a8';
/** Ondulation de la file : nulle aux raccords, une période tous les quatre anneaux. */
const sag = (k: number, h: number): number => h / 2 + 7 * Math.sin((k * TAU) / 4);

/** Anneaux `from` à `to`, un tous les `p` pixels : disque blanc entre deux, puis bleu ou turquoise à œil noir et blanc. */
function rings(g: G, p: number, h: number, from: number, to: number, r = 56): void {
  for (let k = from; k <= to; k++) disc(g, k * p, sag(k, h), r * 0.94, '#ffffff');
  for (let k = from; k < to; k++) {
    const [x, y] = [(k + 0.5) * p, sag(k + 0.5, h)];
    oval(g, x, y, p * 0.4, r, k & 1 ? TEAL : BLUE);
    disc(g, x, y, 11, '#ffffff');
    disc(g, x, y, 6.5, COAL);
    disc(g, x, y, 2.2, '#ffffff');
  }
}

/** Bulle au cœur, puis la tête : bec orange, grand œil, sourire et trois plumes ; les premiers anneaux suivent. */
function caterpillarHead(g: G, w: number, h: number): void {
  const p = 87.5;
  g.save();
  g.translate(w - 2 * p, 0);
  rings(g, p, h, 0, 3);
  g.restore();
  const y = h / 2;
  const x = w - 2 * p - 52;
  for (const [a, b] of [[-14, -80], [2, -84], [18, -78]] as const) line(g, '#ffcf3a', 7, () => { g.moveTo(x + a * 0.4, y - 50); g.lineTo(x + a, y + b + 4); });
  shape(g, [[x - 48, y - 20], [x - 104, y + 6], [x - 46, y + 20]], '#f79a2b');
  line(g, '#c96f14', 3, () => { g.moveTo(x - 102, y + 6); g.lineTo(x - 52, y + 3); });
  disc(g, x, y, 60, BLUE);
  oval(g, x - 16, y - 16, 25, 20, '#ffffff');
  disc(g, x - 19, y - 15, 13, COAL);
  disc(g, x - 15, y - 19, 4.5, '#ffffff');
  disc(g, x + 24, y + 14, 9, '#f7a8c4');
  line(g, COAL, 5, () => g.arc(x - 8, y + 12, 24, 0.5, Math.PI - 0.7));
  // bulle arrondie, sa pointe vers le bec
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.roundRect(18, 20, 132, 116, 46);
  g.fill();
  shape(g, [[136, 62], [176, 88], [128, 104]], '#ffffff');
  g.fillStyle = '#d7354a';
  heart(g, 84, 78, 40);
}

/** Bout de la file : anneaux de plus en plus petits. */
function caterpillarTail(g: G, _w: number, h: number): void {
  disc(g, 0, h / 2, 52, '#ffffff');
  disc(g, 76, h / 2 + 8, 36, '#ffffff');
  for (const [x, r, c] of [[118, 25, BLUE], [92, 34, TEAL], [40, 48, BLUE]] as const) {
    oval(g, x, h / 2 + (56 - r) * 0.35, r * 0.74, r, c);
    disc(g, x, h / 2 + (56 - r) * 0.35, r * 0.2, '#ffffff');
    disc(g, x, h / 2 + (56 - r) * 0.35, r * 0.12, COAL);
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
