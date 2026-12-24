/**
 * Pilote simulé « humain moyen » : il connaît le circuit, mais voit tout avec `delay` s de retard, tient sa ligne à quelques
 * décimètres près et se trompe sur ses freinages. Tirages fixes : même graine, même course. Avec `PERFECT`, aucune erreur.
 */
import * as THREE from 'three';
import type { Difficulty, KartInput, KartStats, TrackData } from '../../../src/core/types';
import { RaceManager } from '../../../src/core/RaceManager';
import { deriveKartParams, type Kart } from '../../../src/physics/Kart';
import * as T from '../../../src/physics/tuning';
import { mulberry32 } from '../../../src/track/TrackBuilder';

export interface Skill {
  /** Retard de réaction (s). */
  delay: number;
  /** Écart type de la ligne tenue (s de route : × vitesse = m). */
  line: number;
  /** Écart type du point de freinage (s) et de la vitesse jugée bonne en virage (part). */
  brake: number;
  corner: number;
  /** Écart type du moment jugé pour croiser un balancier (s). */
  timing: number;
}
export const HUMAN: Skill = { delay: 0.25, line: 0.035, brake: 0.15, corner: 0.12, timing: 0.15 };
export const PERFECT: Skill = { delay: 0, line: 0, brake: 0, corner: 0, timing: 0 };

/** Part du braquage plein gardée en réserve, et décélération comptée au freinage (m/s²). */
const CORNER_RESERVE = 0.86;
const DECEL = 26;
const VIEW = 75;

interface Hole {
  foot: number;
  lip: number;
  end: number;
  air: number;
}

/** Ce que tout pilote sait du circuit, mètre par mètre. */
export class Knowledge {
  readonly n: number;
  readonly L: number;
  readonly x: Float64Array;
  readonly z: Float64Array;
  /** Courbure (rad/m), + à gauche. */
  readonly k: Float64Array;
  readonly holes: Hole[] = [];
  constructor(readonly track: TrackData) {
    this.L = track.length;
    this.n = Math.round(this.L);
    this.x = new Float64Array(this.n);
    this.z = new Float64Array(this.n);
    this.k = new Float64Array(this.n);
    const p = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      track.centerline.getPointAt(i / this.n, p);
      this.x[i] = p.x;
      this.z[i] = p.z;
    }
    const h = (i: number): number => {
      const a = (i + this.n) % this.n;
      const b = (i + 1 + this.n) % this.n;
      return Math.atan2(this.x[b] - this.x[a], this.z[b] - this.z[a]);
    };
    for (let i = 0; i < this.n; i++) this.k[i] = wrap(h(i + 2) - h(i - 3)) / 5;
    for (const r of track.ramps) {
      if (r.glide) continue;
      const foot = track.project(r.position).t * this.L;
      const solid = (s: number): boolean => {
        track.centerline.getPointAt(s / this.L, p);
        return track.sampleGround(p.x, p.z) !== null;
      };
      let lip = foot;
      while (solid(lip)) lip += 0.1;
      let end = lip + 0.1;
      while (!solid(end)) end += 0.1;
      this.holes.push({ foot, lip, end, air: (r.launchUp + Math.sqrt(r.launchUp ** 2 + 2 * T.GRAVITY * 1.3)) / T.GRAVITY });
    }
  }
  at(s: number, out: THREE.Vector3, lat: number): void {
    const u = ((s % this.n) + this.n) % this.n;
    const a = Math.floor(u);
    const b = (a + 1) % this.n;
    const f = u - a;
    const dx = this.x[b] - this.x[a];
    const dz = this.z[b] - this.z[a];
    const l = Math.hypot(dx, dz) || 1;
    out.set(this.x[a] + dx * f - (dz / l) * lat, 0, this.z[a] + dz * f + (dx / l) * lat);
  }
}
const wrap = (a: number): number => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;

