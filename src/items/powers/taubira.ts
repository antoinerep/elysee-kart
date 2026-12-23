/** Taubira — Tenir bon : un élan, puis 6 s pendant lesquelles les coups reçus durent trois fois moins. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { merge, part, popScale, type Part } from './geo';
import type { PowerDef } from './types';

/** Grande plume dorée, debout, bec vers le bas (origine à la pointe). */
function quill(): THREE.BufferGeometry {
  const parts: Part[] = [part(new THREE.CylinderGeometry(0.035, 0.05, 2.3, 6), 0xfff3cf, 0, 1.25, 0), part(new THREE.ConeGeometry(0.06, 0.3, 6), 0x1c2340, 0, 0.13, 0, Math.PI)];
  for (let i = 0; i < 7; i++) {
    const w = 0.46 * Math.sin(((i + 1.2) / 8.4) * Math.PI) + 0.08;
    for (const s of [-1, 1]) parts.push(part(new THREE.SphereGeometry(0.2, 6, 4).scale(w * 2.6, 0.85, 0.3), i % 2 ? 0xe8b93b : 0xf6d271, s * w * 0.5, 0.85 + i * 0.24, 0, 0, 0, s * 0.55));
  }
  return merge(parts);
}

export const taubira: PowerDef = {
  id: 'taubira',
  fire(h, r) {
    h.spawn(r, 'taubira', I.SIG_TENIR_TIME);
    r.kart.applyBoost(I.SIG_TENIR_BOOST_TIME, I.SIG_TENIR_BOOST_MULT);
    return { active: I.SIG_TENIR_TIME };
  },
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id)) {
      e.active = false;
      return;
    }
    // Chaque pas, chez l'hôte comme chez l'invité : `reconcileLocal` divise par le même facteur.
    me.kart.resistHits?.(e.life - e.age, I.SIG_TENIR_HIT_MULT);
  },
  view(kit) {
    const quills = kit.batch('tenirQuills', quill(), kit.toon, 8);
    const lines = kit.batch('tenirLines', merge([part(new THREE.RingGeometry(0.93, 1, 36, 1, 0, Math.PI * 1.55), 0xffffff, 0, 0, 0, -Math.PI / 2)]), kit.glow, 16, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const s = popScale(d.age, e.life, 0.2, 0.35);
      // La plume écrit à droite du kart ; la ligne dorée qu'elle trace l'entoure.
      const w = Math.sin(d.time * 6);
      const side = 1.8;
      quills.put(p.x - fz * side + fx * w * 0.18, p.y + 0.12 + Math.abs(Math.cos(d.time * 6)) * 0.08, p.z + fx * side + fz * w * 0.18, p.yaw, s, s, s, -0.18 + w * 0.1, -0.3);
      const fade = d.age > e.life - 1 ? 0.45 + 0.35 * Math.sin(d.time * 14) : 0.8;
      for (let i = 0; i < 2; i++) {
        lines.put(p.x, p.y + 0.12 + i * 0.32, p.z, d.time * (i ? -1.6 : 2.2), s * (1.75 + i * 0.1));
        lines.tint(0xf6c94a, fade * (1 - i * 0.35));
      }
    };
  },
};
