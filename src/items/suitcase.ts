/**
 * Grosse Valise et cage dorée (DESIGN §5.5, docs/objets-2.md §2.1 et §4).
 *
 * Valise : suspense, puis 2 chances sur 3 d'un énorme boost, 1 sur 3 d'une cage. Le résultat est tiré à l'appui (graine de
 * la course, suite à part) et gardé secret pendant le suspense : en ligne, l'invité le reçoit avant la fin et le joue au même pas.
 * Cage : `cage(index, durée, avertissement)` est réutilisable par un autre objet. Le mouvement est dans `physics/Kart.ts`
 * (`startCage`) ; ici : l'attente du sol, les délais, la hauteur et le balancement affichés, les modèles.
 *
 * La même scène pour chaque pilote : aucun texte, aucune image ni aucun hasard ne dépend de qui conduit.
 */
import * as THREE from 'three';
import type { RaceContext, RacerState } from '../core/types';
import { createRng } from '../ai/rng';
import * as T from '../physics/tuning';
import * as I from './itemTuning';
import { createSuitcaseMeshes, type SuitcaseMeshes } from './suitcaseVisuals';

/** États transmis en ligne (3 bits de l'instantané). `win` et `lose` se ressemblent à l'écran : c'est le suspense. */
export const SUITCASE_NONE = 0;
export const SUITCASE_WIN = 1;
export const SUITCASE_LOSE = 2;
export const SUITCASE_CASH = 3;
export const SUITCASE_CAGED = 4;
export const SUITCASE_GUARD = 5;
/** Cage annoncée par un autre joueur (Révolution) : l'ombre grandit, le kart roule encore. */
export const SUITCASE_WARN = 6;

/** Décale la graine : le tirage de la Valise ne rejoue ni la roulette ni les bots. */
const SEED_SALT = 0x7a115e;
/** Écart (s) toléré entre l'invité et l'hôte avant de le croire sur un début ou une fin. */
const NET_SLACK = 0.15;

interface Fx {
  /** `reveal` : la valise s'ouvre ; `wait` : la cage attend le sol. */
  phase: 'idle' | 'reveal' | 'wait';
  t: number;
  /** null : invité, l'hôte n'a pas encore répondu. */
  win: boolean | null;
  /** Durée de la cage demandée et avertissement avant sa chute (s). */
  cageFor: number;
  warn: number;
  fell: boolean;
  /** Lanceur de la cage annoncée (id), −1 = soi-même (Valise) ; temps depuis la fin de la dernière annonce (s) ; place de sortie vérifiée. */
  source: number;
  calm: number;
  spaced: boolean;
  cash: number;
  cooldown: number;
  /** La prochaine Valise gagne à coup sûr (après une cage) ; celle en main est sûre. */
  lucky: boolean;
  sure: boolean;
  lastItem: string | null;
  wasCaged: boolean;
  /** Invité : cet état vient de l'hôte ; `remote` : kart recopié, jamais simulé ici. */
  net: boolean;
  remote: boolean;
  /** Temps depuis la fin du dernier suspense, et depuis la sortie de cage (s). */
  since: number;
  out: number;
  won: boolean;
  swayVel: number;
  ox: number;
  oy: number;
  oz: number;
}

const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _o = new THREE.Vector3();
const _c = new THREE.Color();
const X = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number): number => {
  const k = clamp01(v);
  return k * k * (3 - 2 * k);
};

export class SuitcaseSystem {
  /** Par kart, publiés pour le rendu, la minimap et le réseau (`hazards.ts`). */
  readonly codes: number[] = [];
  readonly sure: boolean[] = [];
  readonly lift: number[] = [];
  readonly sway: number[] = [];
  readonly meshes: SuitcaseMeshes;
  private readonly fx: Fx[] = [];
  private readonly rng: () => number;

  constructor(
    private ctx: RaceContext,
    seed: number,
    /** Kart en hauteur (pouvoir) : la cage attend qu'il redescende. */
    private readonly aloft: (index: number) => boolean,
    /** Cage annoncée par `sourceId` : une protection l'arrête-t-elle (étoile, fusée, bouclier levé à temps…) ? */
    private readonly shrug: (index: number, sourceId: number) => boolean = () => false,
  ) {
    this.rng = createRng((ctx.seed ?? seed) ^ SEED_SALT);
    this.meshes = createSuitcaseMeshes(Math.max(8, ctx.racers.length));
    this.ensure(ctx.racers.length);
  }

