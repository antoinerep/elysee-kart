/**
 * Élysée Kart — TOUTES les constantes de gameplay (Milestone 1).
 * Unités : mètres, secondes, radians. Toute modification doit être reportée dans DESIGN.md.
 */

// ───────────────────────────── Boucle ─────────────────────────────
/** Pas fixe de la simulation (s). */
export const FIXED_DT = 1 / 120;
/** Nombre max de pas de simulation par frame (évite la spirale de la mort : au-delà, le retard est abandonné ; 5 pas = 41 ms simulés). */
export const MAX_STEPS_PER_FRAME = 5;
/**
 * En ligne, le temps perdu par un poste lent l'est pour tous (l'hôte simule la course ; un invité en retard laisse son
 * kart sans entrées) : on rattrape jusqu'à NET_CATCHUP_MAX s. Au-delà de NET_STEP_BUDGET_MS ms de calcul dans la même
 * image, le reste attend la suivante ; ce qui dépasse NET_CATCHUP_MAX est abandonné (pas de spirale).
 */
export const NET_CATCHUP_MAX = 0.25;
export const NET_STEP_BUDGET_MS = 24;

// ───────────────────────────── Vitesse / moteur ─────────────────────────────
/** Vitesse max sur route (m/s). */
export const MAX_SPEED = 28;
/** Facteur d'affichage : km/h affichés = v × 3.6 × SPEED_DISPLAY_FACTOR (sensation de vitesse). */
export const SPEED_DISPLAY_FACTOR = 1.25;
/** Accélération moteur (m/s²) ; modèle a = ENGINE_ACCEL·(1 − (v/vmax)²) → 0→80 % vmax en ~1.66 s (DESIGN §3.1). */
export const ENGINE_ACCEL = 18.5;
/** Décélération quand on dépasse la vitesse cible (fin de boost, entrée offroad) (m/s²). */
export const OVERSPEED_DECEL = 9;
/** Décélération du frein (m/s²). */
export const BRAKE_DECEL = 38;
/** Vitesse max en marche arrière (m/s). */
export const REVERSE_MAX_SPEED = 9;
/** Accélération en marche arrière (m/s²). */
export const REVERSE_ACCEL = 12;
/** Décélération en roue libre (m/s²). */
export const COAST_DECEL = 5;

// ───────────────────────────── Surfaces ─────────────────────────────
/** Multiplicateur de vitesse max hors route. */
export const OFFROAD_SPEED_MULT = 0.55;
/** Friction supplémentaire hors route (m/s²) appliquée au-delà de la vitesse cible. */
export const OFFROAD_EXTRA_DECEL = 14;
/** En boost, vmax hors piste = OFFROAD_BOOST_MULT × vmax boostée (raccourcis rentables). */
export const OFFROAD_BOOST_MULT = 0.85;
/** Pad de boost : durée (s). */
export const BOOST_PAD_DURATION = 1.0;
/** Pad de boost : multiplicateur de vmax. */
export const BOOST_PAD_MULT = 1.35;
/** Accélération pendant un boost (m/s²) pour rejoindre vite la vitesse boostée. */
export const BOOST_ACCEL = 40;

// ───────────────────────────── Direction / adhérence ─────────────────────────────
/** Vitesse de lissage du braquage (1/s). */
export const STEER_RESPONSE = 9;
/** Vitesse de lacet à basse vitesse (rad/s, braquage plein). */
export const TURN_RATE_LOW = 2.6;
/** Vitesse de lacet à vmax (rad/s, braquage plein) — un peu moins vif à fond. */
export const TURN_RATE_HIGH = 1.85;
/** En dessous de cette vitesse (m/s), le braquage est progressivement réduit (pas de rotation sur place). */
export const TURN_FULL_SPEED = 6;
/** Amortissement de la vitesse latérale sur route (1/s) : fort = arcade, peu de glisse. */
export const LATERAL_GRIP_ROAD = 14;
/** Amortissement latéral hors route (1/s). */
export const LATERAL_GRIP_OFFROAD = 9;
/** Amortissement latéral pendant un drift (1/s) : on glisse un peu. */
export const LATERAL_GRIP_DRIFT = 8;

// ───────────────────────────── Gravité / saut ─────────────────────────────
/** Gravité arcade (m/s²). */
export const GRAVITY = 30;
/** Vitesse verticale du petit hop de drift (m/s) → durée ≈ 2v/g = 0.15 s. */
export const HOP_VELOCITY = 2.25;
/** Distance d'accroche au sol (m) : en dessous on « colle » à la route. */
export const GROUND_SNAP = 0.35;
/** Référence : petit tremplin (apex 2 m, 0.73 s en l'air). La valeur réelle vient de `RampInfo.launchUp`. */
export const RAMP_LAUNCH_UP_SMALL = 11;
/** Référence : grand tremplin (apex 4.3 m, 1.07 s en l'air → 3 figures). */
export const RAMP_LAUNCH_UP_BIG = 16;
/** Vitesse verticale par défaut au décollage si aucun RampInfo proche (m/s). */
export const RAMP_DEFAULT_LAUNCH_UP = RAMP_LAUNCH_UP_SMALL;
/** Rayon de recherche d'un RampInfo autour du kart au décollage (m). */
export const RAMP_SEARCH_RADIUS = 30;
/** Temps en l'air minimum (s) pour autoriser une figure hors tremplin. */
export const TRICK_MIN_AIRTIME = 0.35;

// ───────────────────────────── Vol plané « Parachute doré » (DESIGN §15, src/physics/glide.ts) ─────────────────────────────
// Seuls les tremplins marqués `RampInfo.glide` ouvrent le parachute.
/** Vitesse verticale conseillée au décollage d'un tremplin « vol » (m/s) ; défaut du constructeur de circuits. */
export const GLIDE_LAUNCH_UP = 19;
/** Phase balistique avant l'ouverture (s) : fenêtre pour lancer UNE figure. Une figure en cours retarde l'ouverture. */
export const GLIDE_OPEN_DELAY = 0.5;
/** Figures max pendant la phase balistique d'un vol. */
export const GLIDE_TRICK_MAX = 1;
/** Durée max parachute ouvert (s) : plafond absolu (`RampInfo.glide.maxTime` ne peut que le réduire), puis chute. */
export const GLIDE_MAX_TIME = 4;
/** Distance max parachute ouvert au-delà de `landingT` (m) : fermeture, on ne saute pas la suite du circuit. */
export const GLIDE_OVERSHOOT_MAX = 60;
/** Taux de chute stabilisé (m/s, pour un kart de vmax MAX_SPEED) : neutre, piqué (drift maintenu), redressé (frein maintenu). */
export const GLIDE_SINK = 3.4;
export const GLIDE_SINK_DIVE = 8.5;
export const GLIDE_SINK_PULL = 2.3;
/** Part du taux de chute qui suit la vmax du kart (0 = même durée partout, 1 = même portée partout). */
export const GLIDE_SINK_SPEED_SHARE = 0.5;
/** Vitesse avant visée (× vmax) : neutre, piqué, redressé. */
export const GLIDE_SPEED_MULT = 1;
export const GLIDE_SPEED_MULT_DIVE = 1.15;
export const GLIDE_SPEED_MULT_PULL = 0.82;
/** Amortissement de la vitesse verticale vers le taux de chute (1/s) : freinage de l'ouverture. */
export const GLIDE_VERTICAL_RATE = 3.5;
/** Accélération / décélération vers la vitesse visée (m/s²) ; l'accélérateur n'agit pas en vol. */
export const GLIDE_ACCEL = 9;
export const GLIDE_DECEL = 8;
/** Vitesse de passage d'une posture à l'autre (1/s). */
export const GLIDE_PITCH_RATE = 6;
/** Lacet à plein braquage (rad/s) et multiplicateurs en piqué / redressé. */
export const GLIDE_TURN_RATE = 1.0;
export const GLIDE_TURN_MULT_DIVE = 0.75;
export const GLIDE_TURN_MULT_PULL = 1.15;
/** Alignement de la vitesse sur le nez (1/s) : faible = la trajectoire suit avec retard. */
export const GLIDE_LATERAL_GRIP = 2.6;
/** Frein minimal (0..1) pour se redresser. */
export const GLIDE_PULL_BRAKE_MIN = 0.3;
/** Stick de manette / joystick tactile : course verticale (0..1) à partir de laquelle on pique ou se redresse… */
export const GLIDE_STICK_THRESHOLD = 0.6;
/** …et rapport vertical/horizontal minimal, pour ne rien déclencher en tournant à fond. */
export const GLIDE_STICK_RATIO = 1.2;
/** Un boost n'accélère pas le vol au-delà de ce multiplicateur. */
export const GLIDE_BOOST_MULT_MAX = 1.2;
/** Part du bonus de vitesse des pièces conservée du décollage au sol (0 = un vol identique avec 0 ou 10 pièces). */
export const GLIDE_COIN_SPEED_SHARE = 0;
/** Atterrissage aligné : écart max (rad) cap ↔ vitesse et cap ↔ sens de la piste… */
export const GLIDE_LAND_ALIGN_VELOCITY = 0.26;
export const GLIDE_LAND_ALIGN_TRACK = 0.6;
/** …après au moins ce temps parachute ouvert (s)… */
export const GLIDE_LAND_MIN_TIME = 0.4;
/** …donne ce boost (s, × vmax). Avec un boost de figure : le plus long et le plus fort des deux, jamais la somme. */
export const GLIDE_LAND_BOOST_DURATION = 0.8;
export const GLIDE_LAND_BOOST_MULT = 1.3;
/** Mur en vol : au-delà de cette vitesse normale (m/s) → replacement avant le tremplin ; en dessous on glisse le long. */
export const GLIDE_WALL_CRASH_SPEED = 9;
/** Se poser au-delà des murs de plus de cette marge (m) → replacement (couloir de vol plus large que la piste). */
export const GLIDE_LAND_WALL_MARGIN = 0.5;
/** Face d'un palier : sol plus haut que le kart de plus de cette hauteur (m) → replacement. */
export const GLIDE_STEP_UP_MAX = 1.2;
/** Chute hors zone (sol absent) : replacement à cette profondeur (m) sous le plus bas du départ et de l'arrivée. */
export const GLIDE_FALL_DEPTH = 5;
/** Avance (ou recul) max le long du tracé en un pas (m) pendant un vol : au-delà, changement de portion → replacement. */
export const GLIDE_MAX_STEP_DIST = 12;
/** Replacement d'un vol raté : distance avant le pied du tremplin (m), pour reprendre assez d'élan. */
export const GLIDE_RESPAWN_BACK = 25;
/** Le kart doit rouler dans le sens du tremplin (cosinus) pour que le vol s'arme. */
export const GLIDE_RAMP_MIN_DOT = 0.5;
/** Kart en vol ↔ obstacle mobile : écart vertical max (m) d'un contact (au sol : OBSTACLE_MAX_DY). */
export const GLIDE_OBSTACLE_MAX_DY = 1.6;
/** Petit saut de drift au-dessus d'un tremplin « vol » : reposé dessus sous cette hauteur (m), pour ne jamais rater l'envol. */
export const GLIDE_RAMP_SNAP = 1;
/** Anneaux aériens (`TrackData.airRings`) : boost (s, × vmax), marge de passage (m), rayon par défaut (m), nombre max. */
export const GLIDE_RING_BOOST_DURATION = 0.7;
export const GLIDE_RING_BOOST_MULT = 1.2;
export const GLIDE_RING_MARGIN = 0.6;
export const GLIDE_RING_RADIUS = 2.6;
export const GLIDE_RINGS_MAX = 32;
/** Centre du kart au-dessus de ses roues (m), comparé au centre de l'anneau. */
export const GLIDE_RING_KART_Y = 0.7;
/** Rendu : ouverture / fermeture du parachute (s), roulis et tangage max (rad). */
export const GLIDE_VISUAL_OPEN_TIME = 0.28;
export const GLIDE_VISUAL_CLOSE_TIME = 0.18;
export const GLIDE_VISUAL_ROLL = 0.32;
export const GLIDE_VISUAL_PITCH = 0.3;
/** Étiquette, bulle et icône d'état remontées au-dessus de la voile ouverte (m). */
export const GLIDE_VISUAL_TAG_LIFT = 2;
/** HUD : durée d'affichage de l'indication du premier vol (s). */
export const GLIDE_HINT_TIME = 3;
/** HUD : durée du titre « PARACHUTE DORÉ ! » à l'ouverture (s). */
export const GLIDE_TITLE_TIME = 1;

// ───────────────────────────── Drift / mini-turbo ─────────────────────────────
/** Vitesse minimale (fraction de vmax) pour démarrer un drift. */
export const DRIFT_MIN_SPEED_FRAC = 0.4;
/** En dessous de cette fraction de vmax, le drift s'annule (sans boost). */
export const DRIFT_CANCEL_SPEED_FRAC = 0.25;
/** Seuil |steer| pour choisir une direction de drift. */
export const DRIFT_STEER_THRESHOLD = 0.3;
/** Lacet de base pendant un drift (rad/s), sans braquage (playtest v0.1 : 1.55 → 0.85, on tient un drift dans une vraie courbe). */
export const DRIFT_TURN_BASE = 0.85;
/** Lacet ajouté/retiré par le braquage pendant un drift (rad/s) : intérieur 1.4 (épingle), extérieur 0.3 (quasi droit). */
export const DRIFT_TURN_RANGE = 0.55;
/** Angle de dérapage visuel moyen (rad) ≈ 23° (playtest : 0.52 → 0.40, moins glissant). */
export const DRIFT_VISUAL_ANGLE = 0.4;
/** Variation de l'angle visuel selon le braquage (rad). */
export const DRIFT_VISUAL_ANGLE_RANGE = 0.09;
/** Charge de mini-turbo : vitesse de base (charge-secondes par seconde). */
export const DRIFT_CHARGE_RATE = 1.0;
/** Bonus de vitesse de charge en braquant vers l'intérieur (×1.5 à fond). */
export const DRIFT_CHARGE_STEER_BONUS = 0.5;
/** Malus de charge en braquant vers l'extérieur (×0.7 à fond, playtest v0.1 : ne bloque plus la charge). */
export const DRIFT_CHARGE_OUTWARD_MALUS = 0.3;
/** Multiplicateur de charge hors piste (playtest v0.1 : 0 → 0.5, mordre l'herbe ne fige plus la jauge). */
export const DRIFT_CHARGE_OFFROAD_MULT = 0.5;
/** Seuils de charge (s) : niveau 1 bleu, 2 orange, 3 violet (valeurs RESEARCH.md). */
export const DRIFT_LEVEL1 = 0.6;
export const DRIFT_LEVEL2 = 1.3;
export const DRIFT_LEVEL3 = 2.1;
/** Durée du mini-turbo par niveau (s), index = niveau. */
export const MINITURBO_DURATION: readonly number[] = [0, 0.5, 1.0, 1.6];
/** Multiplicateur de vmax du mini-turbo par niveau. */
export const MINITURBO_MULT: readonly number[] = [1, 1.3, 1.35, 1.4];

