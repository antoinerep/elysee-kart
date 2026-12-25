/**
 * Rome antique — tout ce qui est peint : panneaux et bornes en latin, parchemin du messager, étendards (laurier, louve
 * rieuse, soleil). Une seule texture ; un maillage pour les panneaux, un lot d'instances pour les étendards.
 */
import * as THREE from 'three';

const SIZE = 1024;
/** Case de la texture : x, y, largeur, hauteur (pixels, y vers le bas). */
const CELLS = {
  roma: [0, 0, 1024, 130],
  ave: [0, 130, 512, 110],
  circus: [512, 130, 512, 110],
  sacra: [0, 240, 400, 100],
  lata: [400, 240, 400, 100],
  via: [800, 240, 224, 100],
  curia: [0, 340, 340, 90],
  felem: [340, 340, 440, 90],
  sic: [780, 340, 122, 90],
  non: [902, 340, 122, 90],
  tiberis: [0, 430, 400, 90],
  forum: [400, 430, 400, 90],
  scroll: [0, 520, 330, 240],
  laurel: [340, 520, 200, 300],
  wolf: [550, 520, 200, 300],
  sun: [760, 520, 200, 300],
} as const;
export type AntiqueSign = keyof typeof CELLS;
/** Latin court et correct ; V pour U, comme sur la pierre. */
export const LATIN: Partial<Record<AntiqueSign, readonly [text: string, paper: string, ink: string]>> = {
  roma: ['ROMA', '#c43c2c', '#fbe3a0'],
  ave: ['AVE', '#2f6fae', '#fbf0d6'],
  circus: ['CIRCVS MAXIMVS', '#fbf0d6', '#b2321f'],
  sacra: ['VIA SACRA', '#fbf0d6', '#b2321f'],
  lata: ['VIA LATA', '#fbf0d6', '#b2321f'],
  via: ['VIA', '#fbf0d6', '#b2321f'],
  curia: ['CVRIA', '#fbf0d6', '#8a3f7a'],
  felem: ['CAVE FELEM', '#fbf0d6', '#3a2a22'],
  sic: ['SIC', '#5f9a3c', '#fffbe8'],
  non: ['NON', '#c43c2c', '#fffbe8'],
  tiberis: ['TIBERIS', '#2f6fae', '#fbf0d6'],
  forum: ['FORVM', '#fbf0d6', '#b2321f'],
};
/** Bornes : I à XII. */
export const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'] as const;
const MILE = { x: 0, y: 830, w: 85, h: 120 } as const;
export const BANNERS = ['laurel', 'wolf', 'sun'] as const;

