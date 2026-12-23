/**
 * Lyon, Fête des Lumières — lumignons, lampions, ballons, ampoules de la grande roue et projecteurs du ciel.
 *
 * `LightField` : UN nuage de points, UN draw call, aucun triangle. Chaque point est un verre coloré ou un lampion dessiné
 * dans le fragment shader ; taille en mètres, scintillement doux et marche des porteurs (même formule que common/crowd.ts)
 * calculés dans le vertex shader. `skyBeams` : faisceaux qui balaient lentement le ciel, UN maillage additif.
 */
import * as THREE from 'three';
import type { FeteTime } from './fete';

/** Verre, lampion de papier, ballon à ficelle, ampoule à couleur tournante. */
export const LIGHT = { verre: 0, lampion: 1, ballon: 2, ampoule: 3 } as const;
/** Scintillement des lumignons (Hz) et amplitude : loin sous les 2 Hz du cahier des charges. */
export const TWINKLE = { hz: 0.8, depth: 0.1 } as const;
/** Balayage des faisceaux (Hz) : azimut et hauteur. */
export const BEAM_HZ = { turn: 0.035, tilt: 0.026 } as const;

const VERT = `
attribute vec3 aCoul;
attribute vec4 aLum;   // genre, taille (m), phase, 1 = masqué en qualité basse
attribute vec4 aMarche; // va-et-vient (x, z), pulsation, phase
uniform float uFeteT;
uniform float uEchelle;
uniform float uBasse;
varying vec3 vCoul;
varying float vForce;
flat varying float vGenre;
void main() {
  vec3 p = position;
  float t = uFeteT;
  float qui = aLum.x > 0.5 && aLum.x < 2.5 ? 1.0 : 0.0;
  if ( aMarche.z > 0.0 ) {
    float c = fract( ( aMarche.w + t * aMarche.z ) * 0.25 ) * 4.0;
    p.xz += aMarche.xy * ( c < 2.0 ? c - 1.0 : 3.0 - c );
  }
  p.y += qui * 0.07 * sin( t * 1.6 + aLum.z * 6.2832 );
  vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  float d = max( -mv.z, 0.01 );
  vCoul = aCoul;
  if ( aLum.x > 2.5 ) vCoul = clamp( abs( fract( aLum.z + t * 0.12 + vec3( 0.0, 0.6667, 0.3333 ) ) * 6.0 - 3.0 ) - 1.0, 0.0, 1.0 ) * 0.85 + 0.15;
  vGenre = aLum.x;
  float s = aLum.y * uEchelle / d;
  vForce = ( 1.0 - ${TWINKLE.depth.toFixed(3)} + ${TWINKLE.depth.toFixed(3)} * sin( 6.2832 * ( t * ${TWINKLE.hz.toFixed(3)} + aLum.z ) ) );
  vForce *= clamp( s / 3.0, 0.35, 1.0 ) * ( 1.0 - 0.75 * smoothstep( 110.0, 480.0, d ) ) * smoothstep( 1.0, 3.0, d );
  gl_PointSize = clamp( s, 3.0, 160.0 );
  // rapproché de 0,5 m : le halo n'est pas coupé par le mur qui le porte
  gl_Position = projectionMatrix * vec4( mv.xyz * ( 1.0 - min( 0.5 / d, 0.5 ) ), 1.0 );
  if ( qui * step( 170.0, d ) + uBasse * aLum.w > 0.5 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
}`;

const FRAG = `
varying vec3 vCoul;
varying float vForce;
flat varying float vGenre;
void main() {
  vec2 p = vec2( gl_PointCoord.x - 0.5, 0.5 - gl_PointCoord.y ) * 2.0;
  float r = length( p );
  float halo = max( 0.0, 1.0 - r );
  vec3 c;
  float corps;
  if ( vGenre < 0.5 ) { // verre cannelé, flamme claire au fond
    vec2 b = abs( p - vec2( 0.0, -0.04 ) ) - vec2( 0.2 + 0.05 * p.y, 0.27 );
    corps = 1.0 - smoothstep( -0.03, 0.05, max( b.x, b.y ) );
    float fl = exp( -dot( p + vec2( 0.0, 0.1 ), p + vec2( 0.0, 0.1 ) ) * 26.0 );
    c = vCoul * ( 0.85 + 0.15 * cos( p.x * 40.0 ) ) + vec3( 1.0, 0.86, 0.6 ) * fl * 0.75;
  } else if ( vGenre < 1.5 ) { // lampion de papier plissé
    corps = 1.0 - smoothstep( 0.4, 0.46, length( p * vec2( 1.0, 1.12 ) ) );
    c = vCoul * ( 0.82 + 0.18 * cos( p.y * 34.0 ) ) + vec3( 1.0, 0.85, 0.6 ) * exp( -r * r * 14.0 ) * 0.5;
  } else if ( vGenre < 2.5 ) { // ballon lumineux au bout de sa ficelle
    vec2 q = p - vec2( 0.0, 0.42 );
    float ro = length( q * vec2( 1.12, 1.0 ) );
    float bal = 1.0 - smoothstep( 0.42, 0.47, ro );
    float fil = ( 1.0 - smoothstep( 0.012, 0.04, abs( p.x - 0.03 * sin( p.y * 7.0 ) ) ) ) * step( p.y, 0.0 );
    corps = max( bal, fil * 0.7 );
    c = mix( vec3( 0.7 ), vCoul * 0.85 + 0.6 * exp( -dot( q + vec2( 0.14, -0.14 ), q + vec2( 0.14, -0.14 ) ) * 40.0 ), bal );
    halo = max( 0.0, 1.0 - ro * 1.7 );
  } else {
    corps = 1.0 - smoothstep( 0.24, 0.34, r );
    c = vCoul + 0.35 * corps;
  }
  float h = halo * halo * 0.55;
  if ( corps + h < 0.01 ) discard;
  // alpha prémultiplié : le corps cache le mur, le halo s'ajoute
  gl_FragColor = vec4( ( c * corps + vCoul * h * ( 1.0 - corps ) ) * vForce, corps );
}`;

