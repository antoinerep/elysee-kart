/**
 * Berlin, nuit du 9 novembre 1989 — tout ce qui brille et tout ce qui flotte, en UN nuage de points : halos des lampes,
 * cierges magiques, étoiles, haleine et fumées, éclats du Mur, feu d'artifice du dernier tour. Mouvement calculé dans le
 * vertex shader à partir du temps de course ; variations lentes, aucun clignotement. `lampPools` : lumière au sol.
 * `glowOwn` : un matériau existant garde un peu de ses couleurs dans la nuit.
 */
import * as THREE from 'three';

export const SPARK = { halo: 0, cierge: 1, etoile: 2, fumee: 3, artifice: 4, eclat: 5 } as const;

/** Feu d'artifice : durée (s) d'un bouquet, chute (m/s²). */
export const SHELL = { life: 4.6, fall: 2.2 } as const;

const VERT = /* glsl */ `
attribute vec3 aCoul;
attribute vec4 aLum;  // genre, taille (m), phase, 1 = masqué en qualité basse
attribute vec4 aVa;   // vitesse (m/s) ou direction, période (s)
uniform float uT;
uniform float uFin;
uniform float uEchelle;
uniform float uBasse;
varying vec3 vCoul;
varying float vForce;
varying float vTour;
flat varying float vGenre;
void main() {
  vec3 p = position;
  float genre = aLum.x;
  float size = aLum.y;
  float t = uT + aLum.z * 37.0;
  float far = 1.0;
  vForce = 1.0;
  vTour = t;
  if ( genre < 0.5 ) vForce = 0.94 + 0.06 * sin( t * 2.1 );
  else if ( genre < 1.5 ) p.y += 0.04 * sin( t * 1.6 );
  else if ( genre < 2.5 ) { vForce = 0.75 + 0.2 * sin( t * 0.7 ); far = 0.0; }
  else if ( genre < 3.5 ) { // bouffée : monte, grandit, s'efface
    float f = fract( t / aVa.w );
    p += aVa.xyz * f * aVa.w;
    size *= 0.4 + 1.1 * f;
    vForce = 0.42 * smoothstep( 0.0, 0.12, f ) * ( 1.0 - f );
  } else if ( genre < 4.5 ) { // gerbe
    float k = uT / aVa.w + aLum.z;
    float s = fract( k ) * aVa.w;
    float e = ( 1.0 - exp( - 1.5 * s ) ) / 1.5;
    p += aVa.xyz * e - vec3( 0.0, ${(SHELL.fall / 2).toFixed(2)} * s * s, 0.0 );
    vForce = uFin * smoothstep( 0.0, 0.25, s ) * ( 1.0 - smoothstep( ${(SHELL.life * 0.45).toFixed(2)}, ${(SHELL.life * 0.85).toFixed(2)}, s ) );
    far = 0.0;
  } else { // éclat : saute du Mur et retombe
    float s = min( fract( uT / aVa.w + aLum.z ) * aVa.w, 0.75 );
    p += aVa.xyz * s - vec3( 0.0, 4.9 * s * s, 0.0 );
    vForce = 1.0 - step( 0.74, s );
  }
  vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  float d = max( - mv.z, 0.01 );
  float s = size * uEchelle / d;
  vCoul = aCoul;
  vGenre = genre;
  vForce *= mix( 1.0, clamp( s / 3.0, 0.3, 1.0 ) * ( 1.0 - 0.7 * smoothstep( 120.0, 480.0, d ) ), far ) * smoothstep( 1.0, 3.5, d );
  gl_PointSize = clamp( s, genre > 2.5 && genre < 3.5 ? 1.0 : 2.0, 150.0 );
  gl_Position = projectionMatrix * vec4( mv.xyz * ( 1.0 - min( 0.4 / d, 0.4 ) ), 1.0 );
  if ( vForce < 0.004 || uBasse * aLum.w > 0.5 ) gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 );
}`;

