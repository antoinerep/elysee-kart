/**
 * Coup d'État (DESIGN §5.7, docs/objets-2.md §2.3, §3.2 et §5.2) : le dernier échange sa place avec le premier. Ici : le tirage,
 * l'annonce, l'attente d'un endroit sûr, le fondu et la scène. L'échange lui-même (place, vitesse, tour, porte) appartient à la course :
 * `RaceContext.swapPlaces`. L'objet reste en main jusqu'à l'échange : s'il ne peut pas se faire, rien n'est perdu.
 *
 * Mise en scène : un fauteuil doré, une écharpe, un tabouret. Ni arme, ni uniforme, ni foule, ni événement ou personne réels.
 */
import * as THREE from 'three';
import type { GameEvent, RaceContext, RacerState } from '../core/types';
import { createRng } from '../ai/rng';
import * as T from '../physics/tuning';
import { createCoupMeshes, type CoupMeshes } from './coupVisuals';
import * as I from './itemTuning';
import type { RareLocks } from './rare';
import { prepareSwapSafe, swapClear, swapSafe } from './swapSafe';

/** Décale la graine : ce tirage ne change ni la roulette, ni la Révolution, ni la Valise, ni les bots. */
const SEED_SALT = 0xc0fa11;
/** Invité : sans nouvelle de l'hôte passé ce délai (s), la scène s'arrête. */
const NET_LOST = I.COUP_WARN + I.COUP_WAIT_MAX + 2;

export type CoupPhase = 'idle' | 'warn' | 'wait' | 'fade';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const smooth = (v: number): number => {
  const k = v < 0 ? 0 : v > 1 ? 1 : v;
  return k * k * (3 - 2 * k);
};
const frac = (v: number): number => v - Math.floor(v);

/** Chance (0..1) par tirage : le dernier seul. */
export function coupChance(rank: number, racerCount: number): number {
  return racerCount >= I.RARE_MIN_KARTS && rank === racerCount ? I.COUP_CHANCE : 0;
}

export class CoupSystem {
  readonly meshes: CoupMeshes;
  phase: CoupPhase = 'idle';
  /** Index du lanceur et du kart visé (−1 : aucun). Pendant l'annonce, le visé est celui qui mène à cet instant. */
  by = -1;
  target = -1;
  /** Tirages rares tentés (équilibrage). */
  tries = 0;
  private readonly rng: () => number;
  /** Temps depuis l'appui, depuis la fin de l'annonce et depuis le début du fondu (s). */
  private t = 0;
  private waited = 0;
  private fadeT = 0;
  /** Noir à l'écran (0..1) des deux joueurs, et temps restant de la scène d'après (s). */
  private dark = 0;
  private show = 0;
  private up = -1;
  private down = -1;
  /** Invité en ligne : l'hôte seul fait avancer les étapes. */
  private net = false;

  constructor(
    private ctx: RaceContext,
    seed: number,
    private readonly rare: RareLocks,
    /** Kart en hauteur, ou cage en attente au-dessus de lui : on patiente. */
    private readonly held: (index: number) => boolean,
    /** Les places viennent de changer : traînées coupées et, sauf chez un invité (`net`), objet consommé et consolation. */
    private readonly swapped: (by: number, target: number, net: boolean) => void,
  ) {
    this.rng = createRng((ctx.seed ?? seed) ^ SEED_SALT);
    this.meshes = createCoupMeshes();
    if (!ctx.arena) prepareSwapSafe(ctx.track);
  }

  // ───────────────────────── Tirage ─────────────────────────

  /** Tirage rare, avant la table ordinaire. Vrai : Coup d'État. */
  draw(r: RacerState, index: number): boolean {
    const chance = coupChance(r.rank, this.ctx.racers.length);
    if (chance <= 0 || !this.possible() || !this.rare.open(index, 'coupEtat') || this.targetOf(index) < 0) return false;
    this.tries++;
    if (this.rng() >= chance) return false;
    this.rare.drawn = true;
    return true;
  }

  /** Relais, Bataille, Conjugaison : pas d'échange. Circuits à chutes : une place perdue y coûte un tour. */
  private possible(): boolean {
    return !!this.ctx.swapPlaces && !this.ctx.track.fall;
  }

  // ───────────────────────── Usage ─────────────────────────

  /** Kart visé par le n° `index`, ou −1 : le premier ; Coalitions : l'adversaire le mieux classé, devant lui. */
  targetOf(index: number): number {
    const racers = this.ctx.racers;
    const r = racers[index];
    let best = -1;
    for (let i = 0; i < racers.length; i++) {
      const o = racers[i];
      if (o.rank >= r.rank || (r.team && o.team === r.team) || (best >= 0 && o.rank > racers[best].rank)) continue;
      best = i;
    }
    if (best < 0 || (!r.team && racers[best].rank !== 1)) return -1;
    const o = racers[best];
    if (o.finished || r.finished) return -1;
    // En 50cc et 100cc, un bot ne renverse jamais un humain.
    const d = this.ctx.difficulty;
    return !r.isPlayer && o.isPlayer && (d === '50cc' || d === '100cc') ? -1 : best;
  }

