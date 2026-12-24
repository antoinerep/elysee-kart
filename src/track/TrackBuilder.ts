/**
 * Utilitaires génériques de construction de circuit (réutilisés par les 4 villes).
 *
 * Un circuit = une spline centrale fermée (CatmullRom centripète) + une demi-largeur
 * de route + une demi-largeur de murs. Tout le reste (route, vibreurs, bas-côté,
 * talus, murs, tremplins, pads de boost) est généré depuis cette spline.
 *
 * Convention de signe (repère main droite Three.js, Y vers le haut) :
 *   right = forward × up = (-tz, 0, tx)  pour une tangente horizontale (tx, 0, tz).
 *   Ex. : sens +X → droite = +Z ; sens +Z → droite = -X (c'est bien la droite du
 *   pilote : caméra standard forward=-Z, right=+X ⇒ (-Z)×Y = +X).
 *   `lateral` > 0 ⇔ le point est à DROITE du pilote roulant dans le sens de la course.
 *
 * Zéro allocation dans `project` / `sampleGround` / `terrainHeight` (objets réutilisés).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AirRing, GlideSpec, GroundHit, RampInfo, TrackData, TrackProjection } from '../core/types';
import * as T from '../physics/tuning';
import { RACE_MAX_RACERS } from '../physics/tuning';

// ---------------------------------------------------------------------------
// Matériaux toon partagés
// ---------------------------------------------------------------------------

let sharedGradient: THREE.DataTexture | null = null;

/** Gradient toon 3 tons partagé (DataTexture 3×1, NearestFilter). */
export function getToonGradient(): THREE.DataTexture {
  if (!sharedGradient) {
    const data = new Uint8Array([95, 95, 95, 255, 180, 180, 180, 255, 255, 255, 255, 255]);
    const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    sharedGradient = tex;
  }
  return sharedGradient;
}

/** MeshToonMaterial avec le gradient 3 tons partagé. */
export function createToonMaterial(params: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ gradientMap: getToonGradient(), ...params });
}

/** PRNG déterministe (mulberry32) pour un décor reproductible. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// GeometryBatch : accumule des primitives colorées (vertex colors) → 1 géométrie
// ---------------------------------------------------------------------------

const _ab = new THREE.Vector3();
const _ac = new THREE.Vector3();
const _n = new THREE.Vector3();

/**
 * Accumulateur de géométrie non indexée avec attributs position/normal/color.
 * Permet de fusionner tout ce qui partage un matériau en un seul draw call.
 */
export class GeometryBatch {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly parts: THREE.BufferGeometry[] = [];

  /** Triangle brut ; si `facing` est fourni, l'ordre est corrigé pour que la face avant regarde `facing`. */
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, facing?: THREE.Vector3): void {
    let p1 = b;
    let p2 = c;
    if (facing) {
      _ab.subVectors(b, a);
      _ac.subVectors(c, a);
      _n.crossVectors(_ab, _ac);
      if (_n.dot(facing) < 0) {
        p1 = c;
        p2 = b;
      }
    }
    this.pos.push(a.x, a.y, a.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    for (let k = 0; k < 3; k++) this.col.push(color.r, color.g, color.b);
  }

  /** Quad a-b-c-d (dans l'ordre du contour), orienté vers `facing`. */
  quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: THREE.Color,
    facing: THREE.Vector3,
  ): void {
    this.tri(a, b, c, color, facing);
    this.tri(a, c, d, color, facing);
  }

  /** Ajoute une géométrie Three (Box, Cylinder…) transformée et colorée uniformément. */
  add(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, color: THREE.Color | number): void {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    g.clearGroups();
    g.applyMatrix4(matrix);
    const c = typeof color === 'number' ? new THREE.Color(color) : color;
    const count = g.getAttribute('position').count;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.parts.push(g);
  }

  get isEmpty(): boolean {
    return this.pos.length === 0 && this.parts.length === 0;
  }

  /** Fusionne tout en une BufferGeometry (normales plates pour les triangles bruts). */
  build(): THREE.BufferGeometry {
    const list: THREE.BufferGeometry[] = [];
    if (this.pos.length > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
      g.computeVertexNormals();
      list.push(g);
    }
    list.push(...this.parts);
    if (list.length === 0) return new THREE.BufferGeometry();
    if (list.length === 1) return list[0];
    const merged = mergeGeometries(list, false);
    if (!merged) throw new Error('GeometryBatch: mergeGeometries a échoué');
    for (const g of list) g.dispose();
    return merged;
  }
}

/** Matrice de placement : position + base (xAxis, up, zAxis) + échelle. */
export function basisMatrix(
  pos: THREE.Vector3,
  xAxis: THREE.Vector3,
  zAxis: THREE.Vector3,
  out: THREE.Matrix4 = new THREE.Matrix4(),
): THREE.Matrix4 {
  out.makeBasis(xAxis, _upConst, zAxis);
  out.setPosition(pos);
  return out;
}

const _upConst = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------------------
// Spécifications
// ---------------------------------------------------------------------------

export interface RampSpec {
  /** Paramètre normalisé [0,1) du pied du tremplin. */
  t: number;
  /** Décalage latéral du centre du tremplin (m, + à droite). Défaut 0. */
  lateral?: number;
  /** Demi-largeur (m). Défaut 4.5. */
  halfWidth?: number;
  /** Longueur de la rampe (m). Défaut 6. */
  length?: number;
  /** Hauteur au bord de fuite (m). Défaut 1.4. */
  height?: number;
  /** Vitesse verticale au décollage (m/s). Défaut 7 (GLIDE_LAUNCH_UP pour un tremplin « vol »). */
  launchUp?: number;
  /** Vol plané : ce tremplin ouvre le « Parachute doré » ; `landingT` = t du début de l'atterrissage prévu. */
  glide?: GlideSpec;
}

/** Anneau de boost aérien, placé par rapport à la ligne centrale (axe = tangente de la piste). */
export interface AirRingSpec {
  /** Paramètre normalisé [0,1). */
  t: number;
  /** Décalage latéral (m, + à droite). Défaut 0. */
  lateral?: number;
  /** Hauteur du centre au-dessus de la ligne centrale (m). */
  height: number;
  /** Rayon de passage (m). Défaut GLIDE_RING_RADIUS. */
  radius?: number;
}

/** Pièce en l'air, placée par rapport à la ligne centrale. */
export interface AirCoinSpec {
  /** Paramètre normalisé [0,1). */
  t: number;
  /** Décalage latéral (m, + à droite). Défaut 0. */
  lateral?: number;
  /** Hauteur du centre de la pièce au-dessus de la ligne centrale (m). */
  height: number;
}

