/**
 * Atelier — tables d'options des pilotes personnels (libellés affichés + palettes).
 * Les données d'un pilote (`CustomDriverData`) ne stockent que des INDICES dans ces tables : encodage compact,
 * validation triviale (borne = longueur de la table), aucune couleur ni texte libre hormis le nom.
 * Règle de contenu : personnages FICTIFS uniquement, aucun logo ni symbole de parti réel.
 */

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
  { label: 'Porcelaine', hex: 0xf6d5bd },
  { label: 'Clair', hex: 0xf0c8a0 },
  { label: 'Rosé', hex: 0xefbfa6 },
  { label: 'Doré', hex: 0xe3b089 },
  { label: 'Olive', hex: 0xc99a6e },
  { label: 'Caramel', hex: 0xa8714a },
  { label: 'Brun', hex: 0x7a4b2e },
  { label: 'Ébène', hex: 0x553220 },
];

/** Couleurs de cheveux / sourcils. */
export const HAIR_COLORS: readonly ColorDef[] = [
  { label: 'Noir', hex: 0x1c1714 },
  { label: 'Brun', hex: 0x3a2a1e },
  { label: 'Châtain', hex: 0x6b4a2e },
  { label: 'Roux', hex: 0xb5542a },
  { label: 'Blond', hex: 0xe0c072 },
  { label: 'Poivre et sel', hex: 0x8c8a86 },
  { label: 'Blanc', hex: 0xe8e8ec },
  { label: 'Bleu fantaisie', hex: 0x3f7fd8 },
  { label: 'Rose fantaisie', hex: 0xe2609a },
  { label: 'Vert fantaisie', hex: 0x3fae6a },
];

/** Couleurs des yeux. */
export const EYE_COLORS: readonly ColorDef[] = [
  { label: 'Marron', hex: 0x4a2e1c },
  { label: 'Noisette', hex: 0x7a5a2e },
  { label: 'Vert', hex: 0x4f8a4a },
  { label: 'Bleu', hex: 0x3f86c8 },
  { label: 'Gris', hex: 0x7f8c96 },
  { label: 'Noir', hex: 0x1f1714 },
];

/** Palette commune tenue + kart (16 teintes vives et neutres). */
export const PAINT_COLORS: readonly ColorDef[] = [
  { label: 'Rouge', hex: 0xd7263d },
  { label: 'Orange', hex: 0xf28c28 },
  { label: 'Jaune', hex: 0xf6d02f },
  { label: 'Citron vert', hex: 0x9ccc3a },
  { label: 'Vert', hex: 0x2e9e5b },
  { label: 'Turquoise', hex: 0x1fb5ad },
  { label: 'Bleu ciel', hex: 0x4aa8e8 },
  { label: 'Bleu', hex: 0x2b59c3 },
  { label: 'Marine', hex: 0x1c2a48 },
  { label: 'Violet', hex: 0x7a3fb8 },
  { label: 'Rose', hex: 0xf07aa8 },
  { label: 'Bordeaux', hex: 0x7a1f35 },
  { label: 'Marron', hex: 0x7a5232 },
  { label: 'Blanc', hex: 0xf2f2f2 },
  { label: 'Gris', hex: 0x8a8f98 },
  { label: 'Noir', hex: 0x1d1d22 },
];

/** Forme du visage. */
export const FACE_SHAPES = opts('Rond', 'Ovale', 'Carré', 'Allongé', 'Cœur', 'Poire');
/** Coiffures (10). */
export const HAIR_STYLES = opts('Courte', 'Raie sur le côté', 'Ébouriffée', 'Ondulée', 'Crinière', 'Carré', 'Longue', 'Rasée', 'Chignon', 'Afro');
/** Sourcils. */
export const BROWS = opts('Fins', 'Épais', 'Froncés', 'Arqués');
/** Forme des yeux. */
export const EYES = opts('Ronds', 'En amande', 'Paupières lourdes', 'Rieurs');
/** Nez. */
export const NOSES = opts('Petit', 'Standard', 'Long', 'Fort');
/** Bouche / expression. */
export const MOUTHS = opts('Sourire', 'Grand sourire', 'Sourire en coin', 'Discrète', 'Déterminée', 'Tribun');
/** Pilosité faciale. */
export const FACIAL_HAIR = opts('Aucune', 'Barbe de 3 jours', 'Moustache', 'Barbe courte', 'Barbe fournie');
/** Lunettes. */
export const GLASSES = opts('Aucune', 'Rondes', 'Rectangulaires', 'Fines', 'Soleil');
/** Couvre-chef. */
export const HATS = opts('Aucun', 'Casque', 'Béret', 'Casquette', 'Chapeau melon', 'Haut-de-forme', 'Canotier');
/** Tenue (2 couleurs : principale + secondaire). */
export const OUTFITS = opts('Costume-cravate', 'Survêtement', 'Bleu de travail', 'Écharpe d’élu', 'Tailleur', 'Col roulé');
/** Accessoire. */
export const ACCESSORIES = opts('Aucun', 'Rosette', 'Micro', 'Parapluie', 'Baguette', 'Fleur à la boutonnière');
/** Timbre du babillage. */
export const VOICES = opts('Grave', 'Moyenne', 'Aiguë');

/** Châssis (6) → silhouette de base (`kartShape` lu par render/characters). */
export const CHASSIS: readonly (OptionDef & { shape: 'standard' | 'haut' | 'gros' | 'fin' | 'long' })[] = [
  { label: 'Classique', shape: 'standard' },
  { label: 'Tribune', shape: 'haut' },
  { label: 'Camionnette', shape: 'gros' },
  { label: 'Cabriolet', shape: 'fin' },
  { label: 'Péniche', shape: 'long' },
  { label: 'Bolide', shape: 'fin' },
];
/** Roues (3 types). */
export const WHEELS = opts('Standard', 'Larges', 'Jantes dorées');
/** Aileron. */
export const SPOILERS = opts('Aucun', 'Simple', 'Double', 'Grand GT');
/** Pot d'échappement. */
export const EXHAUSTS = opts('Double', 'Gros unique', 'Quadruple chromé', 'Latéraux');
/** Décor du capot (motifs générés, aucun logo réel). */
export const DECALS = opts('Aucun', 'Numéro', 'Étoile', 'Éclair', 'Damier', 'Bandes', 'Cœur', 'Pois');
/** Fanion. */
export const PENNANTS = opts('Aucun', 'Triangle', 'Rectangle', 'Double', 'Queue d’aronde');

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
