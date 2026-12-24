/**
 * Londres, couronnement — un atlas peint (canvas) : panneaux en anglais, drapeau britannique, blason inventé (une théière entre
 * deux petits chiens). Tous les panneaux sont fusionnés en UN maillage. Aucun nom réel, aucune vraie armoirie.
 */
import * as THREE from 'three';

export const CORONATION_SIGNS = {
  day: 'CORONATION DAY',
  hurrah: 'HURRAH FOR KING CRUMPET!',
  tea: 'CAUTION: HOT TEA CROSSING',
  size: 'THE CROWN: ONE SIZE TOO BIG',
  wave: 'DO WAVE BACK, IT IS POLITE',
  guards: 'PLEASE DO NOT TICKLE THE GUARDS',
  queue: 'QUEUE HERE FOR THE QUEUE',
  jam: 'JAM FIRST OR CREAM FIRST?',
  dogs: 'ROYAL DOGS HAVE RIGHT OF WAY',
  hats: 'BEST HAT WINS A BIGGER HAT',
  cake: 'MORE CAKE? OH, GO ON THEN',
  sun: 'SUNSHINE BY ROYAL DECREE',
} as const;
export type CoronationSign = keyof typeof CORONATION_SIGNS;
export type AtlasCell = CoronationSign | 'jack' | 'arms';
const IDS = Object.keys(CORONATION_SIGNS) as CoronationSign[];
const SIZE = 1024;
const STYLES: ReadonlyArray<readonly [string, string]> = [['#c8202c', '#fff6dc'], ['#23408f', '#ffe08a'], ['#fff6dc', '#c8202c'], ['#f4bb35', '#23264a']];

/** Case (pixels) : x, y, largeur, hauteur. */
function cellOf(id: AtlasCell): readonly [number, number, number, number] {
  if (id === 'jack') return [0, 768, 512, 256];
  if (id === 'arms') return [512, 768, 256, 256];
  const i = IDS.indexOf(id);
  return [(i % 2) * 512, Math.floor(i / 2) * 128, 512, 128];
}

function jack(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = '#23408f';
  g.fillRect(x, y, w, h);
  const u = h / 30;
  const line = (x0: number, y0: number, x1: number, y1: number, width: number, color: string): void => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x + x0 * u, y + y0 * u);
    g.lineTo(x + x1 * u, y + y1 * u);
    g.stroke();
  };
  line(0, 0, 60, 30, 6 * u, '#ffffff');
  line(60, 0, 0, 30, 6 * u, '#ffffff');
  // sautoir rouge décalé, en ailes de moulin
  const [nx, ny] = [0.447, 0.894];
  for (const [ax, ay, sx, sy] of [[0, 0, -1, 1], [60, 30, 1, -1], [60, 0, -1, -1], [0, 30, 1, 1]] as const) line(ax + sx * nx, ay + sy * ny, 30 + sx * nx, 15 + sy * ny, 2 * u, '#c8202c');
  line(30, 0, 30, 30, 10 * u, '#ffffff');
  line(0, 15, 60, 15, 10 * u, '#ffffff');
  line(30, 0, 30, 30, 6 * u, '#c8202c');
  line(0, 15, 60, 15, 6 * u, '#c8202c');
  g.restore();
}

function arms(g: CanvasRenderingContext2D, x: number, y: number): void {
  const oval = (cx: number, cy: number, rx: number, ry: number, c: string): void => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x + cx, y + cy, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  };
  g.fillStyle = '#23408f';
  g.fillRect(x, y, 256, 256);
  g.strokeStyle = '#f4bb35';
  g.lineWidth = 12;
  g.strokeRect(x + 10, y + 10, 236, 236);
  // théière dorée
  oval(128, 140, 50, 42, '#f4bb35');
  oval(128, 96, 24, 10, '#c98a1e');
  oval(128, 84, 9, 9, '#c8202c');
  g.lineWidth = 13;
  g.beginPath();
  g.moveTo(x + 170, y + 150);
  g.quadraticCurveTo(x + 196, y + 142, x + 200, y + 104);
  g.stroke();
  g.beginPath();
  g.arc(x + 78, y + 138, 23, 1.2, 5.1);
  g.stroke();
  // deux petits chiens assis
  for (const s of [-1, 1]) {
    const c = 128 + s * 84;
    oval(c, 206, 19, 26, '#e0913c');
    oval(c, 172, 16, 15, '#e0913c');
    oval(c - s * 9, 177, 8, 6, '#fff6dc');
    for (const e of [-10, 10]) oval(c + e, 156, 5, 11, '#e0913c');
  }
  g.fillStyle = '#fff6dc';
  g.fillRect(x + 74, y + 200, 108, 26);
  g.fillStyle = '#c8202c';
  g.font = '900 20px Georgia, serif';
  g.fillText('MORE TEA', x + 128, y + 214);
}

function createAtlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const font = (px: number): string => `900 ${px}px Georgia, "Times New Roman", serif`;
  IDS.forEach((id, i) => {
    const [x, y, w, h] = cellOf(id);
    const [bg, ink] = STYLES[i % STYLES.length];
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.strokeRect(x + 7, y + 7, w - 14, h - 14);
    g.fillStyle = ink;
    // une ou deux lignes : la coupe qui donne les plus grosses lettres
    const words = CORONATION_SIGNS[id].split(' ');
    let best = { fs: 0, lines: [CORONATION_SIGNS[id]] as string[] };
    for (let k = 1; k <= words.length; k++) {
      const lines = [words.slice(0, k).join(' '), words.slice(k).join(' ')].filter(Boolean);
      g.font = font(100);
      const wide = Math.max(...lines.map((l) => g.measureText(l).width));
      const fs = Math.min(((w - 44) / wide) * 100, (h - 26) / (lines.length * 1.04));
      if (fs > best.fs) best = { fs, lines };
    }
    g.font = font(best.fs);
    best.lines.forEach((l, n) => g.fillText(l, x + w / 2, y + h / 2 + 2 + (n - (best.lines.length - 1) / 2) * best.fs * 1.02));
  });
  jack(g, 0, 768, 512, 256);
  arms(g, 512, 768);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Panneaux et drapeaux à plat, lisibles d'un côté ou des deux. */
export class CoronationSigns {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  count = 0;

  /** `m` : repère du panneau (centre, +z = face lisible) ; `w` × `h` (m). `both` : aussi au dos. */
  add(m: THREE.Matrix4, w: number, h: number, id: AtlasCell, both = false): void {
    const [x, y, cw, ch] = cellOf(id);
    const v = new THREE.Vector3();
    for (const side of both ? [1, -1] : [1])
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        v.set((a - 0.5) * w * side, (b - 0.5) * h, side * 0.02).applyMatrix4(m);
        this.pos.push(v.x, v.y, v.z);
        this.uv.push((x + 1 + a * (cw - 2)) / SIZE, 1 - (y + 1 + (1 - b) * (ch - 2)) / SIZE);
      }
    this.count++;
  }

  build(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const map = createAtlas();
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(map ? { map } : { color: 0xc8202c }));
    mesh.name = 'londres:couronnement:enseignes';
    mesh.userData.bankAware = true;
    return mesh;
  }
}
