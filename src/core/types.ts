/**
 * Contrats partagés entre les modules (engine ↔ track ↔ ai ↔ ui).
 * Toute modification doit être signalée au lead (cf. CLAUDE.md).
 */
import type * as THREE from 'three';
import type { Outcome } from '../conjugaison/questions';
import type { ConjLevel } from '../conjugaison/verbs';

/** Type de surface renvoyé par la requête de sol. */
export type SurfaceType = 'road' | 'offroad' | 'boost' | 'ramp' | 'dirt' | 'water' | 'cobbles';
// M3 : 'dirt' (sentier Monistrol), 'water' (gué : éclaboussures, ralentit), 'cobbles' (pavés Lille/Paris/Rome : grip réduit).
// Le Kart traite toute surface inconnue comme 'road' modulée par GroundHit.grip/speedMult.

/** Résultat d'une requête de sol sous un point (x, z). */
export interface GroundHit {
  /** Tremplin de raccourci fou (ajout agent-engine-dev, optionnel) : élan (m/s), divisé par la cylindrée. Absent = `ramps`. */
  launchUp?: number;
  /** Hauteur Y du sol. */
  height: number;
  /** Normale du sol (unitaire). Objet réutilisé : copier si besoin de le garder. */
  normal: THREE.Vector3;
  surface: SurfaceType;
  /** M3 — Multiplicateur de grip latéral de la surface (défaut 1). Recommandé : cobbles 0.8, dirt 0.85, water 0.7. */
  grip?: number;
  /** Sol glissant (ajout agent-engine-dev, optionnel) : part 0..1 de la rotation du kart que son élan ne suit pas. Absent = 0. */
  slide?: number;
  /** M3 — Multiplicateur de vmax de la surface (défaut 1). Recommandé : dirt 0.9, water 0.75, cobbles 0.95. */
  speedMult?: number;
}

/** Un tremplin : zone sur la route qui éjecte le kart et autorise une figure. */
export interface RampInfo {
  /** Position (pied du tremplin, sur la spline). */
  position: THREE.Vector3;
  /** Direction de la piste à cet endroit (unitaire, horizontale). */
  forward: THREE.Vector3;
  /** Vitesse verticale donnée au décollage (m/s), en plus de la vitesse. */
  launchUp: number;
  /**
   * Vol plané « Parachute doré » (ajout agent-engine-dev, optionnel) — présent = ce tremplin déclenche un vol.
   * Absent = saut ordinaire, strictement inchangé. Dimensionnement : `predictGlide` (physics/glide.ts) et `simulateGlide` (physics/glideSim.ts).
   */
  glide?: GlideSpec;
}

/** Vol plané — atterrissage prévu d'un tremplin « vol ». */
export interface GlideSpec {
  /** Paramètre t [0,1) du DÉBUT de l'atterrissage prévu (après le vide éventuel), en aval du tremplin. */
  landingT: number;
  /** Durée max parachute ouvert (s) ; ne peut que réduire GLIDE_MAX_TIME. */
  maxTime?: number;
  /**
   * Demi-largeur (m) du couloir de vol autour de la ligne centrale, à la place de `wallHalfWidth` tant que le kart
   * est en l'air (survol de la mer, du vide…). Se poser au-delà des murs de la piste = replacement.
   */
  halfWidth?: number;
}

/** Vol plané — anneau de boost aérien : petit boost, une fois par vol et par anneau (GLIDE_RINGS_MAX par circuit). */
export interface AirRing {
  /** Centre (monde). */
  position: THREE.Vector3;
  /** Axe de l'anneau (unitaire), dans le sens du passage. */
  forward: THREE.Vector3;
  /** Rayon de passage (m), GLIDE_RING_RADIUS conseillé. */
  radius: number;
}

/** Posture en vol : 1 = pique (drift maintenu), 0 = neutre, −1 = se redresse (frein maintenu). */
export type GlidePosture = -1 | 0 | 1;

/** Raison de la fermeture du parachute. `sync` = correction réseau. */
export type GlideCloseReason = 'land' | 'hit' | 'timeout' | 'overshoot' | 'respawn' | 'sync';

/**
 * Vol plané — événement dérivé des compteurs de chaque kart, émis au plus une fois par frame et par type
 * via `Game.onGlide` (audio, effets). Objet RÉUTILISÉ : ne pas le conserver.
 */
export interface GlideEvent {
  type: 'open' | 'close' | 'land' | 'ring' | 'crash';
  racerId: number;
  /** Joueur local (J1, J2). */
  local: boolean;
  /** `close` : raison. */
  reason: GlideCloseReason;
  /** `land` : atterrissage aligné (boost obtenu). */
  aligned: boolean;
}

/** Point le plus proche sur la ligne centrale. */
export interface TrackProjection {
  /** Paramètre normalisé [0,1) le long de la spline. */
  t: number;
  /** Point de la ligne centrale. */
  point: THREE.Vector3;
  /** Tangente unitaire (horizontale) dans le sens de la course. */
  tangent: THREE.Vector3;
  /** Distance latérale signée au centre (m), + à droite du sens de la course. */
  lateral: number;
  /** Où reposer un kart replacé, si ce n'est pas `point` (couloir d'un raccourci discret : son axe). */
  home?: THREE.Vector3;
}

