/**
 * Qualité graphique (perf) : préréglages Auto / Haute / Moyenne / Basse + résolution dynamique.
 *
 * - Le coût dominant mesuré sur Mac Retina est le remplissage GPU : à devicePixelRatio 2 le canvas fait
 *   4× les pixels d'un écran standard (+ MSAA + ombres). On plafonne donc le pixelRatio (1,5 en Auto/Haute).
 * - Auto : paliers de résolution (1,25 → 1,0 → 0,85, ombres 1536 puis 1024 ; 1,5 reste à la qualité Haute) pilotés par deux signaux moyennés
 *   sur 1 s : les images en retard (> 17,5 ms à 60 images par seconde) et la PART du temps occupée (processeur + GPU
 *   quand on sait le mesurer). Tenir la cadence de justesse fait chauffer : au-delà de 62 % pendant 3 s, on descend ;
 *   sous 36 % pendant 5 s, on remonte. L'écart entre les deux seuils dépasse le gain d'un palier : pas de yoyo.
 * - Téléphone : mêmes règles, derniers paliers sans ombres.
 * - En ligne, mode Fluide (Auto et Basse) : un poste qui saccade gêne toute la course, jouer passe avant l'image. Des
 *   paliers sous la qualité Basse coupent ombres, foules, petits décors et résolution (0,6 au minimum), puis passent à 30
 *   images par seconde régulières si 60 sont hors d'atteinte. Réaction en une demi-seconde. Un téléphone commence déjà
 *   allégé. Le palier atteint sert de départ à la course suivante. Un choix explicite (Haute, Moyenne) est respecté.
 * - Économie de batterie : qualité Basse et 30 images par seconde, sans effacer les autres choix. Batterie presque vide,
 *   elle s'active d'elle-même au départ d'une course (`autoEco`), sauf si le joueur a déjà choisi.
 * - Haute / Moyenne / Basse : réglages fixes (pas de résolution dynamique).
 * Persisté dans localStorage (`elysee-kart.graphics`). Constantes de rendu (pas de gameplay) : vivent ici.
 *
 * `?quality=…` (src/mobile) : `setManaged(false)` laisse un autre système piloter pixelRatio/ombres.
 */
import * as THREE from 'three';
import { SHADOW_MAP } from './shadowFocus';
import type { FluidTier } from './FluidDecor';
import { t } from '../i18n';

export type GraphicsPreset = 'auto' | 'high' | 'medium' | 'low';
export const GRAPHICS_PRESETS_ORDER: readonly GraphicsPreset[] = ['auto', 'high', 'medium', 'low'];
export const GRAPHICS_PRESET_LABELS: Record<GraphicsPreset, string> = {
  auto: t('gfx.auto'),
  high: t('gfx.high'),
  medium: t('gfx.medium'),
  low: t('gfx.low'),
};
export const GRAPHICS_PREFS_KEY = 'elysee-kart.graphics';

export interface GraphicsSettings {
  /** pixelRatio maximal (borné par devicePixelRatio). */
  maxPixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Densité des particules (Particles.densityScale). */
  particleScale: number;
  /** Multiplicateur des distances de LOD du décor (< 1 = détails coupés plus tôt). */
  lodScale: number;
  /** Résolution dynamique active. */
  dynamic: boolean;
}

export const GRAPHICS_PRESETS: Record<GraphicsPreset, GraphicsSettings> = {
  auto: { maxPixelRatio: 1.25, shadows: true, shadowMapSize: SHADOW_MAP, particleScale: 1, lodScale: 1, dynamic: true },
  high: { maxPixelRatio: 1.5, shadows: true, shadowMapSize: SHADOW_MAP, particleScale: 1, lodScale: 1, dynamic: false },
  medium: { maxPixelRatio: 1.25, shadows: true, shadowMapSize: 1024, particleScale: 0.7, lodScale: 0.75, dynamic: false },
  low: { maxPixelRatio: 1, shadows: false, shadowMapSize: 1024, particleScale: 0.5, lodScale: 0.5, dynamic: false },
};

/** Téléphone : petites ombres, moins de particules. */
export const MOBILE_GRAPHICS_PRESETS: Record<GraphicsPreset, GraphicsSettings> = {
  auto: { maxPixelRatio: 1.25, shadows: true, shadowMapSize: 1024, particleScale: 0.5, lodScale: 1, dynamic: true },
  high: { maxPixelRatio: 1.5, shadows: true, shadowMapSize: 1024, particleScale: 1, lodScale: 1, dynamic: false },
  medium: { maxPixelRatio: 1.25, shadows: true, shadowMapSize: 1024, particleScale: 0.5, lodScale: 0.75, dynamic: false },
  low: { maxPixelRatio: 1, shadows: false, shadowMapSize: 1024, particleScale: 0.5, lodScale: 0.5, dynamic: false },
};
export const ECO_KEY = 'elysee-kart.eco';
/** Cadence de l'économie de batterie. */
export const ECO_FPS = 30;

