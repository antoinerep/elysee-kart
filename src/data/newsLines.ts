/**
 * Bandeau « ÉLYSÉE INFO 24/24 » (chaîne d'info fictive, aucune marque réelle) — textes des dépêches.
 *
 * Garde-fous (DESIGN.md §1) : les dépêches décrivent **la course** (dépassements, coups, chronos, pièces…),
 * jamais des propos : aucune citation attribuée à une personne réelle. Rien sur la vie privée, l'origine,
 * la religion, la santé, la justice ou l'immigration. Les invités et les anciens (`GUEST_IDS`) ne sont jamais
 * présentés comme candidats (résultats et sondages « hors élection »). Pas d'accord en genre dans les
 * gabarits (aucun participe accordé au pilote) : un même texte vaut pour tous.
 *
 * Jetons remplacés par `fillNews` : {a} {b} pilotes, {zone} lieu (« dans la Speicherstadt »), {city}
 * (« à Hambourg »), {n} rang/quantité, {sig} nom de signature, {pct} {delta} sondage, {d} écart (s),
 * {time} chrono, {sc} nom du raccourci.
 */
import { isSingular } from '../i18n/core';
import { elideTemplate } from '../i18n/elision';
import { langContent } from '../i18n/core';

export type NewsKind =
  | 'start'
  | 'overtake'
  | 'leader'
  | 'hit'
  | 'hitRiner'
  | 'hitCensure'
  | 'hitTract'
  | 'hitSondage'
  | 'hitSig'
  | 'signature'
  | 'record'
  | 'lastLap'
  | 'fallTrick'
  | 'fallOut'
  | 'coins'
  | 'shortcut'
  | 'finishLead'
  | 'finish'
  | 'finishGuest'
  | 'finishPlayer'
  | 'poll'
  | 'pollGuest'
  | 'filler';

/** Priorité d'affichage (plus haut = passe devant dans la file). */
export const NEWS_PRIORITY: Record<NewsKind, number> = {
  start: 3,
  overtake: 3,
  leader: 4,
  hit: 2,
  hitRiner: 2,
  hitCensure: 2,
  hitTract: 2,
  hitSondage: 2,
  hitSig: 2,
  signature: 3,
  record: 4,
  lastLap: 4,
  fallTrick: 2,
  fallOut: 2,
  coins: 2,
  shortcut: 2,
  finishLead: 4,
  finish: 5,
  finishGuest: 5,
  finishPlayer: 3,
  poll: 1,
  pollGuest: 1,
  filler: 0,
};

