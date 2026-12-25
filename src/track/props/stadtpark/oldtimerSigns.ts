/**
 * Course d'anciennes — panneaux peints à la main, cadran de la grande horloge et chiffres du tableau d'affichage : une
 * seule texture. Textes inventés, en allemand ; ni marque, ni lieu réel, ni nom d'événement existant.
 */
import * as THREE from 'three';

/** Case de la texture : x, y, largeur, hauteur (pixels, y vers le bas). */
const CELLS = {
  start: [0, 0, 1024, 150],
  fahrt: [0, 150, 1024, 110],
  lager: [0, 260, 512, 100],
  markt: [512, 260, 512, 100],
  wurst: [0, 360, 384, 110],
  jazz: [384, 360, 384, 110],
  zeit: [0, 470, 256, 100],
  runde: [256, 470, 320, 100],
  zeitnahme: [576, 470, 448, 100],
  dial: [0, 740, 280, 280],
} as const;
export type OldSign = keyof typeof CELLS;
const TEXT: Partial<Record<OldSign, readonly [text: string, paper: string, ink: string]>> = {
  start: ['START  &  ZIEL', '#f6ead0', '#a82f24'],
  fahrt: ['GUTE FAHRT!', '#a82f24', '#f6ead0'],
  lager: ['FAHRERLAGER', '#2c5f62', '#f6ead0'],
  markt: ['TEILEMARKT', '#e0a52e', '#3a2418'],
  wurst: ['WURST', '#a82f24', '#f6ead0'],
  jazz: ['JAZZ', '#27375c', '#f2c14e'],
  zeit: ['ZEIT', '#24463b', '#f6ead0'],
  runde: ['RUNDE', '#24463b', '#f6ead0'],
  zeitnahme: ['ZEITNAHME', '#27375c', '#f6ead0'],
};
/** Chiffres : dix cases côte à côte. */
export const DIGIT = { x: 0, y: 580, w: 100, h: 150 } as const;
const SIZE = 1024;

export const ratioOf = (id: OldSign): number => CELLS[id][2] / CELLS[id][3];