/** Données d'un circuit, produites par src/track. */
export interface TrackData {
  name: string;
  /** Racine de tout le visuel du circuit (ajoutée à la scène par le Game). */
  root: THREE.Object3D;
  /** Ligne centrale fermée, sens de la course. */
  centerline: THREE.CatmullRomCurve3;
  /** Demi-largeur de la route (m). Au-delà : bas-côté (offroad) jusqu'aux murs. */
  roadHalfWidth: number;
  /** Demi-largeur jusqu'aux murs (m) ; le kart ne peut pas aller au-delà. */
  wallHalfWidth: number;
  /** Longueur totale de la boucle (m). */
  length: number;
  /** Position et direction de départ (pole position). */
  spawn: { position: THREE.Vector3; forward: THREE.Vector3 };
  /** Tremplins. */
  ramps: RampInfo[];
  /** Vol plané (ajout agent-engine-dev, optionnel) — anneaux de boost aériens : détection et rendu par le moteur. */
  airRings?: AirRing[];
  /**
   * Pièces posées en l'air par le circuit (ajout agent-engine-dev, optionnel) : centre de chaque pièce, en coordonnées
   * monde, jamais recollé au sol. Mêmes règles que les autres pièces ; s'ajoutent au placement automatique (`placeCoins`).
   */
  airCoins?: THREE.Vector3[];
  /** Requête de sol sous (x, z) ; `null` si hors du monde. */
  sampleGround(x: number, z: number): GroundHit | null;
  /** Projection d'un point sur la ligne centrale (rapide, précalculée). */
  project(p: THREE.Vector3): TrackProjection;
  /** Ciel/fond/brouillard propres au circuit (optionnel). */
  environment?: TrackEnvironment;
  /**
   * Variantes (ajout agent-track-artist, optionnel) — variante effectivement construite (`'normal'` si absent).
   */
  variant?: TrackVariantId;
  /** Mise à jour visuelle optionnelle (animations de décor). */
  update?(dt: number, time: number): void;
  /**
   * M2 — Emplacements des boîtes à objets (centre de chaque boîte, posée au sol + 1 m).
   * Rangées de 4–5 en travers de la piste. Le rendu/pickup est fait par src/items.
   */
  itemBoxes?: THREE.Vector3[];
  /**
   * M3 — Obstacles mobiles (scooters, voitures de l'Étoile, ponts levants…) : positions mises à jour par `update()`.
   * Le moteur les traite comme des cylindres solides (collision kart). `soft` : véhicule lent (chars des conscrits de
   * Monistrol), choc amorti et glissade vers le côté libre. `freeLat` : obstacle fixe qui ferme une moitié de la chaussée
   * (chantier de Caventou), écart à l'axe (m, positif à droite) du passage que visent les bots.
   */
  movingObstacles?: { position: THREE.Vector3; radius: number; soft?: SoftObstacle; freeLat?: number }[];
  /**
   * Place les obstacles dont la position est une fonction pure du temps de course (ajout agent-track-artist, optionnel ;
   * chars des conscrits de Monistrol). Appelé à chaque pas fixe, avant les bots et les collisions, chez l'hôte comme chez
   * l'invité : même position pour tous, sans message réseau. N'alloue rien.
   */
  stepObstacles?(raceTime: number): void;
  /**
   * M2 — Paramètres t (0..1, croissants) des portes de checkpoint, 8 à 16. La porte 0 est la ligne d'arrivée (t=0).
   * Absent → le RaceManager répartit 12 portes uniformément.
   */
  checkpoints?: number[];
  /**
   * M2 (ajout agent-track-artist) — 12 emplacements (les 8 premiers pour une course normale) de la grille de départ (DESIGN.md §6), index 0 = pole.
   * 2 colonnes à ±2 m du centre, 6 m entre rangs, 2e colonne reculée de 3 m, tous derrière la ligne
   * (t=0), posés à la hauteur du sol. `forward` = tangente horizontale unitaire (sens de la course).
   * Absent → l'appelant se rabat sur `spawn`.
   */
  gridSlots?: { position: THREE.Vector3; forward: THREE.Vector3 }[];
  /**
   * v0.3 (ajout agent-track-artist, optionnel) — Raccourcis signalés du circuit (indices visuels construits
   * par `src/track/shortcutHints.ts`). L'engine peut afficher sur la minimap ceux déjà découverts.
   */
  shortcuts?: ShortcutInfo[];
  /** Raccourcis fous (ajout agent-engine-dev, optionnel ; src/track/hardShortcut.ts) : ligne étroite, raté = trou ou piège. */
  hardShortcuts?: HardShortcut[];
  /**
   * v0.3 (ajout agent-track-artist, optionnel) — À appeler (par frame, position du joueur ou de chaque kart) :
   * ramasse les « tracts dorés » cosmétiques proches et renvoie l'index du raccourci dont `position` suit le
   * tracé (≤ 4 m de `path`, hors extrémités), sinon -1 (sert à marquer un raccourci comme découvert).
   */
  touchShortcuts?(position: THREE.Vector3): number;
  /**
   * Foule réactive (ajout agent-track-artist, optionnel, purement visuel) — place les figurants qui s'écartent des
   * karts (cortège de Paris en grève) et les coquilles soulevées à leur passage (braderie de Lille). À appeler une fois par image affichée, avec le temps de course (partagé en
   * ligne) et les `count` premières positions affichées. Fonction pure de ces valeurs ; n'alloue rien.
   */
  updateCrowd?(raceTime: number, karts: readonly THREE.Vector3[], count: number): void;
  /**
   * Affiche ou retire ce qui ralentit sur la chaussée (tas de moules de la Braderie de Lille, tas de confettis du carnaval de Venise, cadeaux de la Nuit de Noël, thé renversé du couronnement de Londres, chantilly du dessert du Repas, chars roulants des
   * conscrits de Monistrol, collisions comprises). Appelé par `RaceManager`
   * au début de chaque course : retiré en Conjugaison, où une bonne voie ne doit jamais freiner.
   */
  setRoadHazards?(on: boolean): void;
  /** Péage au bord de la piste (ajout agent-track-artist, optionnel) : règle dans `src/coins/Toll.ts`. */
  toll?: TrackToll;
  /**
   * Spectacle réglé sur la course (ajout agent-track-artist, optionnel, purement visuel) — ballet des remorqueurs, ciel
   * qui s'assombrit et feu d'artifice du dernier tour (Hafengeburtstag de Hambourg), chars et confettis (conscrits de
   * Monistrol), grand lâcher du dernier tour (carnaval de Venise), flocons du dernier tour (Nuit de Noël), carrosses et théières (couronnement de Londres), jeux du square et avions en papier (sortie d'école de Caventou), horloge, tableau d'affichage et fumigènes (course d'anciennes du Stadtpark), sardine géante (Marseille), géants et pétales (tapis de fleurs de Bruxelles), pans du Mur et feu d'artifice (Berlin, nuit de 1989). À appeler une fois par image
   * affichée, avec le temps de course (partagé en ligne), l'avancement du meneur en tours (0 à `laps`, fraction
   * comprise) et le nombre de tours. Fonction pure de ces valeurs ; n'alloue rien.
   */
  updateShow?(raceTime: number, leadLaps: number, laps: number): void;
  /**
   * Orchestre de rue du circuit (ajout agent-track-artist, optionnel) — source sonore à spatialiser. Fixe pendant la
   * course ; déjà symétrisé en miroir. Présent sur Paris en grève : « Orchestre du Nouveau Monde ».
   */
  orchestra?: TrackOrchestra;
  /**
   * Grand Prix (ajout agent-engine-dev, optionnel) — Emplacement du podium de fin de coupe : centre au sol,
   * `facing` = direction horizontale vers laquelle regardent les pilotes (la caméra se place de ce côté, le
   * monument « héros » doit être derrière le podium). Absent → 16 m devant la ligne, tourné vers la grille.
   */
  podium?: { position: THREE.Vector3; facing: THREE.Vector3 };
  /**
   * Route sans barrière (ajout agent-engine-dev, optionnel) — demi-largeur roulable (m) au paramètre `t` ∈ [0,1).
   * Fonction pure, sans allocation, continue (changements étalés sur 10 m). Absent = `roadHalfWidth` partout.
   * Au-delà, `sampleGround` rend `null` là où il y a du vide (10 cm d'écart au plus). Ne crée ni sol ni mur.
   */
  halfWidthAt?(t: number): number;
  /** Règle de chute (ajout agent-engine-dev, optionnel). Absent = replacement ordinaire sur la ligne centrale. */
  fall?: FallRule;
  /** Seuls objets tirés sur ce circuit (ajout agent-engine-dev, optionnel). Au moins un doit être tirable au 1er rang (bouclier, Langue de Bois). Absent = tous. */
  allowedItems?: readonly ItemKind[];
  /** Tempête (ajout agent-engine-dev, optionnel ; Les Marches du pouvoir, burle de Monistrol) : vent et jets, posés par `stepObstacles`. */
  storm?: TrackStorm;
  /** Chaussée inondée à passerelles (ajout agent-track-artist, optionnel ; Venise, acqua alta). */
  flood?: TrackFlood;
  /** Vagues de basses (ajout agent-track-artist, optionnel ; Le Grand Stade, soir de concert), posées par `stepObstacles`. */
  bass?: TrackBass;
  /** `false` : pouvoirs signature coupés, jauge comprise (ajout agent-engine-dev, optionnel). Absent = permis. */
  signatures?: boolean;
}