// ───────────────────────────── Figures ─────────────────────────────
/** Durée d'une figure (s). */
export const TRICK_DURATION = 0.36;
/** La figure suivante n'est acceptée qu'une fois la précédente à ≥ 80 %. */
export const TRICK_CHAIN_WINDOW = 0.8;
/** Atterrissage parfait : dernière figure finie au plus 0.15 s avant le contact… */
export const TRICK_PERFECT_WINDOW = 0.15;
/** …donne +0.25 s de boost d'atterrissage. */
export const TRICK_PERFECT_BONUS = 0.25;
/** Nombre max de figures par saut. */
export const TRICK_MAX_CHAIN = 3;
/** Boost d'atterrissage : durée de base (s) après 1 figure. */
export const LANDING_BOOST_BASE = 0.6;
/** Durée ajoutée par figure supplémentaire (s). */
export const LANDING_BOOST_PER_EXTRA = 0.25;
/** Multiplicateur de vmax du boost d'atterrissage. */
export const LANDING_BOOST_MULT = 1.32;
/** Atterrissage raté (figure non finie) : multiplicateur de vitesse. */
export const TRICK_FAIL_SPEED_MULT = 0.8;
/** Durée du wobble visuel après un atterrissage raté (s). */
export const TRICK_FAIL_WOBBLE = 0.6;
/** Multiplicateur de braquage pendant le wobble. */
export const TRICK_FAIL_STEER_MULT = 0.4;

// ───────────────────────────── Murs ─────────────────────────────
/** Rayon de collision du kart (m). */
export const KART_RADIUS = 0.9;
/** Un vrai choc (≥ WALL_HIT_MIN_NORMAL_SPEED) annule le drift et sa charge (DESIGN §3.2). */
/** Perte de vitesse lors d'un choc contre un mur (fraction conservée). */
export const WALL_SPEED_KEEP = 0.7;
/** Vitesse normale minimale (m/s) pour considérer un vrai choc (sinon simple frottement). */
export const WALL_HIT_MIN_NORMAL_SPEED = 1.5;
/** Vitesse (rad/s, × part du cap dirigée dans le mur) à laquelle le nez est réorienté le long du mur. */
export const WALL_DEFLECT_RATE = 3;

// ───────────────────────────── Visuel kart ─────────────────────────────
/** Vitesse d'alignement du kart sur la normale du sol (1/s). */
export const VISUAL_ALIGN_RATE = 10;
/** Rayon des roues (m), pour la rotation visuelle. */
export const WHEEL_RADIUS = 0.32;

// Kart et pilote vivants (DESIGN §3.9, `src/render/KartMotion.ts`) : à l'image seulement, aucun effet sur la course.
/** Moyenne glissante d'où viennent les accélérations (1/s) ; fondu entre deux niveaux de détail (1/s). */
export const MOTION_FILTER_RATE = 9;
export const MOTION_FADE_RATE = 5;
/** Écart par point de poids autour de 3 : amplitude, vivacité (léger = plus ample et plus vif). */
export const MOTION_WEIGHT_AMP = 0.08;
export const MOTION_WEIGHT_RATE = 0.09;
/** « Mouvements réduits » : part des amplitudes gardée. */
export const MOTION_REDUCED = 0.2;
/** Au-delà de cette distance à la caméra (m) : roulis seul. */
export const MOTION_FAR = 45;
/** Déplacement en une image (m) au-delà duquel le kart a été replacé. */
export const MOTION_TELEPORT = 6;
/** Ressorts (pulsation rad/s, amortissement) : caisse, hauteur (un seul rebond visible), pilote. */
export const MOTION_BODY_OMEGA = 13;
export const MOTION_BODY_ZETA = 0.6;
export const MOTION_HEAVE_OMEGA = 17;
export const MOTION_HEAVE_ZETA = 0.38;
export const MOTION_DRIVER_OMEGA = 15;
export const MOTION_DRIVER_ZETA = 0.6;
/** Roulis de la caisse vers l'extérieur (rad par m/s², plafond en virage, ajout au drift, limite). */
export const MOTION_ROLL_PER_ACC = 0.0032;
export const MOTION_ROLL_TURN = 0.075;
export const MOTION_ROLL_DRIFT = 0.035;
export const MOTION_ROLL_LIMIT = 0.14;
/** Tangage (rad par m/s², plafond, cabré tenu pendant un turbo, limites nez en haut et en bas). */
export const MOTION_PITCH_PER_ACC = 0.0028;
export const MOTION_PITCH_ACC = 0.07;
export const MOTION_PITCH_BOOST = 0.03;
export const MOTION_PITCH_UP_LIMIT = 0.13;
export const MOTION_PITCH_DOWN_LIMIT = 0.09;
/** Hauteur de la caisse sur ses roues (m) : roues pendantes en l'air, limites. */
export const MOTION_HEAVE_AIR = 0.03;
export const MOTION_HEAVE_DOWN_LIMIT = 0.12;
export const MOTION_HEAVE_UP_LIMIT = 0.07;
/** Garde au sol toujours conservée par la caisse (m) et hauteur de son axe de roulis. */
export const MOTION_CLEARANCE = 0.05;
export const MOTION_AXIS_Y = 0.32;
/** Buste vers l'intérieur du virage (rad par m/s², plafond, ajout au drift, limite). */
export const MOTION_LEAN_PER_ACC = 0.0065;
export const MOTION_LEAN_TURN = 0.15;
export const MOTION_LEAN_DRIFT = 0.05;
export const MOTION_LEAN_LIMIT = 0.24;
/** Buste d'avant en arrière (rad par m/s², plafond, redressé de joie, limite). */
export const MOTION_NOD_PER_ACC = 0.0025;
export const MOTION_NOD_ACC = 0.06;
export const MOTION_NOD_CHEER = 0.07;
export const MOTION_NOD_LIMIT = 0.12;
/** Pilote soulevé du siège : impulsion (m/s) et hauteur maximale (m). */
export const MOTION_HOP_KICK = 1.3;
export const MOTION_HOP_LIMIT = 0.09;
/** Part des accélérations gardée en l'air. */
export const MOTION_AIR_SHARE = 0.4;
/** Atterrissage : chute ignorée (m/s), impulsion de la caisse et du pilote par m/s de chute, plafond (m/s), attente du contact affiché (s). */
export const MOTION_LAND_MIN = 1.5;
export const MOTION_LAND_KICK = 0.22;
export const MOTION_LAND_KICK_MAX = 2.6;
export const MOTION_LAND_HOP = 0.13;
export const MOTION_LAND_WAIT = 0.25;
/** Turbo : hausse du temps de boost qui compte comme un départ (s), impulsion du cabré (rad/s), écart entre deux impulsions (s). */
export const MOTION_BOOST_RISE = 0.15;
export const MOTION_BOOST_KICK = 1.1;
export const MOTION_KICK_GAP = 0.4;
/** Choc : freinage brutal reconnu (m/s²), impulsion de la caisse (m/s). */
export const MOTION_SHOCK_ACC = 50;
export const MOTION_SHOCK_KICK = 1;
/** Joie : durée après une figure réussie et à l'arrivée sur le podium (s), écart entre deux petits sauts (s). */
export const MOTION_CHEER_TRICK = 0.7;
export const MOTION_CHEER_WIN = 3;
export const MOTION_CHEER_GAP = 0.42;
/** Tête : tangage et roulis (rad par m/s²), limite (rad). */
export const MOTION_HEAD_PITCH_PER_ACC = 0.01;
export const MOTION_HEAD_ROLL_PER_ACC = 0.005;
export const MOTION_HEAD_LIMIT = 0.3;
/** Roues avant : braquage plein, contre-braquage au drift et part du volant (rad), lissage (1/s). */
export const MOTION_STEER = 0.45;
export const MOTION_STEER_DRIFT = 0.3;
export const MOTION_STEER_DRIFT_RANGE = 0.15;
export const MOTION_STEER_RATE = 18;

// ───────────────────────────── Caméra ─────────────────────────────
export const CAMERA_DISTANCE = 6.2;
export const CAMERA_HEIGHT = 2.6;
/** Recul supplémentaire en l'air (m). */
export const CAMERA_AIR_EXTRA_DISTANCE = 2.2;
export const CAMERA_AIR_EXTRA_HEIGHT = 1.0;
/** Vol plané (s'ajoute aux valeurs « en l'air ») : recul, hauteur, point visé plus loin et plus bas (m), FOV (°), lissage (1/s). */
export const CAMERA_GLIDE_EXTRA_DISTANCE = 2.2;
export const CAMERA_GLIDE_EXTRA_HEIGHT = 0.6;
export const CAMERA_GLIDE_LOOK_AHEAD = 10;
export const CAMERA_GLIDE_LOOK_DOWN = 1.4;
export const CAMERA_GLIDE_FOV = 3;
export const CAMERA_GLIDE_BLEND_RATE = 3;
/** Point visé devant le kart (m). */
export const CAMERA_LOOK_AHEAD = 4;
/** Fréquence du ressort critique de la caméra (rad/s). */
export const CAMERA_SPRING_OMEGA = 9;
/** Décalage latéral pendant un drift (m). */
export const CAMERA_DRIFT_OFFSET = 1.3;
/** Roll pendant un drift (rad). */
export const CAMERA_DRIFT_ROLL = 0.06;
export const CAMERA_FOV_MIN = 70;
export const CAMERA_FOV_MAX = 85;
/** FOV ajouté au plus fort d'un boost (°), selon sa force (BOOST_FX_*), plafonné à CAMERA_FOV_CAP. */
export const CAMERA_FOV_BOOST = 6;
/** Boost : l'ouverture du champ et le recul montent vite (1/s), puis reviennent en douceur (1/s). */
export const CAMERA_BOOST_ATTACK = 9;
export const CAMERA_BOOST_RELEASE = 2.2;
/** Recul de la caméra au plus fort d'un boost (m). */
export const CAMERA_BOOST_EXTRA_DISTANCE = 0.4;
export const CAMERA_FOV_CAP = 90;
/** Shake : intensité sur choc mur / atterrissage (0..1, trauma). */
export const SHAKE_WALL = 0.55;
export const SHAKE_LANDING = 0.35;
export const SHAKE_DECAY = 2.2;
export const SHAKE_MAX_OFFSET = 0.35;

// ───────────── Caméra : occlusion par les rivaux (v0.2.2, retour PO « un kart collé derrière cache la vue ») ─────────────
/** Rayon (m) autour du segment caméra → joueur/point visé dans lequel un kart rival est considéré comme occultant. */
export const CAMERA_OCCLUSION_RADIUS = 1.7;
/** Un rival à moins de cette distance (m) de la caméra est estompé quoi qu'il arrive. */
export const CAMERA_OCCLUSION_NEAR = 3.5;
/** Opacité d'un kart occultant (0..1). */
export const CAMERA_OCCLUSION_OPACITY = 0.25;
/** Vitesse de fondu de l'opacité (1/s, lissage exponentiel). */
export const CAMERA_OCCLUSION_FADE_RATE = 12;
/** Étiquette de nom masquée si le rival est plus proche de la caméra que le joueur + cette marge (m) et à moins de TAG_DIST. */
export const CAMERA_OCCLUSION_TAG_MARGIN = 1.5;
export const CAMERA_OCCLUSION_TAG_DIST = 14;
/** « Kart collé derrière » : rival dans cette distance (m) derrière le joueur… */
export const CAMERA_OCCLUSION_TAILGATE_DIST = 6;
/** …et à moins de cet écart latéral (m) de l'axe du joueur. */
export const CAMERA_OCCLUSION_TAILGATE_LATERAL = 2.6;
/** Hauteur (m) et recul (m) ajoutés à la caméra quand un kart est collé derrière (lissés). */
export const CAMERA_OCCLUSION_EXTRA_HEIGHT = 1.1;
export const CAMERA_OCCLUSION_EXTRA_DISTANCE = 1.0;
/** Vitesse du lissage de la remontée de caméra (1/s). */
export const CAMERA_OCCLUSION_BLEND_RATE = 3;
/** Distance horizontale minimale caméra ↔ kart joueur (m) : la caméra ne rentre jamais dans le kart. */
export const CAMERA_OCCLUSION_MIN_PLAYER_DIST = 3.2;

// ───────────────────────────── Respawn / affichage ─────────────────────────────
/** Respawn (« drone de presse ») : durée de la dépose sur la spline (s). */
export const RESPAWN_TIME = 1.2;
/** Vitesse rendue au kart à la fin du respawn (fraction de vmax). */
export const RESPAWN_SPEED_FRAC = 0.4;
/** Hauteur de départ de la dépose (m). */
export const RESPAWN_DROP_HEIGHT = 3;

// ───────────────────────────── Sensation de turbo (image et son seulement) ─────────────────────────────
/** Force ressentie d'un boost : 0 jusqu'à ×MIN (pièce), 1 dès ×MAX (mini-turbo violet), entre les deux courbe d'exposant CURVE. */
export const BOOST_FX_MULT_MIN = 1.08;
export const BOOST_FX_MULT_MAX = 1.4;
export const BOOST_FX_CURVE = 2.5;
/** Lignes de vitesse : nombre au plus fort (deux côtés réunis). */
export const SPEEDLINES_COUNT = 44;
/** Jamais de ligne à moins de cette distance du centre (0 = centre, 1 = bord de l'image). */
export const SPEEDLINES_CLEAR = 0.7;
/** Même distance pour un turbo faible : lignes plus courtes, collées au bord. */
export const SPEEDLINES_INNER_WEAK = 0.86;
/** Hauteurs (−1 = bas, 1 = haut) : point de fuite, limites au bord de l'image. Rien plus bas : la route large y touche le bord. */
export const SPEEDLINES_HORIZON = 0.15;
export const SPEEDLINES_BOTTOM = -0.12;
export const SPEEDLINES_TOP = 0.95;
/** Longueur (fraction du rayon), demi-largeur (fraction de la demi-hauteur) et opacité maximale. */
export const SPEEDLINES_LENGTH = 0.16;
export const SPEEDLINES_WIDTH = 0.009;
export const SPEEDLINES_OPACITY = 0.85;
/** Passages par seconde d'une ligne au plus : sous 2, aucun clignotement. */
export const SPEEDLINES_RATE = 1.8;
/** Apparition des lignes (1/s) ; elles s'effacent sur ce délai (s) avant la fin du boost, et finissent avec lui. */
export const SPEEDLINES_ATTACK = 12;
export const SPEEDLINES_FADE_TIME = 0.25;
/** Sous cette force, rien n'est dessiné. */
export const SPEEDLINES_MIN_LEVEL = 0.03;
/** Vent d'un boost : volume du plus faible au plus fort, et ouverture du filtre au plus fort (Hz). */
export const BOOST_WIND_GAIN_MIN = 0.05;
export const BOOST_WIND_GAIN_MAX = 0.14;
export const BOOST_WIND_BRIGHT = 450;

// ═════════════════════════════ Milestone 2 ═════════════════════════════

// ───────────────────────────── Stats personnage (DESIGN §4.1) ─────────────────────────────
/** vmax ± 0.8 m/s par point d'écart à 3 (Vitesse). */
export const STAT_SPEED_STEP = 0.8;
/** ENGINE_ACCEL × (1 ± 0.12) par point d'écart à 3 (Accélération). */
export const STAT_ACCEL_STEP = 0.12;
/** TURN_RATE_* et DRIFT_TURN_* × (1 ± 0.07) par point d'écart à 3 (Maniabilité). */
export const STAT_HANDLING_STEP = 0.07;
/** Masse de collision = 1 + (Poids − 3) × 0.25. */
export const STAT_WEIGHT_STEP = 0.25;
/** Durée des effets subis × (1 − (Poids − 3) × 0.05). */
export const STAT_WEIGHT_EFFECT_STEP = 0.05;

// ───────────────────────────── Difficulté (DESIGN §6) ─────────────────────────────
/** Vitesse globale (vmax de tous les karts, joueur compris). */
export const DIFFICULTY_SPEED_MULT: Readonly<Record<'50cc' | '100cc' | '150cc' | 'elysee', number>> = {
  '50cc': 0.8,
  '100cc': 0.9,
  '150cc': 1.0,
  /** Élysée — 200cc : vitesse moteur ×1.1 pour tous (joueur compris). */
  elysee: 1.1,
};

