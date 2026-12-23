/**
 * Tirage des questions du mode Conjugaison (docs/mode-conjugaison.md, §5 et §6) : niveau, fausses réponses R1 à R6,
 * pièges exclus, voies équilibrées, retour d'une faute, secours.
 *
 * Code pur et déterministe : tout le hasard vient du générateur passé à `QuestionSource`. À appeler entre deux
 * portiques, jamais dans le pas de physique (il alloue).
 */
import {
  CONJ_PERSONS, CONJ_TENSES, CONJ_TENSE_LEVEL, CLASSIC_MISTAKES, VERBS, tenseLabel, verbByName,
  type ConjLevel, type ConjPerson, type ConjTense, type Verb,
} from './verbs';
import {
  FUTURE_ENDINGS, IMPERFECT_ENDINGS, PERSON_SLOT, acceptedForms, agree, auxiliaryForm, capitalize, conjugate, genderOf,
  isAskable, isCompound, isSeen, pastEnding, soundKey, withPronoun,
} from './conjugate';
import { READY_CE2, SENTENCES, type ReadyQuestion } from './sentences';

/** Générateur aléatoire, valeurs dans [0, 1). */
export type Random = () => number;

export const CONJ_ANSWERS: Readonly<Record<ConjLevel, 2 | 3>> = { ce2: 2, cm: 3, college: 3, academie: 3 };
/** Répartition des temps au CE2. */
export const CONJ_CE2_TENSE_SHARE: readonly (readonly [ConjTense, number])[] = [
  ['present', 0.35], ['futur', 0.25], ['imparfait', 0.2], ['passeCompose', 0.2],
];
/** Part des nouveautés du niveau (sauf CE2). */
export const CONJ_NEW_SHARE = 0.7;
/** Une question sur trois est une phrase à trou (sauf CE2). */
export const CONJ_SENTENCE_EVERY = 3;
/** Au CE2, part maximale de questions opposant deux formes qui se prononcent pareil. */
export const CONJ_CE2_HOMOPHONE_MAX = 0.5;
/** Nombre minimal d'autres questions avant le retour d'une faute. */
export const CONJ_RETRY_GAP = 2;
/** Essais avant de prendre une question toute prête. */
export const CONJ_MAX_TRIES = 20;
/** Longueur maximale d'une question du CE2, en caractères. */
export const CONJ_CE2_MAX_LENGTH = 32;

/** Recette d'une fausse réponse (§6.2) ; `ecrite` : question toute prête du §8. */
export type Recipe = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'ecrite';

export interface WrongAnswer {
  readonly text: string;
  readonly recipe: Recipe;
  /** Aide affichée au bilan. */
  readonly hint: string;
}

export interface Answer {
  readonly text: string;
  readonly correct: boolean;
  /** Absents pour la bonne réponse. */
  readonly recipe?: Recipe;
  readonly hint?: string;
}

export interface Question {
  /** Numéro dans la course, à partir de 0. Un retour a son propre numéro. */
  readonly id: number;
  readonly level: ConjLevel;
  readonly verb: string;
  readonly tense: ConjTense;
  readonly person: ConjPerson;
  /** « Jouer · futur · nous » : bandeau des questions courtes, et ligne du bilan. */
  readonly label: string;
  /** Phrase à trou (`___`) et sa consigne « (voter, futur) », sinon absentes. */
  readonly sentence?: string;
  readonly instruction?: string;
  /** Réponses dans l'ordre des voies, de gauche à droite. */
  readonly answers: readonly Answer[];
  readonly correctLane: number;
  /** Forme complète, en minuscules : « nous jouerons », « j'ai gagné », « qu'il finisse ». */
  readonly full: string;
  /** Toutes les réponses justes, variantes comprises. */
  readonly accepted: readonly string[];
  /** Deux des réponses affichées, dont la bonne, se prononcent pareil. */
  readonly homophone: boolean;
  /** Vrai quand une question ratée revient (« Deuxième essai »). */
  readonly retry: boolean;
}

