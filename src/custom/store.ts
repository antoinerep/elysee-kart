/**
 * Atelier — sauvegarde des pilotes perso dans localStorage et enregistrement dans le jeu.
 *
 * Schéma versionné (`elysee-kart.custom-drivers`) : `{ "version": 1, "drivers": ["<code base64url>", …] }`, un
 * code `encodeCustomDriver` par pilote (même validation que l'import). JSON corrompu, version inconnue ou code
 * invalide → ignoré proprement ; stockage absent ou plein → on continue en mémoire.
 *
 * Enregistrer les pilotes = (1) apparence → render/characters (`registerCustomLook`), (2) `CharacterDef` →
 * data/characters (`setCustomCharacters`), (3) voix : babillage générique + répliques génériques (data/voiceLines).
 */
import type { CharacterDef, CustomDriverData } from '../core/types';
import { CHARACTERS, setCustomCharacters } from '../data/characters';
import { VOICE_LINES, VOICE_PROFILES, type CharacterVoiceLines, type VoiceProfile } from '../data/voiceLines';
import { CUSTOM_MAX_DRIVERS } from '../physics/tuning';
import { registerCustomLook, unregisterCustomLook } from '../render/characters/customLooks';
import { decodeCustomDriver, encodeCustomDriver, fromBase64Url, toBase64Url } from './codec';
import { buildCustomLook } from './look';
import { cloneCustomDriver, customToCharacterDef, validateCustomDriver } from './model';
import { getLang, t } from '../i18n';
import { addSubtitle } from '../i18n/lines';
import { sigName } from '../i18n/names';

export const CUSTOM_STORAGE_KEY = 'elysee-kart.custom-drivers';
export const CUSTOM_STORAGE_VERSION = 1;

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): StorageLike | null {
  try {
    return (globalThis as { localStorage?: StorageLike }).localStorage ?? null;
  } catch {
    return null;
  }
}