function paint(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = SIZE;
  cv.height = SIZE;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const carve = (text: string, cx: number, cy: number, px: number, maxW: number, ink: string): void => {
    g.font = `900 ${px}px Georgia, "Times New Roman", serif`;
    const k = Math.min(1.12, maxW / g.measureText(text).width);
    g.save();
    g.translate(cx, cy);
    g.scale(k, 1);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillText(text, 3, 4);
    g.fillStyle = ink;
    g.fillText(text, 0, 0);
    g.restore();
  };
  for (const [id, [text, paper, ink]] of Object.entries(LATIN) as [AntiqueSign, readonly [string, string, string]][]) {
    const [x, y, w, h] = CELLS[id];
    g.fillStyle = paper;
    g.fillRect(x, y, w, h);
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.strokeRect(x + 9, y + 9, w - 18, h - 18);
    carve(text, x + w / 2, y + h * 0.54, h * 0.68, w - 60, ink);
  }
  const ball = (x: number, y: number, r: number, c: string, sy = 1): void => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, r, r * sy, 0, 0, Math.PI * 2);
    g.fill();
  };
  const leaves = (cx: number, cy: number, r: number, s: number, tone: string): void => {
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) {
      const a = Math.PI / 2 + side * (0.25 + i * 0.29);
      for (const o of [-1, 1]) {
        g.save();
        g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        g.rotate(a + (side * Math.PI) / 2 + o * 0.55);
        g.fillStyle = o > 0 ? tone : '#8cc04f';
        g.beginPath();
        g.ellipse(s * 0.8, 0, s, s * 0.38, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  };
  // parchemin : un plan de Rome tenu à l'envers, donc peint tête en bas
  {
    const [x, y, w, h] = CELLS.scroll;
    g.save();
    g.translate(x + w / 2, y + h / 2);
    g.rotate(Math.PI);
    g.fillStyle = '#f6e3b0';
    g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = '#4f93b8';
    g.lineWidth = 15;
    g.beginPath();
    g.moveTo(-120, -h / 2);
    g.bezierCurveTo(-150, -20, -60, 0, -110, h / 2);
    g.stroke();
    g.strokeStyle = '#b2321f';
    g.lineWidth = 7;
    g.setLineDash([16, 11]);
    g.beginPath();
    g.moveTo(-60, 85);
    g.bezierCurveTo(20, 100, 10, 20, 110, 34);
    g.stroke();
    g.setLineDash([]);
    ball(118, 34, 16, '#b2321f');
    carve('ROMA', 24, -58, 84, 230, '#4a2f24');
    g.restore();
  }
  // étendards
  for (const [id, field, trim] of [['laurel', '#2f6fae', '#f0b62e'], ['wolf', '#c43c2c', '#fbf0d6'], ['sun', '#2f8a80', '#f0b62e']] as const) {
    const [x, y, w, h] = CELLS[id];
    g.fillStyle = field;
    g.fillRect(x, y, w, h);
    g.fillStyle = trim;
    for (const e of [0, w - 12]) g.fillRect(x + e, y, 12, h);
    g.fillRect(x, y, w, 14);
    g.fillRect(x, y + h - 34, w, 12);
    for (let k = 0; k < 8; k++) g.fillRect(x + k * 26 + 4, y + h - 22, 14, 22);
    const [cx, cy] = [x + w / 2, y + h * 0.46];
    if (id === 'laurel') {
      leaves(cx, cy, 58, 17, '#5f9a3c');
      ball(cx, cy + 60, 9, trim);
    } else if (id === 'sun') {
      g.fillStyle = trim;
      for (let k = 0; k < 12; k++) {
        const a = (k * Math.PI) / 6;
        g.beginPath();
        g.moveTo(cx + Math.cos(a - 0.17) * 46, cy + Math.sin(a - 0.17) * 46);
        g.lineTo(cx + Math.cos(a) * 78, cy + Math.sin(a) * 78);
        g.lineTo(cx + Math.cos(a + 0.17) * 46, cy + Math.sin(a + 0.17) * 46);
        g.fill();
      }
      ball(cx, cy, 44, trim);
      for (const s of [-1, 1]) ball(cx + s * 15, cy - 9, 6, '#7a4a1a');
      g.strokeStyle = '#7a4a1a';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(cx, cy + 3, 21, 0.3, Math.PI - 0.3);
      g.stroke();
    } else {
      // louve rieuse, de face : oreilles, museau, grand sourire, langue
      const fur = '#8d8f98';
      for (const s of [-1, 1]) {
        g.fillStyle = fur;
        g.beginPath();
        g.moveTo(cx + s * 60, cy - 18);
        g.lineTo(cx + s * 56, cy - 86);
        g.lineTo(cx + s * 12, cy - 46);
        g.fill();
        g.fillStyle = '#f2b3a0';
        g.beginPath();
        g.moveTo(cx + s * 50, cy - 36);
        g.lineTo(cx + s * 50, cy - 70);
        g.lineTo(cx + s * 26, cy - 46);
        g.fill();
      }
      ball(cx, cy, 62, fur, 0.92);
      ball(cx, cy + 24, 42, '#f3efe6', 0.8);
      for (const s of [-1, 1]) {
        g.strokeStyle = '#2a2226';
        g.lineWidth = 7;
        g.beginPath();
        g.arc(cx + s * 25, cy - 12, 11, Math.PI + 0.2, -0.2); // yeux plissés de rire
        g.stroke();
      }
      ball(cx, cy + 8, 13, '#2a2226', 0.75);
      g.fillStyle = '#7a2430';
      g.beginPath();
      g.arc(cx, cy + 24, 27, 0, Math.PI);
      g.fill();
      ball(cx, cy + 42, 13, '#f08a8a', 0.7);
    }
  }
  // bornes de pierre
  NUMERALS.forEach((t, i) => {
    const x = MILE.x + i * MILE.w;
    g.fillStyle = '#fbf0d6';
    g.fillRect(x, MILE.y, MILE.w, MILE.h);
    g.fillStyle = '#c43c2c';
    g.fillRect(x, MILE.y, MILE.w, 9);
    g.fillRect(x, MILE.y + MILE.h - 9, MILE.w, 9);
    carve('VIA', x + MILE.w / 2, MILE.y + 32, 28, 60, '#6d4527');
    carve(t, x + MILE.w / 2, MILE.y + 76, 56, 68, '#b2321f');
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class AntiqueSigns {
  readonly map: THREE.Texture | null;
  readonly placed: string[] = [];
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];

  /** `map` : texture d'un autre lot, pour n'en peindre qu'une. */
  constructor(map?: THREE.Texture | null) {
    this.map = map === undefined ? paint() : map;
  }

  private rect(m: THREE.Matrix4, w: number, h: number, [x, y, cw, ch]: readonly [number, number, number, number]): void {
    const v = new THREE.Vector3();
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      this.uv.push((x + 1 + a * (cw - 2)) / SIZE, 1 - (y + ch - 1 - b * (ch - 2)) / SIZE);
    }
  }

  /** `m` : centre du panneau, +z vers le lecteur ; `w` : largeur (m). Rend la hauteur. */
  add(m: THREE.Matrix4, w: number, id: AntiqueSign): number {
    const c = CELLS[id];
    const h = (w * c[3]) / c[2];
    this.rect(m, w, h, c);
    this.placed.push(id);
    return h;
  }

  /** Face d'une borne, chiffre `i` (0 = I). */
  mile(m: THREE.Matrix4, w: number, i: number): void {
    this.rect(m, w, (w * MILE.h) / MILE.w, [MILE.x + (i % 12) * MILE.w, MILE.y, MILE.w, MILE.h]);
    this.placed.push(NUMERALS[i % 12]);
  }

  /** Vide le lot dans un maillage. */
  build(name: string): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos.splice(0), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv.splice(0), 2));
    const mat = new THREE.MeshBasicMaterial({ map: this.map });
    mat.name = 'latin';
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = name;
    return mesh;
  }
}

