/**
 * Gestion d'une course (M2.1, M2.2) : 8 concurrents (joueur id 0 + 7 bots), 12 au plus au-delà de 8 humains, grille, compte à rebours
 * 3-2-1-vert + départ turbo, checkpoints ordonnés (anti-raccourci), 3 tours, progression/classement
 * en temps réel, arrivée et classement final, rubber-banding borné des bots, jauge de signature.
 *
 * Ordre d'un pas fixe : bots (BotBrain.update) → physique des karts → collisions → itemSystem.update
 * → checkpoints / classement → portiques (mode Conjugaison).
 * Indépendant du rendu : testable en Node (Vitest) avec une piste factice.
 */
import { judgeStart, type StartOutcome } from './startBoost';
import * as THREE from 'three';
import type {
  BotBrain,
  CharacterDef,
  ConjugaisonOptions,
  Difficulty,
  FallMode,
  GameEvent,
  ItemSystemApi,
  KartInput,
  RaceContext,
  RacerState,
  RelaisStep,
  TeamChoice,
  TeamId,
  TrackData,
} from './types';
import { deriveKartParams, Kart, type KartParams } from '../physics/Kart';
import { resolveKartCollisions, resolveObstacleCollisions } from '../physics/collisions';
import { resolveStorm } from '../physics/storm';
import { updateSlipstream } from '../physics/slipstream';
import * as T from '../physics/tuning';
import { CHARACTERS, findCharacter, getCharacter, pickOpponents } from '../data/characters';
import { mulberry32 } from './rng';
import { composeTeams, teamGrid } from './teams';
import { composeRelais, relaisDraw, RelaisHandoff, relaisLaps, relaisPartner } from './relais';
import { createStubBotBrain, createStubItemSystem, type BotBrainFactory, type ItemSystemFactory } from './fallbacks';
import { cachedLayout, CoinSystem } from '../coins/CoinSystem';
import { TollSystem } from '../coins/Toll';
import { withoutCoins } from '../coins/placement';
import { ConjugaisonMode } from '../conjugaison/ConjugaisonMode';
import { coinFreeRanges } from '../conjugaison/gates';
import { humanColor } from './humans';
import { createWrongWayState, resetWrongWay, updateWrongWay, type WrongWayState } from './wrongWay';
import { PackController } from '../ai/packControl';
import { defaultFallMode } from './fallMode';
import { FallDirector } from './falls';
import { HardShortcutDirector } from './hardShortcuts';
import { FusionHitch } from './fusion';
import { BOT_PACK_GAP_SPEED_FRAC } from '../ai/aiTuning';
import { playerTag } from '../i18n/names';

export interface RaceOptions {
  playerCharacterId: string;
  difficulty: Difficulty;
  /** Nombre de bots. Défaut : ce qui manque pour atteindre RACE_RACERS (0 au-delà). Explicite : jusqu'à RACE_MAX_RACERS karts (tests). */
  bots?: number;
  /** Saute le compte à rebours (tests, `__game.start()`). */
  skipCountdown?: boolean;
  laps?: number;
  /** Mode démo (derrière les menus) : le joueur est piloté par un bot. */
  demo?: boolean;
  /**
   * Écran partagé / en ligne — pilotes des humains supplémentaires (ids 1..n, dans l'ordre). Le joueur
   * `playerCharacterId` est toujours l'humain 0. Les bots complètent à `RACE_RACERS` (sauf `bots` explicite).
   */
  coPlayerCharacterIds?: string[];
  /**
   * Étiquettes des humains (ids 0..n-1) : pseudo + couleur joueur (`RacerState.displayName/displayColor`).
   * Absent avec plusieurs humains = « J1 », « J2 »… aux couleurs de `HUMAN_COLORS`.
   */
  humanLabels?: { name: string; color: string }[];
  /**
   * Grand Prix — adversaires imposés (ids de pilotes, dans l'ordre de la grille, pole en tête), identiques
   * d'une course à l'autre. Les humains sont ignorés ; complété par `pickOpponents` s'il en manque.
   */
  opponentIds?: string[];
  /** Graine de la course (bots, objets, tirage des adversaires). Absente = roster par défaut, dans l'ordre (tests). */
  seed?: number;
  /**
   * Mode Bataille (src/battle) — règles remplaçant tours / checkpoints / classement / arrivée et le rubber-banding.
   * Absent = course normale.
   */
  rules?: RaceRules;
  /**
   * Multiplicateur de vmax de tous les bots, appliqué par-dessus le rubber-banding (défaut 1). Tutoriel : bots
   * lents de la mini-course (`TUTORIAL_BOT_SPEED_MULT`).
   */
  botSpeedMult?: number;
  /**
   * v0.8 — Bots au contact des humains (`src/ai/packControl.ts`, docs/BOTS-PACK.md). Défaut : actif, sauf si
   * `botSpeedMult` est fourni (tutoriel : rubber-banding historique inchangé). `false` : rubber-banding historique.
   */
  packControl?: boolean;
  /**
   * Mode Coalitions (DESIGN §17, src/core/teams.ts) — choix de camp de chaque humain, par id. Présent = 4 contre 4 :
   * camps, bots et grille viennent de `composeTeams` (`bots` et `opponentIds` ignorés). Absent = aucun camp.
   */
  teams?: readonly TeamChoice[];
  /**
   * Coalitions en ligne, chez un invité : camps déjà composés par l'hôte, un par kart (ids locaux) ; les bots sont
   * alors `opponentIds`, dans l'ordre. Prioritaire sur `teams`.
   */
  fixedTeams?: readonly TeamId[];
  /**
   * Mode Relais (docs/mode-relais.md, src/core/relais.ts) — second pilote du joueur. Présent = 8 équipes de deux pilotes,
   * un seul humain, 2 ou 4 tours (`bots`, `coPlayerCharacterIds` et `opponentIds` ignorés). Absent = course normale.
   */
  relais?: { partnerId: string; /** Deux joueurs sur le kart (src/core/relais.ts, `RelaisCrew`). */ crew?: boolean };
  /**
   * Mode Conjugaison (docs/mode-conjugaison.md, src/conjugaison) — portiques à question pour l'humain 0. Présent = ni objets,
   * ni boîtes, ni pouvoirs, ni jauge, et pas de pièces avant un portique. Absent = course normale.
   */
  conjugaison?: ConjugaisonOptions;
  /** Tutoriel : pas de Grosse Valise dans les boîtes. */
  noGamble?: boolean;
  /** Circuit à règle de chute (src/core/falls.ts) : retour au départ ou au drapeau. Absent = défaut de la cylindrée. Sans effet ailleurs. */
  fallMode?: FallMode;
  /** Objet Fusion permis (course hors ligne) ; sans effet en Bataille, Relais, Conjugaison, Coalitions, tutoriel et contre-la-montre. */
  fusion?: boolean;
  /** Raccourcis fous ouverts (défaut : oui, sauf Bataille, Conjugaison et tutoriel). Le jeu les ferme en ligne et avec une aide à la conduite. */
  hardShortcuts?: boolean;
  /** Contre-la-montre : chutes toujours strictes, sans limite. */
  timeTrial?: boolean;
}

