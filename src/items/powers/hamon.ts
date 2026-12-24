/** Hamon — Revenu universel : un petit boost pour chaque kart en course, un plus gros pour lui. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import type { PowerDef } from './types';

const MINE = 0;
const GIFT = 1;

/** Grosse pièce verte à cœur rouge, debout, face vers ±Z : sans rapport avec les pièces à ramasser. */
function coin(): THREE.BufferGeometry {
  const X = Math.PI / 2;
  const parts = [
    part(new THREE.CylinderGeometry(0.8, 0.8, 0.2, 24), 0x17a673, 0, 0, 0, X),
    part(new THREE.TorusGeometry(0.76, 0.11, 8, 24), 0xb8f5d8),
  ];
  for (const s of [-1, 1]) {
    const z = s * 0.11;
    parts.push(part(new THREE.CylinderGeometry(0.21, 0.21, 0.08, 12), 0xe4344a, -0.16, 0.13, z, X));
    parts.push(part(new THREE.CylinderGeometry(0.21, 0.21, 0.08, 12), 0xe4344a, 0.16, 0.13, z, X));
    parts.push(box(0.42, 0.42, 0.08, 0xe4344a, 0, -0.02, z, 0, 0, Math.PI / 4));
  }
  return merge(parts);
}

export const hamon: PowerDef = {
  id: 'hamon',
  fire(h, r) {
    h.spawn(r, 'hamon', I.SIG_REVENU_SELF_TIME);
    r.kart.applyBoost(I.SIG_REVENU_SELF_TIME, I.SIG_REVENU_SELF_MULT);
    for (const o of h.ctx.racers) {
      const k = o.kart;
      // Même un cadeau ne touche pas un kart arrivé, éliminé, en vol plané, en fusée, en étoile ou en cage.
      if (o === r || o.finished || h.ctx.isOut?.(o.id) || k.glideFlight || (k.rocketTime ?? 0) > 0 || (k.starTime ?? 0) > 0 || (k.cageTime ?? 0) > 0) continue;
      k.applyBoost(I.SIG_REVENU_ALL_TIME, I.SIG_REVENU_ALL_MULT);
      const e = h.spawn(r, 'hamon', I.SIG_REVENU_FX_TIME);
      e.part = GIFT;
      e.targetId = o.id;
      h.ctx.emit({ type: 'boost', racerId: o.id, label: 'Revenu universel : boost offert !' });
    }
    return { active: I.SIG_REVENU_SELF_TIME };
  },
  view(kit) {
    const coins = kit.batch('revenuCoins', coin(), kit.toon, 72);
    const rings = kit.batch('revenuRings', merge([part(new THREE.RingGeometry(0.75, 1, 28), 0xffffff, 0, 0, 0, -Math.PI / 2)]), kit.glow, 64, true);
    return (e, d) => {
      const mine = e.part === MINE;
      const p = d.pose(mine ? e.ownerId : e.targetId);
      if (!p) return;
      const fall = clamp01(d.age / I.SIG_REVENU_DROP);
      const y = p.y + (mine ? 0.8 : 1.1) + 2.6 * (1 - fall * fall);
      const spin = d.age * 7;
      if (mine) {
        // La sienne reste derrière lui et le pousse ; quatre petites tournent autour.
        const fx = Math.sin(p.yaw);
        const fz = Math.cos(p.yaw);
        const s = popScale(d.age, e.life, 0.1, 0.25);
        coins.put(p.x - fx * 1.7 * fall, y, p.z - fz * 1.7 * fall, p.yaw + Math.sin(d.age * 6) * 0.5, 0.75 * s);
        for (let i = 0; i < 4; i++) {
          const a = d.age * 5 + (i / 4) * Math.PI * 2;
          coins.put(p.x + Math.cos(a) * 1.9, p.y + 0.6, p.z + Math.sin(a) * 1.9, spin, 0.45 * s);
        }
      } else if (d.age < e.life - 0.02) {
        // Celle des autres tombe sur leur kart et s'y fond.
        const k = clamp01((e.life - d.age) / (e.life - I.SIG_REVENU_DROP));
        coins.put(p.x, y - (1 - k) * 0.5, p.z, spin, Math.max(0.01, 0.85 * Math.min(clamp01(d.age / 0.08), k)));
      }
      const u = clamp01((d.age - I.SIG_REVENU_DROP) / 0.35);
      if (u > 0 && u < 1) {
        rings.put(p.x, p.y + 0.1, p.z, 0, (mine ? 1.2 : 0.8) + u * (mine ? 3 : 1.6));
        rings.tint(0x4dffb0, 1 - u);
      }
    };
  },
};
