/**
 * Vol plané des bots (DESIGN §15) : zones de vol d'un circuit, prédiction d'un vol piloté et choix d'un plan.
 *
 * Un bot en vol suit une « politique » simple (`flightPolicy`) : point visé devant lui, posture. Le plan (ligne
 * d'atterrissage, distance de visée, posture, anneaux ou non) est choisi en simulant la même politique avec les
 * formules de `physics/glide.ts` depuis l'état courant : la prédiction et le pilotage ne peuvent pas diverger.
 * Tout vient du circuit (tremplin `glide`, sol, anneaux) : aucune constante par circuit. Aucune allocation en course.
 */
import { Vector3 } from 'three';
import type { GlidePosture, TrackData } from '../core/types';
import * as P from '../physics/tuning';
import { glideSink, glideSpeedMult, glideTurnMult, stepGlidePitch, stepGlideSpeed, stepGlideVertical } from '../physics/glide';
import * as A from './aiTuning';
import { getTrackSampler, type TrackSampler } from './trackSampler';

export interface GlideRing {
  x: number;
  y: number;
  z: number;
  fx: number;
  fy: number;
  fz: number;
  radius: number;
  /** Distance le long du tracé depuis la lèvre du tremplin et latéral (m). */
  d: number;
  lat: number;
}

export interface GlideZone {
  /** Index dans `track.ramps`. */
  ramp: number;
  /** Abscisses (m) du pied et de la lèvre du tremplin. */
  footS: number;
  lipS: number;
  /** Centre latéral et demi-largeur du tremplin (m). */
  rampLat: number;
  rampHalf: number;
  launchUp: number;
  maxTime: number;
  /** Distances depuis la lèvre (m) : `landingT`, bord aval du dernier vide (−1 : aucun). */
  landD: number;
  gapEndD: number;
  /** Couloir de vol et limite d'atterrissage (|latéral| max, m). */
  corridor: number;
  landLimit: number;
  /** Altitude de chute (replacement) et sol le plus haut de la zone. */
  floorY: number;
  topY: number;
  rings: GlideRing[];
  /** Relevé du sol (pas GROUND_DS × GROUND_DL m, depuis la lèvre et −corridor) : hauteur (NaN : vide) et bas-côté. */
  cols: number;
  rows: number;
  height: Float32Array;
  rough: Uint8Array;
}

const GROUND_DS = 1.5;
const GROUND_DL = 1.25;

const _v = new Vector3();

/** Écart signé b − a sur une boucle de longueur L. */
export function loopDelta(a: number, b: number, L: number): number {
  const d = (b - a) % L;
  return d > L / 2 ? d - L : d < -L / 2 ? d + L : d;
}

