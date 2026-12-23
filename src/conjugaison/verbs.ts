/**
 * Banque de verbes du mode Conjugaison (docs/mode-conjugaison.md, §5 et §7.2 à 7.5).
 * Données seulement : les règles de conjugaison sont dans `conjugate.ts`.
 *
 * Toute forme ajoutée ici doit être relue en français, puis dans `tests/unit/conjugaison-reference.txt`.
 */

/** Niveaux, du plus simple au plus difficile. */
export const CONJ_LEVELS = ['ce2', 'cm', 'college', 'academie'] as const;
export type ConjLevel = (typeof CONJ_LEVELS)[number];

/** Temps, dans l'ordre où les niveaux les découvrent. */
export const CONJ_TENSES = [
  'present', 'futur', 'imparfait', 'passeCompose',
  'imperatif', 'conditionnel', 'passeSimple',
  'subjonctif', 'plusQueParfait',
  'futurAnterieur', 'conditionnelPasse', 'subjonctifImparfait',
] as const;
export type ConjTense = (typeof CONJ_TENSES)[number];

/** Noms des temps ; pour l'affichage, passer par `tenseLabel`. */
export const CONJ_TENSE_LABEL: Readonly<Record<ConjTense, string>> = {
  present: 'présent',
  futur: 'futur',
  imparfait: 'imparfait',
  passeCompose: 'passé composé',
  imperatif: 'impératif',
  conditionnel: 'conditionnel présent',
  passeSimple: 'passé simple',
  subjonctif: 'subjonctif présent',
  plusQueParfait: 'plus-que-parfait',
  futurAnterieur: 'futur antérieur',
  conditionnelPasse: 'conditionnel passé',
  subjonctifImparfait: 'subjonctif imparfait',
};

/** Nom du temps affiché à ce niveau. Le subjonctif présent s'apprend au collège : à partir de là, le présent dit son mode. */
export function tenseLabel(tense: ConjTense, level: ConjLevel): string {
  return tense === 'present' && (level === 'college' || level === 'academie') ? "présent de l'indicatif" : CONJ_TENSE_LABEL[tense];
}

/** Niveau où chaque temps apparaît (§5). */
export const CONJ_TENSE_LEVEL: Readonly<Record<ConjTense, ConjLevel>> = {
  present: 'ce2',
  futur: 'ce2',
  imparfait: 'ce2',
  passeCompose: 'ce2',
  imperatif: 'cm',
  conditionnel: 'cm',
  passeSimple: 'cm',
  subjonctif: 'college',
  plusQueParfait: 'college',
  futurAnterieur: 'academie',
  conditionnelPasse: 'academie',
  subjonctifImparfait: 'academie',
};

export const CONJ_PERSONS = ['je', 'tu', 'il', 'elle', 'nous', 'vous', 'ils', 'elles'] as const;
export type ConjPerson = (typeof CONJ_PERSONS)[number];

/** Six formes : je, tu, il/elle, nous, vous, ils/elles. */
export type Six = readonly [string, string, string, string, string, string];
/** Impératif : tu, nous, vous. */
export type Three = readonly [string, string, string];
/** Série du passé simple : votai, finis, voulus, vins. */
export type PastSeries = 'a' | 'i' | 'u' | 'in';

export interface Verb {
  readonly infinitive: string;
  readonly level: ConjLevel;
  /** `er` : 1er groupe ; `ir` : 2e groupe ; `irregulier` : le reste (aller compris). */
  readonly group: 'er' | 'ir' | 'irregulier';
  readonly auxiliary: 'avoir' | 'être';
  readonly present: Six;
  /** Radical du futur et du conditionnel, « r » compris : « jouer » + ai. */
  readonly futureStem: string;
  readonly pastSeries: PastSeries;
  readonly simplePast: Six;
  readonly participle: string;
  /** Subjonctif présent quand la règle ne suffit pas (§7.4). */
  readonly subjunctive?: Six;
  /** Impératif quand la règle ne suffit pas ; `null` : pas de question. */
  readonly imperative?: Three | null;
  /** Seulement il, elle, ils, elles (durer). */
  readonly thirdPersonOnly?: boolean;
  /** Deux auxiliaires possibles : aucun temps composé (sortir). */
  readonly noCompound?: boolean;
}

