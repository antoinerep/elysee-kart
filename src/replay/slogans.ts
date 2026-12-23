/**
 * Mode photo — slogans d'« affiche de campagne » : « VOTEZ <PILOTE> » + une tirade de kart bon enfant.
 * Satire légère (jamais de contenu haineux) ; la réplique du pilote est parfois reprise.
 */
import { t } from '../i18n';
import { bubbleText } from '../i18n/lines';

export const TIRADES: readonly string[] = [
  t('slogan.0'),
  t('slogan.1'),
  t('slogan.2'),
  t('slogan.3'),
  t('slogan.4'),
  t('slogan.5'),
  t('slogan.6'),
  t('slogan.7'),
  t('slogan.8'),
  t('slogan.9'),
  t('slogan.10'),
  t('slogan.11'),
  t('slogan.12'),
  t('slogan.13'),
  t('slogan.14'),
  t('slogan.15'),
];

export interface SloganParts {
  title: string;
  tirade: string;
}

/**
 * Slogan pour `name` : `index` choisit la tirade (aléatoire si absent) ; la réplique du pilote (`catchphrase`)
 * est utilisée pour l'index 0 mod (TIRADES.length + 1) quand elle existe.
 */
export function makeSlogan(name: string, catchphrase?: string | null, index?: number): SloganParts {
  const n = TIRADES.length + (catchphrase ? 1 : 0);
  const i = index === undefined ? Math.floor(Math.random() * n) : ((index % n) + n) % n;
  const tirade = catchphrase && i === TIRADES.length ? bubbleText(catchphrase) : TIRADES[i % TIRADES.length];
  return { title: t('photo.vote', { name: name.toUpperCase() }), tirade };
}

/** Texte complet « VOTEZ X — tirade ». */
export function sloganText(p: SloganParts): string {
  return `${p.title} — ${p.tirade}`;
}