/** Ce qu'un spectateur lance : tarte à la crème ou sachet de farine. */
export type StormThrow = 'cream' | 'flour';

/** Marque au sol d'un jet. Objet réutilisé, mis à jour à chaque pas. */
export interface StormMark {
  readonly kind: StormThrow;
  /** Point visé (monde), paramètre `t` et écart latéral (m, + à droite). */
  readonly position: THREE.Vector3;
  readonly t: number;
  lateral: number;
  readonly radius: number;
  /** Temps (s) avant l'impact ; négatif après. `Infinity` : aucun jet en cours. */
  liveIn: number;
  /** Temps (s) avant que la tarte ou la farine ne compte plus. */
  goneIn: number;
}

/**
 * Tempête : fonction pure du temps de course (`stepObstacles`), donc la même pour tous les postes et après un rejeu.
 * Aucune donnée ne passe par le réseau.
 */
export interface TrackStorm {
  /** Dérive due au vent (m/s, monde) là où rien n'abrite ; 0 hors rafale. */
  readonly windX: number;
  readonly windZ: number;
  /** Direction horizontale unitaire vers laquelle pousse la rafale annoncée ou en cours. */
  readonly dirX: number;
  readonly dirZ: number;
  /** Force de la rafale en cours (0..1) et avancement de l'annonce (0..1, reste à 1 tant que la rafale souffle). */
  readonly force: number;
  readonly warn: number;
  /** Prise au vent (0..1) au paramètre `t` de la ligne centrale : 0 à l'abri. */
  exposure(t: number): number;
  readonly marks: readonly StormMark[];
  /**
   * Part (0..1) du vent, de la glisse et de la perte d'adhérence gardée en 50cc ou avec une aide à la conduite (burle de
   * Monistrol). Absent : aucun adoucissement.
   */
  readonly gentle?: number;
}

/**
 * Tronçons inondés, traversés par une passerelle sèche. `sampleGround` donne l'eau (`'water'`) et les planches ; ceci dit
 * aux bots où passer et adoucit l'eau pour les débutants. Fixe : rien ne passe par le réseau.
 */
export interface TrackFlood {
  /** Part (0..1) du ralentissement de l'eau gardée en 50cc ou avec une aide à la conduite. */
  readonly gentle: number;
  /** Milieu de la passerelle (m, + à droite) au paramètre `t` de la ligne centrale ; NaN hors des tronçons inondés. Sans allocation. */
  laneAt(t: number): number;
}

/** Une onde qui part d'un mur d'enceintes et traverse une portion de route. Objet réutilisé, mis à jour à chaque pas. */
export interface BassWave {
  /** Source (monde, m). */
  readonly x: number;
  readonly z: number;
  /** Portion de route touchée : paramètres `t` (`from` < `to`) et distances à la source (m). */
  readonly from: number;
  readonly to: number;
  readonly near: number;
  readonly far: number;
  /** Rayon du front (m) ; négatif quand aucune onde ne roule. */
  front: number;
  /** Avancement de l'annonce (0..1), 1 pendant le passage, 0 au repos. */
  warn: number;
  /** Numéro de la vague annoncée ou en cours (une décision par vague pour les bots). */
  count: number;
}

/** Vagues de basses : fonction pure du temps de course, donc la même pour tous les postes et après un rejeu. Rien ne passe par le réseau. */
export interface TrackBass {
  readonly waves: readonly BassWave[];
}

/** Péage : voie payante [`from`, `to`] sous le portique, passage libre à côté. Latéraux en m, positifs à droite. */
export interface TrackToll {
  /** Paramètre `t` du portique. */
  readonly t: number;
  readonly from: number;
  readonly to: number;
  /** Lignes visées par les bots : voie payante (avec une pièce), milieu du passage libre (sans). */
  readonly pay: number;
  readonly free: number;
  /** Faux en Conjugaison : décor seulement. */
  readonly enabled: boolean;
  /**
   * Réaction du péagiste, purement visuelle. `result` : `count` de l'événement `toll`. `at` : position affichée du kart, gardée
   * pour que le jet le suive. `flipX` : circuit miroir.
   */
  react(result: number, at: THREE.Vector3, flipX?: boolean): void;
}

/**
 * Règle de chute d'un circuit (docs/circuit-tres-dur.md §4). Au-dessus du vide (`sampleGround` = `null`), le mur invisible
 * de `wallHalfWidth` disparaît et une chute devient définitive sous `FALL_COMMIT_DEPTH`. La hauteur du bord est celle de
 * la ligne centrale : `project(p).point.y` doit suivre la route, trous compris (sans la bosse des tremplins).
 */
export interface FallRule {
  /** Drapeaux après la ligne, `t` croissants dans ]0,1[. Le départ (`FALL_START_OFFSET` m après la ligne) est implicite. Peut être vide. */
  flags: readonly FallFlag[];
  /**
   * Visuel des drapeaux : `reached` = drapeaux validés dans le tour par le joueur local le plus avancé (0 = aucun ; les
   * `reached` premiers sont levés). Appelé seulement quand la valeur change, et une fois au début de la course.
   */
  showFlags?(reached: number): void;
}

/** Drapeau : point de reprise, validé en roulant dessus au sol. */
export interface FallFlag {
  /** Paramètre de la ligne centrale, sur une portion sûre, à 50 m au moins du tremplin suivant. */
  t: number;
}

/** Réglage de chute : retour au départ, ou au dernier drapeau. */
export type FallMode = 'strict' | 'soft';

/** Retour après une chute : départ, drapeau, drapeau après trop de chutes (`mercy`), drapeau car poussé par un autre (`pushed`). */
export type FallReturn = 'start' | 'flag' | 'mercy' | 'pushed';

/** Obstacle lent et amorti : vitesse (m/s) et direction horizontale unitaire du côté libre, où glissent les karts. */
export interface SoftObstacle {
  vx: number;
  vz: number;
  sx: number;
  sz: number;
}

/** Orchestre de rue : où il joue, vers où, et jusqu'où on l'entend. */
export interface TrackOrchestra {
  /** Nom affichable (français, comme les enseignes). */
  name: string;
  /** Centre de la formation, à hauteur des instruments (monde). */
  position: THREE.Vector3;
  /** Direction horizontale unitaire vers laquelle il joue (le public). */
  facing: THREE.Vector3;
  /** Rayon (m) de la formation : volume plein à l'intérieur, atténuation au-delà. */
  radius: number;
  /** Vrai : la formation joue le thème du circuit lui-même, qui se fait plus présent devant elle (fêtes). Absent : elle a sa propre musique. */
  playsTheme?: boolean;
}

/**
 * Variantes de circuit (ajout agent-track-artist, rétro-compatible) :
 * `'mirror'` (tous les circuits, symétrie X), `'night'` (Lyon — Fête des Lumières), `'rain'` (Hambourg sous la
 * pluie), `'strike'` (Paris un jour de grève), `'braderie'` (Lille, grande braderie), `'hafenfest'` (Hambourg, anniversaire
 * du port), `'conscrits'` (Monistrol, fête des conscrits), `'burle'` (Monistrol, vent d'hiver), `'concert'` (Le Grand Stade, soir de concert), `'carnaval'` (Venise, carnaval), `'acqua'` (Venise, acqua alta), `'noel'` (La Chambre, Nuit de Noël), `'couronnement'` (Londres, couronnement d'un roi de fantaisie), `'ecole'` (Caventou, sortie d'école), `'oldtimer'` (Hambourg Parc Planétarium, course d'anciennes), `'sardine'` (Marseille, la sardine a bouché le port), `'antique'` (Rome antique), `'fleurs'` (Bruxelles, tapis de fleurs), `'dessert'` (Repas présidentiel, le dessert), `'nuit89'` (Berlin, nuit du 9 novembre 1989), `'vernissage'` (Lou-vroum, gala de jour). `'normal'` = circuit d'origine.
 */
