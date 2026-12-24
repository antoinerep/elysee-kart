/**
 * Mode mobile (iPhone / Android, navigateur) — branché depuis `main.ts` sans éditer Game.ts :
 * détection (`?mobile=1` pour forcer sur Mac), contrôles tactiles, overlay « tourne ton téléphone »,
 * plein écran + verrou paysage au premier tap, déblocage audio, vibrations, préréglage de qualité,
 * enregistrement du service worker (production uniquement).
 * iPhone : pas d'API Fullscreen hors vidéo → bandeau « Partager › Sur l'écran d'accueil » (PWA plein écran),
 * voir docs/MOBILE-IOS.md.
 */
import './mobile.css';
import './layout.css';
import type { Game } from '../core/Game';
import type { Kart } from '../physics/Kart';
import { HAPTIC_REDUCED_TIME } from '../core/haptics';
import { getA11yPrefs, reducedMotionActive } from '../ui/a11yPrefs';
import { AudioResume, showSilentTipOnce } from './audioResume';
import { BTN_SIZE_STEPS, BTN_UP_STEPS, GYRO_SENS_STEPS, SILENT_TIP_MS, STEER_SENS_STEPS, VIBRATE_HIT_MS, VIBRATE_MINITURBO_MS } from './config';
import { isIOS, isIPhone, isStandalone, isTouchDevice, shouldUseMobile } from './detect';
import { applyQuality, parseQuality, QUALITY_PRESETS, updateFar, type QualityLevel } from './quality';
import { setupTextEcho } from './textEcho';
import { TOUCH_TEXT } from './texts';
import { nextSens, TouchControls, type GyroStatus } from './TouchControls';
import { ScreenWakeLock, type WakeLockApi } from './wakeLock';
import { fmtPercent, t } from '../i18n';

export { isIPhone, isStandalone, isTouchDevice, shouldUseMobile } from './detect';

/** « Recalibrer » affiche « fait » pendant ce temps (ms). */
const CALIB_DONE_MS = 3000;
/** Bandeau iPhone « écran d'accueil » fermé une fois pour toutes. */
const A2HS_KEY = 'elysee-kart.a2hs-dismissed';

/** État de debug exposé dans `window.__game.mobile`. */
export interface MobileDebug {
  enabled: boolean;
  readonly quality: QualityLevel;
  readonly controlsVisible: boolean;
  readonly autoAccel: boolean;
  readonly gyro: boolean;
  /** État détaillé du gyroscope (voir `GyroStatus`). */
  readonly gyroStatus: GyroStatus;
  /** Sensibilité de la direction tactile / du gyroscope (1 = 100 %). */
  readonly steerSensitivity: number;
  readonly gyroSensitivity: number;
  /** Bandeau iPhone « Partager › Sur l'écran d'accueil » affiché ? */
  readonly homeScreenBanner: boolean;
  /** Nombre d'appels à l'API Fullscreen (0 sur iPhone : indisponible). */
  readonly fullscreenRequests: number;
  /** Nombre de vibrations demandées (tests). */
  readonly vibrations: number;
  /** Écran maintenu allumé (course en cours) ? Relances du son au retour / au toucher. */
  readonly wakeLock: boolean;
  readonly audioResumes: number;
  controls: TouchControls | null;
  setQuality(level: QualityLevel): void;
  setAutoAccel(v: boolean): void;
}

/** `navigator.vibrate` n'existe pas sur iOS : détection, sinon rien. */
function vibrate(ms: number): boolean {
  try {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.vibrate(ms);
  } catch {
    return false;
  }
}

type WebkitDoc = Document & { webkitFullscreenEnabled?: boolean; webkitFullscreenElement?: Element | null };

/** Plein écran + verrou paysage (dans un geste utilisateur ; échecs silencieux). Renvoie true si une requête est partie. */
function goFullscreen(): boolean {
  // iPhone : l'API Fullscreen n'existe que pour <video> (fullscreenEnabled / webkitFullscreenEnabled faux ou absents)
  // → rien à tenter ici : seul l'ajout à l'écran d'accueil (PWA) donne le plein écran (bandeau dédié).
  // iPad (Safari) : API préfixée `webkitRequestFullscreen` ; Android : API standard.
  const d = document as WebkitDoc;
  if (!d.fullscreenEnabled && !d.webkitFullscreenEnabled) return false;
  let requested = false;
  const de = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  const fsEl = d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
  if (!fsEl) {
    try {
      if (typeof de.requestFullscreen === 'function') {
        const r = de.requestFullscreen({ navigationUI: 'hide' }) as Promise<void> | undefined;
        r?.catch?.(() => undefined);
        requested = true;
      } else if (typeof de.webkitRequestFullscreen === 'function') {
        de.webkitRequestFullscreen();
        requested = true;
      }
    } catch {
      /* non supporté */
    }
  }
  // Verrou paysage (Android, en plein écran) ; absent sur iOS → l'overlay « Tourne ton téléphone » prend le relais.
  const so = screen.orientation as (ScreenOrientation & { lock?: (o: string) => Promise<void> }) | undefined;
  try {
    so?.lock?.('landscape').catch(() => undefined);
  } catch {
    /* non supporté */
  }
  return requested;
}

