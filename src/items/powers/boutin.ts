/** Boutin — Maison à 15 € : une maisonnette tombe derrière elle ; les rivaux qui la touchent ralentissent. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { KART_RADIUS } from '../../physics/tuning';
import { box, clamp01, merge, part, popScale, type Part } from './geo';
import { TOUCH_IGNORED, TOUCH_APPLIED, type PowerDef, type Spot } from './types';

const W = I.SIG_MAISON_WIDTH;
const D = I.SIG_MAISON_DEPTH;
const TOUCH = { label: 'Maison à 15 € !', trap: true, effect: { kind: 'slow' as const, duration: I.SIG_MAISON_SLOW_TIME, mult: I.SIG_MAISON_SPEED_MULT } };
const _s: Spot = { x: 0, y: 0, z: 0, yaw: 0, ground: false };

/** Maisonnette crème à toit bleu, façade (porte, volets, enseigne « 15 € ») vers +Z, boîte aux lettres. */
function house(): THREE.BufferGeometry {
  const wall = 0xfff1da;
  const roof = 0x4f9fd6;
  const f = D / 2;
  const parts: Part[] = [
    box(W, 1.7, D, wall, 0, 0.85, 0),
    // Pignon plein sous les deux pans du toit.
    part(new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2).scale((W / 2) * 1.1547, 0.8, D), wall, 0, 2.1, 0),
    box(0.45, 0.9, 0.45, 0xb5533c, 1.15, 2.75, -0.3),
    box(0.55, 0.12, 0.55, 0x8f3f2d, 1.15, 3.2, -0.3),
    box(0.8, 1.25, 0.08, 0x2f6ea8, -0.1, 0.63, f + 0.02),
    part(new THREE.SphereGeometry(0.06, 6, 5), 0xffd23f, 0.18, 0.63, f + 0.08),
  ];
  const slope = Math.atan2(1.2, W / 2);
  const len = Math.hypot(1.2, W / 2) + 0.35;
  for (const s of [-1, 1]) {
    parts.push(box(len, 0.16, D + 0.5, roof, (s * (W / 2 + 0.12)) / 2, 2.32, 0, 0, 0, -s * slope));
    // Fenêtre et volets.
    parts.push(box(0.5, 0.55, 0.06, 0xaee3ff, s * 1.3 - 0.1 * (s > 0 ? 0 : 1), 1, f + 0.02));
    for (const v of [-1, 1]) parts.push(box(0.2, 0.62, 0.09, 0x7cc4ee, s * 1.3 + v * 0.36 - 0.1 * (s > 0 ? 0 : 1), 1, f + 0.03));
  }
  // Enseigne « 15 € » en relief, sur le pignon.
  const y = 2.12;
  const z = f + 0.12;
  const ink = 0x1b2b4a;
  parts.push(box(1.75, 0.72, 0.08, 0xffd23f, 0, y, f + 0.06));
  const bar = (x: number, dy: number, w: number, hh: number): void => void parts.push(box(w, hh, 0.07, ink, x, y + dy, z));
  bar(-0.62, 0, 0.1, 0.5);
  bar(-0.3, 0.21, 0.3, 0.09);
  bar(-0.41, 0.11, 0.09, 0.2);
  bar(-0.3, 0.02, 0.3, 0.09);
  bar(-0.19, -0.1, 0.09, 0.22);
  bar(-0.3, -0.21, 0.3, 0.09);
  bar(0.36, 0, 0.1, 0.4);
  bar(0.52, 0.21, 0.3, 0.09);
  bar(0.52, -0.21, 0.3, 0.09);
  bar(0.4, 0.07, 0.36, 0.07);
  bar(0.4, -0.07, 0.36, 0.07);
  // Boîte aux lettres.
  parts.push(box(0.08, 0.7, 0.08, 0x6b4a2e, 1.75, 0.35, f + 0.45), box(0.34, 0.26, 0.4, 0xe2b13c, 1.75, 0.8, f + 0.45));
  return merge(parts);
}

export const boutin: PowerDef = {
  id: 'boutin',
  traits: { radius: W / 2, avoid: true, posed: true },
  fire(h, r) {
    const e = h.spawn(r, 'boutin', I.SIG_MAISON_LIFE);
    // Toujours SIG_DOUANE_MIN_GAP m libres d'un seul tenant : sur route étroite, la maison se range sur le côté.
    let side = 0;
    if (!h.ctx.arena) {
      const track = h.ctx.track;
      const lat = track.project(r.kart.position).lateral;
      const min = Math.max(0, I.SIG_DOUANE_MIN_GAP + W / 2 - track.roadHalfWidth);
      if (Math.abs(lat) < min) side = (lat < 0 ? -min : min) - lat;
    }
    h.anchor(e, r, -I.SIG_MAISON_DROP_BACK, side);
    return { active: I.SIG_MAISON_ACTIVE_AT };
  },
  step(h, e) {
    if (e.age < I.SIG_MAISON_ACTIVE_AT) return;
    const racers = h.ctx.racers;
    const pad = KART_RADIUS * 0.5;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      if (r.id === e.ownerId || e.mask & (1 << i) || !h.along(e, r, _s)) continue;
      if (Math.abs(_s.z) > D / 2 + pad || Math.abs(_s.x) > W / 2 + pad) continue;
      const res = h.touch(e, r, TOUCH);
      if (res === TOUCH_IGNORED) continue;
      e.mask |= 1 << i;
      e.mask2 = Math.round(e.age * 1000); // la maison sursaute
      if (res === TOUCH_APPLIED && !e.remote) r.kart.applySlow(I.SIG_MAISON_SLOW_TIME, I.SIG_MAISON_SPEED_MULT);
    }
  },
  view(kit) {
    const houses = kit.batch('maisonHouses', house(), kit.toon, 8);
    return (e, d) => {
      const fall = clamp01(d.age / I.SIG_MAISON_ACTIVE_AT);
      const land = Math.max(0, d.age - I.SIG_MAISON_ACTIVE_AT);
      const hit = e.mask2 ? d.age - e.mask2 / 1000 : 9;
      const hop = hit < 0.45 ? Math.sin((hit / 0.45) * Math.PI) : 0;
      const squash = land < 0.35 ? 0.16 * Math.sin((land / 0.35) * Math.PI * 2) * (1 - land / 0.35) : 0;
      const s = popScale(d.age, e.life, 0.1, 0.35);
      houses.put(e.x, e.y + 5 * (1 - fall * fall) + hop * 0.9, e.z, e.yaw + Math.PI, s * (1 + squash), s * (1 - squash), s, 0, hop * 0.12);
    };
  },
};
