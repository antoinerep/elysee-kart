/**
 * Réglages du mode mobile (contrôles tactiles, gyroscope, vibrations, qualité).
 * Ce sont des constantes d'ergonomie d'entrée (comme la deadzone manette d'`Input.ts`), pas de gameplay :
 * la physique reste pilotée par `physics/tuning.ts`. Documentées dans DESIGN.md §13.
 */

/**
 * Rayon (px CSS) du joystick virtuel : déplacement du doigt pour un braquage maximal (fin de course).
 * 70 → 80 : à 70 px le pouce atteignait trop vite la butée (braquage plein quasi permanent). Lié à la taille
 * de `.mk-stick-base` dans mobile.css (diamètre = 2 × rayon).
 */
export const JOYSTICK_RADIUS = 80;
/** Zone morte du joystick (fraction du rayon). */
export const JOYSTICK_DEADZONE = 0.12;
/**
 * Exposant de la courbe de réponse à sensibilité 100 % (>1 = petit mouvement → petit braquage).
 * Effectif = JOYSTICK_EXPO / sensibilité, borné à [STEER_EXPO_MIN, STEER_EXPO_MAX] : la butée donne
 * toujours le braquage plein, la sensibilité ne change que la douceur autour du centre.
 * 1,35 puis 1,7 : encore trop vif au pouce. À 2,5, la mi-course donne ~12 % de braquage (24 % avant) et les
 * trois quarts ~43 % (57 % avant). L'ancien 1,7 correspond à la sensibilité 150 % de cette échelle.
 */
export const JOYSTICK_EXPO = 2.5;
export const STEER_EXPO_MIN = 1;
export const STEER_EXPO_MAX = 3.8;

/**
 * Montée limitée du braquage au joystick (unités de braquage / s, × sensibilité) : 0 → plein en ~0,36 s à 100 %,
 * comme le clavier lissé par le kart, au lieu d'un saut instantané quand le pouce part en butée.
 * Le retour vers le centre (relâcher, contre-braquer) est plus rapide pour rester réactif.
 */
export const TOUCH_STEER_RISE_RATE = 2.8;
export const TOUCH_STEER_RETURN_RATE = 7;
/** Mêmes limites quand c'est le gyroscope qui dirige (× sensibilité du gyroscope ; il a déjà son lissage, GYRO_SMOOTH_TAU). */
export const GYRO_STEER_RISE_RATE = 3.5;
export const GYRO_STEER_RETURN_RATE = 9;

/** Sensibilité de la direction tactile (multiplicateur) : réglage de la pause, par pas, et valeur par défaut. */
export const STEER_SENS_STEPS: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5];
export const STEER_SENS_DEFAULT = 1;
/** Sensibilité du gyroscope (multiplicateur : angle de braquage max = GYRO_MAX_DEG / sensibilité). */
export const GYRO_SENS_STEPS: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5];
export const GYRO_SENS_DEFAULT = 1;
/** Au-delà de ce rayon (multiple de JOYSTICK_RADIUS), la base du joystick suit le doigt (joystick « flottant »). */
export const JOYSTICK_FOLLOW = 1.4;

/** Distance minimale (px CSS) d'un glissé sur la zone droite pour déclencher une figure en l'air. */
export const SWIPE_MIN_DIST = 36;
/** Durée maximale (s) d'un glissé de figure. */
export const SWIPE_MAX_TIME = 0.45;

/**
 * Gyroscope : inclinaison (degrés) pour un braquage maximal à sensibilité 100 %, et zone morte (degrés).
 * Anciennes valeurs 28° / 2,5°, réponse linéaire et lissage 0,06 s : trop nerveux.
 */
export const GYRO_MAX_DEG = 32;
export const GYRO_DEADZONE_DEG = 3;
/**
 * Exposant de la courbe de réponse du gyroscope (petite inclinaison → petit braquage).
 * 1,4 → 2 : la mi-inclinaison (16°) donne ~20 % de braquage au lieu de 32 % ; plein braquage inchangé à 32°.
 */
export const GYRO_EXPO = 2;
/** Lissage exponentiel du gyroscope (constante de temps, s) : filtre les tremblements de la main. */
export const GYRO_SMOOTH_TAU = 0.12;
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

/** Rappel du texte saisi : au-delà de cette hauteur masquée (px CSS), le clavier est considéré ouvert (≠ barre du navigateur). */
export const KEYBOARD_MIN_PX = 90;
/** Rafraîchissement de secours (ms) de la bande tant qu'un champ a le focus (tous les navigateurs n'émettent pas `visualViewport.resize`). */
export const TEXT_ECHO_POLL_MS = 250;

/** Écran allumé en course : délai (s) avant un nouvel essai si le navigateur refuse (économie d'énergie). */
export const WAKE_LOCK_RETRY_S = 10;
/** Retour sur l'onglet : délai (ms) avant de vérifier que l'horloge audio avance vraiment (WebKit). */
export const AUDIO_STALL_CHECK_MS = 400;
/** Durée d'affichage (ms) de l'astuce iOS « bouton silencieux ». */
export const SILENT_TIP_MS = 7000;

/** Taille des boutons (multiplicateur : petits / normaux / grands) ; bornée par la hauteur de l'écran (`--u`, layout.css). */
export const BTN_SIZE_STEPS: readonly number[] = [0.85, 1, 1.15];
export const BTN_SIZE_DEFAULT = 1;
/** Hauteur des boutons au-dessus du bas de l'écran (px CSS en plus de la marge) : basse / moyenne / haute. */
export const BTN_UP_STEPS: readonly number[] = [0, 14, 28];
export const BTN_UP_DEFAULT = 0;