/** Bandeau discret iPhone (navigateur, pas en PWA) : comment obtenir le plein écran. Fermé ⇒ mémorisé. */
function setupHomeScreenBanner(onChange: (shown: boolean) => void): HTMLElement | null {
  let dismissed = false;
  try {
    dismissed = localStorage.getItem(A2HS_KEY) === '1';
  } catch {
    /* stockage indisponible */
  }
  if (dismissed) return null;
  const bar = document.createElement('div');
  bar.className = 'mk-a2hs';
  bar.setAttribute('role', 'note');
  bar.innerHTML =
    `<span>${t('mob.fullscreen')}</span>` +
    `<button type="button" class="mk-a2hs-close" aria-label="${t('ui.close')}">✕</button>`;
  const close = bar.querySelector('button') as HTMLButtonElement;
  const stop = (e: Event): void => e.stopPropagation();
  bar.addEventListener('pointerdown', stop);
  close.addEventListener('click', (e) => {
    e.stopPropagation();
    bar.remove();
    onChange(false);
    try {
      localStorage.setItem(A2HS_KEY, '1');
    } catch {
      /* stockage indisponible */
    }
  });
  document.body.appendChild(bar);
  onChange(true);
  return bar;
}

/** iOS 17+ : session audio « playback » pour que le commutateur silencieux ne coupe pas Web Audio. */
function setPlaybackAudioSession(): void {
  const n = navigator as Navigator & { audioSession?: { type: string } };
  try {
    if (n.audioSession) n.audioSession.type = 'playback';
  } catch {
    /* non supporté */
  }
}

/** Répit laissé à l'écran titre avant de tout mettre en cache (ms). */
const SW_DELAY_MS = 2000;

