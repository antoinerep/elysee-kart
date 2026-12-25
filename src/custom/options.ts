/**
 * Atelier — tables d'options des pilotes personnels (libellés affichés + palettes).
 * Les données d'un pilote (`CustomDriverData`) ne stockent que des INDICES dans ces tables : encodage compact,
 * validation triviale (borne = longueur de la table), aucune couleur ni texte libre hormis le nom.
 * Règle de contenu : personnages FICTIFS uniquement, aucun logo ni symbole de parti réel.
 */
import { t } from '../i18n';


/** Une option : libellé court affiché dans l'Atelier. */
export interface OptionDef {
  label: string;
}

/** Couleur de palette : hex + nom (accessibilité : le nom est affiché à côté de la pastille). */
export interface ColorDef extends OptionDef {
  hex: number;
}

const opts = (...labels: string[]): readonly OptionDef[] => labels.map((label) => ({ label }));

/** Teints (palette de peaux réalistes, du plus clair au plus foncé). */
export const SKIN_TONES: readonly ColorDef[] = [
  { label: t('opt.skin.0'), hex: 0xf6d5bd },
  { label: t('opt.skin.1'), hex: 0xf0c8a0 },
  { label: t('opt.skin.2'), hex: 0xefbfa6 },
  { label: t('opt.skin.3'), hex: 0xe3b089 },
  { label: t('opt.skin.4'), hex: 0xc99a6e },
  { label: t('opt.skin.5'), hex: 0xa8714a },
  { label: t('opt.skin.6'), hex: 0x7a4b2e },
  { label: t('opt.skin.7'), hex: 0x553220 },
];

/** Couleurs de cheveux / sourcils. */
export const HAIR_COLORS: readonly ColorDef[] = [
  { label: t('opt.hairColor.0'), hex: 0x1c1714 },
  { label: t('opt.hairColor.1'), hex: 0x3a2a1e },
  { label: t('opt.hairColor.2'), hex: 0x6b4a2e },
  { label: t('opt.hairColor.3'), hex: 0xb5542a },
  { label: t('opt.hairColor.4'), hex: 0xe0c072 },
  { label: t('opt.hairColor.5'), hex: 0x8c8a86 },
  { label: t('opt.hairColor.6'), hex: 0xe8e8ec },
  { label: t('opt.hairColor.7'), hex: 0x3f7fd8 },
  { label: t('opt.hairColor.8'), hex: 0xe2609a },
  { label: t('opt.hairColor.9'), hex: 0x3fae6a },
];

/** Couleurs des yeux. */
export const EYE_COLORS: readonly ColorDef[] = [
  { label: t('opt.eyeColor.0'), hex: 0x4a2e1c },
  { label: t('opt.eyeColor.1'), hex: 0x7a5a2e },
  { label: t('opt.eyeColor.2'), hex: 0x4f8a4a },
  { label: t('opt.eyeColor.3'), hex: 0x3f86c8 },
  { label: t('opt.eyeColor.4'), hex: 0x7f8c96 },
  { label: t('opt.eyeColor.5'), hex: 0x1f1714 },
];

/** Palette commune tenue + kart (16 teintes vives et neutres). */
export const PAINT_COLORS: readonly ColorDef[] = [
  { label: t('opt.paint.0'), hex: 0xd7263d },
  { label: t('opt.paint.1'), hex: 0xf28c28 },
  { label: t('opt.paint.2'), hex: 0xf6d02f },
  { label: t('opt.paint.3'), hex: 0x9ccc3a },
  { label: t('opt.paint.4'), hex: 0x2e9e5b },
  { label: t('opt.paint.5'), hex: 0x1fb5ad },
  { label: t('opt.paint.6'), hex: 0x4aa8e8 },
  { label: t('opt.paint.7'), hex: 0x2b59c3 },
  { label: t('opt.paint.8'), hex: 0x1c2a48 },
  { label: t('opt.paint.9'), hex: 0x7a3fb8 },
  { label: t('opt.paint.10'), hex: 0xf07aa8 },
  { label: t('opt.paint.11'), hex: 0x7a1f35 },
  { label: t('opt.paint.12'), hex: 0x7a5232 },
  { label: t('opt.paint.13'), hex: 0xf2f2f2 },
  { label: t('opt.paint.14'), hex: 0x8a8f98 },
  { label: t('opt.paint.15'), hex: 0x1d1d22 },
];

