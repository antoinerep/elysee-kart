/** Durif — Vague de paix : pendant 4 s, à moins de 15 m de lui (lui compris), aucun objet ni pouvoir ne part. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { merge, part, popScale, sector, type Part } from './geo';
import type { PowerDef } from './types';

/** Note de musique (croche), debout. */
function note(): THREE.BufferGeometry {
  const parts: Part[] = [
    part(new THREE.SphereGeometry(0.17, 8, 6).scale(1.25, 0.85, 0.8), 0xffffff, 0, 0.17, 0, 0, 0, 0.3),
    part(new THREE.CylinderGeometry(0.035, 0.035, 0.8, 5), 0xffffff, 0.17, 0.58, 0),
    part(new THREE.BoxGeometry(0.3, 0.09, 0.06), 0xffffff, 0.3, 0.9, 0, 0, 0, -0.45),
  ];
  return merge(parts);
}

export const durif: PowerDef = {
  id: 'durif',
  fire(h, r) {
    h.spawn(r, 'durif', I.SIG_PAIX_TIME);
    return { active: I.SIG_PAIX_TIME };
  },
  // Chaque pas : l'hôte dit qui est retenu ; l'invité le reçoit dans l'instantané (`syncTruce`).
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id)) {
      e.active = false;
      return;
    }
    const p = me.kart.position;
    e.x = p.x;
    e.y = p.y;
    e.z = p.z;
    if (e.remote) return;
    const racers = h.ctx.racers;
    for (let i = 0; i < racers.length; i++) if (racers[i].kart.position.distanceToSquared(p) <= I.SIG_PAIX_RADIUS * I.SIG_PAIX_RADIUS) h.truce(racers[i], e.life - e.age);
  },
  view(kit) {
    const edge = kit.batch('paixEdge', sector(Math.PI, 0.94, 0x7d5fd0, 0xf2c94c, 56), kit.mark, 8);
    const waves = kit.batch('paixWaves', sector(Math.PI, 0.9, 0x000000, 0xffffff, 48), kit.glow, 24, true);
    const notes = kit.batch('paixNotes', note(), kit.toon, 48, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const s = popScale(d.age, e.life, 0.35, 0.4);
      const R = I.SIG_PAIX_RADIUS * s;
      edge.put(p.x, p.y + 0.06, p.z, d.time * 0.25, R, 1, R);
      // Trois ondes lentes qui s'élargissent jusqu'au bord.
      for (let i = 0; i < 3; i++) {
        const k = (d.age * 0.45 + i / 3) % 1;
        waves.put(p.x, p.y + 0.1, p.z, 0, R * k + 0.01, 1, R * k + 0.01);
        waves.tint(i % 2 ? 0x9a7be8 : 0xf2c94c, 0.5 * (1 - k) * s);
      }
      // Notes de flûte en ronde, au-dessus du bord : elles laissent la route libre.
      for (let i = 0; i < 6; i++) {
        const a = d.time * 0.5 + (i * Math.PI) / 3;
        notes.put(p.x + Math.sin(a) * R * 0.94, p.y + 1.5 + Math.sin(d.time * 2.2 + i) * 0.3, p.z + Math.cos(a) * R * 0.94, a + Math.PI, s * 1.3);
        notes.tint(i % 2 ? 0xf2c94c : 0xf4f1e8);
      }
    };
  },
};