/**
 * Règles alternatives d'une manche (mode Bataille). Appelées par le RaceManager :
 * `attach` en fin de constructeur, `onEvent` pour chaque GameEvent émis, `beforePhysics` après les cerveaux
 * (peut neutraliser des inputs), `step` à la place de checkpoints → progression → classement → arrivée.
 */
export interface RaceRules {
  readonly id: string;
  attach(race: RaceManager): void;
  onEvent(e: GameEvent): void;
  beforePhysics(dt: number): void;
  step(dt: number): void;
  /** Concurrent éliminé (cibles des pouvoirs). */
  isOut?(id: number): boolean;
}

export interface RaceDeps {
  createBotBrain?: BotBrainFactory;
  createItemSystem?: ItemSystemFactory;
}

interface RacerInternal {
  kart: Kart;
  brain: BotBrain | null;
  prevT: number;
  crossedStart: boolean;
  lapStart: number;
  lastLap: number;
  bestLap: number;
  /** Coup d'État pendant ce tour : il ne compte pas comme meilleur tour. */
  lapVoid: boolean;
  /** Instant (raceTime) du dernier appui sur l'accélérateur pendant le compte à rebours. */
  pressT: number;
  prevThrottle: boolean;
  lastMini: number;
  lastLanding: number;
  estimated: boolean;
  /** Sens inverse (src/core/wrongWay.ts). */
  wrongWay: WrongWayState;
  /** Relais : témoin, paramètres et cerveaux des deux pilotes, prêts d'avance ; null dans les autres modes. */
  relais: { handoff: RelaisHandoff; params: [KartParams, KartParams]; brains: [BotBrain | null, BotBrain | null]; respawns: number } | null;
}

const NEUTRAL: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };

function wrapT(d: number): number {
  if (d > 0.5) return d - 1;
  if (d < -0.5) return d + 1;
  return d;
}

const _pos = new THREE.Vector3();
const _fwd = new THREE.Vector3();

/** Grille de repli (DESIGN §6) si la piste ne fournit pas `gridSlots` : 2 colonnes, 4 m / 6 m, 2e colonne reculée de 3 m. */
export function computeFallbackGrid(track: TrackData, count: number): { position: THREE.Vector3; forward: THREE.Vector3 }[] {
  const t0 = track.project(track.spawn.position).t;
  const out: { position: THREE.Vector3; forward: THREE.Vector3 }[] = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const back = row * T.GRID_ROW_SPACING + col * T.GRID_COLUMN_STAGGER;
    const t = (((t0 - back / track.length) % 1) + 1) % 1;
    const p = track.centerline.getPointAt(t, new THREE.Vector3());
    const pr = track.project(p);
    const fwd = pr.tangent.clone();
    const side = (col === 0 ? -0.5 : 0.5) * T.GRID_COLUMN_SPACING;
    const pos = pr.point.clone();
    pos.x += -fwd.z * side;
    pos.z += fwd.x * side;
    const g = track.sampleGround(pos.x, pos.z);
    if (g) pos.y = g.height;
    out.push({ position: pos, forward: fwd });
  }
  return out;
}

export class RaceManager {
  readonly ctx: RaceContext;
  readonly racers: RacerState[] = [];
  readonly karts: Kart[] = [];
  readonly track: TrackData;
  readonly difficulty: Difficulty;
  readonly laps: number;
  /** Paramètres t des portes, porte 0 = ligne d'arrivée (t = 0). */
  readonly gates: number[];
  readonly demo: boolean;
  items: ItemSystemApi;
  /** Pièces « 1 € RF » (src/coins) : ramassage, pertes, réapparition. */
  readonly coins: CoinSystem;
  /** Péage du circuit (Paris), s'il en a un. */
  private readonly toll: TollSystem | null;
  /** Classement courant : indices de racers, du 1er au dernier. */
  readonly order: number[] = [];
  /** Accessibilité : concurrents humains pilotant avec une aide à la conduite (icône à côté du nom ; posé par le Game / src/net). */
  readonly assisted: boolean[] = [];
  /**
   * raceTime à l'arrivée du joueur (−1 sinon). Avec plusieurs humains : instant où le DERNIER humain
   * est arrivé (le tableau final attend tout le monde).
   */
  playerFinishTime = -1;
  /** En ligne, hôte : les joueurs de ce poste sont arrivés, d'autres roulent encore → classement provisoire affiché. */
  provisional = false;
  /** Humains qui ne comptent plus pour la fin de course (déconnectés, inactifs) : un bot finit à leur place. */
  private readonly withdrawn = new Set<number>();
  /** Ids des concurrents humains (0..n-1, toujours `[0]` en solo). Base commune écran partagé / en ligne. */
  readonly humanIds: number[] = [];
  /** Course lancée sans compte à rebours (tests / `__game.start()`). */
  readonly skippedCountdown: boolean;

  private readonly internals: RacerInternal[] = [];
  /** Un autopilote par humain (démo / après l'arrivée). */
  private readonly autopilots: BotBrain[] = [];
  private readonly rng: () => number;
  private readonly pendingEvents: GameEvent[] = [];
  private lastCountdownShown = 99;
  /** v0.2.3 (tests) — pas restants pendant lesquels l'usage d'objet / de signature d'un racer est forcé. */
  private readonly forcedItem: number[] = [];
  private readonly forcedSig: number[] = [];
  /** Mode Bataille : règles de manche (null = course). */
  readonly rules: RaceRules | null;
  /** Multiplicateur de vmax des bots (RaceOptions.botSpeedMult). */
  readonly botSpeedMult: number;
  /** Bots au contact des humains (null : rubber-banding historique — tutoriel, `packControl: false`). */
  readonly pack: PackController | null;
  /** Mode Coalitions : chaque concurrent a un `team`. */
  readonly teams: boolean;
  /** Coalitions : camps au départ, par id (« Nouveau scrutin » repart d'eux) ; vide sinon. */
  readonly startTeams: readonly TeamId[];
  /** Mode Relais : chaque concurrent a un `relais`. */
  readonly relais: boolean;
  /** Mode Conjugaison : questions, passages, résultats (null = course normale). */
  readonly conjugaison: ConjugaisonMode | null;
  /** Circuit à règle de chute : retours, drapeaux, voile, fermeture (null ailleurs). */
  readonly falls: FallDirector | null;
  /** Raccourcis fous : ratés, retours, réussites (null : circuit sans, ou fermés). */
  readonly hard: HardShortcutDirector | null;
  /** Fusion : attelage de deux karts (null si l'objet n'existe pas dans cette course). */
  readonly fusion: FusionHitch | null;
  private readonly drawPass: () => boolean;