function buildZones(track: TrackData): GlideZone[] {
  const smp = getTrackSampler(track);
  const L = smp.length;
  const out: GlideZone[] = [];
  track.ramps.forEach((r, ramp) => {
    if (!r.glide) return;
    const pr = track.project(_v.copy(r.position));
    const footS = pr.t * L;
    const rampLat = pr.lateral;
    const isRamp = (s: number, lat: number): boolean => {
      smp.pointAt(s, lat, _v);
      return track.sampleGround(_v.x, _v.z)?.surface === 'ramp';
    };
    let len = 0;
    for (let d = 0; d < 20; d += 0.5) if (isRamp(footS + d, rampLat)) len = d;
    const mid = footS + len * 0.6;
    let left = 0;
    let right = 0;
    while (left < track.wallHalfWidth && isRamp(mid, rampLat - left - 0.5)) left += 0.5;
    while (right < track.wallHalfWidth && isRamp(mid, rampLat + right + 0.5)) right += 0.5;
    const lipS = smp.wrap(footS + len);
    const landD = loopDelta(lipS, r.glide.landingT * L, L);
    const corridor = (r.glide.halfWidth || track.wallHalfWidth) - P.KART_RADIUS;
    let gapEndD = -1;
    let topY = -Infinity;
    const cols = Math.ceil((landD + P.GLIDE_OVERSHOOT_MAX + 40) / GROUND_DS);
    const rows = Math.ceil((2 * corridor) / GROUND_DL) + 1;
    const height = new Float32Array(cols * rows);
    const rough = new Uint8Array(cols * rows);
    for (let i = 0; i < cols; i++) {
      const d = i * GROUND_DS;
      for (let j = 0; j < rows; j++) {
        const lat = -corridor + j * GROUND_DL;
        smp.pointAt(lipS + d, lat, _v);
        const g = track.sampleGround(_v.x, _v.z);
        // Le tremplin lui-même (lèvre) n'est pas un sol de réception.
        const ok = g && g.surface !== 'ramp';
        height[i * rows + j] = ok ? g.height : g ? r.position.y : NaN;
        rough[i * rows + j] = g && g.surface === 'offroad' ? 1 : 0;
        if (g) topY = Math.max(topY, height[i * rows + j]);
        else if (Math.abs(lat) < GROUND_DL / 2 + 0.01 && d < landD + 10) gapEndD = d + GROUND_DS;
      }
    }
    smp.pointAt(r.glide.landingT * L, 0, _v);
    const floorY = Math.min(r.position.y, _v.y) - P.GLIDE_FALL_DEPTH;
    const rings: GlideRing[] = [];
    (track.airRings ?? []).slice(0, P.GLIDE_RINGS_MAX).forEach((a) => {
      const pr2 = track.project(_v.copy(a.position));
      const d = loopDelta(lipS, pr2.t * L, L);
      const lat = pr2.lateral;
      if (d < 0 || d > landD + P.GLIDE_OVERSHOOT_MAX) return;
      const { position: c, forward: f } = a;
      rings.push({ x: c.x, y: c.y, z: c.z, fx: f.x, fy: f.y, fz: f.z, radius: a.radius, d, lat });
    });
    rings.sort((a, b) => a.d - b.d);
    out.push({
      ramp,
      footS,
      lipS,
      rampLat: rampLat + (right - left) / 2,
      rampHalf: (left + right) / 2,
      launchUp: r.launchUp,
      maxTime: Math.min(P.GLIDE_MAX_TIME, r.glide.maxTime ?? P.GLIDE_MAX_TIME),
      landD,
      gapEndD,
      corridor,
      landLimit: track.wallHalfWidth - P.KART_RADIUS + P.GLIDE_LAND_WALL_MARGIN,
      floorY,
      topY,
      rings,
      cols,
      rows,
      height,
      rough,
    });
  });
  return out;
}

const cache = new WeakMap<TrackData, GlideZone[]>();

/** Zones de vol du circuit (mises en cache). */
export function getGlideZones(track: TrackData): readonly GlideZone[] {
  let z = cache.get(track);
  if (!z) {
    z = buildZones(track);
    cache.set(track, z);
  }
  return z;
}

/** État d'un vol, réel ou prédit. */
export class FlightState {
  x = 0;
  y = 0;
  z = 0;
  yaw = 0;
  vx = 0;
  vz = 0;
  vy = 0;
  steer = 0;
  pitch = 0;
  /** Temps avant l'ouverture (s) ; 0 = ouvert ou refermé. */
  toOpen = 0;
  /** Temps restant parachute ouvert (s) ; 0 une fois refermé. */
  left = 0;
  /** Temps passé parachute ouvert (s). */
  open = 0;
  closed = false;
  boostT = 0;
  /** vmax du kart (taux de chute) et vitesse visée en neutre (m/s). */
  vmax = P.MAX_SPEED;
  base = P.MAX_SPEED;
  /** Lacet max parachute fermé (rad/s). */
  turn = P.TURN_RATE_HIGH;
  /** Anneaux déjà passés (index dans la zone, triés par distance) : on vise le premier ≥ next. */
  next = 0;
  /** Échantillon de la ligne centrale le plus proche ; distance depuis la lèvre et latéral (m). */
  idx = 0;
  d = 0;
  lat = 0;