const FRAG = /* glsl */ `
varying vec3 vCoul;
varying float vForce;
varying float vTour;
flat varying float vGenre;
void main() {
  vec2 p = ( gl_PointCoord - 0.5 ) * 2.0;
  float r = length( p );
  float halo = max( 0.0, 1.0 - r );
  if ( vGenre > 4.5 ) { // éclat de béton peint
    if ( max( abs( p.x ), abs( p.y ) ) > 0.7 || vForce < 0.02 ) discard;
    gl_FragColor = vec4( vCoul * 0.8, 1.0 );
    return;
  }
  if ( vGenre > 2.5 && vGenre < 3.5 ) {
    float a = halo * halo * ( 3.0 - 2.0 * halo ) * vForce;
    if ( a < 0.004 ) discard;
    gl_FragColor = vec4( vCoul * a, a );
    return;
  }
  vec3 c;
  if ( vGenre < 0.5 ) c = vCoul * halo * halo * 0.55 + mix( vCoul, vec3( 1.0 ), 0.55 ) * smoothstep( 0.24, 0.1, r );
  else if ( vGenre < 1.5 ) { // cierge magique : branches qui tournent doucement
    float a = atan( p.y, p.x );
    float ray = pow( abs( cos( a * 4.0 + vTour * 0.8 ) ), 14.0 ) * ( 0.55 + 0.45 * sin( a * 3.0 + vTour * 2.0 ) ) + pow( abs( cos( a * 3.0 - vTour * 0.6 ) ), 18.0 ) * 0.7;
    c = vCoul * ( halo * halo * 0.6 + ray * halo * 1.1 ) + vec3( 1.0, 0.97, 0.88 ) * smoothstep( 0.2, 0.06, r );
  } else c = vCoul * halo * halo + vec3( 0.8 ) * smoothstep( 0.35, 0.1, r );
  c *= vForce;
  if ( max( c.r, max( c.g, c.b ) ) < 0.008 ) discard;
  gl_FragColor = vec4( c, 0.0 ); // alpha prémultiplié : la lumière s'ajoute
}`;

const _vp = new THREE.Vector4();

export class SparkField {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly lum: number[] = [];
  private readonly go: number[] = [];
  readonly counts = [0, 0, 0, 0, 0, 0];

  add(kind: number, x: number, y: number, z: number, size: number, color: number, phase: number, rare = false, go: readonly [number, number, number, number] = [0, 0, 0, 1]): void {
    this.pos.push(x, y, z);
    this.col.push((color >> 16) & 255, (color >> 8) & 255, color & 255);
    this.lum.push(kind, size, phase, rare ? 1 : 0);
    this.go.push(...go);
    this.counts[kind]++;
  }

  /** Bouquet de `n` étincelles à (x, y, z), tiré à la fraction `phase` de sa période. */
  shell(x: number, y: number, z: number, n: number, speed: number, color: number, phase: number, period: number, rand: () => number): void {
    for (let i = 0; i < n; i++) {
      const u = rand() * 2 - 1;
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const v = speed * (0.85 + rand() * 0.2);
      this.add(SPARK.artifice, x, y, z, 2.6, i % 5 ? color : 0xfff3d0, phase, i % 2 === 1, [Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, period]);
    }
  }

  build(name: string, uT: { value: number }, uFin: { value: number }): THREE.Points {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aCoul', new THREE.BufferAttribute(new Uint8Array(this.col), 3, true));
    g.setAttribute('aLum', new THREE.Float32BufferAttribute(this.lum, 4));
    g.setAttribute('aVa', new THREE.Float32BufferAttribute(this.go, 4));
    const uniforms = { uT, uFin, uEchelle: { value: 600 }, uBasse: { value: 0 } };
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
    pts.name = name;
    pts.frustumCulled = false; // tout autour du circuit
    pts.renderOrder = 12;
    pts.onBeforeRender = (renderer, _scene, camera) => {
      // hauteur de la vue en cours : juste aussi en écran partagé
      uniforms.uEchelle.value = renderer.getCurrentViewport(_vp).w * 0.5 * camera.projectionMatrix.elements[5];
      uniforms.uBasse.value = renderer.shadowMap.enabled ? 0 : 1;
      mat.uniformsNeedUpdate = true;
    };
    return pts;
  }
}

export interface Pool {
  x: number;
  y: number;
  z: number;
  r: number;
  color: number;
}

const additive = (more: THREE.MeshBasicMaterialParameters = {}): THREE.MeshBasicMaterial =>
  new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...more });

