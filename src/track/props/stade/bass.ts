/**
 * Soir de concert — vagues de basses. Quatre murs d'enceintes, un front rond qui roule à BASS_SPEED et traverse la route sur
 * un temps du morceau ; tout est fonction du temps de course. Le dessin (anneaux au sol, front en relief) est un seul
 * maillage posé sur la route, animé par la carte graphique ; il reste affiché en mode Fluide : c'est une information de jeu.
 */
import * as THREE from 'three';
import type { BassWave, TrackBass } from '../../../core/types';
import { BASS_CALM_START, BASS_PERIOD, BASS_SPEED, BASS_WARN } from '../../../physics/tuning';
import type { BuiltTrack } from '../../TrackBuilder';
import { ROAD_HALF_WIDTH, type XZ } from './layout';

/** Source, portion de route (points de la ligne centrale), instant du cycle (s) où le front passe au milieu de la route. */
interface Site {
  readonly at: XZ;
  readonly from: XZ;
  readonly to: XZ;
  readonly beat: number;
  /** Le front est aussi dessiné sur la pelouse, de l'enceinte à la route. */
  readonly lawn: boolean;
}
export const BASS_SITES: readonly Site[] = [
  { at: [17.5, 88], from: [40, 96], to: [18, 65.5], beat: 2.5, lawn: true }, // premier virage de la pelouse
  { at: [22, -62], from: [-5, -56], to: [49, -56], beat: 0.5, lawn: false }, // demi-tour sous la scène
  { at: [20, -135], from: [34, -150], to: [8, -150], beat: 1.5, lawn: false }, // coursive haute
  { at: [-29, 58], from: [-51, 47], to: [-43, 71], beat: 3.5, lawn: true }, // slalom ouest
];

export interface Bass extends TrackBass {
  readonly waves: BassWave[];
  readonly mesh: THREE.Mesh;
  /** État des vagues au temps `time` ; `on` faux : aucune. */
  step(time: number, on: boolean): void;
  /** Recopie l'état dans le dessin. */
  draw(): void;
  /** Gonflement (0..1) de l'enceinte `i`. */
  push(i: number): number;
}

