/** Cheminade — Gravité lunaire : autour de lui, les karts au sol perdent de l'adhérence ; leur vitesse ne change pas. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { FIXED_DT } from '../../physics/tuning';
import { clamp01, merge, part, popScale, sector } from './geo';
import { TOUCH_APPLIED, type PowerDef } from './types';

const WAVE = 0;
const FLOAT = 1;
const DUST = 7;
const TOUCH = { label: 'Gravité lunaire !', effect: { kind: 'grip' as const, duration: I.SIG_LUNE_GRIP_TIME, mult: I.SIG_LUNE_GRIP_MULT } };

/** Lune grise à cratères, rayon 1. */
function moon(): THREE.BufferGeometry {
  const parts = [part(new THREE.SphereGeometry(1, 14, 10), 0xd9dde6)];
  for (const [x, y, r] of [[0.3, 0.35, 0.26], [-0.4, 0.1, 0.2], [0.1, -0.45, 0.22], [-0.2, 0.62, 0.13], [0.6, -0.15, 0.14]] as const) {
    const z = Math.sqrt(1 - x * x - y * y);
    const g = new THREE.SphereGeometry(r, 8, 6).scale(1, 1, 0.3).lookAt(new THREE.Vector3(x, y, z));
    parts.push(part(g, 0x9aa1b0, x * 0.97, y * 0.97, z * 0.97));
  }
  return merge(parts);
}

export const cheminade: PowerDef = {
  id: 'cheminade',
  fire(h, r) {
    const wave = h.spawn(r, 'cheminade', I.SIG_ZONE_FX_TIME);
    const p = r.kart.position;
    for (const o of h.ctx.racers) {
      if (o === r || o.kart.airborne) continue;
      const q = o.kart.position;
      if (Math.hypot(q.x - p.x, q.z - p.z) > I.SIG_LUNE_RADIUS || Math.abs(q.y - p.y) > 6) continue;
      if (h.touch(wave, o, TOUCH) !== TOUCH_APPLIED) continue;
      const e = h.spawn(r, 'cheminade', I.SIG_LUNE_GRIP_TIME);
      e.part = FLOAT;
      e.targetId = o.id;
    }
    return { active: I.SIG_ZONE_FX_TIME };
  },
  // L'adhérence n'est pas dans l'instantané réseau : l'invité l'applique à partir de la même entité que l'hôte.
  step(h, e) {
    if (e.part !== FLOAT) return;
    const t = h.racer(e.targetId);
    if (!t || h.immune(t)) return;
    t.kart.applyGripMult(Math.min(e.life - e.age, FIXED_DT * 1.5), I.SIG_LUNE_GRIP_MULT);
    h.lift(t, I.SIG_LUNE_LIFT * popScale(e.age, e.life, 0.2, 0.35));
  },
  view(kit) {
    const moons = kit.batch('luneMoons', moon(), kit.toon, 8);
    const dust = kit.batch('luneDust', merge([part(new THREE.DodecahedronGeometry(1, 0), 0xc3c8d2)]), kit.toon, 8 * DUST + 24 * 4);
    const waves = kit.batch('luneWaves', sector(Math.PI, 0.78, 0x10131a, 0x8f9bb5, 40), kit.glow, 8, true);
    return (e, d) => {
      const p = d.pose(e.part === WAVE ? e.ownerId : e.targetId);
      if (!p) return;
      if (e.part === FLOAT) {
        // Poussière qui monte et retombe lentement.
        for (let i = 0; i < DUST; i++) {
          const u = (d.age * 0.9 + i / DUST) % 1;
          const a = i * 2.4;
          const R = 0.8 + u * 0.9;
          const s = 0.17 * Math.sin(u * Math.PI) * popScale(d.age, e.life, 0.1, 0.25);
          dust.put(p.x + Math.cos(a) * R, p.y + 0.15 + Math.sin(u * Math.PI) * 0.8, p.z + Math.sin(a) * R, a + u, Math.max(0.01, s));
        }
        return;
      }
      const u = clamp01(d.age / (e.life * 0.75));
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      // La Lune se lève à droite du kart, hors de la vue du pilote.
      moons.put(p.x - fz * 2, p.y + 1.6 + u * 1.1, p.z + fx * 2, p.yaw + Math.PI, 0.7 * popScale(d.age, e.life, 0.15, 0.2));
      const R = 1 + (I.SIG_LUNE_RADIUS - 1) * (1 - (1 - u) * (1 - u));
      waves.put(p.x, p.y + 0.14, p.z, 0, R);
      waves.tint(0xcfd8ee, 0.6 * clamp01((e.life - d.age) / (e.life * 0.6)));
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        dust.put(p.x + Math.cos(a) * R, p.y + 0.2 + Math.sin(u * Math.PI) * (0.5 + (i % 3) * 0.3), p.z + Math.sin(a) * R, a, Math.max(0.01, 0.24 * (1 - u * 0.7) * popScale(d.age, e.life, 0.05, 0.3)));
      }
    };
  },
};
