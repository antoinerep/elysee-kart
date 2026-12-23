/**
 * Questions toutes prêtes (docs/mode-conjugaison.md, §8), écrites en toutes lettres : le code ne les fabrique pas.
 * Elles servent aussi de secours quand le tirage échoue (§6.1). Toute nouvelle ligne demande une relecture.
 */
import type { ConjLevel, ConjPerson, ConjTense } from './verbs';

/** Fausse réponse et aide affichée au bilan. */
export type WrittenWrong = readonly [text: string, hint: string];

export interface ReadyQuestion {
  readonly level: ConjLevel;
  readonly verb: string;
  readonly tense: ConjTense;
  /** Personne du sujet : donne aussi la forme complète du résultat (« les urnes » → « elles partirent »). */
  readonly person: ConjPerson;
  /** Phrase à trou (`___`), absente au CE2. */
  readonly sentence?: string;
  readonly right: string;
  readonly wrong: readonly WrittenWrong[];
}

const WHO = "Regarde bien qui fait l'action.";
const IRREGULAR = 'Verbe irrégulier : à connaître par cœur.';
const PARTICIPLE = 'Après avoir ou être : participe passé.';
const NO_AGREEMENT = "Avec avoir, pas d'accord avec le sujet.";

/** §8.1 — CE2, deux réponses. */
export const READY_CE2: readonly ReadyQuestion[] = [
  { level: 'ce2', verb: 'être', tense: 'present', person: 'nous', right: 'sommes', wrong: [['êtes', WHO]] },
  { level: 'ce2', verb: 'avoir', tense: 'present', person: 'ils', right: 'ont', wrong: [['sont', '« Ils ont » : avoir. « Ils sont » : être.']] },
  { level: 'ce2', verb: 'jouer', tense: 'present', person: 'tu', right: 'joues', wrong: [['joue', WHO]] },
  { level: 'ce2', verb: 'voter', tense: 'present', person: 'ils', right: 'votent', wrong: [['vote', WHO]] },
  { level: 'ce2', verb: 'faire', tense: 'present', person: 'vous', right: 'faites', wrong: [['faisez', IRREGULAR]] },
  { level: 'ce2', verb: 'aller', tense: 'futur', person: 'je', right: 'irai', wrong: [['allerai', IRREGULAR]] },
  { level: 'ce2', verb: 'jouer', tense: 'futur', person: 'nous', right: 'jouerons', wrong: [['jouons', 'Présent : maintenant. Futur (-rons) : plus tard.']] },
  { level: 'ce2', verb: 'être', tense: 'futur', person: 'tu', right: 'seras', wrong: [['étais', 'Imparfait (-ais) : autrefois. Futur (-ras) : plus tard.']] },
  { level: 'ce2', verb: 'avoir', tense: 'imparfait', person: 'elle', right: 'avait', wrong: [['a', 'Présent : maintenant. Imparfait (-ait) : autrefois.']] },
  { level: 'ce2', verb: 'danser', tense: 'imparfait', person: 'ils', right: 'dansaient', wrong: [['dansait', WHO]] },
  { level: 'ce2', verb: 'gagner', tense: 'passeCompose', person: 'je', right: 'ai gagné', wrong: [['ai gagner', PARTICIPLE]] },
  { level: 'ce2', verb: 'aller', tense: 'passeCompose', person: 'il', right: 'est allé', wrong: [['a allé', 'Aller se conjugue avec être.']] },
];

