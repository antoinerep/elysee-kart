/**
 * Tutoriel — libellés des commandes réellement attribuées (clavier réattribuable, manette, tactile) et textes
 * des étapes (consigne courte, voix de l'annonceur, félicitation, remarques de réessai). Pur : testable.
 */
import type { KeyBindings } from '../core/keyBindings';
import { GENERIC_PAD, type PadButtons } from '../core/padLabels';
import { t } from '../i18n';
import type { TutorialNote, TutorialStepId } from './steps';

export type ControlScheme = 'keyboard' | 'gamepad' | 'touch';

/** Fragments HTML (avec `<kbd>`) des commandes, selon le périphérique du joueur. */
export interface ControlLabels {
  scheme: ControlScheme;
  /** Le jeu accélère / drifte à la place du joueur : la consigne ne demande pas ce geste. */
  autoGas: boolean;
  autoDrift: boolean;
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
 * disposition AZERTY/QWERTY) ; `autoGas` : gaz automatique (« Commandes » ou tactile) ; `autoDrift` : drift automatique.
 */
export function controlLabels(scheme: ControlScheme, bindings: KeyBindings | null, label: (code: string) => string, autoGas = false, pad: PadButtons = GENERIC_PAD, autoDrift = false): ControlLabels {
  if (scheme === 'touch') {
    return {
      scheme,
      autoGas,
      autoDrift,
      accel: autoGas ? t('tuto.autoGas') : kbd(t('touch.gas')),
      steer: t('tuto.joystick'),
      drift: kbd(t('touch.drift')),
      item: kbd(t('touch.item')),
      signature: kbd(t('touch.signature')),
      reset: kbd(t('touch.reset')),
      skip: '',
    };
  }
  if (scheme === 'gamepad' || !bindings) {
    return {
      scheme: 'gamepad',
      autoGas,
      autoDrift,
      accel: kbd(pad.r2) + ' / ' + kbd(pad.bottom),
      steer: t('tuto.leftStick'),
      drift: kbd(pad.r1),
      item: kbd(pad.left),
      signature: kbd(pad.top),
      reset: kbd(pad.select),
      skip: kbd(pad.start),
    };
  }
  const first = (codes: readonly string[]): string => kbd(label(codes[0] ?? ''));
  return {
    scheme,
    autoGas,
    autoDrift,
    accel: autoGas ? t('tuto.autoGas') : first(bindings.up),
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
    title: t('tuto.drive.title'),
    text: (k) => (k.autoGas ? t('tuto.drive.textAuto', { steer: k.steer }) : t('tuto.drive.text', { accel: k.accel, steer: k.steer })),
    voice: t('tuto.drive.voice'),
    praise: t('tuto.drive.praise'),
    icon: '🏎️',
  },
  drift: {
    title: t('tuto.drift.title'),
    text: (k) => t(k.autoDrift ? 'tuto.drift.textAuto' : 'tuto.drift.text', { drift: k.drift }),
    voice: t('tuto.drift.voice'),
    praise: t('tuto.drift.praise'),
    icon: '💨',
  },
  charge: {
    title: t('tuto.charge.title'),
    text: (k) => t(k.autoDrift ? 'tuto.charge.textAuto' : 'tuto.charge.text', { drift: k.drift }),
    voice: t('tuto.charge.voice'),
    praise: t('tuto.charge.praise'),
    icon: '✨',
  },
  release: {
    title: t('tuto.release.title'),
    text: (k) => t(k.autoDrift ? 'tuto.release.textAuto' : 'tuto.release.text', { drift: k.drift }),
    voice: t('tuto.release.voice'),
    praise: t('tuto.release.praise'),
    icon: '🚀',
  },
  pad: {
    title: t('tuto.pad.title'),
    text: () => t('tuto.pad.text'),
    voice: t('tuto.pad.voice'),
    praise: t('tuto.pad.praise'),
    icon: '⏩',
  },
  trick: {
    title: t('tuto.trick.title'),
    text: (k) => t('tuto.trick.text', { drift: k.drift }),
    voice: t('tuto.trick.voice'),
    praise: t('tuto.trick.praise'),
    icon: '🤸',
  },
  landing: {
    title: t('tuto.landing.title'),
    text: () => t('tuto.landing.text'),
    voice: t('tuto.landing.voice'),
    praise: t('tuto.landing.praise'),
    icon: '🛬',
  },
  box: {
    title: t('tuto.box.title'),
    text: () => t('tuto.box.text'),
    voice: t('tuto.box.voice'),
    praise: t('tuto.box.praise'),
    icon: '❓',
  },
  item: {
    title: t('tuto.item.title'),
    text: (k) => t('tuto.item.text', { item: k.item }),
    voice: t('tuto.item.voice'),
    praise: t('tuto.item.praise'),
    icon: '🎁',
  },
  signature: {
    title: t('tuto.signature.title'),
    text: (k) => t('tuto.signature.text', { signature: k.signature }),
    voice: t('tuto.signature.voice'),
    praise: t('tuto.signature.praise'),
    icon: '⭐',
  },
  reset: {
    title: t('tuto.reset.title'),
    text: (k) => t('tuto.reset.text', { reset: k.reset }),
    voice: t('tuto.reset.voice'),
    praise: t('tuto.reset.praise'),
    icon: '🚁',
  },
  race: {
    title: t('tuto.race.title'),
    text: () => t('tuto.race.text'),
    voice: t('tuto.race.voice'),
    praise: t('tuto.race.praise'),
    icon: '🏁',
  },
};

export function stepTitle(id: TutorialStepId, k: ControlLabels): string {
  return id === 'drive' && k.autoGas ? t('tuto.drive.titleAuto') : STEP_TEXTS[id].title;
}

/** Phrase de l'annonceur à l'entrée de l'étape (`chained` : le violet vient d'être atteint). */
export function stepSpeech(id: TutorialStepId, k: ControlLabels, chained = false): TutorialSpeech {
  if (id === 'drive' && k.autoGas) return 'tuto.drive.voiceAuto';
  if (k.autoDrift && (id === 'drift' || id === 'charge' || id === 'release')) return `tuto.${id}.voiceAuto`;
  return chained && id === 'release' ? 'tuto.release.now' : `tuto.${id}.voice`;
}

/** Texte d'une remarque de réessai. */
export function noteText(n: TutorialNote, k: ControlLabels): string {
  switch (n) {
    case 'driftShort':
      return t('tuto.note.driftShort', { drift: k.drift });
    case 'chargeShort':
      return t(k.autoDrift ? 'tuto.note.chargeShortAuto' : 'tuto.note.chargeShort');
    case 'releaseLost':
      return t('tuto.note.releaseLost', { drift: k.drift });
    case 'trickMissing':
      return t('tuto.note.trickMissing', { drift: k.drift });
    case 'trickFail':
      return t('tuto.note.trickFail');
  }
}

/** Clés des phrases dites par l'annonceur. */
export type TutorialSpeech = `tuto.${TutorialStepId}.${'voice' | 'praise'}` | `tuto.praise.${'ultra' | 'super' | 'mini'}` | `tuto.${'drive' | 'drift' | 'charge' | 'release'}.voiceAuto` | 'tuto.release.now' | 'tuto.bravo' | 'tuto.bravoTry';

/** Félicitation du mini-turbo selon le niveau relâché. */
export function releasePraise(level: number): TutorialSpeech {
  return level >= 3 ? 'tuto.praise.ultra' : level === 2 ? 'tuto.praise.super' : 'tuto.praise.mini';
}
