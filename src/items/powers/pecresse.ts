/** Pécresse — Deux tiers, un tiers : 4 s de bouclier, puis 2 s de boost, que le bouclier ait servi ou non. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, popScale, type Part } from './geo';
import type { PowerDef } from './types';

const LIFE = I.SIG_TIERS_SHIELD_TIME + I.SIG_TIERS_BOOST_TIME;
const THIRD = LIFE / 3;
const BLUE = 0x6f88e8;
const WHITE = 0xffffff;
const GOLD = 0xffd23f;

/** Un tiers de couronne (blanc, à teinter), centré sur +Z. */
function arc(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.375;
    parts.push(box(0.74, 0.34, 0.2, 0xffffff, Math.sin(a) * 1.95, 0.17, Math.cos(a) * 1.95, 0, a));
  }
  return merge(parts);
}

/** Jauge à trois cases, face vers +Z. */
function gauge(): THREE.BufferGeometry {
  return merge([box(0.8, 2.1, 0.1, 0x1c2340, 0, 0, -0.12), box(0.92, 0.1, 0.24, 0xf4f4f8, 0, 1.08, 0), box(0.92, 0.1, 0.24, 0xf4f4f8, 0, -1.08, 0)]);
}

export const pecresse: PowerDef = {
  id: 'pecresse',
  fire(h, r) {
    h.spawn(r, 'pecresse', LIFE);
    r.shieldTime = Math.max(r.shieldTime, I.SIG_TIERS_SHIELD_TIME);
    return { active: LIFE };
  },
  absorbed: (e) => (e.age < I.SIG_TIERS_SHIELD_TIME ? 'Deux tiers, un tiers !' : null),
  step(h, e, dt) {
    const me = h.racer(e.ownerId);
    // Culbute ou glissade : le dernier tiers est perdu.
    if (!me || me.finished || h.ctx.isOut?.(me.id) || me.kart.disabled) {
      e.active = false;
      return;
    }
    if (e.mask || e.age < I.SIG_TIERS_SHIELD_TIME) return;
    if (me.kart.glideFlight) {
      e.age -= dt; // en l'air, le boost attend le poser
      return;
    }
    e.mask = 1;
    if (e.remote) return;
    me.kart.applyBoost(I.SIG_TIERS_BOOST_TIME, I.SIG_TIERS_BOOST_MULT);
    h.ctx.emit({ type: 'boost', racerId: me.id, label: 'Dernier tiers : boost !' });
  },
  view(kit) {
    const arcs = kit.batch('tiersArcs', arc(), kit.toon, 24, true);
    const gauges = kit.batch('tiersGauges', gauge(), kit.toon, 8);
    const cells = kit.batch('tiersCells', merge([box(0.62, 0.58, 0.14, 0xffffff)]), kit.toon, 24, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const s = popScale(d.age, e.life, 0.2, 0.2);
      const go = e.mask !== 0;
      // À côté du kart : au-dessus, l'étiquette et la bulle du pilote la cacheraient.
      const gx = p.x + Math.cos(p.yaw) * -2.5;
      const gz = p.z + Math.sin(p.yaw) * 2.5;
      gauges.put(gx, p.y + 1.25, gz, p.yaw + Math.PI, s);
      for (let i = 0; i < 3; i++) {
        // Chaque tiers se vide pendant ses 2 s : deux bleus (bouclier), puis le blanc (boost).
        const left = 1 - clamp01((d.age - i * THIRD) / THIRD);
        if (left <= 0) continue;
        const last = i === 2;
        const color = last ? (go ? GOLD : WHITE) : BLUE;
        const spin = last && go ? d.time * 9 : d.time * 0.7;
        arcs.put(p.x, p.y + 0.06, p.z, spin + (i * Math.PI * 2) / 3, s, s * (0.25 + 0.75 * left) * (last && go ? 1.4 : 1), s);
        arcs.tint(color);
        const h = Math.max(0.02, left);
        cells.put(gx, p.y + 1.25 + s * (0.66 - i * 0.66 - 0.29 * (1 - h)), gz, p.yaw + Math.PI, s, s * h, s);
        cells.tint(color);
      }
    };
  },
};
