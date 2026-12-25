/**
 * Repas présidentiel, « Le dessert » — la pièce montée géante : elle penche et oscille sans jamais tomber (cisaillement calculé dans le
 * vertex shader, fonction pure du temps de course), avec ses bougies d'étincelles. Ses reflets dans les miroirs des murs sud et ouest sont des
 * instances aplaties : aucun draw call de plus.
 */
import * as THREE from 'three';
import { GeometryBatch, createToonMaterial, mulberry32 } from '../../TrackBuilder';
import { REP } from './kit';
import { REPAS } from './layout';
import { CAKE_SITE, SOUTH_MIRROR, WEST_MIRROR } from './dessertSite';
import { SWEET, ball, drum, half, macaron, put, rosette, strawberry } from './dessertDishes';

/** Déport du sommet (m) : penché en permanence, oscillation ; au dernier tour il s'y ajoute `fin`. */
export const LEAN = { rest: 8, sway: 4, fin: 10, side: 2 } as const;
/** Déport maximal du sommet (m), jamais dépassé. */
export const LEAN_MAX = LEAN.rest + LEAN.sway + LEAN.fin + LEAN.side;
/** Sens dans lequel elle penche : vers la ligne de départ. */
const DIR = [-0.62, -0.785] as const;
const POWER = 1.5;
const BEND = /* glsl */ `
vec2 dessertBend( float y ) { return uLean * pow( clamp( y / ${CAKE_SITE.h.toFixed(1)}, 0.0, 1.2 ), ${POWER.toFixed(1)} ); }
`;

/** Déport (x, z) du sommet à l'instant `time` ; `fin` 0 à 1 au dernier tour ; `calm` : 1, ou moins en mouvements réduits. */
export function leanAt(time: number, fin: number, calm: number, out: THREE.Vector2): THREE.Vector2 {
  const a = LEAN.rest + LEAN.fin * fin + LEAN.sway * calm * Math.sin(time * 0.85);
  const b = LEAN.side * calm * Math.sin(time * 0.57 + 1);
  return out.set(DIR[0] * a - DIR[1] * b, DIR[1] * a + DIR[0] * b);
}

interface Tier {
  y: number;
  r: number;
  h: number;
  color: number;
  icing: number;
}
const TIERS: readonly Tier[] = [
  { y: 0.8, r: CAKE_SITE.base, h: 13, color: 0xfff6ee, icing: SWEET.pink },
  { y: 13.8, r: 13.6, h: 12, color: SWEET.pinkPale, icing: SWEET.cream },
  { y: 25.8, r: 11, h: 11.5, color: SWEET.chocoLight, icing: SWEET.cream },
  { y: 37.3, r: 8.6, h: 11, color: 0x9fe0c4, icing: SWEET.pink },
  { y: 48.3, r: 6.4, h: 9.5, color: SWEET.lemon, icing: SWEET.cream },
];
/** Bougies posées sur les étages : flamme (repère du gâteau). */
const WICKS: THREE.Vector3[] = [];
TIERS.forEach((t, i) => {
  if (i === 0) return;
  const below = TIERS[i - 1];
  const q = (below.r + t.r) / 2 + 0.2;
  for (let k = 0; k < 4; k++) {
    const a = k * (Math.PI / 2) + i * 0.8;
    WICKS.push(new THREE.Vector3(Math.cos(a) * q, below.y + below.h + 7.4, Math.sin(a) * q));
  }
});
const SUMMIT = new THREE.Vector3(0, CAKE_SITE.h + 6.2, 0);

