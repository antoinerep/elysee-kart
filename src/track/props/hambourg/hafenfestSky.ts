/**
 * Hafengeburtstag — ciel de fin de journée et feu d'artifice du dernier tour.
 *
 * Le ciel passe du doré au bleu du soir pendant l'avant-dernier tour du meneur ; la lumière au sol ne change pas, la
 * route reste claire. Les gerbes suivent un horaire fixe calé sur le temps de course : tout le monde voit les mêmes.
 *
 * Sécurité (épilepsie photosensible) : aucune gerbe ne scintille. Chacune s'ouvre en fondu (`RAMP`), retombe et s'éteint
 * lentement ; les tireurs sont décalés, soit `SHELLS_PER_SECOND` ouvertures par seconde sur tout le circuit. Mouvements
 * réduits : un tireur sur deux, fondu deux fois plus long, éclat réduit.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';
import { pointScale } from './hafenfestBallett';

/** Tireurs (barges) : bassin du départ (dont deux au nord, pour le pont) et Elbe, en alternance. */
export const LAUNCHERS: ReadonlyArray<readonly [number, number]> = [
  [205, -128], [70, 530], [300, -84], [-80, 530], [400, -130], [-230, 520], [-10, -250], [-370, 510], [70, -330], [-560, 470],
];
/** Période d'un tireur, montée, fondu d'ouverture, début et fin d'extinction (s après l'ouverture). */
export const SHELL = { period: 11, rise: 1.6, ramp: 0.8, hold: 3.4, end: 7 } as const;
export const SHELLS_PER_SECOND = LAUNCHERS.length / SHELL.period;
/** Étincelles d'une gerbe, points par étincelle (tête et filet qui la suit), points de la fusée qui monte. */
const SPARKS = 130;
const TAIL = 3;
const TRAIL = 12;

const COLORS: ReadonlyArray<readonly [number, number, number]> = [
  [1, 0.26, 0.2], [1, 0.7, 0.16], [0.24, 0.62, 1], [0.3, 0.95, 0.42], [0.74, 0.36, 1], [1, 0.4, 0.7], [1, 0.88, 0.6],
];

const smooth = (a: number, b: number, x: number): number => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** Éclat (0..1) d'une gerbe `age` secondes après son tir. */
export function shellGlow(age: number, calm: boolean): number {
  const a = age - SHELL.rise;
  if (a <= 0) return 0;
  return smooth(0, calm ? SHELL.ramp * 2 : SHELL.ramp, a) * (1 - smooth(SHELL.hold, SHELL.end, a));
}

/** Tireur `i` au temps `t` : âge du tir en cours et son numéro. */
export function shellAt(i: number, t: number): { age: number; id: number } {
  const q = t / SHELL.period + i / LAUNCHERS.length;
  const id = Math.floor(q);
  return { age: (q - id) * SHELL.period, id };
}

/** Le tireur `i` participe-t-il ? */
export const launcherOn = (i: number, calm: boolean): boolean => !calm || i % 2 === 0;

/** Progression du soir (0 doré → 1 bleu) et du feu d'artifice (0 → 1), selon l'avancement du meneur en tours. */
export function showPhase(leadLaps: number, laps: number, out: { dusk: number; fire: number }): void {
  out.dusk = smooth(laps - 1.75, laps - 1.02, leadLaps);
  out.fire = smooth(laps - 1, laps - 0.97, leadLaps);
}