export const NEWS_LINES: Record<NewsKind, readonly string[]> = {
  start: [
    'EN DIRECT {city} : départ du Grand Prix, {n} {n#pilote|pilotes} sur la grille',
    'C’EST PARTI {city} : {n} {n#kart s’élance|karts s’élancent} pour la campagne',
    'Ouverture du scrutin… pardon, de la course {city}',
    'Feu vert {city} : la campagne officielle est lancée',
    'Premiers virages {city} : les états-majors retiennent leur souffle',
    'PROXIMITÉ {city} : {n} {n#kart|karts} en zone 30, les riverains demandent un autographe',
  ],
  overtake: [
    'URGENT : {a} double {b} {zone}',
    '{a} déborde {b} {zone} et grimpe à la {n}',
    'ALERTE : {b} se fait doubler par {a} {zone}',
    'Remaniement au classement : {a} passe devant {b} {zone}',
    '{a} prend l’aspiration et dépose {b} {zone}',
    'FLASH : {a} chipe la {n} à {b} {zone}',
  ],
  leader: [
    'URGENT : {a} prend la tête de la course {zone}',
    'BASCULE : {a} détrône {b} {zone}',
    'Nouveau favori : {a} passe en tête devant {b}',
    'ÉDITION SPÉCIALE : {a} en tête des intentions de vitesse {zone}',
    '{b} perd la tête de la course au profit de {a} {zone}',
  ],
  hit: [
    '{a} touche {b} {zone} : la campagne se durcit',
    'ACCROCHAGE {zone} : {b} encaisse un coup signé {a}',
    '{b} ralentit {zone} après une attaque de {a}',
    'Débat musclé {zone} : {a} prend l’avantage sur {b}',
    '{a} sort l’artillerie lourde contre {b}',
  ],
  hitRiner: [
    'IPPON : {a} place une prise à {b} {zone}',
    '{b} au tapis {zone} : {a} marque un waza-ari',
    'JUDO : {a} immobilise {b}, l’arbitre valide',
    'Le bitume devient tatami {zone} : {b} goûte à la prise de {a}',
  ],
  hitCensure: [
    'Motion de censure adoptée contre {b} {zone}',
    'CENSURE : la motion de {a} fait caler {b}',
    '{b} ralentit sous la motion de {a} : séance agitée {zone}',
    'Vote serré {zone} : la censure de {a} frappe {b}',
  ],
  hitTract: [
    '{b} glisse sur un tract de {a} {zone}',
    'TRACT GLISSANT : {b} part en tête-à-queue {zone}',
    '{a} distribue ses tracts, {b} les ramasse en glissant',
    'Opération tractage {zone} : {b} perd l’adhérence',
  ],
  hitSondage: [
    'Le sondage de {a} fait chuter {b} {zone}',
    'SONDAGE EXPRESS : {b} décroche {zone}',
    '{b} plonge dans les enquêtes d’opinion, merci {a}',
    'Coup de sonde {zone} : {a} freine {b}',
  ],
  hitSig: [
    '{a} touche {b} avec « {sig} » {zone}',
    '« {sig} » fait mouche : {b} ralentit {zone}',
    'BOTTE SECRÈTE : {a} sort « {sig} » contre {b}',
    '{b} encaisse « {sig} » {zone}, signé {a}',
  ],
  signature: [
    '{a} dégaine « {sig} » {zone}',
    'SIGNATURE : {a} active « {sig} », la concurrence prend note',
    'Coup de com’ {zone} : « {sig} » pour {a}',
    '{a} sort sa botte secrète « {sig} »',
    'Effet d’annonce {zone} : {a} lance « {sig} »',
  ],
  record: [
    'RECORD DU TOUR : {a} en {time}, du jamais-vu {city}',
    'CHRONO : {a} boucle le tour en {time}, meilleur temps de la course',
    '{a} pulvérise le meilleur tour : {time}',
    'PERFORMANCE : {time} au tour pour {a}, la concurrence demande un recomptage',
    'Meilleur tour pour {a} ({time}) : les experts saluent le drift',
  ],
  lastLap: [
    'DERNIER TOUR : {a} en tête, {b} en embuscade',
    'Dernière ligne droite de la campagne : {a} mène devant {b}',
    'Plus qu’un tour : {a} toujours en tête {zone}',
    'Fin de campagne : {a} entame le dernier tour en tête',
    'DERNIER TOUR : le suspense reste entier entre {a} et {b}',
  ],
  fallTrick: [
    '{a} rate sa réception {zone} : atterrissage brutal',
    'Figure ratée : {a} décroche du tremplin… et du classement',
    'Atterrissage en catastrophe pour {a} {zone}',
    '{a} tente une figure de trop {zone} : la réception ne suit pas',
    'Saut périlleux {zone} : {a} retombe à plat',
  ],
  fallOut: [
    'Sortie de route {zone} : le drone de presse intervient pour {a}',
    '{a} quitte la piste {zone}, retour express sur le bitume',
    'HORS-PISTE : {a} s’égare {zone}',
    'Fausse route pour {a} {zone} : le drone de presse remet tout en ordre',
    'Embardée {zone} : {a} perd quelques secondes',
  ],
  coins: [
    '{a} atteint {n} pièces : le pouvoir d’achat explose',
    'PLEIN AUX AS : {a} touche le plafond de {n} pièces',
    'ÉCONOMIE : la cagnotte de {a} affiche {n} pièces {zone}',
    '{a} remplit sa tirelire : {n} pièces, la croissance repart',
    'Budget bouclé pour {a} : {n} pièces en caisse',
  ],
  shortcut: [
    'RACCOURCI : {a} coupe par « {sc} »',
    'Chemin de traverse pour {a} {zone}',
    'Réforme express : {a} raccourcit le tracé par « {sc} »',
    '{a} prend un raccourci {zone} : les puristes s’indignent',
    'VU SUR LE BAS-CÔTÉ : {a} tente « {sc} »',
  ],
  finishLead: [
    'ARRIVÉE : {a} franchit la ligne en tête {city}',
    'PREMIÈRES ESTIMATIONS : {a} en tête à l’arrivée',
    'Drapeau à damier {city} : {a} passe la ligne en premier',
    'C’EST FINI pour la tête de course : {a} devant tout le monde',
  ],
  finish: [
    'RÉSULTATS : {a} l’emporte au premier tour avec {d} s d’avance sur {b}',
    'ESTIMATIONS DÉFINITIVES : victoire de {a}, {b} à {d} s',
    '{a} remporte le Grand Prix {city} : {d} s d’avance, score sans appel',
    'Soirée électorale : {a} franchit la ligne en tête, {b} concède {d} s',
    'RÉSULTATS {city} : {a} devant {b} ({d} s), pas besoin de second tour',
  ],
  finishGuest: [
    'Hors concours : {a} gagne la course avec {d} s d’avance, l’élection reste ouverte',
    'Victoire de prestige pour {a}, hors élection : {d} s d’avance sur {b}',
    '{a} s’impose {city} avec {d} s d’avance, sans être en lice',
    'Course remportée par {a} ({d} s d’avance sur {b}) : à titre amical uniquement',
  ],
  finishPlayer: [
    '{a} franchit la ligne à la {n} {city}',
    'ARRIVÉE : {a} termine à la {n}',
    'Fin de parcours pour {a} : {n} au compteur',
    '{a} boucle sa campagne à la {n}',
  ],
  poll: [
    'SONDAGE : {a} {pct} % ({delta})',
    'SONDAGE KARTINÉO : {a} {pct} % ({delta}), marge d’erreur : un virage',
    'INTENTIONS DE VITESSE : {a} {pct} % ({delta})',
    'BAROMÈTRE DU BITUME : {a} à {pct} % ({delta})',
    'Dernière enquête {zone} : {a} {pct} % ({delta})',
  ],
  pollGuest: [
    'COTE DE POPULARITÉ : {a} {pct} % ({delta}), hors élection',
    'BAROMÈTRE DES INVITÉS : {a} {pct} % ({delta})',
    'Indice de sympathie {zone} : {a} {pct} % ({delta})',
    'Hors course électorale, {a} affiche {pct} % de sympathie ({delta})',
  ],
  filler: [
    'MÉTÉO : risque de drift sur l’ensemble du territoire',
    'TRAFIC : ralentissements {zone}, les karts sont priés de doubler à gauche',
    'ÉCONOMIE : la pièce 1 € RF au plus haut sur les marchés du bitume',
    'SPORT : les tremplins réclament davantage de figures',
    'CULTURE : le public applaudit chaque mini-turbo violet',
    'INSOLITE : un tract glissant retrouvé {zone}',
    'DÉBAT : faut-il interdire le contre-braquage ? Les experts s’écharpent',
  ],
};