export const PAST_ENDINGS: Readonly<Record<PastSeries, Six>> = {
  a: ['ai', 'as', 'a', 'âmes', 'âtes', 'èrent'],
  i: ['is', 'is', 'it', 'îmes', 'îtes', 'irent'],
  u: ['us', 'us', 'ut', 'ûmes', 'ûtes', 'urent'],
  in: ['ins', 'ins', 'int', 'înmes', 'întes', 'inrent'],
};

const ETRE_VERBS: ReadonlySet<string> = new Set(['aller', 'venir', 'partir', 'naître', 'arriver', 'rester']);
const auxiliaryOf = (infinitive: string): Verb['auxiliary'] => (ETRE_VERBS.has(infinitive) ? 'être' : 'avoir');

function six(f: (i: number) => string): Six {
  return [f(0), f(1), f(2), f(3), f(4), f(5)];
}

/** Radical devant un « e » muet, pour les verbes qui changent sans que leur terminaison suffise à le dire. */
const MUTE_STEM: Readonly<Record<string, string>> = { acheter: 'achèt', mener: 'mèn', appeler: 'appell', jeter: 'jett' };

/** 1er groupe : verbe régulier et ses particularités d'écriture (-ger, -cer, -oyer, -uyer, è, consonne doublée). */
function er(infinitive: string, level: ConjLevel, extra: Partial<Verb> = {}): Verb {
  const stem = infinitive.slice(0, -2);
  const mute = MUTE_STEM[infinitive] ?? (/[ou]y$/.test(stem) ? `${stem.slice(0, -1)}i` : stem);
  const join = (ending: string): string => {
    if (/^[aâo]/.test(ending)) return stem.replace(/g$/, 'ge').replace(/c$/, 'ç') + ending;
    return (/^(e|es|ent)$/.test(ending) ? mute : stem) + ending;
  };
  const present: Six = ['e', 'es', 'e', 'ons', 'ez', 'ent'];
  return {
    infinitive,
    level,
    group: 'er',
    auxiliary: auxiliaryOf(infinitive),
    present: six((i) => join(present[i])),
    futureStem: `${mute}er`,
    pastSeries: 'a',
    simplePast: six((i) => join(PAST_ENDINGS.a[i])),
    participle: `${stem}é`,
    ...extra,
  };
}

/** 2e groupe : finir, finissons. */
function ir(infinitive: string, level: ConjLevel): Verb {
  const stem = infinitive.slice(0, -2);
  const present: Six = ['is', 'is', 'it', 'issons', 'issez', 'issent'];
  return {
    infinitive,
    level,
    group: 'ir',
    auxiliary: auxiliaryOf(infinitive),
    present: six((i) => stem + present[i]),
    futureStem: infinitive,
    pastSeries: 'i',
    simplePast: six((i) => stem + PAST_ENDINGS.i[i]),
    participle: `${stem}i`,
  };
}

/** Verbe irrégulier : présent en entier, radical du futur, radical et série du passé simple, participe. */
function irr(
  infinitive: string,
  level: ConjLevel,
  present: string,
  futureStem: string,
  pastStem: string,
  pastSeries: PastSeries,
  participle: string,
  extra: Partial<Verb> = {},
): Verb {
  const p = present.split(' ');
  return {
    infinitive,
    level,
    group: 'irregulier',
    auxiliary: auxiliaryOf(infinitive),
    present: six((i) => p[i]),
    futureStem,
    pastSeries,
    simplePast: six((i) => pastStem + PAST_ENDINGS[pastSeries][i]),
    participle,
    ...extra,
  };
}

