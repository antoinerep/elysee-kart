/**
 * La Chambre, Nuit de Noël — lumières et flocons : ampoules des guirlandes, neige derrière la vitre, flocons en papier
 * brillant du dernier tour. Trois `InstancedMesh` ; tout bouge dans le vertex shader, rien n'est alloué par image.
 * Les ampoules respirent lentement (une période de 4 s environ) : aucun clignotement franc, même au dernier tour.
 */
import * as THREE from 'three';
import { mulberry32 } from '../../TrackBuilder';

/** Guirlandes : pulsation des ampoules (rad/s) et part de lumière qui varie. */
export const TWINKLE = { speed: 1.5, depth: 0.32 } as const;
/** Flocons en papier : boîte (m) répétée autour de la caméra, nombre. */
export const PAPER = { side: 60, height: 17, pieces: 620 } as const;
/** Neige derrière la vitre : rectangle (m) et nombre. */
const PANE = { x0: -134, x1: -66, y0: 34, y1: 86.5, z: 163.75, flakes: 230 } as const;
/** Part dessinée en qualité basse ; en mouvements réduits. */
const LOW = 0.45;
const CALM = 0.35;

export interface Bulb {
  x: number;
  y: number;
  z: number;
  /** Diamètre du halo (m). */
  size: number;
  color: number;
  /** Décalage de la pulsation (rad). */
  phase: number;
}

const isHigh = (r: THREE.WebGLRenderer): boolean => r.shadowMap.enabled;

export class NoelFx {
  readonly lights: THREE.InstancedMesh;
  readonly snow: THREE.InstancedMesh;
  readonly paper: THREE.InstancedMesh;
  /** Fête du dernier tour : 0 à 1. */
  party = 0;
  /** Mouvements réduits : lumières fixes, moins de flocons. */
  calm = false;
  private readonly uT = { value: 0 };
  private readonly uParty = { value: 0 };
  private readonly uDepth = { value: TWINKLE.depth as number };

  constructor(bulbs: readonly Bulb[]) {
    this.lights = this.makeLights(bulbs);
    this.snow = this.makeSnow();
    this.paper = this.makePaper();
    for (const m of [this.lights, this.snow, this.paper]) m.userData.bankAware = true;
  }

