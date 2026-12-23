/** Laguiller — Tous ensemble : un lien la relie au kart de devant et la tire jusqu'à lui, sans le ralentir. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import type { PowerDef } from './types';
import type { RaceContext, RacerState } from '../../core/types';

const TOW = 0;
const ALONE = 1;
const LINKS = 9;

/** Distance (m) d'un kart devant `r`, le long de la piste ; en arène : à vol d'oiseau, moitié avant. ≤ 0 : pas devant. */
export function towGap(ctx: RaceContext, r: RacerState, o: RacerState): number {
  if (!ctx.arena) return o.progress - r.progress;
  const k = r.kart;
  const dx = o.kart.position.x - k.position.x;
  const dz = o.kart.position.z - k.position.z;
  return dx * Math.sin(k.yaw) + dz * Math.cos(k.yaw) > 0 ? Math.hypot(dx, dz) : -1;
}

/** Kart le plus proche devant, allié compris : la cible n'y perd rien. */
export function towTarget(ctx: RaceContext, r: RacerState, range = I.SIG_ENSEMBLE_RANGE, min = I.SIG_ENSEMBLE_CONTACT): RacerState | null {
  let best: RacerState | null = null;
  let bestD = range;
  const racers = ctx.racers;
  for (let i = 0; i < racers.length; i++) {
    const o = racers[i];
    if (o === r || o.finished || ctx.isOut?.(o.id)) continue;
    const d = towGap(ctx, r, o);
    if (d <= min || d > bestD) continue;
    best = o;
    bestD = d;
  }
  return best;
}

export const laguiller: PowerDef = {
  id: 'laguiller',
  traits: { boostOnly: true },
  fire(h, r) {
    const t = towTarget(h.ctx, r);
    const e = h.spawn(r, 'laguiller', t ? I.SIG_ENSEMBLE_TIME : I.SIG_ENSEMBLE_FALLBACK_TIME);
    if (t) {
      e.targetId = t.id;
      return { active: I.SIG_ENSEMBLE_TIME };
    }
    e.part = ALONE;
    r.kart.applyBoost(I.SIG_ENSEMBLE_FALLBACK_TIME, I.SIG_ENSEMBLE_FALLBACK_MULT);
    return { active: I.SIG_ENSEMBLE_FALLBACK_TIME };
  },
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id) || me.kart.disabled) {
      e.active = false;
      return;
    }
    if (e.part !== TOW) return;
    const t = h.racer(e.targetId);
    const gap = t && !t.finished && !h.ctx.isOut?.(t.id) ? towGap(h.ctx, me, t) : -1;
    if (gap <= I.SIG_ENSEMBLE_CONTACT || gap > I.SIG_ENSEMBLE_BREAK) {
      e.active = false;
      return;
    }
    // Même règle chez l'invité, qui prédit son propre kart.
    if (!me.kart.glideFlight) me.kart.applyBoost(Math.min(I.SIG_ENSEMBLE_HOLD, Math.max(0.05, e.life - e.age)), I.SIG_ENSEMBLE_MULT);
  },
  view(kit) {
    const X = Math.PI / 2;
    const links = kit.batch('ensembleLinks', merge([part(new THREE.TorusGeometry(0.2, 0.075, 6, 12).scale(1, 1.6, 1), 0xe03127, 0, 0, 0, X)]), kit.toon, 8 * LINKS);
    const hooks = kit.batch('ensembleHooks', merge([part(new THREE.TorusGeometry(0.32, 0.1, 6, 12, Math.PI * 1.4), 0xffd23f, 0, 0, 0, 0, X), box(0.16, 0.16, 0.5, 0xffd23f, 0, 0, 0.3)]), kit.toon, 16);
    const sheets = kit.batch('ensembleSheets', merge([box(0.62, 0.03, 0.8, 0xfffdf4), box(0.44, 0.035, 0.07, 0xe03127, 0, 0, 0.24), box(0.44, 0.035, 0.04, 0x8a8a8a, 0, 0, 0.08), box(0.44, 0.035, 0.04, 0x8a8a8a, 0, 0, -0.06)]), kit.toon, 48);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const s = popScale(d.age, e.life, 0.12, 0.2);
      const o = e.part === TOW ? d.pose(e.targetId) : null;
      if (o) {
        const ax = p.x + fx * 1.4;
        const az = p.z + fz * 1.4;
        const bx = o.x - Math.sin(o.yaw) * 1.4;
        const bz = o.z - Math.cos(o.yaw) * 1.4;
        const dx = bx - ax;
        const dz = bz - az;
        const dy = o.y - p.y;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        const yaw = Math.atan2(dx, dz);
        const reach = clamp01(d.age / 0.25);
        const step = 1 / LINKS;
        for (let i = 0; i < LINKS; i++) {
          const u = (i + 0.5) * step * reach;
          // Maillons étirés selon la distance, légère courbe vers le sol.
          links.put(ax + dx * u, p.y + 0.62 + dy * u - Math.sin(u * Math.PI) * 0.18, az + dz * u, yaw, s * 1.1, s * 1.1, s * Math.min(4, Math.max(1, (len * step) / 0.62)), 0, i % 2 ? X : 0);
        }
        hooks.put(ax, p.y + 0.62, az, yaw, s);
        hooks.put(ax + dx * reach, p.y + 0.62 + dy * reach, az + dz * reach, yaw + Math.PI, s);
      }
      // Tracts qui s'envolent derrière elle.
      for (let i = 0; i < 6; i++) {
        const u = (d.age * 1.6 + i / 6) % 1;
        const side = Math.sin(i * 2.4) * (0.5 + u);
        const back = 1.4 + u * 3;
        sheets.put(p.x - fx * back - fz * side, p.y + 0.8 + Math.sin(u * Math.PI) * 0.8, p.z - fz * back + fx * side, p.yaw + u * 6 + i, Math.max(0.01, s * (1 - u) * 0.9), undefined, undefined, u * 7 + i, i);
      }
    };
  },
};
