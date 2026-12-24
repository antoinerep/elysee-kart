/**
 * Filtre de mots commun aux pseudos en ligne, aux noms de l'Atelier et aux avis (module pur, utilisé aussi par
 * `scripts/feedback-digest.mjs`). Deux listes :
 * - `INSULTS` : insultes et termes haineux, refusés partout ;
 * - `CRUDE` : gros mots simples, refusés dans les noms mais permis dans le texte d'un avis.
 * Comparaison sans accents ni majuscules, chiffres déguisés (« c0nn4rd »), lettres espacées (« s a l o p e ») ou
 * répétées (« meeerde »). `words` = mot entier (sinon « Véronique », « dispute », « salopette » seraient refusés) ;
 * `stems` = morceau de mot sans risque de confusion ; `phrases` = suite de mots.
 */
interface WordList {
  readonly words: readonly string[];
  readonly stems: readonly string[];
  readonly phrases: readonly string[];
}

export const INSULTS: WordList = {
  words: [
    // Insultes
    'salope', 'salopes', 'pute', 'putes', 'petasse', 'petasses', 'garce', 'garces', 'batard', 'batards', 'batarde',
    'fdp', 'ntm', 'tg', 'vtff', 'pedo', 'pedos', 'triso', 'trisos', 'mongol', 'mongols', 'gogol', 'gogols',
    // Homophobie
    'pd', 'pds', 'pede', 'pedes', 'tapette', 'tapettes', 'tafiole', 'tafioles', 'tarlouze', 'tarlouzes', 'gouine', 'gouines',
    // Racisme
    'negre', 'negres', 'negresse', 'negro', 'negros', 'bicot', 'bicots', 'youtre', 'youtres', 'niakoue', 'niakoues', 'boche', 'boches',
    // Anglais
    'cunt', 'cunts', 'slut', 'sluts', 'whore', 'whores', 'fag', 'fags', 'kys', 'twat', 'wanker', 'wankers', 'rapist',
    // Allemand
    'fotze', 'fotzen', 'hure', 'huren', 'nutte', 'nutten', 'neger', 'kanake', 'kanaken', 'spast', 'spasti', 'schlampe', 'schlampen', 'wixer',
  ],
  stems: [
    'connard', 'connass', 'encule', 'enfoir', 'salaud', 'pouffiass', 'grognasse', 'trouduc', 'violeur', 'pedophil', 'mongolien',
    'bougnoul', 'youpin', 'bamboula', 'chinetoque', 'nigger', 'nigga', 'faggot', 'bitch', 'asshole', 'motherfuck',
    'arschloch', 'hurensohn', 'wichser', 'schwuchtel', 'missgeburt',
  ],
  phrases: [
    'fils de pute', 'fille de pute', 'nique ta', 'niquez vos', 'ta gueule', 'vos gueules', 'va te faire foutre', 'va te faire voir', 'allez vous faire foutre',
    'suicide toi', 'trou du cul', 'gueule de con', 'heil hitler', 'sieg heil', 'mort aux juifs', 'mort aux arabes', 'mort aux noirs', 'mort aux gays', 'kill yourself', 'fick dich',
    ...['sale', 'sales'].flatMap((s) =>
      ['noir', 'noire', 'arabe', 'juif', 'juive', 'musulman', 'musulmane', 'rom', 'gitan', 'gitane', 'chinois', 'chinoise', 'blanc',
        'blanche', 'boche', 'gay', 'homo', 'lesbienne', 'trans', 'race'].flatMap((w) => [`${s} ${w}`, `${s} ${w}s`])),
  ],
};

export const CRUDE: WordList = {
  words: [
    'con', 'cons', 'conne', 'connes', 'connerie', 'conneries', 'cul', 'culs', 'bite', 'bites', 'teub', 'zob', 'chibre', 'chatte', 'chattes',
    'nichon', 'nichons', 'nique', 'niquer', 'niquez', 'suce', 'suceur', 'suceuse', 'branleur', 'branleurs', 'branlette',
    'branler', 'chier', 'chiant', 'chiotte', 'chiottes', 'pisse', 'foutre', 'saloperie', 'sexe', 'sex', 'viol', 'viols',
    'shit', 'shits', 'bullshit', 'dick', 'dicks', 'cock', 'cocks', 'ass', 'cum', 'pussy', 'porn', 'bastard', 'bastards',
    'fick', 'ficken', 'fickt', 'gefickt', 'arsch',
    // Extrémisme : jamais dans un nom, mais un avis peut en parler
    'nazi', 'nazis', 'neonazi', 'ss', 'kkk', 'daesh',
  ],
  stems: ['merde', 'putain', 'couille', 'porno', 'fuck', 'scheiss', 'hitler', 'terroris', 'jihadis'],
  phrases: ['white power'],
};

const LEET: Readonly<Record<string, string>> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i' };

/** Mots normalisés ; les lettres isolées qui se suivent forment un seul mot (« s a l o p e », « f.d.p »). */
function toWords(raw: string, leet: boolean): string[] {
  const base = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u200b-\u200d\ufeff]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/ß/g, 'ss');
  // Un nombre n'est jamais lu comme un mot (« Zoé 55 ») : il faut au moins deux vraies lettres à côté.
  const s = base
    .split(/\s+/)
    .map((w) => {
      const decode = leet && (w.match(/[a-z]/g) ?? []).length >= 2;
      return [...w].map((ch) => (/[a-z]/.test(ch) ? ch : ((decode ? LEET[ch] : undefined) ?? ' '))).join('');
    })
    .join(' ');
  const out: string[] = [];
  let single = '';
  for (const w of s.split(' ')) {
    if (w.length === 1) single += w;
    else if (w) {
      if (single) out.push(single);
      single = '';
      out.push(w);
    }
  }
  if (single) out.push(single);
  return out;
}

function hits(words: readonly string[], list: WordList): boolean {
  const line = ` ${words.join(' ')} `;
  return (
    words.some((w) => list.words.includes(w) || list.stems.some((s) => w.includes(s))) || list.phrases.some((p) => line.includes(` ${p} `))
  );
}

function matches(raw: string, lists: readonly WordList[]): boolean {
  for (const leet of [false, true]) {
    const words = toWords(raw, leet);
    // « meeerde » : trois lettres pareilles ou plus comptent pour une, puis pour deux (« connnnard »).
    for (const v of [words, words.map((w) => w.replace(/(.)\1{2,}/g, '$1')), words.map((w) => w.replace(/(.)\1{2,}/g, '$1$1'))])
      if (lists.some((l) => hits(v, l))) return true;
  }
  return false;
}

/** Pseudo ou nom de pilote à refuser : gros mot, insulte ou terme haineux. */
export function hasBadWord(name: string): boolean {
  return matches(name, [INSULTS, CRUDE]);
}

/** Texte à refuser : insulte ou terme haineux seulement (un simple gros mot passe). */
export function hasInsult(text: string): boolean {
  return matches(text, [INSULTS]);
}