function paint(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = SIZE;
  cv.height = SIZE;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const [id, [text, paper, ink]] of Object.entries(TEXT) as [OldSign, readonly [string, string, string]][]) {
    const [x, y, w, h] = CELLS[id];
    g.fillStyle = paper;
    g.fillRect(x, y, w, h);
    // planches : joints sombres, à peine
    g.fillStyle = 'rgba(40,20,10,0.13)';
    for (let k = 1; k < 4; k++) g.fillRect(x, y + (h * k) / 4, w, 2);
    // filet tracé au pinceau, un peu tremblé
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.beginPath();
    for (let k = 0; k <= 80; k++) {
      const u = (k % 20) / 20;
      const side = Math.floor(k / 20) % 4;
      const q = 1.6 * Math.sin(k * 1.9);
      const px = side === 0 ? 10 + u * (w - 20) : side === 1 ? w - 10 + q : side === 2 ? w - 10 - u * (w - 20) : 10 + q;
      const py = side === 0 ? 10 + q : side === 1 ? 10 + u * (h - 20) : side === 2 ? h - 10 + q : h - 10 - u * (h - 20);
      if (k) g.lineTo(x + px, y + py);
      else g.moveTo(x + px, y + py);
    }
    g.stroke();
    // lettres une à une, hauteur et inclinaison irrégulières ; ombre portée du peintre d'enseignes
    const px = h * 0.68;
    g.font = `italic 900 ${px}px Georgia, "Times New Roman", serif`;
    const wide = [...text].reduce((n, c) => n + g.measureText(c).width, 0);
    const k = Math.min(1.1, (w - (id === 'start' ? 330 : 70)) / wide);
    let at = x + (w - wide * k) / 2;
    [...text].forEach((c, i) => {
      const cw = g.measureText(c).width * k;
      g.save();
      g.translate(at + cw / 2, y + h * 0.53 + Math.sin(i * 2.7) * h * 0.02);
      g.rotate(Math.sin(i * 4.1) * 0.03);
      g.scale(k, 1);
      g.fillStyle = 'rgba(0,0,0,0.3)';
      g.fillText(c, 4, 5);
      g.fillStyle = ink;
      g.fillText(c, 0, 0);
      g.restore();
      at += cw;
    });
  }
  // damiers aux deux bouts de l'arche
  for (const x0 of [22, SIZE - 22 - 100]) for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    g.fillStyle = (i + j) % 2 ? '#f6ead0' : '#1f1d1c';
    g.fillRect(x0 + i * 20, 25 + j * 20, 20, 20);
  }
  // plaques à chiffres
  for (let n = 0; n < 10; n++) {
    const x = DIGIT.x + n * DIGIT.w;
    g.fillStyle = '#1b1c1e';
    g.fillRect(x, DIGIT.y, DIGIT.w, DIGIT.h);
    g.fillStyle = '#f8f0da';
    g.font = `900 ${DIGIT.h * 0.92}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    g.save();
    g.translate(x + DIGIT.w / 2, DIGIT.y + DIGIT.h * 0.54);
    g.scale(Math.min(1, (DIGIT.w - 14) / g.measureText(String(n)).width), 1);
    g.fillText(String(n), 0, 0);
    g.restore();
    g.fillStyle = '#4a4b4e';
    g.fillRect(x, DIGIT.y + DIGIT.h / 2 - 1.5, DIGIT.w, 3);
  }
  // cadran : soixante secondes
  const [dx, dy, dw] = CELLS.dial;
  const r = dw / 2;
  g.save();
  g.translate(dx + r, dy + r);
  g.fillStyle = '#f8f0da';
  g.fillRect(-r, -r, dw, dw);
  g.fillStyle = '#1f1d1c';
  for (let k = 0; k < 60; k++) {
    g.save();
    g.rotate((k * Math.PI) / 30);
    const big = k % 5 === 0;
    g.fillRect(big ? -4 : -1.5, -r * 0.95, big ? 8 : 3, big ? 24 : 11);
    g.restore();
  }
  g.font = `900 ${r * 0.33}px Georgia, serif`;
  for (const [t, a] of [['60', 0], ['15', 1], ['30', 2], ['45', 3]] as const) g.fillText(t, Math.sin((a * Math.PI) / 2) * r * 0.58, -Math.cos((a * Math.PI) / 2) * r * 0.6 + 3);
  g.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Tous les panneaux fixes : un maillage. */
export class OldSigns {
  readonly map = paint();
  readonly placed: OldSign[] = [];
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];

  /** Disque du blanc du cadran : le fond rond d'un chronomètre. */
  disc(m: THREE.Matrix4, r: number): void {
    const v = new THREE.Vector3();
    const [x, y] = CELLS.dial;
    for (let k = 0; k < 16; k++)
      for (const [a, q] of [[0, 0], [k, r], [k + 1, r]]) {
        v.set(Math.cos((a * Math.PI) / 8) * q, Math.sin((a * Math.PI) / 8) * q, 0).applyMatrix4(m);
        this.pos.push(v.x, v.y, v.z);
        this.uv.push((x + 6) / SIZE, 1 - (y + 6) / SIZE);
      }
  }

  /** `m` : centre du panneau, +z vers le lecteur ; `w` : largeur (m). */
  add(m: THREE.Matrix4, w: number, id: OldSign): void {
    const [x, y, cw, ch] = CELLS[id];
    const h = (w * ch) / cw;
    const v = new THREE.Vector3();
    const put = (a: number, b: number): void => {
      v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      this.uv.push((x + 1 + a * (cw - 2)) / SIZE, 1 - (y + ch - 1 - b * (ch - 2)) / SIZE);
    };
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) put(a, b);
    this.placed.push(id);
  }

  build(name: string): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.map }));
    mesh.name = name;
    return mesh;
  }
}

/** Coin d'un chiffre dans la texture : u, v du chiffre 0 (le shader décale de `DIGIT_STEP` par unité). */
export const DIGIT_STEP = DIGIT.w / SIZE;
export const digitUv = (a: number, b: number): readonly [number, number] => [(DIGIT.x + 1 + a * (DIGIT.w - 2)) / SIZE, 1 - (DIGIT.y + (1 - b) * DIGIT.h) / SIZE];
