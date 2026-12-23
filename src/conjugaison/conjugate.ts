/**
 * Règles de conjugaison (docs/mode-conjugaison.md, §7.1), élision, formes complètes et variantes admises (§6.3).
 * Code pur : ni DOM, ni Three.js, ni hasard.
 */
import { CONJ_LEVELS, CONJ_TENSE_LEVEL, PAST_ENDINGS, verbByName, type ConjLevel, type ConjPerson, type ConjTense, type Verb } from './verbs';

export const IMPERFECT_ENDINGS = ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'] as const;
export const FUTURE_ENDINGS = ['ai', 'as', 'a', 'ons', 'ez', 'ont'] as const;
const SUBJUNCTIVE_ENDINGS = ['e', 'es', 'e', '', '', 'ent'] as const;

/** Rang de la personne dans une série de six formes. */
export const PERSON_SLOT: Readonly<Record<ConjPerson, number>> = { je: 0, tu: 1, il: 2, elle: 2, nous: 3, vous: 4, ils: 5, elles: 5 };

export type Gender = 'm' | 'f';
export const genderOf = (person: ConjPerson): Gender => (person === 'elle' || person === 'elles' ? 'f' : 'm');

/** Temps composé → temps simple de l'auxiliaire. */
export const AUXILIARY_TENSE: Readonly<Partial<Record<ConjTense, ConjTense>>> = {
  passeCompose: 'present',
  plusQueParfait: 'imparfait',
  futurAnterieur: 'futur',
  conditionnelPasse: 'conditionnel',
};
export const isCompound = (tense: ConjTense): boolean => AUXILIARY_TENSE[tense] !== undefined;

export const levelIndex = (level: ConjLevel): number => CONJ_LEVELS.indexOf(level);
/** Vrai si une notion du niveau `introduced` est déjà vue au niveau `level`. */
export const isSeen = (introduced: ConjLevel, level: ConjLevel): boolean => levelIndex(introduced) <= levelIndex(level);

function imperfect(verb: Verb, slot: number): string {
  if (verb.infinitive === 'être') return `ét${IMPERFECT_ENDINGS[slot]}`;
  const ending = IMPERFECT_ENDINGS[slot];
  const stem = verb.present[3].slice(0, -3);
  // mangeons → mangions, avançons → avancions : le « e » et la cédille ne servent que devant a et o.
  return (ending.startsWith('i') ? stem.replace(/ge$/, 'g').replace(/ç$/, 'c') : stem) + ending;
}

function subjunctive(verb: Verb, slot: number): string {
  if (verb.subjunctive) return verb.subjunctive[slot];
  if (slot === 3 || slot === 4) return imperfect(verb, slot);
  return verb.present[5].slice(0, -3) + SUBJUNCTIVE_ENDINGS[slot];
}

function imperative(verb: Verb, slot: number): string | null {
  if ((slot !== 1 && slot !== 3 && slot !== 4) || verb.imperative === null) return null;
  if (verb.imperative) return verb.imperative[slot === 1 ? 0 : slot === 3 ? 1 : 2];
  const form = verb.present[slot];
  return slot === 1 && form.endsWith('es') ? form.slice(0, -1) : form;
}

const CIRCUMFLEX: Readonly<Record<string, string>> = { a: 'â', i: 'î', u: 'û' };

/** Subjonctif imparfait : seulement il et ils (votât, votassent). */
function imperfectSubjunctive(verb: Verb, slot: number): string | null {
  if (slot === 5) return `${verb.simplePast[1]}sent`;
  if (slot !== 2) return null;
  return verb.simplePast[2].replace(/([aiu])(n?)t?$/, (_m, vowel: string, n: string) => `${CIRCUMFLEX[vowel]}${n}t`);
}

/** Participe accordé avec le sujet, pour l'auxiliaire être. */
export function agree(participle: string, gender: Gender, plural: boolean): string {
  return participle + (gender === 'f' ? 'e' : '') + (plural ? 's' : '');
}

/**
 * Forme sans pronom (« jouerons », « est allée »), ou `null` si elle n'existe pas dans la banque.
 * Avec être, je, tu, nous et vous prennent le genre `gender` : ces personnes ne sont jamais demandées (§6.3).
 */
export function conjugate(verb: Verb, tense: ConjTense, person: ConjPerson, gender: Gender = genderOf(person)): string | null {
  const slot = PERSON_SLOT[person];
  if (verb.thirdPersonOnly && slot !== 2 && slot !== 5) return null;
  switch (tense) {
    case 'present':
      return verb.present[slot];
    case 'futur':
      return verb.futureStem + FUTURE_ENDINGS[slot];
    case 'imparfait':
      return imperfect(verb, slot);
    case 'conditionnel':
      return verb.futureStem + IMPERFECT_ENDINGS[slot];
    case 'passeSimple':
      return verb.simplePast[slot];
    case 'subjonctif':
      return subjunctive(verb, slot);
    case 'imperatif':
      return imperative(verb, slot);
    case 'subjonctifImparfait':
      return imperfectSubjunctive(verb, slot);
    default: {
      if (verb.noCompound) return null;
      const participle = verb.auxiliary === 'être' ? agree(verb.participle, gender, slot >= 3) : verb.participle;
      return `${auxiliaryForm(verb.auxiliary, tense, person)} ${participle}`;
    }
  }
}