function cakeGeometry(): THREE.BufferGeometry {
  const b = new GeometryBatch();
  put(b, drum(CAKE_SITE.r, CAKE_SITE.r - 1.2, 0.8, 28), REP.silver, 0, 0.4, 0);
  put(b, new THREE.TorusGeometry(CAKE_SITE.r - 0.3, 0.45, 3, 24), REP.gold, 0, 0.8, 0, Math.PI / 2);
  TIERS.forEach((t, i) => {
    const top = t.y + t.h;
    put(b, drum(t.r * 0.985, t.r, t.h, 20, true), t.color, 0, t.y + t.h / 2, 0);
    put(b, drum(t.r + 0.25, t.r + 0.25, 1.5, 20), t.icing, 0, top - 0.6, 0);
    // glaçage qui coule
    const n = Math.round(t.r * 1.1);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const l = 2 + 3.4 * Math.abs(Math.sin(k * 2.3 + i));
      put(b, new THREE.ConeGeometry(t.r * 0.13, l + 2.4, 5, 1, true), t.icing, Math.cos(a) * t.r, top - 1 - l / 2, Math.sin(a) * t.r, Math.PI);
    }
    // pied d'étage : perles de crème ou macarons
    const m = Math.round(t.r * 1.5);
    for (let k = 0; k < m; k++) {
      const a = (k / m) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * (t.r + 0.5), Math.sin(a) * (t.r + 0.5)];
      if (i % 2) {
        if (k % 2 === 0) put(b, drum(1.5, 1.5, 1.1, 8), [SWEET.pistachio, SWEET.lilac, SWEET.lemon][(k / 2) % 3], x, t.y + 1.6, z, Math.PI / 2, Math.PI / 2 - a, 0);
      } else put(b, half(1.15, 6, 2), SWEET.cream, x, t.y, z);
    }
  });
  // fraises sur le premier étage, roses de crème sur le troisième
  for (let k = 0; k < 14; k++) if (k % 7) strawberry(b, Math.cos(k * 0.449) * 15.2, 13.8, Math.sin(k * 0.449) * 15.2, 1.2);
  for (let k = 0; k < 8; k++) rosette(b, Math.cos(k * 0.785) * 9.8, 37.3, Math.sin(k * 0.785) * 9.8, 1);
  // choux au caramel jusqu'en haut
  const y0 = 57.8;
  const rows = 9;
  put(b, new THREE.ConeGeometry(4.8, CAKE_SITE.h - y0, 10), SWEET.caramel, 0, (y0 + CAKE_SITE.h) / 2, 0);
  for (let i = 0; i < rows; i++) {
    const r = 5 * (1 - i / rows) + 0.35;
    const n = Math.max(3, Math.round(r * 2.1));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + i * 0.5;
      put(b, ball(1.5, 5, 4), (k + i) % 4 ? REP.choux : SWEET.pinkPale, Math.cos(a) * r, y0 + 1.2 + (i * (CAKE_SITE.h - y0 - 1.5)) / rows, Math.sin(a) * r);
    }
  }
  macaron(b, 0, CAKE_SITE.h - 1.4, 0, 2.7, SWEET.pink);
  // bougies rayées et flammes
  const candle = (x: number, y: number, z: number, h: number, r: number): void => {
    for (let i = 0; i < 3; i++) put(b, drum(r, r, h / 3, 5, i < 2), i % 2 ? SWEET.pink : 0xffffff, x, y - h + (h * (i + 0.5)) / 3, z);
    put(b, new THREE.OctahedronGeometry(r * 1.5, 0), REP.flame, x, y + r * 1.4, z, 0, 0, 0, 0.8, 1.7, 0.8);
  };
  for (const w of WICKS) candle(w.x, w.y - 0.6, w.z, 6.4, 0.55);
  candle(0, SUMMIT.y - 0.6, 0, 6, 0.75);
  return b.build();
}

const SPARK_HEAD = /* glsl */ `
#include <common>
attribute vec4 iA; // départ de l'étincelle, graine
attribute vec4 iB; // direction, cadence
uniform float uT;
uniform float uFin;
uniform vec2 uLean;
${BEND}`;
const SPARK_MOVE = /* glsl */ `
float age = fract( uT * iB.w + iA.w );
float reach = mix( 5.0, 9.5, uFin );
vec3 q = iA.xyz + iB.xyz * reach * ( 1.0 - ( 1.0 - age ) * ( 1.0 - age ) );
q.y -= 4.5 * age * age;
q.xz += dessertBend( iA.y );
float sz = ( 1.0 - age ) * smoothstep( 0.0, 0.08, age ) * mix( 0.85, 1.25, uFin );
float turn = iA.w * 40.0 + age * 3.0;
vec2 f = mat2( cos( turn ), sin( turn ), - sin( turn ), cos( turn ) ) * position.xy * sz;
vec4 mvPosition = modelViewMatrix * vec4( q, 1.0 );
mvPosition.xy += f;
gl_Position = projectionMatrix * mvPosition;
`;
/** Étincelles par bougie, au sommet ; part dessinée avant le dernier tour, en qualité basse, en mouvements réduits. */
const SPARKS = { wick: 9, summit: 46, calmShare: 0.6, low: 0.4, reduced: 0.35 } as const;

