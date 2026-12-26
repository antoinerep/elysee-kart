/**
 * Nuit au Lou-vroum — tableaux : caricatures dessinées par nous d'après des sujets de peinture anciens (domaine public),
 * dans un seul atlas de 2048 × 1024. Cellules de 256 px à gauche, l'immense banquet et les écriteaux à droite.
 */
import * as THREE from 'three';
import { sharedTexture } from '../../../core/trackMemory';
import { MU, V, frame, isDay, type Room } from './kit';

const W = 2048;
const H = 1024;
type Ctx = CanvasRenderingContext2D;
type Cell = readonly [x: number, y: number, w: number, h: number];

const disc = (g: Ctx, x: number, y: number, rx: number, ry: number, c: string): void => {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
};
const poly = (g: Ctx, c: string, ...p: number[]): void => {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath();
  g.fill();
};
const line = (g: Ctx, c: string, w: number, ...p: number[]): void => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
};
const rect = (g: Ctx, c: string, x: number, y: number, w: number, h: number): void => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
const sky = (g: Ctx, a: string, b: string): void => {
  const l = g.createLinearGradient(0, 0, 0, 256);
  l.addColorStop(0, a);
  l.addColorStop(1, b);
  g.fillStyle = l;
  g.fillRect(0, 0, 256, 256);
};
/** Visage de caricature ; `look` : regard (−1 gauche, 1 droite). */
const face = (g: Ctx, x: number, y: number, r: number, skin: string, look = 0, smile = 0.4): void => {
  disc(g, x, y, r * 0.82, r, skin);
  for (const s of [-1, 1]) {
    disc(g, x + s * r * 0.33, y - r * 0.12, r * 0.17, r * 0.13, '#fff');
    disc(g, x + s * r * 0.33 + look * r * 0.08, y - r * 0.12, r * 0.08, r * 0.1, '#241a14');
  }
  line(g, 'rgba(120,60,30,.6)', r * 0.07, x, y, x + r * 0.08, y + r * 0.26, x - r * 0.05, y + r * 0.28);
  g.strokeStyle = '#8f3b30';
  g.lineWidth = r * 0.08;
  g.beginPath();
  g.arc(x, y + r * (0.5 - smile * 0.3), r * 0.34, 0.25 * Math.PI, 0.75 * Math.PI);
  g.stroke();
};
/** Petit kart de profil. */
const kart = (g: Ctx, x: number, y: number, s: number, c: string): void => {
  poly(g, c, x - 40 * s, y, x - 34 * s, y - 20 * s, x - 6 * s, y - 14 * s, x + 14 * s, y - 16 * s, x + 44 * s, y);
  for (const d of [-26, 28]) {
    disc(g, x + d * s, y, 12 * s, 12 * s, '#20202a');
    disc(g, x + d * s, y, 5 * s, 5 * s, '#d8c79a');
  }
};

