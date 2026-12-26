/**
 * Le Grand Stade — le public : silhouettes en `InstancedMesh`, écharpes des deux clubs, ola qui fait le tour des tribunes.
 * Tout le mouvement est calculé par la carte graphique à partir d'un seul uniforme de temps. Deux modèles : proche
 * (26 triangles, le long de la piste) et lointain (6 triangles). Chaque secteur est coupé en deux moitiés mélangées :
 * `stade:gradins` reste toujours, `stade:foule` disparaît en mode Fluide ; en qualité basse chacune est réduite.
 */
import * as THREE from 'three';
import { createToonMaterial, mulberry32 } from '../../TrackBuilder';
import type { Steps } from '../../../core/steps';
import { blocks, clubAt, HIGH_ROWS, LOW_ROWS, rowD, rowY, type Site } from './bowl';
import { TONE_GLSL, type Lights } from './concert';
import { CLUBS, seenFrom, type Side } from './kit';
import { EXIT_X, LID, PIT_Y, ringPoints, SECRET, secretDistance } from './layout';

interface Fan {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly u: number;
  readonly club: 0 | 1;
}
/** Parties : 0 corps, 1 tête, 2 et 3 moitiés d'écharpe, 4 yeux. */
function fanGeometry(near: boolean, concert: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const part: number[] = [];
  const quad = (p: number, n: readonly [number, number, number], ...v: ReadonlyArray<readonly [number, number, number]>): void => {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      pos.push(...v[i]);
      nor.push(...n);
      part.push(p);
    }
  };
  if (near) {
    const box = (p: number, w: number, d: number, y0: number, y1: number, top: boolean): void => {
      quad(p, [0, 0, 1], [-w, y0, d], [w, y0, d], [w, y1, d], [-w, y1, d]);
      quad(p, [0, 0, -1], [w, y0, -d], [-w, y0, -d], [-w, y1, -d], [w, y1, -d]);
      quad(p, [1, 0, 0], [w, y0, d], [w, y0, -d], [w, y1, -d], [w, y1, d]);
      quad(p, [-1, 0, 0], [-w, y0, -d], [-w, y0, d], [-w, y1, d], [-w, y1, -d]);
      if (top) quad(p, [0, 1, 0], [-w, y1, d], [w, y1, d], [w, y1, -d], [-w, y1, -d]);
    };
    box(0, 0.42, 0.25, 0, 1.4, false);
    box(1, 0.25, 0.23, 1.42, 1.95, true);
    for (const s of [-0.12, 0.12]) quad(4, [0, 0, 1], [s - 0.045, 1.64, 0.24], [s + 0.045, 1.64, 0.24], [s + 0.045, 1.78, 0.24], [s - 0.045, 1.78, 0.24]);
  } else {
    quad(0, [0, 0, 1], [-0.42, 0, 0], [0.42, 0, 0], [0.46, 1.42, 0], [-0.46, 1.42, 0]);
    quad(1, [0, 0, 1], [-0.27, 1.42, 0.02], [0.27, 1.42, 0.02], [0.27, 1.98, 0.02], [-0.27, 1.98, 0.02]);
  }
  if (concert) {
    // 2 : bâton lumineux ; le même rectangle devient un téléphone à bout de bras (deux triangles de moins par personne)
    quad(2, [0, 0, 1], [0.46, 1.5, 0.3], [0.76, 1.5, 0.3], [0.76, 3, 0.3], [0.46, 3, 0.3]);
  } else {
    quad(2, [0, 0, 1], [-0.85, 1.2, 0.28], [0, 1.2, 0.28], [0, 1.56, 0.28], [-0.85, 1.56, 0.28]);
    quad(3, [0, 0, 1], [0, 1.2, 0.28], [0.85, 1.2, 0.28], [0.85, 1.56, 0.28], [0, 1.56, 0.28]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  return g;
}

/** Tours de stade par seconde de la ola. */
const OLA_SPEED = 0.075;
function fanMaterial(time: { value: number }): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFanT = time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uFanT;\nattribute float aPart;\nattribute vec3 iBody;\nattribute vec3 iSkin;\nattribute vec3 iScarf;\nattribute vec3 iFan;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb = aPart < 0.5 ? iBody : aPart < 1.5 ? iSkin : aPart < 2.5 ? iBody * 0.6 + 0.4 : aPart < 3.5 ? iScarf : vec3( 0.05 );')
      // iFan : x = abscisse autour du stade (0..1), y = phase, z = 1 si l'écharpe est brandie
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        `float fw = fract( iFan.x - uFanT * ${OLA_SPEED.toFixed(3)} );`,
        'float ola = smoothstep( 0.0, 0.035, fw ) * ( 1.0 - smoothstep( 0.05, 0.11, fw ) );',
        'float hop = max( 0.0, sin( uFanT * 5.2 + iFan.y * 6.2832 ) );',
        'if ( aPart > 1.5 && aPart < 3.5 ) {',
        '  if ( iFan.z < 0.5 ) transformed = vec3( 0.0, 1.0, 0.0 );',
        '  else transformed.y += 0.62 + ola * 0.7 + 0.12 * sin( uFanT * 3.0 + iFan.y * 9.0 + position.x * 2.0 );',
        '}',
        'transformed.y += ola * 0.95 + hop * 0.16;',
      ].join('\n'));
  };
  mat.customProgramCacheKey = () => 'ek-stade-fans';
  mat.name = 'stade-fans';
  return mat;
}

