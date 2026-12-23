/** Sarkozy — Jogging présidentiel : trois foulées, trois petits boosts à la suite. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import type { PowerDef } from './types';

const RUN = 0;
const PRINT = 1;
const STRIDE = I.SIG_JOGGING_TIME + I.SIG_JOGGING_GAP;
const LIFE = I.SIG_JOGGING_COUNT * STRIDE - I.SIG_JOGGING_GAP;
const BLUE = 0x2f7fe0;

/** Grosse basket sans marque : semelle blanche, dessus bleu, lacets, languette. Pointe vers +Z. */
function sneaker(): THREE.BufferGeometry {
  const parts = [
    box(0.62, 0.2, 1.55, 0xffffff, 0, 0.1, 0),
    part(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 12), 0xffffff, 0, 0.1, 0.77),
    box(0.56, 0.4, 0.85, BLUE, 0, 0.4, -0.3),
    part(new THREE.SphereGeometry(0.3, 10, 8).scale(0.95, 0.85, 1.5), 0x5aa6ff, 0, 0.28, 0.5),
    box(0.5, 0.34, 0.5, BLUE, 0, 0.7, -0.48),
    box(0.3, 0.5, 0.1, 0xffffff, 0, 0.82, -0.12, -0.35),
    part(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10), 0x17305c, 0, 0.88, -0.5),
  ];
  for (let i = 0; i < 3; i++) parts.push(box(0.52, 0.07, 0.08, 0xffffff, 0, 0.64 - i * 0.05, 0.02 + i * 0.17, 0.3));
  return merge(parts);
}

/** Empreinte de semelle, à plat, pointe vers +Z. */
function print(): THREE.BufferGeometry {
  const parts = [];
  for (let i = 0; i < 4; i++) parts.push(part(new THREE.PlaneGeometry(0.62 - (i === 3 ? 0.14 : 0), 0.2), 0xeaf4ff, 0, 0, 0.05 + i * 0.27, -Math.PI / 2));
  parts.push(part(new THREE.CircleGeometry(0.28, 12), 0xeaf4ff, 0, 0, -0.42, -Math.PI / 2));
  return merge(parts);
}

export const sarkozy: PowerDef = {
  id: 'sarkozy',
  fire(h, r) {
    h.spawn(r, 'sarkozy', LIFE);
    return { active: LIFE };
  },
  step(h, e, dt) {
    if (e.part === PRINT) return;
    const me = h.racer(e.ownerId);
    // Une culbute ou une glissade arrête la série.
    if (!me || me.finished || h.ctx.isOut?.(me.id) || me.kart.disabled) {
      e.active = false;
      return;
    }
    // `mask` = foulées déjà faites.
    if (e.mask >= I.SIG_JOGGING_COUNT || e.age < e.mask * STRIDE) return;
    if (me.kart.glideFlight) {
      e.age -= dt; // pas de foulée en l'air
      return;
    }
    const left = e.mask % 2 === 0;
    e.mask++;
    const k = me.kart;
    const f = h.spawn(me, 'sarkozy', I.SIG_JOGGING_PRINT_TIME);
    f.part = PRINT;
    f.remote = e.remote;
    const s = left ? -1.75 : 1.75;
    f.x += -Math.cos(k.yaw) * s;
    f.z += Math.sin(k.yaw) * s;
    if (!e.remote) k.applyBoost(I.SIG_JOGGING_TIME, I.SIG_JOGGING_MULT);
  },
  view(kit) {
    const shoes = kit.batch('joggingShoes', sneaker(), kit.toon, 16);
    const prints = kit.batch('joggingPrints', print(), kit.mark, 32);
    const rings = kit.batch('joggingRings', merge([part(new THREE.RingGeometry(0.72, 1, 24), 0xffffff, 0, 0, 0, -Math.PI / 2)]), kit.glow, 32, true);
    return (e, d) => {
      if (e.part === PRINT) {
        prints.put(e.x, e.y + 0.07, e.z, e.yaw, 1.25 * popScale(d.age, e.life, 0.05, 0.4));
        const u = clamp01(d.age / 0.35);
        if (u < 1) {
          rings.put(e.x, e.y + 0.1, e.z, 0, 0.6 + u * 1.9);
          rings.tint(0x8cc8ff, 1 - u);
        }
        return;
      }
      if (e.part !== RUN) return;
      const p = d.pose(e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const s = popScale(d.age, e.life, 0.08, 0.2) * 1.5;
      // Deux baskets qui courent de part et d'autre : chacune se pose à l'instant de son boost.
      // Pointes ouvertes : de derrière, on voit le profil de la basket.
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1.75 : 1.75;
        const a = (d.age / STRIDE - i) * Math.PI;
        const along = Math.cos(a) * 0.8;
        const lift = Math.max(0, -Math.sin(a)) * 0.95;
        shoes.put(p.x - fz * side + fx * along, p.y + 0.05 + lift, p.z + fx * side + fz * along, p.yaw - side * 0.4, s, s, s, lift * 0.5);
      }
    };
  },
};
