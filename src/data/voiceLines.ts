/**
 * Répliques vocales des pilotes + annonceur (lues par src/audio/Voice.ts).
 *
 * FORMAT (simple, à fusionner avec docs/voice-lines.md) :
 *   - une entrée par id de pilote (= CharacterDef.id) ; 4 moments, chacun un tableau de phrases courtes (≤ 90 car.) :
 *       signature : RÉPLIQUE DE POUVOIR — quand le pilote déclenche son pouvoir → NOM DU POUVOIR + CE QU'IL FAIT
 *                   (lisibilité, demande du PO) ;
 *       overtake  : petite phrase — il double / gagne une place ;
 *       hit       : petite phrase — il touche un rival avec un objet ou son pouvoir ;
 *       win       : petite phrase — il gagne la course ;
 *       hurt      : (optionnel) petite phrase — il SE FAIT toucher par un objet ou un pouvoir.
 *       start     : (optionnel) petite phrase — au feu vert (joueur, sinon un bot proche).
 *   - `lang` (optionnel) : langue d'une phrase précise (clé = texte exact). Défaut = VOICE_PROFILES[id].lang.
 *   - `subtitles` (optionnel) : sous-titre français d'une phrase dite dans une autre langue (clé = texte exact).
 * Une phrase est tirée au hasard dans le tableau (jamais deux fois de suite la même, sauf `favourite`).
 *
 * Règles : satire bon enfant, jamais haineux ; citations réelles uniquement si vérifiées (statut V de
 * docs/voice-lines.md) ; le reste = petites phrases de jeu inventées, jamais présentées comme des citations.
 * Les voix sont des synthèses parodiques (Web Speech / babillage), pas de vraies voix.
 */

export type VoiceLang = 'fr-FR' | 'de-DE' | 'en-US';
export type VoiceKind = 'signature' | 'overtake' | 'hit' | 'win' | 'hurt' | 'start';

export interface CharacterVoiceLines {
  signature: string[];
  overtake: string[];
  hit: string[];
  win: string[];
  /** Optionnel : il se fait toucher (seuls quelques pilotes en ont). */
  hurt?: string[];
  /** Optionnel : au feu vert. */
  start?: string[];
  /** Optionnel : part (0..1) des tirages donnée à la PREMIÈRE phrase d'un moment ; elle peut alors se répéter. */
  favourite?: Partial<Record<VoiceKind, number>>;
  /** Réplique propre à un rival (identifiant → phrase), dite une fois par course quand il le double. Blagues de jeu, ou citation de `VERIFIED_QUOTES` adressée à ce rival. */
  versus?: Readonly<Record<string, string>>;
  lang?: Record<string, VoiceLang>;
  subtitles?: Record<string, string>;
}

/**
 * Citations réelles VÉRIFIÉES reprises mot pour mot dans les répliques (source unique :
 * docs/research-attal-riner.md, et docs/research-pilotes-2.md pour les pilotes du lot 1 et docs/research-ecologistes.md pour Tondelier et Joly, niveau [L] seulement ;
 * docs/pilotes-4.md pour le lot 4 et docs/pilotes-6.md pour le lot 6, dont les citations restent à relire à la source).
 * Une citation coupée finit (ou commence) par « … » dans la réplique, à la fin d'un groupe de mots. `quote` = texte exact du document (casse et apostrophes du doc) ; la réplique
 * peut seulement capitaliser la 1re lettre, utiliser l'apostrophe typographique et ajouter une ponctuation finale.
 * Tout le reste des répliques est inventé (blagues de jeu), jamais présenté comme citation.
 */
export interface VerifiedQuote {
  speaker: string;
  quote: string;
  date: string;
  source: string;
}