export type TrackVariantId = 'normal' | 'mirror' | 'night' | 'rain' | 'strike' | 'braderie' | 'hafenfest' | 'conscrits' | 'burle' | 'concert' | 'carnaval' | 'acqua' | 'noel' | 'couronnement' | 'ecole' | 'oldtimer' | 'sardine' | 'antique' | 'fleurs' | 'dessert' | 'nuit89' | 'tempete' | 'vernissage';

/** Options de construction d'un circuit (`createTrack(opts)`), ajout agent-track-artist. */
export interface TrackCreateOptions {
  variant?: TrackVariantId;
}

/** Ciel/brouillard/éclairage d'un circuit. Les champs ajoutés pour les variantes sont optionnels. */
export interface TrackEnvironment {
  skyColor: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  /**
   * Variantes (optionnel) — éclairage : soleil (directionnelle avec ombres) et hémisphérique.
   * Absent → éclairage par défaut du Game.
   */
  light?: { sunColor: number; sunIntensity: number; hemiSky: number; hemiGround: number; hemiIntensity: number };
  /** Variantes (optionnel) — phares des karts (sprites, cf. `src/track/variants/headlights.ts`). */
  headlights?: boolean;
}

/** v0.3 (ajout agent-track-artist) — Un raccourci : entrée/sortie sur la piste et tracé conseillé. */
export interface ShortcutInfo {
  name: string;
  /** t (0..1) de la ligne centrale au niveau de l'entrée. */
  entryT: number;
  /** t (0..1) de la ligne centrale au niveau de la sortie (> entryT modulo 1). */
  exitT: number;
  /** Point d'entrée (monde). */
  entry: THREE.Vector3;
  /** Point de sortie (monde). */
  exit: THREE.Vector3;
  /** Polyligne conseillée de l'entrée à la sortie (monde, ≥ 2 points). */
  path: THREE.Vector3[];
  /** Facteur sur la fréquence de prise des bots (1 par défaut) : un raccourci discret reste une trouvaille de joueur. */
  botChance?: number;
}

/** Repère local d'un couloir : u (m) depuis l'entrée, v (m) à droite de l'axe. */
export interface CorridorSpot {
  u: number;
  v: number;
}

/** Raccourci fou (DESIGN §7.0.2) : hors de la ligne, ou dans le trou, on échoue et on revient avant l'entrée. */
export interface HardShortcut {
  readonly name: string;
  readonly kind: 'hole' | 'trap';
  readonly entryT: number;
  readonly exitT: number;
  /** Dépose imposée après un raté : avant l'entrée. */
  readonly returnT: number;
  /** Axe de la ligne, de l'entrée à la sortie (monde). */
  readonly path: readonly THREE.Vector3[];
  /** Longueur de l'axe et demi-largeur du couloir (m). */
  readonly length: number;
  readonly halfWidth: number;
  /** Abscisses (m) entre lesquelles on peut échouer : matière du piège, ou vide. */
  readonly failFrom: number;
  readonly failTo: number;
  /** Fermé : entrée et sortie barrées, le circuit redevient exactement celui sans raccourci. */
  readonly open: boolean;
  setOpen(open: boolean): void;
  /** (x, z) est-il dans le couloir ouvert ? Remplit `out`. N'alloue rien. */
  locate(x: number, z: number, out: CorridorSpot): boolean;
}

/** Entrées de pilotage, communes joueur et bots. Valeurs normalisées. */
export interface KartInput {
  /** -1 (gauche) .. +1 (droite). */
  steer: number;
  /** 0..1 */
  throttle: number;
  /** 0..1 (frein / marche arrière) */
  brake: number;
  /** Bouton saut/drift maintenu. */
  drift: boolean;
  /** Bouton de figure (en l'air). Front montant géré par le kart. */
  trick: boolean;
  /** Utiliser l'objet (Milestone 2). */
  useItem: boolean;
  /** M2 — Utiliser l'objet signature du personnage (jauge pleine). */
  useSignature?: boolean;
  /**
   * Type de figure demandé avec `trick` (optionnel, ajouté par agent-engine-dev en M1).
   * Absent → le kart choisit selon `steer` (tonneau) ou vrille par défaut.
   */
  trickDir?: TrickKind;
}

/** Figures aériennes (M1). */
export type TrickKind = 'spin' | 'frontflip' | 'backflip' | 'rollLeft' | 'rollRight';

/** Stats d'un personnage, 1..5 chacune. */
export interface KartStats {
  speed: number;
  acceleration: number;
  handling: number;
  weight: number;
}

/* ======================================================================
 * Milestone 2 — Course, bots & objets
 * Propriétaires : race/kart = agent-engine-dev ; ai/items = agent-ai-gameplay.
 * ==================================================================== */

/**
 * Niveau de difficulté. v0.3 (agent-ai-gameplay, rétro-compatible) : `'elysee'` = « Élysée — 200cc »
 * (vitesse ×1.1 pour tous, bots au niveau de la ligne de référence experte, DESIGN §6).
 */
export type Difficulty = '50cc' | '100cc' | '150cc' | 'elysee';

/**
 * Objets communs (DESIGN §5). v0.7 (agent-ai-gameplay, ajout rétro-compatible) : `langueDeBois`, `promesse`,
 * `tripleSondage`, `referendum`, `greve`, `remaniement`. Cadeaux des derniers (ajout) : `fusee`, `etoile`. Pari (ajout) : `valise`. Très rares (ajout) : `revolution`, `coupEtat`. Coalitions seulement (ajout) : `trahison`. Hors ligne seulement (ajout) : `fusion`.
 */
export type ItemKind =
  | 'tract'
  | 'sondageExpress'
  | 'sondageGuide'
  | 'coalition'
  | 'bouclier'
  | 'censure'
  | 'langueDeBois'
  | 'promesse'
  | 'tripleSondage'
  | 'referendum'
  | 'greve'
  | 'remaniement'
  | 'fusee'
  | 'etoile'
  | 'valise'
  | 'revolution'
  | 'coupEtat'
  | 'trahison'
  | 'fusion';

/** Fiche d'un personnage (données : src/data/characters.ts, cf. DESIGN.md §4). */
/** Famille d'un pilote (donnée, sans effet à l'écran). Seul `candidat` désigne un candidat 2027. */
export type CharacterGroup = 'candidat' | 'ancien' | 'invite';
/** Distribution : pilote principal ou bonus (DESIGN §4). Plus affichée depuis les groupes (`src/data/driverGroups.ts`). Sans effet sur le tirage des bots. */
export type DriverCast = 'main' | 'bonus';

/** Camp d'un kart en mode Coalitions (DESIGN §17). */
export type TeamId = 'gauche' | 'droite';
/** Camp d'une fiche ; `'sans-boussole'` = hors camp, le joueur choisit. */
export type Camp = TeamId | 'sans-boussole';
/** Choix d'un joueur en mode Coalitions : `'auto'` = « Peu importe ». */
export type TeamChoice = TeamId | 'auto';

