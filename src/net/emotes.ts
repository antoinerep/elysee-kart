/**
 * Émotes en ligne : touches 1–4 (et roue tactile). 1–2 = répliques du pilote (tirées de `data/voiceLines.ts`,
 * déjà vérifiées), 3–4 = émotes génériques. Aucun texte libre sur le fil : on n'envoie qu'un index, le texte est
 * recalculé chez chacun à partir du pilote de l'émetteur (rien d'injectable).
 * Anti-spam (`EmoteLimiter`) : au plus une émote toutes les NET_EMOTE_GAP s et NET_EMOTE_MAX par NET_EMOTE_WINDOW s,
 * appliqué chez l'émetteur ET chez l'hôte (par joueur).
 */
import { VOICE_LINES, subtitleFor } from '../data/voiceLines';
import { NET_EMOTE_GAP, NET_EMOTE_MAX, NET_EMOTE_WINDOW } from '../physics/tuning';
import { getLang } from '../i18n';
import { subtitleText } from '../i18n/lines';

export const EMOTE_COUNT = 4;
/** Émotes génériques (index 2 et 3). */
export const GENERIC_EMOTES: readonly string[] = ['Bravo !', 'Hein ?! Ha ha !'];

/** Les 2 répliques « émote » d'un pilote (1re réplique de dépassement, 1re de victoire différente). */
export function pilotEmotes(charId: string): [string, string] {
  const [a, b] = emotePair(charId);
  // Affichées, pas dites : en français, même pour un pilote qui parle une autre langue.
  return getLang() === 'fr' ? [subtitleFor(charId, a), subtitleFor(charId, b)] : [subtitleText(a), subtitleText(b)];
}

function emotePair(charId: string): [string, string] {
  const v = VOICE_LINES[charId];
  const a = v?.overtake[0] ?? 'Allez !';
  const b = v?.win.find((x) => x !== a) ?? v?.overtake[1] ?? 'Et voilà !';
  return [a, b];
}

/** Ce que la voix dit : la réplique d'origine (en français, le texte affiché, comme depuis toujours). */
export function emoteSpoken(charId: string, i: number): string {
  if (getLang() === 'fr') return emoteText(charId, i);
  return i < 2 ? emotePair(charId)[i] : GENERIC_EMOTES[i - 2];
}

/** Texte de l'émote `i` (0..3) pour le pilote `charId` ; '' si index invalide. */
export function emoteText(charId: string, i: number): string {
  if (!Number.isInteger(i) || i < 0 || i >= EMOTE_COUNT) return '';
  return i < 2 ? pilotEmotes(charId)[i] : subtitleText(GENERIC_EMOTES[i - 2]);
}

/** Les 4 libellés (boutons, roue) pour le pilote `charId`. */
export function emoteLabels(charId: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < EMOTE_COUNT; i++) out.push(emoteText(charId, i));
  return out;
}

/** Limiteur d'émotes (temps en secondes). */
export class EmoteLimiter {
  private readonly times: number[] = [];

  constructor(
    private readonly gap = NET_EMOTE_GAP,
    private readonly max = NET_EMOTE_MAX,
    private readonly window = NET_EMOTE_WINDOW,
  ) {}

  /** Vrai (et comptabilisé) si une émote est permise à l'instant `now` (s). */
  allow(now: number): boolean {
    while (this.times.length > 0 && now - this.times[0] >= this.window) this.times.shift();
    const last = this.times[this.times.length - 1];
    if (last !== undefined && now - last < this.gap) return false;
    if (this.times.length >= this.max) return false;
    this.times.push(now);
    return true;
  }

  /** Secondes avant la prochaine émote permise (0 = tout de suite). */
  wait(now: number): number {
    const recent = this.times.filter((t) => now - t < this.window);
    const last = recent[recent.length - 1];
    let w = last !== undefined ? Math.max(0, this.gap - (now - last)) : 0;
    if (recent.length >= this.max) w = Math.max(w, this.window - (now - recent[0]));
    return w;
  }
}