  constructor(scene: THREE.Scene, track: TrackData, opts: RaceOptions, deps: RaceDeps = {}) {
    this.track = track;
    this.difficulty = opts.difficulty;
    this.relais = opts.relais !== undefined;
    this.laps = this.relais ? relaisLaps(opts.laps) : (opts.laps ?? T.RACE_LAPS);
    this.demo = opts.demo ?? false;
    this.rules = opts.rules ?? null;
    this.botSpeedMult = opts.botSpeedMult ?? 1;
    const seed = opts.seed ?? 1234;
    this.rng = mulberry32(seed);
    this.drawPass = relaisDraw(seed, opts.difficulty);
    const makeBrain = deps.createBotBrain ?? createStubBotBrain;
    const makeItems = opts.conjugaison ? createStubItemSystem : (deps.createItemSystem ?? createStubItemSystem);

    // Portes
    const cps = track.checkpoints;
    if (cps && cps.length >= 2) this.gates = cps.slice();
    else {
      this.gates = [];
      for (let i = 0; i < T.DEFAULT_CHECKPOINT_COUNT; i++) this.gates.push(i / T.DEFAULT_CHECKPOINT_COUNT);
    }
    this.gates[0] = 0;

    const skip = opts.skipCountdown ?? false;
    this.skippedCountdown = skip;
    this.ctx = {
      scene,
      track,
      racers: this.racers,
      difficulty: opts.difficulty,
      raceTime: skip ? 0 : -T.COUNTDOWN_LIGHTS * T.COUNTDOWN_STEP,
      phase: skip ? 'racing' : 'countdown',
      ...(this.rules ? { arena: true, isOut: (id: number) => this.rules?.isOut?.(id) ?? false } : {}),
      seed,
      noGamble: opts.noGamble,
      laps: this.laps,
      emit: (e) => this.onEvent(e),
      payCoins: (from, to, n, silent) => this.coins.transfer(from, to, n, this.karts, silent ? undefined : this.ctx),
      ...(this.rules || opts.relais || opts.conjugaison ? {} : { swapPlaces: (a: number, b: number, margin: number, guard: number) => this.swapPlaces(a, b, margin, guard) }),
      absent: (id) => this.withdrawn.has(id),
      ...(opts.teams || opts.fixedTeams ? { switchTeams: (a: number, b: number) => this.switchTeams(a, b) } : {}),
    };

    // Concurrents : humains = ids 0..h-1, bots = ids h..n-1. Bots sur les slots 0..b-1, humains derrière.
    const player = getCharacter(opts.playerCharacterId);
    const humanChars: CharacterDef[] = [player];
    const crews = opts.relais ? composeRelais(player, relaisPartner(player, opts.relais.partnerId, CHARACTERS, findCharacter), seed) : null;
    // Coalitions, Relais, Bataille : toujours RACE_RACERS karts. Sinon plus de 8 humains agrandissent la course, jamais les bots par défaut.
    const maxRacers = crews || opts.teams || opts.fixedTeams || opts.rules ? T.RACE_RACERS : T.RACE_MAX_RACERS;
    for (const cid of crews ? [] : (opts.coPlayerCharacterIds ?? [])) {
      if (humanChars.length >= maxRacers) break;
      humanChars.push(getCharacter(cid));
    }
    const humans = humanChars.length;
    for (let h = 0; h < humans; h++) this.humanIds.push(h);
    const botCount = Math.max(0, Math.min(maxRacers - humans, crews || opts.teams || opts.fixedTeams ? T.RACE_RACERS : (opts.bots ?? T.RACE_RACERS - humans)));
    const lineup = opts.fixedTeams
      ? { teams: opts.fixedTeams, bots: (opts.opponentIds ?? []).map(getCharacter) }
      : opts.teams
        ? composeTeams(humanChars, opts.teams, seed)
        : null;
    this.teams = lineup !== null;
    this.startTeams = lineup ? [...lineup.teams] : [];
    const humanSet = new Set(humanChars.map((c) => c.id));
    const forced = (opts.opponentIds ?? []).filter((id, i, a) => !humanSet.has(id) && a.indexOf(id) === i && CHARACTERS.some((c) => c.id === id)).map(getCharacter);
    // Tirage : graine de la course + ensemble des humains (jamais leur ordre), donc la même liste sur tous les postes en ligne.
    const opponents = crews ? crews.slice(1).map((c) => c.drivers[0]) : lineup ? lineup.bots : [...forced, ...pickOpponents([...humanSet, ...forced.map((c) => c.id)], botCount, opts.seed)].slice(0, botCount);
    const total = botCount + humans;
    const grid = track.gridSlots && track.gridSlots.length >= total ? track.gridSlots : computeFallbackGrid(track, total);
    // Plusieurs humains : ils partent en dernier, dans un ordre tiré au sort (DESIGN §12.1). Solo : aucun tirage.
    const humanSlot: number[] = [];
    for (let h = 0; h < humans; h++) humanSlot.push(botCount + h);
    if (humans > 1) {
      for (let h = humans - 1; h > 0; h--) {
        const j = Math.floor(this.rng() * (h + 1));
        const t = humanSlot[h];
        humanSlot[h] = humanSlot[j];
        humanSlot[j] = t;
      }
    }
    // Coalitions : même tirage des humains (le dernier de la grille d'abord), places alternées entre les camps.
    const slots = lineup ? teamGrid(lineup.teams, [...this.humanIds].sort((a, b) => humanSlot[b] - humanSlot[a])) : null;
    const slotOf = (id: number): number => slots?.[id] ?? (id < humans ? humanSlot[id] : id - humans);
    const baseSkill = opts.difficulty === '50cc' ? 0.35 : opts.difficulty === '100cc' ? 0.6 : (opts.difficulty as string) === 'elysee' ? 1 : 0.85;

    const chars: CharacterDef[] = [...humanChars, ...opponents];
    for (let id = 0; id < total; id++) {
      const ch = chars[id];
      const human = id < humans;
      const slot = grid[slotOf(id)];
      const kart = new Kart(track, { stats: ch.stats, difficulty: opts.difficulty });
      _pos.copy(slot.position);
      _fwd.copy(slot.forward);
      kart.reset(_pos, Math.atan2(_fwd.x, _fwd.z));
      if (lineup) kart.team = lineup.teams[id];
      const label = human ? (opts.humanLabels?.[id] ?? (humans > 1 ? { name: playerTag(id), color: humanColor(id) } : undefined)) : undefined;
      const racer: RacerState = {
        id,
        isPlayer: human,
        ...(label ? { displayName: label.name, displayColor: label.color } : {}),
        character: ch,
        ...(lineup ? { team: lineup.teams[id] } : {}),
        ...(crews ? { relais: crews[id] } : {}),
        kart,
        input: { ...NEUTRAL },
        lap: 1,
        nextCheckpoint: 0,
        progress: 0,
        rank: slotOf(id) + 1,
        finished: false,
        finishTime: 0,
        item: null,
        rouletteTime: 0,
        signatureCharge: 0,
        signatureActiveTime: 0,
        shieldTime: 0,
        coins: 0,
      };
      const lineOffset = ((id % 4) - 1.5) * 1.6;
      const brain =
        human
          ? null
          : makeBrain({
              difficulty: opts.difficulty,
              lineOffset,
              seed: seed + id * 7919,
              skill: Math.min(1, Math.max(0, baseSkill + (this.rng() - 0.5) * 0.2)),
            });
      const t = track.project(kart.position).t;
      kart.trackT = t;
      const crossed = t < 0.5;
      this.racers.push(racer);
      this.karts.push(kart);
      this.internals.push({
        kart,
        brain,
        prevT: t,
        crossedStart: crossed,
        lapStart: 0,
        lastLap: 0,
        bestLap: Infinity,
        lapVoid: false,
        pressT: NaN,
        prevThrottle: false,
        lastMini: 0,
        lastLanding: 0,
        estimated: false,
        wrongWay: createWrongWayState(),
        relais: null,
      });
      if (crews) {
        const [a, b] = crews[id].drivers;
        const second = brain ? makeBrain({ difficulty: opts.difficulty, lineOffset, seed: seed + id * 7919 + RELAIS_BRAIN_SALT, skill: baseSkill }) : null;
        this.internals[id].relais = {
          handoff: new RelaisHandoff(),
          params: [deriveKartParams(a.stats, opts.difficulty), deriveKartParams(b.stats, opts.difficulty)],
          brains: [brain, second],
          respawns: kart.respawnCount,
        };
      }
      if (crossed) racer.nextCheckpoint = this.firstGateAfter(t);
      this.order.push(id);
      this.forcedItem.push(0);
      this.forcedSig.push(0);
    }
    for (let h = 0; h < humans; h++) this.autopilots.push(makeBrain({ difficulty: opts.difficulty, lineOffset: 0, seed: seed + 1 + h * 104729, skill: 0.8 }));
    this.pack = (opts.packControl ?? opts.botSpeedMult === undefined) ? new PackController(total, humans, opts.difficulty) : null;
    this.updateProgress();
    this.updateRanks();
    const hardOpen = opts.hardShortcuts ?? !(opts.rules || opts.conjugaison || opts.noGamble);
    for (const h of track.hardShortcuts ?? []) h.setOpen(hardOpen);
    this.hard = hardOpen && track.hardShortcuts?.length ? new HardShortcutDirector({ track, racers: this.racers, karts: this.karts, emit: (e) => this.onEvent(e) }) : null;
    const noFusion = opts.rules || opts.relais || opts.conjugaison || lineup || opts.noGamble || opts.timeTrial;
    this.fusion =
      opts.fusion && !noFusion
        ? new FusionHitch({
            track,
            racers: this.racers,
            karts: this.karts,
            driven: (id) => this.isHuman(id) && !this.isAutopilot(id),
            ...(track.fall ? { fallWith: (rear: number, front: number) => this.falls?.follow(rear, front) } : this.hard ? { fallWith: (rear: number, front: number) => this.hard?.follow(rear, front) } : {}),
          })
        : null;
    if (this.fusion) this.ctx.fusion = this.fusion;
    this.items = makeItems(this.ctx);
    track.setRoadHazards?.(!opts.conjugaison);
    this.conjugaison = opts.conjugaison
      ? new ConjugaisonMode(opts.conjugaison, track, this.racers, this.karts, this.laps, opts.difficulty, seed, (e) => this.onEvent(e))
      : null;
    this.coins = new CoinSystem(track, this.karts, this.conjugaison ? withoutCoins(cachedLayout(track), track, coinFreeRanges(this.conjugaison.gates)) : undefined);
    this.toll = track.toll
      ? new TollSystem(track, this.racers, this.karts, {
          pay: (id, n) => this.coins.pay(id, n, this.karts[id]),
          guard: (id) => this.items.guardToll?.(id) ?? 'none',
          emit: (id, count) => this.onEvent({ type: 'toll', racerId: id, count }),
          towed: (i) => this.fusion !== null && i === this.fusion.rear,
        })
      : null;
    this.falls = track.fall
      ? new FallDirector(
          {
            track,
            racers: this.racers,
            karts: this.karts,
            gates: this.gates,
            demo: this.demo,
            emit: (e) => this.onEvent(e),
            loseCoins: (id, n) => this.coins.loseCoins(id, n, this.karts[id], this.ctx),
            started: (id) => this.internals[id].crossedStart,
            restartAt: (id, t) => this.restartAt(id, t),
          },
          track.fall,
          opts.fallMode ?? defaultFallMode(opts.difficulty),
          opts.timeTrial ?? false,
        )
      : null;
    this.rules?.attach(this);
  }