export interface BoostPadSpec {
  /** Paramètre normalisé [0,1) du début du pad. */
  t: number;
  /** Décalage latéral du centre (m, + à droite). */
  lateral: number;
  /** Longueur (m). Défaut 8. */
  length?: number;
  /** Demi-largeur (m). Défaut 2. */
  halfWidth?: number;
}

export interface TrackPalette {
  asphalt: number;
  roadLine: number;
  curbA: number;
  curbB: number;
  offroad: number;
  grass: number;
  wallColors: number[];
  wallTop: number;
  rampA: number;
  rampB: number;
  rampSide: number;
  checkerA: number;
  checkerB: number;
  padGlow: number;
  padBase: number;
}

export const DEFAULT_PALETTE: TrackPalette = {
  asphalt: 0x4b505c,
  roadLine: 0xf4f1e8,
  curbA: 0xe63946,
  curbB: 0xf8f8f8,
  offroad: 0x5aa83e,
  grass: 0x76c453,
  wallColors: [0x1d4fbf, 0xf8f8f8, 0xe63946],
  wallTop: 0xe8e8e8,
  rampA: 0xffd21f,
  rampB: 0x222222,
  rampSide: 0x333333,
  checkerA: 0x111111,
  checkerB: 0xffffff,
  padGlow: 0xffb300,
  padBase: 0x1b2a6b,
};

export interface TrackSpec {
  name: string;
  /**
   * Points de contrôle (x, y, z[, dévers]) de la spline fermée, dans le sens de la course. 4e valeur
   * optionnelle : dévers explicite (rad, + = virage à droite / bord droit plus bas, plafonné à
   * TRACK_BANK_MAX) ; absent → dévers automatique. Interpolé linéairement entre points de contrôle.
   */
  controlPoints: ReadonlyArray<ControlPoint>;
  /** Virages relevés (défaut : automatique modéré). `false` → circuit entièrement plat. */
  bank?: TrackBankSpec | false;
  roadHalfWidth: number;
  wallHalfWidth: number;
  ramps: RampSpec[];
  /** Vol plané : anneaux de boost aériens (facultatif). */
  airRings?: AirRingSpec[];
  /** Pièces en l'air (facultatif), en plus du placement automatique. */
  airCoins?: AirCoinSpec[];
  boostPads: BoostPadSpec[];
  /** Nombre d'échantillons précalculés (défaut 2000). */
  samples?: number;
  /** Distance (m) du spawn derrière la ligne de départ (t=0). Défaut 5. */
  spawnBehind?: number;
  /** Largeur du talus au-delà des murs, descendant jusqu'au sol (m). Défaut 30. */
  embankmentWidth?: number;
  /** Hauteur du sol plat géant. Défaut -0.3. */
  groundY?: number;
  /** Taille du sol plat (m). Défaut 1600. */
  groundSize?: number;
  environment?: TrackData['environment'];
  palette?: Partial<TrackPalette>;
  /** M2 — Rangées de boîtes à objets en travers de la route (t = paramètre normalisé, count 4–5, défaut 4). */
  itemBoxRows?: ItemBoxRowSpec[];
  /**
   * M2 — t croissants des portes de checkpoint (porte 0 = ligne d'arrivée, t = 0 ; ajoutée si absente).
   * Défaut : 12 portes uniformes.
   */
  checkpoints?: number[];
}

/** Point de contrôle : (x, y, z) + dévers explicite optionnel (rad). */
export type ControlPoint = readonly [number, number, number] | readonly [number, number, number, number];

/** Réglages de dévers d'un circuit (cf. TRACK_BANK_* dans physics/tuning.ts). */
export interface TrackBankSpec {
  /** Multiplicateur du dévers automatique (défaut 1 ; 0 = seulement les dévers explicites). */
  factor?: number;
  /** Plafond (rad), ≤ TRACK_BANK_MAX. */
  max?: number;
  /** Zones forcées à plat (ponts, tunnels, ouvrages) : plages [t0, t1] (t normalisé ; t0 > t1 = à cheval sur 0). */
  flat?: ReadonlyArray<readonly [number, number]>;
}

export interface ItemBoxRowSpec {
  /** Paramètre normalisé [0,1) de la rangée. */
  t: number;
  /** Nombre de boîtes (4–5). Défaut 4. */
  count?: number;
  /** Demi-largeur de la route à cet endroit (m), si elle n'est pas constante. */
  halfWidth?: number;
}

/** Marge (m) entre la boîte extrême d'une rangée et le bord de la route. */
export const ITEM_BOX_EDGE_MARGIN = 1.5;
/** Hauteur (m) du centre d'une boîte au-dessus du sol. */
export const ITEM_BOX_HEIGHT = 1.0;
/** Nombre de portes de checkpoint par défaut. */
export const DEFAULT_CHECKPOINT_COUNT = 12;
/** Grille de départ (DESIGN.md §6) : 12 places ; une course de 8 karts n'utilise que les 8 premières. */
export const GRID_SLOTS = RACE_MAX_RACERS;
export const GRID_COLUMN_OFFSET = 2;
export const GRID_ROW_SPACING = 6;
export const GRID_COLUMN_STAGGER = 3;

/** Valide/normalise une liste de checkpoints : t dans [0,1), strictement croissants, porte 0 à t = 0. */
export function normalizeCheckpoints(list: number[] | undefined): number[] {
  if (!list || list.length === 0) {
    return Array.from({ length: DEFAULT_CHECKPOINT_COUNT }, (_, i) => i / DEFAULT_CHECKPOINT_COUNT);
  }
  const out = list[0] === 0 ? [...list] : [0, ...list];
  for (let i = 0; i < out.length; i++) {
    const t = out[i];
    if (!(t >= 0 && t < 1)) throw new Error(`checkpoints : t hors de [0,1) (${t})`);
    if (i > 0 && t <= out[i - 1]) throw new Error(`checkpoints : t non croissants (${out[i - 1]} ≥ ${t})`);
  }
  return out;
}

/** Calcule les centres des boîtes à objets : rangées en travers, posées au sol + ITEM_BOX_HEIGHT selon la normale. */
export function computeItemBoxes(spline: TrackSpline, rows: ItemBoxRowSpec[]): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const p = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();
  for (const row of rows) {
    const half = Math.max(0, (row.halfWidth ?? spline.roadHalfWidth) - ITEM_BOX_EDGE_MARGIN);
    const count = Math.max(1, Math.round(row.count ?? 4));
    const s = (((row.t % 1) + 1) % 1) * spline.length;
    spline.frameAt(s, p, tan, right);
    for (let k = 0; k < count; k++) {
      const lat = count === 1 ? 0 : -half + (2 * half * k) / (count - 1);
      const x = p.x + right.x * lat;
      const z = p.z + right.z * lat;
      const hit = spline.sampleGround(x, z);
      const box = new THREE.Vector3(x, hit ? hit.height : p.y, z);
      if (hit) box.addScaledVector(hit.normal, ITEM_BOX_HEIGHT);
      else box.y += ITEM_BOX_HEIGHT;
      out.push(box);
    }
  }
  return out;
}