/** Paliers de la résolution dynamique (pixelRatio, taille de shadow map). */
export interface DynLevel {
  pixelRatio: number;
  shadowMapSize: number;
  /** false = ombres coupées à ce palier. */
  shadows?: boolean;
  /** Mode Fluide (en ligne) : allègement du décor, des visages et des étiquettes (`FluidDecor`). */
  fluid?: FluidTier;
  /** Brouillard rapproché (× distance). */
  fog?: number;
  /** Remplacent les valeurs du préréglage. */
  lodScale?: number;
  particleScale?: number;
  /** Cadence imposée (images par seconde). */
  fps?: number;
}
export const DYN_LEVELS: readonly DynLevel[] = [
  { pixelRatio: 1.25, shadowMapSize: SHADOW_MAP },
  { pixelRatio: 1.0, shadowMapSize: 1024 },
  { pixelRatio: 0.85, shadowMapSize: 1024 },
];
export const MOBILE_DYN_LEVELS: readonly DynLevel[] = [
  { pixelRatio: 1.25, shadowMapSize: 1024 },
  { pixelRatio: 1.0, shadowMapSize: 1024 },
  { pixelRatio: 1.0, shadowMapSize: 1024, shadows: false },
  { pixelRatio: 0.85, shadowMapSize: 1024, shadows: false },
];
const FLUID_LEVELS: readonly DynLevel[] = [
  { pixelRatio: 1.0, shadowMapSize: 1024, shadows: false, fluid: 1, lodScale: 0.5, particleScale: 0.4 },
  { pixelRatio: 0.85, shadowMapSize: 1024, shadows: false, fluid: 2, fog: 0.75, lodScale: 0.4, particleScale: 0.3 },
  { pixelRatio: 0.7, shadowMapSize: 1024, shadows: false, fluid: 3, fog: 0.6, lodScale: 0.3, particleScale: 0.2 },
  { pixelRatio: 0.6, shadowMapSize: 1024, shadows: false, fluid: 3, fog: 0.5, lodScale: 0.25, particleScale: 0.15 },
  { pixelRatio: 0.6, shadowMapSize: 1024, shadows: false, fluid: 3, fog: 0.5, lodScale: 0.25, particleScale: 0.15, fps: 30 },
];
/** Course en ligne : mode Fluide. Un ordinateur part de la qualité Auto habituelle, un téléphone au milieu de l'échelle. */
export const ONLINE_LEVELS: readonly DynLevel[] = [{ pixelRatio: 1.25, shadowMapSize: SHADOW_MAP }, { pixelRatio: 1.0, shadowMapSize: 1024 }, ...FLUID_LEVELS];
/** Premier palier sans ombres (départ en qualité Basse). */
export const ONLINE_LOW_LEVEL = 2;
export const MOBILE_ONLINE_LEVELS: readonly DynLevel[] = FLUID_LEVELS;
export const MOBILE_ONLINE_LEVEL = 1;
/** Brouillard rapproché : jamais plus près que ceci (m), la route doit rester lisible. */
export const FLUID_FOG_MIN = 150;
/** Mode Fluide, à partir du palier 2 : visages masqués au-delà de cette distance (m), étiquettes des bots retirées. */
export const FLUID_FACE_DIST = 16;
/** Particules des autres karts : distance maximale (m) en mode Fluide. */
export const FLUID_FX_FAR = 30;
/** En ligne, on décide plus vite : fenêtre et délai entre deux changements (s) ; deux paliers d'un coup au-delà de FAST_FAR × le budget. */
export const FAST_WINDOW = 0.5;
export const FAST_COOLDOWN = 1;
export const FAST_FAR = 1.6;
/** Budget de référence des seuils ci-dessous (ms) : 60 images par seconde. */
export const DYN_REF_MS = 1000 / 60;
/** Fenêtre de moyenne (s). */
export const DYN_WINDOW = 1;
/** Baisse d'un palier si le temps de frame moyen dépasse (ms). */
export const DYN_DOWN_MS = 17.5;
/** Cadence tenue : temps de frame moyen au plus égal à (ms). */
export const DYN_VSYNC_MS = 17.2;
/** Part du temps occupée (travail / budget) au-delà de laquelle on descend, et nombre de fenêtres consécutives. */
export const DYN_HOT_SHARE = 0.62;
export const DYN_HOT_WINDOWS = 3;
/** Part sous laquelle on remonte, et nombre de fenêtres consécutives. */
export const DYN_COOL_SHARE = 0.36;
export const DYN_COOL_WINDOWS = 5;
/** Délai minimal entre deux changements de palier (s). */
export const DYN_COOLDOWN = 2;
/** Remontée bloquée après une baisse (s), doublée à chaque rechute (max DYN_UP_BLOCK_MAX). */
export const DYN_UP_BLOCK = 8;
export const DYN_UP_BLOCK_MAX = 120;
/** Une rechute = baisse survenue moins de DYN_RELAPSE s après une remontée. */
export const DYN_RELAPSE = 6;
/** Frames plus longues que ceci (onglet en arrière-plan, chargement) ignorées (ms). */
export const DYN_HITCH_MS = 100;

