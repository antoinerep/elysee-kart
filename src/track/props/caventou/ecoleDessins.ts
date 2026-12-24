/**
 * Caventou, « Sortie d'école » — dessins à la craie, dessins d'enfants aux fenêtres, enseigne et panneau de l'agent : un
 * seul atlas peint au chargement, un maillage, un appel de dessin. Tout est inventé : ni marque, ni nom d'école.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';

type Cell = readonly [x: number, y: number, w: number, h: number];
const S = 1024;
const CELLS = {
  // craie, 256 × 256
  soleil: [0, 0, 256, 256],
  fusee: [256, 0, 256, 256],
  chat: [512, 0, 256, 256],
  maison: [768, 0, 256, 256],
  fleur: [0, 256, 256, 256],
  arcenciel: [256, 256, 256, 256],
  escargot: [512, 256, 256, 256],
  coeurs: [768, 256, 256, 256],
  calcul: [0, 512, 256, 128],
  bateau: [0, 640, 256, 192],
  marelle: [256, 512, 160, 512],
  // école
  ecole: [416, 512, 608, 112],
  traversee: [416, 624, 176, 176],
  gouter: [592, 624, 256, 80],
  // feuilles collées aux vitres
  feuille0: [592, 704, 128, 96],
  feuille1: [720, 704, 128, 96],
  feuille2: [848, 624, 128, 96],
  feuille3: [848, 720, 128, 96],
  feuille4: [416, 816, 128, 96],
  feuille5: [544, 816, 128, 96],
  feuille6: [672, 816, 128, 96],
  feuille7: [800, 816, 128, 96],
} as const satisfies Record<string, Cell>;
export type DrawingId = keyof typeof CELLS;
export const CHALK = ['soleil', 'fusee', 'chat', 'maison', 'fleur', 'arcenciel', 'escargot', 'coeurs', 'bateau', 'calcul'] as const satisfies readonly DrawingId[];
export const SHEETS = ['feuille0', 'feuille1', 'feuille2', 'feuille3', 'feuille4', 'feuille5', 'feuille6', 'feuille7'] as const satisfies readonly DrawingId[];

const WHITE = '#fbf8ef';
const PINK = '#ffa3c4';
const BLUE = '#9fdcff';
const YELLOW = '#ffe169';
const GREEN = '#a9ec9c';
const ORANGE = '#ffbd7a';

function atlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, S, S);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let ox = 0;
  let oy = 0;
  const pen = (color: string, w: number): void => {
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = w;
  };
  const line = (pts: ReadonlyArray<readonly [number, number]>, shut = false, fill = false): void => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(ox + x, oy + y) : g.moveTo(ox + x, oy + y)));
    if (shut) g.closePath();
    if (fill) g.fill();
    else g.stroke();
  };
  const arc = (x: number, y: number, r: number, a = 0, b = 6.2832, fill = false): void => {
    g.beginPath();
    g.arc(ox + x, oy + y, r, a, b);
    if (fill) g.fill();
    else g.stroke();
  };
  const at = (id: DrawingId): void => {
    ox = CELLS[id][0];
    oy = CELLS[id][1];
  };

  // --- craie
  at('soleil');
  pen(YELLOW, 13);
  arc(128, 128, 58);
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5;
    line([[128 + 76 * Math.cos(a), 128 + 76 * Math.sin(a)], [128 + 112 * Math.cos(a), 128 + 112 * Math.sin(a)]]);
  }
  pen(ORANGE, 10);
  arc(108, 116, 5, 0, 6.3, true);
  arc(148, 116, 5, 0, 6.3, true);
  arc(128, 128, 32, 0.4, 2.74);

  at('fusee');
  pen(WHITE, 12);
  line([[128, 20], [168, 82], [168, 176], [88, 176], [88, 82]], true);
  pen(BLUE, 11);
  arc(128, 104, 21);
  pen(PINK, 12);
  line([[88, 132], [46, 192], [88, 176]]);
  line([[168, 132], [210, 192], [168, 176]]);
  pen(ORANGE, 12);
  line([[104, 190], [112, 236], [128, 200], [144, 236], [152, 190]]);

  at('chat');
  pen(WHITE, 12);
  arc(128, 140, 78);
  line([[62, 98], [56, 26], [104, 66]]);
  line([[194, 98], [200, 26], [152, 66]]);
  pen(GREEN, 10);
  arc(100, 126, 10, 0, 6.3, true);
  arc(156, 126, 10, 0, 6.3, true);
  pen(PINK, 10);
  line([[118, 152], [138, 152], [128, 164]], true, true);
  arc(112, 166, 16, 0, 2.8);
  arc(144, 166, 16, 0.35, 3.14);
  pen(WHITE, 7);
  for (const s of [-1, 1]) for (const d of [-10, 8]) line([[128 + s * 48, 156 + d * 0.4], [128 + s * 118, 152 + d * 1.6]]);

  at('maison');
  pen(WHITE, 12);
  line([[52, 116], [52, 226], [204, 226], [204, 116]]);
  pen(PINK, 13);
  line([[28, 124], [128, 34], [228, 124]], true);
  pen(BLUE, 10);
  line([[72, 144], [112, 144], [112, 184], [72, 184]], true);
  pen(ORANGE, 11);
  line([[140, 224], [140, 152], [182, 152], [182, 224]]);
  pen(YELLOW, 9);
  line([[180, 70], [180, 28], [204, 28], [204, 92]]);

  at('fleur');
  pen(PINK, 12);
  for (let k = 0; k < 6; k++) arc(128 + 46 * Math.cos((k * Math.PI) / 3), 86 + 46 * Math.sin((k * Math.PI) / 3), 25);
  pen(YELLOW, 10);
  arc(128, 86, 19, 0, 6.3, true);
  pen(GREEN, 13);
  line([[128, 158], [128, 240]]);
  line([[128, 214], [84, 184], [92, 216], [128, 224]]);
  line([[128, 200], [172, 172], [166, 204], [128, 212]]);

  at('arcenciel');
  for (const [k, col] of [PINK, ORANGE, YELLOW, GREEN, BLUE].entries()) {
    pen(col, 15);
    arc(128, 184, 108 - k * 19, Math.PI, 2 * Math.PI);
  }
  pen(WHITE, 11);
  for (const x of [34, 222]) {
    arc(x - 8, 204, 20);
    arc(x + 14, 208, 16);
  }

  at('escargot');
  pen(ORANGE, 13);
  g.beginPath();
  for (let k = 0; k <= 60; k++) {
    const a = k * 0.27;
    g.lineTo(ox + 118 + (8 + k * 1.12) * Math.cos(a), oy + 118 + (8 + k * 1.12) * Math.sin(a));
  }
  g.stroke();
  pen(WHITE, 13);
  line([[24, 206], [196, 206], [220, 176], [224, 118]]);
  line([[224, 118], [208, 78]]);
  line([[224, 118], [240, 78]]);

  at('coeurs');
  const heart = (x: number, y: number, k: number): void => {
    g.beginPath();
    g.moveTo(ox + x, oy + y + 40 * k);
    g.bezierCurveTo(ox + x - 72 * k, oy + y - 8 * k, ox + x - 36 * k, oy + y - 56 * k, ox + x, oy + y - 16 * k);
    g.bezierCurveTo(ox + x + 36 * k, oy + y - 56 * k, ox + x + 72 * k, oy + y - 8 * k, ox + x, oy + y + 40 * k);
    g.stroke();
  };
  pen(PINK, 13);
  heart(104, 104, 1.7);
  pen(BLUE, 11);
  heart(198, 188, 0.9);
  pen(YELLOW, 10);
  heart(60, 210, 0.7);

  at('calcul');
  pen(WHITE, 8);
  g.font = 'bold 92px sans-serif';
  g.fillText('1+1=2', ox + 128, oy + 68, 240);

  at('bateau');
  pen(WHITE, 12);
  line([[34, 128], [222, 128], [186, 164], [70, 164]], true);
  pen(ORANGE, 11);
  line([[124, 126], [124, 18], [202, 104], [124, 104]]);
  pen(BLUE, 10);
  for (let k = 0; k < 4; k++) arc(38 + k * 60, 176, 24, Math.PI * 1.15, Math.PI * 1.85);

  // marelle : cases 1 à 8, ciel en haut
  at('marelle');
  pen(WHITE, 8);
  g.font = 'bold 40px sans-serif';
  const cell = (x: number, y: number, w: number, n: string, fill: string): void => {
    pen(WHITE, 7);
    line([[x, y], [x + w, y], [x + w, y + 57], [x, y + 57]], true);
    g.fillStyle = fill;
    g.fillText(n, ox + x + w / 2, oy + y + 31);
  };
  const rowY = (k: number): number => 512 - 6 - (k + 1) * 57;
  let n = 1;
  for (let k = 0; k < 7; k++) {
    if (k === 3 || k === 5) {
      cell(16, rowY(k), 64, `${n++}`, PINK);
      cell(80, rowY(k), 64, `${n++}`, BLUE);
    } else cell(48, rowY(k), 64, `${n++}`, k % 2 ? GREEN : YELLOW);
  }
  pen(BLUE, 8);
  arc(80, 104, 72, Math.PI, 2 * Math.PI);
  line([[8, 104], [152, 104]]);
  g.font = 'bold 34px sans-serif';
  g.fillText('CIEL', ox + 80, oy + 76);

  // grain du bitume : la craie n'accroche pas partout
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000000';
  let h = 7;
  const next = (): number => (h = (h * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 5200; k++) {
    const x = next() * 1024;
    const y = next() * 1024;
    if (y > 506 && x > 250 && (x > 408 || y < 512)) continue;
    g.fillRect(x, y, 2 + next() * 3, 2 + next() * 3);
  }
  g.globalCompositeOperation = 'source-over';

  // --- enseigne, panneau, goûter
  const plain = (id: DrawingId, fill: string, edge: string, w = 8): void => {
    at(id);
    const [, , cw, ch] = CELLS[id];
    g.fillStyle = edge;
    g.fillRect(ox, oy, cw, ch);
    g.fillStyle = fill;
    g.fillRect(ox + w, oy + w, cw - 2 * w, ch - 2 * w);
  };
  plain('ecole', '#fff6df', '#2763b0', 9);
  g.font = 'bold 88px sans-serif';
  for (const [k, ch] of [...'ÉCOLE'].entries()) {
    g.fillStyle = ['#d7352f', '#e0861a', '#2d8f4e', '#2763b0', '#8a4fb0'][k];
    g.fillText(ch, ox + 104 + k * 100, oy + 62);
  }
  at('traversee');
  for (const [r, f] of [[86, '#ffffff'], [80, '#d7262f'], [58, '#ffffff']] as const) {
    g.fillStyle = f;
    arc(88, 88, r, 0, 6.3, true);
  }
  // deux petites silhouettes qui se tiennent la main
  g.fillStyle = '#20242b';
  g.strokeStyle = '#20242b';
  for (const [x, k] of [[66, 1], [112, 0.8]] as const) {
    arc(x, 88 - 34 * k, 11 * k, 0, 6.3, true);
    g.lineWidth = 15 * k;
    line([[x, 88 - 14 * k], [x, 88 + 10 * k]]);
    g.lineWidth = 7 * k;
    line([[x - 3, 88 + 12 * k], [x - 9 * k, 88 + 38 * k]]);
    line([[x + 3, 88 + 12 * k], [x + 9 * k, 88 + 38 * k]]);
  }
  g.lineWidth = 6;
  line([[66, 78], [90, 94], [112, 80]]);
  plain('gouter', '#ffe9b8', '#e0861a', 6);
  g.fillStyle = '#7a3f1d';
  g.font = 'bold 46px sans-serif';
  g.fillText('GOÛTER', ox + 128, oy + 43, 220);

  // --- feuilles d'enfants : fond clair, gros motifs
  const sheet = (k: number, paper: string, draw: () => void): void => {
    plain(SHEETS[k], paper, '#ffffff', 4);
    draw();
  };
  const person = (x: number, y: number, col: string, k = 1): void => {
    pen('#3a2a20', 3 * k);
    arc(x, y, 9 * k);
    pen(col, 9 * k);
    line([[x, y + 14 * k], [x, y + 32 * k]]);
    pen(col, 4 * k);
    line([[x - 16 * k, y + 16 * k], [x + 16 * k, y + 16 * k]]);
    line([[x - 8 * k, y + 50 * k], [x, y + 32 * k], [x + 8 * k, y + 50 * k]]);
  };
  sheet(0, '#fff9e8', () => {
    pen('#f2a91e', 6);
    arc(100, 24, 12, 0, 6.3, true);
    person(40, 30, '#d7352f');
    person(74, 38, '#2763b0', 0.8);
    pen('#3f9d4e', 7);
    line([[8, 86], [120, 86]]);
  });
  sheet(1, '#e4f4ff', () => {
    pen('#d7352f', 6);
    line([[28, 46], [64, 16], [100, 46]], true, true);
    pen('#e8b765', 6);
    line([[36, 48], [36, 84], [92, 84], [92, 48]], true, true);
    pen('#2763b0', 5);
    line([[56, 84], [56, 60], [72, 60], [72, 84]]);
  });
  sheet(2, '#fff0f4', () => {
    ['#d7352f', '#f2a91e', '#3f9d4e', '#2763b0'].forEach((c, k) => {
      pen(c, 8);
      arc(64, 82, 56 - k * 10, Math.PI, 2 * Math.PI);
    });
  });
  sheet(3, '#f1ffe6', () => {
    pen('#7a4a26', 10);
    line([[64, 84], [64, 48]]);
    pen('#3f9d4e', 6);
    arc(64, 32, 24, 0, 6.3, true);
    pen('#d7352f', 6);
    for (const [x, y] of [[54, 26], [74, 34], [62, 44]] as const) arc(x, y, 4, 0, 6.3, true);
  });
  sheet(4, '#fffbe0', () => {
    pen('#8a4fb0', 7);
    arc(64, 50, 26);
    line([[42, 34], [38, 10], [58, 24]]);
    line([[86, 34], [90, 10], [70, 24]]);
    arc(55, 46, 3, 0, 6.3, true);
    arc(73, 46, 3, 0, 6.3, true);
  });
  sheet(5, '#e9ecff', () => {
    pen('#d7352f', 6);
    line([[18, 62], [28, 40], [82, 40], [100, 62], [112, 64], [112, 76], [16, 76]], true, true);
    pen('#20242b', 6);
    arc(38, 78, 9, 0, 6.3, true);
    arc(92, 78, 9, 0, 6.3, true);
  });
  sheet(6, '#eafcff', () => {
    pen('#2763b0', 6);
    arc(58, 48, 24, 0, 6.3, true);
    line([[78, 48], [106, 28], [106, 68]], true, true);
    pen('#ffffff', 5);
    arc(46, 42, 4, 0, 6.3, true);
  });
  sheet(7, '#fff4e2', () => {
    pen('#f06a9b', 6);
    for (let k = 0; k < 5; k++) arc(64 + 18 * Math.cos(k * 1.257), 36 + 18 * Math.sin(k * 1.257), 11, 0, 6.3, true);
    pen('#f2a91e', 6);
    arc(64, 36, 9, 0, 6.3, true);
    pen('#3f9d4e', 6);
    line([[64, 56], [64, 88]]);
  });

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Dessins posés dans le décor. */
export class Drawings {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  /** Dessins à plat sur la chaussée : centre, demi-diagonale. */
  readonly ground: { id: DrawingId; x: number; z: number; r: number }[] = [];

