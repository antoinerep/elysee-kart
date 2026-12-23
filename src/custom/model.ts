/**
 * Atelier — modèle de données d'un pilote personnel (`CustomDriverData`, contrat dans core/types.ts) :
 * valeurs par défaut, règles de stats (budget, bornes, plafond Vitesse+Accélération — physics/tuning.ts),
 * validation stricte, tirage aléatoire, conversion en `CharacterDef` jouable.
 * Code hors boucle chaude.
 */
import type { CharacterDef, CustomDriverData, KartStats } from '../core/types';
import {
  CUSTOM_HEAVY_MIN_WEIGHT,
  CUSTOM_LIGHT_MAX_WEIGHT,
  CUSTOM_SPEED_ACCEL_MAX,
  CUSTOM_STAT_BUDGET,
  CUSTOM_STAT_MAX,
  CUSTOM_STAT_MIN,
  CUSTOM_STAT_PRESETS,
} from '../physics/tuning';
import { CHASSIS, CUSTOM_SIGNATURE_IDS, FIELD_COUNTS, INDEXED_FIELDS, PAINT_COLORS, type IndexedField } from './options';
import { checkCustomName, DEFAULT_CUSTOM_NAME, sanitizeCustomName } from './nameFilter';
import { t } from '../i18n';

/** Préfixe des ids de pilotes perso. */
export const CUSTOM_ID_PREFIX = 'perso-';
const ID_RE = /^perso-[0-9a-f]{8}$/;

export const STAT_KEYS: readonly (keyof KartStats)[] = ['speed', 'acceleration', 'handling', 'weight'];

/** true pour un id de pilote perso (`perso-xxxxxxxx`). */
export function isCustomId(id: string): boolean {
  return id.startsWith(CUSTOM_ID_PREFIX);
}

/** Nouvel id aléatoire `perso-` + 8 hex. */
export function newCustomId(rnd: () => number = Math.random): string {
  let h = '';
  for (let i = 0; i < 8; i++) h += Math.floor(rnd() * 16).toString(16);
  return CUSTOM_ID_PREFIX + h;
}

/** Pilote par défaut de l'Atelier (gabarit moyen). */
export function defaultCustomDriver(id = newCustomId()): CustomDriverData {
  return {
    id,
    name: DEFAULT_CUSTOM_NAME,
    faceShape: 0,
    skin: 1,
    hairStyle: 1,
    hairColor: 1,
    brows: 0,
    eyes: 1,
    eyeColor: 0,
    nose: 1,
    mouth: 0,
    facialHair: 0,
    glasses: 0,
    hat: 0,
    outfit: 0,
    outfitColor1: 8,
    outfitColor2: 0,
    accessory: 0,
    voice: 1,
    chassis: 0,
    kartColor1: 0,
    kartColor2: 13,
    wheels: 0,
    spoiler: 1,
    exhaust: 0,
    decal: 1,
    decalNumber: 7,
    pennant: 0,
    stats: { ...CUSTOM_STAT_PRESETS[1].stats },
    signature: 0,
  };
}

// ───────────────────────────── Stats ─────────────────────────────

export type StatProblem = 'range' | 'budget' | 'speedAccel';

/** Vérifie une répartition de stats : null si valide. */
export function checkStats(s: KartStats): StatProblem | null {
  let sum = 0;
  for (const k of STAT_KEYS) {
    const v = s[k];
    if (!Number.isInteger(v) || v < CUSTOM_STAT_MIN || v > CUSTOM_STAT_MAX) return 'range';
    sum += v;
  }
  if (sum !== CUSTOM_STAT_BUDGET) return 'budget';
  if (s.speed + s.acceleration > CUSTOM_SPEED_ACCEL_MAX) return 'speedAccel';
  return null;
}

/** Points restants à répartir (budget − somme). */
export function statPointsLeft(s: KartStats): number {
  return CUSTOM_STAT_BUDGET - STAT_KEYS.reduce((a, k) => a + s[k], 0);
}

/**
 * Essaie d'ajouter `delta` (±1) à une stat en restant dans l'enveloppe : un point ajouté est pris à la stat la
 * plus haute parmi les autres (hors plafond), un point retiré est rendu à la plus basse. Renvoie une copie
 * (inchangée si impossible).
 */
export function adjustStat(s: KartStats, key: keyof KartStats, delta: 1 | -1): KartStats {
  const out = { ...s };
  const target = out[key] + delta;
  if (target < CUSTOM_STAT_MIN || target > CUSTOM_STAT_MAX) return s;
  out[key] = target;
  // Compense sur une autre stat (ordre de préférence : la plus éloignée de la valeur visée).
  const others = STAT_KEYS.filter((k) => k !== key).sort((a, b) => (delta > 0 ? out[b] - out[a] : out[a] - out[b]));
  for (const k of others) {
    const v = out[k] - delta;
    if (v < CUSTOM_STAT_MIN || v > CUSTOM_STAT_MAX) continue;
    const trial = { ...out, [k]: v };
    if (checkStats(trial) === null) return trial;
  }
  return s;
}

/** Catégorie dérivée du poids. */
export function categoryOf(stats: KartStats): CharacterDef['category'] {
  if (stats.weight <= CUSTOM_LIGHT_MAX_WEIGHT) return 'léger';
  if (stats.weight >= CUSTOM_HEAVY_MIN_WEIGHT) return 'lourd';
  return 'moyen';
}

