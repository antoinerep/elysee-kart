/**
 * « Vernissage » — les tableaux qui commentent la course : sept portraits inventés, dessinés par nous. Au passage d'un kart,
 * la bouche s'ouvre, les yeux le suivent et une bulle peinte apparaît, dans la langue du jeu. Un seul maillage ; chaque image
 * réécrit ses sommets, sans rien allouer. Mouvements réduits : bulle toujours là, visage immobile.
 */
import * as THREE from 'three';
import { t } from '../../../i18n';
import { reducedMotionActive } from '../../../ui/a11yPrefs';
import { MU, Room, V, frame, type RoomId } from './kit';
import { FLOOR_Y, HALL, PORTRAIT, SALON, STAIRS, COURT } from './layout';

const W = 1024;
const H = 768;
type Ctx = CanvasRenderingContext2D;
type Cell = readonly [x: number, y: number, w: number, h: number];

export interface TalkSpot {
  readonly id: 'encore' | 'pneus' | 'socle' | 'seche' | 'toucher' | 'sourire' | 'chaises';
  readonly room: RoomId;
  /** Centre du portrait, orientation (face vers +Z local), côté du portrait (m). */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly ry: number;
  readonly size: number;
  /** Centre de la bulle par rapport au portrait (m, repère local) et sa largeur. */
  readonly bx: number;
  readonly by: number;
  readonly bw: number;
  /** Portée (m) à partir de laquelle il se met à parler. */
  readonly reach: number;
  /** Panneau suspendu au-dessus de la piste, plutôt qu'au mur. */
  readonly hung?: boolean;
}
const HALF = Math.PI / 2;
export const TALKERS: readonly TalkSpot[] = [
  { id: 'encore', room: 'hall', x: -3.6, y: 0.6, z: HALL.z0 + 0.6, ry: 0, size: 9, bx: 10.6, by: 2.2, bw: 10.5, reach: 105 },
  { id: 'pneus', room: 'escalier', x: 185.4, y: 15.6, z: STAIRS.z1 - 0.6, ry: Math.PI, size: 6.4, bx: -8, by: 0.3, bw: 9, reach: 80 },
  { id: 'socle', room: 'salon', x: 171.5, y: 10, z: SALON.z1 - 0.6, ry: Math.PI, size: 8.6, bx: 9.8, by: 1.6, bw: 10.4, reach: 95 },
  { id: 'seche', room: 'galerie', x: 73, y: 12.2, z: 169.2, ry: HALF, size: 5.6, bx: 7.6, by: 0.2, bw: 8.8, reach: 95, hung: true },
  { id: 'toucher', room: 'galerie', x: -44, y: 12.2, z: 169.2, ry: HALF, size: 5.6, bx: 7.6, by: 0.2, bw: 8.8, reach: 95, hung: true },
  { id: 'sourire', room: 'bleue', x: PORTRAIT[0] - 3, y: FLOOR_Y + 6.9, z: PORTRAIT[1] + 0.75, ry: 0, size: 4.4, bx: 5.4, by: 1.2, bw: 6, reach: 95 },
  { id: 'chaises', room: 'cour', x: -125.2, y: 15.4, z: COURT.z1 - 0.8, ry: Math.PI, size: 8.8, bx: -10, by: 1.4, bw: 10.6, reach: 115 },
];
/** Phrases, lues à la construction du circuit. */
export const talkLine = (id: TalkSpot['id']): string => t(`vernissage.${id}`);

