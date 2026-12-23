/** Bardella — Selfie-flash : un téléphone géant se lève au-dessus du kart et éblouit les rivaux dans un cône devant. */
import * as THREE from 'three';
import * as I from '../itemTuning';
import { box, merge, part, popScale, sector } from './geo';
import { TOUCH_APPLIED, type PowerDef } from './types';

const HALF = (I.SIG_SELFIE_HALF_ANGLE * Math.PI) / 180;
const COS = Math.cos(HALF);
/** Décalage du téléphone vers la droite (m). */
const PHONE_SIDE = 1.5;
const PHONE = 0;
const DAZZLED = 1;
/** Éclats autour de la tête d'un pilote ébloui. */
const SPARKS = 4;

function phone(): THREE.BufferGeometry {
  // Écran côté pilote (−Z), objectif et flash vers l'avant (+Z), perche en dessous.
  return merge([
    box(0.95, 1.65, 0.12, 0x20242e, 0, 0.9, 0),
    box(0.82, 1.42, 0.02, 0x6fc3ff, 0, 0.92, -0.065),
    // Cadre de prise de vue et silhouette de kart sur l'écran.
    box(0.22, 0.04, 0.03, 0xffffff, -0.24, 1.5, -0.075),
    box(0.04, 0.22, 0.03, 0xffffff, -0.34, 1.41, -0.075),
    box(0.22, 0.04, 0.03, 0xffffff, 0.24, 0.36, -0.075),
    box(0.04, 0.22, 0.03, 0xffffff, 0.34, 0.45, -0.075),
    box(0.4, 0.18, 0.03, 0x1b3f94, 0, 0.72, -0.075),
    part(new THREE.SphereGeometry(0.15, 8, 6).scale(1, 1, 0.2), 0xffd9b0, 0, 0.95, -0.075),
    part(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10), 0x0b0d12, -0.25, 1.45, 0.08, Math.PI / 2),
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8), 0xffffff, 0.1, 1.45, 0.08, Math.PI / 2),
    part(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), 0xd0d4dd, 0, -0.35, -0.3, -0.5),
  ]);
}

/** Éclat à quatre branches (deux losanges croisés). */
function spark(): THREE.BufferGeometry {
  return merge([
    part(new THREE.OctahedronGeometry(1, 0).scale(0.22, 1, 0.22), 0xffffff),
    part(new THREE.OctahedronGeometry(1, 0).scale(1, 0.22, 0.22), 0xffffff),
  ]);
}

export const bardella: PowerDef = {
  id: 'bardella',
  fire(h, r) {
    const flash = h.spawn(r, 'bardella', I.SIG_SELFIE_FX_TIME);
    const k = r.kart;
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    for (const o of h.ctx.racers) {
      if (o === r) continue;
      const dx = o.kart.position.x - k.position.x;
      const dz = o.kart.position.z - k.position.z;
      const d = Math.hypot(dx, dz);
      if (d > I.SIG_SELFIE_RANGE || d < 1e-3 || (dx * fx + dz * fz) / d < COS || Math.abs(o.kart.position.y - k.position.y) > 6) continue;
      if (h.touch(flash, o, { label: 'Selfie-flash !', effect: { kind: 'dazzle', duration: I.SIG_SELFIE_DAZZLE } }) !== TOUCH_APPLIED) continue;
      h.dazzle(o, I.SIG_SELFIE_DAZZLE);
      const e = h.spawn(r, 'bardella', I.SIG_SELFIE_DAZZLE);
      e.part = DAZZLED;
      e.targetId = o.id;
    }
    return { active: I.SIG_SELFIE_FX_TIME };
  },
  view(kit) {
    const phones = kit.batch('selfiePhones', phone(), kit.toon, 8);
    const beams = kit.batch('selfieBeams', sector(HALF, 0, 0xffffff, 0x1c2230), kit.glow, 8, true);
    const sparks = kit.batch('selfieSparks', spark(), kit.glow, 8 * SPARKS + 8, true);
    return (e, d) => {
      if (e.part === PHONE) {
        const p = d.pose(e.ownerId);
        if (!p) return;
        const fx = Math.sin(p.yaw);
        const fz = Math.cos(p.yaw);
        // Téléphone tenu à bout de bras, sur la droite : il ne cache pas la route au pilote.
        const x = p.x + fx * 0.5 - fz * PHONE_SIDE;
        const z = p.z + fz * 0.5 + fx * PHONE_SIDE;
        phones.put(x, p.y + 1.1, z, p.yaw, 0.7 * popScale(d.age, e.life, 0.08, 0.15));
        // Un seul éclair : montée immédiate puis extinction continue (aucun clignotement).
        const k = Math.max(0, 1 - d.age / e.life);
        beams.put(p.x + fx, p.y + 0.3, p.z + fz, p.yaw, I.SIG_SELFIE_RANGE);
        beams.tint(0xfff4c4, k * 0.75);
        sparks.put(x + fx * 0.2, p.y + 2.1, z + fz * 0.2, p.yaw, 0.3 + 1.1 * k);
        sparks.tint(0xffffff, k);
        return;
      }
      const p = d.pose(e.targetId);
      if (!p) return;
      const s = 0.34 * popScale(d.age, e.life, 0.1, 0.3);
      for (let i = 0; i < SPARKS; i++) {
        const a = d.time * 3 + (i / SPARKS) * Math.PI * 2;
        sparks.put(p.x + Math.cos(a) * 0.95, p.y + 1.75 + Math.sin(a * 2) * 0.12, p.z + Math.sin(a) * 0.95, d.time * 2, s);
        sparks.tint(0xfff1a8, 1);
      }
    };
  },
};
