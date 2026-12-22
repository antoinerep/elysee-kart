/**
 * Répliques vocales des 16 pilotes + annonceur (lues par src/audio/Voice.ts).
 *
 * FORMAT (simple, à fusionner avec docs/voice-lines.md) :
 *   - une entrée par id de pilote (= CharacterDef.id) ; 4 moments, chacun un tableau de phrases courtes (≤ 90 car.) :
 *       signature : RÉPLIQUE DE POUVOIR — quand le pilote déclenche son pouvoir → NOM DU POUVOIR + CE QU'IL FAIT
 *                   (lisibilité, demande du PO) ;
 *       overtake  : petite phrase — il double / gagne une place ;
 *       hit       : petite phrase — il touche un rival avec un objet ou son pouvoir ;
 *       win       : petite phrase — il gagne la course ;
 *       hurt      : (optionnel) petite phrase — il SE FAIT toucher par un objet ou un pouvoir.
 *   - `lang` (optionnel) : langue d'une phrase précise (clé = texte exact). Défaut = VOICE_PROFILES[id].lang.
 * Une phrase est tirée au hasard dans le tableau (jamais deux fois de suite la même).
 *
 * Règles : satire bon enfant, jamais haineux ; citations réelles uniquement si vérifiées (statut V de
 * docs/voice-lines.md) ; le reste = petites phrases de jeu inventées, jamais présentées comme des citations.
 * Les voix sont des synthèses parodiques (Web Speech / babillage), pas de vraies voix.
 */

export type VoiceLang = 'fr-FR' | 'de-DE' | 'en-US';
export type VoiceKind = 'signature' | 'overtake' | 'hit' | 'win' | 'hurt';

export interface CharacterVoiceLines {
  signature: string[];
  overtake: string[];
  hit: string[];
  win: string[];
  /** Optionnel : il se fait toucher (seuls quelques pilotes en ont). */
  hurt?: string[];
  lang?: Record<string, VoiceLang>;
}

/**
 * Citations réelles VÉRIFIÉES reprises mot pour mot dans les répliques (source unique :
 * docs/research-attal-riner.md). `quote` = texte exact du document (casse et apostrophes du doc) ; la réplique
 * peut seulement capitaliser la 1re lettre, utiliser l'apostrophe typographique et ajouter une ponctuation finale.
 * Tout le reste des répliques est inventé (blagues de jeu), jamais présenté comme citation.
 */
export interface VerifiedQuote {
  speaker: string;
  quote: string;
  date: string;
  source: string;
}

export const VERIFIED_QUOTES: readonly VerifiedQuote[] = [
  {
    speaker: 'attal',
    quote: "c'est d'aller partout où sont les Français pour échanger avec eux très directement.",
    date: '2026-09-23',
    source: 'L’Essentiel, 23/09/2026 (opération « 1 000 bistrots »)',
  },
  {
    speaker: 'riner',
    quote: 'le monde, il est méchant, le monde, il est dangereux',
    date: '2026-11-29',
    source: '20 Heures de France 2, 29/11/2026 (L’Essentiel 30/11/2026, HuffPost/Yahoo)',
  },
  {
    speaker: 'riner',
    quote: "ma première des guerres, ça sera de m'occuper des Français",
    date: '2026-11-29',
    source: '20 Heures de France 2, 29/11/2026 (L’Essentiel 30/11/2026)',
  },
  {
    speaker: 'riner',
    quote: 'Moi je vais rester avec un langage clair, simple',
    date: '2026-11-29',
    source: '20 Heures de France 2, 29/11/2026 (HuffPost/Yahoo)',
  },
];