export type Outcome = 'ok' | 'ko' | 'abstention';

// ---------------------------------------------------------------------------------------------------------------------
// Fausses réponses
// ---------------------------------------------------------------------------------------------------------------------

const CE2_COUPLES: readonly (readonly [ConjTense, ConjTense])[] = [['present', 'futur'], ['present', 'imparfait']];
const NEXT_COUPLES: readonly (readonly [ConjTense, ConjTense])[] = [
  ['futur', 'conditionnel'],
  ['imparfait', 'passeSimple'],
  ['present', 'subjonctif'],
  ['passeCompose', 'plusQueParfait'],
  ['futurAnterieur', 'conditionnelPasse'],
  ['subjonctifImparfait', 'passeSimple'],
];

/** Temps voisins de `tense` dans une liste de couples, vus à ce niveau pour cette personne. */
function partners(couples: typeof CE2_COUPLES, verb: Verb, tense: ConjTense, person: ConjPerson, level: ConjLevel): ConjTense[] {
  const out: ConjTense[] = [];
  for (const [a, b] of couples) {
    const other = a === tense ? b : b === tense ? a : null;
    if (other && isAskable(verb, other, person, level)) out.push(other);
  }
  return out;
}

/** Aide d'un couple de temps voisins, valable dans les deux sens. */
function coupleHint(verb: Verb, a: ConjTense, b: ConjTense, person: ConjPerson, level: ConjLevel): string {
  const slot = PERSON_SLOT[person];
  const has = (t: ConjTense): boolean => a === t || b === t;
  const futureEnd = `-r${FUTURE_ENDINGS[slot]}`;
  const imperfectEnd = `-${IMPERFECT_ENDINGS[slot]}`;
  const present = capitalize(tenseLabel('present', level));
  if (has('present') && has('futur')) return `${present} : maintenant. Futur (${futureEnd}) : plus tard.`;
  if (has('present') && has('imparfait')) return `${present} : maintenant. Imparfait (${imperfectEnd}) : autrefois.`;
  if (has('futur') && has('conditionnel')) return `Futur : ${futureEnd}. Conditionnel : -r${IMPERFECT_ENDINGS[slot]}.`;
  if (has('imparfait') && has('passeSimple')) return `Imparfait : ${imperfectEnd}. Passé simple : -${pastEnding(verb, person)}.`;
  if (has('subjonctif')) {
    const form = conjugate(verb, 'subjonctif', person) ?? '';
    return `Subjonctif, après « il faut » : « ${withPronoun(form, 'subjonctif', person)} ».`;
  }
  if (has('subjonctifImparfait')) {
    if (slot === 5) return 'Subjonctif imparfait : -ssent. Passé simple : -rent.';
    return 'Subjonctif imparfait : accent circonflexe. Passé simple : sans accent.';
  }
  const aux = (t: ConjTense): string => `« ${auxiliaryForm(verb.auxiliary, t, person)} »`;
  return `${capitalize(tenseLabel(a, level))} : ${aux(a)}. ${capitalize(tenseLabel(b, level))} : ${aux(b)}.`;
}

