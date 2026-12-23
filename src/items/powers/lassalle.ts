/** Lassalle — Se canto : son chant ralentit tous les karts proches, devant, derrière et sur les côtés. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import { TOUCH_APPLIED, type PowerDef } from './types';

const SONG = 0;
const LISTENER = 1;
const RINGS = 3;
const NOTES = 12;
const GOLD = 0xffc93c;
const TOUCH = { label: 'Se canto !', effect: { kind: 'slow' as const, duration: I.SIG_CANTO_SLOW_TIME, mult: I.SIG_CANTO_VMAX_MULT } };

/** Croche dorée, debout. */
function note(): THREE.BufferGeometry {
  return merge([
    part(new THREE.SphereGeometry(0.26, 8, 6).scale(1.25, 0.85, 0.7), GOLD, 0, 0.22, 0, 0, 0, 0.35),
    box(0.09, 1.05, 0.09, GOLD, 0.27, 0.75, 0),
    box(0.42, 0.12, 0.09, 0xffe08a, 0.44, 1.18, 0, 0, 0, -0.55),
    box(0.1, 0.32, 0.09, 0xffe08a, 0.6, 0.96, 0, 0, 0, 0.2),
  ]);
}

export const lassalle: PowerDef = {
  id: 'lassalle',
  fire(h, r) {
    const song = h.spawn(r, 'lassalle', I.SIG_ZONE_FX_TIME);
    const p = r.kart.position;
    for (const o of h.ctx.racers) {
      if (o === r) continue;
      const q = o.kart.position;
      if (Math.hypot(q.x - p.x, q.z - p.z) > I.SIG_CANTO_RADIUS || Math.abs(q.y - p.y) > 6) continue;
      if (h.touch(song, o, TOUCH) !== TOUCH_APPLIED) continue;
      o.kart.applySlow(I.SIG_CANTO_SLOW_TIME, I.SIG_CANTO_VMAX_MULT);
      const e = h.spawn(r, 'lassalle', I.SIG_CANTO_SLOW_TIME);
      e.part = LISTENER;
      e.targetId = o.id;
    }
    return { active: I.SIG_ZONE_FX_TIME };
  },
  view(kit) {
    const notes = kit.batch('cantoNotes', note(), kit.toon, 2 * RINGS * NOTES + 24);
    const rings = kit.batch('cantoRings', merge([part(new THREE.RingGeometry(0.93, 1, 40), 0xffffff, 0, 0, 0, -Math.PI / 2)]), kit.mark, 8 * RINGS, true);
    return (e, d) => {
      const p = d.pose(e.part === SONG ? e.ownerId : e.targetId);
      if (!p) return;
      if (e.part === LISTENER) {
        const s = 0.55 * popScale(d.age, e.life, 0.1, 0.25);
        for (let i = 0; i < 3; i++) {
          const a = d.time * 2.4 + (i / 3) * Math.PI * 2;
          notes.put(p.x + Math.cos(a) * 1.15, p.y + 1.5 + Math.sin(a * 2) * 0.15, p.z + Math.sin(a) * 1.15, p.yaw + Math.PI, s);
        }
        return;
      }
      for (let k = 0; k < RINGS; k++) {
        const u = clamp01((d.age - k * 0.13) / (e.life - RINGS * 0.13));
        if (u <= 0 || u >= 1) continue;
        const R = 1.5 + (I.SIG_CANTO_RADIUS - 1.5) * u;
        const s = Math.max(0.01, Math.min(1, u * 6, (1 - u) * 5));
        rings.put(p.x, p.y + 0.1, p.z, 0, R);
        rings.tint(GOLD);
        for (let i = 0; i < NOTES; i++) {
          const a = ((i + k * 0.5) / NOTES) * Math.PI * 2;
          notes.put(p.x + Math.cos(a) * R, p.y + 0.15 + Math.abs(Math.sin(d.age * 9 + i)) * 0.35, p.z + Math.sin(a) * R, p.yaw + Math.PI, s);
        }
      }
    };
  },
};