export const VERIFIED_QUOTES: readonly VerifiedQuote[] = [
  {
    speaker: 'attal',
    quote: "c'est d'aller partout où sont les Français pour échanger avec eux très directement.",
    date: '2026-09-23',
    source: 'L’Essentiel, 23/09/2026 (opération « 1 000 bistrots »)',
  },
  {
    speaker: 'riner',
    quote: 'le monde, il est méchant, le monde, il est dangereux',
    date: '2026-11-29',
    source: '20 Heures de France 2, 29/11/2026 (L’Essentiel 30/11/2026, HuffPost/Yahoo)',
  },
  {
    speaker: 'riner',
    quote: "ma première des guerres, ça sera de m'occuper des Français",
    date: '2026-11-29',
    source: '20 Heures de France 2, 29/11/2026 (L’Essentiel 30/11/2026)',
  },
  {
    speaker: 'riner',
    quote: 'Moi je vais rester avec un langage clair, simple',
    date: '2026-11-29',
    source: '20 Heures de France 2, 29/11/2026 (HuffPost/Yahoo)',
  },
  // Lot 1 des anciens et invités : docs/research-pilotes-2.md.
  { speaker: 'hollande', quote: 'Moi, président de la République', date: '2012-05-02', source: 'Débat du second tour, 2/05/2012 (Wikiquote)' },
  { speaker: 'hollande', quote: 'Oui, cela va mieux.', date: '2016-04-14', source: 'France 2, 14/04/2016 (transcription elysee.fr)' },
  { speaker: 'hollande', quote: "Cet adversaire, c'est le monde de la finance.", date: '2012-01-22', source: 'Meeting du Bourget, 22/01/2012 (Wikiquote)' },
  { speaker: 'hollande', quote: 'Je n\'aurais pas dû dire "président normal"', date: '2018-10-14', source: 'Rendez-vous de l’Histoire de Blois, 14/10/2018 (Public Sénat)' },
  { speaker: 'hollande', quote: "C'est le rêve français que je veux réenchanter", date: '2011-10-16', source: 'Siège du PS, 16/10/2011 (Wikiquote)' },
  { speaker: 'poutou', quote: 'Ce t-shirt, je le mets tout le temps.', date: '2017-04', source: 'Sud Radio, avril 2017' },
  { speaker: 'poutou', quote: "On est un peu déçus mais on savait qu'on n'allait pas voler haut", date: '2022-04-10', source: 'ICI, 10/04/2022, soir du premier tour' },
  { speaker: 'poutou', quote: 'Si les élections suffisaient, cela se saurait.', date: '2019-03-18', source: 'La Provence, 18/03/2019 (Wikiquote)' },
  { speaker: 'boutin', quote: 'Quand on me cherche, on me trouve', date: '2011', source: 'Europe 1, 2011, parrainages (La Libre)' },
  { speaker: 'boutin', quote: "J'ai fait ce qui me tenait à cœur pour loger les gens", date: '2017-10', source: 'Public Sénat, octobre 2017' },
  { speaker: 'lassalle', quote: 'Je suis le candidat qui connaît mieux la France dans ses plis et ses replis', date: '2017-04-10', source: 'franceinfo, 10/04/2017' },
  { speaker: 'lassalle', quote: 'Je vais les attaquer au Tourmalet', date: '2017-04-10', source: 'franceinfo, 10/04/2017 (métaphore cycliste)' },
  { speaker: 'lassalle', quote: "j'ai eu la certitude que je serai le prochain président", date: '2017-04-10', source: 'franceinfo, 10/04/2017' },
  { speaker: 'cheminade', quote: 'Je suis vraiment le candidat hors-système !', date: '2017', source: 'Europe 1, 2017' },
  { speaker: 'cheminade', quote: 'Mes idées leur faisaient peur, pas moi.', date: '2016-04-04', source: 'France 2, 4/04/2016 (franceinfo)' },
  { speaker: 'cheminade', quote: 'Ça porte bonheur !', date: '2017-04-11', source: 'Villefontaine, 11/04/2017 (franceinfo)' },
  { speaker: 'cheminade', quote: 'Nous avons entrouvert une porte', date: '2017-04-23', source: 'Soir du premier tour, 23/04/2017 (franceinfo)' },
  { speaker: 'washington', quote: 'To be prepared for war is one of the most effectual means of preserving peace.', date: '1790-01-08', source: 'Premier message annuel, 8/01/1790 (Avalon Project, Yale)' },
  { speaker: 'washington', quote: 'Knowledge is in every country the surest basis of publick happiness.', date: '1790-01-08', source: 'Premier message annuel, 8/01/1790 (Avalon Project, Yale)' },
  { speaker: 'washington', quote: 'It is our true policy to steer clear of permanent alliances', date: '1796', source: 'Discours d’adieu, 1796 (Avalon Project, Yale)' },
  { speaker: 'washington', quote: 'Observe good faith and justice towards all nations', date: '1796', source: 'Discours d’adieu, 1796 (Avalon Project, Yale)' },
  // Écologistes : docs/research-ecologistes.md, niveau [L].
  {
    speaker: 'tondelier',
    quote: "Au milieu des vestes sombres, on ne voyait que moi",
    date: '2024-07-11',
    source: 'La Libre, 11/07/2024',
  },
  {
    speaker: 'tondelier',
    quote: "J'en ai encore sous la pédale, sachez le !",
    date: '2024-07-18',
    source: 'Society n° 236, 18/07/2024, p. 20 (via Wikiquote, graphie de la source)',
  },
  {
    speaker: 'tondelier',
    quote: "Ensemble, nous pouvons gagner",
    date: '2026-12-15',
    source: 'Sud Radio, meeting de Lille, 15/12/2026',
  },
  {
    speaker: 'joly',
    quote: "Préparez vous à tenir bon",
    date: '2012-04-18',
    source: 'Le Sauvage, discours du 18/04/2012 (graphie de la source)',
  },
  {
    speaker: 'joly',
    quote: "la douceur n'est pas une qualité présidentielle",
    date: '2011-08-21',
    source: 'France 24 / AFP, 21/08/2011 (fragment)',
  },
  {
    speaker: 'joly',
    quote: "Mon sens éthique est plus développé que mon sens tactique, je le concède.",
    date: '2012-04-18',
    source: 'Le Sauvage, discours du 18/04/2012',
  },
  {
    speaker: 'joly',
    quote: "Je ne suis que la petite voix de la raison.",
    date: '2012-03-28',
    source: 'Meeting de Bordeaux, 28/03/2012 (archives EELV)',
  },
  // Lot 4 : docs/pilotes-4.md. Relevées par extraction automatique des pages citées, à relire à la source.
  { speaker: 'bove', quote: 'Il se passe quelque chose.', date: '2015-09-20', source: 'Blog politique de France 3 Midi-Pyrénées, 20/09/2015' },
  { speaker: 'bove', quote: 'J’ai le sentiment que c’est réussi.', date: '2015-09-20', source: 'Blog politique de France 3 Midi-Pyrénées, 20/09/2015' },
  { speaker: 'bove', quote: 'Le mouvement n’a plus de boussole.', date: '2015-09-20', source: 'Blog politique de France 3 Midi-Pyrénées, 20/09/2015' },
  { speaker: 'bove', quote: 'Pour moi les choses sont simples et claires.', date: '2015-09-20', source: 'Blog politique de France 3 Midi-Pyrénées, 20/09/2015' },
  { speaker: 'bove', quote: 'Oui, épuisé, mais je suis heureux.', date: '2007-03-22', source: 'Politis, 22/03/2007' },
  { speaker: 'besancenot', quote: 'Notre campagne commence aujourd’hui.', date: '2001-06-24', source: 'Conférence de presse, 24/06/2001 (marxists.org)' },
  { speaker: 'besancenot', quote: 'Alors oui, nous sommes motivés pour défendre ce projet et cette politique.', date: '2001-06-24', source: 'Conférence de presse, 24/06/2001 (marxists.org)' },
  { speaker: 'besancenot', quote: 'Notre politique, c’est une autre répartition des richesses.', date: '2001-06-24', source: 'Conférence de presse, 24/06/2001 (marxists.org)' },
  { speaker: 'besancenot', quote: 'nos vies valent toujours plus que leurs profits.', date: '2007-03-29', source: 'Politis, 29/03/2007 (début de phrase coupé)' },
  { speaker: 'besancenot', quote: 'Oui, la période est grave et inquiétante.', date: '2023-08-30', source: 'Politis, 30/08/2023' },
  { speaker: 'laguiller', quote: 'Travailleuses, travailleurs', date: '1999-06-06', source: 'Discours au Zénith, 6/06/1999 (lutte-ouvriere.org)' },
  { speaker: 'laguiller', quote: 'Tout a passé très très vite !', date: '2020-09-15', source: 'franceinfo, 15/09/2020' },
  { speaker: 'laguiller', quote: 'Eh bien oui, c\'est ce pouvoir-là qu\'il faut ôter au patronat !', date: '1999-06-06', source: 'Discours au Zénith, 6/06/1999 (lutte-ouvriere.org)' },
  { speaker: 'laguiller', quote: 'On nous dit que nous vivons en démocratie.', date: '1999-06-06', source: 'Discours au Zénith, 6/06/1999 (lutte-ouvriere.org)' },
  { speaker: 'laguiller', quote: 'Ce n\'est pas négociable.', date: '2001-06-03', source: 'Débat à la fête de LO, 3/06/2001 (marxists.org)' },
  { speaker: 'cope', quote: 'je crois bien plus à l\'incitation à l\'achat de véhicules propres', date: '2007-10-03', source: 'Assemblée nationale, 3/10/2007 (via Wikiquote)' },
  { speaker: 'cope', quote: 'Personne n\'a de solution miracle', date: '2026-05-11', source: 'LCP, 11/05/2026' },
  { speaker: 'hue', quote: 'C\'est un choix raisonnable, c\'est un choix sérieux.', date: '2017-03-13', source: 'Public Sénat, 13/03/2017' },
  { speaker: 'hue', quote: 'le Parti communiste a changé, il change et il va encore changer', date: '1995', source: 'Réunions publiques de 1995 (via la Fondation Jean-Jaurès, jour inconnu)' },
  { speaker: 'hue', quote: 'Il ne faut pas tomber dans ce piège.', date: '2009-11-16', source: 'Public Sénat, 16/11/2009' },
  { speaker: 'hue', quote: 'Je suis communiste autrement.', date: '2009-11-16', source: 'Public Sénat, 16/11/2009' },
  { speaker: 'taubira', quote: 'Il y a une urgence.', date: '2022-03-01', source: 'têtu·, 1/03/2022' },
  { speaker: 'taubira', quote: 'Parfois résister c’est rester, parfois résister c’est partir.', date: '2016-01-27', source: 'Message public du 27/01/2016, jour de sa démission (La Libre, Aleteia)' },
  { speaker: 'taubira', quote: 'L’urgent, ce n’est pas la gauche, ce sont les gens.', date: '2022-03-01', source: 'têtu·, 1/03/2022' },
  { speaker: 'taubira', quote: 'les partis restent nécessaires et même indispensables à la démocratie', date: '2022-03-02', source: 'Public Sénat, 2/03/2022 (début de phrase coupé)' },
  { speaker: 'taubira', quote: 'Je ne suis encartée dans aucun parti.', date: '2022-03-01', source: 'têtu·, 1/03/2022' },
  { speaker: 'jmlepen', quote: 'Jeanne, au secours !', date: '2015-05-01', source: 'Discours du 1er mai 2015 à Paris (Times of Israel, photo AP)' },
  // Lot 6 : docs/pilotes-6.md, niveau « vérifié » seulement ; à relire à la source.
  { speaker: 'coluche', quote: 'le seul candidat qui n\'a pas de raison de mentir', date: '1980', source: 'Appel de candidat (franceinfo, 13h15 ; jour non affiché) (début de phrase coupé)' },
  { speaker: 'coluche', quote: 'Jusqu\'à présent la France était coupée en deux, avec moi elle sera pliée en quatre !', date: '1981', source: 'Slogan de candidat, 1980-1981 (RTS)' },
  { speaker: 'balladur', quote: 'Je vous demande de vous arrêter !', date: '1995-04-23', source: 'Soir du premier tour, 23/04/1995 (INA)' },
  { speaker: 'degaulle', quote: 'on peut sauter sur sa chaise comme un cabri, en disant : l\'Europe, l\'Europe, l\'Europe !', date: '1965-12-14', source: 'Entretien avec Michel Droit, 14/12/1965 (INA) (début de phrase coupé)' },
  { speaker: 'chirac', quote: 'Notre maison brûle et nous regardons ailleurs.', date: '2002-09-02', source: 'Sommet de la Terre, Johannesburg, 2/09/2002 (elysee.fr)' },
  { speaker: 'chirac', quote: 'vous me permettrez donc de vous appeler monsieur Mitterrand.', date: '1988-04-28', source: 'Débat du second tour, 28/04/1988 (elysee.fr, faute de frappe « appelez » corrigée) (début de phrase coupé)' },
  { speaker: 'giscard', quote: 'Au revoir', date: '1981-05-19', source: 'Allocution de départ, 19/05/1981 (INA)' },
  { speaker: 'giscard', quote: 'Vous n\'avez pas, monsieur Mitterrand, le monopole du cœur, vous ne l\'avez pas.', date: '1974-05-10', source: 'Débat du second tour, 10/05/1974 (INA)' },
  { speaker: 'giscard', quote: 'J\'ai dit que je voulais regarder la France au fond des yeux', date: '1974-04-22', source: 'Campagne de 1974, 22/04/1974 (franceinfo ; fin de phrase coupée)' },
  { speaker: 'mitterrand', quote: 'Mais vous avez tout à fait raison, monsieur le Premier ministre.', date: '1988-04-28', source: 'Débat du second tour, 28/04/1988 (elysee.fr)' },
  { speaker: 'mitterrand', quote: 'La force tranquille', date: '1981', source: 'SLOGAN d’affiche de la campagne de 1981, pas un propos tenu (Public Sénat, INA)' },
  // Trump : seulement les deux citations que sa fiche donne pour sûres. À relire à la source avant publication.
  { speaker: 'trump', quote: 'I am a Tariff Man.', date: '2018-12-04', source: 'Message publié le 4/12/2018 (American Presidency Project)' },
  { speaker: 'trump', quote: 'But to me the most beautiful word in the dictionary is tariff.', date: '2024-10-15', source: 'Entretien à l’Economic Club of Chicago, 15/10/2024 (Rev, Daily Herald)' },
];

