/**
 * Écran allumé pendant la course (Screen Wake Lock API : Chrome Android, Safari iOS 16.4+) : au gyroscope ou en
 * ligne droite, le téléphone ne reçoit aucun toucher et s'éteindrait. Rien si l'API n'existe pas ou refuse
 * (mode économie d'énergie). Le navigateur rend le verrou quand l'onglet est masqué : il est repris au retour.
 */
import { WAKE_LOCK_RETRY_S } from './config';

interface Sentinel {
  release(): Promise<void>;
  addEventListener(type: 'release', fn: () => void): void;
}
export interface WakeLockApi {
  request(type: 'screen'): Promise<Sentinel>;
}

export class ScreenWakeLock {
  private lock: Sentinel | null = null;
  private pending = false;
  private wanted = false;
  /** Attente (s) avant un nouvel essai après un refus. */
  private retryIn = 0;
  /** Verrous obtenus (debug / tests). */
  acquired = 0;

  constructor(
    private readonly api: WakeLockApi | undefined,
    private readonly isVisible: () => boolean,
  ) {}

  get held(): boolean {
    return this.lock !== null;
  }

  /** À chaque image : `wanted` = course en cours, hors pause. N'alloue rien tant que l'état ne change pas. */
  update(wanted: boolean, dt: number): void {
    if (!this.api) return;
    if (wanted !== this.wanted) {
      this.wanted = wanted;
      this.retryIn = 0;
    }
    if (this.retryIn > 0) this.retryIn -= dt;
    if (wanted && !this.lock && !this.pending && this.retryIn <= 0 && this.isVisible()) void this.acquire(this.api);
    else if (!wanted && this.lock) this.drop();
  }

  private async acquire(api: WakeLockApi): Promise<void> {
    this.pending = true;
    try {
      const s = await api.request('screen');
      this.lock = s;
      this.acquired++;
      s.addEventListener('release', () => {
        if (this.lock === s) this.lock = null;
      });
      if (!this.wanted) this.drop(); // pause ou menu pendant la demande
    } catch {
      this.retryIn = WAKE_LOCK_RETRY_S;
    } finally {
      this.pending = false;
    }
  }

  private drop(): void {
    const s = this.lock;
    this.lock = null;
    s?.release().catch(() => undefined);
  }
}
