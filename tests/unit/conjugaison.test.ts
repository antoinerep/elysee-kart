/**
 * Étape « Langue » du mode Conjugaison : tests 1 à 5 de docs/mode-conjugaison.md, §12.
 *
 * Les tables attendues ci-dessous viennent du document (§7), pas du générateur. Ne jamais les corriger pour faire
 * passer un test sans vérifier le français.
 */
// @ts-expect-error — pas de types Node dans le projet
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { acceptedForms, conjugate, isAskable, isSeen, withPronoun } from '../../src/conjugaison/conjugate';
import {
  CONJ_CE2_MAX_LENGTH, CONJ_RETRY_GAP, LaneBag, QuestionSource, wrongAnswers, type Outcome, type Question,
} from '../../src/conjugaison/questions';
import { READY_CE2, SENTENCES } from '../../src/conjugaison/sentences';
import {
  CLASSIC_MISTAKES, CONJ_LEVELS, CONJ_PERSONS, CONJ_TENSES, VERBS, tenseLabel, verbByName,
  type ConjLevel, type ConjPerson, type ConjTense,
} from '../../src/conjugaison/verbs';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
/** Questions tirées par niveau. `CONJ_TIRAGES=…` pour un essai plus long. */
const DRAWS = Number(env.CONJ_TIRAGES ?? 100_000);
/** Longueur d'une course simulée. */
const RACE = 15;

const SIX: readonly ConjPerson[] = ['je', 'tu', 'il', 'nous', 'vous', 'ils'];
const forms = (verb: string, tense: ConjTense, persons: readonly ConjPerson[] = SIX): string =>
  persons.map((p) => conjugate(verbByName(verb), tense, p)).join(', ');

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Tables du §7, écrites à la main ---------------------------------------------------------------------------------

const VERBS_BY_LEVEL: Record<ConjLevel, string> = {
  ce2: 'jouer, parler, chanter, danser, regarder, écouter, aimer, donner, gagner, rouler, chercher, trouver, inviter, voter, arriver, rester, être, avoir, aller, faire, dire, venir, pouvoir, voir, vouloir, prendre',
  cm: 'gouverner, proposer, discuter, décider, freiner, déraper, laisser, durer, oublier, étudier, négocier, manger, voyager, partager, avancer, annoncer, commencer, nettoyer, employer, appuyer, acheter, mener, appeler, jeter, créer, finir, choisir, réussir, réfléchir, applaudir, ralentir, unir, élargir, savoir, devoir, mettre, tenir, partir, sortir, courir, lire, écrire, boire, croire, connaître',
  college: 'recevoir, envoyer, vivre, suivre, battre, répondre, défendre, ouvrir, dormir, servir, naître, craindre, conduire, rire, valoir, élire, promettre',
  academie: 'convaincre, résoudre, acquérir, coudre, moudre, bouillir, accueillir, conclure, peindre, joindre, fuir, émouvoir',
};

