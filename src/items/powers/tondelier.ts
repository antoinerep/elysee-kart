/** Tondelier — Sous la pédale : un boost d'autant plus long qu'elle est mal classée au moment où elle appuie. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import type { PowerDef } from './types';

const LIT = 0x7dff3a;
const OFF = 0x26331c;

/** Grosse pédale : plaque verte à nervures, charnière en bas, face vers −Z (la caméra) ; pivot à l'origine. */
function pedal(): THREE.BufferGeometry {
  const parts = [
    box(0.92, 1.2, 0.14, 0x2f7d2b, 0, 0.66, 0),
    box(0.78, 1.04, 0.06, 0x9be02f, 0, 0.67, -0.09),
    part(new THREE.CylinderGeometry(0.11, 0.11, 1.05, 10), 0xc4c9cf, 0, 0.02, 0, 0, 0, Math.PI / 2),
    box(0.16, 0.16, 0.7, 0x8d949c, 0, 0.7, 0.38),
  ];
  for (let i = 0; i < 4; i++) parts.push(box(0.66, 0.09, 0.07, 0x24401c, 0, 0.32 + i * 0.235, -0.14));
  return merge(parts);
}

export const tondelier: PowerDef = {
  id: 'tondelier',
  traits: { boostOnly: true },
  fire(h, r) {
    const n = h.ctx.racers.length;
    const time = I.pedaleTime(r.rank, n);
    const e = h.spawn(r, 'tondelier', time);
    e.a = Math.round(I.rankOutOf8(r.rank, n)); // crans allumés, transmis à l'invité avec la durée
    r.kart.applyBoost(time, I.SIG_PEDALE_MULT);
    return { active: time, label: 'Sous la pédale !' };
  },
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || me.kart.disabled) e.active = false;
  },
  view(kit) {
    const pedals = kit.batch('pedalePedals', pedal(), kit.toon, 8);
    const frames = kit.batch('pedaleGauge', merge([box(0.5, 2.06, 0.08, 0x18240f, 0, 1.03, 0.06), box(0.6, 0.08, 0.14, 0xeaf7dc, 0, 0, 0.04), box(0.6, 0.08, 0.14, 0xeaf7dc, 0, 2.06, 0.04)]), kit.toon, 8);
    const notches = kit.batch('pedaleNotches', merge([box(0.38, 0.19, 0.08, 0xffffff)]), kit.toon, 8 * I.SIG_PEDALE_NOTCHES, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const s = popScale(d.age, e.life, 0.1, 0.15);
      // Enfoncée d'un coup, elle remonte à la fin.
      const down = Math.min(clamp01(d.age / 0.14), clamp01((e.life - d.age) / 0.2));
      pedals.put(p.x - fx * 1.75, p.y + 0.12, p.z - fz * 1.75, p.yaw, s * 0.85, s * 0.85, s * 0.85, 0.15 + down * 0.8);
      // Jauge à droite du kart : autant de crans que la place sur 8, ils s'éteignent de haut en bas.
      const gx = p.x - fz * 1.95;
      const gz = p.z + fx * 1.95;
      const y0 = p.y + 0.15;
      frames.put(gx, y0, gz, p.yaw, s);
      const lit = Math.ceil(e.a * (1 - d.age / e.life));
      for (let i = 0; i < I.SIG_PEDALE_NOTCHES; i++) {
        notches.put(gx - fx * 0.03, y0 + (0.17 + i * 0.246) * s, gz - fz * 0.03, p.yaw, s);
        notches.tint(i < lit ? LIT : OFF);
      }
    };
  },
};