// ───────────────────────────── Effets subis (objets, KartControl) ─────────────────────────────
/** Garde-fou : aucune culbute ne dure plus de 1.2 s (DESIGN §4.2 règles A4). */
export const SPINOUT_MAX_DURATION = 1.2;
/** Nombre de tours visuels pendant une culbute complète. */
export const SPINOUT_VISUAL_TURNS = 2;
/** Décélération pendant une culbute (m/s²) : le kart glisse jusqu'à l'arrêt partiel. */
export const SPINOUT_DECEL = 12;
/** Glissade (Tract) : part du braquage conservée. */
export const SLIP_STEER_MULT = 0.25;
/** Glissade : amplitude du lacet parasite (rad/s). */
export const SLIP_WOBBLE_RATE = 2.2;
/** Glissade : multiplicateur de grip latéral. */
export const SLIP_GRIP_MULT = 0.35;

// ───────────────────────────── Fusée « Remontada » et « Immunité étoilée » (objets, règles : items/itemTuning.ts) ─────────────────────────────
/** Fusée : vitesse = vmax du kart × ce facteur (pièces et rubber-banding ignorés), accélération pour l'atteindre (m/s²). */
export const ROCKET_SPEED_MULT = 2.05;
export const ROCKET_ACCEL = 60;
/** Fusée : réactivité de la direction (1/s) ; rappel latéral (1/s, borné à ROCKET_LANE_SLOPE m par m) vers le couloir central. */
export const ROCKET_STEER_RATE = 16;
export const ROCKET_LANE_RATE = 1.6;
export const ROCKET_LANE_SLOPE = 0.4;
/** Fusée : le couloir central couvre cette part de la demi-largeur de route (deux fusées ne se superposent pas). */
export const ROCKET_LANE_FRAC = 0.4;
/** Fusée : hauteur de vol (m), lissage vertical (1/s). Un sol à plus de ROCKET_VOID_DROP m sous la ligne centrale compte comme du vide. */
export const ROCKET_HOVER = 0.7;
export const ROCKET_CLIMB_RATE = 12;
export const ROCKET_VOID_DROP = 1.5;
/** Fusée : le même rappel pendant la remise en main (colle au sol, même en descente). */
export const ROCKET_LAND_RATE = 30;
/** Fusée : écart (m) entre le repère local et la ligne centrale au-delà duquel le kart est dans un raccourci : il en suit le tracé. */
export const ROCKET_SHORTCUT_DIST = 4;
/** Fusée : durée max (s) et distance max (m) de la remise en main, vitesse rendue (× vmax). */
export const ROCKET_EXIT_TIME = 0.6;
export const ROCKET_EXIT_DIST = 20;
export const ROCKET_EXIT_SPEED_MULT = 1.12;
/** Garde-fou : la remise en main est demandée au plus tard après ce temps (s). */
export const ROCKET_TIME_LIMIT = 9;
/** Immunité étoilée : vmax × (sans effet pendant un vol plané), accélération moteur ×. */
export const STAR_SPEED_MULT = 1.3;
export const STAR_ACCEL_MULT = 1.6;

// ───────────────────────────── Cage dorée (Grosse Valise ; règles : items/suitcase.ts, DESIGN §5.5) ─────────────────────────────
/** Capture : arrêt complet du kart (s). */
export const CAGE_STOP_TIME = 0.3;
/** Hauteur affichée au-dessus de la piste (m, visuel seul : la position de course ne bouge pas) et durée de montée ou de descente (s). */
export const CAGE_LIFT = 3;
export const CAGE_LIFT_TIME = 0.5;
/** Pendant l'attente, le kart est ramené sur la chaussée, face à la piste : lissage (1/s), marge au bord (m), écart au tracé dans un raccourci (m). */
export const CAGE_PLACE_RATE = 5;
export const CAGE_EDGE_MARGIN = 1.5;
export const CAGE_SHORTCUT_LATERAL = 1;
/** Sortie : vitesse rendue (× vmax), puis protection (s) sans choc ni objet subi. */
export const CAGE_EXIT_SPEED_FRAC = 0.6;
export const CAGE_PROTECT_TIME = 1.5;
/** Un kart sorti de cage ne peut pas y retourner pendant ce temps (s). */
export const CAGE_COOLDOWN = 20;
/** Karts en cage au même endroit : reposés à cette distance au moins (m) ; places essayées de part et d'autre, tous les CAGE_EXIT_STEP m. */
export const CAGE_EXIT_GAP = 2.6;
export const CAGE_EXIT_STEP = 0.65;
export const CAGE_EXIT_TRIES = 24;
/** Opacité du kart pendant la protection de sortie. */
export const CAGE_PROTECT_OPACITY = 0.6;

// ───────────────────────────── Collisions kart-kart (M2.7) ─────────────────────────────
/** Rayon de la sphère de collision kart-kart (m). */
export const KART_COLLISION_RADIUS = KART_RADIUS;
/** Écart vertical max (m) pour que deux karts se touchent (sinon l'un passe au-dessus). */
export const KART_COLLISION_MAX_DY = 1.2;
/** Coefficient de rebond (0 = mou, 1 = élastique). */
export const KART_BUMP_RESTITUTION = 0.35;
/** Vitesse d'impact (m/s, composante normale) au-delà de laquelle on perd un peu de vitesse. */
export const KART_BUMP_MIN_SPEED = 2;
/** Fraction de vitesse conservée sur un choc franc (perte modérée). */
export const KART_BUMP_SPEED_KEEP = 0.92;
/** Petit rebond latéral ajouté (m/s) pour décoller les karts. */
export const KART_BUMP_PUSH = 1.2;
/** Shake caméra quand le joueur est bousculé. */
export const SHAKE_BUMP = 0.25;

// ───────────────────────────── Hors-limites / respawn auto (DESIGN §6) ─────────────────────────────
/** Respawn si le kart tombe à plus de 8 m sous le dernier sol touché. */
export const OOB_FALL_DEPTH = 8;
/** Respawn si bloqué contre un mur pendant 3 s… */
export const OOB_STUCK_TIME = 3;
/** Distance au mur (m) en deçà de laquelle le kart est considéré « contre le mur ». */
export const OOB_WALL_TOUCH = 0.05;
/** …à moins de 3 m/s. */
export const OOB_STUCK_SPEED = 3;

// ───────────────────────────── Route sans barrière : chutes (DESIGN §20, src/core/falls.ts ; circuits à `TrackData.fall` seulement) ─────────────────────────────
/** Profondeur (m) sous le bord de la route à partir de laquelle la chute est définitive. */
export const FALL_COMMIT_DEPTH = 1.2;
/** Profondeur (m) où l'image commence à se voiler ; la caméra ne descend pas plus bas. */
export const FALL_VEIL_DEPTH = 2.5;
/** Chute visible au plus (s) avant le voile, puis montée et descente du voile (s). */
export const FALL_SEEN_TIME = 0.7;
export const FALL_VEIL_IN = 0.25;
export const FALL_VEIL_OUT = 0.5;
/** De la chute au retour des commandes (s), dépose comprise : au départ, et à un drapeau. */
export const FALL_RETURN_TIME = 2.5;
export const FALL_FLAG_TIME = 1.8;
/** Protection après le retour des commandes (s) : ni collision, ni objet subi. */
export const FALL_PROTECT_TIME = 3;
/** Opacité fixe du kart protégé (aucun clignotement). */
export const FALL_GHOST_OPACITY = 0.6;
/** Retour au départ : distance après la ligne (m). */
export const FALL_START_OFFSET = 6;
/** Files de dépose (m, écart au centre), croissantes ; resserrées pour rester à FALL_LANE_MARGIN m du bord. */
export const FALL_LANES: readonly number[] = [-4.5, -1.5, 1.5, 4.5];
export const FALL_LANE_MARGIN = 3;
/** Un drapeau se valide au sol jusqu'à cette distance (m) après lui : un petit saut de drift ne le fait pas manquer. */
export const FALL_FLAG_ZONE = 12;
/** Durée (s) du message du premier drapeau, qui explique la règle. */
export const FALL_FLAG_HELP_TIME = 3;
/** Chute imputée à un autre s'il a poussé ou touché le kart moins de ce temps (s) avant. */
export const FALL_BLAME_TIME = 1.5;
/** Retours au départ par course, au plus : joueur, puis bot. Ensuite, dernier drapeau. */
export const FALL_STRICT_MAX = 3;
export const FALL_STRICT_MAX_BOT = 1;
/** Pièces perdues au plus par chute. */
export const FALL_COINS_LOST = 3;
/** Fermeture de la course (s) après l'arrivée du dernier bot, et durée du compte à rebours affiché (s). */
export const FALL_RACE_CLOSE = 120;
export const FALL_CLOSE_WARNING = 30;
/** Demi-largeur (m) à partir de laquelle la route est « étroite », et part de la poussée latérale des chocs entre karts qui y reste. */
export const NARROW_HALF_WIDTH = 4.5;
export const NARROW_BUMP_MULT = 0.5;

// ───────────────────────────── Raccourcis fous (DESIGN §7.0.2, src/core/hardShortcuts.ts) ─────────────────────────────
/** Demi-largeur (m) de la ligne où le centre du kart doit rester. */
export const HARD_LINE_HALF = 2.2;
/** Trou : profondeur du fond (m), et durée de la chute au retour des commandes (s), dépose comprise. */
export const HARD_HOLE_DEPTH = 6;
export const HARD_HOLE_TIME = 1.8;
/** Tremplin d'un trou : longueur, hauteur (m) et élan (m/s ; divisé par la cylindrée : même portée partout). */
export const HARD_RAMP_LENGTH = 5;
export const HARD_RAMP_HEIGHT = 0.8;
export const HARD_RAMP_UP = 11;
/** Piège : part de la vitesse maximale, freinage à l'entrée dans la matière (m/s²), tolérance hors ligne (s). */
export const HARD_TRAP_SPEED = 0.2;
export const HARD_TRAP_DECEL = 60;
export const HARD_TRAP_GRACE = 0.35;
/** Piège : enlisement, puis remise en piste (s, au moins RESPAWN_TIME). */
export const HARD_TRAP_TIME = 0.8;
export const HARD_TRAP_RETURN = 1.2;
/** Autre règle possible : `true` = on traverse le piège au ralenti, sans remise en piste. */
export const HARD_TRAP_THROUGH = false;
/** Dépose avant l'entrée (m), et écart entre deux files de dépose (m). */
export const HARD_RETURN_BACK = 25;
export const HARD_RETURN_LANE = 3;
/** Garde-fou : plus longtemps dans le couloir (s) que le trajet à HARD_SLOWEST m/s, plus cette marge = raté. */
export const HARD_MAX_TIME = 3;
export const HARD_SLOWEST = 18;
/** Bornes vérifiées par les tests : temps gagné, temps perdu (s). */
export const HARD_GAIN_MIN = 2.5;
export const HARD_GAIN_MAX = 3.5;
export const HARD_LOSS_MIN = 4;
export const HARD_LOSS_MAX = 6.5;
/** Durée du message (s). */
/** En ligne : fermés (entrée barrée) tant qu'un essai à deux machines n'a pas été fait. */
export const HARD_ONLINE = false;
export const HARD_POPUP_TIME = 1.2;

// ───────────────────────────── Course (DESIGN §6) ─────────────────────────────
export const RACE_LAPS = 3;
/** Karts d'une course normale : les bots complètent jusqu'à ce nombre, jamais au-delà. */
export const RACE_RACERS = 8;
/** Karts au plus, atteints seulement s'il y a plus de RACE_RACERS humains (salon en ligne) ou par les tests. Places de grille par circuit. */
export const RACE_MAX_RACERS = 12;
/** Portes réparties uniformément si `track.checkpoints` est absent. */
export const DEFAULT_CHECKPOINT_COUNT = 12;
/** Anti-triche : un saut de t (fraction de tour) plus grand en un pas ne franchit aucune porte. */
export const CHECKPOINT_MAX_STEP_T = 0.1;
/** Grille de repli (si `track.gridSlots` absent) : écart entre colonnes / rangs, recul de la 2e colonne (m). */
export const GRID_COLUMN_SPACING = 4;
export const GRID_ROW_SPACING = 6;
export const GRID_COLUMN_STAGGER = 3;
/** Durée d'un feu du compte à rebours (s) ; 3 feux puis vert. */
export const COUNTDOWN_STEP = 1;
export const COUNTDOWN_LIGHTS = 3;
/** Départ turbo (A1) : accélérer (front montant) dans [−0.55 ; −0.25] s avant le vert… */
export const START_BOOST_WINDOW_MIN = -0.55;
export const START_BOOST_WINDOW_MAX = -0.25;
/** …donne un boost de 1.0 s ×1.35. */
export const START_BOOST_DURATION = 1.0;
export const START_BOOST_MULT = 1.35;
/** Accélérateur enfoncé avant −1.0 s (et maintenu au vert) ⇒ calage de 0.8 s. */
export const START_STALL_BEFORE = -1.0;
export const START_STALL_TIME = 0.8;
/** Durée (s) du verdict de départ à l'écran (« Trop tôt ! », « Départ turbo ! »…). */
export const START_COACH_TIME = 1.6;
/** Rubber-banding des bots : vmax × lerp(MAX → MIN) quand l'écart au joueur va de −RANGE à +RANGE (m). */
export const RUBBERBAND_MIN = 0.94;
export const RUBBERBAND_MAX = 1.06;
export const RUBBERBAND_RANGE = 150;
/** En 150cc, amplitude réduite à ±3 %. */
export const RUBBERBAND_150CC_AMPLITUDE = 0.03;
/**
 * v0.3 — Bornes du rubber-banding par difficulté : `max` quand le bot est ≥ RANGE derrière le joueur,
 * `min` quand il est ≥ RANGE devant. Plus d'aide aux attardés en 150cc / Élysée, jamais au-delà de RUBBERBAND_CAP.
 */
export const RUBBERBAND_BY_DIFFICULTY: Readonly<Record<'50cc' | '100cc' | '150cc' | 'elysee', { min: number; max: number }>> = {
  '50cc': { min: 0.94, max: 1.04 },
  '100cc': { min: 0.94, max: 1.06 },
  '150cc': { min: 0.97, max: 1.07 },
  elysee: { min: 0.98, max: 1.08 },
};
/**
 * Détente (50cc) seulement — peloton autour du débutant (`src/ai/packControl.ts`, docs/BOTS-PACK.md § Détente).
 * `leaders` : nombre de bots admis devant les humains ; le k-ième (k = 1 en tête) garde au plus (leaders − k + 1) ×
 * `leadGap` s d'avance sur le premier humain. Les suivants restent à `tailGap` s au moins derrière le dernier humain.
 * `calm` : lever de pied (0..1) au-delà duquel un bot n'entame plus de drift et garde son boost Coalition, sinon les
 * mini-turbos annulent l'attente. `paceDrop` / `cornerDrop` : lever de pied max en ligne droite (part de la vmax) et en virage.
 */
export interface PackLead {
  leaders: number;
  leadGap: number;
  tailGap: number;
  calm: number;
  paceDrop: number;
  cornerDrop: number;
}
export const BOT_PACK_50CC_LEAD: Readonly<PackLead> = { leaders: 3, leadGap: 0.1, tailGap: 1, calm: 0.3, paceDrop: 0.18, cornerDrop: 0.18 };
/** Plafond absolu du multiplicateur de vmax des bots (aucune vitesse surnaturelle). */
export const RUBBERBAND_CAP = 1.08;
/** Après l'arrivée du joueur : délai avant le tableau final (s) et attente max des bots (s). */
export const RESULTS_DELAY = 1.5;
export const RESULTS_MAX_WAIT = 20;
/**
 * Écrans de fin (tableau final, bilan de Bataille, scrutin, podium) : ni la conduite ni les menus ne les traversent.
 * Rien n'est validé au clavier, à la manette ni au doigt avant END_CONFIRM_DELAY s ; Espace, les boutons A/B et le
 * toucher, qui servent aussi à conduire, doivent en plus être restés au repos END_DRIVE_QUIET s avant l'appui.
 */