/** Verbe, temps, personnes (toutes par défaut), formes attendues. */
const MODELS: readonly (readonly [string, ConjTense, string, (readonly ConjPerson[])?])[] = [
  ['gouverner', 'present', 'gouverne, gouvernes, gouverne, gouvernons, gouvernez, gouvernent'],
  ['gouverner', 'imparfait', 'gouvernais, gouvernais, gouvernait, gouvernions, gouverniez, gouvernaient'],
  ['gouverner', 'futur', 'gouvernerai, gouverneras, gouvernera, gouvernerons, gouvernerez, gouverneront'],
  ['gouverner', 'conditionnel', 'gouvernerais, gouvernerais, gouvernerait, gouvernerions, gouverneriez, gouverneraient'],
  ['gouverner', 'passeSimple', 'gouvernai, gouvernas, gouverna, gouvernâmes, gouvernâtes, gouvernèrent'],
  ['gouverner', 'subjonctif', 'gouverne, gouvernes, gouverne, gouvernions, gouverniez, gouvernent'],
  ['gouverner', 'subjonctifImparfait', 'gouvernât, gouvernassent', ['il', 'ils']],
  ['gouverner', 'imperatif', 'gouverne, gouvernons, gouvernez', ['tu', 'nous', 'vous']],
  ['finir', 'present', 'finis, finis, finit, finissons, finissez, finissent'],
  ['finir', 'imparfait', 'finissais, finissais, finissait, finissions, finissiez, finissaient'],
  ['finir', 'futur', 'finirai, finiras, finira, finirons, finirez, finiront'],
  ['finir', 'conditionnel', 'finirais, finirais, finirait, finirions, finiriez, finiraient'],
  ['finir', 'passeSimple', 'finis, finis, finit, finîmes, finîtes, finirent'],
  ['finir', 'subjonctif', 'finisse, finisses, finisse, finissions, finissiez, finissent'],
  ['finir', 'subjonctifImparfait', 'finît, finissent', ['il', 'ils']],
  ['finir', 'imperatif', 'finis, finissons, finissez', ['tu', 'nous', 'vous']],
  // Particularités du 1er groupe
  ['manger', 'present', 'mange, mangeons, mangent', ['je', 'nous', 'ils']],
  ['manger', 'imparfait', 'mangeais, mangions', ['je', 'nous']],
  ['manger', 'passeSimple', 'mangeai, mangea, mangeâmes, mangèrent', ['je', 'il', 'nous', 'ils']],
  ['manger', 'futur', 'mangerai', ['je']],
  ['avancer', 'present', 'avance, avançons, avancent', ['je', 'nous', 'ils']],
  ['avancer', 'imparfait', 'avançais, avancions', ['je', 'nous']],
  ['avancer', 'passeSimple', 'avançai, avança, avançâmes, avancèrent', ['je', 'il', 'nous', 'ils']],
  ['avancer', 'futur', 'avancerai', ['je']],
  ['nettoyer', 'present', 'nettoie, nettoies, nettoie, nettoyons, nettoyez, nettoient'],
  ['nettoyer', 'futur', 'nettoierai', ['je']],
  ['nettoyer', 'imparfait', 'nettoyions', ['nous']],
  ['appuyer', 'present', 'appuie, appuyons, appuient', ['je', 'nous', 'ils']],
  ['appuyer', 'futur', 'appuierai', ['je']],
  ['oublier', 'present', 'oublie, oublions', ['je', 'nous']],
  ['oublier', 'imparfait', 'oubliions, oubliiez', ['nous', 'vous']],
  ['oublier', 'subjonctif', 'oubliions, oubliiez', ['nous', 'vous']],
  ['oublier', 'futur', 'oublierai', ['je']],
  ['acheter', 'present', 'achète, achetons, achètent', ['je', 'nous', 'ils']],
  ['acheter', 'futur', 'achèterai', ['je']],
  ['mener', 'present', 'mène, menons, mènent', ['je', 'nous', 'ils']],
  ['mener', 'futur', 'mènerai', ['je']],
  ['appeler', 'present', 'appelle, appelons, appellent', ['je', 'nous', 'ils']],
  ['appeler', 'futur', 'appellerai', ['je']],
  ['jeter', 'present', 'jette, jetons, jettent', ['je', 'nous', 'ils']],
  ['jeter', 'futur', 'jetterai', ['je']],
  ['créer', 'present', 'crée, crées, crée, créons, créez, créent'],
  ['créer', 'imparfait', 'créais, créions', ['je', 'nous']],
  ['créer', 'futur', 'créerai', ['je']],
  ['créer', 'passeSimple', 'créai, créèrent', ['je', 'ils']],
  // §7.1 et contrôles de la liste A
  ['être', 'imparfait', 'étais, étais, était, étions, étiez, étaient'],
  ['avoir', 'imparfait', 'avais', ['je']],
  ['aller', 'imparfait', 'allais', ['je']],
  ['faire', 'imparfait', 'faisais', ['je']],
  ['dire', 'imparfait', 'disais', ['je']],
  ['venir', 'imparfait', 'venais', ['je']],
  ['pouvoir', 'imparfait', 'pouvais', ['je']],
  ['voir', 'imparfait', 'voyais, voyions', ['je', 'nous']],
  ['vouloir', 'imparfait', 'voulais', ['je']],
  ['prendre', 'imparfait', 'prenais', ['je']],
  ['voter', 'subjonctifImparfait', 'votât, votassent', ['il', 'ils']],
  ['être', 'subjonctifImparfait', 'fût, fussent', ['il', 'ils']],
  ['venir', 'subjonctifImparfait', 'vînt, vinssent', ['il', 'ils']],
  ['venir', 'passeSimple', 'vins, vins, vint, vînmes, vîntes, vinrent'],
  // §7.4, en entier
  ['être', 'subjonctif', 'sois, sois, soit, soyons, soyez, soient'],
  ['avoir', 'subjonctif', 'aie, aies, ait, ayons, ayez, aient'],
  ['aller', 'subjonctif', 'aille, ailles, aille, allions, alliez, aillent'],
  ['faire', 'subjonctif', 'fasse, fasses, fasse, fassions, fassiez, fassent'],
  ['pouvoir', 'subjonctif', 'puisse, puisses, puisse, puissions, puissiez, puissent'],
  ['savoir', 'subjonctif', 'sache, saches, sache, sachions, sachiez, sachent'],
  ['vouloir', 'subjonctif', 'veuille, veuilles, veuille, voulions, vouliez, veuillent'],
  ['valoir', 'subjonctif', 'vaille, vailles, vaille, valions, valiez, vaillent'],
  ['être', 'imperatif', 'sois, soyons, soyez', ['tu', 'nous', 'vous']],
  ['avoir', 'imperatif', 'aie, ayons, ayez', ['tu', 'nous', 'vous']],
  ['aller', 'imperatif', 'va, allons, allez', ['tu', 'nous', 'vous']],
  ['faire', 'imperatif', 'fais, faisons, faites', ['tu', 'nous', 'vous']],
  ['savoir', 'imperatif', 'sache, sachons, sachez', ['tu', 'nous', 'vous']],
  // Contrôles de la règle du subjonctif (il, nous, ils)
  ['venir', 'subjonctif', 'vienne, venions, viennent', ['il', 'nous', 'ils']],
  ['prendre', 'subjonctif', 'prenne, prenions, prennent', ['il', 'nous', 'ils']],
  ['boire', 'subjonctif', 'boive, buvions, boivent', ['il', 'nous', 'ils']],
  ['voir', 'subjonctif', 'voie, voyions, voient', ['il', 'nous', 'ils']],
  ['envoyer', 'subjonctif', 'envoie, envoyions, envoient', ['il', 'nous', 'ils']],
  ['recevoir', 'subjonctif', 'reçoive, recevions, reçoivent', ['il', 'nous', 'ils']],
  ['rire', 'subjonctif', 'rie, riions, rient', ['il', 'nous', 'ils']],
  ['acquérir', 'subjonctif', 'acquière, acquérions, acquièrent', ['il', 'nous', 'ils']],
  ['convaincre', 'subjonctif', 'convainque, convainquions, convainquent', ['il', 'nous', 'ils']],
  ['coudre', 'subjonctif', 'couse, cousions, cousent', ['il', 'nous', 'ils']],
  ['conclure', 'subjonctif', 'conclue, concluions, concluent', ['il', 'nous', 'ils']],
  // Temps composés et accord avec être
  ['voter', 'passeCompose', 'ai voté, as voté, a voté, avons voté, avez voté, ont voté'],
  ['voter', 'plusQueParfait', 'avais voté, avais voté, avait voté, avions voté, aviez voté, avaient voté'],
  ['voter', 'futurAnterieur', 'aurai voté, auras voté, aura voté, aurons voté, aurez voté, auront voté'],
  ['voter', 'conditionnelPasse', 'aurais voté, aurais voté, aurait voté, aurions voté, auriez voté, auraient voté'],
  ['aller', 'passeCompose', 'est allé, est allée, sont allés, sont allées', ['il', 'elle', 'ils', 'elles']],
  ['naître', 'plusQueParfait', 'était né, était née, étaient nés, étaient nées', ['il', 'elle', 'ils', 'elles']],
  ['partir', 'futurAnterieur', 'sera parti, sera partie, seront partis, seront parties', ['il', 'elle', 'ils', 'elles']],
  ['venir', 'conditionnelPasse', 'serait venu, serait venue, seraient venus, seraient venues', ['il', 'elle', 'ils', 'elles']],
];

