/**
 * Placement automatique et déterministe des pièces « 1 € RF » sur n'importe quel circuit (aucune édition
 * des fichiers de ville). Lignes de 4–6 pièces, ~10–14 groupes par tour :
 *  - arc au-dessus de chaque tremplin (trajectoire de vol estimée) ;
 *  - le long des raccourcis signalés (`track.shortcuts`) ;
 *  - à l'intérieur des virages serrés (apex) ;
 *  - sur la ligne idéale des lignes droites (côté extérieur du virage suivant).
 * Jamais hors des murs, jamais à moins de COIN_ITEMBOX_CLEARANCE m d'une boîte à objets, hauteur = sol + COIN_HEIGHT.
 * Les pièces en l'air du circuit (`track.airCoins`) s'ajoutent à la fin, à leur position exacte (groupe 'air', hors quota).
 * Pur (aucun rendu) : testable en Node.
 */
import * as THREE from 'three';
import type { TrackData } from '../core/types';
import * as T from '../physics/tuning';

export type CoinGroupKind = 'ramp' | 'shortcut' | 'corner' | 'line' | 'air';

export interface CoinGroup {
  kind: CoinGroupKind;
  /** Index de la première pièce du groupe dans `positions`. */
  start: number;
  count: number;
  /** Paramètre t (0..1) du centre du groupe sur la ligne centrale. */
  t: number;
}

export interface CoinLayout {
  positions: THREE.Vector3[];
  groups: CoinGroup[];
}

const SAMPLE_STEP = 2;
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _tan = new THREE.Vector3();

interface Frame {
  px: Float64Array;
  pz: Float64Array;
  tx: Float64Array;
  tz: Float64Array;
  /** Courbure signée : > 0 si l'intérieur du virage est du côté « droite » (−tz, tx). */
  k: Float64Array;
  n: number;
}

function sampleFrames(track: TrackData): Frame {
  const n = Math.max(32, Math.ceil(track.length / SAMPLE_STEP));
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  const tx = new Float64Array(n);
  const tz = new Float64Array(n);
  const k = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const u = i / n;
    track.centerline.getPointAt(u, _p);
    track.centerline.getTangentAt(u, _tan);
    _tan.y = 0;
    if (_tan.lengthSq() < 1e-9) _tan.set(0, 0, 1);
    _tan.normalize();
    px[i] = _p.x;
    pz[i] = _p.z;
    tx[i] = _tan.x;
    tz[i] = _tan.z;
  }
  const ds = track.length / n;
  for (let i = 0; i < n; i++) {
    const a = (i - 2 + n) % n;
    const b = (i + 2) % n;
    const dx = tx[b] - tx[a];
    const dz = tz[b] - tz[a];
    // composante de dT sur « droite » = (−tz, tx)
    k[i] = (dx * -tz[i] + dz * tx[i]) / (4 * ds);
  }
  return { px, pz, tx, tz, k, n };
}

function circDist(a: number, b: number, L: number): number {
  const d = Math.abs(a - b) % L;
  return Math.min(d, L - d);
}

