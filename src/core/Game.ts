/**
 * Boucle de jeu : renderer, scène, pas fixe FIXED_DT (accumulateur, max MAX_STEPS_PER_FRAME) +
 * interpolation du visuel, menus (titre → pilote → circuit) sur une course de démo en arrière-plan,
 * course (RaceManager), pause (Échap/P), reset du kart (R), aide (H), réglages du son (M).
 * v0.2.2 : occlusion caméra (rivaux entre la caméra et le joueur estompés, étiquettes masquées, caméra
 * remontée si un kart est collé derrière) et minimap (touche N).
 * Audio : AudioEngine (moteurs, SFX relayés depuis les GameEvent + compteurs du kart joueur, musique).
 */
import * as THREE from 'three';
import type { Difficulty, GameEvent, KartInput, TeamChoice, TrackCreateOptions, TrackData, TrackVariantId } from './types';
import { Input } from './Input';
import { RaceManager, type RaceOptions } from './RaceManager';
import type { BotBrainFactory, ItemSystemFactory } from './fallbacks';
import type { NetRaceDriver } from '../net/NetRace';
import type { PauseInfo } from '../net/pause';
import type { Kart } from '../physics/Kart';
import { CAGE_PROTECT_OPACITY, CAMERA_OCCLUSION_FADE_RATE, CAMERA_OCCLUSION_OPACITY, FIXED_DT, GLIDE_VISUAL_TAG_LIFT, HARD_ONLINE, MAX_STEPS_PER_FRAME, MOTION_CHEER_WIN, MOTION_FAR, NET_CATCHUP_MAX, NET_STEP_BUDGET_MS, RACE_MAX_RACERS, RELAIS_SWAP_FX_TIME } from '../physics/tuning';
import { getHazards, suitcaseCode } from '../items/hazards';
import { CAGE_ROPE, SIG_PHOTO_OPACITY } from '../items/itemTuning';
import { isOccluding, isTailgating, shouldHideTag } from '../render/occlusion';
import { Minimap, type HazardLookup } from '../ui/Minimap';
import { EmptyPools, KartBatch } from '../render/KartBatch';
import { RelaisCast } from '../render/RelaisCast';
import { RelaisCrew } from './relais';
import { KartModel } from '../render/KartModel';
import { KartMotion } from '../render/KartMotion';
import { NameTag } from '../render/NameTag';
import { SpeechBubble } from '../render/SpeechBubble';
import { CameraRig } from '../render/CameraRig';
import { KartFx, Particles } from '../fx/Particles';
import { AirRingRenderer } from '../render/AirRings';
import { GateRenderer } from '../conjugaison/GateRenderer';
import { CONJ_DIFFICULTY } from '../conjugaison/gates';
import type { Question } from '../conjugaison/questions';
import { loadConj, saveConjRecord } from '../conjugaison/store';
import { spokenQuestion } from '../conjugaison/texts';
import type { ConjLevel } from '../conjugaison/verbs';
import { GlideWatcher, type GlideListener } from './glideEvents';
import { CoinRenderer } from '../coins/CoinRenderer';
import { playCoinSound } from '../coins/coinSound';
import { TOLL_PAID, TOLL_WET } from '../coins/Toll';
import { Hud, isTouchUi, type ResultsChoice } from '../ui/Hud';
import { Menus, type MenuTrack } from '../ui/Menus';
import { CHARACTERS, bubbleLines, cheerCatchphrase, customCharacterList, drawable } from '../data/characters';
import type { BackupPanel } from '../ui/BackupPanel';
import type { Workshop } from '../ui/Workshop';
import { loadCustomDrivers, registerCustomDrivers } from '../custom/store';
import { ChunkGate, type Chunk } from '../ui/ChunkGate';
import { lazy, type Lazy } from './chunks';
import { AudioEngine, type AudioEventType, type BotEngineState, type PlayerAudioState } from '../audio/AudioEngine';
import { AudioSettings } from '../ui/AudioSettings';
import { scheduleTitleStars } from '../render/titleStars';
import { CharacterPreview } from '../render/CharacterPreview';
import { trimFaceAtlases } from '../render/characters/faces';
import type { MenuAction } from './Input';
import { StatusIcons } from '../render/StatusIcons';
import { Telegraph } from '../render/Telegraph';
import { FAMILY_COLORS, ITEM_POWERS, signaturePower } from '../ui/powers';
import { SplitScreen, getSplitPref, nextSplitPref, setSplitPref, SPLIT_PREF_LABELS, hudInset, onSplitPrefChange, type SplitLayout, type ViewRect } from './SplitScreen';
import { getHudMessages, HUD_MESSAGES_LABELS, nextHudMessages, setHudMessages } from '../ui/hudPrefs';
import { SPLIT_FOG_MULT, SPLIT_FX_FAR, SPLIT_LOD_SCALE, SPLIT_PIXEL_RATIO, SPLIT_SHADOW_HALF, SPLIT_SHADOW_MAP } from '../physics/tuning';
import type { FallMode, RacerState } from './types';
import { Haptics } from './haptics';
import { FallView } from './fallView';
import { backLabel, getShownPad, okLabel, padButtons, padName, setShownPad } from './padLabels';
import { bindingsFor, getKeyConfig, initKeyboardLayout, keyLabel, onKeysChange } from './keyBindings';
import { ControlsScreen } from '../ui/ControlsScreen';
import { RecordBook } from '../records/Records';
import { hasNextTrack, nextTrackId } from './nextTrack';
import { VOICE_PRIORITY } from '../audio/Voice';
import { celebratesRecord } from '../records/recordParty';
import { RaceRecordSession, type FinishRecordResult } from '../records/RaceRecordSession';
import { StatsBook } from '../stats/Stats';
import { RaceStats } from '../stats/RaceStats';
import { formatTime } from './LapTimer';
import { ECO_FPS, GraphicsQuality, wantsAntialias, FLUID_FACE_DIST, FLUID_FOG_MIN, FLUID_FX_FAR } from '../render/Quality';
import { applySkyLight } from '../render/atmosphere';
import { GpuTimer } from '../render/GpuTimer';
import { FPS_CAP_LABELS, FPS_CAP_ORDER, FrameLimiter, loadFpsCap, saveFpsCap, type FpsCap } from './FrameLimiter';
import { EndGuard } from './endGuard';
import { Activity, CALM_FPS, IDLE_FREEZE_S, WAKE_PAUSE_S, effectiveFps, planFrame, type FramePlan, type LoopState, drawEvery, HOST_FPS, LOBBY_REST_S } from './framePlan';
import { reportChoice, setReportChoice } from '../net/reports/choice';
import { GraphicsSettings } from '../ui/GraphicsSettings';
import { EcoPrompt } from '../ui/EcoPrompt';
import { AccessibilitySettings } from '../ui/AccessibilitySettings';
import { getA11yPrefs, isAssisted, reducedMotionActive } from '../ui/a11yPrefs';
import { Assists } from './assists';
import { MuteButton } from '../ui/MuteButton';
import { OptionPanel } from '../ui/OptionPanel';
import { gearButton, SettingsHub } from '../ui/SettingsHub';
import { anyPanelOpen } from '../ui/screenStack';
import { OPTIONS_ENTRIES, SPLIT_ENTRY } from '../ui/menuTexts';
import { STORM_SCREEN_TIME, WRONG_WAY_VOICE_COOLDOWN } from '../physics/tuning';
import { gustSide } from '../physics/storm';
import { installCheaperShadows } from '../render/shadowShader';
import { SHADOW_HALF, SHADOW_MAP, focusShadow } from '../render/shadowFocus';
import { ShadowPause } from '../render/ShadowPause';
import { cullShadowInstances } from '../render/ShadowCull';
import { optimizeRenderPasses, splitSharedMaterials } from '../render/materialVariants';
import { shouldUseMobile } from '../mobile/detect';
import { FluidDecor } from '../render/FluidDecor';
import { runSteps, timedSteps, type Steps } from './steps';
import { TrackAhead } from './TrackAhead';
import { LoadingScreen } from '../ui/LoadingScreen';
import { AHEAD_FRAME_MS, AHEAD_IDLE_S, LOADING_FRAME_MS, aheadMove, savesData, type AheadView } from './menuAhead';
import { TRACKS_KEPT, TRACKS_KEPT_MOBILE, freeAfterUpload, freeable, refill, releaseTrack, shrinkTextures, staleTracks, type Freeable } from './trackMemory';
import { SpeedLines, boostLevel } from '../fx/SpeedLines';
import { EffectBatch } from '../render/EffectBatch';
import { warmupShaders, warmupShadersAsync } from '../render/warmup';
import type { BattleMode } from '../battle/BattleMode';
import type { ArenaTrack } from '../battle/arena';
import { ARENA_ID, BATTLE_FAKE_LAPS, BATTLE_OUT_OPACITY } from '../battle/battleTuning';
import { parseVariantTrackId, variantTrackId } from '../track/variants/ids';
import { attachHeadlights } from '../track/variants/headlights';
import { GrandPrixMode } from '../grandprix/GrandPrixMode';
import { GhostDirector, TT_DIFFICULTY, TT_RECORD_CATEGORY, type TimeTrialStart } from '../ghost/GhostDirector';
import { TT_LAPS } from '../physics/tuning';
import { ReplaySystem, isBigHit, type ReplayFrameContext, type ReplayKind } from '../replay/ReplaySystem';
import { REPLAY_MAX_KARTS } from '../replay/ReplayBuffer';
import { HeadLook } from '../render/HeadLook';
import { track, type PlayMode } from '../analytics';
import { Tutorial } from '../tutorial/Tutorial';
import { getTutorialMark, setTutorialMark, shouldPromptTutorial } from '../tutorial/storage';
import { TUTORIAL_BOT_SPEED_MULT, TUTORIAL_PRACTICE_DIFFICULTY, TUTORIAL_PRACTICE_LAPS, TUTORIAL_RACE_BOTS, TUTORIAL_RACE_DIFFICULTY, TUTORIAL_RACE_LAPS } from '../physics/tuning';
import { getLang, ordinal, t, tFrench } from '../i18n';
import { bubbleText } from '../i18n/lines';
import { playerTag, sigName } from '../i18n/names';
import { playerName, wireText } from '../i18n/wire';

/** Au-delà de cette distance à la caméra, les particules d'un kart sont réduites / coupées (m). */
const FX_NEAR = 35;
const FX_FAR = 90;
/** Délai minimal entre deux bulles « dépassement » d'un même pilote (s). */
const BUBBLE_OVERTAKE_COOLDOWN = 5;

export interface GameStats {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
}

export interface TrackProvider extends MenuTrack {
  /** Variantes (agent-track-artist) : `opts.variant` ('mirror', 'night'…), cf. src/track/registry.ts. */
  create: ((opts?: TrackCreateOptions) => TrackData) | null;
  /** Le même circuit, par étapes ; null ou absent : d'un seul bloc, jamais préparé d'avance au menu. */
  readonly steps?: ((opts?: TrackCreateOptions) => Steps<TrackData>) | null;
  /** Code de la ville en mémoire (absent = oui) et son téléchargement (`src/track/registry.ts`). */
  readonly loaded?: boolean;
  load?(): Promise<unknown>;
}

export interface StartRaceOptions {
  characterId?: string;
  difficulty?: Difficulty;
  skipCountdown?: boolean;
  bots?: number;
  trackId?: string;
  /** Variante du circuit (agent-track-artist) : 'normal' (défaut), 'mirror', 'night', 'rain', 'strike'. */
  variant?: TrackVariantId;
  laps?: number;
  /** Joueurs locaux : 2 = écran partagé (J2 = `characterId2`, différent de J1). Défaut 1. */
  players?: number;
  characterId2?: string;
  /** Contre-la-montre (src/ghost) : solo, sans bots ni objets, TT_LAPS tours, 150cc, contre un fantôme. */
  timeTrial?: TimeTrialStart;
  /** Grand Prix (src/grandprix) : adversaires imposés (ordre de la grille, pole en tête). */
  opponentIds?: string[];
  /** Manche de Grand Prix (sinon, le GP en cours est quitté). */
  grandPrix?: boolean;
  /** Mode de jeu : course (défaut), Bataille « Débat télévisé » (src/battle, arène, ballons) ou Coalitions (4 contre 4, DESIGN §17, seul ou à deux sur un écran),
   * ou Relais (docs/mode-relais.md : `characterId2` = second pilote ; `players` 2 = deux joueurs sur le même kart, en plein écran),
   * ou Conjugaison (docs/mode-conjugaison.md : seul, ni objets ni pouvoirs ; `level` = niveau, `difficulty` conseillée par défaut). */
  mode?: 'race' | 'battle' | 'teams' | 'relais' | 'conjugaison';
  /** Conjugaison : niveau scolaire (défaut CE2). */
  level?: ConjLevel;
  /** Coalitions : camp choisi par le joueur (défaut « Peu importe » ; ignoré si son pilote a un camp). */
  team?: TeamChoice;
  /** Coalitions à deux : camp choisi par J2. */
  team2?: TeamChoice;
  /**
   * Course du tutoriel (src/tutorial) : ni records, ni fantôme, ni événements de course de la mesure d'audience,
   * pas de tableau final (écran de fin du tutoriel). `botSpeedMult` : bots ralentis de la mini-course.
   */
  tutorial?: boolean;
  /** Circuit à règle de chute : retour au départ ou au drapeau (défaut : selon la cylindrée). */
  fall?: FallMode;
  botSpeedMult?: number;
  /** Message court affiché au départ (circuit et mode tirés par la carte « Surprise »). */
  announce?: string;
}

/** Joueur local (debug / tests : `__game.players`). */
export interface LocalPlayerInfo {
  index: number;
  racerId: number;
  kart: Kart;
  racer: RacerState;
  camera: THREE.PerspectiveCamera;
  viewport: ViewRect;
}

export interface GameDeps {
  tracks: TrackProvider[];
  /** Bots et objets (`raceKit.ts`), chargés après l'écran titre ; attendus avant toute course. */
  kit: Lazy<{ createBotBrain: BotBrainFactory; createItemSystem: ItemSystemFactory }>;
  /** Dangers actifs publiés par src/items (minimap), optionnel. */
  hazards?: HazardLookup;
}

/** Modes téléchargés à la première utilisation. */
const battleChunk = lazy(() => import('../battle/chunk'));
const workshopChunk = lazy(() => import('../ui/Workshop'));
const backupChunk = lazy(() => import('../ui/BackupPanel'));
/** Une ville survolée dans la liste n'est téléchargée que si la sélection s'y arrête (ms). */
const CITY_PREFETCH_MS = 350;
/** Attente prévue (ms) à partir de laquelle un départ montre l'écran de chargement ; en dessous, il est immédiat. */
const LOADING_MIN_MS = 300;
/** Écran de chargement : images attendues au plus avant de découvrir la course (téléphone en portrait : rien n'est dessiné). */
const FIRST_IMAGE_TRIES = 12;
/** Circuit d'essai : trop léger pour renseigner sur la durée de construction d'une ville. */
const TEST_TRACK = 'test';

installCheaperShadows(); // avant toute compilation de matériau

const _camPos = new THREE.Vector3();
const _shadowMid = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _listener = { position: _camPos, forward: _camFwd };
/** Centres visuels (joueur / rival) pour le test d'occlusion. */
const _pCenter = new THREE.Vector3();
const _kCenter = new THREE.Vector3();
/** Hauteur du centre visuel d'un kart au-dessus de sa position (m). */
const KART_CENTER_Y = 0.7;
const _playerAudio: PlayerAudioState = {
  speed: 0,
  maxSpeed: 1,
  throttle: 0,
  drifting: false,
  driftLevel: 0,
  airborne: false,
  boosting: false,
  boostLevel: 0,
  onSurface: 'road',
  roulette: false,
};
/** Événements audio pré-alloués (émis depuis les compteurs du kart joueur). */
const _audioEvt: { type: AudioEventType; level?: number } = { type: 'miniturbo', level: 1 };

/** Avancement du meneur, en tours (spectacle du circuit : `TrackData.updateShow`). */
function leadLaps(race: RaceManager, length: number): number {
  let best = 0;
  for (let i = 0; i < race.racers.length; i++) if (race.racers[i].progress > best) best = race.racers[i].progress;
  return best / length;
}