  copy(o: FlightState): this {
    this.x = o.x;
    this.y = o.y;
    this.z = o.z;
    this.yaw = o.yaw;
    this.vx = o.vx;
    this.vz = o.vz;
    this.vy = o.vy;
    this.steer = o.steer;
    this.pitch = o.pitch;
    this.toOpen = o.toOpen;
    this.left = o.left;
    this.open = o.open;
    this.closed = o.closed;
    this.boostT = o.boostT;
    this.vmax = o.vmax;
    this.base = o.base;
    this.turn = o.turn;
    this.next = o.next;
    this.idx = o.idx;
    this.d = o.d;
    this.lat = o.lat;
    return this;
  }
}

/** Recale `idx`, `d` et `lat` sur la ligne centrale (recherche locale vers l'avant, puis l'arrière). */
export function locate(f: FlightState, smp: TrackSampler, zone: GlideZone): void {
  const n = smp.n;
  let i = f.idx;
  let best = (smp.px[i] - f.x) ** 2 + (smp.pz[i] - f.z) ** 2;
  for (let dir = 1; dir >= -1; dir -= 2) {
    for (let c = 0; c < 12; c++) {
      const j = (i + dir + n) % n;
      const dj = (smp.px[j] - f.x) ** 2 + (smp.pz[j] - f.z) ** 2;
      if (dj >= best) break;
      best = dj;
      i = j;
    }
  }
  f.idx = i;
  const tx = smp.tx[i];
  const tz = smp.tz[i];
  const dx = f.x - smp.px[i];
  const dz = f.z - smp.pz[i];
  f.d = loopDelta(zone.lipS, i * smp.ds + dx * tx + dz * tz, smp.length);
  f.lat = dx * -tz + dz * tx;
}

export class GlidePlan {
  rings = false;
  /** Anneaux visés : index [first, end[ dans la zone. */
  first = 0;
  end = 0;
  landLat = 0;
  look = A.AI_GLIDE_LOOK;
  /** Posture `p0` pendant encore `t0` s, puis `p1`. */
  p0: GlidePosture = 0;
  t0 = 0;
  p1: GlidePosture = 0;

  copy(o: GlidePlan): this {
    this.rings = o.rings;
    this.first = o.first;
    this.end = o.end;
    this.landLat = o.landLat;
    this.look = o.look;
    this.p0 = o.p0;
    this.t0 = o.t0;
    this.p1 = o.p1;
    return this;
  }
}

/** Hauteur gagnée (négative = perdue) en `t` s dans une posture tenue. */
function rise(vy: number, sink: number, t: number): number {
  return -sink * t + ((vy + sink) * (1 - Math.exp(-P.GLIDE_VERTICAL_RATE * t))) / P.GLIDE_VERTICAL_RATE;
}

/** Latéral (m) de la ligne des anneaux à la distance `d` : position courante → anneaux restants → ligne d'atterrissage. */
function ringLineAt(d: number, f: FlightState, plan: GlidePlan, zone: GlideZone): number {
  let d0 = f.d;
  let l0 = f.lat;
  for (let i = f.next; i <= plan.end; i++) {
    const last = i === plan.end;
    const d1 = last ? d0 + A.AI_GLIDE_RING_EXIT : zone.rings[i].d;
    const l1 = last ? plan.landLat : zone.rings[i].lat;
    if (d <= d1 || last) return l0 + (l1 - l0) * Math.min(1, Math.max(0, (d - d0) / Math.max(1, d1 - d0)));
    d0 = d1;
    l0 = l1;
  }
  return plan.landLat;
}

/** Commandes calculées par `flightPolicy`. */
export const command = { steer: 0, posture: 0 as GlidePosture };

