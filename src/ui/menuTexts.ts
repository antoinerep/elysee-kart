/** Textes de l'écran titre et de ses sous-menus, regroupés pour la traduction. */
import { keyLabel } from '../core/keyBindings';
import { RELAIS_TEXTS } from './relaisTexts';

export const GAME_TITLE = 'Élysée Kart';
export const GAME_VERSION_LABEL = 'v0.8';
export const GAME_SUBTITLE = 'La course à l’Élysée';
export const BACK_LABEL = '← Retour';

export interface EntryText {
  label: string;
  /** Ligne d'explication (cartes) ou info-bulle (titre). */
  hint?: string;
  icon?: string;
}

/** Les quatre entrées du titre. */
export const TITLE_ENTRIES = {
  play: { label: 'Jouer', hint: 'Course, Grand Prix, défis' },
  party: { label: 'À plusieurs', hint: 'Sur cet écran ou en ligne' },
  workshop: { label: 'Atelier', hint: 'Crée ton pilote et ton kart' },
  options: { label: 'Options', hint: 'Commandes, son, graphismes, records…' },
} satisfies Record<string, EntryText>;

export const TITLE_FOOTER = {
  satire: 'Œuvre satirique — personnages caricaturés, rien de sérieux.',
  about: { label: 'À propos', hint: 'Crédits, contact, licences' },
  feedback: { label: 'Donner son avis', hint: 'Signaler un bug, proposer une idée (publié publiquement, signé par ton pseudo)' },
};

export const TUTORIAL_PROMPT = {
  text: 'Première fois ? Apprends en 2 minutes.',
  yes: 'Faire le tutoriel',
  later: 'Plus tard',
};

export const REPLAY_LABEL = 'Rejouer';
export const REPLAY_TEXTS = { duo: '2 joueurs', timeTrial: 'Contre-la-montre', battle: 'Bataille', teams: 'Coalitions' };

export const PLAY_TITLE = 'Choisis ton mode';
export const PLAY_ENTRIES = {
  race: { label: 'Course', hint: 'Un circuit, 8 pilotes, tous les coups permis', icon: '🏁' },
  gp: { label: 'Grand Prix', hint: 'Une coupe en plusieurs courses, un podium', icon: '🏆' },
  timeTrial: { label: 'Contre-la-montre', hint: 'Seul en piste contre ton fantôme', icon: '⏱️' },
  battle: { label: 'Bataille', hint: 'Plateau télé : crève les ballons des autres', icon: '🎈' },
  teams: { label: 'Coalitions', hint: '4 contre 4 : chaque place compte.', icon: '🗳️' },
  relais: RELAIS_TEXTS.card,
  tutorial: { label: 'Tutoriel', hint: 'Apprends à piloter en 2 minutes', icon: '🎓' },
} satisfies Record<string, EntryText>;

export const PARTY_TITLE = 'À plusieurs';
export const PARTY_ENTRIES = {
  duo: { label: '2 joueurs sur cet écran', hint: 'Écran partagé, clavier ou manettes', icon: '👥' },
  teams: { label: 'Coalitions à deux', hint: 'Alliés ou adversaires, sur cet écran', icon: '🗳️' },
  relais: RELAIS_TEXTS.cardDuo,
  online: { label: 'En ligne', hint: 'Avec un code entre amis, ou dans un salon public', icon: '🌍' },
} satisfies Record<string, EntryText>;

export const OPTIONS_TITLE = 'Options';
export const OPTIONS_ENTRIES = {
  keys: { label: 'Commandes', hint: 'Touches et manette', icon: '🎮' },
  audio: { label: 'Son', hint: 'Musique, effets, voix', icon: '🔊' },
  graphics: { label: 'Graphismes et batterie', hint: 'Qualité, images par seconde', icon: '🖥️' },
  touch: { label: 'Commandes tactiles', hint: 'Boutons, joystick, gyroscope', icon: '👆' },
  a11y: { label: 'Accessibilité', hint: 'Aides, couleurs, contraste', icon: '♿' },
  powers: { label: 'Pouvoirs', hint: 'Objets et coups spéciaux', icon: '⚡' },
  records: { label: 'Records', hint: 'Tes meilleurs temps', icon: '🥇' },
  cookies: { label: 'Cookies', hint: 'Mesure d’audience', icon: '🍪' },
} satisfies Record<string, EntryText>;

/** Réglages ouverts depuis la pause : les mêmes panneaux que dans « Options », plus le partage de l'écran à deux. */
export const SETTINGS_TITLE = 'Réglages';
export const SPLIT_ENTRY: EntryText = { label: 'Partage de l’écran', icon: '🔲' };

/** Menu de pause. */
export const PAUSE_ENTRIES = {
  resume: 'Reprendre',
  restart: 'Recommencer',
  settings: SETTINGS_TITLE,
  menu: 'Quitter la course',
  review: 'Revoir',
  photo: 'Mode photo',
  feedback: TITLE_FOOTER.feedback.label,
} as const;

export const HUB_KEYS_HINT = '<kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> choisir · <kbd>Entrée</kbd> valider · <kbd>Échap</kbd> retour';

/** Bouton 🔊/🔇. */
export const MUTE_TEXTS = { hint: 'Couper / rétablir le son', on: 'Couper le son', off: 'Son coupé — rétablir le son' };

/** Astuces (choix du mode), une ligne, tournante. Touches affichées selon la disposition réelle (« , » pour le son en AZERTY). */
export function keyboardTips(): string[] {
  return [
    'Drift : braque vers l’intérieur → étincelles bleues, orange puis violettes. Relâche pour le mini-turbo !',
    'Départ turbo : accélère juste avant le feu vert… mais pas trop tôt.',
    `<kbd>${keyLabel('KeyM')}</kbd> son · <kbd>${keyLabel('KeyG')}</kbd> graphismes · <kbd>${keyLabel('KeyH')}</kbd> aide des touches en course`,
    'Touches (et 2 joueurs sur un clavier) : Options → « Commandes », avec un testeur de touches.',
    'Jauge de signature pleine : chaque pilote a son coup spécial, voir Options → « Pouvoirs ».',
  ];
}
export const TOUCH_TIPS: readonly string[] = [
  'Drift : maintiens « Drift » en braquant → étincelles bleues, orange puis violettes. Relâche pour le mini-turbo !',
  'Départ turbo : accélère juste avant le feu vert… mais pas trop tôt.',
  'Jauge de signature pleine : chaque pilote a son coup spécial, voir Options → « Pouvoirs ».',
];