/** GRID_SLOTS emplacements de grille derrière la ligne (t = 0), le premier à `firstBehind` m. Index 0 = pole. */
export function computeGridSlots(
  spline: TrackSpline,
  firstBehind: number,
): { position: THREE.Vector3; forward: THREE.Vector3 }[] {
  const out: { position: THREE.Vector3; forward: THREE.Vector3 }[] = [];
  const right = new THREE.Vector3();
  for (let i = 0; i < GRID_SLOTS; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const behind = firstBehind + row * GRID_ROW_SPACING + col * GRID_COLUMN_STAGGER;
    const pos = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    spline.frameAt(spline.length - behind, pos, fwd, right);
    const lat = col === 0 ? -GRID_COLUMN_OFFSET : GRID_COLUMN_OFFSET;
    pos.addScaledVector(right, lat);
    const hit = spline.sampleGround(pos.x, pos.z);
    if (hit) pos.y = hit.height;
    out.push({ position: pos, forward: fwd });
  }
  return out;
}

export interface ResolvedRamp {
  s0: number;
  lateral: number;
  halfWidth: number;
  length: number;
  height: number;
  launchUp: number;
  info: RampInfo;
}

export interface ResolvedPad {
  s0: number;
  lateral: number;
  halfWidth: number;
  length: number;
}

// ---------------------------------------------------------------------------
// TrackSpline : échantillonnage, projection, requête de sol (sans allocation)
// ---------------------------------------------------------------------------

/**
 * Spline échantillonnée à pas d'abscisse curviligne constant.
 * Hypothèse de correction de la recherche locale : deux portions non adjacentes de
 * la ligne centrale sont séparées d'au moins 2 × (wallHalfWidth + 4) m.
 */
export class TrackSpline {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  readonly n: number;
  readonly ds: number;
  readonly roadHalfWidth: number;
  readonly wallHalfWidth: number;
  readonly embankmentWidth: number;
  readonly groundY: number;
  readonly px: Float64Array;
  readonly py: Float64Array;
  readonly pz: Float64Array;
  /** Tangente horizontale unitaire. */
  readonly tx: Float64Array;
  readonly tz: Float64Array;
  /** Pente dy/dh (sans unité). */
  readonly grade: Float64Array;
  /**
   * Dévers par échantillon (rad, + = virage à droite : bord droit plus bas). Nul tant que `setBank` /
   * `computeBank` n'a pas été appelé (splines de pré-calcul des villes : plates).
   */
  readonly bank: Float64Array;
  /** tan(bank) par échantillon. */
  readonly bankTan: Float64Array;
  /** true si au moins un échantillon est relevé. */
  banked = false;
  ramps: ResolvedRamp[] = [];
  pads: ResolvedPad[] = [];

  private memo = 0;
  private readonly window = 48;
  private localAcceptSq: number;
  // Résultat de `locate` (scratch)
  private segA = 0;
  private segF = 0;
  private locLat = 0;

  private readonly proj: TrackProjection = {
    t: 0,
    point: new THREE.Vector3(),
    tangent: new THREE.Vector3(0, 0, 1),
    lateral: 0,
  };
  private readonly hit: GroundHit = { height: 0, normal: new THREE.Vector3(0, 1, 0), surface: 'road' };

