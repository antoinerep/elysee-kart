/**
 * Bots au contact des humains — rubber-banding discret v0.8 (docs/BOTS-PACK.md, DESIGN §6).
 *
 * Demande PO : quel que soit le niveau, aucun humain esseulé. Humain en tête : 1–2 bots dans son sillage qui
 * mettent la pression sans le doubler s'il ne le « mérite » pas au vu du niveau. Humain dernier : au moins 2 bots
 * pas loin devant. Plusieurs humains : bots répartis proportionnellement entre le premier et le dernier.
 * Sans gommer les niveaux (bornes par niveau, `BOT_PACK_LEVELS`) ni se voir (effort lissé, hystérésis).
 *
 * Principe : à chaque pas, chaque bot reçoit un rôle et une bande de position [lo, hi] en « secondes de course »
 * (progression / vitesse de référence) :
 * - poursuivant (bot(s) juste derrière un humain) : [humain − PRESS_FAR, humain + pressCap] ;
 * - lièvre (bot(s) juste devant un humain) : [libre, humain + rabbitFar] ;
 * - libre : laisse [dernier humain − back, premier humain + front] en solo ; en multi, créneaux répartis entre le
 *   premier et le dernier humain (la laisse se resserre à mesure que l'écart entre humains grandit).
 * Hors de la bande (avec hystérésis), l'effort visé croît linéairement (±1 à RAMP s) ; l'effort appliqué le suit
 * avec une constante de temps TAU. Effort > 0 : le bot attaque (rythme plein, meilleurs mini-turbos, ligne
 * optimale, vmax + vmaxUp au plus) ; effort < 0 : il lève le pied (rythme, mini-turbo d'un cran de moins, ligne
 * moins fine, vmax − vmaxDown au plus). Jamais de freinage, d'arrêt ni de téléportation.
 * Neutralisé : premières secondes, dernier tiers du dernier tour à moins de FINAL_TIGHT s d'un humain, bots ou
 * humains arrivés. Le RaceManager ne l'utilise pas en Bataille ni au tutoriel (pas de bots en contre-la-montre).
 *
 * Détente (`level.lead`) : trois bots au plus devant le premier humain, à quelques dixièmes, les autres derrière le
 * dernier ; le lever de pied reste permis jusqu'à l'arrivée.
 *
 * Pur (aucune dépendance au rendu), sans allocation après construction.
 */
import type { Difficulty } from '../core/types';
import { RUBBERBAND_CAP } from '../physics/tuning';
import * as A from './aiTuning';

/** Ce que le contrôleur lit d'un concurrent (sous-ensemble de RacerState). */
export interface PackRacer {
  progress: number;
  finished: boolean;
}

/** Rôle d'un bot (debug / tests). */
export const PACK_ROLE_FREE = 0;
export const PACK_ROLE_PRESSER = 1;
export const PACK_ROLE_RABBIT = 2;

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

export class PackController {
  readonly level: A.BotPackLevel;
  /** Effort lissé appliqué, par concurrent (0 pour les humains). */
  readonly effort: Float64Array;
  /** Effort visé ce pas. */
  readonly target: Float64Array;
  /** Bande courante (secondes de course absolues) et rôle, par concurrent. */
  readonly lo: Float64Array;
  readonly hi: Float64Array;
  readonly role: Int8Array;
  private readonly active: Uint8Array;
  private readonly pos: Float64Array;
  private readonly botOrder: Int32Array;
  private readonly humanOrder: Int32Array;

  /** `n` concurrents dont les humains sont les ids 0..humans−1. */
  constructor(
    readonly n: number,
    readonly humans: number,
    difficulty: Difficulty,
  ) {
    this.level = A.BOT_PACK_LEVELS[difficulty] ?? A.BOT_PACK_LEVELS['150cc'];
    this.effort = new Float64Array(n);
    this.target = new Float64Array(n);
    this.lo = new Float64Array(n);
    this.hi = new Float64Array(n);
    this.role = new Int8Array(n);
    this.active = new Uint8Array(n);
    this.pos = new Float64Array(n);
    this.botOrder = new Int32Array(Math.max(0, n - humans));
    this.humanOrder = new Int32Array(humans);
  }

  /** Multiplicateur de vmax du concurrent `i` (1 pour un humain), borné à [1 − vmaxDown, min(1 + vmaxUp, CAP)]. */
  vmaxMult(i: number): number {
    const e = this.effort[i];
    const m = e >= 0 ? 1 + e * this.level.vmaxUp : 1 + e * this.level.vmaxDown;
    return Math.min(RUBBERBAND_CAP, m);
  }

