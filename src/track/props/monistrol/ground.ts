/**
 * Monistrol — chaussée : pavés dans le centre ancien, bitume ailleurs (retour PO v3 : « il faut du
 * bitume en dehors du centre-ville »).
 *
 *  - Un seul maillage de chaussée (1 draw call), matériau toon à deux textures procédurales mêlées
 *    par sommet : pavés de granit gris-beige (rangs décalés, joints sombres) et bitume gris anthracite
 *    à grain fin. Attribut `aSurf` = (distance signée à la frontière pavé/bitume en m, peinture) :
 *    fondu « dissous » de SURF_FADE m centré sur la bordure, irrégulier (bruit), et marquages blancs
 *    (ligne médiane discontinue, lignes de rive) peints dans le même maillage (aucun z-fighting).
 *    UV en mètres (pavés : 1 motif = 2 m ; bitume : 4 m), teinte de zone par sommet.
 *  - Centre ancien (MONISTROL_COBBLE_RANGE) : pavés entre les bordures de pierre (vibreurs granit de
 *    TrackBuilder). Bitume : la chaussée recouvre les bordures (bords nets), lignes de rive blanches,
 *    ligne médiane discontinue sauf passages étroits (ponts en dos-d'âne, grand saut de la Marmite),
 *    accotements de gravier puis herbe (bas-côté de TrackBuilder).
 *  - Aux deux frontières : bordure transversale de granit (pavés de rive alternés).
 *  - Trottoirs de dalles dans le bourg (entre le caniveau et les façades), accotements de gravier et
 *    bordures : un lot fusionné (1 draw call).
 * Les tremplins, pads et le damier de départ restent visibles (trous).
 * Repère : `pt()` construit les sommets par (px − tz·lat, pz + tx·lat) et les quads sont orientés vers
 * +Y (test du produit vectoriel / `GeometryBatch.quad(…, up)`) : pas de base gauche ni de faces inversées.
 */
import * as THREE from 'three';
import { createToonMaterial, GeometryBatch } from '../../TrackBuilder';
import {
  CURB_WIDTH,
  MARMITE_RAMP_INDEX,
  MONISTROL_COBBLE_RANGE,
  MONISTROL_RAMPS,
  MONISTROL_ZONES,
  ROAD_HALF_WIDTH,
  SURF_FADE,
  WALL_HALF_WIDTH,
  inRange,
  isCobbleT,
} from './layout';
import { addLandingMarks } from './flight';
import { STREAM_SHORTCUT } from './stream';
import type { DecorCtx } from './shared';

/** Côté du motif de pavés (m). */
const TILE = 2;
/** Pour les variantes qui retouchent la chaussée (neige) : pas de la texture (m) et bruit doux du bitume (canal alpha). */
export const ROAD_TILE = TILE;
export const ROAD_NOISE_UNIFORM = 'uAsphalt';
/** Le bitume se répète tous les TILE / ASPHALT_UV m (4 m). */
const ASPHALT_UV = 0.5;
/** Cotes (m, au-dessus de la ligne d'origine) : chaussée centrale, chaussée sur les bordures, ajouts. */
const Y_ROAD = 0.035;
const Y_ROAD_CURB = 0.065;
const Y_GRAVEL = 0.04;
const Y_BORDER = 0.085;
/** Marquages (m) : demi-largeur de la ligne médiane, ligne de rive [début, fin] depuis le bord R. */
const CENTER_HALF = 0.1;
const EDGE_IN = 0.62;
const EDGE_OUT = 0.42;
/** Ligne médiane : tirets de DASH m tous les 2·DASH m. */
const DASH = 4;
/** Accotement de gravier (m) au-delà de la chaussée, hors trottoirs. */
const GRAVEL_W = 1.1;
/** Demi-largeur (m) de la bordure de granit transversale. */
const BORDER_HALF = 0.4;
/** Les marquages commencent à cette distance (m) de la bordure, côté bitume. */
const MARK_START = SURF_FADE / 2 + 1.5;

/** Texture de pavés (128 px = 2 m) : 6 rangs de 4 pavés décalés d'un demi-pavé. */
/**
 * Texture de bitume (128 px = 4 m) : gris anthracite à grain fin, granulats clairs épars, quelques
 * taches sombres. Canal alpha : bruit doux périodique (valeur 8×8 interpolée) — sert au fondu
 * irrégulier pavé ↔ bitume et à la variation basse fréquence (lecture à une autre échelle).
 */