export const VOICE_LINES: Record<string, CharacterVoiceLines> = {
  lepen: {
    versus: { jmlepen: 'Papa, tu n’es plus sur la liste !' }, // blague
    signature: [
      'Douane ! Contrôle aux frontières : une barrière tombe derrière moi, ça ralentit !',
      'Contrôle ! Poste-frontière derrière moi : on ne passe pas sans ralentir !',
    ],
    overtake: ['Contrôle !', 'Je reprends le contrôle !'],
    hit: ['Contrôle !', 'Papiers, s’il vous plaît !'],
    win: ['Contrôle total !', 'Et pas une seule éolienne sur le podium !', 'Au nom du peuple !'],
  },
  bardella: {
    signature: [
      'Selfie-flash ! Un flash devant moi : les rivaux sont éblouis !',
      'Petit selfie ? Flash ! Ceux devant ne voient plus rien !',
    ],
    overtake: ['Abonnez-vous !', 'Ça, c’est du contenu !'],
    hit: ['Like et partage !', 'En story !'],
    win: ['Record de vues !', 'Merci la communauté !', 'La France revient !'],
  },
  philippe: {
    signature: [
      '49.3 Turbo ! Adopté sans vote : un boost qui ignore le hors-piste !',
      'Je dégaine le 49.3 : turbo, et l’herbe ne me ralentit plus !',
    ],
    overtake: ['Pas de débat.', 'Adopté.', 'Et à 80 kilomètres-heure, s’il vous plaît !'],
    hit: ['Article 49, alinéa 3.', 'Sans vote !'],
    win: ['Le texte est adopté.', 'Cap sur l’horizon !'],
  },
  attal: {
    signature: [
      'Turbo Jeunesse ! Un boost éclair, et ça recharge vite !',
      'Plus jeune, plus vite : Turbo Jeunesse !',
      // Blague de jeu (pas une citation), clin d'œil à l'opération « 1 000 bistrots » (sept. 2026).
      'Turbo Jeunesse ! Tournée générale… il y a quelqu’un ? Bon, boost éclair !',
    ],
    overtake: [
      'Trop rapide !',
      'Place aux jeunes !',
      // CITATION VÉRIFIÉE — L’Essentiel, 23/09/2026 (cf. VERIFIED_QUOTES, docs/research-attal-riner.md).
      'C’est d’aller partout où sont les Français pour échanger avec eux très directement.',
    ],
    hit: ['Réforme express !', 'Dossier réglé !', 'Désmicardisé !'],
    win: [
      'Plus jeune vainqueur de l’histoire !',
      'Premier, encore !',
      // Blague de jeu (pas une citation).
      'Un café pour moi… et pour personne d’autre ?',
    ],
  },
  retailleau: {
    signature: [
      'Sifflet de l’Ordre ! Feu rouge : les karts juste devant moi ralentissent !',
      'Coup de sifflet ! Ceux devant, on lève le pied !',
    ],
    overtake: ['L’ordre, d’abord !', 'Circulez !'],
    hit: ['Verbalisé !', 'Force reste à la loi !'],
    win: ['L’ordre règne sur le podium.', 'Ordre et victoire !', 'Rétablir l’ordre, rétablir l’ordre, rétablir l’ordre !'],
  },
  lisnard: {
    signature: [
      'Tapis Rouge ! Un tapis devant moi : turbo pour tous ceux qui passent dessus !',
      'Déroulez le tapis rouge : boost pour tout le monde, comme à Cannes !',
    ],
    overtake: ['Plus vite que la Croisette !', 'Montée des marches !'],
    hit: ['Coupez !', 'Clap de fin !'],
    win: ['Palme d’or !', 'Merci au jury !'],
  },
  melenchon: {
    signature: [
      'La République, c’est moi ! Hologramme : mon double encaisse un coup à ma place !',
      'Hologramme ! Je suis ici, et là-bas aussi ! Mon clone prend le prochain coup !',
    ],
    overtake: ['La République, c’est moi !', 'Ma personne est sacrée !'],
    hit: ['Résistance !', 'Insoumis, et devant !'],
    win: ['La République, c’est moi ! Et le podium aussi !', 'Je ne regrette rien !'],
  },
  glucksmann: {
    signature: [
      'Étoiles d’Europe ! Douze étoiles tournent autour de moi et bloquent trois tirs !',
      'Bouclier étoilé ! Trois tirs arrêtés, signé Bruxelles !',
    ],
    overtake: ['Pour l’Europe !', 'Bonne route, chers collègues !'],
    hit: ['Ça, c’est européen !', 'Directive appliquée !'],
    win: ['Victoire européenne !', 'Vingt-sept pays applaudissent !', 'Réveiller l’Europe !'],
  },
  roussel: {
    signature: [
      'Plateau de Fromages ! Trois flaques de fondue derrière moi, ça colle !',
      'Fondue pour tout le monde ! Trois flaques derrière, attention ça colle !',
    ],
    overtake: ['Un bon fromage, et on double !', 'À la vôtre !', 'Un bon vin, une bonne viande, un bon fromage !'],
    hit: ['Ça, c’est du terroir !', 'Coulant !'],
    win: ['Le défi des jours heureux !', 'Tournée générale !'],
  },
  zemmour: {
    signature: [
      'Hein ? Pavé ! Un livre géant en cloche : celui qui le prend fait la culbute !',
      'Tiens, mon Pavé ! Mille pages sur la tête, culbute garantie !',
    ],
    overtake: ['Hein ?', 'Ben voyons !'],
    hit: ['Hein ?', 'Lisez donc le chapitre douze !'],
    win: ['Hein ? Premier ?', 'Ben voyons !'],
  },
  villepin: {
    signature: [
      'Tirade ! Une onde de choc oratoire devant moi repousse les karts !',
      'Écoutez-moi ! Ma Tirade balaie tout ce qui est devant moi !',
    ],
    overtake: ['Avec panache !', 'Place à l’éloquence !'],
    hit: ['Quelle envolée !', 'Rideau !'],
    win: ['C’est un vieux pays, la France !', 'Un discours pour l’Histoire !'],
  },
  arthaud: {
    signature: [
      'Grève ! Un piquet derrière moi : on ne passe pas, c’est un mur !',
      'Travailleuses, travailleurs ! Grève : barrière de piquets derrière moi !',
    ],
    overtake: ['Travailleuses, travailleurs !', 'En lutte !'],
    hit: ['Bloqué par la base !', 'Solidarité !'],
    win: ['Victoire de la classe ouvrière !', 'Travailleuses, travailleurs : on a gagné !'],
  },
  riner: {
    signature: [
      'Ippon ! Je projette le kart collé à moi ; sinon, petit boost !',
      'Hajime ! Trop près de moi ? Ippon !',
      // Blague de jeu (pas une citation), sur « langage clair, simple ».
      'Langage clair, simple : Ippon. Le kart collé à moi vole, sinon je file !',
    ],
    overtake: [
      'Ippon !',
      'Tranquille.',
      // CITATION VÉRIFIÉE — 20 Heures de France 2, 29/11/2026 (cf. VERIFIED_QUOTES).
      'Moi je vais rester avec un langage clair, simple.',
    ],
    hit: ['Ippon !', 'Waza-ari !', 'Clair. Simple. Ippon.'],
    win: [
      'Ippon ! Médaille d’or !',
      'Encore une médaille !',
      // CITATION VÉRIFIÉE — 20 Heures de France 2, 29/11/2026 (cf. VERIFIED_QUOTES).
      'Ma première des guerres, ça sera de m’occuper des Français.',
    ],
    hurt: [
      // CITATION VÉRIFIÉE — 20 Heures de France 2, 29/11/2026 (cf. VERIFIED_QUOTES), placée quand il se fait toucher.
      'Le monde, il est méchant, le monde, il est dangereux !',
      // Blague de jeu (pas une citation).
      'Aïe. Ça, c’est pas un langage clair, simple.',
    ],
  },
  macron: {
    signature: [
      'En même temps ! Boost et bouclier à la fois : For Sure !',
      'For Sure ! En même temps : je fonce, et je suis protégé !',
    ],
    overtake: ['For Sure !', 'Je traverse la rue, je vous en trouve !'],
    hit: ['For Sure !', 'Et en même temps, désolé !'],
    win: ['For Sure !', 'Make our planet great again !'],
    lang: { 'Make our planet great again !': 'en-US' },
  },
  merkel: {
    signature: [
      'Raute ! Bouclier en losange : le premier tir repart à l’envoyeur !',
      'Raute ! Le premier tir retourne à son expéditeur !',
    ],
    overtake: ['Wir schaffen das !', 'Gute Fahrt !', 'Das Internet ist für uns alle Neuland !'],
    hit: ['Zurück zum Absender !', 'Ordnung !', 'Alternativlos !'],
    win: ['Wir schaffen das !', 'Sie kennen mich !'],
    lang: {
      'Raute ! Bouclier en losange : le premier tir repart à l’envoyeur !': 'fr-FR',
      'Raute ! Le premier tir retourne à son expéditeur !': 'fr-FR',
    },
  },
  merz: {
    signature: [
      'Coucou du Sauerland ! Mon avion largue une caisse sur la piste devant moi !',
      'Achtung, Coucou ! Un colis tombe sur la piste, juste devant !',
    ],
    overtake: ['Überholt !', 'Vollgas !'],
    hit: ['Paket zugestellt !', 'Achtung !'],
    win: ['Germany is back !', 'Ausgezeichnet !'],
    lang: {
      'Coucou du Sauerland ! Mon avion largue une caisse sur la piste devant moi !': 'fr-FR',
      'Achtung, Coucou ! Un colis tombe sur la piste, juste devant !': 'fr-FR',
      'Germany is back !': 'en-US',
    },
  },
  // ── Anciens et invité (docs/pilotes-2.md) ── « CITATION » : texte de VERIFIED_QUOTES ; « blague » : inventée, jamais entre guillemets.
  hollande: {
    start: [
      'Moi, président de la République…', // CITATION
      'Un départ normal.', // blague
    ],
    signature: ['Courbe inversée ! Celui de devant ralentit, et moi je remonte !'], // blague
    overtake: [
      'Tranquillement, je passe.', // blague
      'Oui, cela va mieux.', // CITATION
    ],
    hit: [
      'Petite averse pour vous.', // blague
      'Cet adversaire, c’est le monde de la finance.', // CITATION
    ],
    win: [
      'Et il ne pleut même pas !', // blague
      'C’est le rêve français que je veux réenchanter…', // CITATION
    ],
    hurt: [
      'Ah. La courbe repart du mauvais côté.', // blague
      'Je n’aurais pas dû dire "président normal"', // CITATION
    ],
  },
  poutou: {
    start: ['Allez, au boulot !'], // blague
    signature: ['Photo sans moi ! Trois secondes et demie, et rien ne me touche !'], // blague
    overtake: [
      'Pardon, j’embauche à huit heures.', // blague
      'Ce t-shirt, je le mets tout le temps.', // CITATION
    ],
    hit: ['Un petit coup de clé, et c’est réglé !'], // blague
    win: [
      'Et sans cravate !', // blague
      'Si les élections suffisaient, cela se saurait.', // CITATION
    ],
    hurt: [
      'Bon. Je ressors la caisse à outils.', // blague
      'On est un peu déçus mais on savait qu’on n’allait pas voler haut', // CITATION
    ],
  },
  boutin: {
    start: ['Les clés sont sur le contact !'], // blague
    signature: ['Maison à 15 euros ! Livrée derrière moi : contournez, ou ralentissez !'], // blague
    overtake: ['Je déménage devant !'], // blague
    hit: [
      'Vous êtes bien chez moi !', // blague
      'Quand on me cherche, on me trouve', // CITATION
    ],
    win: [
      'Première, avec vue sur le podium !', // blague
      'J’ai fait ce qui me tenait à cœur pour loger les gens…', // CITATION
    ],
    hurt: ['Attention à la boîte aux lettres !'], // blague
  },
  lassalle: {
    start: [
      'En route, le troupeau suit !', // blague
      'Je suis le candidat qui connaît mieux la France dans ses plis et ses replis', // CITATION
    ],
    signature: ['Se canto ! Approchez, écoutez, et ralentissez tous !'], // blague
    overtake: [
      'Je connais un sentier !', // blague
      'Je vais les attaquer au Tourmalet…', // CITATION
    ],
    hit: ['Un petit couplet pour vous !'], // blague
    win: [
      'On l’entend jusque dans la vallée !', // blague
      'J’ai eu la certitude que je serai le prochain président…', // CITATION
    ],
    hurt: ['Doucement, il y a un mouton derrière !'], // blague
  },
  cheminade: {
    start: [
      'Trois, deux, un, décollage !', // blague
      'Je suis vraiment le candidat hors-système !', // CITATION
    ],
    signature: ['Gravité lunaire ! Autour de moi, plus rien n’accroche !'], // blague
    overtake: [
      'Je passe en orbite haute.', // blague
      'Mes idées leur faisaient peur, pas moi.', // CITATION
    ],
    hit: ['Un petit pas pour moi, une glissade pour vous !'], // blague
    win: [
      'Prochain arrêt : Mars !', // blague (pas une citation)
      'Nous avons entrouvert une porte…', // CITATION
    ],
    hurt: [
      'Ici la base : léger choc.', // blague
      'Ça porte bonheur !', // CITATION
    ],
  },
  // Parle toujours anglais ; le sous-titre est toujours français (`subtitles`).
  washington: {
    start: [
      'Row, gentlemen!', // blague
      'To be prepared for war is one of the most effectual means of preserving peace.', // CITATION
    ],
    signature: ['Delaware crossing! My boat flies, even on the grass!'], // blague
    overtake: [
      'Passing through, and without a road map!', // blague
      'It is our true policy to steer clear of permanent alliances…', // CITATION
    ],
    hit: [
      'A little decorum, if you please!', // blague
      'Knowledge is in every country the surest basis of publick happiness.', // CITATION
    ],
    win: [
      'First. I am used to it.', // blague
      'Observe good faith and justice towards all nations…', // CITATION
    ],
    hurt: ['Who put a roundabout in my river?'], // blague
    subtitles: {
      'Row, gentlemen!': 'Ramez, messieurs !',
      'To be prepared for war is one of the most effectual means of preserving peace.':
        'Être prêt à la guerre est l’un des moyens les plus efficaces de préserver la paix.',
      'Delaware crossing! My boat flies, even on the grass!': 'Traversée du Delaware ! Ma barque file, même dans l’herbe !',
      'Passing through, and without a road map!': 'Je passe, et sans carte routière !',
      'It is our true policy to steer clear of permanent alliances…': 'Notre vraie politique est de nous tenir à l’écart des alliances permanentes…',
      'A little decorum, if you please!': 'Un peu de tenue, je vous prie !',
      'Knowledge is in every country the surest basis of publick happiness.': 'Dans tout pays, le savoir est la base la plus sûre du bonheur public.',
      'First. I am used to it.': 'Premier. J’ai l’habitude.',
      'Observe good faith and justice towards all nations…': 'Soyez de bonne foi et justes envers toutes les nations…',
      'Who put a roundabout in my river?': 'Qui a mis un rond-point dans ma rivière ?',
    },
  },
  // ── Anciens, lot 2 ── Aucune citation lue à la source : TOUT est inventé (blagues de jeu), jamais entre guillemets ni sourcé.
  royal: {
    start: ['Du courage, et de la vitesse !'], // blague
    signature: ['Bravitude ! Touchez-moi, et je repars plus vite !'], // blague
    overtake: ['Avec bravoure, et avec le sourire !'], // blague
    hit: ['Il fallait être brave !'], // blague
    win: ['Le dictionnaire peut m’attendre à l’arrivée !'], // blague
    hurt: ['Même pas mal !'], // blague
  },
  sarkozy: {
    start: ['Échauffement terminé !'], // blague
    signature: ['Jogging présidentiel ! Une, deux, trois foulées, et je file !'], // blague
    overtake: ['Allez, on accélère, on accélère !'], // blague
    hit: ['Il fallait s’échauffer !'], // blague
    win: ['Et maintenant, les étirements !'], // blague
    hurt: ['Je refais mes lacets et je reviens !'], // blague
  },
  bayrou: {
    start: ['Ni à gauche, ni à droite : tout droit !'], // blague
    signature: ['Tracteur ! Poussez-vous un peu, je laboure au centre !'], // blague
    overtake: ['Le centre passe devant !'], // blague
    hit: ['Un petit sillon, rien de grave !'], // blague
    win: ['Le troisième homme est premier !'], // blague
    hurt: ['Ça ne m’a pas décentré !'], // blague
  },
  pecresse: {
    start: ['Tout est calculé, au tiers près !'], // blague
    signature: ['Deux tiers, un tiers ! D’abord je me protège, ensuite je fonce !'], // blague
    overtake: ['Un tiers de virage, deux tiers de talent !'], // blague
    hit: ['Vous voilà réduit d’un tiers !'], // blague
    win: ['Trois tiers de victoire !'], // blague
    hurt: ['J’avais prévu une marge !'], // blague
  },
  hamon: {
    start: ['Bon départ pour tout le monde !'], // blague
    signature: ['Revenu universel ! Un boost pour chacun, et un peu plus pour moi !'], // blague
    overtake: ['Je redistribue les places !'], // blague
    hit: ['Celui-là aussi était universel !'], // blague
    win: ['La victoire est à partager. Le podium, un peu moins !'], // blague
    hurt: ['Il me reste de quoi repartir !'], // blague
  },
  dupontaignan: {
    start: ['Je ne fais que passer !'], // blague
    signature: ['Sortie de plateau ! Je file, et je vous laisse le fauteuil !'], // blague
    overtake: ['Ne me raccompagnez pas !'], // blague
    hit: ['Asseyez-vous, je vous en prie !'], // blague
    win: ['Cette fois, je reste !'], // blague
    hurt: ['Dans ces conditions, je repars !'], // blague
  },
  // ── Écologistes ── « citation » = texte exact de VERIFIED_QUOTES ; le reste est inventé.
  tondelier: {
    start: ['Au milieu des vestes sombres, on ne voyait que moi', 'Une veste, un casque, on y va !'], // citation, blague
    signature: ['Sous la pédale ! Plus je suis derrière, plus ma réserve dure !'], // blague
    overtake: ['J’en ai encore sous la pédale, sachez le !', 'Attention, brouette prioritaire !'], // citation, blague
    hit: ['Une poignée de compost, c’est cadeau !'], // blague
    win: ['Ensemble, nous pouvons gagner', 'Première ! Et les poireaux n’ont pas bougé.'], // citation, blague
    hurt: ['Mes salades ! Elles étaient bien rangées !'], // blague
  },
  joly: {
    start: ['Lunettes ajustées, contact !'], // blague
    signature: ['Sobriété ! Devant moi, on coupe les boosts !'], // blague
    overtake: ['Préparez vous à tenir bon…', 'Je passe au vert.'], // citation coupée, blague
    hit: ['la douceur n’est pas une qualité présidentielle', 'Boost coupé : on éteint en sortant !'], // citation (fragment), blague
    win: ['Je ne suis que la petite voix de la raison.', 'Première, et sans gaspiller une goutte !'], // citation, blague
    hurt: ['Mon sens éthique est plus développé que mon sens tactique, je le concède.', 'Attention à ma monture !'], // citation, blague
  },
  // ── Lot 4 (docs/pilotes-4.md) ── « citation » = texte exact de VERIFIED_QUOTES ; le reste est inventé.
  bove: {
    start: ['Il se passe quelque chose.', 'On sort le troupeau !'], // citation, blague
    signature: ['Transhumance ! Laissez passer les brebis !'], // blague
    overtake: ['J’ai le sentiment que c’est réussi.', 'Par les prés, ça passe !'], // citation, blague
    hit: ['Le mouvement n’a plus de boussole.', 'Attention, ça bêle !'], // citation, blague
    win: ['Pour moi les choses sont simples et claires.', 'Premier, et sans engrais !'], // citation, blague
    hurt: ['Oui, épuisé, mais je suis heureux.', 'Ma botte de foin !'], // citation, blague
  },
  besancenot: {
    start: ['Notre campagne commence aujourd’hui.', 'La tournée commence !'], // citation, blague
    signature: ['Tournée du facteur ! Un colis pour moi !'], // blague
    overtake: ['Alors oui, nous sommes motivés pour défendre ce projet et cette politique.', 'Pardon, j’ai du courrier !'], // citation, blague
    hit: ['Notre politique, c’est une autre répartition des richesses.', 'Vous avez un recommandé !'], // citation, blague
    win: ['… nos vies valent toujours plus que leurs profits.', 'Livré dans les temps !'], // citation, blague
    hurt: ['Oui, la période est grave et inquiétante.', 'Colis fragile, voyons !'], // citation, blague
  },
  laguiller: {
    start: ['Travailleuses, travailleurs…', 'On démarre tous ensemble !'], // citation, blague
    signature: ['Tous ensemble ! Emmène-moi, camarade !'], // blague
    overtake: ['Tout a passé très très vite !', 'Je ne change pas de ligne !'], // citation, blague
    hit: ['Eh bien oui, c’est ce pouvoir-là qu’il faut ôter au patronat !', 'Tract en pleine visière !'], // citation, blague
    win: ['On nous dit que nous vivons en démocratie.', 'Première, et au programme !'], // citation, blague
    hurt: ['Ce n’est pas négociable.', 'Je repars, même discours !'], // citation, blague
  },
  cope: {
    start: ['Sans aucun complexe, on y va !'], // blague
    signature: ['Décomplexé ! Je drifte comme je veux !'], // blague
    overtake: ['… je crois bien plus à l’incitation à l’achat de véhicules propres…', 'Passage à droite, évidemment !'], // citation, blague
    hit: ['Sans rancune !'], // blague
    win: ['Meaux sur la première marche !'], // blague
    hurt: ['Personne n’a de solution miracle…', 'Pas touche à la part de brie !'], // citation, blague
  },
  hue: {
    start: ['C’est un choix raisonnable, c’est un choix sérieux.', 'Allez, les amis !'], // citation, blague
    signature: ['La Mutation ! Je change de kart en roulant !', '… le Parti communiste a changé, il change et il va encore changer…'], // blague, citation
    overtake: ['Je passe, tranquillement.'], // blague
    hit: ['Il ne faut pas tomber dans ce piège.', 'Un coup de mutation !'], // citation, blague
    win: ['Je suis communiste autrement.', 'Une victoire nouvelle formule !'], // citation, blague
    hurt: ['J’ai déjà muté pire.'], // blague
  },
  taubira: {
    start: ['Il y a une urgence.', 'Prenons la route.'], // citation, blague
    signature: ['Tenir bon ! Rien ne m’arrêtera longtemps.', 'Parfois résister c’est rester, parfois résister c’est partir.'], // blague, citation
    overtake: ['L’urgent, ce n’est pas la gauche, ce sont les gens.', 'Permettez que je passe.'], // citation, blague
    hit: ['Argument imparable.'], // blague
    win: ['… les partis restent nécessaires et même indispensables à la démocratie', 'Une belle arrivée, et sans notes.'], // citation, blague
    hurt: ['Je ne suis encartée dans aucun parti.', 'Je reprends mon propos.'], // citation, blague
  },
  // Blagues de jeu uniquement : aucune citation de lui n'est vérifiable (docs/pilotes-4.md §4).
  durif: {
    start: ['Décollage en douceur.'],
    signature: ['Vague de paix ! On pose les objets !'],
    overtake: ['Je passe en musique.'],
    hit: ['Une petite note de flûte !'],
    win: ['Bonne journée à tous !'],
    hurt: ['Ma flûte !'],
  },
  // Une seule vraie citation, quand il est touché ; le reste se moque de son goût pour l'imparfait du subjonctif.
  // Tic de langage « n’est-ce pas » : environ une réplique inventée sur deux ; le reste à l’imparfait du subjonctif.
  jmlepen: {
    start: ['Encore fallait-il que je partisse !'], // blague
    signature: ['Encore candidat, n’est-ce pas !'], // blague
    overtake: ['Je passe, n’est-ce pas ?', 'Il fallait bien que je passasse !'], // blagues
    hit: ['J’eusse aimé que vous freinassiez.'], // blague
    win: ['Un second tour que je gagne, n’est-ce pas ? Enfin !'], // blague
    hurt: ['Jeanne, au secours !', 'Encore eût-il fallu que je le visse !'], // citation, blague
    favourite: { hurt: 0.75 },
    versus: { lepen: 'Encore eût-il fallu que tu m’attendisses !' }, // blague
  },
  // Lot 6 (docs/pilotes-6.md) : « citation » = VERIFIED_QUOTES ; tout ce qui est marqué « blague » est inventé et parodique.
  coluche: {
    start: ['… le seul candidat qui n’a pas de raison de mentir', 'Allez, on y va, et on rigole !'], // citation, blague
    signature: ['Fou rire ! Essayez donc de déraper !', 'Jusqu’à présent la France était coupée en deux, avec moi elle sera pliée en quatre !'], // blague, citation
    overtake: ['Pardon, c’est pour une candidature !', 'Doubler, c’est dans mon programme. Page une. Il n’y a qu’une page.'], // blagues
    hit: ['C’est cadeau, c’est la campagne !'], // blague
    win: ['Gagné ! Et maintenant, je fais quoi ?', 'Premier ! Comme quoi, tout arrive.'], // blagues
    hurt: ['Ah ben ça, c’était pas au programme !', 'Qui a mis un virage ici ?'], // blagues
  },
  balladur: {
    start: ['Partons, si vous le voulez bien.'], // blague
    signature: ['Je vous demande de vous arrêter !', 'Arrêtez-vous ! Un peu de calme, devant.'], // citation, blague
    overtake: ['Vous permettez ? Je passe.', 'Avec toute ma considération.'], // blagues
    hit: ['Croyez bien que j’en suis navré.'], // blague
    win: ['C’est tout à fait convenable.', 'Les sondages l’avaient dit. Une fois.'], // blagues
    hurt: ['Voyons, voyons, voyons.', 'Ce cahot n’était pas prévu au protocole.'], // blagues
  },
  degaulle: {
    start: ['En avant, et avec allure.'], // blague
    signature: ['Prendre de la hauteur : voilà le programme !', 'Prenons un peu de hauteur.'], // blagues
    overtake: ['… on peut sauter sur sa chaise comme un cabri, en disant : l’Europe, l’Europe, l’Europe !', 'Une certaine idée de la trajectoire.', 'La grandeur passe à gauche.'], // citation, blagues
    hit: ['Il fallait me laisser le passage.'], // blague
    win: ['Voilà qui est à la hauteur.', 'Tant de fromages, et une seule coupe !'], // blagues
    hurt: ['Fâcheux. Très fâcheux.', 'On ne me fera pas sortir de la route. Enfin, pas longtemps.'], // blagues
  },
  chirac: {
    start: ['Allez, on serre des mains et on démarre !'], // blague
    signature: ['Poignées de main ! Enchanté ! Ravi ! Comment ça va ?'], // blague
    overtake: ['Bonjour chez vous !'], // blague
    hit: ['Et une pomme, une !'], // blague
    win: ['Quel appétit ! Encore un tour ?', 'Je serre la main à tout le podium, deux fois.'], // blagues
    hurt: ['Notre maison brûle et nous regardons ailleurs.', 'Aïe, mon cageot !', 'Je regardais ailleurs, justement.'], // citation, blagues
    versus: { mitterrand: '… vous me permettrez donc de vous appeler monsieur Mitterrand.' }, // citation (débat de 1988)
  },
  giscard: {
    start: ['J’ai dit que je voulais regarder la France au fond des yeux…', 'Un, deux, trois, en mesure !'], // citation, blague
    signature: ['L’Accordéon ! Et maintenant, un petit air !'], // blague
    overtake: ['Au revoir', 'Je passe, avec élégance.'], // citation, blague
    hit: ['Mes hommages !'], // blague
    win: ['Modernité, vitesse et belles manières.', 'Cette fois, je reste un moment.'], // blagues
    hurt: ['Voilà qui manque de tenue.', 'Mon soufflet est tout froissé !'], // blagues
    versus: { mitterrand: 'Vous n’avez pas, monsieur Mitterrand, le monopole du cœur, vous ne l’avez pas.' }, // citation (débat de 1974)
  },
  mitterrand: {
    start: ['Rien ne presse. Partons.'], // blague
    signature: ['La Force tranquille ! Le temps travaille pour moi.', 'La force tranquille'], // blague, slogan d'affiche de 1981
    overtake: ['Chaque chose en son temps : c’est le mien.', 'Je passe, sans hâte.'], // blagues
    hit: ['Vous m’en voyez surpris.'], // blague
    win: ['J’avais tout mon temps.', 'On inaugure le podium ?'], // blagues
    hurt: ['Tiens donc.', 'Mon écharpe !'], // blagues
    // Citation (débat de 1988), pour deux anciens Premiers ministres.
    versus: { chirac: 'Mais vous avez tout à fait raison, monsieur le Premier ministre.' },
  },
  // Invité (parle anglais) : deux citations de VERIFIED_QUOTES, tout le reste est inventé.
  trump: {
    start: [
      'This is going to be a tremendous race. The most tremendous!', // blague
      'But to me the most beautiful word in the dictionary is tariff.', // CITATION
    ],
    signature: [
      'Tariffs! Everybody pays. A beautiful toll booth.', // blague
      'I am a Tariff Man.', // CITATION
    ],
    overtake: [
      'Excuse me, coming through. A very big overtake.', // blague
      'Nobody has ever overtaken like this. Nobody. Ever!', // blague
    ],
    hit: [
      'Great hit. Really great. People are talking.', // blague
    ],
    win: [
      'First place! Tremendous. And I’m very humble about it.', // blague
      'So much winning. I’m going to need a bigger trophy.', // blague
    ],
    hurt: [
      'Not good. Not good at all.', // blague
      'Who designed this corner? A very strange corner.', // blague
    ],
    // Blagues.
    versus: {
      macron: 'Emmanuel! Great handshake. Very long. Goodbye!',
      washington: 'George, I love the boat. Mine would be bigger.',
      merkel: 'Angela, nice diamond. I’d do it in gold.',
    },
    subtitles: {
      'This is going to be a tremendous race. The most tremendous!': 'Ça va être une course formidable. La plus formidable !',
      'But to me the most beautiful word in the dictionary is tariff.': 'Pour moi, le plus beau mot du dictionnaire, c’est « droits de douane ».',
      'Tariffs! Everybody pays. A beautiful toll booth.': 'Droits de douane ! Tout le monde paie. Un péage magnifique.',
      'I am a Tariff Man.': 'Je suis un homme de droits de douane.',
      'Excuse me, coming through. A very big overtake.': 'Pardon, je passe. Un très grand dépassement.',
      'Nobody has ever overtaken like this. Nobody. Ever!': 'Personne n’a jamais doublé comme ça. Personne !',
      'Great hit. Really great. People are talking.': 'Beau coup. Vraiment beau. On en parle déjà.',
      'First place! Tremendous. And I’m very humble about it.': 'Premier ! Formidable. Et je reste très modeste.',
      'So much winning. I’m going to need a bigger trophy.': 'Tellement de victoires. Il me faut une plus grande coupe.',
      'Not good. Not good at all.': 'Pas bon. Pas bon du tout.',
      'Who designed this corner? A very strange corner.': 'Qui a dessiné ce virage ? Un virage très bizarre.',
      'Emmanuel! Great handshake. Very long. Goodbye!': 'Emmanuel ! Superbe poignée de main. Très longue. Au revoir !',
      'George, I love the boat. Mine would be bigger.': 'George, j’adore la barque. La mienne serait plus grande.',
      'Angela, nice diamond. I’d do it in gold.': 'Angela, joli losange. Moi, je le ferais en or.',
    },
  },
};