function menuSound(a: MenuAction): AudioEventType {
  return a === 'confirm' ? 'menuSelect' : 'menuMove';
}

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cameraRig: CameraRig;
  readonly particles: Particles;
  /** Lignes de vitesse des turbos (bords de l'image). */
  readonly speedLines = new SpeedLines();
  readonly hud: Hud;
  readonly menus: Menus;
  readonly input: Input;
  /** Vibrations des manettes (src/core/haptics.ts). */
  readonly haptics: Haptics;
  readonly audio: AudioEngine;
  readonly audioSettings: AudioSettings;
  readonly minimap: Minimap;
  /** v0.2.3 — Icônes d'état + halos au-dessus des karts affectés. */
  readonly statusIcons: StatusIcons;
  /** v0.2.3 — Aperçu au sol de la portée des pouvoirs à zone (joueur). */
  readonly telegraph: Telegraph;
  readonly stats: GameStats = { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0 };
  /** Perf — qualité graphique (préréglages + résolution dynamique, `render/Quality.ts`). */
  readonly graphics: GraphicsQuality;
  /** Limite d'images par seconde choisie par le joueur (panneau Graphismes) et limiteur de la boucle. */
  fpsCap: FpsCap = loadFpsCap();
  readonly limiter = new FrameLimiter(this.fpsCap);
  /** Régime de la boucle selon l'écran affiché (framePlan.ts) et dernière action du joueur. */
  readonly activity = new Activity(window);
  readonly plan: FramePlan = { fps: 0, demo: true, draw: true, previews: true };
  private readonly loop: LoopState = { menu: true, paused: false, onlinePaused: false, results: false, watching: false, covered: false, obscured: false, handling: false, idle: 0, awake: true };
  /** Écrans ouverts par main.ts qui recouvrent la démo des menus (salon en ligne…). */
  readonly covers: (() => boolean)[] = [];
  /** Rien de la 3D n'est visible (téléphone en portrait), branché par src/mobile. */
  obscured: (() => boolean) | null = null;
  /** En ligne, quelqu'un arrive, parle ou lance la course : le salon en veille se rallume. */
  stir(): void {
    this.activity.input();
  }
  /** Appelé au début de chaque image calculée (src/mobile : contrôles tactiles, vibrations). */
  beforeFrame: ((now: number) => void) | null = null;
  /** Images par seconde mesurées en course (les menus et la pause tournent volontairement moins vite). */
  raceFps = 0;
  /** Images réellement calculées / dessinées (debug, tests). */
  readonly frameCount = { run: 0, drawn: 0 };
  /** Proposition d'économie de batterie (batterie basse, menus ou pause). */
  readonly ecoPrompt: EcoPrompt;
  /** Temps GPU de la scène, mesuré par sondage quand le navigateur le permet. */
  readonly gpu: GpuTimer;
  /** Panneau « Graphismes » (touche G). */
  readonly graphicsSettings: GraphicsSettings;
  /** Panneau « Accessibilité » (titre, pause) : aides à la conduite, mode daltonien, contraste, mouvements réduits. */
  readonly a11ySettings: AccessibilitySettings;
  /** Aides à la conduite des joueurs locaux (src/core/assists.ts). */
  readonly assists = new Assists();
  /** Bouton 🔊/🔇 en coin (menus hors titre, pause, tableau final). */
  readonly muteButton: MuteButton;
  /** ⚙️ à côté du son : « Réglages » sans attendre la pause (choix du pilote, du circuit, salon en ligne). */
  readonly gearButton: HTMLButtonElement;
  /** « Réglages » de la pause, et panneau « Commandes tactiles » (rempli par src/mobile). */
  readonly settingsHub: SettingsHub;
  readonly touchSettings: OptionPanel;
  /** Écran « Commandes » (réattribution des touches, titre et pause). */
  readonly controls: ControlsScreen;
  /** Tutoriel interactif (titre → « Tutoriel », proposition de 1re visite). */
  readonly tutorial: Tutorial;
  /** Sens inverse : alerte affichée au pas précédent / instant (this.time) de la dernière annonce vocale, par joueur local. */
  private readonly wrongWayPrev: boolean[] = [false, false];
  private readonly wrongWayVoiceAt: number[] = [-1e9, -1e9];
  /** Multiplicateur de LOD du préréglage de qualité (combiné avec l'écran partagé). */
  private lodQuality = 1;
  /** Grands Prix (src/grandprix) : coupes, scrutin, podium, sauvegarde. */
  readonly gp: GrandPrixMode;
  /** Records des tours / courses (localStorage `elysee-kart.records.v1`). */
  readonly records = new RecordBook();
  /** « Mon palmarès » (localStorage `elysee-kart.stats.v1`) : écrit une fois, à l'arrivée du joueur principal. */
  readonly palmares = new StatsBook();
  private readonly raceStats = new RaceStats(this.palmares);
  /** Suivi des records de la course en cours (null = démo / menus / course abandonnée). */
  recordSession: RaceRecordSession | null = null;
  /** Mode Bataille en cours (src/battle), null = course. */
  battle: BattleMode | null = null;
  private battleArena: ArenaTrack | null = null;
  /** Cap interpolé de chaque kart (caméra spectateur, ballons). */
  private readonly allYaws: number[] = [];
  /** Kart suivi par la caméra de chaque joueur local (spectateur en bataille). */
  private readonly camFollow: number[] = [0, 1];
  private readonly camKarts: Kart[] = [];
  private readonly camPos: THREE.Vector3[] = [];
  private readonly camYaws: number[] = [0, 0];
  /** Contre-la-montre & fantômes (src/ghost). */
  readonly ghosts = new GhostDirector();
  /** Replay instantané (V) + mode photo (F) — src/replay. Solo hors ligne uniquement. */
  readonly replay: ReplaySystem;
  private readonly replayCtx: ReplayFrameContext;

  track: TrackData;
  trackId = 'test';
  race!: RaceManager;
  /** 'menu' = menus sur course de démo ; 'race' = course du joueur. */
  mode: 'menu' | 'race' = 'menu';
  /** Mesure d'audience (src/analytics) : mode de la partie en cours. */
  private playMode: PlayMode = 'solo';
  /** A quitté l'écran titre (menus ou course). */
  started = false;
  paused = false;

  private readonly deps: GameDeps;
  private readonly trackCache = new Map<string, TrackData>();
  private models: KartModel[] = [];
  /** Arrivées déjà fêtées par le pilote, et prochaine lecture de « Mouvements réduits ». */
  private readonly cheered: boolean[] = [];
  private calmCheck = 0;
  private kartBatch: KartBatch | null = null;
  private emptyPools: EmptyPools | null = null;
  private effectBatch: EffectBatch | null = null;
  private tags: (NameTag | null)[] = [];
  private bubbles: SpeechBubble[] = [];
  private prevRanks: number[] = [];
  private lastBubbleAt: number[] = [];
  private fx: KartFx[] = [];
  private renderPos: THREE.Vector3[] = [];
  /** Positions des karts rejoués (replay, photo), pour la foule réactive du circuit. */
  private readonly replayPos: THREE.Vector3[] = [];
  /** Étiquette de nom masquée par l'occlusion caméra (par kart). */
  private tagHidden: boolean[] = [];
  /** Boost en cours issu d'un pouvoir (pas d'un pad / mini-turbo), par kart. */
  private powerBoost: boolean[] = [];
  /** Pièces « 1 € RF » : InstancedMesh unique (src/coins). */
  coinView: CoinRenderer | null = null;
  /** Vol plané : anneaux aériens du circuit (null si aucun) et événements (`onGlide`). */
  airRingView: AirRingRenderer | null = null;
  /** Mode Conjugaison : portiques (null dans les autres modes). */
  gateView: GateRenderer | null = null;
  readonly glideEvents = new GlideWatcher();
  private readonly fallView = new FallView();
  /** Désabonnement des sous-titres de voix. */
  readonly unsubscribeSubtitles: () => void;
  private readonly bubbleActive = (i: number): boolean => this.bubbles[i]?.active ?? false;
  private lastRaceOpts: RaceOptions | null = null;
  /** Relais : visuels des pilotes qui attendent ; à deux, partage des commandes du kart 0. */
  private cast: RelaisCast | null = null;
  crew: RelaisCrew | null = null;
  private virtualInput: KartInput | null = null;
  /** Écran partagé : input virtuel du joueur 2 (tests). */
  private virtualInput2: KartInput | null = null;
  /** Écran partagé : viewports, caméra J2, occlusion par joueur, qualité réduite. */
  readonly split: SplitScreen;
  /** HUD du joueur 2 (couche de course seulement, sur la moitié basse / droite). */
  readonly hud2: Hud;
  /** Joueurs locaux de la course en cours (1 = solo, 2 = écran partagé). */
  localPlayers = 1;
  /** En ligne (src/net) : pilote réseau remplaçant `race.step` (null = hors ligne). */
  net: NetRaceDriver | null = null;
  /** En ligne : le joueur quitte la course (tableau final / pause → menu) — branché par src/net/LobbyUI. */
  onNetLeave: (() => void) | null = null;
  /** En ligne : pause ou reprise demandée ici, valable pour tous — branché par src/net/LobbyUI. */
  onNetPause: ((want: boolean) => void) | null = null;
  /** En ligne (hôte) : « Relancer une course » du tableau final — branché par src/net/LobbyUI. */
  onNetRelaunch: (() => void) | null = null;
  private readonly otherInputs: (KartInput | null)[] = [null];
  private readonly yaws: number[] = [0, 0];
  /** Position du moteur de J2 pour l'audio (collée à l'écouteur : pas de spatialisation conflictuelle). */
  private readonly p2EnginePos = new THREE.Vector3();
  private readonly snd2 = { wall: 0, landing: 0, mini: 0, trick: 0, airPeak: 0, prevSpeed: 0 };
  private readonly sun: THREE.DirectionalLight;
  /** Variantes (agent-track-artist) : lumière hémisphérique pilotée par `environment.light`. */
  private readonly hemi: THREE.HemisphereLight;
  private acc = 0;
  private lastTime = -1;
  private time = 0;
  private running = false;
  private readonly preview: CharacterPreview;
  /** Atelier (pilotes perso, src/custom) — ouvert depuis le titre ou l'écran pilote. */
  workshop: Workshop | null = null;
  private backup: BackupPanel | null = null;
  /** Attente et préchargement des villes et des modes. */
  readonly gate: ChunkGate;
  /** Départ d'une course : écran de chargement et circuit construit d'avance (un au plus). */
  readonly loading: LoadingScreen;
  readonly ahead = new TrackAhead<TrackData>(
    (id) => this.buildSteps(id),
    (made) => releaseTrack(made.root, [this.scene, ...[...this.trackCache.values()].map((x) => x.root)]),
  );
  /** Navigateur piloté : `startRace` construit tout d'une traite, sans écran de chargement (`main.ts`). */
  instantStart = false;
  /** Circuit du salon en ligne, à construire dès que rien ne bouge ; null = aucun. */
  private planned: string | null = null;
  /** Démo en cours de passage sur le circuit d'essai, une étape par image ; l'image d'avant reste affichée. */
  private demoSwap: Steps<void> | null = null;
  /** Shaders du circuit construit d'avance au menu : ce qu'il en reste à demander au pilote graphique. */
  private aheadShaders: Steps<void> | null = null;
  /** Départ en cours derrière l'écran de chargement : son numéro, et peut-on encore y renoncer. */
  private entry = 0;
  private canLeaveEntry = false;
  /** Course construite, shaders en compilation : ni calcul ni dessin. */
  private preparing = false;
  private lateWarmup = false;
  /** Durées mesurées sur cet appareil (ms) : construction de la dernière ville, puis de la dernière course. */
  private trackMs = Infinity;
  private raceMs = Infinity;
  private prefetchTimer = 0;
  private workshopReturn: 'title' | 'character' = 'title';
  /** Moteurs des bots pour l'audio (tableau stable, mis à jour en place). */
  private botEngines: BotEngineState[] = [];
  // Compteurs du kart joueur déjà convertis en sons
  private sndWall = 0;
  private sndLanding = 0;
  private sndMiniTurbo = 0;
  private sndTrick = 0;
  private sndAirPeak = 0;
  private sndPrevSpeed = 0;
  private sndRoulette = false;
  private sndFinalLap = false;
  /** Par vue : échanges de place déjà vus par la caméra. */
  private readonly camSwaps = [0, 0];
  private sndResults = false;

  constructor(container: HTMLElement, hudRoot: HTMLElement, deps: GameDeps) {
    this.deps = deps;
    const r = new THREE.WebGLRenderer({ antialias: wantsAntialias(), powerPreference: 'high-performance' });
    // Perf : pixelRatio plafonné (Retina ×2 = 4× les pixels) ; ajusté ensuite par `graphics` (préréglage / résolution dynamique).
    r.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = true;
    // PCFSoftShadowMap est retiré dans three r187 (warning + repli) : PCFShadowMap y est désormais filtré/doux.
    r.shadowMap.type = THREE.PCFShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(r.domElement);
    this.renderer = r;
    this.gpu = new GpuTimer(r.getContext());

    const hemi = new THREE.HemisphereLight(0xdff1ff, 0x5b6b45, 1.4);
    this.scene.add(hemi);
    this.hemi = hemi;
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    const sc = sun.shadow.camera;
    sc.left = -SHADOW_HALF;
    sc.right = SHADOW_HALF;
    sc.top = SHADOW_HALF;
    sc.bottom = -SHADOW_HALF;
    sc.near = 1;
    sc.far = 140;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    this.scene.add(sun, sun.target);
    this.sun = sun;

    this.particles = new Particles();
    this.scene.add(this.particles.root);
    this.scene.add(this.speedLines.mesh);
    this.graphics = new GraphicsQuality({
      renderer: r,
      scene: this.scene,
      sun,
      particles: this.particles,
      onLodScale: (s) => {
        this.lodQuality = s;
        if (this.track) this.split.scaleLods(this.track.root, (this.split.layout === 'none' ? 1 : SPLIT_LOD_SCALE) * s);
      },
      onFluid: (tier, fog) => {
        this.fluidFog = fog;
        if (tier > 0) this.fluidDecor ??= new FluidDecor(this.track.root);
        this.fluidDecor?.setTier(tier);
        if (this.track) this.applyFog();
        if (tier < 2) for (const m of this.models) m.setLod(0);
      },
      onFinish: (on) => {
        this.finish = on;
        this.kartBatch?.setContact(on);
        if (this.track) applySkyLight(this.trackId, this.track.environment, on, this.hemi);
      },
      onShadowPass: (on) => this.shadowPause.set(!on),
    });
    this.graphics.onChange = () => this.activity.wake();
    this.activity.onWake = () => this.wakeUp();
    this.statusIcons = new StatusIcons(RACE_MAX_RACERS);
    this.scene.add(this.statusIcons.root);
    this.telegraph = new Telegraph();
    this.telegraph.setItem(ITEM_POWERS.coalition.telegraph, FAMILY_COLORS.boost);
    this.scene.add(this.telegraph.mesh);
    this.cameraRig = new CameraRig(window.innerWidth / window.innerHeight);
    this.split = new SplitScreen(this.cameraRig);
    // Partage haut/bas ↔ gauche/droite choisi au menu 2 joueurs ou en pause : mise en page immédiate.
    onSplitPrefChange(() => {
      if (this.track) this.applySplitLayout();
    });
    this.hud = new Hud(hudRoot);
    this.hud2 = new Hud(hudRoot, { playerId: 1, secondary: true });
    // J2 juste au-dessus de J1 dans l'empilement (sous les menus / pause / tableau final).
    // Hors écran partagé, la couche de J2 est retirée du document (aucun doublon de sélecteur pour le solo).
    this.hud2.layer.remove();
    this.hudRoot = hudRoot;
    this.input = new Input(window);
    this.input.onPadFound = (player, id) => this.padFound(player, id);
    this.input.onPadLost = (player, inHand) => this.padLost(player, inHand);
    this.input.onDeviceChange = () => this.deviceChanged();
    this.haptics = new Haptics(this.input);
    this.gate = new ChunkGate(hudRoot);
    this.gate.onToggle = (open) => {
      this.input.clearEdges();
      if (!open && this.mode === 'menu') this.menus.refocus();
    };
    this.loading = new LoadingScreen(hudRoot);
    this.minimap = new Minimap(hudRoot);
    this.minimap.hazards = deps.hazards ?? null;
    this.menus = new Menus(hudRoot, CHARACTERS, deps.tracks);
    this.menus.canRead = () => this.audio.voice.canReadFrench;
    this.menus.onStart = (sel, announce) => this.startRace({ ...sel, announce, timeTrial: sel.timeTrial ? { ghost: sel.ghost } : undefined, skipCountdown: false });
    this.gp = new GrandPrixMode(this, hudRoot, deps.tracks);
    this.menus.onTrackChange = (id) => {
      window.clearTimeout(this.prefetchTimer);
      this.prefetchTimer = window.setTimeout(() => this.prefetchCity(id), CITY_PREFETCH_MS);
    };
    this.menus.onGrandPrix = () => this.gp.openMenu();
    this.menus.setRecords(this.records);
    this.menus.setStats(this.palmares);
    this.hud.onPauseChoice = (c) => {
      if (c === 'resume') this.askPause(false);
      else if (c === 'settings') this.settingsHub.show();
      else if (this.net) this.onNetLeave?.(); // en ligne : pas de « recommencer », retour au salon
      else if (c === 'restart') this.restartRace();
      else this.toMenu();
    };
    // Replay et photo : course solo. En ligne : pas de « Recommencer », « Quitter la course » ramène au salon.
    this.hud.pauseAvailable = (c) => (c === 'review' ? this.canReplay() : c === 'photo' ? this.canPhoto() : c === 'restart' ? !this.net : true);
    window.addEventListener('click', this.guardTap, true);
    this.hud.onResultsChoice = (c) =>
      this.net ? (c === 'replay' && this.net.role === 'host' && this.onNetRelaunch ? this.onNetRelaunch() : this.onNetLeave?.()) : this.gp.racing ? this.gp.onResultsChoice(c) : c === 'replay' ? this.restartRace() : c === 'next' ? this.nextRace() : this.leaveResults(c);
    // Replay / photo (src/replay) : boutons « Revoir » / « Mode photo » de la pause, « Revoir l'arrivée » du tableau final.
    this.replay = new ReplaySystem(hudRoot, { renderer: r, scene: this.scene, camera: this.cameraRig.camera });
    this.replayCtx = { models: [], renderPos: [], particles: this.particles, camera: this.cameraRig.camera, track: null as unknown as TrackData };
    {
      const pauseChoice = this.hud.onPauseChoice;
      const resultsChoice = this.hud.onResultsChoice;
      this.hud.onPauseChoice = (c) => (c === 'review' ? this.startReplay('last') : c === 'photo' ? this.openPhoto() : pauseChoice(c));
      this.hud.onResultsChoice = (c) => (c === 'review' ? (this.net ? this.onNetWatch?.() : this.startReplay('finish')) : resultsChoice(c));
    }
    this.replay.overlay.onPrompt = () => this.startReplay(this.replay.promptKind);
    this.replay.overlay.onTapExit = () => this.stopReplay();
    this.replay.photo.onExit = () => this.closePhoto();
    this.replay.photo.onHudChange = (hidden) => this.replay.overlay.hideHud(hidden ? 'all' : 'overlays');

    // Navigateur piloté (tests e2e) : jamais la synthèse vocale du système. Sur Mac, elle bloque jusqu'à 15 s le processus
    // principal de Chrome (messages entre onglets et commandes de Playwright compris), et l'option de Chrome qui la coupait n'agit plus.
    this.audio = new AudioEngine({ playerId: 0, voice: navigator.webdriver ? { speech: null, makeUtterance: null } : undefined });
    this.audio.autoUnlock(window);
    this.audioSettings = new AudioSettings(hudRoot, this.audio);
    this.audioSettings.onUiSound = (kind) => this.sfx(kind);
    this.audioSettings.onToggle = (open) => {
      this.input.clearEdges();
      if (open && this.mode === 'race' && !this.paused && !this.hud.resultsOpen) this.askPause(true);
      if (!open) this.panelClosed();
    };
    this.graphicsSettings = new GraphicsSettings(hudRoot, this.graphics, () => this.raceFps);
    this.graphicsSettings.onUiSound = (kind) => this.sfx(kind);
    this.graphicsSettings.onToggle = this.audioSettings.onToggle;
    this.a11ySettings = new AccessibilitySettings(hudRoot);
    this.a11ySettings.onUiSound = (kind) => this.sfx(kind);
    this.a11ySettings.onVibration = () => this.haptics.preview();
    this.a11ySettings.onToggle = this.audioSettings.onToggle;
    this.controls = new ControlsScreen(hudRoot);
    this.controls.onUiSound = (kind) => this.sfx(kind);
    this.controls.onToggle = this.audioSettings.onToggle;
    this.touchSettings = new OptionPanel(hudRoot, OPTIONS_ENTRIES.touch.label, 'touch-settings');
    this.touchSettings.onUiSound = (kind) => this.sfx(kind);
    this.touchSettings.onToggle = this.audioSettings.onToggle;
    this.menus.onTouch = () => this.touchSettings.toggle(true);
    this.settingsHub = new SettingsHub(hudRoot);
    this.settingsHub.onToggle = () => this.input.clearEdges();
    {
      const touch = (): boolean => document.documentElement.classList.contains('mk-mobile');
      const hub = this.settingsHub;
      hub.add('set-audio', OPTIONS_ENTRIES.audio, () => this.audioSettings.toggle(true));
      hub.add('set-graphics', OPTIONS_ENTRIES.graphics, () => this.graphicsSettings.toggle(true));
      hub.add('set-a11y', OPTIONS_ENTRIES.a11y, () => this.a11ySettings.toggle(true));
      hub.add('set-keys', OPTIONS_ENTRIES.keys, () => this.controls.show(), () => !touch()); // touches du clavier : inutile au doigt
      hub.add('set-touch', OPTIONS_ENTRIES.touch, () => this.touchSettings.toggle(true), touch);
      hub.add('pause-split', SPLIT_ENTRY, () => setSplitPref(nextSplitPref()), () => this.localPlayers > 1, () => SPLIT_PREF_LABELS[getSplitPref()]);
    }
    this.menus.onControls = () => this.controls.show();
    this.menus.onAudio = () => this.audioSettings.toggle(true);
    this.menus.onGraphics = () => this.graphicsSettings.toggle(true);
    this.menus.onAccessibility = () => this.a11ySettings.toggle(true);
    this.menus.onBackup = () => void this.openBackup();
    // Bouton 🔊/🔇 (titre + coin des menus / pause) : coupe tout le son, mémorisé pour les visites suivantes.
    const toggleMute = (): void => this.audioSettings.setMuted(!this.audioSettings.muted);
    this.menus.onMute = toggleMute;
    this.muteButton = new MuteButton(hudRoot, toggleMute);
    this.gearButton = gearButton(hudRoot, () => this.settingsHub.show());
    this.audioSettings.onMuteChange((m) => {
      this.menus.setMuted(m);
      this.muteButton.setMuted(m);
    });
    // Tutoriel interactif : bandeau de consigne juste au-dessus de la couche de course (sous pause / menus).
    const game = this; // accesseurs (race / paused) de l'hôte du tutoriel
    this.tutorial = new Tutorial(
      {
        get race() {
          return game.race;
        },
        get paused() {
          return game.paused;
        },
        startTutorialRace: (final) => this.startTutorialRace(final),
        say: (key) => {
          // La consigne la plus récente remplace celles en attente (étapes passées en rafale).
          const v = this.audio.voice;
          v.reset();
          v.sayText?.('announcer', tFrench(key), { kind: 'announce:tutorial', priority: 4, lang: 'fr-FR', subtitle: t(key) });
        },
        resetKart: () => {
          if (this.mode === 'race' && !this.paused) this.resetKart();
        },
        leave: (to) => {
          this.toMenu();
          if (to === 'menu') this.menus.show('title');
        },
        controls: () => {
          const touch = document.documentElement.classList.contains('mk-mobile');
          const cfg = getKeyConfig();
          const pad = this.input.padLabels(0);
          const scheme = pad ? 'gamepad' : touch ? 'touch' : 'keyboard';
          return {
            scheme,
            pad: pad ?? undefined,
            bindings: bindingsFor('solo', cfg),
            label: keyLabel,
            // Au doigt, le gaz automatique est le réglage tactile (pas de pédale à l'écran).
            autoGas: cfg.autoGas[0] || (scheme === 'touch' && this.input.touch.autoGas === true),
            autoDrift: getA11yPrefs().players[0].autoDrift,
          };
        },
      },
      hudRoot,
    );
    hudRoot.insertBefore(this.tutorial.overlay.banner, this.hud.layer.nextSibling);
    this.menus.onTutorial = () => this.tutorial.start();
    this.menus.onTutorialLater = () => setTutorialMark('later');
    this.menus.setTutorialPrompt(shouldPromptTutorial(window.location.search, navigator.webdriver === true));
    this.hud.addPauseOption(
      'pause-tuto-skip',
      () => t('pause.skipStep'),
      () => {
        this.setPaused(false);
        this.tutorial.skip();
      },
      () => this.tutorial.active && !this.tutorial.endOpen,
      'main',
    );
    // Touches affichées dans le HUD (objet / signature / replacer) : suivent la réattribution et la disposition.
    onKeysChange(() => this.applyKeyLabels());
    this.glideEvents.on((e) => {
      this.raceStats.onGlide(e, this.race.karts[e.racerId].glideTime);
      const at = this.renderPos[e.racerId];
      if (e.type === 'ring' && e.local && at) this.airRingView?.hit(at);
    });
    void initKeyboardLayout();
    const graphics = this.graphics;
    this.ecoPrompt = new EcoPrompt(hudRoot, {
      get eco() {
        return graphics.eco;
      },
      get auto() {
        return graphics.ecoAuto;
      },
      get decided() {
        return graphics.ecoDecided;
      },
      calm: () => this.mode === 'menu' || this.paused,
      choose: (on) => this.setEco(on),
    });
    this.graphicsSettings.addToggle(`${t('gfx.eco')}<small>${t('gfx.ecoHint')}</small>`, () => this.graphics.eco, (v) => this.setEco(v), 'gs-eco');
    this.graphicsSettings.addChoice(
      t('gfx.fps'),
      () => (this.graphics.eco ? FPS_CAP_LABELS[ECO_FPS] : FPS_CAP_LABELS[this.fpsCap]),
      () => this.setFpsCap(FPS_CAP_ORDER[(FPS_CAP_ORDER.indexOf(this.fpsCap) + 1) % FPS_CAP_ORDER.length]),
      'gs-fps',
    );
    this.graphicsSettings.addToggle(
      t('gfx.ghostRecord'),
      () => this.ghosts.recordGhostInRace,
      (v) => (this.ghosts.recordGhostInRace = v),
      'gs-ghost',
    );
    // Densité des messages du HUD (zone de vision protégée, src/ui/hudPrefs.ts).
    this.graphicsSettings.addChoice(
      t('gfx.messages'),
      () => HUD_MESSAGES_LABELS[getHudMessages()],
      () => setHudMessages(nextHudMessages()),
      'gs-messages',
    );
    // Accord à l'envoi du bilan technique des courses en ligne (docs/FEEDBACK.md), aussi modifiable dans le salon.
    this.graphicsSettings.addToggle(t('gfx.reports'), () => reportChoice() === 'yes', (v) => setReportChoice(v ? 'yes' : 'no'), 'gs-reports');
    this.audio.playMusic('menu');
    // v0.2.3 — sous-titres des voix (src/audio/Voice.ts, créé par AudioEngine) ; HUD unique → abonnement permanent.
    this.audio.voice.onVoices = () => this.menus.refreshConj();
    this.unsubscribeSubtitles = this.audio.voice.onSubtitle((name, text, dur, info) => {
      if (text && this.mode === 'race' && !this.gp.overlayOpen) this.hud.showSubtitle(name, text, dur, info.priority < VOICE_PRIORITY.announcer);
    });

    this.preview = new CharacterPreview(this.menus.previewCanvas);
    scheduleTitleStars(this.menus.starsCanvas, this.preview, () => this.menus.lastPilot);
    this.menus.onCharacterChange = (def) => this.preview.setCharacter(def);
    this.menus.onPairChange = (a, b) => this.preview.setPair(a, b);
    this.menus.padLabels = (i) => this.input.padLabels(i);
    // Atelier : pilotes perso enregistrés (localStorage) → jouables + cartes de l'écran pilote.
    registerCustomDrivers(loadCustomDrivers());
    this.menus.setCustomCharacters(customCharacterList());
    this.menus.onWorkshop = (id) => void this.openWorkshop(id);
    const sel = CHARACTERS.find((c) => c.id === this.menus.selection.characterId) ?? CHARACTERS[0];
    this.preview.setCharacter(sel);

    this.track = this.loadTrack('test');
    this.scene.add(this.track.root);
    this.applyEnvironment();
    this.buildDemo();

    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.onVisibility();
  }

  /** Options → Sauvegarde (téléchargé à la première ouverture). */
  private async openBackup(): Promise<void> {
    if (!this.backup) {
      const screen = this.menus.screen;
      if (!(await this.gate.wait([{ loaded: false, load: () => backupChunk.load() }], t('load.mode'), () => this.mode === 'menu' && this.menus.screen === screen)) || !backupChunk.value) return;
      const panel = (this.backup ??= new backupChunk.value.BackupPanel(this.hudRoot));
      panel.onDataChange = () => this.reloadSaved();
      panel.onToggle = (open) => {
        this.input.clearEdges();
        if (!open) this.panelClosed();
      };
    }
    this.backup.show();
  }

  /** Relit records, coupes, fantômes et pilotes de l'Atelier après un import ou son annulation. */
  private reloadSaved(): void {
    this.records.load();
    this.gp.store.load();
    this.ghosts.store.load();
    registerCustomDrivers(loadCustomDrivers());
    this.menus.setCustomCharacters(customCharacterList());
  }

  /** Télécharge et construit l'Atelier. */
  private async loadWorkshop(): Promise<Workshop> {
    const { Workshop } = await workshopChunk.load();
    if (this.workshop) return this.workshop;
    const w = new Workshop(this.hudRoot);
    w.onUiSound = (k) => this.sfx(k === 'confirm' ? 'menuSelect' : 'menuMove');
    w.onSaved = () => this.menus.setCustomCharacters(customCharacterList());
    w.onClose = (id) => {
      this.menus.setCustomCharacters(customCharacterList(), id);
      this.menus.show(this.workshopReturn);
      this.input.clearEdges();
    };
    return (this.workshop = w);
  }

  /** Ouvre l'Atelier (null = nouveau pilote) ; à la fermeture, retour à l'écran d'origine. */
  openWorkshop(editId: string | null = null): void | Promise<void> {
    if (this.mode !== 'menu') return;
    const w = this.workshop;
    if (!w) return this.whenLoaded([{ loaded: false, load: () => this.loadWorkshop() }], t('load.mode'), () => void this.openWorkshop(editId)).then(() => undefined);
    this.workshopReturn = this.menus.screen === 'character' ? 'character' : 'title';
    this.menus.show(null);
    w.show(editId);
    this.input.clearEdges();
  }

  /** Circuit du menu correspondant à un identifiant (variante comprise) : son morceau à charger. */
  private cityOf(id: string): (TrackProvider & Chunk) | undefined {
    const base = parseVariantTrackId(id).trackId;
    const e = this.deps.tracks.find((x) => x.id === base);
    return e?.load && e.loaded === false ? (e as TrackProvider & Chunk) : undefined;
  }

  /** Ce qui manque encore pour courir à `id` : ville, bots et objets. */
  private missing(id: string): Chunk[] {
    const city = this.cityOf(id);
    const { kit } = this.deps;
    return [...(city ? [city] : []), ...(kit.value ? [] : [{ loaded: false, load: () => kit.load() }])];
  }

  private loadingText(id: string): string {
    const city = this.cityOf(id);
    return city ? t('load.track', { name: city.city }) : t('load.mode');
  }

  /** La course peut être construite tout de suite (sinon : `loadCity`). */
  cityReady(id: string): boolean {
    return this.missing(id).length === 0;
  }

  /** Télécharge la ville, les bots et les objets ; `show` : attente et échec affichés. Faux s'il en manque. */
  async loadCity(id: string, show = false): Promise<boolean> {
    const parts = this.missing(id);
    if (parts.length === 0) return true;
    if (show) return this.gate.wait(parts, this.loadingText(id));
    return Promise.all(parts.map((p) => p.load())).then(
      () => true,
      () => false,
    );
  }

  /** Précharge une ville probable (choisie dans la liste, prochaine manche…). */
  prefetchCity(id: string): void {
    if (!savesData()) this.gate.prefetch(this.cityOf(id));
  }

  /** Salon en ligne : circuit probable, construit dès que l'écran est immobile ; null : plus rien d'avance. */
  planTrack(id: string | null): void {
    // Téléphone : deux circuits en mémoire au salon (66 → 150 Mo) feraient recharger la page.
    if (this.graphics.mobile) id = null;
    this.planned = id;
    if (this.loading.open) return; // départ en cours : il s'en sert
    if (id === null || this.ahead.id !== this.trackKey(id)) this.ahead.want(null);
  }

  /** Image fixe à l'écran et joueur sans action : une étape de construction, puis plus rien. */
  private buildAhead(): void {
    const id = this.planned;
    if (id === null || this.loading.open || this.loop.idle < AHEAD_IDLE_S || !this.cityReady(id)) return;
    const key = this.trackKey(id);
    if (this.trackCache.has(key)) return;
    this.ahead.want(key);
    try {
      this.ahead.step(AHEAD_FRAME_MS);
    } catch (err) {
      this.planned = null; // le départ réessaiera et montrera l'erreur
      console.warn('Circuit non construit d’avance', err);
    }
  }

  private readonly aheadView: AheadView = {
    screen: null,
    idle: 0,
    busy: false,
    choice: () => {
      const id = this.menus.trackChoice;
      if (id === null || !this.cityReady(id)) return null;
      const key = this.trackKey(id);
      return this.trackEntry(key).steps ? key : null;
    },
    built: (key) => this.isBuilt(key),
    failed: null,
    crowded: false,
  };

  /** Hors ligne : construit la ville choisie pendant que le joueur règle sa course (`menuAhead.ts`), une au plus. */
  private buildChoice(): void {
    if (this.instantStart || this.planned !== null || this.loading.open) return;
    const v = this.aheadView;
    v.screen = this.menus.screen;
    v.idle = this.loop.idle;
    v.busy = this.loop.covered || this.gate.waiting || this.gate.open;
    v.crowded = shouldUseMobile() && this.trackId !== TEST_TRACK;
    const move = aheadMove(v);
    if (move === 'wait') {
      // Circuit prêt et joueur immobile : au tour de ses shaders.
      if (this.aheadShaders && !v.busy && v.idle >= AHEAD_IDLE_S && (!this.ahead.value || this.aheadShaders.next().done)) this.aheadShaders = null;
      return;
    }
    this.aheadShaders = null;
    if (move === 'drop') {
      v.failed = null;
      this.ahead.want(null);
      return;
    }
    if (move === 'clear') {
      // Une seule ville en mémoire : la démo passe sur le circuit d'essai, `setTrack` libère l'ancienne.
      this.ahead.want(null);
      this.demoSwap = this.swapDemo();
      return;
    }
    const key = v.choice();
    this.ahead.want(key);
    try {
      if (this.ahead.step(AHEAD_FRAME_MS) && this.ahead.value) this.aheadShaders = this.shaderSteps(this.ahead.value.root);
    } catch (err) {
      v.failed = key;
      console.warn('Circuit non construit d’avance', err);
    }
  }

  /** Shaders du circuit : le pilote graphique les lie en parallèle pendant que le joueur finit ses réglages. Un matériau par étape. */
  private *shaderSteps(root: THREE.Object3D): Steps<void> {
    optimizeRenderPasses(root);
    const seen = new Set<THREE.Material>();
    const todo: THREE.Mesh[] = [];
    root.traverse((o) => {
      const { material } = o as THREE.Mesh;
      if (!material) return;
      const list = Array.isArray(material) ? material : [material];
      if (list.every((m) => seen.has(m))) return;
      for (const m of list) seen.add(m);
      todo.push(o as THREE.Mesh);
    });
    for (const o of todo) {
      yield;
      this.renderer.compile(o, this.cameraRig.camera, this.scene);
    }
  }

  /** L'attente se verra (circuit à construire, ou appareil lent). Avant toute mesure : oui. */
  private slowStart(id: string): boolean {
    return (this.isBuilt(this.trackKey(id)) ? 0 : this.trackMs) + this.raceMs > LOADING_MIN_MS;
  }

  private isBuilt(key: string): boolean {
    return this.trackCache.has(key) || (this.ahead.id === key && this.ahead.value !== null);
  }

  private cityLabel(id: string): string {
    const base = parseVariantTrackId(id).trackId;
    return this.deps.tracks.find((x) => x.id === base)?.city ?? '';
  }

  /** Affiche l'écran de chargement puis construit le circuit. Faux : départ abandonné entre-temps. */
  private async buildBehind(id: string, still: () => boolean): Promise<boolean> {
    const key = this.trackKey(id);
    const built = this.isBuilt(key);
    this.loading.show(this.cityLabel(id), built ? 'race' : 'track');
    if (!built) {
      await this.loading.painted();
      if (!still()) return false;
      this.ahead.want(key);
      while (!this.ahead.step(LOADING_FRAME_MS)) {
        await new Promise((r) => setTimeout(r, 0)); // Échap, départ en ligne…
        if (!still()) return false;
      }
      this.loading.at('race');
    }
    await this.loading.painted();
    return still();
  }

  /**
   * Départ avec écran de chargement : circuit, course, puis compilation des shaders sans bloquer la page. La course ne
   * démarre qu'ensuite. Vrai une fois lancée ; faux si le joueur y a renoncé ou est parti ailleurs.
   */
  private async enter(id: string, o: StartRaceOptions): Promise<boolean> {
    const entry = ++this.entry;
    const { mode, race } = this;
    const screen = this.menus.screen;
    this.canLeaveEntry = !o.grandPrix;
    try {
      const still = (): boolean => entry === this.entry && this.mode === mode && this.menus.screen === screen && this.race === race && !this.net;
      if (!(await this.buildBehind(id, still))) {
        if (this.planned === null) this.ahead.want(null);
        return false;
      }
      this.canLeaveEntry = false;
      this.lateWarmup = true;
      try {
        this.launchRace(o);
      } finally {
        this.lateWarmup = false;
      }
      const started = this.race;
      const mine = (): boolean => entry === this.entry && this.race === started;
      this.preparing = true;
      try {
        this.loading.at('image');
        const models = this.cast ? [...this.models, ...this.cast.models] : this.models;
        this.raceMs += await warmupShadersAsync(this.renderer, this.scene, this.cameraRig.camera, models, mine);
      } finally {
        if (mine()) {
          this.preparing = false;
          this.lastTime = -1; // le temps du chargement ne compte pas
          this.input.clearEdges();
        }
      }
      if (!mine()) return false;
      await this.firstImage(mine);
      return true;
    } finally {
      if (entry === this.entry) this.loading.hide();
    }
  }

  /** Attend que la boucle ait dessiné la course, pour ne pas découvrir l'image d'avant. */
  private async firstImage(still: () => boolean): Promise<void> {
    const { drawn } = this.frameCount;
    for (let i = 0; i < FIRST_IMAGE_TRIES && still(); i++) {
      await this.loading.painted();
      if (this.frameCount.drawn > drawn) return;
    }
  }

  /** Abandonne le départ en cours. */
  private dropEntry(): void {
    this.entry++;
    this.preparing = this.canLeaveEntry = false;
    this.loading.hide();
  }

  /**
   * En ligne : construit le circuit derrière l'écran de chargement avant `startNetRace`. null : rien à attendre. L'écran
   * reste jusqu'à la première image de la course, ou se ferme si elle n'est finalement pas lancée.
   */
  prepareTrack(id: string): Promise<boolean> | null {
    if (this.instantStart || this.mode !== 'menu' || !this.slowStart(id)) return null;
    this.gate.cancel();
    this.dropEntry();
    const entry = this.entry;
    const run = async (): Promise<boolean> => {
      let ok = false;
      try {
        ok = await this.buildBehind(id, () => entry === this.entry);
      } finally {
        // Après la suite de la promesse, où la session lance la course.
        window.setTimeout(() => {
          const mine = (): boolean => entry === this.entry;
          void (this.net ? this.firstImage(mine) : Promise.resolve()).then(() => mine() && this.loading.hide());
        }, 0);
      }
      return ok;
    };
    return run();
  }

  /** Tests : tout charger d'avance, pour que `startRace` et l'Atelier répondent sans attente. */
  async loadEverything(): Promise<void> {
    await Promise.all([this.loadKit(), battleChunk.load(), this.loadWorkshop(), ...this.deps.tracks.map((x) => x.load?.())]);
  }

  /** Bots et objets : à demander dès que l'écran titre répond ; la démo en cours les adopte. */
  async loadKit(): Promise<void> {
    const had = this.deps.kit.value;
    const kit = await this.deps.kit.load();
    if (!had && this.mode === 'menu') this.race.plug(kit.createBotBrain, kit.createItemSystem);
  }

  /** Attend `parts` puis lance `run`, sauf si le joueur est parti ailleurs entre-temps. */
  private async whenLoaded(parts: readonly Chunk[], label: string, run: () => void | Promise<boolean>): Promise<boolean> {
    const { mode } = this;
    const screen = this.menus.screen;
    const race = this.race;
    const ok = await this.gate.wait(parts, label, () => this.mode === mode && this.menus.screen === screen && this.race === race && !this.net);
    return ok && (await run()) !== false;
  }

  /** Kart du joueur (racer 0). */
  get kart(): Kart {
    return this.race.playerKart;
  }

  /**
   * Onglet ou fenêtre masqués : le navigateur arrête les images, le son est suspendu. Exception : l'hôte en ligne,
   * dont la course continue (minuterie), garde son contexte audio, qui évite au navigateur de ralentir l'onglet.
   */
  private onVisibility = (): void => {
    const hosting = this.mode === 'race' && this.net?.role === 'host';
    this.audio.setHidden(document.hidden && !hosting, document.hidden && hosting);
    if (!document.hidden) this.activity.wake();
  };

  private viewH = window.innerHeight;

  private onResize = (): void => {
    this.viewH = window.innerHeight;
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.cameraRig.resize(window.innerWidth / window.innerHeight);
    this.applySplitLayout();
  };

  private readonly hudRoot: HTMLElement;

  /** Mise en page écran partagé (viewports, HUD par moitié, minimap, qualité) selon `localPlayers`. */
  private applySplitLayout(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const fogFar = this.track.environment?.fogFar ?? 520;
    const sp = this.split;
    const wasSplit = sp.layout !== 'none';
    sp.configure(this.localPlayers, w, h, fogFar * SPLIT_FOG_MULT);
    const layout: SplitLayout = sp.layout;
    if ((layout !== 'none') !== wasSplit) this.applySplitQuality(layout !== 'none');
    this.hud.setViewport(hudInset(layout, 0), layout, sp.rects[0]);
    this.hud2.setViewport(hudInset(layout, 1), layout, sp.rects[Math.min(1, sp.rects.length - 1)]);
    const l2 = this.hud2.layer;
    if (layout !== 'none' && !l2.isConnected) this.hudRoot.insertBefore(l2, this.hud.layer.nextSibling);
    else if (layout === 'none' && l2.isConnected) l2.remove();
    this.hudRoot.classList.toggle('split-h', layout === 'horizontal');
    this.hudRoot.classList.toggle('split-v', layout === 'vertical');
    this.minimap.setSplit(layout !== 'none');
    sp.scaleLods(this.track.root, (layout === 'none' ? 1 : SPLIT_LOD_SCALE) * this.lodQuality);
    if (layout === 'none') {
      this.cameraRig.resize(w / Math.max(1, h));
      this.split.restoreSolo(this.renderer, this.models);
      this.renderer.info.autoReset = true;
    } else this.renderer.info.autoReset = false;
  }

  /** Grand Prix (podium) : repasse en vue solo plein écran (viewport, HUD, caméra). */
  setSoloView(): void {
    this.localPlayers = 1;
    this.input.setPlayerCount(1);
    this.applySplitLayout();
  }

  /** Préréglage « Écran partagé » (DESIGN §12.1) : pixelRatio 1, shadow map 1024 / 80 m, brouillard × 0,75. */
  private applySplitQuality(on: boolean): void {
    const r = this.renderer;
    const sh = this.sun.shadow;
    const sc = sh.camera;
    // Plafond (et non valeur) : la résolution dynamique ne peut plus remonter au-dessus en écran partagé.
    this.graphics.setRatioCap(on ? SPLIT_PIXEL_RATIO : this.mode === 'menu' ? MENU_PIXEL_RATIO : Infinity);
    r.setSize(window.innerWidth, window.innerHeight);
    const half = on ? SPLIT_SHADOW_HALF : SHADOW_HALF;
    this.graphics.setShadowCap(on ? SPLIT_SHADOW_MAP : Infinity);
    sc.left = sc.bottom = -half;
    sc.right = sc.top = half;
    sc.updateProjectionMatrix();
    if (on && this.scene.fog instanceof THREE.Fog) {
      const env = this.track.environment;
      this.scene.fog.far = (env?.fogFar ?? this.scene.fog.far) * SPLIT_FOG_MULT;
      this.scene.fog.near = Math.min(this.scene.fog.near, this.scene.fog.far * 0.5);
    } else if (!on) this.applyEnvironment();
  }

  /** Mise en page courante de l'écran partagé. */
  get splitLayout(): SplitLayout {
    return this.split.layout;
  }

  /** Joueurs locaux (J1, J2) : kart, concurrent, caméra, viewport. */
  get players(): LocalPlayerInfo[] {
    const out: LocalPlayerInfo[] = [];
    const n = this.mode === 'race' ? this.localPlayers : 1;
    for (let p = 0; p < n; p++) {
      out.push({
        index: p,
        racerId: p,
        kart: this.race.karts[p],
        racer: this.race.racers[p],
        camera: this.split.rigs[p].camera,
        viewport: this.split.rects[Math.min(p, this.split.rects.length - 1)],
      });
    }
    return out;
  }

  /** Données jetées après l'envoi à la carte graphique (`trackMemory.ts`), et de quoi les refaire. */
  private readonly trackCopies = new WeakMap<TrackData, { list: Freeable; build: () => Steps<TrackData> }>();

  /**
   * Contexte graphique rendu après une perte : les circuits gardés d'avance sont oubliés, le circuit affiché est
   * reconstruit pour rendre à la carte graphique les données jetées. Faux : il faut recharger la page.
   */
  restoreTrack(): boolean {
    this.kartBatch?.restore();
    trimFaceAtlases();
    this.ahead.want(null);
    this.forgetTracks(1);
    const copy = this.trackCopies.get(this.track);
    if (!copy) return true; // arène : rien n'a été jeté
    try {
      const fresh = runSteps(copy.build());
      const ok = refill(copy.list, freeable(fresh.root));
      releaseTrack(fresh.root, [this.scene]);
      return ok;
    } catch {
      return false;
    }
  }

  private loadTrack(id: string): TrackData {
    const cached = this.trackCache.get(id);
    if (cached) {
      this.trackCache.delete(id); // le plus récent passe en dernier
      this.trackCache.set(id, cached);
      return cached;
    }
    const key = this.trackKey(id);
    const tr = this.ahead.take(key) ?? runSteps(this.buildSteps(key));
    this.trackCache.set(key, tr);
    this.trackId = key;
    return tr;
  }

  /** Circuit livré correspondant à `id`, à défaut le premier disponible. */
  private trackEntry(id: string): TrackProvider {
    const base = parseVariantTrackId(id).trackId;
    const entry = this.deps.tracks.find((t) => t.id === base && t.create) ?? this.deps.tracks.find((t) => t.create);
    if (!entry) throw new Error('Aucun circuit disponible');
    return entry;
  }

  /** Clé du cache : identifiant composite `lyon:mirror` → circuit `lyon`, variante `mirror`. */
  private trackKey(id: string): string {
    const pv = parseVariantTrackId(id);
    const entry = this.trackEntry(id);
    return entry.id === pv.trackId ? variantTrackId(entry.id, pv.variant) : entry.id;
  }

  /** Construit le circuit `key`, sans rien changer à celui qui est affiché. */
  private *buildSteps(key: string): Steps<TrackData> {
    const entry = this.trackEntry(key);
    const build = function* (): Steps<TrackData> {
      const o = key === entry.id ? undefined : { variant: parseVariantTrackId(key).variant };
      const t = entry.steps ? yield* entry.steps(o) : entry.create!(o);
      yield;
      // Perf : un matériau partagé entre variantes de shader (Mesh / InstancedMesh…) change de programme à chaque draw.
      splitSharedMaterials(t.root);
      yield;
      if (shouldUseMobile()) shrinkTextures(t.root);
      return t;
    };
    const whole = function* (): Steps<{ tr: TrackData; list: Freeable }> {
      const tr = yield* build();
      yield;
      return { tr, list: freeAfterUpload(tr.root) };
    };
    // Durée de calcul seule : au menu, les étapes s'étalent sur des dizaines d'images.
    const { tr, list } = yield* timedSteps(whole(), (ms) => {
      if (key !== TEST_TRACK) this.trackMs = ms;
    });
    this.trackCopies.set(tr, { list, build });
    return tr;
  }

  /** En ligne (src/net) : durée et intervalle visé de chaque image de course. */
  onNetFrame: ((ms: number, budgetMs: number) => void) | null = null;

  /** Mode Fluide (en ligne) : décor allégé du circuit courant, brouillard rapproché, passe d'ombres suspendue. */
  private fluidDecor: FluidDecor | null = null;
  private fluidFog = 1;
  private readonly shadowPause = new ShadowPause();

  /** Brouillard du circuit, rapproché en écran partagé et en mode Fluide. */
  private applyFog(): void {
    const fog = this.scene.fog;
    if (!(fog instanceof THREE.Fog)) return;
    const env = this.track.environment;
    const near = env?.fogNear ?? 120;
    const far = env?.fogFar ?? 520;
    const split = this.split.layout !== 'none';
    fog.far = far * (split ? SPLIT_FOG_MULT : 1);
    if (this.fluidFog < 1) fog.far = Math.min(fog.far, Math.max(FLUID_FOG_MIN, fog.far * this.fluidFog));
    fog.near = split ? Math.min(near, fog.far * 0.5) : this.fluidFog < 1 ? Math.min(near, fog.far * 0.4) : near;
  }

  /** Libère les circuits joués il y a le plus longtemps (`trackMemory.ts`). */
  private forgetTracks(keep = shouldUseMobile() ? TRACKS_KEPT_MOBILE : TRACKS_KEPT): void {
    for (const key of staleTracks(this.trackCache, keep, this.track)) {
      const old = this.trackCache.get(key);
      this.trackCache.delete(key);
      if (!old) continue;
      const alive: THREE.Object3D[] = [this.scene];
      for (const t of this.trackCache.values()) alive.push(t.root);
      if (this.ahead.value) alive.push(this.ahead.value.root);
      releaseTrack(old.root, alive);
      this.minimap.forget(old);
      if (old === this.battleArena) this.battleArena = null;
    }
  }

  /** Finitions du rendu (`Quality.finish`). */
  private finish = false;

  private applyEnvironment(): void {
    const env = this.track.environment ?? { skyColor: 0x9fd4ff, fogColor: 0xbfe3ff, fogNear: 120, fogFar: 520 };
    this.scene.background = new THREE.Color(env.skyColor);
    this.scene.fog = new THREE.Fog(env.fogColor, env.fogNear, env.fogFar);
    if (this.fluidFog < 1) this.applyFog();
    // Variantes (agent-track-artist) : éclairage du circuit (nuit, pluie), sinon valeurs par défaut.
    const l = env.light;
    this.sun.color.setHex(l ? l.sunColor : 0xfff3dc);
    this.sun.intensity = l ? l.sunIntensity : 2.6;
    this.hemi.groundColor.setHex(l ? l.hemiGround : 0x5b6b45);
    applySkyLight(this.trackId, this.track.environment, this.finish, this.hemi);
  }

  private setTrack(id: string): void {
    if (id === this.trackId && this.trackCache.has(id)) return;
    const next = this.loadTrack(id);
    if (next === this.track) return;
    this.scene.remove(this.track.root);
    const tier = this.graphics.fluidTier;
    this.fluidDecor?.setTier(0); // rend au circuit gardé en mémoire tout son décor
    this.fluidDecor = tier > 0 ? new FluidDecor(next.root) : null;
    this.fluidDecor?.setTier(tier);
    this.track = next;
    this.trackId = id;
    this.scene.add(next.root);
    this.forgetTracks();
    this.applyEnvironment();
    this.split.scaleLods(next.root, (this.split.layout === 'none' ? 1 : SPLIT_LOD_SCALE) * this.lodQuality);
  }

  /** Course de démonstration derrière les menus. */
  private buildDemo(): void {
    this.buildRace({ playerCharacterId: 'philippe', difficulty: '100cc', demo: true, skipCountdown: true, seed: 42 });
  }

  /** La même sur le circuit d'essai, en trois images : 0,1 s chacune au lieu de 0,4 s d'un bloc sur un téléphone lent. */
  private *swapDemo(): Steps<void> {
    this.setTrack(TEST_TRACK);
    yield;
    this.lateWarmup = true;
    try {
      this.buildDemo();
    } finally {
      this.lateWarmup = false;
    }
    yield;
    warmupShaders(this.renderer, this.scene, this.cameraRig.camera, this.models);
  }

  /** (Re)crée la course et ses visuels. */
  /**
   * Vol plané : abonne un consommateur aux événements `open`, `close`, `land`, `ring`, `crash` de tous les karts
   * (l'événement est réutilisé : ne pas le conserver). Renvoie la fonction de désabonnement.
   */
  onGlide(fn: GlideListener): () => void {
    return this.glideEvents.on(fn);
  }

  /** Conjugaison : lecture à voix haute choisie au menu, dernière question lue. */
  private readQuestions = false;
  private readQuestion: Question | null = null;

  /** Lit la question qui vient de s'afficher. */
  private readConjugaison(): void {
    const m = this.race.conjugaison;
    if (!m || !m.visible || m.question === this.readQuestion) return;
    this.readQuestion = m.question;
    if (m.question) this.audio.voice.readAloud(spokenQuestion(m.question));
  }

  /** Conjugaison : résultat d'un portique (la voix se tait) et arrivée (record du niveau). */
  private onConjugaisonEvent(e: GameEvent): void {
    const m = this.race.conjugaison;
    if (!m || e.racerId !== 0) return;
    if (e.type === 'conjugaison' && e.conj !== 'question' && this.readQuestions) this.audio.voice.stop();
    if (e.type === 'finish') this.hud.conjRecord = saveConjRecord(m.level, m.correct, m.history.length, m.bestStreak);
  }

  private buildRace(opts: RaceOptions, itemFactory?: ItemSystemFactory): void {
    const t0 = performance.now();
    this.demoSwap = null;
    if (!opts.rules) this.endBattle();
    this.camFollow[0] = 0;
    this.camFollow[1] = 1;
    // Toute course reconstruite abandonne la précédente : ses records non encore enregistrés sont perdus.
    this.recordSession?.abandon();
    this.recordSession = null;
    this.raceStats.begin();
    this.ghosts.end();
    this.leaveReplayModes();
    this.replay.bind(REPLAY_MAX_KARTS);
    this.ttResultsHtml = '';
    this.hud.suppressResults = false;
    if (this.race) {
      this.race.dispose();
      for (const m of this.models) m.dispose();
      for (const b of this.bubbles) b.dispose();
      this.cast?.dispose();
    }
    this.cast = opts.relais ? new RelaisCast() : null;
    this.crew = opts.relais?.crew ? new RelaisCrew() : null;
    this.race = new RaceManager(this.scene, this.track, opts, {
      createBotBrain: opts.rules && this.battle ? this.battle.botFactory : this.deps.kit.value?.createBotBrain,
      createItemSystem: itemFactory ?? this.deps.kit.value?.createItemSystem,
    });
    this.coinView?.dispose();
    this.coinView = new CoinRenderer(this.race.coins);
    this.scene.add(this.coinView.mesh);
    this.airRingView?.dispose();
    this.airRingView = this.track.airRings?.length ? new AirRingRenderer(this.track.airRings) : null;
    if (this.airRingView) this.scene.add(this.airRingView.mesh);
    this.gateView?.dispose();
    this.gateView = this.race.conjugaison ? new GateRenderer(this.race.conjugaison, this.track) : null;
    if (this.gateView) this.scene.add(this.gateView.root);
    this.audio.voice.quiet = this.race.conjugaison !== null;
    this.audio.voice.muted = (id) => suitcaseCode(this.race.track, id) !== 0;
    this.readQuestions = this.race.conjugaison !== null && loadConj().read;
    this.readQuestion = null;
    this.glideEvents.bind(this.race.karts);
    this.models = [];
    this.cheered.length = 0;
    this.tags = [];
    this.bubbles = [];
    this.prevRanks = [];
    this.lastBubbleAt = [];
    this.fx = [];
    this.renderPos = [];
    this.tagHidden = [];
    this.powerBoost = [];
    const sp = signaturePower(this.race.player.character);
    this.telegraph.setSignature(opts.demo ? undefined : sp.telegraph, FAMILY_COLORS[sp.family]);
    const sp2 = this.race.player.relais && signaturePower(this.race.player.relais.drivers[1]);
    if (sp2) this.telegraph.setSpare(sp2.telegraph, FAMILY_COLORS[sp2.family]);
    for (const r of this.race.racers) {
      if (this.cast && r.relais) {
        const c = r.relais.drivers[1];
        const look = { model: new KartModel(c, { outline: r.isPlayer }), tag: r.isPlayer ? null : new NameTag(c, {}), bubble: new SpeechBubble() };
        if (this.track.environment?.headlights) attachHeadlights(look.model.root);
        if (look.tag) look.model.root.add(look.tag.sprite);
        look.model.root.add(look.bubble.sprite);
        this.scene.add(look.model.root);
        this.cast.add(look);
      }
      const m = new KartModel(r.character, { outline: r.isPlayer && !opts.demo, team: r.team });
      if (this.track.environment?.headlights) attachHeadlights(m.root); // Variantes (agent-track-artist) : nuit
      // Écran partagé : tout le monde a une étiquette (celle d'un joueur est masquée dans SA vue seulement).
      // Plusieurs humains (écran partagé / en ligne) : pseudo + 👤 à la couleur du joueur ; bots : 🤖 discret.
      const multi = this.race.humanIds.length > 1 && !opts.demo;
      const tag =
        r.id === 0 && this.localPlayers < 2
          ? null
          : new NameTag(r.character, {
              human: multi && r.isPlayer && r.displayName ? { name: playerName(r.displayName), color: r.displayColor ?? '#fff' } : undefined,
              bot: multi && !r.isPlayer,
              team: r.team,
            });
      if (tag) m.root.add(tag.sprite);
      const bubble = new SpeechBubble();
      m.root.add(bubble.sprite);
      this.bubbles.push(bubble);
      this.prevRanks.push(r.rank);
      this.lastBubbleAt.push(-1e9);
      this.scene.add(m.root);
      this.models.push(m);
      this.tags.push(tag);
      const fx = new KartFx();
      fx.sync(this.race.karts[r.id]);
      this.fx.push(fx);
      this.renderPos.push(new THREE.Vector3().copy(this.race.karts[r.id].position));
      this.tagHidden.push(false);
      this.powerBoost.push(false);
    }
    // Après les karts : le lot recopie leurs matrices une fois à jour.
    this.kartBatch?.dispose();
    const models = this.cast ? [...this.models, ...this.cast.models] : this.models;
    this.kartBatch = new KartBatch(this.scene, models, this.cast ? [...this.tags, ...this.cast.tags] : this.tags, this.statusIcons, true);
    this.kartBatch.setContact(this.finish);
    this.emptyPools?.release();
    this.emptyPools = new EmptyPools(this.scene, this.track.root);
    this.effectBatch?.dispose();
    const items = this.scene.getObjectByName('items');
    this.effectBatch = items ? new EffectBatch(items, this.renderer) : null;
    this.cameraRig.attach(this.race.playerKart);
    if (this.localPlayers > 1) this.split.rigs[1].attach(this.race.karts[1]);
    this.split.reset(this.race.karts.length);
    this.hud.bind(this.race, this.localPlayers, this.crew !== null);
    this.haptics.bind(this.race, opts.demo ? 0 : this.localPlayers, this.crew);
    if (this.localPlayers > 1) this.hud2.bind(this.race, this.localPlayers);
    // Touches affichées (bandeau de signature, fiche « Pouvoir ») : celles de chaque joueur en écran partagé.
    this.applyKeyLabels();
    this.applySplitLayout();
    this.graphics.setRatioCap(opts.demo ? MENU_PIXEL_RATIO : this.split.layout !== 'none' ? SPLIT_PIXEL_RATIO : Infinity);
    this.minimap.bind(this.race, this.track, { trackId: this.trackId, localHumans: opts.demo ? 1 : this.localPlayers });
    this.acc = 0;

    // Audio : moteurs des bots (positions = visuels interpolés) + compteurs du joueur
    this.botEngines = [];
    for (let i = 1; i < this.race.karts.length; i++) {
      // J2 (écran partagé) : son moteur suit l'écouteur (pas de panoramique contradictoire avec J1).
      const pos = i === 1 && this.localPlayers > 1 ? this.p2EnginePos : this.renderPos[i];
      this.botEngines.push({ position: pos, speed: 0, maxSpeed: this.race.karts[i].vmax });
    }
    if (this.localPlayers > 1) {
      const k2 = this.race.karts[1];
      const s2 = this.snd2;
      s2.wall = k2.wallHitCount;
      s2.landing = k2.landingCount;
      s2.mini = k2.miniTurboCount;
      s2.trick = k2.trickStartCount;
      s2.airPeak = 0;
      s2.prevSpeed = 0;
    }
    this.audio.setBotEngines(this.botEngines);
    const pk = this.race.playerKart;
    this.sndWall = pk.wallHitCount;
    this.sndLanding = pk.landingCount;
    this.sndMiniTurbo = pk.miniTurboCount;
    this.sndTrick = pk.trickStartCount;
    this.sndAirPeak = 0;
    this.sndPrevSpeed = 0;
    this.sndRoulette = false;
    this.sndFinalLap = false;
    this.sndResults = false;
    // Perf : passes de rendu sans re-sélection de programme par draw (DoubleSide transparent, ombres instanciées),
    // puis préchauffage des shaders (objets masqués, karts estompés) → pas de saccade à la 1re apparition.
    optimizeRenderPasses(this.scene);
    cullShadowInstances(this.scene);
    if (!this.lateWarmup) warmupShaders(this.renderer, this.scene, this.cameraRig.camera, models);
    // Mémoire : les visages de la course sont dans leur texture commune, l'aperçu des menus est fermé.
    trimFaceAtlases();
    if (opts.demo) return;
    this.preview.sleep();
    this.raceMs = performance.now() - t0;
  }

  private sfx(type: AudioEventType, level?: number): void {
    _audioEvt.type = type;
    _audioEvt.level = level;
    this.audio.onEvent(_audioEvt);
  }

  /**
   * Lance une course (menus, `__game.startRace`, Rejouer). Immédiat si la ville et le mode sont déjà chargés ; sinon
   * renvoie une promesse : vrai une fois la course lancée, faux en cas d'échec ou si le joueur est parti ailleurs.
   */
  startRace(o: StartRaceOptions = {}): void | Promise<boolean> {
    const battle = o.mode === 'battle';
    const id = battle ? 'test' : (o.timeTrial?.friendGhost?.trackId ?? o.trackId ?? this.trackId);
    const parts = this.missing(id);
    if (battle && !battleChunk.value) parts.push({ loaded: false, load: () => battleChunk.load() });
    if (parts.length > 0) return this.whenLoaded(parts, this.loadingText(id), () => this.startRace(o));
    this.gate.cancel();
    this.dropEntry();
    if (battle) {
      this.checkBattery();
      this.startBattle(o);
      return;
    }
    const key = o.timeTrial?.friendGhost || !o.trackId ? id : variantTrackId(id, o.variant);
    if (!this.instantStart && !o.tutorial && this.slowStart(key)) return this.enter(key, o);
    this.launchRace(o);
  }

  /** Construit et lance la course, d'une traite (tout est déjà téléchargé). */
  private launchRace(o: StartRaceOptions): void {
    this.checkBattery();
    if (!o.grandPrix) this.gp.detach();
    if (!o.tutorial) this.tutorial.stop();
    const tt = o.timeTrial ?? null;
    if (tt) o = { ...o, players: 1, bots: 0, laps: TT_LAPS, difficulty: TT_DIFFICULTY, trackId: tt.friendGhost?.trackId ?? o.trackId };
    const teams = o.mode === 'teams';
    const relais = o.mode === 'relais';
    const conj = o.mode === 'conjugaison' ? { level: o.level ?? 'ce2' } : undefined;
    if (conj) o = { ...o, players: 1, difficulty: o.difficulty ?? CONJ_DIFFICULTY[conj.level] };
    if (o.trackId) this.setTrack(variantTrackId(o.trackId, o.variant));
    this.ahead.want(null); // ville déjà en mémoire : celle préparée d'avance pour un autre choix ne sert plus
    const p1 = o.characterId ?? 'philippe';
    const duo = (o.players ?? 1) >= 2;
    const p2 = duo && !relais ? (o.characterId2 && o.characterId2 !== p1 ? o.characterId2 : CHARACTERS.find((c) => drawable(c) && c.id !== p1)?.id) : undefined;
    const opts: RaceOptions = {
      playerCharacterId: p1,
      difficulty: o.difficulty ?? '150cc',
      skipCountdown: o.skipCountdown ?? false,
      bots: o.bots,
      laps: o.laps,
      seed: Math.floor(Math.random() * 1e9),
      coPlayerCharacterIds: p2 ? [p2] : undefined,
      opponentIds: o.opponentIds,
      botSpeedMult: o.botSpeedMult,
      teams: teams ? (p2 ? [o.team ?? 'auto', o.team2 ?? 'auto'] : [o.team ?? 'auto']) : undefined,
      relais: relais ? { partnerId: o.characterId2 ?? '', crew: duo } : undefined,
      conjugaison: conj,
      noGamble: o.tutorial,
      fusion: true,
      fallMode: o.fall,
      timeTrial: tt !== null,
      // Fermés dès qu'un joueur local a la conduite aidée : elle le mènerait droit dans le piège.
      hardShortcuts: conj || o.tutorial || isAssisted(0) || (duo && isAssisted(1)) ? false : undefined,
    };
    this.localPlayers = p2 ? 2 : 1;
    this.input.setPlayerCount(duo ? 2 : 1); // relais à deux : une seule vue, deux commandes
    this.hud2.showRace(this.localPlayers > 1);
    this.lastRaceOpts = opts;
    this.buildRace(opts, tt ? this.ghosts.itemFactory() : undefined);
    if (o.tutorial) {
      // Tutoriel : hors records / fantômes / tableau final.
      this.hud.suppressResults = true;
      this.hud.setLapRecord(null);
      this.assists.reset();
    } else {
      this.ghosts.begin(this.scene, this.race, this.trackId, tt, this.localPlayers === 1 && !teams && !relais && !conj, this.hud);
      this.beginRecords(this.localPlayers, !teams && !relais && !conj);
    }
    this.mode = 'race';
    this.started = true;
    this.paused = false;
    this.closeSettings();
    this.hud.showPause(false);
    this.hud.showRace(true);
    this.minimap.setRaceActive(true);
    if (o.announce) this.hud.toast(o.announce);
    this.menus.show(null);
    this.input.clearEdges();
    this.audio.setPaused(false);
    this.audio.playMusic(this.trackId); // variante comprise : chaque fête a son thème
    this.audio.voice.setContext({ playerId: 0, racers: this.race.racers });
    if (!o.tutorial) this.trackRaceStart(tt ? 'timetrial' : teams ? 'teams' : relais ? 'relais' : conj ? 'conjugaison' : o.grandPrix ? 'gp' : this.localPlayers > 1 ? 'split' : 'solo');
    this.hud.setNextTrack(!o.tutorial && hasNextTrack(this.playMode) && this.nextTrack !== null);
  }

  /** Course du tutoriel : entraînement seul sur le circuit d'essai, ou mini-course d'un tour contre 3 bots lents. */
  private startTutorialRace(final: boolean): void {
    this.startRace({
      tutorial: true,
      characterId: this.menus.selection.characterId,
      trackId: 'test',
      skipCountdown: !final,
      bots: final ? TUTORIAL_RACE_BOTS : 0,
      laps: final ? TUTORIAL_RACE_LAPS : TUTORIAL_PRACTICE_LAPS,
      difficulty: final ? TUTORIAL_RACE_DIFFICULTY : TUTORIAL_PRACTICE_DIFFICULTY,
      botSpeedMult: final ? TUTORIAL_BOT_SPEED_MULT : undefined,
    });
  }

  /** Mesure d'audience : événement `race_start` (aucune donnée personnelle). */
  private trackRaceStart(mode: PlayMode): void {
    this.playMode = mode;
    if (this.menus.dismissTutorialPrompt() && getTutorialMark() === null) setTutorialMark('later');
    const r = this.race;
    const { trackId, variant } = parseVariantTrackId(this.trackId);
    track('race_start', { track: trackId, variant, laps: r.laps, difficulty: r.difficulty, mode, character: r.racers[0]?.character.custom ? 'perso' : (r.racers[0]?.character.id ?? '') });
  }

  restartRace(): void {
    if (this.tutorial.active) {
      this.tutorial.restartStep();
      return;
    }
    const o = this.lastRaceOpts;
    if (!o) return;
    if (o.rules) {
      this.startRace({
        mode: 'battle',
        characterId: o.playerCharacterId,
        difficulty: o.difficulty,
        bots: o.bots,
        players: o.coPlayerCharacterIds && o.coPlayerCharacterIds.length > 0 ? 2 : 1,
        characterId2: o.coPlayerCharacterIds?.[0],
      });
      return;
    }
    const tt = this.ghosts.ttStart;
    if (tt) {
      this.startRace({ characterId: o.playerCharacterId, trackId: this.trackId, timeTrial: tt });
      return;
    }
    this.startRace({
      characterId: o.playerCharacterId,
      difficulty: o.difficulty,
      skipCountdown: false,
      bots: o.bots,
      laps: o.laps,
      trackId: this.trackId,
      players: o.coPlayerCharacterIds && o.coPlayerCharacterIds.length > 0 ? 2 : 1,
      characterId2: o.coPlayerCharacterIds?.[0],
      opponentIds: o.opponentIds,
      grandPrix: this.gp.racing,
      fall: o.fallMode,
      // « Nouveau scrutin » : mêmes camps qu'au départ (un « Peu importe » garde celui qu'il a reçu), bots et graine retirés au sort.
      ...(o.teams ? { mode: 'teams' as const, team: this.race.startTeams[0], team2: this.race.startTeams[1] } : {}),
      // « Nouveau relais » : mêmes pilotes dans le même ordre, nouveaux duos adverses.
      ...(o.relais ? { mode: 'relais' as const, characterId2: this.race.player.relais?.drivers[1].id, players: o.relais.crew ? 2 : 1 } : {}),
      ...(o.conjugaison ? { mode: 'conjugaison' as const, level: o.conjugaison.level } : {}),
    });
  }

  private get nextTrack(): string | null {
    return nextTrackId(this.deps.tracks, parseVariantTrackId(this.trackId).trackId);
  }

  /** « Circuit suivant » : mêmes pilotes, même difficulté, même nombre de tours, circuit normal suivant du menu. */
  private nextRace(): void {
    const o = this.lastRaceOpts;
    const trackId = this.nextTrack;
    if (!o || !trackId) return;
    this.startRace({
      characterId: o.playerCharacterId,
      characterId2: o.coPlayerCharacterIds?.[0],
      players: this.localPlayers > 1 ? 2 : 1,
      difficulty: o.difficulty,
      laps: this.race.laps,
      bots: o.bots,
      trackId,
    });
  }

  /** Sortie du tableau final. Coalitions et Relais : « Changer de pilote » ouvre le choix du pilote, « Menu » celui du mode. Conjugaison : « Changer de niveau » ouvre l'écran du circuit et du niveau. */
  private leaveResults(c: ResultsChoice): void {
    const own = this.race.teams || this.race.relais;
    const level = this.race.conjugaison?.level;
    const duo = this.localPlayers > 1 || this.crew !== null;
    const picks = duo || this.race.relais;
    this.toMenu();
    if (level) {
      if (c === 'menu') this.menus.show('play');
      else this.menus.openConjugaison(level);
      return;
    }
    if (!own) return;
    if (c === 'menu') this.menus.show(duo ? 'party' : 'play');
    else if (picks) this.menus.restartDrivers();
  }

  /**
   * En ligne (src/net) — lance une course décrite par `opts` (humains distants = coPlayerCharacterIds) et
   * branche le pilote réseau créé par `makeDriver` (hôte : simule ; client : prédit/interpole). `localPlayers` = 2 :
   * deux joueurs sur ce poste (karts locaux 0 et 1), écran partagé comme hors ligne (touches J1/J2, manettes 1 et 2).
   */
  startNetRace(opts: RaceOptions, trackId: string, makeDriver: (race: RaceManager) => NetRaceDriver, localPlayers = 1, records = true): void {
    this.gate.cancel();
    this.preparing = false;
    this.gp.detach();
    this.tutorial.stop();
    this.disposeNet();
    this.checkBattery();
    this.graphics.setOnline(true); // avant le circuit : ses matériaux sont compilés une seule fois
    this.setTrack(trackId);
    const n = Math.max(1, Math.min(2, Math.floor(localPlayers), 1 + (opts.coPlayerCharacterIds?.length ?? 0)));
    this.localPlayers = n;
    this.input.setPlayerCount(n);
    this.hud2.showRace(n > 1);
    opts = { ...opts, hardShortcuts: HARD_ONLINE };
    this.lastRaceOpts = opts;
    this.buildRace(opts);
    this.beginRecords(n, records && !this.race.teams);
    this.net = makeDriver(this.race);
    this.hud.setResultsOnline(this.net.role);
    this.mode = 'race';
    this.started = true;
    this.paused = false;
    this.closeSettings();
    this.hud.showPause(false);
    this.hud.hideResults();
    this.hud.showRace(true);
    this.minimap.setRaceActive(true);
    this.menus.show(null);
    this.input.clearEdges();
    this.audio.setPaused(false);
    this.audio.playMusic(this.trackId); // variante comprise : chaque fête a son thème
    this.audio.voice.setContext({ playerId: 0, racers: this.race.racers });
    this.trackRaceStart('online');
    track('online_race_start', { players: 1 + (opts.coPlayerCharacterIds?.length ?? 0) });
  }

  /** Mode Bataille « Débat télévisé » (src/battle) : arène Plateau TV, ballons, bots bataille ; 2 joueurs possibles. */
  private startBattle(o: StartRaceOptions): void {
    this.gp.detach();
    this.tutorial.stop();
    this.disposeNet();
    const { BattleMode, createArena } = battleChunk.value!; // chargé par `startRace`
    if (!this.battleArena) {
      const a = createArena();
      splitSharedMaterials(a.root);
      this.trackCache.set(ARENA_ID, a);
      this.battleArena = a;
    }
    this.battle?.dispose();
    const battle = new BattleMode({
      hudRoot: this.hudRoot,
      scene: this.scene,
      arena: this.battleArena,
      onPop: (id, at) => {
        if (this.race.isHuman(id) || at.distanceToSquared(this.cameraRig.camera.position) < FX_FAR * FX_FAR)
          this.particles.burstAt(at, 16, this.race.racers[id]?.character.colors.body ?? 0xffffff, 5);
      },
    });
    battle.onResultsChoice = (c) => (c === 'replay' ? this.restartRace() : this.toMenu());
    this.battle = battle;
    this.setTrack(ARENA_ID);
    const p1 = o.characterId ?? 'philippe';
    const duo = (o.players ?? 1) >= 2;
    const p2 = duo ? (o.characterId2 && o.characterId2 !== p1 ? o.characterId2 : CHARACTERS.find((c) => drawable(c) && c.id !== p1)?.id) : undefined;
    const opts: RaceOptions = {
      playerCharacterId: p1,
      difficulty: o.difficulty ?? '150cc',
      skipCountdown: o.skipCountdown ?? false,
      bots: o.bots,
      laps: BATTLE_FAKE_LAPS,
      seed: Math.floor(Math.random() * 1e9),
      coPlayerCharacterIds: p2 ? [p2] : undefined,
      rules: battle.rules,
    };
    this.localPlayers = p2 ? 2 : 1;
    this.input.setPlayerCount(this.localPlayers);
    this.hud2.showRace(this.localPlayers > 1);
    this.lastRaceOpts = opts;
    this.buildRace(opts);
    battle.bind(this.race, this.localPlayers);
    this.mode = 'race';
    this.trackRaceStart('battle');
    this.started = true;
    this.paused = false;
    this.closeSettings();
    this.hud.showPause(false);
    this.hud.showRace(true);
    this.minimap.setRaceActive(false);
    this.menus.show(null);
    this.input.clearEdges();
    this.audio.setPaused(false);
    this.audio.playMusic('campaign');
    this.audio.voice.setContext({ playerId: 0, racers: this.race.racers });
  }

  /** Quitte le mode Bataille (HUD, ballons) et l'arène. */
  private endBattle(): void {
    if (this.battle) {
      this.battle.dispose();
      this.battle = null;
    }
    if (this.trackId === ARENA_ID) this.setTrack(this.deps.tracks.find((t) => t.create)?.id ?? 'test');
  }

  /** Records : suivi des `humans` premiers concurrents (humains locaux) + record du tour sous le chrono. */
  /** Accessibilité : input du joueur local `i` après aides (direction, drift auto) ; brut en démo, bataille, autopilote. */
  private assistInput(i: number, raw: KartInput): KartInput {
    const race = this.race;
    if (this.mode !== 'race' || this.battle || race.isAutopilot(i)) return raw;
    const k = race.karts[i];
    return k ? this.assists.apply(i, raw, k, getA11yPrefs().players[i], FIXED_DT) : raw;
  }

  /** Relais à deux : les deux entrées n'en font qu'une, avec les aides de celui qui conduit. */
  private crewInput(crew: RelaisCrew, a: KartInput, b: KartInput): KartInput {
    const race = this.race;
    const active = race.player.relais?.active ?? 0;
    const was = crew.driver;
    const held = crew.holder;
    const zone = race.handoffOf(0)?.zone ?? false;
    const raw = crew.combine(a, b, active, zone, FIXED_DT, this.input.autoGasOn(active));
    if (crew.blocked) this.hud.relais?.blocked();
    if (crew.driver !== was || crew.holder !== held) this.applyKeyLabels();
    if (race.isAutopilot(0)) return raw;
    return this.assists.apply(crew.driver, raw, race.karts[0], getA11yPrefs().players[crew.driver], FIXED_DT);
  }

  /** `keep` faux (Coalitions, Relais, Conjugaison) : aides signalées, mais aucun record lu ni écrit (DESIGN §17.9). */
  private beginRecords(humans: number, keep = true): void {
    const race = this.race;
    const list: { racerId: number; characterId: string; assisted?: boolean }[] = [];
    this.assists.reset();
    for (let i = 0; i < humans && i < race.racers.length; i++) {
      // Accessibilité : humain local avec aide → icône à côté du nom + records marqués « assisté ».
      race.assisted[i] = isAssisted(i) || (this.crew !== null && isAssisted(1));
      list.push({ racerId: i, characterId: race.racers[i].character.id, assisted: race.assisted[i] });
    }
    if (!keep) {
      this.hud.setLapRecord(null);
      this.hud2.setLapRecord(null);
      return;
    }
    this.recordSession = new RaceRecordSession(this.records, { trackId: this.trackId, difficulty: this.ghosts.timeTrial ? TT_RECORD_CATEGORY : race.difficulty, laps: race.laps, humans: list });
    const rec = this.recordSession.currentLapRecord;
    this.hud.setLapRecord(rec);
    this.hud2.setLapRecord(rec);
  }

  /** Records : tour bouclé / arrivée d'un humain local (événements `lap` / `finish`). */
  /** Mesure d'audience : arrivée du joueur 1 (`race_finish`, une fois par course ; la bataille a `battle_finish`). */
  private trackRaceFinish(): void {
    if (this.battle) return;
    const r = this.race.racers[0];
    if (!r) return;
    track('race_finish', { track: parseVariantTrackId(this.trackId).trackId, position: r.rank, time_s: Math.round(r.finishTime), mode: this.playMode });
  }

  /** Coup d'État accompli : ni le tour en cours ni le temps de course des deux karts ne valent un record ; la musique suit le tour du joueur. */
  private onSwapEvent(e: GameEvent): void {
    this.recordSession?.swapped(e.racerId);
    if (e.targetId !== undefined) this.recordSession?.swapped(e.targetId);
    if (this.sndFinalLap && this.race.player.lap < this.race.laps) {
      this.sndFinalLap = false;
      this.audio.setFinalLap(false);
    }
  }

  private onRecordEvent(e: GameEvent): void {
    const s = this.recordSession;
    const race = this.race;
    const id = e.racerId;
    if (!s || !s.counts(id)) return;
    const client = this.net?.role === 'client';
    const res = s.lap(id, race.raceTime, client ? undefined : race.lastLapOf(id));
    const hud = id === 1 && this.localPlayers > 1 ? this.hud2 : this.hud;
    if (res) {
      // Fête : temps d'avant la course battu, ou podium à l'arrivée ; sinon l'écart du tour suffit.
      const party = res.newRecord && celebratesRecord(s.startLapRecord, e.type === 'finish' ? race.racers[id].rank : Infinity);
      hud.showLapResult(res.lapTime, res.delta, party);
      const rec = s.currentLapRecord;
      this.hud.setLapRecord(rec);
      this.hud2.setLapRecord(rec);
      if (party && res.delta !== null) this.audio.voice.sayText?.('announcer', tFrench('game.newLap'), { kind: 'announce:record', priority: 4, lang: 'fr-FR', subtitle: t('game.newLap') });
    }
    if (e.type === 'finish') {
      const r = race.racers[id];
      const fin = s.finish(id, client ? race.raceTime : r.finishTime, race.isEstimated(id));
      if (fin) this.updateResultsRecords();
    }
  }

  /** Résumé des records dans le tableau final (meilleur tour, record battu, médaille du temps total). */
  private updateResultsRecords(): void {
    const s = this.recordSession;
    if (!s) return;
    const duo = this.localPlayers > 1;
    let html = '';
    for (const f of s.finishes) html += resultsLine(f, duo, this.race.laps, this.race.racers[f.racerId].rank);
    html += this.ttResultsHtml;
    this.hud.setResultsRecords(html);
    this.bindGhostShare();
  }

  /** Contre-la-montre : résumé du tableau final (temps, fantôme enregistré, lien de partage). */
  private ttResultsHtml = '';

  /** Arrivée du joueur en contre-la-montre : fantômes enregistrés + résumé du tableau final. */
  private onTimeTrialFinish(): void {
    this.ttResultsHtml = this.ghosts.onPlayerFinish(this.race);
    // Accessibilité : fantôme / temps réalisés avec une aide à la conduite → mention « assisté ».
    if (this.race.assisted[0] && this.ttResultsHtml) this.ttResultsHtml += `<div class="tt-assisted"><small class="rec-assisted">${t('hud.assisted')}</small> ${t('game.assistedNote')}</div>`;
    if (this.recordSession) this.updateResultsRecords();
    else {
      this.hud.setResultsRecords(this.ttResultsHtml);
      this.bindGhostShare();
    }
  }

  /** Bouton « Copier le lien du fantôme » du tableau final. */
  private bindGhostShare(): void {
    const b = this.hudRoot.querySelector<HTMLButtonElement>('.results-records .ghost-share');
    if (b && !b.dataset.bound) {
      b.dataset.bound = '1';
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        void this.copyGhostLink();
      });
    }
  }

  /** Copie le lien `?ghost=` du meilleur tour (contre-la-montre) ; renvoie l'URL ou null (aucun / trop long). */
  async copyGhostLink(): Promise<string | null> {
    const res = await this.ghosts.shareLink(this.trackId, window.location.href);
    if (!res) {
      this.hud.toast(t('game.noGhost'));
      return null;
    }
    if (!res.ok) {
      this.hud.toast(t('game.ghostLong'));
      return null;
    }
    try {
      await navigator.clipboard.writeText(res.url);
      this.hud.toast(t('game.ghostCopied'));
      track('ghost_share');
    } catch {
      this.hud.toast(t('game.ghostConsole'));
      console.info('[Élysée Kart] Lien du fantôme :', res.url);
    }
    return res.url;
  }

  /** En ligne, joueur arrivé : « Regarder la course » (src/net/FinishUI.ts). */
  onNetWatch: (() => void) | null = null;
  /** Kart suivi par la caméra des joueurs arrivés de ce poste (null = le leur). */
  private netWatch: number | null = null;

  /** Suit le kart `id` et masque le classement ; null = retour au classement. */
  watchRacer(id: number | null): void {
    this.netWatch = id;
    if (!this.net) return;
    this.hud.suppressResults = id !== null;
    if (id !== null) this.hud.hideResults();
  }

  setNetRacing(racing: boolean): void {
    if (this.net) this.hud.setResultsOnline(this.net.role, racing);
  }

  /** Kart montré au joueur local `p`. */
  private netFollow(p: number): number {
    return this.netWatch !== null && this.race.racers[p]?.finished && this.race.karts[this.netWatch] ? this.netWatch : p;
  }

  /** En ligne : l'hôte est parti, ce poste (ou plus tard un autre) continue la même course avec un autre pilote réseau. */
  replaceNet(driver: NetRaceDriver): void {
    this.net = driver;
    this.hud.setResultsOnline(driver.role, driver.waiting() > 0);
  }

  private disposeNet(): void {
    this.net?.dispose();
    this.net = null;
    this.graphics.setOnline(false);
    this.netWatch = null;
    this.hud.setResultsOnline('off');
  }

  /** En ligne : ligne d'information du tableau final (compte à rebours du retour au salon). */
  setNetResultsNote(text: string): void {
    this.hud.setResultsNote(text);
  }

  /**
   * Émote en ligne (src/net) : bulle au-dessus du kart `racerId` (local) + voix du pilote si la voix est activée.
   * Hors course (ou id inconnu) : rien (le sous-titre est affiché par le salon).
   */
  showEmote(racerId: number, text: string, spoken = text): void {
    if (this.mode !== 'race' || !this.net) return;
    const r = this.race.racers[racerId];
    const b = this.bubbles[racerId];
    if (!r || !b) return;
    b.say([text]);
    this.lastBubbleAt[racerId] = this.race.raceTime;
    this.audio.voice.sayText?.(r.character.id, spoken, { kind: 'emote', racerId, priority: 3, subtitle: spoken === text ? undefined : text });
  }

  /** Étiquettes au-dessus des karts (tests e2e : `__game.game.nameTags()`). */
  nameTags(): ({ kind: string; text: string } | null)[] {
    return this.tags.map((t) => (t ? { kind: t.kind, text: t.text } : null));
  }

  /** Texte de la bulle au-dessus du kart `i` ('' = aucune) — tests e2e des émotes. */
  bubbleText(i: number): string {
    return this.bubbles[i]?.text ?? '';
  }

  /** En ligne — fabrique de bots (stagiaires remplaçant un joueur déconnecté). */
  get createBotBrain(): BotBrainFactory | undefined {
    return this.deps.kit.value?.createBotBrain;
  }

  /** En ligne — message court (toast HUD). */
  notify(text: string): void {
    this.hud.toast(wireText(text));
  }

  /** En ligne — affiche un écran des menus solo (null = aucun). */
  showMenu(screen: 'title' | 'party' | null): void {
    this.menus.show(screen);
  }

  /** Retour aux menus (sélection du pilote) avec une course de démo derrière. */
  toMenu(): void {
    this.gate.cancel();
    this.dropEntry();
    if (this.mode === 'race' && this.started && !this.tutorial.active && !(this.race.racers[0]?.finished ?? true) && !this.battle?.resultsOpen) track('race_quit', { mode: this.playMode });
    this.tutorial.stop();
    const fromGp = this.gp.detach();
    this.disposeNet();
    this.mode = 'menu';
    this.paused = false;
    this.closeSettings();
    this.hud.showPause(false);
    this.hud.hideResults();
    this.hud.showRace(false);
    this.hud2.showRace(false);
    this.minimap.setRaceActive(false);
    this.localPlayers = 1;
    this.input.setPlayerCount(1);
    this.buildDemo();
    this.menus.show('character');
    if (fromGp) this.gp.openMenu(); // sortie d'un Grand Prix → écran « Grand Prix » (trophées, reprise)
    this.input.clearEdges();
    this.audio.setPaused(false);
    this.audio.playMusic('menu');
  }

  /** Lance la boucle de rendu (les menus restent affichés tant qu'aucune course n'est lancée). */
  run(): void {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(this.frame);
  }

  /** Limite d'images par seconde (0 = sans limite), mémorisée. */
  setFpsCap(cap: FpsCap, persist = true): void {
    this.fpsCap = cap;
    if (this.graphics.eco) this.graphics.setEco(false, persist); // choisir une cadence quitte l'économie de batterie
    this.updatePlan();
    if (persist) saveFpsCap(cap);
  }

  /** Limite en vigueur : celle du joueur, ou celle de l'économie de batterie si elle est plus basse. */
  private get playerFps(): number {
    return effectiveFps(this.fpsCap, this.graphics.eco ? ECO_FPS : this.graphics.fpsCap);
  }

  /** Économie de batterie : 30 images par seconde et qualité Basse, mémorisée. */
  setEco(on: boolean): void {
    this.graphics.setEco(on);
    this.updatePlan();
    this.graphicsSettings.refresh();
  }

  /** Départ d'une course : économie automatique si la batterie est presque vide, réglage d'avant une fois rebranché. */
  private checkBattery(): void {
    // « Sans limite » est un choix explicite, comme Haute ou Moyenne.
    const on = this.graphics.autoEco(this.ecoPrompt.low && this.fpsCap !== 0);
    this.ecoPrompt.raceStart(on);
  }

  /** Raccourci de test (`__game.start()`) : course d'essai immédiate, sans menus ni compte à rebours, avec bots. */
  start(): void {
    this.startRace({ characterId: 'philippe', difficulty: '150cc', skipCountdown: true, trackId: 'test' });
  }

  /** Un panneau se ferme : le focus revient à « Réglages » ou au menu d'où l'on vient. */
  private panelClosed(): void {
    if (this.settingsHub.open) this.settingsHub.refocus();
    else if (this.mode === 'menu') this.menus.refocus();
  }

  /** Écrans qui précèdent une course : « Réglages » y est ouvert par ⚙️ (au titre : Options ; en course : pause). */
  private settingsReachable(): boolean {
    if (this.mode !== 'menu' || anyPanelOpen() || this.workshop?.open) return false;
    const s = this.menus.screen;
    return s === 'character' || s === 'track' || s === 'battle' || this.gp.overlayOpen || this.covers.some((c) => c());
  }

  /** « Réglages » ouvert depuis une pause qui se termine (reprise, départ en ligne, retour au salon) : tout se referme. */
  private closeSettings(): void {
    if (!this.settingsHub.open) return;
    this.settingsHub.hide();
    this.audioSettings.toggle(false);
    this.graphicsSettings.toggle(false);
    this.a11ySettings.toggle(false);
    this.touchSettings.toggle(false);
    this.controls.hide();
  }

  /** Course en cours, sans tableau, panneau ni spectateur par-dessus : la touche pause a un sens. */
  private canPause(): boolean {
    if (this.loading.open) return false;
    return this.mode === 'race' && this.netWatch === null && !this.tutorial.endOpen && !this.hud.resultsOpen && !this.battle?.resultsOpen && !this.gp.overlayOpen && !this.audioSettings.open && !this.graphicsSettings.open && !this.a11ySettings.open && !this.touchSettings.open && !this.settingsHub.open && !this.controls.open && !this.modalOpen();
  }

  /** La note « manette débranchée » est affichée dans la pause. */
  private padNote = false;

  private padFound(player: number, id: string): void {
    if (this.padNote && this.paused) {
      this.hud.setPauseNote(t('game.padBack'), t('game.padBackHint', { key: okLabel(padButtons(id)) }));
      return;
    }
    const name = padName(id);
    this.hud.toast(this.input.players > 1 ? t('game.padOnP', { who: playerTag(player), name }) : t('game.padOn', { name }));
  }

  /** Écran de fin affiché (0 = aucun) : la conduite ne le valide pas (`endGuard`). */
  private endScreen(): number {
    if (this.gp.podiumUi.open) return 4;
    if (this.gp.scrutin.open) return 3;
    if (this.mode !== 'race') return 0;
    return this.battle?.resultsOpen ? 2 : this.hud.resultsOpen ? 1 : 0;
  }
  private readonly endGuard = new EndGuard(() => this.endScreen());

  /** Clic né d'un doigt sur un écran de fin trop tôt : arrêté avant le bouton (clavier et manette : `handleMenuActions`). */
  private guardTap = (e: MouseEvent): void => {
    const quiet = this.input.tapQuiet;
    // `detail` 0 : clic déclenché par le code (validation au clavier ou à la manette, déjà filtrée).
    if (quiet === null || e.detail === 0 || !(e.target as Element | null)?.closest?.('.overlay.results, .gp-scrutin, .gp-podium')) return;
    if (this.endGuard.allows(quiet)) return;
    e.stopImmediatePropagation();
    e.preventDefault();
  };

  /** Manette débranchée : pause si le joueur conduisait avec ; en ligne, un message seulement (personne d'autre n'attend). */
  private padLost(player: number, inHand: boolean): void {
    const text = this.input.players > 1 ? t('game.padOffP', { who: playerTag(player) }) : t('game.padOff');
    const arrived = this.mode === 'race' && this.race.racers[this.crew ? 0 : player]?.finished;
    if (this.net || !inHand || arrived || !this.canPause()) {
      this.hud.toast(text);
      return;
    }
    if (!this.paused) this.setPaused(true);
    this.padNote = true;
    this.hud.setPauseNote(text, isTouchUi() && this.localPlayers < 2 ? t('game.padOffTouch') : t('game.padOffKeys'));
  }

  /** Clavier, écran ou manette : consignes et aides suivent l'appareil que le joueur a en main. */
  private deviceChanged(): void {
    const p = this.input.padLabels(0) ?? this.input.padLabels(1);
    const html = document.documentElement;
    html.classList.toggle('pad-ui', p !== null);
    if (p) {
      html.style.setProperty('--pad-hint', JSON.stringify(t('hint.pad', { ok: okLabel(p), back: backLabel(p) })));
      if (p !== getShownPad()) {
        setShownPad(p);
        this.hud.renderHelp();
        this.controls.refreshPad();
      }
    }
    this.tutorial.refreshControls();
    this.menus.refreshDuo();
  }

  /** Pause ou reprise voulue par le joueur : en ligne, elle concerne tout le monde. */
  private askPause(v: boolean): void {
    if (this.net && this.onNetPause) this.onNetPause(v);
    else this.setPaused(v);
  }

  /** Pause en ligne (src/net/PauseUI) : ouvre ou met à jour le menu, `null` ferme tout. Faux : tableau final ou spectateur, pas de menu. */
  netPauseMenu(info: PauseInfo | null): boolean {
    if (!info) {
      if (this.audioSettings.open) this.audioSettings.toggle(false); // ouvert par sa touche, hors « Réglages »
      this.setPaused(false);
      return false;
    }
    if (this.hud.resultsOpen) return true; // la ligne sous le classement le dit
    if (this.netWatch !== null) return false;
    this.hud.setPauseInfo(info);
    if (!this.paused) this.setPaused(true);
    return true;
  }

  pauseBeep(go: boolean): void {
    this.audio.onEvent({ type: go ? 'countdownGo' : 'countdownBeep' });
  }

  setPaused(v: boolean): void {
    this.paused = v;
    this.padNote = false;
    if (!v) this.closeSettings();
    if (!v) this.race.handoffOf(0)?.hold(); // relais : l'appui qui referme la pause n'est pas celui du témoin
    this.activity.wake(WAKE_PAUSE_S);
    this.hud.showPause(v);
    this.audio.setPaused(v);
    if (!v) this.tutorial?.refreshControls(); // gaz ou drift automatiques changés dans la pause
  }

  /** Surcharge l'input réel (tests Playwright) du joueur `player` (0 = J1, 1 = J2). `null` → retour au clavier/manette. */
  setVirtualInput(partial: Partial<KartInput> | null, player = 0): void {
    if (partial === null) {
      if (player === 1) this.virtualInput2 = null;
      else this.virtualInput = null;
      return;
    }
    const v: KartInput = (player === 1 ? this.virtualInput2 : this.virtualInput) ?? { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };
    v.steer = partial.steer ?? 0;
    v.throttle = partial.throttle ?? 0;
    v.brake = partial.brake ?? 0;
    v.drift = partial.drift ?? false;
    v.trick = partial.trick ?? false;
    v.useItem = partial.useItem ?? false;
    v.useSignature = partial.useSignature ?? false;
    v.trickDir = partial.trickDir;
    if (player === 1) this.virtualInput2 = v;
    else this.virtualInput = v;
  }

  /** Opacité visuelle du kart `i` (1 = opaque ; < 1 = estompé par l'occlusion caméra). */
  kartOpacity(i: number): number {
    if (this.split.layout !== 'none') return this.split.opacity[0][i] ?? 1;
    return this.models[i]?.opacity ?? 1;
  }

  /** Ouverture visuelle du parachute du kart i (0..1, tests). */
  canopyOpenness(i: number): number {
    return this.models[i]?.canopy.openness ?? 0;
  }

  /** Étiquette de nom du kart `i` visible ? (false pour le joueur, qui n'en a pas). */
  tagVisible(i: number): boolean {
    const t = this.tags[i];
    if (this.split.layout !== 'none') return !!t && !this.split.tagHidden[0][i];
    return !!t && t.sprite.visible;
  }

  /** Replace le kart du joueur local `player` (0 = J1, 1 = J2) sur la piste. */
  resetKart(player = 0): void {
    const k = this.race.karts[player];
    if (!k) return;
    this.race.resetRacer(player);
    if (!k.returning) this.split.rigs[player]?.snap();
  }

  /** Pièces : éclat doré au ramassage / à la perte (karts proches), bip pour le joueur. */
  private coinFx(e: GameEvent, inRace: boolean): void {
    const p = this.renderPos[e.racerId];
    if (!p) return;
    const loss = e.type === 'coinLoss';
    if (this.race.isHuman(e.racerId) || p.distanceToSquared(this.cameraRig.camera.position) < FX_NEAR * FX_NEAR)
      this.particles.burstAt(p, loss ? 14 : 8, loss ? 0xffb02e : 0xffe066, loss ? 5 : 3);
    if (inRace && this.race.isHuman(e.racerId)) playCoinSound(this.audio, loss);
  }

  /** Péage : le douanier réagit, éclat doré (pièce) ou gerbe d'eau sur le kart. */
  private tollFx(e: GameEvent): void {
    const p = this.renderPos[e.racerId];
    if (!p) return;
    this.race.track.toll?.react(e.count ?? TOLL_WET, p);
    if (this.race.isHuman(e.racerId) || p.distanceToSquared(this.cameraRig.camera.position) < FX_NEAR * FX_NEAR)
      this.particles.burstAt(p, e.count === TOLL_PAID ? 10 : 16, e.count === TOLL_PAID ? 0xffe066 : 0x8fdcff, e.count === TOLL_PAID ? 3 : 5);
  }

  /** Affiche la réplique d'un pilote dans sa bulle BD. */
  private sayFor(id: number, reason: 'signature' | 'finish' | 'overtake'): void {
    const r = this.race.racers[id];
    const b = this.bubbles[id];
    if (!r || !b || this.race.conjugaison || suitcaseCode(this.race.track, id) !== 0) return; // Conjugaison : rien ne se lit à part la question
    const lines = bubbleLines(r.character, reason);
    if (lines.length === 0) return;
    if (reason === 'overtake' && b.active) return;
    b.say(getLang() === 'fr' ? lines : lines.map((l) => (l === r.character.signature.name ? sigName(r.character) : bubbleText(l))));
    this.lastBubbleAt[id] = this.race.raceTime;
  }

  /** Touches réellement attribuées (objet / signature / replacer) affichées par chaque HUD. */
  private applyKeyLabels(): void {
    const cfg = getKeyConfig();
    const crew = this.crew;
    if (crew) {
      // Une seule vue : objet et pouvoir du copilote, le reste au conducteur ; la touche Objet de chacun est montrée par RelaisHud.
      const b = [bindingsFor('p1', cfg), bindingsFor('p2', cfg)];
      const d = b[crew.driver];
      this.hud.setKeyLabels(keyLabel(b[crew.holder].item[0]), keyLabel(b[crew.holder].signature[0]), keyLabel(d.reset[0]), keyLabel(d.drift[0]), keyLabel(d.down[0]));
      if (this.hud.relais) for (let p = 0; p < 2; p++) this.hud.relais.keys[p] = keyLabel(b[p].item[0]);
    } else if (this.localPlayers > 1) {
      const b1 = bindingsFor('p1', cfg);
      const b2 = bindingsFor('p2', cfg);
      this.hud.setKeyLabels(keyLabel(b1.item[0]), keyLabel(b1.signature[0]), keyLabel(b1.reset[0]), keyLabel(b1.drift[0]), keyLabel(b1.down[0]));
      this.hud2.setKeyLabels(keyLabel(b2.item[0]), keyLabel(b2.signature[0]), keyLabel(b2.reset[0]), keyLabel(b2.drift[0]), keyLabel(b2.down[0]));
    } else {
      const b = bindingsFor('solo', cfg);
      this.hud.setKeyLabels(keyLabel(b.item[0]), keyLabel(b.signature[0]), keyLabel(b.reset[0]), keyLabel(b.drift[0]), keyLabel(b.down[0]));
      if (this.hud.relais) this.hud.relais.keys[0] = keyLabel(b.item[0]);
    }
  }

  /** Sens inverse : annonce vocale une fois par alerte (cooldown WRONG_WAY_VOICE_COOLDOWN s par joueur). */
  private updateWrongWayVoice(): void {
    const race = this.race;
    const n = this.localPlayers;
    for (let h = 0; h < 2; h++) {
      const on = this.mode === 'race' && !race.demo && h < n && race.phase === 'racing' && race.isWrongWay(h);
      if (on && !this.wrongWayPrev[h] && this.time - this.wrongWayVoiceAt[h] >= WRONG_WAY_VOICE_COOLDOWN) {
        this.wrongWayVoiceAt[h] = this.time;
        const duo = { n: h + 1 };
        const said = n > 1 ? tFrench('game.wrongWayP', duo) : tFrench('game.wrongWay');
        const subtitle = n > 1 ? t('game.wrongWayP', duo) : t('game.wrongWay');
        this.audio.voice.sayText?.('announcer', said, { kind: 'announce:wrongway', priority: 4, lang: 'fr-FR', subtitle });
      }
      this.wrongWayPrev[h] = on;
    }
  }

  /**
   * Panneaux ouverts par main.ts hors du Game (ex. « 💬 Retour », src/feedback) : tant que l'un d'eux est
   * ouvert, les actions de menu (clavier / manette) et la touche pause sont ignorées par le jeu.
   */
  readonly modals: (() => boolean)[] = [];

  /** Écran hors menus (salon en ligne) qui traite lui-même les actions de menu (manette) ; vrai = traité. */
  menuDelegate: ((a: MenuAction) => boolean) | null = null;

  private modalOpen(): boolean {
    for (const m of this.modals) if (m()) return true;
    return false;
  }

  private handleMenuActions(): void {
    const input = this.input;
    for (let a = input.nextMenuAction(); a !== null; a = input.nextMenuAction()) {
      this.activity.input(); // y compris à la manette, qui n'émet pas d'événement
      if (this.loading.open) {
        if (a === 'back' && this.canLeaveEntry) this.dropEntry();
        continue;
      }
      if (this.gate.open) {
        this.sfx(menuSound(a));
        this.gate.nav(a);
        continue;
      }
      if ((a === 'confirm' || a === 'back') && !this.endGuard.allows(this.input.menuQuiet)) continue;
      if (this.modalOpen()) continue; // panneau externe (ex. retour des joueurs) : il gère ses propres touches
      if (this.backup?.open) {
        this.sfx(menuSound(a));
        this.backup.nav(a);
      } else if (this.controls.open) {
        this.controls.nav(a);
      } else if (this.audioSettings.open) {
        this.audioSettings.nav(a);
      } else if (this.graphicsSettings.open) {
        this.graphicsSettings.nav(a);
      } else if (this.a11ySettings.open) {
        this.a11ySettings.nav(a);
      } else if (this.touchSettings.open) {
        this.touchSettings.nav(a);
      } else if (this.settingsHub.open) {
        this.sfx(menuSound(a));
        this.settingsHub.nav(a);
      } else if (this.workshop?.open) {
        this.workshop.nav(a); // sons joués par l'Atelier
      } else if (this.menuDelegate?.(a)) {
        this.sfx(menuSound(a));
      } else if (this.gp.overlayOpen) {
        this.sfx(menuSound(a));
        this.gp.nav(a);
      } else if (this.mode === 'menu') {
        this.sfx(menuSound(a));
        this.menus.nav(a, input.menuPlayer);
        if (this.menus.screen !== 'title') this.started = true;
      } else if (this.tutorial.endOpen) {
        this.sfx(menuSound(a));
        this.tutorial.nav(a);
      } else if (this.paused) {
        if (a !== 'back') {
          this.sfx(menuSound(a));
          this.hud.pauseNav(a);
        }
      } else if (this.battle?.resultsOpen) {
        this.sfx(menuSound(a));
        this.battle.resultsNav(a);
      } else if (this.hud.resultsOpen) {
        this.sfx(menuSound(a));
        this.hud.resultsNav(a);
      }
      // en course (hors pause / tableau final) : la file est simplement vidée
    }
  }

  private frame = (now: number): void => {
    try {
      if (this.limiter.tick(now)) this.runFrame(now);
    } finally {
      this.schedule(); // une erreur ponctuelle n'arrête pas la boucle
    }
  };

  /**
   * Prochaine image. Rien à dessiner : simple minuterie, car un `requestAnimationFrame` en attente oblige le
   * navigateur à préparer une image à chaque rafraîchissement, même vide. Un réveil (`Activity`) reprend aussitôt.
   */
  private schedule(): void {
    if (this.plan.draw || this.activity.awake || document.hidden) {
      requestAnimationFrame(this.frame);
      return;
    }
    this.stillTimer = window.setTimeout(this.stillFrame, 1000 / (this.hosting ? HOST_FPS : CALM_FPS));
  }

  /** Temps simulé sans mise à jour du visuel (s). */
  private visualLag = 0;
  private stillTimer = 0;
  private stillFrame = (): void => {
    this.stillTimer = 0;
    this.limiter.interrupt();
    try {
      this.runFrame(performance.now());
    } finally {
      this.schedule();
    }
  };

  /** Action ou changement : image immédiate dans les écrans calmes ; en course, la cadence reste régulière. */
  private wakeUp(): void {
    if (this.plan.fps > 0) this.limiter.force();
    if (!this.stillTimer) return;
    window.clearTimeout(this.stillTimer);
    this.stillTimer = 0;
    requestAnimationFrame(this.frame);
  }

  private wasCalm = true;
  /** Ce poste simule la course des autres en ce moment. */
  private hosting = false;
  /** Images calculées pour une dessinée (hôte à 30 images par seconde), et rang de la suivante. */
  private drawStep = 1;
  private drawTurn = 0;
  /** Temps des images calculées sans être dessinées (s). */
  private heldDt = 0;
  /** Travail moyen d'une image de course dessinée (ms). */
  private drawMs = 0;
  private resting = false;

  /** Choisit le régime de l'image en cours et la cadence des suivantes. */
  private updatePlan(): FramePlan {
    const s = this.loop;
    const podium = this.gp.podium !== null;
    const replay = this.replay.playing || this.replay.photo.open;
    s.menu = this.mode === 'menu';
    s.paused = !s.menu && !replay && this.paused && (!this.net || this.net.freeze.frozen);
    s.onlinePaused = !s.menu && this.paused && this.net !== null; // pause refusée : menu par-dessus la course qui continue
    // Podium : pleine cadence, puis figé lui aussi si plus personne ne regarde.
    s.results = podium ? this.activity.idle > IDLE_FREEZE_S : !s.menu && !replay && (this.hud.resultsOpen || !!this.battle?.resultsOpen || this.gp.overlayOpen || this.tutorial.endOpen);
    s.covered = !!this.workshop?.open || !!this.backup?.open || this.audioSettings.open || this.graphicsSettings.open || this.a11ySettings.open || this.touchSettings.open || this.settingsHub.open || this.controls.open || this.gp.overlayOpen || this.loading.open || this.modalOpen();
    let lobby = false;
    for (const c of this.covers) if (c()) lobby = s.covered = true;
    s.watching = podium || (!s.menu && this.netWatch !== null);
    s.obscured = this.obscured?.() ?? false;
    s.handling = !!this.workshop?.open || this.replay.photo.open;
    s.idle = this.activity.idle;
    s.awake = this.activity.awake;
    const drew = this.plan.draw;
    const calm = this.wasCalm;
    planFrame(s, this.plan);
    // Animations CSS permanentes suspendues avec l'image (sinon le navigateur recompose l'écran sans arrêt).
    if (this.ecoPrompt.noting && (s.menu || this.race.phase !== 'countdown')) this.ecoPrompt.endNote(); // rien pendant la conduite
    const rest = lobby && s.menu && s.idle > LOBBY_REST_S;
    if (rest !== this.resting) document.documentElement.classList.toggle('resting', (this.resting = rest));
    if (calm !== (s.menu || this.paused)) {
      this.wasCalm = !calm;
      this.ecoPrompt.refresh();
    }
    if (drew !== this.plan.draw) document.documentElement.classList.toggle('still', !this.plan.draw);
    const limit = effectiveFps(this.playerFps, this.plan.fps);
    this.hosting = !s.menu && this.net?.role === 'host' && !this.net.freeze.frozen && this.race.phase !== 'finished';
    this.drawStep = drawEvery(limit, this.hosting, this.limiter.intervalAt(HOST_FPS), this.drawMs);
    this.limiter.setLimit(this.drawStep > 1 ? HOST_FPS : limit);
    return this.plan;
  }

  /** Onglet en arrière-plan (hôte en ligne) : le navigateur n'appelle plus `frame`, une minuterie prend la suite. */
  backgroundFrame(): void {
    if (document.hidden && this.mode === 'race' && this.net?.role === 'host') this.runFrame(performance.now());
  }

  private runFrame(now: number): void {
    const workStart = performance.now();
    this.frameCount.run++;
    this.beforeFrame?.(now);
    if (this.lastTime < 0) this.lastTime = now;
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (this.preparing) return;
    let dt = Math.min(rawDt, 0.1);
    if (rawDt > 0) {
      const inst = 1 / rawDt;
      this.stats.fps = this.stats.fps === 0 ? inst : this.stats.fps * 0.95 + inst * 0.05;
      if (this.mode === 'race' && this.plan.fps === 0) this.raceFps = this.stats.fps;
      this.stats.frameMs = this.stats.frameMs * 0.95 + rawDt * 1000 * 0.05;
    }
    // Replay / mode photo : la course est suspendue, rendu dédié.
    if (this.replay.playing || this.replay.photo.open) {
      this.updatePlan();
      this.replayFrame(dt);
      return;
    }

    this.gearButton.classList.toggle('hidden', !this.settingsReachable());
    this.muteButton.setVisible(
      anyPanelOpen() || (this.mode === 'menu' ? this.menus.screen !== 'title' && !this.workshop?.open : this.paused || this.hud.resultsOpen || !!this.battle?.resultsOpen),
    );
    const input = this.input;
    if (input.consumeHelp()) this.hud.toggleHelp();
    if (input.consumeMinimap()) {
      this.minimap.toggle();
      // Annoncé, sinon une minimap masquée par erreur semble « absente » ; elle revient à la course suivante.
      if (this.mode === 'race') this.hud.toast(this.minimap.preference ? t('game.mapOn') : t('game.mapOff'));
    }
    input.consumeStart();
    const pausePressed = input.consumePause();
    let resetPressed = input.consumeReset();
    const photoPressed = input.consumePhoto();
    const replayPressed = input.consumeReplay();
    const reset2Pressed = input.consumeReset(1);

    const race = this.race;
    const inRace = this.mode === 'race';
    const duo = inRace && this.localPlayers > 1;
    const crew = inRace ? this.crew : null;
    if (crew?.driver === 1) resetPressed = reset2Pressed; // relais à deux : celui qui conduit replace le kart
    input.setAirborne(race.playerKart.airborne);
    if (crew) {
      input.setAirborne(race.playerKart.airborne, 1);
      input.setGliding(race.playerKart.gliding || race.playerKart.glideClosed, 1);
    }
    if (duo) input.setAirborne(race.karts[1].airborne, 1);
    input.setGliding(race.playerKart.gliding || race.playerKart.glideClosed);
    if (duo) input.setGliding(race.karts[1].gliding || race.karts[1].glideClosed, 1);
    const virtual = inRace ? this.virtualInput : null;
    const virtual2 = duo || crew ? this.virtualInput2 : null;
    input.autoGasSuspended = race.phase === 'countdown'; // gaz auto : pas pendant les feux (sinon « calé »)
    input.setDuoMenu(this.mode === 'menu' && this.menus.duoPicking && !this.gate.open && !anyPanelOpen() && !this.modalOpen(), this.mode === 'menu');
    const polled = input.poll(); // lit aussi la manette (navigation des menus)
    // Au téléphone en accélération automatique, la pédale est cachée : pas de départ turbo possible.
    this.hud.canPressGas = !(input.touch.active && input.touch.autoGas);
    const polled2 = duo || crew ? input.getInput(1) : null;
    if (pausePressed && this.canPause()) {
      this.askPause(!this.paused);
      input.clearMenuActions(); // le même appui (Start / Échap) ne doit pas aussi valider le menu pause
    }
    this.endGuard.sync();
    this.handleMenuActions();
    // Téléphone en portrait : l'image est masquée, la course attend (en ligne elle continue : les autres roulent).
    if (!this.net && !this.paused && this.obscured?.() && this.canPause()) this.setPaused(true);
    if (this.mode === 'menu') this.hud.updateToast(dt);
    // Replay : V pendant l'invite « revoir » ou sur le tableau final (R ou Back aussi, une fois arrivé : en course, ils replacent le kart) ; F : mode photo.
    this.replay.overlay.update(dt);
    if ((replayPressed || (resetPressed && (this.hud.resultsOpen || this.race.racers[0]?.finished))) && this.canReplay() && (this.replay.promptActive || this.hud.resultsOpen)) {
      resetPressed = false;
      if (this.startReplay(this.replay.promptActive ? this.replay.promptKind : 'finish')) return;
    }
    if (photoPressed && this.mode === 'race' && !this.gp.overlayOpen && this.openPhoto()) return;

    const plan = this.updatePlan();
    if (this.mode === 'menu' && this.demoSwap) {
      this.updateAudio(dt, false);
      this.renderPreviews(dt, plan);
      if (this.loading.open) return; // départ en cours : la course remplacera la démo
      const swap = this.demoSwap;
      const { done } = swap.next();
      this.demoSwap = done ? null : swap; // `buildRace` l'efface
      return;
    }
    if (this.mode === 'menu') this.buildChoice();
    // Menus : démo recouverte par un panneau ou laissée sans action → figée, son image reste à l'écran.
    if (this.mode === 'menu' && !plan.demo) {
      this.updateAudio(dt, false);
      this.renderPreviews(dt, plan);
      if (plan.draw) this.drawScene();
      else this.buildAhead();
      return;
    }

    const net = inRace ? this.net : null;
    const playing = (net ? !net.freeze.frozen : !this.paused) && this.race === race; // en ligne : pause commune
    if (playing) {
      if (inRace && resetPressed && !race.playerAutopilot && net?.role !== 'client') this.resetKart();
      if (duo && reset2Pressed && !race.isAutopilot(1) && net?.role !== 'client') this.resetKart(1);
      const inp = virtual ?? polled;
      const inp2 = virtual2 ?? polled2;
      this.otherInputs[0] = inp2;
      this.acc += net ? Math.min(rawDt, NET_CATCHUP_MAX) * net.rate : dt;
      net?.moveTrack();
      let steps = 0;
      // En ligne : le retard se rattrape, dans la limite d'un temps de calcul par image (voir NET_CATCHUP_MAX).
      while (this.acc >= FIXED_DT && (steps < MAX_STEPS_PER_FRAME || (net !== null && performance.now() - workStart < NET_STEP_BUDGET_MS))) {
        // Accessibilité : aides à la conduite appliquées à l'input (aussi envoyé tel quel en ligne).
        const ain = crew && inp2 ? this.crewInput(crew, inp, inp2) : this.assistInput(0, inp);
        if (duo) this.otherInputs[0] = inp2 ? this.assistInput(1, inp2) : null;
        if (net) net.step(FIXED_DT, ain, duo ? this.otherInputs[0] : null);
        else {
          race.step(FIXED_DT, ain, duo ? this.otherInputs : undefined);
          this.ghosts.afterStep(race, FIXED_DT);
          if (inRace && !duo && !race.relais && !race.conjugaison) this.replay.step(FIXED_DT, race);
        }
        this.acc -= FIXED_DT;
        steps++;
        if (!virtual && inp.trick) {
          // la figure est un « front » : transmise à un seul pas
          input.consumeTrick();
          inp.trick = false;
        }
        if (inp2 && !virtual2 && inp2.trick) {
          input.consumeTrick(1);
          inp2.trick = false;
        }
      }
      if (net) this.acc = Math.min(this.acc, NET_CATCHUP_MAX);
      else if (steps === MAX_STEPS_PER_FRAME) this.acc = 0;
      race.conjugaison?.prepare(); // la question suivante se tire entre deux images, jamais dans un pas
      if (inRace && this.readQuestions) this.readConjugaison();
      net?.frame(dt);
      this.time += dt;
      race.drainEvents((e) => {
        net?.onRaceEvent(e);
        if (inRace) this.haptics.onEvent(e);
        if (inRace && !net && !duo && !race.relais && !race.conjugaison) this.replayEvent(e);
        if (inRace) this.onConjugaisonEvent(e);
        if (e.type === 'coin' || e.type === 'coinLoss') this.coinFx(e, inRace);
        if (e.type === 'toll') this.tollFx(e);
        if (inRace && e.type === 'finish' && e.racerId === 0 && this.ghosts.timeTrial) this.onTimeTrialFinish();
        if (inRace && e.type === 'coup' && e.count === 1) this.onSwapEvent(e);
        if (inRace && (e.type === 'lap' || e.type === 'finish')) this.onRecordEvent(e);
        if (inRace && e.type === 'finish' && e.racerId === 0 && !this.tutorial.active) {
          this.trackRaceFinish();
          this.menus.endFirstRun();
          this.raceStats.finish(race, this.trackId, this.playMode, net?.role === 'client');
        }
        if (inRace) this.tutorial.onEvent(e);
        if (inRace && e.type === 'hit' && e.targetId !== undefined) this.minimap.flashHit(e.targetId);
        // Entraînement du tutoriel (tours illimités) : pas de « TOUR 2/99 ».
        if (inRace && !(e.type === 'lap' && this.tutorial.practice)) {
          this.hud.onEvent(e, race);
          if (duo) this.hud2.onEvent(e, race);
          // les tours des bots n'ont pas de son (et ne doivent pas déclencher la musique du dernier tour)
          if (e.type !== 'lap' || e.racerId === 0) this.audio.onEvent(e);
        }
        if (e.type === 'signature' || e.type === 'finish') this.sayFor(e.racerId, e.type);
        // boost issu d'un pouvoir → icône « boost » au-dessus du kart
        if ((e.type === 'signature' || (e.type === 'itemUse' && (e.power === 'coalition' || e.label?.startsWith(ITEM_POWERS.coalition.name)))) && (race.karts[e.racerId]?.boostTime ?? 0) > 0)
          this.powerBoost[e.racerId] = true;
      });
      this.glideEvents.update(race.karts, inRace ? this.localPlayers : 0);
      if (inRace) this.haptics.update(now, race);
      this.updateWrongWayVoice();
      // Records : un humain repris par l'IA avant l'arrivée (autopilote forcé, déconnexion) ne compte plus.
      const rs = this.recordSession;
      if (rs && inRace) for (let h = 0; h < this.localPlayers; h++) if (race.isAutopilot(h) && !race.racers[h].finished && rs.counts(h)) rs.taint(h);
      // Bulle quand un pilote gagne une place sur le podium
      if (race.phase === 'racing') {
        for (let i = 0; i < race.racers.length; i++) {
          const r = race.racers[i];
          if (r.rank < this.prevRanks[i] && r.rank <= 3 && race.raceTime - this.lastBubbleAt[i] > BUBBLE_OVERTAKE_COOLDOWN) this.sayFor(i, 'overtake');
          this.prevRanks[i] = r.rank;
        }
      }
    }

    // Tutoriel : validation des étapes (peut reconstruire la course : après tout usage de `race` ci-dessus).
    if (playing && inRace && this.tutorial.active) this.tutorial.update(dt);

    // Rien à dessiner (pause, portrait, tableau final laissé seul, hôte en arrière-plan) : la course avance si elle le doit, le visuel attend.
    if ((!plan.draw || document.hidden) && this.mode === 'race' && !this.gp.podium) {
      if (!this.gp.overlayOpen) {
        this.hud.update(dt, this.race, this.stats.fps);
        if (duo) this.hud2.update(dt, this.race, this.stats.fps);
      }
      this.battle?.update(dt, this.time, this.renderPos, this.allYaws, this.cameraRig.camera);
      this.updateAudio(dt, playing);
      if (playing) this.visualLag += dt;
      return;
    }
    // Hôte à 30 images par seconde : une image sur deux n'est que calculée, la suivante montre les deux.
    if (this.drawStep > 1 && ++this.drawTurn % this.drawStep !== 0) {
      this.heldDt += dt;
      return;
    }
    dt += this.heldDt;
    this.heldDt = 0;
    if (this.visualLag > 0.5) for (const rig of this.split.rigs) rig.snap(); // la caméra ne traverse pas le circuit pour rattraper
    this.visualLag = 0;
    // Coup d'État : la caméra de chaque vue est déjà derrière la nouvelle place, elle n'y court pas.
    for (let p = 0; p < this.localPlayers; p++) {
      const n = this.race.karts[this.camFollow[p] ?? p]?.swapCount ?? 0;
      if (n !== this.camSwaps[p]) this.split.rigs[p]?.snap();
      this.camSwaps[p] = n;
    }

    // Interpolation du visuel de tous les karts
    const cur = this.race;
    const alpha = playing || net ? Math.min(1, this.acc / FIXED_DT) : 1;
    const vdt = playing ? dt : 0;
    const camPos = _camPos.copy(this.cameraRig.camera.position);
    const splitView = this.split.layout !== 'none';
    const tier = this.graphics.fluidTier;
    const fxFar = Math.min(splitView ? SPLIT_FX_FAR : FX_FAR, tier >= 2 ? FLUID_FX_FAR : Infinity);
    let playerYaw = 0;
    // Qualité Basse, économie, mode Fluide : caisses au roulis seul, comme les karts lointains.
    const plain = tier > 0 || !this.graphics.shadows;
    if (this.time >= this.calmCheck) {
      this.calmCheck = this.time + 0.5;
      KartMotion.calm = reducedMotionActive();
    }
    const hz = getHazards(cur.track);
    for (let i = 0; i < cur.karts.length; i++) {
      const k = cur.karts[i];
      const rp = this.renderPos[i];
      rp.lerpVectors(k.prevPosition, k.position, alpha);
      rp.y += (hz?.lift?.[i] ?? 0) + (hz?.cageLift?.[i] ?? 0); // Gravité lunaire, cage dorée (visuel seul)
      let dy = k.yaw - k.prevYaw;
      if (dy > Math.PI) dy -= Math.PI * 2;
      else if (dy < -Math.PI) dy += Math.PI * 2;
      const yaw = k.prevYaw + dy * alpha;
      if (i === 0) playerYaw = yaw;
      if (i < 2) this.yaws[i] = yaw;
      this.allYaws[i] = yaw;
      if (this.cast?.sync(i, cur.racers[i], this.models, this.tags, this.bubbles)) this.driverChanged(i, rp);
      const m = this.models[i];
      // Veste Retournée : modèle, étiquette et minimap suivent le camp (en ligne aussi, d'où qu'il vienne).
      const team = cur.racers[i].team;
      if (team && m.team !== team) {
        m.setTeam(team);
        this.tags[i]?.setTeam(team);
        if (!cur.demo) this.minimap.setTeam(cur, i);
      }
      const d = splitView ? this.split.nearestCameraDist(rp) : rp.distanceTo(camPos);
      m.motion.simple = plain || d > MOTION_FAR;
      if (this.cheered[i] !== cur.racers[i].finished) {
        this.cheered[i] = cur.racers[i].finished;
        if (this.cheered[i] && cur.racers[i].rank <= 3) m.motion.cheer(MOTION_CHEER_WIN);
      }
      m.update(k, rp, yaw, vdt);
      const sway = hz?.cageSway?.[i] ?? 0;
      if (sway !== 0) {
        // Balancement de la cage, accrochée au-dessus : même mouvement que son modèle (items/suitcase.ts).
        m.root.rotateZ(sway);
        m.root.position.x += Math.cos(yaw) * Math.sin(sway) * CAGE_ROPE;
        m.root.position.z -= Math.sin(yaw) * Math.sin(sway) * CAGE_ROPE;
      }
      // Grosse Valise et cage : ni bracelet, ni bulle, ni nom à l'écran, pour aucun pilote.
      const scene = (hz?.suitcase?.[i] ?? 0) !== 0 || (hz?.coup?.on(i) ?? false);
      m.setPlain(scene);
      if (scene) this.bubbles[i].clear();
      if (tier >= 2 && !splitView) m.setLod(d > FLUID_FACE_DIST ? 2 : 0);
      if (vdt > 0 && d < fxFar) this.particles.emitFor(vdt, k, m, this.fx[i], d < FX_NEAR ? 1 : 0.4, i < this.localPlayers);
      const tag = this.tags[i];
      const lift = m.canopy.openness * GLIDE_VISUAL_TAG_LIFT;
      if (tag) {
        tag.setRank(cur.racers[i].rank);
        tag.setLift(lift);
      }
      this.bubbles[i].update(vdt, lift);
    }
    this.particles.update(vdt);
    this.speedLines.advance(vdt);
    const pk = cur.playerKart;
    const pPos = this.renderPos[0];
    // Bataille : un joueur éliminé suit le leader (caméra spectateur) ; karts éliminés grisés.
    const bt = this.mode === 'race' ? this.battle : null;
    if (splitView) {
      if (bt || this.net) {
        for (let p = 0; p < 2; p++) {
          const f = bt ? bt.followOf(p) : this.netFollow(p);
          if (f !== this.camFollow[p]) {
            this.camFollow[p] = f;
            this.split.rigs[p].attach(cur.karts[f]);
          }
          this.camKarts[p] = cur.karts[f];
          this.camPos[p] = this.renderPos[f];
          this.camYaws[p] = this.allYaws[f];
        }
        this.split.updateCameras(dt, this.camKarts, this.camPos, this.camYaws);
      } else this.split.updateCameras(dt, cur.karts, this.renderPos, this.yaws);
      this.split.updateOcclusion(dt, this.renderPos, this.camFollow);
      for (const th of this.split.tagHidden) for (let i = 0; i < cur.karts.length; i++) if (hz?.suitcase?.[i] || hz?.coup?.on(i)) th[i] = true;
      for (const op of this.split.opacity) for (let i = 0; i < cur.karts.length; i++) if (cur.karts[i].cageGuard > 0 && op[i] > CAGE_PROTECT_OPACITY) op[i] = CAGE_PROTECT_OPACITY;
      if (hz?.ghost) {
        for (const op of this.split.opacity) for (let i = 0; i < cur.karts.length; i++) if (hz.ghost[i] > 0 && op[i] > SIG_PHOTO_OPACITY) op[i] = SIG_PHOTO_OPACITY;
      }
      if (bt) {
        for (let p = 0; p < 2; p++) {
          const op = this.split.opacity[p];
          for (let i = 0; i < cur.karts.length; i++) if (bt.isOut(i) && op[i] > BATTLE_OUT_OPACITY) op[i] = BATTLE_OUT_OPACITY;
        }
      }
    } else {
      const f = bt ? bt.followOf(0) : this.net ? this.netFollow(0) : 0;
      if (f !== this.camFollow[0]) {
        this.camFollow[0] = f;
        this.cameraRig.attach(cur.karts[f]);
      }
      const fPos = this.renderPos[f];
      const fYaw = f === 0 ? playerYaw : this.allYaws[f];
      let tailgate = false;
      for (let i = 0; i < cur.karts.length && !tailgate; i++) if (i !== f) tailgate = isTailgating(fPos, fYaw, this.renderPos[i]);
      this.cameraRig.setTailgate(tailgate);
      this.cameraRig.update(dt, f === 0 ? pk : cur.karts[f], fPos, fYaw);
      this.updateOcclusion(dt);
      for (let i = 0; i < this.models.length; i++) if (cur.karts[i].cageGuard > 0 && this.models[i].opacity > CAGE_PROTECT_OPACITY) this.models[i].setOpacity(CAGE_PROTECT_OPACITY);
      if (hz?.ghost) for (let i = 0; i < this.models.length; i++) if (hz.ghost[i] > 0 && this.models[i].opacity > SIG_PHOTO_OPACITY) this.models[i].setOpacity(SIG_PHOTO_OPACITY);
      this.fitTags();
      if (bt) for (let i = 0; i < this.models.length; i++) if (bt.isOut(i) && this.models[i].opacity !== BATTLE_OUT_OPACITY) this.models[i].setOpacity(BATTLE_OUT_OPACITY);
    }
    this.fallView.update(cur, this.localPlayers, this.models, splitView ? this.split.opacity : null);
    for (let i = 0; i < cur.karts.length; i++) if (this.powerBoost[i] && cur.karts[i].boostTime <= 0) this.powerBoost[i] = false;
    const inRaceView = this.mode === 'race';
    this.statusIcons.update(cur.karts, cur.racers, this.renderPos, this.powerBoost, this.bubbleActive, this.time, inRaceView);
    const me = cur.player;
    const live = inRaceView && cur.phase === 'racing' && !me.finished;
    const sigReady = live && me.signatureCharge >= 1 && me.signatureActiveTime <= 0 && this.telegraph.hasSignatureShape;
    this.telegraph.update(sigReady ? 'sig' : live && me.item === 'coalition' ? 'item' : '', pPos, playerYaw, this.time);
    if (!net) this.track.update?.(vdt, this.time); // en ligne : `moveTrack`, à l'heure de la course
    this.fluidDecor?.update(this.cameraRig.camera.position, splitView ? this.split.rigs[1].camera.position : null);
    if (tier < 2) this.track.updateCrowd?.(cur.raceTime, this.renderPos, cur.karts.length); // cortège de Paris en grève (visuel)
    this.track.updateShow?.(cur.raceTime, leadLaps(cur, this.track.length), cur.laps); // fête du port de Hambourg (visuel)
    cur.items.render?.(alpha, this.time);
    this.coinView?.render(this.time);
    this.airRingView?.render(this.time);
    this.gateView?.sync();
    this.ghosts.render(cur, alpha, vdt);

    // Une seule passe d'ombres : en écran partagé, centrée sur le barycentre de J1 et J2 (DESIGN §12.1).
    const shadowAt = splitView ? _shadowMid.lerpVectors(pPos, this.renderPos[1], 0.5) : (this.renderPos[this.camFollow[0]] ?? pPos);
    focusShadow(this.sun, shadowAt, splitView ? null : this.cameraRig.camera.getWorldDirection(_camFwd));

    if (this.mode === 'race' && !this.gp.overlayOpen) {
      this.hud.setPad(this.input.padLabels(crew ? crew.driver : 0));
      if (this.hud.relais && cur.relais) {
        this.hud.relais.pads[0] = this.input.padLabels(0);
        this.hud.relais.pads[1] = this.input.padLabels(1);
        this.hud.relais.update(playing ? dt : 0, cur, crew);
      }
      this.hud.update(dt, cur, this.stats.fps);
      if (splitView) {
        this.hud2.setPad(this.input.padLabels(1));
        this.hud2.update(dt, cur, this.stats.fps);
        this.minimap.extraYaws[0] = this.yaws[1];
      }
      this.minimap.update(this.renderPos, playerYaw);
    }
    if (this.mode === 'race' && this.battle) this.battle.update(dt, this.time, this.renderPos, this.allYaws, this.cameraRig.camera);
    this.updateAudio(dt, playing && this.mode === 'race');
    this.renderPreviews(dt, plan);
    const podium = this.gp.podium;
    if (podium) {
      // Grand Prix : podium 3D (scène dédiée, décor de la dernière ville) à la place de la course.
      if (plan.draw) {
        podium.update(dt);
        podium.render(this.renderer);
        this.frameCount.drawn++;
        this.stats.drawCalls = this.renderer.info.render.calls;
        this.stats.triangles = this.renderer.info.render.triangles;
      }
    } else if (plan.draw) this.drawScene();
    // Perf : résolution dynamique (Auto) alimentée par la course active (durée de frame + travail mesuré).
    if (net && playing && !document.hidden) this.onNetFrame?.(rawDt * 1000, this.limiter.budgetMs);
    if (playing && this.mode === 'race' && !document.hidden) {
      const work = performance.now() - workStart + this.gpu.ms;
      this.drawMs += (work - this.drawMs) * 0.1;
      this.graphics.update(rawDt * 1000 * this.drawStep, work, this.limiter.budgetMs * this.drawStep);
    }
  }

  /** Relais : le visuel du kart `i` vient de changer de pilote. Références échangées seulement, et un nuage de confettis. */
  private driverChanged(i: number, at: THREE.Vector3): void {
    this.minimap.swapDriver(i);
    if (i === 0) this.telegraph.swapSignature();
    else this.botEngines[i - 1].maxSpeed = this.race.karts[i].vmax;
    if (i === 0 || at.distanceToSquared(this.cameraRig.camera.position) < FX_NEAR * FX_NEAR) this.particles.confetti(at, RELAIS_SWAP_FX_TIME);
  }

  /** Aperçus 3D du pilote et de l'Atelier : seulement quand ils sont visibles. */
  private renderPreviews(dt: number, plan: FramePlan): void {
    if (!plan.previews) return;
    if (this.workshop?.open) this.workshop.render(dt);
    else if (this.mode === 'menu' && this.menus.screen === 'character' && !this.loop.covered) this.preview.render(dt);
  }

  private drawScene(): void {
    const lines = this.mode === 'race' && this.graphics.speedLines;
    this.split.shadowPass = this.shadowPause.apply(this.renderer, this.sun);
    this.emptyPools?.sync();
    this.effectBatch?.sync(this.renderer, this.scene, this.cameraRig.camera);
    this.gpu.begin();
    if (this.split.layout !== 'none') this.split.render(this.renderer, this.scene, this.models, this.tags, this.speedLines, lines);
    else {
      this.speedLines.show(lines ? this.cameraRig.lines : 0, this.cameraRig.camera.aspect);
      this.renderer.render(this.scene, this.cameraRig.camera);
    }
    this.gpu.end();
    this.frameCount.drawn++;
    this.stats.drawCalls = this.renderer.info.render.calls;
    this.stats.triangles = this.renderer.info.render.triangles;
  }

  // ───────────────────────── Replay instantané & mode photo (src/replay) ─────────────────────────

  /** Replay disponible : comme la photo, sauf en relais (l'enregistrement ne sait pas qui conduisait) et en Conjugaison (ni quelles réponses étaient affichées). */
  private canReplay(): boolean {
    return this.canPhoto() && !this.race.relais && !this.race.conjugaison;
  }

  /** Photo disponible : course solo hors ligne (pas en écran partagé). */
  private canPhoto(): boolean {
    return this.mode === 'race' && !this.net && this.localPlayers === 1 && !this.tutorial.active;
  }

  private get replayContext(): ReplayFrameContext {
    const c = this.replayCtx;
    c.models = this.models;
    c.renderPos = this.renderPos;
    c.track = this.track;
    return c;
  }

  /** Événement de course → tampon du replay + invite « V : revoir » (arrivée, gros coup reçu). */
  private replayEvent(e: GameEvent): void {
    const rp = this.replay;
    rp.onEvent(e);
    if (e.racerId === 0 && e.type === 'finish') rp.offer('finish');
    else if (e.targetId === 0 && isBigHit(e) && !this.race.racers[0].finished) rp.offer('hit');
  }

  /** Lance un replay (`last` = 10 dernières s) ; la simulation est suspendue jusqu'à la fin. */
  startReplay(kind: ReplayKind): boolean {
    if (!this.canReplay()) {
      this.hud.toast(t('game.replaySolo'));
      return false;
    }
    if (!this.replay.start(kind, this.replayContext)) {
      this.hud.toast(t('game.replayNone'));
      return false;
    }
    this.statusIcons.root.visible = false;
    this.telegraph.mesh.visible = false;
    HeadLook.setCamera(this.cameraRig.camera);
    this.audio.setPaused(true);
    this.input.clearEdges();
    return true;
  }

  /** Fin du replay : retour à l'état d'avant (course, pause ou tableau final). */
  stopReplay(): void {
    if (!this.replay.playing) return;
    if (this.replay.photo.open) this.closePhoto();
    this.replay.stop();
    this.statusIcons.root.visible = true;
    this.telegraph.mesh.visible = true;
    HeadLook.setCamera(null);
    this.cameraRig.snap();
    this.acc = 0;
    this.audio.setPaused(this.paused);
    this.input.clearEdges();
  }

  /** Mode photo (F / pause) : jeu figé, caméra libre autour du kart du joueur. */
  openPhoto(): boolean {
    if (this.replay.photo.open) return false;
    if (!this.canPhoto()) {
      this.hud.toast(t('game.photoSolo'));
      return false;
    }
    const m = this.models[0];
    const r = this.race.racers[0];
    if (!m || !r) return false;
    const yaw = this.replay.playing ? this.replay.views[0].yaw : this.race.playerKart.yaw;
    this.replay.photo.enter({ root: m.root, yaw, name: r.character.name, catchphrase: cheerCatchphrase(r.character) });
    HeadLook.setCamera(this.cameraRig.camera);
    this.audio.setPaused(true);
    this.input.clearEdges();
    return true;
  }

  closePhoto(): void {
    const ph = this.replay.photo;
    if (!ph.open) return;
    ph.exit();
    this.replay.overlay.hideHud(this.replay.playing ? 'all' : 'none');
    if (!this.replay.playing) {
      HeadLook.setCamera(null);
      this.cameraRig.snap();
      this.acc = 0;
      this.audio.setPaused(this.paused);
    }
    this.input.clearEdges();
  }

  /** Ferme replay et photo (nouvelle course, menus). */
  private leaveReplayModes(): void {
    if (this.replay.photo.open) this.closePhoto();
    if (this.replay.playing) this.stopReplay();
    this.replay.overlay.hidePrompt();
  }

  /** Frame pendant le replay ou le mode photo (pas de simulation). */
  private replayFrame(dt: number): void {
    this.speedLines.show(0, 1);
    const input = this.input;
    input.poll();
    input.consumeHelp();
    input.consumeMinimap();
    input.consumeStart();
    input.consumeReset();
    input.consumeReset(1);
    const back = input.consumePause();
    const photoKey = input.consumePhoto();
    input.consumeReplay();
    input.clearMenuActions();
    const rp = this.replay;
    if (rp.photo.open) {
      if (back || photoKey) this.closePhoto();
      else {
        rp.photo.update(dt);
        // visage du pilote tourné vers l'objectif (le regard est animé même jeu figé)
        const m = this.models[0];
        if (m) {
          m.look.lookAtCamera(0.5);
          m.look.update(dt, rp.playing ? rp.views[0] : this.race.playerKart, m.root);
        }
      }
    } else if (rp.playing) {
      if (photoKey) this.openPhoto();
      else if (back || !rp.frame(dt, this.replayContext)) this.stopReplay();
    }
    if (this.track.updateCrowd) {
      // la foule s'écarte des karts rejoués, pas de ceux de la course en pause
      while (this.replayPos.length < this.models.length) this.replayPos.push(new THREE.Vector3());
      for (let i = 0; i < this.models.length; i++) this.replayPos[i].copy(this.models[i].root.position);
      this.track.updateCrowd(this.race.raceTime, this.replayPos, this.models.length);
    }
    // ralenti : le spectacle revient à l'heure des images rejouées (les karts ne traversent pas les chars)
    this.track.updateShow?.(this.race.raceTime - (rp.playing ? rp.simTime - rp.t : 0), leadLaps(this.race, this.track.length), this.race.laps);
    const p = this.renderPos[0];
    if (p) {
      focusShadow(this.sun, p, this.cameraRig.camera.getWorldDirection(_camFwd));
    }
    this.emptyPools?.sync();
    this.effectBatch?.sync(this.renderer, this.scene, this.cameraRig.camera);
    this.renderer.render(this.scene, this.cameraRig.camera);
    this.stats.drawCalls = this.renderer.info.render.calls;
    this.stats.triangles = this.renderer.info.render.triangles;
  }

  /**
   * Rivaux entre la caméra et le joueur (ou collés à la caméra) : fondu vers CAMERA_OCCLUSION_OPACITY,
   * étiquette de nom masquée. Le kart joueur n'est jamais estompé.
   */
  /** Vue unique : étiquettes dimensionnées pour rester lisibles à distance (hauteur mini à l'écran). */
  private fitTags(): void {
    const cam = this.cameraRig.camera;
    const vh = this.viewH; // `innerHeight` forcerait une mise en page à chaque image
    for (let i = 0; i < this.tags.length; i++) {
      const t = this.tags[i];
      if (t && t.sprite.visible) t.fit(this.renderPos[i].distanceTo(cam.position), vh, cam.fov);
    }
  }

  private updateOcclusion(dt: number): void {
    const cam = this.cameraRig.camera.position;
    const look = this.cameraRig.lookTarget;
    const me = this.camFollow[0]; // kart regardé (le sien, ou celui d'un autre en spectateur)
    _pCenter.copy(this.renderPos[me] ?? this.renderPos[0]);
    _pCenter.y += KART_CENTER_Y;
    const blend = 1 - Math.exp(-CAMERA_OCCLUSION_FADE_RATE * dt);
    // Conjugaison : aucun nom devant les réponses tant qu'une question ou son résultat est affiché.
    const conj = this.race.conjugaison;
    const noTags = conj !== null && (conj.visible || conj.messageTime > 0);
    const fluid = this.graphics.fluidTier >= 2;
    for (let i = 0; i < this.models.length; i++) {
      _kCenter.copy(this.renderPos[i]);
      _kCenter.y += KART_CENTER_Y;
      const occ = i !== me && isOccluding(cam, _pCenter, look, _kCenter);
      const m = this.models[i];
      const target = occ ? CAMERA_OCCLUSION_OPACITY : 1;
      let o = m.opacity + (target - m.opacity) * blend;
      if (Math.abs(o - target) < 0.01) o = target;
      if (o !== m.opacity) m.setOpacity(o);
      const hide = noTags || suitcaseCode(this.race.track, i) !== 0 || (fluid && this.tags[i]?.kind === 'bot') || shouldHideTag(cam, _pCenter, _kCenter, occ);
      const tag = this.tags[i];
      if (tag && hide !== this.tagHidden[i]) {
        this.tagHidden[i] = hide;
        tag.sprite.visible = !hide;
      }
    }
  }

  /** Écran partagé : sons dérivés des compteurs du kart de J2 (mini-turbo, figure, atterrissage, mur). */
  private p2Sounds(k: Kart): void {
    const s2 = this.snd2;
    if (k.miniTurboCount !== s2.mini) {
      s2.mini = k.miniTurboCount;
      this.sfx('miniturbo', Math.max(1, Math.min(3, k.lastMiniTurboLevel)));
    }
    if (k.trickStartCount !== s2.trick) {
      s2.trick = k.trickStartCount;
      this.sfx('trick');
    }
    if (k.airborne) s2.airPeak = Math.max(s2.airPeak, k.airTime);
    if (k.landingCount !== s2.landing) {
      s2.landing = k.landingCount;
      this.sfx('landing', Math.min(1, s2.airPeak / LANDING_FULL_AIRTIME));
    }
    if (!k.airborne) s2.airPeak = 0;
    if (k.wallHitCount !== s2.wall) {
      s2.wall = k.wallHitCount;
      this.sfx('wallHit', Math.max(0.2, Math.min(1, Math.abs(s2.prevSpeed) / Math.max(1, k.vmax))));
    }
    s2.prevSpeed = k.speed;
  }

  /** Moteurs, écouteur 3D, sons dérivés des compteurs du kart joueur, musique (dernier tour / fin). */
  /** Tempête : rafale annoncée près d'un joueur de ce poste (une fois par rafale), crème ou farine reçue. */
  private stormSounds(): void {
    const race = this.race;
    let gust = false;
    let hits = 0;
    let flour = false;
    for (let i = 0; i < this.localPlayers && i < race.karts.length; i++) {
      const k = race.karts[i];
      gust ||= gustSide(race.track, k) !== 0;
      hits += k.splatCount;
      flour ||= k.flourTime > STORM_SCREEN_TIME - 0.2;
    }
    if (gust && !this.sndGust) this.audio.playStorm('gust');
    this.sndGust = gust;
    if (hits > this.sndSplats) this.audio.playStorm(flour ? 'flour' : 'cream');
    this.sndSplats = hits;
  }
  /** Vague de basses prise par un joueur de ce poste : ressort si elle est bien prise, choc sourd sinon. */
  private bassSounds(): void {
    let [good, bad] = [0, 0];
    for (let i = 0; i < this.localPlayers && i < this.race.karts.length; i++) {
      good += this.race.karts[i].bassGoodCount;
      bad += this.race.karts[i].bassBadCount;
    }
    if (good > this.sndBassGood) this.sfx('trick');
    if (bad > this.sndBassBad) this.sfx('landing', 0.5);
    this.sndBassGood = good;
    this.sndBassBad = bad;
  }
  private sndBassGood = 0;
  private sndBassBad = 0;
  private sndGust = false;
  private sndSplats = 0;

  private updateAudio(dt: number, live: boolean): void {
    const race = this.race;
    const cam = this.cameraRig.camera;
    _camPos.copy(cam.position);
    cam.getWorldDirection(_camFwd);
    if (this.localPlayers > 1) this.p2EnginePos.copy(_camPos).addScaledVector(_camFwd, 2);
    const pa = _playerAudio;
    if (!live) {
      // menus / pause : moteur au ralenti, pas de bots
      pa.speed = 0;
      pa.throttle = 0;
      pa.drifting = false;
      pa.driftLevel = 0;
      pa.airborne = false;
      pa.boosting = false;
      pa.boostLevel = 0;
      pa.roulette = false;
      for (let i = 0; i < this.botEngines.length; i++) this.botEngines[i].speed = 0;
      this.audio.setBotEngines(this.mode === 'race' ? this.botEngines : NO_BOTS);
      this.audio.update(dt, _listener, pa);
      return;
    }
    this.audio.setBotEngines(this.botEngines);
    const k = race.playerKart;
    const me = race.racers[0];
    pa.speed = k.speed;
    pa.maxSpeed = k.vmax;
    pa.throttle = me.input.throttle;
    pa.drifting = k.drifting;
    pa.driftLevel = k.driftLevel;
    pa.airborne = k.airborne;
    pa.boosting = k.boosting;
    pa.boostLevel = boostLevel(k.boostTime, k.boostMult);
    // Écran partagé : une seule sortie son, le vent suit le turbo le plus fort des deux joueurs.
    if (this.localPlayers > 1) pa.boostLevel = Math.max(pa.boostLevel, boostLevel(race.karts[1].boostTime, race.karts[1].boostMult));
    pa.onSurface = k.onSurface;
    pa.roulette = me.rouletteTime > 0;
    for (let i = 0; i < this.botEngines.length; i++) this.botEngines[i].speed = race.karts[i + 1].speed;

    if (pa.roulette && !this.sndRoulette) this.sfx('itemBox');
    this.sndRoulette = pa.roulette;
    if (k.miniTurboCount !== this.sndMiniTurbo) {
      this.sndMiniTurbo = k.miniTurboCount;
      this.sfx('miniturbo', Math.max(1, Math.min(3, k.lastMiniTurboLevel)));
    }
    if (k.trickStartCount !== this.sndTrick) {
      this.sndTrick = k.trickStartCount;
      this.sfx('trick');
    }
    if (k.airborne) this.sndAirPeak = Math.max(this.sndAirPeak, k.airTime);
    if (k.landingCount !== this.sndLanding) {
      this.sndLanding = k.landingCount;
      this.sfx('landing', Math.min(1, this.sndAirPeak / LANDING_FULL_AIRTIME));
    }
    if (!k.airborne) this.sndAirPeak = 0;
    if (k.wallHitCount !== this.sndWall) {
      this.sndWall = k.wallHitCount;
      this.sfx('wallHit', Math.max(0.2, Math.min(1, Math.abs(this.sndPrevSpeed) / Math.max(1, k.vmax))));
    }
    this.sndPrevSpeed = k.speed;
    if (this.localPlayers > 1 && race.karts[1]) this.p2Sounds(race.karts[1]);
    if (race.track.storm) this.stormSounds();
    if (race.track.bass) this.bassSounds();

    // 1 tour : musique « dernier tour » dès le feu vert.
    if (!this.sndFinalLap && race.phase === 'racing' && me.lap === race.laps && !me.finished) {
      this.sndFinalLap = true;
      this.audio.setFinalLap(true);
    }
    if (!this.sndResults && (this.hud.resultsOpen || this.battle?.resultsOpen)) {
      this.sndResults = true;
      this.audio.stopMusic();
      if (this.battle?.resultsOpen) track('battle_finish', { won: this.battle.debug().winnerId === 0 ? 1 : 0 });
    }
    this.audio.update(dt, _listener, pa);
  }
}

