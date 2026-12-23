/**
 * Point d'entrée léger du système de retours (chargé avec le jeu) : ouvre le panneau (chargé à la demande,
 * avec nostr-tools), et gère la proposition discrète du tableau final (au plus 1 course sur 5).
 */
import type { FeedbackContext } from './model';
import type { FeedbackPanel, FeedbackPanelDebug, FeedbackView } from './FeedbackPanel';
import { noteRaceFinished } from './prompt';
import { t } from '../i18n';

/** Version affichée dans le contexte joint (définie par vite.config.ts : package.json + commit court). */
declare const __EK_VERSION__: string | undefined;
export const GAME_VERSION: string = typeof __EK_VERSION__ === 'string' ? __EK_VERSION__ : 'dev';

export interface FeedbackDebug extends Partial<FeedbackPanelDebug> {
  loaded: boolean;
  open: boolean;
  promptShown: boolean;
}

export class FeedbackLauncher {
  private panel: FeedbackPanel | null = null;
  private loading: Promise<FeedbackPanel> | null = null;
  private promptEl: HTMLElement | null = null;
  /** Ouverture / fermeture (le Game bloque la navigation des menus et la pause pendant ce temps). */
  onToggle: ((open: boolean) => void) | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly context: () => Omit<FeedbackContext, 'ver'>,
  ) {}

  get open(): boolean {
    return this.panel?.isOpen ?? false;
  }

  private load(): Promise<FeedbackPanel> {
    this.loading ??= import('./FeedbackPanel').then(({ FeedbackPanel }) => {
      const p = new FeedbackPanel(this.root, () => ({ ver: GAME_VERSION, ...this.context() }));
      p.onToggle = (o) => this.onToggle?.(o);
      this.panel = p;
      return p;
    });
    return this.loading;
  }

  async show(view: FeedbackView = 'form'): Promise<void> {
    (await this.load()).show(view);
  }

  hide(): void {
    this.panel?.hide();
  }

  /**
   * Tableau final affiché : au plus une course terminée sur 5, une ligne discrète « Un avis sur le jeu ? »
   * dans `slot` (masquée à la course suivante).
   */
  onResultsShown(slot: HTMLElement): void {
    let show = false;
    try {
      show = noteRaceFinished(localStorage, Math.floor(Date.now() / 1000));
    } catch {
      show = false;
    }
    if (!this.promptEl) {
      const p = document.createElement('div');
      p.className = 'fb-results-prompt';
      p.dataset.testid = 'fb-results-prompt';
      Object.assign(p.style, { textAlign: 'center', margin: '4px 0 2px', font: '600 14px/1.4 system-ui, sans-serif', opacity: '0.9' });
      p.append(`${t('fb.prompt')} `);
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t('title.feedback');
      Object.assign(b.style, { background: 'none', border: '0', color: '#9fc3ff', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' });
      b.addEventListener('click', () => void this.show('form'));
      p.append(b);
      this.promptEl = p;
    }
    if (this.promptEl.parentElement !== slot) slot.append(this.promptEl);
    this.promptEl.hidden = !show;
  }

  debug(): FeedbackDebug {
    return { ...(this.panel?.debug() ?? {}), loaded: !!this.panel, open: this.open, promptShown: !!this.promptEl && !this.promptEl.hidden };
  }
}