/** Commandes du pas courant pour ce plan. Écrit `command`. */
export function flightPolicy(f: FlightState, plan: GlidePlan, zone: GlideZone, smp: TrackSampler): void {
  const v = Math.max(8, Math.hypot(f.vx, f.vz));
  const isOpen = f.toOpen <= 0 && !f.closed;
  let posture: GlidePosture = plan.t0 > 0 ? plan.p0 : plan.p1;
  let ring: GlideRing | null = null;
  if (plan.rings) {
    if (f.next < plan.first) f.next = plan.first;
    while (f.next < plan.end && zone.rings[f.next].d < f.d) f.next++;
    if (f.next < plan.end) ring = zone.rings[f.next];
  }
  if (ring) {
    const t = Math.hypot(ring.x - f.x, ring.z - f.z) / v;
    // Point visé sur la ligne brisée « position → anneaux → ligne d'atterrissage ».
    const ahead = f.d + plan.look * v;
    smp.pointAt(zone.lipS + ahead, ringLineAt(ahead, f, plan, zone), _v);
    // Posture dont la hauteur prévue à l'anneau est la plus proche.
    const want = ring.y - P.GLIDE_RING_KART_Y - f.y;
    let err = Math.abs(rise(f.vy, glideSink(0, f.vmax), t) - want) - ring.radius * 0.3;
    posture = 0;
    for (let p = -1; p <= 1; p += 2) {
      const e = Math.abs(rise(f.vy, glideSink(p, f.vmax), t) - want);
      if (e < err) {
        err = e;
        posture = p as GlidePosture;
      }
    }
  } else smp.pointAt(zone.lipS + f.d + plan.look * v, plan.landLat, _v);
  const fx = Math.sin(f.yaw);
  const fz = Math.cos(f.yaw);
  const dx = _v.x - f.x;
  const dz = _v.z - f.z;
  const alpha = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz);
  const need = (2 * v * Math.sin(Math.max(-1.2, Math.min(1.2, alpha)))) / Math.max(4, Math.hypot(dx, dz));
  const rate = isOpen ? P.GLIDE_TURN_RATE * glideTurnMult(f.pitch) : f.turn * 0.5;
  let lim = 1;
  // Dernières fractions de seconde : braquage limité pour que la vitesse suive le nez.
  if (f.d > zone.gapEndD && f.y - zone.topY < A.AI_GLIDE_SETTLE_TIME * Math.max(1, -f.vy)) lim = A.AI_GLIDE_SETTLE_STEER;
  command.steer = Math.max(-lim, Math.min(lim, need / rate));
  command.posture = isOpen ? posture : 0;
}

/** Résultat de la dernière prédiction. */
export const forecast = { cost: 0, landed: false, d: 0, lat: 0, time: 0, rings: 0, aligned: false, offroad: false };

const _f = new FlightState();
const _p = new GlidePlan();

