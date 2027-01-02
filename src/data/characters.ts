/**
 * Ajouter un pilote : une entrée ici avec `group` (jamais 'candidat' pour qui ne se présente pas en 2027),
 * 'invite' pour un étranger (l'onglet du choix du pilote en découle, `driverGroups.ts`),
 * `cast` (distribution : 'main' pour tout candidat 2027 et les figures marquantes, sinon 'bonus'),
 * un `camp` (mode Coalitions, DESIGN §17.1 ; au moindre doute 'sans-boussole') et `NET_PROTOCOL_VERSION` + 1 (tirage des adversaires en ligne). Grille, filtres et adversaires suivent la liste.
 *
 * Roster (DESIGN.md §4.2, couleurs §4.3, répliques §4.4). Stats 1..5, total 12 pour tous.
 * `signature.id` = id du pilote (utilisé par src/items).
 * `kartShape` = variante de silhouette procédurale lue par render/KartModel :
 *   'gros' (berline/carré), 'long' (allongé/limousine), 'fin' (compact/léger), 'haut' (tribune/camionnette), 'standard'.
 */
import type { CharacterDef, DriverCast } from '../core/types';
import { mulberry32 } from '../core/rng';

export type KartShape = 'gros' | 'long' | 'fin' | 'haut' | 'standard';

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'lepen',
    name: 'Marine Le Pen',
    group: 'candidat',
    cast: 'main',
    camp: 'droite',
    status: 'Déclarée (RN)',
    category: 'lourd',
    stats: { speed: 4, acceleration: 2, handling: 2, weight: 4 },
    colors: { body: 0x0d378a, accent: 0xffffff, driver: 0x1b1b2f },
    kartShape: 'gros',
    signature: {
      id: 'lepen',
      name: 'Douane !',
      description:
        'Un poste-frontière tombe 6 m derrière toi et ferme la moitié de la piste (max 9 m) de ton côté pendant 5 s : au contact, vitesse max ×0,6 pendant 0,8 s.',
      cooldown: 28,
      short: 'Douane ! — barrière derrière, coupe la moitié de la piste',
      icon: 'barrier',
    },
    unlocked: true,
    catchphrase: 'Contrôle !',
    // Clins d'œil visuels demandés par le PO (DESIGN §1 exception, §4.2, §4.5) : aucun effet de jeu, aucun texte.
    accessories: ['bracelet', 'windTurbineRoof'],
  },
  {
    id: 'bardella',
    name: 'Jordan Bardella',
    group: 'ancien',
    cast: 'main',
    camp: 'droite',
    status: 'Président du RN',
    category: 'léger',
    stats: { speed: 3, acceleration: 4, handling: 4, weight: 1 },
    colors: { body: 0x2e5fbf, accent: 0xffffff, driver: 0x0d1b3d },
    kartShape: 'fin',
    signature: {
      id: 'bardella',
      name: 'Selfie-flash',
      description: 'Un flash devant toi (cône de 25 m) éblouit les rivaux pendant 1 s : ils voient mal la route.',
      cooldown: 24,
      short: 'Selfie-flash — éblouit les karts devant pendant 1 s',
      icon: 'phoneFlash',
    },
    unlocked: true,
  },
  {
    id: 'philippe',
    name: 'Édouard Philippe',
    group: 'candidat',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Déclaré (Horizons)',
    category: 'moyen',
    stats: { speed: 3, acceleration: 3, handling: 3, weight: 3 },
    colors: { body: 0x0000ba, accent: 0xffc83d, driver: 0x2a2a3a },
    kartShape: 'standard',
    signature: {
      id: 'philippe',
      name: '49.3 Turbo',
      description: 'Boost 2 s ×1,35 qui ignore le hors-piste et traverse les pièges : adopté sans vote.',
      cooldown: 32,
      short: '49.3 Turbo — boost 2 s qui ignore le hors-piste',
      icon: 'arrow493',
    },
    unlocked: true,
  },
  {
    id: 'attal',
    name: 'Gabriel Attal',
    group: 'candidat',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Déclaré (Renaissance)',
    category: 'léger',
    stats: { speed: 2, acceleration: 5, handling: 3, weight: 2 },
    colors: { body: 0xffd600, accent: 0x0a2d6e, driver: 0x1f2a6b },
    kartShape: 'fin',
    signature: {
      id: 'attal',
      name: 'Turbo Jeunesse',
      description: 'Boost très court mais très fort : 0,8 s ×1,45.',
      cooldown: 18,
      short: 'Turbo Jeunesse — boost éclair, recharge rapide',
      icon: 'stopwatch',
    },
    unlocked: true,
  },
  {
    id: 'retailleau',
    name: 'Bruno Retailleau',
    group: 'candidat',
    cast: 'main',
    camp: 'droite',
    status: 'Déclaré (LR)',
    category: 'lourd',
    stats: { speed: 3, acceleration: 2, handling: 3, weight: 4 },
    colors: { body: 0x0066cc, accent: 0xe1000f, driver: 0x23324a },
    kartShape: 'long',
    signature: {
      id: 'retailleau',
      name: 'Sifflet de l’Ordre',
      description: 'Feu rouge géant : les karts jusqu’à 40 m devant roulent à ×0,7 pendant 1 s.',
      cooldown: 30,
      short: "Sifflet de l'Ordre — ralentit les karts juste devant",
      icon: 'whistle',
    },
    unlocked: true,
  },
  {
    id: 'lisnard',
    name: 'David Lisnard',
    group: 'candidat',
    cast: 'main',
    camp: 'droite',
    status: 'Déclaré (Nouvelle Énergie)',
    category: 'léger',
    stats: { speed: 3, acceleration: 3, handling: 4, weight: 2 },
    colors: { body: 0x00a0b0, accent: 0xff8a00, driver: 0xf2f2f2 },
    kartShape: 'fin',
    signature: {
      id: 'lisnard',
      name: 'Tapis Rouge',
      description: 'Déroule 15 m de tapis rouge devant pendant 8 s : boost 0,7 s ×1,35 pour TOUS ceux qui l’empruntent.',
      cooldown: 26,
      short: 'Tapis Rouge — tapis boost devant, pour tout le monde',
      icon: 'carpet',
    },
    unlocked: true,
  },
  {
    id: 'melenchon',
    name: 'Jean-Luc Mélenchon',
    group: 'candidat',
    cast: 'main',
    camp: 'gauche',
    status: 'Déclaré (LFI)',
    category: 'lourd',
    stats: { speed: 4, acceleration: 3, handling: 1, weight: 4 },
    colors: { body: 0x56277e, accent: 0xe53d40, driver: 0x2b2b2b },
    kartShape: 'haut',
    signature: {
      id: 'melenchon',
      name: 'Hologramme',
      description: 'Un clone translucide pendant 5 s : il attire les Sondages-Téléguidés et encaisse 1 coup.',
      cooldown: 26,
      short: 'Hologramme — un clone leurre qui encaisse 1 coup',
      icon: 'hologram',
    },
    unlocked: true,
    catchphrase: 'La République, c’est moi !',
  },
  {
    id: 'glucksmann',
    name: 'Raphaël Glucksmann',
    group: 'candidat',
    cast: 'main',
    camp: 'gauche',
    status: 'Déclaré (Place publique, primaire PS)',
    category: 'moyen',
    stats: { speed: 3, acceleration: 2, handling: 4, weight: 3 },
    colors: { body: 0xff8080, accent: 0x8a1f5c, driver: 0xf0529a },
    kartShape: 'standard',
    signature: {
      id: 'glucksmann',
      name: 'Étoiles d’Europe',
      description: '12 étoiles en orbite pendant 6 s : bloquent jusqu’à 3 projectiles.',
      cooldown: 30,
      short: "Étoiles d'Europe — 12 étoiles bloquent 3 tirs",
      icon: 'euStars',
    },
    unlocked: true,
  },
  {
    id: 'roussel',
    name: 'Fabien Roussel',
    group: 'candidat',
    cast: 'main',
    camp: 'gauche',
    status: 'Déclaré (PCF)',
    category: 'lourd',
    stats: { speed: 3, acceleration: 3, handling: 1, weight: 5 },
    colors: { body: 0xdd0000, accent: 0xffd700, driver: 0x3a2a20 },
    kartShape: 'haut',
    signature: {
      id: 'roussel',
      name: 'Plateau de Fromages',
      description: '3 flaques de fondue de 4 m derrière toi pendant 10 s : vitesse max ×0,6 dedans et 0,5 s après.',
      cooldown: 24,
      short: 'Plateau de Fromages — 3 flaques de fondue derrière',
      icon: 'cheese',
    },
    unlocked: true,
  },
  {
    id: 'zemmour',
    name: 'Éric Zemmour',
    group: 'candidat',
    cast: 'main',
    camp: 'droite',
    status: 'Déclaré (Reconquête)',
    category: 'léger',
    stats: { speed: 3, acceleration: 4, handling: 3, weight: 2 },
    colors: { body: 0x170066, accent: 0xe4002b, driver: 0x111111 },
    kartShape: 'haut',
    signature: {
      id: 'zemmour',
      name: 'Pavé',
      description: 'Un livre géant lancé en cloche retombe 35 m devant : culbute 1 s à moins de 3 m du point de chute.',
      cooldown: 28,
      short: 'Pavé — livre géant en cloche, fait culbuter',
      icon: 'book',
    },
    unlocked: true,
    catchphrase: 'Hein ?',
  },
  {
    id: 'villepin',
    name: 'Dominique de Villepin',
    shortName: 'Villepin',
    group: 'candidat',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Déclaré (La France humaniste)',
    category: 'moyen',
    stats: { speed: 4, acceleration: 2, handling: 3, weight: 3 },
    colors: { body: 0x1a3755, accent: 0xc9a24b, driver: 0xc8ccd4 },
    kartShape: 'long',
    signature: {
      id: 'villepin',
      name: 'Tirade',
      description: 'Une onde de choc oratoire (12 m devant) écarte les karts de 3 m, les freine (×0,6, 1 s) et balaie les objets posés.',
      cooldown: 26,
      short: 'Tirade — onde de choc qui repousse devant',
      icon: 'lectern',
    },
    unlocked: true,
  },
  {
    id: 'arthaud',
    name: 'Nathalie Arthaud',
    group: 'candidat',
    cast: 'main',
    camp: 'gauche',
    status: 'Déclarée (LO)',
    category: 'léger',
    stats: { speed: 2, acceleration: 4, handling: 5, weight: 1 },
    colors: { body: 0xaa0000, accent: 0xffffff, driver: 0x5a1a1a },
    kartShape: 'fin',
    signature: {
      id: 'arthaud',
      name: 'Grève',
      description: 'Un piquet de grève de 3 m de large, posé derrière toi pendant 6 s : on s’y cogne comme dans un mur.',
      cooldown: 24,
      short: 'Grève — piquet derrière, bloque comme un mur',
      icon: 'megaphone',
    },
    unlocked: true,
  },
  {
    id: 'riner',
    name: 'Teddy Riner',
    group: 'candidat',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Déclaré (indépendant)',
    category: 'lourd',
    stats: { speed: 4, acceleration: 2, handling: 1, weight: 5 },
    colors: { body: 0x1f4fa8, accent: 0xffffff, driver: 0xffffff },
    kartShape: 'gros',
    signature: {
      id: 'riner',
      name: 'Ippon',
      description: 'Saisit le kart le plus proche (6 m, devant ou à côté) et le projette : culbute 1 s puis ×0,6. Personne\u00a0? Boost «\u00a0Hajime\u00a0!\u00a0».',
      cooldown: 28,
      short: 'Ippon — projette le kart collé à toi, sinon boost',
      icon: 'blackBelt',
    },
    unlocked: true,
    catchphrase: 'Ippon !',
    accessories: ['judogi', 'blackBelt', 'goldMedals'],
  },
  {
    id: 'macron',
    name: 'Emmanuel Macron',
    group: 'invite',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Invité — Président, ne se représente pas',
    category: 'moyen',
    stats: { speed: 4, acceleration: 3, handling: 2, weight: 3 },
    colors: { body: 0x1f2a6b, accent: 0xffd600, driver: 0x0a1030 },
    kartShape: 'standard',
    signature: {
      id: 'macron',
      name: 'En même temps',
      description:
        'À la fois un boost 1,2 s ×1,35 ET un bouclier 4 s qui encaisse 1 coup (sauf la Motion de Censure).',
      cooldown: 30,
      short: 'En même temps — boost ET bouclier, à la fois',
      icon: 'arrowShield',
    },
    unlocked: true,
    catchphrase: 'For Sure !',
  },
  {
    id: 'merkel',
    name: 'Angela Merkel',
    group: 'invite',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Invitée — retraitée de la politique',
    category: 'lourd',
    stats: { speed: 3, acceleration: 2, handling: 2, weight: 5 },
    colors: { body: 0x1f1f23, accent: 0x1fa89a, driver: 0x1fa89a },
    kartShape: 'gros',
    signature: {
      id: 'merkel',
      name: 'Raute',
      description: 'Bouclier en losange 5 s qui renvoie le 1er projectile ; intact, il offre un boost « Wir schaffen das ».',
      cooldown: 30,
      short: 'Raute — bouclier qui renvoie le 1er tir',
      icon: 'raute',
    },
    unlocked: true,
  },
  {
    id: 'merz',
    name: 'Friedrich Merz',
    group: 'invite',
    cast: 'bonus',
    camp: 'sans-boussole',
    status: 'Invité — Chancelier fédéral',
    category: 'lourd',
    stats: { speed: 5, acceleration: 1, handling: 2, weight: 4 },
    colors: { body: 0xff8c00, accent: 0x151518, driver: 0x6b6f78 },
    kartShape: 'long',
    signature: {
      id: 'merz',
      name: 'Coucou du Sauerland',
      description: 'Un petit avion largue une caisse sur le kart le plus proche devant (80 m) : culbute 0,8 s. Personne ? Il te remorque : boost 0,6 s.',
      cooldown: 30,
      short: 'Coucou du Sauerland — avion qui largue une caisse devant',
      icon: 'plane',
    },
    unlocked: true,
  },
  // Anciens et invité (docs/pilotes-2.md) : `catchphrase` = citation de VERIFIED_QUOTES, jamais une blague (affichée entre guillemets).
  {
    id: 'hollande',
    name: 'François Hollande',
    group: 'ancien',
    cast: 'main',
    camp: 'gauche',
    status: 'Ancien président (2012-2017)',
    category: 'moyen',
    stats: { speed: 2, acceleration: 3, handling: 4, weight: 3 },
    colors: { body: 0xe75480, accent: 0xffffff, driver: 0x2b3550 },
    kartShape: 'standard',
    signature: {
      id: 'hollande',
      name: 'Courbe inversée',
      description: 'Dans 1,5 s, tu accélères (1 s ×1,3) et le kart classé juste devant, à 40 m au plus, ralentit (×0,75, 1 s).',
      cooldown: 28,
      short: 'Courbe inversée — le kart devant freine, toi tu files',
      icon: 'curve',
    },
    unlocked: true,
    catchphrase: 'Oui, cela va mieux.',
  },
  {
    id: 'poutou',
    name: 'Philippe Poutou',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Ancien candidat (2012, 2017, 2022)',
    category: 'léger',
    stats: { speed: 2, acceleration: 4, handling: 4, weight: 2 },
    colors: { body: 0x5c6470, accent: 0xe2231a, driver: 0xa9b0b8 },
    kartShape: 'fin',
    signature: {
      id: 'poutou',
      name: 'Photo sans moi',
      description: 'Tu disparais de la photo : intouchable pendant 3,5 s (sauf la Motion de Censure et les chocs entre karts).',
      cooldown: 24,
      short: 'Photo sans moi — intouchable pendant 3,5 s',
      icon: 'emptyFrame',
    },
    unlocked: true,
    catchphrase: 'Ce t-shirt, je le mets tout le temps.',
  },
  {
    id: 'boutin',
    name: 'Christine Boutin',
    group: 'ancien',
    cast: 'bonus',
    camp: 'droite',
    status: 'Ancienne ministre, candidate en 2002',
    category: 'moyen',
    stats: { speed: 2, acceleration: 4, handling: 3, weight: 3 },
    colors: { body: 0xfff1da, accent: 0x7cc4ee, driver: 0x5b7fa6 },
    kartShape: 'haut',
    signature: {
      id: 'boutin',
      name: 'Maison à 15 €',
      description: 'Une maisonnette de 4 m de large se pose derrière toi pendant 8 s : le rival qui la touche ralentit (×0,6, 0,8 s).',
      cooldown: 26,
      short: 'Maison à 15 € — une maisonnette gêne derrière toi',
      icon: 'house',
    },
    unlocked: true,
    catchphrase: 'Quand on me cherche, on me trouve',
  },
  {
    id: 'lassalle',
    name: 'Jean Lassalle',
    group: 'candidat',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Déclaré, déjà candidat en 2017 et 2022',
    category: 'lourd',
    stats: { speed: 3, acceleration: 3, handling: 2, weight: 4 },
    colors: { body: 0x4e8b3a, accent: 0xe8d9a8, driver: 0x3b4a3a },
    kartShape: 'haut',
    signature: {
      id: 'lassalle',
      name: 'Se canto',
      description: 'Ton chant ralentit tous les karts à moins de 14 m, même derrière toi : ×0,7 pendant 1,2 s.',
      cooldown: 28,
      short: 'Se canto — ton chant ralentit tous les karts proches',
      icon: 'songNotes',
    },
    unlocked: true,
    catchphrase: 'Je vais les attaquer au Tourmalet…',
  },
  {
    id: 'cheminade',
    name: 'Jacques Cheminade',
    group: 'ancien',
    cast: 'bonus',
    camp: 'sans-boussole',
    status: 'Ancien candidat (1995, 2012, 2017)',
    category: 'léger',
    stats: { speed: 5, acceleration: 2, handling: 3, weight: 2 },
    colors: { body: 0xdde3ee, accent: 0xc1440e, driver: 0x2b3142 },
    kartShape: 'long',
    signature: {
      id: 'cheminade',
      name: 'Gravité lunaire',
      description: 'Les karts au sol à moins de 15 m glissent comme sur la Lune pendant 1,2 s : adhérence ×0,55, même vitesse.',
      cooldown: 28,
      short: 'Gravité lunaire — les karts proches glissent',
      icon: 'moon',
    },
    unlocked: true,
    catchphrase: 'Ça porte bonheur !',
  },
  {
    id: 'washington',
    name: 'George Washington',
    group: 'invite',
    cast: 'bonus',
    camp: 'sans-boussole',
    status: 'Invité — 1er président des États-Unis (1789-1797)',
    category: 'lourd',
    stats: { speed: 4, acceleration: 1, handling: 3, weight: 4 },
    colors: { body: 0x7a5230, accent: 0xe3c58a, driver: 0x24407a },
    kartShape: 'long',
    signature: {
      id: 'washington',
      name: 'Traversée du Delaware',
      description: 'Ta barque file 3 s (×1,12) sans craindre le hors-piste ni les pièges. Les tirs, eux, te touchent toujours.',
      cooldown: 30,
      short: 'Traversée du Delaware — boost long, hors-piste ignoré',
      icon: 'rowboat',
    },
    unlocked: true,
  },
  {
    id: 'trump',
    name: 'Donald Trump',
    group: 'invite',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Invité — Président des États-Unis',
    category: 'moyen',
    stats: { speed: 4, acceleration: 3, handling: 2, weight: 3 },
    colors: { body: 0xc9962b, accent: 0xd0202c, driver: 0x1d2a4a },
    kartShape: 'long',
    signature: {
      id: 'trump',
      name: 'Droits de douane',
      description: 'Boost 1 s ×1,3, et les rivaux proches te paient des pièces. Sans pièces, ils ralentissent au guichet.',
      cooldown: 30,
      short: 'Droits de douane — boost, et les karts proches te paient',
      icon: 'tollBooth',
    },
    unlocked: true,
    catchphrase: 'I am a Tariff Man.',
  },
  // Lot 2 (docs/pilotes-2.md) : aucune citation lue à la source, donc pas de `catchphrase` ; toutes leurs répliques sont des blagues de jeu.
  {
    id: 'royal',
    name: 'Ségolène Royal',
    group: 'ancien',
    cast: 'main',
    camp: 'gauche',
    status: 'Ancienne candidate (2007), ancienne ministre',
    category: 'léger',
    stats: { speed: 4, acceleration: 2, handling: 4, weight: 2 },
    colors: { body: 0xf7b6cf, accent: 0x7a1f4b, driver: 0xf4f0ea },
    kartShape: 'fin',
    signature: {
      id: 'royal',
      name: 'Bravitude',
      description: 'Bouclier de 5 s : le coup qu’il encaisse te propulse (boost 1 s ×1,35). Rien si personne ne te touche ; la Motion de Censure passe.',
      cooldown: 26,
      short: 'Bravitude — encaisse 1 coup et le change en boost',
      icon: 'braveHeart',
    },
    unlocked: true,
  },
  {
    id: 'sarkozy',
    name: 'Nicolas Sarkozy',
    group: 'ancien',
    cast: 'main',
    camp: 'droite',
    status: 'Ancien président (2007-2012)',
    category: 'moyen',
    stats: { speed: 3, acceleration: 4, handling: 2, weight: 3 },
    colors: { body: 0x4fa3ff, accent: 0xffffff, driver: 0x1b2740 },
    kartShape: 'standard',
    signature: {
      id: 'sarkozy',
      name: 'Jogging présidentiel',
      description: 'Trois foulées, trois boosts à la suite : 0,5 s ×1,3 chacun, espacés de 0,3 s. Une culbute ou une glissade arrête la série.',
      cooldown: 24,
      short: 'Jogging présidentiel — trois petits boosts à la suite',
      icon: 'sneaker',
    },
    unlocked: true,
  },
  {
    id: 'bayrou',
    name: 'François Bayrou',
    group: 'ancien',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Ancien Premier ministre (2024-2025)',
    category: 'lourd',
    stats: { speed: 3, acceleration: 3, handling: 2, weight: 4 },
    colors: { body: 0xe0601a, accent: 0xfff3c4, driver: 0x4a3b2e },
    kartShape: 'haut',
    signature: {
      id: 'bayrou',
      name: 'Tracteur',
      description: 'Boost de 1,4 s (×1,25) : chaque kart frôlé à moins de 2,4 m est écarté et ralenti une fois (×0,8, 0,5 s). Aucune protection.',
      cooldown: 28,
      short: 'Tracteur — boost qui écarte les karts frôlés',
      icon: 'tractor',
    },
    unlocked: true,
  },
  {
    id: 'pecresse',
    name: 'Valérie Pécresse',
    group: 'ancien',
    cast: 'bonus',
    camp: 'droite',
    status: 'Ancienne candidate (2022)',
    category: 'moyen',
    stats: { speed: 4, acceleration: 1, handling: 4, weight: 3 },
    colors: { body: 0x5b6fb5, accent: 0xf4f4f8, driver: 0x2a3566 },
    kartShape: 'long',
    signature: {
      id: 'pecresse',
      name: 'Deux tiers, un tiers',
      description: 'Bouclier de 4 s (1 coup, sauf la Motion de Censure), puis boost de 2 s (×1,25), même s’il a servi. Une culbute ou une glissade annule la suite.',
      cooldown: 28,
      short: 'Deux tiers, un tiers — bouclier, puis boost',
      icon: 'twoThirds',
    },
    unlocked: true,
  },
  {
    id: 'hamon',
    name: 'Benoît Hamon',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Ancien candidat (2017), ancien ministre',
    category: 'léger',
    stats: { speed: 3, acceleration: 3, handling: 5, weight: 1 },
    colors: { body: 0x17a673, accent: 0xe4344a, driver: 0x2d3a45 },
    kartShape: 'fin',
    signature: {
      id: 'hamon',
      name: 'Revenu universel',
      description: 'Un boost pour toi (1,4 s ×1,35) et un petit pour tous les autres karts en course (0,6 s ×1,15).',
      cooldown: 28,
      short: 'Revenu universel — boost pour tous, plus fort pour toi',
      icon: 'sharedCoin',
    },
    unlocked: true,
  },
  {
    id: 'dupontaignan',
    name: 'Nicolas Dupont-Aignan',
    shortName: 'D.-Aignan',
    group: 'candidat',
    cast: 'main',
    camp: 'droite',
    status: 'Déclaré, déjà candidat en 2012, 2017 et 2022',
    category: 'léger',
    stats: { speed: 4, acceleration: 3, handling: 4, weight: 1 },
    colors: { body: 0x5a55d6, accent: 0xf2c14e, driver: 0x20223a },
    kartShape: 'fin',
    signature: {
      id: 'dupontaignan',
      name: 'Sortie de plateau',
      description: 'Boost de 0,9 s (×1,3), et un fauteuil reste 3 m derrière toi pendant 12 s : le premier rival qui le touche glisse 0,8 s.',
      cooldown: 26,
      short: 'Sortie de plateau — boost, et un fauteuil reste derrière',
      icon: 'emptyChair',
    },
    unlocked: true,
  },
  // Écologistes (docs/pilotes-3.md) : citations lues à la source, voir docs/research-ecologistes.md.
  {
    id: 'tondelier',
    name: 'Marine Tondelier',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Secrétaire nationale des Écologistes',
    category: 'moyen',
    stats: { speed: 2, acceleration: 5, handling: 2, weight: 3 },
    colors: { body: 0x9be02f, accent: 0x5a3a22, driver: 0x1fa34a },
    kartShape: 'haut',
    signature: {
      id: 'tondelier',
      name: 'Sous la pédale',
      description: 'Un boost qui dure plus longtemps quand tu es mal classée : 0,6 s en tête, 2,2 s en dernière place.',
      cooldown: 28,
      short: 'Sous la pédale — boost plus long si tu es mal classé',
      icon: 'pedalReserve',
    },
    unlocked: true,
    catchphrase: 'J’en ai encore sous la pédale, sachez le !',
  },
  {
    id: 'joly',
    name: 'Eva Joly',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Ancienne candidate (2012)',
    category: 'léger',
    stats: { speed: 3, acceleration: 2, handling: 5, weight: 2 },
    colors: { body: 0xbff0cf, accent: 0x14c84b, driver: 0x2f3e46 },
    kartShape: 'fin',
    signature: {
      id: 'joly',
      name: 'Sobriété',
      description: 'Pendant 1,5 s, les boosts des karts devant toi (60 m) sont coupés net. Aucun à couper ? Boost pour toi.',
      cooldown: 26,
      short: 'Sobriété — coupe les boosts des karts devant toi',
      icon: 'sobriety',
    },
    unlocked: true,
    catchphrase: 'Je ne suis que la petite voix de la raison.',
  },
  // Lot 4 (docs/pilotes-4.md) : phrases réelles sourcées dans leur fiche.
  {
    id: 'bove',
    name: 'José Bové',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Ancien candidat (2007)',
    category: 'lourd',
    stats: { speed: 2, acceleration: 4, handling: 2, weight: 4 },
    colors: { body: 0x8a8f2a, accent: 0xe9cf7a, driver: 0x5a4632 },
    kartShape: 'gros',
    signature: {
      id: 'bove',
      name: 'Transhumance',
      description: 'Un troupeau traverse la piste devant toi pendant 6 s : on le contourne ou on ralentit.',
      cooldown: 28,
      short: 'Transhumance — des moutons traversent devant',
      icon: 'sheep',
    },
    unlocked: true,
    catchphrase: 'Pour moi les choses sont simples et claires.',
  },
  {
    id: 'besancenot',
    name: 'Olivier Besancenot',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Ancien candidat (2002, 2007)',
    category: 'léger',
    stats: { speed: 2, acceleration: 5, handling: 4, weight: 1 },
    colors: { body: 0xf2efe8, accent: 0xd7263d, driver: 0xc0392b },
    kartShape: 'fin',
    signature: {
      id: 'besancenot',
      name: 'Tournée du facteur',
      description: 'Tu reçois aussitôt un objet. Déjà servi ? Petit boost.',
      cooldown: 30,
      short: 'Tournée du facteur — un objet t’est livré',
      icon: 'envelope',
    },
    unlocked: true,
    catchphrase: 'Notre campagne commence aujourd’hui.',
  },
  {
    id: 'laguiller',
    name: 'Arlette Laguiller',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Ancienne candidate (6 fois, 1974-2007)',
    category: 'léger',
    stats: { speed: 2, acceleration: 3, handling: 5, weight: 2 },
    colors: { body: 0xe03127, accent: 0x1e1e1e, driver: 0xb8c4d0 },
    kartShape: 'standard',
    signature: {
      id: 'laguiller',
      name: 'Tous ensemble',
      description: 'Un lien te tire vers le kart de devant pendant 3 s.',
      cooldown: 26,
      short: 'Tous ensemble — le kart devant te remorque',
      icon: 'tow',
    },
    unlocked: true,
    catchphrase: 'Travailleuses, travailleurs…',
  },
  {
    id: 'cope',
    name: 'Jean-François Copé',
    group: 'ancien',
    cast: 'bonus',
    camp: 'droite',
    status: 'Maire de Meaux (LR), ancien ministre',
    category: 'léger',
    stats: { speed: 4, acceleration: 3, handling: 3, weight: 2 },
    colors: { body: 0x2457c5, accent: 0xf5e6b8, driver: 0x1c2238 },
    kartShape: 'standard',
    signature: {
      id: 'cope',
      name: 'Décomplexé',
      description: 'Pendant 5 s, tes mini-turbos chargent deux fois plus vite.',
      cooldown: 26,
      short: 'Décomplexé — mini-turbos deux fois plus rapides',
      icon: 'driftSparks',
    },
    unlocked: true,
    catchphrase: 'Personne n’a de solution miracle…',
  },
  {
    id: 'hue',
    name: 'Robert Hue',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Ancien candidat (1995, 2002)',
    category: 'lourd',
    stats: { speed: 3, acceleration: 1, handling: 4, weight: 4 },
    colors: { body: 0xa8322d, accent: 0xffd9a0, driver: 0x46424f },
    kartShape: 'gros',
    signature: {
      id: 'hue',
      name: 'La Mutation',
      description: 'Pendant 6 s, ton kart prend les qualités de celui qui te précède.',
      cooldown: 28,
      short: 'La Mutation — copie le kart devant pendant 6 s',
      icon: 'butterfly',
    },
    unlocked: true,
    catchphrase: 'Je suis communiste autrement.',
  },
  {
    id: 'taubira',
    name: 'Christiane Taubira',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Ancienne ministre de la Justice, candidate en 2002',
    category: 'léger',
    stats: { speed: 5, acceleration: 1, handling: 4, weight: 2 },
    colors: { body: 0x283a8f, accent: 0xe8b93b, driver: 0x7b2d5e },
    kartShape: 'long',
    signature: {
      id: 'taubira',
      name: 'Tenir bon',
      description: 'Pendant 6 s, les coups reçus durent trois fois moins longtemps.',
      cooldown: 28,
      short: 'Tenir bon — les coups durent 3 fois moins',
      icon: 'quill',
    },
    unlocked: true,
    catchphrase: 'Parfois résister c’est rester, parfois résister c’est partir.',
  },
  // Lot 5 (docs/pilotes-4.md §4 et docs/pilotes-5.md). Durif : blagues de jeu seulement, aucune citation, donc pas de `catchphrase`.
  {
    id: 'durif',
    name: 'Sylvain Durif',
    group: 'candidat',
    cast: 'main',
    camp: 'sans-boussole',
    status: 'Déclaré (sans étiquette)',
    category: 'léger',
    stats: { speed: 4, acceleration: 1, handling: 5, weight: 2 },
    colors: { body: 0x3d2a6d, accent: 0xf2c94c, driver: 0xf4f1e8 },
    kartShape: 'long',
    signature: {
      id: 'durif',
      name: 'Vague de paix',
      description: 'Trêve de 4 s : autour de toi, plus aucun objet ni pouvoir ne part.',
      cooldown: 28,
      short: 'Vague de paix — trêve des objets autour de toi',
      icon: 'peaceWave',
    },
    unlocked: true,
  },
  // Jamais tiré au sort (`neverDrawn`). Sa citation est réservée au moment où il est touché (`HURT_ONLY_CATCHPHRASE`).
  {
    id: 'jmlepen',
    name: 'Jean-Marie Le Pen',
    shortName: 'J.-M. Le Pen',
    group: 'ancien',
    cast: 'bonus',
    camp: 'droite',
    status: 'Ancien candidat (cinq fois, 1974-2007)',
    category: 'lourd',
    stats: { speed: 3, acceleration: 4, handling: 1, weight: 4 },
    colors: { body: 0x1f6f73, accent: 0xf28c28, driver: 0x2b2b3a },
    kartShape: 'haut',
    signature: {
      id: 'jmlepen',
      name: 'Encore candidat !',
      description: 'Pendant 8 s, après un coup reçu, tu retrouves aussitôt ta vitesse.',
      cooldown: 26,
      short: 'Encore candidat ! — après un coup, ta vitesse revient',
      icon: 'boomerang',
    },
    unlocked: true,
    neverDrawn: true,
    catchphrase: 'Jeanne, au secours !',
  },
  // Lot 6 (docs/pilotes-6.md). `catchphrase` : citation de la fiche (Mitterrand : slogan d'affiche de 1981, pas un propos ; de Gaulle : aucune). Celle de Chirac, sur le climat, est réservée au moment où il est touché.
  {
    id: 'coluche',
    name: 'Coluche',
    group: 'ancien',
    cast: 'bonus',
    camp: 'sans-boussole',
    status: 'Humoriste, candidat en 1981 (retiré)',
    category: 'léger',
    stats: { speed: 2, acceleration: 4, handling: 5, weight: 1 },
    colors: { body: 0xf2c230, accent: 0xd7263d, driver: 0x2f6fb5 },
    kartShape: 'standard',
    signature: {
      id: 'coluche',
      name: 'Fou rire',
      description: 'Les karts à moins de 15 m rient trop pour déraper pendant 3 s.',
      cooldown: 28,
      short: 'Fou rire — les karts proches ne peuvent plus déraper',
      icon: 'laugh',
    },
    unlocked: true,
    catchphrase: '… avec moi elle sera pliée en quatre !',
  },
  {
    id: 'balladur',
    name: 'Édouard Balladur',
    group: 'ancien',
    cast: 'bonus',
    camp: 'droite',
    status: 'Ancien Premier ministre, candidat en 1995',
    category: 'lourd',
    stats: { speed: 2, acceleration: 3, handling: 3, weight: 4 },
    colors: { body: 0x4a6a8f, accent: 0xf3ebd8, driver: 0x2a2f45 },
    kartShape: 'haut',
    signature: {
      id: 'balladur',
      name: 'Arrêtez-vous !',
      description: 'Pendant 2 s, les karts devant toi ne peuvent plus rouler plus vite que toi.',
      cooldown: 30,
      short: 'Arrêtez-vous ! — devant, pas plus vite que toi',
      icon: 'palmStop',
    },
    unlocked: true,
    catchphrase: 'Je vous demande de vous arrêter !',
  },
  {
    id: 'degaulle',
    name: 'Charles de Gaulle',
    group: 'ancien',
    cast: 'bonus',
    camp: 'sans-boussole',
    status: 'Ancien président (1959-1969)',
    category: 'lourd',
    stats: { speed: 5, acceleration: 2, handling: 1, weight: 4 },
    colors: { body: 0x22386b, accent: 0xc8102e, driver: 0x2b2d33 },
    kartShape: 'gros',
    signature: {
      id: 'degaulle',
      name: 'Prendre de la hauteur',
      description: 'Tu t’envoles 2 s : pièges, tirs et karts passent sous tes roues.',
      cooldown: 30,
      short: 'Prendre de la hauteur — tu planes 2 s',
      icon: 'wings',
    },
    unlocked: true,
  },
  {
    id: 'chirac',
    name: 'Jacques Chirac',
    group: 'ancien',
    cast: 'main',
    camp: 'droite',
    status: 'Ancien président (1995-2007)',
    category: 'moyen',
    stats: { speed: 5, acceleration: 2, handling: 2, weight: 3 },
    colors: { body: 0xc9342b, accent: 0x6db33f, driver: 0x1f4fa0 },
    kartShape: 'gros',
    signature: {
      id: 'chirac',
      name: 'Poignées de main',
      description: 'Pendant 8 s, chaque kart que tu doubles te donne un petit boost.',
      cooldown: 26,
      short: 'Poignées de main — un boost à chaque kart doublé',
      icon: 'handshake',
    },
    unlocked: true,
    catchphrase: 'Notre maison brûle et nous regardons ailleurs.',
  },
  {
    id: 'giscard',
    name: 'Valéry Giscard d’Estaing',
    shortName: 'Giscard',
    group: 'ancien',
    cast: 'bonus',
    camp: 'droite',
    status: 'Ancien président (1974-1981)',
    category: 'léger',
    stats: { speed: 3, acceleration: 2, handling: 5, weight: 2 },
    colors: { body: 0x4fb3e8, accent: 0xffffff, driver: 0x1f3a5f },
    kartShape: 'long',
    signature: {
      id: 'giscard',
      name: 'L’Accordéon',
      description: 'Pendant 8 s, ton aspiration porte bien plus loin et se remplit bien plus vite.',
      cooldown: 26,
      short: 'L’Accordéon — ton aspiration porte bien plus loin',
      icon: 'accordion',
    },
    unlocked: true,
    catchphrase: 'Au revoir',
  },
  {
    id: 'mitterrand',
    name: 'François Mitterrand',
    group: 'ancien',
    cast: 'bonus',
    camp: 'gauche',
    status: 'Ancien président (1981-1995)',
    category: 'lourd',
    stats: { speed: 2, acceleration: 2, handling: 4, weight: 4 },
    colors: { body: 0xcfe3ee, accent: 0xd6246e, driver: 0x1e1e26 },
    kartShape: 'standard',
    signature: {
      id: 'mitterrand',
      name: 'La Force tranquille',
      description: 'Pendant 8 s, ta vitesse monte peu à peu. Un coup reçu y met fin.',
      cooldown: 26,
      short: 'La Force tranquille — ta vitesse monte peu à peu',
      icon: 'risingArrow',
    },
    unlocked: true,
    catchphrase: 'La force tranquille',
  },
];