export function createBass(track: BuiltTrack): Bass {
  const sp = track.spline;
  const v = new THREE.Vector3();
  const [p, t, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const pos: number[] = [];
  const dat: number[] = [];
  const mid: number[] = [];
  const waves = BASS_SITES.map((site, i): BassWave => {
    const [s0, s1] = [site.from, site.to].map((q) => sp.project(v.set(q[0], 0, q[1])).t * sp.length);
    const n = Math.ceil((s1 - s0) / 2);
    const m = 12;
    let [near, far, sum] = [Infinity, 0, 0];
    const grid: number[][] = [];
    for (let a = 0; a <= n; a++) {
      const s = s0 + ((s1 - s0) * a) / n;
      sp.frameAt(s, p, t, r);
      sum += Math.hypot(p.x - site.at[0], p.z - site.at[1]);
      const row: number[] = [];
      for (let b = 0; b <= m; b++) {
        const lat = -ROAD_HALF_WIDTH + (2 * ROAD_HALF_WIDTH * b) / m;
        const [x, z] = [p.x + r.x * lat, p.z + r.z * lat];
        const d = Math.hypot(x - site.at[0], z - site.at[1]);
        near = Math.min(near, d);
        far = Math.max(far, d);
        row.push(x, sp.surfaceY(s, lat) + 0.06, z, d);
      }
      grid.push(row);
    }
    mid.push(sum / (n + 1));
    const quad = (g: number[][], a: number, b: number): void => {
      for (const [da, db] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const [row, k] = [g[a + da], (b + db) * 4];
        pos.push(row[k], row[k + 1], row[k + 2]);
        dat.push(row[k + 3], i);
      }
    };
    for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) quad(grid, a, b);
    if (site.lawn) {
      // éventail sur le gazon, de l'enceinte au bord de la route
      const fan: number[][] = [];
      for (let a = 0; a <= n; a++) {
        const k = (m * 4) * (grid[a][3] < grid[a][m * 4 + 3] ? 0 : 1);
        const [x, z, d] = [grid[a][k], grid[a][k + 2], grid[a][k + 3]];
        const row: number[] = [];
        for (let b = 0; b <= 6; b++) {
          const u = 0.24 + (0.76 * b) / 6;
          row.push(site.at[0] + (x - site.at[0]) * u, 0.05, site.at[1] + (z - site.at[1]) * u, d * u);
        }
        fan.push(row);
      }
      for (let a = 0; a < n; a++) for (let b = 0; b < 6; b++) quad(fan, a, b);
    }
    return { x: site.at[0], z: site.at[1], from: s0 / sp.length, to: s1 / sp.length, near, far, front: -1, warn: 0, count: -1 };
  });

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aBass', new THREE.Float32BufferAttribute(dat, 2));
  const front = { value: new THREE.Vector4() };
  const warn = { value: new THREE.Vector4() };
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBassF = front;
    sh.uniforms.uBassW = warn;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uBassF;\nuniform vec4 uBassW;\nattribute vec2 aBass;\nvarying float vBassD;\nvarying float vBassF;\nvarying float vBassW;')
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'int bi = int( aBass.y + 0.5 );',
        'vBassD = aBass.x; vBassF = uBassF[ bi ]; vBassW = uBassW[ bi ];',
        'if ( vBassF >= 0.0 ) { float be = ( aBass.x - vBassF ) / 1.5; transformed.y += 0.75 * exp( - be * be ); }',
      ].join('\n'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBassD;\nvarying float vBassF;\nvarying float vBassW;')
      .replace('#include <opaque_fragment>', [
        // annonce : anneaux posés au sol, allumés de l'enceinte vers la route ; passage : une bande vive et son sillage
        'float bRing = smoothstep( 0.62, 0.8, abs( fract( vBassD / 5.0 ) - 0.5 ) * 2.0 );',
        `float bLit = vBassW <= 0.0 ? 0.0 : smoothstep( 0.0, 6.0, vBassW * 46.0 - vBassD );`,
        'if ( vBassF >= 0.0 ) bLit *= step( vBassF, vBassD );',
        'float bAlpha = bLit * ( 0.16 + 0.5 * bRing );',
        'vec3 bCol = mix( vec3( 1.0, 0.24, 0.66 ), vec3( 0.32, 0.9, 1.0 ), bRing );',
        'if ( vBassF >= 0.0 ) {',
        '  float be = vBassD - vBassF;',
        '  float bBand = 1.0 - smoothstep( 0.9, 1.7, abs( be ) );',
        '  float bWake = be < 0.0 ? 0.4 * exp( be * 0.35 ) : 0.0;',
        '  bCol = mix( mix( bCol, vec3( 1.0, 0.35, 0.72 ), step( be, 0.0 ) ), mix( vec3( 1.0, 0.3, 0.7 ), vec3( 1.0, 0.97, 0.85 ), smoothstep( 0.2, 0.9, bBand ) ), bBand );',
        '  bAlpha = max( max( bAlpha, bWake ), 0.92 * bBand );',
        '}',
        'outgoingLight = bCol; diffuseColor.a = bAlpha;',
        '#include <opaque_fragment>',
      ].join('\n'));
  };
  mat.customProgramCacheKey = () => 'ek-stade-basses';
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'stade:basses';
  mesh.userData.bankAware = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;

  const clear = (w: BassWave): void => {
    w.front = w.count = -1;
    w.warn = 0;
  };
  return {
    waves,
    mesh,
    step: (time, on) => {
      for (let i = 0; i < waves.length; i++) {
        const w = waves[i];
        const reach = (w.near - mid[i]) / BASS_SPEED; // bord de route atteint, avant le milieu (négatif)
        // vague courante : la dernière dont l'annonce a commencé
        const n = Math.floor((time - BASS_SITES[i].beat - reach + BASS_WARN) / BASS_PERIOD);
        const hit = n * BASS_PERIOD + BASS_SITES[i].beat;
        const u = time - hit;
        const f = mid[i] + u * BASS_SPEED;
        if (!on || hit + reach - BASS_WARN < BASS_CALM_START || f > w.far + 2) {
          clear(w);
          continue;
        }
        w.count = n;
        w.front = f;
        w.warn = Math.min(1, (u - reach + BASS_WARN) / BASS_WARN);
        if (f < 0) w.front = -1;
      }
    },
    draw: () => {
      let live = false;
      for (let i = 0; i < waves.length; i++) {
        front.value.setComponent(i, waves[i].front);
        warn.value.setComponent(i, waves[i].warn);
        live ||= waves[i].warn > 0;
      }
      mesh.visible = live;
    },
    push: (i) => {
      const f = waves[i].front;
      return f >= 0 && f < 14 ? 1 - f / 14 : waves[i].warn > 0 && f < 0 ? 0.25 * waves[i].warn : 0;
    },
  };
}