  private ensure(n: number): void {
    while (this.fx.length < n) {
      this.fx.push({
        phase: 'idle', t: 0, win: null, cageFor: 0, warn: 0, fell: false, source: -1, calm: 1e9, spaced: true, cash: 0, cooldown: 0, lucky: false, sure: false, lastItem: null, wasCaged: false,
        net: false, remote: false, since: 1e9, out: 1e9, won: false, swayVel: 0, ox: 0, oy: 0, oz: 0,
      });
      this.codes.push(SUITCASE_NONE);
      this.sure.push(false);
      this.lift.push(0);
      this.sway.push(0);
    }
  }

  /** En cage ou protection de sortie : rien ne touche ce kart. */
  safe(r: RacerState): boolean {
    return (r.kart.cageTime ?? 0) > 0 || (r.kart.cageGuard ?? 0) > 0;
  }

  /** Suspense en cours, ou cage en attente du sol. */
  busy(index: number): boolean {
    return this.fx[index].phase !== 'idle';
  }

  /** Appui : le résultat est tiré ici, une fois pour toutes. */
  open(index: number): void {
    const f = this.fx[index];
    this.refreshSure(f, this.ctx.racers[index]);
    this.reveal(f, f.sure || this.rng() < I.VALISE_WIN_CHANCE);
    if (f.sure) f.lucky = f.sure = false;
  }

  private reveal(f: Fx, win: boolean | null, t = 0): void {
    f.phase = 'reveal';
    f.t = t;
    f.win = win;
    f.fell = false;
  }

  /**
   * Met en cage le kart n° `index` pour `duration` s, après `warn` s d'avertissement et dès qu'il est au sol.
   * Faux (rien ne se passe) : arrivé, déjà en cage ou visé, sorti depuis moins de CAGE_COOLDOWN s.
   */
  cage(index: number, duration: number, warn: number, sourceId = -1): boolean {
    if (!this.canCage(index)) return false;
    this.wait(this.fx[index], duration, warn, sourceId);
    return true;
  }

  canCage(index: number): boolean {
    const r = this.ctx.racers[index];
    const f = this.fx[index];
    if (r?.fused !== undefined) return false; // Fusion : jamais de cage
    return !!r && !!f && !r.finished && f.cooldown <= 0 && !this.safe(r) && f.phase === 'idle' && !!r.kart.startCage;
  }

  /** Avancement (0..1) de l'annonce d'une cage au-dessus du kart n° `index` ; 0 = rien. */
  warned(index: number): number {
    const f = this.fx[index];
    return f.phase === 'wait' && f.warn > 0 ? clamp01(f.t / f.warn) : 0;
  }

  private wait(f: Fx, duration: number, warn: number, sourceId = -1, t = 0): void {
    f.phase = 'wait';
    f.t = t;
    f.source = sourceId;
    f.cageFor = duration;
    f.warn = warn;
    f.fell = false;
  }

  private idle(f: Fx): void {
    if (f.phase === 'idle') return;
    // Seule la Valise laisse sa valise ouverte à l'écran après coup.
    if (f.phase === 'wait' && f.warn > 0) f.calm = 0;
    else f.since = 0;
    f.phase = 'idle';
  }

  private refreshSure(f: Fx, r: RacerState): void {
    if (f.net || r.item === f.lastItem) return;
    f.lastItem = r.item;
    f.sure = r.item === 'valise' && (f.lucky || f.cooldown > 0);
  }

  // ───────────────────────── Simulation ─────────────────────────

  update(dt: number, ctx: RaceContext): void {
    this.ctx = ctx;
    this.ensure(ctx.racers.length);
    for (let i = 0; i < ctx.racers.length; i++) this.tick(dt, ctx.racers[i], this.fx[i], i);
    for (let i = 0; i < ctx.racers.length; i++) if (!this.fx[i].spaced) this.space(i);
  }