/**
 * Lignes de signature propres à un pilote (remplacent le gabarit générique). Obligatoire pour les signatures
 * dont le nom ne doit pas apparaître dans le bandeau (cf. `SIG_NAME_HIDDEN`).
 */
export const SIGNATURE_LINES: Readonly<Record<string, readonly string[]>> = {
  philippe: [
    '49.3 : {a} passe en force {zone}',
    'VOTE BLOQUÉ : {a} engage le 49.3, le bas-côté ne compte plus',
    '{a} dégaine le 49.3 {zone} : adoption sans débat',
    'Passage en force {zone} : {a} s’affranchit du hors-piste',
  ],
  lepen: [
    '{a} active sa signature {zone} : les poursuivants freinent',
    'Barrage {zone} : la signature de {a} ralentit le peloton',
    '{a} sort sa botte secrète, bouchon garanti derrière',
    'SIGNATURE : {a} verrouille la trajectoire {zone}',
  ],
  macron: [
    '{a}, en même temps, attaque et défend {zone}',
    'EN MÊME TEMPS : {a} accélère et protège à la fois',
    '{a} active « En même temps » : à droite et à gauche de la piste',
    'Invité surprise {zone} : la signature de {a} brouille les lignes',
  ],
  roussel: [
    'Plateau de fromages : {a} régale {zone}',
    'GASTRONOMIE : {a} sort le plateau, la piste fond de plaisir',
    '{a} lance l’apéritif {zone} : le peloton cale',
    'Pause fromage {zone} : signée {a}',
  ],
  riner: [
    '{a} enfile le kimono : la piste devient un tatami',
    'IPPON EN VUE : {a} active sa signature {zone}',
    '{a} salue l’arbitre {zone} : le combat commence',
    'JUDO : {a} passe à l’attaque {zone}',
  ],
  trump: [
    '{a} ouvre un péage {zone} : préparez la monnaie',
    'PÉAGE SURPRISE {zone} : {a} passe à la caisse',
    '{a} installe un guichet doré {zone}, les voisins vident leurs poches',
    'ÉCONOMIE : {a} compte ses pièces {zone}',
  ],
};

/** Signatures dont le nom n'est jamais cité par le bandeau (on décrit l'effet, pas la mesure). */
export const SIG_NAME_HIDDEN: readonly string[] = ['lepen', 'trump'];

/**
 * Dépêches jamais écrites quand ce pilote y est nommé ({a} ou {b}), par position dans `NEWS_LINES` (même ordre dans les
 * traductions). Trump : ni attaque ni artillerie, ni recomptage, ni résultat concédé, ni élection en suspens.
 */
