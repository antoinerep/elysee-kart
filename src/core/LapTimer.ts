/**
 * Chrono de tour simplifié (M1) : un tour = repasser t≈0 après avoir parcouru > 90 % du tracé.
 * Les checkpoints complets arrivent au Milestone 2.
 */
export class LapTimer {
  running = false;
  time = 0;
  best = Infinity;
  lastLap = 0;
  lap = 1;
  lapCount = 0;
  /** Progression cumulée depuis le début du tour (en fraction de tracé). */
  progress = 0;
  private prevT = -1;

  start(): void {
    this.running = true;
  }

  reset(): void {
    this.running = false;
    this.time = 0;
    this.progress = 0;
    this.prevT = -1;
    this.lap = 1;
  }

  update(dt: number, t: number): void {
    if (this.prevT < 0) {
      this.prevT = t;
      return;
    }
    let d = t - this.prevT;
    if (d > 0.5) d -= 1;
    else if (d < -0.5) d += 1;
    const crossed = this.prevT > 0.8 && t < 0.2;
    this.prevT = t;
    if (!this.running) return;
    this.time += dt;
    this.progress += d;
    if (crossed && this.progress > 0.9) {
      this.lastLap = this.time;
      if (this.time < this.best) this.best = this.time;
      this.time = 0;
      this.progress = 0;
      this.lap++;
      this.lapCount++;
    }
  }
}

export function formatTime(s: number): string {
  if (!isFinite(s)) return '--:--.---';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const ms = Math.floor((s * 1000) % 1000);
  return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
}

/** Écart signé au record, au centième : « −0.42 » / « +1.10 » (signe moins typographique). */
export function formatDelta(s: number): string {
  if (!isFinite(s)) return '';
  const a = Math.abs(s);
  const txt = a >= 60 ? `${Math.floor(a / 60)}:${(a % 60).toFixed(2).padStart(5, '0')}` : a.toFixed(2);
  return `${s < 0 ? '\u2212' : '+'}${txt}`;
}
