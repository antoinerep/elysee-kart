/**
 * Paris — îlots haussmanniens : façade-module instanciée + atlas de texture procédurale (canvas).
 *
 * Module = 5 travées × 6 niveaux (rez-de-chaussée commercial, entresol, étage noble à balcon filant,
 * 3e, 4e, 5e à balcon filant), corniche, toit mansardé en zinc gris-bleu (brisis + terrasson), lucarnes,
 * souches de cheminées à rangées de mitrons orange. Les fenêtres, refends, bandeaux, devantures et
 * garde-corps sont peints dans la texture ; seuls les reliefs qui comptent en silhouette sont en 3D
 * (balcons filants à garde-corps ajouré, corniche, stores, toit).
 *
 * Deux façades (A/B : devantures et frontons différents) + un module d'angle à pans coupés (balcons qui
 * font le tour de l'angle, comme aux carrefours en étoile). Atlas 1312 × 656 :
 *   u ∈ [0, 0,375] façade A · [0,375, 0,75] façade B · [0,75, 1] × v ∈ [0,875, 1] garde-corps ajouré ·
 *   [0,75, 1] × v ∈ [0, 0,5] blanc (parties teintées par couleurs de sommets : toit, cheminées…).
 * Repère local : façade principale vers +z, base au trottoir (y = 0).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sharedTexture } from '../../../core/trackMemory';
import { createToonMaterial } from '../../TrackBuilder';
import { PARIS } from './kit';

/** Largeur d'un module (5 travées de 3 m). */
export const FACADE_WIDTH = 15;
export const FACADE_DEPTH = 12;
/** Hauteur à la corniche (6 niveaux). */
export const FACADE_HEIGHT = 19.7;
/** Profondeur sous le trottoir (cache talus et dénivelés). */
export const FACADE_UNDER = 26;
/** Pan coupé du module d'angle (m). */
export const CORNER_CUT = 3.6;

/** Niveaux (m) : bas des fenêtres / hauteur de chaque étage. */
const LV = {
  rdcTop: 4.4,
  noble: 7.0,
  third: 10.6,
  fourth: 13.6,
  fifth: 16.5,
  cornice: 19.3,
} as const;

const ROOF_BRISIS = 3.4;
const ROOF_TERRASSON = 1.3;
const ZINC = 0x8c9cab;
const ZINC_DARK = 0x6f7f8d;
const BRICK = 0xa86a52;
const POT = 0xd9824e;

// Régions de l'atlas
const U_FACADE: readonly [number, number] = [0, 0.375];
const U_FACADE_B: readonly [number, number] = [0.375, 0.75];
const U_RAIL: readonly [number, number] = [0.75, 1];
const V_RAIL: readonly [number, number] = [0.875, 1];
const V_GABLE: readonly [number, number] = [0.5, 0.87];
const UV_WHITE: readonly [number, number] = [0.875, 0.25];

// ---------------------------------------------------------------------------
// Géométrie : accumulateur à uv + couleurs
// ---------------------------------------------------------------------------

type UVFn = (p: THREE.Vector3, n: THREE.Vector3) => readonly [number, number];

class UVBatch {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly c = new THREE.Color();

