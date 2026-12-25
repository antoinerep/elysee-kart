/**
 * Règle de chute d'un circuit sans barrière (docs/circuit-tres-dur.md §4) : où chacun revient, drapeaux, compteurs,
 * voile de l'image et fermeture de la course. Créé par le RaceManager seulement si `TrackData.fall` existe.
 * Le Kart décide qu'une chute est définitive et joue la chute, puis la dépose ; ce module choisit l'endroit et la durée.
 * Aucune allocation par pas, hors événements.
 */
import type { FallMode, FallReturn, FallRule, GameEvent, RacerState, TrackData } from './types';
import type { Kart } from '../physics/Kart';
import * as T from '../physics/tuning';

/** Ce que la course prête à la règle de chute. */
export interface FallHost {
  readonly track: TrackData;
  readonly racers: readonly RacerState[];
  readonly karts: readonly Kart[];
  readonly gates: readonly number[];
  readonly demo: boolean;
  emit(e: GameEvent): void;
  loseCoins(id: number, n: number): void;
  /** La ligne de départ a déjà été franchie. */
  started(id: number): boolean;
  /** Le concurrent `id` repart de `t` : portes suivantes à refaire, tour inchangé. */
  restartAt(id: number, t: number): void;
}

export class FallDirector {
  readonly rule: FallRule;
  readonly mode: FallMode;
  /** Contre-la-montre : toujours strict, sans limite. */
  readonly timeTrial: boolean;
  /** Retours au départ déjà subis dans la course. */
  readonly starts: number[] = [];
  /** Voile de l'image par concurrent, 0 (rien) à 1 (couvert). */
  readonly veil: number[] = [];
  /** Dernier retour décidé ; null après un simple « Se replacer » ou une chute après l'arrivée. */
  readonly last: (FallReturn | null)[] = [];
  /** Temps restant avant la fermeture de la course (s) ; −1 tant qu'elle n'est pas décidée. */
  closeIn = -1;
  private readonly host: FallHost;
  private readonly away: boolean[] = [];
  private readonly since: number[] = [];
  private readonly total: number[] = [];
  private readonly lane: number[] = [];
  private readonly dest: number[] = [];
  private readonly lapSeen: number[] = [];

  constructor(host: FallHost, rule: FallRule, mode: FallMode, timeTrial: boolean) {
    this.host = host;
    this.rule = rule;
    this.mode = timeTrial ? 'strict' : mode;
    this.timeTrial = timeTrial;
    for (const r of host.racers) {
      r.falls = 0;
      r.flag = 0;
      this.starts.push(0);
      this.veil.push(0);
      this.last.push(null);
      this.away.push(false);
      this.since.push(0);
      this.total.push(0);
      this.lane.push(0);
      this.dest.push(-1);
      this.lapSeen.push(r.lap);
    }
  }

  /** Touche « Se replacer » : une chute au-dessus du vide ; sur la route, retour au dernier drapeau. */
  request(id: number): void {
    const k = this.host.karts[id];
    if (!k || k.respawnTime > 0) return;
    if (!this.host.track.sampleGround(k.position.x, k.position.z)) k.beginReturn(false);
    else if (this.host.racers[id].finished || !this.host.started(id) || this.flagBehind(id) < 0) k.resetToTrack();
    else k.beginReturn(true);
  }

  /** Après la physique des karts, avant les chocs. */
  step(dt: number): void {
    const { karts, racers } = this.host;
    for (let i = 0; i < karts.length; i++) {
      const k = karts[i];
      const r = racers[i];
      if (r.lap !== this.lapSeen[i]) {
        this.lapSeen[i] = r.lap;
        r.flag = 0;
      }
      if (k.returning && !this.away[i]) {
        this.away[i] = true;
        this.decide(i, k, r);
      } else if (!k.returning && this.away[i]) {
        this.away[i] = false;
        if (!k.returnHeld && !r.finished) this.dropItem(r); // une boîte frôlée pendant la chute
        if (!r.finished) this.host.restartAt(i, this.dest[i]);
      }
      this.stepVeil(i, k, dt);
      if (k.respawnTime <= 0 && k.grounded) this.checkFlags(k, r);
    }
  }

  private dropItem(r: RacerState): void {
    r.item = null;
    r.rouletteTime = 0;
  }

  /** Un kart quitte la route : où, et dans combien de temps ? */
  private decide(i: number, k: Kart, r: RacerState): void {
    const held = k.returnHeld;
    let kind: FallReturn = 'flag';
    if (!held && !r.finished) {
      kind = this.kindFor(i, k);
      if (kind === 'start') this.starts[i]++;
      r.falls = (r.falls ?? 0) + 1;
      this.dropItem(r);
      this.host.loseCoins(i, T.FALL_COINS_LOST);
    }
    const start = T.FALL_START_OFFSET / this.host.track.length;
    const flag = held ? this.flagBehind(i) : (r.flag ?? 0);
    const t = kind === 'start' || flag <= 0 ? start : this.rule.flags[flag - 1].t;
    this.dest[i] = t;
    this.lane[i] = this.freeLane(i, t);
    this.since[i] = 0;
    this.total[i] = kind === 'start' ? T.FALL_RETURN_TIME : T.FALL_FLAG_TIME;
    this.drop(i, k, t);
    this.last[i] = held || r.finished ? null : kind;
    if (!r.finished) this.host.emit({ type: 'fall', racerId: r.id, fall: kind });
  }

