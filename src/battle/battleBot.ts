/**
 * Bots du mode Bataille (indépendants de src/ai) : écrivent `racer.input` (KartInput) à chaque pas fixe.
 *
 * Comportement :
 * - sans objet → errance vers la boîte la plus proche (boîtes ramassées ignorées BBOT_BOX_MEMORY s) ;
 * - avec objet → poursuite de l'adversaire vivant le plus proche ; tir quand il est aligné (Sondage Express),
 *   immédiat pour les objets à tête chercheuse, Tract posé si un adversaire suit, Bouclier quand ça chauffe ;
 * - 1 seul ballon et un adversaire à < BBOT_FLEE_RADIUS → fuite (point opposé, rabattu vers l'intérieur) ;
 * - signature quand un adversaire est proche ; drift dans les virages serrés ; contournement des pupitres ;
 * - bloqué → marche arrière brève.
 * Aucune allocation par pas (état par bot préalloué).
 */
import { truced } from '../items/hazards';
import { Vector3 } from 'three';
import type { BotBrain, RaceContext, RacerState } from '../core/types';
import type { BotBrainFactory } from '../core/fallbacks';
import type { BattleRules } from './BattleRules';
import * as B from './battleTuning';
import { applyDazzle, POWER_TACTICS, type TacticState } from '../ai/powerTactics';

const _q = new Vector3();

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Goal = 'box' | 'chase' | 'flee' | 'wander';

class BattleBot implements BotBrain {
  private readonly rand: () => number;
  private readonly skill: number;
  private think = 0;
  goal: Goal = 'wander';
  targetId = -1;
  private gx = 0;
  private gz = 0;
  private boxSeen: number[] = [];
  private stuck = 0;
  private reverse = 0;
  private prevUse = false;
  private prevSig = false;
  private holdItem = 0;
  private drifting = false;
  private readonly tactic: TacticState = { held: 0, clear: true };

  constructor(
    private readonly getRules: () => BattleRules | null,
    seed: number,
    skill: number,
  ) {
    this.rand = rng(seed);
    this.skill = skill;
    this.think = this.rand() * B.BBOT_RETHINK;
  }

  update(dt: number, racer: RacerState, ctx: RaceContext): void {
    const inp = racer.input;
    const rules = this.getRules();
    inp.trick = false;
    inp.trickDir = undefined;
    if (ctx.phase === 'countdown' || !rules || rules.isOut(racer.id)) {
      inp.throttle = ctx.phase === 'countdown' && this.rand() < 0.002 ? 1 : 0;
      inp.steer = 0;
      inp.brake = 0;
      inp.drift = false;
      inp.useItem = false;
      inp.useSignature = false;
      return;
    }
    const k = racer.kart;
    const px = k.position.x;
    const pz = k.position.z;
    const boxes = ctx.track.itemBoxes ?? [];
    if (this.boxSeen.length !== boxes.length) this.boxSeen = boxes.map(() => -1e9);
    // boîtes traversées → mémorisées
    for (let i = 0; i < boxes.length; i++) {
      const dx = boxes[i].x - px;
      const dz = boxes[i].z - pz;
      if (dx * dx + dz * dz < 6) this.boxSeen[i] = ctx.raceTime;
    }

    // Adversaire vivant le plus proche
    let near = -1;
    let nearD2 = Infinity;
    for (const o of ctx.racers) {
      if (o.id === racer.id || rules.isOut(o.id)) continue;
      const dx = o.kart.position.x - px;
      const dz = o.kart.position.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < nearD2) {
        nearD2 = d2;
        near = o.id;
      }
    }

    this.think -= dt;
    if (this.think <= 0) {
      this.think = B.BBOT_RETHINK * (0.7 + 0.6 * this.rand());
      this.choose(racer, ctx, rules, near, nearD2);
    }
    if (this.goal === 'chase' && this.targetId >= 0) {
      const t = ctx.racers[this.targetId];
      if (t && !rules.isOut(t.id)) {
        // visée légèrement en avant de la cible
        const lead = 0.25 * this.skill;
        this.gx = t.kart.position.x + t.kart.velocity.x * lead;
        this.gz = t.kart.position.z + t.kart.velocity.z * lead;
      } else this.think = 0;
    }