  private tick(dt: number, r: RacerState, f: Fx, i: number): void {
    const k = r.kart;
    this.refreshSure(f, r);
    if (f.cooldown > 0) f.cooldown = Math.max(0, f.cooldown - dt);
    f.since += dt;
    f.calm += dt;
    f.out += dt;
    // Boost perdu (coup reçu) : la pluie s'arrête avec lui.
    if (f.cash > 0) f.cash = k.boosting || f.remote ? Math.max(0, f.cash - dt) : 0;
    if (f.phase !== 'idle') this.tickPhase(dt, r, f, i);
    this.watch(r, f);
    this.swing(dt, r, f, i);
    const caged = (k.cageTime ?? 0) > 0;
    this.codes[i] = caged ? SUITCASE_CAGED : f.phase === 'wait' && f.warn > 0 ? SUITCASE_WARN : f.phase === 'wait' || (f.phase === 'reveal' && f.win === false) ? SUITCASE_LOSE : f.phase === 'reveal' ? SUITCASE_WIN : f.cash > 0 ? SUITCASE_CASH : (k.cageGuard ?? 0) > 0 ? SUITCASE_GUARD : SUITCASE_NONE;
    this.sure[i] = r.item === 'valise' && f.sure;
  }

  private tickPhase(dt: number, r: RacerState, f: Fx, i: number): void {
    const k = r.kart;
    const rate = f.phase === 'reveal' ? I.VALISE_REVEAL : f.warn;
    f.t += dt;
    if (f.remote) return; // la suite vient de l'hôte
    // Arrivé avant la fin du suspense : rien ne se passe.
    if (r.finished) return this.idle(f);
    if ((k.respawnTime ?? 0) > 0) f.fell = true;
    // Annonce d'un autre joueur : une protection prise à temps l'arrête tout de suite. L'invité l'apprend de l'hôte.
    if (f.warn > 0 && (f.net ? r.shieldTime > 0 && f.t >= rate : this.shrug(i, f.source))) return this.idle(f);
    if (f.t < rate - 1e-9) return;
    if (f.phase === 'reveal') {
      if (f.win === null) return;
      f.won = f.win;
      if (f.win) {
        if ((k.respawnTime ?? 0) > 0) return; // reposé d'abord, propulsé ensuite
        this.idle(f);
        k.applyBoost(I.VALISE_BOOST_TIME, I.VALISE_BOOST_MULT, { ignoreOffroad: true });
        f.cash = I.VALISE_BOOST_TIME;
        this.ctx.emit({ type: 'boost', racerId: r.id, label: I.VALISE_WIN_LABEL, power: 'valise' });
        return;
      }
      const fell = f.fell;
      f.since = 0;
      this.wait(f, I.VALISE_CAGE_TIME, 0);
      f.fell = fell;
    }
    // Tombé ou replacé entre-temps : la chute suffit.
    if (f.fell || !k.startCage) return this.idle(f);
    if (k.cageReady && !this.aloft(i) && k.startCage(f.cageFor)) this.idle(f);
  }

  /** Entrée et sortie de cage, quelle qu'en soit la cause. */
  private watch(r: RacerState, f: Fx): void {
    const left = r.kart.cageTime ?? 0;
    const caged = left > 0;
    if (caged) f.cooldown = left + T.CAGE_COOLDOWN;
    if (caged === f.wasCaged) return;
    f.wasCaged = caged;
    if (caged) {
      f.cash = 0;
      f.out = 1e9;
      f.lucky = true;
      f.spaced = f.net;
      if (!f.net && r.item === 'valise') f.sure = true;
    } else {
      f.out = 0;
      f.ox = r.kart.position.x;
      f.oy = r.kart.position.y;
      f.oz = r.kart.position.z;
    }
    this.ctx.emit({ type: 'cage', racerId: r.id, count: caged ? 1 : 0, label: caged ? I.CAGE_LABEL : undefined, power: f.source >= 0 ? 'revolution' : undefined });
  }

  /** Plusieurs karts en cage au même endroit : ils sont reposés côte à côte, jamais l'un dans l'autre. */
  private space(i: number): void {
    const k = this.ctx.racers[i].kart;
    const f = this.fx[i];
    if ((k.cageTime ?? 0) <= 0 || !k.shiftCage || !k.cageSpot) {
      f.spaced = true;
      return;
    }
    if (!k.cageSpot(_p)) return; // encore en train de s'arrêter
    f.spaced = true;
    for (let n = 0; n <= T.CAGE_EXIT_TRIES; n++) {
      // 0, +1, −1, +2, −2… écarts vers la droite et la gauche
      const side = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * T.CAGE_EXIT_STEP;
      if (n > 0 && !k.shiftCage(side, _s)) continue;
      if (n === 0) _s.copy(_p);
      let free = true;
      for (let j = 0; j < this.ctx.racers.length && free; j++) {
        const o = this.ctx.racers[j].kart;
        if (j !== i && (o.cageTime ?? 0) > 0 && o.cageSpot?.(_o) && _o.distanceTo(_s) < T.CAGE_EXIT_GAP - 1e-3) free = false;
      }
      if (!free) continue;
      if (n > 0) k.shiftCage(side);
      return;
    }
  }

