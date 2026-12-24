/**
 * Écran de chargement d'une course : ville, étape en cours, barre qui n'avance qu'aux étapes terminées. La construction
 * d'un circuit occupe le navigateur d'une traite : seules des animations CSS de `transform`, jouées par le compositeur,
 * continuent pendant ce temps. Rien d'autre ne doit bouger ici.
 */
import { t } from '../i18n';

export type LoadingStage = 'track' | 'race' | 'image';

/** Part du travail déjà faite au début de chaque étape (mesures : docs/PERF.md, « Départ d'une course »). */
const DONE_AT: Record<LoadingStage, number> = { track: 0.04, race: 0.66, image: 0.84 };
/** Onglet masqué : le navigateur n'appelle plus `requestAnimationFrame`, on continue sans attendre l'image (ms). */
const PAINT_MAX_MS = 120;

export class LoadingScreen {
  private readonly root: HTMLElement;
  private readonly title: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly fill: HTMLElement;

  constructor(parent: HTMLElement) {
    const el = (cls: string, to: HTMLElement): HTMLElement => {
      const e = document.createElement('div');
      e.className = cls;
      to.append(e);
      return e;
    };
    this.root = el('race-loading hidden', parent);
    this.root.dataset.testid = 'race-loading';
    this.root.setAttribute('role', 'status');
    this.title = el('rl-title', this.root);
    const road = el('rl-road', this.root);
    road.setAttribute('aria-hidden', 'true');
    el('rl-dashes', road);
    this.bar = el('rl-bar', this.root);
    this.bar.setAttribute('role', 'progressbar');
    this.bar.setAttribute('aria-label', t('load.mode'));
    this.fill = el('rl-fill', this.bar);
    this.stage = el('rl-stage', this.root);
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(name: string, stage: LoadingStage): void {
    this.title.textContent = name;
    this.at(stage);
    this.root.classList.remove('hidden');
  }

  at(stage: LoadingStage): void {
    const done = DONE_AT[stage];
    this.stage.textContent = t(`load.stage.${stage}`);
    this.fill.style.transform = `scaleX(${done})`;
    this.bar.setAttribute('aria-valuenow', String(Math.round(done * 100)));
  }

  hide(): void {
    this.root.classList.add('hidden');
  }

  /** Attend que l'écran soit réellement affiché. */
  painted(): Promise<void> {
    return new Promise((ok) => {
      const timer = window.setTimeout(ok, PAINT_MAX_MS);
      // La tâche postée depuis l'image passe après son affichage.
      requestAnimationFrame(() =>
        window.setTimeout(() => {
          window.clearTimeout(timer);
          ok();
        }, 0),
      );
    });
  }
}