    // Cap vers l'objectif, avec contournement des pupitres
    let tx = this.gx - px;
    let tz = this.gz - pz;
    const dist = Math.hypot(tx, tz) || 1;
    tx /= dist;
    tz /= dist;
    const obs = ctx.track.movingObstacles;
    if (obs) {
      for (const o of obs) {
        const ox = o.position.x - px;
        const oz = o.position.z - pz;
        const along = ox * tx + oz * tz;
        if (along <= 0 || along > Math.min(dist, B.BBOT_AVOID_LOOKAHEAD)) continue;
        const lat = ox * -tz + oz * tx; // + = obstacle à droite
        const margin = o.radius + B.BBOT_AVOID_MARGIN;
        if (Math.abs(lat) > margin) continue;
        const side = lat >= 0 ? -1 : 1; // on passe du côté opposé
        const push = (margin - Math.abs(lat)) / margin;
        const ntx = tx - tz * side * push * 1.5;
        tz += tx * side * push * 1.5;
        tx = ntx;
      }
    }
    const want = Math.atan2(tx, tz);
    const err = wrap(want - k.yaw);

    // Bloqué → marche arrière
    if (this.reverse > 0) {
      this.reverse -= dt;
      inp.throttle = 0;
      inp.brake = 1;
      inp.steer = err > 0 ? 1 : -1;
      inp.drift = false;
    } else {
      if (Math.abs(k.speed) < B.BBOT_STUCK_SPEED) this.stuck += dt;
      else this.stuck = 0;
      if (this.stuck > B.BBOT_STUCK_TIME) {
        this.stuck = 0;
        this.reverse = B.BBOT_REVERSE_TIME;
      }
      inp.steer = Math.max(-1, Math.min(1, -err * B.BBOT_STEER_GAIN));
      inp.throttle = Math.abs(err) > 2.4 && k.speed > 8 ? 0.4 : 1;
      inp.brake = 0;
      // Drift : virage serré à bonne vitesse (relâché une fois aligné → mini-turbo)
      if (!this.drifting && Math.abs(err) > 0.7 && k.speed > 12 && this.skill > 0.4) this.drifting = true;
      else if (this.drifting && (Math.abs(err) < 0.25 || k.speed < 6)) this.drifting = false;
      inp.drift = this.drifting;
    }

    // Objets
    let fire = false;
    const item = racer.item;
    if (item !== null && racer.rouletteTime <= 0) {
      this.holdItem += dt;
      const nd = Math.sqrt(nearD2);
      const tgt = near >= 0 ? ctx.racers[near] : null;
      let aligned = false;
      let behind = false;
      if (tgt) {
        const dx = tgt.kart.position.x - px;
        const dz = tgt.kart.position.z - pz;
        const ang = Math.abs(wrap(Math.atan2(dx, dz) - k.yaw));
        aligned = ang < B.BBOT_AIM_ANGLE * (1.6 - 0.6 * this.skill) && nd < B.BBOT_AIM_DIST;
        behind = ang > 2.3 && nd < 12;
      }
      switch (item) {
        case 'sondageExpress':
          fire = aligned || this.holdItem > 9;
          break;
        case 'sondageGuide':
        case 'censure':
          fire = this.holdItem > 0.6 + (1 - this.skill);
          break;
        case 'tract':
          fire = behind || this.holdItem > 7;
          break;
        case 'bouclier':
          fire = rules.state[racer.id].balloons <= 1 || nd < 9 || this.holdItem > 6;
          break;
        case 'coalition':
        case 'remaniement':
          fire = (this.goal === 'chase' && nd > 14) || this.goal === 'flee' || this.holdItem > 4;
          break;
        case 'langueDeBois':
          fire = rules.state[racer.id].balloons <= 1 || nd < 9 || this.holdItem > 6;
          break;
        case 'promesse':
          fire = behind || this.holdItem > 7;
          break;
        default:
          // v0.7 (agent-ai-gameplay) — Triple Sondage, Référendum, Grève : usage simple après un court délai.
          fire = this.holdItem > 0.6 + (1 - this.skill);
          break;
      }
    } else this.holdItem = 0;
    const held = truced(ctx.track, ctx.racers.indexOf(racer)); // Vague de paix
    inp.useItem = fire && !held && !this.prevUse;
    this.prevUse = inp.useItem;

