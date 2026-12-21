/**
 * Réglages du mode mobile (contrôles tactiles, gyroscope, vibrations, qualité).
 * Ce sont des constantes d'ergonomie d'entrée (comme la deadzone manette d'`Input.ts`), pas de gameplay :
 * la physique reste pilotée par `physics/tuning.ts`. Documentées dans DESIGN.md §13.
 */

/** Rayon (px CSS) du joystick virtuel : déplacement du doigt pour un braquage maximal. */
export const JOYSTICK_RADIUS = 70;
/** Zone morte du joystick (fraction du rayon). */
export const JOYSTICK_DEADZONE = 0.12;
/** Exposant de la courbe de réponse (>1 = plus précis autour du centre). */
export const JOYSTICK_EXPO = 1.35;
/** Au-delà de ce rayon (multiple de JOYSTICK_RADIUS), la base du joystick suit le doigt (joystick « flottant »). */
export const JOYSTICK_FOLLOW = 1.4;

/** Distance minimale (px CSS) d'un glissé sur la zone droite pour déclencher une figure en l'air. */
export const SWIPE_MIN_DIST = 36;
/** Durée maximale (s) d'un glissé de figure. */
export const SWIPE_MAX_TIME = 0.45;

/** Gyroscope : inclinaison (degrés) pour un braquage maximal, et zone morte (degrés). */
export const GYRO_MAX_DEG = 28;
export const GYRO_DEADZONE_DEG = 2.5;
/** Lissage exponentiel du gyroscope (constante de temps, s). */
export const GYRO_SMOOTH_TAU = 0.06;
/** Gyroscope activé mais aucun événement `deviceorientation` reçu après ce délai (s) ⇒ « gyroscope muet » (permission iOS manquante…). */
export const GYRO_NO_DATA_S = 1.5;

/** Vibrations (ms) : mini-turbo (par niveau 1..3) et touché. */
export const VIBRATE_MINITURBO_MS: readonly number[] = [0, 15, 25, 40];
export const VIBRATE_HIT_MS = 90;

/** Qualité mobile. */
export const MOBILE_MAX_PIXEL_RATIO = 1.5;
export const MOBILE_LOW_PIXEL_RATIO = 1;
export const MOBILE_SHADOW_MAP = 1024;
export const MOBILE_PARTICLE_SCALE = 0.5;
/** Distance de rendu max (m) : la caméra coupe un peu au-delà du brouillard. */
export const MOBILE_FAR_MARGIN = 20;
export const MOBILE_MAX_FAR = 420;
/** Dégradation automatique : FPS moyen sous ce seuil pendant AUTO_LOW_DELAY s ⇒ préréglage « low ». */
export const AUTO_LOW_FPS = 40;
export const AUTO_LOW_DELAY = 4;
