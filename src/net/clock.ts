/**
 * Horloge synchronisée client ↔ hôte (DESIGN §12.2.3) : ping/pong, on garde l'échantillon de RTT minimal
 * parmi les derniers pour estimer le décalage `offset` (heure hôte ≈ heure locale + offset, en ms).
 */
export class ClockSync {
  /** Décalage estimé (ms) : hostTime ≈ localTime + offset. */
  offset = 0;
  /** RTT lissé (ms) affiché comme ping. */
  rtt = 0;
  samples = 0;
  private readonly window: { rtt: number; offset: number }[] = [];

  constructor(private readonly windowSize = 8) {}

  /** Pong reçu : `t0` = heure locale d'envoi, `tHost` = heure hôte à la réponse, `now` = heure locale. */
  onPong(t0: number, tHost: number, now: number): void {
    const rtt = Math.max(0, now - t0);
    const offset = tHost + rtt / 2 - now;
    this.window.push({ rtt, offset });
    if (this.window.length > this.windowSize) this.window.shift();
    let best = this.window[0];
    for (const s of this.window) if (s.rtt < best.rtt) best = s;
    this.offset = best.offset;
    this.rtt = this.samples === 0 ? rtt : this.rtt * 0.7 + rtt * 0.3;
    this.samples++;
  }

  /** L'hôte a changé : plus aucune mesure ne vaut. */
  reset(): void {
    this.offset = this.rtt = this.samples = 0;
    this.window.length = 0;
  }

  toHost(local: number): number {
    return local + this.offset;
  }
  toLocal(host: number): number {
    return host - this.offset;
  }
}
