/** Zemmour — Pavé : un livre géant part en cloche et retombe 35 m devant ; la cible est marquée au sol dès le lancer. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { KART_RADIUS } from '../../physics/tuning';
import { box, clamp01, merge, target } from './geo';
import { TOUCH_APPLIED, type PowerDef } from './types';

const TOUCH = { label: 'Pavé !', effect: { kind: 'spinout' as const, duration: I.SIG_PAVE_TUMBLE, mult: I.SIG_PAVE_SPEED_MULT } };

/** Livre fermé, posé à plat (couverture bleu nuit, coins dorés, tranche blanche). Aucun titre réel. */
function closed(): THREE.BufferGeometry {
  return merge([
    box(2.1, 0.1, 2.8, 0x1c1466, 0, 0.35, 0),
    box(2.1, 0.1, 2.8, 0x1c1466, 0, -0.35, 0),
    box(0.12, 0.8, 2.8, 0x120c48, -1.05, 0, 0),
    box(1.95, 0.6, 2.65, 0xf7f0dc, 0, 0, 0),
    box(1.3, 0.03, 0.14, 0xe9c14a, 0.05, 0.41, 0.6),
    box(0.9, 0.03, 0.14, 0xe9c14a, 0.05, 0.41, 0.3),
    box(0.3, 0.04, 0.3, 0xe9c14a, 0.9, 0.41, 1.25),
    box(0.3, 0.04, 0.3, 0xe9c14a, 0.9, 0.41, -1.25),
    box(0.35, 0.05, 0.5, 0xe4002b, 0.3, 0, 1.45),
  ]);
}

/** Livre ouvert après l'impact. */
function opened(): THREE.BufferGeometry {
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push(box(2.1, 0.08, 2.8, 0x1c1466, s * 1.03, 0.12, 0, 0, 0, s * 0.1));
    parts.push(box(1.95, 0.16, 2.6, 0xf7f0dc, s * 0.98, 0.24, 0, 0, 0, s * 0.12));
    for (let i = 0; i < 4; i++) parts.push(box(1.3, 0.02, 0.1, 0x8f8878, s * 1, 0.36, -0.85 + i * 0.5, 0, 0, s * 0.12));
  }
  return merge(parts);
}

export const zemmour: PowerDef = {
  id: 'zemmour',
  traits: { radius: I.SIG_PAVE_RADIUS, avoid: true },
  fire(h, r) {
    const e = h.spawn(r, 'zemmour', I.SIG_PAVE_FLIGHT + I.SIG_PAVE_REST);
    h.anchor(e, r, I.SIG_PAVE_RANGE, 0);
    // Départ de la cloche (le dessin interpole vers e.x, e.z).
    e.a = r.kart.position.x;
    e.b = r.kart.position.y + 1.2;
    e.c = r.kart.position.z;
    return { active: I.SIG_PAVE_FLIGHT };
  },
  step(h, e) {
    if (e.age < I.SIG_PAVE_FLIGHT || !e.avoid) return;
    e.avoid = false; // un seul impact
    const rr = e.radius + KART_RADIUS * 0.5;
    for (const r of h.ctx.racers) {
      if (r.id === e.ownerId) continue;
      const p = r.kart.position;
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      if (dx * dx + dz * dz > rr * rr || Math.abs(p.y - e.y) > 2.5) continue;
      if (h.touch(e, r, TOUCH) === TOUCH_APPLIED && !e.remote) r.kart.applySpinout(I.SIG_PAVE_TUMBLE, I.SIG_PAVE_SPEED_MULT);
    }
  },
  view(kit) {
    const books = kit.batch('paveBooks', closed(), kit.toon, 8);
    const open = kit.batch('paveOpen', opened(), kit.toon, 8);
    const marks = kit.batch('paveMarks', target(), kit.mark, 16, true);
    return (e, d) => {
      const u = d.age / I.SIG_PAVE_FLIGHT;
      if (u < 1) {
        const y = e.b + (e.y + 0.4 - e.b) * u + 4 * I.SIG_PAVE_HEIGHT * u * (1 - u);
        books.put(e.a + (e.x - e.a) * u, y, e.c + (e.z - e.c) * u, e.yaw, 0.6 + 0.6 * u, undefined, undefined, u * Math.PI * 4, 0);
        // La cible se resserre jusqu'à la vraie zone d'impact.
        marks.put(e.x, e.y + 0.1, e.z, e.yaw, e.radius * (1.5 - 0.5 * clamp01(u * 1.4)));
        marks.tint(0xff3b4e, 1);
        return;
      }
      const v = (d.age - I.SIG_PAVE_FLIGHT) / I.SIG_PAVE_REST;
      const bump = Math.sin(Math.min(1, v * 4) * Math.PI) * 0.25;
      open.put(e.x, e.y + bump, e.z, e.yaw + Math.PI, 1.2 * clamp01((1 - v) * 4));
      marks.put(e.x, e.y + 0.1, e.z, e.yaw, e.radius * (1 + v * 0.6));
      marks.tint(0xfff0d0, 1 - v);
    };
  },
};