/** Lit les pilotes enregistrés (entrées invalides ignorées une à une, au plus CUSTOM_MAX_DRIVERS, ids uniques). */
export function loadCustomDrivers(storage: StorageLike | null = defaultStorage()): CustomDriverData[] {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(CUSTOM_STORAGE_KEY) ?? null;
  } catch {
    return [];
  }
  if (!raw) return [];
  try {
    const f = JSON.parse(raw) as { version?: unknown; drivers?: unknown };
    if (f.version !== CUSTOM_STORAGE_VERSION || !Array.isArray(f.drivers)) return [];
    const out: CustomDriverData[] = [];
    for (const code of f.drivers) {
      if (typeof code !== 'string') continue;
      const bytes = fromBase64Url(code);
      const d = bytes ? decodeCustomDriver(bytes) : null;
      if (d && !out.some((o) => o.id === d.id)) out.push(d);
      if (out.length >= CUSTOM_MAX_DRIVERS) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** Écrit les pilotes (les invalides sont ignorés). false si le stockage a échoué. */
export function saveCustomDrivers(drivers: readonly CustomDriverData[], storage: StorageLike | null = defaultStorage()): boolean {
  const codes = drivers
    .filter((d) => validateCustomDriver(d).ok)
    .slice(0, CUSTOM_MAX_DRIVERS)
    .map((d) => toBase64Url(encodeCustomDriver(d)));
  try {
    if (!storage) return false;
    storage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify({ version: CUSTOM_STORAGE_VERSION, drivers: codes }));
    return true;
  } catch {
    return false;
  }
}

// ───────────────────────────── Enregistrement dans le jeu ─────────────────────────────

/** Timbres du babillage (grave / moyen / aigu) : voix génériques, aucune imitation. */
const VOICE_TIMBRES: readonly VoiceProfile[] = [
  { lang: 'fr-FR', gender: 'm', pitch: 0.7, rate: 0.95, voiceHints: ['Thomas', 'Jacques'], babble: { base: 100, wave: 'triangle', sylRate: 7, wobble: 0.25 } },
  { lang: 'fr-FR', gender: 'm', pitch: 1.05, rate: 1.05, voiceHints: ['Thomas'], babble: { base: 150, wave: 'square', sylRate: 8.5, wobble: 0.3 } },
  { lang: 'fr-FR', gender: 'f', pitch: 1.3, rate: 1.1, voiceHints: ['Audrey', 'Amélie'], babble: { base: 230, wave: 'square', sylRate: 9.5, wobble: 0.3 } },
];

/** Répliques génériques d'un pilote perso (bon enfant, aucune citation). */
function genericLines(def: CharacterDef): CharacterVoiceLines {
  // Voix en français ; le sous-titre est traduit.
  const sig = def.signature.name;
  const mine = [`${sig} ! À moi de jouer !`, `${sig} ! Place aux nouveaux !`];
  if (getLang() !== 'fr') {
    addSubtitle(mine[0], t('custom.sig1', { sig: sigName(def) }));
    addSubtitle(mine[1], t('custom.sig2', { sig: sigName(def) }));
  }
  return {
    signature: mine,
    overtake: ['Pardon, je passe !', 'Coucou, c’est moi !', 'On ne m’attendait pas, hein ?'],
    hit: ['Oups, pas fait exprès !', 'Bien visé !', 'C’est la campagne !'],
    win: ['Élu·e au premier tour !', 'Merci, merci, merci !'],
    hurt: ['Aïe !', 'Même pas mal !'],
  };
}

let registered: CustomDriverData[] = [];
const registeredIds = new Set<string>();

/**
 * Enregistre la liste de pilotes perso dans le jeu (remplace la précédente) et renvoie leurs `CharacterDef`.
 * Appelée au démarrage (après `loadCustomDrivers`) et après chaque sauvegarde dans l'Atelier.
 */
export function registerCustomDrivers(drivers: readonly CustomDriverData[]): CharacterDef[] {
  const defs: CharacterDef[] = [];
  const keep = new Set<string>();
  const signatureSource = (id: string): CharacterDef | undefined => CHARACTERS.find((c) => c.id === id);
  for (const d of drivers) {
    if (!validateCustomDriver(d).ok || keep.has(d.id)) continue;
    keep.add(d.id);
    const def = customToCharacterDef(d, signatureSource);
    defs.push(def);
    const prev = registered.find((r) => r.id === d.id);
    // Apparence reconstruite seulement si elle a changé (garde les caches sinon).
    if (!prev || JSON.stringify(prev) !== JSON.stringify(d) || !registeredIds.has(d.id)) registerCustomLook(d.id, buildCustomLook(d));
    VOICE_PROFILES[d.id] = VOICE_TIMBRES[d.voice] ?? VOICE_TIMBRES[1];
    VOICE_LINES[d.id] = genericLines(def);
  }
  for (const id of registeredIds) {
    if (keep.has(id)) continue;
    unregisterCustomLook(id);
    delete VOICE_PROFILES[id];
    delete VOICE_LINES[id];
  }
  registeredIds.clear();
  for (const id of keep) registeredIds.add(id);
  registered = drivers.filter((d) => keep.has(d.id)).map(cloneCustomDriver);
  setCustomCharacters(defs);
  return defs;
}

/** Pilotes perso actuellement enregistrés (copies). */
export function registeredCustomDrivers(): CustomDriverData[] {
  return registered.map(cloneCustomDriver);
}

/** Id réservé à l'aperçu de l'Atelier (brouillon non enregistré). */
export const DRAFT_PREVIEW_ID = 'perso-atelier0';

/** Apparence + fiche du brouillon de l'Atelier (aperçu 3D), sans toucher aux pilotes enregistrés. */
export function previewCharacterDef(d: CustomDriverData): CharacterDef {
  const draft = { ...cloneCustomDriver(d), id: DRAFT_PREVIEW_ID };
  registerCustomLook(DRAFT_PREVIEW_ID, buildCustomLook(draft));
  return customToCharacterDef(draft, (id) => CHARACTERS.find((c) => c.id === id));
}