export interface CharacterDef {
  id: string;
  name: string;
  /** Nom de famille affiché sur la carte (optionnel ; défaut : `name` sans son premier mot, voir `familyName`). */
  shortName?: string;
  /** Famille (optionnel) : candidat 2027, ancien candidat ou président, invité.*/
  group?: CharacterGroup;
  /** Distribution (ajout agent-engine-dev). Absent = 'bonus' (fiches de test, Atelier) ; lire via `castOf`. */
  cast?: DriverCast;
  /** Mode Coalitions (ajout agent-engine-dev) — camp. Absent = « Sans boussole » (fiches de test) ; lire via `campOf`. */
  camp?: Camp;
  /** Ex. « Déclarée (RN) », « Invité ». */
  status: string;
  category: 'léger' | 'moyen' | 'lourd';
  stats: KartStats;
  /** Couleurs principales du kart et du pilote. */
  colors: { body: number; accent: number; driver: number };
  /** Libellé de forme du kart (utilisé par KartModel pour varier la silhouette). */
  kartShape: string;
  signature: {
    id: string;
    name: string;
    description: string;
    cooldown: number;
    /** v0.2.2 (agent-engine-dev, optionnel) — Ligne courte ≤ 60 car. (DESIGN §4.6) : HUD « C : … » + sélection. */
    short?: string;
    /** v0.2.2 (agent-engine-dev, optionnel) — Id de pictogramme (src/ui/sigIcons.ts). */
    icon?: string;
  };
  /** Débloqué par défaut. */
  unlocked: boolean;
  /**
   * Lot 5 (ajout agent-engine-dev, optionnel) — jamais tiré au sort (bots, démo, écran titre, « Au hasard », Coalitions,
   * Relais, pilote de remplacement) : il n'apparaît que si quelqu'un le choisit. Lire via `drawable` (data/characters).
   */
  neverDrawn?: boolean;
  /**
   * M2 (agent-engine-dev, optionnel, rétro-compatible) — Réplique courte affichée en bulle BD au-dessus du kart
   * (signature, dépassement pour le podium, arrivée) et sous la fiche du menu. Ex. Macron : « For Sure ! ».
   */
  catchphrase?: string | null;
  /**
   * v0.2.1 (agent-engine-dev, optionnel) — Accessoires purement visuels lus par render/characters
   * (DESIGN §10) : `'bracelet'` (Le Pen), `'judogi'`, `'blackBelt'`, `'goldMedals'` (Riner). Aucun effet de jeu.
   */
  accessories?: string[];
  /**
   * Atelier (ajout agent-engine-dev, optionnel, rétro-compatible) — true pour un pilote personnel créé dans
   * l'Atelier (src/custom). Id de la forme `perso-xxxxxxxx`, jamais utilisé par les bots, absent du jeu en ligne.
   */
  custom?: boolean;
}

/**
 * Atelier (ajout agent-engine-dev) — Pilote personnel : données PURES (indices de palettes/options, aucune
 * couleur libre, aucun texte libre hormis `name`), sérialisées en binaire de taille fixe par
 * `encodeCustomDriver` / `decodeCustomDriver` (src/custom/codec.ts), validées par `validateCustomDriver`.
 * Toutes les options sont des indices 0..n-1 dans les tables de src/custom/options.ts.
 * Destiné aussi à la future synchronisation en ligne (non branchée : un pilote perso s'y affiche comme un pilote par défaut).
 */
export interface CustomDriverData {
  /** Identifiant stable `perso-` + 8 caractères hexadécimaux. */
  id: string;
  /** Nom libre filtré, 1..16 caractères (alphabet restreint, cf. src/custom/nameFilter.ts). */
  name: string;
  // ── Pilote (personnage fictif) ──
  faceShape: number;
  skin: number;
  hairStyle: number;
  hairColor: number;
  brows: number;
  eyes: number;
  eyeColor: number;
  nose: number;
  mouth: number;
  facialHair: number;
  glasses: number;
  hat: number;
  outfit: number;
  outfitColor1: number;
  outfitColor2: number;
  accessory: number;
  /** Timbre du babillage (grave / moyen / aigu). */
  voice: number;
  // ── Kart ──
  chassis: number;
  kartColor1: number;
  kartColor2: number;
  wheels: number;
  spoiler: number;
  exhaust: number;
  decal: number;
  /** Numéro de course 0..99 (motif « numéro » du capot). */
  decalNumber: number;
  pennant: number;
  // ── Jeu ──
  /** Stats 1..5, budget fixe (src/physics/tuning.ts : CUSTOM_STAT_*). */
  stats: KartStats;
  /** Indice dans CUSTOM_SIGNATURE_IDS (signatures existantes réutilisées). */
  signature: number;
}

/**
 * Interface de contrôle d'un kart exposée aux objets et à l'IA (implémentée par physics/Kart).
 * Les durées sont en secondes. Les effets d'altération respectent la règle « jamais > 1.2 s de culbute ».
 */
