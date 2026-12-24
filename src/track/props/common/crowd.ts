/**
 * Outils communs aux villes — passants et spectateurs : UN InstancedMesh, UN draw call, ≈ 40 triangles par
 * personne. Tout le mouvement (balancement, bras levés, va-et-vient) est calculé dans le vertex shader à partir
 * d'un seul uniforme de temps : coût CPU nul par image, aucune allocation.
 *
 * Emploi :
 *   const crowd = new Crowd(rand);
 *   crowd.add(x, y, z, yaw, 'cheer');            // spectateur, regarde +z local (yaw)
 *   crowd.add(x, y, z, yaw, 'walk', { range: 8 }); // va-et-vient de 8 m le long de yaw
 *   const { mesh, update } = crowd.build(); decor.add(mesh); track.addUpdater((_d, t) => update(t));
 *
 * Pluie : `new Crowd(rand, undefined, { share: 0.6, colors: […] })` donne un parapluie à une part des passants
 * (≈ 16 triangles de plus par personne, programme à part). Sans cette option, géométrie et shader sont inchangés.
 *
 * Chineurs : 4e argument `{ share, colors }`, un sac ou un cabas à la main (10 triangles de plus par personne).
 *
 * Fête : 5e argument `{ share, colors }`, un chapeau extravagant (capeline, haut-de-forme démesuré, plumet ; 18 triangles).
 */
import * as THREE from 'three';
import { createToonMaterial, GeometryBatch } from '../../TrackBuilder';

export type CrowdMode = 'idle' | 'cheer' | 'walk';

export interface CrowdLook {
  cloth?: number;
  pants?: number;
  hair?: number;
  skin?: number;
  scale?: number;
  /** Demi-course (m) du va-et-vient (`walk`). */
  range?: number;
}

export interface CrowdPalette {
  cloth: ReadonlyArray<number>;
  pants: ReadonlyArray<number>;
  hair: ReadonlyArray<number>;
  skin: ReadonlyArray<number>;
}

/** Parapluies : part des gens équipés (0..1) et couleurs des toiles. */
export interface CrowdUmbrellas {
  share: number;
  colors: ReadonlyArray<number>;
}

const PALETTE: CrowdPalette = {
  cloth: [0xc8443c, 0x2f6db3, 0xe9b949, 0x3f8f6b, 0xf1ede4, 0x7a4b8c, 0xe07a5f, 0x24323f, 0x8fb8d0, 0xb5546f],
  pants: [0x2c3440, 0x4a5a78, 0x6b5a48, 0x23262b, 0x8a8071],
  hair: [0x2b1d14, 0x5a3b22, 0xc79a54, 0x8d8d8d, 0x141414, 0x9c3b2c, 0x24324f],
  skin: [0xf0c8a4, 0xd9a37a, 0xa86f4a, 0x7a4b32, 0xf6d7bb],
};

/** Parties du corps : canal de teinte et poids d'animation. */
const enum Part {
  Skin = 0,
  Cloth = 1,
  Pants = 2,
  Hair = 3,
  /** Manche et toile du parapluie. */
  Pole = 4,
  Canopy = 5,
  /** Sac tenu à la main. */
  Bag = 6,
  /** Chapeau : bord, calotte, plumet. */
  Brim = 7,
  Crown = 8,
  Plume = 9,
}

