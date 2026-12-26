/**
 * Lyon, Fête des Lumières — façades et monuments en spectacle, sans maillage ni draw call de plus.
 *
 * Les matériaux de la ville et des murs reçoivent, de nuit seulement, un programme qui « projette » des motifs sur les
 * volumes existants : la lumière est multipliée par la couleur du mur, donc corniches, fenêtres et colonnes restent
 * lisibles. Chaque triangle porte un attribut fixe `aFete` = (abscisse m, hauteur m, motif, teinte), calculé une fois au
 * chargement ; tout le mouvement vient d'un seul uniforme de temps. L'eau reflète les quais par le même procédé.
 *
 * Confort visuel : aucune fréquence de motif au-dessus de `FETE_MAX_HZ` (demande du PO : jamais plus de 2 Hz).
 * Qualité basse (ombres coupées) : un simple fondu de teintes remplace les motifs.
 */
import { CROTTE, crotteY } from './crotte';
import * as THREE from 'three';
import type { FacadeAtlas } from '../common/facadeAtlas';
import { placeY } from '../hambourg/kit';
import { placeMatrix } from './kit';
import { CITY_Y, CRAYON_POS, METAL_TOWER_POS, OPERA_POS, RHONE, SAONE, STATUE_POS } from './layout';
import { basilicaMatrix } from './monuments';
import type { HeightField } from './terrain';
import { CATHEDRAL, PALAIS } from './vieuxLyon';

/** Fréquence maximale (Hz) à laquelle un point éclairé peut s'allumer et s'éteindre. */
export const FETE_MAX_HZ = 0.5;

/** Fréquences (Hz) de chaque mouvement, injectées dans les programmes. */
export const FETE_HZ = {
  rideau: 0.11, fleur: 0.075, teinte: 0.14, etages: 0.12, bulles: 0.28, chevrons: 0.14, soie: 0.12,
  rayons: 0.09, arches: 0.12, tours: 0.16, rosace: 0.13, orgue: 0.3, dome: 0.16, colonnes: 0.17, roue: 0.12, statue: 0.06, treillis: 0.2, crayon: 0.12,
  eau: 0.18,
} as const;

/** Motifs : 1 à 8 sur les façades, 20 et plus sur les monuments. */
export const MOTIF = {
  rideau: 1, fleur: 2, teinte: 3, etages: 4, bulles: 5, chevrons: 6, soie: 7, pied: 8,
  basilique: 20, nef: 21, tours: 22, saintJean: 23, saintJeanNef: 24, opera: 25, dome: 26, palais: 27, roue: 28, statue: 29, tourMetal: 30, crayon: 31,
} as const;

/** Grande roue de Bellecour (decor.ts) : repère au sol, rayon, hauteur de l'axe. */
export const ROUE = { x: 10, z: -5, yaw: -0.5, r: 10.5, cy: 14.5 } as const;

export interface FeteTime {
  value: number;
}

const f = (n: number): string => n.toFixed(4);
const H = FETE_HZ;

const LIB = `
uniform float uFeteT;
float feteHash( float n ) { return fract( sin( n * 12.9898 ) * 43758.5453 ); }
vec3 feteTeinte( float h ) { return clamp( abs( fract( h + vec3( 0.0, 0.6667, 0.3333 ) ) * 6.0 - 3.0 ) - 1.0, 0.0, 1.0 ); }
// fondu d'une teinte tirée au sort à la suivante
vec3 feteFondu( float k, float g ) {
  float n = floor( k );
  return mix( feteTeinte( feteHash( n + g * 17.0 ) ), feteTeinte( feteHash( n + 1.0 + g * 17.0 ) ), smoothstep( 0.45, 1.0, k - n ) );
}
`;