export const END_CONFIRM_DELAY = 1;
export const END_DRIVE_QUIET = 0.8;
/** Vitesse moyenne de repli (m/s) pour estimer le temps des bots non arrivés. */
export const RESULTS_ESTIMATE_MIN_SPEED = 12;

// ───────────────────────────── Grands Prix (DESIGN §6.1) ─────────────────────────────
/** Barème des points, de la 1re à la 8e place (15-12-10-8-6-4-2-1). */
export const GP_POINTS: readonly number[] = [15, 12, 10, 8, 6, 4, 2, 1];
/** Tours par course de Grand Prix (fixe). */
export const GP_LAPS = 3;
/** Titre « Élu au premier tour » : 1er avec au moins cet écart de points sur le 2e (9 = 3 victoires face à un 2e régulier). */
export const GP_LANDSLIDE_GAP = 9;

// ───────────────────────────── Signature (A4) ─────────────────────────────
/** Bonus de jauge : mini-turbo violet. */
export const SIGNATURE_BONUS_ULTRA = 0.1;
/** Bonus de jauge par figure réussie. */
export const SIGNATURE_BONUS_TRICK = 0.08;
/** Bonus de jauge quand un objet lancé touche (event 'hit' avec racerId ≠ targetId). */
export const SIGNATURE_BONUS_HIT = 0.05;
/** Obstacles mobiles (M3) : écart vertical max pour une collision kart-cylindre (m). */
export const OBSTACLE_MAX_DY = 3;

// ───────────────────────────── Répliques (DESIGN §4.4) ─────────────────────────────
/** Durée d'affichage (s) de la bulle BD d'une réplique (signature, dépassement pour le podium, arrivée). */
export const CATCHPHRASE_BUBBLE_TIME = 1.5;

// ───────────────────────────── Pièces « 1 € RF » (DESIGN §Pièces, src/coins) ─────────────────────────────
/** Pièces max portées par un kart. */
export const COIN_MAX = 10;
/** Bonus de vmax par pièce portée (+1 % chacune, multiplicateur `Kart.coinSpeedMult`). */
export const COIN_SPEED_PER_COIN = 0.01;
/** Mini-boost au ramassage : durée (s) et multiplicateur de vmax. */
export const COIN_PICKUP_BOOST_TIME = 0.15;
export const COIN_PICKUP_BOOST_MULT = 1.08;
/** Pièces perdues quand le kart est touché / culbuté / glisse (applySpinout / applySlip). */
export const COIN_LOSS_HIT = 3;
/** Pièces perdues sur un choc de mur fort (vitesse normale ≥ COIN_WALL_LOSS_MIN_SPEED m/s). */
export const COIN_LOSS_WALL = 1;
export const COIN_WALL_LOSS_MIN_SPEED = 6;
/** Pièces éjectées : délai avant d'être ramassables (s), durée de vie au sol (s), vitesses d'éjection (m/s). */
export const COIN_DROP_PICKUP_DELAY = 0.8;
export const COIN_DROP_LIFETIME = 10;
export const COIN_DROP_SPEED_H = 4.5;
export const COIN_DROP_SPEED_UP = 6;
/** Taille du pool de pièces éjectées (partagé par tous les karts). */
export const COIN_DROP_POOL = 48;
/** Réapparition d'une pièce de circuit ramassée (s). */
export const COIN_RESPAWN_TIME = 12;
/** Rayon de ramassage horizontal (m) et tolérance verticale (m) autour du centre du kart. */
export const COIN_PICKUP_RADIUS = 1.6;
export const COIN_PICKUP_HEIGHT = 1.8;
/** Hauteur du centre d'une pièce au-dessus du sol (m). */
export const COIN_HEIGHT = 0.8;
/** Placement : pièces par groupe (4–6), espacement (m), nombre de groupes par tour (cible / bornes). */
export const COIN_GROUP_MIN = 4;
export const COIN_GROUP_MAX = 6;
export const COIN_SPACING = 2.6;
export const COIN_GROUPS_TARGET = 12;
export const COIN_GROUPS_MIN = 10;
export const COIN_GROUPS_MAX = 14;
/** Écart minimal entre deux groupes le long du tracé (m) et zone vide autour de la ligne de départ (m). */
export const COIN_GROUP_MIN_GAP = 28;
export const COIN_START_CLEAR = 30;
/** Distance minimale (m, horizontale) entre une pièce et une boîte à objets. */
export const COIN_ITEMBOX_CLEARANCE = 4;
/** Virage serré : courbure ≥ 1/COIN_TIGHT_RADIUS ; pièces décalées vers l'intérieur à cette fraction de la demi-largeur de route. */
export const COIN_TIGHT_RADIUS = 45;
export const COIN_INSIDE_FRAC = 0.55;
/** Écart minimal entre un groupe « virage » et les autres groupes : fraction de la longueur du tour (répartit les apex). */
export const COIN_CORNER_GAP_FRAC = 1 / 18;
/** Tremplins : vitesse horizontale supposée au décollage (fraction de MAX_SPEED) pour poser l'arc de pièces. */
export const COIN_RAMP_SPEED_FRAC = 0.85;
/** Route sans barrière (`TrackData.halfWidthAt`) : pièces seulement où la demi-largeur atteint ce seuil, et à cette distance du vide (m). */
export const COIN_VOID_MIN_HALF = 5.9;
export const COIN_VOID_MARGIN = 1.5;

// Péage « La douane du canal » (Paris, DESIGN §7.6.1)
/** Prix du passage (pièces). */
export const TOLL_PRICE = 5;
/** Kart arrosé : durée de l'arrêt (s, modulée par le poids), part de vitesse gardée au choc, part de vmax pendant l'arrêt (jamais 0). */
export const TOLL_SPRAY_TIME = 0.8;
export const TOLL_SPRAY_KEEP = 0.15;
export const TOLL_SPRAY_SLOW = 0.04;
/** Après un paiement ou un arrosage, le péagiste ignore ce kart (s) ; le passage qui suit un arrosage est offert de toute façon. */
export const TOLL_IMMUNITY_TIME = 8;
/** Avance max (m) en un pas pour compter un passage : au-delà, c'est un replacement ou un échange de places. */
export const TOLL_STEP_MAX = 3;
/** Fût entre la voie payante et le passage libre : rayon (m). */
export const TOLL_DRUM_RADIUS = 0.6;
/** Passage libre : largeur (m) laissée entre le fût et la barrière baissée (un kart fait 1,8 m), rayon (m) de la barrière. */
export const TOLL_GATE_WIDTH = 3.3;
export const TOLL_BAR_RADIUS = 0.5;
/** Biais de la barrière (m de recul par m vers le mur) : elle ramène vers l'ouverture au lieu d'arrêter net. */
export const TOLL_BAR_SLANT = 1;
/** Second fût, en travers de la sortie du passage libre : distance (m) après le portique et écart (m) au milieu de l'ouverture. */
export const TOLL_BLOCK_AFTER = 9;
export const TOLL_BLOCK_OFFSET = -0.5;

/* ───────────────────────── Multijoueur en ligne (DESIGN §12.2, src/net) ───────────────────────── */
/**
 * Version du protocole réseau (annoncée dans `hello`, l'état du salon et la liste publique). v2 : INPUT multi-karts
 * (2 joueurs sur un même poste). Un pair d'une autre version est refusé avec « rechargez la page ».
 * v3 : vol plané (bits F_GLIDE* et octets réservés du SNAPSHOT, physique différente).
 * v4 : fusée et étoile (bits F_ROCKET / F_STAR, deux codes d'objets de plus).
 * v5 : pouvoirs de src/items/powers (événement `signature` avec `fx`) : un invité plus ancien ne verrait ni piquet ni fondue.
 * v6 : adversaires tirés au sort avec la graine de la course : un invité plus ancien afficherait d'autres bots.
 * v7 : six pilotes de plus (Hollande, Poutou, Boutin, Lassalle, Cheminade, Washington) et leurs pouvoirs.
 * v8 : six pilotes de plus (Royal, Sarkozy, Bayrou, Pécresse, Hamon, Dupont-Aignan) et leurs pouvoirs.
 * v9 : deux pilotes de plus (Tondelier, Joly) et leurs pouvoirs ; un invité plus ancien garderait un boost coupé par la Sobriété.
 * v10 : mode Coalitions (mode du salon, camp de chaque place, camps et bots dans `start`, rangs dans `results`).
 * v11 : pause commune (messages `pause` et `pauseNo`) : un invité plus ancien roulerait pendant que les autres sont figés.
 * v12 : six pilotes de plus (Bové, Besancenot, Laguiller, Copé, Hue, Taubira) et leurs pouvoirs ; un invité plus ancien ne copierait pas les qualités de La Mutation.
 * v13 : deux pilotes de plus (Durif, Jean-Marie Le Pen) et leurs pouvoirs ; un invité plus ancien ne verrait pas la Vague de paix retenir ses objets.
 * v14 : variante « Braderie » de Lille ; un invité plus ancien ne connaît pas ce circuit et ne ralentirait pas dans les tas.
 * v15 : variante « Hafengeburtstag » de Hambourg (visuelle) ; un invité plus ancien ne connaît pas ce circuit.
 * v16 : variante « Fête des conscrits » de Monistrol ; un invité plus ancien ne connaît pas ce circuit et traverserait les chars roulants.
 * v17 : salon jusqu'à 12 joueurs (12 karts, 56 objets par instantané) ; un invité plus ancien ne lirait pas ces instantanés.
 * v18 : variante « Carnaval » de Venise ; un invité plus ancien ne connaît pas ce circuit et ne ralentirait pas dans les tas de confettis.
 * v19 : variante « Nuit de Noël » de La Chambre ; un invité plus ancien ne connaît pas ce circuit et traverserait les cadeaux.
 * v20 : réservée (autre lot en cours, jamais utilisée ici).
 * v21 : six pilotes de plus (Coluche, Balladur, de Gaulle, Chirac, Giscard, Mitterrand) et leurs pouvoirs ; un invité plus ancien ne verrait ni le drift interdit, ni la vitesse plafonnée.
 * v22 : Grosse Valise et cage dorée (état et temps restant dans l'instantané, événement `cage`) ; un invité plus ancien verrait un kart immobile sans raison.
 * v23 : Révolution (état « cage annoncée », événement `cage` à 2) ; un invité plus ancien ne verrait ni l'objet ni l'annonce.
 * v24 : variante « Couronnement » de Londres ; un invité plus ancien ne connaît pas ce circuit et ne glisserait pas dans le thé.
 * v25 : circuit « Stadtpark » de Hambourg et façades de Caventou ; un invité plus ancien ne connaît pas ce circuit.
 * v26 : variantes « Sortie d'école » de Caventou et « Course d'anciennes » du Stadtpark ; un invité plus ancien ne les connaît pas.
 * v27 : variantes « La sardine a bouché le port » de Marseille et « Rome antique » ; même raison.
 * v28 : variantes « Tapis de fleurs » de Bruxelles, « Le dessert » du Repas présidentiel et « Nuit de 1989 » de Berlin ; même raison.
 * v29 : objet « Coup d'État » (nouvel objet et événement `coup`).
 * v30 : un pilote de plus (Trump) et son pouvoir ; un invité plus ancien ne verrait ni les pièces payées, ni les bons adversaires.
 * v31 : objet « Veste Retournée » (nouvel objet, camps modifiables en course : `ev.team`, message `camps`, camps des résultats).
 * v32 : péage « La douane du canal » de Paris (événement `toll`, fût entre les deux voies) ; un invité plus ancien s'arrêterait sans raison.
 * v33 : visuels des premiers pouvoirs chez l'invité (place de la barrière et de la terrasse dans l'événement `signature`) ; un invité plus ancien ne les verrait pas.
 * v34 : barrière et second fût du passage libre de la douane ; un invité plus ancien passerait au travers.
 * v35 : la partie survit au départ de l'hôte (élection d'un invité : `heir`, `heirOk`, `hostHere`, `over`, `bye`, `newHost` ; `e` et `slots` dans l'état du salon).
 * v36 : boucle ouest de Hambourg Parc Planétarium (tracé, longueur et abscisses changés) ; un invité plus ancien roulerait sur un autre circuit.
 * v37 : Caventou agrandi (tracé, longueur et abscisses changés) ; un invité plus ancien roulerait sur un autre circuit.
 * v39 : Hambourg Parc Planétarium sur un nouveau tracé (longueur et abscisses changées).
 * v40 : Caventou, école, voie ferrée et raccourci refaits (tracé, longueur et abscisses changés).
 * v41 : Caventou, turbo retiré devant la maison à la fresque ; un invité plus ancien le prendrait encore.
 * v42 : Caventou, chantier de la voie ferrée (obstacles, tremplins, turbos, pièces) ; un invité plus ancien roulerait à travers.
 * v43 : variante « Tempête au sommet » des Marches du pouvoir (vent, sol mouillé, tartes et farine) ; un invité plus ancien roulerait au sec.
 * v44 : nouveau circuit « Nuit au Lou-vroum » ; un invité plus ancien ne l'a pas.
 * v45 : nouveau circuit « Le Grand Stade » ; un invité plus ancien ne l'a pas.
 * v47 : mode « Soir de concert » du Grand Stade (vagues de basses) ; un invité plus ancien ne le connaît pas.
 * v48 : mode « Vernissage » du musée ; un invité plus ancien ne le connaît pas.
 * v49 : mode « Acqua alta » de Venise (eau et passerelles) ; un invité plus ancien ne le connaît pas.
 * v50 : nouveau circuit « Saint-Quentin » ; un invité plus ancien ne peut pas le charger.
 * v51 : nouveau circuit « Sainte-Foy-lès-Lyon » ; un invité plus ancien ne peut pas le charger.
 * v52 : nouveau tracé de « Sainte-Foy-lès-Lyon » (terrain de sport, rue droite) ; un invité plus ancien roulerait ailleurs.
 * v53 : raccourci du bois à « Sainte-Foy-lès-Lyon » ; un invité plus ancien y verrait des karts traverser le décor.
 * v54 : éboulis solides dans ce raccourci ; un invité plus ancien passerait à travers.
 * À augmenter aussi quand la liste des pilotes change (chaque poste refait le tirage dans sa propre liste).
 */
export const NET_PROTOCOL_VERSION = 54;
/**
 * Sobriété chez un invité : pendant ce délai (s) après une coupure, un boost annoncé par l'hôte est ignoré (instantané
 * parti avant elle). Un boost lancé par l'invité lui-même (mini-turbo, pad…) n'est pas concerné.
 */
export const NET_BOOST_CUT_GRACE = 0.25;
/** Quantification du temps de vol plané (s) dans un SNAPSHOT (1 octet). */
export const NET_GLIDE_TIME_QUANT = 0.02;
/**
 * Espace de noms des rooms (`elysee-kart/v<N>/<CODE>`), volontairement FIGÉ à 1 : deux versions du protocole se
 * rencontrent dans la même room et peuvent ainsi s'afficher un message clair (au lieu d'un salon introuvable).
 */
