/**
 * Temps GPU d'une image, mesuré de temps en temps (extension WebGL facultative : absente de Safari et de Firefox,
 * `ms` reste alors à 0 et la qualité automatique se fie au seul temps processeur et aux images en retard).
 */
interface TimerExt {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}
/** Une image mesurée sur… */
const EVERY = 12;

export class GpuTimer {
  /** Dernière mesure lissée (ms), 0 = inconnue. */
  ms = 0;
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: TimerExt | null;
  private query: WebGLQuery | null = null;
  private pending = false;
  private open = false;
  private frame = 0;

  constructor(gl: WebGLRenderingContext | WebGL2RenderingContext) {
    this.gl = gl as WebGL2RenderingContext;
    this.ext = typeof this.gl.createQuery === 'function' ? (gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null) : null;
  }

  begin(): void {
    const { gl, ext } = this;
    if (!ext) return;
    if (this.pending) this.poll(ext);
    if (this.pending || ++this.frame % EVERY !== 0) return;
    this.query ??= gl.createQuery();
    if (!this.query) return;
    gl.beginQuery(ext.TIME_ELAPSED_EXT, this.query);
    this.open = true;
  }

  end(): void {
    if (!this.open || !this.ext) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.open = false;
    this.pending = true;
  }

  private poll(ext: TimerExt): void {
    const { gl, query } = this;
    if (!query || !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return;
    this.pending = false;
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) return;
    const v = (gl.getQueryParameter(query, gl.QUERY_RESULT) as number) / 1e6;
    this.ms = this.ms === 0 ? v : this.ms + (v - this.ms) * 0.4;
  }
}