/** Fausses réponses possibles, sans doublon, sans réponse juste. L'ordre suit les recettes, pas la priorité. */
export function wrongAnswers(verb: Verb, tense: ConjTense, person: ConjPerson, level: ConjLevel): WrongAnswer[] {
  const right = conjugate(verb, tense, person);
  if (right === null) return [];
  const accepted = acceptedForms(verb, tense, person);
  const out: WrongAnswer[] = [];
  const add = (text: string | null, recipe: Recipe, hint: string): void => {
    if (text === null || accepted.includes(text) || out.some((w) => w.text === text)) return;
    out.push({ text, recipe, hint });
  };
  const slot = PERSON_SLOT[person];
  const gender = genderOf(person);
  const compound = isCompound(tense);
  const withBe = compound && verb.auxiliary === 'être';

  // R3 — faute classique.
  for (const m of CLASSIC_MISTAKES) {
    if (m.verb !== verb.infinitive || (level === 'ce2' && !m.ce2)) continue;
    if (m.tense === 'participe' ? !compound : m.tense !== tense || m.person === undefined || PERSON_SLOT[m.person] !== slot) continue;
    add(m.tense === 'participe' ? `${auxiliaryForm(verb.auxiliary, tense, person)} ${m.wrong}` : m.wrong, 'R3', 'Verbe irrégulier : à connaître par cœur.');
  }

  // R1 — même temps, autre personne. Avec être au CE2, pas de pluriel : l'accord n'est pas encore appris.
  for (const p of CONJ_PERSONS) {
    if (PERSON_SLOT[p] === slot || p === 'elle' || p === 'elles') continue;
    if (withBe ? level === 'ce2' && PERSON_SLOT[p] >= 3 : !isAskable(verb, tense, p, level)) continue;
    add(conjugate(verb, tense, p, gender), 'R1', "Regarde bien qui fait l'action.");
  }

  // R2 — même personne, temps voisin.
  const before = out.length;
  if (tense === 'imperatif') add(verb.infinitive, 'R2', "L'impératif se conjugue. L'infinitif, jamais.");
  const addNear = (couples: typeof CE2_COUPLES): void => {
    for (const t of partners(couples, verb, tense, person, level)) add(conjugate(verb, t, person), 'R2', coupleHint(verb, tense, t, person, level));
  };
  if (level !== 'ce2') addNear(NEXT_COUPLES);
  // Couple pas encore vu, ou formes identiques (il vote, qu'il vote) : couples du CE2.
  if (out.length === before) addNear(CE2_COUPLES);

  if (compound) {
    const aux = auxiliaryForm(verb.auxiliary, tense, person);
    // R4 — infinitif à la place du participe.
    add(`${aux} ${verb.infinitive}`, 'R4', 'Après avoir ou être : participe passé.');
    if (withBe) {
      // R5 — avoir à la place d'être. L'inverse n'est pas proposé : « il est regardé » est du français (passif).
      add(`${auxiliaryForm('avoir', tense, person)} ${verb.participle}`, 'R5', `${capitalize(verb.infinitive)} se conjugue avec être.`);
      // R6 — mauvais accord.
      if (level !== 'ce2')
        for (const g of ['m', 'f'] as const)
          for (const plural of [false, true]) add(`${aux} ${agree(verb.participle, g, plural)}`, 'R6', 'Avec être, on accorde avec le sujet.');
    }
  }
  return out;
}

/** Vrai si deux réponses se prononcent pareil, ou presque. */
const soundsLike = (a: string, b: string): boolean => soundKey(a.toLowerCase()) === soundKey(b.toLowerCase());

// ---------------------------------------------------------------------------------------------------------------------
// Voies
// ---------------------------------------------------------------------------------------------------------------------

/** Sac équilibré : chaque voie est bonne aussi souvent que les autres, jamais plus de deux fois de suite. */
export class LaneBag {
  private bag: number[] = [];
  private last = -1;
  private beforeLast = -1;

  constructor(private readonly lanes: number, private readonly random: Random) {}

