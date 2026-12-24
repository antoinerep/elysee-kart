/**
 * Turbo : force ressentie (caméra, lignes, vent) et lignes de vitesse sur les bords gauche et droit de l'image.
 *
 * Les lignes sont un seul maillage placé directement en coordonnées d'écran : un appel d'affichage par vue en turbo,
 * aucun sinon. Le shader borne chaque sommet à SPEEDLINES_CLEAR du centre : la route devant n'est jamais couverte.
 * Chaque ligne naît et s'éteint en fondu, sous 2 passages par seconde : rien ne clignote.
 */
import * as THREE from 'three';
import * as T from '../physics/tuning';

/** Force ressentie d'un turbo (0 = aucun, 1 = mini-turbo violet ou plus), d'après son multiplicateur de vitesse. */
export function boostLevel(boostTime: number, mult: number): number {
  if (boostTime <= 0 || mult <= T.BOOST_FX_MULT_MIN) return 0;
  return Math.pow(Math.min(1, (mult - T.BOOST_FX_MULT_MIN) / (T.BOOST_FX_MULT_MAX - T.BOOST_FX_MULT_MIN)), T.BOOST_FX_CURVE);
}

const f = (n: number): string => n.toFixed(4);

/** Bord extérieur des lignes, juste hors de l'image. */
const OUTER = 1.05;

/** `streak` : graine, rang (0 = la première à apparaître), côté de la largeur (-1 ou 1). */
const VERTEX = /* glsl */ `
attribute vec3 streak;
uniform float uLevel;
uniform float uTime;
uniform float uAspect;
varying float vAlpha;
void main() {
  float seed = streak.x;
  vec2 way = vec2(position.x * ${f(OUTER)}, position.y - ${f(T.SPEEDLINES_HORIZON)});
  float from = mix(${f(T.SPEEDLINES_INNER_WEAK)}, ${f(T.SPEEDLINES_CLEAR)}, uLevel) / ${f(OUTER)};
  float len = ${f(T.SPEEDLINES_LENGTH)} * (0.6 + 0.8 * uLevel);
  float p = fract(uTime * ${f(T.SPEEDLINES_RATE)} * (0.7 + 0.3 * fract(seed * 5.7)) + seed);
  float head = from + p * (1.0 + len - from);
  float r = max(from, head - len * (1.0 - position.z));
  vec2 dir = normalize(vec2(way.x * uAspect, way.y));
  vec2 at = way * r + vec2(-dir.y / uAspect, dir.x) * streak.z * ${f(T.SPEEDLINES_WIDTH)} * (0.2 + 0.8 * position.z);
  at.y += ${f(T.SPEEDLINES_HORIZON)};
  at.x = position.x * max(abs(at.x), ${f(T.SPEEDLINES_CLEAR)});
  vAlpha = position.z * sin(3.14159 * p) * smoothstep(streak.y - 0.1, streak.y + 0.05, uLevel) * ${f(T.SPEEDLINES_OPACITY)};
  gl_Position = vec4(at, 0.0, 1.0);
}`;

const FRAGMENT = /* glsl */ `
varying float vAlpha;
void main() {
  gl_FragColor = vec4(1.0, 1.0, 1.0, vAlpha);
}`;

export class SpeedLines {
  readonly mesh: THREE.Mesh;
  private readonly uniforms = { uLevel: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 } };

  constructor() {
    const n = T.SPEEDLINES_COUNT;
    const pos = new Float32Array(n * 4 * 3); // côté (-1, 1), hauteur au bord, queue (0) ou tête (1)
    const streak = new Float32Array(n * 4 * 3);
    const index = new Uint16Array(n * 6);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      // Hauteurs réparties sans hasard (suite du nombre d'or) : les premières lignes couvrent déjà tout le bord.
      const h = ((i >> 1) * 0.618034 + (i % 2) * 0.31) % 1;
      const y = T.SPEEDLINES_BOTTOM + (T.SPEEDLINES_TOP - T.SPEEDLINES_BOTTOM) * h;
      const seed = (i * 0.754878) % 1;
      for (let v = 0; v < 4; v++) {
        const o = (i * 4 + v) * 3;
        pos[o] = side;
        pos[o + 1] = y;
        pos[o + 2] = v >> 1;
        streak[o] = seed;
        streak[o + 1] = i / n;
        streak[o + 2] = v & 1 ? 1 : -1;
      }
      index.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('streak', new THREE.BufferAttribute(streak, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'speed-lines';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2.5; // sous les étiquettes, bulles et icônes
  }

  /** Fait défiler les lignes (une fois par image). */
  advance(dt: number): void {
    this.uniforms.uTime.value = (this.uniforms.uTime.value + dt) % 3600;
  }

  /** Avant le rendu d'une vue : lignes de force `level` (0 = rien à dessiner). */
  show(level: number, aspect: number): void {
    const on = level > T.SPEEDLINES_MIN_LEVEL;
    this.mesh.visible = on;
    if (!on) return;
    this.uniforms.uLevel.value = level;
    this.uniforms.uAspect.value = aspect;
  }
}