/* ── Dessin ─────────────────────────────────────────────── */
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
const back = (g: Ctx, a: string, b: string): void => {
  const l = g.createLinearGradient(0, 0, 0, 256);
  l.addColorStop(0, a);
  l.addColorStop(1, b);
  g.fillStyle = l;
  g.fillRect(0, 0, 256, 256);
};
/** Repères communs (pixels de la case) : yeux et bouche, animés par-dessus. */
const EYE = { x: 27, y: 112, rx: 20, ry: 17 } as const;
const MOUTH = { y: 168, w: 62, h: 44 } as const;
function head(g: Ctx, skin: string, rx: number, ry: number, brow: string, tilt: number): void {
  disc(g, 128, 130, rx, ry, skin);
  for (const s of [-1, 1]) {
    disc(g, 128 + s * EYE.x, EYE.y, EYE.rx + 3, EYE.ry + 3, 'rgba(70,30,20,.35)');
    disc(g, 128 + s * EYE.x, EYE.y, EYE.rx, EYE.ry, '#fff');
    line(g, brow, 8, 128 + s * 10, EYE.y - 24 + tilt, 128 + s * 46, EYE.y - 27 - tilt);
  }
  line(g, 'rgba(110,50,25,.65)', 6, 128, 118, 135, 144, 123, 146);
}
type Draw = (g: Ctx) => void;
const FACES: Readonly<Record<TalkSpot['id'], Draw>> = {
  // la douairière à la choucroute et aux perles
  encore: (g) => {
    back(g, '#2d6a5e', '#7fb59a');
    disc(g, 128, 66, 76, 62, '#e9e4ea');
    disc(g, 70, 116, 22, 30, '#dcd5df');
    disc(g, 186, 116, 22, 30, '#dcd5df');
    poly(g, '#a8346e', 26, 256, 60, 206, 196, 206, 230, 256);
    head(g, '#f4cfae', 60, 72, '#a99bb0', 9);
    disc(g, 88, 150, 13, 9, '#f0a096');
    disc(g, 168, 150, 13, 9, '#f0a096');
    for (let i = 0; i < 11; i++) disc(g, 66 + i * 12.4, 210 + 16 * Math.sin((i / 10) * Math.PI), 8, 8, '#fff');
  },
  // le majordome à favoris
  pneus: (g) => {
    back(g, '#7c2f3a', '#c86a5c');
    poly(g, '#20222e', 20, 256, 56, 198, 200, 198, 236, 256);
    poly(g, '#fff', 100, 198, 156, 198, 128, 256);
    poly(g, '#ffd45c', 98, 214, 158, 214, 128, 228);
    disc(g, 72, 146, 22, 42, '#5a3a22');
    disc(g, 184, 146, 22, 42, '#5a3a22');
    disc(g, 128, 74, 52, 30, '#5a3a22');
    head(g, '#e8b48c', 56, 76, '#3a2414', -5);
  },
  // le marquis jaloux, perruque et mouche
  socle: (g) => {
    back(g, '#3d4f8f', '#8fa8dc');
    disc(g, 128, 74, 80, 62, '#f7f4ea');
    for (let i = 0; i < 8; i++) disc(g, i < 4 ? 52 : 204, 96 + (i % 4) * 30, 22, 18, i % 2 ? '#efe9da' : '#fff');
    poly(g, '#2fa58f', 40, 256, 70, 206, 186, 206, 216, 256);
    poly(g, '#fff', 100, 200, 156, 200, 146, 250, 128, 232, 110, 250);
    head(g, '#f8dcc2', 56, 72, '#8a7a66', 11);
    disc(g, 170, 158, 5, 5, '#2a1a14');
  },
  // la dame fraîchement peinte : tout coule
  seche: (g) => {
    back(g, '#ffd98a', '#ffb25c');
    disc(g, 128, 118, 82, 88, '#c2452a');
    poly(g, '#3f7fe0', 34, 256, 62, 204, 194, 204, 222, 256);
    head(g, '#f6cba6', 58, 74, '#8f2f1c', -8);
    for (const [x, y, h, c] of [[58, 170, 60, '#c2452a'], [82, 196, 46, '#c2452a'], [178, 188, 56, '#c2452a'], [202, 160, 74, '#c2452a'], [104, 214, 38, '#3f7fe0'], [152, 210, 44, '#3f7fe0'], [94, 146, 44, '#f6cba6']] as const) {
      line(g, c, 11, x, y - 20, x, y + h - 22);
      disc(g, x, y + h - 18, 8, 10, c);
    }
  },
  // le conservateur à binocles
  toucher: (g) => {
    back(g, '#4a3a66', '#9a84c0');
    poly(g, '#8a5a34', 24, 256, 58, 204, 198, 204, 232, 256);
    poly(g, '#fff', 104, 202, 152, 202, 128, 240);
    poly(g, '#d8283c', 116, 212, 140, 212, 148, 256, 108, 256);
    head(g, '#c98d62', 62, 76, '#ece6dc', 10);
    for (const s of [-1, 1]) {
      disc(g, 128 + s * 62, 104, 16, 28, '#ece6dc');
      g.strokeStyle = '#e0b040';
      g.lineWidth = 6;
      g.beginPath();
      g.ellipse(128 + s * EYE.x, EYE.y, EYE.rx + 6, EYE.ry + 8, 0, 0, Math.PI * 2);
      g.stroke();
    }
  },
  // la dame au sourire
  sourire: (g) => {
    back(g, '#8fa98c', '#d8c07a');
    poly(g, '#6d8a78', 0, 130, 50, 92, 96, 124, 160, 88, 256, 122, 256, 256, 0, 256);
    disc(g, 128, 120, 72, 92, '#33200f');
    poly(g, '#33200f', 58, 120, 198, 120, 212, 220, 44, 220);
    poly(g, '#4a4a26', 34, 256, 60, 214, 196, 214, 222, 256);
    disc(g, 128, 214, 40, 18, '#efc79a');
    head(g, '#f2cb9c', 54, 74, '#c79a6a', 0);
    disc(g, 112, 246, 44, 12, '#f2cb9c');
  },
  // le général en chef des chaises
  chaises: (g) => {
    back(g, '#2f7f8f', '#a6dbe0');
    poly(g, '#d8344a', 18, 256, 48, 204, 208, 204, 238, 256);
    for (const s of [-1, 1]) {
      disc(g, 128 + s * 84, 212, 32, 13, '#ffd45c');
      for (let i = -2; i < 3; i++) line(g, '#ffd45c', 6, 128 + s * 84 + i * 11, 216, 128 + s * 84 + i * 12, 238);
    }
    head(g, '#e6a67e', 62, 74, '#5a2f1a', 12);
    poly(g, '#25346b', 34, 82, 128, 6, 222, 82, 128, 66);
    disc(g, 128, 44, 12, 12, '#ffd45c');
    disc(g, 94, 186, 34, 9, '#5a2f1a');
    disc(g, 162, 186, 34, 9, '#5a2f1a');
  },
};
const portraitCell = (i: number): Cell => [(i % 4) * 256, Math.floor(i / 4) * 256, 256, 256];
const bubbleCell = (i: number): Cell => [(i % 4) * 256, 512 + Math.floor(i / 4) * 128, 256, 128];
const PUPIL: Cell = [784, 272, 64, 64];
const LIPS: Cell = [872, 272, 128, 96];