/** Texte affiché d'une réplique : sa traduction française si elle est dite dans une autre langue, sinon elle-même. */
export function subtitleFor(characterId: string, line: string): string {
  return VOICE_LINES[characterId]?.subtitles?.[line] ?? line;
}

/** Timbre de repli « babillage » (Web Audio). */
export interface BabbleProfile {
  /** Fréquence fondamentale de base (Hz). */
  base: number;
  wave: OscillatorType;
  /** Syllabes par seconde. */
  sylRate: number;
  /** Amplitude des variations de hauteur 0..1. */
  wobble: number;
}

/** Profil vocal caricatural d'un locuteur. */
export interface VoiceProfile {
  lang: VoiceLang;
  gender: 'f' | 'm';
  /** Web Speech : 0..2 (1 = normal). */
  pitch: number;
  /** Web Speech : 0.1..10 (1 = normal). */
  rate: number;
  /** Variation aléatoire du débit par segment de phrase (0 = constant), ex. Mélenchon emphatique. */
  rateJitter?: number;
  /** Noms de voix système préférés, par ordre (préfixe, insensible à la casse), ex. voix macOS « Rocko », « Grandpa ». */
  voiceHints?: string[];
  babble: BabbleProfile;
}

export const ANNOUNCER_ID = 'announcer';