/** Peut être tiré au sort : débloqué, et pas réservé au choix d'un joueur. */
export function drawable(c: CharacterDef): boolean {
  return c.unlocked && !c.neverDrawn;
}

/** Distribution d'un pilote. Les pilotes de l'Atelier sont toujours 'bonus', même copiés d'un pilote principal. */
export function castOf(c: CharacterDef): DriverCast {
  return c.custom ? 'bonus' : (c.cast ?? 'bonus');
}

/** Roster par défaut (DESIGN §4.2) : adversaires d'une course sans graine (bancs de mesure, tests). */
export const DEFAULT_ROSTER_IDS: readonly string[] = [
  'lepen',
  'philippe',
  'attal',
  'retailleau',
  'melenchon',
  'glucksmann',
  'macron',
  'merkel',
];

/**
 * Atelier (src/custom) — pilotes personnels jouables, enregistrés par `src/custom/store.ts`. Ils ne figurent PAS
 * dans `CHARACTERS` (ni bots, ni jeu en ligne, ni liste des pouvoirs) mais sont résolus par `getCharacter` /
 * `findCharacter` (course solo, 2 joueurs, Grand Prix, contre-la-montre, bataille, records, fantômes).
 */
const customCharacters = new Map<string, CharacterDef>();

/** Remplace la liste des pilotes perso jouables (ordre conservé). */
export function setCustomCharacters(defs: readonly CharacterDef[]): void {
  customCharacters.clear();
  for (const d of defs) customCharacters.set(d.id, d);
}

