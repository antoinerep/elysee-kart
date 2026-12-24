/** Giscard — L'Accordéon : pendant 8 s, son aspiration porte bien plus loin et se remplit bien plus vite. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, merge, part, popScale, type Part } from './geo';
import type { PowerDef } from './types';

const PLEATS = 7;
const AIR = 5;

/** Chevron à plat, pointe vers +Z. */
function chevron(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (const s of [-1, 1]) parts.push(box(1.5, 0.03, 0.24, 0xffffff, s * 0.62, 0, -0.36, 0, s * 0.52));
  return merge(parts);
}

export const giscard: PowerDef = {
  id: 'giscard',
  fire(h, r) {
    h.spawn(r, 'giscard', I.SIG_ACCORDEON_TIME);
    r.kart.applyBoost(I.SIG_ACCORDEON_BOOST_TIME, I.SIG_ACCORDEON_BOOST_MULT);
    return { active: I.SIG_ACCORDEON_TIME };
  },
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id)) {
      e.active = false;
      return;
    }
    // Chaque pas, chez l'hôte comme chez l'invité ; la jauge elle-même est tenue par physics/slipstream.
    me.kart.widenDraft?.(e.life - e.age);
  },
  view(kit) {
    const pleats = kit.batch('accordeonPleats', merge([box(1.5, 0.95, 0.09, 0x4fb3e8), box(1.3, 0.75, 0.13, 0xffffff)]), kit.toon, 8 * PLEATS);
    const ends = kit.batch('accordeonEnds', merge([box(1.6, 1.05, 0.2, 0x1f3a5f), ...[-0.45, -0.15, 0.15, 0.45].map((x) => part(new THREE.SphereGeometry(0.08, 6, 5), 0xf7f2e4, x, 0.12, -0.12))]), kit.toon, 16);
    const air = kit.batch('accordeonAir', chevron(), kit.glow, 8 * AIR, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const s = popScale(d.age, e.life, 0.2, 0.35);
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      // Soufflet derrière le kart : il s'étire et se referme, en musique.
      const len = 1.1 + Math.sin(d.time * 5) * 0.55;
      const at = (back: number, yaw: number, batch: typeof pleats): void => batch.put(p.x - fx * back, p.y + 1.15, p.z - fz * back, yaw, s * 0.85);
      at(1.5, p.yaw + Math.PI, ends);
      for (let i = 0; i < PLEATS; i++) at(1.65 + ((i + 0.5) / PLEATS) * len, p.yaw, pleats);
      at(1.8 + len, p.yaw, ends);
      // L'air de la route vient à lui, de loin.
      for (let i = 0; i < AIR; i++) {
        const u = (d.time * 0.9 + i / AIR) % 1;
        const ahead = 3 + (1 - u) * 15;
        air.put(p.x + fx * ahead, p.y + 0.12, p.z + fz * ahead, p.yaw + Math.PI, s * (0.6 + (1 - u) * 0.9));
        air.tint(i % 2 ? 0xffffff : 0x4fb3e8, 0.55 * Math.sin(u * Math.PI));
      }
    };
  },
};