export const NEWS_AVOID: Readonly<Record<string, Partial<Record<NewsKind, readonly number[]>>>> = {
  trump: { hit: [2, 4], record: [3], finish: [3], finishGuest: [0, 2] },
};

/** Hors élection de 2027 (invités, anciens candidats et présidents) : jamais présentés comme candidats. */
export const GUEST_IDS: readonly string[] = ['macron', 'merkel', 'merz', 'hollande', 'poutou', 'boutin', 'cheminade', 'washington', 'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'tondelier', 'joly', 'bardella', 'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'jmlepen', 'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand', 'trump'];

/** Nom court affiché dans le bandeau (repli : dernier mot du nom complet). */
export const SHORT_NAMES: Readonly<Record<string, string>> = {
  lepen: 'Le Pen',
  bardella: 'Bardella',
  philippe: 'Philippe',
  attal: 'Attal',
  retailleau: 'Retailleau',
  lisnard: 'Lisnard',
  melenchon: 'Mélenchon',
  glucksmann: 'Glucksmann',
  roussel: 'Roussel',
  zemmour: 'Zemmour',
  villepin: 'Villepin',
  arthaud: 'Arthaud',
  riner: 'Riner',
  macron: 'Macron',
  merkel: 'Merkel',
  merz: 'Merz',
  hollande: 'Hollande',
  poutou: 'Poutou',
  boutin: 'Boutin',
  lassalle: 'Lassalle',
  cheminade: 'Cheminade',
  washington: 'Washington',
  royal: 'Royal',
  sarkozy: 'Sarkozy',
  bayrou: 'Bayrou',
  pecresse: 'Pécresse',
  hamon: 'Hamon',
  dupontaignan: 'Dupont-Aignan',
  tondelier: 'Tondelier',
  joly: 'Joly',
  bove: 'Bové',
  besancenot: 'Besancenot',
  laguiller: 'Laguiller',
  cope: 'Copé',
  hue: 'Hue',
  taubira: 'Taubira',
  durif: 'Durif',
  jmlepen: 'J.-M. Le Pen',
  coluche: 'Coluche',
  balladur: 'Balladur',
  degaulle: 'De Gaulle',
  chirac: 'Chirac',
  giscard: 'Giscard',
  mitterrand: 'Mitterrand',
  trump: 'Trump',
};

export function shortName(c: { id: string; name: string }): string {
  const s = SHORT_NAMES[c.id];
  if (s) return s;
  const parts = c.name.trim().split(/\s+/);
  return parts[parts.length - 1] || c.name;
}

/** Zones nommées le long d'un circuit : `[t de début, complément de lieu]`, t croissant à partir de 0. */
export type ZoneTable = readonly (readonly [number, string])[];

export interface NewsTrackInfo {
  /** Complément de lieu de la ville (« à Hambourg »). */
  city: string;
  /**
   * Zones (approximatives, d'après DESIGN.md §7 et les en-têtes de `src/track/cities/*`). Lieux de culte
   * volontairement absents (garde-fous §1) : on nomme la rue ou la place voisine.
   */
  zones: ZoneTable;
}

