/**
 * Lyon — façades procédurales des immeubles instanciés (v2, retour PO « mieux différencier, plus beau »).
 *
 * Un immeuble = une simple boîte (10 triangles) ; les fenêtres sont dessinées dans le fragment shader
 * (MeshToonMaterial + onBeforeCompile) à partir des dimensions de l'instance : travées et étages en
 * mètres réels, donc jamais étirés, quelle que soit la hauteur. Quatre « écritures » lyonnaises
 * (attribut d'instance `aStyle.x`) :
 *  - 0 Vieux-Lyon / quais de Saône : enduits ocre-rose-jaune, croisées à meneaux encadrées de pierre,
 *    rez-de-chaussée à arcades cintrées, génoise sous le toit ;
 *  - 1 Presqu'île : immeubles hauts, rez-de-chaussée commerçant (stores rayés), bandeaux d'étage,
 *    balcon filant au 2e, hautes fenêtres à encadrement clair, persiennes repliées ;
 *  - 2 Croix-Rousse (canuts) : étages très hauts (≈ 3,9 m), fenêtres hautes et serrées, façades nues ;
 *  - 3 rive gauche : façades régulières, persiennes grises.
 * Toits : croupe basse en tuile canal rouge-orangé (pente faible), débord sur génoise — pas de zinc
 * mansardé (c'est Paris).
 * Nuit (Fête des Lumières) : uniforme `uNight` → une partie des fenêtres et des vitrines s'allume
 * (hachage par fenêtre), sans géométrie ni programme supplémentaire.
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial } from '../../TrackBuilder';

export const FacadeKind = { Vieux: 0, Presqu: 1, Canut: 2, Gauche: 3 } as const;
export type FacadeKind = (typeof FacadeKind)[keyof typeof FacadeKind];

/** Gabarit par écriture : rez-de-chaussée, hauteur d'étage (m) — repris par city.ts pour les hauteurs. */
export const FACADE_LEVELS: Record<FacadeKind, { gf: number; fh: number }> = {
  [FacadeKind.Vieux]: { gf: 3.6, fh: 3.1 },
  [FacadeKind.Presqu]: { gf: 4.3, fh: 3.25 },
  [FacadeKind.Canut]: { gf: 3.6, fh: 3.9 },
  [FacadeKind.Gauche]: { gf: 4.0, fh: 3.0 },
};
/** Hauteur de la génoise / corniche au sommet du mur (m). */
export const CORNICE_H = 0.7;

/** Hauteur de mur (m, depuis le sol) pour `floors` étages au-dessus du rez-de-chaussée. */
export function facadeHeight(kind: FacadeKind, floors: number): number {
  const l = FACADE_LEVELS[kind];
  return l.gf + floors * l.fh + CORNICE_H + 0.15;
}

/** Boîte unitaire (base à y = 0) sans face de dessous : 10 triangles, couleur blanche (teinte d'instance). */
export function facadeBoxGeometry(): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  // groupes de BoxGeometry : +x, −x, +y, −y, +z, −z → retire −y (6 indices)
  const idx = box.getIndex();
  if (idx) {
    const arr = Array.from(idx.array as ArrayLike<number>);
    const g = box.groups[3];
    arr.splice(g.start, g.count);
    box.setIndex(arr);
    box.clearGroups();
  }
  const b = new GeometryBatch();
  b.add(box, new THREE.Matrix4(), 0xffffff);
  box.dispose();
  return b.build();
}

/** Toit en croupe à faible pente (tuile canal) : base 1 × 1 à y = 0, faîtage court selon z, hauteur 1. 6 triangles. */
export function hipRoofGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  const c = new THREE.Color(0xffffff);
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const r = 0.22; // demi-longueur du faîtage
  const A = V(-0.5, 0, -0.5);
  const B = V(0.5, 0, -0.5);
  const C = V(0.5, 0, 0.5);
  const D = V(-0.5, 0, 0.5);
  const R0 = V(0, 1, -r);
  const R1 = V(0, 1, r);
  b.quad(D, A, R0, R1, c, V(-1, 0.5, 0)); // pan ouest
  b.quad(B, C, R1, R0, c, V(1, 0.5, 0)); // pan est
  b.tri(C, D, R1, c, V(0, 0.4, 1)); // croupe sud
  b.tri(A, B, R0, c, V(0, 0.4, -1)); // croupe nord
  return b.build();
}

