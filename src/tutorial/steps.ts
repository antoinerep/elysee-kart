/**
 * Tutoriel interactif — machine d'états des étapes (pure, sans DOM ni Three.js : testée en unitaire).
 *
 * Chaque étape est validée par l'action réelle du joueur, lue dans un instantané de l'état du kart / du concurrent
 * (`TutorialSnapshot`, compteurs monotones du Kart + compteurs d'événements tenus par le contrôleur). La
 * validation compare l'instantané courant à celui pris à l'entrée de l'étape (`base`) : un réessai ne coûte rien,
 * l'étape reste active tant qu'elle n'est pas réussie (ou passée).
 */

export type TutorialStepId =
  | 'drive'
  | 'drift'
  | 'charge'
  | 'release'
  | 'pad'
  | 'trick'
  | 'landing'
  | 'box'
  | 'item'
  | 'signature'
  | 'reset'
  | 'race';

/** Ordre du déroulé (≈ 2 minutes). */
export const TUTORIAL_STEPS: readonly TutorialStepId[] = ['drive', 'drift', 'charge', 'release', 'pad', 'trick', 'landing', 'box', 'item', 'signature', 'reset', 'race'];

/**
 * Étapes enchaînées sans félicitation bloquante : la suivante se joue dans la foulée de la même action
 * (violet atteint → relâcher ; figure lancée → atterrir).
 */
const CHAINED: ReadonlySet<TutorialStepId> = new Set<TutorialStepId>(['charge', 'trick']);

/** Durée de la félicitation brève entre deux étapes (s). */
export const TUTORIAL_PRAISE_TIME = 1.4;
/** « Accélérer / tourner » : temps au-dessus de DRIVE_SPEED (s) et temps de braquage en roulant (s). */
export const DRIVE_FAST_TIME = 1.5;
export const DRIVE_STEER_TIME = 0.8;
export const DRIVE_SPEED = 8;
/** Gaz automatique : l'étape « conduire » se valide seule après ce temps en roulant (s), sans attendre de geste. */
export const DRIVE_AUTO_TIME = 5;
/** « Drift » : durée de drift continu à tenir (s). */
export const DRIFT_HOLD_TIME = 1;
/** Niveau de drift « violet ». */
export const DRIFT_VIOLET = 3;
/** Niveau demandé avec le drift automatique, qui relâche à l'orange (`ASSIST_DRIFT_RELEASE_LEVEL`). */
export const DRIFT_ORANGE = 2;

/** Ton du bilan selon le nombre d'étapes réussies : aucune ou presque, une partie, au moins les deux tiers. */
export function summaryLevel(done: number, total: number): 'low' | 'mid' | 'high' {
  return done * 3 >= total * 2 ? 'high' : done * 4 >= total ? 'mid' : 'low';
}

/** État observé du joueur (kart + concurrent + compteurs d'événements). */
export interface TutorialSnapshot {
  speed: number;
  /** Braquage demandé (-1..1). */
  steer: number;
  drifting: boolean;
  /** 0 = aucun, 1 bleu, 2 orange, 3 violet. */
  driftLevel: number;
  airborne: boolean;
  miniTurboCount: number;
  lastMiniTurboLevel: number;
  boostPadCount: number;
  trickStartCount: number;
  trickFailCount: number;
  landingCount: number;
  landingBoostCount: number;
  respawnCount: number;
  hasItem: boolean;
  roulette: boolean;
  /** Événements `itemUse` du joueur depuis le début du tutoriel. */
  itemUses: number;
  /** Événements `signature` du joueur depuis le début du tutoriel. */
  signatures: number;
  finished: boolean;
}

export function emptySnapshot(): TutorialSnapshot {
  return {
    speed: 0,
    steer: 0,
    drifting: false,
    driftLevel: 0,
    airborne: false,
    miniTurboCount: 0,
    lastMiniTurboLevel: 0,
    boostPadCount: 0,
    trickStartCount: 0,
    trickFailCount: 0,
    landingCount: 0,
    landingBoostCount: 0,
    respawnCount: 0,
    hasItem: false,
    roulette: false,
    itemUses: 0,
    signatures: 0,
    finished: false,
  };
}

