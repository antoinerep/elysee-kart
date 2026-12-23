/**
 * Paris en grève — banderoles, pancartes et drapeaux : quads instanciés, un seul atlas de textes (canvas).
 * Chaque panneau n'a que deux couleurs : l'atlas est un masque à UN canal (2,8 Mo au lieu de 11,2, même finesse) et les
 * teintes du fond et de l'encre sont des attributs d'instance.
 *
 * Une instance = un panneau à deux faces lisibles (chacune sa région d'atlas) et, au besoin, son manche.
 * Miroir : `mirrorTrack` inverse les UV de la géométrie ; le shader échange en plus les deux faces quand la
 * matrice du circuit est réfléchie, pour qu'une banderole en deux moitiés se lise toujours dans l'ordre.
 * Aucun nom de personne, de parti ni de syndicat.
 */
import * as THREE from 'three';
import { MANIF_VIEW, type ManifClock } from './manifFigures';

/** Banderoles de tête : moitié gauche, moitié droite (vues par le pilote). */
export const BANNERS: ReadonlyArray<readonly [string, string]> = [
  ['GRÈVE', 'GÉNÉRALE'],
  ['ON LÂCHE RIEN,', 'SAUF LES FREINS'],
  ['MÉTRO, BOULOT,', 'KART-O !'],
  ['UN TOUR DE MOINS,', 'UNE SIESTE DE PLUS'],
  ['RENDEZ-NOUS', 'LA LIGNE DROITE'],
  ['TOUS ENSEMBLE,', 'AU RALENTI'],
  ['LE KLAXON', 'EST UN DROIT'],
];
export const ORCHESTRA_BANNER = 'ORCHESTRE DU NOUVEAU MONDE';

export const PLACARDS: readonly string[] = [
  'GRÈVE !',
  'JE PROTESTE MAIS JE KLAXONNE',
  'BAGUETTE SOLIDAIRE',
  'STOP AUX VIRAGES',
  'PNEUS ÉPUISÉS',
  'CARBURANT : CROISSANT',
  'J\u2019AI PISCINE',
  'EN GRÈVE',
  'PAUSE CAFÉ ILLIMITÉE',
  'RALENTIR, C\u2019EST LUTTER',
  'LE FROMAGE EST UN DROIT',
  'MOINS DE BOSSES, PLUS DE BISES',
  'TROP DE TOURS TUE LE TOUR',
  'C\u2019EST PAR OÙ, LA MANIF ?',
  'ET LA SIESTE ?',
  'RENDEZ LES RACCOURCIS',
  'MAMAN, JE PASSE À LA TÉLÉ',
  'BOUCHON SOLIDAIRE',
  'LA PENTE EST RUDE',
  'NON AUX ÉPINGLES',
];
/** Motifs de drapeaux, sans sigle : pois, soleil, rayures, cœur. */
const FLAGS = 4;

const AW = 2048;
const AH = 1024;
const BANNER_W = 512;
const BANNER_H = 128;
const CARD_W = 256;
const CARD_H = 170;
const CARD_Y = BANNER_H * 5;

/** Région d'atlas (u, v, largeur, hauteur), puis couleurs du fond et de l'encre. */
type Rect = [number, number, number, number, string, string];
const uvRect = (x: number, y: number, w: number, h: number, [bg, ink]: readonly [string, string]): Rect => [x / AW, 1 - (y + h) / AH, w / AW, h / AH, bg, ink];

const CLOTH: ReadonlyArray<readonly [string, string]> = [
  ['#d7263d', '#ffffff'],
  ['#f7f2e4', '#d7263d'],
  ['#ffd21f', '#1b1b1b'],
  ['#1f7a4a', '#ffffff'],
  ['#f28c1e', '#1b1b1b'],
  ['#ffffff', '#1d4fbf'],
  ['#7a3fa0', '#ffffff'],
];
const FLAG_CLOTH: ReadonlyArray<readonly [string, string]> = [
  ['#f28c1e', '#fff3c4'],
  ['#2f9e58', '#ffd21f'],
  ['#e85d8a', '#ffffff'],
  ['#ffd21f', '#d7263d'],
];

