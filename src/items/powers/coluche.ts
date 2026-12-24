/** Coluche — Fou rire : les karts proches rient trop pour déraper pendant 3 s. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, merge, part, popScale } from './geo';
import { TOUCH_APPLIED, type PowerDef } from './types';

const LAUGH = 0;
const VICTIM = 1;
const RINGS = 3;
const TOUCH = { label: 'Fou rire !', effect: { kind: 'noDrift' as const, duration: I.SIG_RIRE_TIME } };

/** « HA » en relief, centré, face à +Z ; cerné de brun pour se lire sur le ciel et sur les étiquettes. */
function ha(): THREE.BufferGeometry {
  const Y = 0xffd23f;
  const O = 0xff8a3d;
  const K = 0x4a1f10;
  return merge([
    box(0.23, 0.72, 0.08, K, -0.55, 0, 0),
    box(0.23, 0.72, 0.08, K, -0.17, 0, 0),
    box(0.3, 0.22, 0.08, K, -0.36, 0, 0),
    box(0.23, 0.76, 0.08, K, 0.22, 0, 0, 0, 0, -0.3),
    box(0.23, 0.76, 0.08, K, 0.44, 0, 0, 0, 0, 0.3),
    box(0.13, 0.62, 0.12, Y, -0.55, 0, 0),
    box(0.13, 0.62, 0.12, Y, -0.17, 0, 0),
    box(0.3, 0.12, 0.12, Y, -0.36, 0, 0),
    box(0.13, 0.66, 0.12, O, 0.22, 0, 0, 0, 0, -0.3),
    box(0.13, 0.66, 0.12, O, 0.44, 0, 0, 0, 0, 0.3),
    box(0.26, 0.1, 0.12, O, 0.33, -0.1, 0),
  ]);
}

export const coluche: PowerDef = {
  id: 'coluche',
  fire(h, r) {
    const laugh = h.spawn(r, 'coluche', I.SIG_ZONE_FX_TIME);
    const p = r.kart.position;
    let near = false;
    for (const o of h.ctx.racers) {
      if (o === r) continue;
      const q = o.kart.position;
      if (Math.hypot(q.x - p.x, q.z - p.z) > I.SIG_RIRE_RADIUS || Math.abs(q.y - p.y) > 6) continue;
      const res = h.touch(laugh, o, TOUCH);
      if (res > 0) near = true;
      if (res !== TOUCH_APPLIED) continue;
      const e = h.spawn(r, 'coluche', I.SIG_RIRE_TIME * (o.kart.resistMult ?? 1));
      e.part = VICTIM;
      e.targetId = o.id;
    }
    r.kart.applyBoost(near ? I.SIG_RIRE_START_TIME : I.SIG_RIRE_FALLBACK_TIME, I.SIG_RIRE_FALLBACK_MULT);
    return { active: near ? I.SIG_RIRE_TIME : I.SIG_RIRE_FALLBACK_TIME };
  },
  // Chaque pas, chez l'hôte comme chez l'invité : le drift se prédit des deux côtés.
  step(h, e) {
    if (e.part === VICTIM) h.racer(e.targetId)?.kart.forbidDrift?.(e.life - e.age);
  },
  view(kit) {
    const has = kit.batch('rireHas', ha(), kit.toon, 24);
    const rings = kit.batch('rireRings', merge([part(new THREE.RingGeometry(0.93, 1, 40), 0xffffff, 0, 0, 0, -Math.PI / 2)]), kit.mark, 8 * RINGS, true);
    return (e, d) => {
      const p = d.pose(e.part === VICTIM ? e.targetId : e.ownerId);
      if (!p) return;
      const s = popScale(d.age, e.life, 0.15, 0.3);
      if (e.part === LAUGH) {
        for (let i = 0; i < RINGS; i++) {
          const k = d.age / e.life - i * 0.16;
          if (k <= 0) continue;
          rings.put(p.x, p.y + 0.12, p.z, 0, I.SIG_RIRE_RADIUS * Math.min(1, k * 1.5));
          rings.tint(i % 2 ? 0xff8a3d : 0xffd23f);
        }
        return;
      }
      // Un « HA » de chaque côté du pilote, qui sautent à tour de rôle : sous l'étiquette et la bulle, qui les cacheraient.
      const rx = -Math.cos(p.yaw);
      const rz = Math.sin(p.yaw);
      for (let i = 0; i < 2; i++) {
        const side = i ? 1.55 : -1.55;
        const hop = Math.abs(Math.sin(d.time * 9 + i * 1.6)) * 0.35;
        has.put(p.x + rx * side, p.y + 1.45 + hop, p.z + rz * side, p.yaw + Math.PI, s, s, s, 0, Math.sin(d.time * 9 + i) * 0.15);
      }
    };
  },
};
