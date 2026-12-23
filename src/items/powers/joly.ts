/**
 * Joly — Sobriété : pendant 1,5 s, les boosts des adversaires devant elle sont coupés net, une fois par kart. Rien
 * d'autre pour la victime : ni culbute, ni ralentissement, ni pièce ou ballon perdu. Rien à couper ⇒ petit boost pour elle.
 */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import { TOUCH_APPLIED, type PowerDef, type PowerHost } from './types';
import type { RaceContext, RacerState } from '../../core/types';
import { allied } from '../../core/teams';

const TOUCH = { label: 'Sobriété !', effect: { kind: 'boostCut' as const, duration: 0 } };
/** Sous-types d'entité : fenêtre de coupure, boost de repli immédiat, cercles refermés sur un kart coupé. */
const WINDOW = 0;
const FALLBACK = 1;
const CUT = 2;
/** Bits de `mask2` : un boost a été coupé, fenêtre finie en vol plané (le repli attend le poser). */
const DONE = 1;
const LATE = 2;

/** Adversaire en course à `range` m devant au plus (le long de la piste, tours compris ; en arène : moitié avant). */
export function sobrieteAhead(ctx: RaceContext, r: RacerState, o: RacerState, range = I.SIG_SOBRIETE_RANGE): boolean {
  if (o === r || o.finished || allied(o, r) || ctx.isOut?.(o.id)) return false;
  if (!ctx.arena) {
    const d = o.progress - r.progress;
    return d > 0 && d <= range;
  }
  const k = r.kart;
  const dx = o.kart.position.x - k.position.x;
  const dz = o.kart.position.z - k.position.z;
  return dx * Math.sin(k.yaw) + dz * Math.cos(k.yaw) > 0 && dx * dx + dz * dz <= range * range;
}

/** Boost arrêté, dessin de la barque ou de la pédale éteint, cercles refermés. Même chose chez l'hôte et chez l'invité. */
function cut(h: PowerHost, by: RacerState, victim: RacerState, remote: boolean): void {
  victim.kart.cancelBoost?.();
  h.extinguish(victim);
  const fx = h.spawn(by, 'joly', I.SIG_SOBRIETE_CUT_FX_TIME);
  fx.part = CUT;
  fx.targetId = victim.id;
  fx.remote = remote;
}

/** Paire de cercles verts reliés par un pont, debout, face vers ±Z ; centres à ±1 m. */
function circles(): THREE.BufferGeometry {
  const parts = [part(new THREE.TorusGeometry(0.24, 0.07, 6, 10, Math.PI), 0x14c84b, 0, 0.08, 0)];
  for (const s of [-1, 1]) {
    parts.push(part(new THREE.TorusGeometry(0.78, 0.1, 8, 28), 0x19d24b, s, 0, 0));
    parts.push(part(new THREE.TorusGeometry(0.78, 0.035, 4, 28), 0xc9ffd8, s, 0, -0.09));
    parts.push(box(0.2, 0.16, 0.12, 0x14c84b, s * 1.86, 0.12, 0));
  }
  return merge(parts);
}

export const joly: PowerDef = {
  id: 'joly',
  fire(h, r) {
    for (const o of h.ctx.racers) {
      if (!sobrieteAhead(h.ctx, r, o)) continue;
      h.spawn(r, 'joly', I.SIG_SOBRIETE_TIME);
      return { active: I.SIG_SOBRIETE_TIME, label: 'Sobriété !' };
    }
    // Personne devant : le boost part tout de suite.
    h.spawn(r, 'joly', I.SIG_SOBRIETE_FALLBACK_TIME).part = FALLBACK;
    r.kart.applyBoost(I.SIG_SOBRIETE_FALLBACK_TIME, I.SIG_SOBRIETE_FALLBACK_MULT);
    return { active: I.SIG_SOBRIETE_FALLBACK_TIME, label: 'Sobriété !' };
  },
  step(h, e, dt) {
    if (e.part === CUT) return;
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id) || me.kart.disabled) {
      e.active = false; // une culbute annule la fin de la fenêtre et le repli
      return;
    }
    if (e.remote || e.part === FALLBACK) return; // l'hôte décide ; ses coupures arrivent par `remoteHit`
    const racers = h.ctx.racers;
    for (let i = 0; i < racers.length && !(e.mask2 & LATE); i++) {
      const o = racers[i];
      if (e.mask & (1 << i) || (o.kart.boostTime ?? 0) < I.SIG_SOBRIETE_MIN_BOOST || !sobrieteAhead(h.ctx, me, o) || h.immune(o)) continue;
      e.mask |= 1 << i; // paré ou coupé : traité
      if (h.touch(e, o, TOUCH) !== TOUCH_APPLIED) continue;
      e.mask2 |= DONE;
      cut(h, me, o, false);
    }
    if (e.age + dt < e.life || e.mask2 & DONE) return;
    // Dernier pas de la fenêtre et rien de coupé : boost de repli.
    if (me.kart.glideFlight) {
      e.mask2 |= LATE;
      e.age -= dt;
      return;
    }
    me.kart.applyBoost(I.SIG_SOBRIETE_FALLBACK_TIME, I.SIG_SOBRIETE_FALLBACK_MULT);
    h.ctx.emit({ type: 'boost', racerId: me.id, label: 'Sobriété : boost pour toi !' });
  },
  remoteHit(h, by, victim) {
    cut(h, by, victim, true);
  },
  view(kit) {
    const rims = kit.batch('sobrieteCircles', circles(), kit.toon, 24);
    const puffs = kit.batch('sobrietePuffs', merge([part(new THREE.IcosahedronGeometry(0.34, 1), 0xffffff)]), kit.toon, 16 * 6);
    return (e, d) => {
      const p = d.pose(e.part === CUT ? e.targetId : e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      if (e.part === WINDOW) {
        // Ouverts devant elle : elle regarde la piste à travers.
        const s = popScale(d.age, e.life, 0.15, 0.2) * (1 + 0.04 * Math.sin(d.time * 9));
        rims.put(p.x + fx * 2.1, p.y + 1.25, p.z + fz * 2.1, p.yaw, s * 1.1);
        return;
      }
      if (e.part === FALLBACK) {
        // Repli : les cercles la poussent.
        const s = popScale(d.age, e.life, 0.1, 0.2);
        rims.put(p.x - fx * (1.5 + 0.12 * Math.sin(d.time * 22)), p.y + 0.55, p.z - fz * 1.5, p.yaw, s * 0.6);
        return;
      }
      // Les cercles se referment sur les deux pots ; un petit nuage blanc remplace les flammes.
      const u = clamp01(d.age / 0.28);
      const out = clamp01((e.life - d.age) / 0.2);
      const s = Math.max(0.01, (1.45 - 1.13 * u * u) * out);
      const back = 1.55;
      rims.put(p.x - fx * back, p.y + 0.95 - 0.45 * u, p.z - fz * back, p.yaw, s);
      const t = clamp01((d.age - 0.2) / (e.life - 0.2));
      if (t <= 0 || t >= 1) return;
      for (let i = 0; i < 6; i++) {
        const side = (i % 2 ? 1 : -1) * (0.32 + t * 0.3 * (1 + (i >> 1) * 0.5));
        const b = back + 0.2 + t * (0.5 + (i >> 1) * 0.55);
        puffs.put(p.x - fx * b - fz * side, p.y + 0.5 + t * (0.3 + (i >> 1) * 0.3), p.z - fz * b + fx * side, i, Math.max(0.01, (0.45 + t * 0.8) * (1 - t * t)));
      }
    };
  },
};