  /**
   * Un pas. `vref` : vitesse de référence (m/s) pour convertir les écarts en secondes ; `raceTime` depuis le vert ;
   * `laps` et `trackLength` pour repérer le dernier tiers du dernier tour.
   */
  update(dt: number, raceTime: number, racers: readonly PackRacer[], laps: number, trackLength: number, vref: number): void {
    const n = this.n;
    const nh = this.humans;
    const L = this.level;
    const v = Math.max(1, vref);
    const pos = this.pos;
    for (let i = 0; i < n; i++) {
      pos[i] = racers[i].progress / v;
      this.target[i] = 0;
      this.role[i] = PACK_ROLE_FREE;
    }

    // Humains encore en course, du premier au dernier.
    let nAct = 0;
    for (let h = 0; h < nh; h++) {
      if (racers[h].finished) continue;
      let j = nAct++;
      while (j > 0 && pos[this.humanOrder[j - 1]] < pos[h]) {
        this.humanOrder[j] = this.humanOrder[j - 1];
        j--;
      }
      this.humanOrder[j] = h;
    }
    // Bots en course, du premier au dernier.
    let nBots = 0;
    for (let i = nh; i < n; i++) {
      if (racers[i].finished) continue;
      let j = nBots++;
      while (j > 0 && pos[this.botOrder[j - 1]] < pos[i]) {
        this.botOrder[j] = this.botOrder[j - 1];
        j--;
      }
      this.botOrder[j] = i;
    }

    const enabled = nAct > 0 && raceTime >= A.BOT_PACK_START_DELAY;
    if (enabled) {
      const hFirst = pos[this.humanOrder[0]];
      const hLast = pos[this.humanOrder[nAct - 1]];
      const freeLo = hLast - L.back;
      const freeHi = hFirst + L.front;
      for (let i = nh; i < n; i++) {
        this.lo[i] = freeLo;
        this.hi[i] = freeHi;
      }
      // Escortes : poursuivants puis lièvres de chaque humain, du premier au dernier.
      for (let q = 0; q < nAct; q++) {
        const h = this.humanOrder[q];
        const ph = pos[h];
        let want = q === 0 ? A.BOT_PACK_PRESSERS_FIRST : 1;
        for (let k = 0; k < nBots && want > 0; k++) {
          const b = this.botOrder[k];
          if (pos[b] >= ph || this.role[b] !== PACK_ROLE_FREE) continue;
          this.role[b] = PACK_ROLE_PRESSER;
          this.lo[b] = ph - A.BOT_PACK_PRESS_FAR;
          this.hi[b] = L.pressCap === null ? Math.max(freeHi, ph + A.BOT_PACK_HYSTERESIS) : ph + L.pressCap;
          want--;
        }
        want = q === nAct - 1 ? A.BOT_PACK_RABBITS_LAST : 1;
        for (let k = nBots - 1; k >= 0 && want > 0; k--) {
          const b = this.botOrder[k];
          if (pos[b] < ph || this.role[b] !== PACK_ROLE_FREE) continue;
          this.role[b] = PACK_ROLE_RABBIT;
          this.hi[b] = ph + L.rabbitFar;
          want--;
        }
      }
      // Bots libres : créneaux répartis entre le premier et le dernier humain.
      let nFree = 0;
      for (let k = 0; k < nBots; k++) if (this.role[this.botOrder[k]] === PACK_ROLE_FREE) nFree++;
      const spread = hFirst - hLast;
      if (nFree > 0 && spread > 0) {
        const half = spread / (2 * nFree) + A.BOT_PACK_SLOT_MARGIN;
        const wFront = Math.max(half, L.front - spread / 2);
        const wBack = Math.max(half, L.back - spread / 2);
        let f = 0;
        for (let k = 0; k < nBots; k++) {
          const b = this.botOrder[k];
          if (this.role[b] !== PACK_ROLE_FREE) continue;
          const c = hFirst - ((f + 0.5) / nFree) * spread;
          f++;
          this.lo[b] = c - wBack;
          this.hi[b] = c + wFront;
        }
      }
      // Détente : quelques bots seulement devant les humains, les autres derrière le dernier d'entre eux.
      const G = L.lead;
      if (G !== null) {
        for (let k = 0; k < nBots; k++) {
          const b = this.botOrder[k];
          const cap = k < G.leaders ? hFirst + (G.leaders - k) * G.leadGap : hLast - G.tailGap;
          if (cap >= this.hi[b]) continue;
          this.hi[b] = cap;
          this.lo[b] = Math.min(this.lo[b], cap - A.BOT_PACK_PRESS_FAR);
        }
      }
    }

    const finalStart = (laps - 1 + A.BOT_PACK_FINAL_FRACTION) * trackLength;
    const H = A.BOT_PACK_HYSTERESIS;
    const smooth = 1 - Math.exp(-Math.max(0, dt) / A.BOT_PACK_TAU);
    for (let i = nh; i < n; i++) {
      const r = racers[i];
      let tgt = 0;
      if (enabled && !r.finished) {
        let lo = this.lo[i];
        let hi = this.hi[i];
        if (hi < lo) lo = hi = (lo + hi) / 2;
        const mid = (lo + hi) / 2;
        const loIn = Math.min(lo + H, mid);
        const hiIn = Math.max(hi - H, mid);
        const p = pos[i];
        if (this.active[i] === 0) {
          if (p < lo - H || p > hi + H) this.active[i] = 1;
        } else if (p >= loIn && p <= hiIn) this.active[i] = 0;
        if (this.active[i] === 1) {
          if (p < loIn) tgt = (loIn - p) / A.BOT_PACK_RAMP;
          else if (p > hiIn) tgt = -(p - hiIn) / A.BOT_PACK_RAMP;
          tgt = clamp(tgt, -1, 1);
        }
        // Fin de course méritée : dernier tiers du dernier tour, au contact d'un humain ⇒ pilotage naturel.
        if (r.progress >= finalStart) {
          for (let q = 0; q < nAct; q++) {
            if (Math.abs(p - pos[this.humanOrder[q]]) < A.BOT_PACK_FINAL_TIGHT) {
              // Détente : le lever de pied tient jusqu'à l'arrivée, sinon le peloton avale le débutant au dernier virage.
              if (L.lead !== null && tgt < 0) break;
              tgt = 0;
              this.active[i] = 0;
              break;
            }
          }
        }
      } else this.active[i] = 0;
      this.target[i] = tgt;
      this.effort[i] += (tgt - this.effort[i]) * smooth;
    }
  }
}