  /** « Se replacer » du concurrent `id`, selon la règle de chute du circuit. */
  resetRacer(id: number): void {
    if (this.fusion && id === this.fusion.rear) id = this.fusion.front; // accroché : tout l'attelage est replacé
    if (this.falls) this.falls.request(id);
    else if (this.hard?.request(id)) return;
    else this.karts[id]?.resetToTrack();
  }

  /** Reprise au paramètre `t` après une chute : portes suivantes à refaire, tour et chrono inchangés, aucun tour gagné. */
  private restartAt(id: number, t: number): void {
    const it = this.internals[id];
    it.crossedStart = true;
    it.prevT = t;
    this.racers[id].nextCheckpoint = this.firstGateAfter(t);
  }

  /** Camp du kart `id` : le classement, les objets, les chocs et les bots le lisent en direct (Coalitions seulement). */
  setTeam(id: number, team: TeamId): void {
    if (!this.teams || !this.racers[id]) return;
    this.racers[id].team = team;
    this.karts[id].team = team;
  }

  /** Veste Retournée : `a` et `b` échangent leur camp ; on reste donc à 4 contre 4. */
  private switchTeams(a: number, b: number): void {
    const t = this.racers[a]?.team;
    const u = this.racers[b]?.team;
    if (!t || !u || t === u) return;
    this.setTeam(a, u);
    this.setTeam(b, t);
  }