export class HumanPilot {
  readonly out: KartInput = { steer: 0, throttle: 1, brake: 0, drift: false, trick: false, useItem: false };
  private readonly rnd: () => number;
  private readonly past: number[][] = [];
  private readonly noise = [0, 0, 0, 0];
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();
  constructor(private readonly road: Knowledge, private readonly skill: Skill, seed: number, private readonly stats: KartStats, private readonly cc: Difficulty) {
    this.rnd = mulberry32(seed);
  }
  private gauss(): number {
    return Math.sqrt(-2 * Math.log(1 - this.rnd())) * Math.cos(2 * Math.PI * this.rnd());
  }
  drive(k: Kart, time: number): KartInput {
    const { road, skill, out, noise, p, q } = this;
    const dt = T.FIXED_DT;
    // Erreurs lentes (écart type 1) : ligne, freinage, vitesse de virage, balancier.
    [1.1, 2, 2, 1.5].forEach((tau, i) => (noise[i] += (-noise[i] * dt) / tau + Math.sqrt((2 * dt) / tau) * this.gauss()));
    if (k.returning || k.respawnTime > 0) this.past.length = 0;
    this.past.push([k.position.x, k.position.z, k.yaw, k.trackT * road.L, Math.hypot(k.velocity.x, k.velocity.z)]);
    const lag = Math.round(skill.delay / dt);
    if (this.past.length > lag + 2) this.past.shift();
    // Vu avec retard, puis prolongé à vitesse et rotation constantes, comme le fait un pilote.
    const [x0, z0, y0, s0, v] = this.past[0];
    const d = Math.min(lag, this.past.length - 1) * dt;
    const rate = this.past.length > 1 ? wrap(this.past[1][2] - y0) / dt : 0;
    const yaw = y0 + rate * d;
    const x = x0 + Math.sin(y0 + (rate * d) / 2) * v * d;
    const z = z0 + Math.cos(y0 + (rate * d) / 2) * v * d;
    const s = s0 + v * d;

    // ── Vitesse : freiner pour tout ce qui vient, sans jamais manquer d'élan pour un saut.
    const par = deriveKartParams(this.stats, this.cc);
    const seen = s + v * skill.brake * noise[1];
    let vs = Infinity;
    const next = road.holes.find((h) => h.lip > s && h.foot - s < 45);
    for (let i = 0; i < VIEW; i++) {
      const at = Math.floor(s) + i;
      const kap = Math.abs(road.k[at % road.n]);
      if (kap < 0.012) continue;
      const vc = ((CORNER_RESERVE * par.turnLow) / (kap + (CORNER_RESERVE * (par.turnLow - par.turnHigh)) / par.vmax)) * (1 + skill.corner * noise[2]);
      let dist = at - seen;
      if (next && at > next.lip) dist = Math.max(0, at - next.lip - v * next.air) + Math.max(0, next.foot - seen);
      vs = Math.min(vs, Math.sqrt(vc * vc + 2 * DECEL * Math.max(0, dist - 1)));
    }
    let lat = skill.line * v * noise[0];
    // ── Balanciers : viser le côté libre au moment du passage.
    const obs = this.road.track.movingObstacles;
    if (obs?.length) {
      for (let i = 0; i < obs.length; i++) {
        this.road.track.stepObstacles?.(time);
        const pr = this.road.track.project(obs[i].position);
        const so = pr.t * road.L;
        const ahead = so - s;
        if (ahead < -2.6 || ahead > 40) continue;
        const half = this.road.track.halfWidthAt?.(pr.t) ?? 6;
        // Où sera la boule pendant le passage (0,2 s) ? Le côté libre est celui qui demande le moins d'écart ;
        // s'il est trop loin pour y être à temps, lever le pied et passer plus tard.
        const reach = obs[i].radius + T.KART_RADIUS + 0.2;
        const edge = half - 1;
        const here = this.road.track.project(p.set(x, 0, z)).lateral;
        let best = 0;
        for (const f of [1, 0.8, 0.6, 0.45]) {
          const pass = time + ahead / Math.max(v * f, 6) + skill.timing * noise[3];
          this.road.track.stepObstacles?.(pass - 0.1);
          const b0 = this.road.track.project(obs[i].position).lateral;
          this.road.track.stepObstacles?.(pass + 0.1);
          const b1 = this.road.track.project(obs[i].position).lateral;
          const left = Math.min(b0, b1) - reach;
          const right = Math.max(b0, b1) + reach;
          best = left > 0 || right < 0 ? 0 : -left < right ? Math.max(-edge, left) : Math.min(edge, right);
          vs = Math.min(vs, f < 1 ? par.vmax * f : Infinity);
          if (Math.abs(best - here) < 0.6 + 0.22 * Math.max(0, ahead)) break;
        }
        lat += best;
        break;
      }
      this.road.track.stepObstacles?.(time);
    }
    if (next) vs = Math.max(vs, ((next.end - next.lip) / next.air) * (1.09 + 0.5 * skill.corner * noise[2]));
    out.throttle = v > vs ? 0 : 1;
    out.brake = v > vs + 0.8 ? 1 : 0;

    // ── Volant : la courbe qui arrive, plus la correction du cap et de l'écart à la ligne visée.
    // Un pilote qui voit en retard corrige plus mollement, sinon il zigzague.
    const kh = skill.delay > 0 ? 2.6 : 5;
    const kl = skill.delay > 0 ? 1.1 : 2.2;
    const soon = s + v * 0.12;
    road.at(soon, p, lat);
    road.at(soon + 1, q, lat);
    const head = Math.atan2(q.x - p.x, q.z - p.z);
    road.at(s, p, lat);
    road.at(s + 1, q, lat);
    const l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const off = ((x - p.x) * -(q.z - p.z) + (z - p.z) * (q.x - p.x)) / l;
    const turn = v * road.k[Math.floor(soon) % road.n] + kh * wrap(head + Math.atan2(kl * off, v + 3) - yaw - rate * 0.12);
    const u = Math.min(1, v / par.vmax);
    out.steer = Math.max(-1, Math.min(1, -turn / (par.turnLow + (par.turnHigh - par.turnLow) * u)));
    return out;
  }
}

export interface Trial {
  falls: number;
  laps: number;
  /** Abscisses des chutes. */
  where: number[];
  /** Temps au tour sans chute (s). */
  clean: number[];
}
/** `laps` courses d'un tour, seul en piste, avec la règle de chute normale de la cylindrée. */
export function trial(road: Knowledge, cc: Difficulty, skill: Skill, laps: number, who: readonly { id: string; stats: KartStats }[], seed = 1): Trial {
  const out: Trial = { falls: 0, laps: 0, where: [], clean: [] };
  for (let q = 0; q < laps; q++) {
    const c = who[q % who.length];
    const race = new RaceManager(new THREE.Scene(), road.track, { playerCharacterId: c.id, difficulty: cc, skipCountdown: true, bots: 0, laps: 1 });
    const pilot = new HumanPilot(road, skill, seed * 1000 + q, c.stats, cc);
    let was = false;
    for (let n = 0; n < 600 / T.FIXED_DT && !race.player.finished; n++) {
      race.step(T.FIXED_DT, pilot.drive(race.playerKart, race.raceTime));
      const now = race.playerKart.returning;
      if (now && !was) out.where.push(Math.round(race.playerKart.trackT * road.L));
      was = now;
    }
    if (race.player.finished) out.laps++;
    out.falls += race.player.falls ?? 0;
    if (!race.player.falls) out.clean.push(race.raceTime);
  }
  return out;
}
