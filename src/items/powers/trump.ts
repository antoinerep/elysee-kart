/** Trump — Droits de douane : les karts proches lui paient des pièces ; qui n'en a pas ralentit au guichet. Lui part en boost dans tous les cas. */
import * as THREE from 'three';
import type { RacerState } from '../../core/types';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale } from './geo';
import { TOUCH_APPLIED, type PowerDef, type TouchOptions } from './types';

const CALL = 0;
/** Rival qui a payé `a` pièces, ou rival ralenti. */
const PAID = 1;
const STOPPED = 2;
const LABEL = 'Droits de douane !';
const SLOW: TouchOptions = { label: LABEL, effect: { kind: 'slow', duration: I.SIG_TARIFF_SLOW_TIME, mult: I.SIG_TARIFF_SLOW_MULT } };
/** Contact selon le nombre de pièces à payer (indice). */
const TOLL: TouchOptions[] = Array.from({ length: I.SIG_TARIFF_COINS + 1 }, (_, count) => ({ label: LABEL, effect: { kind: 'toll', duration: 0, count } }));
const GOLD = 0xf2bd3a;
const NAVY = 0x1d2a4a;

/** Guichet doré à toit bleu, comptoir et vitre. */
function booth(): THREE.BufferGeometry {
  return merge([
    box(0.62, 0.7, 0.62, GOLD, 0, 0.35, 0),
    box(0.54, 0.5, 0.54, 0xbfe6f5, 0, 0.95, 0),
    box(0.08, 0.5, 0.08, GOLD, -0.27, 0.95, -0.27),
    box(0.08, 0.5, 0.08, GOLD, 0.27, 0.95, -0.27),
    box(0.8, 0.14, 0.8, NAVY, 0, 1.27, 0),
    box(0.5, 0.12, 0.5, GOLD, 0, 1.4, 0),
    box(0.74, 0.08, 0.74, NAVY, 0, 0.7, 0),
  ]);
}

/** Barrière or et bleu, pivot à l'origine, vers +X. */
function arm(): THREE.BufferGeometry {
  const parts = [part(new THREE.CylinderGeometry(0.17, 0.17, 0.2, 10), NAVY, 0, 0, 0, Math.PI / 2)];
  for (let i = 0; i < 6; i++) parts.push(box(0.36, 0.15, 0.1, i % 2 ? NAVY : GOLD, 0.18 + i * 0.36, 0, 0));
  return merge(parts);
}

function coin(): THREE.BufferGeometry {
  return merge([part(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 14), GOLD, 0, 0, 0, Math.PI / 2), part(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 12), 0xffe08a, 0, 0, 0, Math.PI / 2)]);
}

export const trump: PowerDef = {
  id: 'trump',
  fire(h, r) {
    const call = h.spawn(r, 'trump', I.SIG_TARIFF_FX_TIME);
    const p = r.kart.position;
    const { racers, payCoins } = h.ctx;
    let left = I.SIG_TARIFF_MAX;
    let near = false;
    let seen = 0;
    // Du plus proche au plus loin : le plafond de pièces ne dépend pas de l'ordre de la grille.
    for (;;) {
      let o: RacerState | null = null;
      let best: number = I.SIG_TARIFF_RADIUS;
      for (let i = 0; i < racers.length; i++) {
        const c = racers[i];
        if (c === r || seen & (1 << i) || c.kart.boosting) continue;
        const q = c.kart.position;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d > best || Math.abs(q.y - p.y) > 6) continue;
        best = d;
        o = c;
      }
      if (!o) break;
      seen |= 1 << racers.indexOf(o);
      const purse = payCoins ? (o.coins ?? 0) : 0;
      const due = Math.min(I.SIG_TARIFF_COINS, purse, left);
      if (purse > 0 && due === 0) continue; // caisse pleine : il passe
      const res = h.touch(call, o, due > 0 ? TOLL[due] : SLOW);
      if (res > 0) near = true;
      if (res !== TOUCH_APPLIED) continue;
      if (due > 0) left -= payCoins?.(o.id, r.id, due) ?? 0;
      else o.kart.applySlow(I.SIG_TARIFF_SLOW_TIME, I.SIG_TARIFF_SLOW_MULT);
      const e = h.spawn(r, 'trump', I.SIG_TARIFF_FX_TIME);
      e.part = due > 0 ? PAID : STOPPED;
      e.targetId = o.id;
      e.a = due;
    }
    r.kart.applyBoost(I.SIG_TARIFF_BOOST_TIME, I.SIG_TARIFF_BOOST_MULT);
    return { active: near ? I.SIG_TARIFF_FX_TIME : I.SIG_TARIFF_BOOST_TIME };
  },
  step(h, e) {
    // L'invité tient ses propres comptes de pièces (vitesse) : il rejoue le paiement une fois, sans l'annoncer.
    if (!e.remote || e.mask || e.part !== PAID) return;
    e.mask = 1;
    h.ctx.payCoins?.(e.targetId, e.ownerId, e.a, true);
  },
  view(kit) {
    const booths = kit.batch('tariffBooths', booth(), kit.toon, 16);
    const arms = kit.batch('tariffArms', arm(), kit.toon, 16);
    const coins = kit.batch('tariffCoins', coin(), kit.toon, 16);
    const rings = kit.batch('tariffRings', merge([part(new THREE.RingGeometry(0.95, 1, 48), 0xffffff, 0, 0, 0, -Math.PI / 2)]), kit.mark, 8, true);
    return (e, d) => {
      const o = d.pose(e.ownerId);
      if (!o) return;
      if (e.part === CALL) {
        const u = clamp01(d.age / (e.life * 0.6));
        if (u < 1) {
          rings.put(o.x, o.y + 0.12, o.z, 0, 1.5 + (I.SIG_TARIFF_RADIUS - 1.5) * u);
          rings.tint(GOLD);
        }
        return;
      }
      const p = d.pose(e.targetId);
      if (!p) return;
      const s = 1.5 * popScale(d.age, e.life, 0.12, 0.2);
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      // Guichet à droite du nez, barrière en travers ; elle se lève pour qui a payé.
      const bx = p.x + fx * 1.6 - fz * 1.9;
      const bz = p.z + fz * 1.6 + fx * 1.9;
      const open = e.part === PAID ? clamp01((d.age - 0.35) / 0.25) * 1.25 : 0;
      booths.put(bx, p.y, bz, p.yaw, s);
      arms.put(bx + fz * 0.6, p.y + 1.1, bz - fx * 0.6, p.yaw, s, s, s, 0, open);
      if (e.part !== PAID) return;
      for (let i = 0; i < e.a; i++) {
        const u = clamp01((d.age - 0.2 - i * 0.15) / 0.65);
        if (u <= 0 || u >= 1) continue;
        coins.put(p.x + (o.x - p.x) * u, p.y + (o.y - p.y) * u + 1.2 + Math.sin(u * Math.PI) * 2.2, p.z + (o.z - p.z) * u, d.time * 9, 1.6);
      }
    };
  },
};