export const VOICE_PROFILES: Record<string, VoiceProfile> = {
  lepen: { lang: 'fr-FR', gender: 'f', pitch: 0.75, rate: 0.95, voiceHints: ['Audrey', 'Shelley', 'Amélie'], babble: { base: 190, wave: 'square', sylRate: 7, wobble: 0.3 } },
  bardella: { lang: 'fr-FR', gender: 'm', pitch: 1.25, rate: 1.15, voiceHints: ['Reed', 'Thomas'], babble: { base: 150, wave: 'square', sylRate: 9, wobble: 0.2 } },
  philippe: { lang: 'fr-FR', gender: 'm', pitch: 0.7, rate: 0.88, voiceHints: ['Thomas', 'Jacques'], babble: { base: 105, wave: 'triangle', sylRate: 6, wobble: 0.15 } },
  attal: { lang: 'fr-FR', gender: 'm', pitch: 1.6, rate: 1.45, voiceHints: ['Eddy', 'Reed', 'Thomas'], babble: { base: 185, wave: 'square', sylRate: 12, wobble: 0.35 } },
  retailleau: { lang: 'fr-FR', gender: 'm', pitch: 0.7, rate: 0.95, voiceHints: ['Jacques', 'Thomas'], babble: { base: 100, wave: 'sawtooth', sylRate: 7, wobble: 0.1 } },
  lisnard: { lang: 'fr-FR', gender: 'm', pitch: 1.15, rate: 1.05, voiceHints: ['Thomas', 'Eddy'], babble: { base: 140, wave: 'triangle', sylRate: 8, wobble: 0.3 } },
  melenchon: { lang: 'fr-FR', gender: 'm', pitch: 0.9, rate: 1.0, rateJitter: 0.45, voiceHints: ['Grandpa', 'Jacques', 'Thomas'], babble: { base: 120, wave: 'sawtooth', sylRate: 8, wobble: 0.6 } },
  glucksmann: { lang: 'fr-FR', gender: 'm', pitch: 1.05, rate: 0.95, voiceHints: ['Thomas', 'Reed'], babble: { base: 130, wave: 'triangle', sylRate: 7, wobble: 0.2 } },
  roussel: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 1.1, voiceHints: ['Rocko', 'Thomas'], babble: { base: 125, wave: 'square', sylRate: 8, wobble: 0.4 } },
  zemmour: { lang: 'fr-FR', gender: 'm', pitch: 1.3, rate: 1.35, voiceHints: ['Eddy', 'Thomas'], babble: { base: 160, wave: 'square', sylRate: 11, wobble: 0.3 } },
  villepin: { lang: 'fr-FR', gender: 'm', pitch: 0.8, rate: 0.78, voiceHints: ['Grandpa', 'Jacques', 'Thomas'], babble: { base: 110, wave: 'sawtooth', sylRate: 5.5, wobble: 0.5 } },
  arthaud: { lang: 'fr-FR', gender: 'f', pitch: 1.25, rate: 1.3, voiceHints: ['Flo', 'Sandy', 'Audrey', 'Amélie'], babble: { base: 240, wave: 'square', sylRate: 10, wobble: 0.3 } },
  riner: { lang: 'fr-FR', gender: 'm', pitch: 0.25, rate: 0.7, voiceHints: ['Rocko', 'Jacques', 'Thomas'], babble: { base: 70, wave: 'sawtooth', sylRate: 4.5, wobble: 0.1 } },
  macron: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 0.9, voiceHints: ['Thomas', 'Jacques'], babble: { base: 135, wave: 'triangle', sylRate: 6.5, wobble: 0.2 } },
  merkel: { lang: 'de-DE', gender: 'f', pitch: 0.85, rate: 0.9, voiceHints: ['Anna', 'Helena', 'Petra', 'Sandy'], babble: { base: 200, wave: 'triangle', sylRate: 6.5, wobble: 0.15 } },
  merz: { lang: 'de-DE', gender: 'm', pitch: 0.75, rate: 0.95, voiceHints: ['Markus', 'Yannick', 'Reed'], babble: { base: 105, wave: 'sawtooth', sylRate: 7, wobble: 0.15 } },
  hollande: { lang: 'fr-FR', gender: 'm', pitch: 0.95, rate: 0.92, rateJitter: 0.15, voiceHints: ['Thomas', 'Reed', 'Jacques'], babble: { base: 125, wave: 'triangle', sylRate: 6.5, wobble: 0.25 } },
  poutou: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 1.15, voiceHints: ['Reed', 'Eddy', 'Thomas'], babble: { base: 130, wave: 'square', sylRate: 9, wobble: 0.25 } },
  boutin: { lang: 'fr-FR', gender: 'f', pitch: 1.0, rate: 0.98, voiceHints: ['Shelley', 'Amélie', 'Audrey'], babble: { base: 205, wave: 'triangle', sylRate: 7, wobble: 0.2 } },
  lassalle: { lang: 'fr-FR', gender: 'm', pitch: 0.65, rate: 0.85, rateJitter: 0.2, voiceHints: ['Grandpa', 'Rocko', 'Jacques'], babble: { base: 95, wave: 'sawtooth', sylRate: 5.5, wobble: 0.5 } },
  cheminade: { lang: 'fr-FR', gender: 'm', pitch: 0.85, rate: 0.88, voiceHints: ['Jacques', 'Grandpa', 'Thomas'], babble: { base: 112, wave: 'triangle', sylRate: 6, wobble: 0.15 } },
  washington: { lang: 'en-US', gender: 'm', pitch: 0.7, rate: 0.82, voiceHints: ['Grandpa', 'Daniel', 'Fred'], babble: { base: 98, wave: 'sawtooth', sylRate: 5, wobble: 0.15 } },
  royal: { lang: 'fr-FR', gender: 'f', pitch: 1.05, rate: 0.93, voiceHints: ['Audrey', 'Amélie', 'Shelley'], babble: { base: 210, wave: 'triangle', sylRate: 6.5, wobble: 0.2 } },
  sarkozy: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 1.25, rateJitter: 0.2, voiceHints: ['Eddy', 'Thomas', 'Reed'], babble: { base: 135, wave: 'square', sylRate: 10, wobble: 0.3 } },
  bayrou: { lang: 'fr-FR', gender: 'm', pitch: 0.85, rate: 0.9, voiceHints: ['Jacques', 'Rocko', 'Thomas'], babble: { base: 115, wave: 'triangle', sylRate: 6, wobble: 0.1 } },
  pecresse: { lang: 'fr-FR', gender: 'f', pitch: 1.0, rate: 1.05, voiceHints: ['Amélie', 'Shelley', 'Audrey'], babble: { base: 208, wave: 'triangle', sylRate: 7.5, wobble: 0.15 } },
  hamon: { lang: 'fr-FR', gender: 'm', pitch: 1.05, rate: 1.08, voiceHints: ['Thomas', 'Eddy', 'Reed'], babble: { base: 138, wave: 'triangle', sylRate: 8, wobble: 0.25 } },
  dupontaignan: { lang: 'fr-FR', gender: 'm', pitch: 0.95, rate: 1.12, voiceHints: ['Reed', 'Jacques', 'Thomas'], babble: { base: 122, wave: 'sawtooth', sylRate: 8.5, wobble: 0.2 } },
  tondelier: { lang: 'fr-FR', gender: 'f', pitch: 1.1, rate: 1.12, voiceHints: ['Sandy', 'Audrey', 'Flo'], babble: { base: 222, wave: 'triangle', sylRate: 8.5, wobble: 0.25 } },
  joly: { lang: 'fr-FR', gender: 'f', pitch: 0.92, rate: 0.9, voiceHints: ['Audrey', 'Shelley', 'Flo'], babble: { base: 196, wave: 'triangle', sylRate: 6, wobble: 0.12 } },
  bove: { lang: 'fr-FR', gender: 'm', pitch: 0.85, rate: 0.95, voiceHints: ['Rocko', 'Jacques', 'Thomas'], babble: { base: 108, wave: 'sawtooth', sylRate: 6.5, wobble: 0.3 } },
  besancenot: { lang: 'fr-FR', gender: 'm', pitch: 1.1, rate: 1.15, voiceHints: ['Eddy', 'Reed', 'Thomas'], babble: { base: 145, wave: 'square', sylRate: 9.5, wobble: 0.25 } },
  laguiller: { lang: 'fr-FR', gender: 'f', pitch: 1.05, rate: 1.0, voiceHints: ['Flo', 'Amélie', 'Audrey'], babble: { base: 215, wave: 'triangle', sylRate: 7.5, wobble: 0.3 } },
  cope: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 1.08, voiceHints: ['Thomas', 'Reed', 'Eddy'], babble: { base: 132, wave: 'triangle', sylRate: 8.5, wobble: 0.2 } },
  hue: { lang: 'fr-FR', gender: 'm', pitch: 0.85, rate: 0.95, voiceHints: ['Grandpa', 'Jacques', 'Thomas'], babble: { base: 112, wave: 'triangle', sylRate: 6.5, wobble: 0.3 } },
  taubira: { lang: 'fr-FR', gender: 'f', pitch: 0.95, rate: 0.9, voiceHints: ['Audrey', 'Amélie', 'Shelley'], babble: { base: 200, wave: 'triangle', sylRate: 6, wobble: 0.25 } },
  durif: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 0.85, voiceHints: ['Thomas', 'Reed', 'Jacques'], babble: { base: 135, wave: 'triangle', sylRate: 5, wobble: 0.15 } },
  jmlepen: { lang: 'fr-FR', gender: 'm', pitch: 0.8, rate: 0.92, voiceHints: ['Grandpa', 'Jacques', 'Thomas'], babble: { base: 100, wave: 'sawtooth', sylRate: 6, wobble: 0.45 } },
  // Lot 6 : timbres de synthèse, aucune imitation.
  coluche: { lang: 'fr-FR', gender: 'm', pitch: 1.05, rate: 1.12, voiceHints: ['Eddy', 'Thomas', 'Reed'], babble: { base: 140, wave: 'square', sylRate: 9, wobble: 0.4 } },
  balladur: { lang: 'fr-FR', gender: 'm', pitch: 0.95, rate: 0.85, voiceHints: ['Jacques', 'Thomas', 'Reed'], babble: { base: 124, wave: 'triangle', sylRate: 5.5, wobble: 0.1 } },
  degaulle: { lang: 'fr-FR', gender: 'm', pitch: 0.7, rate: 0.82, voiceHints: ['Grandpa', 'Jacques', 'Thomas'], babble: { base: 96, wave: 'sawtooth', sylRate: 5, wobble: 0.35 } },
  chirac: { lang: 'fr-FR', gender: 'm', pitch: 0.9, rate: 1.08, voiceHints: ['Rocko', 'Thomas', 'Jacques'], babble: { base: 116, wave: 'square', sylRate: 8, wobble: 0.3 } },
  giscard: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 0.88, voiceHints: ['Reed', 'Thomas', 'Jacques'], babble: { base: 134, wave: 'triangle', sylRate: 6, wobble: 0.25 } },
  mitterrand: { lang: 'fr-FR', gender: 'm', pitch: 0.85, rate: 0.82, rateJitter: 0.15, voiceHints: ['Jacques', 'Grandpa', 'Thomas'], babble: { base: 110, wave: 'triangle', sylRate: 5, wobble: 0.15 } },
  trump: { lang: 'en-US', gender: 'm', pitch: 0.85, rate: 0.92, voiceHints: ['Reed', 'Rocko', 'Fred'], babble: { base: 112, wave: 'sawtooth', sylRate: 6, wobble: 0.25 } },
  [ANNOUNCER_ID]: { lang: 'fr-FR', gender: 'm', pitch: 1.0, rate: 1.12, voiceHints: ['Thomas', 'Jacques'], babble: { base: 150, wave: 'triangle', sylRate: 9, wobble: 0.25 } },
};

