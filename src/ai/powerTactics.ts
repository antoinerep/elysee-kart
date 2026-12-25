/**
 * Quand un bot déclenche un pouvoir de src/items/powers : une règle par `signature.id`, commune aux courses
 * (BotDriver) et à la Bataille (battleBot). Aucune allocation, aucun accès aux entrées : la règle dit oui ou non.
 */
import type { KartInput, RaceContext, RacerState } from '../core/types';
import { allied, alliedIds } from '../core/teams';
import { getHazards } from '../items/hazards';
import * as I from '../items/itemTuning';
import { courbeTarget } from '../items/powers/hollande';
import { sobrieteAhead } from '../items/powers/joly';
import { mutationModel } from '../items/powers/hue';
import { towGap, towTarget } from '../items/powers/laguiller';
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
    if (o === r || o.finished || o.kart.glideFlight || allied(o, r) || ctx.isOut?.(o.id)) continue;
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
      if (!t.active || t.ownerId === r.id || alliedIds(ctx.racers, t.ownerId, r.id) || (n === 1 && t.radius <= 0)) continue;
      const dx = t.x - k.position.x;
      const dz = t.z - k.position.z;
      const along = dx * fx + dz * fz;
      if (along > 3 && along < A.AI_TIRADE_RANGE && Math.abs(dx * -fz + dz * fx) < t.radius + 1.2) return true;
    }
  }
  return false;
}

/** Rivaux au sol à `radius` m ou moins, tout autour ; `noBoost` : sans ceux qui sont en boost. */
function rivalsAround(r: RacerState, ctx: RaceContext, radius: number, noBoost = false): number {
  const p = r.kart.position;
  const racers = ctx.racers;
  let n = 0;
  for (let i = 0; i < racers.length; i++) {
    const o = racers[i];
    if (o === r || o.finished || o.kart.airborne || o.kart.glideFlight || allied(o, r) || ctx.isOut?.(o.id)) continue;
    if (noBoost && o.kart.boosting) continue;
    const q = o.kart.position;
    if (Math.hypot(q.x - p.x, q.z - p.z) <= radius && Math.abs(q.y - p.y) < 3) n++;
  }
  return n;
}

/** Un rival à `radius` m ou moins peut lancer tout de suite un objet ou son pouvoir. */
function armedNear(r: RacerState, ctx: RaceContext, radius: number): boolean {
  const racers = ctx.racers;
  for (let i = 0; i < racers.length; i++) {
    const o = racers[i];
    if (o === r || o.finished || allied(o, r) || ctx.isOut?.(o.id) || (o.item === null && o.signatureCharge < 1)) continue;
    if (o.kart.position.distanceToSquared(r.kart.position) <= radius * radius) return true;
  }
  return false;
}

/** Un tir adverse le vise ou arrive sur lui, à moins de `range` m. */
function shotIncoming(r: RacerState, ctx: RaceContext, range: number): boolean {
  const list = getHazards(ctx.track)?.projectiles;
  if (!list) return false;
  const pos = r.kart.position;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (!s.active || s.ownerId === r.id || alliedIds(ctx.racers, s.ownerId, r.id)) continue;
    const dx = pos.x - s.x;
    const dz = pos.z - s.z;
    if (dx * dx + dz * dz > range * range) continue;
    if (s.targetId === r.id || dx * s.vx + dz * s.vz > 0) return true;
  }
  return false;
}

/** Hors de la route (raccourci, sortie large) : le bon moment pour un boost qui ignore l'herbe. */
function offRoad(r: RacerState, ctx: RaceContext): boolean {
  return !ctx.arena && Math.abs(ctx.track.project(r.kart.position).lateral) > ctx.track.roadHalfWidth;
}

/** Tracé à peu près droit entre `from` et `from + dist` m devant (toujours vrai en arène). */
function calmAhead(r: RacerState, ctx: RaceContext, from: number, dist: number): boolean {
  if (ctx.arena) return true;
  const smp = getTrackSampler(ctx.track);
  return Math.abs(smp.headingChange(ctx.track.project(r.kart.position).t * smp.length + from, dist)) < A.AI_CALM_HEADING;
}

/** Un adversaire devant, en plein boost, que la Sobriété peut couper. */
function boostAhead(r: RacerState, ctx: RaceContext): boolean {
  const racers = ctx.racers;
  for (let i = 0; i < racers.length; i++) {
    const k = racers[i].kart;
    if ((k.boostTime ?? 0) < A.AI_SOBRIETE_MIN_BOOST || k.glideFlight || (k.rocketTime ?? 0) > 0 || (k.starTime ?? 0) > 0 || (k.cageTime ?? 0) > 0) continue;
    if (sobrieteAhead(ctx, r, racers[i], A.AI_SOBRIETE_RANGE)) return true;
  }
  return false;
}