/** La dame au sourire : mains croisées, paysage brumeux, permis de conduire à la main. */
const lady = (g: Ctx): void => {
  sky(g, '#8fa98c', '#c4ae6c');
  poly(g, '#6d8a78', 0, 120, 40, 84, 80, 116, 120, 80, 180, 124, 256, 90, 256, 256, 0, 256);
  poly(g, '#7d6b3e', 0, 170, 90, 150, 256, 178, 256, 256, 0, 256);
  disc(g, 128, 108, 56, 74, '#33200f');
  poly(g, '#33200f', 74, 110, 182, 110, 196, 190, 60, 190);
  poly(g, '#3d3a22', 52, 256, 66, 186, 104, 168, 152, 168, 190, 186, 204, 256);
  poly(g, '#e6b98a', 104, 150, 152, 150, 160, 176, 128, 192, 96, 176);
  face(g, 128, 104, 46, '#edc596', 0.9, 0.9);
  disc(g, 112, 226, 34, 11, '#e6b98a');
  disc(g, 144, 232, 34, 11, '#edc596');
  rect(g, '#f3c9d2', 150, 200, 40, 26);
};
const SCENES: ReadonlyArray<(g: Ctx) => void> = [
  lady,
  (g) => {
    // la meneuse au drapeau à damier, sur un tas de pneus
    sky(g, '#c9b588', '#8a7a66');
    for (let i = 0; i < 9; i++) disc(g, 20 + i * 28, 232 - (i % 3) * 16, 24, 15, i % 2 ? '#26262e' : '#3a3a44');
    poly(g, '#e2b64c', 100, 210, 116, 104, 152, 104, 176, 210);
    face(g, 132, 80, 26, '#eec59a', 1);
    poly(g, '#a8322c', 104, 66, 132, 36, 162, 66);
    line(g, '#eec59a', 13, 150, 112, 186, 66);
    line(g, '#5a3a1e', 6, 186, 100, 186, 8);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) rect(g, (i + j) % 2 ? '#fff' : '#1b1b24', 100 + i * 14, 8 + j * 12, 14, 12);
  },
  (g) => {
    // le radeau des karts en panne
    sky(g, '#d9b36a', '#3e5a5e');
    poly(g, '#2f4a50', 0, 160, 60, 140, 130, 172, 200, 140, 256, 166, 256, 256, 0, 256);
    poly(g, '#7a5630', 30, 200, 214, 176, 230, 204, 44, 230);
    line(g, '#5a3c1e', 7, 112, 190, 112, 40);
    poly(g, '#efe3c4', 116, 46, 190, 120, 116, 136);
    kart(g, 84, 186, 0.8, '#c23a32');
    kart(g, 180, 170, 0.8, '#3565b0');
    face(g, 64, 156, 15, '#e0b083', 1, 0);
    face(g, 172, 142, 15, '#c98d5e', 1, 0);
    line(g, '#fff', 5, 196, 132, 226, 88);
  },
  (g) => {
    // le tricheur : un joker dans le dos
    sky(g, '#2a1d18', '#4a3426');
    rect(g, '#7c5a34', 0, 190, 256, 66);
    face(g, 70, 96, 32, '#eec59a', 1);
    poly(g, '#3b5ea6', 26, 200, 40, 132, 100, 132, 116, 200);
    poly(g, '#c9973a', 36, 72, 104, 72, 88, 44, 52, 44);
    face(g, 186, 100, 32, '#e2ae80', -1, 1);
    poly(g, '#a03540', 140, 200, 156, 136, 216, 136, 232, 200);
    poly(g, '#20202a', 146, 78, 226, 78, 208, 50, 164, 50);
    for (const [x, c] of [[92, '#c23a32'], [116, '#222'], [140, '#c23a32']] as const) {
      rect(g, '#fff', x, 172, 20, 30);
      disc(g, x + 10, 187, 5, 6, c);
    }
    rect(g, '#ffe27a', 222, 150, 18, 28);
  },
  (g) => {
    // nature morte à la baguette et au camembert
    sky(g, '#3a2c22', '#6a4c30');
    rect(g, '#d9d2c0', 0, 176, 256, 80);
    disc(g, 82, 172, 54, 22, '#f0dfa8');
    poly(g, '#f8edc6', 82, 172, 136, 164, 130, 184);
    g.save();
    g.translate(150, 130);
    g.rotate(-0.5);
    disc(g, 0, 0, 92, 15, '#c98a3c');
    for (let i = -3; i < 4; i++) line(g, '#f0cf8c', 4, i * 24 - 6, -8, i * 24 + 6, 8);
    g.restore();
    rect(g, '#2f5a3a', 196, 80, 30, 104);
    rect(g, '#2f5a3a', 205, 44, 12, 40);
    for (let i = 0; i < 7; i++) disc(g, 150 + (i % 4) * 14, 196 - Math.floor(i / 4) * 13, 9, 9, '#5b2e6e');
  },
  (g) => {
    // la vache qui voit passer les karts
    sky(g, '#a9cbe0', '#e6e0b8');
    poly(g, '#7d9a52', 0, 150, 120, 136, 256, 156, 256, 256, 0, 256);
    poly(g, '#a58a60', 0, 226, 256, 204, 256, 236, 0, 256);
    disc(g, 122, 150, 60, 32, '#f2ead8');
    disc(g, 100, 142, 22, 15, '#6b4526');
    disc(g, 150, 158, 18, 13, '#6b4526');
    for (const x of [84, 104, 144, 162]) rect(g, '#e2d8c2', x, 172, 8, 34);
    face(g, 194, 126, 21, '#f2ead8', 1, 0.2);
    disc(g, 194, 140, 13, 8, '#e59a92');
    kart(g, 46, 226, 0.55, '#c23a32');
  },
  (g) => {
    // le portrait de primeurs
    sky(g, '#1f1a16', '#3a2c20');
    disc(g, 128, 120, 58, 74, '#d58b3c');
    disc(g, 128, 132, 13, 28, '#8fae4a');
    for (const s of [-1, 1]) {
      disc(g, 128 + s * 26, 104, 10, 9, '#f7f0dd');
      disc(g, 128 + s * 26, 104, 5, 6, '#2a1a30');
      disc(g, 128 + s * 34, 140, 17, 16, '#c8382f');
      line(g, '#5d8a34', 9, 128 + s * 12, 88, 128 + s * 40, 84);
    }
    disc(g, 128, 170, 22, 8, '#a02838');
    for (let i = 0; i < 9; i++) disc(g, 78 + i * 12, 58 - 16 * Math.sin((i / 8) * Math.PI), 14, 14, i % 2 ? '#6b2f7a' : '#8a45a0');
    poly(g, '#4f7a34', 60, 256, 84, 200, 172, 200, 196, 256);
  },
  (g) => {
    // l'autoportrait au turban, clin d'œil compris
    sky(g, '#1a1310', '#33241a');
    poly(g, '#4a2f1c', 40, 256, 66, 184, 190, 184, 216, 256);
    face(g, 128, 122, 50, '#dba878', 1, 0.7);
    poly(g, '#a8322c', 70, 98, 84, 42, 150, 26, 192, 60, 186, 100);
    line(g, '#7c1f1c', 7, 78, 84, 176, 48);
    line(g, '#7c1f1c', 7, 92, 48, 186, 82);
  },
  (g) => {
    // tempête : le bateau et le canard de bain
    sky(g, '#3a4658', '#8d99a0');
    poly(g, '#26424e', 0, 150, 50, 120, 100, 166, 170, 118, 256, 170, 256, 256, 0, 256);
    poly(g, '#5b3a20', 70, 140, 170, 116, 156, 156, 94, 168);
    line(g, '#3a2412', 6, 118, 138, 104, 34);
    poly(g, '#efe6cf', 108, 42, 170, 96, 118, 120);
    disc(g, 206, 184, 24, 15, '#ffd23e');
    disc(g, 222, 164, 12, 12, '#ffd23e');
    poly(g, '#f08a2e', 232, 162, 246, 167, 232, 171);
    line(g, '#e6eef0', 5, 0, 200, 60, 184, 120, 206, 180, 208, 256, 200);
  },
  (g) => {
    // le chat à la fraise empesée
    sky(g, '#29351f', '#46542f');
    poly(g, '#20202a', 56, 256, 80, 176, 176, 176, 200, 256);
    for (let i = 0; i < 14; i++) disc(g, 128 + 62 * Math.cos((i / 14) * 6.283), 172 + 20 * Math.sin((i / 14) * 6.283), 17, 13, i % 2 ? '#fff' : '#dfe3e6');
    poly(g, '#e09a4a', 80, 100, 78, 38, 116, 72);
    poly(g, '#e09a4a', 176, 100, 178, 38, 140, 72);
    disc(g, 128, 112, 54, 46, '#e8a558');
    for (const s of [-1, 1]) {
      disc(g, 128 + s * 22, 104, 12, 11, '#c8e070');
      disc(g, 128 + s * 22, 104, 3, 10, '#1a1a10');
      line(g, '#fff', 2, 128 + s * 18, 128, 128 + s * 66, 120);
      line(g, '#fff', 2, 128 + s * 18, 132, 128 + s * 66, 138);
    }
    disc(g, 128, 124, 6, 4, '#c0504a');
  },
  (g) => {
    // le clown blanc mélancolique
    sky(g, '#8fb0c0', '#c8bc8c');
    poly(g, '#6f8a58', 0, 200, 256, 188, 256, 256, 0, 256);
    poly(g, '#f6f2e6', 70, 240, 86, 116, 170, 116, 186, 240);
    for (let i = 0; i < 4; i++) disc(g, 128, 136 + i * 26, 5, 5, '#c9b98c');
    disc(g, 128, 78, 52, 14, '#e8e0cc');
    face(g, 128, 80, 26, '#f4d7b4', 0, -0.4);
    disc(g, 128, 56, 30, 14, '#f6f2e6');
  },
  (g) => {
    // le chevalier sur son kart
    sky(g, '#caa75e', '#6e5a3c');
    poly(g, '#54683c', 0, 196, 256, 186, 256, 256, 0, 256);
    kart(g, 122, 204, 1.5, '#8a2a30');
    poly(g, '#aab2bc', 96, 180, 104, 116, 142, 116, 150, 180);
    disc(g, 124, 94, 23, 26, '#c3cad2');
    rect(g, '#20242c', 112, 90, 30, 6);
    poly(g, '#c23a32', 122, 70, 96, 34, 134, 48);
    line(g, '#6b4a26', 7, 60, 150, 250, 100);
  },
  (g) => {
    // le jardin au moulin
    sky(g, '#9cc0da', '#efe2b6');
    poly(g, '#7f9f5a', 0, 170, 256, 150, 256, 256, 0, 256);
    poly(g, '#d8c6a0', 100, 180, 112, 90, 152, 90, 164, 180);
    poly(g, '#7a4a2a', 106, 92, 132, 60, 158, 92);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.5;
      line(g, '#5b3a20', 10, 132, 92, 132 + 70 * Math.cos(a), 92 + 70 * Math.sin(a));
    }
    for (let i = 0; i < 22; i++) disc(g, (i * 53) % 256, 196 + ((i * 31) % 52), 6, 6, ['#d8473a', '#f0c440', '#e8e4f0'][i % 3]);
  },
  (g) => {
    // l'astronome et sa roue de kart
    sky(g, '#24303e', '#4c4a3a');
    poly(g, '#d9d0a0', 0, 30, 60, 20, 60, 130, 0, 140);
    disc(g, 176, 130, 46, 46, '#26262e');
    disc(g, 176, 130, 22, 22, '#d8b75a');
    poly(g, '#3b5f7c', 40, 256, 60, 150, 122, 150, 140, 256);
    face(g, 96, 112, 30, '#e6b78a', 1);
    disc(g, 88, 84, 34, 14, '#5a3a22');
    line(g, '#e6b78a', 12, 116, 170, 146, 146);
    rect(g, '#7a5630', 0, 216, 256, 40);
  },
  (g) => {
    // le marquis à la perruque géante
    sky(g, '#7b8f86', '#a9b2a0');
    disc(g, 128, 82, 76, 70, '#efece4');
    for (let i = 0; i < 8; i++) disc(g, i < 4 ? 58 : 198, 80 + (i % 4) * 26, 17, 14, '#dcd8ce');
    poly(g, '#5d7fb8', 46, 256, 72, 186, 184, 186, 210, 256);
    face(g, 128, 124, 42, '#f4d3b2', -1, 0.6);
    disc(g, 100, 138, 8, 6, '#eba39a');
    disc(g, 156, 138, 8, 6, '#eba39a');
    poly(g, '#fff', 106, 180, 150, 180, 128, 224);
  },
  (g) => {
    // la dentellière au volant (elle tricote une écharpe d'arrivée)
    sky(g, '#c8c4ae', '#e4dfc8');
    poly(g, '#e2b93e', 50, 256, 74, 150, 170, 150, 196, 256);
    face(g, 126, 104, 32, '#efc79c', 0.2);
    disc(g, 126, 76, 38, 20, '#6b4526');
    disc(g, 164, 88, 13, 18, '#6b4526');
    g.strokeStyle = '#26262e';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(128, 206, 32, 0, 7);
    g.stroke();
    for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) rect(g, (i + j) % 2 ? '#fff' : '#1b1b24', 150 + i * 11, 216 + j * 12, 11, 12);
  },
];
export const SCENE_COUNT = SCENES.length;
const small = (i: number): Cell => [(i % 4) * 256, Math.floor(i / 4) * 256, 256, 256];
const BANQUET: Cell = [1024, 0, 1024, 640];
/** Écriteaux : une ligne de texte par bande de 128 px. */
export const SIGNS = ['SILENCE, ÇA DÉRAPE', 'LE PETIT SOURIRE →', 'PRIÈRE DE NE PAS FREINER'] as const;
const signCell = (i: number): Cell => [1024, 640 + i * 128, 1024, 128];