/** §7.3 : verbe | présent | futur (je) | passé simple (je, ils) | participe. */
const IRREGULAR = `
être | suis, es, est, sommes, êtes, sont | serai | fus, furent | été
avoir | ai, as, a, avons, avez, ont | aurai | eus, eurent | eu
aller | vais, vas, va, allons, allez, vont | irai | allai, allèrent | allé
faire | fais, fais, fait, faisons, faites, font | ferai | fis, firent | fait
dire | dis, dis, dit, disons, dites, disent | dirai | dis, dirent | dit
venir | viens, viens, vient, venons, venez, viennent | viendrai | vins, vinrent | venu
pouvoir | peux, peux, peut, pouvons, pouvez, peuvent | pourrai | pus, purent | pu
voir | vois, vois, voit, voyons, voyez, voient | verrai | vis, virent | vu
vouloir | veux, veux, veut, voulons, voulez, veulent | voudrai | voulus, voulurent | voulu
prendre | prends, prends, prend, prenons, prenez, prennent | prendrai | pris, prirent | pris
savoir | sais, sais, sait, savons, savez, savent | saurai | sus, surent | su
devoir | dois, dois, doit, devons, devez, doivent | devrai | dus, durent | dû
mettre | mets, mets, met, mettons, mettez, mettent | mettrai | mis, mirent | mis
tenir | tiens, tiens, tient, tenons, tenez, tiennent | tiendrai | tins, tinrent | tenu
partir | pars, pars, part, partons, partez, partent | partirai | partis, partirent | parti
sortir | sors, sors, sort, sortons, sortez, sortent | sortirai | sortis, sortirent | sorti
courir | cours, cours, court, courons, courez, courent | courrai | courus, coururent | couru
lire | lis, lis, lit, lisons, lisez, lisent | lirai | lus, lurent | lu
écrire | écris, écris, écrit, écrivons, écrivez, écrivent | écrirai | écrivis, écrivirent | écrit
boire | bois, bois, boit, buvons, buvez, boivent | boirai | bus, burent | bu
croire | crois, crois, croit, croyons, croyez, croient | croirai | crus, crurent | cru
connaître | connais, connais, connaît, connaissons, connaissez, connaissent | connaîtrai | connus, connurent | connu
recevoir | reçois, reçois, reçoit, recevons, recevez, reçoivent | recevrai | reçus, reçurent | reçu
envoyer | envoie, envoies, envoie, envoyons, envoyez, envoient | enverrai | envoyai, envoyèrent | envoyé
vivre | vis, vis, vit, vivons, vivez, vivent | vivrai | vécus, vécurent | vécu
suivre | suis, suis, suit, suivons, suivez, suivent | suivrai | suivis, suivirent | suivi
battre | bats, bats, bat, battons, battez, battent | battrai | battis, battirent | battu
répondre | réponds, réponds, répond, répondons, répondez, répondent | répondrai | répondis, répondirent | répondu
défendre | défends, défends, défend, défendons, défendez, défendent | défendrai | défendis, défendirent | défendu
ouvrir | ouvre, ouvres, ouvre, ouvrons, ouvrez, ouvrent | ouvrirai | ouvris, ouvrirent | ouvert
dormir | dors, dors, dort, dormons, dormez, dorment | dormirai | dormis, dormirent | dormi
servir | sers, sers, sert, servons, servez, servent | servirai | servis, servirent | servi
naître | nais, nais, naît, naissons, naissez, naissent | naîtrai | naquis, naquirent | né
craindre | crains, crains, craint, craignons, craignez, craignent | craindrai | craignis, craignirent | craint
conduire | conduis, conduis, conduit, conduisons, conduisez, conduisent | conduirai | conduisis, conduisirent | conduit
rire | ris, ris, rit, rions, riez, rient | rirai | ris, rirent | ri
valoir | vaux, vaux, vaut, valons, valez, valent | vaudrai | valus, valurent | valu
élire | élis, élis, élit, élisons, élisez, élisent | élirai | élus, élurent | élu
promettre | promets, promets, promet, promettons, promettez, promettent | promettrai | promis, promirent | promis
convaincre | convaincs, convaincs, convainc, convainquons, convainquez, convainquent | convaincrai | convainquis, convainquirent | convaincu
résoudre | résous, résous, résout, résolvons, résolvez, résolvent | résoudrai | résolus, résolurent | résolu
acquérir | acquiers, acquiers, acquiert, acquérons, acquérez, acquièrent | acquerrai | acquis, acquirent | acquis
coudre | couds, couds, coud, cousons, cousez, cousent | coudrai | cousis, cousirent | cousu
moudre | mouds, mouds, moud, moulons, moulez, moulent | moudrai | moulus, moulurent | moulu
bouillir | bous, bous, bout, bouillons, bouillez, bouillent | bouillirai | bouillis, bouillirent | bouilli
accueillir | accueille, accueilles, accueille, accueillons, accueillez, accueillent | accueillerai | accueillis, accueillirent | accueilli
conclure | conclus, conclus, conclut, concluons, concluez, concluent | conclurai | conclus, conclurent | conclu
peindre | peins, peins, peint, peignons, peignez, peignent | peindrai | peignis, peignirent | peint
joindre | joins, joins, joint, joignons, joignez, joignent | joindrai | joignis, joignirent | joint
fuir | fuis, fuis, fuit, fuyons, fuyez, fuient | fuirai | fuis, fuirent | fui
émouvoir | émeus, émeus, émeut, émouvons, émouvez, émeuvent | émouvrai | émus, émurent | ému
`;

