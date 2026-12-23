/** Washington — Traversée du Delaware : sa barque file 3 s ; ni le hors-piste ni les pièges ne l'arrêtent. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, merge, part, popScale } from './geo';
import type { PowerDef } from './types';

/** Longueur (m) et morceaux du sillage. */
const WAKE = 6;

/** Rame, pivot à l'origine, pelle vers +X. */
function oar(): THREE.BufferGeometry {
  return merge([box(2.3, 0.09, 0.09, 0xb98a52, 0.85, 0, 0), box(0.7, 0.06, 0.34, 0xe3c58a, 2.2, 0, 0), box(0.16, 0.18, 0.18, 0xd9a93a, 0, 0, 0)]);
}

/** Vague d'étrave : crêtes blanches en V, creux bleu. */
function bow(): THREE.BufferGeometry {
  const parts = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const h = 0.62 - i * 0.12;
      parts.push(part(new THREE.SphereGeometry(0.42, 7, 5).scale(0.8, h, 1.15), 0x6cc3ee, s * (0.35 + i * 0.34), 0.1, 1.6 - i * 0.62));
      parts.push(part(new THREE.SphereGeometry(0.2, 6, 4), 0xffffff, s * (0.45 + i * 0.34), 0.12 + h * 0.42, 1.6 - i * 0.62));
    }
  }
  return merge(parts);
}

export const washington: PowerDef = {
  id: 'washington',
  traits: { boostOnly: true },
  fire(h, r) {
    h.spawn(r, 'washington', I.SIG_DELAWARE_TIME);
    r.kart.applyBoost(I.SIG_DELAWARE_TIME, I.SIG_DELAWARE_MULT, { ignoreOffroad: true });
    return { active: I.SIG_DELAWARE_TIME };
  },
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me) return;
    if (me.kart.disabled) {
      e.active = false; // un projectile l'a coulé : fin du boost et de la vague
      return;
    }
    // L'instantané réseau ne dit pas que ce boost ignore l'herbe : l'invité le relance à l'identique, une fois.
    if (!e.remote || e.mask) return;
    e.mask = 1;
    me.kart.applyBoost(e.life - e.age, I.SIG_DELAWARE_MULT, { ignoreOffroad: true });
  },
  view(kit) {
    const oars = kit.batch('delawareOars', oar(), kit.toon, 16);
    const bows = kit.batch('delawareBows', bow(), kit.toon, 8);
    const water = kit.batch('delawareWater', merge([part(new THREE.CircleGeometry(1, 18), 0x4fb3e6, 0, 0, 0, -Math.PI / 2), part(new THREE.RingGeometry(0.82, 1, 18), 0xe8f8ff, 0, 0.01, 0, -Math.PI / 2)]), kit.mark, 8 * WAKE);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const s = popScale(d.age, e.life, 0.2, 0.35);
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      bows.put(p.x, p.y, p.z, p.yaw, s, s * (1 + Math.sin(d.time * 16) * 0.12), s);
      // Coup de rame : avant → arrière dans l'eau, retour en l'air. Deux coups par seconde.
      const a = d.age * Math.PI * 4;
      const sweep = Math.cos(a) * 0.65;
      const dip = -0.28 + Math.max(0, -Math.sin(a)) * 0.45;
      oars.put(p.x + fz * 0.75, p.y + 0.75, p.z - fx * 0.75, p.yaw - sweep, s, s, s, 0, dip);
      oars.put(p.x - fz * 0.75, p.y + 0.75, p.z + fx * 0.75, p.yaw + Math.PI + sweep, s, s, s, 0, dip);
      for (let i = 0; i < WAKE; i++) {
        const u = (d.age * 1.6 + i / WAKE) % 1;
        const back = 0.4 + u * 5;
        water.put(p.x - fx * back, p.y + 0.08 + i * 0.004, p.z - fz * back, p.yaw, Math.max(0.01, s * (0.7 + u * 0.9) * (1 - u * u)));
      }
    };
  },
};
