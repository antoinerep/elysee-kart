/** Villepin — Tirade : une onde de choc oratoire part du pupitre, écarte les karts et balaie les objets posés. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, popScale } from './geo';
import { TOUCH_APPLIED, type PowerDef } from './types';

const HALF = (I.SIG_TIRADE_HALF_ANGLE * Math.PI) / 180;
const COS = Math.cos(HALF);
const WAVE = 0;
const SHOVE = 1;
const ARCS = 3;
const TOUCH = { label: 'Tirade !', effect: { kind: 'slow' as const, duration: I.SIG_TIRADE_SLOW_TIME, mult: I.SIG_TIRADE_SPEED_MULT } };

/** Pupitre doré, micro, et feuillets. */
function lectern(): THREE.BufferGeometry {
  return merge([
    box(0.9, 0.12, 0.5, 0xc9a24b, 0, 0.95, 0, -0.35),
    box(0.55, 0.85, 0.3, 0x1a3755, 0, 0.45, 0.05),
    box(0.75, 0.1, 0.45, 0xc9a24b, 0, 0.05, 0.05),
    box(0.5, 0.03, 0.34, 0xffffff, 0.04, 1.04, -0.02, -0.35),
    box(0.04, 0.35, 0.04, 0x30343f, -0.3, 1.18, 0.12, 0.3),
    box(0.1, 0.12, 0.1, 0x30343f, -0.3, 1.36, 0.17),
  ]);
}

/** Front d'onde : ruban vertical en arc (rayon 1, hauteur 1), doré en bas, clair en haut. La caméra, basse, le voit de face. */
function waveFront(half: number, seg = 14): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const low = new THREE.Color(0xffb800);
  const high = new THREE.Color(0xfff0b8);
  const v = (a: number, y: number): void => {
    const c = y > 0 ? high : low;
    pos.push(Math.sin(a), y, Math.cos(a));
    col.push(c.r, c.g, c.b);
  };
  for (let i = 0; i < seg; i++) {
    const a = -half + (2 * half * i) / seg;
    const b = -half + (2 * half * (i + 1)) / seg;
    v(a, 0);
    v(b, 0);
    v(b, 1);
    v(a, 0);
    v(b, 1);
    v(a, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Paire de guillemets « » debout, face à la caméra. */
function quotes(): THREE.BufferGeometry {
  const parts = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      const x = s * (0.55 + i * 0.4);
      parts.push(box(0.14, 0.52, 0.14, 0xffe9a8, x, 0.2, 0, 0, 0, s * 0.7));
      parts.push(box(0.14, 0.52, 0.14, 0xffe9a8, x, -0.14, 0, 0, 0, -s * 0.7));
    }
  }
  return merge(parts);
}

export const villepin: PowerDef = {
  id: 'villepin',
  fire(h, r) {
    h.spawn(r, 'villepin', I.SIG_TIRADE_FX_TIME);
    return { active: I.SIG_TIRADE_FX_TIME };
  },
  step(h, e, dt) {
    if (e.part === SHOVE) {
      // Écart régulier de SIG_TIRADE_PUSH m (les murs le bornent au pas suivant).
      const t = h.racer(e.targetId);
      if (!t || h.immune(t)) return;
      const v = (I.SIG_TIRADE_PUSH / I.SIG_TIRADE_PUSH_TIME) * dt;
      t.kart.position.x += e.a * v;
      t.kart.position.z += e.b * v;
      // Freiné une fois écarté : freiné devant lui, il deviendrait un obstacle pour Villepin.
      if (e.age + dt >= e.life) t.kart.applySlow(I.SIG_TIRADE_SLOW_TIME, I.SIG_TIRADE_SPEED_MULT);
      return;
    }
    const me = h.racer(e.ownerId);
    if (!me) return;
    // L'onde part du kart et avance avec lui.
    const k = me.kart;
    e.x = k.position.x;
    e.y = k.position.y;
    e.z = k.position.z;
    e.yaw = k.yaw;
    if (e.age > I.SIG_TIRADE_SPREAD + dt) return;
    const range = I.SIG_TIRADE_RANGE * clamp01(e.age / I.SIG_TIRADE_SPREAD);
    h.sweep(me, e.x, e.z, e.yaw, range, COS);
    const fx = Math.sin(e.yaw);
    const fz = Math.cos(e.yaw);
    const racers = h.ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const o = racers[i];
      if (o === me || e.mask & (1 << i)) continue;
      const dx = o.kart.position.x - e.x;
      const dz = o.kart.position.z - e.z;
      const d = Math.hypot(dx, dz);
      if (d > range || d < 1e-3 || (dx * fx + dz * fz) / d < COS || Math.abs(o.kart.position.y - e.y) > 3) continue;
      e.mask |= 1 << i;
      if (h.touch(e, o, TOUCH) !== TOUCH_APPLIED) continue;
      // Écarté de côté (droite = (−fz, fx)), du côté où il se trouve : jamais poussé vers l'avant.
      const side = dx * -fz + dz * fx >= 0 ? 1 : -1;
      const s = h.spawn(me, 'villepin', I.SIG_TIRADE_PUSH_TIME);
      s.part = SHOVE;
      s.remote = e.remote;
      s.targetId = o.id;
      s.a = -fz * side;
      s.b = fx * side;
    }
  },
  view(kit) {
    const arcs = kit.batch('tiradeArcs', waveFront(HALF), kit.mark, 8 * ARCS);
    const desks = kit.batch('tiradeDesks', lectern(), kit.toon, 8);
    const marks = kit.batch('tiradeQuotes', quotes(), kit.toon, 8);
    return (e, d) => {
      if (e.part !== WAVE) return;
      const p = d.pose(e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const s = popScale(d.age, e.life, 0.08, 0.15);
      // Pupitre porté sur la droite, hors de la vue du pilote.
      desks.put(p.x + fx * 0.8 - fz * 1.5, p.y + 0.1, p.z + fz * 0.8 + fx * 1.5, p.yaw, s);
      for (let i = 0; i < ARCS; i++) {
        const u = clamp01((d.age - i * 0.07) / I.SIG_TIRADE_SPREAD);
        if (u <= 0 || u >= 1) continue; // chaque arc part du kart et s'efface au bout
        const R = Math.max(0.5, I.SIG_TIRADE_RANGE * u);
        arcs.put(p.x, p.y + 0.1, p.z, p.yaw, R, 0.75 - i * 0.15, R);
      }
      const u = clamp01(d.age / I.SIG_TIRADE_SPREAD);
      const q = 2 + (I.SIG_TIRADE_RANGE - 3) * u;
      marks.put(p.x + fx * q, p.y + 1.5, p.z + fz * q, p.yaw, s * (0.6 + 0.9 * u));
    };
  },
};