/** Enregistre le service worker (build de production uniquement, chemin relatif → marche en sous-dossier), une fois le jeu affiché. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (new URLSearchParams(location.search).has('nosw')) return;
  setTimeout(() => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => undefined);
  }, SW_DELAY_MS);
}

export function setupMobile(game: Game): MobileDebug {
  const enabled = shouldUseMobile();
  const forcedQuality = parseQuality(location.search);
  let quality: QualityLevel = forcedQuality ?? (enabled ? 'mobile' : 'high');
  let vibrations = 0;
  let controls: TouchControls | null = null;
  let homeBanner = false;
  let fsRequests = 0;
  const wakeLock = new ScreenWakeLock((navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock, () => document.visibilityState === 'visible');
  const sound = new AudioResume(game.audio);

  const targets = () => ({ renderer: game.renderer, scene: game.scene, camera: game.cameraRig.camera, particles: game.particles });
  const setLevel = (level: QualityLevel): void => {
    quality = level;
    applyQuality(targets(), level);
    if (!game.graphics.managed) {
      game.graphics.externalRatio = QUALITY_PRESETS[level].maxPixelRatio;
      game.graphics.externalShadowMap = QUALITY_PRESETS[level].shadowMapSize;
      game.graphics.applyRatio(); // plafond des menus conservé
    }
  };
  // Téléphone : profil dédié de la qualité automatique. `?quality=…` : niveau imposé, la qualité automatique s'efface.
  if (forcedQuality && forcedQuality !== 'high') {
    game.graphics.setManaged(false);
    setLevel(forcedQuality);
  } else if (enabled && !forcedQuality) game.graphics.useMobileProfile();

  const api: MobileDebug = {
    enabled,
    get quality() {
      return game.graphics.managed && quality === 'mobile' && !game.graphics.shadows ? 'low' : quality;
    },
    get controlsVisible() {
      return controls?.isVisible ?? false;
    },
    get autoAccel() {
      return controls?.autoAccel ?? false;
    },
    get gyro() {
      return controls?.gyro ?? false;
    },
    get gyroStatus() {
      return controls?.gyroStatus ?? 'off';
    },
    get steerSensitivity() {
      return controls?.steerSensitivity ?? 1;
    },
    get gyroSensitivity() {
      return controls?.gyroSensitivity ?? 1;
    },
    get homeScreenBanner() {
      return homeBanner;
    },
    get fullscreenRequests() {
      return fsRequests;
    },
    get vibrations() {
      return vibrations;
    },
    get wakeLock() {
      return wakeLock.held;
    },
    get audioResumes() {
      return sound.resumes;
    },
    controls: null,
    setQuality(level) {
      game.graphics.setManaged(false);
      setLevel(level);
    },
    setAutoAccel(v) {
      controls?.setAutoAccel(v);
    },
  };
  if (!enabled) return api;

  document.documentElement.classList.add('mk-mobile');
  document.body.classList.add('mk-mobile');

  setupTextEcho();
  const portrait = window.matchMedia('(orientation: portrait)');
  game.obscured = () => portrait.matches; // écran « Tourne ton téléphone », opaque

  // Overlay portrait
  const rotate = document.createElement('div');
  rotate.className = 'mk-rotate';
  rotate.innerHTML = `<div class="mk-rotate-phone"></div><p>${t('mob.rotate')}</p><small>${t('mob.landscape')}</small>`;
  document.body.appendChild(rotate);

  // Tout panneau plein écran ouvert (fin du tutoriel, bilan de Bataille, scrutin, podium…) : les commandes tactiles,
  // placées au-dessus du HUD, capteraient les touches à la place de ses boutons.
  // Liste tenue à jour par le navigateur : `querySelector` parcourait les 1 900 éléments de la page à chaque image.
  const overlays = document.getElementsByClassName('overlay');
  const panelOpen = (): boolean => {
    for (let i = 0; i < overlays.length; i++) if (!overlays[i].classList.contains('hidden')) return true;
    return false;
  };
  controls = new TouchControls(document.getElementById('hud') ?? document.body, {
    input: game.input,
    // Écran partagé : pas de contrôles tactiles (2 joueurs au clavier / manettes).
    controlsVisible: () => game.mode === 'race' && !game.paused && !game.hud.resultsOpen && !game.audioSettings.open && game.localPlayers < 2 && !panelOpen(),
    phase: () => game.race?.phase ?? null,
    padInUse: () => game.input.padInUse(0) !== null,
    baton: () => game.mode === 'race' && (game.race?.handoffOf(0)?.zone ?? false),
    notify: (msg) => game.hud.toast(msg),
  });
  api.controls = controls;
  // Capture : le premier toucher ramène les boutons, où qu'il tombe.
  window.addEventListener('pointerdown', () => game.input.touchUsed(), { capture: true, passive: true });

  // Panneau « Commandes tactiles » : ouvert depuis Options (titre) et depuis Réglages (pause).
  const tc = controls;
  const panel = game.touchSettings;
  const X = TOUCH_TEXT;
  const yesNo = (v: boolean): string => (v ? X.yes : X.no);
  panel.add('pause-auto', X.auto, () => yesNo(tc.autoAccel), () => tc.setAutoAccel(!tc.autoAccel));
  // Sensibilités : un tap = pas suivant (50 → 75 → 100 → 125 → 150 % → 50…), mémorisé dans localStorage.
  const sens = (v: number): string => `${fmtPercent(Math.round(v * 100))} (${v < 0.9 ? X.soft : v > 1.1 ? X.strong : X.medium})`;
  panel.add('pause-steer-sens', X.steerSens, () => sens(tc.steerSensitivity), () => tc.setSteerSensitivity(nextSens(tc.steerSensitivity, STEER_SENS_STEPS)));
  const gyroPending = (): boolean => tc.gyro && (tc.gyroStatus === 'needs-permission' || tc.gyroStatus === 'nodata');
  panel.add('pause-gyro', X.gyro, () => (gyroPending() ? X.gyroAsk : yesNo(tc.gyro)), () => {
    // Synchrone dans le click : iOS n'accorde la permission que dans le geste lui-même.
    void tc.setGyro(gyroPending() || !tc.gyro).then(() => panel.refresh());
  });
  let calibratedAt = -Infinity;
  panel.add('pause-calib', X.calib, () => (performance.now() - calibratedAt < CALIB_DONE_MS ? X.calibDone : X.calibDo), () => {
    tc.recalibrateGyro();
    calibratedAt = performance.now();
  }, () => tc.gyro);
  panel.add('pause-gyro-sens', X.gyroSens, () => sens(tc.gyroSensitivity), () => tc.setGyroSensitivity(nextSens(tc.gyroSensitivity, GYRO_SENS_STEPS)), () => tc.gyro);
  // Disposition des commandes (mémorisée avec les autres préférences tactiles) et minimap (la touche N au clavier).
  panel.add('pause-btn-size', X.size, () => X.sizes[BTN_SIZE_STEPS.indexOf(tc.buttonSize)], () => tc.setButtonSize(nextSens(tc.buttonSize, BTN_SIZE_STEPS)));
  panel.add('pause-btn-height', X.height, () => X.heights[BTN_UP_STEPS.indexOf(tc.buttonHeight)], () => tc.setButtonHeight(nextSens(tc.buttonHeight, BTN_UP_STEPS)));
  panel.add('pause-hand', X.hand, () => (tc.leftHanded ? X.leftHanded : X.rightHanded), () => tc.setLeftHanded(!tc.leftHanded));
  panel.add('pause-minimap', X.minimap, () => (game.minimap.preference ? X.shown : X.hidden), () => game.minimap.toggle());

  // Premier geste : audio + plein écran (sur vrai tactile seulement, pas avec ?mobile=1 sur Mac)
  const realTouch = isTouchDevice();
  let silentTipDue = isIOS();
  const firstGesture = (): void => {
    setPlaybackAudioSession();
    sound.gesture();
    if (silentTipDue && game.mode === 'menu' && !game.audio.isMuted) {
      silentTipDue = false;
      showSilentTipOnce(SILENT_TIP_MS);
    }
    if (realTouch && goFullscreen()) fsRequests++;
  };
  window.addEventListener('touchend', firstGesture, { passive: true });
  window.addEventListener('pointerup', firstGesture, { passive: true });
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? sound.visible() : sound.hidden()));
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) sound.visible(); // retour par le cache de navigation
  });
  // Pas de zoom par pincement / double tap (iOS ignore user-scalable=no)
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  // iPhone dans Safari (pas en PWA) : plein écran impossible par l'API → bandeau « écran d'accueil ».
  // Masqué pendant la course (ne gêne pas le pilotage), réaffiché aux menus tant qu'il n'est pas fermé.
  const banner = isIPhone() && !isStandalone() ? setupHomeScreenBanner((v) => (homeBanner = v)) : null;
  let bannerInRace = false;
  if (isStandalone()) document.documentElement.classList.add('mk-standalone');
  // iOS : `resize` part parfois avant que innerWidth/innerHeight ne reflètent la rotation → on le relance.
  window.addEventListener('orientationchange', () => {
    window.setTimeout(() => window.dispatchEvent(new Event('resize')), 300);
  });

  // À chaque image : contrôles, vibrations, distance de rendu
  let last = -1;
  let kart: Kart | null = null;
  let mt = 0;
  let hits = 0;
  // Réglage « Vibrations » commun à la manette ; une manette en main qui vibre fait taire le téléphone, commun aux deux joueurs.
  const buzz = (ms: number): void => {
    if (!getA11yPrefs().vibration || game.localPlayers > 1 || game.haptics.canRumble(0)) return;
    if (vibrate(reducedMotionActive() ? Math.round(ms * HAPTIC_REDUCED_TIME) : ms)) vibrations++;
  };
  game.haptics.phone = buzz;
  const loop = (now: number): void => {
    const dt = last < 0 ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    controls?.update(dt);
    const inRace = game.mode === 'race';
    wakeLock.update(inRace && (!game.paused || game.net !== null) && !game.hud.resultsOpen, dt);
    if (banner && inRace !== bannerInRace) {
      bannerInRace = inRace;
      banner.classList.toggle('hidden', inRace);
    }
    const k = game.race?.playerKart ?? null;
    if (k !== kart) {
      kart = k;
      mt = k?.miniTurboCount ?? 0;
      hits = k?.hitCount ?? 0;
    } else if (k && game.mode === 'race') {
      if (k.miniTurboCount !== mt) {
        mt = k.miniTurboCount;
        buzz(VIBRATE_MINITURBO_MS[Math.max(1, Math.min(3, k.lastMiniTurboLevel))] ?? 20);
      }
      if (k.hitCount !== hits) {
        hits = k.hitCount;
        buzz(VIBRATE_HIT_MS);
      }
    }
    updateFar(game.cameraRig.camera, game.scene, QUALITY_PRESETS[quality].maxFar);
  };
  game.beforeFrame = loop; // même cadence que le jeu : pas de seconde boucle
  return api;
}
