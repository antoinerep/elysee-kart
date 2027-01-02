/**
 * Cerveau d'un bot : pilote un kart via `racer.input` uniquement (mêmes règles physiques que le joueur).
 *
 * v0.3 (retour PO « les bots sont trop nuls ») — profils par niveau (`AI_LEVELS`, DESIGN §6) :
 * - Suivi : ligne de course précalculée (`racingLine.ts`, extérieur-corde-extérieur) mélangée à la ligne perso
 *   du bot selon le niveau, + bruit lissé selon le skill, + évitement (karts lents, pièges, obstacles mobiles),
 *   + « aimant » vers les pads de boost et tremplins atteignables. Poursuite pure à lookahead adaptatif + PD.
 * - Gaz : vitesse admissible par courbure réelle de la ligne + lacet max du kart (stats de maniabilité),
 *   anticipation du freinage ; rythme `pace` (lever de pied) aux niveaux bas.
 * - Drift : décidé sur la ligne de course (lacet requis au-dessus du minimum de drift, virage assez long),
 *   tenu jusqu'au niveau visé (violet en 150cc/Élysée), relâché en sortie.
 * - Figures sur tous les tremplins selon le temps de vol RESTANT réel (hauteur au-dessus du sol + vitesse verticale).
 * - Raccourcis (`track.shortcuts`, docs/SHORTCUTS.md § Bots) : décision une fois par passage — rentable selon le
 *   modèle de temps (`shortcutGain`), probabilité du niveau × personnalité, bien placé, sans piège gardé en
 *   défense, porte dégagée, pas en train de lever le pied (contrôle de peloton) — puis approche et suivi du tracé.
 * - Vol plané (`glidePlan.ts`, DESIGN §15) : alignement sur le tremplin, une figure si elle finit avant l'ouverture,
 *   puis plan de vol prédit (posture, trajectoire, anneaux rentables selon niveau et personnalité), réception alignée.
 * - Objets / signature : règles simples (50/100cc) ou tactiques (150cc/Élysée) ; personnalité par pilote.
 * - Coincé : marche arrière brève (vitesse nulle, ou nez contre un mur).
 * Aucun accès aux champs privés de Kart : seulement `KartControl` et les données publiques du personnage.
 */
import { Vector3 } from 'three';
import type { BotBrain, Difficulty, ItemKind, RaceContext, RacerState, TrackBass, TrackStorm } from '../core/types';
import * as P from '../physics/tuning';
import * as A from './aiTuning';
import { allied, alliedIds, opponentsAhead } from '../core/teams';
import { getHazards, suitcaseCode, truced } from '../items/hazards';
import { SUITCASE_WARN } from '../items/suitcase';
import { COALITION_RADIUS } from '../items/itemTuning';
import { applyDazzle, POWER_TACTICS, type TacticState } from './powerTactics';
import { createRng } from './rng';
import { getTrackSampler } from './trackSampler';
import { getRacingLine } from './racingLine';
import { getBotHardShortcuts, type BotHardShortcut, getBotShortcuts, shortcutGain, type BotShortcut } from './shortcutPaths';
import { FlightState, GlidePlan, choosePlan, command, flightPolicy, getGlideZones, locate, loopDelta, type GlideZone } from './glidePlan';
import { glideSpeedMult } from '../physics/glide';
import { getPersonality, type Personality } from './personality';
import { getVoidRoad, wrapAngle, type VoidRoad } from './voidRoad';

export interface BotOptions {
  difficulty: Difficulty;
  /** Décalage latéral préféré (m, + = droite), borné à roadHalfWidth − 2. */
  lineOffset: number;
  seed: number;
  /** 0..1 : précision de trajectoire, réactivité, ambition des mini-turbos. */
  skill: number;
  /**
   * Profil de pilotage (`AI_LEVELS`, figures) s'il diffère du niveau physique `difficulty` — ex. humain scripté
   * des tests (`tests/unit/helpers/packSim.ts`). Absent : celui de `difficulty`.
   */
  profile?: Difficulty;
  /**
   * Bancs d'essai uniquement : `'always'` force la prise de chaque raccourci (sans tirage ni conditions),
   * `'never'` l'interdit. Absent (`'auto'`) : politique normale.
   */
  shortcutPolicy?: 'auto' | 'always' | 'never';
  /** Essais : raccourcis fous toujours réussis, toujours ratés, ou jamais tentés. */
  hardPolicy?: 'auto' | 'good' | 'bad' | 'never';
}

/** Compteurs de décisions de raccourci d'un bot (tests, debug). */
export interface BotShortcutStats {
  /** Passages devant une entrée de raccourci (une décision chacun). */
  passes: number;
  /** Décisions « on le prend ». */
  taken: number;
  /** Refus, par motif. */
  notProfitable: number;
  dice: number;
  badPlacement: number;
  blockingItem: number;
  crowded: number;
  pack: number;
  /** Prises annulées avant la bascule (porte encombrée, peloton). */
  cancelled: number;
}

/** Compteurs de vol d'un bot (tests, debug). */
export interface BotGlideStats {
  /** Vols pilotés, figures tentées au décollage. */
  flights: number;
  tricks: number;
  /** Vols où le bot voulait des anneaux, et vols où il a choisi leur ligne. */
  ringsWanted: number;
  ringsChosen: number;
}

/** Objets utiles en l'air : protections, tirs guidés, objets de zone. Boosts, pièges et tirs droits attendent le sol. */
const AIR_ITEMS: readonly ItemKind[] = ['bouclier', 'langueDeBois', 'sondageGuide', 'tripleSondage', 'censure', 'greve', 'referendum', 'revolution'];
/** Signatures utiles en l'air : zone ou défense. */
const AIR_SIGNATURES: readonly string[] = ['retailleau', 'melenchon', 'glucksmann', 'merkel'];

const _target = new Vector3();
const DRIFT_LEVELS = [0, P.DRIFT_LEVEL1, P.DRIFT_LEVEL2, P.DRIFT_LEVEL3];

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}
function damp(current: number, target: number, rate: number, dt: number): number {
  return target + (current - target) * Math.exp(-rate * dt);
}

class BotDriver implements BotBrain {
  private readonly difficulty: Difficulty;
  /** Profil de pilotage (= difficulty sauf `BotOptions.profile`). */
  private readonly profile: Difficulty;
  private readonly level: A.AiLevel;
  private readonly packLevel: A.BotPackLevel;
  private readonly lineOffset: number;
  private readonly skill: number;
  private readonly rng: () => number;
  /** Tirages des raccourcis : flux séparé (une décision ne décale pas le bruit de pilotage). */
  private readonly scRng: () => number;
  /** Raccourcis fous : tirage à part (les autres décisions n'en dépendent pas), politique d'essai et choix en cours. */
  private readonly hardRng: () => number;
  private readonly hardPolicy: 'auto' | 'good' | 'bad' | 'never';
  private hardFor: BotHardShortcut | null = null;
  private hardPlan: BotShortcut | null = null;
  /** Compteurs de test : passages, essais lancés, abandons. */
  readonly hardStats = { passes: 0, taken: 0, cancelled: 0 };
  private readonly launchAt: number;
  /** Niveau de mini-turbo visé propre au bot (niveau + skill). */
  private readonly baseTargetLevel: number;
  /** Niveau visé ce pas (modulé par l'effort de contact). */
  private targetLevel = 0;
  /** Effort de contact avec les humains (−1..1, src/ai/packControl.ts), posé par le RaceManager. */
  private packEffort = 0;
  private persona: Readonly<Personality> | null = null;

  // Direction
  private steerOut = 0;
  /** Copie du lissage de braquage du kart (STEER_RESPONSE) pour estimer la charge de drift. */
  private kartSteer = 0;
  private prevAlpha = 0;
  private hasPrevAlpha = false;
  private noise = 0;
  private noiseTarget = 0;
  private noiseTimer = 0;
  private avoidOffset = 0;
  /** Passage visé au droit d'un obstacle fixe (`freeLat`), NaN sinon : remplace la ligne. */
  private siteLat = NaN;
  /** Tronçon inondé : dedans, et sur la passerelle (choix fait à l'entrée, gardé jusqu'au bout). */
  private flooded = false;
  private boards = false;
  private seekOffset = 0;
  private obsPrev: Float64Array | null = null;
  private lastDt = 1 / 120;

  // Drift
  private driftOn = false;
  private driftStarted = false;
  private driftDir = 0;
  private driftTimer = 0;
  private driftCooldown = 0;
  private overTime = 0;
  private estCharge = 0;

  // Figures
  private wasAir = false;
  private airTime = 0;
  private prevY = 0;
  private tricksWanted = 0;
  private tricksDone = 0;
  private trickActiveT = -1;

  // Raccourcis
  private sc: BotShortcut | null = null;
  private scIdx = 0;
  private scDecidedFor: BotShortcut | null = null;
  private scTake = false;
  /** Sortie de raccourci : temps restant (s) de la phase de raccord à la route (pas de drift). */
  private scExitTime = 0;
  private readonly scPolicy: 'auto' | 'always' | 'never';
  /** Compteurs de décisions (cf. `getBotShortcutStats`). */
  readonly shortcutStats: BotShortcutStats = {
    passes: 0,
    taken: 0,
    notProfitable: 0,
    dice: 0,
    badPlacement: 0,
    blockingItem: 0,
    crowded: 0,
    pack: 0,
    cancelled: 0,
  };

  // Vol plané
  private readonly glideLevel: A.AiGlideLevel;
  private readonly glideRng: () => number;
  private readonly flight = new FlightState();
  private readonly glidePlan = new GlidePlan();
  private zone: GlideZone | null = null;
  /** Temps avant la prochaine décision de vol (s) et instant prévu de la figure (s après le décollage ; −1 : aucune). */
  private replanIn = 0;
  private glideTrickAt = -1;
  private glideAir = 0;
  private glideRings = false;
  private glideRingsUsed = false;
  private glideLandLat = 0;
  /** Vitesse visée en vol neutre (m/s), mesurée hors boost. */
  private glideBase = 0;
  /** Vol en cours ou tout juste fini : vitesses des obstacles à réinitialiser. */
  private obsStale = false;
  readonly glideStats: BotGlideStats = { flights: 0, tricks: 0, ringsWanted: 0, ringsChosen: 0 };

  // Coincé
  private swaps = 0;
  /** Kart avec qui il était fusionné (Fusion) : à l'accroche et à la séparation, il repart de zéro. */
  private fused: number | undefined;
  private stuckTimer = 0;
  private wallTimer = 0;
  private reverseTime = 0;
  private reverseSteer = 1;
  /** Durée du recul immobile (s), puis délai sans détection de pincement (s). */
  private reverseStall = 0;
  private pinchHold = 0;
  /** Abscisse du dernier blocage ; `wedged` : bloqué de nouveau au même endroit, hors de la route. */
  private stuckAt = -1e9;
  private wedged = false;
  /** Contre le mur, nez vers la piste, sans avancer (s) : une pile le bloque. */
  private pinchTimer = 0;

  // Route au-dessus du vide (voidRoad.ts)
  private vr: VoidRoad | null = null;
  private readonly voidLevel: A.AiVoidLevel;
  private readonly voidRng: () => number;
  /** Erreurs en cours et visées (écart type 1) : ligne, freinage, vitesse de virage, rythme des obstacles. */
  private readonly voidErr = new Float64Array(4);
  private readonly voidErrTo = new Float64Array(4);
  private readonly voidErrIn = new Float64Array(4);
  private voidYaw = 0;
  private voidOn = false;
  /** Obstacle mobile dont le passage est engagé (−1 : aucun), et ligne prise. */
  private swingGo = -1;
  private swingLine = 0;
  /** Temps passé arrêté derrière un kart (s). */
  private blockTime = 0;

  // Objets / signature
  private itemArmed = false;
  private itemDelay = 0;
  private itemHeld = 0;
  private sigArmed = false;
  private sigTimer = 0;
  /** Temps passé jauge pleine (signatures tactiques). */
  private sigHeld = 0;
  /** Pouvoirs de src/items/powers : délai de réaction après la recharge (−1 : pas encore tiré). */
  private sigWait = -1;
  private readonly tactic: TacticState = { held: 0, clear: false };

  constructor(opts: BotOptions) {
    this.difficulty = opts.difficulty;
    this.profile = opts.profile ?? opts.difficulty;
    this.level = A.AI_LEVELS[this.profile] ?? A.AI_LEVELS['150cc'];
    this.packLevel = A.BOT_PACK_LEVELS[opts.difficulty] ?? A.BOT_PACK_LEVELS['150cc'];
    this.lineOffset = opts.lineOffset;
    this.scPolicy = opts.shortcutPolicy ?? 'auto';
    this.skill = clamp(this.level.skill ?? opts.skill, 0, 1);
    this.rng = createRng(opts.seed);
    this.scRng = createRng((opts.seed ^ A.AI_SHORTCUT_RNG_SALT) >>> 0);
    this.hardRng = createRng((opts.seed ^ A.BOT_HARD_RNG_SALT) >>> 0);
    this.hardPolicy = opts.hardPolicy ?? 'auto';
    this.glideLevel = A.AI_GLIDE_LEVELS[this.profile] ?? A.AI_GLIDE_LEVELS['150cc'];
    this.glideRng = createRng((opts.seed ^ A.AI_GLIDE_RNG_SALT) >>> 0);
    this.voidLevel = A.AI_VOID_LEVELS[this.profile] ?? A.AI_VOID_LEVELS['150cc'];
    this.voidRng = createRng((opts.seed ^ A.AI_VOID_RNG_SALT) >>> 0);
    // Départ (A1) : un bon pilote tente la fenêtre turbo, sinon réagit au vert.
    const r = this.rng();
    this.launchAt =
      r < this.level.startTurboBase + this.level.startTurboSkill * this.skill
        ? A.AI_START_WINDOW_EARLY + (A.AI_START_WINDOW_LATE - A.AI_START_WINDOW_EARLY) * this.rng()
        : 0.05 + A.AI_START_REACTION_MAX * this.rng();
    const lv = this.level;
    this.baseTargetLevel = Math.round(lv.driftLevelMin + (lv.driftLevelMax - lv.driftLevelMin) * this.skill);
    this.targetLevel = this.baseTargetLevel;
  }