/** Forme du visage. */
export const FACE_SHAPES = opts(t('opt.face.0'), t('opt.face.1'), t('opt.face.2'), t('opt.face.3'), t('opt.face.4'), t('opt.face.5'));
/** Coiffures (10). */
export const HAIR_STYLES = opts(t('opt.hair.0'), t('opt.hair.1'), t('opt.hair.2'), t('opt.hair.3'), t('opt.hair.4'), t('opt.hair.5'), t('opt.hair.6'), t('opt.hair.7'), t('opt.hair.8'), t('opt.hair.9'));
/** Sourcils. */
export const BROWS = opts(t('opt.brows.0'), t('opt.brows.1'), t('opt.brows.2'), t('opt.brows.3'));
/** Forme des yeux. */
export const EYES = opts(t('opt.eyes.0'), t('opt.eyes.1'), t('opt.eyes.2'), t('opt.eyes.3'));
/** Nez. */
export const NOSES = opts(t('opt.nose.0'), t('opt.nose.1'), t('opt.nose.2'), t('opt.nose.3'));
/** Bouche / expression. */
export const MOUTHS = opts(t('opt.mouth.0'), t('opt.mouth.1'), t('opt.mouth.2'), t('opt.mouth.3'), t('opt.mouth.4'), t('opt.mouth.5'));
/** Pilosité faciale. */
export const FACIAL_HAIR = opts(t('opt.beard.0'), t('opt.beard.1'), t('opt.beard.2'), t('opt.beard.3'), t('opt.beard.4'));
/** Lunettes. */
export const GLASSES = opts(t('opt.glasses.0'), t('opt.glasses.1'), t('opt.glasses.2'), t('opt.glasses.3'), t('opt.glasses.4'));
/** Couvre-chef. */
export const HATS = opts(t('opt.hat.0'), t('opt.hat.1'), t('opt.hat.2'), t('opt.hat.3'), t('opt.hat.4'), t('opt.hat.5'), t('opt.hat.6'));
/** Tenue (2 couleurs : principale + secondaire). */
export const OUTFITS = opts(t('opt.outfit.0'), t('opt.outfit.1'), t('opt.outfit.2'), t('opt.outfit.3'), t('opt.outfit.4'), t('opt.outfit.5'));
/** Accessoire. */
export const ACCESSORIES = opts(t('opt.accessory.0'), t('opt.accessory.1'), t('opt.accessory.2'), t('opt.accessory.3'), t('opt.accessory.4'), t('opt.accessory.5'));
/** Timbre du babillage. */
export const VOICES = opts(t('opt.voice.0'), t('opt.voice.1'), t('opt.voice.2'));

/** Châssis (6) → silhouette de base (`kartShape` lu par render/characters). */
export const CHASSIS: readonly (OptionDef & { shape: 'standard' | 'haut' | 'gros' | 'fin' | 'long' })[] = [
  { label: t('opt.chassis.0'), shape: 'standard' },
  { label: t('opt.chassis.1'), shape: 'haut' },
  { label: t('opt.chassis.2'), shape: 'gros' },
  { label: t('opt.chassis.3'), shape: 'fin' },
  { label: t('opt.chassis.4'), shape: 'long' },
  { label: t('opt.chassis.5'), shape: 'fin' },
];
/** Roues (3 types). */
export const WHEELS = opts(t('opt.wheels.0'), t('opt.wheels.1'), t('opt.wheels.2'));
/** Aileron. */
export const SPOILERS = opts(t('opt.spoiler.0'), t('opt.spoiler.1'), t('opt.spoiler.2'), t('opt.spoiler.3'));
/** Pot d'échappement. */
export const EXHAUSTS = opts(t('opt.exhaust.0'), t('opt.exhaust.1'), t('opt.exhaust.2'), t('opt.exhaust.3'));
/** Décor du capot (motifs générés, aucun logo réel). */
export const DECALS = opts(t('opt.decal.0'), t('opt.decal.1'), t('opt.decal.2'), t('opt.decal.3'), t('opt.decal.4'), t('opt.decal.5'), t('opt.decal.6'), t('opt.decal.7'));
/** Fanion. */
export const PENNANTS = opts(t('opt.pennant.0'), t('opt.pennant.1'), t('opt.pennant.2'), t('opt.pennant.3'), t('opt.pennant.4'));

/**
 * Signatures proposées : celles de src/items, réutilisées telles quelles via `signature.id`.
 * Ordre = indice `CustomDriverData.signature`, enregistré et partagé : n'ajouter qu'à la fin. 64 au plus (`CUSTOM_SIGNATURE_CAPACITY`).
 */
export const CUSTOM_SIGNATURE_IDS: readonly string[] = [
  'philippe', 'attal', 'retailleau', 'melenchon', 'glucksmann',
  'bardella', 'lisnard', 'roussel', 'zemmour', 'villepin', 'arthaud', 'merz',
  'hollande', 'poutou', 'boutin', 'lassalle', 'cheminade', 'washington',
  'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'dupontaignan',
  'tondelier', 'joly',
  'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira',
  // Pas `jmlepen` : l'Atelier tire un pouvoir au hasard, et lui n'est jamais tiré au sort.
  'durif',
  'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand',
  'trump',
];

/** Nombre d'options de chaque champ indexé de `CustomDriverData` (validation, encodage, aléatoire). */
export const FIELD_COUNTS = {
  faceShape: FACE_SHAPES.length,
  skin: SKIN_TONES.length,
  hairStyle: HAIR_STYLES.length,
  hairColor: HAIR_COLORS.length,
  brows: BROWS.length,
  eyes: EYES.length,
  eyeColor: EYE_COLORS.length,
  nose: NOSES.length,
  mouth: MOUTHS.length,
  facialHair: FACIAL_HAIR.length,
  glasses: GLASSES.length,
  hat: HATS.length,
  outfit: OUTFITS.length,
  outfitColor1: PAINT_COLORS.length,
  outfitColor2: PAINT_COLORS.length,
  accessory: ACCESSORIES.length,
  voice: VOICES.length,
  chassis: CHASSIS.length,
  kartColor1: PAINT_COLORS.length,
  kartColor2: PAINT_COLORS.length,
  wheels: WHEELS.length,
  spoiler: SPOILERS.length,
  exhaust: EXHAUSTS.length,
  decal: DECALS.length,
  decalNumber: 100,
  pennant: PENNANTS.length,
  signature: CUSTOM_SIGNATURE_IDS.length,
} as const;

export type IndexedField = keyof typeof FIELD_COUNTS;
/** Ordre canonique des champs (encodage binaire : un octet par champ, dans cet ordre). */
export const INDEXED_FIELDS = Object.keys(FIELD_COUNTS) as IndexedField[];
