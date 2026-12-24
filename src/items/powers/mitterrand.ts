/** Mitterrand — La Force tranquille : pendant 8 s, sa vitesse max monte peu à peu ; un coup reçu y met fin. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import type { PowerDef } from './types';

const ARROWS = 6;

export const mitterrand: PowerDef = {
  id: 'mitterrand',
  fire(h, r) {
    h.spawn(r, 'mitterrand', I.SIG_FORCE_TIME);
    return { active: I.SIG_FORCE_TIME };
  },
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me) return;
    const k = me.kart;
    if (me.finished || h.ctx.isOut?.(me.id) || k.disabled || (k.slowTime ?? 0) > 0 || (k.respawnTime ?? 0) > 0 || (k.cageTime ?? 0) > 0) {
      e.active = false;
      k.raiseSpeed?.(0, 1);
      return;
    }
    // Chaque pas, chez l'hôte comme chez l'invité : même âge, même vitesse.
    k.raiseSpeed?.(e.life - e.age, 1 + (I.SIG_FORCE_MULT - 1) * (e.age / e.life));
  },
  view(kit) {
    const arrows = kit.batch('forceArrows', merge([part(new THREE.ConeGeometry(0.24, 0.42, 4), 0xffffff, 0, 0.36, 0), box(0.15, 0.42, 0.15, 0xffffff)]), kit.toon, 8 * ARROWS, true);
    const rings = kit.batch('forceRings', merge([part(new THREE.RingGeometry(0.84, 1, 4, 1, Math.PI / 4), 0xffffff, 0, 0, 0, -Math.PI / 2)]), kit.mark, 24, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const s = popScale(d.age, e.life, 0.3, 0.3);
      const k = clamp01(d.age / e.life);
      // Base de pyramide au sol : un carré de plus à chaque tiers.
      for (let i = 0; i < 3; i++) {
        const on = clamp01(k * 3 - i + 0.35);
        if (on <= 0) continue;
        rings.put(p.x, p.y + 0.1 + i * 0.03, p.z, p.yaw, s * on * (3.4 - i * 0.65));
        rings.tint(i === 2 ? 0xe8407f : 0x9fd8f0);
      }
      // Flèches qui montent autour du kart, plus nombreuses et plus roses avec la vitesse.
      const n = 2 + Math.floor(k * (ARROWS - 1.01));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + d.time * 0.6;
        const u = (d.time * (0.5 + k * 0.7) + i / n) % 1;
        arrows.put(p.x + Math.sin(a) * 1.9, p.y + 0.3 + u * 2, p.z + Math.cos(a) * 1.9, p.yaw, Math.max(0.01, s * (0.9 + k * 0.4) * Math.min(1, 3 * Math.sin(u * Math.PI))));
        arrows.tint(k > 0.6 ? 0xe8407f : 0x7cc8ee);
      }
    };
  },
};