/** Moitié de banderole `half` (0 gauche, 1 droite) de la banderole `i`. */
export const bannerRect = (i: number, half: 0 | 1): Rect => {
  const k = i * 2 + half;
  return uvRect((k % 4) * BANNER_W, Math.floor(k / 4) * BANNER_H, BANNER_W, BANNER_H, CLOTH[i % CLOTH.length]);
};
export const orchestraRect = (): Rect => uvRect(0, BANNER_H * 4, BANNER_W * 2.5, BANNER_H, ['#1d2a5a', '#ffe29a']);
const cardRect = (k: number, colors: readonly [string, string]): Rect => uvRect((k % 8) * CARD_W, CARD_Y + Math.floor(k / 8) * CARD_H * 0.75, CARD_W, CARD_H * 0.75, colors);
export const placardRect = (i: number): Rect => cardRect(i % PLACARDS.length, CLOTH[((i % PLACARDS.length) * 3 + 1) % CLOTH.length]);
export const flagRect = (i: number): Rect => cardRect(PLACARDS.length + (i % FLAGS), FLAG_CLOTH[i % FLAGS]);

/** Fond et encre dans le masque. */
const BG = '#000000';
const INK = '#ffffff';

function createAtlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = AW;
  cv.height = AH;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  /** Écrit `text` sur 1 à 3 lignes, au plus gros corps qui tient. */
  const fit = (text: string, x: number, y: number, w: number, h: number, maxLines: number, family: string): void => {
    const words = text.split(' ');
    let best: { fs: number; lines: string[] } = { fs: 0, lines: [text] };
    const n = words.length;
    for (let mask = 0; mask < 1 << (n - 1); mask++) {
      const lines: string[] = [words[0]];
      for (let k = 1; k < n; k++) {
        if (mask & (1 << (k - 1))) lines.push(words[k]);
        else lines[lines.length - 1] += ` ${words[k]}`;
      }
      if (lines.length > maxLines) continue;
      g.font = `900 100px ${family}`;
      let wide = 1;
      for (const l of lines) wide = Math.max(wide, g.measureText(l).width);
      const fs = Math.min((w / wide) * 100, h / (lines.length * 0.98));
      if (fs > best.fs) best = { fs, lines };
    }
    g.font = `900 ${best.fs}px ${family}`;
    best.lines.forEach((l, i) => g.fillText(l, x + w / 2, y + h / 2 + (i - (best.lines.length - 1) / 2) * best.fs * 0.96));
  };
  const SANS = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
  const HAND = '"Marker Felt", "Comic Sans MS", "Chalkboard SE", "Arial Black", sans-serif';
  BANNERS.forEach((pair, i) => {
    for (const half of [0, 1] as const) {
      const k = i * 2 + half;
      const x = (k % 4) * BANNER_W;
      const y = Math.floor(k / 4) * BANNER_H;
      g.fillStyle = BG;
      g.fillRect(x, y, BANNER_W, BANNER_H);
      g.fillStyle = INK;
      g.fillRect(x, y + 6, BANNER_W, 5);
      g.fillRect(x, y + BANNER_H - 11, BANNER_W, 5);
      fit(pair[half], x + 16, y + 18, BANNER_W - 32, BANNER_H - 32, 1, SANS);
    }
  });
  {
    const y = BANNER_H * 4;
    const w = BANNER_W * 2.5;
    g.fillStyle = BG;
    g.fillRect(0, y, w, BANNER_H);
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.strokeRect(8, y + 8, w - 16, BANNER_H - 16);
    g.fillStyle = INK;
    fit(ORCHESTRA_BANNER, 40, y + 20, w - 80, BANNER_H - 38, 1, 'Georgia, "Times New Roman", serif');
  }
  const ch = CARD_H * 0.75;
  PLACARDS.forEach((text, i) => {
    const x = (i % 8) * CARD_W;
    const y = CARD_Y + Math.floor(i / 8) * ch;
    g.fillStyle = BG;
    g.fillRect(x, y, CARD_W, ch);
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.strokeRect(x + 5, y + 5, CARD_W - 10, ch - 10);
    g.fillStyle = INK;
    fit(text, x + 16, y + 13, CARD_W - 32, ch - 24, 3, HAND);
  });
  for (let f = 0; f < FLAGS; f++) {
    const k = PLACARDS.length + f;
    const x = (k % 8) * CARD_W;
    const y = CARD_Y + Math.floor(k / 8) * ch;
    g.save();
    g.beginPath();
    g.rect(x, y, CARD_W, ch);
    g.clip();
    g.fillStyle = BG;
    g.fillRect(x, y, CARD_W, ch);
    g.fillStyle = INK;
    if (f === 0) for (let a = 0; a < 12; a++) circle(g, x + 24 + (a % 4) * 68 + (Math.floor(a / 4) % 2) * 20, y + 22 + Math.floor(a / 4) * 42, 13);
    else if (f === 1) circle(g, x + CARD_W / 2, y + ch / 2, 42);
    else if (f === 2) for (let a = 0; a < 4; a++) g.fillRect(x, y + a * 34 + 8, CARD_W, 15);
    else {
      const cx = x + CARD_W / 2;
      const cy = y + ch / 2;
      circle(g, cx - 21, cy - 14, 23);
      circle(g, cx + 21, cy - 14, 23);
      g.beginPath();
      g.moveTo(cx - 42, cy - 5);
      g.lineTo(cx + 42, cy - 5);
      g.lineTo(cx, cy + 46);
      g.fill();
    }
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.format = THREE.RedFormat;
  tex.anisotropy = 8;
  return tex;
}