/**
 * Résolution dynamique (logique pure, testable) : `push(frameMs, workMs)` à chaque frame active ;
 * renvoie true si le palier `level` a changé.
 */
export class DynamicResolution {
  /** Index du palier courant dans `levels`. */
  level = 0;
  private sumMs = 0;
  private sumWork = 0;
  private count = 0;
  private winTime = 0;
  private budget = DYN_REF_MS;
  private sinceChange = 0;
  private upBlock = 0;
  private upBlockLen = DYN_UP_BLOCK;
  private sinceUp = Infinity;
  private hot = 0;
  private cool = 0;

  private longest = 0;
  private wasHitch = false;

  /** `fast` : en ligne, réagit en une demi-seconde. */
  constructor(
    readonly levels: readonly DynLevel[] = DYN_LEVELS,
    private readonly fast = false,
  ) {}

  get current(): DynLevel {
    return this.levels[this.level];
  }

  reset(level = 0): void {
    this.level = Math.max(0, Math.min(this.levels.length - 1, level));
    this.clearWindow();
    this.hot = this.cool = 0;
    this.sinceChange = 0;
  }

  private clearWindow(): void {
    this.sumMs = 0;
    this.sumWork = 0;
    this.count = 0;
    this.winTime = 0;
    this.longest = 0;
  }

  /**
   * Un échantillon : durée de la frame (ms, entre deux images rendues) et travail mesuré (ms, processeur + GPU s'il est connu).
   * `budgetMs` = intervalle visé par le limiteur : les seuils, définis pour 60 images par seconde, s'y adaptent
   * (à 30 images par seconde, 33 ms par image n'est pas un retard).
   */
  push(frameMs: number, workMs = frameMs, budgetMs = DYN_REF_MS): boolean {
    if (budgetMs !== this.budget) {
      // Changement de cadence (pause, tableau final) : on ne mélange pas deux régimes dans la même moyenne.
      if (Math.abs(budgetMs - this.budget) > 1) this.clearWindow();
      this.budget = budgetMs;
    }
    if (!(frameMs > 0)) return false;
    if (frameMs > DYN_HITCH_MS) {
      // Une image très longue est un accident ; deux de suite, un appareil dépassé (en ligne seulement).
      const again = this.wasHitch;
      this.wasHitch = true;
      if (!this.fast || !again) return false;
      frameMs = DYN_HITCH_MS;
    } else this.wasHitch = false;
    const dt = frameMs / 1000;
    this.sinceChange += dt;
    this.sinceUp += dt;
    if (this.upBlock > 0) this.upBlock = Math.max(0, this.upBlock - dt);
    this.sumMs += frameMs;
    this.sumWork += workMs;
    this.count++;
    this.winTime += dt;
    if (frameMs > this.longest) this.longest = frameMs;
    if (this.winTime < (this.fast ? FAST_WINDOW : DYN_WINDOW)) return false;
    // Fenêtre courte : une seule image longue ne doit pas décider.
    const trim = this.fast && this.count > 4;
    const mean = trim ? (this.sumMs - this.longest) / (this.count - 1) : this.sumMs / this.count;
    const work = this.sumWork / this.count;
    this.clearWindow();
    const k = budgetMs / DYN_REF_MS;
    const windows = this.fast ? DYN_WINDOW / FAST_WINDOW : 1; // mêmes durées dans les deux cas
    const share = work / budgetMs;
    const late = mean > DYN_DOWN_MS * k;
    this.hot = share > DYN_HOT_SHARE ? this.hot + 1 : 0;
    this.cool = share < DYN_COOL_SHARE && mean <= DYN_VSYNC_MS * k ? this.cool + 1 : 0;
    if (this.sinceChange < (this.fast ? FAST_COOLDOWN : DYN_COOLDOWN)) return false;
    if ((late || this.hot >= DYN_HOT_WINDOWS * windows) && this.level < this.levels.length - 1) {
      // rechute juste après une remontée : on bloque la remontée de plus en plus longtemps
      if (this.sinceUp < DYN_RELAPSE) this.upBlockLen = Math.min(DYN_UP_BLOCK_MAX, this.upBlockLen * 2);
      this.upBlock = this.upBlockLen;
      this.level = Math.min(this.levels.length - 1, this.level + (this.fast && mean > budgetMs * FAST_FAR ? 2 : 1));
      this.sinceChange = 0;
      this.hot = this.cool = 0;
      return true;
    }
    if (this.cool >= DYN_COOL_WINDOWS * windows && this.level > 0 && this.upBlock <= 0) {
      this.level--;
      this.sinceChange = 0;
      this.sinceUp = 0;
      this.hot = this.cool = 0;
      return true;
    }
    return false;
  }
}