/** Auxiliaire seul, au temps voulu par le temps composé : (être, passeCompose, il) → « est ». */
export function auxiliaryForm(auxiliary: Verb['auxiliary'], compound: ConjTense, person: ConjPerson): string {
  const form = conjugate(verbByName(auxiliary), AUXILIARY_TENSE[compound] ?? 'present', person);
  if (form === null) throw new Error(`Auxiliaire sans forme : ${auxiliary}, ${compound}, ${person}`);
  return form;
}

const SECOND_FORM: Readonly<Record<Verb['auxiliary'], readonly string[]>> = {
  avoir: ['eusse', 'eusses', 'eût', 'eussions', 'eussiez', 'eussent'],
  être: ['fusse', 'fusses', 'fût', 'fussions', 'fussiez', 'fussent'],
};

/** Toutes les réponses justes : la forme affichée d'abord, puis les variantes admises (§6.3). */
export function acceptedForms(verb: Verb, tense: ConjTense, person: ConjPerson): string[] {
  const main = conjugate(verb, tense, person);
  if (main === null) return [];
  const out = [main];
  const slot = PERSON_SLOT[person];
  // Orthographe de 1990 : connait, naitra… (l'accent du passé simple, lui, reste obligatoire).
  if (main.includes('aît')) out.push(main.replace('aît', 'ait'));
  if (verb.infinitive === 'pouvoir' && tense === 'present' && slot === 0) out.push('puis');
  if (verb.infinitive === 'vouloir' && tense === 'subjonctif' && slot === 3) out.push('veuillions');
  if (verb.infinitive === 'vouloir' && tense === 'subjonctif' && slot === 4) out.push('veuilliez');
  // Conditionnel passé 2e forme : « il eût voté ».
  if (tense === 'conditionnelPasse') out.push(`${SECOND_FORM[verb.auxiliary][slot]} ${main.slice(main.indexOf(' ') + 1)}`);
  return out;
}

/** Vrai si « je » et « que » s'élident devant ce mot. Aucun verbe de la banque ne commence par un h. */
const startsWithVowel = (text: string): boolean => /^[aeiouyâàéèêëîïôûœ]/i.test(text);

/** Forme complète avec pronom, en minuscules : « nous jouerons », « j'ai gagné », « qu'il finisse », « joue » (impératif). */
export function withPronoun(form: string, tense: ConjTense, person: ConjPerson): string {
  if (tense === 'imperatif') return form;
  const clause = person === 'je' && startsWithVowel(form) ? `j'${form}` : `${person} ${form}`;
  if (tense !== 'subjonctif' && tense !== 'subjonctifImparfait') return clause;
  return startsWithVowel(person) ? `qu'${clause}` : `que ${clause}`;
}

/** Personnes demandées pour ce verbe et ce temps à ce niveau (§5 et §6.3). */
export function isAskable(verb: Verb, tense: ConjTense, person: ConjPerson, level: ConjLevel): boolean {
  if (!isSeen(verb.level, level) || !isSeen(CONJ_TENSE_LEVEL[tense], level)) return false;
  const third = PERSON_SLOT[person] === 2 || PERSON_SLOT[person] === 5;
  if (isCompound(tense) && verb.auxiliary === 'être' && (level === 'ce2' ? person !== 'il' : !third)) return false;
  if (tense === 'passeSimple' && level === 'cm' && !third) return false;
  // Impératif : « elle » et « elles » n'existent pas, `conjugate` rend déjà null.
  return conjugate(verb, tense, person) !== null;
}

/** Terminaison du passé simple de ce verbe : « -a », « -it »… */
export const pastEnding = (verb: Verb, person: ConjPerson): string => PAST_ENDINGS[verb.pastSeries][PERSON_SLOT[person]];

/** Première lettre en capitale : « Être », « Nous jouerons ». */
export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Clé de prononciation approchée : deux formes d'un même verbe qui ont la même clé se prononcent pareil, ou presque
 * (votai / votais, gagnons / gagnions). Sert à choisir les fausses réponses, jamais à juger une réponse.
 */
export function soundKey(form: string): string {
  return form.split(' ').map(wordSound).join(' ');
}

function wordSound(word: string): string {
  if (word === 'es' || word === 'est') return 'è';
  let w = word.replace(/rr/g, 'r').replace(/(i|y|gn|ill)i(ons|ez)$/, '$1$2');
  if (/(er|ez|ée?s?)$/.test(w)) return w.replace(/(er|ez|ée?s?)$/, 'é');
  w = w.replace(/î/g, 'i').replace(/â/g, 'a').replace(/û/g, 'u');
  // « e » muet : la consonne qui précède s'entend (disent). Sinon les consonnes finales sont muettes (dit).
  return /(e|es|ent)$/.test(w) ? w.replace(/(e|es|ent)$/, '') : w.replace(/[sdtx]+$/, '');
}