  constructor(
    points: ReadonlyArray<ControlPoint>,
    roadHalfWidth: number,
    wallHalfWidth: number,
    samples = 2000,
    embankmentWidth = 30,
    groundY = -0.3,
  ) {
    this.curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      true,
      'centripetal',
    );
    this.curve.arcLengthDivisions = samples * 4;
    this.length = this.curve.getLength();
    this.n = samples;
    this.ds = this.length / samples;
    this.roadHalfWidth = roadHalfWidth;
    this.wallHalfWidth = wallHalfWidth;
    this.embankmentWidth = embankmentWidth;
    this.groundY = groundY;
    this.localAcceptSq = (wallHalfWidth + 4) * (wallHalfWidth + 4);
    const n = samples;
    this.px = new Float64Array(n);
    this.py = new Float64Array(n);
    this.pz = new Float64Array(n);
    this.tx = new Float64Array(n);
    this.tz = new Float64Array(n);
    this.grade = new Float64Array(n);
    this.bank = new Float64Array(n);
    this.bankTan = new Float64Array(n);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      this.curve.getPointAt(i / n, v);
      this.px[i] = v.x;
      this.py[i] = v.y;
      this.pz[i] = v.z;
    }
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n;
      const b = (i + 1) % n;
      const dx = this.px[b] - this.px[a];
      const dz = this.pz[b] - this.pz[a];
      const h = Math.hypot(dx, dz) || 1;
      this.tx[i] = dx / h;
      this.tz[i] = dz / h;
      this.grade[i] = (this.py[b] - this.py[a]) / h;
    }
  }

  /**
   * Circuit aux portions proches (épingles serrées) : la recherche locale n'est crue qu'à moins de `r` m de l'axe, sinon tout
   * le tracé est revu. `r` = la moitié de l'écart entre portions garantit la bonne portion.
   */
  trustWithin(r: number): void {
    this.localAcceptSq = r * r;
  }

  /** Ramène une différence d'abscisse dans [-L/2, L/2). */
  wrapDelta(d: number): number {
    const L = this.length;
    d = d % L;
    if (d < -L / 2) d += L;
    else if (d >= L / 2) d -= L;
    return d;
  }

  /**
   * Calcule le dévers (cf. TRACK_BANK_* et `TrackBankSpec`) : automatique = f(courbure lissée), explicite
   * par point de contrôle (4e valeur), interpolé ; forcé à plat sur `flatS` (plages d'abscisse [s0, s1] en m,
   * s0 > s1 = à cheval sur la ligne) avec un raccord de TRACK_BANK_FLAT_BLEND m.
   */
  computeBank(points: ReadonlyArray<ControlPoint>, spec: TrackBankSpec, flatS: ReadonlyArray<readonly [number, number]>): void {
    const n = this.n;
    const ds = this.ds;
    const max = Math.min(T.TRACK_BANK_MAX, spec.max ?? T.TRACK_BANK_MAX);
    const factor = spec.factor ?? 1;
    // 1. Courbure signée (+ = droite) puis lissage (moyenne glissante circulaire).
    const kap = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i - 1 + n) % n;
      const b = (i + 1) % n;
      const dtx = this.tx[b] - this.tx[a];
      const dtz = this.tz[b] - this.tz[a];
      kap[i] = (dtx * -this.tz[i] + dtz * this.tx[i]) / (2 * ds);
    }
    const w = Math.max(1, Math.round(T.TRACK_BANK_SMOOTH / ds));
    const sm = new Float64Array(n);
    let acc = 0;
    for (let k = -w; k <= w; k++) acc += kap[((k % n) + n) % n];
    for (let i = 0; i < n; i++) {
      sm[i] = acc / (2 * w + 1);
      acc += kap[(i + w + 1) % n] - kap[(((i - w) % n) + n) % n];
    }
    // 2. Automatique.
    const auto = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const c = Math.abs(sm[i]) - T.TRACK_BANK_MIN_CURVATURE;
      auto[i] = c > 0 ? Math.sign(sm[i]) * Math.min(max, factor * T.TRACK_BANK_AUTO_FACTOR * c) : 0;
    }
    // 3. Dévers explicites par point de contrôle (interpolés ; auto si absent à une extrémité).
    const out = this.bank;
    out.set(auto);
    if (points.some((q) => q.length > 3)) {
      const cps = points.map((q) => {
        let best = 0;
        let bd = Infinity;
        for (let i = 0; i < n; i++) {
          const d = (this.px[i] - q[0]) ** 2 + (this.pz[i] - q[2]) ** 2 + (this.py[i] - q[1]) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
        const e = q.length > 3 ? (q as readonly [number, number, number, number])[3] : undefined;
        return { i: best, v: e === undefined ? undefined : Math.max(-max, Math.min(max, e)) };
      });
      const m = cps.length;
      for (let k = 0; k < m; k++) {
        const A = cps[k];
        const B = cps[(k + 1) % m];
        if (A.v === undefined && B.v === undefined) continue;
        const span = (B.i - A.i + n) % n || n;
        for (let q = 0; q < span; q++) {
          const i = (A.i + q) % n;
          const f = q / span;
          const va = A.v ?? auto[i];
          const vb = B.v ?? auto[i];
          out[i] = va + (vb - va) * f;
        }
      }
    }
    // 4. Zones plates + raccord.
    const L = this.length;
    const blend = T.TRACK_BANK_FLAT_BLEND;
    for (let i = 0; i < n; i++) {
      const s = i * ds;
      let mask = 1;
      for (const [s0, s1] of flatS) {
        const len = (((s1 - s0) % L) + L) % L;
        const d = (((s - s0) % L) + L) % L; // distance après s0
        if (d <= len) {
          mask = 0;
          break;
        }
        const after = d - len; // distance après s1
        const before = L - d; // distance avant s0
        mask = Math.min(mask, Math.min(after, before) / blend);
      }
      if (mask < 1) out[i] *= Math.max(0, mask);
    }
    this.banked = false;
    for (let i = 0; i < n; i++) {
      this.bankTan[i] = Math.tan(out[i]);
      if (out[i] !== 0) this.banked = true;
    }
  }

  /** tan(dévers) interpolé à l'abscisse s. */
  bankTanAt(s: number): number {
    const n = this.n;
    let u = (s / this.ds) % n;
    if (u < 0) u += n;
    const a = Math.floor(u) % n;
    const b = (a + 1) % n;
    const f = u - Math.floor(u);
    return this.bankTan[a] + (this.bankTan[b] - this.bankTan[a]) * f;
  }

  /**
   * Surélévation (m) due au dévers au latéral `lat` pour tan(dévers) = `tb` : pivot sur le bord intérieur
   * de la chaussée (0 côté intérieur), 2·R·|tb| au bord extérieur, constante sur les bas-côtés jusqu'aux
   * murs. Au-delà des murs (talus, décor, raccourcis) : rien ne change — le mur extérieur sert de mur de
   * soutènement (face extérieure prolongée jusqu'au sol d'origine).
   */
  bankOffset(tb: number, lat: number): number {
    if (tb === 0) return 0;
    const R = this.roadHalfWidth;
    const l = lat < -R ? -R : lat > R ? R : lat;
    return R * Math.abs(tb) - tb * l;
  }

  /** Hauteur de la ligne centrale d'origine (sans dévers) à l'abscisse s. */
  baseY(s: number): number {
    const n = this.n;
    let u = (s / this.ds) % n;
    if (u < 0) u += n;
    const a = Math.floor(u) % n;
    const b = (a + 1) % n;
    const f = u - Math.floor(u);
    return this.py[a] + (this.py[b] - this.py[a]) * f;
  }

  /** Hauteur de la surface relevée (hors tremplins) à l'abscisse s et au latéral lat (|lat| ≤ W). Construction/décor. */
  surfaceY(s: number, lat: number): number {
    return this.baseY(s) + this.bankOffset(this.bankTanAt(s), lat);
  }

  /** Repère à l'abscisse s : point (avec y), tangente horizontale, droite. Pour la construction. */
  frameAt(s: number, outPoint: THREE.Vector3, outTangent: THREE.Vector3, outRight: THREE.Vector3): void {
    const n = this.n;
    let u = (s / this.ds) % n;
    if (u < 0) u += n;
    const a = Math.floor(u) % n;
    const b = (a + 1) % n;
    const f = u - Math.floor(u);
    outPoint.set(
      this.px[a] + (this.px[b] - this.px[a]) * f,
      this.py[a] + (this.py[b] - this.py[a]) * f,
      this.pz[a] + (this.pz[b] - this.pz[a]) * f,
    );
    outTangent.set(this.tx[a] + (this.tx[b] - this.tx[a]) * f, 0, this.tz[a] + (this.tz[b] - this.tz[a]) * f).normalize();
    outRight.set(-outTangent.z, 0, outTangent.x);
  }

  /** Localise (x,z) : segment [segA, segA+1], fraction segF, latéral signé locLat. */
  private locate(x: number, z: number): void {
    const n = this.n;
    const px = this.px;
    const pz = this.pz;
    let best = 0;
    let bestD = Infinity;
    let bestK = 0;
    const w = this.window;
    const m = this.memo;
    for (let k = -w; k <= w; k++) {
      let i = m + k;
      if (i < 0) i += n;
      else if (i >= n) i -= n;
      const dx = px[i] - x;
      const dz = pz[i] - z;
      const d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = i;
        bestK = k;
      }
    }
    if (bestK <= -w || bestK >= w || bestD > this.localAcceptSq) {
      // Repli global (saut, téléportation, autre kart, hors piste lointain).
      bestD = Infinity;
      for (let i = 0; i < n; i++) {
        const dx = px[i] - x;
        const dz = pz[i] - z;
        const d = dx * dx + dz * dz;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    this.memo = best;

    // Affinage sur les deux segments adjacents.
    const prev = (best - 1 + n) % n;
    const next = (best + 1) % n;
    let segA = prev;
    let segF = 0;
    let segD = Infinity;
    for (let pass = 0; pass < 2; pass++) {
      const a = pass === 0 ? prev : best;
      const b = pass === 0 ? best : next;
      const ex = px[b] - px[a];
      const ez = pz[b] - pz[a];
      const len2 = ex * ex + ez * ez || 1e-9;
      let f = ((x - px[a]) * ex + (z - pz[a]) * ez) / len2;
      if (f < 0) f = 0;
      else if (f > 1) f = 1;
      const qx = px[a] + ex * f - x;
      const qz = pz[a] + ez * f - z;
      const d = qx * qx + qz * qz;
      if (d < segD) {
        segD = d;
        segA = a;
        segF = f;
      }
    }
    this.segA = segA;
    this.segF = segF;
    const b = (segA + 1) % n;
    const cx = px[segA] + (px[b] - px[segA]) * segF;
    const cz = pz[segA] + (pz[b] - pz[segA]) * segF;
    let tx = this.tx[segA] + (this.tx[b] - this.tx[segA]) * segF;
    let tz = this.tz[segA] + (this.tz[b] - this.tz[segA]) * segF;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    // right = (-tz, 0, tx)
    this.locLat = (x - cx) * -tz + (z - cz) * tx;
  }

  /** Projection sur la ligne centrale. Objet retourné réutilisé (copier si besoin). */
  project(p: THREE.Vector3): TrackProjection {
    this.locate(p.x, p.z);
    const n = this.n;
    const a = this.segA;
    const b = (a + 1) % n;
    const f = this.segF;
    const out = this.proj;
    out.t = ((a + f) / n) % 1;
    out.point.set(
      this.px[a] + (this.px[b] - this.px[a]) * f,
      this.py[a] + (this.py[b] - this.py[a]) * f,
      this.pz[a] + (this.pz[b] - this.pz[a]) * f,
    );
    out.tangent.set(this.tx[a] + (this.tx[b] - this.tx[a]) * f, 0, this.tz[a] + (this.tz[b] - this.tz[a]) * f).normalize();
    out.lateral = this.locLat;
    // Point de la ligne centrale posé sur la chaussée relevée (respawn, caméra).
    if (this.banked) out.point.y += this.bankOffset(this.bankTan[a] + (this.bankTan[b] - this.bankTan[a]) * f, 0);
    return out;
  }

  /** Requête de sol sous (x, z). Objet retourné réutilisé. `null` si hors du monde. */
  sampleGround(x: number, z: number): GroundHit | null {
    this.locate(x, z);
    const lat = this.locLat;
    const absLat = Math.abs(lat);
    const W = this.wallHalfWidth;
    if (absLat > W + this.embankmentWidth) return null;
    const n = this.n;
    const a = this.segA;
    const b = (a + 1) % n;
    const f = this.segF;
    let h = this.py[a] + (this.py[b] - this.py[a]) * f;
    let g = this.grade[a] + (this.grade[b] - this.grade[a]) * f;
    let tx = this.tx[a] + (this.tx[b] - this.tx[a]) * f;
    let tz = this.tz[a] + (this.tz[b] - this.tz[a]) * f;
    const tl = Math.hypot(tx, tz) || 1;
    tx /= tl;
    tz /= tl;
    const hit = this.hit;
    const s = (a + f) * this.ds;
    let surface: GroundHit['surface'] = absLat <= this.roadHalfWidth ? 'road' : 'offroad';
    let nx = 0;
    let ny = 1;
    let nz = 0;
    // Dévers : surélévation au latéral (pivot bord intérieur), pente latérale −tb sur la chaussée.
    const tb = this.banked ? this.bankTan[a] + (this.bankTan[b] - this.bankTan[a]) * f : 0;
    if (absLat <= W) h += this.bankOffset(tb, lat);
    let bonus = 0;

    if (absLat > W) {
      // Talus : descend de la hauteur de piste jusqu'au sol plat.
      const k = (absLat - W) / this.embankmentWidth;
      const hTop = h;
      h = hTop + (this.groundY - hTop) * k;
      // h = hTop + slope·(|lat| − W), lat = (x−cx)(−tz) + (z−cz)tx ⇒ ∇h = slope·sg·(−tz, tx)
      const slope = (this.groundY - hTop) / this.embankmentWidth;
      const sg = lat >= 0 ? 1 : -1;
      nx = slope * sg * tz;
      nz = -slope * sg * tx;
      ny = 1;
      surface = 'offroad';
    } else {
      let rampDone = false;
      for (let r = 0; r < this.ramps.length; r++) {
        const ramp = this.ramps[r];
        const d = this.wrapDelta(s - ramp.s0);
        if (d >= 0 && d <= ramp.length && Math.abs(lat - ramp.lateral) <= ramp.halfWidth) {
          h += (ramp.height * d) / ramp.length;
          g += ramp.height / ramp.length;
          surface = 'ramp';
          rampDone = true;
          break;
        }
      }
      if (!rampDone) {
        for (let r = 0; r < this.pads.length; r++) {
          const pad = this.pads[r];
          const d = this.wrapDelta(s - pad.s0);
          if (d >= 0 && d <= pad.length && Math.abs(lat - pad.lateral) <= pad.halfWidth) {
            surface = 'boost';
            break;
          }
        }
      }
      nx = -g * tx;
      nz = -g * tz;
      if (tb !== 0 && absLat < this.roadHalfWidth) {
        // ∇h += −tb · right, right = (−tz, 0, tx) ⇒ n += tb · right
        nx -= tb * tz;
        nz += tb * tx;
        bonus = Math.min(1, Math.abs(Math.atan(tb)) / T.TRACK_BANK_MAX);
      }
    }
    hit.height = h;
    hit.surface = surface;
    hit.normal.set(nx, ny, nz).normalize();
    // Modulateurs : toujours réécrits (objet partagé) ; bonus « effet rail » sur la chaussée relevée.
    hit.grip = 1 + T.TRACK_BANK_GRIP_BONUS * bonus;
    hit.speedMult = 1 + T.TRACK_BANK_SPEED_BONUS * bonus;
    return hit;
  }

  /** Hauteur du terrain visuel (piste, talus ou sol plat) — pour poser le décor. */
  terrainHeight(x: number, z: number): number {
    this.locate(x, z);
    const absLat = Math.abs(this.locLat);
    const W = this.wallHalfWidth;
    const a = this.segA;
    const b = (a + 1) % this.n;
    const f = this.segF;
    const h = this.py[a] + (this.py[b] - this.py[a]) * f;
    if (absLat <= W) return this.banked ? h + this.bankOffset(this.bankTan[a] + (this.bankTan[b] - this.bankTan[a]) * f, this.locLat) : h;
    if (absLat >= W + this.embankmentWidth) return this.groundY;
    const k = (absLat - W) / this.embankmentWidth;
    return h + (this.groundY - h) * k;
  }

  /** Abscisse (m) et latéral signé trouvés par la dernière requête (`project`, `sampleGround`, `lateralOf`), sans recalcul. */
  get lastS(): number {
    return (this.segA + this.segF) * this.ds;
  }
  get lastLateral(): number {
    return this.locLat;
  }

  /** Latéral signé de (x,z) (m). */
  lateralOf(x: number, z: number): number {
    this.locate(x, z);
    return this.locLat;
  }
}

