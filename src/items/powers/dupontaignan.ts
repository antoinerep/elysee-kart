/** Dupont-Aignan — Sortie de plateau : il file, et un fauteuil pivotant reste derrière lui ; le premier rival glisse dessus. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale, sector } from './geo';
import { TOUCH_IGNORED, TOUCH_APPLIED, type PowerDef } from './types';

const TOUCH = { label: 'Sortie de plateau !', trap: true, effect: { kind: 'slip' as const, duration: I.TRACT_SLIP_TIME, mult: I.TRACT_SPEED_MULT } };
const VIOLET = 0x5a55d6;
const GOLD = 0xf2c14e;

/** Fauteuil pivotant d'invité, assise vers +Z. */
function chair(): THREE.BufferGeometry {
  const parts = [
    part(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 8), 0xb9bec8, 0, 0.35, 0),
    box(1.15, 0.24, 1.05, VIOLET, 0, 0.66, 0),
    box(1.15, 1.15, 0.24, VIOLET, 0, 1.28, -0.5, -0.12),
    box(0.75, 0.75, 0.08, 0x8480f0, 0, 1.3, -0.36, -0.12),
    box(1.21, 0.1, 0.3, GOLD, 0, 1.88, -0.57, -0.12),
  ];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push(box(0.12, 0.1, 0.65, 0xb9bec8, Math.sin(a) * 0.33, 0.14, Math.cos(a) * 0.33, 0, a));
    parts.push(part(new THREE.SphereGeometry(0.09, 6, 5), 0x20223a, Math.sin(a) * 0.65, 0.09, Math.cos(a) * 0.65));
  }
  for (const s of [-1, 1]) parts.push(box(0.2, 0.42, 0.95, 0x3f3ba8, s * 0.62, 0.9, 0), box(0.24, 0.08, 0.98, GOLD, s * 0.62, 1.14, 0));
  return merge(parts);
}

/** Flèche de sortie, à plat, pointe vers +Z. */
function arrow(): THREE.BufferGeometry {
  const parts = [];
  for (const s of [-1, 1]) parts.push(part(new THREE.PlaneGeometry(0.32, 1.15), GOLD, s * 0.38, 0, -0.35, -Math.PI / 2, 0, 0));
  const g = new THREE.CircleGeometry(0.95, 3).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
  parts.push(part(g, 0xffe39a, 0, 0, 0.4));
  return merge(parts);
}

export const dupontaignan: PowerDef = {
  id: 'dupontaignan',
  traits: { radius: I.TRACT_RADIUS, avoid: true, posed: true, single: true },
  fire(h, r) {
    const e = h.spawn(r, 'dupontaignan', I.SIG_PLATEAU_LIFE);
    h.anchor(e, r, -I.SIG_PLATEAU_DROP_BACK, 0);
    r.kart.applyBoost(I.SIG_PLATEAU_BOOST_TIME, I.SIG_PLATEAU_BOOST_MULT);
    return { active: I.SIG_PLATEAU_BOOST_TIME };
  },
  step(h, e) {
    // Chez l'invité, le fauteuil s'en va quand l'hôte annonce le contact (`single`) : jamais de piège invisible.
    if (e.remote || e.age < I.SIG_PLATEAU_ACTIVE_AT) return;
    const racers = h.ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      if (r.id === e.ownerId) continue;
      const p = r.kart.position;
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      if (dx * dx + dz * dz > I.TRACT_RADIUS * I.TRACT_RADIUS || Math.abs(p.y - e.y) > 1.5) continue;
      const res = h.touch(e, r, TOUCH);
      if (res === TOUCH_IGNORED) continue;
      if (res === TOUCH_APPLIED) r.kart.applySlip(I.TRACT_SLIP_TIME, I.TRACT_SPEED_MULT);
      e.active = false;
      return;
    }
  },
  view(kit) {
    const chairs = kit.batch('plateauChairs', chair(), kit.toon, 16);
    const spots = kit.batch('plateauSpots', sector(Math.PI, 0, 0xffe9a0, 0x6a5418, 28), kit.glow, 16, true);
    const arrows = kit.batch('plateauArrows', arrow(), kit.mark, 24);
    return (e, d) => {
      const s = popScale(d.age, e.life, 0.12, 0.35);
      // Il tourne encore de l'élan du départ, puis oscille.
      const spin = 9 * (1 - Math.exp(-d.age * 1.2)) + Math.sin(d.time * 1.6) * 0.35;
      chairs.put(e.x, e.y + 0.02, e.z, e.yaw + Math.PI + spin, s * 1.2);
      // Rond de projecteur : exactement la zone de contact.
      spots.put(e.x, e.y + 0.09, e.z, 0, I.TRACT_RADIUS * s);
      spots.tint(0xffffff, 0.75 + 0.15 * Math.sin(d.time * 5));
      if (d.age >= I.SIG_PLATEAU_BOOST_TIME) return;
      const p = d.pose(e.ownerId);
      if (!p) return;
      // Flèches « sortie » qui défilent devant lui.
      const k = popScale(d.age, I.SIG_PLATEAU_BOOST_TIME, 0.08, 0.2);
      for (let i = 0; i < 3; i++) {
        const u = (d.age * 2 + i / 3) % 1;
        const along = 2.4 + u * 6;
        arrows.put(p.x + Math.sin(p.yaw) * along, p.y + 0.08, p.z + Math.cos(p.yaw) * along, p.yaw, Math.max(0.01, k * clamp01((1 - u) * 3) * clamp01(u * 6)));
      }
    };
  },
};
