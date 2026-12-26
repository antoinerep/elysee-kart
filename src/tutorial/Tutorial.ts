/**
 * Tutoriel interactif (« Première fois ? Apprends à piloter en 2 minutes ») — contrôleur.
 *
 * Déroulé sur le circuit d'essai, sans rivaux (tours illimités, chrono masqué), puis mini-course d'un tour
 * contre 3 bots lents. Chaque étape est validée par l'action réelle du joueur (`TutorialMachine`, lue sur l'état
 * du kart à chaque frame), avec consigne en haut de l'écran (touches réelles : clavier réattribué, manette ou
 * tactile), voix de l'annonceur, « Passer » (Tab / bouton / pause), réessai sans pénalité, félicitation brève.
 * Ne compte ni dans les records, ni dans les fantômes, ni dans les événements de course de la mesure d'audience :
 * événements dédiés `tutorial_step` / `tutorial_done`.
 */
import type { MenuAction } from '../core/Input';
import type { GameEvent, ItemKind } from '../core/types';
import type { RaceManager } from '../core/RaceManager';
import { track } from '../analytics';
import { emptySnapshot, summaryLevel, TUTORIAL_STEPS, TutorialMachine, type TutorialChange, type TutorialSnapshot, type TutorialStepId } from './steps';
import { controlLabels, noteText, releasePraise, STEP_TEXTS, stepSpeech, stepTitle, type TutorialSpeech, type ControlLabels, type ControlScheme } from './texts';
import { TutorialOverlay } from './TutorialOverlay';
import { setTutorialMark } from './storage';
import type { KeyBindings } from '../core/keyBindings';
import type { PadButtons } from '../core/padLabels';
import { t } from '../i18n';

/** Objet donné à l'étape « Utiliser l'objet » si le joueur n'en a pas (boost, sans cible requise). */
const TUTORIAL_GIFT_ITEM: ItemKind = 'coalition';

/** Ce dont le tutoriel a besoin du jeu (implémenté par le Game). */
export interface TutorialHost {
  readonly race: RaceManager;
  readonly paused: boolean;
  /** (Re)lance la course du tutoriel : entraînement (`final` = false) ou mini-course contre 3 bots lents. */
  startTutorialRace(final: boolean): void;
  /** Voix de l'annonceur (sous-titrée). */
  /** Phrase de l'annonceur : dite en français, affichée dans la langue du joueur. */
  say(key: TutorialSpeech): void;
  resetKart(): void;
  /** Quitte le tutoriel : `play` → écran des pilotes, `menu` → titre. */
  leave(to: 'play' | 'menu'): void;
  /** Périphérique du joueur et touches solo réellement attribuées. */
  controls(): { scheme: ControlScheme; bindings: KeyBindings | null; label: (code: string) => string; autoGas: boolean; autoDrift: boolean; pad?: PadButtons };
}

export interface TutorialDebug {
  active: boolean;
  step: TutorialStepId | null;
  index: number;
  phase: string;
  progress: number;
  note: string | null;
  practice: boolean;
  endOpen: boolean;
  results: Record<string, string>;
  bannerText: string;
}

export class Tutorial {
  active = false;
  private ended = false;
  private machine = new TutorialMachine();
  readonly overlay: TutorialOverlay;
  private readonly snap: TutorialSnapshot = emptySnapshot();
  private itemUses = 0;
  private signatures = 0;
  private time = 0;
  private labels: ControlLabels | null = null;

  constructor(
    private readonly host: TutorialHost,
    root: HTMLElement,
  ) {
    this.overlay = new TutorialOverlay(root);
    this.overlay.onSkip = () => this.skip();
    this.overlay.onReset = () => this.host.resetKart();
    this.overlay.onPlayNow = () => this.exit('play');
    this.overlay.onMenu = () => this.exit('menu');
    this.overlay.onReplay = () => this.start();
    window.addEventListener('keydown', this.onKey);
  }

  /** Entraînement en cours (sans rivaux) : chrono / tours / classement masqués, événements de tour ignorés. */
  get practice(): boolean {
    return this.active && !this.ended && this.machine.step !== 'race';
  }

  get endOpen(): boolean {
    return this.active && this.overlay.endOpen;
  }

  get step(): TutorialStepId | null {
    return this.active && !this.ended ? this.machine.step : null;
  }

  start(): void {
    setTutorialMark('started');
    this.active = true;
    this.ended = false;
    this.itemUses = 0;
    this.signatures = 0;
    this.time = 0;
    this.overlay.hideEnd();
    this.host.startTutorialRace(false);
    this.machine = new TutorialMachine(this.read());
    this.overlay.show(true, true);
    this.enter(this.machine.step ?? 'drive', false);
  }

  /** Arrêt sans transition (menus, autre course). */
  stop(): void {
    if (!this.active) return;
    this.active = false;
    this.ended = false;
    this.overlay.show(false);
    this.overlay.hideEnd();
  }

  /** Pause → « Recommencer » : course reconstruite, étape courante reprise de zéro. */
  restartStep(): void {
    if (!this.active || this.ended) return;
    const id = this.machine.step ?? 'drive';
    if (id !== 'race') this.host.startTutorialRace(false); // la mini-course est relancée par enter('race')
    this.enter(id, false);
  }

  skip(): void {
    if (!this.active || this.ended) return;
    const ch = this.machine.skip(this.read());
    if (ch) this.apply(ch);
  }

  /** Événements de course (joueur) : objets utilisés, signatures. */
  onEvent(e: GameEvent): void {
    if (!this.active || e.racerId !== 0) return;
    if (e.type === 'itemUse') this.itemUses++;
    else if (e.type === 'signature') this.signatures++;
  }