export function createAsphaltTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const hash = (a: number, b: number): number => {
    const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const G = 8;
  const cell = size / G;
  const smooth = (x: number, y: number): number => {
    const gx = x / cell;
    const gy = y / cell;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    let fx = gx - x0;
    let fy = gy - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const v = (i: number, j: number): number => hash(((i % G) + G) % G, ((j % G) + G) % G);
    const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * fx;
    const b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * fx;
    return a + (b - a) * fy;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const n = smooth(x, y);
      let base = 66 + (hash(x, y) - 0.5) * 16 + (n - 0.5) * 10;
      const g = hash(x * 3 + 1, y * 7 + 2);
      if (g > 0.985) base += 38; // granulats clairs
      else if (g < 0.02) base -= 16; // creux
      data[o] = Math.max(0, Math.min(255, base));
      data[o + 1] = Math.max(0, Math.min(255, base + 2));
      data[o + 2] = Math.max(0, Math.min(255, base + 6));
      data[o + 3] = Math.round(n * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Matériau de chaussée : MeshToonMaterial (map = pavés) + bitume mêlé dans le fragment selon l'attribut
 * `aSurf` (x = distance signée à la frontière, > 0 côté bitume ; y = peinture blanche).
 */
export function createRoadSurfaceMaterial(sett: THREE.Texture, asphalt: THREE.Texture): THREE.MeshToonMaterial {
  const mat = createToonMaterial({
    map: sett,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uAsphalt = { value: asphalt };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aSurf;\nvarying vec2 vSurf;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSurf = aSurf;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uAsphalt;\nvarying vec2 vSurf;')
      .replace(
        '#include <map_fragment>',
        [
          '#ifdef USE_MAP',
          'vec4 cobbleC = texture2D( map, vMapUv );',
          'vec4 asphC = texture2D( uAsphalt, vMapUv * ' + ASPHALT_UV.toFixed(3) + ' );',
          'float lowN = texture2D( uAsphalt, vMapUv * 0.071 ).a;',
          'asphC.rgb *= 0.9 + 0.2 * lowN;',
          'float kAsph = smoothstep( ' + (-SURF_FADE / 2).toFixed(3) + ', ' + (SURF_FADE / 2).toFixed(3) + ', vSurf.x + ( asphC.a - 0.5 ) * 1.1 );',
          'vec4 roadC = mix( cobbleC, vec4( asphC.rgb, 1.0 ), kAsph );',
          'roadC.rgb = mix( roadC.rgb, vec3( 0.86, 0.86, 0.83 ), vSurf.y * kAsph );',
          'diffuseColor *= roadC;',
          '#endif',
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => 'monistrol-road-surface';
  return mat;
}

export function createSettTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const rows = 6;
  const perRow = 4;
  const rowH = size / rows;
  const w = size / perRow;
  const hash = (a: number, b: number): number => {
    const h = Math.sin(a * 91.7 + b * 47.3) * 43758.5453;
    return h - Math.floor(h);
  };
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / rowH);
    const fy = y - row * rowH;
    const off = row % 2 === 0 ? 0 : w / 2;
    for (let x = 0; x < size; x++) {
      const xx = (x + off) % size;
      const col = Math.floor(xx / w);
      const fx = xx - col * w;
      const o = (y * size + x) * 4;
      const joint = fx < 2 || fy < 2;
      const edge = fx < 4 || fy < 4 || fx > w - 3 || fy > rowH - 3;
      const r = hash(col + row * 13, row);
      // granit gris-beige : base 150..185, légère dominante chaude ou froide par pavé
      let base = 150 + r * 35;
      if (edge) base -= 14; // bords arrondis plus sombres
      base += (hash(x, y) - 0.5) * 10; // grain
      const warm = (hash(row, col + 7) - 0.5) * 18;
      if (joint) {
        data[o] = 70;
        data[o + 1] = 66;
        data[o + 2] = 60;
      } else {
        data[o] = Math.max(0, Math.min(255, base + warm));
        data[o + 1] = Math.max(0, Math.min(255, base + warm * 0.4));
        data[o + 2] = Math.max(0, Math.min(255, base - warm * 0.3 - 6));
      }
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function addGroundOverlay(ctx: DecorCtx): void {
  const { spline, track, L, lay } = ctx;
  const W = WALL_HALF_WIDTH;
  const R = ROAD_HALF_WIDTH;
  const inner = R - CURB_WIDTH;
  const walks = new GeometryBatch();
  const up = new THREE.Vector3(0, 1, 0);

  // Frontières pavé / bitume (m) : début (amont du château) et fin (bas du dos-d'âne des ruelles).
  const sCobble0 = (MONISTROL_COBBLE_RANGE[0] % 1) * L;
  const sCobble1 = (MONISTROL_COBBLE_RANGE[1] % 1) * L;
  /** Distance signée (m) à la frontière la plus proche : < 0 dans les pavés, > 0 dans le bitume (bornée). */
  const surfD = (s: number): number => {
    const t = (((s / L) % 1) + 1) % 1;
    const d = Math.min(Math.abs(spline.wrapDelta(s - sCobble0)), Math.abs(spline.wrapDelta(s - sCobble1)));
    return Math.min(8, isCobbleT(t) ? -d : d);
  };

  // Passages étroits (pas de ligne médiane) : ponts en dos-d'âne, grand saut de la Marmite jusqu'à la réception.
  const big = MONISTROL_RAMPS[MARMITE_RAMP_INDEX];
  const noCenter: Array<[number, number]> = lay.bridgeS.map((b) => [b - 12, b + 12] as [number, number]);
  noCenter.push([big.t * L - 14, lay.marmiteS + 24]);
  // Embouchures du raccourci (côté du lit) : ni ligne de rive ni gravier.
  const mouthSide = Math.sign(STREAM_SHORTCUT.mouthLat);
  const mouths: Array<[number, number]> = [
    [STREAM_SHORTCUT.sIn - 10, STREAM_SHORTCUT.sIn + 14],
    [STREAM_SHORTCUT.sOut - 14, STREAM_SHORTCUT.sOut + 10],
  ];
  const within = (s: number, rs: Array<[number, number]>): boolean => rs.some(([a, b]) => spline.wrapDelta(s - a) >= 0 && spline.wrapDelta(s - a) <= b - a);

  // Segments de 2 m (la texture porte le détail) ; même échantillonnage que TrackBuilder.
  const stride = Math.max(1, Math.round(2 / spline.ds));
  const nSeg = Math.floor(spline.n / stride);
  const segSample = (j: number): number => ((j % nSeg) * stride) % spline.n;
  const pt = (j: number, lat: number, dy: number, out: THREE.Vector3): THREE.Vector3 => {
    const i = segSample(j);
    return out.set(spline.px[i] - spline.tz[i] * lat, spline.py[i] + dy, spline.pz[i] + spline.tx[i] * lat);
  };
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();

  // Trous (tremplins, pads) : intervalles [s0, s1] × [la, lb]
  const holes: { s0: number; s1: number; la: number; lb: number }[] = [];
  for (const r of track.resolvedRamps) {
    holes.push({ s0: r.s0 - 0.6, s1: r.s0 + r.length + 0.6, la: r.lateral - r.halfWidth - 0.3, lb: r.lateral + r.halfWidth + 0.3 });
  }
  for (const p of track.boostPads) {
    holes.push({ s0: p.s0 - 0.6, s1: p.s0 + p.length + 0.6, la: p.lateral - p.halfWidth - 0.2, lb: p.lateral + p.halfWidth + 0.2 });
  }
  const segHoles: { la: number; lb: number }[] = [];

  // Chaussée texturée
  const pos: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const surf: number[] = [];
  const tPlace = new THREE.Color(1.08, 1.03, 0.95);
  const tTown = new THREE.Color(1, 1, 1);
  const tGorge = new THREE.Color(0.86, 0.92, 0.88);
  const tWoods = new THREE.Color(0.92, 0.95, 0.9);
  const white = new THREE.Color(1, 1, 1);
  const tintAt = (t: number, out: THREE.Color): THREE.Color => {
    if (inRange(t, MONISTROL_ZONES.place)) return out.copy(tPlace);
    if (inRange(t, MONISTROL_ZONES.gorge)) return out.copy(tGorge);
    if (inRange(t, MONISTROL_ZONES.woods)) return out.copy(tWoods);
    return out.copy(tTown);
  };
  const cA = new THREE.Color();
  const cB = new THREE.Color();
  const push = (p: THREE.Vector3, u: number, v: number, c: THREE.Color, d: number, paint: number): void => {
    pos.push(p.x, p.y, p.z);
    uv.push(u, v);
    col.push(c.r, c.g, c.b);
    surf.push(d, paint);
  };
  /** Bande [a, b] du segment j (même cote, cf. découpe en ±inner), orientée vers +Y. */
  /** Segment à une seule cote, au-dessus des bordures (partout sauf aux embouchures du raccourci) : pas de marche. */
  let flatCurb = false;
  const emitRoad = (j: number, a: number, b: number, sA: number, sB: number, dA: number, dB: number, paint: number): void => {
    if (b - a < 0.02) return;
    const dy = flatCurb || Math.min(Math.abs(a), Math.abs(b)) >= inner - 1e-6 ? Y_ROAD_CURB : Y_ROAD;
    pt(j, a, dy, v0);
    pt(j + 1, a, dy, v1);
    pt(j + 1, b, dy, v2);
    pt(j, b, dy, v3);
    const ua = a / TILE;
    const ub = b / TILE;
    const va = sA / TILE;
    const vb = sB / TILE;
    const e1x = v1.x - v0.x;
    const e1z = v1.z - v0.z;
    const e2x = v2.x - v0.x;
    const e2z = v2.z - v0.z;
    // normale (e1 × e2).y = e1z·e2x − e1x·e2z ; > 0 ⇒ (v0, v1, v2) regarde +Y
    const ny = e1z * e2x - e1x * e2z;
    const ca = paint > 0 ? white : cA;
    const cb = paint > 0 ? white : cB;
    const q: Array<[THREE.Vector3, number, number, THREE.Color, number]> = [
      [v0, ua, va, ca, dA],
      [v1, ua, vb, cb, dB],
      [v2, ub, vb, cb, dB],
      [v3, ub, va, ca, dA],
    ];
    const order = ny >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const k of order) push(q[k][0], q[k][1], q[k][2], q[k][3], q[k][4], paint);
  };
  const walkA = new THREE.Color(0xa79a88);
  const walkB = new THREE.Color(0x998c7b);
  const gravelA = new THREE.Color(0x9b9382);
  const gravelB = new THREE.Color(0x8d8574);
  const marks: Array<[number, number]> = [];
  const cuts: number[] = [];

  for (let j = 0; j < nSeg; j++) {
    const sA = segSample(j) * spline.ds;
    let sB = segSample(j + 1) * spline.ds;
    if (sB < sA) sB += L;
    const sMid = (sA + sB) / 2;
    if (sMid < 3.5) continue; // damier de la ligne de départ
    const t = sMid / L;
    tintAt(sA / L, cA);
    tintAt((sB % L) / L, cB);
    const dA = surfD(sA);
    const dB = surfD(sB);
    // Pavés : entre les bordures de pierre ; bitume (et fondu) : jusqu'au bord, bordures recouvertes.
    const half = Math.max(dA, dB) > -SURF_FADE ? R : inner;
    const asphalt = Math.min(dA, dB) > MARK_START;

    segHoles.length = 0;
    for (const h of holes) {
      const d0 = spline.wrapDelta(sMid - h.s0);
      if (d0 >= -1 && d0 <= h.s1 - h.s0 + 1) segHoles.push({ la: h.la, lb: h.lb });
    }
    segHoles.sort((a, b) => a.la - b.la);

    // Marquages du segment (bitume seulement)
    marks.length = 0;
    const atMouth = within(sMid, mouths);
    // Toute la chaussée à la cote des bordures (pas de marche ni de fente en ±inner), sauf aux embouchures
    // du raccourci où le ruban du lit (≈ +0.05 m) doit rester au-dessus de la chaussée.
    flatCurb = !atMouth;
    if (asphalt) {
      if (Math.floor(sMid / DASH) % 2 === 0 && !within(sMid, noCenter)) marks.push([-CENTER_HALF, CENTER_HALF]);
      for (const side of [-1, 1]) {
        if (atMouth && side === mouthSide) continue;
        const a = side * (R - EDGE_IN);
        const b = side * (R - EDGE_OUT);
        marks.push([Math.min(a, b), Math.max(a, b)]);
      }
    }
    // Découpe latérale : bords, ±inner (changement de cote), marquages ; trous retirés.
    cuts.length = 0;
    cuts.push(-half, half);
    if (half > inner) cuts.push(-inner, inner);
    for (const [a, b] of marks) cuts.push(a, b);
    cuts.sort((a, b) => a - b);
    for (let k = 0; k + 1 < cuts.length; k++) {
      let a = cuts[k];
      const b = cuts[k + 1];
      if (b - a < 1e-4) continue;
      const mid = (a + b) / 2;
      const paint = marks.some(([ma, mb]) => mid > ma && mid < mb) ? 1 : 0;
      // retire les trous de [a, b]
      for (const h of segHoles) {
        if (h.lb <= a || h.la >= b) continue;
        emitRoad(j, a, Math.max(a, h.la), sA, sB, dA, dB, paint);
        a = Math.max(a, h.lb);
        if (a >= b) break;
      }
      if (a < b) emitRoad(j, a, b, sA, sB, dA, dB, paint);
    }

    // Trottoirs de dalles dans le bourg et sur la place ; ailleurs, accotements de gravier sur le bitume.
    const town = inRange(t, MONISTROL_ZONES.place) || MONISTROL_ZONES.town.some((r) => inRange(t, r));
    if (town) {
      const c = Math.floor(sMid / 2.5) % 2 === 0 ? walkA : walkB;
      for (const [a, b] of [
        [-W - 0.5, -R],
        [R, W + 0.5],
      ]) {
        pt(j, a, 0.04, v0);
        pt(j + 1, a, 0.04, v1);
        pt(j + 1, b, 0.04, v2);
        pt(j, b, 0.04, v3);
        walks.quad(v0, v1, v2, v3, c, up);
      }
    } else if (Math.min(dA, dB) > 0) {
      const c = ((j * 2654435761) >>> 0) % 3 === 0 ? gravelB : gravelA;
      for (const side of [-1, 1]) {
        if (atMouth && side === mouthSide) continue;
        if (segHoles.some((h) => (side < 0 ? h.la < -R + 0.1 : h.lb > R - 0.1))) continue;
        pt(j, side * R, Y_GRAVEL, v0);
        pt(j + 1, side * R, Y_GRAVEL, v1);
        pt(j + 1, side * (R + GRAVEL_W), Y_GRAVEL, v2);
        pt(j, side * (R + GRAVEL_W), Y_GRAVEL, v3);
        walks.quad(v0, v1, v2, v3, c, up);
      }
    }
  }

  // Bordures de granit transversales aux deux frontières (pavés de rive alternés, 1 m).
  {
    const p = new THREE.Vector3();
    const tg = new THREE.Vector3();
    const rt = new THREE.Vector3();
    const stoneA = new THREE.Color(0xc4bcae);
    const stoneB = new THREE.Color(0xa9a091);
    const at = (s: number, lat: number, out: THREE.Vector3): THREE.Vector3 => {
      spline.frameAt(s, p, tg, rt);
      return out.set(p.x + rt.x * lat, p.y + Y_BORDER, p.z + rt.z * lat);
    };
    for (const sb of [sCobble0, sCobble1]) {
      const n = Math.round((2 * R) / 1);
      for (let k = 0; k < n; k++) {
        const a = -R + (2 * R * k) / n;
        const b = -R + (2 * R * (k + 1)) / n;
        at(sb - BORDER_HALF, a, v0);
        at(sb + BORDER_HALF, a, v1);
        at(sb + BORDER_HALF, b, v2);
        at(sb - BORDER_HALF, b, v3);
        walks.quad(v0, v1, v2, v3, k % 2 === 0 ? stoneA : stoneB, up);
      }
    }
  }

  addLandingMarks(ctx, walks); // réception du vol plané

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aSurf', new THREE.Float32BufferAttribute(surf, 2));
  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.computeBoundingSphere();
  const mat = createRoadSurfaceMaterial(createSettTexture(), createAsphaltTexture());
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'chaussée pavés-bitume';
  mesh.receiveShadow = true;
  track.decor.add(mesh);

  const wm = new THREE.Mesh(
    walks.build(),
    createToonMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  );
  wm.name = 'trottoirs-accotements';
  wm.receiveShadow = true;
  track.decor.add(wm);
}