/** Pilotes perso jouables (ordre d'enregistrement). */
export function customCharacterList(): CharacterDef[] {
  return [...customCharacters.values()];
}

/** Personnage du roster ou pilote perso ; undefined si inconnu. */
export function findCharacter(id: string): CharacterDef | undefined {
  return CHARACTERS.find((ch) => ch.id === id) ?? customCharacters.get(id);
}

/** Remplaçant d'un pilote perso supprimé / inconnu ici (fantôme, salon en ligne) : pilote par défaut. */
const CUSTOM_FALLBACK_ID = 'philippe';

export function getCharacter(id: string): CharacterDef {
  const c = findCharacter(id);
  if (c) return c;
  // Pilote perso absent (supprimé, ou créé sur un autre appareil) : affiché comme un pilote par défaut.
  if (id.startsWith('perso-')) return getCharacter(CUSTOM_FALLBACK_ID);
  throw new Error(`Personnage inconnu : ${id}`);
}

/** Nom de famille d'un pilote (cartes, listes courtes). Pilote perso : son nom entier. */
export function familyName(c: CharacterDef): string {
  return c.shortName ?? (c.custom ? c.name : c.name.replace(/^\S+\s+/, ''));
}

const lastNames = new Map<string, string>();

/**
 * Nom affiché en course (étiquettes, classements, journal) : `name` sans son premier mot ; si un autre pilote du jeu
 * porte le même, le `shortName` les distingue (« Le Pen » et « J.-M. Le Pen »).
 */
