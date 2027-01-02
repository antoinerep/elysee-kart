/**
 * Bootstrap d'Élysée Kart. Expose `window.__game` (état de debug + hooks de test Playwright).
 * Villes, bots et objets, salon en ligne, Atelier et Bataille sont des morceaux chargés après l'écran titre (`core/chunks.ts`).
 */
import { isTouchUi } from './ui/Hud';
import { getA11yPrefs, updateA11yPrefs, type A11yPrefs } from './ui/a11yPrefs';
import type { CvdPickerDebug } from './ui/ColorBlindPicker';
import { Game, type GameStats, type LocalPlayerInfo, type StartRaceOptions, type TrackProvider } from './core/Game';
import type { ItemKind, KartInput, RacerState, TrackData } from './core/types';
import type { Kart } from './physics/Kart';
import type { Input } from './core/Input';
import type { RaceManager } from './core/RaceManager';
import type { AudioEngine } from './audio/AudioEngine';
import type { BattleDebug } from './battle/BattleMode';
import { TRACK_REGISTRY, VARIANT_LABELS, trackVariants } from './track/registry';
import type { HazardLookup } from './ui/Minimap';
import { registerServiceWorker, setupMobile, type MobileDebug } from './mobile';
import type { LobbyUI } from './net/LobbyUI';
import { loadMemo } from './net/resumeMemo';
import { roomFromUrl } from './net/roomCode';
import { lazy } from './core/chunks';
import { GHOST_URL_PARAM, decodeGhostParam, type GhostLinkResult } from './ghost/share';
import { setupAnalytics, type AnalyticsDebug, type AnalyticsUi } from './analytics/setup';
import type { TutorialDebug } from './tutorial/Tutorial';
import { FeedbackLauncher, type FeedbackDebug } from './feedback/launcher';
import { parseVariantTrackId, TRACK_VARIANT_IDS } from './track/variants/ids';
import type { ConjugaisonMode } from './conjugaison/ConjugaisonMode';
import { CONJ_LEVELS } from './conjugaison/verbs';
import { AboutPanel } from './ui/AboutPanel';
import { TITLE_FOOTER } from './ui/menuTexts';
import type { WorkshopDebug } from './ui/Workshop';
import type { CharacterDef, CustomDriverData } from './core/types';
import { customDriverToCode, encodeCustomDriver } from './custom/codec';
import { customCharacterList } from './data/characters';
import { attachGlideAudio } from './audio/glideAudio';
import { attachOrchestraAudio } from './audio/orchestra/orchestraAudio';
import { cityName, trackName, variantName } from './i18n/names';
import { t } from './i18n';
import { takeCrash, watchRun } from './core/crashWatch';
import { guardContext } from './render/contextGuard';
import { track } from './analytics';

const kit = lazy(() => import('./core/raceKit'));
const hazardModules = import.meta.glob<{ getHazards?: HazardLookup }>('./items/hazards.ts', { eager: true });
const hazards = hazardModules['./items/hazards.ts']?.getHazards;