  /** Appui : faux si personne ne peut être visé (l'objet reste en main). */
  press(index: number): boolean {
    if (this.phase !== 'idle' || !this.possible() || this.rare.expired()) return false;
    const target = this.targetOf(index);
    if (target < 0) return false;
    this.begin(index, target, 0);
    this.net = false;
    return true;
  }

  private begin(by: number, target: number, age: number): void {
    this.phase = 'warn';
    this.by = by;
    this.target = target;
    this.t = Math.max(0, age);
    this.waited = this.fadeT = 0;
  }

  /** Ce kart lance ou subit le Coup d'État en cours, ou vient de le vivre. */
  on(index: number): boolean {
    return (this.phase !== 'idle' && (index === this.by || index === this.target)) || (this.show > 0 && (index === this.up || index === this.down));
  }

  /** Secondes avant l'échange (0 : il attend le bon moment). */
  get left(): number {
    return Math.max(0, I.COUP_WARN - this.t);
  }

  /** Noir (0..1) dans la vue du joueur n° `index`. */
  veil(index: number): number {
    if (this.dark <= 0) return 0;
    const mine = this.phase !== 'idle' ? index === this.by || index === this.target : index === this.up || index === this.down;
    return mine ? this.dark : 0;
  }

  update(dt: number, ctx: RaceContext): void {
    this.ctx = ctx;
    this.dark = Math.max(0, Math.min(1, this.dark + (this.phase === 'fade' ? dt : -dt) / I.COUP_FADE));
    if (this.show > 0) this.show = Math.max(0, this.show - dt);
    if (this.phase === 'idle') return;
    this.t += dt;
    if (this.phase === 'warn') {
      // Le premier du moment est prévenu ; à la fin de l'annonce, il est visé pour de bon.
      const target = this.targetOf(this.by);
      if (target >= 0) this.target = target;
      else if (!this.net) return this.stop();
      if (this.t >= I.COUP_WARN) this.phase = 'wait';
    }
    if (this.net) {
      if (this.t > NET_LOST) this.phase = 'idle';
      return;
    }
    if (this.gone()) return this.stop();
    if (this.phase === 'warn') return;
    this.waited += dt;
    const ready = this.ready(this.by) && this.ready(this.target);
    if (this.phase === 'wait') {
      if (ready) {
        this.phase = 'fade';
        this.fadeT = 0;
        this.tell(3);
      } else if (this.waited >= I.COUP_WAIT_MAX) this.stop();
      return;
    }
    this.fadeT += dt;
    if (!ready) {
      this.phase = 'wait';
      this.tell(2);
      return;
    }
    if (this.fadeT < I.COUP_FADE - 1e-9) return;
    this.fire();
  }

  /** Lanceur sans l'objet ou passé devant, l'un des deux arrivé, ou fin de course trop proche : plus d'échange. */
  private gone(): boolean {
    const r = this.ctx.racers[this.by];
    const o = this.ctx.racers[this.target];
    return r.item !== 'coupEtat' || r.finished || o.finished || r.rank < o.rank || this.rare.expired();
  }

  private ready(index: number): boolean {
    const k = this.ctx.racers[index].kart;
    return k.swapReady === true && !this.held(index) && swapSafe(this.ctx.track, k.trackT ?? 0) && swapClear(this.ctx.track, k.position);
  }

  private fire(): void {
    const c = this.ctx;
    const { by, target } = this;
    c.swapPlaces?.(by, target, I.COUP_EDGE_MARGIN, I.COUP_PROTECT_TIME);
    this.rare.swap(by, target);
    this.finish(by, target);
    this.swapped(by, target, false);
    c.emit({
      type: 'coup', racerId: c.racers[by].id, targetId: c.racers[target].id, count: 1, power: 'coupEtat',
      fx: [by, target].map((i) => {
        const { position: p, speed } = c.racers[i].kart;
        return { p: 0, l: 0, x: p.x, y: p.y, z: p.z, w: speed, a: c.raceTime, b: 0, c: 0, t: c.racers[i].id };
      }),
    });
  }

  private finish(by: number, target: number): void {
    this.phase = 'idle';
    this.dark = 1;
    this.show = I.COUP_SHOW_TIME;
    this.up = by;
    this.down = target;
  }

  /** Abandonné : l'objet est toujours en main. Fin de course : `ItemSystem` le change en Coalition Boost. */
  private stop(): void {
    this.phase = 'idle';
    this.tell(0, this.rare.expired() ? undefined : I.COUP_REFUSED);
  }

