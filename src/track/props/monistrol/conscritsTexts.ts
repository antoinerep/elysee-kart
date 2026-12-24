/**
 * Fête des conscrits — panneaux d'âge et banderoles. Un masque à un canal (fond, encre) : les couleurs viennent des
 * sommets, tous les panneaux fixes tiennent en UN maillage. Textes inventés, aucune personne ni marque.
 */
import * as THREE from 'three';

/** Classes de la fête : âge et couleur (reprise dans les tenues). */
export const CLASSES = {
  20: 0xe8452c,
  30: 0xf08a12,
  40: 0xf5c518,
  50: 0x3a9d48,
  60: 0x0f9d9a,
  70: 0x2f6fd0,
  80: 0x7d4bc4,
  90: 0xd9478f,
} as const;
export type Age = keyof typeof CLASSES;
export const AGES = [20, 30, 40, 50, 60, 70, 80, 90] as const satisfies readonly Age[];

/** Banderole de chaque classe, sur le flanc du char. */
export const SLOGANS: Readonly<Record<Age, string>> = {
  20: '20 ANS : ON COMMENCE',
  30: '30 ANS : PAS ENCORE COUCHÉS',
  40: '40 ANS : LA FLEUR DE L’ÂGE',
  50: '50 ANS : À MI-CHEMIN, ON CHANTE',
  60: '60 ANS : LA RETRAITE ? DEMAIN !',
  70: '70 ANS : LES GENOUX EN FÊTE',
  80: '80 ANS : ENCORE UNE DERNIÈRE',
  90: '90 ANS : TOUJOURS PARTANTS',
};

export const BANNERS = {
  fete: 'FÊTE DES CONSCRITS',
  buvette: 'BUVETTE DES CLASSES',
  fanfare: 'LES CUIVRES ENRHUMÉS',
  saucisse: 'SAUCISSE-LENTILLES À VOLONTÉ',
  tracteur: 'TRACTEUR LENT, AMBIANCE RAPIDE',
  doublez: 'DOUBLEZ À GAUCHE, SALUEZ À DROITE',
  hangar: 'HANGAR À CHARS',
  bal: 'BAL CE SOIR, SIESTE DEMAIN',
  voisins: 'PARDON AUX VOISINS (ET MERCI)',
  tablee: 'GRANDE TABLÉE : SERREZ-VOUS !',
} as const;
export type Banner = keyof typeof BANNERS;
export type FeteSign = Age | `s${Age}` | Banner;

const CW = 1024;
const CH = 128;
/** Panneaux d'âge : quatre par rangée ; banderoles : deux. */
const AGE_W = 512;
const AGE_H = 256;
const LINES: ReadonlyArray<readonly [FeteSign, string]> = [
  ...AGES.map((a) => [`s${a}`, SLOGANS[a]] as const),
  ...(Object.keys(BANNERS) as Banner[]).map((b) => [b, BANNERS[b]] as const),
];
const W = 2048;
const H = 2048;
const TOP = 2 * AGE_H;

/** Rapport largeur / hauteur d'un panneau. */
export const AGE_RATIO = AGE_W / AGE_H;
export const LINE_RATIO = CW / CH;

/** Case d'un panneau dans la texture (pixels, y vers le bas). */
function cell(id: FeteSign): readonly [number, number, number, number] {
  if (typeof id === 'number') {
    const i = AGES.indexOf(id);
    return [(i % 4) * AGE_W, Math.floor(i / 4) * AGE_H, AGE_W, AGE_H];
  }
  const i = LINES.findIndex(([k]) => k === id);
  return [(i % 2) * CW, TOP + Math.floor(i / 2) * CH, CW, CH];
}

/** Hauteur utile de la texture. */
const USED = TOP + Math.ceil(LINES.length / 2) * CH;

