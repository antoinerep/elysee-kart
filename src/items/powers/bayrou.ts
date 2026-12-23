/** Bayrou — Tracteur : boost de labour ; les karts frôlés sont écartés et ralentis. Aucune protection. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import { TOUCH_APPLIED, TOUCH_IGNORED, type PowerDef } from './types';

const PLOUGH = 0;
const BUMP = 1;
const CLODS = 12;
const FURROWS = 7;
const TOUCH = { label: 'Tracteur !', effect: { kind: 'slow' as const, duration: I.SIG_TRACTEUR_BUMP_TIME, mult: I.SIG_TRACTEUR_BUMP_MULT } };
const _push = new THREE.Vector3();

/** Soc en V porté à l'avant, dents et montants. */
function plough(): THREE.BufferGeometry {
  const parts = [box(0.2, 0.75, 0.3, 0x3c3f46, 0, 0.45, 0.3)];
  for (const s of [-1, 1]) {
    parts.push(box(1.75, 0.6, 0.14, 0xe0601a, s * 0.72, 0.4, -0.1, -0.25, s * 0.65));
    parts.push(box(1.75, 0.1, 0.18, 0xfff3c4, s * 0.72, 0.72, -0.18, -0.25, s * 0.65));
    parts.push(box(1.7, 0.1, 0.2, 0xb9bec8, s * 0.74, 0.08, 0, 0, s * 0.65));
    parts.push(box(0.1, 0.1, 0.9, 0x3c3f46, s * 0.45, 0.35, -0.65));
  }
  return merge(parts);
}

export const bayrou: PowerDef = {
  id: 'bayrou',
  fire(h, r) {
    h.spawn(r, 'bayrou', I.SIG_TRACTEUR_TIME);
    r.kart.applyBoost(I.SIG_TRACTEUR_TIME, I.SIG_TRACTEUR_MULT);
    return { active: I.SIG_TRACTEUR_TIME };
  },
  step(h, e) {
    if (e.part === BUMP) return;
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id) || me.kart.disabled) {
      e.active = false; // sans protection : un coup reçu arrête le labour
      return;
    }
    if (me.kart.glideFlight) return;
    const p = me.kart.position;
    const racers = h.ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const o = racers[i];
      if (o === me || e.mask & (1 << i)) continue;
      const q = o.kart.position;
      const dx = q.x - p.x;
      const dz = q.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > I.SIG_TRACTEUR_BUMP_RADIUS || Math.abs(q.y - p.y) > 2) continue;
      const res = h.touch(e, o, TOUCH);
      if (res === TOUCH_IGNORED) continue;
      e.mask |= 1 << i; // une fois par kart
      if (res !== TOUCH_APPLIED) continue;
      const b = h.spawn(me, 'bayrou', I.SIG_TRACTEUR_BUMP_TIME);
      b.part = BUMP;
      b.targetId = o.id;
      b.remote = e.remote;
      if (e.remote) continue;
      o.kart.applySlow(I.SIG_TRACTEUR_BUMP_TIME, I.SIG_TRACTEUR_BUMP_MULT);
      const n = d > 1e-3 ? I.SIG_TRACTEUR_BUMP_PUSH / d : 0;
      o.kart.push(_push.set(dx * n, 0, dz * n));
    }
  },
  view(kit) {
    const ploughs = kit.batch('tracteurPloughs', plough(), kit.toon, 8);
    const clods = kit.batch('tracteurClods', merge([part(new THREE.DodecahedronGeometry(1, 0), 0xffffff)]), kit.toon, 8 * CLODS + 24 * 8, true);
    const furrows = kit.batch('tracteurFurrows', merge([
      part(new THREE.PlaneGeometry(0.42, 1.15), 0x5b3a1e, -0.62, 0, 0, -Math.PI / 2),
      part(new THREE.PlaneGeometry(0.42, 1.15), 0x5b3a1e, 0.62, 0, 0, -Math.PI / 2),
      part(new THREE.PlaneGeometry(0.5, 1.15), 0x8a5a2f, 0, 0, 0, -Math.PI / 2),
    ]), kit.mark, 8 * FURROWS);
    return (e, d) => {
      const p = d.pose(e.part === PLOUGH ? e.ownerId : e.targetId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      if (e.part === BUMP) {
        const u = clamp01(d.age / e.life);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const R = 0.8 + u * 1.5;
          clods.put(p.x + Math.cos(a) * R, p.y + 0.2 + Math.sin(u * Math.PI) * 1.1, p.z + Math.sin(a) * R, a + u * 5, 0.24 * (1 - u) + 0.01);
          clods.tint(i % 2 ? 0x7a4c26 : 0xe8c25a);
        }
        return;
      }
      const s = popScale(d.age, e.life, 0.12, 0.2);
      ploughs.put(p.x + fx * 1.75, p.y + 0.02 + Math.sin(d.time * 30) * 0.03, p.z + fz * 1.75, p.yaw, s * 1.45, s * 1.25, s);
      for (let i = 0; i < CLODS; i++) {
        // Gerbes de terre et brins de paille, des deux côtés, jusqu'à la distance où un kart est écarté.
        const u = (d.age * 2.4 + i / CLODS) % 1;
        const side = i % 2 ? 1 : -1;
        const lat = side * (0.8 + u * (I.SIG_TRACTEUR_BUMP_RADIUS - 0.8));
        const along = 1.4 - u * 2.6;
        clods.put(p.x + fx * along - fz * lat, p.y + 0.15 + Math.sin(u * Math.PI) * 0.85, p.z + fz * along + fx * lat, i + u * 6, s * (0.18 + 0.1 * (i % 3)) * (1 - u * 0.6));
        clods.tint(i % 3 === 0 ? 0xe8c25a : 0x7a4c26);
      }
      for (let i = 0; i < FURROWS; i++) {
        const back = 1.6 + i;
        const k = s * (1 - i / (FURROWS + 1));
        furrows.put(p.x - fx * back, p.y + 0.05, p.z - fz * back, p.yaw, Math.max(0.01, k), 1, 1);
      }
    };
  },
};