/** Deux programmes courts (`FETE_MONUMENT` ou non) : chaque matériau n'embarque que ses motifs. */
const SHOW = `
#ifdef USE_SHADOWMAP
vec3 feteMotif( vec2 p, float motif, float tint ) {
  float t = uFeteT;
  float ph = vFeteA.w;
  vec3 a = vFeteA.rgb;
  vec3 b = vFeteB;
#ifndef FETE_MONUMENT
  if ( motif < 1.5 ) { // rideau de couleur qui glisse
    float w = 0.5 + 0.5 * sin( 6.2832 * ( p.x * 0.09 - t * ${f(H.rideau)} + ph + 0.05 * sin( p.y * 0.5 ) ) );
    return mix( a, b, smoothstep( 0.3, 0.7, w ) ) * ( 0.45 + 0.55 * abs( 2.0 * w - 1.0 ) );
  }
  if ( motif < 2.5 ) { // fleur qui se dessine puis s'efface
    vec2 q = p - vec2( 0.0, 8.5 );
    float r = length( q );
    float g = fract( t * ${f(H.fleur)} + ph );
    float petal = ( 2.4 + 5.6 * smoothstep( 0.0, 0.7, g ) ) * ( 0.62 + 0.38 * cos( atan( q.y, q.x ) * 6.0 + g * 2.0 ) );
    float d = abs( r - petal );
    float s = sin( 3.1416 * g );
    return b * 0.22 + s * ( a * ( 1.0 - smoothstep( 0.0, 0.2, r - petal ) ) * 0.55 + mix( a, vec3( 1.0 ), 0.45 ) * ( 1.0 - smoothstep( 0.18, 0.5, d ) ) + vec3( 1.0, 0.8, 0.3 ) * ( 1.0 - smoothstep( 0.9, 1.2, r ) ) );
  }
  if ( motif < 3.5 ) return feteFondu( t * ${f(H.teinte)} + ph, tint ) * ( 0.6 + 0.025 * p.y );
  if ( motif < 4.5 ) { // étages qui s'allument de bas en haut
    float e = floor( p.y / 3.1 );
    float w = 0.5 + 0.5 * cos( 6.2832 * ( e * 0.14 - t * ${f(H.etages)} + ph ) );
    return feteTeinte( tint + e * 0.11 ) * ( 0.14 + 0.86 * w * w );
  }
  if ( motif < 5.5 ) { // bulles qui montent
    vec2 q = p / 3.2 + vec2( 0.0, -t * ${f(H.bulles)} + ph * 9.0 );
    q.x += 0.5 * mod( floor( q.y ), 2.0 );
    float k = feteHash( dot( floor( q ), vec2( 7.0, 13.0 ) ) );
    float r = length( fract( q ) - 0.5 );
    float R = 0.24 + 0.2 * k;
    return b * 0.2 + feteTeinte( tint + k * 0.45 ) * ( ( 1.0 - smoothstep( R - 0.05, R, r ) ) * 0.5 + ( 1.0 - smoothstep( 0.02, 0.07, abs( r - R ) ) ) * 0.6 );
  }
  if ( motif < 6.5 ) { // chevrons
    float w = fract( ( p.y + abs( p.x ) * 0.8 ) / 5.5 - t * ${f(H.chevrons)} + ph );
    return mix( a, b, smoothstep( 0.44, 0.52, w ) - smoothstep( 0.92, 1.0, w ) ) * 0.8;
  }
  if ( motif < 7.5 ) { // rubans de soie
    float y = p.y + 1.5 * sin( p.x * 0.42 + t * 0.6 );
    float w = 0.5 + 0.5 * sin( 6.2832 * ( y * 0.16 - t * ${f(H.soie)} + ph ) );
    return feteTeinte( tint + 0.16 * sin( y * 0.4 ) ) * ( 0.18 + 0.82 * smoothstep( 0.25, 0.8, w ) );
  }
  return a * 0.5 * exp( -p.y * 0.16 ); // éclairage rasant, fixe
#else
  if ( motif < 20.5 ) { // basilique : étoile dont les rayons tournent, halos qui s'ouvrent, ciel bleu
    vec2 q = p - vec2( 0.0, 15.5 );
    float r = length( q );
    float ray = 0.5 + 0.5 * cos( atan( q.y, q.x ) * 8.0 + 6.2832 * t * ${f(H.rayons)} );
    float ring = 0.5 + 0.5 * cos( 6.2832 * ( r / 9.0 - t * ${f(H.rayons)} * 1.5 ) );
    vec3 ciel = mix( vec3( 0.03, 0.1, 0.8 ), vec3( 0.5, 0.03, 0.7 ), p.y / 26.0 ) * ( 0.4 + 0.5 * ring );
    return mix( ciel, vec3( 1.0, 0.45, 0.04 ), smoothstep( 0.55, 0.95, ray ) * ( 0.35 + 0.65 * ring ) * exp( -r * 0.04 ) );
  }
  if ( motif < 21.5 ) { // nef : une travée après l'autre, arche dans arche
    float k = floor( ( p.x + 16.3 ) / 6.6 );
    vec2 q = vec2( mod( p.x + 16.3, 6.6 ) - 3.3, max( p.y - 11.0, 0.0 ) );
    float w = fract( length( q ) / 3.6 - t * ${f(H.arches)} - k * 0.12 );
    return mix( feteTeinte( 0.6 + k * 0.07 ), feteTeinte( 0.95 - k * 0.04 ), smoothstep( 0.4, 0.5, w ) - smoothstep( 0.9, 1.0, w ) ) * 0.85;
  }
  if ( motif < 22.5 ) { // tours : ruban d'or qui grimpe en spirale
    float w = 0.5 + 0.5 * cos( 6.2832 * ( p.y / 10.0 + p.x - t * ${f(H.tours)} ) );
    return mix( vec3( 0.03, 0.12, 0.75 ), vec3( 0.95, 0.4, 0.03 ), smoothstep( 0.5, 0.95, w ) );
  }
  if ( motif < 23.5 ) { // primatiale : rosace dont les pétales s'ouvrent sur toute la façade
    vec2 q = p - vec2( 0.0, 15.0 );
    float r = length( q );
    float an = atan( q.y, q.x );
    float k = ( r + 0.9 * cos( an * 12.0 + 0.5 * sin( t * 0.25 ) ) ) / 4.4 - t * ${f(H.rosace)};
    float n = floor( k );
    float w = k - n;
    vec3 c = mix( feteTeinte( 0.94 + 0.27 * mod( n, 4.0 ) ), feteTeinte( 0.94 + 0.27 * mod( n + 1.0, 4.0 ) ), smoothstep( 0.8, 1.0, w ) );
    return c * ( 0.4 + 0.5 * sin( 3.1416 * w ) ) + vec3( 1.0, 0.85, 0.5 ) * ( smoothstep( 0.76, 0.84, w ) - smoothstep( 0.92, 1.0, w ) ) * 0.7;
  }
  if ( motif < 24.5 ) return mix( feteTeinte( 0.78 + 0.12 * sin( t * 0.35 ) ), vec3( 1.0, 0.45, 0.12 ), p.y / 30.0 ) * 0.6;
  if ( motif < 25.5 ) { // opéra : grandes orgues de lumière
    float k = floor( ( p.x + 17.5 ) / 2.5 );
    float h = 6.5 + 3.4 * sin( 6.2832 * t * ${f(H.orgue)} * 0.5 + k * 0.9 ) + 2.6 * sin( 6.2832 * t * ${f(H.orgue)} * 0.31 - k * 1.7 );
    float on = 1.0 - smoothstep( h - 0.5, h + 0.5, p.y );
    return feteTeinte( 0.93 + k * 0.045 + p.y * 0.012 ) * ( 0.14 + 0.8 * on );
  }
  if ( motif < 26.5 ) { // verrière de l'opéra : éventail rouge et or
    vec2 q = p - vec2( 0.0, 14.6 );
    float w = 0.5 + 0.5 * cos( 6.2832 * ( length( q ) / 5.0 - t * ${f(H.dome)} ) + 1.2 * cos( atan( q.y, q.x ) * 6.0 ) );
    return mix( vec3( 1.9, 0.02, 0.2 ), vec3( 3.4, 1.7, 0.2 ), w * w );
  }
  if ( motif < 27.5 ) { // colonnade : onde de colonne en colonne
    float w = 0.5 + 0.5 * cos( 6.2832 * ( floor( ( p.x + 13.2 ) / 1.1 ) / 12.0 - t * ${f(H.colonnes)} ) );
    return mix( vec3( 0.0, 0.35, 0.75 ), vec3( 0.9, 0.05, 0.4 ), w ) * ( 0.4 + 0.5 * w );
  }
  if ( motif < 28.5 ) return feteTeinte( p.x * 2.0 + p.y * 0.04 - t * ${f(H.roue)} ) * 1.1; // grande roue
  if ( motif < 29.5 ) return mix( vec3( 1.0, 0.6, 0.18 ), feteFondu( t * ${f(H.statue)}, 0.4 ), 0.35 ) * 0.6;
  if ( motif < 30.5 ) { // tour métallique
    float w = 0.5 + 0.5 * cos( 6.2832 * ( p.y / 22.0 - t * ${f(H.treillis)} ) );
    return mix( vec3( 0.15, 0.4, 1.0 ), vec3( 1.0, 0.7, 0.2 ), w ) * ( 0.5 + 0.7 * w );
  }
  float w = 0.5 + 0.5 * cos( 6.2832 * ( p.y / 45.0 - t * ${f(H.crayon)} ) );
  return feteTeinte( 0.55 + p.y * 0.004 ) * ( 0.15 + 0.5 * w * w );
#endif
}
#endif
`;