export const NEWS_TRACKS: Readonly<Record<string, NewsTrackInfo>> = {
  /** Circuit non répertorié : texte neutre, jamais le lieu d'un autre circuit. */
  inconnu: { city: 'sur le circuit', zones: [[0, 'dans un virage']] },
  test: { city: 'au rond-point de la République', zones: [[0, 'sur le rond-point de la République']] },
  hambourg: {
    city: 'à Hambourg',
    zones: [
      [0, 'devant l’Elbphilharmonie'],
      [0.06, 'dans la Speicherstadt'],
      [0.27, 'aux Landungsbrücken'],
      [0.33, 'dans le vieux tunnel de l’Elbe'],
      [0.4, 'sur le port à conteneurs'],
      [0.57, 'sur la Köhlbrandbrücke'],
      [0.75, 'sous le clocher du Michel'],
      [0.95, 'devant l’Elbphilharmonie'],
    ],
  },
  monistrol: {
    city: 'à Monistrol-sur-Loire',
    zones: [
      [0, 'sur la place de la Victoire'],
      [0.05, 'dans les ruelles pavées'],
      [0.205, 'dans la campagne vellave'],
      [0.305, 'dans les gorges du Bilhard'],
      [0.6, 'au-dessus de la Marmite de Géants'],
      [0.645, 'dans les gorges du Bilhard'],
      [0.675, 'dans les prés'],
      [0.8, 'au pied du Château des Évêques'],
      [0.94, 'sur la place de la Victoire'],
    ],
  },
  lyon: {
    city: 'à Lyon',
    zones: [
      [0, 'place Bellecour'],
      [0.07, 'devant l’Opéra'],
      [0.12, 'dans le tunnel de la Croix-Rousse'],
      [0.27, 'sur le pont Churchill'],
      [0.32, 'sur les berges du Rhône'],
      [0.45, 'sur le pont de la Guillotière'],
      [0.5, 'sur la Presqu’île'],
      [0.6, 'dans le Vieux-Lyon'],
      [0.72, 'dans les lacets de Fourvière'],
      [0.88, 'sur le pont Bonaparte'],
      [0.94, 'place Bellecour'],
    ],
  },
  lille: {
    city: 'à Lille',
    zones: [
      [0, 'sur la Grand-Place'],
      [0.12, 'dans la cour de la Vieille Bourse'],
      [0.22, 'sur les pavés du Vieux-Lille'],
      [0.38, 'autour de la Citadelle'],
      [0.58, 'sur le boulevard Vauban'],
      [0.72, 'à la Porte de Paris'],
      [0.85, 'au pied du Beffroi'],
    ],
  },
  paris: {
    city: 'à Paris',
    zones: [
      [0, 'place de la Concorde'],
      [0.054, 'sur les Champs-Élysées'],
      [0.199, 'autour de l’Arc de Triomphe'],
      [0.295, 'avenue d’Iéna'],
      [0.395, 'sous la Tour Eiffel'],
      [0.468, 'sur les quais de Seine'],
      [0.585, 'sur l’île de la Cité'],
      [0.656, 'dans la cour du Louvre'],
      [0.72, 'sur la Butte Montmartre'],
      [0.833, 'dans la descente de la Butte'],
      [0.924, 'devant le Palais de l’Élysée'],
      [0.978, 'rue Royale'],
    ],
  },
  rome: {
    city: 'à Rome',
    zones: [
      [0, 'devant le Colisée'],
      [0.074, 'sur la Via dei Fori Imperiali'],
      [0.225, 'piazza Venezia'],
      [0.277, 'dans les ruelles de Trevi'],
      [0.4, 'piazza Navona'],
      [0.495, 'sur les berges du Tibre'],
      [0.627, 'sur la rampe du château Saint-Ange'],
      [0.677, 'sur la Via della Conciliazione'],
      [0.88, 'au Circo Massimo'],
    ],
  },
  berlin: {
    city: 'à Berlin',
    zones: [
      [0, 'devant la Porte de Brandebourg'],
      [0.055, 'devant le Reichstag'],
      [0.145, 'dans le Tiergarten'],
      [0.235, 'autour de la Colonne de la Victoire'],
      [0.335, 'sur la Potsdamer Platz'],
      [0.45, 'à Checkpoint Charlie'],
      [0.61, 'le long de l’East Side Gallery'],
      [0.77, 'sur l’Oberbaumbrücke'],
      [0.84, 'au pied de la tour de télévision'],
      [0.895, 'sur l’île aux Musées'],
      [0.955, 'sur Unter den Linden'],
    ],
  },
  marseille: {
    city: 'à Marseille',
    zones: [
      [0, 'sur le quai des Belges'],
      [0.05, 'sur le Vieux-Port'],
      [0.145, 'dans la montée de la Bonne Mère'],
      [0.435, 'sur la Corniche'],
      [0.556, 'au-dessus du vallon des Auffes'],
      [0.6, 'sur la Corniche'],
      [0.66, 'devant le Mucem'],
      [0.71, 'dans le Panier'],
      [0.945, 'sur le quai des Belges'],
    ],
  },
  bruxelles: {
    city: 'à Bruxelles',
    zones: [
      [0, 'sur la Grand-Place'],
      [0.04, 'près des Galeries Saint-Hubert'],
      [0.22, 'au mont des Arts'],
      [0.4, 'au rond-point Schuman'],
      [0.57, 'sous les arcades du Cinquantenaire'],
      [0.69, 'face à l’Atomium'],
      [0.81, 'devant le Manneken-Pis'],
      [0.94, 'sur la Grand-Place'],
    ],
  },
  londres: {
    city: 'à Londres',
    zones: [
      [0, 'devant Big Ben'],
      [0.14, 'sur le pont de Westminster'],
      [0.2, 'sur la South Bank'],
      [0.51, 'sur Tower Bridge'],
      [0.58, 'dans la City'],
      [0.89, 'à Piccadilly Circus'],
      [0.975, 'devant Big Ben'],
    ],
  },
  venise: {
    city: 'à Venise',
    zones: [
      [0, 'sur la place Saint-Marc'],
      [0.1, 'sur la Riva degli Schiavoni'],
      [0.31, 'dans les ruelles'],
      [0.77, 'sur le pont du Rialto'],
      [0.825, 'le long du Grand Canal'],
      [0.97, 'sur la place Saint-Marc'],
    ],
  },
  repas: {
    city: 'à la table de l’Élysée',
    zones: [
      [0, 'entre les assiettes'],
      [0.13, 'près du plateau de fromages'],
      [0.245, 'entre les assiettes'],
      [0.5, 'sous les lustres'],
      [0.6, 'entre les verres'],
      [0.735, 'sur la serviette pliée'],
      [0.8, 'entre les assiettes'],
    ],
  },
  // « Chambre d’enfant » écarté : « enfant » est dans `NEWS_FORBIDDEN`.
  chambre: {
    city: 'dans la Chambre',
    zones: [
      [0, 'sur le tapis'],
      [0.16, 'sur la règle graduée'],
      [0.265, 'sur le bureau'],
      [0.398, 'entre le bureau et le lit'],
      [0.43, 'sur l’oreiller'],
      [0.545, 'sur la couette'],
      [0.635, 'au pied du lit'],
      [0.895, 'sur l’étagère'],
      [0.945, 'sur le tapis'],
    ],
  },
  musee: {
    city: 'au musée endormi',
    zones: [
      [0, 'devant la pyramide'],
      [0.01, 'sous la pyramide'],
      [0.053, 'dans le grand hall'],
      [0.109, 'dans le grand escalier'],
      [0.16, 'devant la statue ailée'],
      [0.212, 'dans la galerie dorée'],
      [0.294, 'dans le salon rouge'],
      [0.375, 'dans la très longue galerie'],
      [0.552, 'devant le tout petit portrait'],
      [0.663, 'dans le fossé'],
      [0.697, 'autour du donjon'],
      [0.784, 'dans la cour des sculptures'],
      [0.87, 'sous le passage voûté'],
      [0.903, 'sur l’esplanade'],
    ],
  },
  stade: {
    city: 'au Grand Stade',
    zones: [
      [0, 'devant le stade'],
      [0.025, 'dans le tunnel des vestiaires'],
      [0.066, 'sur la pelouse'],
      [0.105, 'devant la cage de Huit-Gants'],
      [0.13, 'sur la rampe de la pelouse montante'],
      [0.16, 'dans la boîte à spectacles'],
      [0.285, 'dans la montée des tribunes'],
      [0.395, 'sur la coursive'],
      [0.485, 'au-dessus de la pelouse'],
      [0.52, 'le long du terrain'],
      [0.625, 'dans le tunnel des supporters'],
      [0.668, 'sur le parvis'],
      [0.735, 'devant la friterie'],
      [0.8, 'au village des supporters'],
    ],
  },
  /** Venise, « Acqua alta ». */
  acqua: {
    city: 'à Venise, les bottes aux pieds',
    zones: [
      [0, 'sur la place Saint-Marc'],
      [0.036, 'sur les passerelles de la place'],
      [0.108, 'sur la Riva degli Schiavoni'],
      [0.31, 'dans les ruelles inondées'],
      [0.355, 'devant la passerelle des chats'],
      [0.42, 'dans les ruelles'],
      [0.77, 'sur le pont du Rialto'],
      [0.825, 'le long du Grand Canal'],
      [0.97, 'sur la place Saint-Marc'],
    ],
  },
  /** Le Lou-vroum, « Vernissage ». */
  vernissage: {
    city: 'au vernissage',
    zones: [
      [0, 'devant le ruban coupé'],
      [0.01, 'sous la pyramide'],
      [0.053, 'devant la fontaine de jus'],
      [0.109, 'dans le grand escalier'],
      [0.16, 'devant l’orchestre de chambre'],
      [0.212, 'dans la galerie dorée'],
      [0.294, 'au buffet du salon rouge'],
      [0.375, 'dans la très longue galerie'],
      [0.552, 'devant le portrait bavard'],
      [0.663, 'dans le fossé'],
      [0.697, 'autour du donjon'],
      [0.784, 'devant le grand fromage'],
      [0.87, 'sous le passage voûté'],
      [0.903, 'sur le tapis rouge'],
    ],
  },
  /** Le Grand Stade, « Soir de concert ». */
  concert: {
    city: 'au Grand Stade',
    zones: [
      [0, 'devant le stade'],
      [0.025, 'dans le tunnel des loges'],
      [0.066, 'sur la pelouse'],
      [0.105, 'devant le mur d’enceintes'],
      [0.13, 'sur la rampe de la scène'],
      [0.16, 'sous la scène'],
      [0.285, 'dans la montée des tribunes'],
      [0.395, 'sur la coursive'],
      [0.485, 'au-dessus de la pelouse'],
      [0.52, 'le long de la passerelle lumineuse'],
      [0.625, 'dans le tunnel des choristes'],
      [0.668, 'sur le parvis'],
      [0.735, 'devant le stand de bouchons d’oreilles'],
      [0.8, 'dans la file des toilettes'],
    ],
  },
  saintquentin: {
    city: 'à Saint-Quentin',
    zones: [
      [0, 'devant la maison jaune'],
      [0.012, 'rue Mulot'],
      [0.1, 'au rond-point'],
      [0.138, 'boulevard Roosevelt'],
      [0.223, 'sous les platanes du parc'],
      [0.308, 'autour du kiosque à musique'],
      [0.344, 'rue du Moulin'],
      [0.41, 'rue des Jacobins'],
      [0.48, 'au pied de la flèche'],
      [0.556, 'derrière la basilique'],
      [0.629, 'devant la tour blanche'],
      [0.708, 'rue Raspail'],
      [0.801, 'dans la longue descente vers l’arrivée'],
      [0.926, 'dans la rue du départ'],
    ],
  },
  saintefoy: {
    city: 'à Sainte-Foy-lès-Lyon',
    zones: [
      [0, 'dans la rue du départ'],
      [0.1, 'entre les pavillons'],
      [0.22, 'dans l’allée du domaine'],
      [0.28, 'dans les jardins à la française'],
      [0.335, 'autour du bassin'],
      [0.38, 'dans la descente du bois'],
      [0.415, 'au grand saut du bois'],
      [0.465, 'au fond du bois'],
      [0.5, 'entre les murs de galets'],
      [0.58, 'dans la montée du village'],
      [0.645, 'devant les étals du primeur'],
      [0.7, 'dans la grande rue'],
      [0.745, 'au milieu des caddies'],
      [0.84, 'dans la ruelle'],
      [0.92, 'au dernier carrefour'],
    ],
  },
  caventou: {
    city: 'à Lille-Sud',
    zones: [
      [0, 'rue Caventou'],
      [0.032, 'sous l’arche d’escalade du square'],
      [0.103, 'rue Le Fort'],
      [0.167, 'rue Abélard'],
      [0.21, 'rue Michel-Ange'],
      [0.28, 'rue Berthelot'],
      [0.346, 'sur le parking de la grande barre'],
      [0.413, 'sous la grande barre'],
      [0.435, 'devant l’école'],
      [0.462, 'rue d’Arsonval'],
      [0.52, 'rue Louis Spriet'],
      [0.637, 'sur la vieille voie ferrée'],
      [0.874, 'devant la résidence'],
      [0.927, 'rue Abélard'],
      [0.969, 'rue Caventou'],
    ],
  },
  stadtpark: {
    city: 'au Stadtpark de Hambourg',
    zones: [
      [0, 'dans l’Ohlsdorfer Straße'],
      [0.022, 'devant la place du marché de Winterhude'],
      [0.05, 'dans l’Alsterdorfer Straße'],
      [0.1, 'sur les pavés de la Himmelstraße'],
      [0.188, 'sur l’Ohlsdorfer Straße, au bord du parc'],
      [0.265, 'sur le Jahnring'],
      [0.347, 'dans la forêt de l’Otto-Wels-Straße'],
      [0.42, 'sur le grand axe du parc'],
      [0.47, 'au pied du planétarium'],
      [0.55, 'sur le grand axe du parc'],
      [0.628, 'sous les chênes de l’Otto-Wels-Straße'],
      [0.72, 'devant les villas du Südring'],
      [0.788, 'le long du Grasweg'],
      [0.882, 'dans l’Ulmenstraße'],
      [0.975, 'dans l’Ohlsdorfer Straße'],
    ],
  },
  marches: {
    city: 'sur les Marches du pouvoir',
    zones: [
      [0, 'au pied des marches'],
      [0.12, 'dans la montée'],
      [0.31, 'au bord du vide'],
      [0.64, 'au sommet'],
      [0.75, 'en parachute'],
      [0.8, 'sur le toboggan'],
      [0.92, 'au pied des marches'],
    ],
  },
};