function circle(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** Panneau unitaire : faces avant et arrière ([-0,5 ; 0,5]²) et manche. `aFace` : 0 avant, 1 arrière, 2 manche. */
function panelGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const face: number[] = [];
  const quad = (x0: number, x1: number, y0: number, y1: number, z: number, f: number, back: boolean, segs = 1): void => {
    for (let s = 0; s < segs; s++) {
      const a = s / segs;
      const b = (s + 1) / segs;
      const xa = x0 + (x1 - x0) * a;
      const xb = x0 + (x1 - x0) * b;
      const V: Array<[number, number, number, number]> = [[xa, y0, a, 0], [xb, y0, b, 0], [xb, y1, b, 1], [xa, y1, a, 1]];
      for (const k of back ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
        const [x, y, u, v] = V[k];
        pos.push(x, y, z);
        uv.push(back ? 1 - u : u, v);
        face.push(f);
      }
    }
  };
  quad(-0.5, 0.5, -0.5, 0.5, 0, 0, false, 1);
  quad(-0.5, 0.5, -0.5, 0.5, -0.03, 1, true, 1);
  quad(-0.035, 0.035, 0, 1, -0.01, 2, false);
  quad(-0.035, 0.035, 0, 1, -0.02, 2, true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 1));
  return g;
}

export interface PanelSpec {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Largeur, hauteur du panneau, hauteur de son centre au-dessus de `y`. */
  w: number;
  h: number;
  cy: number;
  /** Bas du manche au-dessus de `y` (absent : pas de manche). */
  stick?: number;
  /** Régions d'atlas de l'avant et de l'arrière. */
  front: Rect;
  back?: Rect;
  phase: number;
  /** Amplitude du balancement (m) ; 0 = fixe. */
  sway: number;
  /** Décalage latéral du panneau par rapport au manche (drapeaux). */
  shift?: number;
}

/** Lit un atlas à un canal : `bg` là où le masque est noir, `ink` là où il est blanc. */
export const maskFragment = (bg: string, ink: string): string => `diffuseColor.rgb = mix( ${bg}, ${ink}, texture2D( map, vMapUv ).r );`;

