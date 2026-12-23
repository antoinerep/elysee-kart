/** Textes du mode Conjugaison (docs/mode-conjugaison.md §9.5 et §9.6) : l'interface est traduite, les questions restent en français. */
import { fmtPercent, t } from '../i18n';
import type { ConjResult } from './ConjugaisonMode';
import type { Question } from './questions';
import type { ConjRecord } from './store';
import { conjPercent } from './store';
import type { ConjLevel } from './verbs';

export const CONJ_LEVEL_LABEL: Readonly<Record<ConjLevel, string>> = {
  ce2: t('conj.level.ce2'),
  cm: t('conj.level.cm'),
  college: t('conj.level.college'),
  academie: t('conj.level.academie'),
};

export const CONJ_TEXTS = {
  card: { label: t('conj.name'), hint: t('conj.hint'), icon: '✏️' },
  pick: t('conj.pick'),
  track: t('conj.track'),
  level: t('conj.level'),
  speed: t('conj.speed'),
  read: t('conj.read'),
  short: t('conj.short'),
  shortNote: t('conj.shortNote'),
  faster: t('conj.faster'),
  start1: t('conj.start1'),
  start2: t('conj.start2'),
  retry: t('conj.retry'),
  driver: t('conj.driver'),
} as const;

export function recordText(r: ConjRecord): string {
  return t('conj.record', { pct: fmtPercent(r.pct), streak: r.streak });
}

/** Apostrophe typographique : les données gardent l'apostrophe droite. */
export const typo = (s: string): string => s.replace(/'/g, '’');
const capital = (s: string): string => s.charAt(0).toLocaleUpperCase('fr') + s.slice(1);

/** Question telle qu'elle s'affiche : phrase à trou, ou « Jouer · futur · nous ». */
export const questionText = (q: Question): string => typo(q.sentence?.replace('___', '_____') ?? q.label);

/** Message d'un résultat, signe compris : la couleur ne dit jamais seule si c'est juste. */
export function resultText(r: ConjResult, streakMin: number): string {
  const form = typo(r.question.full);
  if (r.outcome === 'ok') return `✓ ${r.streak >= streakMin ? t('conj.okStreak', { form: capital(form), n: r.streak }) : t('conj.ok', { form: capital(form) })}`;
  return r.outcome === 'ko' ? `✗ ${t('conj.ko', { form })}` : t('conj.abstention', { form });
}

/** Ce que dit la voix : « Jouer, au futur, nous », ou la phrase puis sa consigne. Jamais les réponses. */
export function spokenQuestion(q: Question): string {
  const [verb, tense, who] = q.label.split(' · ');
  const at = `${/^[aeiouyéèêh]/i.test(tense) ? "à l'" : 'au '}${tense}`;
  return q.sentence ? `${q.sentence.replace('___', '…')} Verbe ${verb.toLocaleLowerCase('fr')}, ${at}.` : `${verb}, ${at}, ${who}.`;
}

/** Mention du bilan, toujours encourageante. */
export function mention(correct: number, total: number): string {
  const p = conjPercent(correct, total);
  return p >= 100 ? t('conj.m100') : p >= 80 ? t('conj.m80') : p >= 60 ? t('conj.m60') : p >= 40 ? t('conj.m40') : t('conj.m0');
}

/** Une ligne « À revoir » : une seule par forme, même ratée deux fois. */
export interface ReviewLine {
  readonly question: Question;
  /** Réponse prise, null entre deux voies. */
  readonly wrong: string | null;
  readonly right: string;
  readonly hint: string;
  /** Réussie au deuxième essai. */
  readonly caught: boolean;
}

export function reviewLines(history: readonly ConjResult[]): ReviewLine[] {
  const id = (q: Question): string => `${q.verb}|${q.tense}|${q.person}`;
  const out: ReviewLine[] = [];
  const done = new Set<string>();
  for (const r of history) {
    const q = r.question;
    if (r.outcome === 'ok' || done.has(id(q))) continue;
    done.add(id(q));
    const taken = r.lane >= 0 ? q.answers[r.lane] : undefined;
    const right = q.answers[q.correctLane].text;
    const hint = (taken ?? q.answers.find((a) => !a.correct))?.hint ?? '';
    const caught = history.some((x) => x.question.retry && x.outcome === 'ok' && id(x.question) === id(q));
    out.push({ question: q, wrong: taken ? typo(taken.text) : null, right: typo(right), hint: typo(hint), caught });
  }
  return out;
}
