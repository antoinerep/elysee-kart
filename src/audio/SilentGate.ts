/**
 * Branche continue (moteur, dérapage, vent…) débranchée quand elle est muette : un oscillateur à volume nul coûte
 * autant qu'un autre au navigateur. Tant que `drive` est faux, ne plus écrire ses paramètres (ils s'empileraient).
 */
export class SilentGate {
  private on = true;
  private lastHeard = 0;

  constructor(private readonly out: AudioNode, private readonly dest: AudioNode) {}

  /** `audible` : volume visé non nul. Vrai si la branche tourne. */
  drive(audible: boolean, t: number): boolean {
    if (audible) {
      this.lastHeard = t;
      if (!this.on) this.out.connect(this.dest);
      this.on = true;
    } else if (this.on && t - this.lastHeard > GATE_HOLD) {
      this.out.disconnect();
      this.on = false;
    }
    return this.on;
  }
}
/** Délai (s) avant de débrancher : le fondu le plus long (ENGINE_FADE_TC) doit être fini. */
const GATE_HOLD = 2;