export const NET_ROOM_NAMESPACE = 1;
/** Joueurs (karts) max sur un même poste en ligne (écran partagé J1 + J2). */
export const NET_LOCAL_PLAYERS_MAX = 2;
/** Longueur du code de salon (lettres sans I ni O). */
export const NET_ROOM_CODE_LEN = 5;
export const NET_ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
/**
 * Humains max dans un salon (hôte compris), au plus RACE_MAX_RACERS ; moins si l'hôte est un téléphone, qui calcule la course
 * et l'envoie à tous. Coalitions : RACE_RACERS au plus. Limite d'un salon : `roomLimit` (`src/net/seats.ts`).
 */
export const NET_MAX_HUMANS = 12;
export const NET_MAX_HUMANS_MOBILE_HOST = 8;
/** Pseudo : longueur max. */
export const NET_NAME_MAX = 16;
/** Tick réseau = NET_TICK_STEPS pas de physique (2 × 1/120 s = 60 Hz). */
export const NET_TICK_STEPS = 2;
/** Inputs récents répétés dans chaque paquet client → hôte (redondance contre les pertes). */
export const NET_INPUT_REDUNDANCY = 4;
/** L'hôte répète le dernier input reçu au plus NET_INPUT_HOLD s, puis input neutre. */
export const NET_INPUT_HOLD = 0.25;
/** File d'inputs côté hôte au-delà de laquelle on rattrape (ticks). */
export const NET_INPUT_QUEUE_MAX = 12;
/** Tampon d'entrées resté au-dessus de NET_INPUT_SPARE ticks pendant NET_INPUT_TRIM_S s : un tick en trop est fusionné (moins de latence, sans à-coup). */
export const NET_INPUT_SPARE = 3;
export const NET_INPUT_TRIM_S = 3;
/**
 * Avance de l'invité (ticks d'entrées en réserve chez l'hôte). L'hôte la mesure sur NET_LEAD_WINDOW s et vise NET_LEAD_TARGET
 * ticks de reste dans les pires cas, hors NET_LEAD_OUTLIERS des ticks (blocages rares). À plus de NET_LEAD_SLACK ticks du but,
 * il le dit à l'invité, qui simule à peine plus vite ou plus lentement (NET_LEAD_RATE) : aucun tick sauté, aucun à-coup.
 * Réserve moyenne au plus NET_LEAD_MAX ticks (NET_RELAY_LEAD_MAX par relais).
 */
export const NET_LEAD_WINDOW = 1;
export const NET_LEAD_TARGET = 2;
export const NET_LEAD_SLACK = 1;
export const NET_LEAD_OUTLIERS = 0.03;
export const NET_LEAD_RATE = 0.03;
export const NET_LEAD_MAX = 7;
export const NET_RELAY_LEAD_MAX = 32;
/** Toutes les entrées d'un invité arrivent trop tard pendant ce temps (s) : il a perdu du temps (page figée), l'hôte se recale sur lui. */
export const NET_INPUT_RESYNC = 0.15;
/** Fréquence des snapshots (Hz) ; repli en saturation (RTT > NET_RTT_SATURATED pendant 2 s). */
export const NET_SNAPSHOT_HZ = 30;
export const NET_SNAPSHOT_HZ_LOW = 20;
export const NET_RTT_SATURATED = 250;
/** Cadence basse, par invité : après NET_SATURATED_IN s de saturation, jusqu'à NET_SATURATED_OUT s sans elle. */
export const NET_SATURATED_IN = 2;
export const NET_SATURATED_OUT = 4;
/** Octets en attente sur un canal `fast` au-delà desquels un paquet est abandonné (le suivant le remplace) : jamais de file qui s'allonge. */
export const NET_BACKLOG_MAX = 1500;
/** Quantification des positions (m) et des vitesses (m/s). */
export const NET_POS_QUANT = 0.02;
export const NET_VEL_QUANT = 0.01;
/**
 * Projectiles / pièges transmis au plus par snapshot : tous ceux que `ItemSystem` peut tenir actifs (MAX_TRAPS +
 * MAX_PROJECTILES), aucun n'est donc caché à un invité. Au pire, 12 karts : 872 octets.
 */
export const NET_MAX_PROJECTILES = 56;
/** Réconciliation : écart compté comme une correction au-dessus de NET_RECONCILE_MIN (m), replacé d'un coup au-delà de NET_SNAP_DIST. */
export const NET_RECONCILE_MIN = 0.5;
export const NET_SNAP_DIST = 3;
/** Historique de prédiction du client (ticks). */
export const NET_HISTORY_TICKS = 128;
/** Les corrections s'effacent sans palier : position et cap avec la constante de temps NET_CORRECT_TIME (s), vitesse NET_CORRECT_VEL_TIME ; écart de vitesse ignoré sous NET_RECONCILE_VEL_MIN m/s. */
export const NET_CORRECT_TIME = 0.2;
export const NET_CORRECT_VEL_TIME = 0.06;
export const NET_RECONCILE_VEL_MIN = 0.25;
/** Correction de position : elle prend de la vitesse à NET_CORRECT_ACCEL m/s² et ne dépasse pas NET_CORRECT_SPEED m/s. Choc imprévisible : rattrapé ainsi jusqu'à NET_GLIDE_DIST m au lieu d'un saut. */
export const NET_CORRECT_ACCEL = 120;
export const NET_CORRECT_SPEED = 20;
export const NET_GLIDE_DIST = 24;
/** Invité sans aucun instantané depuis NET_SILENT_COAST s (NET_RELAY_SILENT_COAST par relais) : son kart roule sans gaz, comme chez l'hôte privé de ses commandes. */
export const NET_SILENT_COAST = 1;
export const NET_RELAY_SILENT_COAST = 2;
/** Garde-fou : écart au-dessus du seuil de saut, ou impossible à mesurer, pendant NET_DIVERGE_TIME s : l'invité se recale sur l'hôte, quelle que soit la cause. */
export const NET_DIVERGE_TIME = 1.5;
/** Interpolation des karts distants : retard (s) et extrapolation max (s). */
export const NET_INTERP_DELAY = 0.1;
/** Liaison directe : ce retard suit la gigue mesurée, entre ces bornes (s). NET_INTERP_DELAY = valeur de départ. */
export const NET_INTERP_MIN = 0.06;
export const NET_INTERP_MAX = 0.3;
/** Gigue mesurée sur NET_JITTER_WINDOW s ; marge ajoutée (s). */
export const NET_JITTER_WINDOW = 4;
export const NET_JITTER_MARGIN = 0.012;
/** Kart distant prolongé à tort (paquet en retard) : l'écart s'efface avec cette constante de temps (s), sauf au-delà de NET_BLEND_MAX m. */
export const NET_BLEND_TIME = 0.25;
export const NET_BLEND_MAX = 12;
/** Kart distant poussé par un choc prédit : durée (s) en laquelle il perd l'élan reçu dans son axe, tant que l'hôte n'a pas confirmé. */
export const NET_KICK_TIME = 0.5;
/** Choc prédit : déplacement (m) au plus par pas de physique pour séparer deux karts. */
export const NET_BUMP_MOVE_MAX = 0.1;
/** Kart du joueur sur une liaison à gigue : le seuil de saut monte jusqu'à cette valeur (m). */
export const NET_SNAP_DIST_JITTER = 6;
export const NET_EXTRAPOLATE_MAX = 0.15;
/** En course directe, un kart est prolongé jusqu'à NET_STALL_AHEAD s, sur l'arc qu'il suivait : la durée d'un blocage Wi-Fi courant. */
export const NET_STALL_AHEAD = 0.25;
/**
 * Kart proche du nôtre : montré à l'instant où l'hôte jouera notre tick (chocs vus là où ils sont jugés). Entièrement sous
 * NET_NEAR_FULL m, pas du tout au-delà de NET_NEAR_FAR m, transition en NET_NEAR_TIME s ; prolongé d'au plus
 * NET_NEAR_AHEAD s. Liaison directe seulement.
 */
export const NET_NEAR_FULL = 7;
export const NET_NEAR_FAR = 20;
export const NET_NEAR_TIME = 0.8;
export const NET_NEAR_AHEAD = 0.15;
/**
 * Indicateur de lag en course (`src/net/health.ts`) : affiché après NET_LAG_SHOW_S s de gêne, retiré après NET_LAG_CLEAR_S s
 * sans. Appareil : plus de NET_LAG_FRAME_SHARE des images durent NET_LAG_FRAME_LATE × l'intervalle visé. Hôte : sa course
 * avance à moins de NET_LAG_HOST_RATE du temps réel. Réseau : latence (ms) ou gigue (s) au-delà de ces seuils.
 */
export const NET_LAG_SHOW_S = 2;
export const NET_LAG_CLEAR_S = 4;
export const NET_LAG_FRAME_LATE = 1.5;
export const NET_LAG_FRAME_SHARE = 0.2;
export const NET_LAG_HOST_RATE = 0.9;
export const NET_LAG_RTT = 220;
export const NET_LAG_RTT_RELAY = 900;
export const NET_LAG_JITTER = 0.12;
/**
 * Bilan réseau de fin de course (`src/net/report.ts`). Une seconde est gênée par l'appareil si une image dépasse NET_REPORT_FRAME ms,
 * par le réseau si rien n'arrive pendant NET_REPORT_GAP ms (relais : NET_REPORT_GAP_RELAY). Le bilan accuse une cause au-delà
 * de NET_REPORT_SHARE des secondes (2 au moins).
 */
export const NET_REPORT_FRAME = 100;
export const NET_REPORT_GAP = 120;
export const NET_REPORT_GAP_RELAY = 600;
export const NET_REPORT_SHARE = 0.05;
/** Sans paquet pendant NET_TIMEOUT s : client → bot (hôte) ; hôte → un invité prend sa suite (client). */
export const NET_TIMEOUT = 7;
/** Au-delà de ce trou (s) entre deux vérifications, c'est notre page qui était figée, pas l'autre poste. */
export const NET_STALL_MIN = 1;
/** Hôte muet mais toujours connecté (page figée) : l'invité l'attend encore NET_HOST_GRACE s après NET_TIMEOUT. Liaison coupée : aucun sursis. */
export const NET_HOST_GRACE = 20;
/**
 * Départ de l'hôte : un invité prend sa suite (`src/net/heir.ts`).
 * - NET_HEIR_ASK : une demande (« suis-je bien le suivant ? ») toutes les … s ;
 * - NET_HEIR_COLLECT : le successeur attend au plus l'accord des autres … s, puis continue sans les muets ;
 * - NET_HEIR_WAIT : un successeur qui ne se manifeste pas en … s est sauté ;
 * - NET_HOST_CONFIRM : sur la demande d'un successeur, l'hôte est tenu pour perdu après … s de silence (et pour présent s'il parle
 *   encore NET_HOST_HEARD s après la demande) ;
 * - NET_HEIR_RESUME : gel de la course chez tous avant la reprise, une fois l'accord obtenu.
 */
export const NET_HEIR_ASK = 1;
export const NET_HEIR_COLLECT = 4.5;
export const NET_HEIR_WAIT = 6;
export const NET_HOST_CONFIRM = 3;
export const NET_HOST_HEARD = 0.6;
export const NET_HEIR_RESUME = 1.5;
/** Reprise : position annoncée par un invité acceptée si elle est à portée de NET_HEIR_SPEED m/s depuis le dernier instantané (+ marge, m). */
export const NET_HEIR_SPEED = 45;
export const NET_HEIR_MARGIN = 12;
/** Reprise : l'invité repart en avance de sa latence et de ces … s, pour que ses entrées attendent déjà chez le nouvel hôte. */
export const NET_HEIR_LEAD = 0.07;
/** Deux hôtes du même salon se rencontrent : la situation doit durer … s avant que l'un s'efface. */
export const NET_RIVAL_TIME = 5;
/** Invité disparu puis revenu dans la même course : il reprend son kart au stagiaire pendant NET_RESUME_MAX s. */
export const NET_RESUME_MAX = 60;
/** Page rechargée : l'invité note un signe de vie toutes les NET_RESUME_STAMP s, puis cherche son hôte NET_RESUME_WAIT s au plus. */
export const NET_RESUME_STAMP = 5;
export const NET_RESUME_WAIT = 30;
/** L'hôte reconnaît encore la clé d'un poste parti depuis NET_SEAT_KEY_KEEP s (retour au salon ; le kart, lui, suit NET_RESUME_MAX). */
export const NET_SEAT_KEY_KEEP = 600;
/** L'hôte attend au plus NET_CITY_WAIT s les postes qui téléchargent encore la ville, puis lance la course sans eux. */
export const NET_CITY_WAIT = 20;
/** Départ synchronisé : feux lancés NET_START_DELAY s après l'ordre de l'hôte (horloge de l'hôte). */
export const NET_START_DELAY = 2;
/** Ping : période (s), seuils d'affichage (ms). */
export const NET_PING_INTERVAL = 1;
export const NET_PING_WARN = 80;
export const NET_PING_BAD = 150;
/** Signalisation : délai avant d'essayer le relais suivant (s). */
export const NET_SIGNAL_TIMEOUT = 8;
/** Liste publique des salons (annonces Nostr kind 30078) : republication toutes les NET_LOBBY_HEARTBEAT s, */
export const NET_LOBBY_HEARTBEAT = 20;
/** … expiration NIP-40 posée à +NET_LOBBY_TTL s, */
export const NET_LOBBY_TTL = 60;
/** … et une annonce plus vieille que NET_LOBBY_STALE s est ignorée par les lecteurs. */
export const NET_LOBBY_STALE = 45;
/** Nombre maximal de salons affichés dans la liste publique. */
export const NET_LOBBY_LIST_MAX = 20;
/** Fin de course en ligne : retour automatique au salon NET_RETURN_DELAY s après l'arrivée du dernier humain (DESIGN §12). */
export const NET_RETURN_DELAY = 12;
/** Émotes en ligne (anti-spam) : au plus une toutes les NET_EMOTE_GAP s, et NET_EMOTE_MAX par fenêtre de NET_EMOTE_WINDOW s. */
export const NET_EMOTE_GAP = 3;
export const NET_EMOTE_MAX = 3;
export const NET_EMOTE_WINDOW = 15;
/** TURN de secours : délai max (s) pour obtenir des identifiants TURN via l'API publique configurée. */
export const NET_TURN_FETCH_TIMEOUT = 5;