  /** Effort de contact (docs/BOTS-PACK.md) : > 0 attaque, < 0 lève le pied ; borné à [−1, 1]. */
  setPackEffort(effort: number): void {
    this.packEffort = Number.isFinite(effort) ? clamp(effort, -1, 1) : 0;
  }

  /** Relais : reprend la conduite là où l'autre pilote la laisse ; objets et pouvoir repartent de zéro. Sans allocation. */
  resume(_racer: RacerState, from: BotBrain | null): void {
    this.persona = null; // le pilote a changé : personnalité et vitesses relues au prochain pas
    this.vmaxEst = P.MAX_SPEED;
    if (from === this || !(from instanceof BotDriver)) return;
    this.packEffort = from.packEffort;
    this.steerOut = from.steerOut;
    this.kartSteer = from.kartSteer;
    this.prevAlpha = from.prevAlpha;
    this.hasPrevAlpha = false;
    this.noise = from.noise;
    this.noiseTarget = from.noiseTarget;
    this.noiseTimer = from.noiseTimer;
    this.avoidOffset = from.avoidOffset;
    this.siteLat = from.siteLat;
    this.flooded = from.flooded;
    this.boards = from.boards;
    this.seekOffset = from.seekOffset;
    this.obsPrev = from.obsPrev;
    this.obsStale = true;
    this.driftOn = from.driftOn;
    this.driftStarted = from.driftStarted;
    this.driftDir = from.driftDir;
    this.driftTimer = from.driftTimer;
    this.driftCooldown = from.driftCooldown;
    this.overTime = from.overTime;
    this.estCharge = from.estCharge;
    this.wasAir = from.wasAir;
    this.airTime = from.airTime;
    this.prevY = from.prevY;
    this.tricksWanted = from.tricksWanted;
    this.tricksDone = from.tricksDone;
    this.trickActiveT = from.trickActiveT;
    this.sc = from.sc;
    this.scIdx = from.scIdx;
    this.scTake = from.scTake;
    this.scDecidedFor = from.scDecidedFor;
    this.scExitTime = from.scExitTime;
    this.zone = this.runUpZone = null;
    this.stuckTimer = this.wallTimer = this.reverseTime = this.pinchTimer = this.reverseStall = this.pinchHold = 0;
    this.wedged = false;
    this.itemArmed = this.sigArmed = false;
    this.itemDelay = this.itemHeld = this.sigTimer = this.sigHeld = 0;
    this.sigWait = -1;
  }

