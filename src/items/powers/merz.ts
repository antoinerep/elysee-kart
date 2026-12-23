/** Merz — Coucou du Sauerland : un petit avion rattrape le kart le plus proche devant et lui largue une caisse. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale, target } from './geo';
import { TOUCH_APPLIED, type PowerDef } from './types';
import type { RaceContext, RacerState } from '../../core/types';
import { allied } from '../../core/teams';

const STRIKE = 0;
const TOW = 1;
const TOUCH = { label: 'Livraison du Coucou !', effect: { kind: 'spinout' as const, duration: I.SIG_COUCOU_TUMBLE, mult: I.SIG_COUCOU_SPEED_MULT } };

/** Kart le plus proche devant, à SIG_COUCOU_RANGE m au plus (le long de la piste ; en arène : dans la moitié avant). */
export function coucouTarget(ctx: RaceContext, r: RacerState): RacerState | null {
  let best: RacerState | null = null;
  let bestD = I.SIG_COUCOU_RANGE;
  const k = r.kart;
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  for (const o of ctx.racers) {
    if (o === r || o.finished || allied(o, r) || ctx.isOut?.(o.id)) continue;
    let d = o.progress - r.progress;
    if (ctx.arena) {
      const dx = o.kart.position.x - k.position.x;
      const dz = o.kart.position.z - k.position.z;
      d = dx * fx + dz * fz > 0 ? Math.hypot(dx, dz) : -1;
    }
    if (d <= 0 || d > bestD) continue;
    best = o;
    bestD = d;
  }
  return best;
}

/** Petit avion orange à hélice, nez vers +Z. */
function plane(): THREE.BufferGeometry {
  const X = Math.PI / 2;
  return merge([
    part(new THREE.CylinderGeometry(0.36, 0.2, 2.5, 8), 0xff8c00, 0, 0, -0.1, X),
    part(new THREE.CylinderGeometry(0.37, 0.37, 0.3, 8), 0x151518, 0, 0, 1.2, X),
    part(new THREE.SphereGeometry(0.16, 6, 5), 0xffffff, 0, 0, 1.42),
    box(3.7, 0.09, 0.75, 0xff8c00, 0, 0.32, 0.35),
    box(0.5, 0.1, 0.77, 0x151518, -1.5, 0.32, 0.35),
    box(0.5, 0.1, 0.77, 0x151518, 1.5, 0.32, 0.35),
    box(1.35, 0.07, 0.4, 0xff8c00, 0, 0.1, -1.2),
    box(0.08, 0.6, 0.45, 0x151518, 0, 0.36, -1.2),
    part(new THREE.SphereGeometry(0.26, 7, 5), 0x9fd3e6, 0, 0.32, -0.15),
    box(0.06, 0.35, 0.06, 0x30343f, -0.35, -0.42, 0.5),
    box(0.06, 0.35, 0.06, 0x30343f, 0.35, -0.42, 0.5),
    part(new THREE.TorusGeometry(0.13, 0.06, 5, 8), 0x20222a, -0.35, -0.62, 0.5, 0, X),
    part(new THREE.TorusGeometry(0.13, 0.06, 5, 8), 0x20222a, 0.35, -0.62, 0.5, 0, X),
  ]);
}

function crate(): THREE.BufferGeometry {
  const parts = [box(1.15, 1.15, 1.15, 0xc08a4a)];
  for (const s of [-1, 1]) {
    for (const y of [-0.45, 0.45]) {
      parts.push(box(1.24, 0.18, 0.06, 0x8a5a26, 0, y, s * 0.6));
      parts.push(box(0.06, 0.18, 1.24, 0x8a5a26, s * 0.6, y, 0));
    }
    parts.push(box(0.16, 1.5, 0.05, 0x8a5a26, 0, 0, s * 0.6, 0, 0, 0.75));
  }
  return merge(parts);
}