export interface GameDebugApi {
  /**
   * Atelier (pilotes perso, src/custom) : état de l'éditeur, pilotes jouables, `show(id?)`, `set(champs)` (brouillon),
   * `save()`, `code()` (code de partage du brouillon), `bytes()` (taille de l'encodage binaire).
   */
  readonly workshop: WorkshopDebug & {
    characters: { id: string; name: string; custom: boolean }[];
    show(editId?: string | null): void;
    set(p: Partial<CustomDriverData>): void;
    save(): boolean;
    code(): string;
    bytes(): number;
  };
  /** En ligne (src/net) : rôle, pairs, ping, octets/s, état du pilote de course ; `ui` = écran du salon. */
  readonly net: Record<string, unknown>;
  /** Salon en ligne ; absent tant qu'il n'a pas été téléchargé (toujours présent pour un navigateur piloté). */
  readonly lobby: LobbyUI;
  setRoster(base: readonly CharacterDef[], customs?: readonly CharacterDef[]): void;
  game: Game;
  /** Grand Prix (src/grandprix) : coupe, manche, général, écrans ouverts ; `finishRace()` termine la manche (tests). */
  readonly gp: Record<string, unknown> & { finishRace(): void };
  readonly kart: Kart;
  readonly track: TrackData;
  input: Input;
  stats: GameStats;
  /** Moteur audio (Web Audio synthétique). */
  audio: AudioEngine;
  readonly started: boolean;
  readonly race: RaceManager;
  readonly racers: RacerState[];
  /** Mode Conjugaison : question, voie, temps restant, résultats (null dans les autres modes). */
  readonly conjugaison: ConjugaisonMode | null;
  /** Bots et objets chargés (false = suppléants internes, démo du menu). */
  readonly modules: { ai: boolean; items: boolean };
  /** Input virtuel du joueur local `player` (0 = J1 par défaut, 1 = J2 en écran partagé). */
  setVirtualInput(partial: Partial<KartInput> | null, player?: number): void;
  /** Joueurs locaux (J1 = `kart`, J2 en écran partagé) : kart, concurrent, caméra, viewport. */
  readonly players: LocalPlayerInfo[];
  /** Écran partagé : mise en page ('none' | 'horizontal' | 'vertical') et draw calls cumulés. */
  readonly split: { layout: string; pref: string; players: number; drawCalls: number; hudMessages: string };
  /** Course d'essai immédiate (sans menus ni compte à rebours), philippe 150cc + 7 bots. */
  start(): void;
  /** Immédiat si la ville est chargée (`await` sinon) ; faux : ville injoignable. */
  startRace(opts?: StartRaceOptions): void | Promise<boolean>;
  resetKart(player?: number): void;
  giveItem(racerId: number, kind: ItemKind): void;
  setSignatureCharge(racerId: number, v: number): void;
  /** v0.2.2 — occlusion caméra : opacité du kart i (1 = opaque), étiquette visible, remontée « collé derrière » (0..1). */
  kartOpacity(i: number): number;
  tagVisible(i: number): boolean;
  readonly cameraTailgate: number;
  /** v0.2.2 — minimap : affichée, coût moyen (ms), projection courante. */
  readonly minimap: { visible: boolean; ms: number; scale: number; preference: boolean; split: boolean };
  /** v0.2.3 — force l'usage de l'objet / de la signature d'un concurrent (bots compris). */
  forceUse(racerId: number, what: 'item' | 'signature'): void;
  /** v0.2.3 — lisibilité des pouvoirs : derniers bandeaux, fiche, journal, sous-titre, état des karts, télégraphe. */
  readonly powers: {
    lastAction: string;
    lastHit: string;
    lastCard: string;
    lastSubtitle: string;
    journal: string[];
    seen: string[];
    status: string[];
    telegraph: string;
  };
  showSubtitle(speaker: string, text: string, dur?: number): void;
  /** Voix branchée (AudioEngine.voice → sous-titres du HUD). */
  readonly voice: boolean;
  /** Vol plané : état du kart `player` (0 = J1) et compteurs ; `at(i)` pour un autre concurrent. */
  readonly glide: GlideDebug & { at(i: number): GlideDebug | null };
  /** Pièces « 1 € RF » : compteurs par kart, ramassées au total, pièces visibles (positions), groupes posés. */
  readonly coins: {
    counts: number[];
    collected: number[];
    fixed: number;
    active: number;
    positions: number[][];
    groups: { kind: string; t: number; count: number }[];
  };
  /** Mode mobile (contrôles tactiles, qualité) — `enabled` false sur desktop sans `?mobile=1`. */
  mobile: MobileDebug;
  /** Perf — qualité graphique : préréglage, pixelRatio courant, palier de résolution dynamique, piloté ou non. */
  readonly graphics: { preset: string; pixelRatio: number; dynLevel: number; dynChanges: number; managed: boolean; programs: number; fpsCap: number; refreshMs: number; divisor: number };
  /** Limite d'images par seconde (0 = sans limite), non mémorisée. */
  setFpsCap(cap: 0 | 30 | 60): void;
  setGraphicsPreset(p: 'auto' | 'high' | 'medium' | 'low'): void;
  /** Mode Bataille « Débat télévisé » : état (ballons, éliminés, vainqueur…), null hors bataille. */
  readonly battle: BattleDebug | null;
  /** Bataille (tests) : retire un ballon au kart `racerId` (ignore l'invulnérabilité), `by` = auteur. */
  battleHit(racerId: number, by?: number): boolean;
  /** Bataille (tests) : avance le chrono de manche de `seconds` (fin de manche / mort subite). */
  battleSkipTime(seconds: number): void;
  /** Contre-la-montre & fantômes (src/ghost). */
  readonly ghost: GhostDebug;
  /** Mesure d'audience (src/analytics) : ID, consentement, bandeau, script gtag chargé, événements envoyés. */
  readonly analytics: AnalyticsDebug;
  /** Bandeau de consentement (tests : `analyticsUi.banner.open()`). */
  analyticsUi: AnalyticsUi;
  /** Accessibilité : préférences, panneau ouvert, aides (drifts auto, dernière correction), marquage « assisté », classes <html>. */
  readonly a11y: A11yDebug;
  /** Tutoriel interactif : étape, phase, avancement, résultats ; `start()` / `skip()` (tests). */
  readonly tutorial: TutorialDebug & { start(): void; skip(): void };
  /** Retours des joueurs (src/feedback) : panneau chargé / ouvert, statut, identité (clé publique), dernier envoi. */
  readonly feedback: FeedbackDebug;
  feedbackUi: FeedbackLauncher;
  /** Panneau « ℹ️ À propos » (`about.isOpen`, `about.show()`). */
  about: AboutPanel;
}

