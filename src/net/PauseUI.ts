/**
 * Affichage de la pause commune en ligne : menu de pause du jeu (qui l'a demandée, qui peut reprendre), bandeau pour
 * celui qui regarde la course, puis 3-2-1 au centre. Suit la session tant qu'une pause est en cours.
 */
import { PAUSE_TEXT, type PauseInfo, type PauseRefusal, type PauseView } from './pause';

export interface PauseHost {
  readonly paused: boolean;
  /** Ouvre (ou met à jour) le menu de pause, `null` le ferme. Faux : pas de menu par-dessus cet écran. */
  netPauseMenu(info: PauseInfo | null): boolean;
  /** Bip du 3-2-1. */
  pauseBeep(go: boolean): void;
}

const GO_MS = 700;
const REFRESH_MS = 100;

export class PauseUI {
  private readonly box: HTMLElement;
  private readonly text: HTMLElement;
  private readonly count: HTMLElement;
  private timer: ReturnType<typeof setInterval> | null = null;
  private shown = 0;
  private goUntil = 0;

  constructor(
    parent: HTMLElement,
    private readonly game: PauseHost,
    /** Pause en cours (null = la course roule). */
    private readonly view: () => PauseView | null,
  ) {
    this.box = document.createElement('div');
    this.box.className = 'net-pause hidden';
    this.box.dataset.testid = 'net-pause';
    this.box.setAttribute('role', 'status');
    this.text = document.createElement('span');
    this.count = document.createElement('b');
    this.box.append(this.text, this.count);
    parent.appendChild(this.box);
  }

  /** Demande envoyée : le menu s'ouvre sans attendre la réponse de l'hôte. */
  asking(): void {
    this.game.netPauseMenu({ text: PAUSE_TEXT.asking, hint: '', resume: PAUSE_TEXT.close, locked: false });
  }

  /** Refus : le menu reste ouvert (réglages, quitter) par-dessus la course qui continue. */
  refused(why: PauseRefusal): void {
    if (this.game.paused) this.game.netPauseMenu({ text: PAUSE_TEXT.refused[why], hint: '', resume: PAUSE_TEXT.close, locked: false });
  }

  /** La pause commence, change ou se termine. */
  sync(): void {
    this.timer ??= setInterval(() => this.update(), REFRESH_MS);
    this.update();
  }

  /** Course quittée ou nouvelle course. */
  reset(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.shown = this.goUntil = 0;
    this.box.classList.add('hidden');
  }

  private update(): void {
    const p = this.view();
    const now = performance.now();
    if (!p) {
      if (this.shown > 0) {
        // Fin du 3-2-1.
        this.shown = 0;
        this.goUntil = now + GO_MS;
        this.game.pauseBeep(true);
        this.show('', PAUSE_TEXT.go);
      } else if (now >= this.goUntil) {
        // Pause levée sans 3-2-1 (fin de course) ; après un 3-2-1, le menu est déjà fermé.
        if (this.goUntil === 0 && this.game.paused) this.game.netPauseMenu(null);
        this.reset();
      }
      return;
    }
    this.goUntil = 0;
    if (p.goAt > 0) {
      const s = Math.max(1, Math.ceil((p.goAt - now) / 1000));
      if (this.shown === 0) this.game.netPauseMenu(null);
      if (s === this.shown) return;
      this.shown = s;
      this.game.pauseBeep(false);
      this.show(p.reason === 'left' ? PAUSE_TEXT.left(p.name) : p.reason === 'time' ? PAUSE_TEXT.time : PAUSE_TEXT.resuming, String(s));
      return;
    }
    this.shown = 0;
    const text = p.mine ? PAUSE_TEXT.mine : PAUSE_TEXT.by(p.name);
    const hint = PAUSE_TEXT.auto(Math.max(0, Math.ceil((p.deadline - now) / 1000)));
    const menu = this.game.netPauseMenu({ text, hint, resume: p.canResume ? PAUSE_TEXT.resume : PAUSE_TEXT.waiting(p.name), locked: !p.canResume });
    if (menu) this.box.classList.add('hidden');
    else this.show(text, '');
  }

  private show(text: string, count: string): void {
    if (this.text.textContent !== text) this.text.textContent = text;
    this.count.textContent = count;
    this.box.classList.remove('hidden');
  }
}