  private quad(id: DrawingId, c: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): void {
    const [x, y, w, h] = CELLS[id];
    const n = new THREE.Vector3().crossVectors(right, up).normalize();
    const e = 1.5;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      this.pos.push(c.x + right.x * a + up.x * b, c.y + right.y * a + up.y * b, c.z + right.z * a + up.z * b);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push((a < 0 ? x + e : x + w - e) / S, 1 - (b < 0 ? y + h - e : y + e) / S);
    }
  }

  /** Dessin à plat, de largeur `w` ; `dir` : direction du haut du dessin (sens de la marche, pour le lire en arrivant). */
  chalk(id: DrawingId, x: number, z: number, dir: readonly [number, number], w: number, stretch = 1, y = 0.05): void {
    const l = Math.hypot(dir[0], dir[1]);
    const [dx, dz] = [dir[0] / l, dir[1] / l];
    const h = ((w * CELLS[id][3]) / CELLS[id][2]) * stretch;
    this.quad(id, new THREE.Vector3(x, y, z), new THREE.Vector3((-dz * w) / 2, 0, (dx * w) / 2), new THREE.Vector3((dx * h) / 2, 0, (dz * h) / 2));
    this.ground.push({ id, x, z, r: Math.hypot(w, h) / 2 });
  }

  /** Dessin vertical tourné vers `n`, incliné de `tilt` rad. */
  wall(id: DrawingId, c: THREE.Vector3, n: THREE.Vector3, w: number, tilt = 0): void {
    const right = new THREE.Vector3(n.z, 0, -n.x).normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const h = (w * CELLS[id][3]) / CELLS[id][2];
    const [a, b] = [Math.cos(tilt), Math.sin(tilt)];
    this.quad(id, c, right.clone().multiplyScalar(a).addScaledVector(up, b).multiplyScalar(w / 2), up.clone().multiplyScalar(a).addScaledVector(right, -b).multiplyScalar(h / 2));
  }

  build(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const m = new THREE.Mesh(g, createToonMaterial({ map: atlas(), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    m.name = 'caventou:ecole:dessins';
    m.receiveShadow = true;
    return m;
  }
}