/**
 * Soir de concert : bâtons et téléphones éclairent par eux-mêmes. `iScarf.x` : rang de couleur du bâton ; `iFan.z` : 0 mains
 * libres, 1 bâton, 2 téléphone. Les bâtons se balancent tous ensemble, une fois toutes les deux noires.
 */
function concertFanMaterial(time: { value: number }, l: Lights): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uFanT = time;
    sh.uniforms.uTone = l.tone;
    sh.uniforms.uBeats = l.beats;
    sh.uniforms.uSway = l.sway;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uFanT;\nuniform float uBeats;\nuniform float uSway;\nattribute float aPart;\nattribute vec3 iBody;\nattribute vec3 iSkin;\nattribute vec3 iScarf;\nattribute vec3 iFan;\nvarying float vLamp;${TONE_GLSL}`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nvLamp = aPart > 1.5 && aPart < 2.5 ? 1.0 : 0.0;\nvColor.rgb = aPart < 0.5 ? iBody : aPart < 1.5 ? iSkin : aPart > 2.5 ? vec3( 0.05 ) : iFan.z > 1.5 ? vec3( 0.82, 0.92, 1.0 ) : ekTone( floor( iScarf.x * 4.0 ) );')
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        `float fw = fract( iFan.x - uFanT * ${OLA_SPEED.toFixed(3)} );`,
        'float ola = smoothstep( 0.0, 0.035, fw ) * ( 1.0 - smoothstep( 0.05, 0.11, fw ) );',
        'if ( aPart > 1.5 && aPart < 2.5 ) {',
        '  if ( iFan.z < 0.5 ) transformed = vec3( 0.0, 1.0, 0.0 );',
        '  else if ( iFan.z > 1.5 ) transformed.xy = vec2( -0.55 + ( position.x - 0.61 ) * 1.35, 2.05 + ( position.y - 1.5 ) * 0.44 );',
        '  else transformed.x += ( position.y - 1.3 ) * 0.55 * uSway * sin( 1.5708 * uBeats + iFan.y * 0.8 );',
        '}',
        'transformed.y += ola * 0.7 + 0.2 * uSway * abs( sin( 1.5708 * ( uBeats + floor( iFan.y * 2.0 ) ) ) );',
      ].join('\n'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLamp;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix( outgoingLight, vColor.rgb, vLamp );\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'ek-stade-fans-concert';
  mat.name = 'stade-fans-concert';
  return mat;
}
/** Tenues de concert : unies, ni clubs ni écharpes. */
const OUTFITS = [0x5b6cc0, 0x8a4fe0, 0xe5404a, 0x18a3b8, 0xf4f1ff, 0xff8a2b, 0x4a4f78, 0xff6fb5];

const SKINS = [0xf0c8a4, 0xd9a37a, 0xa86f4a, 0x7a4b32, 0xf6d7bb];
/** Tenues neutres mêlées aux couleurs des clubs. */
const NEUTRAL = [0xf4f1ff, 0x3c4a86, 0xffd23c, 0xe5404a, 0xbfc6da];
/** Part de la foule gardée en qualité basse (téléphone). */
const LOW_SHARE = 0.45;

export interface Crowds {
  readonly meshes: THREE.InstancedMesh[];
  readonly count: number;
  update(time: number): void;
}

function build(fans: Fan[], geo: THREE.BufferGeometry, mat: THREE.Material, name: string, rand: () => number, concert: boolean): THREE.InstancedMesh {
  const n = fans.length;
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
  const mesh = new THREE.InstancedMesh(g, mat, n);
  mesh.name = name;
  mesh.userData.bankAware = true;
  const byte = (): Uint8Array => new Uint8Array(n * 3);
  const [body, skin, scarf] = [byte(), byte(), byte()];
  const anim = new Float32Array(n * 3);
  const c = new THREE.Color();
  const put = (a: Uint8Array, i: number, hex: number, k = 1): void => {
    c.setHex(hex);
    a[i * 3] = Math.min(255, c.r * 255 * k);
    a[i * 3 + 1] = Math.min(255, c.g * 255 * k);
    a[i * 3 + 2] = Math.min(255, c.b * 255 * k);
  };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const [p, s] = [new THREE.Vector3(), new THREE.Vector3()];
  fans.forEach((f, i) => {
    const k = 1.3 + rand() * 0.25;
    mesh.setMatrixAt(i, m.compose(p.set(f.x, f.y, f.z), q.setFromAxisAngle(up, f.yaw), s.set(k, k, k)));
    const pair = CLUBS[f.club];
    const r = rand();
    put(body, i, r < 0.42 ? pair[0] : r < 0.74 ? pair[1] : NEUTRAL[Math.floor(rand() * NEUTRAL.length)], 0.85 + rand() * 0.2);
    put(skin, i, SKINS[Math.floor(rand() * SKINS.length)]);
    put(scarf, i, r < 0.42 ? pair[1] : pair[0]);
    anim[i * 3] = f.u;
    anim[i * 3 + 1] = rand();
    anim[i * 3 + 2] = rand() < 0.4 ? 1 : 0;
    if (concert) {
      put(body, i, OUTFITS[Math.floor(rand() * OUTFITS.length)], 0.8);
      for (let c = 0; c < 3; c++) {
        body[i * 3 + c] *= 0.3; // salle tamisée : ce sont les lumières qu'on voit
        skin[i * 3 + c] *= 0.42;
      }
      scarf[i * 3] = Math.floor(rand() * 4) * 64 + 20;
      anim[i * 3 + 2] = rand() < 0.6 ? 1 : rand() < 0.4 ? 2 : 0;
    }
  });
  g.setAttribute('iBody', new THREE.InstancedBufferAttribute(body, 3, true));
  g.setAttribute('iSkin', new THREE.InstancedBufferAttribute(skin, 3, true));
  g.setAttribute('iScarf', new THREE.InstancedBufferAttribute(scarf, 3, true));
  g.setAttribute('iFan', new THREE.InstancedBufferAttribute(anim, 3));
  mesh.computeBoundingSphere();
  if (mesh.boundingSphere) mesh.boundingSphere.radius += 3;
  const few = Math.ceil(n * LOW_SHARE);
  const side: Side = name.endsWith(':2') && name.includes('pres') ? 'dehors' : 'dedans';
  mesh.onBeforeRender = (renderer, _s, camera) => {
    mesh.count = !seenFrom(side, camera) ? 0 : renderer.shadowMap.enabled ? n : few;
  };
  return mesh;
}

/** Distance (m) à la piste sous laquelle un spectateur a droit au modèle détaillé. */
const NEAR = 18;

/** `lights` : soir de concert, public à bâtons lumineux réglés sur l'horloge des lumières. */
export function* fanSteps(site: Site, lights?: Lights): Steps<Crowds> {
  const rand = mulberry32(2024);
  const near: Fan[][] = [[], [], []];
  const far: Fan[][] = [[], [], [], []];
  const place = (f: Fan, y: number): void => {
    const r = site.road(f.x, f.z);
    const [lat, dy] = [Math.abs(r.lat), Math.abs(r.y - y)];
    if (lat < NEAR && dy < 13) near[f.u < 0.36 ? 0 : 1].push(f);
    else far[Math.min(3, Math.floor(((f.u + 0.06) % 1) * 4))].push(f);
  };
  for (const tier of [0, 1] as const)
    for (let k = 0; k < (tier === 0 ? LOW_ROWS : HIGH_ROWS); k++) {
      const d = (rowD(tier, k) + rowD(tier, k + 1)) / 2;
      const y = rowY(tier, k);
      // places à intervalle régulier autour du contour
      const pts = ringPoints(d, tier === 0 ? 2.2 : 2.7);
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (rand() < 0.07 || blocks(site, p.x, p.z, y) || blocks(site, p.x, p.z, y + 2.8)) continue;
        // massifs au-dessus des tunnels
        if (tier === 0 && p.nz > 0.9 && y < 9.5 && (Math.abs(p.x - 40) < 15.4 || Math.abs(p.x + 48) < 15.4)) continue;
        place({ x: p.x + (rand() - 0.5) * 0.5, y, z: p.z + (rand() - 0.5) * 0.5, yaw: Math.atan2(-p.nx, -p.nz), u: p.u, club: clubAt(p.u) }, y);
      }
      if (k % 2) yield;
    }
  // public de la boîte à spectacles, sur ses gradins
  for (let k = 0; k < 4; k++)
    for (let x = LID.x0 + 7; x < LID.x1 - 5; x += 2.1) near[1].push({ x: x + rand() * 0.6, y: PIT_Y + 0.6 + k * 0.9, z: -102.4 - k * 3.6, yaw: (rand() - 0.5) * 0.4, u: x / 400, club: x < 18 ? 0 : 1 });
  yield;
  // parvis : files d'attente et promeneurs, tournés vers la piste
  const sp = site.spline;
  const [q, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const start = sp.project(new THREE.Vector3(EXIT_X, 0, 190)).t * sp.length;
  for (let s = start; s < sp.length - 24; s += 1.7)
    for (const side of [-1, 1]) {
      if (Math.sin(s * 0.09 + side) < -0.35 || rand() < 0.25) continue;
      sp.frameAt(s, q, t, r);
      const lat = side * (12.2 + rand() * 1.6);
      const [x, z] = [q.x + r.x * lat, q.z + r.z * lat];
      if (Math.abs(site.road(x, z).lat) < 11.9 || Math.hypot(x + 47.1, z - 333) < 17 || secretDistance(x, z) < SECRET.half + 1.6) continue;
      near[2].push({ x, y: -0.1, z, yaw: Math.atan2(-r.x * side, -r.z * side), u: s / 400, club: s % 60 < 30 ? 0 : 1 });
    }
  for (let i = 0; i < 64; i++) near[2].push({ x: 21 - (i % 32) * 1.5, y: -0.1, z: 193 + (i >= 32 ? 4 : 0) + rand() * 0.5, yaw: Math.PI + (rand() - 0.5), u: i / 300, club: i % 32 < 16 ? 0 : 1 });
  yield;
  const time = { value: 0 };
  const night = lights !== undefined;
  const mat = lights ? concertFanMaterial(time, lights) : fanMaterial(time);
  const [hi, lo] = [fanGeometry(true, night), fanGeometry(false, night)];
  const meshes: THREE.InstancedMesh[] = [];
  const shuffle = (list: Fan[]): Fan[] => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  let count = 0;
  for (const [groups, geo, tag] of [[near, hi, 'pres'], [far, lo, 'loin']] as const)
    for (let g = 0; g < groups.length; g++) {
      const list = shuffle(groups[g]);
      count += list.length;
      const half = Math.ceil(list.length / 2);
      if (half) meshes.push(build(list.slice(0, half), geo, mat, `stade:gradins:${tag}:${g}`, rand, night));
      if (list.length > half) meshes.push(build(list.slice(half), geo, mat, `stade:foule:${tag}:${g}`, rand, night));
      yield;
    }
  return { meshes, count, update: (t) => void (time.value = t) };
}