  /** Dépose au paramètre `t`, dans la file choisie. */
  private drop(i: number, k: Kart, t: number): void {
    const half = this.host.track.halfWidthAt?.(t) ?? this.host.track.roadHalfWidth;
    const edge = T.FALL_LANES[T.FALL_LANES.length - 1];
    k.setReturn(this.total[i], t, (T.FALL_LANES[this.lane[i]] * Math.min(edge, Math.max(0, half - T.FALL_LANE_MARGIN))) / edge);
  }

  /** Fusion : le kart `i` revient avec `lead`, déjà en route vers sa dépose, dans une autre file. Ni chute comptée, ni objet ou pièce perdus. */
  follow(i: number, lead: number): void {
    const k = this.host.karts[i];
    k.beginReturn(true);
    this.away[i] = true;
    this.dest[i] = this.dest[lead];
    this.lane[i] = this.freeLane(i, this.dest[i]);
    this.since[i] = 0;
    this.total[i] = this.total[lead];
    this.drop(i, k, this.dest[i]);
    this.last[i] = null;
  }

  private kindFor(i: number, k: Kart): FallReturn {
    if (this.timeTrial) return 'start';
    if (this.mode === 'soft') return 'flag';
    if (k.pushedTime > 0) return 'pushed';
    const max = this.host.racers[i].isPlayer && !this.host.demo ? T.FALL_STRICT_MAX : T.FALL_STRICT_MAX_BOT;
    return this.starts[i] >= max ? 'mercy' : 'start';
  }

  /** Dernier drapeau validé derrière le kart (0 = départ), −1 s'il est avant le point de départ. */
  private flagBehind(i: number): number {
    const r = this.host.racers[i];
    const g = this.host.gates;
    const lo = g[(r.nextCheckpoint + g.length - 1) % g.length];
    let t = this.host.karts[i].trackT;
    if (t - lo > 0.5) t -= 1;
    else if (lo - t > 0.5) t += 1;
    let f = r.flag ?? 0;
    while (f > 0 && this.rule.flags[f - 1].t > t) f--;
    return f === 0 && t * this.host.track.length < T.FALL_START_OFFSET ? -1 : f;
  }

  /** File préférée du concurrent, ou la première libre si un autre y est déposé au même moment. */
  private freeLane(i: number, t: number): number {
    const n = T.FALL_LANES.length;
    for (let s = 0; s < n; s++) {
      const l = (i + s) % n;
      let free = true;
      for (let j = 0; j < this.away.length && free; j++)
        if (j !== i && this.dest[j] === t && this.lane[j] === l && this.host.karts[j].respawnTime > 0) free = false;
      if (free) return l;
    }
    return i % n;
  }

  /** Drapeaux validés en roulant dessus, au sol, une fois toutes les portes qui précèdent franchies. */
  private checkFlags(k: Kart, r: RacerState): void {
    const flags = this.rule.flags;
    const L = this.host.track.length;
    const done = r.finished ? Infinity : r.progress - (r.lap - 1) * L;
    for (let f = r.flag ?? 0; f < flags.length; f++) {
      const past = (k.trackT - flags[f].t) * L;
      if (past < 0) return;
      if (past > T.FALL_FLAG_ZONE || done < flags[f].t * L) continue;
      r.flag = f + 1;
      if (!r.finished) this.host.emit({ type: 'flag', racerId: r.id, count: f + 1 });
    }
  }

  /** Une seule montée, une seule descente : aucun clignotement. */
  private stepVeil(i: number, k: Kart, dt: number): void {
    if (k.returning) {
      this.since[i] += dt;
      const latest = Math.min(T.FALL_SEEN_TIME, this.total[i] - T.RESPAWN_TIME - T.FALL_VEIL_IN);
      const deep = k.returnHeld || k.fallEdgeY - k.position.y >= T.FALL_VEIL_DEPTH || this.since[i] >= latest;
      if (deep || this.veil[i] > 0) this.veil[i] = Math.min(1, this.veil[i] + dt / T.FALL_VEIL_IN);
    } else if (this.veil[i] > 0) this.veil[i] = Math.max(0, this.veil[i] - dt / T.FALL_VEIL_OUT);
  }

  /** La course se ferme FALL_RACE_CLOSE s après le dernier bot (sans bot : après le premier joueur arrivé). Vrai = c'est l'heure. */
  shouldClose(now: number, humans: number): boolean {
    const rs = this.host.racers;
    let from = -1;
    if (rs.length > humans) {
      for (let i = humans; i < rs.length; i++) {
        if (!rs[i].finished) return false;
        from = Math.max(from, rs[i].finishTime);
      }
    } else for (let i = 0; i < humans; i++) if (rs[i].finished && (from < 0 || rs[i].finishTime < from)) from = rs[i].finishTime;
    if (from < 0) return false;
    this.closeIn = Math.max(0, from + T.FALL_RACE_CLOSE - now);
    return this.closeIn <= 0;
  }
}