  /**
   * Coup d'État : les karts `a` et `b` échangent place et vitesse, avec toute la progression (tour, prochaine porte, repère de
   * position `prevT`, passage du départ, début du tour). Chacun reprend exactement où l'autre en était : aucune porte sautée ni gagnée.
   */
  private swapPlaces(a: number, b: number, margin: number, guard: number): void {
    const ra = this.racers[a];
    const rb = this.racers[b];
    const ia = this.internals[a];
    const ib = this.internals[b];
    const ka = this.karts[a];
    const kb = this.karts[b];
    const va = Math.max(0, ka.velocity.dot(ka.trackTangent));
    const vb = Math.max(0, kb.velocity.dot(kb.trackTangent));
    _pos.copy(ka.position);
    ka.swapTo(kb.position, vb, margin, guard);
    kb.swapTo(_pos, va, margin, guard);
    const { lap, nextCheckpoint } = ra;
    ra.lap = rb.lap;
    ra.nextCheckpoint = rb.nextCheckpoint;
    rb.lap = lap;
    rb.nextCheckpoint = nextCheckpoint;
    const { prevT, crossedStart, lapStart } = ia;
    ia.prevT = ib.prevT;
    ia.crossedStart = ib.crossedStart;
    ia.lapStart = ib.lapStart;
    ib.prevT = prevT;
    ib.crossedStart = crossedStart;
    ib.lapStart = lapStart;
    ia.lapVoid = ib.lapVoid = true;
    resetWrongWay(ia.wrongWay);
    resetWrongWay(ib.wrongWay);
    this.updateProgress();
    this.updateRanks();
  }

  get player(): RacerState {
    return this.racers[0];
  }
  get playerKart(): Kart {
    return this.karts[0];
  }
  get phase(): RaceContext['phase'] {
    return this.ctx.phase;
  }
  get raceTime(): number {
    return this.ctx.raceTime;
  }
  /** Le joueur est-il piloté par l'IA (démo ou après l'arrivée) ? */
  get playerAutopilot(): boolean {
    return this.demo || this.player.finished;
  }
  /** Le concurrent `id` est-il un humain (local ou distant) ? */
  isHuman(id: number): boolean {
    return id >= 0 && id < this.humanIds.length;
  }
  /** L'humain `id` est-il piloté par l'IA (démo, après son arrivée, ou forcé par `setAutopilot`) ? */
  isAutopilot(id: number): boolean {
    return this.isHuman(id) && (this.demo || this.racers[id].finished || this.forcedAutopilot[id] === true);
  }
  /**
   * Confie (ou rend) un humain à l'IA : joueur en ligne déconnecté, tests e2e. Sans effet sur un bot.
   */
  setAutopilot(id: number, on: boolean): void {
    if (this.isHuman(id)) this.forcedAutopilot[id] = on;
  }
  private readonly forcedAutopilot: boolean[] = [];
  /** Le tableau final peut être affiché (joueur arrivé depuis RESULTS_DELAY, ou course terminée). */
  get resultsVisible(): boolean {
    return this.provisional || (this.playerFinishTime >= 0 && (this.ctx.phase === 'finished' || this.ctx.raceTime - this.playerFinishTime >= T.RESULTS_DELAY));
  }
  lapStartOf(id: number): number {
    return this.internals[id].lapStart;
  }
  bestLapOf(id: number): number {
    return this.internals[id].bestLap;
  }
  lastLapOf(id: number): number {
    return this.internals[id].lastLap;
  }
  /** Résultat reçu de l'hôte : ce temps est une estimation. */
  markEstimated(id: number): void {
    this.internals[id].estimated = true;
  }
  isEstimated(id: number): boolean {
    return this.internals[id].estimated;
  }
  /** Le concurrent roule-t-il à contresens (alerte « SENS INVERSE ») ? */
  isWrongWay(id: number): boolean {
    return this.internals[id]?.wrongWay.on ?? false;
  }
  /** Durée (s) de l'alerte de sens inverse en cours (0 hors alerte). */
  wrongWayTime(id: number): number {
    const w = this.internals[id]?.wrongWay;
    return w && w.on ? w.time : 0;
  }
  /** Temps du tour courant du concurrent. */
  currentLapTime(id: number): number {
    return Math.max(0, this.ctx.raceTime - this.internals[id].lapStart);
  }

  /**
   * v0.2.3 (tests / debug) — Force l'usage de l'objet ou de la signature d'un concurrent (bot compris) :
   * l'input est relâché 1 pas puis appuyé quelques pas, par-dessus le cerveau du bot.
   */
  forceUse(id: number, what: 'item' | 'signature'): void {
    if (id < 0 || id >= this.racers.length) return;
    if (what === 'item') this.forcedItem[id] = FORCE_USE_STEPS + 1;
    else this.forcedSig[id] = FORCE_USE_STEPS + 1;
  }

  /** Vide la file d'événements (HUD/caméra/audio). */
  drainEvents(cb: (e: GameEvent) => void): void {
    for (let i = 0; i < this.pendingEvents.length; i++) cb(this.pendingEvents[i]);
    this.pendingEvents.length = 0;
  }

  private onEvent(e: GameEvent): void {
    // Fusion : un coup sur l'attelage est pris par le kart de devant.
    if (e.type === 'hit' && this.fusion && e.targetId === this.fusion.rear) e = { ...e, targetId: this.fusion.front };
    // A4 : un objet qui touche recharge la signature du lanceur.
    if (e.type === 'hit' && e.targetId !== undefined && e.targetId !== e.racerId) {
      const r = this.racers[e.racerId];
      if (r && this.track.signatures !== false) r.signatureCharge = Math.min(1, r.signatureCharge + T.SIGNATURE_BONUS_HIT);
      const hit = this.falls && this.karts[e.targetId];
      if (hit) hit.pushedTime = T.FALL_BLAME_TIME;
    }
    if (this.pendingEvents.length < 64) this.pendingEvents.push(e);
    this.rules?.onEvent(e);
  }

  private firstGateAfter(t: number): number {
    for (let i = 1; i < this.gates.length; i++) if (this.gates[i] > t) return i;
    return 0;
  }

  /** Report des aides sur les karts, avant leur pas, chez l'hôte comme chez l'invité (`TrackStorm.gentle`). */
  shareAssists(): void {
    for (let i = 0; i < this.karts.length; i++) this.karts[i].assisted = this.assisted[i] === true;
  }

  /**
   * Un pas fixe de course. `playerInput` est l'input de l'humain 0 (clavier/manette/virtuel) ;
   * `otherInputs[k]` celui de l'humain k+1 (écran partagé). Entrée absente → `racers[id].input` est laissé tel
   * quel (un module réseau peut l'écrire directement).
   */
  step(dt: number, playerInput: KartInput, otherInputs?: readonly (KartInput | null | undefined)[]): void {
    const ctx = this.ctx;
    if (ctx.phase === 'countdown') {
      ctx.raceTime += dt;
      const shown = Math.ceil(-ctx.raceTime);
      if (shown !== this.lastCountdownShown && shown >= 0) {
        this.lastCountdownShown = shown;
        this.onEvent({ type: 'countdown', racerId: 0, label: shown > 0 ? String(shown) : 'GO !' });
      }
      if (ctx.raceTime >= 0) this.startRace();
    } else ctx.raceTime += dt;

    const racing = ctx.phase !== 'countdown';
    this.track.stepObstacles?.(ctx.raceTime);
    if (this.track.storm || this.track.bass) this.shareAssists();

    // Entrées des humains
    for (let h = 0; h < this.humanIds.length; h++) {
      if (this.isAutopilot(h)) continue;
      const src = h === 0 ? playerInput : otherInputs?.[h - 1];
      if (src) copyInput(this.racers[h].input, src);
    }

    // Rubber-banding & signature
    if (racing && !this.rules) this.updateRubberBand(dt);
    if (ctx.phase === 'racing' && !this.conjugaison && this.track.signatures !== false) this.chargeSignatures(dt);

    // Bots (et autopilote du joueur)
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const brain = this.isHuman(i) ? (this.isAutopilot(i) ? this.autopilots[i] : null) : this.internals[i].brain;
      if (brain) brain.update(dt, r, ctx);
      // Usage forcé (tests e2e) : front montant au 1er pas (relâché au pas précédent), maintenu ensuite.
      if (this.forcedItem[i] > 0) r.input.useItem = this.forcedItem[i]-- < FORCE_USE_STEPS;
      if (this.forcedSig[i] > 0) r.input.useSignature = this.forcedSig[i]-- < FORCE_USE_STEPS;
    }
    if (this.relais && ctx.phase === 'racing') this.stepRelais(dt, playerInput);
    this.rules?.beforePhysics(dt);
    this.fusion?.steadySpeed();