// ───────────────────────────── Écran partagé 2 joueurs (DESIGN §12, src/core/SplitScreen.ts) ─────────────────────────────
/** Ratio largeur/hauteur de la fenêtre à partir duquel on coupe gauche/droite (sinon haut/bas, défaut). */
export const SPLIT_VERTICAL_MIN_ASPECT = 2.2;
/** Multiplicateur des distances de LOD des monuments en écran partagé (< 1 = bascule plus tôt sur le modèle simple). */
export const SPLIT_LOD_SCALE = 0.6;
/** Plan lointain des caméras en écran partagé = fin du brouillard + cette marge (m). */
export const SPLIT_FAR_MARGIN = 30;
/** Au-delà de cette distance à la caméra la plus proche, plus de particules par kart en écran partagé (m). */
export const SPLIT_FX_FAR = 60;
/** Une seule shadow map, centrée sur le barycentre de J1/J2 : taille (px) et demi-côté du frustum (m) — DESIGN §12.1. */
export const SPLIT_SHADOW_MAP = 1024;
export const SPLIT_SHADOW_HALF = 40;
/** Brouillard (fin) × ce facteur en écran partagé (masque le plan lointain rapproché) — DESIGN §12.1. */
export const SPLIT_FOG_MULT = 0.75;
/** pixelRatio imposé en écran partagé — DESIGN §12.1. */
export const SPLIT_PIXEL_RATIO = 1;
/** LOD des karts par vue en écran partagé : roues masquées au-delà (m), visage masqué au-delà (m). */
export const SPLIT_KART_WHEEL_LOD_DIST = 24;
export const SPLIT_KART_FACE_LOD_DIST = 45;
/** Étiquettes de nom masquées au-delà de cette distance à la caméra de la vue (m), écran partagé. */
export const SPLIT_TAG_DIST = 45;
/** Étiquettes des HUMAINS (👤 pseudo) : visibles jusqu'à cette distance dans chaque vue (m) — retour PO « on ne voit pas les noms ». */
export const HUMAN_TAG_DIST = 160;
/** Hauteur minimale à l'écran (px CSS) d'une étiquette d'humain / de bot ou rival : l'étiquette grossit avec la distance. */
export const NAME_TAG_HUMAN_MIN_PX = 34;
export const NAME_TAG_MIN_PX = 18;
/** Agrandissement max d'une étiquette (× sa taille de base, en m) pour tenir la hauteur minimale à l'écran. */
export const NAME_TAG_MAX_SCALE = 10;
/** Étiquettes qui se recouvrent (render/tagDeclutter.ts) : retard avant de s'effacer / de revenir, puis durée des fondus (s). */
export const NAME_TAG_HIDE_DELAY = 0.1;
export const NAME_TAG_SHOW_DELAY = 0.35;
export const NAME_TAG_FADE_OUT_TIME = 0.12;
export const NAME_TAG_FADE_IN_TIME = 0.2;
/** Anti-clignotement : distance comptée × ce facteur pour celle qui a la place ; air exigé pour revenir (× sa demi-hauteur). */
export const NAME_TAG_KEEP_BONUS = 0.85;
export const NAME_TAG_SHOW_MARGIN = 0.3;
/** Case objet / roulette en écran partagé : côté = fraction de la plus petite dimension (16:9) de la vue, bornée (px CSS). */
export const SPLIT_ITEM_SLOT_FRAC = 0.2;
export const SPLIT_ITEM_SLOT_MIN = 72;
export const SPLIT_ITEM_SLOT_MAX = 112;

// ───────────────────────────── Aspiration / slipstream (A11, DESIGN §A11, src/physics/slipstream.ts) ─────────────────────────────
/** Distance max (m, horizontale) derrière le kart de tête pour être dans son aspiration. */
export const SLIPSTREAM_MAX_DIST = 14;
/** Demi-angle (rad) du cône d'aspiration autour de l'axe arrière du kart de tête (±12°). */
export const SLIPSTREAM_CONE_HALF_ANGLE = (12 * Math.PI) / 180;
/** Vitesse longitudinale minimale du suiveur, en fraction de sa vmax de base. */
export const SLIPSTREAM_MIN_SPEED_FRAC = 0.5;
/** Temps (s) de remplissage complet de la jauge d'aspiration (conditions tenues). */
export const SLIPSTREAM_FILL_TIME = 1.5;
/** Temps (s) de vidage complet de la jauge quand les conditions cessent. */
export const SLIPSTREAM_DRAIN_TIME = 0.5;
/** Multiplicateur de vmax pendant le remplissage (+3 %). */
export const SLIPSTREAM_VMAX_MULT = 1.03;
/** Mini-boost déclenché jauge pleine : durée (s) et multiplicateur (via applyBoost). */
export const SLIPSTREAM_BOOST_DURATION = 0.8;
export const SLIPSTREAM_BOOST_MULT = 1.15;
/** L'Accordéon (Giscard) : portée (m), demi-angle (±20°) et remplissage (s) de son aspiration, à la place des valeurs ci-dessus. */
export const SLIPSTREAM_WIDE_DIST = 35;
export const SLIPSTREAM_WIDE_HALF_ANGLE = (20 * Math.PI) / 180;
export const SLIPSTREAM_WIDE_FILL_TIME = 0.5;
/** Délai (s) après le mini-boost avant de pouvoir recharger la jauge. */
export const SLIPSTREAM_COOLDOWN = 2;
/** Anti-mur : écart d'abscisse curviligne toléré (m) au-delà de la distance euclidienne (piste = chemin, pas de raccourci à travers un mur). */
export const SLIPSTREAM_TRACK_SLACK = 3;
/** Anti-mur : rapport max entre écart curviligne et distance euclidienne. */
export const SLIPSTREAM_TRACK_RATIO = 1.3;
/** Caméra : FOV ajouté (°) pendant le remplissage de l'aspiration du kart suivi. */
export const CAMERA_FOV_SLIPSTREAM = 2.5;

// ───────────────────────────── Contre-la-montre & fantôme (src/ghost, DESIGN §Contre-la-montre) ─────────────────────────────
/** Tours d'un contre-la-montre. */
export const TT_LAPS = 3;
/** Nombre de « Petit Turbo de campagne » donnés au départ d'un contre-la-montre (touche Objet). */
export const TT_BOOSTS = 3;
/** Durée (s) et multiplicateur de vmax d'un « Petit Turbo de campagne » (≈ Coalition Boost). */
export const TT_BOOST_DURATION = 1.3;
export const TT_BOOST_MULT = 1.4;
/** Fréquence d'échantillonnage du fantôme (Hz). */
export const GHOST_SAMPLE_RATE = 30;
/** Durée max enregistrée (s) : au-delà, l'enregistrement s'arrête (tampons pré-alloués). */
export const GHOST_MAX_DURATION = 900;
/** Opacité du kart fantôme. */
export const GHOST_OPACITY = 0.42;
/** Teinte bleutée mélangée à la couleur d'origine des matériaux du fantôme (0..1). */
export const GHOST_TINT = 0.45;
export const GHOST_TINT_COLOR = 0x7fb8ff;
/** Taille max (caractères base64) d'un fantôme stocké en localStorage. */
export const GHOST_MAX_STORED_CHARS = 60_000;
/** Taille max (caractères) d'un fantôme partagé par lien `?ghost=`. */
export const GHOST_MAX_LINK_CHARS = 8_192;
/** Durée d'affichage (s) de l'écart intermédiaire au fantôme. */
export const GHOST_SPLIT_SHOW_TIME = 2.5;
/** Écran partagé haut/bas : ratio de référence du champ horizontal (celui du solo en 16:9) — FOV vertical réduit d'autant. */
export const SPLIT_FOV_REF_ASPECT = 16 / 9;
/** Écran partagé gauche/droite : ratio de référence du champ horizontal gardé dans une moitié étroite (FOV vertical élargi). */
export const SPLIT_V_FOV_REF_ASPECT = 1.25;
/** Écran partagé gauche/droite : FOV vertical max (deg) après élargissement (évite l'effet fish-eye). */
export const SPLIT_V_FOV_MAX = 92;

// ===========================================================================
// VARIANT_* — Variantes de circuits (ajout agent-track-artist, lues par src/track/variants)
// ===========================================================================
/** Hambourg sous la pluie : multiplicateur de grip de surface sur tout le circuit. */
export const VARIANT_RAIN_GRIP_MULT = 0.85;
/** Hambourg sous la pluie : flaques supplémentaires — grip (aquaplaning) et vmax sur la flaque (avant ×VARIANT_RAIN_GRIP_MULT). */
export const VARIANT_RAIN_PUDDLE_GRIP = 0.7;
export const VARIANT_RAIN_PUDDLE_SPEED = 0.95;
/**
 * Les Marches du pouvoir, « Tempête au sommet » (DESIGN §7.11.1). Vent : vitesse de dérive (m/s) d'une rafale pleine ; elle
 * souffle en diagonale, donc environ 0,7 fois cette valeur en travers de la route. Annonce, montée, plein vent, descente (s).
 * STORM_WIND_FULL_SPEED : en dessous de cette vitesse (m/s), la poussée baisse ; un kart arrêté n'est jamais emporté.
 */
export const STORM_WIND_SPEED = 5.2;
export const STORM_GUST_WARN = 1.2;
export const STORM_GUST_RISE = 0.7;
export const STORM_GUST_HOLD = 1.2;
export const STORM_GUST_FALL = 0.8;
export const STORM_WIND_FULL_SPEED = 8;
/** Cycle des rafales (s), nombre par cycle, force la plus faible (part de la pleine). Le cycle ne tombe pas juste avec un tour. */
export const STORM_GUST_CYCLE = 53;
export const STORM_GUSTS = 8;
export const STORM_GUST_MIN = 0.75;
/** Aucune annonce de rafale avant ce temps de course (s) : le départ se fait au calme. */
export const STORM_CALM_START = 4;
/** Abri avant le pied d'un tremplin et après la fin de son trou (m), et raccord entre abri et plein vent (m). */
export const STORM_SHELTER_BEFORE = 24;
export const STORM_SHELTER_AFTER = 12;
export const STORM_SHELTER_BLEND = 10;
/**
 * Sol mouillé : part de la rotation du kart que son élan ne suit pas (0 = comme sur le sec, 1 = il file tout droit), puis dans
 * une flaque, avec l'adhérence de la flaque (avant ×VARIANT_RAIN_GRIP_MULT). En dérapage, la glisse compte pour STORM_SLIDE_DRIFT.
 */
export const STORM_SLIDE = 0.8;
export const STORM_PUDDLE_SLIDE = 1;
export const STORM_PUDDLE_GRIP = 0.45;
export const STORM_SLIDE_DRIFT = 0.5;
/** Flaques : demi-longueur le long de la route et demi-largeur (m). */
export const STORM_PUDDLE_HALF_LENGTH = 3;
export const STORM_PUDDLE_HALF_WIDTH = 1.4;
/**
 * Jets des spectateurs : période d'une loge (s), marque au sol montrée avant l'impact (s, élan puis vol), durée pendant laquelle
 * la tarte ou la farine au sol compte encore (s), rayon (m). Touché : ralentissement (s, × vmax), rien d'autre.
 */
export const STORM_THROW_PERIOD = 4.6;
export const STORM_THROW_WINDUP = 0.7;
export const STORM_THROW_FLIGHT = 0.9;
export const STORM_THROW_LIVE = 1.5;
export const STORM_THROW_RADIUS = 1.25;
export const STORM_HIT_SLOW_TIME = 0.7;
export const STORM_HIT_SLOW_MULT = 0.85;
/** Crème ou farine sur l'écran du joueur touché (s) ; pas de second jet pendant ce temps. Au centre de l'écran, opacité jamais au-dessus de STORM_SCREEN_CENTER. */
export const STORM_SCREEN_TIME = 3;
export const STORM_SCREEN_CENTER = 0.12;
/**
 * Monistrol, « La burle » (DESIGN §7.0.0 quindecies) : vent du nord qui souffle toujours du même côté du pays, plus doux que la
 * Tempête. Dérive d'une rafale pleine (m/s) ; annonce, montée, plein vent, descente (s) ; cycle (s), rafales par cycle, force
 * la plus faible ; calme au départ (s) ; raccord entre abri et plein vent (m).
 */
export const BURLE_WIND_SPEED = 3;
export const BURLE_GUST_WARN = 1.5;
export const BURLE_GUST_RISE = 0.8;
export const BURLE_GUST_HOLD = 1.3;
export const BURLE_GUST_FALL = 1;
export const BURLE_GUST_CYCLE = 47;
export const BURLE_GUSTS = 7;
export const BURLE_GUST_MIN = 0.7;
export const BURLE_CALM_START = 5;
export const BURLE_SHELTER_BLEND = 16;
/** Neige tassée des parties ouvertes : × vmax, × adhérence, part de l'élan que la rotation n'emporte pas (cf. STORM_SLIDE). */
export const BURLE_SNOW_SPEED = 0.915;
export const BURLE_SNOW_GRIP = 0.9;
export const BURLE_SNOW_SLIDE = 0.35;
/** Plaques de verglas (ellipses) : demi-longueur le long de la route, demi-largeur (m), × adhérence, glisse. */
export const BURLE_ICE_HALF_LENGTH = 5;
export const BURLE_ICE_HALF_WIDTH = 1.9;
export const BURLE_ICE_GRIP = 0.5;
export const BURLE_ICE_SLIDE = 0.85;
/** En 50cc ou avec une aide à la conduite : part gardée du vent, de la glisse et de la perte d'adhérence. */
export const BURLE_GENTLE = 0.35;
/** Congères de la chaussée, mêmes effets que les tas de la Braderie : demi-longueur, demi-largeur (m), adhérence, délai (s) avant de se reformer. */
export const BURLE_DRIFT_HALF_LENGTH = 2.4;
export const BURLE_DRIFT_HALF_WIDTH = 1.35;
export const BURLE_DRIFT_GRIP = 1.2;
export const BURLE_DRIFT_REFORM_DELAY = 5;
/**
 * Lille, braderie : petits tas de coquilles sur la chaussée (ellipse). On les traverse comme un bout de bas-côté
 * (OFFROAD_* : environ −12 km/h à pleine vitesse), sans choc ni perte de contrôle. Demi-longueur le long de la piste
 * et demi-largeur (m).
 */
export const BRADERIE_HEAP_HALF_LENGTH = 2.2;
export const BRADERIE_HEAP_HALF_WIDTH = 1.25;
/** Multiplicateur de LATERAL_GRIP_OFFROAD sur un tas : rend de l'adhérence, le kart garde son cap. */
export const BRADERIE_HEAP_GRIP = 1.2;
/** Temps (s) après le dernier passage avant que le tas se reforme (visuel seulement). */
export const BRADERIE_HEAP_REFORM_DELAY = 5;
/**
 * Monistrol, fête des conscrits : chars roulants dans la montée. Vitesse (m/s, fonction pure du temps de course), latéral
 * de leur file (m, à droite) et rayon des cylindres de collision (m) : il reste plus de 12 m libres à gauche.
 */
export const CONSCRITS_FLOAT_SPEED = 4.5;
export const CONSCRITS_FLOAT_LATERAL = 5.4;
export const CONSCRITS_FLOAT_RADIUS = 1.35;
/** Choc contre un char : petit rebond, part de vitesse gardée, vitesse latérale (m/s) donnée vers le côté libre. */
export const CONSCRITS_BUMP_RESTITUTION = 0.1;
export const CONSCRITS_BUMP_SPEED_KEEP = 0.92;
export const CONSCRITS_SLIP_SPEED = 3.5;
/**
 * Venise, carnaval : tas de confettis sur la chaussée (ellipse), même effet que les tas de la Braderie (sol de bas-côté,
 * OFFROAD_*), un peu plus petits. Demi-longueur le long de la piste et demi-largeur (m), adhérence, délai (s) avant que le
 * tas se reforme (visuel seulement).
 */
export const CARNAVAL_HEAP_HALF_LENGTH = 2;
export const CARNAVAL_HEAP_HALF_WIDTH = 1.25;
export const CARNAVAL_HEAP_GRIP = 1.2;
export const CARNAVAL_HEAP_REFORM_DELAY = 5;
/**
 * Venise, acqua alta : tronçons inondés. Dans l'eau, vitesse et adhérence multipliées (un tour tout dans l'eau coûte 1 à 2 s
 * en 150cc) ; sur les planches, route ordinaire. `ACQUA_GENTLE` : part du ralentissement gardée en 50cc ou avec une aide.
 */
