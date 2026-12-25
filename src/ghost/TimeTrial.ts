/**
 * Contrôleur fantôme d'une course (créé par le Game) :
 * - `mode: 'timeTrial'` : enregistre le joueur (30 Hz), compare ses temps intermédiaires à chaque porte au
 *   fantôme choisi, enregistre à l'ARRIVÉE le meilleur tour et la course dans le `GhostStore` ;
 * - `mode: 'replay'` : course solo normale avec l'option « fantôme du record » : lecture seule.
 * Le fantôme d'un tour rejoue chaque tour (temps relatif au début du tour) ; celui d'une course suit le temps de course.
 * `afterStep` et `render` n'allouent rien.
 */
import type * as THREE from 'three';
import type { RaceManager } from '../core/RaceManager';
import { getCharacter } from '../data/characters';
import { FIXED_DT } from '../physics/tuning';
import { GhostRecorder, formatGhostTime, type GhostData } from './GhostData';
import { GhostModel } from './GhostModel';
import { GhostPlayback, createPose, type GhostPose } from './GhostPlayback';
import type { GhostStore, GhostSubmitResult } from './GhostStore';
import { t } from '../i18n';

/** Choix du fantôme au lancement d'un contre-la-montre. */
export type GhostChoice = 'lap' | 'race' | 'none';

export interface TimeTrialOptions {
  mode: 'timeTrial' | 'replay';
  trackId: string;
  characterId: string;
  laps: number;
  ghost: GhostData | null;
  /** Fantôme reçu par lien (« Fantôme d'un ami »). */
  friend?: boolean;
}

export interface TimeTrialFinish {
  total: number;
  bestLap: number;
  bestLapIndex: number;
  lap: GhostSubmitResult | null;
  race: GhostSubmitResult | null;
}

export class TimeTrial {
  readonly opts: TimeTrialOptions;
  readonly recorder: GhostRecorder | null;
  readonly playback: GhostPlayback | null;
  readonly model: GhostModel | null;
  readonly label: string;
  /** Appelé à chaque passage de porte comparable : écart (s, négatif = en avance) et temps du joueur. */
  onSplit: ((delta: number, time: number) => void) | null = null;
  /** Dernier écart affiché (debug / tests). */
  lastSplit: number | null = null;
  splitCount = 0;
  /** Le joueur a été repris par l'IA avant l'arrivée : rien n'est enregistré. */
  tainted = false;
  finished: TimeTrialFinish | null = null;
  /** Dernier fantôme enregistré (meilleur tour de la course), pour le lien de partage. */
  lastLapGhost: GhostData | null = null;
  private readonly pose: GhostPose = createPose();
  private prevNext = -1;
  private prevLap = 1;
  private passCount = 0;
  private returns = 0;
  private swaps = 0;
  /** Temps-fantôme courant (debug). */
  ghostTime = 0;

  constructor(scene: THREE.Scene, opts: TimeTrialOptions) {
    this.opts = opts;
    this.recorder = opts.mode === 'timeTrial' ? new GhostRecorder() : null;
    const g = opts.ghost && opts.ghost.count >= 2 ? opts.ghost : null;
    this.playback = g ? new GhostPlayback(g) : null;
    this.label = g ? `${opts.friend ? t('ghost.friend') : t('ghost.name')} — ${formatGhostTime(g.time)}` : '';
    this.model = g ? new GhostModel(getCharacter(g.characterId), this.label) : null;
    if (this.model) {
      this.model.visible = false;
      scene.add(this.model.root);
    }
  }

  /** Après chaque pas fixe de course : enregistrement + temps intermédiaires. */
  afterStep(race: RaceManager, dt: number): void {
    const r = race.racers[0];
    if (this.prevNext < 0) {
      this.prevNext = r.nextCheckpoint;
      this.prevLap = r.lap;
    }
    if (r.finished && this.finished) return;
    if (!r.finished && race.isAutopilot(0)) this.tainted = true;
    const rec = this.recorder;
    if (rec && !r.finished) rec.step(race.raceTime, dt, race.karts[0]);
    const next = r.nextCheckpoint;
    if (race.karts[0].returnCount !== this.returns) {
      // Chute : les portes à refaire ne comptent qu'à leur nouveau passage.
      this.returns = race.karts[0].returnCount;
      if (rec) this.passCount -= rec.rewind(r.lap, next);
      this.prevNext = next;
    }
    if (race.karts[0].swapCount !== this.swaps) {
      // Coup d'État : tour et porte échangés, rien n'a été franchi.
      this.swaps = race.karts[0].swapCount;
      this.prevNext = next;
      this.prevLap = r.lap;
    }
    if (next === this.prevNext && r.lap === this.prevLap) return;
    const n = race.gates.length;
    let lap = this.prevLap;
    const now = race.raceTime;
    for (let g = this.prevNext, guard = 0; g !== next && guard < n; g = (g + 1) % n, guard++) {
      const lapDone = g === 0 && r.lap > lap;
      if (g === 0 && !lapDone) {
        // franchissement initial de la ligne (grille derrière) : passage de course seulement
        rec?.addPass(0, now, lap);
        this.compare(race, -1, now);
        continue;
      }
      rec?.addPass(g, now, lap);
      this.compare(race, g, now);
      if (lapDone) {
        lap++;
        rec?.setLapStart(lap, race.lapStartOf(0));
      }
    }
    if (r.lap !== lap && r.lap > lap) {
      lap = r.lap;
      rec?.setLapStart(lap, race.lapStartOf(0));
    }
    this.prevNext = next;
    this.prevLap = r.lap;
  }