    // Départ turbo (A1) : instant du dernier appui sur l'accélérateur pendant le compte à rebours (joueur ET bots).
    if (ctx.phase === 'countdown') {
      for (let i = 0; i < this.racers.length; i++) {
        const it = this.internals[i];
        const down = this.racers[i].input.throttle > 0.05;
        if (down && !it.prevThrottle) it.pressT = ctx.raceTime;
        it.prevThrottle = down;
      }
    }

    // Physique
    for (let i = 0; i < this.karts.length; i++) this.karts[i].step(dt, racing ? (this.fusion?.inputOf(i) ?? this.racers[i].input) : NEUTRAL);
    this.falls?.step(dt);
    this.hard?.step(dt);
    resolveKartCollisions(this.karts);
    resolveObstacleCollisions(this.karts, this.track.movingObstacles);
    if (racing && this.track.storm) resolveStorm(this.track, this.karts, this.stormGuard);
    if (racing) this.fusion?.step(dt);
    // Aspiration (A11) : après la physique et les collisions ; effet (vmax, mini-boost) au pas suivant.
    if (racing) updateSlipstream(this.karts, dt, this.track.length);

    this.items.update(dt, ctx);
    if (racing) this.toll?.step(dt);
    if (racing) this.coins.update(dt, this.karts, ctx);