const ER_CE2 = 'jouer parler chanter danser regarder écouter aimer donner gagner rouler chercher trouver inviter voter arriver rester';
const ER_CM_SIMPLE = 'gouverner proposer discuter décider freiner déraper laisser';
const ER_CM_SPECIAL =
  'oublier étudier négocier manger voyager partager avancer annoncer commencer nettoyer employer appuyer acheter mener appeler jeter créer';
const IR_CM = 'finir choisir réussir réfléchir applaudir ralentir unir élargir';

export const VERBS: readonly Verb[] = [
  // Liste A — CE2
  irr('être', 'ce2', 'suis es est sommes êtes sont', 'ser', 'f', 'u', 'été', {
    subjunctive: ['sois', 'sois', 'soit', 'soyons', 'soyez', 'soient'],
    imperative: ['sois', 'soyons', 'soyez'],
  }),
  irr('avoir', 'ce2', 'ai as a avons avez ont', 'aur', 'e', 'u', 'eu', {
    subjunctive: ['aie', 'aies', 'ait', 'ayons', 'ayez', 'aient'],
    imperative: ['aie', 'ayons', 'ayez'],
  }),
  irr('aller', 'ce2', 'vais vas va allons allez vont', 'ir', 'all', 'a', 'allé', {
    subjunctive: ['aille', 'ailles', 'aille', 'allions', 'alliez', 'aillent'],
    imperative: ['va', 'allons', 'allez'],
  }),
  irr('faire', 'ce2', 'fais fais fait faisons faites font', 'fer', 'f', 'i', 'fait', {
    subjunctive: ['fasse', 'fasses', 'fasse', 'fassions', 'fassiez', 'fassent'],
  }),
  irr('dire', 'ce2', 'dis dis dit disons dites disent', 'dir', 'd', 'i', 'dit'),
  irr('venir', 'ce2', 'viens viens vient venons venez viennent', 'viendr', 'v', 'in', 'venu'),
  irr('pouvoir', 'ce2', 'peux peux peut pouvons pouvez peuvent', 'pourr', 'p', 'u', 'pu', {
    subjunctive: ['puisse', 'puisses', 'puisse', 'puissions', 'puissiez', 'puissent'],
    imperative: null,
  }),
  irr('voir', 'ce2', 'vois vois voit voyons voyez voient', 'verr', 'v', 'i', 'vu'),
  irr('vouloir', 'ce2', 'veux veux veut voulons voulez veulent', 'voudr', 'voul', 'u', 'voulu', {
    subjunctive: ['veuille', 'veuilles', 'veuille', 'voulions', 'vouliez', 'veuillent'],
    imperative: null,
  }),
  irr('prendre', 'ce2', 'prends prends prend prenons prenez prennent', 'prendr', 'pr', 'i', 'pris'),
  ...ER_CE2.split(' ').map((v) => er(v, 'ce2')),

  // CM1-CM2 : reste du 1er groupe, 2e groupe, liste B
  ...ER_CM_SIMPLE.split(' ').map((v) => er(v, 'cm')),
  er('durer', 'cm', { thirdPersonOnly: true, imperative: null }),
  ...ER_CM_SPECIAL.split(' ').map((v) => er(v, 'cm')),
  ...IR_CM.split(' ').map((v) => ir(v, 'cm')),
  irr('savoir', 'cm', 'sais sais sait savons savez savent', 'saur', 's', 'u', 'su', {
    subjunctive: ['sache', 'saches', 'sache', 'sachions', 'sachiez', 'sachent'],
    imperative: ['sache', 'sachons', 'sachez'],
  }),
  irr('devoir', 'cm', 'dois dois doit devons devez doivent', 'devr', 'd', 'u', 'dû', { imperative: null }),
  irr('mettre', 'cm', 'mets mets met mettons mettez mettent', 'mettr', 'm', 'i', 'mis'),
  irr('tenir', 'cm', 'tiens tiens tient tenons tenez tiennent', 'tiendr', 't', 'in', 'tenu'),
  irr('partir', 'cm', 'pars pars part partons partez partent', 'partir', 'part', 'i', 'parti'),
  irr('sortir', 'cm', 'sors sors sort sortons sortez sortent', 'sortir', 'sort', 'i', 'sorti', { noCompound: true }),
  irr('courir', 'cm', 'cours cours court courons courez courent', 'courr', 'cour', 'u', 'couru'),
  irr('lire', 'cm', 'lis lis lit lisons lisez lisent', 'lir', 'l', 'u', 'lu'),
  irr('écrire', 'cm', 'écris écris écrit écrivons écrivez écrivent', 'écrir', 'écriv', 'i', 'écrit'),
  irr('boire', 'cm', 'bois bois boit buvons buvez boivent', 'boir', 'b', 'u', 'bu'),
  irr('croire', 'cm', 'crois crois croit croyons croyez croient', 'croir', 'cr', 'u', 'cru'),
  irr('connaître', 'cm', 'connais connais connaît connaissons connaissez connaissent', 'connaîtr', 'conn', 'u', 'connu'),

  // Liste C — Collège
  irr('recevoir', 'college', 'reçois reçois reçoit recevons recevez reçoivent', 'recevr', 'reç', 'u', 'reçu'),
  irr('envoyer', 'college', 'envoie envoies envoie envoyons envoyez envoient', 'enverr', 'envoy', 'a', 'envoyé'),
  irr('vivre', 'college', 'vis vis vit vivons vivez vivent', 'vivr', 'véc', 'u', 'vécu'),
  irr('suivre', 'college', 'suis suis suit suivons suivez suivent', 'suivr', 'suiv', 'i', 'suivi'),
  irr('battre', 'college', 'bats bats bat battons battez battent', 'battr', 'batt', 'i', 'battu'),
  irr('répondre', 'college', 'réponds réponds répond répondons répondez répondent', 'répondr', 'répond', 'i', 'répondu'),
  irr('défendre', 'college', 'défends défends défend défendons défendez défendent', 'défendr', 'défend', 'i', 'défendu'),
  irr('ouvrir', 'college', 'ouvre ouvres ouvre ouvrons ouvrez ouvrent', 'ouvrir', 'ouvr', 'i', 'ouvert'),
  irr('dormir', 'college', 'dors dors dort dormons dormez dorment', 'dormir', 'dorm', 'i', 'dormi'),
  irr('servir', 'college', 'sers sers sert servons servez servent', 'servir', 'serv', 'i', 'servi'),
  irr('naître', 'college', 'nais nais naît naissons naissez naissent', 'naîtr', 'naqu', 'i', 'né', { imperative: null }),
  irr('craindre', 'college', 'crains crains craint craignons craignez craignent', 'craindr', 'craign', 'i', 'craint'),
  irr('conduire', 'college', 'conduis conduis conduit conduisons conduisez conduisent', 'conduir', 'conduis', 'i', 'conduit'),
  irr('rire', 'college', 'ris ris rit rions riez rient', 'rir', 'r', 'i', 'ri'),
  irr('valoir', 'college', 'vaux vaux vaut valons valez valent', 'vaudr', 'val', 'u', 'valu', {
    subjunctive: ['vaille', 'vailles', 'vaille', 'valions', 'valiez', 'vaillent'],
    imperative: null,
  }),
  irr('élire', 'college', 'élis élis élit élisons élisez élisent', 'élir', 'él', 'u', 'élu'),
  irr('promettre', 'college', 'promets promets promet promettons promettez promettent', 'promettr', 'prom', 'i', 'promis'),

  // Liste D — Académie
  irr('convaincre', 'academie', 'convaincs convaincs convainc convainquons convainquez convainquent', 'convaincr', 'convainqu', 'i', 'convaincu'),
  irr('résoudre', 'academie', 'résous résous résout résolvons résolvez résolvent', 'résoudr', 'résol', 'u', 'résolu'),
  irr('acquérir', 'academie', 'acquiers acquiers acquiert acquérons acquérez acquièrent', 'acquerr', 'acqu', 'i', 'acquis'),
  irr('coudre', 'academie', 'couds couds coud cousons cousez cousent', 'coudr', 'cous', 'i', 'cousu'),
  irr('moudre', 'academie', 'mouds mouds moud moulons moulez moulent', 'moudr', 'moul', 'u', 'moulu'),
  irr('bouillir', 'academie', 'bous bous bout bouillons bouillez bouillent', 'bouillir', 'bouill', 'i', 'bouilli'),
  irr('accueillir', 'academie', 'accueille accueilles accueille accueillons accueillez accueillent', 'accueiller', 'accueill', 'i', 'accueilli'),
  irr('conclure', 'academie', 'conclus conclus conclut concluons concluez concluent', 'conclur', 'concl', 'u', 'conclu'),
  irr('peindre', 'academie', 'peins peins peint peignons peignez peignent', 'peindr', 'peign', 'i', 'peint'),
  irr('joindre', 'academie', 'joins joins joint joignons joignez joignent', 'joindr', 'joign', 'i', 'joint'),
  irr('fuir', 'academie', 'fuis fuis fuit fuyons fuyez fuient', 'fuir', 'fu', 'i', 'fui'),
  irr('émouvoir', 'academie', 'émeus émeus émeut émouvons émouvez émeuvent', 'émouvr', 'ém', 'u', 'ému'),
];