  /** Ajoute `geo` transformée, couleur uniforme, uv calculés par `uv` (par défaut : région blanche). */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, color: number, uv: UVFn = () => UV_WHITE): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.clearGroups();
    g.applyMatrix4(m);
    this.push(g, color, uv);
  }

  /** Quad a-b-c-d (contour, face avant vers l'extérieur selon l'ordre) avec ses uv. */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: number, uvs: ReadonlyArray<readonly [number, number]>): void {
    const g = new THREE.BufferGeometry();
    const P = [a, b, c, a, c, d];
    const U = [uvs[0], uvs[1], uvs[2], uvs[0], uvs[2], uvs[3]];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((v) => [v.x, v.y, v.z]), 3));
    g.computeVertexNormals();
    let k = 0;
    this.push(g, color, () => U[k++]);
  }

  /** Triangle uni a-b-c. */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: number): void {
    const g = new THREE.BufferGeometry().setFromPoints([a, b, c]);
    g.computeVertexNormals();
    this.push(g, color, () => UV_WHITE);
  }

  private push(g: THREE.BufferGeometry, color: number, uv: UVFn): void {
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const n = pos.count;
    const uvs = new Float32Array(n * 2);
    const cols = new Float32Array(n * 3);
    const p = new THREE.Vector3();
    const nn = new THREE.Vector3();
    this.c.setHex(color);
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(pos, i);
      nn.fromBufferAttribute(nor, i);
      const [u, v] = uv(p, nn);
      uvs[i * 2] = u;
      uvs[i * 2 + 1] = v;
      cols[i * 3] = this.c.r;
      cols[i * 3 + 1] = this.c.g;
      cols[i * 3 + 2] = this.c.b;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.parts.push(g);
  }

  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts, false);
    if (!merged) throw new Error('UVBatch: mergeGeometries a échoué');
    for (const g of this.parts) g.dispose();
    return merged;
  }
}

/** Arête de l'emprise (polygone convexe dans XZ) : extrémités, normale sortante, longueur. */
interface Edge {
  a: THREE.Vector2;
  b: THREE.Vector2;
  n: THREE.Vector2;
  len: number;
  facade: boolean;
}

function edgesOf(poly: THREE.Vector2[], facade: (i: number) => boolean): Edge[] {
  const c = poly.reduce((s, p) => s.add(p), new THREE.Vector2()).multiplyScalar(1 / poly.length);
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const d = b.clone().sub(a);
    const n = new THREE.Vector2(d.y, -d.x).normalize();
    const mid = a.clone().add(b).multiplyScalar(0.5);
    if (n.dot(mid.sub(c)) < 0) n.negate();
    return { a, b, n, len: d.length(), facade: facade(i) };
  });
}