/** Attributs par défaut : maillage qui partage le matériau sans porter de motif. */
const zeros = (n: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Uint8Array(n * 4), 4);

/** Projette les motifs sur un matériau toon ; les monuments ont une réflexion minimale (verre et pierre sombre). */
export function lightUp(mat: THREE.MeshToonMaterial, time: FeteTime, monument: boolean): void {
  const [floor, gain] = monument ? [0.16, 0.95] : [0, 0.5];
  // qualité haute : motif au pixel ; qualité basse (pas d'ombres) : fondu de teintes au sommet, sans calcul au pixel
  const VARY = '#ifdef USE_SHADOWMAP\nvarying vec2 vFete;\nflat varying vec2 vFeteK;\nflat varying vec4 vFeteA;\nflat varying vec3 vFeteB;\n#else\nvarying vec3 vFeteL;\n#endif\n';
  const foot = (k: string, y: string): string => `( ${k} > 7.5 ? 1.0 : 0.3 + 0.7 * smoothstep( 2.0, 6.0, ${y} ) )`; // les vitrines et la rue restent calmes
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFeteT = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aFete;\n${VARY}${LIB}`)
      .replace(
        '#include <begin_vertex>',
        [
          '#include <begin_vertex>',
          '#ifdef USE_SHADOWMAP',
          'vFete = aFete.xy;',
          'vFeteK = aFete.zw;',
          'vFeteA = vec4( feteTeinte( aFete.w ), feteHash( aFete.w * 91.7 ) );',
          'vFeteB = feteTeinte( aFete.w + 0.3 );',
          '#else',
          'vFeteL = vec3( 0.0 );',
          'if ( aFete.z > 7.5 && aFete.z < 8.5 ) vFeteL = feteTeinte( aFete.w ) * 0.45 * exp( -aFete.y * 0.12 );',
          'else if ( aFete.z > 0.5 ) vFeteL = feteTeinte( aFete.w + ( aFete.z > 19.0 ? aFete.z * 0.13 : 0.0 ) + 0.18 * sin( uFeteT * 0.4 + aFete.w * 40.0 ) ) * 0.6;',
          `vFeteL *= ${foot('aFete.z', 'aFete.y')} * ${f(gain)};`,
          '#endif',
        ].join('\n'),
      );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${VARY}${monument ? '#define FETE_MONUMENT\n' : ''}${LIB}${SHOW}`)
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          '#ifdef USE_SHADOWMAP',
          'if ( vFeteK.x > 0.5 )',
          `  totalEmissiveRadiance += max( diffuseColor.rgb, vec3( ${f(floor)} ) ) * feteMotif( vFete, vFeteK.x, vFeteK.y ) * ${foot('vFeteK.x', 'vFete.y')} * ${f(gain)};`,
          '#else',
          `totalEmissiveRadiance += max( diffuseColor.rgb, vec3( ${f(floor)} ) ) * vFeteL;`,
          '#endif',
        ].join('\n'),
      );
  };
  mat.customProgramCacheKey = () => `ek-lyon-fete-${monument ? 'monuments' : 'facades'}`;
  mat.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Façades