/** Un adversaire devant qui roule plus vite que lui, ou va le faire (boost) : à retenir. */
function fasterAhead(r: RacerState, ctx: RaceContext): boolean {
  const racers = ctx.racers;
  for (let i = 0; i < racers.length; i++) {
    const o = racers[i];
    if (o === r || o.finished || o.kart.glideFlight || allied(o, r) || ctx.isOut?.(o.id)) continue;
    const gap = towGap(ctx, r, o);
    if (gap >= A.AI_ARRET_MIN && gap <= A.AI_ARRET_RANGE && (o.kart.boosting || o.kart.speed > r.kart.speed + A.AI_ARRET_MARGIN)) return true;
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
    if (o === r || o.finished || o.kart.glideFlight || allied(o, r) || ctx.isOut?.(o.id)) continue;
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
  // Une cible à portée, avec une marge pour l'attente ; sinon le boost seul, en ligne droite.
  hollande: (r, ctx, st) => !r.kart.boosting && (courbeTarget(ctx, r, A.AI_COURBE_RANGE) !== null || (st.held > A.AI_COURBE_PATIENCE && st.clear)),
  // Défense : un tir arrive ou un piège est juste devant ; à la longue, dès qu'un rival le serre par-derrière.
  poutou: (r, ctx, st) => shotIncoming(r, ctx, A.AI_PHOTO_SHOT) || trapAhead(r, ctx) || (st.held > A.AI_PHOTO_PATIENCE && rivalIn(r, ctx, -A.AI_PHOTO_FOLLOW, -2, 5)),
  boutin: (r, ctx) => rivalIn(r, ctx, -A.AI_MAISON_FOLLOW, -A.AI_MAISON_MIN, 2.4),
  // Deux rivaux d'un coup ; un seul suffit après un moment.
  lassalle: (r, ctx, st) => rivalsAround(r, ctx, A.AI_CANTO_RANGE) >= (st.held > A.AI_CANTO_PATIENCE ? 1 : 2),
  // À l'entrée d'un virage : en ligne droite, l'adhérence ne sert à rien.
  cheminade: (r, ctx, st) => (ctx.arena || !st.clear) && rivalsAround(r, ctx, A.AI_LUNE_RANGE) >= (st.held > A.AI_LUNE_PATIENCE ? 1 : 2),
  washington: (r, ctx, st) => !r.kart.boosting && (st.clear || trapAhead(r, ctx) || offRoad(r, ctx)),
  // Bouclier au bon moment : un tir arrive, un piège est juste devant ; à la longue, dès qu'un rival suit. Jamais par-dessus un bouclier.
  royal: (r, ctx, st) => r.shieldTime <= 0 && (shotIncoming(r, ctx, A.AI_SHIELD_SHOT) || trapAhead(r, ctx) || (st.held > A.AI_BRAVITUDE_PATIENCE && rivalIn(r, ctx, -A.AI_BRAVITUDE_FOLLOW, -2, 5))),
  // Assez de ligne droite pour les trois foulées.
  sarkozy: (r, ctx, st) => !r.kart.boosting && st.clear && (st.held > A.AI_CALM_PATIENCE || calmAhead(r, ctx, 0, A.AI_JOGGING_LOOK)),
  // Un kart à écarter juste devant ; sinon le boost seul, en ligne droite.
  bayrou: (r, ctx, st) => !r.kart.boosting && st.clear && (st.held > A.AI_TRACTEUR_PATIENCE || rivalIn(r, ctx, 0, A.AI_TRACTEUR_AHEAD, A.AI_TRACTEUR_HALF)),
  // Se protéger d'abord ; sinon quand le boost, 4 s plus tard, tombera en ligne droite.
  pecresse: (r, ctx, st) =>
    r.shieldTime <= 0 && (shotIncoming(r, ctx, A.AI_SHIELD_SHOT) || trapAhead(r, ctx) || st.held > A.AI_TIERS_PATIENCE || calmAhead(r, ctx, r.kart.speed * I.SIG_TIERS_SHIELD_TIME, A.AI_TIERS_LOOK)),
  hamon: (r, _ctx, st) => !r.kart.boosting && st.clear,
  // Un poursuivant dans l'axe : le boost et le fauteuil servent tous les deux.
  dupontaignan: (r, ctx, st) => !r.kart.boosting && st.clear && (st.held > A.AI_PLATEAU_PATIENCE || rivalIn(r, ctx, -A.AI_PLATEAU_FOLLOW, -A.AI_PLATEAU_MIN, A.AI_PLATEAU_HALF)),
  // Loin derrière, le boost dure ; bien placé, il attend un peu puis s'en contente. Toujours en ligne droite.
  tondelier: (r, ctx, st) => !r.kart.boosting && st.clear && (st.held > A.AI_PEDALE_PATIENCE || I.rankOutOf8(r.rank, ctx.racers.length) >= A.AI_PEDALE_RANK),
  // Un boost à couper devant ; à la longue, le repli, en ligne droite.
  joly: (r, ctx, st) => boostAhead(r, ctx) || (st.held > A.AI_SOBRIETE_PATIENCE && st.clear && !r.kart.boosting),
  // Quelqu'un le suit, et la suite est droite : il voit son troupeau et passe du bon côté.
  bove: (r, ctx, st) => st.clear && calmAhead(r, ctx, 0, A.AI_TROUPEAU_LOOK) && (st.held > A.AI_TROUPEAU_PATIENCE || rivalIn(r, ctx, -A.AI_TROUPEAU_FOLLOW, -2, 6)),
  // Les mains vides, tout de suite ; à la longue, le petit boost en ligne droite.
  besancenot: (r, _ctx, st) => (r.item === null && r.rouletteTime <= 0) || (st.held > A.AI_TOURNEE_PATIENCE && st.clear && !r.kart.boosting),
  // Une cible assez loin pour que le lien serve ; à la longue, le boost seul.
  laguiller: (r, ctx, st) => {
    if (!st.clear || r.kart.boosting) return false;
    return st.held > A.AI_ENSEMBLE_PATIENCE || towTarget(ctx, r, A.AI_ENSEMBLE_RANGE, A.AI_ENSEMBLE_MIN) !== null;
  },
  // Des virages devant : une ligne droite ne charge rien.
  cope: (_r, ctx, st) => ctx.arena === true || !st.clear || st.held > A.AI_DECOMPLEXE_PATIENCE,
  // Un modèle au moins aussi rapide que lui, en ligne droite.
  hue: (r, ctx, st) => {
    if (!st.clear || r.kart.boosting) return false;
    const m = mutationModel(ctx, r);
    return st.held > A.AI_MUTATION_PATIENCE || (m !== null && m.character.stats.speed >= r.character.stats.speed && m.character.stats.acceleration > r.character.stats.acceleration);
  },
  // Un coup arrive, ou du monde autour ; sinon l'élan seul, en ligne droite.
  taubira: (r, ctx, st) => !r.kart.boosting && (shotIncoming(r, ctx, A.AI_TENIR_SHOT) || trapAhead(r, ctx) || (st.clear && (st.held > A.AI_TENIR_PATIENCE || rivalsAround(r, ctx, A.AI_TENIR_AROUND) >= 2))),
  // Un voisin prêt à tirer ; à la longue, un simple voisin suffit. Il pose d'abord son propre objet.
  durif: (r, ctx, st) => (r.item === null || st.held > A.AI_PAIX_PATIENCE) && (armedNear(r, ctx, A.AI_PAIX_RANGE) || (st.held > A.AI_PAIX_PATIENCE && rivalsAround(r, ctx, A.AI_PAIX_RANGE) > 0)),
  // Un coup arrive, ou du monde autour ; sinon le boost final seul, en ligne droite.
  jmlepen: (r, ctx, st) => shotIncoming(r, ctx, A.AI_ENCORE_SHOT) || trapAhead(r, ctx) || rivalsAround(r, ctx, A.AI_ENCORE_AROUND) >= 2 || (st.held > A.AI_ENCORE_PATIENCE && st.clear && !r.kart.boosting),
  // Du monde autour, ou un voisin juste avant un virage ; à la longue, le boost seul.
  coluche: (r, ctx, st) => {
    const n = rivalsAround(r, ctx, A.AI_RIRE_RANGE);
    return n >= 2 || (n === 1 && !calmAhead(r, ctx, 10, 40)) || (st.held > A.AI_RIRE_PATIENCE && st.clear && !r.kart.boosting);
  },
  balladur: (r, ctx, st) => fasterAhead(r, ctx) || (st.held > A.AI_ARRET_PATIENCE && st.clear && !r.kart.boosting),
  // Un danger arrive ; sinon, en ligne droite.
  degaulle: (r, ctx, st) => shotIncoming(r, ctx, A.AI_HAUTEUR_SHOT) || trapAhead(r, ctx) || (st.held > A.AI_HAUTEUR_PATIENCE && st.clear && !r.kart.boosting),
  // Quelqu'un à doubler, tout près.
  chirac: (r, ctx, st) => st.clear && !r.kart.boosting && (st.held > A.AI_POIGNEES_PATIENCE || towTarget(ctx, r, A.AI_POIGNEES_RANGE, 2) !== null),
  // Un kart à suivre, et de la ligne droite pour en profiter.
  giscard: (r, ctx, st) => st.clear && !r.kart.boosting && (st.held > A.AI_ACCORDEON_PATIENCE || (calmAhead(r, ctx, 0, A.AI_ACCORDEON_LOOK) && towTarget(ctx, r, A.AI_ACCORDEON_RANGE) !== null)),
  // Au calme : un coup reçu gâche tout.
  mitterrand: (r, ctx, st) => st.clear && !shotIncoming(r, ctx, A.AI_ENCORE_SHOT) && (st.held > A.AI_FORCE_PATIENCE || !rivalIn(r, ctx, -A.AI_FORCE_FOLLOW, -1, 3)),
  // Deux rivaux à taxer ; un seul suffit après un moment ; à la longue, le boost seul.
  trump: (r, ctx, st) => rivalsAround(r, ctx, A.AI_TARIFF_RANGE, true) >= (st.held > A.AI_TARIFF_ONE ? 1 : 2) || (st.held > A.AI_TARIFF_PATIENCE && st.clear && !r.kart.boosting),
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
