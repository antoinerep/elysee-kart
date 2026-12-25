/** Textes de l'écran titre et de ses sous-menus, regroupés pour la traduction. */
import { version } from '../../package.json';
import { keyLabel } from '../core/keyBindings';
import { LANG_NAMES, getLang, t } from '../i18n';
import { RELAIS_TEXTS } from './relaisTexts';
import { CONJ_TEXTS } from '../conjugaison/texts';

export const GAME_TITLE = 'Élysée Kart';
/** « v0.11 » : lu dans `package.json`, pour ne jamais oublier l'écran titre à une nouvelle version. */
export const GAME_VERSION_LABEL = `v${version.split('.').slice(0, 2).join('.')}`;
export const GAME_SUBTITLE = t('title.subtitle');
export const BACK_LABEL = t('ui.backArrow');

export interface EntryText {
  label: string;
  /** Ligne d'explication (cartes) ou info-bulle (titre). */
  hint?: string;
  icon?: string;
}

/** Les quatre entrées du titre. */
export const TITLE_ENTRIES = {
  play: { label: t('title.play'), hint: t('title.playHint') },
  party: { label: t('title.party'), hint: t('title.partyHint') },
  workshop: { label: t('title.workshop'), hint: t('title.workshopHint') },
  options: { label: t('title.options'), hint: t('title.optionsHint') },
} satisfies Record<string, EntryText>;

export const TITLE_FOOTER = {
  satire: t('title.satire'),
  about: { label: t('title.about'), hint: t('title.aboutHint') },
  feedback: { label: t('title.feedback'), hint: t('title.feedbackHint') },
  lang: { label: LANG_NAMES[getLang()], hint: t('lang.any') },
};

export const TUTORIAL_PROMPT = {
  text: t('title.firstTime'),
  yes: t('title.tutoYes'),
  later: t('ui.later'),
};

export const REPLAY_LABEL = t('title.replay');
export const REPLAY_TEXTS = { duo: t('ui.twoPlayers'), timeTrial: t('title.tt'), battle: t('title.battle'), teams: t('teams.name') };

export const PLAY_TITLE = t('play.title');
export const PLAY_ENTRIES = {
  race: { label: t('play.race'), hint: t('play.raceHint'), icon: '🏁' },
  gp: { label: t('title.gp'), hint: t('play.gpHint'), icon: '🏆' },
  timeTrial: { label: t('title.tt'), hint: t('play.ttHint'), icon: '⏱️' },
  battle: { label: t('title.battle'), hint: t('play.battleHint'), icon: '🎈' },
  teams: { label: t('teams.name'), hint: t('play.teamsHint'), icon: '🗳️' },
  relais: RELAIS_TEXTS.card,
  conjugaison: CONJ_TEXTS.card,
  tutorial: { label: t('title.tutorial'), hint: t('title.tutorialHint'), icon: '🎓' },
} satisfies Record<string, EntryText>;

export const PARTY_TITLE = t('title.party');
export const PARTY_ENTRIES = {
  duo: { label: t('party.duo'), hint: t('party.duoHint'), icon: '👥' },
  teams: { label: t('party.teams'), hint: t('party.teamsHint'), icon: '🗳️' },
  relais: RELAIS_TEXTS.cardDuo,
  online: { label: t('title.online'), hint: t('party.onlineHint'), icon: '🌍' },
} satisfies Record<string, EntryText>;

export const OPTIONS_TITLE = t('title.options');
export const OPTIONS_ENTRIES = {
  keys: { label: t('title.controls'), hint: t('opts.keysHint'), icon: '🎮' },
  audio: { label: t('title.sound'), hint: t('opts.audioHint'), icon: '🔊' },
  graphics: { label: t('opts.graphics'), hint: t('opts.graphicsHint'), icon: '🖥️' },
  touch: { label: t('opts.touch'), hint: t('opts.touchHint'), icon: '👆' },
  a11y: { label: t('title.a11y'), hint: t('opts.a11yHint'), icon: '♿' },
  powers: { label: t('title.powers'), hint: t('opts.powersHint'), icon: '⚡' },
  records: { label: t('title.records'), hint: t('opts.recordsHint'), icon: '🥇' },
  stats: { label: t('opts.stats'), hint: t('opts.statsHint'), icon: '📊' },
  backup: { label: t('opts.backup'), hint: t('opts.backupHint'), icon: '💾' },
  cookies: { label: t('title.cookies'), hint: t('opts.cookiesHint'), icon: '🍪' },
  lang: { label: t('lang.title'), hint: LANG_NAMES[getLang()], icon: '🌐' },
} satisfies Record<string, EntryText>;

/** Réglages ouverts depuis la pause : les mêmes panneaux que dans « Options », plus le partage de l'écran à deux. */
export const SETTINGS_TITLE = t('pause.settings');
export const SPLIT_ENTRY: EntryText = { label: t('pause.split'), icon: '🔲' };

/** Menu de pause. */
export const PAUSE_ENTRIES = {
  resume: t('pause.resume'),
  restart: t('pause.restart'),
  settings: SETTINGS_TITLE,
  menu: t('pause.quit'),
  review: t('pause.review'),
  photo: t('pause.photo'),
  feedback: TITLE_FOOTER.feedback.label,
} as const;

export const HUB_KEYS_HINT = t('hint.grid');

/** Bouton 🔊/🔇. */
export const MUTE_TEXTS = { hint: t('title.muteHint'), on: t('title.mute'), off: t('title.muted') };

/** Astuces (choix du mode), une ligne, tournante. Touches affichées selon la disposition réelle (« , » pour le son en AZERTY). */
export function keyboardTips(): string[] {
  return [
    t('tip.drift'),
    t('tip.start'),
    t('tip.keys', { sound: keyLabel('KeyM'), gfx: keyLabel('KeyG'), help: keyLabel('KeyH') }),
    t('tip.controls'),
    t('tip.signature'),
  ];
}
export const TOUCH_TIPS: readonly string[] = [
  t('tip.driftTouch'),
  t('tip.start'),
  t('tip.signature'),
];