/** §7.5 : temps | bonne forme → fausse. Entre étoiles : celles du CE2. */
const MISTAKES = `
Présent | *vous faites → faisez* ; *vous dites → disez* ; *ils voient → voyent* ; *nous prenons → prendons* ; ils croient → croivent ; nous buvons → boivons ; il résout → résoud ; il peint → peind ; il craint → craind ; il joint → joind ; nous cousons → coudons ; nous moulons → moudons ; il convainc → convainct ; il conclut → conclue ; il bout → bouille ; il acquiert → acquérit
Futur | *j'irai → allerai* ; *je verrai → voirai* ; *il viendra → venira* ; *je pourrai → pourai* ; *nous voudrons → voulerons* ; il tiendra → tenira ; il courra → courira ; nous saurons → saverons ; j'enverrai → envoyerai ; il recevra → recevera ; il vivra → vivera ; il conclura → concluera ; il accueillera → accueillira ; il acquerra → acquérira ; il bouillira → bouera
Passé simple | ils prirent → prendirent ; il vécut → vivit ; il naquit → naissa ; ils conclurent → concluèrent ; il cousit → couda ; il résolut → résolva
Subjonctif présent | que je voie → voye ; que je sache → save ; qu'il soit → soye ; qu'il ait → aie ; que je fasse → faise ; que je puisse → peuve
Participe (temps composés) | *pris → prendu* ; ouvert → ouvri ; résolu → résoudu ; cousu → coudu ; vécu → vivu ; peint → peindu
`;
const MISTAKE_TENSE: Record<string, string> = {
  'Présent': 'present', 'Futur': 'futur', 'Passé simple': 'passeSimple', 'Subjonctif présent': 'subjonctif', 'Participe (temps composés)': 'participe',
};

// --- Fichier de référence --------------------------------------------------------------------------------------------

const REFERENCE = new URL('./conjugaison-reference.txt', import.meta.url);
const LEVEL_NAME: Record<ConjLevel, string> = { ce2: 'CE2', cm: 'CM1-CM2', college: 'Collège', academie: 'Académie' };
const HEADER = `Mode Conjugaison : fichier de référence, à relire par une personne (docs/mode-conjugaison.md, §12, test 1).

Une ligne par verbe et par temps, au niveau où des formes nouvelles sont demandées.
Entre crochets : personne jamais demandée à ce niveau (elle peut servir de fausse réponse).
Après « = » : variante juste aussi, jamais comptée comme une faute.
Ne pas corriger ce fichier pour faire passer un test : vérifier d'abord le français.
`;