/** Hachage entier 0..1 : même valeur sur toutes les machines (le hasard des shaders dépend de la carte graphique). */
function hash(a: number, b: number): number {
  let h = Math.imul(a + 0x9e37, 0x85ebca6b) ^ Math.imul(b + 0x1f3d, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const FIRE_VERTEX = /* glsl */ `
uniform float uPx;
uniform float uGain;
uniform float uCalm;
uniform vec4 uAt[ ${LAUNCHERS.length} ];   // centre, rayon
uniform vec4 uHue[ ${LAUNCHERS.length} ];  // couleur, figure
uniform float uAge[ ${LAUNCHERS.length} ];
attribute vec4 aSpark; // tireur, hasard, rang dans la fusée (0 = étincelle), rang dans le filet
attribute vec3 aHeart;
varying vec4 vC;
void main() {
  int i = int( aSpark.x + 0.5 );
  vec4 at = uAt[ i ];
  vec4 hue = uHue[ i ];
  float age = uAge[ i ];
  float a = age - ${SHELL.rise.toFixed(2)};
  vec3 p = at.xyz;
  float glow = 0.0;
  float size = 2.6;
  if ( aSpark.z > 0.5 ) {
    // fusée qui monte, avec sa traînée
    float u = clamp( ( age - aSpark.z * 0.05 ) / ${SHELL.rise.toFixed(2)}, 0.0, 1.0 );
    p.y = mix( 0.0, at.y, 1.0 - ( 1.0 - u ) * ( 1.0 - u ) );
    p.x += sin( u * 9.0 + aSpark.z ) * 0.3;
    glow = smoothstep( 0.0, 0.3, age ) * ( 1.0 - smoothstep( ${(SHELL.rise * 0.8).toFixed(2)}, ${(SHELL.rise + 0.35).toFixed(2)}, age ) ) * 0.7 * ( 1.0 - aSpark.z / ${(TRAIL + 1).toFixed(1)} );
    size = 1.7;
    hue.rgb = vec3( 1.0, 0.86, 0.6 );
  } else if ( a > 0.0 ) {
    float late = max( 0.0, a - aSpark.w * 0.13 );
    float e = 1.0 - exp( - late * 1.35 );
    vec3 dir = position;
    float r = 0.82 + 0.18 * aSpark.y;
    if ( hue.w > 2.5 ) { dir = aHeart; r = 0.95 + 0.05 * aSpark.y; }                       // cœur
    else if ( hue.w > 1.5 ) { dir = normalize( vec3( dir.x, dir.y * 0.16, dir.z ) + 1e-4 ); } // couronne
    p += dir * at.w * e * r;
    p.y -= ( hue.w > 0.5 && hue.w < 1.5 ? 1.0 : 0.5 ) * late * late;                      // saule : retombe plus
    glow = smoothstep( 0.0, ${SHELL.ramp.toFixed(2)} * ( uCalm > 0.5 ? 2.0 : 1.0 ), a ) * ( 1.0 - smoothstep( ${SHELL.hold.toFixed(2)}, ${SHELL.end.toFixed(2)}, a ) );
    if ( hue.w < 0.5 && aSpark.y > 0.6 ) hue.rgb = mix( hue.rgb, vec3( 1.0, 0.95, 0.82 ), 0.75 ); // cœur clair
    glow *= 1.0 - aSpark.w * 0.27;
    size = 3.2 - 0.15 * a - aSpark.w * 0.55;
  }
  glow *= uGain;
  vC = vec4( hue.rgb, glow );
  vec4 mv = viewMatrix * modelMatrix * vec4( p, 1.0 );
  gl_Position = glow > 0.004 ? projectionMatrix * mv : vec4( 2.0, 2.0, 2.0, 1.0 );
  gl_PointSize = clamp( uPx * size / max( 1.0, - mv.z ), 2.0, 48.0 );
}`;
const FIRE_FRAGMENT = /* glsl */ `
varying vec4 vC;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = 1.0 - min( 1.0, dot( q, q ) * 4.0 );
  gl_FragColor = vec4( mix( vC.rgb, vec3( 1.0 ), d * d * d * 0.18 ) * d * vC.a, 1.0 );
}`;

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = mat3( modelMatrix ) * position;
  vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * vDir, 1.0 );
  gl_Position = p.xyww;
}`;
const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uFog;
uniform float uDusk;
varying vec3 vDir;
void main() {
  vec3 d = normalize( vDir );
  float h = d.y;
  float west = 0.5 - 0.5 * d.x; // le soleil se couche côté −X
  vec3 low = mix( mix( vec3( 0.97, 0.80, 0.60 ), vec3( 1.0, 0.84, 0.55 ), west ), mix( vec3( 0.70, 0.50, 0.62 ), vec3( 0.96, 0.58, 0.42 ), west ), uDusk );
  vec3 mid = mix( vec3( 0.80, 0.80, 0.78 ), mix( vec3( 0.24, 0.26, 0.50 ), vec3( 0.38, 0.30, 0.52 ), west ), uDusk );
  vec3 top = mix( vec3( 0.42, 0.63, 0.82 ), vec3( 0.09, 0.12, 0.30 ), uDusk );
  vec3 c = mix( uFog, low, smoothstep( 0.0, 0.06, h ) );
  c = mix( c, mid, smoothstep( 0.05, mix( 0.34, 0.24, uDusk ), h ) );
  c = mix( c, top, smoothstep( 0.2, 0.75, h ) );
  gl_FragColor = vec4( c, 1.0 );
}`;

export interface HafenSky {
  dome: THREE.Mesh;
  fire: THREE.Points;
  update(raceTime: number, leadLaps: number, laps: number, calm: boolean): void;
}