export interface GlideDebug {
  flight: boolean;
  open: boolean;
  closed: boolean;
  time: number;
  timeLeft: number;
  posture: number;
  pitch: number;
  toLanding: number;
  ramp: number;
  opens: number;
  closes: number;
  lands: number;
  aligned: number;
  rings: number;
  crashes: number;
  lastClose: string;
  lastAligned: boolean;
  /** Parachute visible à l'écran (0 replié … 1 ouvert) et recul de caméra (0..1). */
  canopy: number;
  camera: number;
}

function glideDebug(i: number): GlideDebug | null {
  const k = game.race.karts[i];
  if (!k) return null;
  return {
    flight: k.glideFlight,
    open: k.gliding,
    closed: k.glideClosed,
    time: k.glideTime,
    timeLeft: k.glideTimeLeft,
    posture: k.glidePosture,
    pitch: k.glidePitch,
    toLanding: k.glideToLanding,
    ramp: k.glideRamp,
    opens: k.glideOpenCount,
    closes: k.glideCloseCount,
    lands: k.glideLandCount,
    aligned: k.glideAlignedCount,
    rings: k.airRingCount,
    crashes: k.glideCrashCount,
    lastClose: k.lastGlideClose,
    lastAligned: k.lastGlideAligned,
    canopy: game.canopyOpenness(i),
    camera: game.cameraRig.glideBlend,
  };
}

export interface A11yDebug {
  prefs: A11yPrefs;
  open: boolean;
  autoDrifts: number[];
  steerCorrection: number[];
  assisted: boolean[];
  htmlClasses: string[];
  /** Test daltonien à planches (src/ui/ColorBlindPicker.ts) : étape, planches (numéros, choix), réponses, résultat. */
  cvd: CvdPickerDebug;
  set(p: Partial<Omit<A11yPrefs, 'players'>> & { players?: Partial<A11yPrefs['players'][number]>[] }): void;
}

export interface GhostDebug {
  /** Contre-la-montre en cours. */
  timeTrial: boolean;
  /** Contrôleur actif : 'timeTrial' | 'replay' | '' (aucun). */
  mode: string;
  /** Étiquette du fantôme affronté ('' = aucun). */
  label: string;
  visible: boolean;
  position: [number, number, number] | null;
  ghostTime: number;
  /** Échantillons enregistrés (joueur). */
  recorded: number;
  splitCount: number;
  lastSplit: number | null;
  lastSplitText: string;
  boostsLeft: number;
  storedKeys: string[];
  lastFinish: unknown;
  recordGhostInRace: boolean;
  /** Lien de partage du meilleur tour (sans copier dans le presse-papiers). */
  shareLink(): Promise<GhostLinkResult | null>;
  setRecordGhostInRace(v: boolean): void;
}