/** Profil par défaut (id inconnu). */
export const DEFAULT_VOICE_PROFILE: VoiceProfile = VOICE_PROFILES[ANNOUNCER_ID];

/**
 * Annonceur : ce qui arrive AU JOUEUR (lisibilité). `{who}` = nom du pilote source, `{what}` = objet/pouvoir.
 */
export const ANNOUNCER_LINES = {
  hitBy: ['Touché par {what} de {who} !', 'Aïe ! {what}, signé {who} !'],
  hitByNoSource: ['Touché par {what} !'],
  blocked: ['{what} Attaque parée !', 'Paré ! {what}'],
  missed: ['Raté ! {who} était protégé.', 'Bloqué par {who} !'],
  shieldOn: ['Bouclier européen activé !'],
  coalition: ['Coalition Boost ! Tout le monde pousse !'],
  censureLaunched: ['Motion de Censure envoyée sur le leader !'],
  censureIncoming: ['Attention, Motion de Censure en approche !'],
  langueDeBois: ['Langue de bois ! Le prochain tir repartira à l’envoyeur.'],
  promesse: ['Promesse de campagne posée ! Une fausse boîte derrière toi.'],
  tripleSondage: ['Triple sondage en orbite ! Appuie pour tirer.'],
  referendum: ['Référendum ! Le premier et le deuxième ralentissent.'],
  greve: ['Grève générale ! Tout le monde devant s’arrête !'],
  remaniement: ['Remaniement ! Méga-boost, tu es intouchable !'],
  fusee: ['Remontada ! La fusée pilote, accroche-toi !'],
  etoile: ['Immunité étoilée ! Plus rien ne peut t’atteindre !'],
  jackpot: ['Jackpot de sourires ! Fonce !'],
  cage: ['Cage dorée ! Cinq secondes de pause.'],
  revolution: ['Révolution ! Le premier tiers va prendre l’air !'],
  revolutionCage: ['Révolution ! Trois secondes en cage pour le premier tiers.'],
  coupWarn: ['Attention, le dernier veut ton fauteuil !'],
  coupWon: ['Le fauteuil est à toi !'],
  coupLost: ['Coup d’État ! Prends ta Fusée et reviens !'],
  startBoost: ['Départ turbo !', 'Quel départ !'],
  lap: ['Tour {n} !'],
  finalLap: ['Dernier tour !', 'Dernier tour, on s’accroche !'],
  miniTurbo: ['Mini-turbo violet !', 'Violet ! Superbe dérapage !'],
  win: ['Victoire ! Élu au premier tour !', 'Victoire ! C’est un plébiscite !'],
  podium: ['{n}e place, sur le podium !'],
  finish: ['Arrivée ! {n}e place.', '{n}e place. Il y aura un second tour !'],
} as const;