    if (this.rules) this.rules.step(dt);
    else if (racing) {
      this.updateCheckpoints();
      this.updateWrongWay(dt);
      this.updateProgress();
      this.updateRanks();
      this.checkRaceEnd();
    }
    this.conjugaison?.step(dt, ctx.raceTime);
  }

  /** Tempête : mêmes protections que contre un piège (bouclier, Langue de Bois…) ; un kart arrivé n'est plus visé. */
  private readonly stormGuard = (i: number): boolean => this.racers[i].finished || (this.items.guardToll?.(this.racers[i].id) ?? 'none') !== 'none';

  /** Verdict du départ de chaque kart, posé au vert (vide avant, et sans compte à rebours). */
  readonly startOutcomes: StartOutcome[] = [];

  private startRace(): void {
    const ctx = this.ctx;
    ctx.phase = 'racing';
    for (let i = 0; i < this.racers.length; i++) {
      const k = this.karts[i];
      const it = this.internals[i];
      const outcome = judgeStart(it.prevThrottle, it.pressT);
      this.startOutcomes[i] = outcome;
      if (outcome === 'boost') {
        k.applyBoost(T.START_BOOST_DURATION, T.START_BOOST_MULT);
        this.onEvent({ type: 'boost', racerId: i, label: this.isHuman(i) ? 'Départ turbo !' : undefined });
      } else if (outcome === 'stall') {
        k.applyStall(T.START_STALL_TIME);
        this.onEvent({ type: 'boost', racerId: i, label: this.isHuman(i) ? 'Calé…' : undefined });
      }
    }
  }

  private updateRubberBand(dt: number): void {
    const pack = this.pack;
    if (pack) {
      // v0.8 (agent-ai-gameplay) : bots au contact des humains, effort lissé et borné par niveau (docs/BOTS-PACK.md).
      const nh = this.humanIds.length;
      let vref = 0;
      for (let h = 0; h < nh; h++) vref += this.karts[h].vmax;
      vref = (vref / Math.max(1, nh)) * BOT_PACK_GAP_SPEED_FRAC;
      pack.update(dt, this.ctx.raceTime, this.racers, this.laps, this.track.length, vref);
      for (let i = nh; i < this.racers.length; i++) {
        const r = this.racers[i];
        r.kart.externalSpeedMult = (r.finished ? 1 : pack.vmaxMult(i)) * this.botSpeedMult;
        this.internals[i].brain?.setPackEffort?.(r.finished ? 0 : pack.effort[i]);
      }
      for (let h = 0; h < nh; h++) this.racers[h].kart.externalSpeedMult = 1; // jamais sur un humain
      return;
    }
    // v0.3 (agent-ai-gameplay) : bornes par difficulté, plafonnées à RUBBERBAND_CAP (DESIGN §6).
    const rb = T.RUBBERBAND_BY_DIFFICULTY[this.difficulty] ?? { min: T.RUBBERBAND_MIN, max: T.RUBBERBAND_MAX };
    const nh = this.humanIds.length;
    for (let i = nh; i < this.racers.length; i++) {
      const r = this.racers[i];
      // Écart à l'humain encore en course le mieux classé (solo : le joueur) — DESIGN §12.1.
      let lead = -Infinity;
      for (let h = 0; h < nh; h++) {
        const hr = this.racers[h];
        if (!hr.finished && hr.progress > lead) lead = hr.progress;
      }
      const gap = r.progress - lead;
      if (lead === -Infinity || r.finished) {
        r.kart.externalSpeedMult = this.botSpeedMult;
        continue;
      }
      const f = Math.min(1, Math.max(0, (gap + T.RUBBERBAND_RANGE) / (2 * T.RUBBERBAND_RANGE)));
      r.kart.externalSpeedMult = Math.min(T.RUBBERBAND_CAP, rb.max + (rb.min - rb.max) * f) * this.botSpeedMult;
    }
    for (let h = 0; h < nh; h++) this.racers[h].kart.externalSpeedMult = 1; // jamais sur un humain
  }

  private chargeSignatures(dt: number): void {
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const it = this.internals[i];
      const k = it.kart;
      if (r.signatureActiveTime <= 0 && r.signatureCharge < 1) {
        r.signatureCharge = Math.min(1, r.signatureCharge + dt / Math.max(1, r.character.signature.cooldown));
      }
      if (k.miniTurboCount !== it.lastMini) {
        it.lastMini = k.miniTurboCount;
        if (k.lastMiniTurboLevel === 3) r.signatureCharge = Math.min(1, r.signatureCharge + T.SIGNATURE_BONUS_ULTRA);
      }
      if (k.landingBoostCount !== it.lastLanding) {
        it.lastLanding = k.landingBoostCount;
        r.signatureCharge = Math.min(1, r.signatureCharge + T.SIGNATURE_BONUS_TRICK * k.lastLandingTricks);
      }
    }
  }

  /** Témoin du concurrent `id` (jauge, bouton tactile, tests) ; null hors du mode Relais. */
  handoffOf(id: number): RelaisHandoff | null {
    return this.internals[id]?.relais?.handoff ?? null;
  }

  /**
   * Relais : annonce, zone et essai de chacun, avant la physique. Dans la zone, la touche Objet n'atteint jamais l'objet.
   * L'appui du joueur est lu à la source, même quand un bot tient le volant à sa place (tests).
   */
  private stepRelais(dt: number, playerInput: KartInput): void {
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const it = this.internals[i];
      const rl = it.relais;
      if (!rl) continue;
      const k = it.kart;
      const h = rl.handoff;
      if (k.respawnCount !== rl.respawns) {
        rl.respawns = k.respawnCount;
        h.respawn();
      }
      const ready = it.crossedStart && r.nextCheckpoint === 0 && k.respawnTime <= 0;
      const last = r.finished || r.lap >= this.laps;
      const step = h.update(dt, r.lap * this.track.length - r.progress, k.speed, last, ready, this.isHuman(i) && playerInput.useItem);
      if (step) this.relaisEvent(r, step);
      if (h.masked) r.input.useItem = false;
      if (h.boostHold > 0) this.relaisBoost(it, h, dt);
    }
  }

  private relaisEvent(r: RacerState, step: RelaisStep): void {
    if (step === 'ok' && r.relais) r.relais.success++;
    if (r.isPlayer) this.onEvent({ type: 'relais', racerId: r.id, relais: step });
  }

  /** Turbo du témoin : tout de suite, ou dès que le kart est au sol et maîtrisé. */
  private relaisBoost(it: RacerInternal, h: RelaisHandoff, dt: number): void {
    const k = it.kart;
    if (h.takeBoost(dt, k.grounded && !k.disabled && k.rocketTime <= 0 && k.respawnTime <= 0 && k.cageTime <= 0)) k.applyBoost(T.RELAIS_BOOST_DURATION, T.RELAIS_BOOST_MULT);
  }

  /** Fin d'un tour, sauf le dernier : le relayeur prend le kart. Références échangées, aucune allocation hors événements. */
  /** Démo des menus : bots et objets arrivés après son départ (`raceKit.ts`), à la place des suppléants. */
  plug(makeBrain: BotBrainFactory, makeItems: ItemSystemFactory): void {
    if (!this.demo) return;
    for (let i = 0; i < this.internals.length; i++) {
      const brain = makeBrain({ difficulty: this.difficulty, lineOffset: ((i % 4) - 1.5) * 1.6, seed: 1 + i * 7919, skill: 0.5 });
      if (i < this.autopilots.length) this.autopilots[i] = brain;
      else this.internals[i].brain = brain;
    }
    this.items.dispose();
    this.items = makeItems(this.ctx);
  }

  private passRelais(r: RacerState, it: RacerInternal): void {
    const s = r.relais;
    const rl = it.relais;
    if (!s || !rl) return;
    const from = rl.brains[s.active];
    const to = s.active === 0 ? 1 : 0;
    s.active = to;
    s.passes++;
    r.character = s.drivers[to];
    it.kart.setStats(r.character.stats, rl.params[to]);
    if (this.isHuman(r.id)) {
      const auto = this.autopilots[r.id];
      auto.resume?.(r, auto);
    } else {
      it.brain = rl.brains[to];
      it.brain?.resume?.(r, from);
    }
    const res = rl.handoff.cross(this.isHuman(r.id) ? undefined : this.drawPass());
    if (res) this.relaisEvent(r, res);
    this.relaisBoost(it, rl.handoff, 0);
  }

  private updateCheckpoints(): void {
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const it = this.internals[i];
      const t = it.kart.trackT;
      const d = wrapT(t - it.prevT);
      const prev = it.prevT;
      it.prevT = t;
      if (r.finished || it.kart.respawnTime > 0) continue;
      // Anti-triche : marche arrière ou saut de t trop grand (coupe à travers le décor) → aucune porte.
      if (d <= 0 || d > T.CHECKPOINT_MAX_STEP_T) continue;
      this.passGates(r, it, prev, d);
    }
  }

  /** Portes franchies en avançant de `d` (en t) depuis `prev`. */
  private passGates(r: RacerState, it: RacerInternal, prev: number, d: number): void {
    for (let guard = 0; guard < this.gates.length; guard++) {
      let rel = this.gates[r.nextCheckpoint] - prev;
      if (rel < 0) rel += 1;
      if (rel > d) break;
      this.passGate(r, it, r.nextCheckpoint);
      if (r.finished) break;
    }
  }

  /**
   * En ligne, l'hôte est parti : ce poste, jusque-là invité, simule désormais la course. Tours, portes, arrivées et objets des
   * concurrents sont ceux du dernier état reçu ; les karts sont déjà à leur place, parfois plus loin que dans cet état (`from` : leur
   * position en t à ce moment-là) — les portes franchies depuis sont comptées. `laps` : début du tour et meilleur tour, s'ils sont connus.
   */
  takeOver(from: readonly number[], laps: readonly { start: number; best: number }[], absent: (id: number) => boolean): void {
    const ctx = this.ctx;
    this.lastCountdownShown = Math.max(0, Math.ceil(-ctx.raceTime));
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const it = this.internals[i];
      const l = laps[i];
      it.crossedStart = r.lap > 1 || r.nextCheckpoint !== 0 || r.progress > this.track.length / 2;
      it.lapStart = l?.start ?? 0;
      it.bestLap = Math.min(it.bestLap, l?.best ?? Infinity);
      it.prevT = it.kart.trackT;
      this.coins.restore(i, r.coins ?? 0, it.kart);
      if (this.isHuman(i) && !r.finished && absent(i)) this.withdrawn.add(i);
      const t = from[i];
      if (t === undefined || r.finished || ctx.phase === 'countdown') continue;
      const d = wrapT(it.kart.trackT - t);
      if (d > 0) this.passGates(r, it, t, d);
    }
    for (const it of this.internals) if (it.brain) it.brain.resume?.(this.racers[this.karts.indexOf(it.kart)], null);
    this.playerFinishTime = this.ctx.phase === 'finished' || this.allHumansFinished() ? ctx.raceTime : -1;
    if (ctx.phase === 'countdown') return;
    this.updateProgress();
    this.updateRanks();
  }

  /** Sens inverse de chaque concurrent (course seulement ; arrivés exclus). */
  private updateWrongWay(dt: number): void {
    for (let i = 0; i < this.racers.length; i++) this.stepWrongWay(i, dt);
  }

  /** Sens inverse d'un concurrent pour un pas (aussi appelé par le client en ligne pour ses karts prédits). */
  stepWrongWay(i: number, dt: number): void {
    const r = this.racers[i];
    const it = this.internals[i];
    if (!r || !it) return;
    const k = it.kart;
    if (r.finished) {
      if (it.wrongWay.on) resetWrongWay(it.wrongWay);
      r.wrongWay = false;
      return;
    }
    const tg = k.trackTangent;
    const dot = Math.sin(k.yaw) * tg.x + Math.cos(k.yaw) * tg.z;
    const frozen = k.airborne || k.trickActive || k.disabled;
    r.wrongWay = updateWrongWay(it.wrongWay, dt, dot, k.speed, frozen, k.respawnTime > 0);
  }

  private passGate(r: RacerState, it: RacerInternal, idx: number): void {
    const n = this.gates.length;
    r.nextCheckpoint = (idx + 1) % n;
    if (idx !== 0) return;
    if (!it.crossedStart) {
      it.crossedStart = true;
      return;
    }
    const now = this.ctx.raceTime;
    const lapTime = now - it.lapStart;
    it.lastLap = lapTime;
    if (!it.lapVoid && lapTime < it.bestLap) it.bestLap = lapTime;
    it.lapVoid = false;
    it.lapStart = now;
    r.lap++;
    if (r.lap > this.laps) {
      r.finished = true;
      r.finishTime = now;
      this.onEvent({ type: 'finish', racerId: r.id, label: r.isPlayer ? 'ARRIVÉE !' : undefined });
      if (r.isPlayer && this.allHumansFinished()) this.playerFinishTime = now;
    } else {
      this.onEvent({ type: 'lap', racerId: r.id, label: r.lap === this.laps ? 'DERNIER TOUR !' : `TOUR ${r.lap}/${this.laps}` });
      if (it.relais) this.passRelais(r, it);
    }
  }

  private updateProgress(): void {
    const L = this.track.length;
    const gates = this.gates;
    const n = gates.length;
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      const it = this.internals[i];
      if (r.finished) {
        r.progress = this.laps * L;
        continue;
      }
      const t = it.kart.trackT;
      if (!it.crossedStart) {
        r.progress = (t > 0.5 ? t - 1 : t) * L;
        continue;
      }
      const next = r.nextCheckpoint;
      const last = next === 0 ? n - 1 : next - 1;
      const lo = gates[last];
      const hi = next === 0 ? 1 : gates[next];
      let tt = t;
      if (tt < lo - 0.5) tt += 1;
      if (tt < lo) tt = lo;
      else if (tt > hi) tt = hi;
      r.progress = (r.lap - 1 + tt) * L;
    }
  }

  private updateRanks(): void {
    const o = this.order;
    const rs = this.racers;
    // Tri par insertion (8 éléments, aucune allocation).
    for (let i = 1; i < o.length; i++) {
      const v = o[i];
      let j = i - 1;
      while (j >= 0 && ahead(rs[v], rs[o[j]])) {
        o[j + 1] = o[j];
        j--;
      }
      o[j + 1] = v;
    }
    for (let i = 0; i < o.length; i++) rs[o[i]].rank = i + 1;
  }

  private checkRaceEnd(): void {
    const ctx = this.ctx;
    if (ctx.phase === 'finished') return;
    let all = true;
    for (let i = 0; i < this.racers.length; i++) if (!this.racers[i].finished) all = false;
    const timeout = this.playerFinishTime >= 0 && ctx.raceTime - this.playerFinishTime >= T.RESULTS_MAX_WAIT;
    const closed = !all && this.falls !== null && this.falls.shouldClose(ctx.raceTime, this.humanIds.length);
    if (all || timeout || closed) this.finalize();
  }

  /** Termine la course : les bots non arrivés reçoivent un temps estimé. */
  finalize(): void {
    this.fusion?.finish();
    const ctx = this.ctx;
    const L = this.track.length;
    for (let i = 0; i < this.racers.length; i++) {
      const r = this.racers[i];
      if (r.finished) continue;
      const avg = Math.max(T.RESULTS_ESTIMATE_MIN_SPEED, r.progress / Math.max(1, ctx.raceTime));
      r.finishTime = ctx.raceTime + Math.max(0, this.laps * L - r.progress) / avg;
      r.finished = true;
      r.lap = this.laps + 1;
      this.internals[i].estimated = true;
      if (r.isPlayer && this.playerFinishTime < 0 && this.allHumansFinished()) this.playerFinishTime = ctx.raceTime;
    }
    if (this.playerFinishTime < 0) this.playerFinishTime = ctx.raceTime;
    this.updateRanks();
    ctx.phase = 'finished';
  }

  private allHumansFinished(): boolean {
    for (let h = 0; h < this.humanIds.length; h++) if (this.isRacing(h)) return false;
    return true;
  }

  /** L'humain `h` roule-t-il encore (ni arrivé, ni retiré) ? */
  isRacing(h: number): boolean {
    return !this.racers[h].finished && !this.withdrawn.has(h);
  }

  /** L'humain `h` n'est plus attendu ; si tous les autres sont arrivés, la course se termine normalement. */
  withdraw(h: number): void {
    if (!this.isHuman(h) || !this.isRacing(h)) return;
    this.withdrawn.add(h);
    if (this.playerFinishTime < 0 && this.ctx.phase === 'racing' && this.allHumansFinished()) this.playerFinishTime = this.ctx.raceTime;
  }

  /** L'humain `h`, retiré, revient en course. Faux si la course ne l'attend plus (arrivé, ou fin déjà décidée). */
  rejoin(h: number): boolean {
    if (!this.withdrawn.has(h) || this.racers[h].finished || this.playerFinishTime >= 0 || this.ctx.phase === 'finished') return false;
    return this.withdrawn.delete(h);
  }

  /** Classement (copie) du 1er au dernier. */
  standings(): RacerState[] {
    return this.order.map((i) => this.racers[i]);
  }

  dispose(): void {
    this.items.dispose();
  }
}

/** Durée (pas fixes) d'un appui forcé par `forceUse`. */
const FORCE_USE_STEPS = 6;

/** Relais : décale la graine du second pilote de chaque bot. */
const RELAIS_BRAIN_SALT = 15485863;

function ahead(a: RacerState, b: RacerState): boolean {
  if (a.finished !== b.finished) return a.finished;
  if (a.finished) return a.finishTime < b.finishTime;
  return a.progress > b.progress;
}

function copyInput(dst: KartInput, src: KartInput): void {
  dst.steer = src.steer;
  dst.throttle = src.throttle;
  dst.brake = src.brake;
  dst.drift = src.drift;
  dst.trick = src.trick;
  dst.useItem = src.useItem;
  dst.useSignature = src.useSignature ?? false;
  dst.trickDir = src.trickDir;
}