function referenceLine(infinitive: string, tense: ConjTense, level: ConjLevel): string | null {
  const verb = verbByName(infinitive);
  const before = CONJ_LEVELS[CONJ_LEVELS.indexOf(level) - 1];
  const isNew = (p: ConjPerson): boolean => isAskable(verb, tense, p, level) && !(before && isAskable(verb, tense, p, before));
  if (!CONJ_PERSONS.some(isNew)) return null;
  const accord = conjugate(verb, tense, 'il') !== conjugate(verb, tense, 'elle');
  const persons = accord ? CONJ_PERSONS : SIX;
  const cells = persons.flatMap((p) => {
    const form = conjugate(verb, tense, p);
    if (form === null) return [];
    const text = [withPronoun(form, tense, p), ...acceptedForms(verb, tense, p).slice(1)].join(' = ');
    return [isAskable(verb, tense, p, level) ? text : `[${text}]`];
  });
  return `${infinitive} | ${tenseLabel(tense, level)} | ${cells.join(', ')}`;
}

function renderReference(): string {
  let out = HEADER;
  for (const level of CONJ_LEVELS) {
    out += `\n=== ${LEVEL_NAME[level]} ===\n`;
    for (const v of VERBS) {
      const lines = CONJ_TENSES.map((t) => referenceLine(v.infinitive, t, level)).filter((l) => l !== null);
      if (lines.length > 0) out += `\n${lines.join('\n')}\n`;
    }
  }
  return out;
}

// --- Formes interdites comme fausses réponses (§6.3) -----------------------------------------------------------------

function isForbidden(q: Question, text: string): boolean {
  if ((q.verb === 'connaître' || q.verb === 'naître') && /(^| )(con)?nait(re|r|$)/.test(text) && !text.includes('î')) return true; // orthographe de 1990
  if (q.verb === 'pouvoir' && text === 'puis') return true;
  if (/^veuill(ions|iez)$/.test(text)) return true;
  if (q.tense === 'conditionnelPasse' && /^(eu|fu)ss|^(eût|fût) /.test(text)) return true;
  // Accord du participe avec avoir, hors d'une phrase.
  return !q.sentence && /^(ai|as|a|avons|avez|ont|av|aur)\S* \S*(ée|ées|és|ies|ues)$/.test(text);
}

// ---------------------------------------------------------------------------------------------------------------------