  update(dt: number, racer: RacerState, ctx: RaceContext): void {
    const inp = racer.input;
    // Boutons « impulsion » : relâchés par défaut à chaque pas.
    inp.useItem = false;
    inp.useSignature = false;
    inp.trick = false;
    inp.trickDir = undefined;
    const kart = racer.kart;
    // Coup d'État : ailleurs sur la piste d'un pas à l'autre, il repart de zéro.
    if (racer.fused !== this.fused) {
      this.fused = racer.fused;
      this.restart(inp);
    }
    if ((kart.swapCount ?? 0) !== this.swaps) {
      this.swaps = kart.swapCount ?? 0;
      this.scIdx = -1;
      this.prevY = kart.position.y;
      this.restart(inp);
    }
    this.lastDt = dt > 0 ? dt : this.lastDt;
    if (this.persona === null) this.persona = getPersonality(racer.character.id);
    const persona = this.persona;
    // Contact avec les humains : un cran de mini-turbo de plus (attaque) ou de moins (lever de pied), borné à 1..3.
    const pe = this.packEffort;
    const base = this.baseTargetLevel;
    this.targetLevel =
      base === 0 ? 0 : pe > A.BOT_PACK_DRIFT_STEP ? Math.min(3, base + 1) : pe < -A.BOT_PACK_DRIFT_STEP ? Math.max(1, base - 1) : base;
    // Détente : un bot qui attend le débutant n'entame plus de drift.
    if (this.packLevel.lead !== null && pe < -this.packLevel.lead.calm) this.targetLevel = 0;

    if (ctx.phase === 'countdown' || ctx.raceTime < this.launchAt) {
      inp.steer = 0;
      inp.brake = 0;
      inp.drift = false;
      inp.throttle = ctx.raceTime >= this.launchAt ? 1 : 0;
      this.prevY = kart.position.y;
      return;
    }

    const track = ctx.track;
    this.trackRef = track;
    const smp = getTrackSampler(track);
    const rl = getRacingLine(track);
    const rhw = track.roadHalfWidth;
    const lineMax = Math.max(0, rhw - A.AI_LINE_MARGIN);
    const pos = kart.position;
    const pr = track.project(pos);
    const s = pr.t * smp.length;
    const lat = pr.lateral;
    const fx = Math.sin(kart.yaw);
    const fz = Math.cos(kart.yaw);
    const rx = -fz;
    const rz = fx;
    const v = Math.max(0, kart.speed);
    const hm = 1 + (racer.character.stats.handling - 3) * P.STAT_HANDLING_STEP;
    if (this.vmaxEst === P.MAX_SPEED) {
      const st = racer.character.stats;
      const dm = P.DIFFICULTY_SPEED_MULT[this.difficulty] ?? 1;
      this.vmaxEst = (P.MAX_SPEED + (st.speed - 3) * P.STAT_SPEED_STEP) * dm + 1e-6;
      this.accelEst = P.ENGINE_ACCEL * (1 + (st.acceleration - 3) * P.STAT_ACCEL_STEP) * dm;
      this.yawEst = P.TURN_RATE_HIGH * hm * this.level.turnSafety;
    }
    const driftMin = (P.DRIFT_TURN_BASE - P.DRIFT_TURN_RANGE) * hm;

    // ── Chute ou replacement sur un circuit sans barrière : tout est oublié, on repart droit ──
    const vr = (this.vr = getVoidRoad(track));
    if (vr !== null && (kart.falling || (kart.respawnTime ?? 0) > 0)) {
      this.restart(inp);
      this.prevY = pos.y;
      return;
    }

    // ── Perte de contrôle : on attend, gaz ouvert ; on repart proprement ensuite ──
    if (kart.disabled) {
      inp.steer = 0;
      inp.throttle = 1;
      inp.brake = 0;
      inp.drift = false;
      this.endDrift();
      this.stuckTimer = 0;
      this.wallTimer = 0;
      this.hasPrevAlpha = false;
      this.prevY = pos.y;
      return;
    }

    // ── Fusée : la piste conduit. Raccourci et drift en cours oubliés, on repart proprement à la remise en main ──
    if ((kart.rocketTime ?? 0) > 0) {
      inp.steer = 0;
      inp.throttle = 1;
      inp.brake = 0;
      inp.drift = false;
      this.endDrift();
      this.sc = null;
      this.scIdx = -1;
      this.scTake = false;
      this.stuckTimer = 0;
      this.wallTimer = 0;
      this.hasPrevAlpha = false;
      this.prevY = pos.y;
      return;
    }

    // ── En cage : on attend (petits coups de volant, la cage se balance) ; sortie propre, face à la piste ──
    if ((kart.cageTime ?? 0) > 0) {
      inp.steer = Math.sin(ctx.raceTime * 2 + racer.id) * 0.5;
      inp.throttle = 1;
      inp.brake = 0;
      inp.drift = false;
      this.endDrift();
      this.sc = null;
      this.scIdx = -1;
      this.scTake = false;
      this.stuckTimer = 0;
      this.wallTimer = 0;
      this.hasPrevAlpha = false;
      this.prevY = pos.y;
      return;
    }

    // ── Vol plané : pilotage dédié du décollage au sol ──
    if (kart.glideFlight) {
      this.fly(dt, racer, ctx, s, hm);
      if (!racer.finished) {
        if (racer.item === null || AIR_ITEMS.includes(racer.item)) {
          this.updateItem(dt, racer, ctx, s, fx, fz, rx, rz);
        }
        if (AIR_SIGNATURES.includes(racer.character.signature.id)) this.updateSignature(dt, racer, ctx, s, fx, fz);
      }
      return;
    }
    this.zone = null;

    // ── Vide au bord ou tout proche : pilotage à la largeur locale ──
    if (vr !== null && vr.active[vr.index(s)] === 1) {
      this.driveVoid(dt, racer, ctx, vr, s, lat, v, hm);
      this.prevY = pos.y;
      if (!racer.finished) this.updateItem(dt, racer, ctx, s, fx, fz, rx, rz);
      return;
    }
    this.voidOn = false;

    // ── Bruit de trajectoire lissé (erreurs humaines) ──
    this.noiseTimer -= dt;
    if (this.noiseTimer <= 0) {
      const amp = A.AI_LINE_ERROR_MAX * (1 - this.skill) * this.level.lineError;
      this.noiseTarget = (this.rng() * 2 - 1) * amp;
      this.noiseTimer = A.AI_NOISE_PERIOD_MIN + (A.AI_NOISE_PERIOD_MAX - A.AI_NOISE_PERIOD_MIN) * this.rng();
    }
    this.noise = damp(this.noise, this.noiseTarget, 0.8, dt);

    // ── Raccourci : décision par passage, approche, suivi du tracé ──
    const scApproach = this.updateShortcut(s, smp.length, v, lat, racer, ctx);

    // ── Ligne visée ──
    const look = clamp(A.AI_LINE_LOOK_BASE + A.AI_LINE_LOOK_TIME * v, A.AI_LINE_LOOK_MIN, A.AI_LINE_LOOK_MAX);
    let w = clamp(this.level.lineFollow + this.packEffort * A.BOT_PACK_LINE_GAIN, 0, 1);
    const wet = track.flood !== undefined && !Number.isNaN(track.flood.laneAt(smp.wrap(s + look) / smp.length));
    if (wet && !this.flooded) this.boards = this.rng() < this.level.boards;
    this.flooded = wet;
    const dry = wet && this.boards;
    if (dry) w = 1;
    const personal = clamp(this.lineOffset + persona.lineBias, -lineMax, lineMax);
    const baseNow = w * rl.offsetAt(s) + (1 - w) * personal;
    this.avoidOffset = damp(
      this.avoidOffset,
      // Étoilé : on ne contourne plus personne.
      (kart.starTime ?? 0) > 0 ? 0 : this.computeAvoid(racer, ctx, fx, fz, rx, rz, v, baseNow + this.noise + this.seekOffset),
      A.AI_AVOID_RATE,
      dt,
    );
    let seek = 0;
    if (scApproach !== null) seek = clamp(scApproach, -rhw + 0.6, rhw - 0.6) - rl.offsetAt(s + look);
    else if (this.level.seekPads) seek = this.computeSeek(rl, s, v, lat);
    this.seekOffset = damp(this.seekOffset, seek, A.AI_SEEK_RATE, dt);

    // ── Tremplin de vol en vue : alignement (tous niveaux), pas de drift juste avant ──
    const rampD = this.sc === null ? this.updateRunUp(s, lat, personal, rl) : Infinity;
    if (rampD < A.AI_GLIDE_NO_DRIFT) this.endDrift();

    let alpha: number;
    let ld: number;
    let onPath = false;
    if (this.sc !== null && this.scIdx >= 0) {
      onPath = this.pathTarget(v, pos.x, pos.z);
    }
    if (onPath) {
      // _target déjà rempli par pathTarget.
    } else {
      const lineAt = w * rl.offsetAt(s + look) + (1 - w) * personal;
      let latTarget = dry ? lineAt + clamp(A.AI_FLOOD_PERSONAL * personal, -A.AI_FLOOD_SPREAD, A.AI_FLOOD_SPREAD) + A.AI_FLOOD_NOISE * this.noise + A.AI_FLOOD_AVOID * this.avoidOffset : lineAt + this.noise + this.avoidOffset + this.seekOffset;
      if (rampD < A.AI_GLIDE_APPROACH) {
        const k = clamp((A.AI_GLIDE_APPROACH - rampD) / (A.AI_GLIDE_APPROACH - A.AI_GLIDE_APPROACH_FULL), 0, 1);
        latTarget += (this.runUpLat + 0.5 * this.avoidOffset - latTarget) * k;
      }
      if (!Number.isNaN(this.siteLat)) latTarget = this.siteLat + 0.3 * this.avoidOffset;
      latTarget = clamp(latTarget, -rhw + 0.6, rhw - 0.6);
      smp.pointAt(s + look, latTarget, _target);
    }
    const dx = _target.x - pos.x;
    const dz = _target.z - pos.z;
    alpha = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
    ld = Math.max(1, Math.hypot(dx, dz));
    const needRate = (2 * Math.max(v, 4) * Math.sin(alpha)) / ld; // rad/s, + = droite
    let dAlpha = this.hasPrevAlpha ? (alpha - this.prevAlpha) / dt : 0;
    dAlpha = clamp(dAlpha, -6, 6);
    this.prevAlpha = alpha;
    this.hasPrevAlpha = true;

    // ── Marche arrière (coincé) ──
    if (this.wedged && Math.abs(pr.lateral) < rhw * 0.5) {
      // Reposé sur la piste : la manœuvre n'a plus d'objet.
      this.wedged = false;
      this.reverseTime = 0;
    }
    const align = clamp(-A.AI_WALL_ALIGN * Math.atan2(fx * pr.tangent.z - fz * pr.tangent.x, fx * pr.tangent.x + fz * pr.tangent.z), -1, 1);
    if (this.reverseTime > 0) {
      this.reverseTime -= dt;
      // Dos au mur : reculer ne sert plus à rien, il repart en avant.
      this.reverseStall = Math.abs(kart.speed) < A.AI_REVERSE_STALL_SPEED ? this.reverseStall + dt : 0;
      if (this.reverseStall > A.AI_REVERSE_STALL_TIME) {
        this.reverseTime = this.reverseStall = 0;
        this.wedged = false;
        this.pinchHold = A.AI_REVERSE_STALL_HOLD;
      }
      inp.throttle = 0;
      inp.brake = 1;
      inp.drift = false;
      // Calé entre une pile et un mur : il recule dans l'axe, le long du mur, jusqu'à sortir ou être reposé (OOB_STUCK_TIME).
      inp.steer = this.wedged ? align : this.reverseSteer;
      this.steerOut = 0;
      this.kartSteer = damp(this.kartSteer, inp.steer, P.STEER_RESPONSE, dt);
      this.prevY = pos.y;
      return;
    }
    if (!kart.airborne && ctx.raceTime > this.launchAt + 1) {
      if (v < A.AI_STUCK_SPEED) {
        this.stuckTimer += dt;
      } else this.stuckTimer = 0;
      // Nez contre un mur (bord de la zone praticable, cap vers l'extérieur) à faible vitesse.
      const sideLat = Math.abs(pr.lateral);
      const tx = pr.tangent.x;
      const tz = pr.tangent.z;
      const outward = (fx * -tz + fz * tx) * Math.sign(pr.lateral);
      if (sideLat > track.wallHalfWidth - P.KART_RADIUS - 0.4 && outward > A.AI_WALL_FACING_COS && v < A.AI_WALL_STUCK_SPEED) {
        this.wallTimer += dt;
      } else this.wallTimer = 0;
      // Nez vers la piste et pourtant arrêté : coincé entre le mur et une pile. Il recule tout de suite dans l'axe, avant de s'y enfoncer.
      if (this.pinchHold > 0) this.pinchHold -= dt;
      if (this.pinchHold <= 0 && sideLat > rhw && sideLat > track.wallHalfWidth - P.KART_RADIUS - A.AI_WALL_ALONG && outward < 0 && v < A.AI_PINCH_SPEED) this.pinchTimer += dt;
      else this.pinchTimer = 0;
      const pinched = this.pinchTimer > A.AI_PINCH_TIME;
      const stuckLimit = this.level.tactical ? A.AI_STUCK_TIME_EXPERT : A.AI_STUCK_TIME;
      if (this.stuckTimer > stuckLimit || this.wallTimer > A.AI_WALL_STUCK_TIME || pinched) {
        this.stuckTimer = 0;
        this.wallTimer = 0;
        const again = sideLat > rhw && Math.abs(smp.wrap(s - this.stuckAt + A.AI_STUCK_NEAR) - A.AI_STUCK_NEAR) < A.AI_STUCK_NEAR;
        this.stuckAt = s;
        this.wedged = pinched || again;
        this.pinchTimer = 0;
        this.reverseTime = again ? A.AI_WEDGED_REVERSE_TIME : pinched ? A.AI_PINCH_REVERSE_TIME : A.AI_REVERSE_TIME;
        // Braquage inverse : en reculant, le nez pivote vers la cible.
        this.reverseSteer = alpha >= 0 ? -1 : 1;
        this.endDrift();
        this.sc = null;
      }
    } else {
      this.stuckTimer = 0;
      this.wallTimer = 0;
    }

    // ── Direction hors drift (poursuite pure + PD) ──
    const u = clamp(v / P.MAX_SPEED, 0, 1);
    const turnRate = (P.TURN_RATE_LOW + (P.TURN_RATE_HIGH - P.TURN_RATE_LOW) * u) * hm * clamp(v / P.TURN_FULL_SPEED, 0.15, 1);
    let steerCmd = Math.abs(alpha) > 1.2 ? Math.sign(alpha) : needRate / turnRate + A.AI_STEER_KD * dAlpha;
    // Garde-fou de bord : au-delà de la route, on se rabat vers la ligne (pas sur un raccourci).
    const over = Math.abs(lat) - (rhw - 0.5);
    if (over > 0 && !onPath && scApproach === null) steerCmd -= Math.sign(lat) * A.AI_EDGE_GAIN * over;

    // ── Drift ──
    this.driftCooldown -= dt;
    if (this.scExitTime > 0) this.scExitTime -= dt;
    if (!this.driftOn) {
      if (
        this.targetLevel > 0 &&
        !onPath &&
        scApproach === null &&
        this.scExitTime <= 0 &&
        rampD >= A.AI_GLIDE_NO_DRIFT &&
        this.driftCooldown <= 0 &&
        !kart.airborne &&
        v > P.MAX_SPEED * A.AI_DRIFT_MIN_SPEED_FRAC * this.speedScale(kart)
      ) {
        const dir = this.planDrift(rl, s, v, driftMin, persona);
        if (dir !== 0 && lat * dir < rhw - 1 && lat * dir > -(rhw - 0.3)) {
          this.driftOn = true;
          this.driftStarted = false;
          this.driftDir = dir;
          this.driftTimer = 0;
          this.overTime = 0;
          this.estCharge = 0;
        }
      }
    }
    if (this.driftOn) {
      this.driftTimer += dt;
      if (kart.drifting) this.driftStarted = true;
      if (!this.driftStarted) {
        steerCmd = this.driftDir * Math.max(0.8, Math.abs(steerCmd));
        if (this.driftTimer > A.AI_DRIFT_START_TIMEOUT) this.endDrift();
      } else if (!kart.drifting) {
        this.endDrift(); // annulé par le kart (mur, vitesse, figure)
      } else {
        let inward = clamp((needRate * this.driftDir - P.DRIFT_TURN_BASE * hm) / (P.DRIFT_TURN_RANGE * hm), -1, 1);
        // Corde atteinte (bord intérieur) : on ouvre au maximum plutôt que de couper par l'herbe.
        if (lat * this.driftDir > rhw - A.AI_DRIFT_INSIDE_OPEN) inward = -1;
        steerCmd = this.driftDir * inward;
        if (!kart.airborne) {
          const kin = clamp(this.kartSteer * this.driftDir, -1, 1);
          const k = kin >= 0 ? P.DRIFT_CHARGE_STEER_BONUS * kin : P.DRIFT_CHARGE_OUTWARD_MALUS * kin;
          this.estCharge += P.DRIFT_CHARGE_RATE * (1 + k) * (Math.abs(lat) > rhw ? P.DRIFT_CHARGE_OFFROAD_MULT : 1) * dt;
        }
        if (needRate * this.driftDir < driftMin - A.AI_DRIFT_OVER_MARGIN) this.overTime += dt;
        else this.overTime = 0;
        const lvl = this.estCharge >= P.DRIFT_LEVEL3 ? 3 : this.estCharge >= P.DRIFT_LEVEL2 ? 2 : this.estCharge >= P.DRIFT_LEVEL1 ? 1 : 0;
        const reachedTarget = this.estCharge >= DRIFT_LEVELS[this.targetLevel] + 0.02;
        const curveOver = (this.overTime > A.AI_DRIFT_OVER_TIME && lvl >= 1) || this.overTime > A.AI_DRIFT_ABORT_TIME;
        const outwardEdge = lat * this.driftDir < -(rhw - A.AI_DRIFT_EDGE_MARGIN);
        const insideEdge = lat * this.driftDir > rhw + 0.1;
        if (reachedTarget || curveOver || outwardEdge || insideEdge || this.driftTimer > A.AI_DRIFT_MAX_TIME) this.endDrift();
      }
    }

    steerCmd = clamp(steerCmd, -1, 1);
    const reactivity = A.AI_STEER_RATE_MIN + (A.AI_STEER_RATE_MAX - A.AI_STEER_RATE_MIN) * this.skill;
    this.steerOut = damp(this.steerOut, steerCmd, reactivity, dt);

    // ── Gaz / frein : vitesse admissible (courbure de la ligne ou du raccourci) + rythme ──
    let throttle = 1;
    let brake = 0;
    if (!this.driftOn) {
      // Lever de pied (effort < 0) : virages abordés plus prudemment (marge de lacet réduite).
      const cornerEase = this.packEffort < 0 ? this.packEffort * this.packLevel.cornerDrop : 0;
      const yaw = P.TURN_RATE_HIGH * hm * (this.level.turnSafety - 0.04 * (persona.caution - 0.5) + cornerEase);
      // Le virage survolé ne compte pas : on ne freine que pour ce qui précède la lèvre.
      const horizon = Math.min(10 + 1.2 * v, Math.max(2, rampD));
      const vAllowed = onPath ? this.pathAllowed(v, yaw) : rl.allowedSpeed(s, horizon, yaw, A.AI_BRAKE_DECEL);
      if (v > vAllowed + A.AI_COAST_MARGIN * 0.5) throttle = 0;
      if (v > vAllowed + A.AI_BRAKE_MARGIN * 0.75) brake = A.AI_BRAKE_AMOUNT;
      if (Math.abs(alpha) > 0.9 && v > 14) {
        throttle = 0;
        brake = A.AI_BRAKE_AMOUNT;
      }
    }
    // Rythme (niveaux bas) : lever de pied au-delà de pace × vmax, hors boost.
    // Contact avec les humains : rythme plein en attaque, lever de pied (paceDrop × effort) pour attendre.
    const pe2 = this.packEffort;
    const pace = pe2 >= 0 ? this.level.pace + (1 - this.level.pace) * pe2 : this.level.pace + pe2 * this.packLevel.paceDrop;
    if (pace < 1 && !kart.boosting && v > pace * kart.maxSpeed) throttle = 0;

    inp.steer = this.steerOut;
    inp.throttle = throttle;
    inp.brake = brake;
    inp.drift = this.driftOn || (this.trackRef.bass !== undefined && this.hopOnBass(this.trackRef.bass, kart, dt));
    this.kartSteer = damp(this.kartSteer, this.steerOut, P.STEER_RESPONSE, dt);

    // ── Figures ──
    this.updateTricks(dt, racer, ctx);

    // ── Objets & signature ──
    if (!racer.finished) {
      this.updateItem(dt, racer, ctx, s, fx, fz, rx, rz);
      this.updateSignature(dt, racer, ctx, s, fx, fz);
      if (applyDazzle(racer, ctx, inp)) this.endDrift();
      // Fou rire : ni drift ni braquage de drift, il prend le virage normalement.
      if (kart.driftBanned && !kart.glideFlight) {
        this.endDrift();
        inp.drift = false;
      }
    }
  }

  /** Vague de basses : petit saut juste avant le front, sauf quand un dérapage s'en charge. Une décision par vague. */
  private hopOnBass(bass: TrackBass, kart: RacerState['kart'], dt: number): boolean {
    if (this.bassHold > 0) {
      this.bassHold -= dt;
      return true;
    }
    const t = kart.trackT ?? -1;
    if (kart.airborne || kart.drifting) return false;
    for (let i = 0; i < bass.waves.length; i++) {
      const w = bass.waves[i];
      if (w.front < 0 || t < w.from || t > w.to) continue;
      const gap = Math.hypot(kart.position.x - w.x, kart.position.z - w.z) - w.front;
      if (gap < 0 || gap > A.AI_BASS_LEAD * P.BASS_SPEED + P.BASS_HALF_BAND) continue;
      const key = w.count * 8 + i;
      if (key === this.bassSeen) return false;
      this.bassSeen = key;
      if (this.rng() > A.AI_BASS_SKILL[this.profile]) return false;
      this.bassHold = A.AI_BASS_HOLD;
      return true;
    }
    return false;
  }
  private bassHold = 0;
  private bassSeen = -1;

  /** Après une chute : ni drift, ni raccourci, ni manœuvre en cours ; volant droit, gaz ouvert. */
  private restart(inp: RacerState['input']): void {
    inp.steer = 0;
    inp.throttle = 1;
    inp.brake = 0;
    inp.drift = false;
    this.endDrift();
    this.sc = null;
    this.scTake = false;
    this.steerOut = this.kartSteer = 0;
    this.stuckTimer = this.wallTimer = this.pinchTimer = this.reverseTime = this.blockTime = 0;
    this.wedged = this.hasPrevAlpha = this.voidOn = this.wasAir = false;
    this.avoidOffset = this.seekOffset = 0;
    this.siteLat = NaN;
    this.obsStale = true;
    this.swingGo = -1;
    this.voidErr.fill(0);
  }