export interface KartControl {
  /** Niveau de mini-turbo chargé (0 à 3) et raccourci fou en cours (−1 : aucun) ; lus par les bots (ajout agent-engine-dev). */
  readonly driftLevel?: number;
  readonly hardReturnT?: number;
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  /** Cap (rad), avant du kart = (sin yaw, 0, cos yaw). */
  readonly yaw: number;
  readonly speed: number;
  /** Vitesse max effective actuelle (stats, difficulté, rubber-band, offroad compris). */
  readonly maxSpeed: number;
  readonly airborne: boolean;
  readonly boosting: boolean;
  /** Force du boost en cours (× vmax ; 1 = aucun). Ajout agent-engine-dev, optionnel ; toujours fourni par physics/Kart. */
  readonly boostMult?: number;
  /** Temps restant du boost en cours (s, 0 = aucun). Optionnel ; toujours fourni par physics/Kart. */
  readonly boostTime?: number;
  readonly drifting: boolean;
  /** true pendant une culbute / perte de contrôle. */
  readonly disabled: boolean;
  /**
   * Boost (non cumulable : garde le plus fort/long).
   * M2 (agent-engine-dev, rétro-compatible) : `opts.ignoreOffroad` → pendant ce boost, le hors-piste ne ralentit pas (49.3 Turbo).
   */
  applyBoost(duration: number, mult: number, opts?: { ignoreOffroad?: boolean }): void;
  /** Coupe net le boost en cours (Sobriété) : retour à la vitesse normale, sans compter comme un coup. */
  cancelBoost?(): void;
  /** Culbute : perte de contrôle + vitesse × speedMult immédiatement. */
  applySpinout(duration: number, speedMult: number): void;
  /** Glissade (Tract) : perte de contrôle partielle + vitesse × speedMult. */
  applySlip(duration: number, speedMult: number): void;
  /**
   * Ralentissement : vmax × vmaxMult pendant duration (pas de perte de contrôle).
   * `opts.full` : durée non réduite par `resistHits` (Motion de Censure).
   */
  applySlow(duration: number, vmaxMult: number, opts?: { full?: boolean }): void;
  /** Multiplicateur de grip temporaire (ex. Pluie du Nord). */
  applyGripMult(duration: number, mult: number): void;
  /** Poussée latérale/instantanée (m/s ajoutés à la vélocité horizontale). */
  push(impulse: THREE.Vector3): void;
  /** Multiplicateur de vmax externe permanent (rubber-banding des bots, défaut 1). */
  externalSpeedMult: number;
  // ── Vol plané (ajout agent-engine-dev, optionnel, rétro-compatible ; toujours fournis par physics/Kart) ──
  /** Vol issu d'un tremplin « vol » : du décollage à l'atterrissage (figure, parachute ouvert, chute). */
  readonly glideFlight?: boolean;
  /** Parachute ouvert. */
  readonly gliding?: boolean;
  /** Temps écoulé parachute ouvert (s) et temps restant avant la fermeture forcée (s, 0 si fermé). */
  readonly glideTime?: number;
  readonly glideTimeLeft?: number;
  /** Posture demandée et tangage lissé (−1 redressé … +1 piqué). */
  readonly glidePosture?: GlidePosture;
  readonly glidePitch?: number;
  /** Distance restante (m, le long du tracé) jusqu'à `landingT` ; négatif = au-delà, 0 hors vol. */
  readonly glideToLanding?: number;
  /** Vitesse verticale (m/s, + vers le haut). `velocity` est horizontale. */
  readonly verticalVel?: number;
  // ── Fusée « Remontada » et « Immunité étoilée » (ajout agent-ai-gameplay, optionnel ; toujours fournis par physics/Kart) ──
  /** Temps écoulé en fusée (s), remise en main comprise ; 0 = pilotage normal. */
  readonly rocketTime?: number;
  /** Remise en main en cours. */
  readonly rocketExiting?: boolean;
  /** Temps restant d'invincibilité étoilée (s). */
  readonly starTime?: number;
  /** Devient une fusée qui suit la piste (`elapsed` : temps déjà écoulé, réseau). false si impossible (replacement, vol plané). */
  startRocket?(elapsed?: number): boolean;
  /** Commence la remise en main (l'appelant garantit que la suite de la piste s'y prête). */
  endRocket?(): void;
  /** Invincibilité étoilée pendant `duration` s. */
  startStar?(duration: number): void;
  // ── Cage dorée (ajout agent-ai-gameplay, optionnel ; toujours fournis par physics/Kart) ──
  /** Temps restant en cage (s) et durée totale de cette cage ; 0 = libre. */
  readonly cageTime?: number;
  readonly cageTotal?: number;
  /** Protection de sortie restante (s). */
  readonly cageGuard?: number;
  /** Au sol, maîtrisé, hors tremplin, fusée, étoile et replacement : la cage peut tomber. */
  readonly cageReady?: boolean;
  /** Met en cage pour `duration` s (`elapsed` : temps déjà écoulé, réseau). Faux si impossible. */
  startCage?(duration: number, elapsed?: number): boolean;
  /** Ouvre la cage tout de suite, sans protection (réseau : l'hôte ne l'a pas confirmée). */
  stopCage?(): void;
  /** Réseau, kart distant : recopie l'état de l'hôte. */
  syncCage?(remaining: number, total: number, guard: number): void;
  /** Place de sortie choisie (écrite dans `out`, y = 0) ; faux : pas en cage, ou pas encore arrêté. */
  cageSpot?(out: THREE.Vector3): boolean;
  /** Décale cette place de `d` m sur le côté, si elle reste sur la chaussée (sinon faux) ; `preview` : la calcule sans l'appliquer. */
  shiftCage?(d: number, preview?: THREE.Vector3): boolean;
  // ── Coup d'État (ajout agent-ai-gameplay, optionnel ; toujours fournis par physics/Kart) ──
  /** Au sol, sur la route principale, sans fusée, cage ni replacement : sa place peut être échangée. */
  readonly swapReady?: boolean;
  /** Paramètre [0,1) sur la ligne centrale. */
  readonly trackT?: number;
  /** Nombre d'échanges de place vécus : la caméra, les bots et les traînées se recalent quand il change. */
  readonly swapCount?: number;
  /**
   * Prend la place `at` : sur la chaussée, à `margin` m du bord, face à la piste, à `speed` m/s, protégé `guard` s. `ahead` :
   * distance (m) déjà parcourue depuis (réseau). La course échange le reste (`RaceContext.swapPlaces`).
   */
  swapTo?(at: THREE.Vector3, speed: number, margin: number, guard: number, ahead?: number): void;
  // ── Pouvoirs du lot 4 (ajout agent-engine-dev, optionnel ; toujours fournis par physics/Kart) ──
  /** Tenir bon : pendant `duration` s, les coups reçus durent × `mult`. */
  resistHits?(duration: number, mult: number): void;
  /** Facteur de durée des coups en ce moment (1 = normal). */
  readonly resistMult?: number;
  /** Décomplexé : pendant `duration` s, le mini-turbo charge × `mult`. */
  boostDriftCharge?(duration: number, mult: number): void;
  /** La Mutation : roule avec les qualités `stats` pendant `duration` s, sans toucher à la vitesse en cours. */
  mimicStats?(stats: KartStats, duration: number): void;
  /** Fin anticipée de `mimicStats`. */
  restoreStats?(): void;
  // ── Pouvoirs du lot 5 (ajout agent-engine-dev, optionnel ; toujours fournis par physics/Kart) ──
  /** Ralentissement en cours (s restantes), et vrai si c'est une Motion de Censure (`opts.full`). */
  readonly slowTime?: number;
  readonly slowFull?: boolean;
  /** Replacement en cours (s restantes). */
  readonly respawnTime?: number;
  /** Chute définitive en cours (ajout agent-engine-dev, optionnel) : `respawnTime` compte déjà jusqu'au retour des commandes. */
  readonly falling?: boolean;
  /** Protection après une chute (s restantes) : ni collision ni objet subi. */
  readonly protectTime?: number;
  /** Encore candidat ! : reprend au moins la vitesse `v` (m/s) droit devant. Faux : impossible (replacement, fusée, étoile). */
  resumeSpeed?(v: number): boolean;
  // ── Pouvoirs du lot 6 (ajout agent-ai-gameplay, optionnel ; toujours fournis par physics/Kart). `duration` = 0 : fin. ──
  /** Vitesse max du pilote (m/s), sans boost ni effet. */
  readonly vmax?: number;
  /** Fou rire : aucun drift pendant `duration` s ; celui en cours s'arrête sans mini-turbo. */
  forbidDrift?(duration: number): void;
  readonly driftBanned?: boolean;
  /** Arrêtez-vous ! : boost compris, pas plus vite que `v` (m/s) pendant `duration` s. */
  capSpeed?(duration: number, v: number): void;
  /** La Force tranquille : vitesse max × `mult` pendant `duration` s, sans boost. */
  raiseSpeed?(duration: number, mult: number): void;
  /** L'Accordéon : aspiration `SLIPSTREAM_WIDE_*` pendant `duration` s. */
  widenDraft?(duration: number): void;
  /** Prendre de la hauteur : aucun choc avec les autres karts pendant `duration` s. */
  flyOver?(duration: number): void;
}

/** État d'un concurrent (géré par core/RaceManager, lu par HUD/IA/objets). */
/** Mode Relais (docs/mode-relais.md) : équipe de deux pilotes sur un kart. */
export interface RelaisState {
  /** Id du duo (`src/data/relaisDuos.ts`), null si les deux pilotes n'en forment pas un. */
  duo: string | null;
  /** Pilote 1 (tours impairs), pilote 2 (tours pairs et arrivée). */
  drivers: readonly [CharacterDef, CharacterDef];
  active: 0 | 1;
  /** Passages faits, et passages réussis. */
  passes: number;
  success: number;
}