  /** Hauteur et balancement affichés : aucun effet sur la course. */
  private swing(dt: number, r: RacerState, f: Fx, i: number): void {
    const left = r.kart.cageTime ?? 0;
    if (left <= 0) {
      this.lift[i] = this.sway[i] = f.swayVel = 0;
      return;
    }
    const gone = (r.kart.cageTotal ?? left) - left;
    const up = Math.min(smooth((gone - T.CAGE_STOP_TIME) / T.CAGE_LIFT_TIME), smooth((left - I.CAGE_OPEN_TIME) / T.CAGE_LIFT_TIME));
    this.lift[i] = T.CAGE_LIFT * up;
    const want = (r.input.steer * I.CAGE_SWAY_STEER + Math.sin(gone * 2.4) * I.CAGE_SWAY_IDLE) * up;
    f.swayVel += ((want - this.sway[i]) * I.CAGE_SWAY_SPRING - f.swayVel * I.CAGE_SWAY_DAMP) * dt;
    this.sway[i] += f.swayVel * dt;
  }

  // ───────────────────────── En ligne, invité ─────────────────────────

  predict(index: number): void {
    const f = this.fx[index];
    const k = this.ctx.racers[index].kart;
    if (f.phase !== 'idle' || k.glideFlight || (k.rocketTime ?? 0) > 0 || (k.starTime ?? 0) > 0 || (k.cageTime ?? 0) > 0) return;
    this.reveal(f, null);
  }

  /** L'hôte est parti : tout se décide ici. Une cage déjà fermée finit son temps, une ouverture en cours est abandonnée. */
  takeOver(): void {
    for (let i = 0; i < this.fx.length; i++) {
      const f = this.fx[i];
      const k = this.ctx.racers[i]?.kart;
      f.net = false;
      if (!f.remote || !k) continue;
      f.remote = false;
      const left = k.cageTime ?? 0;
      const total = k.cageTotal ?? left;
      this.idle(f);
      if (left <= 0) continue;
      k.syncCage?.(0, 0, 0);
      k.startCage?.(total, total - left);
    }
  }

  /** Voir `ItemSystemApi.syncSuitcase`. */
  sync(index: number, code: number, sure: boolean, remaining: number, total: number, late: number): void {
    const f = this.fx[index];
    const k = this.ctx.racers[index].kart;
    f.net = true;
    f.sure = sure;
    if (late < 0) {
      f.remote = true;
      this.syncRemote(f, k, code, remaining, total);
      return;
    }
    if (f.remote) {
      f.remote = false; // rendu au joueur : l'état repart de l'hôte
      this.idle(f);
    }
    const left = k.cageTime ?? 0;
    if (code === SUITCASE_CAGED) {
      const now = remaining - late;
      if (left > 0) {
        if (Math.abs(left - now) > NET_SLACK && now > 0) k.syncCage?.(now, total, 0);
      } else if (now > 0.05 && !(f.phase === 'reveal' && I.VALISE_REVEAL - f.t > 0 && I.VALISE_REVEAL - f.t < NET_SLACK)) {
        this.idle(f);
        f.won = false;
        k.startCage?.(total, total - now);
      }
      return;
    }
    // L'hôte, à un instant où nous étions déjà en cage depuis un moment, ne l'est pas : fausse alerte.
    if (left > 0) {
      if (late < (k.cageTotal ?? 0) - left - NET_SLACK) k.stopCage?.();
      return;
    }
    if (code === SUITCASE_WIN || code === SUITCASE_LOSE) {
      if (f.phase === 'reveal') f.win = code === SUITCASE_WIN;
      else if (f.phase === 'idle' && f.since > late + NET_SLACK) {
        // Départ non prédit (valise armée en vol).
        this.reveal(f, code === SUITCASE_WIN, late);
      }
      return;
    }
    if (code === SUITCASE_WARN) {
      // Annonce lancée chez l'hôte il y a `late` s : la cage tombera ici au même pas que chez lui.
      if (f.phase === 'idle' && f.calm > late + NET_SLACK) this.wait(f, I.REVOLUTION_CAGE_TIME, I.REVOLUTION_WARN, -1, late);
      return;
    }
    if (f.phase === 'idle' || f.t < late + NET_SLACK) return;
    if (code === SUITCASE_CASH && f.phase === 'reveal') f.win = true;
    else this.idle(f);
  }