export const ACQUA_WATER_SPEED = 0.885;
export const ACQUA_WATER_GRIP = 0.92;
export const ACQUA_GENTLE = 0.5;
/** Hauteur de l'eau et des planches au-dessus de la route, niveau de l'eau sur la fondamenta ouest (m, monde), rampe des bouts (m). */
export const ACQUA_WATER_DEPTH = 0.1;
export const ACQUA_BOARD_HEIGHT = 0.22;
export const ACQUA_FORD_LEVEL = -0.38;
export const ACQUA_BOARD_RAMP = 5;
/** Demi-largeur des passerelles (m), en ligne droite et en virage ; bord adouci (m) où le kart monte et descend. */
export const ACQUA_BOARD_HALF_WIDTH = 1.95;
export const ACQUA_BOARD_HALF_WIDTH_BEND = 2.4;
export const ACQUA_BOARD_EDGE = 0.4;
/**
 * La Chambre, Nuit de Noël : cadeaux posés sur la chaussée. Obstacles solides au choc amorti (mêmes réglages que les chars :
 * CONSCRITS_BUMP_*, CONSCRITS_SLIP_SPEED). Côté du paquet et rayon de collision (m).
 */
export const NOEL_GIFT_SIZE = 2.3;
export const NOEL_GIFT_RADIUS = 1.3;
/**
 * Caventou, chantier de la voie fermée : rayons de collision (m) du tas de ballast, de chacun des quatre cylindres d'une
 * pile de traverses en biais et de la pile qui resserre la voie de droite. Obstacles fixes au choc amorti (mêmes réglages que les chars : CONSCRITS_BUMP_*).
 */
export const RAIL_HEAP_RADIUS = 4.4;
export const RAIL_STACK_RADIUS = 1.2;
export const RAIL_PINCH_RADIUS = 0.95;
/**
 * Londres, couronnement : trois théières géantes versent à tour de rôle un filet de thé sur la gauche de la route (fonction
 * pure du temps de course). Période (s) ; annonce : la théière se penche et siffle (s) ; versement (s) ; séchage (s).
 */
export const CORONATION_TEA_CYCLE = 14;
export const CORONATION_TEA_WARNING = 2;
export const CORONATION_TEA_POUR = 3;
export const CORONATION_TEA_DRY = 2;
/** Flaque de thé (ellipse) : demi-longueur le long de la piste, demi-largeur (m), adhérence et vmax : on glisse, sans tête-à-queue. */
export const CORONATION_TEA_HALF_LENGTH = 4.2;
export const CORONATION_TEA_HALF_WIDTH = 2.5;
export const CORONATION_TEA_GRIP = 0.5;
export const CORONATION_TEA_SPEED = 0.9;
/**
 * Repas présidentiel, le dessert : flaques de chantilly fixes sur la nappe, à la place des taches de vin et de sauce (mêmes effets
 * qu'elles : `REPAS_STAIN_GRIP`, `REPAS_STAIN_SPEED`). Ellipse : demi-longueur le long de la piste, demi-largeur (m) ; décalage de son
 * centre par rapport à l'axe (m) : il reste toujours plus de la moitié de la chaussée. Adhérence, vmax.
 */
export const DESSERT_CREAM_HALF_LENGTH = 5;
export const DESSERT_CREAM_HALF_WIDTH = 3;
export const DESSERT_CREAM_LATERAL = 4.7;
export const DESSERT_CREAM_GRIP = 0.62;
export const DESSERT_CREAM_SPEED = 0.93;

// ===========================================================================
// WRONG_WAY_* — Détection du sens inverse (src/core/wrongWay.ts, DESIGN §6)
// ===========================================================================
/** Seuil d'entrée : cos(cap du kart, sens de la course) sous lequel le kart roule à contresens (≈ 107°). */
export const WRONG_WAY_DOT = -0.3;
/** Seuil de sortie (hystérésis) : cos au-dessus duquel le kart est de nouveau dans le bon sens (≈ 84°). */
export const WRONG_WAY_CLEAR_DOT = 0.1;
/** Vitesse (m/s, vers l'avant du kart) au-dessus de laquelle le contresens est compté. */
export const WRONG_WAY_MIN_SPEED = 3;
/** Durée (s) de contresens continu avant l'alerte « SENS INVERSE ». */
export const WRONG_WAY_DELAY = 0.8;
/** Durée (s) dans le bon sens avant d'effacer l'alerte. */
export const WRONG_WAY_CLEAR_TIME = 0.35;
/** Durée (s) d'alerte après laquelle l'astuce « se replacer » s'affiche. */
export const WRONG_WAY_TIP_TIME = 4;
/** Délai minimal (s) entre deux annonces vocales « Sens inverse ! » pour un même joueur. */
export const WRONG_WAY_VOICE_COOLDOWN = 6;

// ===========================================================================
// ASSIST_* — Aides à la conduite (accessibilité, src/core/assists.ts, DESIGN §Accessibilité)
// ===========================================================================
/** Autorité max de l'aide à la direction (|correction| de braquage ajoutée à l'input), par niveau. */
export const ASSIST_STEER_STRENGTH: Readonly<Record<'off' | 'light' | 'strong', number>> = { off: 0, light: 0.35, strong: 0.7 };
/** Attraction vers le centre de la route (0 = garde l'écart latéral du joueur, 1 = vise la ligne centrale), par niveau. */
export const ASSIST_CENTER_PULL: Readonly<Record<'off' | 'light' | 'strong', number>> = { off: 0, light: 0.15, strong: 0.45 };
/** Point visé sur la spline : à vitesse × ASSIST_LOOKAHEAD_TIME (s), borné à [MIN, MAX] (m). */
export const ASSIST_LOOKAHEAD_TIME = 0.55;
export const ASSIST_LOOKAHEAD_MIN = 6;
export const ASSIST_LOOKAHEAD_MAX = 22;
/** Marge (m) gardée au bord de la route (le point visé reste à ≥ cette distance du bas-côté). */
export const ASSIST_EDGE_MARGIN = 1.5;
/** Gain cap → lacet (1/s) : lacet souhaité = écart de cap × gain. */
export const ASSIST_HEADING_GAIN = 3;
/** Au-delà de ce |braquage| joueur, le joueur a la priorité : correction × ASSIST_OVERRIDE_SCALE (jamais d'inversion de sens). */
export const ASSIST_OVERRIDE_STEER = 0.6;
export const ASSIST_OVERRIDE_SCALE = 0.35;
/** Pas d'aide sous cette vitesse (m/s) ni au-delà de cet écart de cap (rad, le joueur fait demi-tour). */
export const ASSIST_MIN_SPEED = 4;
export const ASSIST_MAX_HEADING_ERR = 1.6;
/** Drift automatique : virage mesuré entre la tangente au kart et celle ASSIST_DRIFT_LOOKAHEAD m plus loin (m). */
export const ASSIST_DRIFT_LOOKAHEAD = 18;
/** Virage minimal (rad sur la distance d'anticipation) pour déclencher le drift — « virage assez serré ». */
export const ASSIST_DRIFT_MIN_TURN = 0.45;
/** Sous ce virage (rad), le drift est relâché (dès le niveau 1 atteint). */
export const ASSIST_DRIFT_EXIT_TURN = 0.15;
/** Niveau de mini-turbo auquel le drift auto relâche : 2 = orange (jamais violet). */
export const ASSIST_DRIFT_RELEASE_LEVEL = 2;
/** Vitesse minimale (fraction de vmax) pour déclencher un drift auto. */
export const ASSIST_DRIFT_SPEED_FRAC = 0.55;
/** Hop sans drift engagé après ce délai (s) → relâché. */
export const ASSIST_DRIFT_START_TIMEOUT = 0.45;
/** Délai (s) bouton relâché entre deux drifts auto (front montant + mini-turbo). */
export const ASSIST_DRIFT_COOLDOWN = 0.35;
/** Mouvements réduits (`prefers-reduced-motion` ou option) : multiplicateur des tremblements caméra. */
export const ASSIST_REDUCED_SHAKE_MULT = 0.25;

// ===========================================================================
// TRACK_BANK_* — Virages relevés / dévers (ajout agent-track-artist, lus par src/track/TrackBuilder.ts)
// Dévers signé b (rad) : b > 0 = virage à droite (bord droit = intérieur, plus bas). Pivot sur le bord
// intérieur de la chaussée : rien ne descend, l'extérieur monte de 2·R·tan|b| (bas-côté extérieur et mur
// suivent à cette hauteur). À documenter dans DESIGN.md (§ circuits).
// ===========================================================================
/** Dévers maximal (rad) — automatique comme explicite (≈ 12°). */
export const TRACK_BANK_MAX = (12 * Math.PI) / 180;
/** Dévers automatique : b = facteur × (|κ| − κmin), κ = courbure lissée (1/m). r 18 m ≈ 9.5°, r 25 m ≈ 6.4°. */
export const TRACK_BANK_AUTO_FACTOR = 3.5;
/** Courbure (1/m) en dessous de laquelle le dévers automatique est nul (rayon > 120 m : pas de dévers). */
export const TRACK_BANK_MIN_CURVATURE = 1 / 120;
/** Demi-fenêtre (m) du lissage de la courbure avant calcul du dévers automatique. */
export const TRACK_BANK_SMOOTH = 12;
/** Longueur (m) du raccord entre une zone plate (départ, tremplin, pont…) et le dévers. */
export const TRACK_BANK_FLAT_BLEND = 14;
/** Zone plate autour d'un tremplin (m avant le pied et après le bord de fuite). */
export const TRACK_BANK_RAMP_MARGIN = 10;
/** Zone plate de la ligne de départ : m derrière (grille) et devant la ligne. */
export const TRACK_BANK_START_BEHIND = 40;
export const TRACK_BANK_START_AHEAD = 10;
/** Bonus d'adhérence latérale (GroundHit.grip) sur la chaussée relevée, à dévers maximal (proportionnel). */
export const TRACK_BANK_GRIP_BONUS = 0.2;
/** Bonus de vmax (GroundHit.speedMult) sur la chaussée relevée, à dévers maximal (proportionnel) : « effet rail ». */
export const TRACK_BANK_SPEED_BONUS = 0.06;

// ───────────────────────── Tutoriel interactif (src/tutorial, DESIGN §tutoriel) ─────────────────────────
/** Difficulté de l'entraînement du tutoriel (joueur seul, tours illimités). */
export const TUTORIAL_PRACTICE_DIFFICULTY = '100cc' as const;
/** Tours de l'entraînement (jamais atteints : l'entraînement se termine par la mini-course). */
export const TUTORIAL_PRACTICE_LAPS = 99;
/** Mini-course finale : 1 tour, 3 bots en Détente (50cc), vmax des bots × TUTORIAL_BOT_SPEED_MULT. */
export const TUTORIAL_RACE_LAPS = 1;
export const TUTORIAL_RACE_BOTS = 3;
export const TUTORIAL_RACE_DIFFICULTY = '50cc' as const;
export const TUTORIAL_BOT_SPEED_MULT = 0.85;

// ───────────────────────── Atelier : pilotes personnels (src/custom, DESIGN §atelier) ─────────────────────────
/**
 * Budget de stats d'un pilote perso : exactement la somme des 30 pilotes du roster (12). À somme égale, aucun
 * pilote perso ne peut être meilleur partout qu'un pilote du roster (il faudrait une somme > 12).
 */
export const CUSTOM_STAT_BUDGET = 12;
/** Bornes de chaque stat (mêmes que le roster). */
export const CUSTOM_STAT_MIN = 1;
export const CUSTOM_STAT_MAX = 5;
/**
 * Plafond Vitesse + Accélération (max du roster : 7, ex. Macron 4+3, Attal 2+5) : interdit le combo 5/5 qu'aucun
 * pilote du roster n'a. Avec le budget, la boîte [1..5]⁴ et ce plafond, l'enveloppe est celle du roster.
 */
export const CUSTOM_SPEED_ACCEL_MAX = 7;
/** Gabarits proposés en un clic (somme = budget) : léger, moyen, lourd. */
export const CUSTOM_STAT_PRESETS: readonly { id: 'léger' | 'moyen' | 'lourd'; stats: { speed: number; acceleration: number; handling: number; weight: number } }[] = [
  { id: 'léger', stats: { speed: 3, acceleration: 4, handling: 4, weight: 1 } },
  { id: 'moyen', stats: { speed: 3, acceleration: 3, handling: 3, weight: 3 } },
  { id: 'lourd', stats: { speed: 4, acceleration: 2, handling: 2, weight: 4 } },
];
/** Catégorie dérivée du poids : ≤ 2 léger, ≥ 4 lourd, sinon moyen (même règle que le roster). */
export const CUSTOM_LIGHT_MAX_WEIGHT = 2;
export const CUSTOM_HEAVY_MIN_WEIGHT = 4;
/** Nombre maximal de pilotes personnels enregistrés. */
export const CUSTOM_MAX_DRIVERS = 4;
/** Longueur maximale du nom (caractères). */
export const CUSTOM_NAME_MAX = 16;

// ───────────────────────────── Relais de secours en ligne (docs/ONLINE.md § Relais, src/net/relay*) ─────────────────────────────
/** Invité sans hôte joint en direct après ce délai (s) → relais ; avec un TURN configuré, on lui laisse NET_RELAY_TURN_EXTRA s de plus. */
export const NET_RELAY_DELAY = 6;
export const NET_RELAY_TURN_EXTRA = 8;
/** Écart minimal entre deux messages d'un poste (ms) : ≤ 11 messages/s sur MQTT, 5/s sur les relais Nostr (dernier recours). */
export const NET_RELAY_GAP_MS = 90;
export const NET_RELAY_GAP_NOSTR_MS = 200;
/** Un instantané identique au précédent n'est répété que toutes les NET_RELAY_SAME_MS ms. */
export const NET_RELAY_SAME_MS = 500;
/** Demandes de raccord : période (ms), nombre avant de déclarer l'échec, attente d'un relais mieux classé (ms), ajout de Nostr (ms). */
export const NET_RELAY_KNOCK_MS = 1500;
export const NET_RELAY_KNOCK_MAX = 8;
export const NET_RELAY_CHOICE_MS = 400;
export const NET_RELAY_NOSTR_AFTER_MS = 4000;
/** Canal fiable : première réémission (ms, doublée à chaque essai) et plafond (ms) ; messages en attente au plus. */
export const NET_RELAY_RTO_MS = 500;
export const NET_RELAY_RTO_MAX_MS = 2000;
export const NET_RELAY_UNACKED_MAX = 300;
/** Tailles max (octets) : un message, une trame chiffrée ; remplissage visé d'une trame. */
export const NET_RELAY_MSG_MAX = 16_384;
export const NET_RELAY_FRAME_MAX = 24_576;
export const NET_RELAY_FRAME_TARGET = 6_144;
/** Ticks d'entrées répétés dans chaque trame (couvre plusieurs trames perdues). */
export const NET_RELAY_INPUT_SPAN = 24;
/** Hôte : file d'entrées d'un pair relayé (ticks max), maintien (s). */
export const NET_RELAY_INPUT_QUEUE = 45;
/** Retour au direct : l'invité garde cette longue file encore NET_RELAY_QUEUE_EASE s, le temps de rendre son avance sans à-coup. */
export const NET_RELAY_QUEUE_EASE = 20;
export const NET_RELAY_INPUT_HOLD = 0.6;
/** Client relayé : retard d'interpolation adaptatif (bornes, s), extrapolation max (s), lissage (s) et saut (m) de réconciliation. */
export const NET_RELAY_INTERP_MIN = 0.18;
export const NET_RELAY_INTERP_MAX = 0.5;
export const NET_RELAY_EXTRAPOLATE_MAX = 0.3;
export const NET_RELAY_SMOOTH_TIME = 0.25;
export const NET_RELAY_SNAP_DIST = 8;
/** Silence toléré (s) d'un pair relayé, d'un pair direct en cours de reprise par relais, et seuil de silence qui déclenche la reprise. */
export const NET_RELAY_TIMEOUT = 8;
export const NET_RELAY_RECOVER = 6;
export const NET_RELAY_SILENCE = 2.2;
/** Retour au direct : la liaison WebRTC doit tenir ce temps (s) ; × NET_RELAY_UPGRADE_BACKOFF si elle a déjà lâché. */
export const NET_RELAY_UPGRADE = 5;
export const NET_RELAY_UPGRADE_BACKOFF = 6;
/** Salon relayé : ping et rappel de l'état moins fréquents (s). */
export const NET_RELAY_PING_INTERVAL = 2;
export const NET_RELAY_STATE_INTERVAL = 5;