// ---------------------------------------------------------------------------

export type FeteZone = 'bellecour' | 'vieux' | 'quais' | 'ailleurs';

export function feteZone(x: number, z: number): FeteZone {
  if (x > -57 && x < 72 && z > -50 && z < 94) return 'bellecour';
  if (x < -86 && x > -190 && z > -20 && z < 132) return 'vieux';
  if ((Math.abs(x - RHONE.x) < 78 || Math.abs(x - SAONE.x) < 24) && z > -200 && z < 210) return 'quais';
  return 'ailleurs';
}

/** Part des façades animées, teintes et motifs de chaque quartier. */
const SHOWS: Readonly<Record<FeteZone, { share: number; tints: ReadonlyArray<number>; motifs: ReadonlyArray<number> }>> = {
  bellecour: { share: 0.8, tints: [0.92, 0.76, 0.1, 0.58, 0.86], motifs: [1, 2, 3, 6, 7, 2] },
  vieux: { share: 0.7, tints: [0.04, 0.9, 0.12, 0.78, 0.45], motifs: [2, 3, 5, 7, 4] },
  quais: { share: 0.62, tints: [0.55, 0.65, 0.42, 0.8, 0.5], motifs: [4, 1, 5, 7, 3, 6] },
  ailleurs: { share: 0.12, tints: [0.6, 0.8, 0.08, 0.95], motifs: [3, 4] },
};
const NOT_WALLS = /^(tuiles|doree|lierre|nappe|white|ens)/;

