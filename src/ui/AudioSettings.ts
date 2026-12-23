/**
 * Panneau « Son » (touche M ou Options) : muet / musique / effets / moteur / voix (volume),
 * persisté dans localStorage ; ligne « Mode des voix » (synthèse / cartoon / sous-titres seuls,
 * clé `elysee-kart.voice`, cf. audio/Voice.ts). Navigation : ↑↓ ligne, ←→ régler, Entrée bascule muet, Échap/M ferme.
 *
 * Réglages par défaut : Musique 70 %, Effets 80 %, Moteur 35 %, Voix 80 %.
 * Migration v1 → v2 : les anciens réglages n'avaient pas de curseur Moteur (le moteur suivait les Effets,
 * nettement trop fort) → Moteur 35 % ; une musique restée au défaut d'alors (50 %) passe à 70 %.
 */
import { screenBar } from './screenBar';
import { closePanel, openPanel } from './screenStack';
import type { MenuAction } from '../core/Input';
import { DEFAULT_ENGINE_VOLUME, DEFAULT_MUSIC_VOLUME, DEFAULT_SFX_VOLUME, DEFAULT_VOICE_VOLUME } from '../audio/audioMath';
import { VOICE_MODES, VOICE_MODE_LABELS, type VoiceMode } from '../audio/Voice';
import { keyLabel, onKeysChange } from '../core/keyBindings';

export interface AudioSettingsTarget {
  mute(b: boolean): void;
  setMusicVolume(v: number): void;
  setSfxVolume(v: number): void;
  setEngineVolume?(v: number): void;
  setVoiceVolume?(v: number): void;
  /** Optionnel : moteur de voix (AudioEngine.voice) — mode persisté par lui-même. */
  readonly voice?: { readonly mode: VoiceMode; setMode(m: VoiceMode): void };
}

export interface AudioPrefs {
  /** Version du format (2 = curseurs Moteur et Voix séparés). */
  v: 2;
  muted: boolean;
  music: number;
  sfx: number;
  engine: number;
  voice: number;
}

export const AUDIO_PREFS_KEY = 'elysee-kart.audio';
export const DEFAULT_AUDIO_PREFS: Readonly<AudioPrefs> = {
  v: 2,
  muted: false,
  music: DEFAULT_MUSIC_VOLUME,
  sfx: DEFAULT_SFX_VOLUME,
  engine: DEFAULT_ENGINE_VOLUME,
  voice: DEFAULT_VOICE_VOLUME,
};
/** Ancien défaut de la musique (format v1). */
const LEGACY_MUSIC_DEFAULT = 0.5;
const STEP = 0.05;