const glsl = (hex: number): string => {
  const c = new THREE.Color(hex); // sRGB → linéaire (ColorManagement)
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

const VERT_HEAD = /* glsl */ `
attribute vec4 aStyle;
varying vec3 vFac;
varying vec4 vSty;
varying float vShut;
`;

// aStyle = (écriture, graine, décalage du sol sous la base, persiennes 0..1)
const VERT_BODY = /* glsl */ `
#ifdef USE_INSTANCING
  vec3 fSc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#else
  vec3 fSc = vec3(1.0);
#endif
  bool fSideX = abs(normal.x) > 0.5;
  float fW = fSideX ? fSc.z : fSc.x;
  float fU = fSideX ? (position.z * sign(normal.x) + 0.5) * fSc.z : (0.5 - position.x * sign(normal.z)) * fSc.x;
  vFac = vec3(fU, position.y * fSc.y - aStyle.z, abs(normal.y) > 0.5 ? 1.0 : 0.0);
  vSty = vec4(aStyle.x, aStyle.y, fW, fSc.y - aStyle.z);
  vShut = aStyle.w;
`;

const FRAG_HEAD = /* glsl */ `
uniform float uNight;
varying vec3 vFac;
varying vec4 vSty;
varying float vShut;
float fHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
`;

const FRAG_BODY = /* glsl */ `
  float fLit = 0.0;
  if (vFac.z < 0.5) {
    vec3 base = diffuseColor.rgb;
    float kind = floor(vSty.x + 0.5);
    float shut = vShut;
    float seed = vSty.y;
    float FW = vSty.z;
    float FH = vSty.w;
    float y = vFac.y;
    float u = vFac.x;
    float gf = 3.6; float fh = 3.1; float bay = 2.7; float ww = 0.36; float wb = 0.18; float wt = 0.80;
    if (kind == 1.0) { gf = 4.3; fh = 3.25; bay = 2.9; ww = 0.40; wb = 0.12; wt = 0.80; }
    else if (kind == 2.0) { gf = 3.6; fh = 3.9; bay = 2.5; ww = 0.46; wb = 0.08; wt = 0.86; }
    else if (kind == 3.0) { gf = 4.0; fh = 3.0; bay = 3.0; ww = 0.36; wb = 0.18; wt = 0.80; }
    float nb = max(1.0, floor(FW / bay + 0.5));
    float bw = FW / nb;
    float bx = u / bw;
    float bi = floor(bx);
    float bf = fract(bx);
    float dx = abs(bf - 0.5);
    vec3 col = base;
    float top = FH - ${CORNICE_H.toFixed(2)};
    if (y > top) {
      // génoise : bande claire + rangs de tuiles en dents de scie
      float r = (y - top) / ${CORNICE_H.toFixed(2)};
      float teeth = step(0.5, fract(u / 0.34 + (r > 0.72 ? 0.5 : 0.0)));
      col = r < 0.3 ? base * 0.9 : (r < 0.5 ? GEN_LIGHT : mix(GEN_LIGHT, GEN_DARK, teeth));
    } else if (y < 0.5) {
      col = mix(base, STONE, 0.55) * 0.78; // soubassement de pierre
    } else if (y < gf) {
      float h = fHash(vec3(bi, seed, 3.1));
      float opTop = gf - 0.75;
      float hw = 0.38;
      bool open = dx < hw && y < opTop;
      if (kind == 0.0) {
        // arcades cintrées
        float r = hw * bw;
        float c = opTop - r;
        open = dx < hw && (y < c || (y - c) * (y - c) + (dx * bw) * (dx * bw) < r * r);
      }
      if (open) {
        bool door = h < 0.2;
        col = door ? DOOR : mix(SHOP_DARK, SHOP_LIGHT, step(0.62, (y - 0.5) / (opTop - 0.5)) * step(0.42, dx));
        if (kind == 1.0 && !door && y > opTop - 0.55) {
          // store rayé
          vec3 aw = h < 0.45 ? AWN_A : (h < 0.7 ? AWN_B : AWN_C);
          col = step(0.5, fract(bf * 7.0)) > 0.5 ? aw : AWN_W;
        } else if (!door) {
          fLit = 0.8;
        }
      } else if (y > gf - 0.42) {
        col = base * 0.86; // bandeau
      } else {
        col = base * 0.95;
      }
    } else {
      float fy = (y - gf) / fh;
      float fi = floor(fy);
      float ff = fract(fy);
      float hw = ww * 0.5;
      bool inWin = dx < hw && ff > wb && ff < wt;
      bool inFrame = dx < hw + 0.055 && ff > wb - 0.05 && ff < wt + 0.035;
      if (inWin) {
        float k = (ff - wb) / (wt - wb);
        float wh = fHash(vec3(bi, fi, seed));
        col = mix(GLASS_DARK, GLASS_LIGHT, step(0.55, k + (bf - 0.5) * 0.8) * 0.65);
        if (kind == 0.0) {
          if (dx < 0.03 || abs(k - 0.64) < 0.05) col = STONE; // croisée à meneaux
        } else if (dx < 0.014 || abs(k - 0.7) < 0.025) {
          col = FRAME_W; // battants + imposte
        }
        fLit = step(0.52, wh) * (0.75 + 0.5 * fHash(vec3(fi, bi, seed + 1.7)));
      } else if (inFrame) {
        col = kind == 0.0 || kind == 2.0 ? STONE : mix(base, FRAME_W, 0.6);
      } else if (shut > 0.5 && dx < hw + 0.2 && ff > wb && ff < wt) {
        // persiennes repliées
        float sh = fHash(vec3(seed, 5.3, 1.0));
        vec3 sc = sh < 0.35 ? SHUT_A : (sh < 0.7 ? SHUT_B : SHUT_C);
        col = step(0.5, fract(ff * fh * 4.0)) > 0.5 ? sc : sc * 0.85;
      } else if (kind == 1.0 && fi == 1.0 && ff > wb - 0.12 && ff < wb - 0.02) {
        col = IRON; // balcon filant
      } else if ((kind == 1.0 || kind == 3.0) && ff < 0.045) {
        col = base * 0.88; // bandeau d'étage
      } else if (kind == 0.0 && fi == 0.0 && ff < 0.06) {
        col = base * 0.86; // cordon au-dessus des arcades
      }
    }
    diffuseColor.rgb = col;
  }
`;

const FRAG_EMISSIVE = /* glsl */ `
  totalEmissiveRadiance += uNight * fLit * vec3(1.0, 0.62, 0.24);
`;

export interface FacadeMaterial extends THREE.MeshToonMaterial {
  userData: { night: { value: number } };
}

/** Matériau des immeubles : toon à couleurs d'instance + fenêtres procédurales. */
export function createFacadeMaterial(): FacadeMaterial {
  const mat = createToonMaterial({ vertexColors: true }) as FacadeMaterial;
  const night = { value: 0 };
  mat.userData = { night };
  const consts = [
    ['GEN_LIGHT', 0xf1e6cf],
    ['GEN_DARK', 0xa8553a],
    ['STONE', 0xd9cdb4],
    ['DOOR', 0x5a3a26],
    ['SHOP_DARK', 0x2b2f38],
    ['SHOP_LIGHT', 0x58677a],
    ['AWN_A', 0xb8342f],
    ['AWN_B', 0x2f6a4a],
    ['AWN_C', 0x2c4f7c],
    ['AWN_W', 0xf2ecdf],
    ['GLASS_DARK', 0x2d3442],
    ['GLASS_LIGHT', 0x6f839c],
    ['FRAME_W', 0xf3eee4],
    ['SHUT_A', 0x8e9a9f],
    ['SHUT_B', 0x7f8f6e],
    ['SHUT_C', 0xd8d4c8],
    ['IRON', 0x2a2b2e],
  ] as const;
  const defs = consts.map(([n, h]) => `#define ${n} ${glsl(h)}`).join('\n');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERT_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${defs}\n${FRAG_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_BODY}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${FRAG_EMISSIVE}`);
  };
  mat.customProgramCacheKey = () => 'lyon-facades-v2';
  return mat;
}

/** Allume (1) / éteint (0) les fenêtres (variante nuit). */
export function setFacadeNight(mat: THREE.Material, on: boolean): void {
  const ud = (mat as FacadeMaterial).userData as { night?: { value: number } } | undefined;
  if (ud?.night) ud.night.value = on ? 1 : 0;
}