  /** Une frame de jeu (hors pause). */
  update(dt: number): void {
    if (!this.active || this.ended) return;
    this.time += dt;
    const s = this.read();
    const ch = this.machine.update(dt, s);
    if (ch) this.apply(ch);
    if (this.machine.phase === 'step') {
      this.overlay.setProgress(this.machine.progress);
      const id = this.machine.step;
      if (id === 'charge' || id === 'release') this.overlay.setLevel(s.drifting ? s.driftLevel : 0);
    }
  }

  /** Navigation de l'écran de fin (clavier / manette). */
  nav(a: MenuAction): void {
    if (this.endOpen) this.overlay.endNav(a);
  }

  debug(): TutorialDebug {
    const m = this.machine;
    const results: Record<string, string> = {};
    for (const [k, v] of m.results) results[k] = v;
    return {
      active: this.active,
      step: this.step,
      index: m.index,
      phase: this.active ? (this.ended ? 'end' : m.phase) : 'off',
      progress: m.progress,
      note: m.note,
      practice: this.practice,
      endOpen: this.endOpen,
      results,
      bannerText: this.overlay.banner.textContent ?? '',
    };
  }

  private exit(to: 'play' | 'menu'): void {
    this.stop();
    this.host.leave(to);
  }

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.code !== 'Tab' || !this.active || this.ended || this.host.paused) return;
    e.preventDefault();
    if (!e.repeat) this.skip();
  };

  private apply(ch: TutorialChange): void {
    if (ch.completed) {
      track('tutorial_step', { step: ch.completed, index: TUTORIAL_STEPS.indexOf(ch.completed) + 1, outcome: ch.outcome ?? 'done' });
      if (!ch.entered && !ch.finished) {
        // Félicitation brève (la prochaine étape arrive après TUTORIAL_PRAISE_TIME).
        const skipped = ch.outcome === 'skipped';
        const key = ch.completed === 'release' ? releasePraise(ch.level ?? 0) : (`tuto.${ch.completed}.praise` as const);
        this.overlay.praise(t(key), skipped);
        if (!skipped) this.host.say(key);
      }
    }
    if (ch.note && this.labels) this.overlay.setNote(noteText(ch.note, this.labels));
    if (ch.entered) this.enter(ch.entered, ch.completed === 'charge' || ch.completed === 'trick');
    if (ch.finished) this.finish();
  }

  /** Entrée dans une étape : préparation du terrain, consigne, voix. */
  private enter(id: TutorialStepId, chained: boolean): void {
    const r = this.host.race.player;
    if (id === 'race') this.host.startTutorialRace(true);
    else if (id === 'box') {
      r.item = null;
      r.rouletteTime = 0;
    } else if (id === 'item') {
      if (r.item === null && r.rouletteTime <= 0) r.item = TUTORIAL_GIFT_ITEM;
    } else if (id === 'signature') {
      r.signatureCharge = 1; // jauge remplie artificiellement
      r.signatureActiveTime = 0;
    }
    // Nouvelle course (mini-course, recommencer) : nouvelle référence de validation.
    this.machine.rebase(this.read());
    this.overlay.setPractice(id !== 'race');
    const k = this.readLabels();
    const st = STEP_TEXTS[id];
    this.overlay.setStep(this.machine.index, this.machine.total, id, stepTitle(id, k), st.text(k), st.icon, k.skip, k.scheme === 'touch');
    this.host.say(stepSpeech(id, k, chained));
  }

  private readLabels(): ControlLabels {
    const c = this.host.controls();
    this.machine.auto.gas = c.autoGas;
    this.machine.auto.drift = c.autoDrift;
    return (this.labels = controlLabels(c.scheme, c.bindings, c.label, c.autoGas, c.pad, c.autoDrift));
  }

  /** Manette prise ou lâchée, réglage changé en pause : la consigne affichée suit, sans recommencer l'étape. */
  refreshControls(): void {
    const id = this.step;
    if (!id) return;
    const k = this.readLabels();
    this.overlay.setTitle(stepTitle(id, k));
    this.overlay.setControls(id, STEP_TEXTS[id].text(k), k.skip, k.scheme === 'touch');
  }

  private finish(): void {
    this.ended = true;
    setTutorialMark('done');
    const m = this.machine;
    track('tutorial_done', { done: m.count('done'), skipped: m.count('skipped'), time_s: Math.round(this.time) });
    this.overlay.show(false);
    this.overlay.showEnd(
      TUTORIAL_STEPS.map((id) => ({ id, title: this.labels ? stepTitle(id, this.labels) : STEP_TEXTS[id].title, outcome: m.results.get(id) ?? null })),
      this.time,
    );
    this.host.say(summaryLevel(m.count('done'), TUTORIAL_STEPS.length) === 'high' ? 'tuto.bravo' : 'tuto.bravoTry');
  }

  /** Instantané de l'état du joueur (objet réutilisé, aucune allocation). */
  private read(): TutorialSnapshot {
    const race = this.host.race;
    const k = race.playerKart;
    const r = race.player;
    const s = this.snap;
    s.speed = k.speed;
    s.steer = r.input.steer;
    s.drifting = k.drifting;
    s.driftLevel = k.driftLevel;
    s.airborne = k.airborne;
    s.miniTurboCount = k.miniTurboCount;
    s.lastMiniTurboLevel = k.lastMiniTurboLevel;
    s.boostPadCount = k.boostPadCount;
    s.trickStartCount = k.trickStartCount;
    s.trickFailCount = k.trickFailCount;
    s.landingCount = k.landingCount;
    s.landingBoostCount = k.landingBoostCount;
    s.respawnCount = k.respawnCount;
    s.hasItem = r.item !== null;
    s.roulette = r.rouletteTime > 0;
    s.itemUses = this.itemUses;
    s.signatures = this.signatures;
    s.finished = r.finished;
    return s;
  }
}