  /** Erreurs lentes, tirées dans un flux à part. */
  private stepVoidErrors(dt: number): void {
    const rng = this.voidRng;
    for (let i = 0; i < 4; i++) {
      this.voidErrIn[i] -= dt;
      if (this.voidErrIn[i] <= 0) {
        this.voidErrIn[i] = A.AI_VOID_ERR_MIN + (A.AI_VOID_ERR_MAX - A.AI_VOID_ERR_MIN) * rng();
        this.voidErrTo[i] = Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
      }
      this.voidErr[i] = damp(this.voidErr[i], this.voidErrTo[i], A.AI_VOID_ERR_RATE, dt);
    }
  }

  /**
   * Route bordée de vide (docs/circuit-tres-dur.md §5.3) : ligne au centre, un peu de côté là où c'est large ; freinage
   * pour tout ce qui vient ; élan et axe pour les sauts ; obstacles mobiles lus au temps de course ; en file dans
   * l'étroit, dépassement au large. Ni drift ni figure. Seules les erreurs du niveau (`AI_VOID_LEVELS`) font tomber.
   */
  private driveVoid(dt: number, racer: RacerState, ctx: RaceContext, vr: VoidRoad, s: number, lat: number, v: number, hm: number): void {
    const kart = racer.kart;
    const inp = racer.input;
    const pos = kart.position;
    const lv = this.voidLevel;
    const err = this.voidErr;
    const persona = this.persona;
    if (this.driftOn) this.endDrift();
    this.stepVoidErrors(dt);
    const rate = this.voidOn ? wrapAngle(kart.yaw - this.voidYaw) / dt : 0;
    this.voidYaw = kart.yaw;
    this.voidOn = true;
    this.reverseTime = this.stuckTimer = this.wallTimer = 0;
    this.hasPrevAlpha = false;
    this.obsStale = true;

    const i0 = vr.index(s);
    const half = Math.min(vr.half[i0], vr.halfAt(s + 0.4 * v));
    const room = Math.max(0, half - P.KART_RADIUS - A.AI_VOID_EDGE);
    const wide = clamp((half - A.AI_VOID_HALF_NARROW) / (A.AI_VOID_HALF_WIDE - A.AI_VOID_HALF_NARROW), 0, 1);
    const hole = vr.nextHole(s, A.AI_VOID_JUMP_ALIGN);
    const effort = this.packEffort;

    // ── Vitesse : freiner pour tous les virages en vue ; ceux d'après un saut ne comptent qu'une fois posé ──
    const low = P.TURN_RATE_LOW * hm;
    const high = P.TURN_RATE_HIGH * hm;
    const vmax = this.vmaxEst;
    const ease = effort < 0 ? effort * this.packLevel.cornerDrop : 0;
    const calm = Math.pow(A.AI_VOID_WARY_MULT, Math.max(0, (racer.falls ?? 0) - A.AI_VOID_WARY + 1));
    let care = calm;
    const seen = s + v * lv.brake * err[1] * calm;
    let vs = Infinity;
    for (let q = 0; q < A.AI_VOID_VIEW; q++) {
      const i = (i0 + q) % vr.n;
      const kap = Math.abs(vr.curv[i]);
      if (kap < 0.012) continue;
      const w = clamp((vr.half[i] - A.AI_VOID_HALF_NARROW) / (A.AI_VOID_HALF_WIDE - A.AI_VOID_HALF_NARROW), 0, 1);
      const use = A.AI_VOID_RESERVE_NARROW + (A.AI_VOID_RESERVE_WIDE - A.AI_VOID_RESERVE_NARROW) * w + ease;
      const vc = ((use * low) / (kap + (use * (low - high)) / vmax)) * (1 + lv.corner * err[2] * calm);
      const at = s + q * vr.ds;
      let d = at - seen;
      if (hole !== null && at > hole.lip) d = Math.max(0, at - hole.lip - v * hole.air) + Math.max(0, hole.foot - seen);
      const vv = Math.sqrt(vc * vc + 2 * A.AI_VOID_DECEL * Math.max(0, d - 1));
      if (vv < vs) vs = vv;
    }
    const pace = effort >= 0 ? this.level.pace + (1 - this.level.pace) * effort : this.level.pace + effort * this.packLevel.paceDrop;
    if (!kart.boosting) vs = Math.min(vs, pace * kart.maxSpeed);

    // ── Ligne voulue : centrale dans l'étroit et avant un saut ──
    let line = hole !== null ? 0 : clamp((this.lineOffset + (persona ? persona.lineBias : 0)) * A.AI_VOID_PERSONAL * wide, -room, room);

    // ── Obstacle mobile : où sera-t-il quand on passera ? Changer de côté, lever le pied, ou s'arrêter devant ──
    let waiting = false;
    let swing = false;
    for (let i = 0; i < vr.swings.length; i++) {
      const w = vr.swings[i];
      const ahead = w.s - s;
      const reach = w.radius + P.KART_RADIUS;
      if (ahead < -reach || ahead > A.AI_VOID_SWING_VIEW) continue;
      swing = true;
      const need = reach + A.AI_VOID_SWING_MARGIN;
      const edge = vr.halfAt(w.s) - 1;
      line = 0;
      // Lancé pour de bon : on ne se ravise plus à mi-chemin.
      if (this.swingGo === i && ahead < A.AI_VOID_SWING_COMMIT) {
        line = this.swingLine;
        break;
      }
      this.swingGo = -1;
      let ok = false;
      for (let k = 0; k < A.AI_VOID_SWING_PACES.length && !ok; k++) {
        const f = A.AI_VOID_SWING_PACES[k];
        // Temps pour l'atteindre en prenant cette allure, reparti de l'arrêt s'il le faut.
        const to0 = f * Math.min(vs, vmax);
        const acc = v < to0 ? A.AI_VOID_SWING_ACCEL * this.accelEst : -A.AI_VOID_DECEL;
        const d = Math.max(0, ahead);
        const ramp = Math.abs(to0 * to0 - v * v) / (2 * Math.abs(acc));
        const u = Math.max(3, ramp < d ? to0 : Math.sqrt(Math.max(0, v * v + 2 * acc * d)));
        const at = ctx.raceTime + (ramp < d ? Math.abs(to0 - v) / Math.abs(acc) + (d - ramp) / Math.max(3, to0) : Math.abs(u - v) / Math.abs(acc)) + lv.timing * err[3] * calm;
        const span = reach / u;
        const a = vr.swingAt(w, at - (ahead > 0 ? span : 0));
        const b = vr.swingAt(w, at);
        const c = vr.swingAt(w, at + span);
        const left = Math.min(a, b, c) - need;
        const right = Math.max(a, b, c) + need;
        let to: number;
        if (left > 0 || right < 0) to = 0;
        else if (left >= -edge && (right > edge || -left < right)) to = left;
        else if (right <= edge) to = right;
        else continue;
        if (Math.abs(to - lat) > 0.6 + 0.22 * Math.max(0, ahead)) continue;
        ok = true;
        line = to;
        if (f < 1) vs = Math.min(vs, to0);
      }
      if (ok && ahead < A.AI_VOID_SWING_COMMIT) {
        this.swingGo = i;
        this.swingLine = line;
      }
      if (!ok && ahead > reach) {
        vs = Math.min(vs, Math.sqrt(2 * A.AI_VOID_DECEL * Math.max(0, ahead - A.AI_VOID_SWING_STOP)));
        waiting = true;
      }
      break;
    }

    // ── Rivaux : en file dans l'étroit, dépassement là où c'est large, droit et dégagé ──
    let blocked = false;
    if ((kart.protectTime ?? 0) <= 0) {
      const fx = Math.sin(kart.yaw);
      const fz = Math.cos(kart.yaw);
      const gap = A.AI_VOID_FOLLOW_BASE + A.AI_VOID_FOLLOW_TIME * v;
      let best = Infinity;
      for (let i = 0; i < ctx.racers.length; i++) {
        const o = ctx.racers[i];
        if (o === racer || (o.kart.respawnTime ?? 0) > 0 || (o.kart.protectTime ?? 0) > 0) continue;
        const dx = o.kart.position.x - pos.x;
        const dz = o.kart.position.z - pos.z;
        const along = dx * fx + dz * fz;
        if (Math.abs(o.kart.position.y - pos.y) > 5 || dx * dx + dz * dz > 900) continue;
        if (dx * dx + dz * dz < A.AI_VOID_CARE_DIST * A.AI_VOID_CARE_DIST) care = calm * A.AI_VOID_CARE;
        const side = -dx * fz + dz * fx;
        if (along < 0.3 || along > gap + 0.5 * v || along >= best || Math.abs(side) > A.AI_VOID_FOLLOW_SIDE) continue;
        best = along;
        const vo = Math.max(0, o.kart.speed);
        const stopped = this.blockTime > A.AI_VOID_BLOCK_TIME;
        if ((vr.pass[i0] === 1 && v > vo - 1) || stopped) {
          // Du côté où il reste le plus de place.
          const him = lat + side;
          line = clamp(him + (him > 0 ? -A.AI_VOID_PASS_SIDE : A.AI_VOID_PASS_SIDE), -room - 0.3, room + 0.3);
          if (stopped) vs = Math.min(vs, A.AI_VOID_BLOCK_SPEED);
        } else {
          vs = Math.min(vs, Math.max(0, vo + A.AI_VOID_FOLLOW_GAIN * (along - gap)));
          blocked = vo < 3;
        }
      }
    }
    if (blocked && v < 3 && !waiting) this.blockTime += dt;
    else if (this.blockTime > 0) this.blockTime = v > A.AI_VOID_BLOCK_SPEED + 2 ? 0 : this.blockTime - 0.3 * dt;

    // ── Tremplin de vol : même alignement que partout ──
    if (hole === null && !swing) {
      const d = this.updateRunUp(s, lat, line, getRacingLine(this.trackRef));
      if (d < A.AI_GLIDE_APPROACH) line = clamp(this.runUpLat, -room, room);
    }

    // ── Élan : jamais moins que ce que demande le trou ──
    if (hole !== null) vs = Math.max(vs, hole.need * (A.AI_VOID_JUMP_SPEED + 0.5 * lv.corner * Math.max(-1.5, err[2]) * care));
    const storm = this.trackRef.storm;
    if (storm) line = this.dodgeThrows(storm, s, lat, v, line, room);
    line += lv.line * v * err[0] * care;

    // ── Volant : la courbe qui arrive, plus la correction du cap et de l'écart ──
    const soon = s + v * A.AI_VOID_LEAD;
    vr.pointAt(soon, line, _target);
    const ax = _target.x;
    const az = _target.z;
    vr.pointAt(soon + 1, line, _target);
    const head = Math.atan2(_target.x - ax, _target.z - az);
    const off = lat - line;
    // Rafale : le nez un peu au vent, de quoi annuler la dérive (cap + vers la gauche, dérive + vers la droite).
    let crab = 0;
    if (storm && storm.force > 0) {
      const push = (storm.windX * -Math.cos(head) + storm.windZ * Math.sin(head)) * storm.exposure(s / vr.length) * Math.min(1, v / P.STORM_WIND_FULL_SPEED);
      crab = Math.atan2(push, v + 3) * A.AI_STORM_WIND_FEEL;
    }
    const e = wrapAngle(head + crab + Math.atan2(A.AI_VOID_LINE_GAIN * off, v + 3) - kart.yaw - rate * A.AI_VOID_LEAD);
    if (Math.abs(e) > 1.2) vs = Math.min(vs, A.AI_VOID_BLOCK_SPEED);
    const turn = v * vr.curv[vr.index(soon)] + A.AI_VOID_HEAD_GAIN * e;
    const u = clamp(v / vmax, 0, 1);
    this.steerOut = clamp(-turn / ((low + (high - low) * u) * clamp(v / P.TURN_FULL_SPEED, 0.3, 1)), -1, 1);
    this.kartSteer = damp(this.kartSteer, this.steerOut, P.STEER_RESPONSE, dt);
    inp.steer = this.steerOut;
    inp.throttle = v > vs || vs <= 0.2 ? 0 : 1;
    // Jamais de marche arrière : le frein se relâche à l'arrêt.
    inp.brake = v > vs + 0.8 && v > 0.8 ? 1 : 0;
    inp.drift = false;
  }

  /** Tempête : passe à côté d'une marque au sol qui comptera à son arrivée, du côté le plus proche où il reste la place. */
  private dodgeThrows(storm: TrackStorm, s: number, lat: number, v: number, line: number, room: number): number {
    const L = this.trackRef.length;
    for (let i = 0; i < storm.marks.length; i++) {
      const m = storm.marks[i];
      if (m.liveIn === Infinity || m.goneIn <= 0) continue;
      const ahead = loopDelta(s, m.t * L, L);
      if (ahead < -m.radius || ahead > A.AI_STORM_THROW_VIEW) continue;
      const eta = Math.max(0, ahead) / Math.max(6, v);
      if (eta < m.liveIn - A.AI_STORM_THROW_TIME || eta > m.goneIn + A.AI_STORM_THROW_TIME) continue;
      const need = m.radius + P.KART_RADIUS * 0.5 + A.AI_STORM_THROW_MARGIN;
      if (Math.abs(line - m.lateral) >= need) continue;
      const a = m.lateral - need;
      const b = m.lateral + need;
      const okA = a >= -room;
      const okB = b <= room;
      if (okA && okB) return Math.abs(a - lat) < Math.abs(b - lat) ? a : b;
      if (okA || okB) return okA ? a : b;
    }
    return line;
  }

  /** Latéral visé sur le tremplin de vol (m), posé par `updateRunUp`. */
  private runUpLat = 0;

