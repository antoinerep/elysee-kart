/**
 * Étiquettes de nom qui se recouvrent : laquelle s'affiche. Fonction pure (ni three ni navigateur), sans allocation.
 * La plus proche gagne (un vrai joueur avant un bot) ; celle qui la recouvrirait s'efface en fondu, et revient quand la
 * place se libère. Un retard à la disparition et à la réapparition évite le clignotement.
 */
import {
  NAME_TAG_FADE_IN_TIME, NAME_TAG_FADE_OUT_TIME, NAME_TAG_HIDE_DELAY, NAME_TAG_KEEP_BONUS, NAME_TAG_SHOW_DELAY, NAME_TAG_SHOW_MARGIN,
} from '../physics/tuning';

/** Une case par étiquette. Les tableaux d'entrée sont remplis à chaque image par l'appelant, pour UNE vue. */
export class TagDeclutter {
  /** Entrée : étiquette candidate (ni masquée ni hors champ). */
  readonly present: Uint8Array;
  /** Entrée : rectangle à l'écran [centre x, centre y, demi-largeur, demi-hauteur], même repère pour toutes. */
  readonly box: Float64Array;
  /** Entrée : distance à la caméra (m). */
  readonly depth: Float64Array;
  /** Entrée : vrai joueur (passe avant les bots). */
  readonly human: Uint8Array;
  /** Sortie : opacité 0..1. */
  readonly alpha: Float32Array;
  private readonly shown: Uint8Array;
  private readonly known: Uint8Array;
  /** Place libre à l'image d'avant : elle seule a l'avantage, pour que deux voisines ne se l'échangent pas sans fin. */
  private readonly won: Uint8Array;
  private readonly timer: Float32Array;
  private readonly rank: Int32Array;
  private readonly key: Float64Array;
  private readonly kept: Int32Array;

  constructor(n: number) {
    this.present = new Uint8Array(n);
    this.box = new Float64Array(n * 4);
    this.depth = new Float64Array(n);
    this.human = new Uint8Array(n);
    this.alpha = new Float32Array(n);
    this.shown = new Uint8Array(n);
    this.known = new Uint8Array(n);
    this.won = new Uint8Array(n);
    this.timer = new Float32Array(n);
    this.rank = new Int32Array(n);
    this.key = new Float64Array(n);
    this.kept = new Int32Array(n);
  }

  /** Avance de `dt` s. Une étiquette qui n'était pas candidate à l'image d'avant prend aussitôt son état. */
  step(dt: number): void {
    const { present, known, won, shown, timer, alpha, rank, key, kept, box } = this;
    let n = 0;
    for (let i = 0; i < present.length; i++) {
      if (!present[i]) {
        known[i] = 0;
        alpha[i] = 0;
        continue;
      }
      // Priorité (petit = gagne) : joueur réel, puis distance ; celle qui avait la place garde un léger avantage.
      const k = (this.human[i] ? 0 : 1e6) + this.depth[i] * (known[i] && won[i] ? NAME_TAG_KEEP_BONUS : 1);
      let j = n++;
      for (; j > 0 && key[j - 1] > k; j--) {
        key[j] = key[j - 1];
        rank[j] = rank[j - 1];
      }
      key[j] = k;
      rank[j] = i;
    }
    let count = 0;
    for (let r = 0; r < n; r++) {
      const i = rank[r];
      const a = i * 4;
      // Une étiquette effacée ne revient que s'il reste un peu d'air autour d'elle.
      const m = known[i] && !shown[i] ? NAME_TAG_SHOW_MARGIN * box[a + 3] : 0;
      let free = true;
      for (let q = 0; q < count && free; q++) {
        const b = kept[q] * 4;
        free = Math.abs(box[a] - box[b]) >= box[a + 2] + box[b + 2] + m || Math.abs(box[a + 1] - box[b + 1]) >= box[a + 3] + box[b + 3] + m;
      }
      if (free) kept[count++] = i;
      const want = free ? 1 : 0;
      won[i] = want;
      if (!known[i]) {
        known[i] = 1;
        shown[i] = want;
        alpha[i] = want;
        timer[i] = 0;
        continue;
      }
      if (want === shown[i]) timer[i] = 0;
      else if ((timer[i] += dt) >= (want ? NAME_TAG_SHOW_DELAY : NAME_TAG_HIDE_DELAY)) {
        shown[i] = want;
        timer[i] = 0;
      }
      alpha[i] = shown[i] ? Math.min(1, alpha[i] + dt / NAME_TAG_FADE_IN_TIME) : Math.max(0, alpha[i] - dt / NAME_TAG_FADE_OUT_TIME);
    }
  }
}