/** Nappes de lumière au sol, dégradées jusqu'au noir. Un draw call. */
export function lampPools(name: string, pools: readonly Pool[]): THREE.InstancedMesh {
  const n = 14;
  const pos: number[] = [];
  const col: number[] = [];
  for (let k = 0; k < n; k++) {
    const [a, b] = [(k / n) * Math.PI * 2, ((k + 1) / n) * Math.PI * 2];
    pos.push(0, 0, 0, Math.cos(b), 0, Math.sin(b), Math.cos(a), 0, Math.sin(a));
    col.push(1, 1, 1, 0, 0, 0, 0, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.InstancedMesh(g, additive(), pools.length);
  mesh.name = name;
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  pools.forEach((p, i) => {
    mesh.setMatrixAt(i, m.makeScale(p.r, 1, p.r).setPosition(p.x, p.y, p.z));
    mesh.setColorAt(i, c.setHex(p.color));
  });
  mesh.computeBoundingSphere();
  mesh.renderOrder = 8;
  return mesh;
}

export interface Door {
  x: number;
  z: number;
  /** Cap de la lumière, vers la piste. */
  yaw: number;
  /** Largeur (m). */
  w: number;
}

/**
 * Vague de lumière des pans qui s'écartent : éventail au sol parcouru une fois par un front lumineux, et rayons au-dessus
 * de l'ouverture. `uOpen` : ouverture (0 à 1) de chaque porte. Un maillage, invisible tant que tout est fermé.
 */
export function lightWave(name: string, doors: readonly Door[], uOpen: { value: number[] }): THREE.Mesh {
  const pos: number[] = [];
  const go: number[] = [];
  const REACH = 34;
  doors.forEach((d, i) => {
    const [fx, fz] = [Math.sin(d.yaw), Math.cos(d.yaw)];
    const [rx, rz] = [fz, -fx];
    const put = (u: number, y: number, f: number, k: number, ray: number): void => {
      pos.push(d.x + fx * f + rx * u, y, d.z + fz * f + rz * u);
      go.push(i, k, Math.abs(ray), ray < 0 ? 1 : 0);
    };
    const quad = (a: readonly number[], b: readonly number[], c: readonly number[], e: readonly number[]): void => {
      for (const v of [a, b, c, a, c, e]) put(v[0], v[1], v[2], v[3], v[4]);
    };
    // éventail au sol
    const [N, M] = [8, 8];
    const at = (j: number, q: number): readonly number[] => {
      const k = q / M;
      const s = (j / N) * 2 - 1;
      return [s * (d.w / 2 + k * REACH * 0.55), 0.09, k * REACH * (1 - 0.18 * s * s), k, Math.abs(s)];
    };
    for (let j = 0; j < N; j++) for (let q = 0; q < M; q++) quad(at(j, q), at(j + 1, q), at(j + 1, q + 1), at(j, q + 1));
    // rayons dressés dans l'ouverture
    for (const [s, w, tilt] of [[-0.75, 1.5, -5], [-0.3, 2, -2], [0.12, 1.4, 0.6], [0.45, 2.2, 3], [0.85, 1.3, 6.5]]) {
      const u = (s * d.w) / 2;
      quad([u - w * 0.3, 0, -0.4, 0, -0.01], [u + w * 0.3, 0, -0.4, 0, -0.01], [u + tilt + w, 17, 3, 1, -0.01], [u + tilt - w, 17, 3, 1, -0.01]);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aGo', new THREE.Float32BufferAttribute(go, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uOpen },
    vertexShader: /* glsl */ `
attribute vec4 aGo; // porte, éloignement, bord, 1 = rayon dressé
uniform float uOpen[ ${doors.length} ];
varying vec3 vK;
varying float vO;
void main() {
  vK = aGo.yzw;
  vO = uOpen[ int( aGo.x + 0.5 ) ];
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}`,
    fragmentShader: /* glsl */ `
varying vec3 vK;
varying float vO;
void main() {
  float k = vK.x;
  float f;
  if ( vK.z > 0.5 ) f = 0.42 * ( 1.0 - k ) * vO;
  else {
    float front = vO * 1.5 - 0.15; // le front dépasse l'éventail quand tout est ouvert
    float crest = exp( - 40.0 * ( k - front ) * ( k - front ) );
    f = ( crest * 0.6 + 0.4 * smoothstep( front, front - 0.25, k ) ) * ( 1.0 - k ) * ( 1.0 - vK.y * vK.y );
  }
  gl_FragColor = vec4( vec3( 1.0, 0.8, 0.48 ) * f, 1.0 );
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = name;
  mesh.renderOrder = 9;
  return mesh;
}

/**
 * Le matériau rend une part de ses propres couleurs, teintée par la lumière des lampes. `map` : part (1 − alpha) des
 * pixels peints à demi transparents (fenêtres, enseignes, dessins du Mur). `up` : projecteurs au pied, plus faibles en haut.
 */
export function glowOwn(mat: THREE.MeshToonMaterial, key: string, own: readonly [number, number, number], opts: { map?: number; up?: number } = {}): void {
  const v = (a: readonly number[]): string => `vec3( ${a.map((n) => n.toFixed(3)).join(', ')} )`;
  mat.onBeforeCompile = (sh) => {
    if (opts.up) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vEkY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEkY = ( modelMatrix * vec4( transformed, 1.0 ) ).y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEkY;');
    }
    const lit = [
      '#include <emissivemap_fragment>',
      `totalEmissiveRadiance += diffuseColor.rgb * ${v(own)}${opts.up ? ` * mix( 1.0, ${opts.up.toFixed(2)}, smoothstep( 2.0, 34.0, vEkY ) )` : ''};`,
      opts.map ? `#ifdef USE_MAP\ntotalEmissiveRadiance += diffuseColor.rgb * ( 1.0 - min( sampledDiffuseColor.a, 1.0 ) ) * ${opts.map.toFixed(2)};\n#endif` : '',
    ].join('\n');
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', lit);
  };
  mat.customProgramCacheKey = () => `ek-nuit89-${key}`;
}