/** Préréglage persisté (défaut : auto). */
export function loadGraphicsPreset(storage: Pick<Storage, 'getItem'> | null = safeStorage()): GraphicsPreset {
  try {
    const v = storage?.getItem(GRAPHICS_PREFS_KEY);
    return v === 'auto' || v === 'high' || v === 'medium' || v === 'low' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

/**
 * Antialias voulu au démarrage : coupé en qualité Basse et en économie de batterie. WebGL le fixe à la création du
 * rendu : un changement ne vaut qu'au lancement suivant (dit dans le panneau Graphismes).
 */
export function wantsAntialias(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  return loadGraphicsPreset(storage) !== 'low' && !loadEco(storage);
}

export function loadEco(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  try {
    return storage?.getItem(ECO_KEY) === '1';
  } catch {
    return false;
  }
}

function ecoAnswered(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  try {
    return (storage?.getItem(ECO_KEY) ?? null) !== null;
  } catch {
    return false;
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Cibles pilotées par le contrôleur de qualité. */
export interface QualityControlTargets {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  particles: { densityScale: number };
  /** Rappel quand l'échelle de LOD change (le Game la combine avec l'écran partagé). */
  onLodScale?: (scale: number) => void;
  /** Mode Fluide : allègement et brouillard du palier (0 et 1 = image normale). */
  onFluid?: (tier: FluidTier, fog: number) => void;
  /** Passe d'ombres suspendue (true) ou rendue : `Game` la coupe sans recompiler les matériaux. */
  onShadowPass?: (on: boolean) => void;
  /** Finitions (ombre de contact, liseré, nuit relevée) affichées ou non. */
  onFinish?: (on: boolean) => void;
}

/** Contrôleur de qualité branché sur le renderer du Game (`game.graphics`). */
export class GraphicsQuality {
  preset: GraphicsPreset;
  dyn = new DynamicResolution();
  /** Profil téléphone (préréglages et paliers dédiés). */
  mobile = false;
  private ecoOn: boolean;
  /** Économie activée d'elle-même (batterie presque vide) : non mémorisée. */
  private ecoSelf = false;
  /** Le joueur a déjà dit oui ou non à l'économie (mémorisé). */
  ecoDecided: boolean;
  /** Course en ligne en cours. */
  private online = false;
  /** false = un autre système (mobile) pilote pixelRatio / ombres ; on ne touche plus à rien. */
  managed = true;
  /** pixelRatio maximal imposé par l'autre système quand `managed` est faux. */
  externalRatio = 1.5;
  /** Carte d'ombres de l'autre système quand `managed` est faux. */
  externalShadowMap = 1024;
  /** Plafond de la carte d'ombres (écran partagé). */
  private shadowCap = Infinity;
  /** Plafond passager (démo derrière les menus), appliqué quel que soit le système qui pilote. */
  private ratioCap = Infinity;
  /** Changements de palier dynamiques (debug / tests). */
  dynChanges = 0;
  onChange: (() => void) | null = null;
  private readonly t: QualityControlTargets;

  constructor(targets: QualityControlTargets, preset: GraphicsPreset = loadGraphicsPreset()) {
    this.t = targets;
    this.preset = preset;
    this.ecoOn = loadEco();
    this.ecoDecided = ecoAnswered();
    this.apply();
  }

  get settings(): GraphicsSettings {
    const presets = this.mobile ? MOBILE_GRAPHICS_PRESETS : GRAPHICS_PRESETS;
    if (!this.fluid) return presets[this.ecoOn ? 'low' : this.preset];
    const base = this.mobile ? presets.low : presets[this.preset];
    const l = this.dyn.current;
    const s = this.fluidSettings;
    s.maxPixelRatio = base.maxPixelRatio;
    s.shadows = base.shadows;
    s.shadowMapSize = base.shadowMapSize;
    s.particleScale = l.particleScale ?? base.particleScale;
    s.lodScale = l.lodScale ?? base.lodScale;
    return s;
  }

  private readonly fluidSettings: GraphicsSettings = { ...GRAPHICS_PRESETS.auto };
  /** Dernier palier d'une course en ligne : la suivante en repart. */
  private learned = -1;

  /** En ligne sans choix de qualité plus élevée : mode Fluide. */
  get fluid(): boolean {
    return this.online && this.managed && !this.ecoOn && (this.preset === 'auto' || this.preset === 'low');
  }

  /** Allègement en cours (0 = image normale). */
  get fluidTier(): FluidTier {
    return this.fluid ? (this.dyn.current.fluid ?? 0) : 0;
  }

  /** Cadence imposée par le palier (0 = aucune). */
  get fpsCap(): number {
    return this.fluid ? (this.dyn.current.fps ?? 0) : 0;
  }

  /** Paliers et point de départ selon l'appareil, le réglage et le mode en ligne. */
  private rebuildLevels(): void {
    if (!this.fluid) this.dyn = new DynamicResolution(this.mobile ? MOBILE_DYN_LEVELS : DYN_LEVELS);
    else {
      this.dyn = new DynamicResolution(this.mobile ? MOBILE_ONLINE_LEVELS : ONLINE_LEVELS, true);
      const start = this.mobile ? MOBILE_ONLINE_LEVEL : this.preset === 'low' ? ONLINE_LOW_LEVEL : 0;
      this.dyn.reset(Math.max(start, this.learned));
    }
  }

  /** Début / fin d'une course en ligne. */
  setOnline(v: boolean): void {
    if (v === this.online) return;
    // Un palier de moins : un ralentissement passager ne condamne pas toute la soirée.
    if (this.fluid) this.learned = this.dyn.level - 1;
    this.online = v;
    this.rebuildLevels();
    this.apply();
  }

  /** Ombres affichées (préréglage et palier courant). */
  get shadows(): boolean {
    const s = this.settings;
    return s.shadows && !(s.dynamic && this.dyn.current.shadows === false);
  }

  /** Lignes de vitesse : coupées avec les ombres (qualité Basse, économie, appareil à la peine) et en mode Fluide. */
  get speedLines(): boolean {
    return this.shadows && this.fluidTier === 0 && (this.managed || this.externalRatio > 1);
  }

  /** Finitions (ombre de contact, liseré) : ordinateur seulement ; coupées sur téléphone, en Basse, en économie et en mode Fluide allégé. */
  get finish(): boolean {
    return !this.ecoOn && this.preset !== 'low' && this.fluidTier === 0 && this.managed && !this.mobile;
  }

  /** Téléphone : préréglages et paliers dédiés. */
  useMobileProfile(): void {
    this.mobile = true;
    this.rebuildLevels();
    this.apply();
  }

  /** L'antialias en cours ne correspond plus au réglage : il changera au prochain lancement. */
  get antialiasPending(): boolean {
    const on = this.t.renderer.getContext?.().getContextAttributes?.()?.antialias ?? true;
    return on === ((this.ecoOn && !this.ecoSelf) || this.preset === 'low');
  }

  /** Économie de batterie (mémorisée). */
  get eco(): boolean {
    return this.ecoOn;
  }

  /** L'économie en cours s'est activée d'elle-même. */
  get ecoAuto(): boolean {
    return this.ecoOn && this.ecoSelf;
  }

  /**
   * Au départ d'une course : `low` = batterie presque vide et débranchée. Active l'économie, ou rend le réglage d'avant.
   * Un choix du joueur (économie, qualité Haute ou Moyenne) n'est jamais remplacé. Vrai si elle vient de s'activer.
   */
  autoEco(low: boolean): boolean {
    if (this.ecoOn && !this.ecoSelf) return false;
    const want = low && !this.ecoDecided && (this.preset === 'auto' || this.preset === 'low');
    if (want === this.ecoOn) return false;
    this.setEco(want, false);
    this.ecoSelf = want;
    return want;
  }

  setEco(v: boolean, persist = true): void {
    this.ecoOn = v;
    this.ecoSelf = false;
    if (persist) {
      this.ecoDecided = true;
      try {
        safeStorage()?.setItem(ECO_KEY, v ? '1' : '0');
      } catch {
        /* non mémorisé */
      }
    }
    this.rebuildLevels();
    this.apply();
  }

  /** pixelRatio de la course (préréglage, palier dynamique, devicePixelRatio), hors plafond passager. */
  racePixelRatio(dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1): number {
    const s = this.settings;
    if (!this.managed) return Math.min(dpr, this.externalRatio);
    const cap = s.dynamic ? Math.min(s.maxPixelRatio, this.dyn.current.pixelRatio) : s.maxPixelRatio;
    // Écran non Retina : jamais au-dessus de 1 sauf palier < 1 (0,85).
    return Math.min(dpr, cap);
  }

  /** pixelRatio à appliquer maintenant. */
  targetPixelRatio(dpr?: number): number {
    return Math.min(this.racePixelRatio(dpr), this.ratioCap);
  }

  setPreset(p: GraphicsPreset, persist = true): void {
    this.preset = p;
    if (this.ecoOn) this.setEco(false, persist); // choisir une qualité quitte l'économie de batterie
    this.rebuildLevels();
    if (persist) {
      try {
        safeStorage()?.setItem(GRAPHICS_PREFS_KEY, p);
      } catch {
        /* non persisté */
      }
    }
    this.apply();
  }

  /** Plafonne la résolution (Infinity = aucun plafond). */
  setRatioCap(cap: number): void {
    if (cap === this.ratioCap) return;
    this.ratioCap = cap;
    this.applyRatio();
  }

  /** Plafonne la carte d'ombres (Infinity = aucun plafond). */
  setShadowCap(cap: number): void {
    this.shadowCap = cap;
    this.applyShadowMap();
  }

  private applyShadowMap(): void {
    const s = this.settings;
    const own = !this.managed ? this.externalShadowMap : s.dynamic ? Math.min(s.shadowMapSize, this.dyn.current.shadowMapSize) : s.shadowMapSize;
    const size = Math.min(own, this.shadowCap);
    const sh = this.t.sun.shadow;
    if (sh.mapSize.x === size || !this.shadows) return; // ombres suspendues : leur carte vide reste en place
    sh.mapSize.set(size, size);
    sh.map?.dispose();
    sh.map = null;
  }

  applyRatio(): void {
    const pr = this.targetPixelRatio();
    if (Math.abs(this.t.renderer.getPixelRatio() - pr) > 1e-3) this.t.renderer.setPixelRatio(pr);
  }

  /** Laisse (false) ou reprend (true) la main sur le renderer. */
  setManaged(v: boolean): void {
    this.managed = v;
    if (v) this.apply();
    else this.t.onFinish?.(this.finish);
  }

  /** Applique pixelRatio, ombres, particules, LOD (idempotent ; recompile seulement si les ombres basculent). */
  apply(): void {
    if (!this.managed) return;
    const { renderer, scene, particles } = this.t;
    const s = this.settings;
    this.applyRatio();
    // En ligne, un palier sans ombres suspend leur passe : changer les matériaux en pleine course les recompilerait.
    const shadows = this.fluid ? s.shadows : this.shadows;
    this.t.onShadowPass?.(this.shadows || !shadows);
    this.t.onFluid?.(this.fluidTier, this.fluid ? (this.dyn.current.fog ?? 1) : 1);
    if (renderer.shadowMap.enabled !== shadows) {
      renderer.shadowMap.enabled = shadows;
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        if (!m) return;
        if (Array.isArray(m)) for (const x of m) x.needsUpdate = true;
        else m.needsUpdate = true;
      });
    }
    this.applyShadowMap();
    this.t.onFinish?.(this.finish);
    particles.densityScale = s.particleScale;
    this.t.onLodScale?.(s.lodScale);
    this.onChange?.();
  }

  /** À chaque frame de course active : alimente la résolution dynamique (Auto uniquement). */
  update(frameMs: number, workMs: number, budgetMs = DYN_REF_MS): void {
    if (!this.managed || !this.settings.dynamic) return;
    if (this.dyn.push(frameMs, workMs, budgetMs)) {
      this.dynChanges++;
      this.apply();
    }
  }
}