/** Remarques de réessai (texte construit par l'interface avec les touches du joueur). */
export type TutorialNote = 'driftShort' | 'chargeShort' | 'releaseLost' | 'trickMissing' | 'trickFail';

export type StepOutcome = 'done' | 'skipped';

/** Ce qui a changé lors d'un `update` / `skip`. */
export interface TutorialChange {
  /** Étape terminée (réussie ou passée). */
  completed?: TutorialStepId;
  outcome?: StepOutcome;
  /** Niveau du mini-turbo (étape « release »), pour la félicitation. */
  level?: number;
  /** Nouvelle étape active (après la félicitation éventuelle). */
  entered?: TutorialStepId;
  /** Nouvelle remarque de réessai. */
  note?: TutorialNote;
  /** Tutoriel terminé. */
  finished?: boolean;
}

export class TutorialMachine {
  index = 0;
  phase: 'step' | 'praise' | 'done' = 'step';
  /** Avancement 0..1 de l'étape courante (barre de progression). */
  progress = 0;
  note: TutorialNote | null = null;
  /** Temps restant de la félicitation (phase 'praise'). */
  praiseTime = 0;
  /** Étape qui vient d'être réussie / passée (affichée pendant la félicitation). */
  lastCompleted: TutorialStepId | null = null;
  lastOutcome: StepOutcome | null = null;
  lastLevel = 0;
  /** Ce que le jeu fait déjà à la place du joueur (réglages « gaz automatique » et « drift automatique »). */
  readonly auto = { gas: false, drift: false };
  private rolling = 0;
  readonly results = new Map<TutorialStepId, StepOutcome>();
  private base: TutorialSnapshot = emptySnapshot();
  private hold = 0;
  private fast = 0;
  private steerT = 0;
  private maxLevel = 0;
  private wasDrifting = false;