function createMask(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const write = (id: FeteSign, text: string, pad: number): void => {
    const [x, y, w, h] = cell(id);
    g.lineWidth = pad / 3;
    g.strokeRect(x + pad / 2, y + pad / 2, w - pad, h - pad);
    const font = (px: number): string => `900 ${px}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
    g.font = font(100);
    const wide = g.measureText(text).width;
    // hauteur pleine, largeur condensée si besoin : les chiffres restent les plus gros possible
    const fs = Math.min((h - pad * 1.6) * 1.02, ((w - pad * 2.6) / wide) * 100 * 1.45);
    g.font = font(fs);
    g.save();
    g.translate(x + w / 2, y + h / 2 + fs * 0.04);
    g.scale(Math.min(1, (w - pad * 2.6) / g.measureText(text).width), 1);
    g.fillText(text, 0, 0);
    g.restore();
  };
  for (const a of AGES) write(a, `${a} ANS`, 20);
  for (const [id, text] of LINES) write(id, text, 14);
  const src = g.getImageData(0, 0, W, USED).data;
  const data = new Uint8Array(W * USED);
  for (let y = 0; y < USED; y++) for (let x = 0; x < W; x++) data[(USED - 1 - y) * W + x] = src[(y * W + x) * 4];
  const tex = new THREE.DataTexture(data, W, USED, THREE.RedFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.userData.text = true; // à remettre à l'endroit sur un circuit en miroir
  tex.needsUpdate = true;
  return tex;
}

/** Fond, encre d'un panneau. */
function inks(id: FeteSign): readonly [number, number] {
  if (typeof id === 'number') return [CLASSES[id], id === 40 ? 0x1d1d22 : 0xffffff];
  if (id.startsWith('s')) {
    const a = Number(id.slice(1)) as Age;
    if (a in CLASSES) return [0xfff8e6, a === 40 ? 0x8a5a00 : CLASSES[a]];
  }
  const i = Object.keys(BANNERS).indexOf(id);
  return ([[0xc8202c, 0xffffff], [0xfff8e6, 0x1f5a3c], [0x1f2c52, 0xffe08a], [0xf5c518, 0x1d1d22]] as const)[i % 4];
}

/** Matériau et texture communs aux panneaux fixes et à ceux des chars roulants. */
export class FeteSignKit {
  private readonly mat: THREE.MeshBasicMaterial;

  constructor() {
    const map = createMask();
    const mat = new THREE.MeshBasicMaterial({ map, vertexColors: true });
    if (map) {
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aInk;\nvarying vec3 vInk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvInk = aInk;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vInk;')
          .replace('#include <map_fragment>', '')
          .replace('#include <color_fragment>', 'diffuseColor.rgb = mix( vColor.rgb, vInk, texture2D( map, vMapUv ).r );');
      };
      mat.customProgramCacheKey = () => 'ek-conscrits-textes';
    }
    this.mat = mat;
  }

  batch(): FeteSigns {
    return new FeteSigns(this.mat);
  }
}

export class FeteSigns {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  private readonly paper: number[] = [];
  private readonly ink: number[] = [];
  /** Panneaux posés, par identifiant (tests). */
  readonly placed: FeteSign[] = [];

  constructor(private readonly mat: THREE.Material) {}

  /** `m` : repère du panneau (centre, +z = face lisible) ; `w` : largeur (m). */
  add(m: THREE.Matrix4, w: number, id: FeteSign): void {
    const [x, y, cw, ch] = cell(id);
    const h = (w * ch) / cw;
    const [paper, ink] = inks(id).map((c) => new THREE.Color(c));
    const v = new THREE.Vector3();
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      this.uv.push((x + 2 + a * (cw - 4)) / W, 1 - (y + ch - 2 - b * (ch - 4)) / USED);
      this.paper.push(paper.r, paper.g, paper.b);
      this.ink.push(ink.r, ink.g, ink.b);
    }
    this.placed.push(id);
  }

  build(name: string): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.paper, 3));
    g.setAttribute('aInk', new THREE.Float32BufferAttribute(this.ink, 3));
    const mesh = new THREE.Mesh(g, this.mat);
    mesh.name = name;
    mesh.userData.bankAware = true;
    return mesh;
  }
}
