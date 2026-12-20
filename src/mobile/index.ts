/**
 * Mode mobile (iPhone / Android, navigateur) — branché depuis `main.ts` sans éditer Game.ts :
 * détection (`?mobile=1` pour forcer sur Mac), contrôles tactiles, overlay « tourne ton téléphone »,
 * plein écran + verrou paysage au premier tap, déblocage audio, vibrations, préréglage de qualité,
 * enregistrement du service worker (production uniquement).
 */
import './mobile.css';
import type { Game } from '../core/Game';
import type { Kart } from '../physics/Kart';
import { AUTO_LOW_DELAY, AUTO_LOW_FPS, VIBRATE_HIT_MS, VIBRATE_MINITURBO_MS } from './config';
import { isTouchDevice, shouldUseMobile } from './detect';
import { applyQuality, parseQuality, QUALITY_PRESETS, updateFar, type QualityLevel } from './quality';
import { TouchControls } from './TouchControls';

export { isTouchDevice, shouldUseMobile } from './detect';

/** État de debug exposé dans `window.__game.mobile`. */
export interface MobileDebug {
  enabled: boolean;
  readonly quality: QualityLevel;
  readonly controlsVisible: boolean;
  readonly autoAccel: boolean;
  readonly gyro: boolean;
  /** Nombre de vibrations demandées (tests). */
  readonly vibrations: number;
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

/** Plein écran + verrou paysage (dans un geste utilisateur ; échecs silencieux, ex. Safari iPhone). */
function goFullscreen(): void {
  // iPhone : pas d'API plein écran fiable (fullscreenEnabled faux) → on ne tente rien (la PWA « standalone » s'en charge).
  if (!document.fullscreenEnabled) return;
  const de = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
  const fsEl = document.fullscreenElement ?? (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement;
  if (!fsEl) {
    try {
      if (de.requestFullscreen) de.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
      else de.webkitRequestFullscreen?.();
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

/** Enregistre le service worker (build de production uniquement, chemin relatif → marche en sous-dossier). */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (new URLSearchParams(location.search).has('nosw')) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => undefined);
  });
}

export function setupMobile(game: Game): MobileDebug {
  const enabled = shouldUseMobile();
  const forcedQuality = parseQuality(location.search);
  let quality: QualityLevel = forcedQuality ?? (enabled ? 'mobile' : 'high');
  let vibrations = 0;
  let controls: TouchControls | null = null;

  const targets = () => ({ renderer: game.renderer, scene: game.scene, camera: game.cameraRig.camera, particles: game.particles });
  if (quality !== 'high') applyQuality(targets(), quality);

  const api: MobileDebug = {
    enabled,
    get quality() {
      return quality;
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
    get vibrations() {
      return vibrations;
    },
    controls: null,
    setQuality(level) {
      quality = level;
      applyQuality(targets(), level);
    },
    setAutoAccel(v) {
      controls?.setAutoAccel(v);
    },
  };
  if (!enabled) return api;

  document.documentElement.classList.add('mk-mobile');
  document.body.classList.add('mk-mobile');

  // Overlay portrait
  const rotate = document.createElement('div');
  rotate.className = 'mk-rotate';
  rotate.innerHTML = '<div class="mk-rotate-phone"></div><p>Tourne ton téléphone</p><small>Élysée Kart se joue en paysage</small>';
  document.body.appendChild(rotate);

  controls = new TouchControls(document.getElementById('hud') ?? document.body, {
    input: game.input,
    // Écran partagé : pas de contrôles tactiles (2 joueurs au clavier / manettes).
    controlsVisible: () => game.mode === 'race' && !game.paused && !game.hud.resultsOpen && !game.audioSettings.open && game.localPlayers < 2,
    phase: () => game.race?.phase ?? null,
  });
  api.controls = controls;

  // Options tactiles dans le menu pause (au lieu des pastilles en haut à droite, masquées en CSS par src/ui/hudLayout.css).
  const tc = controls;
  const yesNo = (v: boolean): string => (v ? 'oui' : 'non');
  game.hud.addPauseOption('pause-auto', () => `Accélération auto : ${yesNo(tc.autoAccel)}`, () => tc.setAutoAccel(!tc.autoAccel));
  game.hud.addPauseOption('pause-gyro', () => `Gyroscope : ${yesNo(tc.gyro)}`, () => {
    void tc.setGyro(!tc.gyro).then(() => game.hud.refreshPauseOptions());
  });
  game.hud.addPauseOption('pause-calib', () => 'Recalibrer le gyroscope', () => {
    tc.recalibrateGyro();
    game.hud.toast('Gyroscope recalibré');
  }, () => tc.gyro);

  // Premier geste : audio + plein écran (sur vrai tactile seulement, pas avec ?mobile=1 sur Mac)
  const realTouch = isTouchDevice();
  const firstGesture = (): void => {
    setPlaybackAudioSession();
    void game.audio.unlock();
    if (realTouch) goFullscreen();
  };
  window.addEventListener('touchend', firstGesture, { passive: true });
  window.addEventListener('pointerup', firstGesture, { passive: true });
  // Pas de zoom par pincement / double tap (iOS ignore user-scalable=no)
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  // Boucle : contrôles, vibrations, distance de rendu, dégradation auto de la qualité
  let last = -1;
  let lowFor = 0;
  let kart: Kart | null = null;
  let mt = 0;
  let hits = 0;
  const loop = (now: number): void => {
    requestAnimationFrame(loop);
    const dt = last < 0 ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    controls?.update(dt);
    const k = game.race?.playerKart ?? null;
    if (k !== kart) {
      kart = k;
      mt = k?.miniTurboCount ?? 0;
      hits = k?.hitCount ?? 0;
    } else if (k && game.mode === 'race') {
      if (k.miniTurboCount !== mt) {
        mt = k.miniTurboCount;
        if (vibrate(VIBRATE_MINITURBO_MS[Math.max(1, Math.min(3, k.lastMiniTurboLevel))] ?? 20)) vibrations++;
      }
      if (k.hitCount !== hits) {
        hits = k.hitCount;
        if (vibrate(VIBRATE_HIT_MS)) vibrations++;
      }
    }
    updateFar(game.cameraRig.camera, game.scene, QUALITY_PRESETS[quality].maxFar);
    if (!forcedQuality && quality === 'mobile' && game.mode === 'race' && !game.paused && game.stats.fps > 0) {
      lowFor = game.stats.fps < AUTO_LOW_FPS ? lowFor + dt : 0;
      if (lowFor > AUTO_LOW_DELAY) api.setQuality('low');
    }
  };
  requestAnimationFrame(loop);
  return api;
}