/** Polygone convexe décalé de `d` (positif = vers l'intérieur). */
function inset(poly: THREE.Vector2[], d: number): THREE.Vector2[] {
  const E = edgesOf(poly, () => false);
  return poly.map((_, i) => {
    const e0 = E[(i + poly.length - 1) % poly.length];
    const e1 = E[i];
    // intersection des deux droites décalées
    const p0 = e0.a.clone().addScaledVector(e0.n, -d);
    const d0 = e0.b.clone().sub(e0.a);
    const p1 = e1.a.clone().addScaledVector(e1.n, -d);
    const d1 = e1.b.clone().sub(e1.a);
    const den = d0.x * d1.y - d0.y * d1.x;
    if (Math.abs(den) < 1e-9) return p1;
    const t = ((p1.x - p0.x) * d1.y - (p1.y - p0.y) * d1.x) / den;
    return p0.addScaledVector(d0, t);
  });
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

/** Repère d'une arête : origine au milieu, x le long de l'arête (base directe), z = normale sortante. */
function edgeFrame(e: Edge, y: number, out = new THREE.Matrix4()): THREE.Matrix4 {
  const z = new THREE.Vector3(e.n.x, 0, e.n.y);
  const x = new THREE.Vector3().crossVectors(UP, z); // base directe (sinon faces retournées)
  out.makeBasis(x, UP, z);
  out.setPosition((e.a.x + e.b.x) / 2, y, (e.a.y + e.b.y) / 2);
  return out;
}

/** Boîte dans le repère `frame` (centre local, tailles). */
function box(ub: UVBatch, unit: THREE.BufferGeometry, frame: THREE.Matrix4, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number): void {
  _m.compose(_p.set(x, y, z), _q.identity(), _s.set(sx, sy, sz));
  ub.add(unit, new THREE.Matrix4().multiplyMatrices(frame, _m), color);
}

/**
 * Géométrie d'un module. `variant` : 0 = façade A, 1 = façade B. `corner` : module d'angle (pans coupés
 * aux deux angles avant, façades sur les côtés).
 */
export function facadeModuleGeometry(variant: 0 | 1, corner: boolean): THREE.BufferGeometry {
  const ub = new UVBatch();
  const unit = new THREE.BoxGeometry(1, 1, 1);
  // boîte ouverte en dessous et derrière (lucarnes, souches : faces toujours cachées par le toit)
  const shell = new THREE.BoxGeometry(1, 1, 1);
  {
    const idx = Array.from(shell.index?.array ?? []);
    // groupes de BoxGeometry : +x, −x, +y, −y, +z, −z (6 indices chacun) → on retire −y et −z
    shell.setIndex([...idx.slice(0, 18), ...idx.slice(24, 30)]);
  }
  // dalle ou corniche filante : dessus, dessous et chant avant (bouts et dos noyés dans le mur voisin)
  const ledge = new THREE.BoxGeometry(1, 1, 1);
  ledge.setIndex(Array.from(ledge.index?.array ?? []).slice(12, 30));
  const w = FACADE_WIDTH / 2;
  const d = FACADE_DEPTH / 2;
  const c = CORNER_CUT;
  const H = FACADE_HEIGHT;
  const poly = corner
    ? [
        new THREE.Vector2(-w, -d),
        new THREE.Vector2(w, -d),
        new THREE.Vector2(w, d - c),
        new THREE.Vector2(w - c, d),
        new THREE.Vector2(-w + c, d),
        new THREE.Vector2(-w, d - c),
      ]
    : [new THREE.Vector2(-w, -d), new THREE.Vector2(w, -d), new THREE.Vector2(w, d), new THREE.Vector2(-w, d)];
  // arêtes à façade : avant (+z), et pour l'angle aussi pans coupés et côtés
  const edges = edgesOf(poly, (i) => {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (corner) return !(a.y === -d && b.y === -d);
    return a.y === d && b.y === d;
  });
  const [u0, u1] = variant === 0 ? U_FACADE : U_FACADE_B;
  const uScale = (u1 - u0) / FACADE_WIDTH;

  // --- Murs (extrusion de l'emprise), façade texturée, cour/mitoyens en pierre unie
  for (const e of edges) {
    const A = new THREE.Vector3(e.a.x, -FACADE_UNDER, e.a.y);
    const B = new THREE.Vector3(e.b.x, -FACADE_UNDER, e.b.y);
    const C = new THREE.Vector3(e.b.x, H, e.b.y);
    const D = new THREE.Vector3(e.a.x, H, e.a.y);
    // orientation : (B − A) × (D − A) doit pointer vers la normale sortante
    const nrm = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(D, A));
    const flip = nrm.x * e.n.x + nrm.z * e.n.y < 0;
    if (e.facade) {
      // façade : on centre la texture sur l'arête (pan coupé = travée centrale, côtés = début de façade)
      const span = Math.min(e.len, FACADE_WIDTH);
      const ua = u0 + ((FACADE_WIDTH - span) / 2) * uScale;
      const ub2 = ua + e.len * uScale;
      const vb = -FACADE_UNDER / H;
      const uvs: Array<[number, number]> = [
        [ua, vb],
        [ub2, vb],
        [ub2, 1],
        [ua, 1],
      ];
      if (flip) ub.quad(B, A, D, C, PARIS.white, [uvs[1], uvs[0], uvs[3], uvs[2]]);
      else ub.quad(A, B, C, D, PARIS.white, uvs);
    } else {
      // pignon et cour : crépi, jours de souffrance, lierre, publicité peinte (région libre de l'atlas)
      const v0 = V_GABLE[0];
      const uvs: Array<readonly [number, number]> = [[U_RAIL[0], v0], [U_RAIL[1], v0], [U_RAIL[1], V_GABLE[1]], [U_RAIL[0], V_GABLE[1]]];
      if (flip) ub.quad(B, A, D, C, PARIS.white, uvs);
      else ub.quad(A, B, C, D, PARIS.white, uvs);
    }
  }

  // --- Balcons filants (2e et 5e) : dalle de pierre + garde-corps ajouré (texture), stores au RDC
  const F = new THREE.Matrix4();
  for (const e of edges) {
    if (!e.facade) continue;
    for (const [y, depth] of [
      [LV.noble, 0.95],
      [LV.fifth, 0.8],
    ] as const) {
      edgeFrame(e, y, F);
      box(ub, ledge, F, 0, -0.12, depth / 2, e.len + 0.1, 0.24, depth, PARIS.stoneLight);
      // garde-corps : quad texturé ajouré au bord de la dalle (double : vu depuis la rue et d'en haut)
      const hw = e.len / 2;
      const P = (x: number, yy: number): THREE.Vector3 => new THREE.Vector3(x, yy, depth - 0.04).applyMatrix4(F);
      const ru = (e.len / 15) * (U_RAIL[1] - U_RAIL[0]);
      ub.quad(P(-hw, 0), P(hw, 0), P(hw, 1.0), P(-hw, 1.0), PARIS.white, [
        [U_RAIL[0], V_RAIL[0]],
        [U_RAIL[0] + ru, V_RAIL[0]],
        [U_RAIL[0] + ru, V_RAIL[1]],
        [U_RAIL[0], V_RAIL[1]],
      ]);
    }
    // corniche à modillons (deux ressauts)
    edgeFrame(e, LV.cornice, F);
    box(ub, ledge, F, 0, 0.1, 0.3, e.len + 0.6, 0.6, 0.6, PARIS.stoneLight);
    // stores bannes au rez-de-chaussée (façade principale seulement)
    if (e.len >= FACADE_WIDTH - 0.1) {
      const awn = variant === 0 ? 0x8e2a2e : 0x2f5d3a;
      const xs = variant === 0 ? [-4.5] : [4.5];
      const G = edgeFrame(e, 0, new THREE.Matrix4());
      for (const x of xs) {
        _m.compose(_p.set(x, 3.75, 0.75), _q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.45), _s.set(5.6, 0.08, 1.6));
        ub.add(unit, new THREE.Matrix4().multiplyMatrices(G, _m), awn);
        box(ub, unit, G, x, 3.2, 1.45, 5.6, 0.35, 0.05, awn); // lambrequin
      }
    }
  }

  // --- Toit mansardé : brisis raide + terrasson, couverture zinc
  const roof0 = poly;
  const roof1 = inset(poly, 1.1);
  const roof2 = inset(poly, 3.6);
  const ring = (lo: THREE.Vector2[], hi: THREE.Vector2[], y0: number, y1: number, color: number): void => {
    for (let i = 0; i < lo.length; i++) {
      const j = (i + 1) % lo.length;
      const A = new THREE.Vector3(lo[i].x, y0, lo[i].y);
      const B = new THREE.Vector3(lo[j].x, y0, lo[j].y);
      const C = new THREE.Vector3(hi[j].x, y1, hi[j].y);
      const D = new THREE.Vector3(hi[i].x, y1, hi[i].y);
      const out = new THREE.Vector3((lo[i].x + lo[j].x) / 2, 0, (lo[i].y + lo[j].y) / 2);
      const nrm = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(D, A));
      const W4 = [UV_WHITE, UV_WHITE, UV_WHITE, UV_WHITE];
      if (nrm.dot(out) < 0) ub.quad(B, A, D, C, color, W4);
      else ub.quad(A, B, C, D, color, W4);
    }
  };
  ring(roof0, roof1, H, H + ROOF_BRISIS, ZINC);
  ring(roof1, roof2, H + ROOF_BRISIS, H + ROOF_BRISIS + ROOF_TERRASSON, ZINC_DARK);
  {
    const y = H + ROOF_BRISIS + ROOF_TERRASSON;
    for (let i = 1; i < roof2.length - 1; i++) {
      const A = new THREE.Vector3(roof2[0].x, y, roof2[0].y);
      const B = new THREE.Vector3(roof2[i].x, y, roof2[i].y);
      const C = new THREE.Vector3(roof2[i + 1].x, y, roof2[i + 1].y);
      const nrm = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A));
      if (nrm.y < 0) ub.quad(A, C, B, B, ZINC_DARK, [UV_WHITE, UV_WHITE, UV_WHITE, UV_WHITE]);
      else ub.quad(A, B, C, C, ZINC_DARK, [UV_WHITE, UV_WHITE, UV_WHITE, UV_WHITE]);
    }
  }

  // --- Lucarnes (une par travée sur les façades) : jouées en pierre, fenêtre, petit fronton zinc
  for (const e of edges) {
    if (!e.facade) continue;
    const n = Math.max(1, Math.round(e.len / (corner ? 4.2 : 3.75)));
    for (let k = 0; k < n; k++) {
      const x = -e.len / 2 + (e.len * (k + 0.5)) / n;
      edgeFrame(e, H, F);
      // devant, deux jouées, toit à deux pentes : 8 triangles
      const Q = (px: number, py: number, pz: number): THREE.Vector3 => new THREE.Vector3(px, py, pz).applyMatrix4(F);
      const W4 = [UV_WHITE, UV_WHITE, UV_WHITE, UV_WHITE];
      ub.quad(Q(x - 0.65, 0.25, 0.05), Q(x + 0.65, 0.25, 0.05), Q(x + 0.65, 2.15, 0.05), Q(x - 0.65, 2.15, 0.05), PARIS.stoneLight, W4);
      for (const s of [-1, 1]) {
        const o = [Q(x + s * 0.65, 0.25, 0.05), Q(x + s * 0.65, 2.15, -1.1), Q(x + s * 0.65, 2.15, 0.05)];
        if (s > 0) ub.tri(o[0], o[1], o[2], PARIS.stoneLight);
        else ub.tri(o[0], o[2], o[1], PARIS.stoneLight);
        const r = [Q(x + s * 0.75, 2.15, 0.12), Q(x, 2.75, 0.02), Q(x, 2.75, -1.4), Q(x + s * 0.75, 2.15, -1.2)];
        if (s > 0) ub.quad(r[0], r[3], r[2], r[1], ZINC_DARK, W4);
        else ub.quad(r[0], r[1], r[2], r[3], ZINC_DARK, W4);
      }
      const P = (px: number, py: number): THREE.Vector3 => new THREE.Vector3(px, py, 0.07).applyMatrix4(F);
      ub.quad(P(x - 0.4, 0.45), P(x + 0.4, 0.45), P(x + 0.4, 1.6), P(x - 0.4, 1.6), 0x3a4655, [UV_WHITE, UV_WHITE, UV_WHITE, UV_WHITE]);
    }
  }

  // --- Souches de cheminées en brique (murs mitoyens / arrière), rangées de mitrons orange
  const yC = H + ROOF_BRISIS + ROOF_TERRASSON;
  const stacks: Array<[number, number, number]> = corner
    ? [
        [-w + 2.2, -d + 1.0, 0],
        [w - 2.2, -d + 1.0, 0],
      ]
    : [
        // face ouverte (−z local) tournée vers le mur mitoyen
        [-w + 0.6, 0, Math.PI / 2],
        [w - 0.6, 0, -Math.PI / 2],
      ];
  for (const [x, z, rot] of stacks) {
    const f = new THREE.Matrix4().makeRotationY(rot).setPosition(x, yC, z);
    box(ub, shell, f, 0, 0.35, 0, 3.6, 1.5, 0.7, BRICK);
    box(ub, shell, f, 0, 1.3, 0, 3.0, 0.4, 0.32, POT); // rangée de mitrons
  }

  unit.dispose();
  ledge.dispose();
  shell.dispose();
  return ub.build();
}