  /** Compare le passage à la porte `gate` (-1 = franchissement initial) au fantôme. */
  private compare(race: RaceManager, gate: number, now: number): void {
    const pb = this.playback;
    const k = this.passCount++;
    if (!pb || this.opts.mode !== 'timeTrial') return;
    let mine: number;
    let ghostT: number | null;
    if (pb.data.kind === 'race') {
      mine = now;
      ghostT = pb.split(k);
    } else {
      if (gate < 0) return;
      const n = race.gates.length;
      if (pb.data.splits.length !== n) return;
      mine = gate === 0 ? race.lastLapOf(0) : now - race.lapStartOf(0);
      ghostT = pb.split(gate === 0 ? n - 1 : gate - 1);
    }
    if (ghostT === null) return;
    this.lastSplit = mine - ghostT;
    this.splitCount++;
    this.onSplit?.(this.lastSplit, mine);
  }

  /** Temps-fantôme correspondant à l'instant de rendu. */
  private ghostTimeFor(race: RaceManager, alpha: number): number {
    const t = race.raceTime - (1 - alpha) * FIXED_DT;
    return this.playback?.data.kind === 'lap' ? t - race.lapStartOf(0) : t;
  }

  /** Visuel du fantôme (appelé à chaque frame). */
  render(race: RaceManager, alpha: number, dt: number): void {
    const m = this.model;
    const pb = this.playback;
    if (!m || !pb) return;
    const r = race.racers[0];
    const t = this.ghostTimeFor(race, alpha);
    this.ghostTime = t;
    pb.sampleAt(t, this.pose);
    const show = !r.finished && !this.pose.ended;
    if (m.visible !== show) m.visible = show;
    if (show) m.update(this.pose, dt);
  }

  /** Position du fantôme (debug / tests), null si masqué. */
  ghostPosition(): [number, number, number] | null {
    const m = this.model;
    return m && m.visible ? [m.root.position.x, m.root.position.y, m.root.position.z] : null;
  }

  /**
   * Arrivée du joueur (contre-la-montre) : extrait le meilleur tour et la course, les soumet au stockage.
   * Rien si le joueur a été repris par l'IA ou si son temps est estimé.
   */
  finish(race: RaceManager, store: GhostStore): TimeTrialFinish | null {
    const rec = this.recorder;
    if (this.finished || !rec || this.tainted || race.isEstimated(0)) return this.finished;
    const r = race.racers[0];
    const laps = race.laps;
    const total = r.finishTime;
    let best = Infinity;
    let bestIdx = 1;
    for (let l = 1; l <= laps; l++) {
      const s = rec.lapStart[l];
      const e = l === laps ? total : rec.lapStart[l + 1];
      const lt = e - s;
      if (lt > 0 && lt < best) {
        best = lt;
        bestIdx = l;
      }
    }
    const meta = { trackId: this.opts.trackId, characterId: this.opts.characterId };
    let lapRes: GhostSubmitResult | null = null;
    let raceRes: GhostSubmitResult | null = null;
    if (Number.isFinite(best) && rec.count >= 2) {
      const s = rec.lapStart[bestIdx];
      const lapGhost = rec.extractLap(bestIdx, s, s + best, meta);
      this.lastLapGhost = lapGhost;
      lapRes = store.submit(lapGhost);
      raceRes = store.submit(rec.extractRace(laps, total, meta));
    }
    this.finished = { total, bestLap: best, bestLapIndex: bestIdx, lap: lapRes, race: raceRes };
    return this.finished;
  }

  dispose(): void {
    this.model?.dispose();
    this.onSplit = null;
  }
}
