/** Roussel — Plateau de Fromages : trois flaques de fondue derrière lui ; qui roule dedans colle à la piste. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { KART_RADIUS } from '../../physics/tuning';
import { box, clamp01, merge, part } from './geo';
import { TOUCH_APPLIED, TOUCH_BLOCKED, type PowerDef } from './types';

const TOUCH = { label: 'Fondue !', trap: true, effect: { kind: 'slow' as const, duration: I.SIG_FONDUE_STICK, mult: I.SIG_FONDUE_SPEED_MULT } };

/** Flaque de rayon 1 : fondue lobée, bulles, et une part de fromage à trous. */
function puddle(): THREE.BufferGeometry {
  const parts = [part(new THREE.CylinderGeometry(0.86, 0.9, 0.03, 18), 0xffc62e, 0, 0.02, 0)];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i % 2 ? 0.7 : 0.76;
    parts.push(part(new THREE.CylinderGeometry(0.24, 0.27, 0.03, 9), 0xffc62e, Math.sin(a) * r, 0.02, Math.cos(a) * r));
  }
  parts.push(part(new THREE.CylinderGeometry(0.62, 0.62, 0.012, 16), 0xffe07a, 0.03, 0.04, -0.02));
  for (const [x, z, r] of [[0.45, 0.3, 0.09], [-0.5, 0.2, 0.07], [0.1, -0.55, 0.1], [-0.3, -0.45, 0.06], [0.55, -0.25, 0.06]] as const)
    parts.push(part(new THREE.SphereGeometry(r, 7, 5), 0xfff0b0, x, 0.04, z));
  // Part de fromage (prisme) et trous.
  parts.push(part(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 3), 0xf6a81c, -0.05, 0.15, 0.05));
  parts.push(part(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 3), 0xd9771a, -0.05, 0.26, 0.05));
  parts.push(box(0.09, 0.09, 0.02, 0xc97812, -0.05, 0.15, -0.095));
  return merge(parts);
}

export const roussel: PowerDef = {
  id: 'roussel',
  traits: { radius: I.SIG_FONDUE_RADIUS, avoid: true, posed: true },
  fire(h, r) {
    for (const [back, side] of I.SIG_FONDUE_SPOTS) {
      const e = h.spawn(r, 'roussel', I.SIG_FONDUE_LIFE);
      h.anchor(e, r, -back, side);
    }
    return { active: I.SIG_FONDUE_SPREAD };
  },
  step(h, e) {
    if (e.age < I.SIG_FONDUE_SPREAD) return;
    const racers = h.ctx.racers;
    const rr = e.radius + KART_RADIUS * 0.5;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const bit = 1 << i;
      if (e.mask2 & bit || (r.id === e.ownerId && e.age < I.TRAP_OWNER_GRACE)) continue;
      const p = r.kart.position;
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      if (dx * dx + dz * dz > rr * rr || Math.abs(p.y - e.y) > 1.2) continue;
      if (!(e.mask & bit)) {
        const res = h.touch(e, r, TOUCH);
        if (res === TOUCH_BLOCKED) e.mask2 |= bit; // le bouclier vaut pour toute la flaque
        if (res !== TOUCH_APPLIED) continue;
        e.mask |= bit;
      } else if (h.immune(r)) continue;
      r.kart.applySlow(I.SIG_FONDUE_STICK, I.SIG_FONDUE_SPEED_MULT);
    }
  },
  view(kit) {
    const pools = kit.batch('fonduePools', puddle(), kit.toon, 24);
    return (e, d) => {
      const u = clamp01(d.age / I.SIG_FONDUE_SPREAD) * clamp01((e.life - d.age) / 0.6);
      const s = Math.max(0.01, e.radius * u * (1 + Math.sin(d.time * 3 + e.x) * 0.02));
      pools.put(e.x, e.y + 0.02, e.z, e.yaw + e.x, s, Math.max(0.01, u) * (1.7 + Math.sin(d.time * 5 + e.z) * 0.12), s);
    };
  },
};
