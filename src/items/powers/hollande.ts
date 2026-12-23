/** Hollande — Courbe inversée : après 1,5 s annoncée, le concurrent juste devant ralentit et lui accélère. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale, target } from './geo';
import { TOUCH_APPLIED, type PowerDef } from './types';
import type { RaceContext, RacerState } from '../../core/types';
import { allied } from '../../core/teams';

const TOUCH = { label: 'Courbe inversée !', effect: { kind: 'slow' as const, duration: I.SIG_COURBE_SLOW_TIME, mult: I.SIG_COURBE_SLOW_MULT } };
const LIFE = I.SIG_COURBE_DELAY + I.SIG_COURBE_BOOST_TIME;
const RED = 0xff4a3d;
const GREEN = 0x35d06f;

/** Concurrent classé juste devant, à `range` m au plus (le long de la piste ; en arène : le plus proche dans la moitié avant). */
export function courbeTarget(ctx: RaceContext, r: RacerState, range = I.SIG_COURBE_RANGE): RacerState | null {
  let best: RacerState | null = null;
  let bestD = Infinity;
  const k = r.kart;
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  const racers = ctx.racers;
  for (let i = 0; i < racers.length; i++) {
    const o = racers[i];
    if (o === r || o.finished || allied(o, r) || ctx.isOut?.(o.id)) continue;
    let d = o.progress - r.progress;
    if (ctx.arena) {
      const dx = o.kart.position.x - k.position.x;
      const dz = o.kart.position.z - k.position.z;
      d = dx * fx + dz * fz > 0 ? Math.hypot(dx, dz) : -1;
    }
    if (d <= 0 || d >= bestD) continue;
    best = o;
    bestD = d;
  }
  return bestD <= range ? best : null;
}

/** Courbe qui tombe de gauche à droite et sa flèche (blanche, à teinter) ; basculée de 180°, elle remonte. */
function curve(): THREE.BufferGeometry {
  const pts: [number, number][] = [[-1, 0.52], [-0.62, 0.6], [-0.25, 0.42], [0.12, 0.02], [0.5, -0.42]];
  const parts = [];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    parts.push(box(Math.hypot(bx - ax, by - ay) + 0.1, 0.2, 0.16, 0xffffff, (ax + bx) / 2, (ay + by) / 2, 0, 0, 0, Math.atan2(by - ay, bx - ax)));
  }
  parts.push(part(new THREE.ConeGeometry(0.3, 0.5, 4).rotateY(Math.PI / 4).scale(1, 1, 0.5), 0xffffff, 0.68, -0.63, 0, 0, 0, Math.atan2(-0.44, 0.38) - Math.PI / 2));
  return merge(parts);
}

/** Axes d'un graphique. */
function axes(): THREE.BufferGeometry {
  return merge([box(0.09, 1.9, 0.08, 0x232a3d, -1.2, 0, 0.05), box(2.5, 0.09, 0.08, 0x232a3d, 0, -0.95, 0.05), box(2.6, 2.05, 0.04, 0xf4f1e6, 0, 0, -0.14)]);
}

export const hollande: PowerDef = {
  id: 'hollande',
  fire(h, r) {
    h.spawn(r, 'hollande', LIFE);
    return { active: LIFE };
  },
  step(h, e, dt) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id)) {
      e.active = false;
      return;
    }
    if (e.mask) return;
    const t = courbeTarget(h.ctx, me);
    e.targetId = t ? t.id : -1;
    if (e.age < I.SIG_COURBE_DELAY) return;
    if (me.kart.glideFlight) {
      e.age -= dt; // en l'air, la courbe attend le poser
      return;
    }
    e.mask = 1;
    if (e.remote) return;
    me.kart.applyBoost(I.SIG_COURBE_BOOST_TIME, I.SIG_COURBE_BOOST_MULT);
    if (t && h.touch(e, t, TOUCH) === TOUCH_APPLIED) t.kart.applySlow(I.SIG_COURBE_SLOW_TIME, I.SIG_COURBE_SLOW_MULT);
  },
  view(kit) {
    const boards = kit.batch('courbeAxes', axes(), kit.toon, 16);
    const curves = kit.batch('courbeCurves', curve(), kit.toon, 16, true);
    const marks = kit.batch('courbeMarks', target(), kit.mark, 8, true);
    return (e, d) => {
      const me = d.pose(e.ownerId);
      if (!me) return;
      const s = popScale(d.age, e.life, 0.15, 0.25);
      // Bascule : la courbe tombe pendant l'attente, puis se retourne d'un coup.
      const flip = clamp01((d.age - I.SIG_COURBE_DELAY) / 0.2);
      const beat = 1 + 0.08 * Math.max(0, Math.sin(d.age * Math.PI * 4)) * (1 - flip);
      // À côté du kart : au-dessus, l'étiquette et la bulle du pilote cacheraient le graphique.
      const mx = me.x - Math.cos(me.yaw) * 2.1;
      const mz = me.z + Math.sin(me.yaw) * 2.1;
      boards.put(mx, me.y + 1.3, mz, me.yaw + Math.PI, s * 0.75);
      curves.put(mx, me.y + 1.3, mz, me.yaw + Math.PI, s * 0.75 * beat, undefined, undefined, Math.PI * flip);
      curves.tint(flip > 0.5 ? GREEN : RED);
      const p = e.targetId >= 0 ? d.pose(e.targetId) : null;
      if (!p) return;
      const px = p.x - Math.cos(p.yaw) * 2.5;
      const pz = p.z + Math.sin(p.yaw) * 2.5;
      boards.put(px, p.y + 1.5, pz, p.yaw + Math.PI, s * 1.05);
      curves.put(px, p.y + 1.5, pz, p.yaw + Math.PI, s * 1.05 * beat);
      curves.tint(RED);
      marks.put(p.x, p.y + 0.12, p.z, d.time, 3.4 - 1.2 * clamp01(d.age / I.SIG_COURBE_DELAY));
      marks.tint(RED);
    };
  },
};
