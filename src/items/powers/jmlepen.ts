/** Jean-Marie Le Pen — Encore candidat ! : pendant 8 s, à la fin du premier coup reçu, il reprend sa vitesse d'avant. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, merge, part, popScale } from './geo';
import type { PowerDef, PowerEntity } from './types';
import type { KartControl } from '../../core/types';

/** `e.mask` : attend un coup, coup en cours, vitesse rendue. */
const WAIT = 0;
const HIT = 1;
const BACK = 2;

/** Vitesse actuelle sans l'apport d'un boost. */
function cruise(k: KartControl): number {
  return k.boosting ? Math.min(k.speed, k.maxSpeed / Math.max(1, k.boostMult ?? 1)) : k.speed;
}

function finish(e: PowerEntity): void {
  e.mask = BACK;
  e.life = Math.min(e.life, e.age + I.SIG_ENCORE_FX_TIME);
}

/** Boomerang à plat : deux bras ambre, bouts crème. */
function boomerang(): THREE.BufferGeometry {
  const A = 0.95;
  const arm = (s: number): ReturnType<typeof part>[] => [box(0.78, 0.09, 0.26, 0xf28c28, s * Math.sin(A) * 0.36, 0, -Math.cos(A) * 0.36, 0, s * (Math.PI / 2 - A), 0), box(0.2, 0.1, 0.27, 0xffe9c9, s * Math.sin(A) * 0.72, 0, -Math.cos(A) * 0.72, 0, s * (Math.PI / 2 - A), 0)];
  return merge([...arm(-1), ...arm(1), part(new THREE.CylinderGeometry(0.15, 0.15, 0.095, 10), 0xf28c28)]);
}

export const jmlepen: PowerDef = {
  id: 'jmlepen',
  fire(h, r) {
    const e = h.spawn(r, 'jmlepen', I.SIG_ENCORE_TIME + I.SIG_ENCORE_TAIL);
    e.a = cruise(r.kart);
    // Déjà ralenti au déclenchement : ce coup-là ne compte pas.
    e.c = (r.kart.slowTime ?? 0) > 0 ? 1 : 0;
    return { active: I.SIG_ENCORE_TIME };
  },
  // Même suivi chez l'invité, qui prédit la relance de son kart ; le boost final lui vient de l'hôte.
  step(h, e, dt) {
    const me = h.racer(e.ownerId);
    // Relais : le témoin passé, le nouveau pilote n'en profite pas.
    if (!me || me.finished || h.ctx.isOut?.(me.id) || me.character.signature.id !== 'jmlepen') {
      e.active = false;
      return;
    }
    if (e.mask === BACK) return;
    const k = me.kart;
    const slowed = (k.slowTime ?? 0) > 0;
    // La Motion de Censure n'est ni effacée ni comptée : le pouvoir attend un autre coup.
    if (slowed && k.slowFull) {
      e.mask = WAIT;
      if (e.age >= I.SIG_ENCORE_TIME) e.active = false;
      return;
    }
    if (e.c === 1) {
      if (slowed && !k.disabled) return;
      e.c = 0;
    }
    if (k.disabled || slowed) {
      e.mask = HIT;
      e.b = 0;
      return;
    }
    if (e.mask === HIT) {
      e.b += dt;
      if (e.b < I.SIG_ENCORE_CALM || k.airborne) return;
      finish(e);
      // L'invité relance aussitôt son propre kart (l'hôte fait foi) ; seul l'hôte l'annonce.
      if (k.resumeSpeed?.(e.a) && !e.remote) h.ctx.emit({ type: 'boost', racerId: me.id, label: I.SIG_ENCORE_BACK });
      return;
    }
    e.a = cruise(k);
    if (e.age < I.SIG_ENCORE_TIME) return;
    finish(e);
    if (!e.remote) k.applyBoost(I.SIG_ENCORE_BOOST_TIME, I.SIG_ENCORE_BOOST_MULT);
  },
  view(kit) {
    const boom = kit.batch('encoreBoomerang', boomerang(), kit.toon, 8);
    const trail = kit.batch('encoreTrail', merge([part(new THREE.RingGeometry(0.95, 1, 28, 1, 0, Math.PI * 0.8), 0xffffff, 0, 0, 0, -Math.PI / 2)]), kit.glow, 8, true);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const end = e.mask === BACK ? e.life : Math.max(I.SIG_ENCORE_TIME, d.age + 0.3);
      const s = popScale(d.age, end, 0.25, 0.3);
      // Il tourne au large ; pendant le coup il s'éloigne, puis il revient vers le kart.
      const back = e.mask === BACK ? Math.max(0, (e.life - d.age) / I.SIG_ENCORE_FX_TIME) : 1;
      const r = (e.mask === HIT ? 3 : 2.3) * (0.35 + 0.65 * back);
      const a = d.time * 3.4;
      boom.put(p.x + Math.sin(a) * r, p.y + 0.75, p.z + Math.cos(a) * r, d.time * 15, s * 1.15, s, s * 1.15);
      trail.put(p.x, p.y + 0.72, p.z, a - Math.PI / 2 - Math.PI * 0.8, r);
      trail.tint(0xf28c28, 0.55 * s);
    };
  },
};