/** §8.2 — phrases à trou, trois réponses. */
export const SENTENCES: readonly ReadyQuestion[] = [
  { level: 'cm', verb: 'chercher', tense: 'present', person: 'ils', sentence: 'Les ministres ___ leur cartable.', right: 'cherchent', wrong: [['cherche', WHO], ['cherches', WHO]] },
  { level: 'cm', verb: 'rouler', tense: 'imparfait', person: 'il', sentence: 'Autrefois, le député ___ à vélo.', right: 'roulait', wrong: [['roulais', WHO], ['roulaient', WHO]] },
  {
    level: 'cm', verb: 'voter', tense: 'futur', person: 'nous', sentence: 'Demain, nous ___ après le goûter.', right: 'voterons',
    wrong: [['votons', 'Présent : maintenant. Futur (-rons) : plus tard.'], ['voterions', 'Futur : -rons. Conditionnel : -rions.']],
  },
  { level: 'cm', verb: 'faire', tense: 'present', person: 'vous', sentence: 'Vous ___ encore un discours ?', right: 'faites', wrong: [['faisez', IRREGULAR], ['fait', WHO]] },
  { level: 'cm', verb: 'être', tense: 'imparfait', person: 'ils', sentence: 'Les micros ___ très fatigués.', right: 'étaient', wrong: [['était', WHO], ['étais', WHO]] },
  { level: 'cm', verb: 'durer', tense: 'passeCompose', person: 'elle', sentence: 'Hier, la réunion ___ onze heures.', right: 'a duré', wrong: [['a durer', PARTICIPLE], ['a durée', NO_AGREEMENT]] },
  {
    level: 'cm', verb: 'laisser', tense: 'imperatif', person: 'vous', sentence: '___ la parole à votre voisin !', right: 'Laissez',
    wrong: [['Laisser', "L'impératif se conjugue. L'infinitif, jamais."], ['Laissé', "À l'impératif avec vous : -ez."]],
  },
  {
    level: 'cm', verb: 'proposer', tense: 'conditionnel', person: 'je', sentence: 'Élu, je ___ une sieste nationale.', right: 'proposerais',
    wrong: [['proposerai', 'Futur : -rai. Conditionnel : -rais.'], ['proposerait', WHO]],
  },
  {
    level: 'cm', verb: 'arriver', tense: 'passeCompose', person: 'elles', sentence: 'Elles ___ en retard, en tracteur.', right: 'sont arrivées',
    wrong: [['sont arrivés', 'Avec être, on accorde avec le sujet.'], ['ont arrivé', 'Arriver se conjugue avec être.']],
  },
  {
    level: 'cm', verb: 'partir', tense: 'passeSimple', person: 'elles', sentence: 'Les urnes ___ aussitôt.', right: 'partirent',
    wrong: [['partir', "L'infinitif ne se conjugue pas."], ['partaient', 'Imparfait : -aient. Passé simple : -irent.']],
  },
  {
    level: 'college', verb: 'trouver', tense: 'subjonctif', person: 'nous', sentence: 'Il faut que nous ___ un compromis avant midi.', right: 'trouvions',
    wrong: [['trouvons', 'Après « il faut que » : subjonctif.'], ['trouverons', 'Après « il faut que » : subjonctif.']],
  },
  {
    level: 'college', verb: 'tenir', tense: 'subjonctif', person: 'il', sentence: 'Il faut que le rapport ___ sur dix pages.', right: 'tienne',
    wrong: [['tient', 'Après « il faut que » : subjonctif.'], ['tiendra', 'Après « il faut que » : subjonctif.']],
  },
  {
    level: 'college', verb: 'finir', tense: 'passeSimple', person: 'il', sentence: 'Le discours ___ tard et chacun applaudit.', right: 'finit',
    wrong: [['finis', WHO], ['finissait', 'Imparfait : -ait. Passé simple : -it.']],
  },
  {
    level: 'college', verb: 'oublier', tense: 'plusQueParfait', person: 'il', sentence: "L'huissier ___ les clés sur la tribune.", right: 'avait oublié',
    wrong: [['avait oublier', PARTICIPLE], ['avait oubliée', NO_AGREEMENT]],
  },
  { level: 'academie', verb: 'moudre', tense: 'present', person: 'tu', sentence: 'Tu ___ le café de la séance de nuit.', right: 'mouds', wrong: [['moud', WHO], ['moules', IRREGULAR]] },
  {
    level: 'academie', verb: 'résoudre', tense: 'futur', person: 'ils', sentence: 'Ils ___ la question avant le dessert.', right: 'résoudront',
    wrong: [['résoudraient', 'Futur : -ront. Conditionnel : -raient.'], ['résolveront', IRREGULAR]],
  },
  {
    level: 'academie', verb: 'lire', tense: 'futurAnterieur', person: 'vous', sentence: 'Quand vous ___ cette loi, il fera jour.', right: 'aurez lu',
    wrong: [['auriez lu', 'Futur antérieur : « aurez ». Conditionnel passé : « auriez ».'], ['avez lu', 'Futur antérieur : « aurez ». Passé composé : « avez ».']],
  },
  {
    level: 'academie', verb: 'finir', tense: 'subjonctifImparfait', person: 'elle', sentence: 'On craignait que la séance ne ___ jamais.', right: 'finît',
    wrong: [['finit', 'Subjonctif imparfait : -ît. Passé simple : -it.'], ['finisse', 'Subjonctif présent : finisse. Imparfait : finît.']],
  },
];
