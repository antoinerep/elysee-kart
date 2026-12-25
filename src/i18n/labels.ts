/**
 * Libellés des événements de jeu (`GameEvent.label`) : ils restent en français dans le moteur et sur le réseau, où ils
 * servent d'identifiants (chaque joueur en ligne les voit dans SA langue) ; `eventLabel` les traduit à l'affichage.
 */
import { CHARACTERS } from '../data/characters';
import { CAGE_LABEL, COUP_REFUSED, FUSION_REFUSED, FUSION_WAIT, TRAHISON_REFUSED, ITEM_LABELS, REVOLUTION_REFUSED, SIG_ENCORE_BACK, SIG_PAIX_BLOCKED, VALISE_ARMED, VALISE_REFUSED, VALISE_WIN_LABEL } from '../items/itemTuning';
import { getLang, t, tIf } from './core';
import { sigName } from './names';

const EXACT: Readonly<Record<string, () => string>> = {
  'GO !': () => t('ev.go'),
  'Départ turbo !': () => t('ev.start'),
  'Calé…': () => t('ev.stall'),
  'ARRIVÉE !': () => t('ev.finish'),
  'DERNIER TOUR !': () => t('ev.lastLap'),
  'Coup de sifflet !': () => t('ev.whistle'),
  'Remaniement : intouchable !': () => t('ev.untouchable'),
  'En même temps… paré !': () => t('ev.emtParry'),
  'Sondage contre sondage !': () => t('ev.pollVsPoll'),
  'Promesse non tenue !': () => t('ev.promise'),
  'Bousculade étoilée !': () => t('ev.stars'),
  'Motion rejetée !': () => t('ev.rejected'),
  'Raute : retour à l’envoyeur !': () => t('ev.rauteBack'),
  'Langue de Bois : retour à l’envoyeur !': () => t('ev.waffleBack'),
  'Pouvoir armé : il part au poser !': () => t('ev.armed'),
  'Fusée armée : mise à feu au sol !': () => t('ev.rocketArmed'),
  [VALISE_WIN_LABEL]: () => t('ev.jackpot'),
  [VALISE_REFUSED]: () => t('ev.oneThing'),
  [VALISE_ARMED]: () => t('ev.suitcaseArmed'),
  [CAGE_LABEL]: () => t('ev.cage'),
  [REVOLUTION_REFUSED]: () => t('ev.nobody'),
  [TRAHISON_REFUSED]: () => t('ev.turncoatRefused'),
  [FUSION_REFUSED]: () => t('ev.fusionRefused'),
  [FUSION_WAIT]: () => t('ev.fusionWait'),
  [COUP_REFUSED]: () => t('ev.coupRefused'),
  'Piquet de grève !': () => t('ev.picket'),
  'Livraison du Coucou !': () => t('ev.cuckoo'),
  'Rückenwind !': () => t('ev.tailwind'),
  'Fondue !': () => t('ev.fondue'),
  'Hajime !': () => t('ev.hajime'),
  'Bravitude : propulsion !': () => t('ev.bravery'),
  'Dernier tiers : boost !': () => t('ev.lastThird'),
  'Revenu universel : boost offert !': () => t('ev.income'),
  'Sobriété : boost pour toi !': () => t('ev.sober'),
  'Tournée du facteur : petit boost !': () => t('ev.mail'),
  [SIG_PAIX_BLOCKED]: () => t('ev.truce'),
  [SIG_ENCORE_BACK]: () => t('ev.again'),
  'PETIT TURBO !': () => t('ghost.boost'),
  'Contrôle !': () => t('sig.lepen.say').replace(/[«»“”„]/g, '').trim(),
};

/** Suffixes ajoutés par `ItemSystem`, du plus précis au plus court. */
const SUFFIXES: readonly [RegExp, (x: string, n: number) => string][] = [
  [/^(.+) \(lancé\)$/, (x) => t('ev.thrown', { x })],
  [/^(.+) : en orbite$/, (x) => t('ev.orbit', { x })],
  [/^(.+) : (\d+) touchés?$/, (x, n) => t('ev.hits', { x, n })],
  [/^(.+) : (\d+) à l'arrêt$/, (x, n) => t('ev.stopped', { x, n })],
  [/^(.+) \(version brouillon\)$/, (x) => t('ev.draft', { x })],
];

const key = (label: string): string => label.replace(/’/g, "'").replace(/\s*!$/, '');
let names: Map<string, string> | null = null;

/** Nom français (sans « ! ») d'un objet ou d'une signature → nom affiché. */
function nameOf(label: string): string | null {
  if (!names) {
    names = new Map();
    for (const [k, fr] of Object.entries(ITEM_LABELS)) names.set(key(fr), tIf(`item.${k}`) ?? fr);
    for (const c of CHARACTERS) names.set(key(c.signature.name), sigName(c).replace(/\s*!$/, ''));
  }
  return names.get(key(label)) ?? null;
}

/** Libellé d'événement dans la langue affichée ; inconnu : rendu tel quel. */
export function eventLabel(label: string): string {
  if (getLang() === 'fr') return label;
  const exact = EXACT[label];
  if (exact) return exact();
  const lap = /^TOUR (\d+)\/(\d+)$/.exec(label);
  if (lap) return t('ev.lap', { n: lap[1], total: lap[2] });
  for (const [re, make] of SUFFIXES) {
    const m = re.exec(label);
    if (m) return make(eventLabel(m[1]), Number(m[2] ?? 0));
  }
  // « Nom ! », « Nom ×3 », « Nom (2/3) »
  const m = /^(.+?)(\s*!| ×\d+| \(\d+\/\d+\))?$/.exec(label);
  const name = m ? nameOf(m[1]) : null;
  if (!m || name === null) return label;
  const tail = m[2] ?? '';
  return name + (tail.trim() === '!' ? '!' : tail);
}
