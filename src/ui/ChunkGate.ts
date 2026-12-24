/**
 * Attente d'un morceau du jeu (ville, mode…) : pastille discrète pendant le téléchargement, message et bouton
 * « Recharger le jeu » en cas d'échec. Le menu derrière reste utilisable ; une seule demande à la fois (la dernière).
 */
import type { MenuAction } from '../core/Input';
import { t } from '../i18n';

export interface Chunk {
  readonly loaded: boolean;
  load(): Promise<unknown>;
}

/** Pas de pastille pour une attente plus courte (ms). */
const SHOW_AFTER_MS = 150;

export class ChunkGate {
  /** Ouverture ou fermeture du message d'échec. */
  onToggle: ((open: boolean) => void) | null = null;
  private readonly pill: HTMLElement;
  private readonly alert: HTMLElement;
  private readonly buttons: HTMLButtonElement[];
  private request = 0;
  private timer = 0;

  constructor(root: HTMLElement) {
    this.pill = document.createElement('div');
    this.pill.className = 'chunk-pill hidden';
    this.pill.dataset.testid = 'chunk-loading';
    this.pill.setAttribute('role', 'status');
    this.alert = document.createElement('div');
    this.alert.className = 'chunk-alert hidden';
    this.alert.dataset.testid = 'chunk-failed';
    this.alert.setAttribute('role', 'alertdialog');
    const text = document.createElement('p');
    text.textContent = t('load.failed');
    this.alert.setAttribute('aria-label', t('load.failed'));
    this.alert.append(text);
    const button = (label: string, id: string, run: () => void): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'menu-btn';
      b.textContent = label;
      b.dataset.testid = id;
      b.addEventListener('click', run);
      this.alert.append(b);
      return b;
    };
    this.buttons = [button(t('load.reload'), 'chunk-reload', () => location.reload()), button(t('load.close'), 'chunk-close', () => this.close())];
    // Le jeu lit les touches lui-même (`nav`) : sans ceci, Entrée appuierait deux fois.
    this.alert.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') e.preventDefault();
    });
    root.append(this.pill, this.alert);
  }

  get open(): boolean {
    return !this.alert.classList.contains('hidden');
  }

  get waiting(): boolean {
    return this.timer !== 0;
  }

  /** Vrai : tout est chargé. Faux : échec (message affiché), demande remplacée, ou devenue sans objet (`still`). */
  async wait(parts: readonly Chunk[], label: string, still: () => boolean = () => true): Promise<boolean> {
    this.cancel();
    this.close();
    const id = ++this.request;
    this.pill.textContent = label;
    this.timer = window.setTimeout(() => this.pill.classList.remove('hidden'), SHOW_AFTER_MS);
    let ok = true;
    try {
      await Promise.all(parts.map((p) => p.load()));
    } catch {
      ok = false;
    }
    if (id !== this.request) return false;
    this.cancel();
    if (!still()) return false;
    if (!ok) this.fail();
    return ok;
  }

  /** Abandonne la demande en cours (le téléchargement se termine sans suite). */
  cancel(): void {
    this.request++;
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.pill.classList.add('hidden');
  }

  /** Télécharge d'avance, sans rien afficher ; un échec sera retenté à la vraie demande. */
  prefetch(part: Chunk | undefined): void {
    if (part && !part.loaded) part.load().catch(() => undefined);
  }

  private fail(): void {
    this.alert.classList.remove('hidden');
    this.onToggle?.(true);
    this.buttons[0].focus({ preventScroll: true });
  }

  close(): void {
    if (!this.open) return;
    this.alert.classList.add('hidden');
    this.onToggle?.(false);
  }

  nav(a: MenuAction): void {
    const i = this.buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (a === 'back') this.close();
    else if (a === 'confirm') this.buttons[Math.max(0, i)].click();
    else this.buttons[i === 0 ? 1 : 0].focus({ preventScroll: true });
  }
}