export interface BannerSpot {
  /** Milieu de la traverse. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  s: number;
  /** Motif : 0 laurier, 1 louve, 2 soleil. */
  motif: number;
}
/** Étoffe (m) à l'échelle 1. */
export const BANNER = { w: 1, h: 1.5 } as const;

/** Étendards suspendus à une traverse : l'étoffe ondule, à deux faces. */
export function buildBanners(name: string, list: readonly BannerSpot[], map: THREE.Texture | null, uT: { value: number }, uCalm: { value: number }): THREE.InstancedMesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const N = 4;
  for (const side of [1, -1])
    for (let i = 0; i < N; i++)
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const v = 1 - (i + 1 - b) / N;
        pos.push((a - 0.5) * BANNER.w * side, (v - 1) * BANNER.h, 0.01 * side);
        const [x, y, w, h] = CELLS.laurel;
        uv.push((x + 1 + a * (w - 2)) / SIZE, 1 - (y + 1 + (1 - v) * (h - 2)) / SIZE);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('iMotif', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b, i) => [b.motif, (i * 0.618) % 1])), 2));
  const mat = new THREE.MeshBasicMaterial({ map });
  mat.name = 'etendards';
  const step = ((CELLS.wolf[0] - CELLS.laurel[0]) / SIZE).toFixed(6);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uT, uCalm });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nuniform float uCalm;\nattribute vec2 iMotif;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n#ifdef USE_MAP\n  vMapUv.x += iMotif.x * ${step};\n#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat sag = - position.y;\ntransformed.z += sag * 0.13 + sag * ( 0.1 * sin( uT * 2.6 + iMotif.y * 6.28 - sag * 2.4 ) + 0.05 * sin( uT * 4.1 + position.x * 3.0 ) ) * uCalm;`);
  };
  mat.customProgramCacheKey = () => 'ek-etendards';
  const mesh = new THREE.InstancedMesh(g, mat, list.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  list.forEach((b, i) => mesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromAxisAngle(up, b.yaw), new THREE.Vector3(b.s, b.s, b.s))));
  mesh.name = name;
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere) mesh.boundingSphere.radius += 1;
  return mesh;
}
