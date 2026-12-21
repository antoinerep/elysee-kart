/** Fonctions pures du mode tactile (testées dans tests/unit/mobile.test.ts). */
import type { TrickKind } from '../core/types';

const clamp1 = (v: number): number => (v < -1 ? -1 : v > 1 ? 1 : v);

/**
 * Déplacement horizontal du doigt (px) → braquage [-1, 1] : normalisé par le rayon, zone morte
 * (fraction du rayon) puis courbe exponentielle (précision au centre). Continu en sortie de zone morte.
 */
export function joystickToSteer(dx: number, radius: number, deadzone: number, expo = 1): number {
  if (radius <= 0) return 0;
  const x = clamp1(dx / radius);
  const mag = Math.abs(x);
  if (mag <= deadzone) return 0;
  const n = Math.min(1, (mag - deadzone) / (1 - deadzone));
  return Math.sign(x) * Math.pow(n, expo);
}

/** Glissé (dx, dy en px écran, y vers le bas) → figure, ou null si trop court. */
export function swipeToTrick(dx: number, dy: number, minDist: number): TrickKind | null {
  if (Math.hypot(dx, dy) < minDist) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'rollLeft' : 'rollRight';
  return dy < 0 ? 'frontflip' : 'backflip';
}

/**
 * Angle de « volant » (degrés, + = vers la droite) d'un téléphone en paysage à partir de DeviceOrientation.
 * L'axe « droite » de l'écran vaut −y (angle 90) ou +y (angle 270) du repère appareil ; la verticale vue par
 * l'appareil est (−sinγ·cosβ, sinβ, cosγ·cosβ) ⇒ l'inclinaison de l'axe droite de l'écran = asin(±sinβ).
 * Fonctionne téléphone tenu à plat comme debout. En portrait : asin(sinγ·cosβ).
 */
export function landscapeTiltDeg(beta: number, gamma: number, screenAngle: number): number {
  const d2r = Math.PI / 180;
  const a = ((screenAngle % 360) + 360) % 360;
  let s: number;
  if (a === 90) s = Math.sin(beta * d2r);
  else if (a === 270) s = -Math.sin(beta * d2r);
  else if (a === 180) s = -Math.sin(gamma * d2r) * Math.cos(beta * d2r);
  else s = Math.sin(gamma * d2r) * Math.cos(beta * d2r);
  return Math.asin(clamp1(s)) / d2r;
}

/**
 * Angle de l'écran (0, 90, 180, 270) : `screen.orientation.angle` (iOS ≥ 16.4, Android), sinon l'ancien
 * `window.orientation` d'iOS (0, 90, -90, 180 ; -90 ≡ 270). Sans ces deux valeurs : portrait (0).
 */
export function resolveScreenAngle(orientationAngle: number | undefined | null, windowOrientation: number | undefined | null): number {
  const raw = typeof orientationAngle === 'number' ? orientationAngle : typeof windowOrientation === 'number' ? windowOrientation : 0;
  return ((Math.round(raw / 90) * 90) % 360 + 360) % 360;
}

/**
 * Inclinaison (degrés, relative au neutre calibré) → braquage [-1, 1] : zone morte, normalisation par
 * l'angle max, puis courbe exponentielle (`expo` > 1 = plus fin autour du neutre).
 */
export function tiltToSteer(tiltDeg: number, maxDeg: number, deadzoneDeg: number, expo = 1): number {
  const m = Math.abs(tiltDeg);
  if (m <= deadzoneDeg || maxDeg <= deadzoneDeg) return 0;
  const n = Math.min(1, (m - deadzoneDeg) / (maxDeg - deadzoneDeg));
  return Math.sign(tiltDeg) * Math.pow(n, expo);
}

/**
 * Exposant effectif de la courbe de direction pour une sensibilité donnée (1 = 100 %) :
 * `baseExpo / sens` borné à [min, max]. Plus sensible ⇒ courbe plus droite ; la butée reste à 1.
 */
export function steerExpo(baseExpo: number, sens: number, min: number, max: number): number {
  const e = sens > 0 ? baseExpo / sens : max;
  return e < min ? min : e > max ? max : e;
}

/**
 * Limiteur de vitesse du braquage (sans allocation) : s'éloigner du centre à `riseRate` /s au plus,
 * revenir vers le centre (ou changer de côté) à `returnRate` /s. Atteint exactement la cible.
 */
export function slewSteer(current: number, target: number, dt: number, riseRate: number, returnRate: number): number {
  const delta = target - current;
  if (delta === 0 || dt <= 0) return dt <= 0 ? current : target;
  // Éloignement du centre = même signe (ou départ de 0) et amplitude croissante.
  const away = target * current >= 0 && Math.abs(target) > Math.abs(current);
  const step = (away ? riseRate : returnRate) * dt;
  if (Math.abs(delta) <= step) return target;
  if (away) return current + Math.sign(delta) * step;
  // Retour : on ne dépasse pas le centre avec le taux rapide si la cible est de l'autre côté.
  const next = current + Math.sign(delta) * step;
  return target * current < 0 && next * current < 0 ? 0 : next;
}

/** Accélération automatique : plein gaz en course, sauf frein tenu ; rien pendant le compte à rebours (pas de calage). */
export function autoThrottle(enabled: boolean, phase: 'countdown' | 'racing' | 'finished' | null, braking: boolean): number {
  if (!enabled || braking) return 0;
  return phase === 'racing' ? 1 : 0;
}