declare global {
  interface Window {
    __game?: GameDebugApi;
  }
}

const app = document.getElementById('app') ?? document.body;
const hudRoot = document.getElementById('hud') ?? document.body;

const tracks: TrackProvider[] = TRACK_REGISTRY.map((e) => ({
  id: e.meta.id,
  name: trackName(e.meta.id, e.meta.name),
  city: cityName(e.meta.id, e.meta.city),
  milestone: e.meta.milestone,
  available: e.create !== null,
  create: e.create,
  get steps() {
    return e.steps;
  },
  get loaded() {
    return e.loaded;
  },
  load: () => e.load(),
  // Variantes (agent-track-artist) : Normal, Miroir + variante spéciale de la ville.
  variants: trackVariants(e.meta).map((v) => ({ id: v, label: variantName(v, VARIANT_LABELS[v]) })),
  fall: e.meta.fall,
  level: e.meta.level,
  raceOnly: e.meta.raceOnly,
}));

const game = new Game(app, hudRoot, { tracks, kit, hazards });
/** Navigateur piloté (tests) : départs immédiats. `?alademande=1` garde le vrai chargement. */
game.instantStart = navigator.webdriver && !new URLSearchParams(location.search).has('alademande');
attachGlideAudio(game); // sons du vol plané
attachOrchestraAudio(game); // orchestre de rue (Paris en grève)
const mobile = setupMobile(game); // avant game.run() : la qualité s'applique avant la 1re compilation des matériaux
// En ligne : écran « Salon de l'Élysée » (À plusieurs → En ligne), lien d'invitation ?room=XXXXX / #/salon/XXXXX.
// Tout le mode en ligne est téléchargé à la première ouverture.
let lobby: LobbyUI | null = null;
// Mesure d'audience GA4 + bandeau de consentement (inerte sans ID de mesure).
const analyticsUi = setupAnalytics(game, { mobile: mobile.enabled });
const lobbyChunk = lazy(async () => {
  const { LobbyUI } = await import('./net/LobbyUI');
  lobby = new LobbyUI(hudRoot, game, tracks.filter((x) => !x.raceOnly)); // liste, annonces et tirage au hasard
  analyticsUi.watchLobby(lobby); // avant joinFromUrl (événement online_join)
  return lobby;
});
/** Attend le salon puis l'utilise ; un échec est affiché et le menu reste utilisable. */
async function withLobby(use: (l: LobbyUI) => void): Promise<void> {
  const screen = game.menus.screen;
  const ok = lobby || (await game.gate.wait([{ loaded: false, load: () => lobbyChunk.load() }], t('load.mode'), () => game.mode === 'menu' && game.menus.screen === screen));
  if (ok && lobby) use(lobby);
}
const prevOnline = game.menus.onOnline; // mesure d'audience
game.menus.onOnline = () => {
  prevOnline?.();
  void withLobby((l) => {
    l.returnTo = isTouchUi() ? 'title' : 'party';
    l.show();
  });
};
game.covers.push(() => !!lobby?.open);
// Page rechargée en pleine partie : reprise proposée (docs/ONLINE.md). Le lien d'un autre salon passe avant.
const invited = roomFromUrl(location.href);
const memo = loadMemo(Date.now());
if (memo && (!invited || invited === memo.code)) void withLobby((l) => l.offerResume(memo));
else if (invited) void withLobby((l) => void l.joinFromUrl());
// Arrêt brutal de la course précédente (souvent la mémoire d'un téléphone) : compté, avec le circuit et le mode.
try {
  const crash = takeCrash(localStorage, Date.now());
  if (crash) {
    const { trackId, variant } = parseVariantTrackId(crash.track);
    track('race_crash', { track: trackId, variant, mode: crash.mode, via: mobile.enabled ? 'mobile' : 'desktop' });
  }
  watchRun(localStorage, () => (game.mode === 'race' && !game.race.demo ? { track: game.trackId, mode: lobby?.session ? `online-${lobby?.session.isHost ? 'host' : 'guest'}` : 'local' } : null));
} catch {
  /* stockage refusé : rien à surveiller */
}
guardContext(game.renderer.domElement, document.body, {
  onLost: () => {
    track('gl_lost', { via: mobile.enabled ? 'mobile' : 'desktop', mode: lobby?.session ? 'online' : 'local' });
    // En ligne, la course des autres continue : pas de pause imposée à tous.
    if (game.mode === 'race' && !game.race.demo && !lobby?.session && !game.paused) game.setPaused(true);
  },
  onRestored: () => game.restoreTrack(),
});

