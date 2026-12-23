/** Copé — Décomplexé : pendant 5 s, ses mini-turbos chargent deux fois plus vite. Rien pour les autres. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, merge, part, popScale } from './geo';
import type { PowerDef } from './types';

const SPARKS = 7;
const COLORS = [0x4aa3ff, 0xffa726, 0xb36bff];

/** Cravate dénouée, accrochée en haut (origine), pointe vers −Z. */
function tie(): THREE.BufferGeometry {
  return merge([
    box(0.3, 0.09, 0.26, 0x1b3f94, 0, 0, -0.1),
    part(new THREE.CylinderGeometry(0.2, 0.12, 1.15, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.3), 0x2457c5, 0, 0, -0.78, Math.PI / 2, 0, Math.PI),
    part(new THREE.ConeGeometry(0.2, 0.28, 4).rotateY(Math.PI / 4).scale(1, 1, 0.3), 0x2457c5, 0, 0, -1.48, -Math.PI / 2),
    box(0.33, 0.12, 0.09, 0xf5e6b8, 0, 0, -0.62, 0, 0.5),
    box(0.35, 0.12, 0.09, 0xf5e6b8, 0, 0, -1, 0, 0.5),
  ]);
}

export const cope: PowerDef = {
  id: 'cope',
  fire(h, r) {
    h.spawn(r, 'cope', I.SIG_DECOMPLEXE_TIME);
    return { active: I.SIG_DECOMPLEXE_TIME };
  },
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id)) {
      e.active = false;
      return;
    }
    // Chaque pas, chez l'hôte comme chez l'invité : la jauge de drift se prédit des deux côtés.
    me.kart.boostDriftCharge?.(e.life - e.age, I.SIG_DECOMPLEXE_CHARGE_MULT);
  },
  view(kit) {
    const ties = kit.batch('decomplexeTies', tie(), kit.toon, 8);
    const sparks = kit.batch('decomplexeSparks', merge([part(new THREE.OctahedronGeometry(0.16).scale(0.7, 0.7, 2.4), 0xffffff)]), kit.glow, 8 * SPARKS * 2, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const s = popScale(d.age, e.life, 0.15, 0.3);
      // La cravate vole au vent, au-dessus de l'épaule droite.
      const side = 0.95;
      ties.put(p.x - fz * side - fx * 0.3, p.y + 1.55, p.z + fx * side - fz * 0.3, p.yaw + Math.sin(d.time * 8) * 0.22, s * 1.35, s * 1.35, s * 1.35, -0.12 + Math.sin(d.time * 11) * 0.2, Math.sin(d.time * 7) * 0.25);
      // Gerbes d'étincelles aux deux roues arrière : deux fois plus fournies qu'un drift normal.
      for (let w = -1; w <= 1; w += 2) {
        for (let i = 0; i < SPARKS; i++) {
          const u = (d.time * 2.6 + i / SPARKS + (w > 0 ? 0.07 : 0)) % 1;
          const out = w * (0.85 + u * (0.5 + (i % 3) * 0.35));
          const back = 1.05 + u * (1 + (i % 2) * 0.7);
          sparks.put(p.x - fx * back - fz * out, p.y + 0.2 + Math.sin(u * Math.PI) * (0.35 + (i % 3) * 0.2), p.z - fz * back + fx * out, p.yaw - w * 0.5, s * (1.2 - u * 0.7), undefined, undefined, 0.5);
          sparks.tint(COLORS[(i + Math.floor(d.age * 3)) % COLORS.length], 1 - u);
        }
      }
    };
  },
};