describe('conjugaison : banque et règles (test 1)', () => {
  it('contient les verbes du §7.2 et du §7.3, au bon niveau', () => {
    for (const level of CONJ_LEVELS) {
      const expected = VERBS_BY_LEVEL[level].split(', ').sort();
      expect(VERBS.filter((v) => v.level === level).map((v) => v.infinitive).sort()).toEqual(expected);
    }
    expect(VERBS.filter((v) => v.level === 'ce2')).toHaveLength(26);
    expect(VERBS.filter((v) => v.group === 'irregulier')).toHaveLength(51);
    expect(new Set(VERBS.map((v) => v.infinitive)).size).toBe(VERBS.length);
  });

  it('donne les formes des modèles, des particularités et des exceptions', () => {
    for (const [verb, tense, expected, persons] of MODELS) expect(forms(verb, tense, persons), `${verb}, ${tense}`).toBe(expected);
  });

  it('donne les formes des 51 verbes irréguliers', () => {
    const lines = IRREGULAR.trim().split('\n');
    expect(lines).toHaveLength(51);
    for (const line of lines) {
      const [verb, present, futur, past, participle] = line.split(' | ');
      expect(forms(verb, 'present'), verb).toBe(present);
      expect(forms(verb, 'futur', ['je']), verb).toBe(futur);
      expect(forms(verb, 'passeSimple', ['je', 'ils']), verb).toBe(past);
      expect(verbByName(verb).participle, verb).toBe(participle);
    }
  });

  it('refuse les questions exclues', () => {
    const ask = (v: string, t: ConjTense, p: ConjPerson, l: ConjLevel = 'academie'): boolean => isAskable(verbByName(v), t, p, l);
    for (const v of ['vouloir', 'pouvoir', 'devoir', 'valoir', 'naître']) for (const p of CONJ_PERSONS) expect(ask(v, 'imperatif', p)).toBe(false);
    for (const t of ['passeCompose', 'plusQueParfait', 'futurAnterieur', 'conditionnelPasse'] as const) for (const p of CONJ_PERSONS) expect(ask('sortir', t, p)).toBe(false);
    expect(CONJ_PERSONS.filter((p) => ask('durer', 'present', p))).toEqual(['il', 'elle', 'ils', 'elles']);
    expect(CONJ_PERSONS.filter((p) => ask('aller', 'passeCompose', p))).toEqual(['il', 'elle', 'ils', 'elles']);
    expect(CONJ_PERSONS.filter((p) => ask('aller', 'passeCompose', p, 'ce2'))).toEqual(['il']);
    expect(CONJ_PERSONS.filter((p) => ask('voter', 'passeSimple', p, 'cm'))).toEqual(['il', 'elle', 'ils', 'elles']);
  });

  it('écrit les formes complètes, avec élision', () => {
    const full = (v: string, t: ConjTense, p: ConjPerson): string => withPronoun(conjugate(verbByName(v), t, p) ?? '', t, p);
    expect(full('jouer', 'futur', 'nous')).toBe('nous jouerons');
    expect(full('gagner', 'passeCompose', 'je')).toBe("j'ai gagné");
    expect(full('écouter', 'imparfait', 'je')).toBe("j'écoutais");
    expect(full('être', 'imparfait', 'je')).toBe("j'étais");
    expect(full('finir', 'subjonctif', 'il')).toBe("qu'il finisse");
    expect(full('finir', 'subjonctif', 'elles')).toBe("qu'elles finissent");
    expect(full('aller', 'subjonctif', 'je')).toBe("que j'aille");
    expect(full('voter', 'subjonctif', 'vous')).toBe('que vous votiez');
    expect(full('finir', 'subjonctifImparfait', 'il')).toBe("qu'il finît");
    expect(full('jouer', 'imperatif', 'tu')).toBe('joue');
  });

  it('admet les variantes du §6.3', () => {
    const ok = (v: string, t: ConjTense, p: ConjPerson): string[] => acceptedForms(verbByName(v), t, p);
    expect(ok('pouvoir', 'present', 'je')).toEqual(['peux', 'puis']);
    expect(ok('connaître', 'present', 'il')).toEqual(['connaît', 'connait']);
    expect(ok('naître', 'futur', 'il')).toEqual(['naîtra', 'naitra']);
    expect(ok('connaître', 'passeSimple', 'nous')).toEqual(['connûmes']);
    expect(ok('vouloir', 'subjonctif', 'nous')).toEqual(['voulions', 'veuillions']);
    expect(ok('vouloir', 'subjonctif', 'vous')).toEqual(['vouliez', 'veuilliez']);
    expect(ok('voter', 'conditionnelPasse', 'il')).toEqual(['aurait voté', 'eût voté']);
    expect(ok('aller', 'conditionnelPasse', 'elles')).toEqual(['seraient allées', 'fussent allées']);
  });

  it('est identique au fichier de référence', () => {
    const text = renderReference();
    // Après un ajout de verbe relu : CONJ_ECRIRE_REFERENCE=1 npx vitest run conjugaison, puis relire la différence.
    if (env.CONJ_ECRIRE_REFERENCE) writeFileSync(REFERENCE, text);
    expect(text).toBe(readFileSync(REFERENCE, 'utf8'));
  });
});

describe('conjugaison : fautes et phrases écrites (test 3)', () => {
  it('contient exactement les fautes classiques du §7.5, toutes fausses', () => {
    const bare = (s: string): string => s.replace(/^(que |qu')/, '').replace(/^(j'|(je|il|nous|vous|ils) )/, '');
    const expected = MISTAKES.trim().split('\n').flatMap((line) => {
      const [tense, list] = line.split(' | ');
      return list.split(' ; ').map((c) => {
        const [right, wrong] = c.replaceAll('*', '').split(' → ');
        return `${MISTAKE_TENSE[tense]} ${bare(right)} → ${wrong}${c.startsWith('*') ? ' (CE2)' : ''}`;
      });
    });
    expect(CLASSIC_MISTAKES.map((m) => `${m.tense} ${m.right} → ${m.wrong}${m.ce2 ? ' (CE2)' : ''}`)).toEqual(expected);

    for (const m of CLASSIC_MISTAKES) {
      const verb = verbByName(m.verb);
      if (m.tense === 'participe') {
        expect(verb.participle).toBe(m.right);
        const w = wrongAnswers(verb, 'passeCompose', 'il', m.ce2 ? 'ce2' : 'academie');
        expect(w[0]).toMatchObject({ text: `a ${m.wrong}`, recipe: 'R3' });
        continue;
      }
      const person = m.person as ConjPerson;
      expect(conjugate(verb, m.tense, person), m.wrong).toBe(m.right);
      expect(acceptedForms(verb, m.tense, person)).not.toContain(m.wrong);
      expect(wrongAnswers(verb, m.tense, person, m.ce2 ? 'ce2' : 'academie')[0]).toMatchObject({ text: m.wrong, recipe: 'R3' });
    }
  });

  it('a des questions toutes prêtes sûres', () => {
    expect(READY_CE2).toHaveLength(12);
    expect(SENTENCES).toHaveLength(18);
    for (const q of [...READY_CE2, ...SENTENCES]) {
      const verb = verbByName(q.verb);
      const accepted = acceptedForms(verb, q.tense, q.person);
      expect(isAskable(verb, q.tense, q.person, q.level), q.right).toBe(true);
      expect(accepted[0]).toBe(q.right.toLowerCase());
      expect(q.wrong).toHaveLength(q.level === 'ce2' ? 1 : 2);
      expect(new Set([q.right, ...q.wrong.map((w) => w[0])]).size).toBe(q.wrong.length + 1);
      for (const [text, hint] of q.wrong) {
        expect(accepted).not.toContain(text.toLowerCase());
        expect(hint).toMatch(/\.$/);
      }
      if (q.sentence) expect(q.sentence.split('___')).toHaveLength(2);
    }
  });
});