  private makeLights(bulbs: readonly Bulb[]): THREE.InstancedMesh {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    const mat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    mat.name = 'guirlandes-noel';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: this.uT, uParty: this.uParty, uDepth: this.uDepth });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float iPhase;\nuniform float uT;\nuniform float uParty;\nuniform float uDepth;\nvarying vec2 vQ;\nvarying float vGlow;')
        .replace(
          '#include <project_vertex>',
          /* glsl */ `
vQ = position.xy * 2.0;
vGlow = ( 1.0 - uDepth * ( 0.5 - 0.5 * sin( uT * ${TWINKLE.speed.toFixed(2)} + iPhase ) ) ) * ( 0.85 + 0.5 * uParty );
vec4 mvPosition = modelViewMatrix * vec4( instanceMatrix[ 3 ].xyz, 1.0 );
float sz = length( instanceMatrix[ 0 ].xyz ) * ( 1.0 + 0.3 * uParty );
sz = max( sz, - mvPosition.z * 0.009 ); // au loin : jamais sous quelques pixels, sinon l'ampoule scintille
sz *= smoothstep( 1.5, 5.0, - mvPosition.z );
mvPosition.xyz += vec3( position.xy * sz, 0.35 );
gl_Position = projectionMatrix * mvPosition;`,
        );
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;\nvarying float vGlow;').replace(
        '#include <opaque_fragment>',
        /* glsl */ `
float r = length( vQ );
float halo = max( 0.0, 1.0 - r );
outgoingLight = ( mix( diffuseColor.rgb, vec3( 1.0, 0.95, 0.85 ), 0.55 * smoothstep( 0.24, 0.04, r ) ) * smoothstep( 0.36, 0.22, r ) + diffuseColor.rgb * halo * halo * 0.8 ) * vGlow;
#include <opaque_fragment>`,
      );
    };
    mat.customProgramCacheKey = () => 'ek-noel-lumieres';
    const mesh = new THREE.InstancedMesh(geo, mat, bulbs.length);
    const phase = new Float32Array(bulbs.length);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    bulbs.forEach((b, i) => {
      mesh.setMatrixAt(i, m.makeScale(b.size, b.size, b.size).setPosition(b.x, b.y, b.z));
      mesh.setColorAt(i, c.setHex(b.color));
      phase[i] = b.phase;
    });
    geo.setAttribute('iPhase', new THREE.InstancedBufferAttribute(phase, 1));
    mesh.name = 'chambre:noel:guirlandes';
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    return mesh;
  }

  private makeSnow(): THREE.InstancedMesh {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
    mat.name = 'neige-noel';
    const w = PANE.x1 - PANE.x0;
    const h = PANE.y1 - PANE.y0;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = this.uT;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;\nvarying vec2 vQ;').replace(
        '#include <project_vertex>',
        /* glsl */ `
vQ = position.xy * 2.0;
vec3 s = instanceMatrix[ 3 ].xyz;
float sz = instanceMatrix[ 0 ].x;
vec2 q = vec2( s.x * ${w.toFixed(1)} + uT * 0.8 + 1.6 * sin( uT * 0.6 + s.z * 40.0 ), s.y * ${h.toFixed(1)} - uT * ( 2.4 + 2.2 * sz ) );
q = mod( q, vec2( ${w.toFixed(1)}, ${h.toFixed(1)} ) );
vec4 mvPosition = modelViewMatrix * vec4( ${PANE.x0.toFixed(1)} + q.x + position.x * sz, ${PANE.y0.toFixed(1)} + q.y + position.y * sz, ${PANE.z.toFixed(2)}, 1.0 );
gl_Position = projectionMatrix * mvPosition;`,
      );
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <opaque_fragment>', 'if ( dot( vQ, vQ ) > 1.0 ) discard;\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'ek-noel-neige';
    const mesh = new THREE.InstancedMesh(geo, mat, PANE.flakes);
    const rand = mulberry32(2412);
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    for (let i = 0; i < PANE.flakes; i++) {
      const s = 0.55 + rand() * 0.9;
      mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(rand(), rand(), rand()));
      mesh.setColorAt(i, c.setHex(i % 3 ? 0xf4f8ff : 0xb9cdf5));
    }
    mesh.name = 'chambre:noel:neige';
    mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3((PANE.x0 + PANE.x1) / 2, (PANE.y0 + PANE.y1) / 2, PANE.z), 45);
    mesh.onBeforeRender = (r) => {
      mesh.count = Math.ceil(PANE.flakes * (isHigh(r) ? 1 : LOW) * (this.calm ? CALM : 1));
    };
    return mesh;
  }

  private makePaper(): THREE.InstancedMesh {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
    mat.name = 'flocons-noel';
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: this.uT, uParty: this.uParty });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iA;\nuniform float uT;\nuniform float uParty;\nvarying vec2 vQ;\nvarying float vShine;').replace(
        '#include <project_vertex>',
        /* glsl */ `
vec3 box = vec3( ${PAPER.side.toFixed(1)}, ${PAPER.height.toFixed(1)}, ${PAPER.side.toFixed(1)} );
vec3 cam = vec3( cameraPosition.x * modelMatrix[ 0 ][ 0 ], cameraPosition.y, cameraPosition.z );
float a = uT + iA.w * 40.0;
vec3 lo = cam - vec3( 0.5, 0.26, 0.5 ) * box;
vec3 p = iA.xyz * box + vec3( 0.9 * sin( a * 0.7 ), - uT * ( 1.1 + 0.8 * fract( iA.w * 7.3 ) ), 0.9 * cos( a * 0.6 ) );
vec3 u = mod( p - lo, box );
vec3 rim = abs( u / box * 2.0 - 1.0 );
float sz = ( 0.26 + 0.22 * fract( iA.w * 13.7 ) ) * smoothstep( 1.0, 0.85, max( rim.x, max( rim.y, rim.z ) ) );
sz *= smoothstep( iA.w * 0.7, iA.w * 0.7 + 0.3, uParty ); // la pluie se remplit peu à peu
vec3 q = lo + u;
sz *= smoothstep( 4.0, 10.0, length( ( modelViewMatrix * vec4( q, 1.0 ) ).xyz ) ); // la route reste lisible
float r1 = a * 0.9, r2 = a * 0.75 + iA.w * 9.0;
vec3 f = position.x * vec3( cos( r1 ), 0.0, sin( r1 ) ) + position.y * vec3( - sin( r1 ) * sin( r2 ), cos( r2 ), cos( r1 ) * sin( r2 ) );
vQ = position.xy * 2.0;
vShine = 0.8 + 0.3 * sin( r2 ); // reflet lent du papier
vec4 mvPosition = modelViewMatrix * vec4( q + f * sz, 1.0 );
gl_Position = projectionMatrix * mvPosition;`,
      );
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;\nvarying float vShine;').replace(
        '#include <opaque_fragment>',
        /* glsl */ `
float k = abs( cos( 3.0 * atan( vQ.y, vQ.x ) ) );
if ( length( vQ ) > 0.38 + 0.62 * k * k * k ) discard; // étoile à six branches, découpée aux ciseaux
outgoingLight *= vShine;
#include <opaque_fragment>`,
      );
    };
    mat.customProgramCacheKey = () => 'ek-noel-flocons';
    const mesh = new THREE.InstancedMesh(geo, mat, PAPER.pieces);
    const rand = mulberry32(2512);
    const a = new Float32Array(PAPER.pieces * 4);
    for (let i = 0; i < a.length; i++) a[i] = rand();
    geo.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4));
    const I = new THREE.Matrix4();
    const c = new THREE.Color();
    const tones = [0xffffff, 0xd6e6ff, 0xffe6a0, 0xffffff, 0xa9ccff];
    for (let i = 0; i < PAPER.pieces; i++) {
      mesh.setMatrixAt(i, I);
      mesh.setColorAt(i, c.setHex(tones[i % tones.length]));
    }
    mesh.name = 'chambre:noel:flocons';
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.onBeforeRender = (r) => {
      mesh.count = Math.ceil(PAPER.pieces * (isHigh(r) ? 1 : LOW) * (this.calm ? CALM : 1));
    };
    return mesh;
  }

  tick(time: number): void {
    this.uT.value = time;
    this.uParty.value = this.party;
    this.uDepth.value = this.calm ? 0 : TWINKLE.depth;
    this.paper.visible = this.party > 0;
  }
}

/** Avancement de la fête : dernier tour du meneur, monte en quelques secondes. */
export function partyAt(leadLaps: number, laps: number): number {
  const u = Math.max(0, Math.min(1, (leadLaps - (laps - 1)) / 0.08));
  return laps > 0 ? u * u * (3 - 2 * u) : 0;
}
