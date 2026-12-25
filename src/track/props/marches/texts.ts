/**
 * Les Marches du pouvoir — tout ce qui est écrit dans le décor, dans la langue du jeu : une texture, un maillage.
 * Fond clair, encre foncée, cadre doré : ces écriteaux ne ressemblent jamais aux panneaux de conduite (bleu nuit).
 */
import * as THREE from 'three';
import { fmtPercent, t } from '../../../i18n';
import { trackName } from '../../../i18n/names';

const W = 1024;
const H = 1024;
/** Case : x, y, largeur, hauteur (pixels, y vers le bas). */
const CELLS = {
  title: [0, 0, 1024, 128],
  lift: [0, 128, 512, 160],
  vote: [512, 128, 512, 160],
  step: [0, 288, 512, 160],
  quiet: [512, 288, 512, 160],
  exit: [0, 448, 512, 160],
  reserved: [512, 448, 512, 160],
  low: [0, 608, 256, 128],
  mid: [256, 608, 256, 128],
  high: [512, 608, 256, 128],
  I: [0, 736, 256, 256],
  II: [256, 736, 256, 256],
  III: [512, 736, 256, 256],
  IV: [768, 736, 256, 256],
} as const;
export type MarchesText = keyof typeof CELLS;

/** Textes affichés, lus à la construction du circuit. */
export function marchesTexts(): Record<MarchesText, string> {
  return {
    title: trackName('marches', 'Les Marches du pouvoir'),
    lift: t('marches.lift'),
    vote: t('marches.vote'),
    step: t('marches.step'),
    quiet: t('marches.quiet'),
    exit: t('marches.exit'),
    reserved: t('marches.reserved'),
    low: fmtPercent(12),
    mid: fmtPercent(30),
    high: fmtPercent(51),
    I: 'I',
    II: 'II',
    III: 'III',
    IV: 'IV',
  };
}

function paint(): THREE.Texture | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const [id, text] of Object.entries(marchesTexts()) as [MarchesText, string][]) {
    const [x, y, w, h] = CELLS[id];
    const floor = w === h;
    g.fillStyle = '#fbf6e8';
    g.fillRect(x, y, w, h);
    if (!floor) {
      g.strokeStyle = '#c98a1e';
      g.lineWidth = 8;
      g.strokeRect(x + 9, y + 9, w - 18, h - 18);
    }
    // Deux lignes au plus : coupées au plus près du milieu.
    const words = text.split(' ');
    let lines = [text];
    if (h === 160 && words.length > 2) {
      let best = Infinity;
      for (let i = 1; i < words.length; i++) {
        const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
        const m = Math.max(pair[0].length, pair[1].length);
        if (m < best) [best, lines] = [m, pair];
      }
    }
    const px = floor ? 170 : lines.length > 1 ? 60 : h * 0.6;
    g.fillStyle = '#4a2233';
    g.font = `900 ${px}px Georgia, "Times New Roman", serif`;
    lines.forEach((line, i) => {
      g.save();
      g.translate(x + w / 2, y + h * 0.53 + (i - (lines.length - 1) / 2) * 64);
      g.scale(Math.min(1, (w - 52) / g.measureText(line).width), 1);
      g.fillText(line, 0, 0);
      g.restore();
    });
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class Boards {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];

  /** Écriteau de `w` m de large, centré en (x, y, z) du repère `at`, tourné vers son +z. Rend sa hauteur. */
  add(at: THREE.Matrix4, x: number, y: number, z: number, w: number, id: MarchesText): number {
    const [cx, cy, cw, ch] = CELLS[id];
    const h = (w * ch) / cw;
    const v = new THREE.Vector3();
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set(x + (a - 0.5) * w, y + (b - 0.5) * h, z).applyMatrix4(at);
      this.pos.push(v.x, v.y, v.z);
      this.uv.push((cx + 1 + a * (cw - 2)) / W, 1 - (cy + ch - 1 - b * (ch - 2)) / H);
    }
    return h;
  }

  build(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: paint() }));
    mesh.name = 'marches:ecriteaux';
    return mesh;
  }
}