  next(): number {
    if (this.bag.length === 0) for (let i = 0; i < this.lanes; i++) this.bag.push(i, i);
    // Jamais vide : une voie n'est que deux fois dans le sac, elle ne peut pas rester seule après deux tirages d'elle-même.
    const free = this.last === this.beforeLast ? this.bag.filter((l) => l !== this.last) : this.bag;
    const lane = pick(free, this.random);
    this.bag.splice(this.bag.indexOf(lane), 1);
    this.beforeLast = this.last;
    this.last = lane;
    return lane;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Tirage
// ---------------------------------------------------------------------------------------------------------------------

function pick<T>(list: readonly T[], random: Random): T {
  return list[Math.min(list.length - 1, Math.floor(random() * list.length))];
}

function shuffle<T>(list: T[], random: Random): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Ordre au hasard, une recette différente à chaque fois tant que possible : R1, la plus fournie, ne cache pas les autres. */
function mixRecipes(list: WrongAnswer[], random: Random): WrongAnswer[] {
  const left = shuffle([...list], random);
  const out: WrongAnswer[] = [];
  while (left.length > 0)
    for (const recipe of shuffle([...new Set(left.map((w) => w.recipe))], random)) out.push(...left.splice(left.findIndex((w) => w.recipe === recipe), 1));
  return out;
}

const personLabel = (tense: ConjTense, person: ConjPerson): string => (tense === 'imperatif' && person === 'tu' ? 'toi' : person);

/** « Jouer · futur · nous ». Au Collège et à l'Académie : « Jouer · présent de l'indicatif · nous ». */
export function questionLabel(verb: string, tense: ConjTense, person: ConjPerson, level: ConjLevel): string {
  return `${capitalize(verb)} · ${tenseLabel(tense, level)} · ${personLabel(tense, person)}`;
}

/** Une question par verbe, temps et personne : « il » et « elle » comptent pour la même. */
const trioKey = (verb: string, tense: ConjTense, person: ConjPerson): string => `${verb}|${tense}|${PERSON_SLOT[person]}`;

/** Question sans numéro ni voies : ce qui est gardé pour le retour d'une faute. */
interface Draft {
  readonly level: ConjLevel;
  readonly verb: string;
  readonly tense: ConjTense;
  readonly person: ConjPerson;
  readonly sentence?: string;
  readonly right: string;
  readonly wrong: readonly WrongAnswer[];
  readonly homophone: boolean;
}

interface LevelPools {
  readonly allVerbs: readonly Verb[];
  readonly newVerbs: readonly Verb[];
  readonly oldVerbs: readonly Verb[];
  readonly allTenses: readonly ConjTense[];
  readonly newTenses: readonly ConjTense[];
  readonly oldTenses: readonly ConjTense[];
}

function buildPools(level: ConjLevel): LevelPools {
  const allVerbs = VERBS.filter((v) => isSeen(v.level, level));
  const allTenses = CONJ_TENSES.filter((t) => isSeen(CONJ_TENSE_LEVEL[t], level));
  return {
    allVerbs,
    newVerbs: allVerbs.filter((v) => v.level === level),
    oldVerbs: allVerbs.filter((v) => v.level !== level),
    allTenses,
    newTenses: allTenses.filter((t) => CONJ_TENSE_LEVEL[t] === level),
    oldTenses: allTenses.filter((t) => CONJ_TENSE_LEVEL[t] !== level),
  };
}

const POOLS: Readonly<Record<ConjLevel, LevelPools>> = {
  ce2: buildPools('ce2'),
  cm: buildPools('cm'),
  college: buildPools('college'),
  academie: buildPools('academie'),
};
/** Verbes de la toute première question du CE2 : être, avoir et le 1er groupe. */
const FIRST_VERBS = POOLS.ce2.allVerbs.filter((v) => v.group === 'er' || v.infinitive === 'être' || v.infinitive === 'avoir');

const PERSON_PAIRS: readonly (readonly ConjPerson[])[] = [['je'], ['tu'], ['il', 'elle'], ['nous'], ['vous'], ['ils', 'elles']];

/** Suite de questions d'une course, pour un joueur. */
export class QuestionSource {
  private readonly answersCount: 2 | 3;
  private readonly lanes: LaneBag;
  private readonly seen = new Set<string>();
  private readonly drafts = new Map<number, Draft>();
  private readonly retries: { draft: Draft; askedId: number }[] = [];
  private count = 0;
  /** Nouvelles questions (sans les retours) et place de la phrase à trou dans le groupe de trois en cours. */
  private fresh = 0;
  private sentenceSlot = 0;
  private homophones = 0;

  constructor(readonly level: ConjLevel, private readonly random: Random) {
    this.answersCount = CONJ_ANSWERS[level];
    this.lanes = new LaneBag(this.answersCount, random);
  }

  /** Question suivante : une faute à revoir si son tour est venu, sinon une nouvelle. */
  next(): Question {
    const due = this.retries.findIndex((r) => this.count - r.askedId > CONJ_RETRY_GAP);
    if (due >= 0) return this.build(this.retries.splice(due, 1)[0].draft, true);
    const draft = this.drawFresh();
    this.seen.add(trioKey(draft.verb, draft.tense, draft.person));
    this.fresh++;
    return this.build(draft, false);
  }

  /**
   * Résultat d'une question. Une faute ou une abstention la fait revenir une seule fois. Ne rien appeler pour une
   * question annulée (replacement au-delà du portique).
   */
  report(question: Question, outcome: Outcome): void {
    const draft = this.drafts.get(question.id);
    if (!draft) return; // déjà jugée, ou retour d'une faute
    this.drafts.delete(question.id);
    if (outcome !== 'ok') this.retries.push({ draft, askedId: question.id });
  }

  private build(draft: Draft, retry: boolean): Question {
    const id = this.count++;
    if (!retry) this.drafts.set(id, draft);
    if (draft.homophone) this.homophones++;
    const correctLane = this.lanes.next();
    const answers: Answer[] = shuffle(draft.wrong.map((w) => ({ ...w, correct: false })), this.random);
    answers.splice(correctLane, 0, { text: draft.right, correct: true });
    const accepted = acceptedForms(verbByName(draft.verb), draft.tense, draft.person);
    const full = withPronoun(accepted[0], draft.tense, draft.person);
    // En tête de phrase, la bonne réponse prend une capitale (« Laissez »).
    if (!accepted.includes(draft.right)) accepted.unshift(draft.right);
    return {
      id,
      level: this.level,
      verb: draft.verb,
      tense: draft.tense,
      person: draft.person,
      label: questionLabel(draft.verb, draft.tense, draft.person, this.level),
      ...(draft.sentence !== undefined && { sentence: draft.sentence, instruction: instructionOf(draft, this.level) }),
      answers,
      correctLane,
      full,
      accepted,
      homophone: draft.homophone,
      retry,
    };
  }

  private drawFresh(): Draft {
    if (this.level !== 'ce2') {
      const place = this.fresh % CONJ_SENTENCE_EVERY;
      if (place === 0) this.sentenceSlot = Math.floor(this.random() * CONJ_SENTENCE_EVERY);
      if (place === this.sentenceSlot) {
        const s = this.drawSentence();
        if (s) return s;
      }
    }
    // Tiré une seule fois : les essais ratés ne changent pas la part des nouveautés.
    const wantNew = this.random() < CONJ_NEW_SHARE;
    for (let i = 0; i < CONJ_MAX_TRIES; i++) {
      const d = this.tryDraw(wantNew);
      if (d) return d;
    }
    return this.fallback();
  }

  /** Phrase jamais vue dans la course : du niveau 7 fois sur 10, sinon d'un niveau précédent. */
  private drawSentence(): Draft | null {
    const free = SENTENCES.filter((s) => isSeen(s.level, this.level) && !this.seen.has(trioKey(s.verb, s.tense, s.person)));
    if (free.length === 0) return null;
    const own = free.filter((s) => s.level === this.level);
    const old = free.filter((s) => s.level !== this.level);
    const wantNew = this.random() < CONJ_NEW_SHARE;
    const list = (wantNew ? own : old).length > 0 ? (wantNew ? own : old) : free;
    return readyDraft(pick(list, this.random), this.level);
  }

  private tryDraw(wantNew: boolean): Draft | null {
    const [verb, tense] = this.drawVerbAndTense(wantNew);
    const persons = PERSON_PAIRS.map((pair) => pair.filter((p) => isAskable(verb, tense, p, this.level))).filter((pair) => pair.length > 0);
    if (persons.length === 0) return null;
    const person = pick(pick(persons, this.random), this.random);
    if (this.seen.has(trioKey(verb.infinitive, tense, person))) return null;
    if (this.level === 'ce2' && questionLabel(verb.infinitive, tense, person, this.level).length > CONJ_CE2_MAX_LENGTH) return null;
    const right = conjugate(verb, tense, person);
    if (right === null) return null;

    const classic: WrongAnswer[] = [];
    const same: WrongAnswer[] = [];
    const rest: WrongAnswer[] = [];
    const homophoneAllowed = this.level !== 'ce2' || this.homophones + 1 <= (this.count + 1) * CONJ_CE2_HOMOPHONE_MAX;
    for (const w of wrongAnswers(verb, tense, person, this.level)) {
      const homophone = soundsLike(w.text, right);
      if (homophone && !homophoneAllowed) continue;
      (w.recipe === 'R3' ? classic : homophone ? same : rest).push(w);
    }
    const wrong = [...classic, ...mixRecipes(same, this.random), ...mixRecipes(rest, this.random)].slice(0, this.answersCount - 1);
    if (wrong.length < this.answersCount - 1) return null;
    return { level: this.level, verb: verb.infinitive, tense, person, right, wrong, homophone: wrong.some((w) => soundsLike(w.text, right)) };
  }

  private drawVerbAndTense(wantNew: boolean): [Verb, ConjTense] {
    const r = this.random;
    const pools = POOLS[this.level];
    if (this.level === 'ce2') {
      if (this.count === 0) return [pick(FIRST_VERBS, r), 'present'];
      let x = r();
      let tense: ConjTense = 'present';
      for (const [t, share] of CONJ_CE2_TENSE_SHARE) {
        tense = t;
        x -= share;
        if (x < 0) break;
      }
      return [pick(pools.allVerbs, r), tense];
    }
    if (!wantNew) return [pick(pools.oldVerbs, r), pick(pools.oldTenses, r)];
    // Nouveauté : un temps du niveau ou un verbe du niveau, à parts égales.
    return r() < 0.5 ? [pick(pools.allVerbs, r), pick(pools.newTenses, r)] : [pick(pools.newVerbs, r), pick(pools.allTenses, r)];
  }

  /** Secours : question toute prête, de préférence jamais vue dans la course. */
  private fallback(): Draft {
    const all = this.level === 'ce2' ? READY_CE2 : SENTENCES.filter((s) => isSeen(s.level, this.level));
    const free = all.filter((s) => !this.seen.has(trioKey(s.verb, s.tense, s.person)));
    return readyDraft(pick(free.length > 0 ? free : all, this.random), this.level);
  }
}

/** `level` : niveau du joueur ; une phrase d'un niveau précédent prend les mots du sien. */
function readyDraft(q: ReadyQuestion, level: ConjLevel): Draft {
  const present = `${capitalize(tenseLabel('present', level))} :`;
  return {
    level: q.level,
    verb: q.verb,
    tense: q.tense,
    person: q.person,
    sentence: q.sentence,
    right: q.right,
    wrong: q.wrong.map(([text, hint]) => ({ text, recipe: 'ecrite', hint: hint.replace(/^Présent :/, present) })),
    homophone: q.wrong.some(([text]) => soundsLike(text, q.right)),
  };
}

/** Consigne d'une phrase : « (voter, futur) ». À l'impératif, la personne est précisée. */
function instructionOf(d: Draft, level: ConjLevel): string {
  const who = d.tense === 'imperatif' ? `, ${personLabel(d.tense, d.person)}` : '';
  return `(${d.verb}, ${tenseLabel(d.tense, level)}${who})`;
}