// Retours des joueurs (docs/FEEDBACK.md) : « Donner son avis » au titre et en pause, proposition discrète sur le
// tableau final (1 course sur 5 au plus). Contexte joint : version, circuit, difficulté, mode, appareil, FPS.
const feedback = new FeedbackLauncher(hudRoot, () => {
  const inRace = game.mode === 'race' && !game.race.demo;
  const base = parseVariantTrackId(game.trackId).trackId;
  const entry = tracks.find((t) => t.id === base);
  const mode = !inRace
    ? 'menu'
    : lobby?.session
      ? 'en ligne'
      : game.battle
        ? 'bataille'
        : game.ghosts.timeTrial
          ? 'contre-la-montre'
          : game.gp.racing
            ? 'grand prix'
            : game.race.teams
              ? 'coalitions'
              : game.race.relais
                ? 'relais'
                : game.race.conjugaison
                  ? 'conjugaison'
                  : game.localPlayers > 1
                    ? '2 joueurs'
                    : 'course';
  return {
    track: inRace && entry ? base : '',
    trackName: inRace && entry ? entry.name : '',
    diff: inRace && !game.battle ? String(game.race.difficulty) : '',
    mode,
    dev: mobile.enabled ? 'mobile' : 'desktop',
    fps: Math.max(0, Math.min(999, Math.round(game.raceFps || game.stats.fps))),
  };
});
game.modals.push(() => feedback.open);
// Une touche tapée panneau ouvert ne doit pas agir sur le menu si le panneau se ferme avant l'image suivante.
const onModal = (open: boolean): void => {
  game.input.clearEdges();
  if (!open) game.menus.refocus();
};
feedback.onToggle = onModal;
game.menus.onFeedback = () => void feedback.show();
game.hud.addPauseOption('pause-feedback', () => TITLE_FOOTER.feedback.label, () => void feedback.show());
game.hud.onResultsShown = () => feedback.onResultsShown(game.hud.resultsExtra);

// « ℹ️ À propos » (crédits, second degré, contact, licences, mentions légales — textes du README.md).
const about = new AboutPanel(hudRoot, {
  feedback: () => void feedback.show(),
  cookies: () => {
    const banner = analyticsUi.banner;
    return banner ? () => banner.open() : null;
  },
});
game.modals.push(() => about.isOpen);
about.onToggle = onModal;
game.menus.onAbout = () => about.show();

/** Lien `?ghost=<…>` : contre-la-montre immédiat sur le circuit du fantôme, contre « le fantôme d'un ami ». */
async function ghostFromUrl(): Promise<void> {
  const url = new URL(window.location.href);
  const param = url.searchParams.get(GHOST_URL_PARAM);
  if (!param) return;
  url.searchParams.delete(GHOST_URL_PARAM);
  window.history.replaceState(null, '', url.toString());
  const g = await decodeGhostParam(param);
  if (!g || !tracks.some((t) => t.id === g.trackId && t.available)) {
    game.notify(t('game.badGhost'));
    return;
  }
  game.startRace({ characterId: game.menus.selection.characterId, timeTrial: { friendGhost: g } });
  game.notify(t('game.friendGhost'));
}
void ghostFromUrl();