export function lastNameOf(name: string): string {
  let out = lastNames.get(name);
  if (out === undefined) {
    const bare = (n: string): string => n.replace(/^\S+ /, '');
    const me = CHARACTERS.find((c) => c.name === name);
    out = me?.shortName && CHARACTERS.some((c) => c !== me && bare(c.name) === bare(name)) ? me.shortName : bare(name);
    // Seuls les pilotes du jeu : un nom de pilote perso peut changer sans fin.
    if (me) lastNames.set(name, out);
  }
  return out;
}

/** Décale la graine du tirage pour ne pas rejouer la suite utilisée par le reste de la course. */
const OPPONENTS_SEED_SALT = 0x5eed1e;

/**
 * Adversaires de l'ordinateur : pilotes débloqués (hors `neverDrawn`), sans doublon, hors `exclude` (humains, adversaires imposés).
 * Avec `seed` : tirage au sort parmi tous, reproductible ; le résultat ne dépend pas de l'ordre de `exclude`
 * (en ligne, chaque poste place ses propres joueurs en premier). Sans `seed` : roster par défaut d'abord, ordre fixe.
 */
export function pickOpponents(exclude: string | readonly string[], count: number, seed?: number): CharacterDef[] {
  const out = typeof exclude === 'string' ? [exclude] : exclude;
  const pool = CHARACTERS.filter(drawable);
  if (seed === undefined) {
    const rank = (c: CharacterDef): number => (DEFAULT_ROSTER_IDS.includes(c.id) ? DEFAULT_ROSTER_IDS.indexOf(c.id) : DEFAULT_ROSTER_IDS.length);
    pool.sort((a, b) => rank(a) - rank(b));
  } else {
    const rnd = mulberry32(seed ^ OPPONENTS_SEED_SALT);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  }
  return pool.filter((c) => !out.includes(c.id)).slice(0, Math.max(0, count));
}