const NO_BOTS: BotEngineState[] = [];
/** Démo derrière les menus, sous un voile : inutile de la dessiner en haute résolution. */
const MENU_PIXEL_RATIO = 1;

/** Ligne du résumé des records (tableau final) pour un humain. */
function resultsLine(f: FinishRecordResult, duo: boolean, laps: number, rank: number): string {
  const who = duo ? `<span class="ptag p${f.racerId + 1}">${playerTag(f.racerId)}</span> ` : '';
  const first = `<small class="rec-first">${t('game.firstTime')}</small>`;
  const quietTotal = f.totalRank === 1 && !celebratesRecord(f.previousTotalRecord, rank);
  const quietLap = f.lapRecord && !celebratesRecord(f.previousLapRecord, rank);
  // Un seul « premier temps enregistré » : à côté du temps total s'il compte, sinon du tour.
  const lapTxt = quietLap
    ? quietTotal
      ? ''
      : first
    : f.lapRecord
    ? `<b style="color:#3fe07a">${t('hud.newLapRecord')}</b>${f.previousLapRecord !== null ? ` <small>${t('game.formerRecord', { time: formatTime(f.previousLapRecord) })}</small>` : ''}`
    : f.previousLapRecord !== null
      ? `<small>${t('game.recordIs', { time: formatTime(f.previousLapRecord) })}</small>`
      : '';
  const medal = f.totalRank === 1 ? '🥇' : f.totalRank === 2 ? '🥈' : f.totalRank === 3 ? '🥉' : '';
  const totTxt = quietTotal
    ? first
    : f.totalRank === 1
      ? `<b style="color:#ffd23f">${medal} ${laps === 1 ? t('game.recordSingle') : t('game.recordLaps', { n: laps })}</b>`
      : f.totalRank > 0
        ? `${medal} <small>${t('game.topFive', { rank: ordinal(f.totalRank) })}${f.previousTotalRecord !== null ? ` · ${t('hud.recordShort')} ${formatTime(f.previousTotalRecord)}` : ''}</small>`
        : f.previousTotalRecord !== null
          ? `<small>${t('game.recordIs', { time: formatTime(f.previousTotalRecord) })}</small>`
          : '';
  const assisted = f.assisted ? ' <small class="rec-assisted" title="' + t('hud.assist') + '">' + t('hud.assisted') + '</small>' : '';
  return `<div class="rec-line" data-racer="${f.racerId}">${who}${assisted}${t('game.bestLap')} <b>${formatTime(f.bestLap)}</b> ${lapTxt}<br/>${t('game.totalTime')} <b>${formatTime(f.totalTime)}</b> ${totTxt}</div>`;
}
/** Temps de vol (s) pour lequel le son d'atterrissage est à pleine intensité. */
const LANDING_FULL_AIRTIME = 1.2;