const CE2_TENSES: readonly ConjTense[] = ['present', 'futur', 'imparfait', 'passeCompose'];

describe.each(CONJ_LEVELS)('conjugaison : tirage %s (tests 2, 4 et 5)', (level) => {
  it(`${DRAWS} questions sans erreur`, () => {
    const lanes = level === 'ce2' ? 2 : 3;
    const laneCount = new Array<number>(lanes).fill(0);
    const errors: string[] = [];
    const tenses = new Map<ConjTense, number>();
    const checked = new Set<string>();
    const ce2Forms = new Map<string, Set<string>>();
    let sentences = 0;
    let homophones = 0;
    const seed = rng(2026 + CONJ_LEVELS.indexOf(level));

    for (let drawn = 0; drawn < DRAWS; ) {
      const source = new QuestionSource(level, rng(Math.floor(seed() * 2 ** 32)));
      const seen = new Set<string>();
      let a = -1;
      let b = -1;
      let raceHomophones = 0;
      for (let i = 0; i < RACE && drawn < DRAWS; i++, drawn++) {
        const q = source.next();
        const fail = (why: string): void => void errors.push(`${why} : ${JSON.stringify(q)}`);
        laneCount[q.correctLane]++;
        if (q.correctLane === a && a === b) fail('voie trois fois de suite');
        b = a;
        a = q.correctLane;
        tenses.set(q.tense, (tenses.get(q.tense) ?? 0) + 1);
        if (q.sentence) sentences++;
        if (q.homophone) raceHomophones++;
        if (level === 'ce2' && raceHomophones * 2 > i + 1) fail("trop de réponses qui se prononcent pareil");
        if (seen.has(q.label)) fail('question déjà vue');
        seen.add(q.label);
        if (level === 'ce2' && i === 0 && !(q.tense === 'present' && /^(être|avoir|(?!aller)\S+er)$/.test(q.verb))) fail('première question');

        // Une même question avec les mêmes réponses n'est vérifiée qu'une fois : l'ordre des voies n'y change rien.
        if (q.answers[q.correctLane]?.correct !== true) fail('voie de la bonne réponse');
        const key = `${q.label}|${q.sentence ?? ''}|${q.answers.map((x) => x.text).sort().join('|')}`;
        if (checked.has(key)) continue;
        checked.add(key);
        const verb = verbByName(q.verb);
        const texts = q.answers.map((x) => x.text);
        if (texts.length !== lanes) fail('nombre de réponses');
        if (new Set(texts).size !== lanes) fail('doublon');
        if (q.answers.filter((x) => q.accepted.includes(x.text)).length !== 1) fail('réponses justes');
        if (!isAskable(verb, q.tense, q.person, level)) fail('hors niveau');
        for (const x of q.answers) {
          if (x.correct) continue;
          if (acceptedForms(verb, q.tense, q.person).includes(x.text.toLowerCase())) fail('fausse réponse juste');
          if (isForbidden(q, x.text)) fail('forme interdite');
          if (!x.hint || !x.recipe || /undefined|null/.test(x.hint)) fail('aide');
        }
        if (level !== 'ce2') continue;
        if (!CE2_TENSES.includes(q.tense) || verb.level !== 'ce2' || q.sentence) fail('contenu CE2');
        if (q.label.length > CONJ_CE2_MAX_LENGTH) fail('trop long');
        let known = ce2Forms.get(q.verb);
        if (!known) {
          known = new Set(CE2_TENSES.flatMap((t) => CONJ_PERSONS.map((p) => conjugate(verb, t, p) ?? '')));
          ce2Forms.set(q.verb, known);
        }
        const wrong = q.answers[1 - q.correctLane];
        if ((wrong.recipe === 'R1' || wrong.recipe === 'R2') && !known.has(wrong.text)) fail("forme d'un autre temps");
      }
      homophones += raceHomophones;
    }

    expect(errors.slice(0, 5)).toEqual([]);
    for (const n of laneCount) expect(Math.abs(n / DRAWS - 1 / lanes)).toBeLessThan(0.02);
    if (level === 'ce2') {
      expect(sentences).toBe(0);
      expect(homophones / DRAWS).toBeLessThanOrEqual(0.5);
    } else expect(sentences / DRAWS).toBeGreaterThan(0.25);
    for (const t of CONJ_TENSES) expect(tenses.has(t), t).toBe(isSeen(verbLevelOfTense(t), level));
  });
});