const hash = (a: number, b: number, c: number): number => {
  const s = Math.sin(Math.round(a * 4) * 12.9898 + Math.round(b * 4) * 78.233 + Math.round(c * 4) * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

/** Pose l'attribut `aFete` sur les façades. Renvoie le nombre de façades animées. */
export function tagTown(mesh: THREE.Mesh, atlas: FacadeAtlas, cells: ReadonlyArray<string>): number {
  const g = mesh.geometry;
  const pos = g.getAttribute('position').array;
  const uv = g.getAttribute('uv').array;
  const n = g.getAttribute('position').count;
  const out = new Float32Array(n * 4);
  type Rect = { side: boolean; r: ReturnType<FacadeAtlas['uv']> };
  const rects: Rect[] = cells.filter((c) => !NOT_WALLS.test(c)).map((c) => ({ side: c.startsWith('pignon'), r: atlas.uv(c) }));
  const find = (u: number, v: number): Rect | null => {
    for (let k = 0; k < rects.length; k++) {
      const { r } = rects[k];
      if (u > r[0] && u < r[2] && v > r[1] && v < r[3]) return rects[k];
    }
    return null;
  };
  let last = rects[0];
  let shows = 0;
  for (let i = 0; i + 2 < n; i += 3) {
    const i0 = i * 3;
    const y = pos[i0 + 1];
    if (Math.abs(pos[i0 + 4] - y) < 2 && Math.abs(pos[i0 + 7] - y) < 2) continue; // toits, dalles, petits reliefs
    const u = (uv[i * 2] + uv[i * 2 + 2] + uv[i * 2 + 4]) / 3;
    const v = (uv[i * 2 + 1] + uv[i * 2 + 3] + uv[i * 2 + 5]) / 3;
    if (!(u > last.r[0] && u < last.r[2] && v > last.r[1] && v < last.r[3])) {
      const hit = find(u, v);
      if (!hit) continue;
      last = hit;
    }
    const [u0, v0, u1, v1] = last.r;
    // premier sommet et coin opposé : les deux bouts de la diagonale du panneau (2e ou 3e sommet du triangle)
    let e = i + 2;
    let du = Math.abs(uv[e * 2] - uv[i * 2]) / (u1 - u0);
    if (du < 0.05) {
      e = i + 1;
      du = Math.abs(uv[e * 2] - uv[i * 2]) / (u1 - u0);
    }
    const dv = (uv[e * 2 + 1] - uv[i * 2 + 1]) / (v1 - v0);
    if (du < 0.05 || Math.abs(dv) < 0.05) continue;
    const w = Math.hypot(pos[e * 3] - pos[i0], pos[e * 3 + 2] - pos[i0 + 2]) / du;
    const h = (pos[e * 3 + 1] - pos[i0 + 1]) / dv;
    const rnd = hash(pos[i0], pos[i0 + 1], pos[i0 + 2]);
    const show = SHOWS[feteZone(pos[i0], pos[i0 + 2])];
    const pick = (rnd * 97) % 1;
    const animated = !last.side && rnd < show.share;
    const motif = animated ? show.motifs[Math.floor(pick * show.motifs.length)] : last.side || pick < 0.6 ? MOTIF.pied : 0;
    if (!motif) continue;
    const tint = show.tints[Math.floor(((rnd * 53) % 1) * show.tints.length)] + (((rnd * 31) % 1) - 0.5) * 0.06;
    if (animated) shows += 0.5;
    for (let k = 0; k < 3; k++) {
      const o = (i + k) * 4;
      out[o] = ((uv[(i + k) * 2] - u0) / (u1 - u0) - 0.5) * w;
      out[o + 1] = ((uv[(i + k) * 2 + 1] - v0) / (v1 - v0)) * h;
      out[o + 2] = motif;
      out[o + 3] = tint;
    }
  }
  g.setAttribute('aFete', new THREE.BufferAttribute(out, 4));
  return Math.round(shows);
}

// ---------------------------------------------------------------------------
// Monuments
// ---------------------------------------------------------------------------

interface Stage {
  /** Monde → repère du monument. */
  inv: THREE.Matrix4;
  /** Emprise large dans le monde (rejet rapide) : centre et rayon. */
  x: number;
  z: number;
  r: number;
  /** Motif du triangle de centre (x, y, z) local, 0 = hors du monument ; écrit u et h par sommet dans `put`. */
  motif(x: number, y: number, z: number): number;
  uv(x: number, y: number, z: number, motif: number, out: THREE.Vector2, cx: number): void;
}

function stages(hf: HeightField): Stage[] {
  const stage = (m: THREE.Matrix4, r: number, motif: Stage['motif'], uv: Stage['uv'] = (x, y, _z, _k, o) => void o.set(x, y)): Stage => ({
    inv: m.clone().invert(), x: m.elements[12], z: m.elements[14], r, motif, uv,
  });
  const M = MOTIF;
  const tower = (x: number, z: number): boolean => Math.min(Math.hypot(Math.abs(x) - 11, z - 21), Math.hypot(Math.abs(x) - 11, z + 19)) < 4.6;
  return [
    stage(basilicaMatrix(hf), 46, (x, y, z) => {
      if (y < 2.1 || y > 33) return 0;
      if (tower(x, z) || (Math.abs(x + 18) < 3.4 && Math.abs(z + 6) < 3.4)) return M.tours;
      if (Math.abs(x) > 12 || Math.abs(z) > 32) return 0;
      return z > 20 ? M.basilique : y < 17.2 ? M.nef : 0;
    }, (x, y, z, k, o) => void o.set(k === M.nef ? z : k === M.tours ? Math.atan2(z - (z > 0 ? 21 : -19), x - Math.sign(x) * 11) / (Math.PI * 2) : x, y)),
    stage(placeMatrix(CATHEDRAL.x, CITY_Y, CATHEDRAL.z, CATHEDRAL.yaw), 50, (x, y, z) => (y < 0.3 || Math.abs(x) > 13.45 || z < -46 || z > 1.2 ? 0 : z > -3.6 ? M.saintJean : M.saintJeanNef)),
    stage(placeMatrix(OPERA_POS.x, CITY_Y, OPERA_POS.z, -Math.PI / 2), 24, (x, y, z) => (y < 0.2 || y > 27 || Math.abs(x) > 18 || Math.abs(z) > 13 ? 0 : y > 14.7 && Math.abs(z) < 11.55 ? M.dome : M.opera), (x, y, z, k, o, cx) => void o.set(k === M.opera && Math.abs(cx) > 16.9 ? z : x, y)),
    stage(placeMatrix(PALAIS.x, CITY_Y, PALAIS.z, PALAIS.yaw), 22, (x, y, z) => (y < 0.9 || y > 17 || Math.abs(x) > 14.8 || z > 1 || z < -13.6 ? 0 : M.palais)),
    stage(placeY(ROUE.x, 0, ROUE.z, ROUE.yaw), 14, (x, y, z) => (y < 0.9 || Math.abs(z) > 2.9 || Math.hypot(x, y - ROUE.cy) > ROUE.r + 3.4 ? 0 : M.roue), (x, y, _z, _k, o) => void o.set(Math.atan2(y - ROUE.cy, x) / (Math.PI * 2), Math.hypot(x, y - ROUE.cy))),
    stage(placeMatrix(STATUE_POS.x, CITY_Y, STATUE_POS.z, 0), 8, (x, y, z) => (y > 1 && y < 18 && Math.hypot(x, z) < 6.4 ? M.statue : 0)),
    stage(placeMatrix(CROTTE.x, crotteY(hf), CROTTE.z, 0), 14, (x, y, z) => (y > -0.5 && y < CROTTE.size * 1.2 && Math.hypot(x, z) < CROTTE.size * 0.7 ? M.statue : 0)),
    stage(placeMatrix(METAL_TOWER_POS.x, hf.heightAt(METAL_TOWER_POS.x, METAL_TOWER_POS.z), METAL_TOWER_POS.z, 0.3), 10, (x, y, z) => (y > 0.3 && Math.max(Math.abs(x), Math.abs(z)) < 7.2 ? M.tourMetal : 0)),
    stage(placeMatrix(CRAYON_POS.x, CITY_Y, CRAYON_POS.z, 0), 24, (x, y, z) => (y > 8.2 && Math.hypot(x, z) < 17 ? M.crayon : 0)),
  ];
}

/** Pose `aFete` sur les maillages qui partagent le matériau des murs. Renvoie le nombre de triangles par motif. */
export function tagMonuments(meshes: ReadonlyArray<THREE.Mesh>, hf: HeightField): Map<number, number> {
  const all = stages(hf);
  const seen = new Map<number, number>();
  const c = new THREE.Vector3();
  const uv = new THREE.Vector2();
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const pos = g.getAttribute('position');
    const a = pos.array;
    let out: Float32Array | null = null;
    // les véhicules bougent : pas de motif fixe dessus
    if (mesh.name === 'structures') {
      g.computeBoundingBox();
      const box = g.boundingBox as THREE.Box3;
      const near = all.filter((s) => s.x + s.r > box.min.x && s.x - s.r < box.max.x && s.z + s.r > box.min.z && s.z - s.r < box.max.z);
      const count = near.length ? pos.count : 0;
      for (let i = 0; i + 2 < count; i += 3) {
        const o = i * 3;
        const x = (a[o] + a[o + 3] + a[o + 6]) / 3;
        const z = (a[o + 2] + a[o + 5] + a[o + 8]) / 3;
        for (let q = 0; q < near.length; q++) {
          const s = near[q];
          if (Math.abs(x - s.x) > s.r || Math.abs(z - s.z) > s.r) continue;
          c.set(x, (a[o + 1] + a[o + 4] + a[o + 7]) / 3, z).applyMatrix4(s.inv);
          const k = s.motif(c.x, c.y, c.z);
          if (!k) continue;
          out ??= new Float32Array(pos.count * 4);
          const cx = c.x;
          let turn = 0;
          for (let j = 0; j < 3; j++) {
            c.set(a[o + j * 3], a[o + j * 3 + 1], a[o + j * 3 + 2]).applyMatrix4(s.inv);
            s.uv(c.x, c.y, c.z, k, uv, cx);
            // angle : pas de saut d'un tour au milieu d'un triangle
            if (k === MOTIF.tours || k === MOTIF.roue) {
              if (j === 0) turn = uv.x;
              else uv.x -= Math.round(uv.x - turn);
            }
            const w = (i + j) * 4;
            out[w] = uv.x;
            out[w + 1] = uv.y;
            out[w + 2] = k;
          }
          seen.set(k, (seen.get(k) ?? 0) + 1);
          break;
        }
      }
    }
    g.setAttribute('aFete', out ? new THREE.BufferAttribute(out, 4) : zeros(pos.count));
  }
  return seen;
}

// ---------------------------------------------------------------------------
// Fleuves
// ---------------------------------------------------------------------------

/** Reflets : le rayon réfléchi est prolongé jusqu'aux façades du quai, dont on relit la couleur et les lumignons. */
export function lightWater(mat: THREE.MeshToonMaterial, time: FeteTime): void {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFeteT = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFeteP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFeteP = ( modelMatrix * vec4( position, 1.0 ) ).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vFeteP;\n${LIB}`).replace(
      '#include <emissivemap_fragment>',
      [
        '#include <emissivemap_fragment>',
        '#ifndef USE_SHADOWMAP', // qualité basse : bandes de couleur le long des quais, sans rayon réfléchi
        `float bord = smoothstep( 5.0, 16.0, abs( vFeteP.x - ( vFeteP.x < 40.0 ? ${f(SAONE.x)} : ${f(RHONE.x)} ) ) );`,
        'totalEmissiveRadiance += feteTeinte( floor( vFeteP.z * 0.1 ) * 0.37 ) * sin( 3.1416 * fract( vFeteP.z * 0.1 ) ) * bord * ( 0.2 + 0.08 * sin( vFeteP.x * 2.0 + vFeteP.z + uFeteT ) );',
        '#else',
        '{',
        '  float t = uFeteT;',
        '  vec3 v = normalize( vFeteP - cameraPosition );',
        '  vec3 n = normalize( vec3( 0.05 * sin( vFeteP.x * 1.9 + vFeteP.z * 0.4 + t * 1.3 ), 1.0, 0.07 * sin( vFeteP.z * 1.3 - vFeteP.x * 0.7 + t * 1.1 ) + 0.03 * sin( vFeteP.z * 4.1 + t * 1.7 ) ) );',
        '  vec3 r = reflect( v, n );',
        `  float mid = vFeteP.x < 40.0 ? ${f(SAONE.x)} : ${f(RHONE.x)};`,
        '  float d = ( mid + sign( r.x ) * 24.0 - vFeteP.x ) / ( abs( r.x ) < 0.02 ? 0.02 * sign( r.x + 1e-5 ) : r.x );',
        '  vec3 q = vFeteP + r * d;',
        '  float k = q.z / 10.0;',
        '  float n0 = floor( k ) + ( r.x > 0.0 ? 50.0 : 0.0 );',
        `  vec3 wash = feteFondu( t * ${f(H.eau)} + feteHash( n0 ), feteHash( n0 + 3.0 ) ) * ( 0.35 + 0.65 * sin( 3.1416 * fract( k ) ) );`,
        '  float bank = smoothstep( 21.0, 13.0, q.y ) * exp( -d * 0.012 );',
        '  float dots = smoothstep( 0.3, 1.0, sin( q.z * 3.1416 ) ) * smoothstep( -0.2, 1.0, sin( q.y * 1.6 ) );',
        '  vec3 light = wash * 0.9 + feteTeinte( floor( q.z ) * 0.2 ) * dots * 0.7;',
        '  totalEmissiveRadiance += light * bank * ( 0.3 + 0.7 * pow( 1.0 - clamp( -v.y, 0.0, 1.0 ), 3.0 ) );',
        '}',
        '#endif',
      ].join('\n'),
    );
  };
  mat.customProgramCacheKey = () => 'ek-lyon-fete-eau';
  mat.needsUpdate = true;
}