type Row = 'mute' | 'music' | 'sfx' | 'engine' | 'voice' | 'voiceMode';

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Lit les préférences persistées (valeurs par défaut si absentes / invalides). */
export function loadAudioPrefs(storage: Pick<Storage, 'getItem'> | null = safeStorage()): AudioPrefs {
  const D = DEFAULT_AUDIO_PREFS;
  try {
    const raw = storage?.getItem(AUDIO_PREFS_KEY);
    if (!raw) return { ...D };
    const p = JSON.parse(raw) as Partial<Record<keyof AudioPrefs, unknown>>;
    const num = (v: unknown, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? clamp01(v) : def);
    const legacy = p.v !== 2;
    let music = num(p.music, D.music);
    // v1 : musique laissée au défaut de l'époque → nouveau défaut ; moteur (inexistant) → 35 %.
    if (legacy && music === LEGACY_MUSIC_DEFAULT) music = D.music;
    const engine = legacy ? Math.min(num(p.engine, D.engine), D.engine) : num(p.engine, D.engine);
    return {
      v: 2,
      muted: typeof p.muted === 'boolean' ? p.muted : D.muted,
      music,
      sfx: num(p.sfx, D.sfx),
      engine,
      voice: num(p.voice, D.voice),
    };
  } catch {
    return { ...D };
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export class AudioSettings {
  readonly prefs: AudioPrefs;
  private readonly panel: HTMLElement;
  private readonly rows: HTMLElement[] = [];
  private readonly rowKinds: Row[] = [];
  private readonly muteBox: HTMLInputElement;
  private readonly musicRange: HTMLInputElement;
  private readonly sfxRange: HTMLInputElement;
  private readonly engineRange: HTMLInputElement;
  private readonly voiceRange: HTMLInputElement;
  private readonly voiceSelect: HTMLSelectElement | null;
  private row = 0;
  /** Appelé à l'ouverture / fermeture (le Game met la course en pause). */
  onToggle: ((open: boolean) => void) | null = null;
  /** Retour sonore de navigation. */
  onUiSound: ((kind: 'menuMove' | 'menuSelect') => void) | null = null;

  constructor(
    root: HTMLElement,
    private readonly target: AudioSettingsTarget,
  ) {
    this.prefs = loadAudioPrefs();
    this.apply();
    this.persist(); // enregistre aussitôt le format v2 (migration des anciens réglages)

    this.panel = document.createElement('div');
    this.panel.className = 'audio-settings hidden';
    this.panel.innerHTML = `<div class="as-box">
      <h3>Son</h3>
      <label class="as-row" data-row="mute"><span>Muet</span><input type="checkbox" class="as-mute"></label>
      <label class="as-row" data-row="music"><span>Musique</span><input type="range" min="0" max="1" step="0.05" class="as-music"></label>
      <label class="as-row" data-row="sfx"><span>Effets</span><input type="range" min="0" max="1" step="0.05" class="as-sfx"></label>
      <label class="as-row" data-row="engine"><span>Moteur</span><input type="range" min="0" max="1" step="0.05" class="as-engine"></label>
      <label class="as-row" data-row="voice"><span>Voix</span><input type="range" min="0" max="1" step="0.05" class="as-voice-vol"></label>
      ${target.voice ? `<label class="as-row" data-row="voiceMode"><span>Mode des voix</span><select class="as-voice">${VOICE_MODES.map((m) => `<option value="${m}">${VOICE_MODE_LABELS[m]}</option>`).join('')}</select></label>` : ''}
      <p class="menu-hint"><kbd>↑</kbd><kbd>↓</kbd> ligne · <kbd>←</kbd><kbd>→</kbd> régler · <kbd>Entrée</kbd> muet · <kbd class="as-key">${keyLabel('KeyM')}</kbd>/<kbd>Échap</kbd> fermer</p>
    </div>`;
    root.appendChild(this.panel);
    const box = this.panel.firstElementChild as HTMLElement;
    screenBar(this.panel, box, box.querySelector('h3'), () => this.toggle(false), 'as-back');
    this.panel.querySelectorAll<HTMLElement>('.as-row').forEach((r) => {
      this.rows.push(r);
      this.rowKinds.push((r.dataset.row ?? 'mute') as Row);
    });
    this.muteBox = this.panel.querySelector('.as-mute') as HTMLInputElement;
    this.musicRange = this.panel.querySelector('.as-music') as HTMLInputElement;
    this.sfxRange = this.panel.querySelector('.as-sfx') as HTMLInputElement;
    this.engineRange = this.panel.querySelector('.as-engine') as HTMLInputElement;
    this.voiceRange = this.panel.querySelector('.as-voice-vol') as HTMLInputElement;
    this.muteBox.addEventListener('change', () => this.set({ muted: this.muteBox.checked }));
    this.musicRange.addEventListener('input', () => this.set({ music: Number(this.musicRange.value) }));
    this.sfxRange.addEventListener('input', () => this.set({ sfx: Number(this.sfxRange.value) }));
    this.engineRange.addEventListener('input', () => this.set({ engine: Number(this.engineRange.value) }));
    this.voiceRange.addEventListener('input', () => this.set({ voice: Number(this.voiceRange.value) }));
    this.voiceSelect = this.panel.querySelector('.as-voice');
    this.voiceSelect?.addEventListener('change', () => {
      this.target.voice?.setMode(this.voiceSelect?.value as VoiceMode);
      this.refresh();
    });
    this.panel.addEventListener('click', (e) => {
      if (e.target === this.panel) this.toggle(false);
    });
    // Position physique « M » du QWERTY (= « , » sur un AZERTY) ; ⌘M (réduire la fenêtre) laissé à macOS.
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyM' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) this.toggle();
    });
    onKeysChange(() => {
      const k = this.panel.querySelector('.as-key');
      if (k) k.textContent = keyLabel('KeyM');
    });
    this.refresh();
  }

  get open(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  /** Son coupé (musique, effets, moteur, voix) — persisté dans `elysee-kart.audio` (lu au démarrage). */
  get muted(): boolean {
    return this.prefs.muted;
  }

  /** Coupe / rétablit tout le son ; les volumes sont conservés (re-clic = volumes précédents). */
  setMuted(b: boolean): void {
    if (b !== this.prefs.muted) this.set({ muted: b });
  }

  private readonly muteListeners: ((muted: boolean) => void)[] = [];

  /** Abonnement aux changements de « muet » (boutons 🔊/🔇) ; appelé tout de suite avec l'état courant. */
  onMuteChange(fn: (muted: boolean) => void): void {
    this.muteListeners.push(fn);
    fn(this.prefs.muted);
  }

  toggle(v = !this.open): void {
    if (v === this.open) return;
    if (v) {
      this.row = 0;
      this.refresh();
      openPanel(this.panel);
    } else closePanel(this.panel);
    this.onToggle?.(v);
  }

  /** Navigation clavier / manette quand le panneau est ouvert. */
  nav(a: MenuAction): void {
    if (a === 'back') {
      this.toggle(false);
      return;
    }
    const n = this.rows.length;
    const kind = this.rowKinds[this.row];
    if (a === 'up') this.row = (this.row + n - 1) % n;
    else if (a === 'down') this.row = (this.row + 1) % n;
    else if (kind === 'voiceMode' && this.target.voice) {
      const v = this.target.voice;
      const i = VOICE_MODES.indexOf(v.mode);
      v.setMode(VOICE_MODES[(i + (a === 'left' ? VOICE_MODES.length - 1 : 1)) % VOICE_MODES.length]);
    } else if (a === 'confirm' || ((a === 'left' || a === 'right') && kind === 'mute')) {
      if (kind === 'mute') this.set({ muted: !this.prefs.muted });
      else this.toggle(false);
      this.onUiSound?.('menuSelect');
      this.refresh();
      return;
    } else if (kind === 'music' || kind === 'sfx' || kind === 'engine' || kind === 'voice') {
      const d = a === 'left' ? -STEP : STEP;
      this.set({ [kind]: Math.round((this.prefs[kind] + d) * 100) / 100 });
    }
    this.onUiSound?.('menuMove');
    this.refresh();
  }

  private set(p: Partial<AudioPrefs>): void {
    const wasMuted = this.prefs.muted;
    if (p.muted !== undefined) this.prefs.muted = p.muted;
    if (p.music !== undefined) this.prefs.music = clamp01(p.music);
    if (p.sfx !== undefined) this.prefs.sfx = clamp01(p.sfx);
    if (p.engine !== undefined) this.prefs.engine = clamp01(p.engine);
    if (p.voice !== undefined) this.prefs.voice = clamp01(p.voice);
    this.apply();
    this.persist();
    this.refresh();
    if (this.prefs.muted !== wasMuted) for (const fn of this.muteListeners) fn(this.prefs.muted);
  }

  private persist(): void {
    try {
      safeStorage()?.setItem(AUDIO_PREFS_KEY, JSON.stringify(this.prefs));
    } catch {
      /* stockage indisponible : réglage non persisté */
    }
  }

  private apply(): void {
    this.target.mute(this.prefs.muted);
    this.target.setMusicVolume(this.prefs.music);
    this.target.setSfxVolume(this.prefs.sfx);
    this.target.setEngineVolume?.(this.prefs.engine);
    this.target.setVoiceVolume?.(this.prefs.voice);
  }

  private refresh(): void {
    if (!this.muteBox) return;
    this.muteBox.checked = this.prefs.muted;
    this.musicRange.value = String(this.prefs.music);
    this.sfxRange.value = String(this.prefs.sfx);
    this.engineRange.value = String(this.prefs.engine);
    this.voiceRange.value = String(this.prefs.voice);
    if (this.voiceSelect && this.target.voice) this.voiceSelect.value = this.target.voice.mode;
    this.rows.forEach((r, i) => r.classList.toggle('selected', i === this.row));
  }
}
