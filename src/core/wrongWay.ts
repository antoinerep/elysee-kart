/**
 * Détection du sens inverse (retour PO « prévenir le joueur quand il est à l'envers ») — logique pure, sans
 * allocation, testable en Node. Appelée par le RaceManager à chaque pas fixe pour chaque concurrent.
 *
 * - Entrée : cos(cap, tangente de la ligne centrale) < WRONG_WAY_DOT, kart au sol, vitesse avant
 *   > WRONG_WAY_MIN_SPEED, pendant WRONG_WAY_DELAY s (un bref retour dans le bon sens décompte au lieu de remettre à 0).
 * - Sortie (hystérésis) : cos > WRONG_WAY_CLEAR_DOT pendant WRONG_WAY_CLEAR_TIME s (même à l'arrêt).
 * - Gelé (aucun décompte) en l'air, pendant une figure ou une culbute ; remis à zéro pendant un respawn.
 */
import * as T from '../physics/tuning';

export interface WrongWayState {
  /** Alerte active. */
  on: boolean;
  /** Durée (s) depuis le début de l'alerte (0 hors alerte). */
  time: number;
  /** Accumulateur de la transition en cours (entrée ou sortie). */
  acc: number;
}

export function createWrongWayState(): WrongWayState {
  return { on: false, time: 0, acc: 0 };
}

export function resetWrongWay(s: WrongWayState): void {
  s.on = false;
  s.time = 0;
  s.acc = 0;
}

/**
 * Un pas de détection.
 * @param dot cos(cap du kart, sens de la course) — produit scalaire des deux vecteurs unitaires horizontaux.
 * @param speed vitesse vers l'avant du kart (m/s, négative en marche arrière).
 * @param frozen kart en l'air / en figure / en culbute : l'état est conservé tel quel.
 * @param respawning replacement en cours : l'état est effacé.
 */
export function updateWrongWay(s: WrongWayState, dt: number, dot: number, speed: number, frozen: boolean, respawning: boolean): boolean {
  if (respawning) {
    resetWrongWay(s);
    return false;
  }
  if (s.on) s.time += dt;
  if (frozen) return s.on;
  if (!s.on) {
    const bad = dot < T.WRONG_WAY_DOT && speed > T.WRONG_WAY_MIN_SPEED;
    s.acc = bad ? s.acc + dt : Math.max(0, s.acc - dt);
    if (s.acc >= T.WRONG_WAY_DELAY) {
      s.on = true;
      s.time = 0;
      s.acc = 0;
    }
  } else {
    const good = dot > T.WRONG_WAY_CLEAR_DOT;
    s.acc = good ? s.acc + dt : 0;
    if (s.acc >= T.WRONG_WAY_CLEAR_TIME) resetWrongWay(s);
  }
  return s.on;
}