  /**
   * Course d'élan : distance (m) au pied du prochain tremplin de vol, ou Infinity s'il est loin ou hors d'atteinte
   * latéralement (le bot reste alors sur la route). Chaque bot garde son côté du tremplin.
   */
  private updateRunUp(s: number, lat: number, personal: number, rl: ReturnType<typeof getRacingLine>): number {
    const zones = getGlideZones(this.trackRef);
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      const d = loopDelta(s, z.footS, rl.length);
      if (d > A.AI_GLIDE_APPROACH || loopDelta(s, z.lipS, rl.length) < 0) continue;
      const lim = Math.max(0, z.rampHalf - A.AI_GLIDE_RAMP_MARGIN);
      if (this.runUpZone !== z) this.decideRings(z, this.persona ?? getPersonality(''));
      // Envie d'anneaux : on décolle du côté du premier.
      const target = clamp(this.glideRings ? z.rings[0].lat : personal, z.rampLat - lim, z.rampLat + lim);
      if (Math.abs(lat - target) > z.rampHalf + A.AI_GLIDE_REACH_BASE + A.AI_GLIDE_REACH_SLOPE * Math.max(0, d)) return Infinity;
      this.runUpLat = target;
      // Pad d'élan avant le tremplin : on le prend d'abord.
      if (this.level.seekPads && d > 0) {
        const n = Math.floor(d / rl.ds);
        const i0 = rl.index(s);
        for (let q = 1; q < n; q++) {
          const pad = rl.padLat[(i0 + q) % rl.n];
          if (!Number.isNaN(pad) && Math.abs(pad - lat) <= A.AI_SEEK_REACH_BASE + A.AI_SEEK_REACH_SLOPE * q * rl.ds) {
            this.runUpLat = pad;
            break;
          }
        }
      }
      return Math.max(0, d);
    }
    return Infinity;
  }

  /** Tremplin de vol pour lequel l'envie d'anneaux est déjà tirée (une fois par passage). */
  private runUpZone: GlideZone | null = null;

  /** Envie d'anneaux pour ce passage : tirage du niveau × personnalité ; un bot qui attend un humain garde la ligne sûre. */
  private decideRings(zone: GlideZone, p: Readonly<Personality>): void {
    const nerve = 1 + A.AI_GLIDE_PERSONA_GAIN * (p.aggression - p.caution);
    const wants = this.glideRng() < Math.min(A.AI_GLIDE_CHANCE_MAX, this.glideLevel.ringChance * nerve);
    this.glideRings = wants && zone.rings.length > 0 && this.packEffort >= A.AI_SHORTCUT_PACK_MIN_EFFORT;
    this.runUpZone = zone;
  }

  /** Début d'un vol : zone, ligne d'atterrissage du bot, envie d'anneaux, figure éventuelle. */
  private startFlight(racer: RacerState, s: number): void {
    const track = this.trackRef;
    const zones = getGlideZones(track);
    const L = track.length;
    let zone: GlideZone | null = null;
    let best = Infinity;
    for (let i = 0; i < zones.length; i++) {
      const d = Math.abs(loopDelta(zones[i].lipS, s, L));
      if (d < best) {
        best = d;
        zone = zones[i];
      }
    }
    this.zone = zone;
    if (!zone) return;
    const p = this.persona ?? getPersonality(racer.character.id);
    const g = this.glideLevel;
    const nerve = 1 + A.AI_GLIDE_PERSONA_GAIN * (p.aggression - p.caution);
    this.endDrift();
    this.sc = null;
    this.scTake = false;
    this.glideStats.flights++;
    this.glideAir = 0;
    this.replanIn = 0;
    this.glidePlan.rings = false;
    this.glideRingsUsed = false;
    this.glideBase = this.vmaxEst * racer.kart.externalSpeedMult;
    const lim = Math.max(0, track.roadHalfWidth - A.AI_GLIDE_EDGE_MARGIN - 0.5);
    this.glideLandLat = clamp(
      A.AI_GLIDE_LAND_LINE * getRacingLine(track).offsetAt(zone.lipS + zone.landD) +
        A.AI_GLIDE_LAND_PERSONAL * (this.lineOffset + p.lineBias) +
        (this.glideRng() * 2 - 1) * g.aimError,
      -lim,
      lim,
    );
    if (this.runUpZone !== zone) this.decideRings(zone, p);
    this.runUpZone = null;
    if (this.glideRings) this.glideStats.ringsWanted++;
    // Une seule figure, lancée tôt ou pas du tout : elle doit finir avant l'ouverture.
    const trick = this.glideRng() < g.trickChance * nerve;
    const at = A.AI_TRICK_DELAY + this.glideRng() * 0.12 * (1 - this.skill);
    this.glideTrickAt = trick && at + P.TRICK_DURATION + A.AI_TRICK_AIR_MARGIN <= P.GLIDE_OPEN_DELAY ? at : -1;
  }

  /** Vol plané : copie l'état du kart, (re)choisit un plan, applique la politique de vol. */
  private fly(dt: number, racer: RacerState, ctx: RaceContext, s: number, hm: number): void {
    const kart = racer.kart;
    const inp = racer.input;
    const smp = getTrackSampler(ctx.track);
    inp.throttle = 1;
    inp.brake = 0;
    inp.drift = false;
    inp.steer = 0;
    this.prevY = kart.position.y;
    this.wasAir = true;
    this.hasPrevAlpha = false;
    this.stuckTimer = this.wallTimer = 0;
    this.obsStale = true;
    if (this.zone === null) {
      this.startFlight(racer, s);
      this.flight.idx = Math.floor(smp.wrap(s) / smp.ds) % smp.n;
    }
    const zone = this.zone;
    if (!zone) return;
    this.glideAir += dt;
    const f = this.flight;
    f.x = kart.position.x;
    f.y = kart.position.y;
    f.z = kart.position.z;
    f.yaw = kart.yaw;
    f.vx = kart.velocity.x;
    f.vz = kart.velocity.z;
    f.vy = kart.verticalVel ?? 0;
    f.steer = this.kartSteer;
    f.pitch = kart.glidePitch ?? 0;
    const open = !!kart.gliding;
    const wasOpen = f.left > 0 && f.toOpen <= 0;
    f.closed = !open && this.glideAir > dt * 1.5 && wasOpen;
    f.toOpen = open || f.closed ? 0 : Math.max(dt, P.GLIDE_OPEN_DELAY - this.glideAir);
    f.left = open ? (kart.glideTimeLeft ?? 0) : f.closed ? 1e-6 : zone.maxTime;
    f.open = kart.glideTime ?? 0;
    f.boostT = kart.boosting ? P.GLIDE_RING_BOOST_DURATION * 0.5 : 0;
    f.vmax = this.vmaxEst;
    if (open && !kart.boosting && f.open > 0) this.glideBase = kart.maxSpeed / glideSpeedMult(f.pitch);
    f.base = this.glideBase;
    f.turn = P.TURN_RATE_HIGH * hm;
    if (this.glideAir <= dt * 1.5) f.next = 0;
    locate(f, smp, zone);

    const plan = this.glidePlan;
    this.replanIn -= dt;
    if (this.replanIn <= 0 && !f.closed) {
      this.replanIn = this.glideLevel.replan;
      choosePlan(ctx.track, zone, f, plan, this.glideLandLat, this.glideLevel.optimize, this.glideRings && this.packEffort >= A.AI_SHORTCUT_PACK_MIN_EFFORT);
      if (plan.rings && !this.glideRingsUsed) {
        this.glideRingsUsed = true;
        this.glideStats.ringsChosen++;
      }
    }
    flightPolicy(f, plan, zone, smp);
    if (open && plan.t0 > 0) plan.t0 -= dt;
    const reactivity = A.AI_STEER_RATE_MIN + (A.AI_STEER_RATE_MAX - A.AI_STEER_RATE_MIN) * this.skill;
    this.steerOut = damp(this.steerOut, command.steer, reactivity, dt);
    inp.steer = this.steerOut;
    this.kartSteer = damp(this.kartSteer, this.steerOut, P.STEER_RESPONSE, dt);
    // Drift relâché pendant le premier pas après l'ouverture : le piqué demande un nouvel appui.
    inp.drift = command.posture === 1 && f.open > dt * 1.5;
    if (command.posture === -1) inp.brake = 1;
    if (this.glideTrickAt >= 0 && this.glideAir >= this.glideTrickAt) {
      this.glideTrickAt = -1;
      inp.trick = true;
      this.glideStats.tricks++;
    }
  }

  /** vmax courante / vmax 150cc : met à l'échelle les seuils de vitesse selon la difficulté. */
  private speedScale(kart: RacerState['kart']): number {
    return clamp(kart.maxSpeed / P.MAX_SPEED, 0.5, 1.6);
  }

  /**
   * Décision de drift : virage franc à venir sur la ligne (lacet requis > minimum de drift + marge au point
   * d'entrée) dont le cap cumulé dépasse le seuil du niveau. Renvoie la direction (±1) ou 0.
   */
  private planDrift(rl: ReturnType<typeof getRacingLine>, s: number, v: number, driftMin: number, persona: Readonly<Personality>): number {
    const lead = s + v * (A.AI_DRIFT_DECISION_LEAD + 0.08 * (persona.aggression - 0.5));
    const i0 = rl.index(lead);
    const c0 = rl.curv[i0];
    const dir = c0 > 0 ? 1 : -1;
    if (Math.abs(c0) * v < driftMin + A.AI_DRIFT_ENTRY_MARGIN) return 0;
    const n = Math.round((v * A.AI_DRIFT_SCAN_TIME) / rl.ds);
    // Lacet max d'un drift (braquage intérieur à fond) : un virage plus serré se prend en grip.
    const driftMax = (driftMin / (P.DRIFT_TURN_BASE - P.DRIFT_TURN_RANGE)) * (P.DRIFT_TURN_BASE + P.DRIFT_TURN_RANGE) * A.AI_DRIFT_MAX_RATE_USE;
    let heading = 0;
    let tight = 0;
    let cnt = 0;
    for (let q = 0; q < n; q++) {
      const i = (i0 + q) % rl.n;
      const need = rl.curv[i] * dir * v;
      if (need < driftMin * A.AI_DRIFT_SCAN_END) break;
      if (need > driftMax) tight++;
      cnt++;
      heading += rl.turn[i] * dir;
    }
    // Virage majoritairement plus serré que le drift ne le permet : pris en grip.
    if (cnt > 0 && tight > cnt * A.AI_DRIFT_TIGHT_FRACTION) return 0;
    return heading > this.level.driftMinHeading ? dir : 0;
  }

  /** Décalage (m) vers le prochain pad de boost / tremplin atteignable (0 sinon). */
  private computeSeek(rl: ReturnType<typeof getRacingLine>, s: number, v: number, lat: number): number {
    const horizon = A.AI_SEEK_BASE + A.AI_SEEK_TIME * v;
    const i0 = rl.index(s - 1);
    const cnt = Math.round(horizon / rl.ds);
    for (let q = 0; q < cnt; q++) {
      const i = (i0 + q) % rl.n;
      const pad = rl.padLat[i];
      const ramp = rl.rampLat[i];
      let shift: number;
      if (!Number.isNaN(pad)) shift = pad - rl.offset[i];
      else if (!Number.isNaN(ramp)) {
        const lim = Math.max(0, rl.rampHalf[i] - 1);
        const o = rl.offset[i];
        shift = clamp(o, ramp - lim, ramp + lim) - o;
      } else continue;
      const d = Math.max(0, q * rl.ds - 1);
      return Math.abs(rl.offset[i] + shift - lat) <= A.AI_SEEK_REACH_BASE + A.AI_SEEK_REACH_SLOPE * d ? shift : 0;
    }
    return 0;
  }

  /**
   * Raccourcis : décide une fois par passage (cf. `decideShortcut`), puis renvoie le latéral d'approche
   * (vers l'entrée) tant qu'on n'a pas basculé sur le tracé, ou null. Gère l'entrée et la sortie du tracé.
   */
  private updateShortcut(s: number, L: number, v: number, lat: number, racer: RacerState, ctx: RaceContext): number | null {
    if (this.sc === null) this.updateHard(s, L, racer, ctx);
    if (this.scPolicy === 'never' && this.sc === null) return null;
    if (this.level.shortcutChance <= 0 && this.scPolicy !== 'always' && this.sc === null) return null;
    // Sur le tracé : sortie quand on arrive au bout.
    if (this.sc !== null && this.scIdx >= 0) {
      if (this.sc.route.length - this.sc.route.cum[this.scIdx] < 3) {
        this.sc = null;
        this.scIdx = -1;
        this.scTake = false;
        this.scExitTime = A.AI_SHORTCUT_EXIT_TIME;
      }
      return null;
    }
    const list = getBotShortcuts(this.trackRef);
    if (list.length === 0) return null;
    for (let i = 0; i < list.length; i++) {
      const sc = list[i];
      let d = sc.entryS - s;
      if (d < -L / 2) d += L;
      else if (d > L / 2) d -= L;
      if (d < -5 || d > A.AI_SHORTCUT_APPROACH) {
        if (this.scDecidedFor === sc && (d < -5 || d > A.AI_SHORTCUT_APPROACH + 30)) this.scDecidedFor = null;
        continue;
      }
      if (this.scDecidedFor !== sc) {
        this.scDecidedFor = sc;
        this.shortcutStats.passes++;
        this.scTake = this.scPolicy === 'always' || this.decideShortcut(sc, d, v, lat, racer, ctx);
        if (this.scTake) this.shortcutStats.taken++;
      }
      if (!this.scTake) return null;
      // Jusqu'à la bascule : on renonce si la porte s'encombre ou si le bot doit lever le pied.
      if (this.scPolicy !== 'always' && (this.doorCrowded(sc, racer, ctx, v) || this.packEffort < A.AI_SHORTCUT_PACK_MIN_EFFORT)) {
        this.scTake = false;
        this.shortcutStats.cancelled++;
        return null;
      }
      // Bascule sur la route (qui part de la ligne de course AI_SHORTCUT_ROUTE_BEFORE m avant l'entrée).
      if (d <= A.AI_SHORTCUT_ROUTE_BEFORE) {
        this.sc = sc;
        this.scIdx = 0;
        this.endDrift();
        return null;
      }
      // Approche : on reste sur la ligne de course, sans lancer de drift.
      return getRacingLine(this.trackRef).offsetAt(s);
    }
    return null;
  }

  /**
   * Raccourci fou : un tirage par passage, un seul bot à la fois dans le couloir, jamais le premier au dernier tour.
   * Au-dessus d'un trou, le bot relâche son dérapage juste avant l'entrée ; sans mini-turbo chargé, il renonce.
   */
  private updateHard(s: number, L: number, racer: RacerState, ctx: RaceContext): void {
    if (this.hardPolicy === 'never') return;
    const list = getBotHardShortcuts(this.trackRef);
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      let d = h.good.entryS - s;
      if (d < -L / 2) d += L;
      else if (d > L / 2) d -= L;
      if (!h.hard.open || d < 0 || d > A.BOT_HARD_APPROACH) {
        if (this.hardFor === h) this.hardFor = this.hardPlan = null;
        continue;
      }
      if (this.hardFor !== h) {
        this.hardFor = h;
        this.hardStats.passes++;
        this.hardPlan = this.drawHard(h, racer, ctx);
      }
      if (this.hardPlan === null || d > h.before) return;
      const k = racer.kart;
      const armed = h.hard.kind === 'trap' || (k.driftLevel ?? 0) > 0 || k.boosting;
      if (!armed || k.disabled || k.airborne || this.hardBusy(racer, ctx)) {
        this.hardStats.cancelled++;
        this.hardPlan = null;
        return;
      }
      this.hardStats.taken++;
      this.sc = this.hardPlan;
      this.scIdx = 0;
      this.hardPlan = null;
      this.endDrift();
      return;
    }
  }

  private drawHard(h: BotHardShortcut, racer: RacerState, ctx: RaceContext): BotShortcut | null {
    if (this.hardPolicy !== 'auto') return this.hardPolicy === 'good' ? h.good : h.bad;
    const tries = this.hardRng() < A.BOT_HARD_CHANCE[this.difficulty];
    const fails = this.hardRng() < A.BOT_HARD_FAIL[this.difficulty];
    if (!tries || (racer.rank === 1 && ctx.laps !== undefined && racer.lap >= ctx.laps)) return null;
    return fails ? h.bad : h.good;
  }

  /** Un autre kart est déjà dans le couloir. */
  private hardBusy(racer: RacerState, ctx: RaceContext): boolean {
    for (let i = 0; i < ctx.racers.length; i++) if (ctx.racers[i] !== racer && (ctx.racers[i].kart.hardReturnT ?? -1) >= 0) return true;
    return false;
  }

  /**
   * Décision de prise (une fois par passage, `d` m avant l'entrée) — docs/SHORTCUTS.md § Bots :
   * 1. rentable pour ce kart (modèle de temps `shortcutGain` > AI_SHORTCUT_MIN_GAIN) ;
   * 2. pas en train de lever le pied (effort de peloton ≥ AI_SHORTCUT_PACK_MIN_EFFORT : un lièvre ou un
   *    poursuivant bridé ne s'en sert pas pour fuir l'humain) ;
   * 3. pas de piège gardé en défense (AI_SHORTCUT_BLOCKING_ITEMS) ;
   * 4. bien placé : en contrôle, assez rapide, embouchure atteignable latéralement sur la distance restante ;
   * 5. porte dégagée (karts lents / pièges près de l'embouchure) ;
   * 6. tirage : `shortcutChance` du niveau × (1 + AI_SHORTCUT_PERSONA_GAIN × (agressivité − prudence)).
   */
  private decideShortcut(sc: BotShortcut, d: number, v: number, lat: number, racer: RacerState, ctx: RaceContext): boolean {
    const st = this.shortcutStats;
    const rl = getRacingLine(this.trackRef);
    let gain = shortcutGain(this.trackRef, sc, rl, this.vmaxEst, this.accelEst, this.yawEst, this.baseTargetLevel, this.level.seekPads, this.level.pace);
    if (this.level.tactical && racer.item === 'coalition') gain += A.AI_SHORTCUT_BOOST_ITEM_CREDIT;
    if (!(gain > A.AI_SHORTCUT_MIN_GAIN)) {
      st.notProfitable++;
      return false;
    }
    if (this.packEffort < A.AI_SHORTCUT_PACK_MIN_EFFORT) {
      st.pack++;
      return false;
    }
    if (racer.item !== null && A.AI_SHORTCUT_BLOCKING_ITEMS.includes(racer.item)) {
      st.blockingItem++;
      return false;
    }
    const k = racer.kart;
    // Bien placé : la route part de la ligne de course ; il faut pouvoir la rejoindre avant son début.
    const s = sc.entryS - d;
    const reach = A.AI_SHORTCUT_REACH_BASE + A.AI_SHORTCUT_REACH_SLOPE * Math.max(0, d - A.AI_SHORTCUT_ROUTE_BEFORE);
    if (
      k.disabled ||
      k.airborne ||
      d < A.AI_SHORTCUT_ROUTE_BEFORE - A.AI_SHORTCUT_LATE_MAX ||
      v < A.AI_SHORTCUT_MIN_SPEED_FRAC * this.vmaxEst ||
      Math.abs(lat - rl.offsetAt(s)) > reach
    ) {
      st.badPlacement++;
      return false;
    }
    if (this.doorCrowded(sc, racer, ctx, v)) {
      st.crowded++;
      return false;
    }
    const p = this.persona ?? getPersonality(racer.character.id);
    const chance = clamp(this.level.shortcutChance * (this.trackRef.shortcuts?.[sc.index]?.botChance ?? 1) * (1 + A.AI_SHORTCUT_PERSONA_GAIN * (p.aggression - p.caution)), 0, A.AI_SHORTCUT_CHANCE_MAX);
    if (this.scRng() >= chance) {
      st.dice++;
      return false;
    }
    return true;
  }

  /**
   * Porte encombrée : sur les AI_SHORTCUT_DOOR_DEPTH premiers mètres du tracé (et l'embouchure), un piège actif ou
   * au moins AI_SHORTCUT_DOOR_KARTS rival(aux) lent(s) (< AI_SHORTCUT_DOOR_SLOW × notre vitesse) ou à l'arrêt.
   */
  private doorCrowded(sc: BotShortcut, racer: RacerState, ctx: RaceContext, v: number): boolean {
    let slow = 0;
    const rs = ctx.racers;
    for (let i = 0; i < rs.length; i++) {
      const o = rs[i];
      if (o === racer || o.finished) continue;
      const kp = o.kart.position;
      if (!this.nearDoor(sc, kp.x, kp.z)) continue;
      if (o.kart.disabled || o.kart.speed < A.AI_SHORTCUT_DOOR_SLOW * Math.max(v, 1)) slow++;
    }
    if (slow >= A.AI_SHORTCUT_DOOR_KARTS) return true;
    const hz = getHazards(ctx.track);
    if (hz) {
      for (let i = 0; i < hz.traps.length; i++) {
        const t = hz.traps[i];
        if (t.active && !(t.barrier && t.ownerId === racer.id) && !alliedIds(rs, t.ownerId, racer.id) && this.nearDoor(sc, t.x, t.z)) return true;
      }
    }
    return false;
  }

  /** (x, z) à moins de AI_SHORTCUT_DOOR_RADIUS m des AI_SHORTCUT_DOOR_DEPTH premiers mètres du tracé. */
  private nearDoor(sc: BotShortcut, x: number, z: number): boolean {
    const r2 = A.AI_SHORTCUT_DOOR_RADIUS * A.AI_SHORTCUT_DOOR_RADIUS;
    for (let i = 0; i < sc.n && sc.cum[i] <= A.AI_SHORTCUT_DOOR_DEPTH; i += 2) {
      const dx = sc.xs[i] - x;
      const dz = sc.zs[i] - z;
      if (dx * dx + dz * dz < r2) return true;
    }
    return false;
  }

  /** Remplit _target sur la route du raccourci ; false (et abandon) si l'on s'en est trop écarté. */
  private pathTarget(v: number, x: number, z: number): boolean {
    const sc = this.sc;
    if (sc === null) return false;
    const r = sc.route;
    let best = this.scIdx;
    let bestD = Infinity;
    const end = Math.min(r.n, this.scIdx + 30);
    for (let i = this.scIdx; i < end; i++) {
      const d = (r.xs[i] - x) ** 2 + (r.zs[i] - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD > A.AI_SHORTCUT_ABORT_DIST * A.AI_SHORTCUT_ABORT_DIST) {
      this.sc = null;
      this.scIdx = -1;
      return false;
    }
    this.scIdx = best;
    const want = r.cum[best] + A.AI_SHORTCUT_LOOK_BASE + A.AI_SHORTCUT_LOOK_TIME * v;
    let j = best;
    while (j < r.n - 1 && r.cum[j] < want) j++;
    if (j >= r.n - 1 && r.cum[r.n - 1] < want) {
      // Au-delà de la fin : prolonge dans la direction du dernier segment.
      const k = r.n - 1;
      const ex = r.xs[k] - r.xs[k - 1];
      const ez = r.zs[k] - r.zs[k - 1];
      const l = Math.hypot(ex, ez) || 1;
      const extra = want - r.cum[k];
      _target.set(r.xs[k] + (ex / l) * extra, 0, r.zs[k] + (ez / l) * extra);
    } else _target.set(r.xs[j], 0, r.zs[j]);
    return true;
  }

  /** Vitesse admissible sur la route du raccourci (courbure lissée, freinage anticipé). */
  private pathAllowed(v: number, yaw: number): number {
    const sc = this.sc;
    if (sc === null) return Infinity;
    const r = sc.route;
    let vmin = Infinity;
    const d0 = r.cum[this.scIdx];
    const horizon = 8 + 1.2 * v;
    for (let i = this.scIdx; i < r.n; i++) {
      const d = r.cum[i] - d0;
      if (d > horizon) break;
      const c = r.curv[i];
      if (c < 1e-4) continue;
      const vk = yaw / c;
      const vv = Math.sqrt(vk * vk + 2 * A.AI_BRAKE_DECEL * d);
      if (vv < vmin) vmin = vv;
    }
    return vmin;
  }

  private trackRef!: RaceContext['track'];
  /** Estimations (stats publiques du perso + difficulté) pour juger un raccourci. */
  private vmaxEst = P.MAX_SPEED;
  private accelEst = P.ENGINE_ACCEL;
  private yawEst = P.TURN_RATE_HIGH;

  private endDrift(): void {
    if (this.driftOn) this.driftCooldown = this.level.tactical ? 0.05 : A.AI_DRIFT_COOLDOWN;
    this.driftOn = false;
    this.driftStarted = false;
    this.estCharge = 0;
  }

  /**
   * Décalage d'évitement visé (m) : on s'écarte du kart lent / piège / obstacle mobile le plus proche du couloir.
   * Barrière (Douane !) : on vise le centre du passage libre (`freeLat`), quelle que soit la ligne courante `line`.
   */
  private computeAvoid(racer: RacerState, ctx: RaceContext, fx: number, fz: number, rx: number, rz: number, v: number, line: number): number {
    const pos = racer.kart.position;
    const persona = this.persona;
    const aggr = persona ? persona.aggression : 0.5;
    const caution = persona ? persona.caution : 0.5;
    const avoidOff = A.AI_AVOID_OFFSET * (1.15 - 0.3 * aggr);
    let best = Infinity;
    let result = 0;
    const toll = ctx.track.toll;
    if (toll?.enabled) {
      // Avec une pièce, la voie payante ; sans, le passage libre. Passe avant le fût qui les sépare, pas avant un kart plus proche.
      const d = toll.t - (racer.kart.trackT ?? 0);
      const along = (d - Math.round(d)) * ctx.track.length;
      if (along > 0 && along < A.AI_TOLL_AHEAD) {
        best = along - A.AI_TOLL_FIRST;
        result = ((racer.coins ?? 0) < P.TOLL_PRICE ? toll.free : toll.pay) - line;
      }
    }
    const racers = ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const o = racers[i];
      if (o === racer || (o.kart.cageTime ?? 0) > 0) continue; // on passe sous une cage
      const dx = o.kart.position.x - pos.x;
      const dz = o.kart.position.z - pos.z;
      const along = dx * fx + dz * fz;
      if (along <= 0 || along > A.AI_AVOID_AHEAD_KART || along >= best) continue;
      const side = dx * rx + dz * rz;
      if (Math.abs(side) > A.AI_AVOID_HALF_WIDTH) continue;
      if (o.kart.speed > v - 0.5) continue;
      best = along;
      result = side > 0 ? -avoidOff : avoidOff;
    }
    const obs = ctx.track.movingObstacles;
    this.siteLat = NaN;
    let site = Infinity;
    if (obs) {
      // Obstacles mobiles : position prédite à l'instant où on les atteint (vitesse estimée pas à pas).
      if (this.obsPrev === null || this.obsPrev.length !== obs.length * 2) {
        this.obsPrev = new Float64Array(obs.length * 2);
        for (let i = 0; i < obs.length; i++) {
          this.obsPrev[i * 2] = obs[i].position.x;
          this.obsPrev[i * 2 + 1] = obs[i].position.z;
        }
      }
      const prev = this.obsPrev;
      if (this.obsStale) {
        for (let i = 0; i < obs.length; i++) {
          prev[i * 2] = obs[i].position.x;
          prev[i * 2 + 1] = obs[i].position.z;
        }
      }
      this.obsStale = false;
      const ahead = (A.AI_AVOID_AHEAD_OBSTACLE + A.AI_AVOID_OBSTACLE_TIME * v) * (0.8 + 0.4 * caution);
      for (let i = 0; i < obs.length; i++) {
        const o = obs[i];
        if (o.freeLat !== undefined) {
          // Chantier : passage connu d'avance, visé tel quel jusqu'à ce que l'obstacle soit derrière.
          const d = (o.position.x - pos.x) * fx + (o.position.z - pos.z) * fz;
          if (d > 0 && d < ahead && d < site) {
            site = d;
            this.siteLat = o.freeLat;
          }
          continue;
        }
        const ovx = (o.position.x - prev[i * 2]) / this.lastDt;
        const ovz = (o.position.z - prev[i * 2 + 1]) / this.lastDt;
        prev[i * 2] = o.position.x;
        prev[i * 2 + 1] = o.position.z;
        let dx = o.position.x - pos.x;
        let dz = o.position.z - pos.z;
        const along0 = dx * fx + dz * fz;
        if (along0 <= -o.radius || along0 > ahead) continue;
        const closing = v - (ovx * fx + ovz * fz);
        const tReach = Math.min(A.AI_AVOID_OBSTACLE_MAX_PREDICT, Math.max(0, along0) / Math.max(3, closing));
        dx += ovx * tReach;
        dz += ovz * tReach;
        const along = dx * fx + dz * fz;
        if (along <= 0 || along > ahead || along >= best) continue;
        const side = dx * rx + dz * rz;
        const need = o.radius + P.KART_RADIUS + A.AI_AVOID_OBSTACLE_MARGIN;
        if (Math.abs(side) > need) continue;
        best = along;
        // On passe du côté qui demande le moins d'écart, s'il reste sur la route ; sinon de l'autre côté.
        const lim = ctx.track.roadHalfWidth - 0.6;
        const left = side - need;
        const right = side + need;
        const leftOk = line + left >= -lim;
        const rightOk = line + right <= lim;
        result = leftOk && (!rightOk || -left < right) ? left : right;
      }
    }
    const hz = getHazards(ctx.track);
    if (hz) {
      const traps = hz.traps;
      const ahead = A.AI_AVOID_AHEAD_TRAP * (0.8 + 0.4 * caution) * Math.max(1, v / 25);
      for (let i = 0; i < traps.length; i++) {
        const t = traps[i];
        if (!t.active || (t.barrier && t.ownerId === racer.id) || alliedIds(racers, t.ownerId, racer.id)) continue;
        const dx = t.x - pos.x;
        const dz = t.z - pos.z;
        const along = dx * fx + dz * fz;
        if (along <= 0 || along > ahead || along >= best) continue;
        if (t.barrier) {
          best = along;
          result = t.freeLat - line;
          continue;
        }
        const side = dx * rx + dz * rz;
        if (Math.abs(side) > A.AI_AVOID_HALF_WIDTH + t.radius) continue;
        best = along;
        result = side > 0 ? -A.AI_AVOID_OFFSET : A.AI_AVOID_OFFSET;
      }
      const powers = hz.powers;
      if (powers) {
        for (let i = 0; i < powers.length; i++) {
          const t = powers[i];
          if (!t.active || !t.avoid || alliedIds(racers, t.ownerId, racer.id)) continue;
          const dx = t.x - pos.x;
          const dz = t.z - pos.z;
          const along = dx * fx + dz * fz;
          if (along <= 0 || along > ahead || along >= best) continue;
          if (t.barrier) {
            // Troupeau (Transhumance) : il bouge, on vise le passage qu'il laisse.
            best = along;
            result = t.freeLat - line;
            continue;
          }
          const side = dx * rx + dz * rz;
          const need = t.radius + P.KART_RADIUS + 0.5;
          if (Math.abs(side) > need) continue;
          best = along;
          // Du côté le plus court, sauf s'il sort de la route.
          const lim = ctx.track.roadHalfWidth - 0.6;
          const left = side - need;
          const right = side + need;
          const leftOk = line + left >= -lim;
          result = leftOk && (line + right > lim || -left < right) ? left : right;
        }
      }
    }
    return result;
  }

  /** Figures : sur tout saut de tremplin, tant que le temps de vol restant le permet (borné par niveau). */
  private updateTricks(dt: number, racer: RacerState, ctx: RaceContext): void {
    const kart = racer.kart;
    const pos = kart.position;
    if (!kart.airborne) {
      this.wasAir = false;
      this.prevY = pos.y;
      return;
    }
    const vy = (pos.y - this.prevY) / dt;
    this.prevY = pos.y;
    if (!this.wasAir) {
      this.wasAir = true;
      this.airTime = 0;
      this.tricksDone = 0;
      this.trickActiveT = -1;
      this.tricksWanted = this.nearRamp(racer, ctx) ? A.AI_TRICKS_BY_DIFFICULTY[this.profile] ?? 1 : 0;
      if (this.profile === '50cc' && this.rng() > A.AI_TRICK_CHANCE_50CC) this.tricksWanted = 0;
      return;
    }
    this.airTime += dt;
    if (this.tricksDone >= this.tricksWanted) return;
    const g = ctx.track.sampleGround(pos.x, pos.z);
    const h = Math.max(0, pos.y - (g ? g.height : pos.y));
    const remaining = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * P.GRAVITY * h))) / P.GRAVITY;
    // Figure en cours (estimée) : on peut enchaîner une fois 80 % effectués.
    const sinceStart = this.trickActiveT < 0 ? Infinity : this.airTime - this.trickActiveT;
    const busy = sinceStart < P.TRICK_DURATION ? P.TRICK_DURATION - sinceStart : 0;
    const canQueue = sinceStart >= P.TRICK_DURATION * P.TRICK_CHAIN_WINDOW + 0.01;
    if (canQueue && remaining - busy >= P.TRICK_DURATION + A.AI_TRICK_AIR_MARGIN && this.airTime >= A.AI_TRICK_DELAY) {
      racer.input.trick = true;
      this.tricksDone++;
      this.trickActiveT = this.airTime + busy;
    }
  }

  /** Le saut vient-il d'un tremplin (≤ AI_RAMP_RADIUS) ? */
  private nearRamp(racer: RacerState, ctx: RaceContext): boolean {
    const pos = racer.kart.position;
    const ramps = ctx.track.ramps;
    const r2 = A.AI_RAMP_RADIUS * A.AI_RAMP_RADIUS;
    for (let i = 0; i < ramps.length; i++) {
      const dx = ramps[i].position.x - pos.x;
      const dz = ramps[i].position.z - pos.z;
      if (dx * dx + dz * dz < r2 && ramps[i].launchUp > 0) return true;
    }
    return false;
  }

  private updateItem(dt: number, racer: RacerState, ctx: RaceContext, s: number, fx: number, fz: number, rx: number, rz: number): void {
    const item = racer.item;
    if (item === null) {
      this.itemArmed = false;
      return;
    }
    if (!this.itemArmed) {
      this.itemArmed = true;
      this.itemHeld = 0;
      const aggr = this.persona ? this.persona.aggression : 0.5;
      this.itemDelay =
        (A.AI_ITEM_DELAY_MIN + (A.AI_ITEM_DELAY_MAX - A.AI_ITEM_DELAY_MIN) * this.rng()) * (1.4 - 0.6 * this.skill) * (1.3 - 0.6 * aggr);
      return;
    }
    this.itemHeld += dt;
    if (this.itemHeld < this.itemDelay || truced(ctx.track, ctx.racers.indexOf(racer))) return;
    let decision = this.wantsToUse(item, racer, ctx, s, fx, fz, rx, rz);
    // En vol, une protection attend un tir : elle garde le parachute ouvert.
    if (racer.kart.glideFlight && (item === 'bouclier' || item === 'langueDeBois') && !this.projectileThreat(racer, ctx)) decision = 0;
    if (decision === 0) return;
    racer.input.useItem = true;
    // Tract lancé devant : bouton saut/drift tenu hors drift au moment de l'appui (règle ItemSystem).
    if (decision === 2 && !this.driftOn && !racer.kart.drifting) racer.input.drift = true;
    if (decision === 1 && item === 'tract') racer.input.drift = racer.input.drift && racer.kart.drifting;
    this.itemArmed = false;
  }

  /** Le joueur humain mène-t-il la course ? Coalitions : un adversaire, humain ou non. */
  private humanLeads(racer: RacerState, ctx: RaceContext): boolean {
    for (const o of ctx.racers) if (o !== racer && o.rank === 1) return racer.team ? !allied(o, racer) : o.isPlayer;
    return false;
  }

  /** Le kart juste devant est-il un humain ? Coalitions : un adversaire, humain ou non. */
  private humanJustAhead(racer: RacerState, ctx: RaceContext): boolean {
    for (const o of ctx.racers) if (o.rank === racer.rank - 1) return racer.team ? !allied(o, racer) : o.isPlayer;
    return false;
  }

  private allyWithin(racer: RacerState, ctx: RaceContext, radius: number): boolean {
    for (const o of ctx.racers) if (allied(o, racer) && !o.finished && o.kart.position.distanceToSquared(racer.kart.position) < radius * radius) return true;
    return false;
  }

  /** 0 = garder, 1 = utiliser, 2 = utiliser en lançant devant (Tract). */
  private wantsToUse(item: ItemKind, racer: RacerState, ctx: RaceContext, s: number, fx: number, fz: number, rx: number, rz: number): 0 | 1 | 2 {
    const pos = racer.kart.position;
    const held = this.itemHeld;
    const tactical = this.level.tactical;
    const style = this.persona ? this.persona.itemStyle : 'balanced';
    const aggr = this.persona ? this.persona.aggression : 0.5;
    switch (item) {
      case 'censure':
        // Tactique : seulement si l'humain mène (elle vise le 1er) ; sinon on la garde.
        if (!tactical) return 1;
        return this.humanLeads(racer, ctx) ? 1 : 0;
      case 'sondageGuide':
        if (!tactical) return opponentsAhead(ctx.racers, racer) > 0 || held > A.AI_ITEM_MAX_HOLD ? 1 : 0;
        // Personne à viser devant : gardé derrière soi (bloque un projectile). Un seul : il part dessus.
        if (opponentsAhead(ctx.racers, racer) === 0) return 0;
        if (opponentsAhead(ctx.racers, racer) === 1) return 1;
        return this.humanJustAhead(racer, ctx) || held > A.AI_GUIDE_HOLD_BACK * (style === 'defense' ? 1.5 : 1) ? 1 : 0;
      case 'coalition': {
        // Détente : pas de boost pendant qu'il attend le débutant.
        if (this.packLevel.lead !== null && this.packEffort < -this.packLevel.lead.calm && held < A.AI_ITEM_MAX_HOLD) return 0;
        // Au bord du vide, un boost empêche de freiner : gardé pour une portion sûre.
        if (this.vr !== null && !this.vr.clearAhead(s, A.AI_VOID_BOOST_CLEAR)) return 0;
        // Raccourci décidé : gardé pour la partie « tracé » de la route (rentable surtout en boost).
        if (tactical && this.scTake && held < A.AI_ITEM_MAX_HOLD * 2) {
          const sc = this.sc;
          return sc !== null && this.scIdx >= 0 && sc.route.cum[this.scIdx] >= sc.route.pathFrom && !racer.kart.boosting ? 1 : 0;
        }
        // Coalitions : le boost se partage, autant attendre un allié à portée (pas trop longtemps).
        if (racer.team && held < P.TEAM_BOT_COALITION_WAIT && !this.allyWithin(racer, ctx, COALITION_RADIUS)) return 0;
        const straight = Math.abs(getTrackSampler(ctx.track).headingChange(s, A.AI_STRAIGHT_LOOK)) < A.AI_STRAIGHT_HEADING;
        return (straight && !racer.kart.boosting && !this.driftOn) || held > A.AI_ITEM_MAX_HOLD ? 1 : 0;
      }
      case 'bouclier': {
        if (racer.shieldTime > 0) return 0;
        if (tactical && this.cageComing(racer, ctx)) return 1;
        const maxHold = A.AI_SHIELD_MAX_HOLD * (tactical && (racer.rank <= 2 || style === 'defense') ? 3 : 1);
        if (held > maxHold) return 1;
        return this.projectileThreat(racer, ctx) ? 1 : 0;
      }
      case 'sondageExpress': {
        const cone = aggr > 0.7 ? A.AI_FIRE_CONE_COS - 0.02 : A.AI_FIRE_CONE_COS;
        return this.targetInCone(racer, ctx, fx, fz, 2, A.AI_FIRE_RANGE, cone) || held > A.AI_ITEM_MAX_HOLD ? 1 : 0;
      }
      case 'tract': {
        // Quelqu'un colle derrière → posé ; cible à bonne distance devant → lancé.
        const racers = ctx.racers;
        for (let i = 0; i < racers.length; i++) {
          const o = racers[i];
          if (o === racer || allied(o, racer)) continue;
          const dx = o.kart.position.x - pos.x;
          const dz = o.kart.position.z - pos.z;
          const along = dx * fx + dz * fz;
          if (along < 0 && along > -A.AI_TRACT_FOLLOW_DIST && Math.abs(dx * rx + dz * rz) < 4) return 1;
        }
        if (this.targetInCone(racer, ctx, fx, fz, A.AI_TRACT_THROW_MIN, A.AI_TRACT_THROW_MAX, A.AI_FIRE_CONE_COS)) return 2;
        // Tactique, en tête : on le garde pour le poser au bon moment.
        if (tactical && racer.rank === 1 && held < A.AI_ITEM_MAX_HOLD * 2) return 0;
        return held > A.AI_ITEM_MAX_HOLD ? 1 : 0;
      }
      // v0.7 — nouveaux objets (DESIGN §5.3), règles simples.
      case 'langueDeBois': {
        // Comme le bouclier : dès qu'un tir arrive (il sera renvoyé), sinon au bout d'un moment.
        const maxHold = A.AI_SHIELD_MAX_HOLD * (tactical && (racer.rank <= 2 || style === 'defense') ? 3 : 1);
        return held > maxHold || this.projectileThreat(racer, ctx) || (tactical && this.cageComing(racer, ctx)) ? 1 : 0;
      }
      case 'promesse': {
        // Fausse boîte posée derrière : utile si quelqu'un suit ; en tête (tactique), on attend un poursuivant.
        if (this.rivalFollowing(racer, ctx, fx, fz)) return 1;
        if (tactical && racer.rank === 1 && held < A.AI_ITEM_MAX_HOLD * 2) return 0;
        return held > A.AI_ITEM_MAX_HOLD ? 1 : 0;
      }
      case 'tripleSondage':
        // 1er appui : orbite ; appuis suivants : un Téléguidé chacun (le délai d'objet espace les tirs).
        return 1;
      case 'referendum':
        // Vise le 1er et le 2e : inutile tant qu'on y est soi-même.
        return opponentsAhead(ctx.racers, racer) >= 2 || held > A.AI_ITEM_MAX_HOLD * 2 ? 1 : 0;
      case 'greve':
        return opponentsAhead(ctx.racers, racer) >= 1 || held > A.AI_ITEM_MAX_HOLD * 2 ? 1 : 0;
      case 'revolution': {
        // Dès que deux karts peuvent être mis en cage ; sinon, au bout d'un moment, un seul suffit.
        const n = getHazards(ctx.track)?.revolutionTargets?.(ctx.racers.indexOf(racer)) ?? 0;
        return n >= 2 || (n === 1 && held > A.AI_ITEM_MAX_HOLD) ? 1 : 0;
      }
      case 'coupEtat': {
        // Tout de suite, au sol. En 50cc et 100cc, il attend si un humain mène (`CoupSystem.targetOf`).
        const coup = getHazards(ctx.track)?.coup;
        return !racer.kart.airborne && coup?.phase === 'idle' && coup.targetOf(ctx.racers.indexOf(racer)) >= 0 ? 1 : 0;
      }
      case 'trahison':
        // Jamais tirée par un bot ; en main chez un joueur absent, le bot qui le remplace la garde.
        return 0;
      case 'fusion':
        // Dès que le kart de devant est à portée.
        return (getHazards(ctx.track)?.fusionTarget?.(ctx.racers.indexOf(racer)) ?? -1) >= 0 ? 1 : 0;
      case 'remaniement':
        // Méga-boost : tout de suite, sauf en l'air ou déjà en boost.
        return (!racer.kart.airborne && !racer.kart.boosting) || held > A.AI_ITEM_MAX_HOLD ? 1 : 0;
      case 'fusee':
        // Tout de suite, roues au sol.
        return racer.kart.airborne ? 0 : 1;
      case 'valise':
        // Même chance que tout le monde. Derrière : le pari vaut le coup ; en tête, il attend une boîte qui la remplacerait.
        if (racer.kart.airborne || racer.kart.boosting) return 0;
        return racer.rank >= A.AI_VALISE_RANK || held > A.AI_ITEM_MAX_HOLD ? 1 : 0;
      case 'etoile':
        // Dès qu'il y a des karts à bousculer devant ; sinon après un court délai.
        return !racer.kart.airborne && (held > A.AI_ETOILE_HOLD || this.rivalWithin(racer, ctx, 2, A.AI_ETOILE_RANGE)) ? 1 : 0;
    }
    return 0;
  }

  private targetInCone(racer: RacerState, ctx: RaceContext, fx: number, fz: number, minD: number, maxD: number, cone: number): boolean {
    const pos = racer.kart.position;
    const racers = ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const o = racers[i];
      if (o === racer || allied(o, racer)) continue;
      const dx = o.kart.position.x - pos.x;
      const dz = o.kart.position.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < minD || d > maxD) continue;
      if ((dx * fx + dz * fz) / d >= cone) return true;
    }
    return false;
  }

  /** Un rival derrière, à < AI_DOUANE_FOLLOW_DIST, dans le couloir arrière (Douane !). */
  private rivalFollowing(racer: RacerState, ctx: RaceContext, fx: number, fz: number): boolean {
    const pos = racer.kart.position;
    for (const o of ctx.racers) {
      if (o === racer || o.finished || allied(o, racer)) continue;
      const dx = o.kart.position.x - pos.x;
      const dz = o.kart.position.z - pos.z;
      const along = dx * fx + dz * fz;
      if (along >= 0 || along <= -A.AI_DOUANE_FOLLOW_DIST) continue;
      if (Math.abs(dx * -fz + dz * fx) < A.AI_DOUANE_FOLLOW_HALF_WIDTH) return true;
    }
    return false;
  }

  /** Révolution annoncée au-dessus de ce kart : une protection l'arrête encore. */
  private cageComing(racer: RacerState, ctx: RaceContext): boolean {
    return suitcaseCode(ctx.track, ctx.racers.indexOf(racer)) === SUITCASE_WARN;
  }

  /** Un projectile adverse vise ce kart ou fonce vers lui à < AI_SHIELD_THREAT_DIST. */
  private projectileThreat(racer: RacerState, ctx: RaceContext): boolean {
    const hz = getHazards(ctx.track);
    if (!hz) return false;
    const pos = racer.kart.position;
    const r2 = A.AI_SHIELD_THREAT_DIST * A.AI_SHIELD_THREAT_DIST;
    for (let i = 0; i < hz.projectiles.length; i++) {
      const p = hz.projectiles[i];
      if (!p.active || p.ownerId === racer.id || alliedIds(ctx.racers, p.ownerId, racer.id)) continue;
      const dx = pos.x - p.x;
      const dz = pos.z - p.z;
      if (dx * dx + dz * dz > r2) continue;
      if (p.targetId === racer.id || dx * p.vx + dz * p.vz > 0) return true;
    }
    return false;
  }

  /** Un rival à ≤ AI_IPPON_RANGE devant ou à côté (cône de l'Ippon). */
  private ipponTargetNear(racer: RacerState, ctx: RaceContext, fx: number, fz: number): boolean {
    const pos = racer.kart.position;
    const r2 = A.AI_IPPON_RANGE * A.AI_IPPON_RANGE;
    for (const o of ctx.racers) {
      if (o === racer || o.finished || allied(o, racer)) continue;
      const dx = o.kart.position.x - pos.x;
      const dz = o.kart.position.z - pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > r2) continue;
      const d = Math.sqrt(d2);
      if (d < 1e-3 || (dx * fx + dz * fz) / d >= A.AI_IPPON_CONE_COS) return true;
    }
    return false;
  }

  /** Rival (non arrivé) dont la progression est entre minAhead et maxAhead m devant (négatif = derrière). */
  private rivalWithin(racer: RacerState, ctx: RaceContext, minAhead: number, maxAhead: number): boolean {
    for (const o of ctx.racers) {
      if (o === racer || o.finished || allied(o, racer)) continue;
      const d = o.progress - racer.progress;
      if (d >= minAhead && d <= maxAhead) return true;
    }
    return false;
  }

  private updateSignature(dt: number, racer: RacerState, ctx: RaceContext, s: number, fx: number, fz: number): void {
    if (racer.signatureCharge < 1 || racer.signatureActiveTime > 0) {
      this.sigArmed = false;
      this.sigHeld = 0;
      this.sigWait = -1;
      return;
    }
    if (truced(ctx.track, ctx.racers.indexOf(racer))) return; // Vague de paix
    const sigId = racer.character.signature.id;
    const tactic = POWER_TACTICS[sigId];
    if (tactic) {
      if (this.sigWait < 0) this.sigWait = this.rng() * A.AI_SIGNATURE_DELAY_MAX * (this.level.tactical ? 0.25 : 1);
      this.sigHeld += dt;
      if (racer.kart.disabled || racer.kart.airborne || this.sigHeld < this.sigWait) return;
      const st = this.tactic;
      st.held = this.sigHeld;
      st.clear = !this.driftOn && Math.abs(getTrackSampler(ctx.track).headingChange(s, A.AI_STRAIGHT_LOOK)) < A.AI_STRAIGHT_HEADING;
      if (tactic(racer, ctx, st)) racer.input.useSignature = true;
      return;
    }
    if (sigId === 'riner') {
      // Ippon : saisie au contact ; sinon, après 4 s, boost « Hajime ! » en ligne droite.
      this.sigHeld += dt;
      if (racer.kart.disabled) return;
      let fire = this.ipponTargetNear(racer, ctx, fx, fz);
      if (!fire && this.sigHeld >= A.AI_IPPON_FALLBACK_DELAY) {
        fire = Math.abs(getTrackSampler(ctx.track).headingChange(s, A.AI_STRAIGHT_LOOK)) < A.AI_STRAIGHT_HEADING || this.sigHeld > A.AI_ITEM_MAX_HOLD;
      }
      if (fire) {
        racer.input.useSignature = true;
        this.sigHeld = 0;
      }
      return;
    }
    if (sigId === 'lepen' || sigId === 'macron') {
      this.sigHeld += dt;
      if (racer.kart.disabled) return;
      let fire = this.sigHeld > A.AI_SIG_TACTICAL_MAX_HOLD;
      if (sigId === 'lepen') fire = fire || this.rivalFollowing(racer, ctx, fx, fz);
      else {
        const straight = Math.abs(getTrackSampler(ctx.track).headingChange(s, A.AI_STRAIGHT_LOOK)) < A.AI_STRAIGHT_HEADING;
        fire = fire || (straight && !racer.kart.boosting) || this.projectileThreat(racer, ctx);
      }
      if (fire) {
        racer.input.useSignature = true;
        this.sigHeld = 0;
      }
      return;
    }
    if (this.level.tactical) {
      // « Au meilleur moment » selon la nature de la signature.
      this.sigHeld += dt;
      if (racer.kart.disabled) return;
      let fire = this.sigHeld > A.AI_SIG_TACTICAL_MAX_HOLD;
      if (sigId === 'retailleau') fire = fire || this.rivalWithin(racer, ctx, A.AI_SIFFLET_MIN, A.AI_SIFFLET_MAX);
      else if (sigId === 'melenchon' || sigId === 'glucksmann') {
        fire = fire || this.projectileThreat(racer, ctx) || this.rivalWithin(racer, ctx, -A.AI_SIG_DEFENSE_DIST, -2);
      } else if (sigId === 'philippe' && this.sc !== null) fire = true; // 49.3 : ignore le hors-piste, idéal en raccourci
      else {
        // Signatures de boost : en ligne droite, hors boost et hors drift.
        const straight = Math.abs(getTrackSampler(ctx.track).headingChange(s, A.AI_STRAIGHT_LOOK)) < A.AI_STRAIGHT_HEADING;
        fire = fire || (straight && !racer.kart.boosting && !this.driftOn);
      }
      if (fire) {
        racer.input.useSignature = true;
        this.sigHeld = 0;
      }
      return;
    }
    if (!this.sigArmed) {
      this.sigArmed = true;
      this.sigTimer = this.rng() * A.AI_SIGNATURE_DELAY_MAX;
      return;
    }
    this.sigTimer -= dt;
    if (this.sigTimer <= 0) {
      racer.input.useSignature = true;
      this.sigArmed = false;
    }
  }
}

/** Compteurs de décisions de raccourci d'un cerveau créé par `createBotBrain` (null : autre implémentation). */
export function getBotShortcutStats(brain: BotBrain): Readonly<BotShortcutStats> | null {
  return brain instanceof BotDriver ? brain.shortcutStats : null;
}

/** Compteurs de vol d'un cerveau créé par `createBotBrain` (null : autre implémentation). */
export function getBotGlideStats(brain: BotBrain): Readonly<BotGlideStats> | null {
  return brain instanceof BotDriver ? brain.glideStats : null;
}

/** Crée le cerveau d'un bot. `lineOffset` est borné à roadHalfWidth − 2 à l'usage. */
export function createBotBrain(opts: BotOptions): BotBrain {
  return new BotDriver(opts);
}
