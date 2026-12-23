/** Bové — Transhumance : un petit troupeau traverse et retraverse la piste devant lui ; il reste toujours un passage. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { KART_RADIUS } from '../../physics/tuning';
import { box, clamp01, merge, part, popScale, type Part } from './geo';
import { TOUCH_APPLIED, TOUCH_IGNORED, type PowerDef, type PowerEntity, type Spot } from './types';

const FLOCK = I.SIG_TROUPEAU_FLOCK;
const TOUCH = { label: 'Transhumance !', trap: true, effect: { kind: 'slow' as const, duration: I.SIG_TROUPEAU_SLOW_TIME, mult: I.SIG_TROUPEAU_SPEED_MULT } };
/** Avance (s) prise en compte pour indiquer le passage aux bots. */
const LOOK = 0.7;
const _s: Spot = { x: 0, y: 0, z: 0, yaw: 0, ground: false };

/**
 * Décalage latéral (m, + = droite) du centre du troupeau à l'âge `age`, sur une route de demi-largeur `half`. `part` 0 :
 * il part du bord gauche ; 1 : du bord droit. Aller-retour à vitesse constante.
 */
export function flockLateral(partId: number, age: number, half: number): number {
  const A = Math.max(0, half - I.SIG_TROUPEAU_HALF);
  if (A <= 0) return 0;
  const d = (Math.max(0, age) * I.SIG_TROUPEAU_SPEED) % (4 * A);
  return (d < 2 * A ? d - A : 3 * A - d) * (partId === 1 ? -1 : 1);
}

/** Sens de marche : +1 vers la droite, −1 vers la gauche. */
function heading(e: PowerEntity, age: number, half: number): number {
  return flockLateral(e.part, age + 0.05, half) >= flockLateral(e.part, age, half) ? 1 : -1;
}

/** Brebis crème à tête claire, museau vers +Z. */
function sheep(): THREE.BufferGeometry {
  const wool = 0xf6eeda;
  const face = 0xf3d9b4;
  const parts: Part[] = [
    part(new THREE.IcosahedronGeometry(0.5, 1).scale(0.95, 0.85, 1.25), wool, 0, 0.72, -0.05),
    part(new THREE.IcosahedronGeometry(0.3, 1), wool, 0, 1.02, 0.42),
    part(new THREE.SphereGeometry(0.23, 8, 6).scale(0.85, 0.9, 1.3), face, 0, 0.98, 0.72),
    part(new THREE.SphereGeometry(0.16, 6, 5), wool, 0, 0.8, -0.72),
    // Collier et clochette.
    part(new THREE.TorusGeometry(0.24, 0.045, 5, 12), 0xc0392b, 0, 0.86, 0.52, 0.5),
    part(new THREE.CylinderGeometry(0.06, 0.1, 0.14, 7), 0xf2c14e, 0, 0.62, 0.66),
  ];
  for (const s of [-1, 1]) {
    parts.push(part(new THREE.SphereGeometry(0.11, 6, 4).scale(1.6, 0.5, 0.8), face, s * 0.27, 1.06, 0.6, 0, 0, -s * 0.35));
    parts.push(part(new THREE.SphereGeometry(0.035, 5, 4), 0x2a211a, s * 0.13, 1.05, 0.93));
    for (const z of [-0.36, 0.34]) parts.push(box(0.12, 0.42, 0.12, 0xd8b98c, s * 0.24, 0.2, z));
  }
  return merge(parts);
}

export const bove: PowerDef = {
  id: 'bove',
  traits: { radius: I.SIG_TROUPEAU_HALF, avoid: true, posed: true },
  fire(h, r) {
    const e = h.spawn(r, 'bove', I.SIG_TROUPEAU_LIFE);
    const lat = h.ctx.arena ? 0 : h.ctx.track.project(r.kart.position).lateral;
    // Centré sur la route ; le troupeau entre par le bord le plus loin de Bové.
    h.anchor(e, r, I.SIG_TROUPEAU_AHEAD, -lat);
    e.part = lat < 0 ? 1 : 0;
    return { active: I.SIG_TROUPEAU_LIFE };
  },
  step(h, e) {
    const half = h.ctx.arena ? I.SIG_TROUPEAU_ARENA_HALF : h.ctx.track.roadHalfWidth;
    const lat = flockLateral(e.part, e.age, half);
    if (e.c === 1) {
      // Milieu du passage le plus large, un instant plus tard : c'est là que les bots visent.
      const soon = flockLateral(e.part, e.age + LOOK, half);
      e.barrier = true;
      e.freeLat = soon >= 0 ? (-half + soon - I.SIG_TROUPEAU_HALF) / 2 : (half + soon + I.SIG_TROUPEAU_HALF) / 2;
    }
    if (e.age < I.SIG_TROUPEAU_ACTIVE_AT) return;
    const racers = h.ctx.racers;
    const px = I.SIG_TROUPEAU_SHEEP[0] + KART_RADIUS * 0.5;
    const pz = I.SIG_TROUPEAU_SHEEP[1] + KART_RADIUS; // un kart est plus long que large : il ne tient pas entre deux brebis
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      if (e.mask & (1 << i) || !h.along(e, r, _s)) continue;
      let hit = false;
      for (let n = 0; n < FLOCK.length && !hit; n++) hit = Math.abs(_s.x - lat - FLOCK[n][0]) < px && Math.abs(_s.z - FLOCK[n][1]) < pz;
      if (!hit) continue;
      const res = h.touch(e, r, TOUCH); // Bové compris : même règle pour tout le monde
      if (res === TOUCH_IGNORED) continue;
      e.mask |= 1 << i;
      e.mask2 = Math.round(e.age * 1000); // le troupeau sursaute
      if (res === TOUCH_APPLIED && !e.remote) r.kart.applySlow(I.SIG_TROUPEAU_SLOW_TIME, I.SIG_TROUPEAU_SPEED_MULT);
    }
  },
  view(kit) {
    const flock = kit.batch('troupeauSheep', sheep(), kit.toon, 6 * FLOCK.length);
    return (e, d) => {
      const half = d.arena ? I.SIG_TROUPEAU_ARENA_HALF : d.roadHalfWidth;
      const lat = flockLateral(e.part, d.age, half);
      const dir = heading(e, d.age, half);
      const s = popScale(d.age, e.life, 0.2, 0.35) * 1.12;
      const drop = clamp01(d.age / I.SIG_TROUPEAU_ACTIVE_AT);
      const hit = e.mask2 ? d.age - e.mask2 / 1000 : 9;
      const scare = hit < 0.5 ? Math.sin((hit / 0.5) * Math.PI) * 0.7 : 0;
      for (let n = 0; n < FLOCK.length; n++) {
        d.follow(e, FLOCK[n][1], _s);
        const side = lat + FLOCK[n][0];
        const fx = Math.sin(_s.yaw);
        const fz = Math.cos(_s.yaw);
        const hop = Math.abs(Math.sin(d.time * 9 + n * 1.3)) * 0.2 + scare + 1.8 * (1 - drop) * drop * 2;
        // Droite de la piste = (−fz, fx) ; la brebis regarde où elle va.
        flock.put(_s.x - fz * side, _s.y + hop, _s.z + fx * side, _s.yaw - (dir * Math.PI) / 2 + Math.sin(d.time * 3 + n) * 0.18, s, s, s, Math.sin(d.time * 9 + n * 1.3) * 0.1);
      }
    };
  },
};
