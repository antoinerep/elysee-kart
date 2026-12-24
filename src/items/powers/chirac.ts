/** Chirac — Poignées de main : pendant 8 s, chaque kart doublé lui donne un petit boost. */
import * as THREE from 'three';
import type { RaceContext, RacerState } from '../../core/types';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import type { PowerDef } from './types';

const SPARKS = 8;
/** Écart latéral de la poignée de main (m). */
const AWAY = 2.3;

/** Main ouverte dans sa manche bleue, poignet à l'origine, doigts vers +Z. */
function hand(): THREE.BufferGeometry {
  const SKIN = 0xf2c9a0;
  const parts = [box(0.34, 0.34, 0.5, 0x1f4fa0, 0, 0, -0.3), box(0.36, 0.36, 0.12, 0xffffff, 0, 0, -0.02), box(0.16, 0.4, 0.36, SKIN, 0, 0, 0.2), box(0.13, 0.12, 0.3, SKIN, 0, 0.26, 0.2, -0.5)];
  for (let i = 0; i < 4; i++) parts.push(box(0.13, 0.085, 0.34, SKIN, 0, 0.15 - i * 0.1, 0.52));
  return merge(parts);
}

/** `o` devant (1), derrière (−1), ou sans rapport (0, Bataille : trop loin). */
function side(ctx: RaceContext, r: RacerState, o: RacerState): number {
  if (!ctx.arena) return o.progress > r.progress ? 1 : -1;
  const k = r.kart;
  const dx = o.kart.position.x - k.position.x;
  const dz = o.kart.position.z - k.position.z;
  if (dx * dx + dz * dz > I.SIG_POIGNEES_ARENA_RANGE * I.SIG_POIGNEES_ARENA_RANGE) return 0;
  return dx * Math.sin(k.yaw) + dz * Math.cos(k.yaw) > 0 ? 1 : -1;
}

export const chirac: PowerDef = {
  id: 'chirac',
  fire(h, r) {
    h.spawn(r, 'chirac', I.SIG_POIGNEES_TIME);
    r.kart.applyBoost(I.SIG_POIGNEES_START_TIME, I.SIG_POIGNEES_MULT);
    return { active: I.SIG_POIGNEES_TIME };
  },
  // `mask` : karts déjà vus devant ; `mask2` : déjà salués ; `b` : poignées ; `c` : âge de la dernière.
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id)) {
      e.active = false;
      return;
    }
    if (e.b >= I.SIG_POIGNEES_MAX) return;
    const racers = h.ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const o = racers[i];
      const bit = 1 << i;
      if (o === me || o.finished || e.mask2 & bit || h.ctx.isOut?.(o.id)) continue;
      const where = side(h.ctx, me, o);
      if (where > 0) e.mask |= bit;
      else if (where < 0 && e.mask & bit) {
        e.mask2 |= bit;
        e.b++;
        e.c = e.age;
        // Chez un invité, le boost vient de l'hôte (instantané) : ici, seulement les mains.
        if (!e.remote) me.kart.applyBoost(I.SIG_POIGNEES_BOOST_TIME, I.SIG_POIGNEES_MULT);
        if (e.b >= I.SIG_POIGNEES_MAX) return;
      }
    }
  },
  view(kit) {
    const hands = kit.batch('poigneesHands', hand(), kit.toon, 32);
    const sparks = kit.batch('poigneesSparks', merge([part(new THREE.OctahedronGeometry(0.17), 0xffffff)]), kit.glow, 8 * SPARKS, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const s = popScale(d.age, e.life, 0.2, 0.3);
      const rx = -Math.cos(p.yaw);
      const rz = Math.sin(p.yaw);
      // Mains tendues de chaque côté, tant qu'il reste des poignées à donner.
      if (e.b < I.SIG_POIGNEES_MAX)
        for (let w = -1; w <= 1; w += 2) {
          const out = 1.25 + Math.sin(d.time * 5 + w) * 0.12;
          hands.put(p.x + rx * out * w, p.y + 1.05 + Math.sin(d.time * 10 + w) * 0.1, p.z + rz * out * w, Math.atan2(rx * w, rz * w), s * 0.9);
        }
      // Poignée : deux mains se serrent au-dessus de l'épaule droite, à l'écart de la pastille et de la bulle du pilote.
      const t = d.age - e.c;
      if (e.b === 0 || t > I.SIG_POIGNEES_FX_TIME) return;
      const k = popScale(t, I.SIG_POIGNEES_FX_TIME, 0.12, 0.2);
      const shake = Math.sin(t * 28) * 0.14;
      for (let w = -1; w <= 1; w += 2) hands.put(p.x + rx * (AWAY + 0.8 * k * w), p.y + 2.1 + shake, p.z + rz * (AWAY + 0.8 * k * w), Math.atan2(-rx * w, -rz * w), k * 1.5);
      for (let i = 0; i < SPARKS; i++) {
        const a = (i / SPARKS) * Math.PI * 2;
        const r = 0.6 + clamp01(t / I.SIG_POIGNEES_FX_TIME) * 1.1;
        sparks.put(p.x + rx * (AWAY + Math.cos(a) * r), p.y + 2.1 + Math.sin(a) * r, p.z + rz * (AWAY + Math.cos(a) * r), p.yaw, k);
        sparks.tint(i % 2 ? 0x7ed957 : 0xff5b4d, k);
      }
    };
  },
};
