/** Besancenot — Tournée du facteur : un objet livré à l'instant ; emplacement déjà pris, un petit boost. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, clamp01, merge, part, popScale, type Part } from './geo';
import type { PowerDef } from './types';

const PARCEL = 0;
const BOOST = 1;
const LETTERS = 5;

/** Grosse enveloppe crème : rabat en V, cachet rouge. Face vers −Z (la caméra), centrée. */
function envelope(): THREE.BufferGeometry {
  const paper = 0xfff4dc;
  const fold = 0xcdb98f;
  const parts: Part[] = [box(1.5, 1, 0.12, paper), box(1.56, 0.07, 0.14, fold, 0, 0.5, 0), box(1.56, 0.07, 0.14, fold, 0, -0.5, 0)];
  for (const s of [-1, 1]) {
    parts.push(box(0.07, 1.06, 0.14, fold, s * 0.76, 0, 0));
    for (const f of [-1, 1]) parts.push(box(0.9, 0.06, 0.04, fold, s * 0.37, 0.18, f * 0.08, 0, 0, s * 0.72));
  }
  for (const f of [-1, 1]) parts.push(part(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 12), 0xd7263d, 0, -0.1, f * 0.09, Math.PI / 2));
  return merge(parts);
}

export const besancenot: PowerDef = {
  id: 'besancenot',
  fire(h, r) {
    const e = h.spawn(r, 'besancenot', I.SIG_TOURNEE_FX_TIME);
    if (h.deliver(r)) return { active: I.SIG_TOURNEE_FX_TIME };
    e.part = BOOST;
    r.kart.applyBoost(I.SIG_TOURNEE_BOOST_TIME, I.SIG_TOURNEE_BOOST_MULT);
    return { active: I.SIG_TOURNEE_FX_TIME, label: 'Tournée du facteur : petit boost !' };
  },
  view(kit) {
    const mail = kit.batch('tourneeMail', envelope(), kit.toon, 8 * LETTERS);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      if (e.part === PARCEL) {
        // Une grande enveloppe tombe du ciel, tourne sur elle-même et entre dans le kart.
        const u = clamp01(d.age / (e.life * 0.75));
        const s = 1.35 * popScale(d.age, e.life, 0.1, 0.3) * (1 - 0.35 * u);
        mail.put(p.x + fx * (1 - u) * 1.4, p.y + 1.7 + 2.2 * (1 - u) * (1 - u), p.z + fz * (1 - u) * 1.4, p.yaw + u * Math.PI * 2, s, s, s, 0, Math.sin(d.age * 10) * 0.12);
        return;
      }
      // Pas de place : le courrier s'envole derrière lui.
      for (let i = 0; i < LETTERS; i++) {
        const t = clamp01((d.age - i * 0.09) / 0.6);
        if (t <= 0 || t >= 1) continue;
        const side = ((i % 3) - 1) * (0.5 + t * 1.1);
        const back = 1.4 + t * 3.4;
        mail.put(p.x - fx * back - fz * side, p.y + 0.9 + Math.sin(t * Math.PI) * 0.9, p.z - fz * back + fx * side, p.yaw + t * 5 + i, 0.5 * (1 - t * 0.6), undefined, undefined, t * 4, i);
      }
    };
  },
};
