/**
 * Personnalités des bots (DESIGN §6) : les pilotes ne conduisent pas pareil.
 * Caricature bon enfant : traits de pilotage et goûts en objets, jamais d'avantage physique.
 *
 * - `aggression` (0..1) : délai d'objet plus court, cône de tir plus large, frôle les rivaux (évitement réduit),
 *   entre en drift plus tôt.
 * - `caution` (0..1) : marge de vitesse en virage (lacet admissible réduit), évitement des pièges plus large.
 * - `lineBias` (m, + = droite) : côté préféré de la route (aux niveaux où la ligne perso compte encore).
 * - `itemStyle` : 'attack' tire dès que possible, 'defense' garde bouclier / Sondage-Téléguidé en protection,
 *   'balanced' entre les deux.
 */
export type ItemStyle = 'attack' | 'defense' | 'balanced';

export interface Personality {
  aggression: number;
  caution: number;
  lineBias: number;
  itemStyle: ItemStyle;
}

export const DEFAULT_PERSONALITY: Readonly<Personality> = { aggression: 0.5, caution: 0.5, lineBias: 0, itemStyle: 'balanced' };

/** Table par `CharacterDef.id`. */
export const PERSONALITIES: Readonly<Record<string, Personality>> = {
  // Serre la droite de la route, ferme la porte derrière elle.
  lepen: { aggression: 0.6, caution: 0.5, lineBias: 1.2, itemStyle: 'defense' },
  // Jeune pousse pressée : tout, tout de suite.
  bardella: { aggression: 0.8, caution: 0.25, lineBias: 1.5, itemStyle: 'attack' },
  // Le métronome du Havre : propre, régulier.
  philippe: { aggression: 0.4, caution: 0.6, lineBias: 0, itemStyle: 'balanced' },
  // Premier de la classe : vite, mais en cochant toutes les cases.
  attal: { aggression: 0.6, caution: 0.4, lineBias: -0.5, itemStyle: 'balanced' },
  // L'ordre avant tout : respecte les limitations… presque.
  retailleau: { aggression: 0.5, caution: 0.75, lineBias: 1, itemStyle: 'defense' },
  // Le maire de la Croisette : joue placé.
  lisnard: { aggression: 0.45, caution: 0.55, lineBias: 0.5, itemStyle: 'balanced' },
  // Tribun : fonce à gauche et dégaine sans prévenir.
  melenchon: { aggression: 0.9, caution: 0.2, lineBias: -1.5, itemStyle: 'attack' },
  // Diplomate européen : défensif, attend le bon moment.
  glucksmann: { aggression: 0.35, caution: 0.65, lineBias: -1, itemStyle: 'defense' },
  // Bon vivant : freine pour l'apéro, mais pousse fort dans le tas.
  roussel: { aggression: 0.7, caution: 0.45, lineBias: -1.2, itemStyle: 'attack' },
  // Polémiste : coupe la route à tout le monde.
  zemmour: { aggression: 0.85, caution: 0.3, lineBias: 1.8, itemStyle: 'attack' },
  // Grand discours, grandes trajectoires : élégant et prudent.
  villepin: { aggression: 0.4, caution: 0.7, lineBias: 0, itemStyle: 'balanced' },
  // Lutte des classes : attaque les premiers.
  arthaud: { aggression: 0.75, caution: 0.35, lineBias: -1.8, itemStyle: 'attack' },
  // Le judoka : contact assumé.
  riner: { aggression: 0.9, caution: 0.4, lineBias: 0, itemStyle: 'attack' },
  // En même temps : à droite ET à gauche, attaque ET défense.
  macron: { aggression: 0.55, caution: 0.5, lineBias: 0, itemStyle: 'balanced' },
  // Mutti : calme olympien, gestion de bon père de famille.
  merkel: { aggression: 0.3, caution: 0.8, lineBias: 0.3, itemStyle: 'defense' },
  // Le Chancelier pressé : rigueur allemande, trajectoire au cordeau.
  merz: { aggression: 0.55, caution: 0.6, lineBias: 0.8, itemStyle: 'balanced' },
  // La synthèse : au milieu de la route, il laisse venir.
  hollande: { aggression: 0.35, caution: 0.6, lineBias: 0.2, itemStyle: 'balanced' },
  // Direct, sans costume ni prudence.
  poutou: { aggression: 0.7, caution: 0.35, lineBias: -1.6, itemStyle: 'attack' },
  // Ferme la porte (et les volets) derrière elle.
  boutin: { aggression: 0.45, caution: 0.65, lineBias: 1.1, itemStyle: 'defense' },
  // Berger tranquille : large dans les épingles, solide dans le troupeau.
  lassalle: { aggression: 0.6, caution: 0.55, lineBias: -0.6, itemStyle: 'balanced' },
  // Trajectoire de fusée : tout droit, puis on corrige.
  cheminade: { aggression: 0.5, caution: 0.4, lineBias: 0.9, itemStyle: 'balanced' },
  // Le général : posé, mais il ne recule pas.
  washington: { aggression: 0.55, caution: 0.7, lineBias: 0.4, itemStyle: 'defense' },
  // Le sourire et les belles courbes : elle se protège, puis repart.
  royal: { aggression: 0.4, caution: 0.6, lineBias: -0.9, itemStyle: 'defense' },
  // Toujours en foulée : pressé, à droite, sans temps mort.
  sarkozy: { aggression: 0.8, caution: 0.3, lineBias: 1.3, itemStyle: 'attack' },
  // Le centre, rien que le centre, à allure de labour.
  bayrou: { aggression: 0.5, caution: 0.7, lineBias: 0, itemStyle: 'balanced' },
  // Tout est calculé : deux tiers de prudence, un tiers d'attaque.
  pecresse: { aggression: 0.35, caution: 0.67, lineBias: 0.7, itemStyle: 'defense' },
  // Partageur : laisse de la place à tout le monde.
  hamon: { aggression: 0.35, caution: 0.45, lineBias: -1.1, itemStyle: 'balanced' },
  // Ne fait que passer.
  dupontaignan: { aggression: 0.6, caution: 0.4, lineBias: 1.6, itemStyle: 'balanced' },
  // Enjouée, à gauche, garde toujours un peu de réserve.
  tondelier: { aggression: 0.6, caution: 0.4, lineBias: -1.0, itemStyle: 'balanced' },
  // Posée et précise : rien de trop.
  joly: { aggression: 0.4, caution: 0.6, lineBias: -0.8, itemStyle: 'defense' },
  // Solide sur ses roues, à gauche, pas pressé.
  bove: { aggression: 0.6, caution: 0.5, lineBias: -1.2, itemStyle: 'balanced' },
  // En tournée : vif, serré, toujours en avance.
  besancenot: { aggression: 0.75, caution: 0.3, lineBias: -1.5, itemStyle: 'attack' },
  // Une ligne, et elle s'y tient.
  laguiller: { aggression: 0.5, caution: 0.55, lineBias: -1.4, itemStyle: 'balanced' },
  // Passe à droite.
  cope: { aggression: 0.65, caution: 0.4, lineBias: 1.2, itemStyle: 'attack' },
  // Débonnaire : laisse venir, puis s'adapte.
  hue: { aggression: 0.4, caution: 0.6, lineBias: -0.7, itemStyle: 'balanced' },
  // Assurée : elle tient sa trajectoire.
  taubira: { aggression: 0.5, caution: 0.55, lineBias: -0.5, itemStyle: 'defense' },
  // Flâneur : large, sans se presser.
  durif: { aggression: 0.2, caution: 0.65, lineBias: 0.3, itemStyle: 'defense' },
  // Jamais tiré au sort ; seulement s'il remplace un joueur parti ou s'il est imposé.
  jmlepen: { aggression: 0.6, caution: 0.4, lineBias: 1.4, itemStyle: 'balanced' },
  // Farceur et vif.
  coluche: { aggression: 0.65, caution: 0.3, lineBias: -0.4, itemStyle: 'attack' },
  // Posé, sans un écart.
  balladur: { aggression: 0.3, caution: 0.7, lineBias: 0.8, itemStyle: 'defense' },
  // Tout droit, et on lui laisse la place.
  degaulle: { aggression: 0.55, caution: 0.6, lineBias: 0.2, itemStyle: 'balanced' },
  // Fonceur : va vers tout le monde.
  chirac: { aggression: 0.75, caution: 0.35, lineBias: 1.0, itemStyle: 'attack' },
  // Belles trajectoires, larges et souples.
  giscard: { aggression: 0.35, caution: 0.6, lineBias: 0.6, itemStyle: 'balanced' },
  // Laisse venir, sans se presser.
  mitterrand: { aggression: 0.4, caution: 0.65, lineBias: -0.8, itemStyle: 'defense' },
  // Prend toute la place, sans détour.
  trump: { aggression: 0.75, caution: 0.3, lineBias: 0.5, itemStyle: 'attack' },
};

export function getPersonality(characterId: string): Readonly<Personality> {
  return PERSONALITIES[characterId] ?? DEFAULT_PERSONALITY;
}