/** Le banquet : cinquante convives, et tous regardent le petit portrait d'en face (vers le bas et le spectateur). */
function banquet(g: Ctx): void {
  const l = g.createLinearGradient(0, 0, 0, 300);
  l.addColorStop(0, '#5f9ad0');
  l.addColorStop(1, '#f3e2bc');
  g.fillStyle = l;
  g.fillRect(0, 0, 1024, 640);
  for (const s of [0, 1])
    for (let i = 0; i < 5; i++) {
      const x = s ? 1024 - 34 - i * 74 : 34 + i * 74;
      const h = 330 - i * 34;
      rect(g, i % 2 ? '#d9c7a4' : '#efe0c0', x - 15, 400 - h, 30, h);
      rect(g, '#c8b188', x - 24, 392 - h, 48, 14);
    }
  poly(g, '#d5c09a', 390, 400, 390, 230, 512, 170, 634, 230, 634, 400);
  rect(g, '#e9dbbd', 0, 380, 1024, 260);
  const robes = ['#b7352f', '#2f5fa8', '#d9a33a', '#3f7f52', '#7b3f86', '#d9774a', '#e6ddc8', '#34507a'];
  const skins = ['#efc79c', '#d9a274', '#a86c44', '#7a4a2e'];
  for (let row = 0; row < 3; row++) {
    const n = 15 + row * 2;
    const y = 352 + row * 84;
    const r = 18 + row * 6;
    if (row > 0) {
      rect(g, '#fbf6ea', 0, y - 14, 1024, 34);
      for (let i = 0; i < 26; i++) disc(g, 20 + i * 40, y - 12, 11, 5, i % 3 ? '#c98a3c' : '#c23a32');
    }
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5 + (row % 2) * 0.2) * 1024) / n;
      const c = robes[(i * 3 + row) % robes.length];
      poly(g, c, x - r * 1.5, y + 90, x - r, y + r * 0.7, x + r, y + r * 0.7, x + r * 1.5, y + 90);
      face(g, x, y, r, skins[(i * 5 + row) % 4], Math.sign(512 - x) * 0.8, 0.5);
      if (i % 4 === 1) disc(g, x, y - r * 0.8, r * 1.1, r * 0.4, robes[(i + 4) % robes.length]);
    }
  }
}