/** Pose les pièces d'un circuit. Déterministe (aucun aléa). */
export function placeCoins(track: TrackData): CoinLayout {
  const L = track.length;
  const R = track.roadHalfWidth;
  const W = track.wallHalfWidth;
  const f = sampleFrames(track);
  const boxes = track.itemBoxes ?? [];
  const positions: THREE.Vector3[] = [];
  const groups: CoinGroup[] = [];
  /** Centres (m le long du tracé) des groupes posés sur la ligne principale. */
  const centers: number[] = [];

  const clearOfBoxes = (x: number, z: number): boolean => {
    const c2 = T.COIN_ITEMBOX_CLEARANCE * T.COIN_ITEMBOX_CLEARANCE;
    for (let i = 0; i < boxes.length; i++) {
      const dx = boxes[i].x - x;
      const dz = boxes[i].z - z;
      if (dx * dx + dz * dz < c2) return false;
    }
    return true;
  };
  /** Route sans barrière : assez large à cet endroit, et la pièce loin du vide. */
  const wide = (t: number, lat: number): boolean => {
    const half = track.halfWidthAt?.(t);
    return half === undefined || (half >= T.COIN_VOID_MIN_HALF && Math.abs(lat) <= half - T.COIN_VOID_MARGIN);
  };
  /** Point posable : sol présent, dans les murs (latéral ≤ maxLat), loin des boîtes. Écrit la hauteur dans p.y. */
  const valid = (p: THREE.Vector3, maxLat: number): boolean => {
    const g = track.sampleGround(p.x, p.z);
    if (!g) return false;
    const { t, lateral: lat } = track.project(p);
    if (Math.abs(lat) > maxLat || !wide(t, lat)) return false;
    if (!clearOfBoxes(p.x, p.z)) return false;
    p.y = g.height + T.COIN_HEIGHT;
    return true;
  };
  const gapOk = (s: number, gap: number): boolean => {
    for (let i = 0; i < centers.length; i++) if (circDist(centers[i], s, L) < gap) return false;
    return true;
  };
  const sampleAt = (s: number): number => ((Math.round(s / (L / f.n)) % f.n) + f.n) % f.n;
  const commit = (kind: CoinGroupKind, pts: THREE.Vector3[], t: number, onLine: boolean): void => {
    groups.push({ kind, start: positions.length, count: pts.length, t });
    for (const p of pts) positions.push(p);
    if (onLine) centers.push(t * L);
  };

  /** Ligne de `count` pièces centrée sur s (m), décalage latéral `lat` (m, + = droite). */
  const lineAt = (s: number, count: number, lat: number, maxLat: number, inwardSign = 0): THREE.Vector3[] | null => {
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j < count; j++) {
      const sj = s + (j - (count - 1) / 2) * T.COIN_SPACING;
      const i = sampleAt(sj);
      const l = inwardSign !== 0 ? inwardSign * Math.abs(lat) : lat;
      const p = new THREE.Vector3(f.px[i] - f.tz[i] * l, 0, f.pz[i] + f.tx[i] * l);
      if (valid(p, maxLat)) pts.push(p);
    }
    return pts.length >= T.COIN_GROUP_MIN ? pts : null;
  };

  // ── 1. Tremplins : arc sur la trajectoire de vol ──
  const vh = T.MAX_SPEED * T.COIN_RAMP_SPEED_FRAC;
  for (const ramp of track.ramps) {
    if (groups.length >= T.COIN_GROUPS_MAX) break;
    if (!wide(track.project(ramp.position).t, 0)) continue;
    // Cherche la lèvre : dernier point 'ramp' en avançant depuis le pied.
    let lip = -1;
    let seen = false;
    for (let d = 0; d <= 30; d += 0.5) {
      _q.copy(ramp.position).addScaledVector(ramp.forward, d);
      const g = track.sampleGround(_q.x, _q.z);
      const isRamp = !!g && g.surface === 'ramp';
      if (isRamp) {
        seen = true;
        lip = d;
      } else if (seen) break;
    }
    if (lip < 0) lip = 0;
    _q.copy(ramp.position).addScaledVector(ramp.forward, lip);
    const g0 = track.sampleGround(_q.x, _q.z);
    const lipH = g0 ? g0.height : ramp.position.y;
    const v0 = Math.max(4, ramp.launchUp);
    // Tremplin « vol » : la gerbe s'arrête à l'ouverture du parachute (les pièces du vol sont posées par la ville).
    const tf = ramp.glide ? T.GLIDE_OPEN_DELAY * 1.2 : (2 * v0) / T.GRAVITY;
    const n = 5;
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j < n; j++) {
      const tau = ((j + 1) / (n + 1)) * tf;
      const p = new THREE.Vector3().copy(_q).addScaledVector(ramp.forward, vh * tau);
      const yFly = lipH + v0 * tau - 0.5 * T.GRAVITY * tau * tau + 0.5;
      const g = track.sampleGround(p.x, p.z);
      const lat = track.project(p).lateral;
      if (Math.abs(lat) > W - 1 || !clearOfBoxes(p.x, p.z)) continue;
      const ground = g ? g.height : lipH;
      p.y = Math.max(yFly, ground + T.COIN_HEIGHT);
      pts.push(p);
    }
    if (pts.length >= T.COIN_GROUP_MIN) commit('ramp', pts, track.project(pts[Math.floor(pts.length / 2)]).t, true);
  }

  // ── 2. Raccourcis ──
  const shortcuts = track.shortcuts ?? [];
  for (const sc of shortcuts) {
    if (groups.length >= T.COIN_GROUPS_MAX) break;
    const path = sc.path;
    if (path.length < 2) continue;
    let total = 0;
    for (let i = 1; i < path.length; i++) total += path[i].distanceTo(path[i - 1]);
    if (total < 4) continue;
    const n = 5;
    const pts: THREE.Vector3[] = [];
    for (let j = 0; j < n; j++) {
      let target = total * (0.2 + (0.6 * j) / (n - 1));
      for (let i = 1; i < path.length; i++) {
        const seg = path[i].distanceTo(path[i - 1]);
        if (target <= seg || i === path.length - 1) {
          const a = seg > 0 ? Math.min(1, target / seg) : 0;
          const p = new THREE.Vector3().lerpVectors(path[i - 1], path[i], a);
          if (valid(p, W - 1)) pts.push(p);
          break;
        }
        target -= seg;
      }
    }
    if (pts.length >= T.COIN_GROUP_MIN) commit('shortcut', pts, track.project(pts[Math.floor(pts.length / 2)]).t, false);
  }

  // ── 3. Intérieur des virages serrés (apex) ──
  const kTight = 1 / T.COIN_TIGHT_RADIUS;
  const apexes: number[] = [];
  for (let i = 0; i < f.n; i++) {
    const a = Math.abs(f.k[i]);
    if (a < kTight) continue;
    let isMax = true;
    for (let d = -6; d <= 6 && isMax; d++) if (d !== 0 && Math.abs(f.k[(i + d + f.n) % f.n]) > a) isMax = false;
    if (isMax) apexes.push(i);
  }
  apexes.sort((a, b) => Math.abs(f.k[b]) - Math.abs(f.k[a]) || a - b);
  const cornerCap = Math.max(0, Math.min(5, T.COIN_GROUPS_TARGET - groups.length - 2));
  let corners = 0;
  for (const i of apexes) {
    if (corners >= cornerCap || groups.length >= T.COIN_GROUPS_MAX) break;
    const s = (i / f.n) * L;
    if (circDist(s, 0, L) < T.COIN_START_CLEAR || !gapOk(s, Math.max(T.COIN_GROUP_MIN_GAP, L * T.COIN_CORNER_GAP_FRAC))) continue;
    const sign = f.k[i] > 0 ? 1 : -1;
    const pts =
      lineAt(s, 5, R * T.COIN_INSIDE_FRAC, R - 0.5, sign) ?? lineAt(s, 5, R * T.COIN_INSIDE_FRAC * 0.5, R - 0.5, sign) ?? lineAt(s, 4, 0, R - 0.5);
    if (!pts) continue;
    commit('corner', pts, s / L, true);
    corners++;
  }

  // ── 4. Lignes idéales des lignes droites (remplissage par point le plus éloigné) ──
  let anyStraight = false;
  for (let i = 0; i < f.n && !anyStraight; i++) if (Math.abs(f.k[i]) <= kTight * 0.6) anyStraight = true;
  const kStraight = anyStraight ? kTight * 0.6 : Infinity;
  const fill = (gap: number, target: number): void => {
    let idx = 0;
    while (groups.length < target) {
      let best = -1;
      let bestD = -1;
      for (let i = 0; i < f.n; i += 2) {
        const s = (i / f.n) * L;
        if (circDist(s, 0, L) < T.COIN_START_CLEAR) continue;
        if (Math.abs(f.k[i]) > kStraight) continue;
        let dmin = L;
        for (let c = 0; c < centers.length; c++) dmin = Math.min(dmin, circDist(centers[c], s, L));
        if (dmin > bestD) {
          bestD = dmin;
          best = i;
        }
      }
      if (best < 0 || bestD < gap) return;
      const s = (best / f.n) * L;
      // Ligne idéale : côté extérieur du prochain virage (look-ahead 30–60 m).
      let ahead = 0;
      for (let d = 15; d <= 30; d++) ahead += f.k[(best + d) % f.n];
      const outside = ahead > 0 ? -1 : 1;
      const count = T.COIN_GROUP_MIN + (idx % (T.COIN_GROUP_MAX - T.COIN_GROUP_MIN + 1));
      idx++;
      const pts = lineAt(s, count, outside * R * 0.3, R - 0.5) ?? lineAt(s, count, 0, R - 0.5) ?? lineAt(s, count, -outside * R * 0.3, R - 0.5);
      // Échec : on marque l'endroit comme occupé pour ne pas boucler dessus.
      if (pts) commit('line', pts, s / L, true);
      else centers.push(s);
    }
  };
  fill(T.COIN_GROUP_MIN_GAP, T.COIN_GROUPS_TARGET);
  if (groups.length < T.COIN_GROUPS_MIN) fill(T.COIN_GROUP_MIN_GAP / 2, T.COIN_GROUPS_MIN);

  // ── 5. Pièces en l'air posées par le circuit : position exacte, après les groupes automatiques (inchangés) ──
  const air = track.airCoins;
  if (air?.length) commit('air', air.map((p) => p.clone()), track.project(air[air.length >> 1]).t, false);
  return { positions, groups };
}

/**
 * Même placement, sans les pièces des zones `ranges` (m le long du tracé, boucle comprise ; bornes incluses). Les autres pièces
 * ne bougent pas ; un groupe vidé disparaît.
 */
export function withoutCoins(layout: CoinLayout, track: TrackData, ranges: readonly (readonly [from: number, to: number])[]): CoinLayout {
  const L = track.length;
  const out: CoinLayout = { positions: [], groups: [] };
  for (const g of layout.groups) {
    const start = out.positions.length;
    for (let i = g.start; i < g.start + g.count; i++) {
      const s = track.project(layout.positions[i]).t * L;
      if (!ranges.some(([from, to]) => (((s - from) % L) + L) % L <= to - from)) out.positions.push(layout.positions[i]);
    }
    const count = out.positions.length - start;
    if (count > 0) out.groups.push({ kind: g.kind, start, count, t: g.t });
  }
  return out;
}