/** Prédit le vol depuis `from` avec `plan`. Écrit `forecast` ; `cost` en secondes (plus petit = meilleur). */
export function forecastFlight(track: TrackData, zone: GlideZone, from: FlightState, plan: GlidePlan): number {
  const smp = getTrackSampler(track);
  const dt = A.AI_GLIDE_SIM_DT;
  const f = _f.copy(from);
  const p = _p.copy(plan);
  const o = forecast;
  o.landed = o.aligned = o.offroad = false;
  o.rings = 0;
  let mask = 0;
  let extra = 0;
  let time = 0;
  while (time < A.AI_GLIDE_SIM_MAX) {
    flightPolicy(f, p, zone, smp);
    if (f.toOpen <= 0 && p.t0 > 0) p.t0 -= dt;
    f.steer = command.steer + (f.steer - command.steer) * Math.exp(-P.STEER_RESPONSE * dt);
    const isOpen = f.toOpen <= 0 && !f.closed;
    let fx = Math.sin(f.yaw);
    let fz = Math.cos(f.yaw);
    let fwd = f.vx * fx + f.vz * fz;
    let side = f.vx * -fz + f.vz * fx;
    if (isOpen) {
      f.pitch = stepGlidePitch(f.pitch, command.posture, dt);
      f.yaw -= f.steer * P.GLIDE_TURN_RATE * glideTurnMult(f.pitch) * dt;
      fx = Math.sin(f.yaw);
      fz = Math.cos(f.yaw);
      fwd = f.vx * fx + f.vz * fz;
      side = (f.vx * -fz + f.vz * fx) * Math.exp(-P.GLIDE_LATERAL_GRIP * dt);
      const m = glideSpeedMult(f.pitch);
      fwd = stepGlideSpeed(fwd, f.base * (f.boostT > 0 ? Math.max(m, P.GLIDE_RING_BOOST_MULT) : m), dt);
      f.vy = stepGlideVertical(f.vy, glideSink(f.pitch, f.vmax), dt);
      f.open += dt;
      f.left -= dt;
      if (f.left <= 0 || f.d - zone.landD > P.GLIDE_OVERSHOOT_MAX) {
        f.closed = true;
        extra += A.AI_GLIDE_COST_CLOSED;
      }
    } else {
      f.toOpen -= dt;
      f.yaw -= f.steer * f.turn * 0.5 * dt;
      fx = Math.sin(f.yaw);
      fz = Math.cos(f.yaw);
      f.vy -= P.GRAVITY * dt;
    }
    f.vx = fx * fwd - fz * side;
    f.vz = fz * fwd + fx * side;
    if (f.boostT > 0) f.boostT -= dt;
    const px = f.x;
    const py = f.y;
    const pz = f.z;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.z += f.vz * dt;
    time += dt;
    locate(f, smp, zone);
    for (let i = 0; i < zone.rings.length; i++) {
      const r = zone.rings[i];
      if (mask & (1 << i) || Math.abs(r.d - f.d) > 6) continue;
      const ya = py + P.GLIDE_RING_KART_Y - r.y;
      const yb = f.y + P.GLIDE_RING_KART_Y - r.y;
      const d0 = (px - r.x) * r.fx + ya * r.fy + (pz - r.z) * r.fz;
      const d1 = (f.x - r.x) * r.fx + yb * r.fy + (f.z - r.z) * r.fz;
      if (d0 >= 0 || d1 < 0) continue;
      const k = d0 / (d0 - d1);
      const x = px + (f.x - px) * k - r.x;
      const y = ya + (yb - ya) * k;
      const z = pz + (f.z - pz) * k - r.z;
      const reach = r.radius + P.GLIDE_RING_MARGIN * 0.4;
      if (x * x + y * y + z * z > reach * reach) continue;
      mask |= 1 << i;
      o.rings++;
      f.boostT = P.GLIDE_RING_BOOST_DURATION;
    }
    const al = Math.abs(f.lat);
    if (al > zone.corridor) {
      const out = (f.vx * -smp.tz[f.idx] + f.vz * smp.tx[f.idx]) * Math.sign(f.lat);
      if (out > P.GLIDE_WALL_CRASH_SPEED * 0.8) break;
      extra += A.AI_GLIDE_COST_WALL * dt * 10;
    }
    if (f.y > zone.topY + 0.1) continue;
    const ci = Math.max(0, Math.min(zone.cols - 1, Math.round(f.d / GROUND_DS)));
    const cell = ci * zone.rows + Math.max(0, Math.min(zone.rows - 1, Math.round((f.lat + zone.corridor) / GROUND_DL)));
    const h = zone.height[cell];
    if (Number.isNaN(h)) {
      if (f.y < zone.floorY) break;
      continue;
    }
    if (f.y > h || f.vy > 0) continue;
    if (f.y < h - P.GLIDE_STEP_UP_MAX * 0.8 || al > zone.landLimit - 0.5) break;
    o.landed = true;
    o.offroad = zone.rough[cell] === 1;
    break;
  }
  o.d = f.d;
  o.lat = f.lat;
  o.time = time;
  if (!o.landed) return (o.cost = A.AI_GLIDE_COST_FAIL + extra);
  const v = Math.hypot(f.vx, f.vz) || 1;
  const fx = Math.sin(f.yaw);
  const fz = Math.cos(f.yaw);
  o.aligned =
    f.open >= P.GLIDE_LAND_MIN_TIME &&
    f.vx * fx + f.vz * fz >= v * Math.cos(P.GLIDE_LAND_ALIGN_VELOCITY * 0.9) &&
    smp.tx[f.idx] * fx + smp.tz[f.idx] * fz >= Math.cos(P.GLIDE_LAND_ALIGN_TRACK * 0.9);
  const base = Math.max(8, f.base);
  // Temps pour atteindre un même point du tracé, boost restant compris (le meilleur, jamais la somme).
  let cost = time + (zone.landD + P.GLIDE_OVERSHOOT_MAX - f.d) / base + 0.6 * (1 - v / base) + extra;
  cost -= Math.max(o.aligned ? P.GLIDE_LAND_BOOST_DURATION * (P.GLIDE_LAND_BOOST_MULT - 1) : 0, Math.max(0, f.boostT) * (P.GLIDE_RING_BOOST_MULT - 1));
  if (o.offroad) cost += A.AI_GLIDE_COST_OFFROAD;
  cost += A.AI_GLIDE_COST_EDGE * Math.max(0, Math.abs(f.lat) - (track.roadHalfWidth - A.AI_GLIDE_EDGE_MARGIN));
  if (zone.gapEndD > 0 && f.d < zone.gapEndD + A.AI_GLIDE_GAP_MARGIN) cost += A.AI_GLIDE_COST_GAP;
  cost += A.AI_GLIDE_COST_SHORT * Math.max(0, zone.landD - f.d);
  return (o.cost = cost);
}