function drawPaintings(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return null;
  SCENES.forEach((draw, i) => {
    const [x, y, w, h] = small(i);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    draw(g);
    g.restore();
  });
  g.save();
  g.beginPath();
  g.rect(...BANQUET);
  g.clip();
  g.translate(BANQUET[0], BANQUET[1]);
  banquet(g);
  g.restore();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  SIGNS.forEach((text, i) => {
    const [x, y, w, h] = signCell(i);
    rect(g, i === 1 ? '#f3ead2' : '#7c1824', x, y, w, h);
    g.fillStyle = i === 1 ? '#5a3a1e' : '#ffe08a';
    g.font = `bold ${i === 2 ? 66 : 78}px Georgia, serif`;
    g.fillText(text, x + w / 2, y + h / 2 + 4, w - 40);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const atlas = sharedTexture(drawPaintings, (t) => t);

/** Toiles accrochées : un seul maillage par salle, cadres dorés dans la maçonnerie de la salle. */
export class Hanging {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  count = 0;

  /** Toile de centre (x, y, z), tournée de `ry` (face vers +Z local). */
  private quad(cell: Cell, x: number, y: number, z: number, ry: number, w: number, h: number): void {
    const [cx, cy, cw, ch] = cell;
    const [u0, u1, v0, v1] = [(cx + 1) / W, (cx + cw - 1) / W, 1 - (cy + ch - 1) / H, 1 - (cy + 1) / H];
    const m = frame(x, y, z, ry);
    const p = [V(-w / 2, -h / 2, 0), V(w / 2, -h / 2, 0), V(w / 2, h / 2, 0), V(-w / 2, h / 2, 0)].map((q) => q.applyMatrix4(m));
    const t = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(p[i].x, p[i].y, p[i].z);
      this.uv.push(t[i][0], t[i][1]);
    }
    this.count++;
  }
  hang(room: Room, scene: number, x: number, y: number, z: number, ry: number, w: number, h = w, border = 0.45): void {
    this.framed(room, small(scene % SCENES.length), x, y, z, ry, w, h, border);
  }
  giant(room: Room, x: number, y: number, z: number, ry: number, w: number, h: number): void {
    this.framed(room, BANQUET, x, y, z, ry, w, h, 1.3);
  }
  sign(room: Room, i: number, x: number, y: number, z: number, ry: number, w: number): void {
    if (isDay()) return; // le vernissage a ses propres phrases, dans la langue du jeu
    this.framed(room, signCell(i), x, y, z, ry, w, w / 8, 0.15);
  }
  private framed(room: Room, cell: Cell, x: number, y: number, z: number, ry: number, w: number, h: number, b: number): void {
    const m = frame(x, y, z, ry);
    room.solid.box(0, -h / 2 - b, 0, w + 2 * b, h + 2 * b, 0.3, MU.gold, 0, m);
    room.solid.box(0, -h / 2 - b * 0.45, 0.08, w + b * 0.9, h + b * 0.9, 0.3, MU.goldDark, 0, m);
    const d = 0.27;
    this.quad(cell, x + d * Math.sin(ry), y, z + d * Math.cos(ry), ry, w, h);
  }
  build(name: string): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    const map = atlas();
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(map ? { map } : { color: MU.goldPale }));
    mesh.name = `musee:tableaux:${name}`;
    return mesh;
  }
}
