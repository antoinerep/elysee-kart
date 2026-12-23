/** Hue — La Mutation : pendant 6 s, son kart roule avec les qualités du kart classé juste devant lui. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { merge, part, popScale } from './geo';
import type { PowerDef } from './types';
import type { RaceContext, RacerState } from '../../core/types';

/** Kart classé juste devant ; en tête : le deuxième. Null : personne d'autre en course. */
export function mutationModel(ctx: RaceContext, r: RacerState): RacerState | null {
  const want = r.rank > 1 ? r.rank - 1 : 2;
  const racers = ctx.racers;
  for (let i = 0; i < racers.length; i++) if (racers[i] !== r && racers[i].rank === want) return racers[i];
  return null;
}

/** Aile de papillon du côté +X, charnière à l'origine, à plat dans le plan XY (blanc, à teinter). */
function wing(): THREE.BufferGeometry {
  const disc = (r: number, sx: number, sy: number, x: number, y: number, z: number, c: number): ReturnType<typeof part> => part(new THREE.CylinderGeometry(r, r, 0.06, 18).rotateX(Math.PI / 2).scale(sx, sy, 1), c, x, y, z);
  return merge([
    disc(0.85, 1.15, 1, 0.98, 0.62, 0, 0xffffff),
    disc(0.6, 1.05, 1, 0.75, -0.45, 0, 0xe2e2e2),
    disc(0.4, 1.1, 1, 1.12, 0.72, -0.03, 0x3a2430),
    disc(0.26, 1.1, 1, 1.12, 0.72, -0.05, 0xffd9a0),
    disc(0.22, 1.1, 1, 0.86, -0.5, -0.04, 0xffd9a0),
    disc(0.4, 1.1, 1, 1.12, 0.72, 0.03, 0x3a2430),
    disc(0.26, 1.1, 1, 1.12, 0.72, 0.05, 0xffd9a0),
  ]);
}

export const hue: PowerDef = {
  id: 'hue',
  fire(h, r) {
    const e = h.spawn(r, 'hue', I.SIG_MUTATION_TIME);
    const m = mutationModel(h.ctx, r);
    if (m) e.targetId = m.id;
    r.kart.applyBoost(I.SIG_MUTATION_BOOST_TIME, I.SIG_MUTATION_BOOST_MULT);
    return { active: I.SIG_MUTATION_TIME };
  },
  step(h, e, dt) {
    const me = h.racer(e.ownerId);
    // Relais : le témoin passé, le nouveau pilote garde ses propres qualités (`setStats` les a déjà posées).
    if (!me || me.finished || h.ctx.isOut?.(me.id) || me.character.signature.id !== 'hue') {
      me?.kart.restoreStats?.();
      e.active = false;
      return;
    }
    if (e.mask === 0) {
      e.mask = 1;
      // Qualités lues une fois, au déclenchement : elles ne changent plus si le modèle est dépassé.
      const m = h.racer(e.targetId);
      if (m) me.kart.mimicStats?.(m.character.stats, e.life - e.age);
    }
    if (e.age + dt >= e.life) me.kart.restoreStats?.();
  },
  view(kit) {
    const right = kit.batch('mutationWingsR', wing(), kit.toon, 8, true);
    const left = kit.batch('mutationWingsL', wing().rotateY(Math.PI), kit.toon, 8, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      const s = popScale(d.age, e.life, 0.35, 0.4);
      const flap = 0.35 + Math.sin(d.time * 7) * 0.3;
      const x = p.x - fx * 1.25;
      const y = p.y + 0.95;
      const z = p.z - fz * 1.25;
      // Charnières de part et d'autre du kart : le pilote reste visible entre les deux ailes.
      const gap = 0.75;
      right.put(x + fz * gap, y, z - fx * gap, p.yaw + flap, s * 0.95);
      right.tint(0xff8a5c);
      left.put(x - fz * gap, y, z + fx * gap, p.yaw - flap, s * 0.95);
      left.tint(0xff8a5c);
    };
  },
};