/** Étapes du témoin d'un joueur : annonce, zone ouverte, réussi, trop tôt, sans appui. */
export type RelaisStep = 'announce' | 'open' | 'ok' | 'early' | 'none';

/** Mode Conjugaison (docs/mode-conjugaison.md) — option de course ; la vitesse se règle à part. */
export interface ConjugaisonOptions {
  level: ConjLevel;
}

/** Étapes d'une question du joueur : elle s'affiche, elle est jugée, ou elle est annulée (replacement au-delà du portique). */
export type ConjStep = 'question' | Outcome | 'annulee';

export interface RacerState {
  /** 0..7 ; le joueur (J1) est l'index 0. Multi-humains (écran partagé / en ligne) : humains = ids 0..n-1 (`RaceManager.humanIds`). */
  id: number;
  /** Humain (J1, J2 en écran partagé, joueurs distants en ligne) — plus seulement l'id 0. */
  isPlayer: boolean;
  character: CharacterDef;
  /** Mode Coalitions (ajout agent-engine-dev, optionnel) — camp actuel du kart (la Veste Retournée peut le changer en course). Absent = pas d'équipes. */
  team?: TeamId;
  /** Fusion (ajout agent-engine-dev, optionnel) — id de l'autre kart de l'attelage ; ils sont alliés tant qu'il dure. Absent = seul. */
  fused?: number;
  /** Mode Relais (ajout agent-engine-dev, optionnel) — les deux pilotes du kart ; `character` est toujours celui en piste. */
  relais?: RelaisState;
  kart: KartControl;
  /** Input courant (le joueur : Input ; un bot : écrit par BotBrain). */
  input: KartInput;
  /** Tour courant, 1..RACE_LAPS ; > RACE_LAPS quand arrivé. */
  lap: number;
  /** Index de la prochaine porte de checkpoint attendue. */
  nextCheckpoint: number;
  /** Progression totale continue en mètres (tours × longueur + distance le long du tracé). Sert au classement. */
  progress: number;
  /** 1..8 */
  rank: number;
  finished: boolean;
  finishTime: number;
  /** Objet détenu (null si aucun). Pendant la roulette : item = null et rouletteTime > 0. */
  item: ItemKind | null;
  rouletteTime: number;
  /** Jauge de signature 0..1 (1 = prête). */
  signatureCharge: number;
  /** Durée restante d'une signature active (0 = aucune). */
  signatureActiveTime: number;
  /** Durée restante d'un bouclier (Bouclier Européen ou équivalent). */
  shieldTime: number;
  /** Pièces (ajout agent-engine-dev, optionnel) — pièces « 1 € RF » portées, 0..COIN_MAX (src/coins). */
  coins?: number;
  /**
   * Sens inverse (ajout agent-engine-dev, optionnel) — true quand le concurrent roule à contresens depuis
   * WRONG_WAY_DELAY s (src/core/wrongWay.ts, mis à jour par le RaceManager). Les bots peuvent s'en servir pour se corriger.
   */
  wrongWay?: boolean;
  /**
   * Humains seulement (ajout agent-engine-dev, optionnel) — nom affiché (pseudo du salon en ligne, « J1 »/« J2 »
   * en écran partagé) et couleur joueur (CSS) : étiquette au-dessus du kart, classements, minimap. Absent = bot (ou solo).
   */
  displayName?: string;
  displayColor?: string;
  /** Circuit à règle de chute (ajout agent-engine-dev, optionnel) — chutes dans la course, et drapeaux validés dans le tour (0 = aucun). */
  falls?: number;
  flag?: number;
}

/** Fusion (src/core/fusion.ts) : rien, accroche en cours, attelage. */
export type FusionPhase = 'idle' | 'hook' | 'tow';

/** Attelage de deux karts, un seul à la fois. */
export interface FusionApi {
  readonly phase: FusionPhase;
  /** N° du kart de devant (il dirige) et de celui de derrière ; −1 = aucun. */
  readonly front: number;
  readonly rear: number;
  /** Temps restant avant la séparation (s). */
  readonly left: number;
  /** Kart auquel `index` peut s'accrocher maintenant, ou −1. */
  target(index: number): number;
  /** Lance l'accroche ; faux si elle n'est plus possible. */
  hook(index: number, target: number): boolean;
  /** Posé par les objets : ce kart est pris ailleurs (cage annoncée, échange, vol). */
  busy: ((index: number) => boolean) | null;
}

export interface RaceContext {
  scene: THREE.Scene;
  track: TrackData;
  racers: RacerState[];
  difficulty: Difficulty;
  /** Temps de course (s) depuis le feu vert ; < 0 pendant le compte à rebours. */
  raceTime: number;
  phase: 'countdown' | 'racing' | 'finished';
  /** Nombre de tours (ajout agent-ai-gameplay, optionnel) : les objets très rares s'arrêtent avant la fin. */
  laps?: number;
  /** Mode Bataille (ajout agent-ai-gameplay, optionnel) : arène ouverte, pas de Fusée au tirage. */
  arena?: boolean;
  /** Graine de la course (ajout agent-ai-gameplay, optionnel) : tirage de la Grosse Valise. */
  seed?: number;
  /** Tutoriel (ajout agent-ai-gameplay, optionnel) : pas de Grosse Valise au tirage. */
  noGamble?: boolean;
  /** Mode Bataille (ajout agent-ai-gameplay, optionnel) : ce kart est éliminé, il ne compte plus comme cible. */
  isOut?(id: number): boolean;
  /**
   * Coup d'État (ajout agent-ai-gameplay, optionnel) : échange la place des karts n° `a` et `b`, donc aussi leur vitesse, leur tour,
   * leur prochaine porte et leur début de tour. Aucune porte ni aucun tour n'est compté. Absent chez un invité en ligne.
   */
  swapPlaces?(a: number, b: number, margin: number, guard: number): void;
  /** Veste Retournée (ajout agent-ai-gameplay, optionnel) : les karts n° `a` et `b`, de camps opposés, échangent leur camp. Absent hors Coalitions. */
  switchTeams?(a: number, b: number): void;
  /** Fusion (ajout agent-engine-dev, optionnel) : attelage de deux karts. Absent en ligne et dans les modes où l'objet n'existe pas. */
  fusion?: FusionApi;
  /** Humain retiré de la course (ajout agent-ai-gameplay, optionnel) : un bot conduit à sa place, il ne tire donc pas de Veste Retournée. */
  absent?(id: number): boolean;
  /**
   * Pièces (ajout agent-engine-dev, optionnel) — le kart n° `from` donne jusqu'à `n` pièces au kart n° `to` (plafond `COIN_MAX`).
   * Renvoie le nombre payé, 0 s'il n'en a pas. `silent` : aucun événement (invité en ligne, l'hôte les a déjà envoyés).
   */
  payCoins?(from: number, to: number, n: number, silent?: boolean): number;
  /** Notifie un événement de jeu au HUD/caméra/audio (ex. 'hit', 'itemGet', 'signature'). */
  emit(event: GameEvent): void;
}

