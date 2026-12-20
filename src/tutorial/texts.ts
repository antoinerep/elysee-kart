/**
 * Tutoriel — libellés des commandes réellement attribuées (clavier réattribuable, manette, tactile) et textes
 * des étapes (consigne courte, voix de l'annonceur, félicitation, remarques de réessai). Pur : testable.
 */
import type { KeyBindings } from '../core/keyBindings';
import type { TutorialNote, TutorialStepId } from './steps';

export type ControlScheme = 'keyboard' | 'gamepad' | 'touch';

/** Fragments HTML (avec `<kbd>`) des commandes, selon le périphérique du joueur. */
export interface ControlLabels {
  scheme: ControlScheme;
  accel: string;
  steer: string;
  drift: string;
  item: string;
  signature: string;
  reset: string;
  /** Raccourci de « Passer » ('' = bouton seulement ; manette : Start → option de la pause). */
  skip: string;
}

const kbd = (s: string): string => `<kbd>${s}</kbd>`;

/**
 * Commandes affichées. Clavier : premières touches des actions (`bindings`, libellés `label` selon la
 * disposition AZERTY/QWERTY) ; `autoGas` : gaz automatique activé dans « Commandes ».
 */
export function controlLabels(scheme: ControlScheme, bindings: KeyBindings | null, label: (code: string) => string, autoGas = false): ControlLabels {
  if (scheme === 'touch') {
    return {
      scheme,
      accel: autoGas ? 'le gaz automatique' : kbd('GAZ'),
      steer: 'le joystick',
      drift: kbd('DRIFT'),
      item: kbd('OBJET'),
      signature: kbd('SIGNATURE'),
      reset: kbd('↺ Replacer'),
      skip: '',
    };
  }
  if (scheme === 'gamepad' || !bindings) {
    return {
      scheme: 'gamepad',
      accel: kbd('RT') + ' / ' + kbd('A'),
      steer: 'le stick gauche',
      drift: kbd('RB'),
      item: kbd('X'),
      signature: kbd('Y'),
      reset: kbd('Back'),
      skip: kbd('Start'),
    };
  }
  const first = (codes: readonly string[]): string => kbd(label(codes[0] ?? ''));
  return {
    scheme,
    accel: autoGas ? 'le gaz automatique' : first(bindings.up),
    steer: first(bindings.left) + ' ' + first(bindings.right),
    drift: first(bindings.drift),
    item: first(bindings.item),
    signature: first(bindings.signature),
    reset: first(bindings.reset),
    skip: kbd('Tab'),
  };
}

export interface StepText {
  title: string;
  /** Consigne courte (HTML, touches du joueur). */
  text: (k: ControlLabels) => string;
  /** Phrase de l'annonceur à l'entrée de l'étape. */
  voice: string;
  /** Félicitation brève (texte simple). */
  praise: string;
  /** Pictogramme (emoji), animé en CSS selon l'étape. */
  icon: string;
}

export const STEP_TEXTS: Record<TutorialStepId, StepText> = {
  drive: {
    title: 'Accélérer et tourner',
    text: (k) => `Accélère avec ${k.accel} et tourne avec ${k.steer}.`,
    voice: 'Bienvenue à l’Élysée ! Accélère et prends le volant.',
    praise: 'Belle conduite !',
    icon: '🏎️',
  },
  drift: {
    title: 'Drift',
    text: (k) => `En virage, <b>maintiens</b> ${k.drift} en tournant pour glisser.`,
    voice: 'Maintenant, le drift : maintiens le bouton en tournant.',
    praise: 'Ça glisse !',
    icon: '💨',
  },
  charge: {
    title: 'Charger le mini-turbo',
    text: (k) => `Garde ${k.drift} : étincelles <b class="tuto-blue">bleues</b> → <b class="tuto-orange">orange</b> → <b class="tuto-violet">violettes</b>.`,
    voice: 'Tiens le drift : bleu, orange, puis violet !',
    praise: 'Violet !',
    icon: '✨',
  },
  release: {
    title: 'Relâcher !',
    text: (k) => `Relâche ${k.drift} pour déclencher le mini-turbo.`,
    voice: 'Relâche !',
    praise: 'Mini-turbo !',
    icon: '🚀',
  },
  pad: {
    title: 'Pad de boost',
    text: () => 'Roule sur un <b>pad turquoise</b> (flèches au sol) pour un coup de boost.',
    voice: 'Vise les flèches turquoise au sol.',
    praise: 'Boost !',
    icon: '⏩',
  },
  trick: {
    title: 'Tremplin et figure',
    text: (k) => `Saute d’un <b>tremplin</b> et appuie sur ${k.drift} en l’air pour une figure.`,
    voice: 'Tremplin en vue : une figure en l’air !',
    praise: 'Quelle figure !',
    icon: '🤸',
  },
  landing: {
    title: 'Atterrissage',
    text: () => 'Termine la figure <b>avant</b> de toucher le sol : boost à l’atterrissage.',
    voice: 'Et on atterrit proprement !',
    praise: 'Atterrissage parfait !',
    icon: '🛬',
  },
  box: {
    title: 'Boîte à objets',
    text: () => 'Traverse une <b>boîte « ? »</b> pour tirer un objet.',
    voice: 'Ramasse une boîte surprise.',
    praise: 'Objet en poche !',
    icon: '❓',
  },
  item: {
    title: 'Utiliser l’objet',
    text: (k) => `Utilise ton objet avec ${k.item}.`,
    voice: 'Utilise ton objet !',
    praise: 'Bien joué !',
    icon: '🎁',
  },
  signature: {
    title: 'Signature',
    text: (k) => `Ta jauge de signature est <b>pleine</b> : déclenche ton coup spécial avec ${k.signature}.`,
    voice: 'Jauge pleine ! Lance ta signature.',
    praise: 'Coup de maître !',
    icon: '⭐',
  },
  reset: {
    title: 'Se replacer',
    text: (k) => `Perdu ou coincé ? ${k.reset} te replace sur la piste. Essaie !`,
    voice: 'Coincé ? Replace-toi sur la piste.',
    praise: 'Te revoilà !',
    icon: '🚁',
  },
  race: {
    title: 'Mini-course',
    text: () => 'Un tour contre 3 rivaux tranquilles. Utilise tout ce que tu as appris !',
    voice: 'Dernière épreuve : un tour contre trois rivaux. Bonne chance !',
    praise: 'Arrivée !',
    icon: '🏁',
  },
};

/** Texte d'une remarque de réessai. */
export function noteText(n: TutorialNote, k: ControlLabels): string {
  switch (n) {
    case 'driftShort':
      return `Presque ! Garde ${k.drift} enfoncé plus longtemps.`;
    case 'chargeShort':
      return 'Pas encore violet : tiens le drift plus longtemps, ça repart.';
    case 'releaseLost':
      return `Le drift s’est arrêté : recommence et relâche ${k.drift} au violet.`;
    case 'trickMissing':
      return `Pendant le saut, appuie sur ${k.drift} ! Prochain tremplin…`;
    case 'trickFail':
      return 'Figure pas finie à l’atterrissage : retente au prochain tremplin.';
  }
}

/** Félicitation du mini-turbo selon le niveau relâché. */
export function releasePraise(level: number): string {
  return level >= 3 ? 'Ultra mini-turbo !' : level === 2 ? 'Super mini-turbo !' : 'Mini-turbo ! (le violet dure plus longtemps)';
}