  private syncRemote(f: Fx, k: RacerState['kart'], code: number, remaining: number, total: number): void {
    // Entre deux instantanés, le temps restant continue de s'écouler ici : hauteur et compte à rebours sans à-coup.
    let left = 0;
    if (code === SUITCASE_CAGED) {
      left = Math.max(1e-3, (k.cageTime ?? 0) - T.FIXED_DT);
      if (Math.abs(left - remaining) > 0.1) left = Math.max(1e-3, remaining);
    }
    k.syncCage?.(left, code === SUITCASE_CAGED ? total : 0, code === SUITCASE_GUARD ? NET_SLACK : 0);
    if (code === SUITCASE_WIN || code === SUITCASE_LOSE) {
      if (f.phase === 'idle') this.reveal(f, code === SUITCASE_WIN);
      if (f.phase === 'reveal' && code === SUITCASE_LOSE && f.t > I.VALISE_REVEAL + NET_SLACK) this.wait(f, I.VALISE_CAGE_TIME, 0);
    } else if (code === SUITCASE_WARN) {
      if (f.phase === 'idle') this.wait(f, I.REVOLUTION_CAGE_TIME, I.REVOLUTION_WARN);
    } else if (f.phase !== 'idle') {
      f.won = code === SUITCASE_CASH;
      this.idle(f);
    }
    if (code === SUITCASE_CASH) f.cash = NET_SLACK;
  }

  // ───────────────────────── Rendu ─────────────────────────