// ---------------------------------------------------------------------------
// Construction du visuel + TrackData
// ---------------------------------------------------------------------------

export interface TrackMaterials {
  /** Terrain (route, vibreurs, herbe, sol) : vertex colors, reçoit les ombres. */
  terrain: THREE.MeshToonMaterial;
  /** Structures (murs, tremplins, props) : vertex colors, projette/reçoit les ombres. */
  structure: THREE.MeshToonMaterial;
  /** Pads de boost : texture chevrons émissive animée. */
  pad: THREE.MeshToonMaterial;
}

export interface BuiltTrack extends TrackData {
  spline: TrackSpline;
  materials: TrackMaterials;
  /** Groupe où ajouter le décor spécifique au circuit. */
  decor: THREE.Group;
  resolvedRamps: ResolvedRamp[];
  boostPads: ResolvedPad[];
  /** Ajoute une animation de décor appelée par `update`. */
  addUpdater(fn: (dt: number, time: number) => void): void;
  update(dt: number, time: number): void;
}

/** Texture chevrons (pointe vers +v = sens de la course), générée en mémoire. */
function createChevronTexture(glowHex: number, baseHex: number): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  const glow = new THREE.Color(glowHex);
  const base = new THREE.Color(baseHex);
  glow.convertLinearToSRGB();
  base.convertLinearToSRGB();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const w = v + Math.abs(u - 0.5) * 0.9;
      const fr = w - Math.floor(w);
      const on = fr > 0.25 && fr < 0.6;
      const c = on ? glow : base;
      const o = (y * size + x) * 4;
      data[o] = Math.round(c.r * 255);
      data[o + 1] = Math.round(c.g * 255);
      data[o + 2] = Math.round(c.b * 255);
      data[o + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Construit le circuit complet (visuel + requêtes) à partir d'une spécification. */
export function buildTrack(spec: TrackSpec): BuiltTrack {
  const pal: TrackPalette = { ...DEFAULT_PALETTE, ...spec.palette };
  const R = spec.roadHalfWidth;
  const W = spec.wallHalfWidth;
  const emb = spec.embankmentWidth ?? 30;
  const groundY = spec.groundY ?? -0.3;
  const spline = new TrackSpline(spec.controlPoints, R, W, spec.samples ?? 2000, emb, groundY);
  const L = spline.length;

  // --- Tremplins & pads résolus
  const resolvedRamps: ResolvedRamp[] = spec.ramps.map((r) => {
    const s0 = (((r.t % 1) + 1) % 1) * L;
    const pos = new THREE.Vector3();
    const fwd = new THREE.Vector3();
    const right = new THREE.Vector3();
    spline.frameAt(s0, pos, fwd, right);
    const lateral = r.lateral ?? 0;
    pos.addScaledVector(right, lateral);
    const launchUp = r.launchUp ?? (r.glide ? T.GLIDE_LAUNCH_UP : 7);
    return {
      s0,
      lateral,
      halfWidth: r.halfWidth ?? 4.5,
      length: r.length ?? 6,
      height: r.height ?? 1.4,
      launchUp,
      info: { position: pos, forward: fwd, launchUp, ...(r.glide ? { glide: { ...r.glide } } : {}) },
    };
  });
  const airRings: AirRing[] | undefined = spec.airRings?.map((r) => {
    const position = new THREE.Vector3();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    spline.frameAt((((r.t % 1) + 1) % 1) * L, position, forward, right);
    position.addScaledVector(right, r.lateral ?? 0);
    position.y += r.height;
    return { position, forward, radius: r.radius ?? T.GLIDE_RING_RADIUS };
  });
  const airCoins: THREE.Vector3[] | undefined = spec.airCoins?.map((c) => {
    const position = new THREE.Vector3();
    const right = new THREE.Vector3();
    spline.frameAt((((c.t % 1) + 1) % 1) * L, position, new THREE.Vector3(), right);
    position.addScaledVector(right, c.lateral ?? 0);
    position.y += c.height;
    return position;
  });
  const pads: ResolvedPad[] = spec.boostPads.map((p) => ({
    s0: (((p.t % 1) + 1) % 1) * L,
    lateral: p.lateral,
    halfWidth: p.halfWidth ?? 2,
    length: p.length ?? 8,
  }));
  spline.ramps = resolvedRamps;
  spline.pads = pads;

  // --- Virages relevés : zones plates = départ/grille, tremplins (+ marge), zones de la ville.
  if (spec.bank !== false) {
    const bankSpec = spec.bank ?? {};
    const flatS: Array<readonly [number, number]> = [[L - T.TRACK_BANK_START_BEHIND, T.TRACK_BANK_START_AHEAD]];
    for (const r of resolvedRamps) flatS.push([r.s0 - T.TRACK_BANK_RAMP_MARGIN, r.s0 + r.length + T.TRACK_BANK_RAMP_MARGIN]);
    for (const [t0, t1] of bankSpec.flat ?? []) flatS.push([t0 * L, t1 * L]);
    spline.computeBank(spec.controlPoints, bankSpec, flatS);
  }

  // --- Matériaux
  const chevron = createChevronTexture(pal.padGlow, pal.padBase);
  const materials: TrackMaterials = {
    terrain: createToonMaterial({ vertexColors: true }),
    structure: createToonMaterial({ vertexColors: true }),
    pad: createToonMaterial({
      map: chevron,
      emissive: new THREE.Color(pal.padGlow),
      emissiveMap: chevron,
      emissiveIntensity: 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  };

  const terrain = new GeometryBatch();
  const structure = new GeometryBatch();
  const C = (hex: number): THREE.Color => new THREE.Color(hex);
  const cAsphalt = C(pal.asphalt);
  const cLine = C(pal.roadLine);
  const cCurbA = C(pal.curbA);
  const cCurbB = C(pal.curbB);
  const cOff = C(pal.offroad);
  const cGrass = C(pal.grass);
  const cWalls = pal.wallColors.map(C);
  const cWallTop = C(pal.wallTop);
  const cCheckA = C(pal.checkerA);
  const cCheckB = C(pal.checkerB);
  const up = new THREE.Vector3(0, 1, 0);

  // Segments visuels (≈1 m)
  const stride = Math.max(1, Math.round(1 / spline.ds));
  const nSeg = Math.floor(spline.n / stride);
  const segSample = (j: number): number => ((j % nSeg) * stride) % spline.n;
  const pt = (j: number, lat: number, y: number, out: THREE.Vector3): THREE.Vector3 => {
    const i = segSample(j);
    return out.set(spline.px[i] - spline.tz[i] * lat, y, spline.pz[i] + spline.tx[i] * lat);
  };
  /** Surélévation de dévers au segment j, latéral lat (bornée aux murs). */
  const bOff = (j: number, lat: number): number => spline.bankOffset(spline.bankTan[segSample(j)], Math.max(-W, Math.min(W, lat)));
  const baseY = (j: number): number => spline.py[segSample(j)];
  const v0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();
  const v3 = new THREE.Vector3();
  const face = new THREE.Vector3();

  /** Bande entre deux latéraux, hauteurs relatives (ou absolues pour le talus). */
  const strip = (
    batch: GeometryBatch,
    j: number,
    latA: number,
    latB: number,
    yA: (j: number, lat: number) => number,
    yB: (j: number, lat: number) => number,
    color: THREE.Color,
  ): void => {
    pt(j, latA, yA(j, latA), v0);
    pt(j + 1, latA, yA(j + 1, latA), v1);
    pt(j + 1, latB, yB(j + 1, latB), v2);
    pt(j, latB, yB(j, latB), v3);
    batch.quad(v0, v1, v2, v3, color, up);
  };

  const lineStartSegs = Math.ceil(3 / (stride * spline.ds)); // damier sur ~3 m après t=0
  const curbW = 1.2;
  const lineHalf = 0.15;
  const yRoad = (j: number, lat: number): number => baseY(j) + bOff(j, lat) + 0.02;
  const yCurb = (j: number, lat: number): number => baseY(j) + bOff(j, lat) + 0.05;
  const yOff = (j: number, lat: number): number => baseY(j) + bOff(j, lat);
  const yGround = (): number => groundY - 0.02;

  for (let j = 0; j < nSeg; j++) {
    const sMid = (j + 0.5) * stride * spline.ds;
    // Route
    if (j < lineStartSegs) {
      const cols = 8;
      const span = 2 * (R - curbW);
      for (let c = 0; c < cols; c++) {
        const la = -R + curbW + (span * c) / cols;
        const lb = la + span / cols;
        strip(terrain, j, la, lb, yRoad, yRoad, (c + j) % 2 === 0 ? cCheckA : cCheckB);
      }
    } else {
      strip(terrain, j, -R + curbW, -lineHalf, yRoad, yRoad, cAsphalt);
      strip(terrain, j, lineHalf, R - curbW, yRoad, yRoad, cAsphalt);
      const dash = Math.floor(sMid / 3) % 2 === 0;
      strip(terrain, j, -lineHalf, lineHalf, yRoad, yRoad, dash ? cLine : cAsphalt);
    }
    // Vibreurs (alternance ~2 m)
    const curbCol = Math.floor(sMid / 2) % 2 === 0 ? cCurbA : cCurbB;
    strip(terrain, j, -R, -R + curbW, yCurb, yCurb, curbCol);
    strip(terrain, j, R - curbW, R, yCurb, yCurb, curbCol);
    // Bas-côté
    strip(terrain, j, -W - 0.5, -R, yOff, yOff, cOff);
    strip(terrain, j, R, W + 0.5, yOff, yOff, cOff);
    // Talus jusqu'au sol plat (part du niveau d'origine : le dévers s'arrête aux murs)
    strip(terrain, j, -W - emb, -W - 0.5, yGround, baseY, cGrass);
    strip(terrain, j, W + 0.5, W + emb, baseY, yGround, cGrass);

    // Murs bas tricolores (h 0.9, épaisseur 0.5)
    const wallCol = cWalls[Math.floor(sMid / 4) % cWalls.length];
    const wh = 0.9;
    const i0 = segSample(j);
    for (const side of [-1, 1]) {
      const inner = side * W;
      const outer = side * (W + 0.5);
      const yb = (jj: number, lat: number): number => baseY(jj) + (lat === inner ? bOff(jj, lat) : 0) - 0.1;
      const yt = (jj: number, lat: number): number => baseY(jj) + bOff(jj, lat) + wh;
      // face intérieure (regarde vers la route)
      face.set(spline.tz[i0] * side, 0, -spline.tx[i0] * side);
      pt(j, inner, yb(j, inner), v0);
      pt(j + 1, inner, yb(j + 1, inner), v1);
      pt(j + 1, inner, yt(j + 1, inner), v2);
      pt(j, inner, yt(j, inner), v3);
      structure.quad(v0, v1, v2, v3, wallCol, face);
      // face extérieure
      face.multiplyScalar(-1);
      pt(j, outer, yb(j, outer), v0);
      pt(j + 1, outer, yb(j + 1, outer), v1);
      pt(j + 1, outer, yt(j + 1, outer), v2);
      pt(j, outer, yt(j, outer), v3);
      structure.quad(v0, v1, v2, v3, wallCol, face);
      // dessus
      strip(structure, j, inner, outer, yt, yt, cWallTop);
    }
  }

  // Sol plat géant
  {
    let cx = 0;
    let cz = 0;
    for (let i = 0; i < spline.n; i++) {
      cx += spline.px[i];
      cz += spline.pz[i];
    }
    cx /= spline.n;
    cz /= spline.n;
    const hs = (spec.groundSize ?? 1600) / 2;
    terrain.quad(
      v0.set(cx - hs, groundY, cz - hs),
      v1.set(cx + hs, groundY, cz - hs),
      v2.set(cx + hs, groundY, cz + hs),
      v3.set(cx - hs, groundY, cz + hs),
      cGrass,
      up,
    );
  }

  // Tremplins : rampe inclinée à bandes jaune/noir + flancs + face arrière
  {
    const cA = C(pal.rampA);
    const cB = C(pal.rampB);
    const cSide = C(pal.rampSide);
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const steps = 6;
    const corner = (s: number, lat: number, dy: number, out: THREE.Vector3): THREE.Vector3 => {
      spline.frameAt(s, p, t, r);
      return out.set(p.x + r.x * lat, spline.surfaceY(s, lat) + dy, p.z + r.z * lat);
    };
    const a0 = new THREE.Vector3();
    const a1 = new THREE.Vector3();
    const b0 = new THREE.Vector3();
    const b1 = new THREE.Vector3();
    for (const ramp of resolvedRamps) {
      const la = ramp.lateral - ramp.halfWidth;
      const lb = ramp.lateral + ramp.halfWidth;
      for (let k = 0; k < steps; k++) {
        const sA = ramp.s0 + (ramp.length * k) / steps;
        const sB = ramp.s0 + (ramp.length * (k + 1)) / steps;
        const hA = (ramp.height * k) / steps + 0.03;
        const hB = (ramp.height * (k + 1)) / steps + 0.03;
        // dessus
        corner(sA, la, hA, a0);
        corner(sB, la, hB, a1);
        corner(sB, lb, hB, b1);
        corner(sA, lb, hA, b0);
        structure.quad(a0, a1, b1, b0, k % 2 === 0 ? cA : cB, up);
        // flancs
        for (const lat of [la, lb]) {
          corner(sA, lat, 0, v0);
          corner(sB, lat, 0, v1);
          corner(sB, lat, hB, v2);
          corner(sA, lat, hA, v3);
          spline.frameAt(sA, p, t, r);
          face.copy(r).multiplyScalar(lat === la ? -1 : 1);
          structure.quad(v0, v1, v2, v3, cSide, face);
        }
      }
      // face arrière verticale
      const sE = ramp.s0 + ramp.length;
      corner(sE, la, 0, v0);
      corner(sE, lb, 0, v1);
      corner(sE, lb, ramp.height + 0.03, v2);
      corner(sE, la, ramp.height + 0.03, v3);
      spline.frameAt(sE, p, t, r);
      structure.quad(v0, v1, v2, v3, cB, t);
    }
  }

  // Pads de boost (UV : u en travers, v le long ; 1 chevron / 2 m)
  const padMesh = (() => {
    const pos: number[] = [];
    const uv: number[] = [];
    const nor: number[] = [];
    const p = new THREE.Vector3();
    const t = new THREE.Vector3();
    const r = new THREE.Vector3();
    const steps = 8;
    for (const pad of pads) {
      const la = pad.lateral - pad.halfWidth;
      const lb = pad.lateral + pad.halfWidth;
      for (let k = 0; k < steps; k++) {
        const quadPts: number[][] = [];
        for (const [kk, lat, u] of [
          [k, la, 0],
          [k + 1, la, 0],
          [k + 1, lb, 1],
          [k, lb, 1],
        ] as const) {
          const s = pad.s0 + (pad.length * kk) / steps;
          spline.frameAt(s, p, t, r);
          quadPts.push([p.x + r.x * lat, spline.surfaceY(s, lat) + 0.04, p.z + r.z * lat, u, (pad.length * kk) / steps / 2]);
        }
        // Ordre (0,1,2)(0,2,3) : vérifie l'orientation vers le haut
        const [q0, q1, q2, q3] = quadPts;
        const e1x = q1[0] - q0[0];
        const e1z = q1[2] - q0[2];
        const e2x = q2[0] - q0[0];
        const e2z = q2[2] - q0[2];
        const ny = e1z * e2x - e1x * e2z;
        const order = ny >= 0 ? [q0, q1, q2, q0, q2, q3] : [q0, q2, q1, q0, q3, q2];
        for (const q of order) {
          pos.push(q[0], q[1], q[2]);
          uv.push(q[3], q[4]);
          nor.push(0, 1, 0);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = new THREE.Mesh(g, materials.pad);
    m.name = 'boostPads';
    m.receiveShadow = true;
    return m;
  })();

  // --- Assemblage
  const root = new THREE.Group();
  root.name = `track:${spec.name}`;
  const terrainMesh = new THREE.Mesh(terrain.build(), materials.terrain);
  terrainMesh.name = 'terrain';
  terrainMesh.receiveShadow = true;
  const structureMesh = new THREE.Mesh(structure.build(), materials.structure);
  structureMesh.name = 'structures';
  structureMesh.castShadow = true;
  structureMesh.receiveShadow = true;
  // Déjà posés sur la chaussée relevée : exclus du drapage du décor (bankDrape.ts).
  terrainMesh.userData.bankAware = true;
  structureMesh.userData.bankAware = true;
  padMesh.userData.bankAware = true;
  const decor = new THREE.Group();
  decor.name = 'decor';
  root.add(terrainMesh, structureMesh, padMesh, decor);

  // --- Spawn (derrière la ligne de départ, face au sens de la course)
  const spawnPos = new THREE.Vector3();
  const spawnFwd = new THREE.Vector3();
  const spawnRight = new THREE.Vector3();
  const spawnBehind = spec.spawnBehind ?? 5;
  spline.frameAt(L - spawnBehind, spawnPos, spawnFwd, spawnRight);

  // --- M2 : boîtes à objets, checkpoints, grille de départ
  const itemBoxes = computeItemBoxes(spline, spec.itemBoxRows ?? []);
  const checkpoints = normalizeCheckpoints(spec.checkpoints);
  const gridSlots = computeGridSlots(spline, spawnBehind);

  const updaters: Array<(dt: number, time: number) => void> = [];
  updaters.push((dt, time) => {
    chevron.offset.y -= dt * 1.6;
    if (chevron.offset.y < -1000) chevron.offset.y += 1000;
    materials.pad.emissiveIntensity = 0.9 + 0.5 * Math.sin(time * 7);
  });

  const built: BuiltTrack = {
    name: spec.name,
    root,
    centerline: spline.curve,
    roadHalfWidth: R,
    wallHalfWidth: W,
    length: L,
    spawn: { position: spawnPos, forward: spawnFwd },
    ramps: resolvedRamps.map((r) => r.info),
    ...(airRings ? { airRings } : {}),
    ...(airCoins ? { airCoins } : {}),
    itemBoxes,
    checkpoints,
    gridSlots,
    sampleGround: (x, z) => spline.sampleGround(x, z),
    project: (p) => spline.project(p),
    environment: spec.environment,
    spline,
    materials,
    decor,
    resolvedRamps,
    boostPads: pads,
    addUpdater: (fn) => {
      updaters.push(fn);
    },
    update: (dt, time) => {
      for (let i = 0; i < updaters.length; i++) updaters[i](dt, time);
    },
  };
  return built;
}