/** Coupe en deux lignes au plus équilibré, puis réduit le corps jusqu'à tenir dans la bulle. */
function writeBubble(g: Ctx, text: string): void {
  const words = text.split(' ');
  let best: readonly string[] = [text];
  let width = Infinity;
  g.font = 'bold 40px "Arial Rounded MT Bold", Arial, sans-serif';
  for (let i = 1; i < words.length; i++) {
    const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const w = Math.max(g.measureText(two[0]).width, g.measureText(two[1]).width);
    if (w < width) [best, width] = [two, w];
  }
  const px = Math.min(46, Math.floor((40 * 220) / Math.max(1, Math.max(...best.map((b) => g.measureText(b).width)))));
  g.font = `bold ${px}px "Arial Rounded MT Bold", Arial, sans-serif`;
  g.fillStyle = '#2a1c3a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  best.forEach((b, i) => g.fillText(b, 128, 56 + (i - (best.length - 1) / 2) * (px + 3), 226));
}
function drawAtlas(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return null;
  const inCell = ([x, y, w, h]: Cell, draw: Draw): void => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    draw(g);
    g.restore();
  };
  TALKERS.forEach((s, i) => {
    inCell(portraitCell(i), FACES[s.id]);
    inCell(bubbleCell(i), () => {
      const pill = (c: string, e: number): void => {
        g.fillStyle = c;
        g.beginPath();
        g.roundRect(4 + e, 4 + e, 248 - 2 * e, 100 - 2 * e, 38 - e);
        g.fill();
      };
      pill('#2a1c3a', 0);
      const left = s.bx > 0 ? 1 : -1; // pointe du côté du portrait (vu de face, x local = x de l'image)
      poly(g, '#2a1c3a', 128 - left * 84, 80, 128 - left * 40, 92, 128 - left * 116, 126);
      pill('#fffdf4', 6);
      poly(g, '#fffdf4', 128 - left * 80, 78, 128 - left * 48, 88, 128 - left * 108, 117);
      writeBubble(g, talkLine(s.id));
    });
  });
  inCell(PUPIL, () => {
    disc(g, 32, 32, 26, 28, '#1c120e');
    disc(g, 24, 22, 8, 8, '#fff');
  });
  inCell(LIPS, () => {
    disc(g, 64, 48, 60, 45, '#a8322c');
    disc(g, 64, 48, 48, 33, '#3a0f12');
    disc(g, 64, 68, 28, 13, '#e8707a');
    g.fillStyle = '#fff';
    g.fillRect(36, 20, 56, 12);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ── Maillage ───────────────────────────────────────────── */
/** Quads par tableau : toile, bouche, deux pupilles, bulle. */
const QUADS = 5;
const _k = new THREE.Vector3();

export class Talkers {
  readonly mesh: THREE.Mesh;
  private readonly pos: THREE.BufferAttribute;
  private readonly inv: THREE.Matrix4[] = [];
  private readonly mat: THREE.Matrix4[] = [];
  private still = false;

  constructor() {
    const n = TALKERS.length * QUADS;
    const uv = new Float32Array(n * 8);
    const index: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage);
    TALKERS.forEach((s, i) => {
      const m = frame(s.x, s.y, s.z, s.ry);
      this.mat.push(m);
      this.inv.push(m.clone().invert());
      [portraitCell(i), LIPS, PUPIL, PUPIL, bubbleCell(i)].forEach(([x, y, w, h], q) => {
        const v = (i * QUADS + q) * 4;
        uv.set([(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H, (x + 1) / W, 1 - (y + 1) / H], v * 2);
        index.push(v, v + 1, v + 2, v, v + 2, v + 3);
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.pos);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    const map = drawAtlas();
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(map ? { map, alphaTest: 0.5 } : { color: MU.goldPale }));
    this.mesh.name = 'musee:parleurs';
    this.mesh.frustumCulled = false;
    for (let i = 0; i < TALKERS.length; i++) this.pose(i, 1, 0.35, 0, 0);
  }

  private quad(i: number, q: number, x: number, y: number, z: number, w: number, h: number): void {
    const v = (i * QUADS + q) * 4;
    const e = this.mat[i];
    for (let c = 0; c < 4; c++) {
      _k.set(x + (c === 1 || c === 2 ? w : -w) / 2, y + (c > 1 ? h : -h) / 2, z).applyMatrix4(e);
      this.pos.setXYZ(v + c, _k.x, _k.y, _k.z);
    }
  }
  /** `show` : bulle (0 à 1) ; `open` : bouche ; `gx`, `gy` : regard (−1 à 1). */
  private pose(i: number, show: number, open: number, gx: number, gy: number): void {
    const s = TALKERS[i];
    const u = s.size / 256;
    this.quad(i, 0, 0, 0, 0.3, s.size, s.size);
    this.quad(i, 1, 0, (128 - MOUTH.y) * u, 0.33, MOUTH.w * u * (1 - 0.18 * open), MOUTH.h * u * (0.2 + 0.95 * open));
    for (let e = 0; e < 2; e++) this.quad(i, 2 + e, ((e ? 1 : -1) * EYE.x + gx * 9) * u, (128 - EYE.y + gy * 5) * u, 0.33, 24 * u, 27 * u);
    // la bulle jaillit du portrait et grandit
    const b = Math.max(0.001, show);
    this.quad(i, 4, s.bx * (0.55 + 0.45 * b), s.by * b, 0.42, s.bw * b, (s.bw / 2) * b);
  }

  /** Une fois par image : temps de course et positions des karts ; n'alloue rien. */
  update(time: number, karts: readonly THREE.Vector3[], count: number): void {
    if (reducedMotionActive()) {
      if (this.still) return;
      this.still = true;
      for (let i = 0; i < TALKERS.length; i++) this.pose(i, 1, 0.35, 0, 0);
      this.pos.needsUpdate = true;
      return;
    }
    this.still = false;
    for (let i = 0; i < TALKERS.length; i++) {
      const s = TALKERS[i];
      let near = Infinity;
      let gx = 0;
      let gy = 0;
      for (let k = 0; k < count; k++) {
        _k.copy(karts[k]).applyMatrix4(this.inv[i]);
        if (_k.z < 1) continue; // derrière la toile : il l'a déjà vu passer
        const d = _k.length();
        if (d >= near) continue;
        near = d;
        gx = _k.x / d;
        gy = _k.y / d;
      }
      const on = THREE.MathUtils.clamp((s.reach - near) / 14, 0, 1);
      const ease = on * on * (3 - 2 * on);
      const chat = Math.abs(Math.sin(time * 7.3 + i)) * (0.55 + 0.45 * Math.sin(time * 3.1 + i * 2));
      this.pose(i, ease * (1 + 0.12 * Math.sin(ease * Math.PI)), 0.12 + ease * 0.88 * chat, gx * 1.6, gy);
    }
    this.pos.needsUpdate = true;
  }
}

/** Cadres (et panneaux suspendus) des tableaux de cette salle, dans sa maçonnerie. */
export function talkFrames(r: Room): void {
  for (const s of TALKERS) {
    if (s.room !== r.id) continue;
    const m = frame(s.x, s.y, s.z, s.ry);
    const b = s.size * 0.085;
    r.solid.box(0, -s.size / 2 - b, 0, s.size + 2 * b, s.size + 2 * b, 0.3, MU.gold, 0, m);
    r.solid.box(0, -s.size / 2 - b * 0.4, 0.06, s.size + b * 0.8, s.size + b * 0.8, 0.3, MU.goldDark, 0, m);
    if (!s.hung) continue;
    for (const x of [-s.size * 0.36, s.size * 0.36]) {
      const p = V(x, s.size / 2 + b, 0).applyMatrix4(m);
      r.solid.beam(p, V(p.x, 20.4 - Math.abs(p.z - 165) * 0.55, p.z), 0.14, MU.gold);
    }
  }
}
