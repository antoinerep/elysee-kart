/**
 * « Ligne de référence experte » du bench IA (oracle de test, indépendant de BotDriver) :
 * - suit la ligne de course précalculée (`src/ai/racingLine`) en poursuite pure ;
 * - drift dans chaque virage exploitable, relâché au violet (lecture exacte de la charge du `Kart`) ;
 * - va chercher pads de boost et tremplins atteignables, enchaîne les figures selon le temps de vol réel ;
 * - départ turbo parfait, pas d'objets, pas de raccourcis.
 * Ce pilote n'a aucun avantage physique : il écrit `racer.input` comme un bot.
 */
import { Vector3 } from 'three';
import type { BotBrain, RaceContext, RacerState } from '../../../src/core/types';
import { Kart } from '../../../src/physics/Kart';
import * as P from '../../../src/physics/tuning';
import { getRacingLine } from '../../../src/ai/racingLine';

const _t = new Vector3();

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

export class ExpertDriver implements BotBrain {
  private driftOn = false;
  private driftDir = 0;
  private driftTimer = 0;
  private cooldown = 0;
  private magnet = 0;
  private prevY = 0;
  private trickToggle = false;
  private prevAlpha = 0;
  private overT = 0;
  private dodge = 0;
  private obsPrev = new Float64Array(0);

  /**
   * `maxDriftLevel` : niveau de mini-turbo auquel le drift est relâché (3 = violet) ; `turnSafety` : marge du lacet
   * max pour la vitesse admissible en virage. Défauts = référence experte ; bridés pour l'humain scripté (packSim).
   */
  constructor(private readonly maxDriftLevel = 3, private readonly turnSafety = 0.95) {}