/** Niveau de chaque temps, écrit ici d'après le §5. */
function verbLevelOfTense(t: ConjTense): ConjLevel {
  if (CE2_TENSES.includes(t)) return 'ce2';
  if (['imperatif', 'conditionnel', 'passeSimple'].includes(t)) return 'cm';
  return ['subjonctif', 'plusQueParfait'].includes(t) ? 'college' : 'academie';
}

describe('conjugaison : fausses réponses, toutes les questions possibles', () => {
  it('aucune fausse réponse juste ou interdite, presque toujours assez de choix', () => {
    const tooFew = new Set<string>();
    const errors: string[] = [];
    for (const level of CONJ_LEVELS)
      for (const v of VERBS)
        for (const tense of CONJ_TENSES)
          for (const person of CONJ_PERSONS) {
            if (!isAskable(v, tense, person, level)) continue;
            const wrong = wrongAnswers(v, tense, person, level);
            const name = `${level} ${v.infinitive} ${tense} ${person}`;
            if (wrong.length < (level === 'ce2' ? 1 : 2)) tooFew.add(`${v.infinitive} ${tense}`);
            const accepted = acceptedForms(v, tense, person);
            const q = { verb: v.infinitive, tense } as Question;
            for (const w of wrong) {
              if (accepted.includes(w.text) || isForbidden(q, w.text)) errors.push(`${name} : ${w.text}`);
            }
          }
    expect(errors).toEqual([]);
    // « qu'il dure » : deux personnes seulement et le même présent. La question est jetée, comme le veut le §6.1.
    expect([...tooFew]).toEqual(['durer subjonctif']);
  });
});

describe('conjugaison : déroulement', () => {
  const play = (level: ConjLevel, seed: number, n: number, outcome: (q: Question) => Outcome): Question[] => {
    const source = new QuestionSource(level, rng(seed));
    return Array.from({ length: n }, () => {
      const q = source.next();
      source.report(q, outcome(q));
      return q;
    });
  };

  it('donne la même suite pour la même graine', () => {
    for (const level of CONJ_LEVELS) {
      expect(play(level, 7, 30, () => 'ko')).toEqual(play(level, 7, 30, () => 'ko'));
      expect(play(level, 7, 10, () => 'ok')).not.toEqual(play(level, 8, 10, () => 'ok'));
    }
  });

  it('fait revenir une faute ou une abstention une seule fois, après au moins deux autres questions', () => {
    for (const level of CONJ_LEVELS)
      for (let seed = 0; seed < 50; seed++) {
        const list = play(level, seed, 40, (q) => (q.id % 3 === 0 ? 'ko' : q.id % 3 === 1 ? 'abstention' : 'ok'));
        const first = new Map<string, Question>();
        const back = new Set<string>();
        for (const q of list) {
          const key = q.label + (q.sentence ?? '');
          if (!q.retry) {
            expect(first.has(key)).toBe(false);
            first.set(key, q);
            continue;
          }
          const original = first.get(key) as Question;
          expect(original.id % 3).not.toBe(2);
          expect(back.has(key)).toBe(false);
          back.add(key);
          expect(q.id - original.id - 1).toBeGreaterThanOrEqual(CONJ_RETRY_GAP);
          expect(q.answers.map((x) => x.text).sort()).toEqual(original.answers.map((x) => x.text).sort());
        }
        expect(back.size).toBeGreaterThan(5);
      }
  });

  it("dit « présent » jusqu'au CM2, « présent de l'indicatif » ensuite, dans la question, la consigne et l'aide", () => {
    for (const level of CONJ_LEVELS) {
      const full = level === 'college' || level === 'academie';
      let courtes = 0;
      let phrases = 0;
      for (let seed = 0; seed < 40; seed++)
        for (const q of play(level, seed, 20, () => 'ok')) {
          for (const a of q.answers) if (a.hint?.startsWith('Présent')) expect(a.hint.startsWith("Présent de l'indicatif :"), a.hint).toBe(full);
          if (q.tense !== 'present') continue;
          expect(q.label.split(' · ')[1]).toBe(full ? "présent de l'indicatif" : 'présent');
          if (q.instruction === undefined) courtes++;
          else {
            phrases++;
            expect(q.instruction).toBe(`(${q.verb}, ${full ? "présent de l'indicatif" : 'présent'})`);
          }
        }
      expect(courtes).toBeGreaterThan(0);
      if (level !== 'ce2') expect(phrases).toBeGreaterThan(0);
    }
  });

  it('ne fait rien revenir sans faute', () => {
    expect(play('cm', 3, 40, () => 'ok').some((q) => q.retry)).toBe(false);
  });

  it('continue quand toutes les questions sont épuisées', () => {
    for (const level of CONJ_LEVELS) expect(play(level, 5, 3000, () => 'ok')).toHaveLength(3000);
  });

  it('garde un sac équilibré à 2 et 3 voies', () => {
    for (const n of [2, 3]) {
      const bag = new LaneBag(n, rng(11));
      for (let i = 0; i < 2000; i++) {
        const group = Array.from({ length: 2 * n }, () => bag.next()).sort();
        expect(group).toEqual(Array.from({ length: 2 * n }, (_, k) => k >> 1));
      }
    }
  });
});
