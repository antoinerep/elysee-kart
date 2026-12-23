/** Arthaud — Grève : un piquet (palettes, pancartes, brasero : des objets, personne) barre la piste comme un mur. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { KART_RADIUS, WALL_HIT_MIN_NORMAL_SPEED, WALL_SPEED_KEEP } from '../../physics/tuning';
import { box, merge, part, popScale } from './geo';
import { TOUCH_APPLIED, TOUCH_BLOCKED, type PowerDef } from './types';

const HALF = I.SIG_PIQUET_WIDTH / 2;
const TOUCH = { label: 'Piquet de grève !', trap: true, effect: { kind: 'push' as const, duration: 0.4 } };

function picket(): THREE.BufferGeometry {
  const W = I.SIG_PIQUET_WIDTH;
  const parts = [];
  // Palettes debout.
  for (let i = 0; i < 3; i++) parts.push(box(W, 0.2, 0.12, i % 2 ? 0xb07a42 : 0x9a6a38, 0, 0.2 + i * 0.32, 0));
  for (const x of [-HALF + 0.1, 0, HALF - 0.1]) parts.push(box(0.14, 1.05, 0.22, 0x7c5228, x, 0.52, 0));
  // Banderole rouge.
  parts.push(box(W * 0.98, 0.34, 0.05, 0xcc1020, 0, 1.22, 0));
  parts.push(box(W * 0.7, 0.07, 0.07, 0xffffff, 0, 1.22, 0));
  // Pancartes.
  for (const [x, a] of [[-1.05, 0.12], [1.05, -0.1]] as const) {
    parts.push(box(0.07, 1.3, 0.07, 0x8b5a2b, x, 1.4, 0.1, 0, 0, a));
    parts.push(box(0.78, 0.55, 0.06, 0xaa0000, x - a * 0.9, 2.1, 0.1, 0, 0, a));
    parts.push(box(0.62, 0.4, 0.08, 0xffffff, x - a * 0.9, 2.1, 0.1, 0, 0, a));
    parts.push(box(0.1, 0.28, 0.1, 0xaa0000, x - a * 0.9, 2.14, 0.1, 0, 0, a));
  }
  // Pneus et brasero.
  parts.push(part(new THREE.TorusGeometry(0.28, 0.13, 6, 10), 0x24262c, -0.75, 0.14, -0.35, Math.PI / 2));
  parts.push(part(new THREE.TorusGeometry(0.28, 0.13, 6, 10), 0x2c2f36, -0.75, 0.38, -0.35, Math.PI / 2));
  parts.push(part(new THREE.CylinderGeometry(0.27, 0.24, 0.65, 8), 0x4a4f5a, 0.7, 0.33, -0.35));
  parts.push(part(new THREE.ConeGeometry(0.22, 0.5, 6), 0xff8a1f, 0.7, 0.88, -0.35));
  parts.push(part(new THREE.ConeGeometry(0.12, 0.35, 5), 0xffdc4a, 0.72, 0.85, -0.35));
  return merge(parts);
}

export const arthaud: PowerDef = {
  id: 'arthaud',
  traits: { radius: HALF, avoid: true, posed: true },
  fire(h, r) {
    const e = h.spawn(r, 'arthaud', I.SIG_PIQUET_LIFE);
    h.anchor(e, r, -I.SIG_PIQUET_BACK, 0);
    return { active: I.SIG_PIQUET_ACTIVE_AT };
  },
  step(h, e, dt) {
    if (e.age < I.SIG_PIQUET_ACTIVE_AT) return;
    // Repère du piquet : axe le long de la barrière (droite) et normale (sens de la piste).
    const nx = Math.sin(e.yaw);
    const nz = Math.cos(e.yaw);
    const rr = I.SIG_PIQUET_THICKNESS + KART_RADIUS;
    const racers = h.ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const bit = 1 << i;
      if (e.mask2 & bit || (r.id === e.ownerId && e.age < I.TRAP_OWNER_GRACE)) continue;
      const k = r.kart;
      const px = k.position.x - e.x;
      const pz = k.position.z - e.z;
      const along = px * -nz + pz * nx;
      const u = Math.max(-HALF, Math.min(HALF, along));
      const cx = px + nz * u;
      const cz = pz - nx * u;
      const d2 = cx * cx + cz * cz;
      if (d2 >= rr * rr || k.position.y - e.y > 1.4 || k.position.y - e.y < -2) continue;
      if (!(e.mask & bit)) {
        const res = h.touch(e, r, TOUCH);
        if (res === TOUCH_BLOCKED) e.mask2 |= bit; // bouclier : il passe au travers, une fois
        if (res !== TOUCH_APPLIED) continue;
        e.mask |= bit;
      } else if (h.immune(r)) continue;
      const d = Math.sqrt(d2);
      const ux = d < 1e-4 ? -nx : cx / d;
      const uz = d < 1e-4 ? -nz : cz / d;
      const push = rr - d;
      const slide = (along >= 0 ? 1 : -1) * I.SIG_PIQUET_SLIDE * dt;
      k.position.x += ux * push - nz * slide;
      k.position.z += uz * push + nx * slide;
      const vn = k.velocity.x * ux + k.velocity.z * uz;
      if (vn < 0) {
        k.velocity.x -= ux * vn * (1 + I.SIG_PIQUET_BOUNCE);
        k.velocity.z -= uz * vn * (1 + I.SIG_PIQUET_BOUNCE);
        if (-vn > WALL_HIT_MIN_NORMAL_SPEED) k.velocity.multiplyScalar(WALL_SPEED_KEEP);
      }
    }
  },
  view(kit) {
    const walls = kit.batch('grevePickets', picket(), kit.toon, 8);
    return (e, d) => {
      const s = popScale(d.age, e.life, 0.2, 0.3);
      walls.put(e.x, e.y, e.z, e.yaw, 1, s, 1);
    };
  },
};