/** Toutes les répartitions valides (énumération : 4 stats × 5 valeurs). */
export function allValidStats(): KartStats[] {
  const out: KartStats[] = [];
  for (let a = CUSTOM_STAT_MIN; a <= CUSTOM_STAT_MAX; a++)
    for (let b = CUSTOM_STAT_MIN; b <= CUSTOM_STAT_MAX; b++)
      for (let c = CUSTOM_STAT_MIN; c <= CUSTOM_STAT_MAX; c++)
        for (let d = CUSTOM_STAT_MIN; d <= CUSTOM_STAT_MAX; d++) {
          const s = { speed: a, acceleration: b, handling: c, weight: d };
          if (checkStats(s) === null) out.push(s);
        }
  return out;
}

// ───────────────────────────── Validation ─────────────────────────────

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

/** Validation stricte (forme, id, bornes de chaque indice, stats, nom). */
export function validateCustomDriver(d: unknown): ValidationResult {
  const errors: string[] = [];
  if (!d || typeof d !== 'object') return { ok: false, errors: ['objet attendu'] };
  const o = d as Record<string, unknown>;
  if (typeof o.id !== 'string' || !ID_RE.test(o.id)) errors.push('id');
  if (typeof o.name !== 'string') errors.push('name');
  else {
    const p = checkCustomName(o.name);
    if (p) errors.push(`name:${p}`);
  }
  for (const f of INDEXED_FIELDS) {
    const v = o[f];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v >= FIELD_COUNTS[f]) errors.push(f);
  }
  const st = o.stats as KartStats | undefined;
  if (!st || typeof st !== 'object') errors.push('stats');
  else {
    const p = checkStats(st);
    if (p) errors.push(`stats:${p}`);
  }
  return { ok: errors.length === 0, errors };
}

/** Copie profonde « propre » (seulement les champs du contrat). */
export function cloneCustomDriver(d: CustomDriverData): CustomDriverData {
  const out = { id: d.id, name: d.name, stats: { ...d.stats } } as CustomDriverData;
  for (const f of INDEXED_FIELDS) out[f] = d[f];
  return out;
}

// ───────────────────────────── Aléatoire ─────────────────────────────

const RANDOM_NAMES_A = ['Capitaine', 'Turbo', 'Mme', 'M.', 'Docteur', 'Super', 'Tonton', 'Mamie', 'Baron', 'Lady', 'Kid', 'Prof'];
const RANDOM_NAMES_B = ['Bolide', 'Pistache', 'Rillettes', 'Cassoulet', 'Brioche', 'Clafoutis', 'Moustache', 'Paprika', 'Tartiflette', 'Croissant', 'Gaufre', 'Quiche', 'Comète', 'Pétanque'];

/** Indice aléatoire pour un champ. */
function pick(f: IndexedField, rnd: () => number): number {
  return Math.min(FIELD_COUNTS[f] - 1, Math.floor(rnd() * FIELD_COUNTS[f]));
}

/** Tire un pilote complet au hasard (nom, apparence, kart, stats valides, signature). Garde `keepId`. */
export function randomCustomDriver(rnd: () => number = Math.random, keepId?: string): CustomDriverData {
  const d = defaultCustomDriver(keepId ?? newCustomId(rnd));
  for (const f of INDEXED_FIELDS) d[f] = pick(f, rnd);
  // Les couleurs fantaisie des cheveux restent rares (1 fois sur 6).
  if (d.hairColor >= 7 && rnd() > 1 / 6) d.hairColor = Math.floor(rnd() * 7);
  // Couleurs du kart distinctes.
  if (d.kartColor2 === d.kartColor1) d.kartColor2 = (d.kartColor1 + 7) % PAINT_COLORS.length;
  if (d.outfitColor2 === d.outfitColor1) d.outfitColor2 = (d.outfitColor1 + 5) % PAINT_COLORS.length;
  const valid = allValidStats();
  d.stats = { ...valid[Math.min(valid.length - 1, Math.floor(rnd() * valid.length))] };
  const a = RANDOM_NAMES_A[Math.floor(rnd() * RANDOM_NAMES_A.length) % RANDOM_NAMES_A.length];
  const b = RANDOM_NAMES_B[Math.floor(rnd() * RANDOM_NAMES_B.length) % RANDOM_NAMES_B.length];
  const name = sanitizeCustomName(`${a} ${b}`);
  d.name = checkCustomName(name) === null ? name : DEFAULT_CUSTOM_NAME;
  return d;
}

// ───────────────────────────── CharacterDef ─────────────────────────────

/**
 * `CharacterDef` jouable d'un pilote perso. `signatureSource` résout la fiche du pilote du roster dont on
 * réutilise la signature (injectée pour éviter un import circulaire avec data/characters).
 */
export function customToCharacterDef(d: CustomDriverData, signatureSource: (id: string) => CharacterDef | undefined): CharacterDef {
  const sigId = CUSTOM_SIGNATURE_IDS[d.signature] ?? CUSTOM_SIGNATURE_IDS[0];
  const src = signatureSource(sigId);
  const signature = src
    ? { ...src.signature }
    : { id: sigId, name: t('ui.signature'), description: t('custom.sigFallback'), cooldown: 30 };
  return {
    id: d.id,
    name: d.name,
    status: t('menu.customDriver'),
    category: categoryOf(d.stats),
    stats: { ...d.stats },
    colors: {
      body: PAINT_COLORS[d.kartColor1].hex,
      accent: PAINT_COLORS[d.kartColor2].hex,
      driver: PAINT_COLORS[d.outfitColor1].hex,
    },
    kartShape: CHASSIS[d.chassis].shape,
    signature,
    camp: 'sans-boussole',
    unlocked: true,
    catchphrase: null,
    accessories: [],
    custom: true,
  };
}
