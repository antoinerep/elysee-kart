/** Royal — Bravitude : 5 s de bouclier ; le coup encaissé la propulse. Rien si personne ne la touche. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale, type Part } from './geo';
import type { PowerDef } from './types';

const LABEL = 'Bravitude !';
/** Bits de `mask` : coup encaissé, boost donné, bouclier vu (invité). */
const HIT = 1;
const PAID = 2;
const SEEN = 4;
const PINK = 0xf7b6cf;
const PLUM = 0x7a1f4b;

/** Couronne de créneaux, ouverte entre deux merlons : le kart reste visible. */
function rampart(): THREE.BufferGeometry {
  const parts: Part[] = [];
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.sin(a) * 1.95;
    const z = Math.cos(a) * 1.95;
    parts.push(box(0.62, 0.42, 0.22, PINK, x, 0.27, z, 0, a), box(0.7, 0.1, 0.3, PLUM, x, 0.5, z, 0, a), box(1.24, 0.12, 0.2, PLUM, x, 0.06, z, 0, a));
  }
  return merge(parts);
}

/** Cœur-bouclier (blanc, à teinter), face vers +Z. */
function heart(): THREE.BufferGeometry {
  return merge([
    part(new THREE.SphereGeometry(0.36, 10, 8).scale(1, 1, 0.55), 0xffffff, -0.27, 0.22, 0),
    part(new THREE.SphereGeometry(0.36, 10, 8).scale(1, 1, 0.55), 0xffffff, 0.27, 0.22, 0),
    part(new THREE.ConeGeometry(0.62, 0.85, 12).rotateX(Math.PI).scale(1, 1, 0.34), 0xffffff, 0, -0.3, 0),
  ]);
}

export const royal: PowerDef = {
  id: 'royal',
  fire(h, r) {
    h.spawn(r, 'royal', I.SIG_BRAVITUDE_TIME);
    r.shieldTime = Math.max(r.shieldTime, I.SIG_BRAVITUDE_TIME);
    return { active: I.SIG_BRAVITUDE_TIME };
  },
  absorbed(e) {
    if (e.mask & HIT) return null;
    e.mask |= HIT;
    e.a = e.age;
    e.life = e.age + I.SIG_BRAVITUDE_BOOST_TIME;
    return LABEL;
  },
  step(h, e, dt) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id)) {
      e.active = false;
      return;
    }
    if (e.remote && !(e.mask & HIT)) {
      // L'invité ne juge pas les coups : le bouclier disparu avant l'heure a servi.
      if (me.shieldTime > 0) e.mask |= SEEN;
      else if (e.mask & SEEN && e.age < e.life - 0.3) royal.absorbed!(e);
    }
    if (!(e.mask & HIT) || e.mask & PAID) return;
    if (me.kart.glideFlight) {
      e.age -= dt; // en l'air, l'élan attend le poser
      return;
    }
    e.mask |= PAID;
    if (e.remote) return;
    me.kart.applyBoost(I.SIG_BRAVITUDE_BOOST_TIME, I.SIG_BRAVITUDE_BOOST_MULT);
    h.ctx.emit({ type: 'boost', racerId: me.id, label: 'Bravitude : propulsion !' });
  },
  view(kit) {
    const walls = kit.batch('bravitudeWalls', rampart(), kit.toon, 8);
    const hearts = kit.batch('bravitudeHearts', heart(), kit.toon, 8 * 5, true);
    const rings = kit.batch('bravitudeRings', merge([part(new THREE.RingGeometry(0.8, 1, 32), 0xffffff, 0, 0, 0, -Math.PI / 2)]), kit.glow, 8, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      if (!(e.mask & HIT)) {
        const s = popScale(d.age, e.life, 0.2, 0.3);
        walls.put(p.x, p.y + 0.02, p.z, d.time * 0.9, s, s, s);
        // À côté du kart : au-dessus, l'étiquette et la bulle du pilote le cacheraient.
        const beat = 1 + 0.12 * Math.max(0, Math.sin(d.time * 9));
        hearts.put(p.x - fz * -2.3, p.y + 1.1, p.z + fx * -2.3, p.yaw + Math.PI, s * beat);
        hearts.tint(0xc22d6e);
        return;
      }
      // Coup encaissé : les créneaux volent vers l'extérieur, les cœurs poussent derrière.
      const t = d.age - e.a;
      const u = clamp01(t / 0.4);
      if (u < 1) {
        walls.put(p.x, p.y + 0.02 + u * 0.8, p.z, d.time * 0.9 + u * 2, 1 + u * 0.9, Math.max(0.01, 1 - u), 1 + u * 0.9);
        rings.put(p.x, p.y + 0.12, p.z, 0, 1.5 + u * 3.5);
        rings.tint(0xff8ab8, 1 - u);
      }
      for (let i = 0; i < 5; i++) {
        const v = (t * 1.8 + i / 5) % 1;
        const side = (i % 2 ? 1 : -1) * (0.35 + v * 0.8);
        const back = 1.6 + v * 3;
        hearts.put(p.x - fx * back - fz * side, p.y + 0.5 + v * 0.5, p.z - fz * back + fx * side, p.yaw + Math.PI, 0.7 * Math.max(0.01, 1 - v) * popScale(t, I.SIG_BRAVITUDE_BOOST_TIME, 0.08, 0.2));
        hearts.tint(i % 2 ? 0xff7fb0 : 0xffd23f);
      }
    };
  },
};