/** Lien `?conjugaison=ce2&circuit=lille&variante=mirror&vitesse=50cc` : course de Conjugaison immédiate (essais). Tout est facultatif sauf le premier. */
function conjugaisonFromUrl(): void {
  const q = new URLSearchParams(window.location.search);
  const level = CONJ_LEVELS.find((l) => l === q.get('conjugaison'));
  if (!level) return;
  const trackId = q.get('circuit') ?? undefined;
  game.startRace({
    mode: 'conjugaison',
    level,
    characterId: game.menus.selection.characterId,
    trackId: tracks.some((t) => t.id === trackId && t.available) ? trackId : tracks.find((t) => t.available && t.id !== 'test')?.id,
    variant: TRACK_VARIANT_IDS.find((v) => v === q.get('variante')),
    difficulty: (['50cc', '100cc', '150cc', 'elysee'] as const).find((d) => d === q.get('vitesse')),
  });
}
conjugaisonFromUrl();

const api: GameDebugApi = {
  get workshop() {
    const w = game.workshop;
    if (!w) throw new Error('game.openWorkshop()'); // pas encore téléchargé
    return {
      ...w.debug(),
      characters: customCharacterList().map((c) => ({ id: c.id, name: c.name, custom: !!c.custom })),
      show: (id?: string | null) => void game.openWorkshop(id ?? null),
      set: (p: Partial<CustomDriverData>) => w.setDraft(p),
      save: () => w.save(),
      code: () => customDriverToCode(w.debug().draft),
      bytes: () => encodeCustomDriver(w.debug().draft).length,
    };
  },
  get feedback() {
    return feedback.debug();
  },
  feedbackUi: feedback,
  about,
  get tutorial() {
    return { ...game.tutorial.debug(), start: () => game.tutorial.start(), skip: () => game.tutorial.skip() };
  },
  get a11y(): A11yDebug {
    return {
      prefs: JSON.parse(JSON.stringify(getA11yPrefs())) as A11yPrefs,
      open: game.a11ySettings.open,
      autoDrifts: game.assists.states.map((s) => s.autoDrifts),
      steerCorrection: game.assists.states.map((s) => s.lastSteerCorrection),
      assisted: game.race.assisted.slice(),
      htmlClasses: [...document.documentElement.classList].filter((c) => c.startsWith('a11y-')),
      cvd: game.a11ySettings.cvdDebug(),
      set: (p) =>
        updateA11yPrefs((cur) => {
          const { players, ...rest } = p;
          Object.assign(cur, rest);
          players?.forEach((pl, i) => {
            if (cur.players[i]) Object.assign(cur.players[i], pl);
          });
        }),
    };
  },
  get net() {
    return lobby?.debug() ?? { role: 'off', open: false, publicRooms: [] };
  },
  get lobby() {
    return lobby as LobbyUI;
  },
  /** Tests : écran de choix et salon avec d'autres pilotes (tests/e2e/helpers/fakeDrivers.ts). Affichage seul. */
  setRoster: (base, customs) => {
    game.menus.setRoster(base);
    game.menus.setCustomCharacters(customs ?? []);
    lobby?.setRoster(base);
  },
  game,
  get analytics() {
    return analyticsUi.debug();
  },
  analyticsUi,
  get gp() {
    return { ...game.gp.debug(), finishRace: () => game.gp.debugFinishRace() };
  },
  get kart() {
    return game.kart;
  },
  get track() {
    return game.track;
  },
  input: game.input,
  stats: game.stats,
  audio: game.audio,
  get started() {
    return game.started;
  },
  get race() {
    return game.race;
  },
  get racers() {
    return game.race.racers;
  },
  get conjugaison() {
    return game.race.conjugaison;
  },
  get modules() {
    return { ai: !!kit.value, items: !!kit.value };
  },
  setVirtualInput: (p, player) => game.setVirtualInput(p, player ?? 0),
  get players() {
    return game.players;
  },
  get split() {
    return { layout: game.split.layout, pref: game.split.pref, players: game.localPlayers, drawCalls: game.stats.drawCalls, hudMessages: game.hud.messages };
  },
  start: () => game.start(),
  startRace: (o) => game.startRace(o ?? {}),
  resetKart: (player) => game.resetKart(player ?? 0),
  giveItem: (id, kind) => {
    const r = game.race.racers[id];
    if (!r) return;
    r.item = kind;
    r.rouletteTime = 0;
  },
  kartOpacity: (i) => game.kartOpacity(i),
  tagVisible: (i) => game.tagVisible(i),
  get cameraTailgate() {
    return game.cameraRig.tailgateBlend;
  },
  get minimap() {
    const m = game.minimap;
    return { visible: m.visible, ms: m.lastMs, scale: m.projection?.scale ?? 0, preference: m.preference, split: m.isSplit };
  },
  forceUse: (id, what) => game.race.forceUse(id, what),
  get powers() {
    const p = game.hud.powers;
    return {
      lastAction: p.lastAction,
      lastHit: p.lastHit,
      lastCard: p.lastCard,
      lastSubtitle: p.lastSubtitle,
      journal: p.journalTexts,
      seen: p.seenPowers,
      status: game.statusIcons.status.slice(),
      telegraph: game.telegraph.showing,
    };
  },
  showSubtitle: (sp, text, dur) => game.hud.showSubtitle(sp, text, dur),
  voice: true,
  get glide() {
    return { ...(glideDebug(0) as GlideDebug), at: glideDebug };
  },
  get coins() {
    return game.race.coins.debug();
  },
  mobile,
  get graphics() {
    const g = game.graphics;
    return {
      preset: g.preset,
      pixelRatio: game.renderer.getPixelRatio(),
      dynLevel: g.dyn.level,
      dynChanges: g.dynChanges,
      managed: g.managed,
      programs: game.renderer.info.programs?.length ?? 0,
      fpsCap: game.fpsCap,
      refreshMs: game.limiter.period,
      divisor: game.limiter.divisor,
    };
  },
  setFpsCap: (cap) => game.setFpsCap(cap, false),
  setGraphicsPreset: (p) => game.graphics.setPreset(p),
  get battle() {
    return game.battle?.debug() ?? null;
  },
  battleHit: (racerId, by = -1) => game.battle?.rules.loseBalloon(racerId, by, true) ?? false,
  battleSkipTime: (seconds) => {
    if (game.battle) game.race.ctx.raceTime += seconds;
  },
  setSignatureCharge: (id, v) => {
    const r = game.race.racers[id];
    if (r) r.signatureCharge = Math.max(0, Math.min(1, v));
  },
  get ghost(): GhostDebug {
    const d = game.ghosts;
    const tt = d.current;
    return {
      timeTrial: d.timeTrial,
      mode: tt?.opts.mode ?? '',
      label: tt?.label ?? '',
      visible: tt?.model?.visible ?? false,
      position: tt?.ghostPosition() ?? null,
      ghostTime: tt?.ghostTime ?? 0,
      recorded: tt?.recorder?.count ?? 0,
      splitCount: tt?.splitCount ?? 0,
      lastSplit: tt?.lastSplit ?? null,
      lastSplitText: game.hud.lastSplitText,
      boostsLeft: d.items?.boostsLeft(0) ?? 0,
      storedKeys: d.store.keys(),
      lastFinish: d.lastFinish,
      recordGhostInRace: d.recordGhostInRace,
      shareLink: () => d.shareLink(game.trackId, window.location.href),
      setRecordGhostInRace: (v: boolean) => {
        d.recordGhostInRace = v;
      },
    };
  },
};

game.run();
document.getElementById('splash')?.remove();

if (game.instantStart) {
  // Navigateur piloté (tests e2e) : villes et modes chargés d'avance, `__game.startRace` et l'Atelier répondent sans
  // attente. `?alademande=1` garde le vrai chargement.
  void Promise.all([game.loadEverything(), lobbyChunk.load()]).then(() => {
    window.__game = api;
  });
} else window.__game = api;
void game.loadKit().catch(() => undefined); // échec : redemandé au lancement de la course
// Après l'écran titre : tout le jeu mis en cache pour jouer hors ligne (et rendre les villes immédiates).
registerServiceWorker();
// Sans service worker (navigation privée de certains navigateurs) : les villes une à une, en tâche de fond.
if (!('serviceWorker' in navigator)) {
  void game.loadKit().then(async () => {
    for (const e of TRACK_REGISTRY) {
      await new Promise((r) => setTimeout(r, 1000));
      await e.load();
    }
  }).catch(() => undefined);
}