// ───────────────────────────── Fin de course en ligne (docs/ONLINE.md § Fin de course) ─────────────────────────────
/** Joueur immobile alors qu'un autre est déjà arrivé : avertissement après NET_IDLE_WARN s sans progrès, un bot prend le volant à NET_IDLE_LIMIT s. */
export const NET_IDLE_WARN = 45;
export const NET_IDLE_LIMIT = 60;
/** Progression (m), accélérateur enfoncé, qui remet le compteur à zéro : un joueur lent qui avance finit toujours. */
export const NET_IDLE_PROGRESS = 3;
/** Onglet de l'hôte en arrière-plan : période (ms) de la minuterie qui continue la simulation. */
export const NET_BACKGROUND_TICK_MS = 33;

// ───────────────────────────── Pause commune en ligne (docs/ONLINE.md § Pause) ─────────────────────────────
/** Durée max d'une pause (s), puis la course reprend seule : personne ne bloque un salon. */
export const NET_PAUSE_MAX = 120;
/** Pauses par poste et par course. */
export const NET_PAUSE_LIMIT = 3;
/** Compte à rebours de la reprise (s), le même chez tous. */
export const NET_PAUSE_COUNTDOWN = 3;
/** Hôte : entrées d'un invité gardées pendant la pause (celles qui étaient en route), en ticks. */
export const NET_PAUSE_INPUT_QUEUE = 45;

// ───────────────────────────── Mode Coalitions (DESIGN §17, src/core/teams.ts) ─────────────────────────────
/** Karts par camp ; deux camps remplissent la grille (RACE_RACERS). */
export const TEAM_SIZE = 4;
/** Points de chaque place, du 1er au 8e : total impair (39), donc jamais d'égalité. */
export const TEAM_POINTS: readonly number[] = [10, 8, 6, 5, 4, 3, 2, 1];
/** Couleurs des camps (toujours accompagnées du chevron ou du nom). */
export const TEAM_COLORS: Readonly<Record<'gauche' | 'droite', string>> = { gauche: '#E64980', droite: '#1F3FBF' };
/** Période de mise à jour du score affiché (s). */
export const TEAM_SCORE_REFRESH = 0.25;
/** Sous-titre du tableau final : écart « serré » jusqu'à, écart « net » à partir de (points). */
export const TEAM_GAP_CLOSE = 3;
export const TEAM_GAP_WIDE = 10;
/** Aspiration derrière un allié : durée de charge (s), au lieu de SLIPSTREAM_FILL_TIME. */
export const TEAM_DRAFT_FILL_TIME = 1;
/** Coalition partagée : boost (s, × vmax) offert aux alliés à moins de COALITION_RADIUS. */
export const TEAM_COALITION_ALLY_TIME = 0.6;
export const TEAM_COALITION_ALLY_MULT = 1.15;
/** Bot : attend un allié à portée au plus ce temps (s) avant d'utiliser Coalition Boost. */
export const TEAM_BOT_COALITION_WAIT = 3;
/** « {camp} prend la majorité ! » : avance tenue (s), écart mini entre deux messages (s), silence du départ (s de course). */
export const TEAM_LEAD_HOLD = 1.5;
export const TEAM_LEAD_MSG_GAP = 12;
export const TEAM_LEAD_MSG_START = 10;
/** Durée d'affichage d'un message d'équipe (s) : une phrase, plus longue à lire que « MINI-TURBO ! ». */
export const TEAM_MSG_TIME = 1.8;
/**
 * Veste Retournée (DESIGN §5.8) : chance par tirage d'un humain classé TRAHISON_MIN_RANK ou plus loin (tirage à part, avant la table),
 * jamais avant TRAHISON_MIN_RACE_TIME s, une par course ; boost (s, × vmax) ; les marques du kart se retournent en TRAHISON_FLIP_TIME s.
 */
export const TRAHISON_CHANCE = 0.06;
export const TRAHISON_MIN_RANK = 2;
export const TRAHISON_MIN_RACE_TIME = 30;
export const TRAHISON_BOOST_TIME = 1.2;
export const TRAHISON_BOOST_MULT = 1.35;
export const TRAHISON_FLIP_TIME = 0.6;
/** Durée d'affichage des messages de la Veste Retournée (s) : une phrase longue. */
export const TRAHISON_MSG_TIME = 3;

// ───────────────────────────── Mode Relais (docs/mode-relais.md §9, src/core/relais.ts) ─────────────────────────────
/** Pilotes par équipe : un tour chacun, à tour de rôle. */
export const RELAIS_TEAM_SIZE = 2;
/** Tours proposés (toujours pairs : le pilote 2 finit la course) et choix par défaut. */
export const RELAIS_LAP_CHOICES: readonly number[] = [2, 4];
export const RELAIS_LAPS_DEFAULT = 4;
/** Temps avant la ligne (s, à la vitesse du moment) : annonce, ouverture de la zone de témoin, refermeture au-delà. */
export const RELAIS_ANNOUNCE_TIME = 4;
export const RELAIS_ZONE_TIME = 1.5;
export const RELAIS_ZONE_EXIT_TIME = 3;
/** Vitesse plancher (m/s) de ce calcul. */
export const RELAIS_MIN_SPEED = 8;
/** Fenêtre réussie (s) : avant et après la ligne. La zone se ferme à la fin de la seconde. */
export const RELAIS_WINDOW_BEFORE = 0.45;
export const RELAIS_WINDOW_AFTER = 0.2;
/** Turbo d'un témoin réussi, et attente maximale (s) s'il est retenu (kart en l'air, en culbute…). */
export const RELAIS_BOOST_DURATION = 1;
export const RELAIS_BOOST_MULT = 1.35;
export const RELAIS_BOOST_HOLD_MAX = 3;
/** Chance qu'un bot réussisse son passage. */
export const RELAIS_BOT_SUCCESS: Readonly<Record<'50cc' | '100cc' | '150cc' | 'elysee', number>> = { '50cc': 0.25, '100cc': 0.45, '150cc': 0.65, elysee: 0.85 };
/** À deux : reprise en main (s) et direction à partir de laquelle le nouveau conducteur prend la main. */
export const RELAIS_TAKEOVER_TIME = 1;
export const RELAIS_TAKEOVER_STEER = 0.15;
/** Durées (s) : messages de passage, confettis du changement. */
export const RELAIS_MSG_TIME = 1.8;
export const RELAIS_SWAP_FX_TIME = 0.4;

// ───────────────────────────── Mode Conjugaison (docs/mode-conjugaison.md §11, src/conjugaison/) ─────────────────────────────
/** Réglages « CE2 / autres niveaux ». Le tirage des questions a ses propres constantes dans `src/conjugaison/questions.ts`. */
export type ConjGroup = 'ce2' | 'autres';
type ByConjGroup<V> = Readonly<Record<ConjGroup, V>>;
/** Portiques par tour : visé, minimum (sinon circuit grisé), maximum. */
export const CONJ_GATES_TARGET: ByConjGroup<number> = { ce2: 3, autres: 4 };
export const CONJ_GATES_MIN: ByConjGroup<number> = { ce2: 2, autres: 3 };
export const CONJ_GATES_MAX: ByConjGroup<number> = { ce2: 4, autres: 5 };
/** Écart minimal entre deux portiques (m) : normal, puis assoupli. */
export const CONJ_GATE_GAP: ByConjGroup<number> = { ce2: 300, autres: 250 };
export const CONJ_GATE_GAP_MIN: ByConjGroup<number> = { ce2: 270, autres: 225 };
/** Un portique de plus que visé si le circuit lui laisse cette fois l'écart normal en moyenne. */
export const CONJ_GATE_ROOM = 1.5;
/** Rayon minimal (m) de la partie presque droite : normal, puis assoupli ; et longueur de cette partie, avant et après (m). */
export const CONJ_GATE_RADIUS = 80;
export const CONJ_GATE_RADIUS_MIN = 60;
export const CONJ_GATE_CLEAR_BEFORE = 45;
export const CONJ_GATE_CLEAR_AFTER = 25;
/** Fin du contrôle du sol après le portique (m) : ni pad, ni tremplin, ni eau. */
export const CONJ_GATE_GROUND_AFTER = 10;
/** Zones sans portique (m) : autour d'un tremplin, après un atterrissage, autour d'un raccourci, autour de la ligne de départ. */
export const CONJ_RAMP_BEFORE = 50;
export const CONJ_RAMP_AFTER = 90;
export const CONJ_GLIDE_AFTER = 60;
export const CONJ_SHORTCUT_MARGIN = 40;
export const CONJ_START_BEFORE = 60;
export const CONJ_START_AFTER = 120;
/** Zone sans pièces autour d'un portique (m) : une pièce attirerait vers une voie. */
export const CONJ_COIN_BEFORE = 60;
export const CONJ_COIN_AFTER = 10;
/** La question s'affiche quand il reste ce temps (s) avant le portique. */
export const CONJ_READ_TIME: ByConjGroup<number> = { ce2: 12, autres: 9 };
/** Demi-largeur (m) de la zone d'abstention, de part et d'autre d'une limite entre deux voies. */
export const CONJ_LINE_TOLERANCE = 0.35;
/** Avance maximale en un pas (m) : au-delà, le kart a été déplacé et n'a pas franchi le portique. */
export const CONJ_MAX_STEP_DIST = 5;
/** Bonne réponse : turbo, plus long à partir de CONJ_STREAK_MIN bonnes réponses de suite. */
export const CONJ_BOOST_DURATION = 1.2;
export const CONJ_BOOST_STREAK_DURATION = 1.6;
export const CONJ_BOOST_MULT = 1.35;
export const CONJ_STREAK_MIN = 3;
/** Mauvaise réponse : coup de frein (s, × vmax). */
export const CONJ_SLOW_DURATION: ByConjGroup<number> = { ce2: 0.8, autres: 1.2 };
export const CONJ_SLOW_MULT: ByConjGroup<number> = { ce2: 0.75, autres: 0.6 };
/** Chance qu'un bot réussisse sa question. */
export const CONJ_BOT_SUCCESS: ByConjGroup<Readonly<Record<'50cc' | '100cc' | '150cc' | 'elysee', number>>> = {
  ce2: { '50cc': 0.3, '100cc': 0.35, '150cc': 0.45, elysee: 0.6 },
  autres: { '50cc': 0.45, '100cc': 0.6, '150cc': 0.72, elysee: 0.85 },
};
/** Durée (s) du message d'une bonne réponse, puis d'une mauvaise ou d'une abstention. La question suivante attend sa fin. */
export const CONJ_MSG_OK_TIME = 1.2;
export const CONJ_MSG_KO_TIME = 2.5;
/** Un record du mode demande au moins ce nombre de questions jugées : une course d'un tour ne suffit pas. */
export const CONJ_RECORD_MIN_QUESTIONS = 6;
/** Portique : hauteur des lettres et du symbole, bas des panneaux au-dessus de la route, longueur des tirets au sol (m). */
export const CONJ_PANEL_LETTER: ByConjGroup<number> = { ce2: 0.8, autres: 0.55 };
export const CONJ_PANEL_SYMBOL = 1.6;
export const CONJ_PANEL_BOTTOM = 3.5;
export const CONJ_LANE_MARK_LENGTH = 40;
/**
 * Fusion (DESIGN §5.9) : le kart s'accroche à celui classé juste devant. Chance par tirage : FUSION_CHANCE_SUM partagée entre les
 * places à partir de FUSION_MIN_RANK (sur 8). Portée (m), durée de l'accroche (s), durée de la fusion (s), écart entre les deux karts (m).
 */
export const FUSION_CHANCE_SUM = 0.02;
export const FUSION_MIN_RANK = 4;
export const FUSION_RANGE = 40;
export const FUSION_HOOK_TIME = 0.8;
export const FUSION_TIME = 8;
export const FUSION_GAP = 2.2;
/** Vitesse de l'attelage (× vmax du kart de devant). */
export const FUSION_SPEED_MULT = 1.15;
/** Fin : au sol et hors virage serré (rad/s au plus), au bout de FUSION_END_WAIT s sinon ; puis un boost à chacun (s, × vmax). */
export const FUSION_END_WAIT = 4;
export const FUSION_END_MAX_TURN = 0.7;
export const FUSION_END_BOOST_TIME = 1;
export const FUSION_END_BOOST_MULT = 1.3;
/** Coup reçu : protection du kart de derrière (s). Après la séparation : aucun choc entre les deux (s), prolongé s'ils se touchent encore. */
export const FUSION_HIT_GUARD = 1.5;
export const FUSION_NO_BUMP_TIME = 1.5;
export const FUSION_NO_BUMP_MAX = 4;
/** Replacement de l'attelage : le kart de derrière est posé à cette distance de l'autre (m). */
export const FUSION_FALL_GAP = 6;
/** Trajet suivi pendant l'accroche : pas (m) et nombre de points gardés par kart ; écart maximal accepté avec la progression (m). */
export const FUSION_TRACE_STEP = 0.5;
export const FUSION_TRACE_POINTS = 160;
export const FUSION_TRACE_SLACK = 12;
/** Angle maximal entre les deux karts (rad) : l'attelage ne se met jamais en portefeuille, même en marche arrière. */
export const FUSION_MAX_ANGLE = 0.7;
/** Sol suivi par le kart de derrière : écart de niveau accepté (m) ; vitesse de rattrapage de la hauteur (1/s). */
export const FUSION_LEVEL = 1.5;
export const FUSION_HEIGHT_RATE = 12;

// ── Vagues de basses (Le Grand Stade, « Soir de concert ») ─────────────────
/** Tempo du concert (BPM) : musique, lumières et vagues ; tout se lit sur le temps de course. */
export const CONCERT_BPM = 120;
/** Une vague par source toutes les BASS_PERIOD s (deux mesures) ; aucune avant BASS_CALM_START s de course. */
export const BASS_PERIOD = 4;
export const BASS_CALM_START = 5;
/** Annonce (s) avant que le front n'atteigne le bord de la route, vitesse du front (m/s), demi-épaisseur qui compte (m). */
export const BASS_WARN = 1.5;
export const BASS_SPEED = 20;
export const BASS_HALF_BAND = 1.2;
/** Un kart ne prend qu'une vague par BASS_COOLDOWN s. */
export const BASS_COOLDOWN = 1.2;
/** Saut ou dérapage demandé au plus tôt avant, au plus tard après le passage du front (s) ; plus large en 50cc ou avec une aide. */
export const BASS_EARLY = 0.45;
export const BASS_LATE = 0.2;
export const BASS_EARLY_GENTLE = 0.9;
export const BASS_LATE_GENTLE = 0.4;
/** Bien prise : élan vertical (m/s, environ 40 cm), puis boost à l'atterrissage. */
export const BASS_HOP = 5;
export const BASS_BOOST_DURATION = 0.6;
export const BASS_BOOST_MULT = 1.3;
/** Mal prise : le kart tremble (s) et perd un peu de vitesse ; aucune perte en 50cc ou avec une aide. Le volant répond toujours. */
export const BASS_SHAKE_TIME = 0.4;
export const BASS_SHAKE_SPEED_MULT = 0.94;