export const VOICE_LINES: Record<string, CharacterVoiceLines> = {
  lepen: {
    signature: [
      'Douane ! Contrôle aux frontières : une barrière tombe derrière moi, ça ralentit !',
      'Contrôle ! Poste-frontière derrière moi : on ne passe pas sans ralentir !',
    ],
    overtake: ['Contrôle !', 'Je reprends le contrôle !'],
    hit: ['Contrôle !', 'Papiers, s’il vous plaît !'],
    win: ['Contrôle total !', 'Et pas une seule éolienne sur le podium !', 'Au nom du peuple !'],
  },
  bardella: {
    signature: [
      'Selfie-flash ! Un flash devant moi : les rivaux sont éblouis !',
      'Petit selfie ? Flash ! Ceux devant ne voient plus rien !',
    ],
    overtake: ['Abonnez-vous !', 'Ça, c’est du contenu !'],
    hit: ['Like et partage !', 'En story !'],
    win: ['Record de vues !', 'Merci la communauté !', 'La France revient !'],
  },
  philippe: {
    signature: [
      '49.3 Turbo ! Adopté sans vote : un boost qui ignore le hors-piste !',
      'Je dégaine le 49.3 : turbo, et l’herbe ne me ralentit plus !',
    ],
    overtake: ['Pas de débat.', 'Adopté.', 'Et à 80 kilomètres-heure, s’il vous plaît !'],
    hit: ['Article 49, alinéa 3.', 'Sans vote !'],
    win: ['Le texte est adopté.', 'Cap sur l’horizon !'],
  },
  attal: {
    signature: [
      'Turbo Jeunesse ! Un boost éclair, et ça recharge vite !',
      'Plus jeune, plus vite : Turbo Jeunesse !',
      // Blague de jeu (pas une citation), clin d'œil à l'opération « 1 000 bistrots » (sept. 2026).
      'Turbo Jeunesse ! Tournée générale… il y a quelqu’un ? Bon, boost éclair !',
    ],
    overtake: [
      'Trop rapide !',
      'Place aux jeunes !',
      // CITATION VÉRIFIÉE — L’Essentiel, 23/09/2026 (cf. VERIFIED_QUOTES, docs/research-attal-riner.md).
      'C’est d’aller partout où sont les Français pour échanger avec eux très directement.',
    ],
    hit: ['Réforme express !', 'Dossier réglé !', 'Désmicardisé !'],
    win: [
      'Plus jeune vainqueur de l’histoire !',
      'Premier, encore !',
      // Blague de jeu (pas une citation).
      'Un café pour moi… et pour personne d’autre ?',
    ],
  },
  retailleau: {
    signature: [
      'Sifflet de l’Ordre ! Feu rouge : les karts juste devant moi ralentissent !',
      'Coup de sifflet ! Ceux devant, on lève le pied !',
    ],
    overtake: ['L’ordre, d’abord !', 'Circulez !'],
    hit: ['Verbalisé !', 'Force reste à la loi !'],
    win: ['L’ordre règne sur le podium.', 'Ordre et victoire !', 'Rétablir l’ordre, rétablir l’ordre, rétablir l’ordre !'],
  },
  lisnard: {
    signature: [
      'Tapis Rouge ! Un tapis devant moi : turbo pour tous ceux qui passent dessus !',
      'Déroulez le tapis rouge : boost pour tout le monde, comme à Cannes !',
    ],
    overtake: ['Plus vite que la Croisette !', 'Montée des marches !'],
    hit: ['Coupez !', 'Clap de fin !'],
    win: ['Palme d’or !', 'Merci au jury !'],
  },
  melenchon: {
    signature: [
      'La République, c’est moi ! Hologramme : mon double encaisse un coup à ma place !',
      'Hologramme ! Je suis ici, et là-bas aussi ! Mon clone prend le prochain coup !',
    ],
    overtake: ['La République, c’est moi !', 'Ma personne est sacrée !'],
    hit: ['Résistance !', 'Insoumis, et devant !'],
    win: ['La République, c’est moi ! Et le podium aussi !', 'Je ne regrette rien !'],
  },
  glucksmann: {
    signature: [
      'Étoiles d’Europe ! Douze étoiles tournent autour de moi et bloquent trois tirs !',
      'Bouclier étoilé ! Trois tirs arrêtés, signé Bruxelles !',
    ],
    overtake: ['Pour l’Europe !', 'Bonne route, chers collègues !'],
    hit: ['Ça, c’est européen !', 'Directive appliquée !'],
    win: ['Victoire européenne !', 'Vingt-sept pays applaudissent !', 'Réveiller l’Europe !'],
  },
  roussel: {
    signature: [
      'Plateau de Fromages ! Trois flaques de fondue derrière moi, ça colle !',
      'Fondue pour tout le monde ! Trois flaques derrière, attention ça colle !',
    ],
    overtake: ['Un bon fromage, et on double !', 'À la vôtre !', 'Un bon vin, une bonne viande, un bon fromage !'],
    hit: ['Ça, c’est du terroir !', 'Coulant !'],
    win: ['Le défi des jours heureux !', 'Tournée générale !'],
  },
  zemmour: {
    signature: [
      'Hein ? Pavé ! Un livre géant en cloche : celui qui le prend fait la culbute !',
      'Tiens, mon Pavé ! Mille pages sur la tête, culbute garantie !',
    ],
    overtake: ['Hein ?', 'Ben voyons !'],
    hit: ['Hein ?', 'Lisez donc le chapitre douze !'],
    win: ['Hein ? Premier ?', 'Ben voyons !'],
  },
  villepin: {
    signature: [
      'Tirade ! Une onde de choc oratoire devant moi repousse les karts !',
      'Écoutez-moi ! Ma Tirade balaie tout ce qui est devant moi !',
    ],
    overtake: ['Avec panache !', 'Place à l’éloquence !'],
    hit: ['Quelle envolée !', 'Rideau !'],
    win: ['C’est un vieux pays, la France !', 'Un discours pour l’Histoire !'],
  },
  arthaud: {
    signature: [
      'Grève ! Un piquet derrière moi : on ne passe pas, c’est un mur !',
      'Travailleuses, travailleurs ! Grève : barrière de piquets derrière moi !',
    ],
    overtake: ['Travailleuses, travailleurs !', 'En lutte !'],
    hit: ['Bloqué par la base !', 'Solidarité !'],
    win: ['Victoire de la classe ouvrière !', 'Travailleuses, travailleurs : on a gagné !'],
  },
  riner: {
    signature: [
      'Ippon ! Je projette le kart collé à moi ; sinon, petit boost !',
      'Hajime ! Trop près de moi ? Ippon !',
      // Blague de jeu (pas une citation), sur « langage clair, simple ».
      'Langage clair, simple : Ippon. Le kart collé à moi vole, sinon je file !',
    ],
    overtake: [
      'Ippon !',
      'Tranquille.',
      // CITATION VÉRIFIÉE — 20 Heures de France 2, 29/11/2026 (cf. VERIFIED_QUOTES).
      'Moi je vais rester avec un langage clair, simple.',
    ],
    hit: ['Ippon !', 'Waza-ari !', 'Clair. Simple. Ippon.'],
    win: [
      'Ippon ! Médaille d’or !',
      'Encore une médaille !',
      // CITATION VÉRIFIÉE — 20 Heures de France 2, 29/11/2026 (cf. VERIFIED_QUOTES).
      'Ma première des guerres, ça sera de m’occuper des Français.',
    ],
    hurt: [
      // CITATION VÉRIFIÉE — 20 Heures de France 2, 29/11/2026 (cf. VERIFIED_QUOTES), placée quand il se fait toucher.
      'Le monde, il est méchant, le monde, il est dangereux !',
      // Blague de jeu (pas une citation).
      'Aïe. Ça, c’est pas un langage clair, simple.',
    ],
  },
  macron: {
    signature: [
      'En même temps ! Boost et bouclier à la fois : For Sure !',
      'For Sure ! En même temps : je fonce, et je suis protégé !',
    ],
    overtake: ['For Sure !', 'Je traverse la rue, je vous en trouve !'],
    hit: ['For Sure !', 'Et en même temps, désolé !'],
    win: ['For Sure !', 'Make our planet great again !'],
    lang: { 'Make our planet great again !': 'en-US' },
  },
  merkel: {
    signature: [
      'Raute ! Bouclier en losange : le premier tir repart à l’envoyeur !',
      'Raute ! Le premier tir retourne à son expéditeur !',
    ],
    overtake: ['Wir schaffen das !', 'Gute Fahrt !', 'Das Internet ist für uns alle Neuland !'],
    hit: ['Zurück zum Absender !', 'Ordnung !', 'Alternativlos !'],
    win: ['Wir schaffen das !', 'Sie kennen mich !'],
    lang: {
      'Raute ! Bouclier en losange : le premier tir repart à l’envoyeur !': 'fr-FR',
      'Raute ! Le premier tir retourne à son expéditeur !': 'fr-FR',
    },
  },
  merz: {
    signature: [
      'Coucou du Sauerland ! Mon avion largue une caisse sur la piste devant moi !',
      'Achtung, Coucou ! Un colis tombe sur la piste, juste devant !',
    ],
    overtake: ['Überholt !', 'Vollgas !'],
    hit: ['Paket zugestellt !', 'Achtung !'],
    win: ['Germany is back !', 'Ausgezeichnet !'],
    lang: {
      'Coucou du Sauerland ! Mon avion largue une caisse sur la piste devant moi !': 'fr-FR',
      'Achtung, Coucou ! Un colis tombe sur la piste, juste devant !': 'fr-FR',
      'Germany is back !': 'en-US',
    },
  },
};

