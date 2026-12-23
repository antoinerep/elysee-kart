/** Lisnard — Tapis Rouge : 15 m de tapis se déroulent devant ; boost pour TOUS ceux qui passent dessus. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import type { PowerDef, Spot } from './types';

const _s: Spot = { x: 0, y: 0, z: 0, yaw: 0, ground: false };
const _n: Spot = { x: 0, y: 0, z: 0, yaw: 0, ground: false };
const SEG = I.SIG_TAPIS_LENGTH / I.SIG_TAPIS_SEGMENTS;

/** Morceau de tapis (longueur 1 selon +Z, mise à l'échelle) : rouge, lisérés dorés. */
function carpet(): THREE.BufferGeometry {
  const w = I.SIG_TAPIS_WIDTH;
  return merge([
    box(w, 0.06, 1, 0xc4122f, 0, 0.05, 0.5),
    box(0.14, 0.08, 1, 0xf2c230, -w / 2 + 0.2, 0.05, 0.5),
    box(0.14, 0.08, 1, 0xf2c230, w / 2 - 0.2, 0.05, 0.5),
    // Chevron clair : sens du boost.
    box(0.75, 0.02, 0.13, 0xff8d9b, -0.26, 0.09, 0.5, 0, 0.65, 0),
    box(0.75, 0.02, 0.13, 0xff8d9b, 0.26, 0.09, 0.5, 0, -0.65, 0),
  ]);
}

/** Potelets dorés et cordon, de part et d'autre de l'entrée. */
function ropes(): THREE.BufferGeometry {
  const parts = [];
  for (const side of [-1, 1]) {
    const x = side * (I.SIG_TAPIS_WIDTH / 2 + 0.35);
    for (const z of [0, 2.2]) {
      parts.push(part(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), 0xf2c230, x, 0.5, z));
      parts.push(part(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 8), 0xf2c230, x, 0.04, z));
      parts.push(part(new THREE.SphereGeometry(0.12, 6, 5), 0xf2c230, x, 1.05, z));
    }
    parts.push(part(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 5), 0x8c0f24, x, 0.78, 0.55, 1.3));
    parts.push(part(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 5), 0x8c0f24, x, 0.78, 1.65, -1.3));
  }
  return merge(parts);
}

export const lisnard: PowerDef = {
  id: 'lisnard',
  traits: { posed: true },
  fire(h, r) {
    const e = h.spawn(r, 'lisnard', I.SIG_TAPIS_LIFE);
    h.anchor(e, r, I.SIG_TAPIS_START, 0);
    return { active: I.SIG_TAPIS_UNROLL };
  },
  step(h, e) {
    const reach = I.SIG_TAPIS_LENGTH * clamp01(e.age / I.SIG_TAPIS_UNROLL);
    const half = I.SIG_TAPIS_WIDTH / 2 + 0.3;
    const racers = h.ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const bit = 1 << i;
      const on = !r.finished && !r.kart.glideFlight && h.along(e, r, _s) && _s.z >= -0.5 && _s.z <= reach && Math.abs(_s.x) <= half;
      if (!on) e.mask &= ~bit;
      else if (!(e.mask & bit)) {
        // Un boost par passage ; on peut revenir sur le tapis.
        e.mask |= bit;
        r.kart.applyBoost(I.SIG_TAPIS_BOOST_TIME, I.SIG_TAPIS_BOOST_MULT);
      }
    }
  },
  view(kit) {
    const strips = kit.batch('tapisStrips', carpet(), kit.toon, 8 * I.SIG_TAPIS_SEGMENTS);
    const posts = kit.batch('tapisPosts', ropes(), kit.toon, 8);
    const rolls = kit.batch('tapisRolls', merge([part(new THREE.CylinderGeometry(0.34, 0.34, I.SIG_TAPIS_WIDTH, 10), 0x9c0d24, 0, 0.36, 0, 0, 0, Math.PI / 2)]), kit.toon, 8);
    return (e, d) => {
      const u = clamp01(d.age / I.SIG_TAPIS_UNROLL);
      const reach = I.SIG_TAPIS_LENGTH * u;
      const out = clamp01((e.life - d.age) / 0.4);
      const w = Math.max(0.01, out);
      d.follow(e, 0, _s);
      if (_s.ground) posts.put(_s.x, _s.y, _s.z, _s.yaw, popScale(d.age, e.life, 0.25, 0.4));
      for (let i = 0; i < I.SIG_TAPIS_SEGMENTS; i++) {
        const z0 = i * SEG;
        const len = Math.min(SEG, reach - z0);
        if (len <= 0.05) break;
        d.follow(e, z0, _s);
        d.follow(e, z0 + len, _n);
        const dx = _n.x - _s.x;
        const dz = _n.z - _s.z;
        const flat = Math.hypot(dx, dz);
        // Pas de tapis au-dessus du vide ni en travers d'une marche.
        if (_s.ground && _n.ground && Math.abs(_n.y - _s.y) < flat) {
          strips.put(_s.x, _s.y, _s.z, Math.atan2(dx, dz), w, 1, Math.hypot(flat, _n.y - _s.y) * 1.02, -Math.atan2(_n.y - _s.y, flat));
        }
        if (u < 1 && i === Math.min(I.SIG_TAPIS_SEGMENTS - 1, Math.floor(reach / SEG)) && _n.ground) rolls.put(_n.x, _n.y, _n.z, _n.yaw, 1, 1 - u * 0.4, 1 - u * 0.4);
      }
    };
  },
};