  update(dt: number, racer: RacerState, ctx: RaceContext): void {
    const inp = racer.input;
    inp.useItem = false;
    inp.useSignature = false;
    inp.trick = false;
    inp.brake = 0;
    const kart = racer.kart;
    if (ctx.phase === 'countdown') {
      inp.steer = 0;
      inp.drift = false;
      inp.throttle = ctx.raceTime >= -0.4 ? 1 : 0;
      return;
    }
    const k = kart instanceof Kart ? kart : null;
    const track = ctx.track;
    const rl = getRacingLine(track);
    const smp = rl.smp;
    const pr = track.project(kart.position);
    const s = pr.t * smp.length;
    const v = Math.max(0, kart.speed);
    const hm = 1 + (racer.character.stats.handling - 3) * P.STAT_HANDLING_STEP;
    const vmax = k ? k.vmax : P.MAX_SPEED;

    // Pads et tremplins atteignables : décalage « aimant » de la ligne.
    let want = 0;
    const horizon = 10 + 1.6 * v;
    const i0 = rl.index(s - 1);
    const cnt = Math.round(horizon / rl.ds);
    for (let q = 0; q < cnt; q++) {
      const i = (i0 + q) % rl.n;
      const d = Math.max(0, q * rl.ds - 1);
      const pad = rl.padLat[i];
      const ramp = rl.rampLat[i];
      let shift = NaN;
      if (!Number.isNaN(pad)) shift = pad - rl.offset[i];
      else if (!Number.isNaN(ramp)) {
        const lim = Math.max(0, rl.rampHalf[i] - 1);
        const o = rl.offset[i];
        shift = clamp(o, ramp - lim, ramp + lim) - o;
      }
      if (!Number.isNaN(shift)) {
        if (Math.abs(rl.offset[i] + shift - pr.lateral) <= 1.5 + 0.3 * d) want = shift;
        break;
      }
    }
    this.magnet += (want - this.magnet) * (1 - Math.exp(-3 * dt));

    // Obstacles mobiles : écart minimal pour passer à côté de leur position prédite.
    let dodge = 0;
    const obs = track.movingObstacles;
    if (obs) {
      if (this.obsPrev.length !== obs.length * 2) {
        this.obsPrev = new Float64Array(obs.length * 2);
        for (let i = 0; i < obs.length; i++) {
          this.obsPrev[2 * i] = obs[i].position.x;
          this.obsPrev[2 * i + 1] = obs[i].position.z;
        }
      }
      const fx0 = Math.sin(kart.yaw);
      const fz0 = Math.cos(kart.yaw);
      let best = Infinity;
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        const ovx = (o.position.x - this.obsPrev[2 * i]) / dt;
        const ovz = (o.position.z - this.obsPrev[2 * i + 1]) / dt;
        this.obsPrev[2 * i] = o.position.x;
        this.obsPrev[2 * i + 1] = o.position.z;
        let dx = o.position.x - kart.position.x;
        let dz = o.position.z - kart.position.z;
        const along0 = dx * fx0 + dz * fz0;
        if (along0 <= 0 || along0 > 12 + 1.2 * v) continue;
        const tr = Math.min(1.5, along0 / Math.max(3, v - (ovx * fx0 + ovz * fz0)));
        dx += ovx * tr;
        dz += ovz * tr;
        const along = dx * fx0 + dz * fz0;
        if (along <= 0 || along >= best) continue;
        const side = dx * -fz0 + dz * fx0;
        const need = o.radius + P.KART_RADIUS + 1.2;
        if (Math.abs(side) > need) continue;
        best = along;
        const lim = track.roadHalfWidth - 0.6;
        const base0 = rl.offsetAt(s) + this.magnet;
        const left = side - need;
        const right = side + need;
        const leftOk = base0 + left >= -lim;
        const rightOk = base0 + right <= lim;
        dodge = leftOk && (!rightOk || -left < right) ? left : right;
      }
    }
    this.dodge += (dodge - this.dodge) * (1 - Math.exp(-5 * dt));
    const look = clamp(5 + 0.3 * v, 6, 16);
    smp.pointAt(s + look, clamp(rl.offsetAt(s + look) + this.magnet + this.dodge, -track.roadHalfWidth + 0.6, track.roadHalfWidth - 0.6), _t);
    const fx = Math.sin(kart.yaw);
    const fz = Math.cos(kart.yaw);
    const dx = _t.x - kart.position.x;
    const dz = _t.z - kart.position.z;
    const alpha = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz);
    const ld = Math.max(1, Math.hypot(dx, dz));
    const needRate = (2 * Math.max(v, 4) * Math.sin(alpha)) / ld;
    const dAlpha = clamp((alpha - this.prevAlpha) / dt, -6, 6);
    this.prevAlpha = alpha;
    const u = clamp(v / vmax, 0, 1);
    const turnRate = (P.TURN_RATE_LOW + (P.TURN_RATE_HIGH - P.TURN_RATE_LOW) * u) * hm * clamp(v / P.TURN_FULL_SPEED, 0.15, 1);
    let steer = needRate / turnRate + 0.06 * dAlpha;
    const base = P.DRIFT_TURN_BASE * hm;
    const range = P.DRIFT_TURN_RANGE * hm;

    // Drift
    this.cooldown -= dt;
    if (!this.driftOn && this.cooldown <= 0 && !kart.airborne && v > vmax * 0.5) {
      const lead = s + v * 0.15;
      const yMin = base - range;
      const iStart = rl.index(lead);
      const c0 = rl.curv[iStart];
      const dir = c0 > 0 ? 1 : -1;
      let heading = 0;
      if (Math.abs(c0) * v >= yMin + 0.15) {
        const n = Math.round((v * 3) / rl.ds);
        for (let q = 0; q < n; q++) {
          const i = (iStart + q) % rl.n;
          if (rl.curv[i] * dir * v < yMin * 0.8) break;
          heading += rl.turn[i] * dir;
        }
      }
      if (heading > 0.35) {
        this.driftOn = true;
        this.driftDir = dir;
        this.driftTimer = 0;
        this.overT = 0;
      }
    }
    if (this.driftOn) {
      this.driftTimer += dt;
      const level = k ? k.driftLevel : 0;
      if (!kart.drifting) {
        if (this.driftTimer > 0.4) this.endDrift();
        else steer = this.driftDir * Math.max(0.8, Math.abs(steer));
      } else {
        steer = this.driftDir * clamp((needRate * this.driftDir - base) / range, -1, 1);
        if (needRate * this.driftDir < base - range - 0.1) this.overT += dt;
        else this.overT = 0;
        const outward = pr.lateral * this.driftDir < -(track.roadHalfWidth - 0.3);
        if (level >= this.maxDriftLevel || (this.overT > 0.15 && level >= 1) || this.overT > 0.5 || outward) this.endDrift();
      }
    }

    // Gaz
    let throttle = 1;
    if (!this.driftOn) {
      const vAllowed = rl.allowedSpeed(s, 10 + 1.2 * v, P.TURN_RATE_HIGH * hm * this.turnSafety, 20);
      if (v > vAllowed + 0.5) throttle = 0;
      if (v > vAllowed + 3) inp.brake = 0.5;
    }

    // Figures : temps de vol restant réel.
    if (kart.airborne && k && k.launchedFromRamp) {
      const vy = (kart.position.y - this.prevY) / dt;
      const g = track.sampleGround(kart.position.x, kart.position.z);
      const hgt = Math.max(0, kart.position.y - (g ? g.height : 0));
      const rem = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * P.GRAVITY * hgt))) / P.GRAVITY;
      const busy = k.trickActive ? P.TRICK_DURATION - k.trickTime : 0;
      const canQueue = !k.trickActive || k.trickTime >= P.TRICK_DURATION * P.TRICK_CHAIN_WINDOW;
      this.trickToggle = !this.trickToggle;
      if (canQueue && rem - busy >= P.TRICK_DURATION + 0.03 && this.trickToggle) inp.trick = true;
    }
    this.prevY = kart.position.y;

    inp.steer = clamp(steer, -1, 1);
    inp.throttle = throttle;
    inp.drift = this.driftOn;
  }

  private endDrift(): void {
    if (this.driftOn) this.cooldown = 0.05;
    this.driftOn = false;
  }
}