export type BubbleReason = 'signature' | 'overtake' | 'finish';

/** Pilotes dont la réplique ne sort qu'à l'activation de la signature (DESIGN §4.4 : Le Pen « Contrôle ! »). */
const SIGNATURE_ONLY_CATCHPHRASE: readonly string[] = ['lepen'];

/** Citation réservée au moment où il est touché (voix) et à la fiche de choix : ni bulle, ni victoire, ni pouvoir, ni photo. */
const HURT_ONLY_CATCHPHRASE: readonly string[] = ['jmlepen', 'chirac'];

/** Réplique qu'on peut montrer quand tout va bien (pouvoir, victoire, photo) ; null sinon. */
export function cheerCatchphrase(c: CharacterDef): string | null {
  return HURT_ONLY_CATCHPHRASE.includes(c.id) ? null : (c.catchphrase ?? null);
}

/** Répliques de la bulle BD d'un pilote selon la situation (vide = pas de bulle). */
export function bubbleLines(c: CharacterDef, reason: BubbleReason): string[] {
  if (reason === 'signature') {
    if (c.id === 'macron') return ['En même temps…', c.catchphrase ?? 'For Sure !'];
    return [cheerCatchphrase(c) ?? c.signature.name];
  }
  if (SIGNATURE_ONLY_CATCHPHRASE.includes(c.id)) return [];
  const line = cheerCatchphrase(c);
  return line ? [line] : [];
}
