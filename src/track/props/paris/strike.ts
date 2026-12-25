/**
 * Paris un jour de grève (variante `'strike'`) — décor de la descente barrée et du détour.
 *
 * Ton bon enfant : barrières de type Vauban, banderoles génériques (« GRÈVE », « EN LUTTE »), pancartes
 * humoristiques, poubelles débordantes stylisées. Aucun logo syndical réel. La manifestation elle-même (cortèges,
 * CRS, orchestre, fumigènes) est dans `manif.ts` ; ses volumes fixes rejoignent le maillage structure d'ici.
 * Draw calls : 1 maillage structure (rue barrée, barrières, poubelles, camions, estrade) + 1 maillage texte (atlas canvas).
 */
import * as THREE from 'three';
import { GeometryBatch, mulberry32, type BuiltTrack } from '../../TrackBuilder';
import { dropUndersides } from '../common/groundDetail';
import type { LayoutResult } from './layout';
import { buildManif, type ManifInfo } from './manif';
import { PARIS, ParisKit, parisMaterial } from './kit';
import { maskFragment } from './manifTexts';
import type { Steps } from '../../../core/steps';

/** Textes de l'atlas (2 colonnes × 4 lignes de 512×128 px ; quads au format 4:1). */
export const STRIKE_TEXTS = [
  'GRÈVE',
  'EN LUTTE',
  'DÉVIATION \u2192',
  'MOINS DE VIRAGES, PLUS DE PAUSES',
  'LA RETRAITE À 3 TOURS',
  'NON AUX TOURS SUPPLÉMENTAIRES',
  'ON LÂCHE RIEN (SAUF L\u2019ACCÉLÉRATEUR)',
  'PNEUS ÉPUISÉS',
] as const;

const TEXT_STYLE: ReadonlyArray<{ bg: string; fg: string }> = [
  { bg: '#d7263d', fg: '#ffffff' },
  { bg: '#f4f1e8', fg: '#d7263d' },
  { bg: '#ffd21f', fg: '#1b1b1b' },
  { bg: '#ffffff', fg: '#1d2a4a' },
  { bg: '#fff3c4', fg: '#7a2a00' },
  { bg: '#ffffff', fg: '#c8323c' },
  { bg: '#e8f1ff', fg: '#1d4fbf' },
  { bg: '#ffe3e3', fg: '#1b1b1b' },
];

function createAtlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 1024;
  cv.height = 512;
  const g = cv.getContext('2d');
  if (!g) return null;
  STRIKE_TEXTS.forEach((text, i) => {
    const x = (i % 2) * 512;
    const y = Math.floor(i / 2) * 128;
    g.fillStyle = '#000000';
    g.fillRect(x, y, 512, 128);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 6;
    g.strokeRect(x + 6, y + 6, 500, 116);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let fs = i < 2 ? 92 : 56;
    while (fs > 16) {
      g.font = `bold ${fs}px sans-serif`;
      if (g.measureText(text).width <= 470) break;
      fs -= 2;
    }
    g.fillText(text, x + 256, y + 66);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.format = THREE.RedFormat; // masque à un canal : les deux couleurs de chaque panneau sont portées par les sommets
  tex.anisotropy = 4;
  return tex;
}

/** Accumulateur de quads texte (UV dans l'atlas). */
class TextQuads {
  readonly pos: number[] = [];
  readonly uv: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly ink: number[] = [];
  /** Quad centré en `c`, face vers `n` (horizontale), largeur w (h = w/4 par défaut), texte d'index `i`. */
  add(c: THREE.Vector3, n: THREE.Vector3, w: number, i: number, h = w / 4): void {
    const r = new THREE.Vector3(-n.x, 0, -n.z).cross(new THREE.Vector3(0, 1, 0)).normalize();
    const u0 = (i % 2) * 0.5;
    const u1 = u0 + 0.5;
    const v1 = 1 - Math.floor(i / 2) * 0.25;
    const v0 = v1 - 0.25;
    const P = (sx: number, sy: number): number[] => [c.x + r.x * sx * w * 0.5, c.y + sy * h * 0.5, c.z + r.z * sx * w * 0.5];
    const corners = [
      [P(-1, -1), [u0, v0]],
      [P(1, -1), [u1, v0]],
      [P(1, 1), [u1, v1]],
      [P(-1, 1), [u0, v1]],
    ] as const;
    // (-1,-1) → (1,-1) → (1,1) : r × up = −n·… ⇒ on vérifie l'orientation et on inverse si besoin
    const e1 = new THREE.Vector3(...(corners[1][0] as [number, number, number])).sub(new THREE.Vector3(...(corners[0][0] as [number, number, number])));
    const e2 = new THREE.Vector3(...(corners[2][0] as [number, number, number])).sub(new THREE.Vector3(...(corners[0][0] as [number, number, number])));
    const ccw = e1.cross(e2).dot(n) > 0;
    const order = ccw ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    const col = new THREE.Color(TEXT_STYLE[i].bg);
    const ink = new THREE.Color(TEXT_STYLE[i].fg);
    for (const k of order) {
      this.pos.push(...corners[k][0]);
      this.uv.push(...corners[k][1]);
      this.nor.push(n.x, 0, n.z);
      this.col.push(col.r, col.g, col.b);
      this.ink.push(ink.r, ink.g, ink.b);
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aInk', new THREE.Float32BufferAttribute(this.ink, 3));
    return g;
  }
}

export interface ParisStrikeInfo {
  /** Extrémités (x) de la rue barrée, à z = `z`. */
  x0: number;
  x1: number;
  z: number;
  barriers: number;
  bins: number;
  placards: number;
  /** La manifestation (cortèges, CRS, orchestre…). */
  manif: ManifInfo;
}

/**
 * Construit le décor de grève. `normal` = tracé d'origine (rue barrée), `strike` = tracé avec détour.
 * La rue barrée (cap est, z constant) va du début du détour (`greveIn`) à sa sortie (`greveEnd`).
 */
export function* buildParisStrike(track: BuiltTrack, normal: LayoutResult, strike: LayoutResult): Steps<ParisStrikeInfo> {
  const spline = track.spline;
  const W = track.wallHalfWidth;
  const R = track.roadHalfWidth;
  const groundY = spline.groundY;
  const kit = new ParisKit();
  const batch = new GeometryBatch();
  const texts = new TextQuads();
  const rand = mulberry32(1995);
  const mIn = strike.markers.greveIn;
  const mOut = strike.markers.greveEnd;
  const z = mIn.z;
  // Hauteur de la rue d'origine : interpolation entre le début de la descente et le faubourg (tracé normal).
  const dA = normal.markers.descent;
  const dB = normal.markers.faubourg;
  const yAt = (x: number): number => dA.y + ((dB.y - dA.y) * (x - dA.x)) / (dB.x - dA.x);
  const M = new THREE.Matrix4();
  const at = (x: number, y: number, zz: number, rotY = 0): THREE.Matrix4 =>
    M.compose(new THREE.Vector3(x, y, zz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(1, 1, 1));
  const I = new THREE.Matrix4();
  const clearOf = (x: number, zz: number, margin: number): boolean => Math.abs(spline.lateralOf(x, zz)) > W + margin;

  // --- Rue barrée : dalles (chaussée + trottoirs) là où elle ne recoupe pas le détour
  const cell = 2.5;
  let xFirst = Infinity;
  let xLast = -Infinity;
  const paved = (cx: number, cz: number): boolean => cx > mIn.x && cx < mOut.x && Math.abs(cz - z) < R + 3 + cell / 2 && clearOf(cx, cz, 2.2);
  const V = (x: number, y: number, zz: number): THREE.Vector3 => new THREE.Vector3(x, y, zz);
  const h = cell / 2;
  const foot = groundY - 0.5;
  for (let x = mIn.x; x < mOut.x; x += cell) {
    for (let dz = -(R + 3); dz < R + 3; dz += cell) {
      const cx = x + h;
      const cz = z + dz + h;
      if (!paved(cx, cz)) continue;
      const road = Math.abs(dz + cell / 2) < R;
      const dash = road && Math.abs(dz + cell / 2) < cell && Math.floor(cx / 3) % 2 === 0;
      const color = new THREE.Color(dash ? 0xf1ede4 : road ? 0x56595f : PARIS.pave);
      const ya = yAt(cx - h) - 0.05;
      const yb = yAt(cx + h) - 0.05;
      batch.quad(V(cx - h, ya, cz - h), V(cx + h, yb, cz - h), V(cx + h, yb, cz + h), V(cx - h, ya, cz + h), color, V(0, 1, 0));
      // flancs : seulement au bord de la dalle
      for (const sz of [-1, 1])
        if (!paved(cx, cz + sz * cell)) batch.quad(V(cx - h, foot, cz + sz * h), V(cx + h, foot, cz + sz * h), V(cx + h, yb, cz + sz * h), V(cx - h, ya, cz + sz * h), color, V(0, 0, sz));
      for (const sx of [-1, 1])
        if (!paved(cx + sx * cell, cz)) {
          const y = sx < 0 ? ya : yb;
          batch.quad(V(cx + sx * h, foot, cz - h), V(cx + sx * h, foot, cz + h), V(cx + sx * h, y, cz + h), V(cx + sx * h, y, cz - h), color, V(sx, 0, 0));
        }
      if (road) {
        xFirst = Math.min(xFirst, cx);
        xLast = Math.max(xLast, cx);
      }
    }
  }
  if (!Number.isFinite(xFirst)) {
    xFirst = mIn.x + 30;
    xLast = mOut.x - 30;
  }

  // --- Barrières Vauban en travers de la rue, aux deux extrémités visibles
  let barriers = 0;
  const vauban = (x: number, zc: number, rotY: number): void => {
    const y = yAt(x);
    const m = at(x, y, zc, rotY).clone();
    const gray = 0x9aa3ab;
    for (const sx of [-1.1, 1.1]) kit.put(batch, m, kit.box, sx, 0.55, 0, 0.08, 1.1, 0.08, gray);
    for (const yy of [0.15, 1.05]) kit.put(batch, m, kit.box, 0, yy, 0, 2.2, 0.07, 0.07, gray);
    for (let k = -4; k <= 4; k++) kit.put(batch, m, kit.box, k * 0.24, 0.6, 0, 0.035, 0.9, 0.035, gray);
    for (const sx of [-0.9, 0.9]) kit.put(batch, m, kit.box, sx, 0.03, 0, 0.12, 0.06, 0.9, 0x6f777e);
    barriers++;
  };
  const ends: Array<{ x: number; face: number }> = [
    { x: xFirst + 1.5, face: -1 },
    { x: xLast - 1.5, face: 1 },
  ];
  for (const e of ends) {
    for (let zc = z - R - 1; zc <= z + R + 1.01; zc += 2.3) vauban(e.x, zc, Math.PI / 2);
    // Banderole tendue entre deux poteaux, face au détour
    const y = yAt(e.x);
    for (const sz of [-1, 1]) kit.put(batch, I, kit.cyl, e.x + e.face * 0.6, y + 3, z + sz * (R + 0.5), 0.12, 6, 0.12, PARIS.iron);
    kit.put(batch, I, kit.box, e.x + e.face * 0.6, y + 4.6, z, 0.06, 2.6, 2 * R + 1, 0xf4f1e8);
    texts.add(new THREE.Vector3(e.x + e.face * 0.65, y + 4.6, z), new THREE.Vector3(e.face, 0, 0), 10.4, e.face < 0 ? 0 : 1);
    // Pancartes posées sur les barrières
    for (const [k, dz] of [
      [3, -5],
      [4, 4.5],
    ] as const) {
      kit.put(batch, I, kit.box, e.x + e.face * 0.2, y + 1.55, z + dz, 0.05, 1, 0.05, 0x8a6a45);
      texts.add(new THREE.Vector3(e.x + e.face * 0.25, y + 2.15, z + dz), new THREE.Vector3(e.face, 0, 0), 2.4, e.face < 0 ? k : k + 2);
    }
  }

  // --- Poubelles débordantes (rue barrée + trottoirs du détour)
  let bins = 0;
  const bag = new THREE.SphereGeometry(1, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2);
  const bin = (x: number, y: number, zz: number): void => {
    const m = at(x, y, zz, rand() * Math.PI).clone();
    kit.put(batch, m, kit.cyl, 0, 0.55, 0, 0.42, 1.1, 0.42, 0x2f6b3a);
    kit.put(batch, m, kit.cyl, 0, 1.12, 0, 0.46, 0.06, 0.46, 0x245530);
    const bags = 3 + Math.floor(rand() * 3);
    for (let k = 0; k < bags; k++) {
      const a = rand() * Math.PI * 2;
      const d = 0.4 + rand() * 0.6;
      const s = 0.35 + rand() * 0.2;
      kit.put(batch, m, bag, Math.cos(a) * d, k < 2 ? 1.1 : 0, Math.sin(a) * d, s, s * 1.3, s, k % 2 ? 0x1f1f24 : 0x2d3b2a);
    }
    kit.put(batch, m, kit.box, 0.9, 0.25, -0.5, 0.6, 0.5, 0.5, 0xb08850, 0.4);
    kit.put(batch, m, kit.box, -0.8, 0.15, 0.7, 0.5, 0.3, 0.4, 0xc29a62, -0.3);
    bins++;
  };
  for (let x = xFirst + 6; x < xLast - 4; x += 9) bin(x, yAt(x), z + (bins % 2 ? 1 : -1) * (R + 1.5));
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const sOf = (x: number, zz: number): number => track.project(p.set(x, 0, zz)).t * track.length;
  const sIn = sOf(mIn.x, mIn.z);
  const sOut = sOf(mOut.x, mOut.z);
  const span = ((sOut - sIn) % track.length + track.length) % track.length;
  for (let k = 0; k < 6; k++) {
    const s = sIn + (span * (k + 0.5)) / 6;
    spline.frameAt(s, p, t, r);
    const side = k % 2 ? 1 : -1;
    const x = p.x + r.x * side * (W + 2);
    const zz = p.z + r.z * side * (W + 2);
    if (clearOf(x, zz, 1)) bin(x, spline.terrainHeight(x, zz), zz);
  }

  // --- Pancartes humoristiques le long du détour, face au pilote ; « DÉVIATION » avant l'entrée
  let placards = 0;
  const placard = (s: number, side: number, idx: number, w = 3.6): void => {
    spline.frameAt(s, p, t, r);
    const x = p.x + r.x * side * (W + 1.2);
    const zz = p.z + r.z * side * (W + 1.2);
    const y = p.y;
    kit.put(batch, I, kit.box, x, y + 1.2, zz, 0.1, 2.4, 0.1, 0x8a6a45);
    const n = new THREE.Vector3(-t.x, 0, -t.z);
    kit.put(batch, I, kit.box, x - n.x * 0.06, y + 2.4 + w / 8, zz - n.z * 0.06, Math.abs(n.z) * w + 0.06, w / 4 + 0.1, Math.abs(n.x) * w + 0.06, 0x5a4630);
    texts.add(new THREE.Vector3(x, y + 2.4 + w / 8, zz), n, w, idx);
    placards++;
  };
  placard(sIn - 40, 1, 2, 4.4);
  placard(sIn - 20, -1, 2, 4.4);
  const funny = [3, 4, 5, 6, 7];
  for (let k = 0; k < funny.length; k++) placard(sIn + (span * (k + 0.7)) / (funny.length + 0.5), k % 2 ? 1 : -1, funny[k]);
  yield;

  // --- La manifestation
  const manif = buildManif(
    track,
    kit,
    batch,
    (name, off = 0) => {
      const m = strike.markers[name];
      if (!m) throw new Error(`Paris en grève : repère inconnu ${name}`);
      return sOf(m.x, m.z) + off;
    },
    { x: xFirst + 1.5, y: yAt(xFirst), z },
  );
  yield;

  // --- Maillages
  const solid = batch.build();
  const inStreet = (x: number, zz: number): boolean => x > mIn.x && x < mOut.x && Math.abs(zz - z) < R + 4;
  dropUndersides(solid, (x, zz) => (inStreet(x, zz) ? yAt(x) : spline.terrainHeight(x, zz)));
  bag.dispose();
  const mesh = new THREE.Mesh(solid, track.materials.structure);
  yield;
  mesh.name = 'paris:strike';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const atlas = createAtlas();
  yield;
  const textMat = atlas
    ? new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    : parisMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  if (atlas) {
    textMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aInk;\nvarying vec3 vInk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvInk = aInk;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vInk;')
        .replace('#include <map_fragment>', '')
        .replace('#include <color_fragment>', maskFragment('vColor.rgb', 'vInk'));
    };
    textMat.customProgramCacheKey = () => 'ek-greve-textes';
  }
  const textMesh = new THREE.Mesh(texts.build(), textMat);
  textMesh.name = 'paris:strikeTexts';
  track.decor.add(mesh, textMesh);
  kit.dispose();
  return { x0: xFirst, x1: xLast, z, barriers, bins, placards, manif };
}