const BY_NAME: ReadonlyMap<string, Verb> = new Map(VERBS.map((v) => [v.infinitive, v]));

export function verbByName(infinitive: string): Verb {
  const v = BY_NAME.get(infinitive);
  if (!v) throw new Error(`Verbe absent de la banque : ${infinitive}`);
  return v;
}

/** Faute classique (R3), écrite à la main (§7.5). */
export interface ClassicMistake {
  readonly verb: string;
  /** `participe` : vaut pour tous les temps composés. */
  readonly tense: ConjTense | 'participe';
  /** Absent pour un participe. `il` vaut aussi pour elle, `ils` pour elles. */
  readonly person?: 'je' | 'il' | 'nous' | 'vous' | 'ils';
  readonly right: string;
  readonly wrong: string;
  /** Utilisable dès le CE2. */
  readonly ce2?: boolean;
}

export const CLASSIC_MISTAKES: readonly ClassicMistake[] = [
  { verb: 'faire', tense: 'present', person: 'vous', right: 'faites', wrong: 'faisez', ce2: true },
  { verb: 'dire', tense: 'present', person: 'vous', right: 'dites', wrong: 'disez', ce2: true },
  { verb: 'voir', tense: 'present', person: 'ils', right: 'voient', wrong: 'voyent', ce2: true },
  { verb: 'prendre', tense: 'present', person: 'nous', right: 'prenons', wrong: 'prendons', ce2: true },
  { verb: 'croire', tense: 'present', person: 'ils', right: 'croient', wrong: 'croivent' },
  { verb: 'boire', tense: 'present', person: 'nous', right: 'buvons', wrong: 'boivons' },
  { verb: 'résoudre', tense: 'present', person: 'il', right: 'résout', wrong: 'résoud' },
  { verb: 'peindre', tense: 'present', person: 'il', right: 'peint', wrong: 'peind' },
  { verb: 'craindre', tense: 'present', person: 'il', right: 'craint', wrong: 'craind' },
  { verb: 'joindre', tense: 'present', person: 'il', right: 'joint', wrong: 'joind' },
  { verb: 'coudre', tense: 'present', person: 'nous', right: 'cousons', wrong: 'coudons' },
  { verb: 'moudre', tense: 'present', person: 'nous', right: 'moulons', wrong: 'moudons' },
  { verb: 'convaincre', tense: 'present', person: 'il', right: 'convainc', wrong: 'convainct' },
  { verb: 'conclure', tense: 'present', person: 'il', right: 'conclut', wrong: 'conclue' },
  { verb: 'bouillir', tense: 'present', person: 'il', right: 'bout', wrong: 'bouille' },
  { verb: 'acquérir', tense: 'present', person: 'il', right: 'acquiert', wrong: 'acquérit' },

  { verb: 'aller', tense: 'futur', person: 'je', right: 'irai', wrong: 'allerai', ce2: true },
  { verb: 'voir', tense: 'futur', person: 'je', right: 'verrai', wrong: 'voirai', ce2: true },
  { verb: 'venir', tense: 'futur', person: 'il', right: 'viendra', wrong: 'venira', ce2: true },
  { verb: 'pouvoir', tense: 'futur', person: 'je', right: 'pourrai', wrong: 'pourai', ce2: true },
  { verb: 'vouloir', tense: 'futur', person: 'nous', right: 'voudrons', wrong: 'voulerons', ce2: true },
  { verb: 'tenir', tense: 'futur', person: 'il', right: 'tiendra', wrong: 'tenira' },
  { verb: 'courir', tense: 'futur', person: 'il', right: 'courra', wrong: 'courira' },
  { verb: 'savoir', tense: 'futur', person: 'nous', right: 'saurons', wrong: 'saverons' },
  { verb: 'envoyer', tense: 'futur', person: 'je', right: 'enverrai', wrong: 'envoyerai' },
  { verb: 'recevoir', tense: 'futur', person: 'il', right: 'recevra', wrong: 'recevera' },
  { verb: 'vivre', tense: 'futur', person: 'il', right: 'vivra', wrong: 'vivera' },
  { verb: 'conclure', tense: 'futur', person: 'il', right: 'conclura', wrong: 'concluera' },
  { verb: 'accueillir', tense: 'futur', person: 'il', right: 'accueillera', wrong: 'accueillira' },
  { verb: 'acquérir', tense: 'futur', person: 'il', right: 'acquerra', wrong: 'acquérira' },
  { verb: 'bouillir', tense: 'futur', person: 'il', right: 'bouillira', wrong: 'bouera' },

  { verb: 'prendre', tense: 'passeSimple', person: 'ils', right: 'prirent', wrong: 'prendirent' },
  { verb: 'vivre', tense: 'passeSimple', person: 'il', right: 'vécut', wrong: 'vivit' },
  { verb: 'naître', tense: 'passeSimple', person: 'il', right: 'naquit', wrong: 'naissa' },
  { verb: 'conclure', tense: 'passeSimple', person: 'ils', right: 'conclurent', wrong: 'concluèrent' },
  { verb: 'coudre', tense: 'passeSimple', person: 'il', right: 'cousit', wrong: 'couda' },
  { verb: 'résoudre', tense: 'passeSimple', person: 'il', right: 'résolut', wrong: 'résolva' },

  { verb: 'voir', tense: 'subjonctif', person: 'je', right: 'voie', wrong: 'voye' },
  { verb: 'savoir', tense: 'subjonctif', person: 'je', right: 'sache', wrong: 'save' },
  { verb: 'être', tense: 'subjonctif', person: 'il', right: 'soit', wrong: 'soye' },
  { verb: 'avoir', tense: 'subjonctif', person: 'il', right: 'ait', wrong: 'aie' },
  { verb: 'faire', tense: 'subjonctif', person: 'je', right: 'fasse', wrong: 'faise' },
  { verb: 'pouvoir', tense: 'subjonctif', person: 'je', right: 'puisse', wrong: 'peuve' },

  { verb: 'prendre', tense: 'participe', right: 'pris', wrong: 'prendu', ce2: true },
  { verb: 'ouvrir', tense: 'participe', right: 'ouvert', wrong: 'ouvri' },
  { verb: 'résoudre', tense: 'participe', right: 'résolu', wrong: 'résoudu' },
  { verb: 'coudre', tense: 'participe', right: 'cousu', wrong: 'coudu' },
  { verb: 'vivre', tense: 'participe', right: 'vécu', wrong: 'vivu' },
  { verb: 'peindre', tense: 'participe', right: 'peint', wrong: 'peindu' },
];