/** `tints` : matériaux sans brouillard (nuages, horizon peint) teintés avec le soir : doré, puis bleu. */
export function buildHafenSky(fog: number, tints: ReadonlyArray<{ color: THREE.Color; day: number; night: number }>): HafenSky {
  const f = new THREE.Color(fog);
  const srgb = f.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  const uDusk = { value: 0 };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 16, 8),
    new THREE.ShaderMaterial({ uniforms: { uFog: { value: new THREE.Vector3(srgb.r, srgb.g, srgb.b) }, uDusk }, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
  );
  dome.name = 'hafenfest:himmel';
  dome.frustumCulled = false;
  dome.renderOrder = 12; // après la ville : seul le ciel visible est calculé

  const N = LAUNCHERS.length;
  const per = SPARKS * TAIL + TRAIL;
  const n = N * per;
  const pos = new Float32Array(n * 3);
  const spark = new Float32Array(n * 4);
  const heart = new Float32Array(n * 3);
  const rand = mulberry32(1189);
  const luck = Array.from({ length: SPARKS }, rand);
  // entrelacé : traînées d'abord, puis une étincelle de chaque tireur (la qualité basse en garde la moitié)
  for (let i = 0; i < n; i++) {
    const k = Math.floor(i / N);
    const s = k < TRAIL ? -1 : Math.floor((k - TRAIL) / TAIL);
    if (s >= 0) {
      const y = 1 - (2 * (((s * 0.618034) % 1) + 0.002));
      const a = s * 0.754878 * Math.PI * 2;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
      const h = ((s * 0.618034) % 1) * Math.PI * 2;
      const [hx, hy] = [Math.sin(h) ** 3, (13 * Math.cos(h) - 5 * Math.cos(2 * h) - 2 * Math.cos(3 * h) - Math.cos(4 * h)) / 16];
      // le cœur fait face au circuit
      const [lx, lz] = LAUNCHERS[i % N];
      const yaw = Math.atan2((lz < 0 ? 40 : -110) - lx, (lz < 0 ? 0 : 320) - lz);
      heart.set([hx * Math.cos(yaw), hy, -hx * Math.sin(yaw)], i * 3);
    }
    spark.set([i % N, s < 0 ? 0 : luck[s], s < 0 ? k + 1 : 0, s < 0 ? 0 : (k - TRAIL) % TAIL], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSpark', new THREE.BufferAttribute(spark, 4));
  g.setAttribute('aHeart', new THREE.BufferAttribute(heart, 3));
  const uPx = { value: 600 };
  const uGain = { value: 0 };
  const uCalm = { value: 0 };
  const uAt = { value: Array.from({ length: N }, () => new THREE.Vector4()) };
  const uHue = { value: Array.from({ length: N }, () => new THREE.Vector4()) };
  const uAge = { value: new Float32Array(N) };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPx, uGain, uCalm, uAt, uHue, uAge },
    vertexShader: FIRE_VERTEX,
    fragmentShader: FIRE_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const fire = new THREE.Points(g, mat);
  fire.name = 'hafenfest:feuerwerk';
  fire.frustumCulled = false;
  fire.visible = false;
  fire.onBeforeRender = (renderer, _s, camera) => {
    pointScale(uPx, renderer, camera);
    g.setDrawRange(0, renderer.shadowMap.enabled ? n : N * (TRAIL + (SPARKS >> 1) * TAIL));
    mat.uniformsNeedUpdate = true;
  };

  const day = tints.map((t) => new THREE.Color(t.day));
  const night = tints.map((t) => new THREE.Color(t.night));
  const phase = { dusk: 0, fire: 0 };
  let shown = -1;
  const update = (t: number, lead: number, laps: number, calm: boolean): void => {
    showPhase(lead, laps, phase);
    if (phase.dusk !== shown) {
      shown = uDusk.value = phase.dusk;
      for (let i = 0; i < tints.length; i++) tints[i].color.lerpColors(day[i], night[i], shown);
    }
    fire.visible = phase.fire > 0;
    if (!fire.visible) return;
    uGain.value = phase.fire * (calm ? 0.65 : 1);
    uCalm.value = calm ? 1 : 0;
    for (let i = 0; i < N; i++) {
      const q = t / SHELL.period + i / N;
      const id = Math.floor(q);
      uAge.value[i] = launcherOn(i, calm) ? (q - id) * SHELL.period : 0;
      const h = hash(id, i);
      const c = COLORS[(id * 3 + i * 2 + (h > 0.5 ? 1 : 0)) % COLORS.length] ?? COLORS[0];
      const kind = hash(id, i + 40);
      uAt.value[i].set(LAUNCHERS[i][0] + (h - 0.5) * 44, 74 + hash(id, i + 80) * 20, LAUNCHERS[i][1] + (hash(id, i + 120) - 0.5) * 30, 42 + kind * 12);
      uHue.value[i].set(c[0], c[1], c[2], kind < 0.45 ? 0 : kind < 0.7 ? 1 : kind < 0.86 ? 2 : 3);
    }
  };
  update(0, 0, 3, false);
  return { dome, fire, update };
}