/** Timbre de repli « babillage » (Web Audio). */
export interface BabbleProfile {
  /** Fréquence fondamentale de base (Hz). */
  base: number;
  wave: OscillatorType;
  /** Syllabes par seconde. */
  sylRate: number;
  /** Amplitude des variations de hauteur 0..1. */
  wobble: number;
}

/** Profil vocal caricatural d'un locuteur. */
export interface VoiceProfile {
  lang: VoiceLang;
  gender: 'f' | 'm';
  /** Web Speech : 0..2 (1 = normal). */
  pitch: number;
  /** Web Speech : 0.1..10 (1 = normal). */
  rate: number;
  /** Variation aléatoire du débit par segment de phrase (0 = constant), ex. Mélenchon emphatique. */
  rateJitter?: number;
  /** Noms de voix système préférés, par ordre (préfixe, insensible à la casse), ex. voix macOS « Rocko », « Grandpa ». */
  voiceHints?: string[];
  babble: BabbleProfile;
}

export const ANNOUNCER_ID = 'announcer';

export const VOICE_PROFILES: Record<string, VoiceProfile> = {
  lepen: { lang: 'fr-FR', gender: 'f', pitch: 0.75, rate: 0.95, voiceHints: ['Audrey', 'Shelley', 'Amélie'], babble: { base: 190, wave: 'square', sylRate: 7, wobble: 0.3 } },
  bardella: { lang: 'fr-FR', gender: 'm', pitch: 1.25, rate: 1.15, voiceHints: ['Reed', 'Thomas'], babble: { base: 150, wave: 'square', sylRate: 9, wobble: 0.2 } },
  philippe: { lang: 'fr-FR', gender: 'm', pitch: 0.7, rate: 0.88, voiceHints: ['Thomas', 'Jacques'], babble: { base: 105, wave: 'triangle', sylRate: 6, wobble: 0.15 } },
  attal: { lang: 'fr-FR', gender: 'm', pitch: 1.6, rate: 1.45, voiceHints: ['Eddy', 'Reed', 'Thomas'], babble: { base: 185, wave: 'square', sylRate: 12, wobble: 0.35 } },
  retailleau: { lang: 'fr-FR', gender: 'm', pitch: 0.7, rate: 0.95, voiceHints: ['Jacques', 'Thomas'], babble: { base: 100, wave: 'sawtooth', sylRate: 7, wobble: 0.1 } },
  lisnard: { lang: 'fr-FR', gender: 'm', pitch: 1.15, rate: 1.05, voiceHints: ['Thomas', 'Eddy'], babble: { base: 140, wave: 'triangle', sylRate: 8, wobble: 0.3 } },
  melenchon: { lang: 'fr-FR', gender: 'm', pitch: 0.9, rate: 1.0, rateJitter: 0.45, voiceHints: ['Grandpa', 'Jacques', 'Thomas'], babble: { base: 120, wave: 'sawtooth', sylRate: 8, wobble: 0.6 } },
  glucksmann: { lang: 'fr-FR', gender: 'm', pitch: 1.05, rate: 0.95, voiceHints: ['Thomas', 'Reed'], babble: { base: 130, wave: 'triangle', sylRate: 7, wobble: 0.2 } },
  roussel: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 1.1, voiceHints: ['Rocko', 'Thomas'], babble: { base: 125, wave: 'square', sylRate: 8, wobble: 0.4 } },
  zemmour: { lang: 'fr-FR', gender: 'm', pitch: 1.3, rate: 1.35, voiceHints: ['Eddy', 'Thomas'], babble: { base: 160, wave: 'square', sylRate: 11, wobble: 0.3 } },
  villepin: { lang: 'fr-FR', gender: 'm', pitch: 0.8, rate: 0.78, voiceHints: ['Grandpa', 'Jacques', 'Thomas'], babble: { base: 110, wave: 'sawtooth', sylRate: 5.5, wobble: 0.5 } },
  arthaud: { lang: 'fr-FR', gender: 'f', pitch: 1.25, rate: 1.3, voiceHints: ['Flo', 'Sandy', 'Audrey', 'Amélie'], babble: { base: 240, wave: 'square', sylRate: 10, wobble: 0.3 } },
  riner: { lang: 'fr-FR', gender: 'm', pitch: 0.25, rate: 0.7, voiceHints: ['Rocko', 'Jacques', 'Thomas'], babble: { base: 70, wave: 'sawtooth', sylRate: 4.5, wobble: 0.1 } },
  macron: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 0.9, voiceHints: ['Thomas', 'Jacques'], babble: { base: 135, wave: 'triangle', sylRate: 6.5, wobble: 0.2 } },
  merkel: { lang: 'de-DE', gender: 'f', pitch: 0.85, rate: 0.9, voiceHints: ['Anna', 'Helena', 'Petra', 'Sandy'], babble: { base: 200, wave: 'triangle', sylRate: 6.5, wobble: 0.15 } },
  merz: { lang: 'de-DE', gender: 'm', pitch: 0.75, rate: 0.95, voiceHints: ['Markus', 'Yannick', 'Reed'], babble: { base: 105, wave: 'sawtooth', sylRate: 7, wobble: 0.15 } },
  [ANNOUNCER_ID]: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 1.12, voiceHints: ['Thomas', 'Jacques'], babble: { base: 150, wave: 'triangle', sylRate: 9, wobble: 0.25 } },
};