/**
 * Identifiant de circuit déduit du nom de `TrackData` (« Hambourg — Hafen Grand Prix » → 'hambourg'), suffixe de variante
 * accepté ; `'inconnu'` si le circuit n'est pas répertorié.
 */
export function newsTrackKey(trackName: string): string {
  const n = trackName.toLowerCase();
  if (n.includes('lou-vroum')) return 'musee';
  if (n.includes('grand stade')) return 'stade';
  if (n.includes('sainte-foy')) return 'saintefoy'; // avant « lyon »
  if (n.includes('saint-quentin')) return 'saintquentin';
  if (n.includes('stadtpark')) return 'stadtpark';
  if (n.includes('hambourg') || n.includes('hafen')) return 'hambourg';
  if (n.includes('monistrol') || n.includes('bilhard')) return 'monistrol';
  if (n.includes('lyon') || n.includes('deux fleuves')) return 'lyon';
  if (n.includes('caventou')) return 'caventou'; // avant Lille
  if (n.includes('lille') || n.includes('pavés du nord')) return 'lille';
  if (n.includes('paris') || n.includes('étoile')) return 'paris';
  if (n.includes('rome') || n.includes('sette colli')) return 'rome';
  if (n.includes('berlin') || n.includes('spree express')) return 'berlin';
  if (n.includes('marseille') || n.includes('bonne mère')) return 'marseille';
  if (n.includes('bruxelles') || n.includes('grand-place')) return 'bruxelles';
  if (n.includes('londres') || n.includes('thames')) return 'londres';
  if (n.includes('venise') || n.includes('canali')) return 'venise';
  if (n.includes('repas présidentiel')) return 'repas';
  if (n.includes('la chambre')) return 'chambre';
  if (n.includes('marches du pouvoir')) return 'marches';
  if (n.includes('rond-point de la république')) return 'test';
  return 'inconnu';
}

