/**
 * Temps GPU d'une image, mesuré de temps en temps pour la qualité automatique.
 * - Chrome, Edge : extension de chronométrage (disponible sans option de lancement), valeur exacte.
 * - Safari, Firefox : l'extension manque. On pose une barrière après le dessin et on note quand le GPU l'a franchie.
 *   C'est un délai d'achèvement (attente comprise), donc une borne haute, à la précision des minuteries : on garde la
 *   plus petite de plusieurs mesures, la moins gonflée par l'attente.
 */
interface TimerExt {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}
/** Une image mesurée sur… */
const EVERY = 12;
/** Barrière : mesures dont on garde la plus petite, et abandon au-delà (ms). */
export const FENCE_SAMPLES = 5;
const FENCE_TIMEOUT = 80;

export class GpuTimer {
  /** Dernière mesure lissée (ms), 0 = inconnue. */
  ms = 0;
  readonly source: 'timer' | 'fence' | 'none';
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: TimerExt | null;
  private query: WebGLQuery | null = null;
  private pending = false;
  private open = false;
  private frame = 0;
  private sync: WebGLSync | null = null;
  private fenceAt = 0;
  private best = Infinity;
  private samples = 0;

  constructor(gl: WebGLRenderingContext | WebGL2RenderingContext, useTimer = true) {
    this.gl = gl as WebGL2RenderingContext;
    this.ext = useTimer && typeof this.gl.createQuery === 'function' ? (gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null) : null;
    this.source = this.ext ? 'timer' : typeof this.gl.fenceSync === 'function' ? 'fence' : 'none';
  }

  begin(): void {
    const { gl, ext } = this;
    if (ext && this.pending) this.poll(ext);
    if (this.pending || this.source === 'none' || ++this.frame % EVERY !== 0) return;
    if (ext) {
      this.query ??= gl.createQuery();
      if (!this.query) return;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, this.query);
    }
    this.open = true;
  }

  end(): void {
    if (!this.open) return;
    const { gl, ext } = this;
    this.open = false;
    if (ext) gl.endQuery(ext.TIME_ELAPSED_EXT);
    else {
      this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!this.sync) return;
      gl.flush();
      this.fenceAt = performance.now();
      setTimeout(this.pollFence, 1);
    }
    this.pending = true;
  }

  private poll(ext: TimerExt): void {
    const { gl, query } = this;
    if (!query || !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return;
    this.pending = false;
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) return;
    this.add((gl.getQueryParameter(query, gl.QUERY_RESULT) as number) / 1e6);
  }

  private readonly pollFence = (): void => {
    const { gl, sync } = this;
    if (!sync) return;
    const waited = performance.now() - this.fenceAt;
    const done = gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED;
    if (!done && waited < FENCE_TIMEOUT) {
      setTimeout(this.pollFence, 1);
      return;
    }
    gl.deleteSync(sync);
    this.sync = null;
    this.pending = false;
    if (done) this.addFence(waited);
  };

  /** Délai d'achèvement mesuré : la plus petite valeur de chaque série de `FENCE_SAMPLES` compte. */
  addFence(waited: number): void {
    this.best = Math.min(this.best, waited);
    if (++this.samples < FENCE_SAMPLES) return;
    this.add(this.best);
    this.samples = 0;
    this.best = Infinity;
  }

  private add(v: number): void {
    this.ms = this.ms === 0 ? v : this.ms + (v - this.ms) * 0.4;
  }
}