export class Cake {
  /** Instance 0 : la pièce montée ; 1 et 2 : ses reflets. */
  readonly mesh: THREE.InstancedMesh;
  readonly sparks: THREE.InstancedMesh;
  readonly lean = new THREE.Vector2();
  private readonly uLean = { value: this.lean };
  private readonly uT = { value: 0 };
  private readonly uFin = { value: 0 };
  private calm = 1;

  constructor() {
    const mat = createToonMaterial({ vertexColors: true });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uLean = this.uLean;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform vec2 uLean;\n${BEND}`).replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz += dessertBend( position.y );');
    };
    mat.customProgramCacheKey = () => 'ek-repas-piece-montee';
    this.mesh = new THREE.InstancedMesh(cakeGeometry(), mat, 3);
    this.mesh.name = 'repas:dessert:piece-montee';
    this.mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(CAKE_SITE.x, 0, CAKE_SITE.z));
    this.mesh.setMatrixAt(1, new THREE.Matrix4().makeScale(1.2, 1.2, 0.04).setPosition(SOUTH_MIRROR.x, SOUTH_MIRROR.y0 + 1, REPAS.hallZ1 - 5));
    this.mesh.setMatrixAt(2, new THREE.Matrix4().makeRotationY(Math.PI / 2).scale(new THREE.Vector3(1.2, 1.2, 0.04)).setPosition(-REPAS.hallX + 8.5, WEST_MIRROR.y0 + 1, WEST_MIRROR.z));
    this.mesh.frustumCulled = false; // instances aux deux bouts de la salle
    this.mesh.userData.bankAware = true;

    const n = WICKS.length * SPARKS.wick + SPARKS.summit;
    const rand = mulberry32(1407);
    const list: { a: number[]; b: number[] }[] = [];
    const emit = (o: THREE.Vector3, count: number, k: number): void => {
      for (let i = 0; i < count; i++) {
        const w = rand() * 6.283;
        const up = 0.35 + rand() * 0.65;
        const out = Math.sqrt(1 - up * up);
        list.push({ a: [o.x, o.y + 0.8, o.z, rand()], b: [Math.cos(w) * out * k, up * k, Math.sin(w) * out * k, 0.8 + rand() * 0.6] });
      }
    };
    for (const w of WICKS) emit(w, SPARKS.wick, 0.75);
    emit(SUMMIT, SPARKS.summit, 1.5);
    // mélangées : une partie seulement est dessinée quand il faut alléger
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    const geo = new THREE.CircleGeometry(0.8, 4);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    const smat = new THREE.MeshBasicMaterial({ fog: false });
    smat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: this.uT, uFin: this.uFin, uLean: this.uLean });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', SPARK_HEAD).replace('#include <project_vertex>', SPARK_MOVE);
    };
    smat.customProgramCacheKey = () => 'ek-repas-etincelles';
    const sparks = new THREE.InstancedMesh(geo, smat, n);
    const I = new THREE.Matrix4();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      sparks.setMatrixAt(i, I);
      sparks.setColorAt(i, c.setHex([0xfff3b0, 0xffd24a, 0xffffff, 0xff9ec4][i % 4]));
    }
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.a)), 4));
    geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.b)), 4));
    sparks.name = 'repas:dessert:etincelles';
    sparks.position.set(CAKE_SITE.x, 0, CAKE_SITE.z);
    sparks.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 55, 0), 70);
    sparks.userData.bankAware = true;
    sparks.onBeforeRender = (renderer) => {
      const share = SPARKS.calmShare + (1 - SPARKS.calmShare) * this.uFin.value;
      sparks.count = Math.ceil(n * share * (renderer.shadowMap.enabled ? 1 : SPARKS.low) * (this.calm < 1 ? SPARKS.reduced : 1));
    };
    this.sparks = sparks;
  }

  show(time: number, fin: number, calm: number): void {
    this.uT.value = time;
    this.uFin.value = fin;
    this.calm = calm;
    leanAt(time, fin, calm, this.lean);
  }
}
