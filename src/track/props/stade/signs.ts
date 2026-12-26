/**
 * Le Grand Stade — écriteaux, panneaux publicitaires absurdes et tableau d'affichage. Tous les noms sont inventés :
 * ni club, ni parrain, ni fédération réels.
 */
import * as THREE from 'three';
import { sharedTexture } from '../../../core/trackMemory';
import { CONCERT_BOARD, CONCERT_SIGNS } from './concertArt';
import { frame, V } from './kit';

type Ctx = CanvasRenderingContext2D;
export interface Sign {
  readonly text: string;
  readonly bg: string;
  readonly fg: string;
}
const S = (text: string, bg: string, fg: string): Sign => ({ text, bg, fg });
export const SIGNS = {
  stade: S('LE GRAND STADE', '#141c44', '#fff6da'),
  vestiaires: S('VESTIAIRES', '#5b2fa3', '#7df0c0'),
  sortie: S('SORTIE DES SUPPORTERS', '#c95f12', '#fff6da'),
  friterie: S('FRITERIE DU COUP FRANC', '#ffc93f', '#c3202e'),
  pantoufles: S('FC PANTOUFLES', '#8a4fe0', '#c8ffe8'),
  moustaches: S('AS MOUSTACHES', '#ff8a2b', '#0b4a58'),
  boite: S('BOÎTE À SPECTACLES', '#1a1c2c', '#ff6fb5'),
  montante: S('ATTENTION, PELOUSE MONTANTE', '#ffd23c', '#1a1c2c'),
  chaussettes: S('CHAUSSETTES SEULES, VENDUES PAR UNE', '#e5404a', '#ffffff'),
  matelas: S('MATELAS DU GARDIEN : REBOND GARANTI', '#0f6f84', '#ffe6a8'),
  lacets: S('LACETS SANS FIN : 900 M LA PAIRE', '#f4f4ff', '#5b2fa3'),
  sifflets: S('SIFFLETS SILENCIEUX. CHUT !', '#1a1c2c', '#7df0c0'),
  bancs: S('BANCS DE TOUCHE À BASCULE', '#3fb98c', '#10253a'),
  plier: S('PELOUSE : NE PAS PLIER', '#2f7d35', '#ffffff'),
  echarpes: S('ÉCHARPES À DEUX BOUTS', '#ff6fb5', '#1a1c2c'),
  toit: S('TOIT OUVRANT : TENEZ VOTRE CHAPEAU', '#2b3a80', '#ffd23c'),
} as const;
export type SignId = keyof typeof SIGNS;
const IDS = Object.keys(SIGNS) as SignId[];
const W = 1024;
const H = 1024;
/** Cellules de 512 × 64 (rapport 8:1), sur deux colonnes ; `stade` en double hauteur au bas de l'image. */
const CW = 512;
const CH = 128;

function label(g: Ctx, text: string, x: number, y: number, w: number, h: number, size: number): void {
  let px = size;
  do g.font = `900 ${px}px "Arial Black", Arial, sans-serif`;
  while (g.measureText(text).width > w && --px > 10);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x + w / 2, y + h / 2 + px * 0.04);
}
/** Deux lignes quand la phrase est longue : lisible en roulant. */
function split(text: string): string[] {
  if (text.length < 19) return [text];
  const words = text.split(' ');
  let best = 1;
  for (let i = 1; i < words.length; i++) if (Math.abs(words.slice(0, i).join(' ').length - text.length / 2) < Math.abs(words.slice(0, best).join(' ').length - text.length / 2)) best = i;
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}
function canvas(w: number, h: number): { cv: HTMLCanvasElement; g: Ctx } | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  return g ? { cv, g } : null;
}
function finish(cv: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const paint = (signs: Readonly<Record<SignId, Sign>>) => (): THREE.CanvasTexture | null => {
  const c = canvas(W, H);
  if (!c) return null;
  IDS.forEach((id, i) => {
    const { text, bg, fg } = signs[id];
    const [x, y] = [(i % 2) * CW, Math.floor(i / 2) * CH];
    c.g.fillStyle = bg;
    c.g.fillRect(x, y, CW, CH);
    c.g.strokeStyle = fg;
    c.g.lineWidth = 6;
    c.g.strokeRect(x + 7, y + 7, CW - 14, CH - 14);
    c.g.fillStyle = fg;
    const lines = split(text);
    lines.forEach((s, k) => label(c.g, s, x + 22, y + 14 + (k * (CH - 28)) / lines.length, CW - 44, (CH - 28) / lines.length, lines.length > 1 ? 50 : 76));
  });
  return finish(c.cv);
};
const signAtlas = sharedTexture(paint(SIGNS), (t) => t);
const concertAtlas = sharedTexture(paint(CONCERT_SIGNS), (t) => t);

/** Panneaux du circuit : un seul maillage. Rapport 4:1. */
export class Signs {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  /** `concert` : mêmes écriteaux, textes du concert. */
  constructor(private readonly concert = false) {}
  /** Centre (x, y, z), face vers +Z local tourné de `ry`. */
  add(id: SignId, x: number, y: number, z: number, ry: number, w: number, h = w / 4): void {
    const i = IDS.indexOf(id);
    const [cx, cy] = [(i % 2) * CW, Math.floor(i / 2) * CH];
    const [u0, u1, v0, v1] = [(cx + 2) / W, (cx + CW - 2) / W, 1 - (cy + CH - 2) / H, 1 - (cy + 2) / H];
    const m = frame(x, y, z, ry);
    const p = [V(-w / 2, -h / 2, 0), V(w / 2, -h / 2, 0), V(w / 2, h / 2, 0), V(-w / 2, h / 2, 0)].map((q) => q.applyMatrix4(m));
    const t = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(p[k].x, p[k].y, p[k].z);
      this.uv.push(t[k][0], t[k][1]);
    }
  }
  build(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    const map = this.concert ? concertAtlas() : signAtlas();
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(map ? { map } : { color: 0xffe6a8 }));
    mesh.name = 'stade:panneaux';
    mesh.userData.bankAware = true;
    return mesh;
  }
}

