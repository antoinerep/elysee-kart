/**
 * De Gaulle — Prendre de la hauteur : 2 s au-dessus des pièges, des tirs et des karts.
 * Le vol plané de `physics/Kart` n'existe qu'au départ d'un tremplin « vol » (`armGlide`) : ici le kart est soulevé à
 * l'affichage et protégé (`soar`), et sa physique reste au sol. Aucun risque de sortie de piste.
 */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { merge, part, popScale, type Part } from './geo';
import type { PowerDef } from './types';

const PUFFS = 5;

/** Grande aile ivoire, emplanture à l'origine, pointe vers +X (`w` = 1) ou −X (−1), plumes vers −Z ; liseré bleu et rouge. */
function wing(w: number): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let i = 0; i < 6; i++) {
    const x = 0.3 + i * 0.36;
    const len = 1.25 - i * 0.13;
    parts.push(part(new THREE.SphereGeometry(0.5, 8, 5).scale(0.42, 0.1, len), i % 2 ? 0xffffff : 0xf1ecdc, w * x, i * 0.02, -len * 0.32, 0, -w * i * 0.07));
  }
  parts.push(part(new THREE.CylinderGeometry(0.07, 0.11, 2.2, 6), 0x2b4a9b, w * 1.1, 0.06, 0.16, 0, 0, Math.PI / 2), part(new THREE.SphereGeometry(0.13, 8, 6), 0xd22f3f, w * 2.24, 0.06, 0.16));
  return merge(parts);
}

const height = (age: number, life: number): number => I.SIG_HAUTEUR_LIFT * popScale(age, life, 0.4, 0.4);

export const degaulle: PowerDef = {
  id: 'degaulle',
  fire(h, r) {
    h.spawn(r, 'degaulle', I.SIG_HAUTEUR_TIME);
    h.soar(r, I.SIG_HAUTEUR_TIME);
    r.kart.applyBoost(I.SIG_HAUTEUR_TIME, I.SIG_HAUTEUR_MULT, { ignoreOffroad: true });
    return { active: I.SIG_HAUTEUR_TIME };
  },
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (!me || me.finished || h.ctx.isOut?.(me.id)) {
      e.active = false;
      return;
    }
    const left = e.life - e.age;
    h.soar(me, left);
    h.lift(me, height(e.age, e.life));
    me.kart.flyOver?.(left);
    // L'instantané réseau ne dit pas que ce boost ignore l'herbe : l'invité le relance à l'identique, une fois.
    if (!e.remote || e.mask) return;
    e.mask = 1;
    me.kart.applyBoost(left, I.SIG_HAUTEUR_MULT, { ignoreOffroad: true });
  },
  view(kit) {
    const left = kit.batch('hauteurWingL', wing(1), kit.toon, 8);
    const right = kit.batch('hauteurWingR', wing(-1), kit.toon, 8);
    const puffs = kit.batch('hauteurPuffs', merge([part(new THREE.SphereGeometry(0.5, 8, 6).scale(1.3, 0.6, 1), 0xffffff)]), kit.toon, 8 * PUFFS);
    return (e, d) => {
      const p = d.pose(e.ownerId);
      if (!p) return;
      const s = popScale(d.age, e.life, 0.2, 0.3);
      const y = p.y + height(d.age, e.life);
      const fx = Math.sin(p.yaw);
      const fz = Math.cos(p.yaw);
      // Ailes relevées et inclinées vers l'arrière : le dessus se voit depuis la caméra de poursuite.
      const flap = 0.5 + Math.sin(d.time * 6) * 0.2;
      const k = s * 1.15;
      left.put(p.x + fz * 0.55, y + 0.75, p.z - fx * 0.55, p.yaw, k, k, k, -0.45, flap);
      right.put(p.x - fz * 0.55, y + 0.75, p.z + fx * 0.55, p.yaw, k, k, k, -0.45, -flap);
      // Petits nuages laissés sous le kart.
      for (let i = 0; i < PUFFS; i++) {
        const u = (d.age * 1.3 + i / PUFFS) % 1;
        const side = (i % 2 ? 0.6 : -0.6) * (1 + u);
        puffs.put(p.x - fx * u * 3 - fz * side, y - 0.25 - u * 0.5, p.z - fz * u * 3 + fx * side, p.yaw, Math.max(0.01, s * 0.75 * (1 - u)));
      }
    };
  },
};
