/** Poutou — Photo sans moi : il sort du cadre, plus rien ne le touche (ni pièges, ni tirs, ni ralentissements). Aucun boost. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, merge, popScale } from './geo';
import type { PowerDef } from './types';

/** Cadre doré vide sur ses deux pieds (ouverture de 2,6 m) : le kart vient d'en sortir. */
function frame(): THREE.BufferGeometry {
  const parts = [];
  for (const s of [-1, 1]) {
    parts.push(box(0.26, 2.5, 0.2, 0xd9a93a, s * 1.45, 1.35, 0));
    parts.push(box(0.09, 2.2, 0.24, 0xffe39a, s * 1.33, 1.35, 0));
    parts.push(box(3.16, 0.26, 0.2, 0xd9a93a, 0, 1.35 + s * 1.2, 0));
    parts.push(box(2.7, 0.09, 0.24, 0xffe39a, 0, 1.35 + s * 1.08, 0));
    parts.push(box(0.14, 0.12, 1, 0x8a6420, s * 1.2, 0.06, 0));
  }
  // Silhouette absente : tirets sur le bas du cadre.
  for (let i = -2; i <= 2; i++) parts.push(box(0.26, 0.07, 0.06, 0xffffff, i * 0.45, 0.42, 0));
  return merge(parts);
}

/** Quatre coins de viseur autour du kart. */
function corners(): THREE.BufferGeometry {
  const parts = [];
  for (const x of [-1, 1])
    for (const y of [0, 1]) {
      parts.push(box(0.5, 0.09, 0.09, 0xffffff, x * 1.0, y * 1.7, 0));
      parts.push(box(0.09, 0.5, 0.09, 0xffffff, x * 1.21, y * 1.7 + (y ? -0.2 : 0.2), 0));
    }
  return merge(parts);
}

/** Éclair du flash : deux losanges croisés. */
function flash(): THREE.BufferGeometry {
  return merge([
    { geo: new THREE.OctahedronGeometry(1, 0).scale(0.2, 1, 0.2), color: 0xffffff },
    { geo: new THREE.OctahedronGeometry(1, 0).scale(1, 0.2, 0.2), color: 0xffffff },
  ]);
}

export const poutou: PowerDef = {
  id: 'poutou',
  fire(h, r) {
    h.spawn(r, 'poutou', I.SIG_PHOTO_TIME);
    h.ghost(r, I.SIG_PHOTO_TIME);
    return { active: I.SIG_PHOTO_TIME };
  },
  step(h, e) {
    const me = h.racer(e.ownerId);
    if (me) h.ghost(me, e.life - e.age);
  },
  view(kit) {
    const frames = kit.batch('photoFrames', frame(), kit.toon, 8);
    const finders = kit.batch('photoCorners', corners(), kit.toon, 8);
    const flashes = kit.batch('photoFlashes', flash(), kit.glow, 8, true);
    return (e, d) => {
      frames.put(e.x, e.y, e.z, e.yaw, popScale(d.age, e.life, 0.15, 0.4));
      if (d.age < 0.3) {
        flashes.put(e.x, e.y + 1.4, e.z, e.yaw, 1 + d.age * 8);
        flashes.tint(0xffffff, 1 - d.age / 0.3);
      }
      const p = d.pose(e.ownerId);
      if (!p) return;
      const left = e.life - d.age;
      // Fin proche : le cadre se resserre deux fois, sans clignoter.
      const s = left < I.SIG_PHOTO_WARN ? 1 - 0.18 * Math.sin((1 - left / I.SIG_PHOTO_WARN) * Math.PI * 2) ** 2 : 1;
      finders.put(p.x, p.y + 0.15, p.z, p.yaw, s * popScale(d.age, e.life, 0.15, 0.1));
    };
  },
};