/** Profil par défaut (id inconnu). */
export const DEFAULT_VOICE_PROFILE: VoiceProfile = VOICE_PROFILES[ANNOUNCER_ID];

/**
 * Annonceur : ce qui arrive AU JOUEUR (lisibilité). `{who}` = nom du pilote source, `{what}` = objet/pouvoir.
 */
export const ANNOUNCER_LINES = {
  hitBy: ['Touché par {what} de {who} !', 'Aïe ! {what}, signé {who} !'],
  hitByNoSource: ['Touché par {what} !'],
  blocked: ['{what} Attaque parée !', 'Paré ! {what}'],
  missed: ['Raté ! {who} était protégé.', 'Bloqué par {who} !'],
  shieldOn: ['Bouclier européen activé !'],
  coalition: ['Coalition Boost ! Tout le monde pousse !'],
  censureLaunched: ['Motion de Censure envoyée sur le leader !'],
  censureIncoming: ['Attention, Motion de Censure en approche !'],
  langueDeBois: ['Langue de bois ! Le prochain tir repartira à l’envoyeur.'],
  promesse: ['Promesse de campagne posée ! Une fausse boîte derrière toi.'],
  tripleSondage: ['Triple sondage en orbite ! Appuie pour tirer.'],
  referendum: ['Référendum ! Le premier et le deuxième ralentissent.'],
  greve: ['Grève générale ! Tout le monde devant s’arrête !'],
  remaniement: ['Remaniement ! Méga-boost, tu es intouchable !'],
  fusee: ['Remontada ! La fusée pilote, accroche-toi !'],
  etoile: ['Immunité étoilée ! Plus rien ne peut t’atteindre !'],
  startBoost: ['Départ turbo !', 'Quel départ !'],
  lap: ['Tour {n} !'],
  finalLap: ['Dernier tour !', 'Dernier tour, on s’accroche !'],
  miniTurbo: ['Mini-turbo violet !', 'Violet ! Superbe dérapage !'],
  win: ['Victoire ! Élu au premier tour !', 'Victoire ! C’est un plébiscite !'],
  podium: ['{n}e place, sur le podium !'],
  finish: ['Arrivée ! {n}e place.', '{n}e place. Il y aura un second tour !'],
} as const;

export type AnnouncerKey = keyof typeof ANNOUNCER_LINES;

/**
 * Comment l'annonceur nomme ce qui a touché le joueur (clé = libellé du GameEvent `hit`, cf. src/items).
 * Absent → libellé sans « ! ».
 */
export const HIT_LABEL_NAMES: Record<string, string> = {
  'Contrôle !': 'la Douane',
  'Ippon !': 'l’Ippon',
  'Tract Glissant !': 'un Tract Glissant',
  'Sondage Express !': 'un Sondage Express',
  'Sondage-Téléguidé !': 'un Sondage Téléguidé',
  'Motion de Censure !': 'la Motion de Censure',
  'Coup de sifflet !': 'le Sifflet de l’Ordre',
  'Bousculade étoilée !': 'les Étoiles d’Europe',
  'Promesse non tenue !': 'une Promesse de Campagne',
  'Triple Sondage !': 'un Triple Sondage',
  'Référendum !': 'le Référendum',
  'Grève Générale !': 'la Grève Générale',
  'Remaniement !': 'le Remaniement',
  'Fusée Remontada !': 'la Fusée Remontada',
  'Immunité étoilée !': 'l’Immunité étoilée',
};