export const merz: PowerDef = {
  id: 'merz',
  fire(h, r) {
    const t = coucouTarget(h.ctx, r);
    const e = h.spawn(r, 'merz', t ? I.SIG_COUCOU_FX_TIME : I.SIG_COUCOU_TOW_TIME + 0.4);
    e.a = r.kart.position.x;
    e.b = r.kart.position.y;
    e.c = r.kart.position.z;
    if (t) {
      e.targetId = t.id;
      return { active: I.SIG_COUCOU_HIT_AT };
    }
    e.part = TOW;
    r.kart.applyBoost(I.SIG_COUCOU_TOW_TIME, I.SIG_COUCOU_TOW_MULT);
    return { active: I.SIG_COUCOU_TOW_TIME, label: 'Rückenwind !' };
  },
  step(h, e) {
    if (e.part !== STRIKE) return;
    const t = h.racer(e.targetId);
    if (!t || e.mask) return;
    // La caisse suit sa cible : seule une protection l'arrête.
    e.x = t.kart.position.x;
    e.y = t.kart.position.y;
    e.z = t.kart.position.z;
    e.yaw = t.kart.yaw;
    if (e.age < I.SIG_COUCOU_HIT_AT) return;
    e.mask = 1;
    if (h.touch(e, t, TOUCH) === TOUCH_APPLIED && !e.remote) t.kart.applySpinout(I.SIG_COUCOU_TUMBLE, I.SIG_COUCOU_SPEED_MULT);
  },
  view(kit) {
    const planes = kit.batch('coucouPlanes', plane(), kit.toon, 8);
    const props = kit.batch('coucouProps', merge([box(1.5, 0.12, 0.05, 0x30343f), box(0.12, 1.5, 0.05, 0x30343f)]), kit.toon, 8);
    const crates = kit.batch('coucouCrates', crate(), kit.toon, 8);
    const marks = kit.batch('coucouMarks', target(), kit.mark, 8, true);
    const fly = (x: number, y: number, z: number, yaw: number, s: number, time: number, bank: number): void => {
      planes.put(x, y, z, yaw, s, s, s, 0, bank);
      props.put(x + Math.sin(yaw) * 1.5 * s, y, z + Math.cos(yaw) * 1.5 * s, yaw, s, s, s, 0, time * 38);
    };
    return (e, d) => {
      if (e.part === TOW) {
        const p = d.pose(e.ownerId);
        if (!p) return;
        const ahead = 5 + d.age * 6;
        fly(p.x + Math.sin(p.yaw) * ahead, p.y + 2.6 + d.age * 2.5, p.z + Math.cos(p.yaw) * ahead, p.yaw, popScale(d.age, e.life, 0.12, 0.25), d.time, 0);
        return;
      }
      const p = d.pose(e.targetId);
      if (!p) return;
      const top = p.y + I.SIG_COUCOU_ALTITUDE;
      const hit = !!e.mask;
      const cx = hit ? e.x : p.x;
      const cz = hit ? e.z : p.z;
      if (d.age < I.SIG_COUCOU_DROP_AT) {
        // Approche : du kart de Merz jusqu'au-dessus de la cible.
        const u = d.age / I.SIG_COUCOU_DROP_AT;
        const k = u * u * (3 - 2 * u);
        const x = e.a + (p.x - e.a) * k;
        const z = e.c + (p.z - e.c) * k;
        const y = e.b + 3 + (top - e.b - 3) * k;
        const yaw = Math.atan2(p.x - e.a, p.z - e.c);
        const s = 1.15 * popScale(d.age, 9, 0.12);
        fly(x, y, z, yaw, s, d.time, Math.sin(d.time * 5) * 0.12);
        crates.put(x, y - 1.15 * s, z, yaw, 0.8 * s);
      } else {
        const f = d.age - I.SIG_COUCOU_DROP_AT;
        fly(p.x + Math.sin(p.yaw) * f * 16, top + f * 5, p.z + Math.cos(p.yaw) * f * 16, p.yaw, 1.15 * clamp01((e.life - d.age) * 4), d.time, 0.25);
        const v = clamp01(f / (I.SIG_COUCOU_HIT_AT - I.SIG_COUCOU_DROP_AT));
        // Chute, puis la caisse rebondit de côté et disparaît.
        const g = Math.max(0, d.age - I.SIG_COUCOU_HIT_AT);
        if (g < 0.6) crates.put(cx + g * 3, p.y + 1.5 + (I.SIG_COUCOU_ALTITUDE - 2.8) * (1 - v * v) + g * 4 - g * g * 9, cz, e.yaw + g * 5, 0.92 * (1 - g / 0.6) + 0.01, undefined, undefined, g * 7);
      }
      if (d.age < I.SIG_COUCOU_HIT_AT) {
        marks.put(p.x, p.y + 0.12, p.z, d.time, 2.6 - 0.9 * (d.age / I.SIG_COUCOU_HIT_AT));
        marks.tint(0xff7a1a, 1);
      }
    };
  },
};