/** Messages du tableau : [instant (s de course), grande ligne, petite ligne]. Le dernier groupe tourne en boucle. */
export type BoardLine = readonly [number, string, string];
export const BOARD: readonly BoardLine[] = [
  [0, 'PANTOUFLES 0 - 0 MOUSTACHES', '1re minute, déjà trois mi-temps'],
  [11, 'PANTOUFLES 3½ - 2¾ MOUSTACHES', 'but refusé : le ballon était timide'],
  [19, 'LE TOIT S’OUVRE !', 'tenez votre chapeau et vos frites'],
  [30, 'LA PELOUSE SE LÈVE !', 'merci de rester assis dessus'],
  [57, 'TOUT LE MONDE DANSE !', 'temps additionnel : 412 minutes'],
  [70, 'PANTOUFLES 88 - 88 MOUSTACHES', 'égalité à la moustache près'],
  [82, 'CARTON JAUNE AU SOLEIL', 'absent toute la soirée'],
  [94, 'BUT ! DU BALLON, TOUT SEUL', 'il est très fier de lui'],
];
const LOOP_FROM = 5;
const LOOP_TIME = 36;
/** Numéro du message affiché à l'instant `time`. */
export function boardState(time: number): number {
  const start = BOARD[LOOP_FROM][0];
  const t = time < start ? time : start + ((time - start) % LOOP_TIME);
  let i = 0;
  while (i + 1 < BOARD.length && t >= BOARD[i + 1][0]) i++;
  return i;
}
const BW = 512;
const BH = 128;
/** Redessiné pour chaque circuit : son décalage lui appartient, il ne peut pas être partagé. */
function boardAtlas(lines: readonly BoardLine[]): THREE.CanvasTexture | null {
  const c = canvas(BW, BH * lines.length);
  if (!c) return null;
  lines.forEach(([, big, small], i) => {
    const y = i * BH;
    const alert = i === 2 || i === 3;
    c.g.fillStyle = alert ? '#ffd23c' : '#10132c';
    c.g.fillRect(0, y, BW, BH);
    c.g.fillStyle = alert ? '#1a1c2c' : '#fff1b8';
    label(c.g, big, 14, y + 10, BW - 28, 68, 60);
    c.g.fillStyle = alert ? '#a3261f' : '#7df0c0';
    label(c.g, small, 20, y + 78, BW - 40, 40, 34);
  });
  return finish(c.cv);
}

export interface Board {
  readonly mesh: THREE.Mesh;
  show(state: number): void;
}
/** Tableaux d'affichage géants : `places` = [x, y, z, ry, largeur], rapport 4:1. */
export function buildBoards(places: ReadonlyArray<readonly [number, number, number, number, number]>, concert = false): Board {
  const pos: number[] = [];
  const uv: number[] = [];
  const n = BOARD.length;
  for (const [x, y, z, ry, w] of places) {
    const m = frame(x, y, z, ry);
    const h = w / 4;
    const p = [V(-w / 2, -h / 2, 0), V(w / 2, -h / 2, 0), V(w / 2, h / 2, 0), V(-w / 2, h / 2, 0)].map((q) => q.applyMatrix4(m));
    const t = [[0, 1 - 1 / n], [1, 1 - 1 / n], [1, 1], [0, 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      pos.push(p[k].x, p[k].y, p[k].z);
      uv.push(t[k][0], t[k][1]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const map = boardAtlas(concert ? CONCERT_BOARD : BOARD);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(map ? { map, fog: false } : { color: 0xffe6a8 }));
  mesh.name = 'stade:tableau';
  mesh.userData.bankAware = true;
  let last = -1;
  return {
    mesh,
    show: (state) => {
      if (state === last) return;
      last = state;
      if (map) map.offset.y = -state / n;
    },
  };
}