export interface Walk {
  /** Demi-course dans le monde (m) et pulsation, phase de common/crowd.ts. */
  dx: number;
  dz: number;
  w: number;
  phase: number;
}

const _vp = new THREE.Vector4();

export class LightField {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly lum: number[] = [];
  private readonly walk: number[] = [];
  readonly counts = [0, 0, 0, 0];

  add(kind: number, x: number, y: number, z: number, size: number, color: number, phase: number, rare = false, walk?: Walk): void {
    this.pos.push(x, y, z);
    this.col.push((color >> 16) & 255, (color >> 8) & 255, color & 255);
    this.lum.push(kind, size, phase, rare ? 1 : 0);
    if (walk) this.walk.push(walk.dx, walk.dz, walk.w, walk.phase);
    else this.walk.push(0, 0, 0, 0);
    this.counts[kind]++;
  }

  build(time: FeteTime): THREE.Points {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aCoul', new THREE.BufferAttribute(new Uint8Array(this.col), 3, true));
    g.setAttribute('aLum', new THREE.Float32BufferAttribute(this.lum, 4));
    g.setAttribute('aMarche', new THREE.Float32BufferAttribute(this.walk, 4));
    const uniforms = { uFeteT: time, uEchelle: { value: 600 }, uBasse: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const pts = new THREE.Points(g, mat);
    pts.name = 'lyon:night:lumignons';
    pts.frustumCulled = false; // tout autour du circuit
    pts.renderOrder = 6;
    pts.onBeforeRender = (renderer, _scene, camera) => {
      // hauteur de la vue en cours : juste aussi en écran partagé
      uniforms.uEchelle.value = renderer.getCurrentViewport(_vp).w * 0.5 * camera.projectionMatrix.elements[5];
      uniforms.uBasse.value = renderer.shadowMap.enabled ? 0 : 1;
      mat.uniformsNeedUpdate = true;
    };
    return pts;
  }
}

export interface Beam {
  x: number;
  y: number;
  z: number;
  /** Azimut moyen, débattement (rad), hauteur moyenne (rad). */
  az: number;
  swing: number;
  el: number;
  len: number;
  color: number;
  phase: number;
}

const SEG = 6;

export function skyBeams(beams: ReadonlyArray<Beam>, time: FeteTime): THREE.Mesh {
  const pos: number[] = [];
  const axe: number[] = [];
  const angle: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (const b of beams) {
    c.setHex(b.color, THREE.LinearSRGBColorSpace);
    for (let i = 0; i < SEG; i++)
      for (const [s, k] of [[-1, i], [1, i], [1, i + 1], [-1, i], [1, i + 1], [-1, i + 1]]) {
        pos.push(b.x, b.y, b.z);
        axe.push(s, k / SEG, b.len, b.phase);
        angle.push(b.az, b.swing, b.el);
        col.push(c.r, c.g, c.b);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aAxe', new THREE.Float32BufferAttribute(axe, 4));
  g.setAttribute('aAngle', new THREE.Float32BufferAttribute(angle, 3));
  g.setAttribute('aCoul', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uFeteT: time },
    vertexShader: `
attribute vec4 aAxe; // côté (−1/+1), abscisse 0..1, longueur, phase
attribute vec3 aAngle;
attribute vec3 aCoul;
uniform float uFeteT;
varying vec2 vAxe;
varying vec3 vCoul;
void main() {
  float a = aAngle.x + aAngle.y * sin( 6.2832 * ( uFeteT * ${BEAM_HZ.turn.toFixed(4)} + aAxe.w ) );
  float e = aAngle.z + 0.16 * sin( 6.2832 * ( uFeteT * ${BEAM_HZ.tilt.toFixed(4)} + aAxe.w * 1.7 ) );
  vec3 d = vec3( sin( a ) * cos( e ), sin( e ), cos( a ) * cos( e ) );
  vec3 p = position + d * aAxe.y * aAxe.z;
  vec3 s = normalize( cross( d, p - cameraPosition ) );
  p += s * aAxe.x * mix( 0.7, aAxe.z * 0.05, aAxe.y );
  vAxe = aAxe.xy;
  vCoul = aCoul;
  gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 );
}`,
    fragmentShader: `
varying vec2 vAxe;
varying vec3 vCoul;
void main() {
  float x = 1.0 - vAxe.x * vAxe.x;
  float y = 1.0 - vAxe.y;
  gl_FragColor = vec4( vCoul * x * x * y * ( 0.2 + 0.45 * y ), 1.0 );
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(g, mat);
  m.name = 'lyon:night:faisceaux';
  m.frustumCulled = false; // orientés dans le vertex shader
  m.renderOrder = 7;
  // qualité basse : un faisceau sur deux (les premiers de la liste)
  const all = beams.length * SEG * 6;
  const few = Math.ceil(beams.length / 2) * SEG * 6;
  m.onBeforeRender = (renderer) => {
    g.drawRange.count = renderer.shadowMap.enabled ? all : few;
  };
  return m;
}