function personGeometry(umbrella = false, bag = false, hat = false): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  /** x : partie ; y : main (0..1, bras levé) ; z : jambe (−1/+1 au pied). */
  const part: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], p: Part, w: (y: number) => [number, number]): void => {
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    for (const v of c === d ? [a, b, c] : [a, b, c, a, c, d]) {
      pos.push(...v);
      nor.push(n.x, n.y, n.z);
      const [arm, leg] = w(v[1]);
      part.push(p, arm, leg);
    }
  };
  /** Tronc de pyramide sans dessous : base (wx, wz) à y0, sommet (tx, tz) à y1. */
  const frustum = (cx: number, y0: number, y1: number, wx: number, wz: number, tx: number, tz: number, p: Part, w: (y: number) => [number, number], top: boolean, cz = 0, skipIn = false): void => {
    const B = [[-wx, wz], [wx, wz], [wx, -wz], [-wx, -wz]].map(([x, z]) => [cx + x, y0, cz + z]);
    const T = [[-tx, tz], [tx, tz], [tx, -tz], [-tx, -tz]].map(([x, z]) => [cx + x, y1, cz + z]);
    for (let i = 0; i < 4; i++) if (!(skipIn && i === (cx < 0 ? 1 : 3))) quad(B[i], B[(i + 1) % 4], T[(i + 1) % 4], T[i], p, w);
    if (top) quad(T[0], T[1], T[2], T[3], p, w);
  };
  const still = (): [number, number] => [0, 0];
  for (const s of [-1, 1]) {
    frustum(s * 0.11, 0, 0.85, 0.08, 0.1, 0.11, 0.12, Part.Pants, (y) => [0, y < 0.1 ? s : 0], false, 0, true);
    // bras : une lame à deux faces, de l'épaule à la main
    const sh = [s * 0.25, 1.38, 0.02];
    const ha = [s * 0.38, 0.85, 0.06];
    const arm = (y: number): [number, number] => [y < 1.1 ? 1 : 0, 0];
    const wv = 0.09;
    quad([ha[0], ha[1], ha[2] - wv], [ha[0], ha[1], ha[2] + wv], [sh[0], sh[1], sh[2] + wv], [sh[0], sh[1], sh[2] - wv], Part.Cloth, arm);
    quad([ha[0], ha[1], ha[2] + wv], [ha[0], ha[1], ha[2] - wv], [sh[0], sh[1], sh[2] - wv], [sh[0], sh[1], sh[2] + wv], Part.Cloth, arm);
  }
  frustum(0, 0.8, 1.45, 0.2, 0.15, 0.27, 0.15, Part.Cloth, still, true);
  frustum(0, 1.45, 1.72, 0.13, 0.13, 0.15, 0.15, Part.Skin, still, false);
  frustum(0, 1.68, 1.84, 0.17, 0.17, 0.12, 0.12, Part.Hair, still, true, -0.02);
  if (bag) frustum(0.42, 0.42, 0.82, 0.09, 0.2, 0.05, 0.16, Part.Bag, still, true, 0.06);
  if (hat) {
    const N = 6;
    const rim = (k: number): number[] => [Math.cos((k * Math.PI * 2) / N) * 0.4, 1.78, Math.sin((k * Math.PI * 2) / N) * 0.4];
    for (let k = 0; k < N; k++) {
      quad(rim(k + 1), rim(k), [0, 1.86, 0], [0, 1.86, 0], Part.Brim, still);
    }
    frustum(0, 1.8, 2.12, 0.19, 0.19, 0.22, 0.22, Part.Crown, still, true);
    for (const g of [1, -1]) {
      quad([0, 1.95, 0.05 * g], [0.2, 1.95, 0.05 * g], [0.42, 2.42, 0], [0.24, 2.5, 0], Part.Plume, still);
    }
  }
  if (umbrella) {
    const X = 0.2;
    const Z = 0.12;
    quad([X - 0.03, 1, Z], [X + 0.03, 1, Z], [X + 0.03, 2.3, Z], [X - 0.03, 2.3, Z], Part.Pole, still);
    quad([X + 0.03, 1, Z], [X - 0.03, 1, Z], [X - 0.03, 2.3, Z], [X + 0.03, 2.3, Z], Part.Pole, still);
    const N = 6;
    const rim = (k: number): number[] => [X + Math.cos((k * Math.PI * 2) / N) * 0.72, 2.02, Z + Math.sin((k * Math.PI * 2) / N) * 0.72];
    const tip = [X, 2.42, Z];
    for (let k = 0; k < N; k++) {
      quad(rim(k + 1), rim(k), tip, tip, Part.Canopy, still); // dessus
      quad(rim(k), rim(k + 1), tip, tip, Part.Canopy, still); // dessous
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(1), 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 3));
  return g;
}

