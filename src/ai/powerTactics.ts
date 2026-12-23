/**
 * Quand un bot déclenche un pouvoir de src/items/powers : une règle par `signature.id`, commune aux courses
 * (BotDriver) et à la Bataille (battleBot). Aucune allocation, aucun accès aux entrées : la règle dit oui ou non.
 */
import type { KartInput, RaceContext, RacerState } from '../core/types';
import { getHazards } from '../items/hazards';
import * as I from '../items/itemTuning';
import { coucouTarget } from '../items/powers/merz';
import * as A from './aiTuning';
import { getTrackSampler } from './trackSampler';

export interface TacticState {
  /** Temps passé jauge pleine (s). */
  held: number;
  /** Ligne droite devant, hors boost et hors drift (toujours vrai en arène). */
  clear: boolean;
}

export type PowerTactic = (r: RacerState, ctx: RaceContext, st: TacticState) => boolean;

/** Un rival (en course) dont la position relative est dans la fenêtre : `along` m devant (négatif : derrière), `half` m de côté. */
function rivalIn(r: RacerState, ctx: RaceContext, minAlong: number, maxAlong: number, half: number, slope = 0): boolean {
  const k = r.kart;
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  for (const o of ctx.racers) {
    if (o === r || o.finished || o.kart.glideFlight || ctx.isOut?.(o.id)) continue;
    const dx = o.kart.position.x - k.position.x;
    const dz = o.kart.position.z - k.position.z;
    const along = dx * fx + dz * fz;
    if (along < minAlong || along > maxAlong || Math.abs(o.kart.position.y - k.position.y) > 3) continue;
    if (Math.abs(dx * -fz + dz * fx) <= half + slope * Math.abs(along)) return true;
  }
  return false;
}

/** Un piège adverse posé juste devant (Tirade : elle le balaie). */
function trapAhead(r: RacerState, ctx: RaceContext): boolean {
  const hz = getHazards(ctx.track);
  if (!hz) return false;
  const k = r.kart;
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  for (let n = 0; n < 2; n++) {
    const list = n === 0 ? hz.traps : (hz.powers ?? hz.traps);
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t.active || t.ownerId === r.id || (n === 1 && t.radius <= 0)) continue;
      const dx = t.x - k.position.x;
      const dz = t.z - k.position.z;
      const along = dx * fx + dz * fz;
      if (along > 3 && along < A.AI_TIRADE_RANGE && Math.abs(dx * -fz + dz * fx) < t.radius + 1.2) return true;
    }
  }
  return false;
}

/** Le Pavé retombe-t-il sur quelqu'un ? Rival projeté à l'instant de l'impact, comparé au point de chute. */
function bookLands(r: RacerState, ctx: RaceContext): boolean {
  const T = I.SIG_PAVE_FLIGHT;
  const k = r.kart;
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  const smp = getTrackSampler(ctx.track);
  const mine = ctx.track.project(k.position);
  const s0 = mine.t * smp.length;
  const lat = mine.lateral;
  for (const o of ctx.racers) {
    if (o === r || o.finished || o.kart.glideFlight || ctx.isOut?.(o.id)) continue;
    const dx = o.kart.position.x - k.position.x;
    const dz = o.kart.position.z - k.position.z;
    if (dx * dx + dz * dz > I.SIG_PAVE_RANGE * I.SIG_PAVE_RANGE) continue;
    let along: number;
    let side: number;
    if (ctx.arena) {
      const px = dx + o.kart.velocity.x * T;
      const pz = dz + o.kart.velocity.z * T;
      along = px * fx + pz * fz;
      side = px * -fz + pz * fx;
    } else {
      const pr = ctx.track.project(o.kart.position);
      along = smp.wrap(pr.t * smp.length - s0) + o.kart.speed * T;
      side = pr.lateral - lat;
    }
    if (Math.abs(along - I.SIG_PAVE_RANGE) < A.AI_PAVE_AIM && Math.abs(side) < A.AI_PAVE_AIM) return true;
  }
  return false;
}

export const POWER_TACTICS: Readonly<Record<string, PowerTactic>> = {
  // Quelqu'un en plein dans le faisceau, avec une marge.
  bardella: (r, ctx) => rivalIn(r, ctx, 3, A.AI_SELFIE_RANGE, 0, A.AI_SELFIE_SLOPE),
  // En ligne droite, de préférence quand personne juste devant n'en profite.
  lisnard: (r, ctx, st) => st.clear && !r.kart.boosting && (st.held > A.AI_TAPIS_PATIENCE || !rivalIn(r, ctx, 1, I.SIG_TAPIS_START + I.SIG_TAPIS_LENGTH, 4)),
  roussel: (r, ctx) => rivalIn(r, ctx, -A.AI_FONDUE_FOLLOW, -A.AI_FONDUE_MIN, 4),
  arthaud: (r, ctx) => rivalIn(r, ctx, -A.AI_PIQUET_FOLLOW, -A.AI_PIQUET_MIN, 1.8),
  zemmour: (r, ctx) => bookLands(r, ctx),
  villepin: (r, ctx) => rivalIn(r, ctx, 1, A.AI_TIRADE_RANGE, 0, 0.5) || trapAhead(r, ctx),
  // Une cible à portée ; en tête, l'avion sert de remorque en ligne droite.
  merz: (r, ctx, st) => coucouTarget(ctx, r) !== null || (st.held > A.AI_COUCOU_PATIENCE && st.clear && !r.kart.boosting),
};

/** Bot ébloui (Selfie-flash) : il lève le pied et zigzague ; plus d'objet ni de drift tant que ça dure. */
export function applyDazzle(r: RacerState, ctx: RaceContext, inp: KartInput): boolean {
  const left = getHazards(ctx.track)?.dazzle?.[ctx.racers.indexOf(r)] ?? 0;
  if (left <= 0 || r.kart.glideFlight) return false;
  const w = Math.sin(left * A.AI_DAZZLE_WOBBLE_RATE + r.id * 2);
  inp.steer = Math.max(-1, Math.min(1, inp.steer * A.AI_DAZZLE_STEER_KEEP + w * A.AI_DAZZLE_WOBBLE));
  inp.throttle = Math.min(inp.throttle, A.AI_DAZZLE_THROTTLE);
  inp.drift = false;
  inp.useItem = false;
  inp.useSignature = false;
  return true;
}