// ---------------------------------------------------------------------------
// Atlas (canvas)
// ---------------------------------------------------------------------------

const AW = 1312; // 33 px par mètre
const AH = 656;
/** Épaisseurs de trait, dessinées à l'origine pour 2048 px de large. */
const LINE = AW / 2048;
const PXM = (AW * 0.375) / FACADE_WIDTH; // px par mètre (horizontal)
const PYM = AH / FACADE_HEIGHT;

function drawFacade(g: CanvasRenderingContext2D, x0: number, variant: 0 | 1): void {
  const X = (m: number): number => x0 + m * PXM;
  const Y = (m: number): number => AH - m * PYM;
  const W = FACADE_WIDTH;
  const rect = (xa: number, ya: number, xb: number, yb: number, col: string): void => {
    g.fillStyle = col;
    g.fillRect(X(xa), Y(yb), (xb - xa) * PXM, (yb - ya) * PYM);
  };
  // pierre de taille
  rect(0, 0, W, FACADE_HEIGHT, '#ebdfc6');
  // joints d'assises fins (étages)
  for (let y = LV.noble; y < LV.cornice; y += 0.42) rect(0, y, W, y + 0.025, 'rgba(150,130,100,0.22)');
  // refends du rez-de-chaussée et de l'entresol
  for (let y = 0.5; y < LV.noble; y += 0.56) rect(0, y, W, y + 0.07, '#c9b998');
  rect(0, 0, W, 0.45, '#b8aa8e'); // soubassement
  // bandeaux (cordons) sous chaque étage
  for (const y of [LV.noble - 0.35, LV.third - 0.25, LV.fourth - 0.22, LV.fifth - 0.3]) {
    rect(0, y, W, y + 0.25, '#f4ecdb');
    rect(0, y - 0.06, W, y, 'rgba(120,100,70,0.35)');
  }
  rect(0, LV.cornice - 0.6, W, LV.cornice, '#f2e9d6'); // frise sous corniche
  for (let x = 0.2; x < W; x += 0.5) rect(x, LV.cornice - 0.5, x + 0.22, LV.cornice - 0.25, '#d8c9a8'); // modillons

  const bays = [1.5, 4.5, 7.5, 10.5, 13.5];
  const shop = variant === 0 ? ['#5b1f24', '#1f3b5b', null, '#2f4b2f', '#6b4a1f'] : ['#2b3d2b', '#7a1f2b', null, '#1f2f4b', '#3b2a4a'];
  // rez-de-chaussée : devantures + porte cochère centrale
  bays.forEach((cx, i) => {
    const col = shop[i];
    if (!col) {
      // porte cochère cintrée
      rect(cx - 1.35, 0.45, cx + 1.35, 4.1, '#d9caa8');
      g.fillStyle = '#3a2a20';
      g.beginPath();
      g.moveTo(X(cx - 1.1), Y(0.45));
      g.lineTo(X(cx - 1.1), Y(3.0));
      g.arc(X(cx), Y(3.0), 1.1 * PXM, Math.PI, 0);
      g.lineTo(X(cx + 1.1), Y(0.45));
      g.fill();
      rect(cx - 0.03, 0.45, cx + 0.03, 3.0, '#22170f');
      for (const yy of [1.3, 2.3]) rect(cx - 1.0, yy, cx + 1.0, yy + 0.06, '#5a4030');
      return;
    }
    rect(cx - 1.42, 0.45, cx + 1.42, 4.15, col); // devanture en bois peint
    rect(cx - 1.2, 0.6, cx + 1.2, 3.3, '#2c3a46'); // vitrine
    rect(cx - 1.2, 2.6, cx + 1.2, 3.3, 'rgba(200,220,230,0.18)'); // reflet
    rect(cx - 0.04, 0.6, cx + 0.04, 3.3, col);
    rect(cx - 1.3, 3.45, cx + 1.3, 4.0, col); // enseigne (sans texte)
    for (let k = 0; k < 4; k++) rect(cx - 0.9 + k * 0.5, 3.6, cx - 0.6 + k * 0.5, 3.85, 'rgba(240,220,160,0.85)');
  });

  // fenêtres
  const win = (cx: number, y0: number, h: number, rail: 'none' | 'low'): void => {
    const ww = 1.36;
    rect(cx - ww / 2 - 0.14, y0 - 0.12, cx + ww / 2 + 0.14, y0 + h + 0.12, '#f6efe0'); // chambranle
    rect(cx - ww / 2, y0, cx + ww / 2, y0 + h, '#34414f');
    rect(cx - ww / 2, y0 + h * 0.55, cx + ww / 2, y0 + h, '#3e4d5d');
    rect(cx - 0.035, y0, cx + 0.035, y0 + h, '#e9e2d2'); // meneau
    rect(cx - ww / 2, y0 + h * 0.74, cx + ww / 2, y0 + h * 0.74 + 0.06, '#e9e2d2'); // imposte
    for (const fy of [0.3, 0.55]) rect(cx - ww / 2, y0 + h * fy, cx + ww / 2, y0 + h * fy + 0.035, '#e9e2d2');
    if (rail === 'low') {
      // garde-corps en fer forgé (3e, 4e)
      const ry = y0 + 0.02;
      rect(cx - ww / 2 - 0.1, ry + 0.85, cx + ww / 2 + 0.1, ry + 0.92, '#1b1d22');
      rect(cx - ww / 2 - 0.1, ry, cx + ww / 2 + 0.1, ry + 0.06, '#1b1d22');
      for (let x = cx - ww / 2; x <= cx + ww / 2 + 0.01; x += 0.12) rect(x - 0.015, ry, x + 0.015, ry + 0.9, '#1b1d22');
      g.strokeStyle = '#1b1d22';
      g.lineWidth = 2 * LINE;
      for (let x = cx - ww / 2 + 0.17; x < cx + ww / 2; x += 0.34) {
        g.beginPath();
        g.arc(X(x), Y(ry + 0.45), 0.13 * PXM, 0, Math.PI * 2);
        g.stroke();
      }
    }
  };
  bays.forEach((cx) => {
    // entresol (fenêtres basses)
    win(cx, 5.05, 1.35, 'none');
    // étage noble : hautes fenêtres + fronton
    win(cx, LV.noble + 0.25, 2.75, 'none');
    const top = LV.noble + 0.25 + 2.75 + 0.14;
    g.fillStyle = '#f4ecdb';
    g.beginPath();
    if ((variant === 0) === (cx === 7.5)) {
      g.moveTo(X(cx - 1.0), Y(top));
      g.lineTo(X(cx), Y(top + 0.45));
      g.lineTo(X(cx + 1.0), Y(top));
    } else {
      g.ellipse(X(cx), Y(top), 0.98 * PXM, 0.4 * PYM, 0, Math.PI, 0);
    }
    g.fill();
    rect(cx - 1.0, top - 0.04, cx + 1.0, top + 0.02, 'rgba(120,100,70,0.45)');
    // consoles sous le fronton
    rect(cx - 0.95, top - 0.3, cx - 0.8, top, '#e0d3b6');
    rect(cx + 0.8, top - 0.3, cx + 0.95, top, '#e0d3b6');
    win(cx, LV.third + 0.3, 2.45, 'low');
    win(cx, LV.fourth + 0.3, 2.3, 'low');
    win(cx, LV.fifth + 0.25, 2.1, 'none');
    // clé d'arc
    rect(cx - 0.12, LV.third + 2.85, cx + 0.12, LV.third + 3.0, '#f6efe0');
  });
  // ombre portée des balcons filants
  for (const y of [LV.noble, LV.fifth]) rect(0, y - 0.55, W, y - 0.4, 'rgba(90,75,55,0.18)');
}