function crowdMaterial(time: { value: number }, umbrella = false, bag = false, hat = false): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCrowdT = time;
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform float uCrowdT;\nattribute vec3 aPart;\nattribute vec3 iCloth;\nattribute vec3 iPants;\nattribute vec3 iHair;\nattribute vec3 iSkin;\nattribute vec4 iAnim;',
      )
      .replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nvColor.rgb = aPart.x < 0.5 ? iSkin : aPart.x < 1.5 ? iCloth : aPart.x < 2.5 ? iPants : iHair;',
      )
      // iAnim : x = mode (0 immobile, 1 acclame, 2 marche), y = phase, z = demi-course (m), w = vitesse (m/s)
      .replace('#include <beginnormal_vertex>', [
        '#include <beginnormal_vertex>',
        'float cw = iAnim.y + uCrowdT * iAnim.w / max( iAnim.z, 0.1 );',
        'float cph = fract( cw * 0.25 ) * 4.0;', // aller (0..2) puis retour (2..4)
        'float cface = iAnim.x > 1.5 && cph > 2.0 ? -1.0 : 1.0;',
        'objectNormal.xz *= cface;',
      ].join('\n'))
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        'float ct = uCrowdT + iAnim.y * 7.0;',
        'if ( iAnim.x > 1.5 ) {',
        '  transformed.z += aPart.z * 0.2 * sin( ct * 7.5 );',
        '  transformed.y += abs( sin( ct * 7.5 ) ) * 0.03;',
        '  transformed.xz *= cface;',
        '  transformed.z += ( cph < 2.0 ? cph - 1.0 : 3.0 - cph ) * iAnim.z;',
        '} else if ( iAnim.x > 0.5 ) {',
        '  float up = 0.55 + 0.45 * sin( ct * 5.0 );',
        '  transformed.y += aPart.y * 1.15 * up + max( 0.0, sin( ct * 5.0 ) ) * 0.14;',
        '} else {',
        '  transformed.x += sin( ct * 1.3 ) * 0.025 * transformed.y;',
        '}',
      ].join('\n'));
    if (bag) {
      // iBag : couleur du sac ; rouge négatif = mains libres
      sh.vertexShader = sh.vertexShader
        .replace('attribute vec4 iAnim;', 'attribute vec4 iAnim;\nattribute vec3 iBag;')
        .replace('aPart.x < 2.5 ? iPants : iHair;', 'aPart.x < 2.5 ? iPants : aPart.x < 3.5 ? iHair : iBag;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nif ( aPart.x > 3.5 && iBag.x < 0.0 ) transformed = vec3( 0.0 );');
    }
    if (hat) {
      // iHat : couleur ; rouge négatif = tête nue. Forme tirée de la phase : large et bas, ou étroit et très haut
      sh.vertexShader = sh.vertexShader
        .replace('attribute vec4 iAnim;', 'attribute vec4 iAnim;\nattribute vec3 iHat;')
        .replace('aPart.x < 2.5 ? iPants : iHair;', 'aPart.x < 2.5 ? iPants : aPart.x < 3.5 ? iHair : aPart.x < 7.5 ? iHat : aPart.x < 8.5 ? iHat * 0.72 + 0.2 : iHat.brg;')
        .replace('#include <begin_vertex>', [
          '#include <begin_vertex>',
          'if ( aPart.x > 3.5 ) {',
          '  float hf = fract( iAnim.y * 3.7 );',
          '  if ( iHat.x < 0.0 ) transformed = vec3( 0.0 );',
          '  else {',
          '    if ( aPart.x < 7.5 ) transformed.xz *= mix( 0.8, 1.75, hf );',
          '    transformed.y = 1.8 + ( transformed.y - 1.8 ) * ( aPart.x < 7.5 ? 1.0 : mix( 2.1, 0.8, hf ) );',
          '  }',
          '}',
        ].join('\n'));
    }
    if (umbrella) {
      // iUmb : couleur de la toile ; rouge négatif = personne sans parapluie (toile et manche réduits à un point)
      sh.vertexShader = sh.vertexShader
        .replace('attribute vec4 iAnim;', 'attribute vec4 iAnim;\nattribute vec3 iUmb;')
        .replace('aPart.x < 2.5 ? iPants : iHair;', 'aPart.x < 2.5 ? iPants : aPart.x < 3.5 ? iHair : aPart.x < 4.5 ? vec3( 0.03 ) : iUmb;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nif ( aPart.x > 3.5 && iUmb.x < 0.0 ) transformed = vec3( 0.0 );');
    }
  };
  mat.customProgramCacheKey = () => (umbrella ? 'ek-crowd-umbrella' : hat ? 'ek-crowd-hat' : bag ? 'ek-crowd-bag' : 'ek-crowd');
  mat.name = 'crowd';
  return mat;
}

/** Part de la foule gardée en qualité basse. */
const LOW_SHARE = 0.4;

export class Crowd {
  private readonly items: Array<{ x: number; y: number; z: number; yaw: number; mode: CrowdMode; look: CrowdLook }> = [];
  constructor(
    private readonly rand: () => number,
    private readonly palette: CrowdPalette = PALETTE,
    private readonly umbrellas: CrowdUmbrellas | null = null,
    /** Sacs (jamais avec des parapluies). */
    private readonly bags: CrowdUmbrellas | null = null,
    /** Chapeaux extravagants (jamais avec des parapluies ni des sacs). */
    private readonly hats: CrowdUmbrellas | null = null,
  ) {}

  /** Places déjà posées (le carnaval de Venise y met des masques). */
  get people(): ReadonlyArray<{ x: number; y: number; z: number; yaw: number; mode: CrowdMode; look: CrowdLook }> {
    return this.items;
  }

  get count(): number {
    return this.items.length;
  }

  add(x: number, y: number, z: number, yaw: number, mode: CrowdMode = 'idle', look: CrowdLook = {}): void {
    this.items.push({ x, y, z, yaw, mode, look });
  }