/** Clé des lieux cités par le bandeau : celle du circuit, sauf pour un mode qui a ses propres lieux. */
export function newsPlaceKey(trackName: string): string {
  const n = trackName.toLowerCase();
  if (n.includes('vernissage')) return 'vernissage';
  if (n.includes('acqua alta')) return 'acqua';
  return n.includes('soir de concert') ? 'concert' : newsTrackKey(trackName);
}

/** Complément de lieu de la ville, dans la langue affichée. */
export function cityPlace(trackKey: string): string {
  const key = NEWS_TRACKS[trackKey] ? trackKey : 'inconnu';
  return langContent()?.newsPlaces[key]?.city ?? NEWS_TRACKS[key].city;
}

/** Complément de lieu à la position `t` (0..1) du circuit, dans la langue affichée. */
export function zoneAt(trackKey: string, t: number): string {
  const key = NEWS_TRACKS[trackKey] ? trackKey : 'inconnu';
  const z = NEWS_TRACKS[key].zones;
  const tt = t - Math.floor(t);
  let at = 0;
  for (let i = 0; i < z.length; i++) {
    if (z[i][0] <= tt) at = i;
    else break;
  }
  return langContent()?.newsPlaces[key]?.zones[at] ?? z[at][1];
}

/** Variables d'un gabarit (toutes optionnelles). */
export interface NewsVars {
  a?: string;
  b?: string;
  zone?: string;
  city?: string;
  n?: string;
  sig?: string;
  pct?: string;
  delta?: string;
  d?: string;
  time?: string;
  sc?: string;
}

