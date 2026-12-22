/**
 * Son sur téléphone : débloqué au premier toucher, repris au retour sur l'onglet.
 * - iOS met le contexte audio dans l'état `interrupted` (appel, verrouillage, changement d'app) : tout ce qui n'est
 *   pas `running` est relancé, au retour puis à chaque toucher tant que ça n'a pas repris (iOS peut exiger un geste).
 * - Au retour, WebKit annonce parfois `running` alors que l'horloge audio est figée (silence) : on la contrôle, et on
 *   relance par suspend + resume.
 * - Jamais pendant une pause du jeu, un replay ou une photo : le silence y est voulu (`audio.isPaused`).
 */
import { AUDIO_STALL_CHECK_MS } from './config';

interface AudioCtx {
  readonly state: string;
  readonly currentTime: number;
  suspend(): Promise<void>;
  resume(): Promise<void>;
}
export interface ResumableAudio {
  readonly context: AudioCtx | null;
  readonly isPaused: boolean;
  unlock(): Promise<void>;
}

const quiet = (): undefined => undefined;

export class AudioResume {
  /** Relances effectuées (debug / tests). */
  resumes = 0;

  constructor(
    private readonly audio: ResumableAudio,
    private readonly later: (fn: () => void, ms: number) => void = (fn, ms) => void setTimeout(fn, ms),
  ) {}

  /** Toucher de l'utilisateur : crée le contexte ou le relance. */
  gesture(): void {
    const ctx = this.audio.context;
    if (!ctx) void this.audio.unlock();
    else if (!this.audio.isPaused && ctx.state !== 'running') this.wake();
  }

  /** Onglet masqué : silence (Android laisserait la musique en fond). */
  hidden(): void {
    const ctx = this.audio.context;
    if (ctx?.state === 'running') void ctx.suspend().catch(quiet);
  }

  /** Retour sur l'onglet. */
  visible(): void {
    const ctx = this.audio.context;
    if (!ctx || this.audio.isPaused) return;
    this.wake();
    const t = ctx.currentTime;
    this.later(() => {
      if (this.audio.isPaused || ctx.state !== 'running' || ctx.currentTime !== t) return;
      this.resumes++;
      void ctx.suspend().then(() => ctx.resume()).catch(quiet);
    }, AUDIO_STALL_CHECK_MS);
  }

  private wake(): void {
    this.resumes++;
    void this.audio.unlock();
  }
}

/** Texte de l'astuce (regroupé pour la traduction). */
export const SILENT_TIP_TEXT = 'Pas de son ? Vérifie le bouton silencieux de ton iPhone ou iPad.';
const SILENT_TIP_KEY = 'elysee-kart.silent-tip';

/** Astuce iOS, une seule fois : bande discrète qui ne capte aucun toucher et disparaît d'elle-même. */
export function showSilentTipOnce(durationMs: number): boolean {
  try {
    if (localStorage.getItem(SILENT_TIP_KEY) === '1') return false;
    localStorage.setItem(SILENT_TIP_KEY, '1');
  } catch {
    return false; // non mémorisable : mieux vaut ne rien dire que le répéter à chaque visite
  }
  const tip = document.createElement('div');
  tip.className = 'mk-tip';
  tip.setAttribute('role', 'note');
  tip.textContent = SILENT_TIP_TEXT;
  document.body.appendChild(tip);
  setTimeout(() => tip.remove(), durationMs);
  return true;
}