export class PanelKit {
  private readonly geo = panelGeometry();
  private readonly mat: THREE.MeshBasicMaterial;
  /** Distance (m) au-delà de laquelle un panneau disparaît (jamais avant la personne qui le tient). */
  private readonly view = { value: MANIF_VIEW.high as number };
  constructor(clock: ManifClock) {
    const map = createAtlas();
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, ...(map ? { map } : {}) });
    mat.name = 'manifPanneaux';
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = clock.uT;
      sh.uniforms.uCalm = clock.uCalm;
      sh.uniforms.uView = this.view;
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uT;\nuniform float uCalm;\nattribute float aFace;\nattribute vec4 iSize;\nattribute vec4 iFront;\nattribute vec4 iBack;\nattribute vec3 iSway;\nattribute vec3 iBg;\nattribute vec3 iInk;\nuniform float uView;\nvarying float vStick;\nvarying vec3 vBg;\nvarying vec3 vInk;',
        )
        .replace(
          '#include <uv_vertex>',
          [
            '#include <uv_vertex>',
            '#ifdef USE_MAP',
            '  bool ekBack = ( aFace > 0.5 ) != ( determinant( mat3( modelMatrix ) ) < 0.0 );',
            '  vec4 ekR = ekBack ? iBack : iFront;',
            '  vMapUv = ekR.xy + clamp( uv, vec2( 0.004 ), vec2( 0.996 ) ) * ekR.zw;',
            '#endif',
            'vStick = aFace > 1.5 ? 1.0 : 0.0;',
            'vBg = iBg;',
            'vInk = iInk;',
          ].join('\n'),
        )
        .replace(
          '#include <begin_vertex>',
          [
            '#include <begin_vertex>',
            'float ekT = uT * 4.5 + iSway.x * 28.27;',
            'if ( aFace > 1.5 ) {',
            '  float top = iSize.z + iSize.y * 0.45;',
            '  transformed.y = iSize.w < 0.0 ? 0.0 : mix( iSize.w, top, transformed.y );',
            '  if ( iSize.w < 0.0 ) transformed.x = 0.0;',
            '} else {',
            '  transformed.x = transformed.x * iSize.x + iSway.z;',
            '  transformed.y = transformed.y * iSize.y + iSize.z;',
            '}',
            'float ekS = iSway.y * uCalm;',
            'transformed.x += sin( ekT * 0.6 ) * ekS * transformed.y * 0.5;',
            'transformed.y += abs( sin( ekT ) ) * ekS;',
            'if ( distance( ( modelMatrix * instanceMatrix[3] ).xz, cameraPosition.xz ) > uView ) transformed = vec3( 0.0 );',
          ].join('\n'),
        );
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vStick;\nvarying vec3 vBg;\nvarying vec3 vInk;')
        .replace('#include <map_fragment>', `#ifdef USE_MAP\n${maskFragment('vBg', 'vInk')}\n#else\ndiffuseColor.rgb = vBg;\n#endif\nif ( vStick > 0.5 ) diffuseColor.rgb = vec3( 0.25, 0.14, 0.07 );`);
    };
    mat.customProgramCacheKey = () => 'ek-manif-panneaux';
    this.mat = mat;
  }

  /** Tous les panneaux du circuit. `lowCount` : nombre dessiné en qualité basse, les premiers de la liste. */
  build(name: string, list: readonly PanelSpec[], lowCount = Infinity): THREE.InstancedMesh {
    const n = list.length;
    const g = new THREE.BufferGeometry();
    for (const k of Object.keys(this.geo.attributes)) g.setAttribute(k, this.geo.getAttribute(k));
    const size = new Float32Array(n * 4);
    const front = new Float32Array(n * 4);
    const back = new Float32Array(n * 4);
    const sway = new Float32Array(n * 3);
    const bg = new Float32Array(n * 3);
    const ink = new Float32Array(n * 3);
    const c = new THREE.Color();
    const mesh = new THREE.InstancedMesh(g, this.mat, n);
    mesh.name = name;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const up = new THREE.Vector3(0, 1, 0);
    list.forEach((p, i) => {
      m.compose(new THREE.Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yaw), one);
      mesh.setMatrixAt(i, m);
      size.set([p.w, p.h, p.cy, p.stick ?? -1], i * 4);
      front.set(p.front.slice(0, 4) as number[], i * 4);
      back.set((p.back ?? p.front).slice(0, 4) as number[], i * 4);
      c.set(p.front[4]).toArray(bg, i * 3);
      c.set(p.front[5]).toArray(ink, i * 3);
      sway.set([p.phase, p.sway, p.shift ?? 0], i * 3);
    });
    g.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 4));
    g.setAttribute('iFront', new THREE.InstancedBufferAttribute(front, 4));
    g.setAttribute('iBack', new THREE.InstancedBufferAttribute(back, 4));
    g.setAttribute('iSway', new THREE.InstancedBufferAttribute(sway, 3));
    g.setAttribute('iBg', new THREE.InstancedBufferAttribute(bg, 3));
    g.setAttribute('iInk', new THREE.InstancedBufferAttribute(ink, 3));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; // tout autour du circuit
    const few = Math.min(n, lowCount);
    mesh.onBeforeRender = (renderer) => {
      const high = renderer.shadowMap.enabled;
      mesh.count = high ? n : few;
      this.view.value = high ? MANIF_VIEW.high : MANIF_VIEW.low;
    };
    return mesh;
  }
}