  constructor(snap: TutorialSnapshot = emptySnapshot(), startIndex = 0) {
    this.index = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, startIndex));
    this.rebase(snap);
  }

  /** Étape active (null pendant la félicitation finale / une fois terminé). */
  get step(): TutorialStepId | null {
    return this.phase === 'done' ? null : TUTORIAL_STEPS[this.index];
  }

  get total(): number {
    return TUTORIAL_STEPS.length;
  }

  /** Nouvelle référence (entrée d'étape, course reconstruite) : accumulateurs remis à zéro, aucune pénalité. */
  rebase(snap: TutorialSnapshot): void {
    copySnap(this.base, snap);
    this.hold = this.fast = this.steerT = this.rolling = 0;
    this.maxLevel = 0;
    this.wasDrifting = snap.drifting;
    this.progress = 0;
    this.note = null;
  }

  update(dt: number, s: TutorialSnapshot): TutorialChange | null {
    if (this.phase === 'done') return null;
    if (this.phase === 'praise') {
      this.praiseTime -= dt;
      if (this.praiseTime > 0) return null;
      return this.advance(s);
    }
    const id = TUTORIAL_STEPS[this.index];
    const b = this.base;
    let done = false;
    let note: TutorialNote | null = null;
    switch (id) {
      case 'drive': {
        if (s.speed > DRIVE_SPEED) this.fast += dt;
        if (Math.abs(s.steer) > 0.35 && s.speed > 3) this.steerT += dt;
        this.progress = (Math.min(1, this.fast / DRIVE_FAST_TIME) + Math.min(1, this.steerT / DRIVE_STEER_TIME)) / 2;
        if (this.auto.gas) {
          if (s.speed > 3) this.rolling += dt;
          this.progress = Math.max(this.progress, Math.min(1, this.rolling / DRIVE_AUTO_TIME));
        }
        done = this.progress >= 1;
        break;
      }
      case 'drift': {
        if (s.drifting) this.hold += dt;
        else {
          if (this.hold > 0.15 && this.hold < DRIFT_HOLD_TIME) note = 'driftShort';
          this.hold = 0;
        }
        this.progress = Math.min(1, this.hold / DRIFT_HOLD_TIME);
        done = this.hold >= DRIFT_HOLD_TIME;
        break;
      }
      case 'charge': {
        const target = this.auto.drift ? DRIFT_ORANGE : DRIFT_VIOLET;
        if (s.drifting) this.maxLevel = Math.max(this.maxLevel, s.driftLevel);
        else if (this.wasDrifting) {
          if (this.maxLevel < target) note = 'chargeShort';
          this.maxLevel = 0;
        }
        // Relâché au bon niveau entre deux lectures : compte aussi.
        const released = s.miniTurboCount > b.miniTurboCount && s.lastMiniTurboLevel >= target;
        this.progress = Math.min(1, this.maxLevel / target);
        done = (s.drifting && s.driftLevel >= target) || released;
        if (done) note = null;
        break;
      }
      case 'release': {
        if (s.miniTurboCount > b.miniTurboCount) {
          done = true;
          this.lastLevel = s.lastMiniTurboLevel;
        } else if (this.wasDrifting && !s.drifting) note = 'releaseLost';
        this.progress = done ? 1 : s.drifting ? Math.min(1, s.driftLevel / DRIFT_VIOLET) * 0.9 : 0;
        break;
      }
      case 'pad':
        done = s.boostPadCount > b.boostPadCount;
        break;
      case 'trick':
        done = s.trickStartCount > b.trickStartCount;
        if (!done && s.landingCount > b.landingCount) {
          // Saut sans figure : on le signale et on attend le prochain tremplin.
          note = 'trickMissing';
          b.landingCount = s.landingCount;
        }
        this.progress = done ? 1 : s.airborne ? 0.5 : 0;
        break;
      case 'landing':
        done = s.landingBoostCount > b.landingBoostCount;
        if (!done && s.trickFailCount > b.trickFailCount) {
          note = 'trickFail';
          b.trickFailCount = s.trickFailCount;
        }
        break;
      case 'box':
        done = s.hasItem || s.roulette;
        break;
      case 'item':
        done = s.itemUses > b.itemUses;
        break;
      case 'signature':
        done = s.signatures > b.signatures;
        break;
      case 'reset':
        done = s.respawnCount > b.respawnCount;
        break;
      case 'race':
        done = s.finished;
        break;
    }
    this.wasDrifting = s.drifting;
    if (done) return this.complete(id, 'done', s);
    // Pas d'allocation par frame : un objet seulement quand une nouvelle remarque apparaît.
    if (note && note !== this.note) {
      this.note = note;
      return { note };
    }
    return null;
  }

  /** « Passer » : l'étape courante est notée passée, on enchaîne sans félicitation. */
  skip(s: TutorialSnapshot): TutorialChange | null {
    if (this.phase === 'done') return null;
    if (this.phase === 'praise') return this.advance(s);
    const id = TUTORIAL_STEPS[this.index];
    this.results.set(id, 'skipped');
    this.lastCompleted = id;
    this.lastOutcome = 'skipped';
    const next = this.advance(s);
    return { completed: id, outcome: 'skipped', ...next };
  }

  /** Nombre d'étapes réussies / passées. */
  count(outcome: StepOutcome): number {
    let n = 0;
    for (const v of this.results.values()) if (v === outcome) n++;
    return n;
  }

  private complete(id: TutorialStepId, outcome: StepOutcome, s: TutorialSnapshot): TutorialChange {
    this.results.set(id, outcome);
    this.lastCompleted = id;
    this.lastOutcome = outcome;
    this.progress = 1;
    this.note = null;
    const level = id === 'release' ? this.lastLevel : undefined;
    if (CHAINED.has(id) || this.index >= TUTORIAL_STEPS.length - 1) {
      const next = this.advance(s);
      return { completed: id, outcome, level, ...next };
    }
    this.phase = 'praise';
    this.praiseTime = TUTORIAL_PRAISE_TIME;
    return { completed: id, outcome, level };
  }

  private advance(s: TutorialSnapshot): TutorialChange {
    if (this.index >= TUTORIAL_STEPS.length - 1) {
      this.phase = 'done';
      this.progress = 1;
      return { finished: true };
    }
    this.index++;
    this.phase = 'step';
    this.rebase(s);
    return { entered: TUTORIAL_STEPS[this.index] };
  }
}

function copySnap(dst: TutorialSnapshot, src: TutorialSnapshot): void {
  Object.assign(dst, src);
}
