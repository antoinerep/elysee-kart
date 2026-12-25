/**
 * Régime de la boucle selon l'écran affiché : à quelle cadence calculer, faut-il simuler, faut-il redessiner la 3D.
 * Une image déjà affichée reste à l'écran sans être redessinée : une scène immobile ne doit rien coûter.
 */

/** Cadence derrière les menus, la pause et les tableaux finals (images par seconde). */
export const CALM_FPS = 30;
/** Sans action pendant ce délai (s), les écrans calmes se figent. */
export const IDLE_FREEZE_S = 60;
/** Après une action ou un changement, on redessine pendant ce délai (s) : le résultat doit se voir. */
export const WAKE_S = 0.35;
/** Mise en pause : le temps que la caméra finisse de se poser (s). */
export const WAKE_PAUSE_S = 0.8;
/** Spectateur (podium, course des derniers) sans action pendant ce délai (s) : 30 images par seconde. */
export const WATCH_CALM_S = 10;
/** Salon en ligne sans action pendant ce délai (s) : l'écran s'assombrit. */
export const LOBBY_REST_S = 20;
/** Manipulation en cours (faire tourner un modèle, régler une photo) : pleine cadence pendant ce délai (s). */
export const HANDLING_S = 2;

export interface LoopState {
  /** Menus sur la course de démo. */
  menu: boolean;
  /** Pause hors ligne (en ligne, la course continue). */
  paused: boolean;
  /** Menu pause ouvert en ligne. */
  onlinePaused: boolean;
  /** Tableau final ou écran de Grand Prix (hors podium). */
  results: boolean;
  /** Le joueur regarde sans piloter : podium, course des derniers en ligne. */
  watching: boolean;
  /** Un panneau recouvre la démo. */
  covered: boolean;
  /** Rien de la 3D n'est visible (écran « Tourne ton téléphone »). */
  obscured: boolean;
  /** Atelier ou mode photo : modèle manipulé à la main. */
  handling: boolean;
  /** Secondes depuis la dernière action du joueur. */
  idle: number;
  /** Un changement vient d'avoir lieu. */
  awake: boolean;
}

export interface FramePlan {
  /** Limite propre à l'écran (0 = celle du joueur). */
  fps: number;
  /** Faire avancer la démo des menus (ne concerne jamais une vraie course). */
  demo: boolean;
  /** Redessiner la scène 3D. */
  draw: boolean;
  /** Animer les aperçus (pilote, Atelier). */
  previews: boolean;
}

/** Remplit `out` (aucune allocation dans la boucle). */
export function planFrame(s: LoopState, out: FramePlan): FramePlan {
  const asleep = s.idle > IDLE_FREEZE_S;
  out.demo = true;
  out.draw = true;
  out.previews = !asleep;
  const calm = s.menu || s.paused || s.onlinePaused || s.results || s.obscured || s.handling || (s.watching && s.idle > WATCH_CALM_S);
  out.fps = calm && !(s.handling && s.idle < HANDLING_S) ? CALM_FPS : 0;
  if (s.menu && (s.covered || asleep)) out.demo = false;
  if (s.obscured) out.draw = false;
  else if (s.paused || (s.menu && !out.demo) || (s.results && asleep)) out.draw = s.awake;
  return out;
}

/** Limite effective : la plus basse de celle du joueur et de celle de l'écran affiché (0 = aucune). */
export function effectiveFps(playerCap: number, planFps: number): number {
  if (planFps <= 0) return playerCap;
  return playerCap <= 0 ? planFps : Math.min(playerCap, planFps);
}

/**
 * Images calculées pour une image dessinée. L'hôte d'une course en ligne simule celle de tous : à 30 images par
 * seconde, il continue de calculer à 60 et ne dessine qu'une image sur deux. `interval` : durée (ms) entre deux
 * calculs ; un écran déjà divisé (90 Hz → 45) est dessiné à chaque fois. `drawMs` : travail d'une image dessinée ;
 * trop long, la cadence de calcul ne tiendrait pas non plus et l'on reste à une image dessinée par calcul.
 */
export function drawEvery(limit: number, hosting: boolean, interval: number, drawMs: number): number {
  return hosting && limit > 0 && limit < HOST_FPS && interval < HOST_SLOW_MS && drawMs < HOST_DRAW_MS ? 2 : 1;
}
/** Cadence de calcul de l'hôte (images par seconde). */
export const HOST_FPS = 60;
const HOST_SLOW_MS = 20;
const HOST_DRAW_MS = 12;

/** Dernière action du joueur (clavier, souris, doigt, manette) et derniers changements à montrer. */
export class Activity {
  private lastInput: number;
  private wakeUntil: number;
  /** Appelé quand une image doit être rendue sans attendre. */
  onWake: (() => void) | null = null;

  constructor(target: Pick<Window, 'addEventListener'>, private readonly now: () => number = () => performance.now()) {
    this.lastInput = now();
    this.wakeUntil = this.lastInput + 1000;
    const act = (): void => this.input();
    const opts = { capture: true, passive: true } as const;
    for (const e of ['keydown', 'pointerdown', 'pointerup', 'click', 'wheel', 'touchstart']) target.addEventListener(e, act, opts);
    // Un simple survol prouve une présence, mais ne change rien à la 3D.
    for (const e of ['pointermove', 'touchmove']) target.addEventListener(e, () => (this.lastInput = this.now()), opts); // défilement au doigt : `touchmove` seul
    for (const e of ['resize', 'pageshow', 'focus']) target.addEventListener(e, () => this.wake(), opts);
  }

  /** Action du joueur. */
  input(): void {
    this.lastInput = this.now();
    this.wake();
  }

  /** Changement visible sans action (réglage, mise en pause, taille de fenêtre). */
  wake(seconds = WAKE_S): void {
    this.wakeUntil = Math.max(this.wakeUntil, this.now() + seconds * 1000);
    this.onWake?.();
  }

  get idle(): number {
    return (this.now() - this.lastInput) / 1000;
  }

  get awake(): boolean {
    return this.now() < this.wakeUntil;
  }
}