  build(name = 'crowd'): { mesh: THREE.InstancedMesh; update(time: number): void } {
    const n = this.items.length;
    // personnages costumés d'abord, puis la foule mélangée : n'en dessiner que le début l'éclaircit partout pareil
    const order = this.items.map((it, i) => ({ it, k: it.look.cloth !== undefined ? -1 : (i * 0.618034) % 1 })).sort((a, b) => a.k - b.k);
    const umb = this.umbrellas;
    const hats = umb ? null : this.hats;
    const bags = umb || hats ? null : this.bags;
    const g = personGeometry(umb !== null, bags !== null, hats !== null);
    const time = { value: 0 };
    const mesh = new THREE.InstancedMesh(g, crowdMaterial(time, umb !== null, bags !== null, hats !== null), Math.max(1, n));
    mesh.count = n;
    mesh.name = name;
    mesh.receiveShadow = false;
    const attr = (k: number): Float32Array => new Float32Array(Math.max(1, n) * k);
    const cols = { iCloth: attr(3), iPants: attr(3), iHair: attr(3), iSkin: attr(3) };
    const anim = attr(4);
    const iUmb = umb ? attr(3) : null;
    const iBag = bags ? attr(3) : null;
    const iHat = hats ? attr(3) : null;
    const c = new THREE.Color();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pick = (a: ReadonlyArray<number>): number => a[Math.floor(this.rand() * a.length) % a.length];
    order.forEach(({ it }, i) => {
      const s = (it.look.scale ?? 1) * (0.94 + this.rand() * 0.14);
      m.compose(new THREE.Vector3(it.x, it.y, it.z), q.setFromAxisAngle(up, it.yaw), new THREE.Vector3(s, s, s));
      mesh.setMatrixAt(i, m);
      c.setHex(it.look.cloth ?? pick(this.palette.cloth)).toArray(cols.iCloth, i * 3);
      c.setHex(it.look.pants ?? pick(this.palette.pants)).toArray(cols.iPants, i * 3);
      c.setHex(it.look.hair ?? pick(this.palette.hair)).toArray(cols.iHair, i * 3);
      c.setHex(it.look.skin ?? pick(this.palette.skin)).toArray(cols.iSkin, i * 3);
      if (umb && iUmb) {
        if (this.rand() < umb.share) c.setHex(pick(umb.colors)).toArray(iUmb, i * 3);
        else iUmb[i * 3] = -1;
      }
      if (bags && iBag) {
        if (this.rand() < bags.share) c.setHex(pick(bags.colors)).toArray(iBag, i * 3);
        else iBag[i * 3] = -1;
      }
      if (hats && iHat) {
        if (this.rand() < hats.share) c.setHex(pick(hats.colors)).toArray(iHat, i * 3);
        else iHat[i * 3] = -1;
      }
      anim[i * 4] = it.mode === 'walk' ? 2 : it.mode === 'cheer' ? 1 : 0;
      anim[i * 4 + 1] = this.rand() * 4;
      anim[i * 4 + 2] = it.look.range ?? 6;
      anim[i * 4 + 3] = 1.1 + this.rand() * 0.5;
    });
    for (const [k, a] of Object.entries(cols)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, 3));
    if (iHat) g.setAttribute('iHat', new THREE.InstancedBufferAttribute(iHat, 3));
    if (iBag) g.setAttribute('iBag', new THREE.InstancedBufferAttribute(iBag, 3));
    if (iUmb) g.setAttribute('iUmb', new THREE.InstancedBufferAttribute(iUmb, 3));
    g.setAttribute('iAnim', new THREE.InstancedBufferAttribute(anim, 4));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 12; // marge du va-et-vient
    // qualité basse (ombres coupées) : foule réduite
    const few = Math.ceil(n * LOW_SHARE);
    mesh.onBeforeRender = (renderer) => {
      mesh.count = renderer.shadowMap.enabled ? n : few;
    };
    return { mesh, update: (t) => void (time.value = t) };
  }
}

/** Silhouettes de pigeons posés (à fusionner dans un lot de décor) : corps et tête, ≈ 16 triangles chacun. */
export function addPigeons(b: GeometryBatch, rand: () => number, x: number, y: number, z: number, n: number, spread = 1.6): void {
  const body = new THREE.OctahedronGeometry(1, 0);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const px = x + (rand() - 0.5) * 2 * spread;
    const pz = z + (rand() - 0.5) * 2 * spread;
    const a = rand() * Math.PI * 2;
    q.setFromAxisAngle(up, a);
    m.compose(new THREE.Vector3(px, y + 0.17, pz), q, new THREE.Vector3(0.1, 0.12, 0.24));
    b.add(body, m, [0x7f8791, 0x9aa1aa, 0x6a7078, 0xc9c4ba][Math.floor(rand() * 4)]);
    m.compose(new THREE.Vector3(px + Math.sin(a) * 0.2, y + 0.34, pz + Math.cos(a) * 0.2), q, new THREE.Vector3(0.07, 0.08, 0.09));
    b.add(body, m, 0x4f6b66);
  }
  body.dispose();
}