  private tell(count: number, label?: string): void {
    const racers = this.ctx.racers;
    this.ctx.emit({ type: 'coup', racerId: racers[this.by].id, targetId: this.target >= 0 ? racers[this.target].id : undefined, count, label, power: 'coupEtat' });
  }

  /** En ligne, invité : étape annoncée par l'hôte il y a `age` s. */
  mirror(e: GameEvent, age: number): void {
    const racers = this.ctx.racers;
    const by = racers.findIndex((r) => r.id === e.racerId);
    const target = racers.findIndex((r) => r.id === e.targetId);
    if (by < 0) return;
    this.net = true;
    if (e.type === 'itemUse') this.begin(by, target, age);
    else if (e.count === 3 && target >= 0) {
      if (this.phase === 'idle') this.begin(by, target, I.COUP_WARN);
      this.target = target;
      this.phase = 'fade';
      this.dark = Math.min(1, Math.max(this.dark, age / I.COUP_FADE));
    } else if (e.count === 1 && target >= 0) {
      this.finish(by, target);
      this.swapped(by, target, true);
    } else this.phase = e.count === 2 ? 'wait' : 'idle';
  }

  // ───────────────────────── Rendu ─────────────────────────

  render(alpha: number, time: number): void {
    const m = this.meshes;
    const back = (1 - alpha) * T.FIXED_DT;
    let nSeat = 0;
    let nStool = 0;
    let nConf = 0;
    const racers = this.ctx.racers;
    if (this.phase !== 'idle') {
      // Annonce : le même fauteuil au-dessus des deux karts ; il tourne de plus en plus vite.
      const u = Math.min(1, this.t / I.COUP_WARN);
      const pop = smooth(this.t / 0.25);
      for (let k = 0; k < 2; k++) {
        const i = k ? this.target : this.by;
        if (i < 0) continue;
        this.above(racers[i], back, Math.sin(time * 5) * 0.12);
        _q.setFromEuler(_e.set(0, racers[i].kart.yaw + (2 + 4 * u) * this.t, 0));
        m.seats.setMatrixAt(nSeat++, _m.compose(_p, _q, _s.setScalar(Math.max(0.01, I.COUP_SHOW_SCALE * pop * (1 + 0.15 * u)))));
      }
    } else if (this.show > 0 && this.up >= 0) {
      const age = I.COUP_SHOW_TIME - this.show;
      const pop = smooth(age / 0.3) * smooth(this.show / 0.35);
      const a = racers[this.up];
      // Nouveau premier : le fauteuil, bien calé, dossier vers l'avant de la course, sous une pluie de confettis.
      this.above(a, back, Math.abs(Math.sin(age * 6)) * 0.35 * Math.exp(-age));
      _q.setFromEuler(_e.set(0, a.kart.yaw + Math.PI + Math.sin(age * 3) * 0.35, 0));
      m.seats.setMatrixAt(nSeat++, _m.compose(_p, _q, _s.setScalar(Math.max(0.01, 1.15 * I.COUP_SHOW_SCALE * pop))));
      for (let j = 0; j < I.COUP_CONFETTI; j++) {
        const h = frac(j * 0.6180339);
        const v = frac(time * (0.5 + 0.3 * h) + h * 5.1);
        const w = j * 2.399963;
        const r = (0.5 + 2.6 * frac(j * 0.7548777)) * Math.sqrt(v);
        this.above(a, back, 0);
        _p.x += Math.cos(w) * r;
        _p.z += Math.sin(w) * r;
        _p.y += 1.4 - v * 3.6;
        _q.setFromEuler(_e.set(time * 6 + j, time * 4 + j * 1.7, time * 5 + j));
        m.confetti.setMatrixAt(nConf++, _m.compose(_p, _q, _s.setScalar(Math.max(0.01, pop * Math.min(1, (1 - v) * 5)))));
      }
      // Ancien premier : un tabouret qui boite.
      const b = racers[this.down];
      this.above(b, back, 0);
      _q.setFromEuler(_e.set(0, b.kart.yaw + age, Math.sin(age * 9) * 0.22 * Math.exp(-age * 0.8)));
      m.stools.setMatrixAt(nStool++, _m.compose(_p, _q, _s.setScalar(Math.max(0.01, pop))));
    }
    m.show(nSeat, nStool, nConf);
  }

  /** Point au-dessus du kart, à `lift` m de sa place habituelle, écrit dans `_p`. */
  private above(r: RacerState, back: number, lift: number): void {
    const k = r.kart;
    _p.set(k.position.x - k.velocity.x * back, k.position.y + I.COUP_SHOW_HEIGHT + lift, k.position.z - k.velocity.z * back);
  }

  dispose(): void {
    this.meshes.dispose();
  }
}