  render(alpha: number, time: number): void {
    const m = this.meshes;
    const back = (1 - alpha) * T.FIXED_DT;
    let nCase = 0;
    let nNote = 0;
    let nPetal = 0;
    let nTop = 0;
    let nShade = 0;
    const racers = this.ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const k = racers[i].kart;
      const f = this.fx[i];
      const left = k.cageTime ?? 0;
      const gone = left > 0 ? (k.cageTotal ?? left) - left : 0;
      const x = k.position.x - k.velocity.x * back;
      const y = k.position.y;
      const z = k.position.z - k.velocity.z * back;

      // Valise : elle tremble et s'entrouvre pendant le suspense, puis s'ouvre en grand sur le résultat.
      const reveal = f.phase === 'reveal';
      if ((reveal || (f.since < I.VALISE_SHOW_TIME && gone < T.CAGE_STOP_TIME * 0.5)) && nCase < m.cases.instanceMatrix.count) {
        const u = clamp01(f.t / I.VALISE_REVEAL);
        const pop = reveal ? smooth(f.t / 0.15) : 1 - smooth((f.since - I.VALISE_SHOW_TIME + 0.15) / 0.15);
        const lid = reveal ? 0.12 + 0.3 * u * Math.abs(Math.sin(f.t * 16)) : 0.4 + 1.6 * smooth(f.since / 0.15);
        _e.set(-0.25, k.yaw, reveal ? Math.sin(f.t * 38) * 0.13 * u : 0);
        _q.setFromEuler(_e);
        _p.set(x, y + I.VALISE_SHOW_HEIGHT + this.lift[i], z);
        _s.setScalar(I.VALISE_SHOW_SCALE * Math.max(0.01, pop) * (1 + 0.12 * u));
        _m.compose(_p, _q, _s);
        m.cases.setMatrixAt(nCase, _m);
        // Charnière à l'avant : l'ouverture fait face à la caméra, derrière le kart.
        _m2.compose(_p.set(0, 0.17, 0.5), _q2.setFromAxisAngle(X, lid), _s.setScalar(1));
        m.lids.setMatrixAt(nCase++, _m.multiply(_m2));
      }

      // Billets à smiley : une gerbe qui retombe derrière le kart tant que le boost dure.
      if (f.cash > 0) {
        const amount = clamp01(f.cash / 0.4);
        const fwX = Math.sin(k.yaw);
        const fwZ = Math.cos(k.yaw);
        for (let j = 0; j < I.VALISE_NOTES && nNote < m.notes.instanceMatrix.count; j++) {
          const h = (j * 0.6180339) % 1;
          const u = (time * (0.75 + 0.35 * h) + h * 7.3) % 1;
          const side = (((j * 0.7548777) % 1) - 0.5) * (2.2 + 4 * u);
          const along = 0.6 - u * (7 + 5 * h);
          _p.set(x + fwX * along - fwZ * side, y + 0.35 + Math.sin(Math.min(1, u * 1.15 + 0.22) * Math.PI) * (2.1 + h), z + fwZ * along + fwX * side);
          _e.set(-1.05 + Math.sin(time * 5 + j) * 0.6, k.yaw + Math.sin(time * 3 + j * 2) * 0.7, Math.sin(time * 4 + j * 1.7) * 0.8);
          _q.setFromEuler(_e);
          _s.setScalar(I.VALISE_NOTE_SCALE * amount * Math.min(1, (1 - u) * 5));
          m.notes.setMatrixAt(nNote, _m.compose(_p, _q, _s));
          m.notes.setColorAt(nNote++, _c.setHex(I.VALISE_NOTE_COLORS[j % I.VALISE_NOTE_COLORS.length]));
        }
      }

      // Ombre ronde : elle annonce la cage, puis reste au sol sous le kart soulevé.
      const warn = left > 0 ? 1 : f.phase === 'wait' ? (f.warn > 0 ? smooth(f.t / f.warn) : 1) : reveal && f.win === false ? smooth((f.t - I.VALISE_REVEAL + 0.15) / 0.15) : 0;
      if (warn > 0) {
        _p.set(x, y + 0.06, z);
        _q.setFromUnitVectors(UP, UP);
        _s.set(I.CAGE_RADIUS * 1.1 * warn, 1, I.CAGE_RADIUS * 1.1 * warn);
        m.shades.setMatrixAt(nShade++, _m.compose(_p, _q, _s));
      }

      // Cage : elle tombe, monte, se balance, redescend et s'ouvre en six pétales ; ils restent un instant au sol après le départ.
      const after = f.out < I.CAGE_FADE_TIME;
      if (left > 0 || after) {
        const fall = left > 0 ? 1 - smooth(gone / (T.CAGE_STOP_TIME * 0.7)) : 0;
        const open = left > 0 ? smooth(1 - left / I.CAGE_OPEN_TIME) : 1;
        const fade = left > 0 ? 1 : 1 - f.out / I.CAGE_FADE_TIME;
        const boing = left > 0 ? Math.exp(-gone * 5) * Math.sin(gone * 26) * 0.12 : 0;
        const sway = this.sway[i];
        const lx = Math.cos(k.yaw);
        const lz = -Math.sin(k.yaw);
        if (left > 0) _p.set(x + lx * Math.sin(sway) * I.CAGE_ROPE, y + this.lift[i] + fall * 5, z + lz * Math.sin(sway) * I.CAGE_ROPE);
        else _p.set(f.ox, f.oy, f.oz);
        _e.set(0, k.yaw, sway);
        _q.setFromEuler(_e);
        if (left <= 0) _q.identity();
        _s.set(fade * (1 + boing), fade * (1 - boing), fade * (1 + boing));
        _m.compose(_p, _q, _s);
        if (left > I.CAGE_OPEN_TIME * 0.4) {
          m.tops.setMatrixAt(nTop++, _m);
        }
        for (let j = 0; j < 6; j++) {
          const a = (j * Math.PI) / 3;
          _q2.setFromAxisAngle(UP, a);
          _m2.compose(_p.set(Math.sin(a) * I.CAGE_RADIUS, 0, Math.cos(a) * I.CAGE_RADIUS), _q2, _s.setScalar(1));
          _m2.multiply(_tilt.makeRotationX(open * 1.75));
          m.petals.setMatrixAt(nPetal++, _m2.premultiply(_m));
        }
      }
    }
    m.show(nCase, nNote, nPetal, nTop, nShade);
  }

  dispose(): void {
    this.meshes.dispose();
  }
}

const _tilt = new THREE.Matrix4();