const TOKEN = /\{(a|b|zone|city|n|sig|pct|delta|d|time|sc)(?:#([^|}]*)\|([^}]*))?\}/g;

/** Remplit un gabarit ; un jeton absent est remplacé par une chaîne vide, puis les espaces sont normalisés. */
export function fillNews(tpl: string, v: NewsVars): string {
  return elideTemplate(tpl, v as Readonly<Record<string, unknown>>)
    .replace(TOKEN, (_m, k: keyof NewsVars, one: string | undefined, many: string | undefined) => (one === undefined ? (v[k] ?? '') : isSingular(Number(v[k])) ? one : (many ?? '')))
    .replace(/\s+([,:)])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Mots et racines interdits dans le bandeau (garde-fous DESIGN.md §1 : justice, immigration, religion,
 * origine, vie privée, santé, violence réelle). Vérifié par les tests unitaires sur tous les gabarits.
 */
export const NEWS_FORBIDDEN: readonly string[] = [
  'procès', 'tribunal', 'juge', 'justice', 'judiciaire', 'condamn', 'prison', 'bracelet', 'inéligib', 'avocat',
  'mise en examen', 'enquête judiciaire', 'affaire', 'migr', 'étranger', 'frontière', 'douane', 'expuls',
  'religi', 'islam', 'musulman', 'juif', 'chrétien', 'catholique', 'église', 'mosquée', 'pape', 'vatican',
  'famille', 'épouse', 'mari ', 'enfant', 'santé', 'malad', 'origine', 'ethni', 'haine', 'nazi', 'fasc',
  'facho', 'terror', 'mort', 'tuer', 'cadavre', 'drogue',
];