/** Pignon : crépi usé, petites fenêtres, lierre au pied, vieille réclame peinte (marque inventée). */
function drawGable(g: CanvasRenderingContext2D): void {
  const x0 = AW * U_RAIL[0];
  const w = AW * (U_RAIL[1] - U_RAIL[0]);
  const y1 = AH * (1 - V_GABLE[0]);
  const y0 = AH * (1 - V_GABLE[1]);
  const h = y1 - y0;
  const rect = (x: number, y: number, rw: number, rh: number, c: string): void => {
    g.fillStyle = c;
    g.fillRect(x0 + x * w, y0 + y * h, rw * w, rh * h);
  };
  rect(0, 0, 1, 1, '#d3c5a8');
  let seed = 7;
  const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 90; k++) rect(rnd() * 0.94, rnd() * 0.97, 0.03 + rnd() * 0.05, 0.012, rnd() < 0.5 ? 'rgba(120,100,70,0.12)' : 'rgba(255,250,235,0.18)');
  for (const [x, y] of [[0.1, 0.1], [0.1, 0.32], [0.1, 0.54], [0.84, 0.16], [0.84, 0.4]]) {
    rect(x - 0.012, y - 0.012, 0.084, 0.114, '#efe5d0');
    rect(x, y, 0.06, 0.09, '#3a4756');
    rect(x + 0.027, y, 0.006, 0.09, '#e9e2d2');
  }
  // réclame passée
  rect(0.26, 0.1, 0.5, 0.42, '#8c4a3a');
  rect(0.275, 0.12, 0.47, 0.38, '#a9634c');
  g.fillStyle = '#ecdcb8';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${Math.round(h * 0.085)}px Georgia, serif`;
  g.fillText('ÉLIXIR', x0 + w * 0.51, y0 + h * 0.21, w * 0.42);
  g.fillText('DU PERCHOIR', x0 + w * 0.51, y0 + h * 0.31, w * 0.42);
  g.font = `italic ${Math.round(h * 0.05)}px Georgia, serif`;
  g.fillText('tonique, sans amendement', x0 + w * 0.51, y0 + h * 0.42, w * 0.42);
  // lierre
  for (let k = 0; k < 520; k++) {
    const x = rnd();
    const top = 0.62 + 0.25 * Math.abs(Math.sin(x * 7));
    const y = top + rnd() * (1 - top);
    rect(x - 0.01, y, 0.02 + rnd() * 0.012, 0.022, ['#4c7a3c', '#5d8f47', '#3e6a35'][k % 3]);
  }
}

function drawRailing(g: CanvasRenderingContext2D): void {
  const x0 = AW * U_RAIL[0];
  const w = AW * (U_RAIL[1] - U_RAIL[0]);
  const h = AH * (V_RAIL[1] - V_RAIL[0]);
  g.clearRect(x0, 0, w, h);
  g.fillStyle = '#16181c';
  g.strokeStyle = '#16181c';
  g.fillRect(x0, 0, w, h * 0.09); // main courante
  g.fillRect(x0, h * 0.9, w, h * 0.1); // lisse basse
  g.fillRect(x0, h * 0.22, w, h * 0.04);
  const step = w / 50; // 50 motifs sur 15 m
  for (let i = 0; i <= 50; i++) {
    const x = x0 + i * step;
    g.fillRect(x - 1.5, 0, 3, h);
    // volutes en fer forgé
    g.lineWidth = 2.5 * LINE;
    g.beginPath();
    g.ellipse(x + step / 2, h * 0.58, step * 0.36, h * 0.26, 0, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(x + step / 2, h * 0.58, step * 0.12, 0, Math.PI * 2);
    g.stroke();
  }
}

function drawAtlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = AW;
  cv.height = AH;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, AW, AH);
  drawFacade(g, 0, 0);
  drawFacade(g, AW * 0.375, 1);
  drawRailing(g);
  drawGable(g);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

/** Atlas des façades (null hors navigateur : tests Node), commun à tout le circuit et redessiné pour le suivant. */
export const facadeAtlas = sharedTexture(drawAtlas, (t) => t);

/** Matériau des îlots : toon + vertex colors + atlas (découpe alphaTest pour les garde-corps). */
export function facadeMaterial(): THREE.MeshToonMaterial {
  const m = createToonMaterial({ vertexColors: true });
  const map = facadeAtlas();
  if (map) {
    m.map = map;
    m.alphaTest = 0.5;
  }
  m.name = 'haussmannFacade';
  return m;
}