    // Signature : adversaire proche (devant de préférence), ou fuite
    let sig = false;
    const tactic = POWER_TACTICS[racer.character.signature.id];
    if (tactic) {
      this.tactic.held = racer.signatureCharge >= 1 ? this.tactic.held + dt : 0;
      sig = racer.signatureCharge >= 1 && racer.signatureActiveTime <= 0 && tactic(racer, ctx, this.tactic) && this.rand() < 0.3;
    } else if (racer.signatureCharge >= 1 && racer.signatureActiveTime <= 0 && nearD2 < B.BBOT_SIG_RANGE * B.BBOT_SIG_RANGE) sig = this.rand() < 0.08;
    inp.useSignature = sig && !held && !this.prevSig;
    this.prevSig = inp.useSignature;
    applyDazzle(racer, ctx, inp);
  }

  private choose(racer: RacerState, ctx: RaceContext, rules: BattleRules, near: number, nearD2: number): void {
    const k = racer.kart;
    const px = k.position.x;
    const pz = k.position.z;
    const me = rules.state[racer.id];
    if (me.balloons <= 1 && near >= 0 && nearD2 < B.BBOT_FLEE_RADIUS * B.BBOT_FLEE_RADIUS && racer.item !== 'sondageExpress') {
      const o = ctx.racers[near].kart.position;
      let ax = px - o.x;
      let az = pz - o.z;
      const l = Math.hypot(ax, az) || 1;
      ax /= l;
      az /= l;
      this.goal = 'flee';
      this.targetId = -1;
      this.gx = px + ax * 20;
      this.gz = pz + az * 20;
      this.clampInside(ctx);
      return;
    }
    if (racer.item !== null || racer.rouletteTime > 0) {
      if (near >= 0) {
        this.goal = 'chase';
        this.targetId = near;
        return;
      }
    }
    // Boîte la plus proche non visitée récemment
    const boxes = ctx.track.itemBoxes ?? [];
    let best = -1;
    let bestD = Infinity;
    for (let i = 0; i < boxes.length; i++) {
      if (ctx.raceTime - this.boxSeen[i] < B.BBOT_BOX_MEMORY) continue;
      const dx = boxes[i].x - px;
      const dz = boxes[i].z - pz;
      const d = dx * dx + dz * dz + this.rand() * 40;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) {
      this.goal = 'box';
      this.targetId = -1;
      this.gx = boxes[best].x;
      this.gz = boxes[best].z;
      return;
    }
    if (near >= 0) {
      this.goal = 'chase';
      this.targetId = near;
      return;
    }
    this.goal = 'wander';
    this.targetId = -1;
    this.gx = (this.rand() - 0.5) * 50;
    this.gz = (this.rand() - 0.5) * 30;
  }

  /** Rabat l'objectif à l'intérieur des murs (vers la boucle de patrouille). */
  private clampInside(ctx: RaceContext): void {
    const tr = ctx.track;
    const lim = tr.wallHalfWidth - 6;
    for (let i = 0; i < 6; i++) {
      // vecteur réutilisé par la piste : lecture immédiate
      const pr = tr.project(_q.set(this.gx, 0, this.gz));
      if (Math.abs(pr.lateral) <= lim) return;
      this.gx = this.gx * 0.75;
      this.gz = this.gz * 0.75;
    }
  }
}

/** Fabrique de cerveaux bataille ; `getRules` renvoie les règles de la manche en cours. */
export function createBattleBotFactory(getRules: () => BattleRules | null): BotBrainFactory {
  return (opts) => new BattleBot(getRules, opts.seed, opts.skill);
}

export type { BattleBot };