export interface GameEvent {
  type: 'itemGet' | 'itemUse' | 'hit' | 'shieldBlock' | 'signature' | 'boost' | 'lap' | 'finish' | 'countdown' | 'coin' | 'coinLoss' | 'relais' | 'conjugaison' | 'cage' | 'coup' | 'fall' | 'flag' | 'toll' | 'hard';
  racerId: number;
  /**
   * Pièces (ajout agent-engine-dev, optionnel, rétro-compatible) — `coin` : pièces portées après ramassage ;
   * `coinLoss` : nombre de pièces perdues (le solde est dans `RacerState.coins`) ;
   * `conjugaison` : bonnes réponses de suite après ce portique (hauteur du son) ;
   * `cage` : 2 = cage annoncée par `targetId` (Révolution), 1 = le kart entre en cage, 0 = il en sort ;
   * `itemUse` d'une Révolution : karts mis en cage ;
   * `toll` : péage franchi : 1 = pièce payée, 0 = arrosé, 2 = jet arrêté par une protection ;
   * `coup` : Coup d'État de `racerId` contre `targetId` : 3 = fondu avant l'échange, 2 = fondu levé (il attend encore), 1 = places échangées, 0 = abandonné.
   */
  count?: number;
  /** Mode Relais (ajout agent-engine-dev, optionnel) — étape du témoin (`type: 'relais'`, humains seulement). */
  relais?: RelaisStep;
  /** Mode Conjugaison (ajout agent-engine-dev, optionnel) — étape de la question (`type: 'conjugaison'`, joueur seulement) ; le détail est dans `RaceManager.conjugaison`. */
  conj?: ConjStep;
  /** `fall` (ajout agent-engine-dev, optionnel) — où le concurrent revient. `flag` : drapeau validé, `count` = son numéro (1 = premier). */
  fall?: FallReturn;
  /** `hard` (ajout agent-engine-dev, optionnel) — raccourci fou réussi, ou raté dans un trou ou un piège. */
  hard?: 'ok' | 'hole' | 'trap';
  /** Texte court pour le HUD (ex. « 49.3 Turbo ! »). */
  label?: string;
  /** Id du racer touché/ciblé si pertinent. */
  targetId?: number;
  /** `itemUse` d'une Veste Retournée (ajout agent-ai-gameplay, optionnel) — nouveau camp de `racerId` ; le bot `targetId` prend l'autre. */
  team?: TeamId;
  /**
   * v0.2.3 (agent-engine-dev, optionnel, rétro-compatible) — Pouvoir à l'origine de l'événement :
   * un `ItemKind` (« sondageExpress »…) ou `sig:<signature.id>` (« sig:lepen »). Lu par le HUD (bandeaux, journal).
   */
  power?: string;
  /**
   * v0.2.3 (agent-engine-dev, optionnel, rétro-compatible) — Effet réellement appliqué à la victime d'un `hit`
   * (durée en s avant modulation par le poids ; `mult` = vitesse ou vmax conservée, ex. 0.6 = −40 %).
   * Absent → le HUD lit l'état du kart touché.
   */
  effect?: GameEffect;
  /**
   * Pouvoirs de src/items/powers (ajout agent-ai-gameplay, optionnel) — entités posées par un événement `signature` :
   * l'hôte les joint, l'invité les rejoue (`ItemSystemApi.applyRemote`). Aucun effet hors ligne.
   * `coup` (échange) : place prise par chacun des deux karts (`t`), `w` = vitesse (m/s), `a` = temps de course de l'échange.
   */
  fx?: PowerSpawn[];
}

/** État de départ d'une entité de pouvoir (positions en m, arrondies au cm). `t` : kart visé. */
export interface PowerSpawn {
  p: number;
  l: number;
  x: number;
  y: number;
  z: number;
  w: number;
  a: number;
  b: number;
  c: number;
  t?: number;
}

/** v0.2.3 — Effet subi (bandeau de conséquence, icône d'état au-dessus du kart). */
export interface GameEffect {
  /** `dazzle` (Selfie-flash) : voile à l'écran ou bot qui zigzague, aucun effet physique. `grip` (Gravité lunaire) : adhérence × `mult`. `boostCut` (Sobriété) : boost arrêté, rien d'autre. `noDrift` (Fou rire) : drift interdit. `speedCap` (Arrêtez-vous !) : pas plus vite que le lanceur. `toll` (Droits de douane) : `count` pièces payées, rien d'autre. */
  kind: 'spinout' | 'slip' | 'slow' | 'push' | 'dazzle' | 'grip' | 'boostCut' | 'noDrift' | 'speedCap' | 'toll';
  duration: number;
  mult?: number;
  count?: number;
}

/** Système d'objets (src/items) — boîtes, roulette, objets communs, signatures, visuels. */
export interface ItemSystemApi {
  /** Appelé à chaque pas fixe après la physique des karts. */
  update(dt: number, ctx: RaceContext): void;
  /** Interpolation/animations visuelles (appelé au rendu). */
  render?(alpha: number, time: number): void;
  /** En ligne, invité (ajout agent-ai-gameplay, optionnel) : rejoue les entités d'un événement de l'hôte, vieilles de `age` s. */
  applyRemote?(e: GameEvent, age: number): void;
  /**
   * En ligne, invité (ajout agent-ai-gameplay, optionnel) : état de la Valise et de la cage du kart n° `index` chez l'hôte.
   * `late` : temps (s) écoulé ici depuis cet état ; négatif = kart distant, recopié tel quel.
   */
  syncSuitcase?(index: number, code: number, sure: boolean, remaining: number, total: number, late: number): void;
  /** Péage (ajout agent-track-artist, optionnel) : le jet d'eau atteint-il le concurrent `racerId` ? Consomme son bouclier s'il en a un. */
  guardToll?(racerId: number): 'none' | 'blocked' | 'ignored';
  /** En ligne, invité (optionnel) : appui sur Objet avec une Valise en main ; le suspense part tout de suite, l'hôte dira la suite. */
  predictSuitcase?(index: number): void;
  /** En ligne, invité (optionnel) : kart n° `index` retenu ou non par la Vague de paix, d'après l'hôte. */
  syncTruce?(index: number, held: boolean): void;
  /** En ligne, invité (ajout agent-engine-dev, optionnel) : chez l'hôte, la barrière « Douane ! » de ce concurrent n'est plus là (balayée). */
  dropBarrier?(racerId: number): void;
  /** En ligne (ajout agent-engine-dev, optionnel) : l'hôte est parti, cet invité décide maintenant des objets ; `traps` : pièges encore posés. */
  takeOver?(traps: readonly { kind: string; owner: number; x: number; z: number }[]): void;
  dispose(): void;
}

/** Cerveau d'un bot (src/ai) : écrit racer.input à chaque pas fixe. */
export interface BotBrain {
  update(dt: number, racer: RacerState, ctx: RaceContext): void;
  /**
   * v0.8 — Effort lissé de « contact » avec les humains (src/ai/packControl.ts), −1 (lever le pied) … +1 (attaquer),
   * posé par le RaceManager avant `update`. Optionnel : un cerveau qui l'ignore garde son pilotage propre.
   */
  setPackEffort?(effort: number): void;
  /** Mode Relais (ajout agent-engine-dev, optionnel) — ce cerveau prend le volant en pleine course ; `from` : celui qui conduisait (peut être lui-même). */
  resume?(racer: RacerState, from: BotBrain | null): void;
}