export type AnnouncerKey = keyof typeof ANNOUNCER_LINES;

/**
 * Comment l'annonceur nomme ce qui a touché le joueur (clé = libellé du GameEvent `hit`, cf. src/items).
 * Absent → libellé sans « ! ».
 */
export const HIT_LABEL_NAMES: Record<string, string> = {
  'Contrôle !': 'la Douane',
  'Ippon !': 'l’Ippon',
  'Tract Glissant !': 'un Tract Glissant',
  'Sondage Express !': 'un Sondage Express',
  'Sondage-Téléguidé !': 'un Sondage Téléguidé',
  'Motion de Censure !': 'la Motion de Censure',
  'Coup de sifflet !': 'le Sifflet de l’Ordre',
  'Bousculade étoilée !': 'les Étoiles d’Europe',
  'Promesse non tenue !': 'une Promesse de Campagne',
  'Triple Sondage !': 'un Triple Sondage',
  'Référendum !': 'le Référendum',
  'Grève Générale !': 'la Grève Générale',
  'Remaniement !': 'le Remaniement',
  'Fusée Remontada !': 'la Fusée Remontada',
  'Immunité étoilée !': 'l’Immunité étoilée',
  'Courbe inversée !': 'la Courbe inversée',
  'Maison à 15 € !': 'la Maison à 15 euros',
  'Se canto !': 'le Se canto',
  'Gravité lunaire !': 'la Gravité lunaire',
  'Tracteur !': 'le Tracteur',
  'Sortie de plateau !': 'le fauteuil de la Sortie de plateau',
  'Sobriété !': 'la Sobriété',
  'Transhumance !': 'le troupeau de la Transhumance',
  'Fou rire !': 'le Fou rire',
  'Arrêtez-vous !': 'l’appel au calme',
  'Droits de douane !': 'les Droits de douane',
};
