/** Balladur — Arrêtez-vous ! : pendant 2 s, les karts devant ne roulent pas plus vite que lui. */
import * as THREE from 'three';
import { MAX_SPEED } from '../../physics/tuning';
import * as I from '../itemTuning';
import { box, merge, part, popScale, sector } from './geo';
import { towGap } from './laguiller';
import { TOUCH_APPLIED, type PowerDef } from './types';

const CALL = 0;
const VICTIM = 1;
const WAVES = 3;
const TOUCH = { label: 'Arrêtez-vous !', effect: { kind: 'speedCap' as const, duration: I.SIG_ARRET_TIME } };

/** Panneau rond ivoire à la paume levée, face à +Z et à −Z. */
function sign(): THREE.BufferGeometry {
  const parts = [part(new THREE.CylinderGeometry(0.72, 0.72, 0.08, 24), 0x2f5f9e, 0, 0, 0, Math.PI / 2), part(new THREE.CylinderGeometry(0.6, 0.6, 0.12, 24), 0xfff6e0, 0, 0, 0, Math.PI / 2)];
  const INK = 0x24365c;
  parts.push(box(0.4, 0.34, 0.18, INK, 0, -0.18, 0), box(0.1, 0.3, 0.18, INK, 0.28, -0.1, 0, 0, 0, -0.6));
  for (let i = 0; i < 4; i++) parts.push(box(0.085, i === 0 || i === 3 ? 0.34 : 0.42, 0.18, INK, -0.155 + i * 0.103, i === 0 || i === 3 ? 0.13 : 0.17, 0));
  return merge(parts);
}

export const balladur: PowerDef = {
  id: 'balladur',
  fire(h, r) {
    const call = h.spawn(r, 'balladur', I.SIG_ZONE_FX_TIME);
    let ahead = false;
    for (const o of h.ctx.racers) {
      if (o === r) continue;
      const gap = towGap(h.ctx, r, o);
      if (gap <= 0 || gap > I.SIG_ARRET_RANGE) continue;
      const res = h.touch(call, o, TOUCH);
      if (res > 0) ahead = true;
      if (res !== TOUCH_APPLIED) continue;
      const e = h.spawn(r, 'balladur', I.SIG_ARRET_TIME * (o.kart.resistMult ?? 1));
      e.part = VICTIM;
      e.targetId = o.id;
    }
    // Pas d'élan en plus : il relèverait d'autant le plafond des karts visés.
    if (ahead) return { active: I.SIG_ARRET_TIME };
    r.kart.applyBoost(I.SIG_ARRET_FALLBACK_TIME, I.SIG_ARRET_FALLBACK_MULT);
    return { active: I.SIG_ARRET_FALLBACK_TIME };
  },
  // Chaque pas, chez l'hôte comme chez l'invité : la vitesse du lanceur voyage avec son kart.
  step(h, e) {
    if (e.part !== VICTIM) return;
    const me = h.racer(e.ownerId);
    const o = h.racer(e.targetId);
    if (me && o) o.kart.capSpeed?.(e.life - e.age, Math.max(me.kart.speed, (o.kart.vmax ?? MAX_SPEED) * I.SIG_ARRET_FLOOR));
  },
  view(kit) {
    const signs = kit.batch('arretSigns', sign(), kit.toon, 16);
    const waves = kit.batch('arretWaves', sector(0.32, 0.93, 0x9fc4f0, 0xfff6e0, 10), kit.mark, 8 * WAVES);
    return (e, d) => {
      const p = d.pose(e.part === VICTIM ? e.targetId : e.ownerId);
      if (!p) return;
      const s = popScale(d.age, e.life, 0.15, 0.25);
      if (e.part === CALL) {
        // Appel qui part vers l'avant.
        for (let i = 0; i < WAVES; i++) {
          const k = d.age / e.life - i * 0.14;
          if (k > 0) waves.put(p.x, p.y + 0.15, p.z, p.yaw, 3 + k * 24);
        }
        signs.put(p.x + Math.sin(p.yaw) * 0.3, p.y + 2.5, p.z + Math.cos(p.yaw) * 0.3, p.yaw, s * 1.2);
        return;
      }
      signs.put(p.x, p.y + 2.45 + Math.sin(d.time * 5) * 0.06, p.z, p.yaw, s);
    };
  },
};