/** Postures essayées : [p0, durée (s), p1]. Le vol neutre est toujours le premier. */
const POSTURES: readonly (readonly [GlidePosture, number, GlidePosture])[] = [
  [0, 0, 0],
  [1, 9, 1],
  [-1, 9, -1],
  [1, 0.5, 0],
  [1, 1.1, 0],
  [0, 0.6, 1],
  [0, 1.2, 1],
  [-1, 0.8, 0],
  [0, 0.7, -1],
];

const _try = new GlidePlan();
const _best = new GlidePlan();
let _bestCost = Infinity;

/** Prédit un plan candidat et le retient s'il bat le meilleur (`bias` : handicap en secondes). */
function consider(track: TrackData, zone: GlideZone, from: FlightState, first: number, end: number, look: number, lat: number, i: number, bias: number): void {
  const t = _try;
  const rings = end > first;
  t.rings = rings;
  t.first = first;
  t.end = end;
  t.look = look;
  t.landLat = lat;
  t.p0 = POSTURES[i][0];
  t.t0 = POSTURES[i][1];
  t.p1 = POSTURES[i][2];
  const c = forecastFlight(track, zone, from, t);
  if ((rings && forecast.rings === 0) || c + bias >= _bestCost) return;
  _bestCost = c + bias;
  _best.copy(t);
}

/**
 * Choisit le plan (écrit dans `plan`) : ligne sûre — vol neutre s'il suffit, ou posture la plus rapide si `optimize` —
 * puis, si `wantRings`, la ligne des anneaux quand elle est au moins aussi rapide. Renvoie le coût prévu (s).
 */
export function choosePlan(track: TrackData, zone: GlideZone, from: FlightState, plan: GlidePlan, landLat: number, optimize: boolean, wantRings: boolean): number {
  _bestCost = Infinity;
  consider(track, zone, from, 0, 0, A.AI_GLIDE_LOOK, landLat, 0, 0);
  const neutral = _bestCost;
  // Un vol simple garde le neutre : les autres postures partent avec un handicap.
  const bias = optimize ? 0.02 : A.AI_GLIDE_KEEP_MARGIN;
  for (let i = 1; i < POSTURES.length; i++) consider(track, zone, from, 0, 0, A.AI_GLIDE_LOOK, landLat, i, bias);
  if (neutral >= A.AI_GLIDE_COST_FAIL) {
    for (const look of A.AI_GLIDE_LOOK_ALT) for (let i = 0; i < 3; i++) consider(track, zone, from, 0, 0, look, 0, i, bias);
  }
  if (wantRings) {
    const n = zone.rings.length;
    let i0 = 0;
    while (i0 < n && zone.rings[i0].d < from.d + 2) i0++;
    // Toute la série, sans le premier, sans le dernier, ou le prochain seul.
    const b = -A.AI_GLIDE_RING_TOLERANCE - (plan.rings ? A.AI_GLIDE_RING_STICKY : 0);
    for (let c = 0; c < 4 && i0 < n; c++) {
      const first = c === 1 ? i0 + 1 : i0;
      const end = c === 2 ? n - 1 : c === 3 ? i0 + 1 : n;
      if (end <= first || (c === 3 && n - i0 < 3)) continue;
      for (const look of A.AI_GLIDE_RING_LOOK) {
        consider(track, zone, from, first, end, look, landLat, 0, b);
        consider(track, zone, from, first, end, look, landLat, 1, b);
      }
    }
  }
  plan.copy(_best);
  return _bestCost;
}
