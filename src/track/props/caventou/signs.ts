/** Caventou : plaques de rue, panneaux, pochoirs et fresque, sur un seul atlas dessiné au chargement. */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';

type Cell = readonly [x: number, y: number, w: number, h: number];
const W = 1024;
const H = 512;
export const CELLS = {
  caventou: [0, 0, 192, 96],
  lefort: [192, 0, 192, 96],
  michel: [384, 0, 192, 96],
  berthelot: [576, 0, 192, 96],
  abelard: [768, 0, 192, 96],
  crottoir: [0, 96, 256, 160],
  square: [256, 96, 256, 160],
  noEntry: [512, 96, 128, 128],
  exceptBikes: [512, 224, 128, 48],
  oneWay: [640, 96, 128, 128],
  priority: [768, 96, 128, 128],
  zone30: [896, 96, 128, 160],
  thirty: [0, 256, 256, 128],
  mural: [256, 272, 512, 224],
  bike: [768, 272, 128, 128],
  arrow: [896, 272, 128, 224],
  pmr: [0, 384, 128, 128],
} as const satisfies Record<string, Cell>;
export type SignId = keyof typeof CELLS;

function atlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.clearRect(0, 0, W, H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = (s: string, x: number, y: number, font: string, max: number, fill: string): void => {
    g.fillStyle = fill;
    g.font = font;
    g.fillText(s, x, y, max);
  };
  const plate = (id: SignId, name: string): void => {
    const [x, y, w, h] = CELLS[id];
    g.fillStyle = '#ffffff';
    g.fillRect(x + 2, y + 2, w - 4, h - 4);
    g.fillStyle = '#223a78';
    g.fillRect(x + 7, y + 7, w - 14, h - 14);
    text('Rue', x + w / 2, y + 28, 'bold 24px sans-serif', w - 30, '#ffffff');
    text(name, x + w / 2, y + 63, 'bold 32px sans-serif', w - 26, '#ffffff');
  };
  plate('caventou', 'Caventou');
  plate('lefort', 'Le Fort');
  plate('michel', 'Michel-Ange');
  plate('berthelot', 'Berthelot');
  plate('abelard', 'Abélard');
  const white = '#eceae2';
  text('TROTTOIR', 128, 122, 'bold 44px monospace', 236, white);
  text('PAS', 128, 174, 'bold 60px monospace', 200, white);
  text('CROTTOIR', 128, 226, 'bold 44px monospace', 236, white);
  text('SQUARE', 384, 222, 'bold 64px sans-serif', 236, white);
  g.fillStyle = white;
  g.beginPath();
  for (const [x, y] of [[384, 98], [444, 146], [406, 146], [406, 184], [362, 184], [362, 146], [324, 146]]) g.lineTo(x, y);
  g.fill();
  const disc = (id: SignId, rim: string, fill: string): [number, number] => {
    const [x, y, w, h] = CELLS[id];
    const c: [number, number] = [x + w / 2, y + h / 2];
    for (const [r, f] of [[62, '#ffffff'], [59, rim], [45, fill]] as const) {
      g.fillStyle = f;
      g.beginPath();
      g.arc(c[0], c[1], r, 0, 7);
      g.fill();
    }
    return c;
  };
  const arrow = (x: number, y: number, dir: number, fill: string, k = 1): void => {
    g.fillStyle = fill;
    g.beginPath();
    for (const [a, b] of [[0, -34], [15, -10], [5, -10], [5, 32], [-5, 32], [-5, -10], [-15, -10]]) g.lineTo(x + a * k, y + b * dir * k);
    g.fill();
  };
  {
    const [x, y] = disc('noEntry', '#c81f2d', '#c81f2d');
    g.fillStyle = '#ffffff';
    g.fillRect(x - 42, y - 10, 84, 20);
    const p = disc('priority', '#c81f2d', '#ffffff');
    arrow(p[0] - 16, p[1], -1, '#17181a');
    arrow(p[0] + 17, p[1], 1, '#c81f2d');
  }
  {
    const [x, y, w, h] = CELLS.exceptBikes;
    g.fillStyle = '#ffffff';
    g.fillRect(x + 2, y + 2, w - 4, h - 4);
    text('sauf vélos', x + w / 2, y + h / 2, 'bold 24px sans-serif', w - 14, '#17181a');
    const o = CELLS.oneWay;
    g.fillStyle = '#ffffff';
    g.fillRect(o[0] + 4, o[1] + 4, 120, 120);
    g.fillStyle = '#1f57a8';
    g.fillRect(o[0] + 9, o[1] + 9, 110, 110);
    arrow(o[0] + 82, o[1] + 64, 1, '#ffffff', 1.3);
    arrow(o[0] + 40, o[1] + 88, -1, '#ffffff', 0.6);
    const z = CELLS.zone30;
    g.fillStyle = '#ffffff';
    g.fillRect(z[0] + 3, z[1] + 3, 122, 154);
    g.strokeStyle = '#c81f2d';
    g.lineWidth = 11;
    g.beginPath();
    g.arc(z[0] + 64, z[1] + 64, 44, 0, 7);
    g.stroke();
    text('30', z[0] + 64, z[1] + 66, 'bold 48px sans-serif', 70, '#17181a');
    text('ZONE', z[0] + 64, z[1] + 134, 'bold 28px sans-serif', 100, '#17181a');
  }
  g.strokeStyle = white;
  g.lineWidth = 10;
  g.beginPath();
  g.ellipse(128, 320, 112, 52, 0, 0, 7);
  g.stroke();
  text('30', 128, 323, 'bold 78px sans-serif', 150, white);
  // fresque du grand pignon : lettrage inventé
  {
    g.lineJoin = 'round';
    g.font = 'italic 900 106px sans-serif';
    for (const [s, y, fill, edge] of [['ÉLYSÉE', 334, '#e8e6ee', '#3a3350'], ['KART', 432, '#2d6f9f', '#e9eef2']] as const) {
      g.lineWidth = 20;
      g.strokeStyle = edge;
      g.strokeText(s, 512, y, 470);
      g.fillStyle = fill;
      g.fillText(s, 512, y, 470);
    }
    g.fillStyle = '#f0b428';
    for (let i = 0; i < 9; i++) g.fillRect(278 + i * 54, 484 - (i % 3) * 5, 30, 7);
  }
  {
    const [x, y] = CELLS.bike;
    g.strokeStyle = white;
    g.lineWidth = 7;
    for (const a of [32, 96]) {
      g.beginPath();
      g.arc(x + a, y + 82, 22, 0, 7);
      g.stroke();
    }
    g.beginPath();
    for (const [a, b] of [[32, 82], [50, 46], [86, 46], [64, 82], [32, 82]]) g.lineTo(x + a, y + b);
    g.moveTo(x + 96, y + 82);
    g.lineTo(x + 84, y + 32);
    g.lineTo(x + 98, y + 28);
    g.stroke();
    const q = CELLS.arrow;
    arrow(q[0] + 64, q[1] + 112, 1, white, 3);
  }
  {
    // place réservée : silhouette de fauteuil, assise et roue
    const [x, y] = CELLS.pmr;
    g.fillStyle = white;
    g.beginPath();
    g.arc(x + 50, y + 20, 11, 0, 7);
    g.fill();
    g.strokeStyle = white;
    g.lineWidth = 11;
    g.lineJoin = 'round';
    g.beginPath();
    for (const [a, b] of [[52, 36], [56, 72], [86, 72], [98, 106], [112, 102]]) g.lineTo(x + a, y + b);
    g.moveTo(x + 54, y + 52);
    g.lineTo(x + 80, y + 52);
    g.stroke();
    g.beginPath();
    g.arc(x + 54, y + 84, 32, -0.1, 4.1);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Panneaux et marquages : un maillage, un appel de dessin. */
export class Signs {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];

  /** `right` et `up` : demi-côtés du rectangle ; la face regarde `right` × `up`. */
  quad(id: SignId, c: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): void {
    const [x, y, w, h] = CELLS[id];
    const n = new THREE.Vector3().crossVectors(right, up).normalize();
    const e = 1.5;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      this.pos.push(c.x + right.x * a + up.x * b, c.y + right.y * a + up.y * b, c.z + right.z * a + up.z * b);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push((a < 0 ? x + e : x + w - e) / W, 1 - (b < 0 ? y + h - e : y + e) / H);
    }
  }

  /** Marquage à plat : `dir` = sens de lecture (le haut du motif). */
  ground(id: SignId, x: number, z: number, dir: readonly [number, number], w: number, h: number, y = 0.05): void {
    const l = Math.hypot(dir[0], dir[1]);
    const [dx, dz] = [dir[0] / l, dir[1] / l];
    this.quad(id, new THREE.Vector3(x, y, z), new THREE.Vector3((-dz * w) / 2, 0, (dx * w) / 2), new THREE.Vector3((dx * h) / 2, 0, (dz * h) / 2));
  }

  /** Panneau vertical tourné vers `n`. */
  wall(id: SignId, c: THREE.Vector3, n: THREE.Vector3, w: number, h: number): void {
    this.quad(id, c, new THREE.Vector3(n.z, 0, -n.x).normalize().multiplyScalar(w / 2), new THREE.Vector3(0, h / 2, 0));
  }

  build(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const map = atlas();
    const mat = createToonMaterial({ map, alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const m = new THREE.Mesh(g, mat);
    m.name = 'caventou:signs';
    m.receiveShadow = true;
    return m;
  }
}
