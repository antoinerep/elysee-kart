# DESIGN.md — Élysée Kart (Game Design Document vivant)

_Propriétaire : `agent-game-designer`. Ajout du 2026-12-23 : **mode Coalitions §17** (règles seules, pas encore codé). Version 0.3.2 (2026-12-22 : **vol plané §15** (développé, valeurs relevées dans le code), Atelier §16, Repas présidentiel §7.9, raccourcis et turbos §7.0.1, surfaces de Monistrol §7.4, Galerie de la Madeleine §7.6, effets sonores §8.1, touches §9 et §12.1, 2 joueurs par poste en ligne §12.2.2, direction mobile §13.1). Version 0.3.1 (2026-12-21 : bots au contact des humains §6/§6.0/§6.4, terrasse « 1 000 bistrots » d'Attal §4.2, moment `hurt` et règle des citations §4.4, aide au choix du mode daltonien §8.2, notes visuelles v2 des circuits §7.x, retours joueurs et À propos §14, correction de la charge du drift §3.3 et du ducking §8.1). Version 0.3 (2026-12-20 ; rattrapage documentaire : mode Bataille §6.2, contre-la-montre §6.3, variantes §7.0, Berlin §7.8, mixage audio §8.1, écarts validés §12–§13, roadmap §11 ; v0.2.2 : ajout des §12 Multijoueur et §13 Mobile). Sources : `docs/RESEARCH.md`, `docs/party-colors.md`, avec les **décisions du product owner prioritaires** (Hambourg et Monistrol, drift v0.2, Paris et Rome, couleurs des partis, roster « sondés 2027 », Teddy Riner, répliques)._
_Toute valeur chiffrée de gameplay vit dans `src/physics/tuning.ts` sous le nom de constante indiqué. Unités : m, s, rad (degrés pour lecture)._
_Colonne « État » : ✅ = aligné sur `tuning.ts` ; ⚠️ = changement recommandé (valeur actuelle → cible) ; 🆕 = constante à créer._

---

## 1. Pitch, piliers, ton

**Pitch** : la campagne présidentielle 2027 se joue en kart. Les candidats, plus trois invités (Macron, Merkel, Merz), s'affrontent à Lille, Monistrol-sur-Loire, Lyon, Hambourg, Rome, Paris et Berlin à coups de drifts, de figures et de « tracts glissants ». C'est un jeu d'arcade 3D low-poly toon : 8 karts, 3 tours, 60 FPS sur Mac.

| Pilier | Ce que ça veut dire | Critère vérifiable |
|---|---|---|
| **Nervosité** | Accélération sèche, pas de temps mort, on repart vite après une erreur | 0 → 80 % de vmax en ≤ 1,7 s ; respawn ≤ 1,5 s |
| **Lisibilité** | Chaque événement se lit en moins de 0,3 s grâce à une couleur, une forme et un son | Une famille d'objet = une couleur + une forme ; turbos signalés par des chevrons |
| **Maîtrise du drift** | Le drift est la principale source de gain de temps ; il récompense le braquage serré et le timing | Un expert gagne environ 8 % par tour sur quelqu'un qui ne drifte pas |
| **Humour bon enfant** | On rit des slogans, pas des gens. Même dose d'autodérision pour tous les bords | Grille de garde-fous ci-dessous appliquée à chaque objet et à chaque réplique |

**Garde-fous de contenu (non négociables)**
- On caricature uniquement des **positions publiques, slogans, symboles, hobbies déclarés et attributs visuels** : barbe, veste, losange de mains, couleur de parti.
- **Jamais** :
  - la vie privée ou la famille ;
  - les procès ou affaires judiciaires (aucun objet « tribunal », aucune allusion aux procédures en cours). **Exception unique** : les références judiciaires sont exclues SAUF clins d'œil visuels à des faits publics et documentés, demandés par le product owner, sans effet de gameplay ni texte ; à réévaluer si la situation judiciaire évolue (appel de Marine Le Pen en cours). Seul cas actuel : le bracelet électronique de Marine Le Pen (§4.2, §4.5) ;
  - l'origine, la religion ou la santé ;
  - le physique, au-delà du style chibi commun à tous.
- **Immigration, frontières, origines : on vise la politique, jamais les personnes.** Quand une signature caricature une mesure sur l'immigration (ex. « Douane ! » de Le Pen, §4.2), la satire vise **la politicienne et sa mesure**, jamais les personnes migrantes. Le jeu ne contient donc **aucun personnage, silhouette, foule, bateau de migrants ni caricature de personnes étrangères**. **Aucun obstacle ne représente des personnes** : les obstacles sont des objets (barrière, guérite, panneau, cône) ou des véhicules génériques. Une barrière de ce type ne gêne que les **karts des autres pilotes**. Cette règle s'applique au gameplay, au décor, aux textes et aux répliques.
- **Aucun personnage « méchant »** : pas de boss, pas de camp du mal. Les objets ralentissent, font tourner ou retiennent un instant (cage dorée, §5.5), rien de plus.
- **Grosse Valise et cage dorée (§5.5)** : la scène est la même pour tous les pilotes. Aucune réplique, bulle ni ligne de journal n'associe l'objet à un nom ; aucun pilote ne parle pendant la scène. Billets inventés (smileys), ni monnaie, ni parti, ni pays. À l'écran, on dit « cage ».
- Macron, Merkel et Merz sont des **invités** hors élection. L'interface ne les présente jamais comme candidats.
- Les personnes que RESEARCH.md ne donne pas comme déclarées sont marquées « pressenti(e) » à l'écran de sélection.
- **Critère d'entrée au roster** : seules les personnes **testées dans les sondages de la présidentielle 2027**, plus les trois invités. Une personnalité non sondée n'entre pas, même si elle est candidate (d'où le retrait de Xavier Bertrand, §4.5).
- Les répliques (bulles BD) reprennent des **phrases publiques** ou des **tics exagérés** ; elles ne citent ni procédure, ni condamnation, ni vie privée.
- Avertissement au lancement : « Parodie. Aucun soutien ni dénigrement : tous les personnages sont traités avec la même légèreté. »
- Les caricatures sont **cartoon, non photoréalistes et bienveillantes** (style chibi, grosse tête) : la ressemblance repose sur des **traits publics neutres** (coiffure, lunettes, barbe, couleur de cheveux) et sur l'accessoire-signature. **Jamais de déformation humiliante** (nez, dents, poids, âge, handicap ou trait physique moqué).
- **Lieux de culte** (Notre-Dame, Sacré-Cœur, Saint-Pierre, Saint-Marcellin, Fourvière) : décor neutre et respectueux, sans gag ni objet posé dessus. Aucun monument mémoriel (tombe du Soldat inconnu sous l'Arc de Triomphe) n'est traversé par la piste.

---

## 2. Auto-critique du concept & améliorations

**Critiques**
1. **Seize objets signature dans la roulette = chaos illisible.** On ne saurait plus qui a fait quoi. ⇒ Les signatures sortent de la roulette et passent sur une jauge personnelle (A4).
2. **Satire en année électorale = risque d'un déséquilibre perçu.** ⇒ Tous les personnages ont le même total de stats (12) et des signatures de puissance comparable. Aucun n'est « le plus fort ».
3. **« Ralentir le 1er » (Motion de Censure) reproduit la carapace bleue, première source de frustration du genre.** ⇒ L'objet ralentit au lieu de faire culbuter, on peut l'esquiver, il est rare et absent des 30 premières secondes.
4. **Un rubber-banding invisible paraît tricheur.** ⇒ Il est borné (vmax des bots de +2 à +4 % au plus selon le niveau, −8 % au plus, lissé sur plusieurs secondes), documenté (§6.4), neutralisé au départ et en fin de course, et ne s'applique jamais aux humains.
5. **Un drift où le « contre-braquage charge plus vite » contredit la convention du genre.** Dans Mario Kart, c'est en serrant vers l'intérieur qu'on charge plus vite. On garde la convention : **braquer vers l'intérieur serre la courbe et charge plus vite**, contre-braquer élargit et charge plus lentement. Le joueur arbitre entre charger vite et tenir sa trajectoire. _v0.2 : le malus du contre-braquage est réduit (×0,7 au lieu de ×0,5) pour qu'il reste viable dans un vrai virage ; l'intérieur reste à ×1,5 (§3.3)._
6. **Des villes réelles sans aucun asset externe.** ⇒ Un monument « héros » par séquence, des silhouettes plutôt que des détails, et une palette par ville. **Le tracé suit le terrain réel** (corrections du product owner : pas de pont sur la Loire ni d'épingles à Monistrol).

**Propositions**

| # | Proposition | Détail chiffré | Statut | Milestone |
|---|---|---|---|---|
| A1 | **Départ turbo au feu** | Accélérer dans la fenêtre [−0,55 s ; −0,25 s] avant le vert ⇒ boost 1,0 s. Trop tôt (avant −1,0 s) ⇒ calage 0,8 s | ✅ Retenu | M2 |
| A2 | **Charge du drift modulée par le braquage** | Intérieur ×1,5 / neutre ×1,0 / extérieur ×0,7 (§3.3, v0.2 ; v0.1 : ×1,5 / ×0,5) | ✅ Retenu | M1 ; retuning M2 (v0.2) |
| A3 | **Figures à risque/récompense** | Jusqu'à 3 figures ; « atterrissage parfait » = +0,25 s ; figure non finie = wobble + perte de vitesse | ✅ Retenu | M1 (parfait : M1 si temps, sinon M2) |
| A4 | **Signatures rechargeables par jauge**, hors roulette | Jauge de 0 à 100 en 18 à 32 s ; +10 par mini-turbo violet, +8 par figure réussie, +5 par objet qui touche | ✅ Retenu | M2 (prototype sur 4 persos) → M3 |
| A5 | **Bots au contact des humains** (remplace le rubber-banding ±6 %) | Rôles poursuivants / lièvres / libres recalculés à chaque pas ; vmax des bots au plus +4 % (50/100cc), +3 % (150cc), +2 % (Élysée), au moins −8 % ; neutralisé les 4 premières secondes et dans le dernier tiers du dernier tour près d'un humain ; rien en Bataille ni en contre-la-montre ; objets pondérés par position (§6.4, `BOT_PACK_*`) | ✅ Fait (v0.8 de l'IA) | M2 ; refonte 2026-12-21 |
| A6 | **Raccourcis à risque par circuit** | Un par circuit, gagnant s'il est bien passé (gains mesurés §7.0.1), nettement plus avec un boost | ✅ Retenu | M1 (circuit test) → M3 |
| A7 | **DA low-poly cel-shading + outline + palette par ville** | Gradient 3–4 tons, outline en inverted hull | ✅ Retenu | M1 (kart, circuit test) → M3 |
| A8 | **Lisibilité des objets** : une famille = une couleur + une forme | Projectile rouge ◆, piège jaune ■, boost vert ▲, défense bleu ●, spécial violet ★ | ✅ Retenu | M2 |
| A9 | **Accessibilité** | Turbo en **chevrons** 1/2/3 + couleur + taille des étincelles ; palette daltonisme, avec aide au choix du mode (§8.2) ; curseur de screen shake ; assist drift auto (déclenché si braquage > 0,8 pendant 0,25 s, plafonné à orange) ; auto-accélération | ✅ Retenu | Chevrons M1 ; assists M2 ; menu d'options M5 |
| A10 | **Ghost du meilleur tour** (contre-la-montre) | Échantillons à 30 Hz (position + rotation) ≈ 2 Ko/s, stockés en localStorage ; un ghost par circuit, kart translucide à 40 % sans collision | ✅ Fait (§6.3 ; constantes `GHOST_*`, opacité 0,42) | M4 (meilleur temps affiché dès M1) |
| A11 | **Aspiration (slipstream)** | Implémenté (`src/physics/slipstream.ts`, constantes `SLIPSTREAM_*` de `tuning.ts`) : kart au sol à ≥ 50 % de sa vmax, ≤ 14 m derrière un rival au sol, dans un cône de ±12° autour de son axe arrière, sans mur entre eux (rival devant en abscisse curviligne, écart curviligne ≤ 1,3 × distance + 3 m) ⇒ jauge remplie en 1,5 s (vidée en 0,5 s hors conditions), vmax +3 % pendant le remplissage + filets d'air blancs + FOV +2,5° ; jauge pleine ⇒ mini-boost 0,8 s ×1,15 puis recharge bloquée 2 s. Joueur et bots, sans jauge HUD | ✅ Implémenté | M2 |
| A12 | **Respawn rapide** (« drone de presse ») | Le kart est reposé sur la spline en 1,2 s, à 40 % de vmax | ✅ Retenu | M1 (touche R) ; M2 (automatique) |
| A13 | **Éléments dynamiques par ville** | Hambourg : ponts de la Speicherstadt qui se lèvent ; Monistrol : gués qui éclaboussent ; Paris : circulation de l'Étoile ; Rome : scooters des ruelles (§7.6, §7.7) | ✅ Retenu | M3 (Hambourg, Monistrol) ; M4 (Paris, Rome) |
| A14 | Bandeau d'actu satirique (ticker générique, aucune marque réelle) | Titres absurdes déclenchés par les événements de course | 🟡 Optionnel | M5 |
| A15 | Mode bataille « Débat télévisé » (arène « Plateau TV ») | 3 ballons « points de sondage » par kart, manche de 180 s, mort subite 60 s max (règles §6.2, `src/battle/battleTuning.ts`) | ✅ Fait (initialement rejeté hors périmètre v0.5, livré en pré-version) | M5/M6 |
| A16 | Déblocables | **Abandonné pour les pilotes** (PO, 2026-12-23) : Bardella est jouable par tous, comme tous les autres | ❌ Retiré | M4 (avec les Grands Prix) |
| A17 | **Minimap** | Tracé 2D de la spline en coin bas-gauche (`MINIMAP_SIZE` = 180 px), médaillons avec le visage des pilotes, joueurs locaux plus gros et cerclés ; nord fixe ; raccourcis découverts en pointillés dorés. La touche N la masque pour la course en cours seulement, voir §12.1 | ✅ Fait | M4 |
| A18 | **Vol plané « Parachute doré »** | Tremplins de vol dédiés, 2 à 4 s de vol dirigé (1,5 à 2 s en piqué complet), deux lignes par zone (§15) | 🟡 Développé sur 3 circuits ; validation QA et essai du PO à faire | Jalon « Vol plané » |

---

## 3. Physique & feel (Milestone 1)

Pas fixe `FIXED_DT = 1/120` ✅, `MAX_STEPS_PER_FRAME = 5` ✅ (au plus 5 pas de rattrapage par frame, soit 41 ms simulés ; au-delà, le retard est abandonné pour éviter la spirale de la mort. Valeur précédente : 8). Les valeurs s'entendent pour des stats 3/3/3/3 ; les modificateurs de stats sont au §4.1.

### 3.1 Conduite

| Constante | Valeur | État | Justification |
|---|---|---|---|
| `MAX_SPEED` | 28 m/s | ✅ | 126 km/h affichés ; un virage moyen se prend en drift sans freiner |
| `ENGINE_ACCEL` | **18,5** m/s² | ⚠️ 15,4 → 18,5 | Modèle `a = A·(1−(v/vmax)²)`, donc t(x) = vmax/A · atanh(x). À 15,4 : 0→80 % en 2,0 s et 0→90 % en 2,7 s, trop mou pour le pilier « nervosité ». À 18,5 : 1,66 s et 2,2 s |
| `OVERSPEED_DECEL` | 9 m/s² | ✅ | La fin de boost redescend en douceur |
| `BRAKE_DECEL` | 38 m/s² | ✅ | Freinage sec (28 → 0 en 0,74 s) |
| `REVERSE_MAX_SPEED` / `REVERSE_ACCEL` | 9 m/s / 12 m/s² | ✅ | Juste de quoi se dégager |
| `COAST_DECEL` | 5 m/s² | ✅ | Lâcher l'accélérateur ne tue pas l'élan |
| `STEER_RESPONSE` | 9 /s | ✅ | Adoucit le clavier tout-ou-rien (≈ 110 ms) |
| `TURN_RATE_LOW` / `TURN_RATE_HIGH` | 2,6 / 1,85 rad/s | ✅ | Rayon ≈ 15 m à vmax sans drift ; stable en ligne droite |
| `TURN_FULL_SPEED` | 6 m/s | ✅ | Pas de rotation sur place |
| `LATERAL_GRIP_ROAD` / `_OFFROAD` | 14 / 9 /s | ✅ | Arcade accrocheur |
| `LATERAL_GRIP_DRIFT` | **8** /s | ⚠️ 4 → 8 (v0.2) | Playtest v0.1 : « trop glissant ». À 4, la vitesse met ≈ 250 ms à rejoindre le cap et le kart part en luge. À 8, constante de temps ≈ 125 ms : la trajectoire suit le nez du kart, la glisse reste portée par l'angle visuel (§3.3) |
| `OFFROAD_SPEED_MULT` | 0,55 | ✅ | vmax hors piste = 15,4 m/s : sortir coûte cher sans bloquer |
| `OFFROAD_EXTRA_DECEL` | 14 m/s² | ✅ | Ramène à la vmax hors piste en ≈ 1 s |
| `OFFROAD_BOOST_MULT` | 0,85 | 🆕 | En boost, la vmax hors piste vaut 0,85 × vmax boostée. Sans ça, les raccourcis (A6) ne sont jamais rentables |
| `GRAVITY` | 30 m/s² | ✅ | ≈ 3 g, au-delà de la recherche (1,5–2,5 g) mais assumé : des sauts très secs. Les tremplins sont dimensionnés en conséquence (§3.4) |
| `HOP_VELOCITY` | 2,25 m/s | ✅ | Hop de 0,15 s (RESEARCH) |
| `GROUND_SNAP` | 0,35 m | ✅ | Colle aux bosses |
| `VISUAL_ALIGN_RATE` | 10 /s | ✅ | Le kart s'aligne sur la pente |

### 3.2 Murs

| Constante | Valeur | État | Justification |
|---|---|---|---|
| `KART_RADIUS` | 0,9 m | ✅ | — |
| `WALL_SPEED_KEEP` | 0,7 | ✅ | Un choc franc coûte 30 % : on le sent sans s'arrêter |
| `WALL_HIT_MIN_NORMAL_SPEED` | 1,5 m/s | ✅ | En dessous, simple frottement : on glisse le long du mur |
| `SHAKE_WALL` | 0,55 | ✅ | Trauma² ; `SHAKE_DECAY` = 2,2 /s |
| Règle | Un vrai choc (au-delà du seuil) annule le drift et sa charge | 🆕 | Le drift ne doit pas « traverser » une erreur |

### 3.3 Drift & mini-turbo

**Entrée** : maintenir *drift* avec |steer| ≥ `DRIFT_STEER_THRESHOLD` (0,3 ✅) et v ≥ `DRIFT_MIN_SPEED_FRAC` × vmax (0,4 ✅) ⇒ hop, puis drift verrouillé du côté choisi. Sans direction : simple hop. Relâcher ⇒ mini-turbo du niveau atteint. En dessous de `DRIFT_CANCEL_SPEED_FRAC` (0,25 ✅), le drift s'annule sans boost.

| Constante | Valeur | État | Justification |
|---|---|---|---|
| `DRIFT_TURN_BASE` | **0,85** rad/s | ⚠️ 1,55 → 0,85 (v0.2) | Neutre : rayon ≈ 33 m à vmax. À 1,55, on tournait de 240° avant le violet (voir ci-dessous) |
| `DRIFT_TURN_RANGE` | **0,55** rad/s | ⚠️ 0,95 → 0,55 (v0.2) | Intérieur 1,40 rad/s (rayon ≈ 20 m) ; extérieur 0,30 rad/s (rayon ≈ 93 m, ligne large). On ne sort jamais du côté choisi |
| `DRIFT_VISUAL_ANGLE` / `_RANGE` | **0,40** / 0,09 rad | ⚠️ 0,52 → 0,40 (v0.2) ; `_RANGE` ✅ | ≈ 23 ± 5° (RESEARCH : 20–35°). Avec un grip de drift doublé, un angle de 30° donnait l'impression d'une glisse que la trajectoire ne suit plus |
| `DRIFT_CHARGE_RATE` | 1,0 | ✅ | Charge par seconde au neutre |
| `DRIFT_CHARGE_STEER_BONUS` | **0,5** | ✅ (corrigé 2026-12-21 : le document indiquait 0,3) | Braquage intérieur : taux = 1 + 0,5 × braquage intérieur ⇒ **×1,5 en dedans** à fond |
| `DRIFT_CHARGE_OUTWARD_MALUS` | **0,3** | ✅ | Contre-braquage : taux = 1 − 0,3 × braquage extérieur ⇒ **×0,7** à fond (règle : ≥ ×0,7 du neutre). En v0.1, un seul coefficient de 0,5 s'appliquait des deux côtés : contre-braquer divisait la charge par deux et rendait le violet inaccessible dans un virage réel. Le code a séparé les deux côtés au lieu de baisser l'intérieur |
| `DRIFT_CHARGE_OFFROAD_MULT` | **0,5** | ⚠️ 0 → 0,5 (v0.2) | Mordre l'herbe en drift ralentit la charge sans la geler : à 0, le moindre écart d'une roue remettait la jauge au point mort, ce qui se lisait comme un bug |
| `DRIFT_LEVEL1` / `2` / `3` | **0,6 / 1,3 / 2,1** | ⚠️ 0,8/1,7/2,7 → 0,6/1,3/2,1 (v0.2) | Retour aux seuils de la recherche (0,6 / 1,3 / 2,2), arrondi du violet à 2,1. Voir la règle d'angle ci-dessous |
| `MINITURBO_DURATION` | [0 ; 0,5 ; 1,0 ; 1,6] s | ✅ | Bleu / orange / violet (RESEARCH : 0,6 / 1,1 / 1,6) |
| `MINITURBO_MULT` | [1 ; 1,30 ; 1,35 ; 1,40] | ✅ | Chaque niveau est aussi plus fort : récompense lisible |
| `BOOST_ACCEL` | 40 m/s² | ✅ | Plafond atteint en ≈ 0,3 s |
| Cumul des boosts | durée restante = max(reste, nouveau) ; mult = max | 🆕 | Pas de cumul additif, donc pas de chaîne infinie |

**Règle de design (v0.2, non négociable)** : on doit pouvoir atteindre le **violet en tenant un drift dans un virage réel**, c'est-à-dire avec un **cap tourné inférieur à ≈ 150°**, quel que soit le style de braquage. Un seuil qui exige plus de 180° de rotation n'est atteignable qu'en tournant sur place : c'est exactement le défaut relevé au playtest v0.1.

Les seuils sont en **unités de charge** ; le temps réel dépend du taux de charge, l'angle tourné dépend du taux de rotation. Angle tourné au moment d'atteindre chaque niveau, pour des stats 3/3/3/3 :

| Style | Charge | Rotation | Bleu | Orange | Violet |
|---|---|---|---|---|---|
| Intérieur serré (expert) | ×1,5 | 1,40 rad/s | 0,40 s / 32° | 0,87 s / 70° | **1,40 s / 112°** |
| Neutre (débutant) | ×1,0 | 0,85 rad/s | 0,60 s / 29° | 1,30 s / 63° | **2,10 s / 102°** |
| Contre-braquage (ligne large) | ×0,7 | 0,30 rad/s | 0,86 s / 15° | 1,86 s / 32° | **3,00 s / 52°** |

Ce qu'on lit dans ce tableau :
- **Virage à 90°** : orange garanti, violet au neutre en fin de virage. **Grande courbe ou épingle (110–150°)** : violet pour tous les styles. **Longue courbe rapide** : le contre-braquage tient la ligne large et atteint le violet en 3 s avec seulement 52° de cap.
- Le violet reste un objectif (≥ 1,6 s de drift), pas un acquis à chaque virage, ce qui préserve la lisibilité.
- Maniabilité 5 (×1,14 sur la rotation, la charge est inchangée) : violet intérieur à ≈ 128° (148° avec l'ancien ×1,3 documenté), sous la limite.
- _Correction 2026-12-21 : la ligne « intérieur » est recalculée avec le ×1,5 du code (le document supposait ×1,3 : 1,62 s / 130°). L'expert atteint le violet 0,2 s plus tôt ; la règle « violet < 150° » est toujours tenue, avec plus de marge._ **Aucune stat ne doit dépasser ×1,15 sur `DRIFT_TURN_*`.**
- Pour comparaison, v0.1 : violet à 258° en serrant, 240° au neutre, 186° en contre-braquage. D'où « il faut faire un tour sur place ».

**Conséquence pour les tracés** : en drift intérieur, le rayon minimal vaut v / 1,40, soit ≈ 20 m à vmax et ≈ 16 m à 22 m/s. Règle pour `agent-track-artist` : **toute courbe pensée pour le drift a un rayon ≥ 20 m** (≥ 16 m en montée). Les virages plus serrés se négocient en lâchant l'accélérateur ou au frein : c'est voulu, ils deviennent des points de freinage.

**Retour visuel** : étincelles **bleues + 1 chevron**, puis **orange + 2 chevrons**, puis **violettes + 3 chevrons** ; taille ×1 / ×1,4 / ×1,8. Popups : « Mini-turbo ! », « Super ! », « Ultra ! ».

### 3.4 Tremplins & figures

| Constante | Valeur | État | Justification |
|---|---|---|---|
| `RAMP_LAUNCH_UP_SMALL` | 11 m/s | 🆕 (= `RAMP_DEFAULT_LAUNCH_UP` ✅) | Avec g = 30 : apex 2,0 m, 0,73 s en l'air ⇒ 2 figures |
| `RAMP_LAUNCH_UP_BIG` | 16 m/s | 🆕 | Apex 4,3 m, 1,07 s en l'air ⇒ 3 figures possibles. Valeur à reporter dans `RampInfo.launchUp` par le track-artist |
| `RAMP_SEARCH_RADIUS` | 30 m | ✅ | — |
| `TRICK_MIN_AIRTIME` | 0,35 s | ✅ | Figure autorisée hors tremplin (bosses) |
| `TRICK_DURATION` | **0,36 s** | ⚠️ 0,45 → 0,36 | À 0,45 s, 3 figures demandent 1,35 s en l'air, soit launchUp ≈ 20 et un apex de 6,7 m : absurde. À 0,36 s, le ×3 tient sur un grand tremplin |
| `TRICK_MAX_CHAIN` | 3 | ✅ | — |
| `TRICK_CHAIN_WINDOW` | 0,8 | 🆕 | La figure suivante est acceptée dès que la précédente est à 80 % |
| `LANDING_BOOST_BASE` / `_PER_EXTRA` | 0,6 / 0,25 s | ✅ | ×1 / ×2 / ×3 ⇒ 0,6 / 0,85 / 1,1 s |
| `LANDING_BOOST_MULT` | 1,32 | ✅ | — |
| `TRICK_PERFECT_WINDOW` / `_BONUS` | 0,15 s / +0,25 s | 🆕 | Dernière figure finie au plus 0,15 s avant le contact ⇒ « Atterrissage parfait ! » |
| `TRICK_FAIL_SPEED_MULT` | 0,8 | ✅ | Atterrir avec une figure non finie ⇒ −20 %, aucun boost, charge de drift perdue |
| `TRICK_FAIL_WOBBLE` | 0,6 s | ✅ | Direction réduite (×0,4) pendant le wobble 🆕 |
| `SHAKE_LANDING` | 0,35 | ✅ | — |

**Figures** : front montant de *figure* (Espace, ou une flèche en l'air). La direction choisit l'animation : haut ou rien = salto avant ; bas = salto arrière ; gauche/droite = tonneau. Les figures sont purement visuelles (quaternion du modèle).

**Tremplins de vol** : une famille à part, qui ouvre un parachute après la figure. Règles au §15. Les tremplins ordinaires ci-dessus ne déclenchent jamais de vol.

### 3.5 Pads de boost

| Constante | Valeur | État | Justification |
|---|---|---|---|
| `BOOST_PAD_DURATION` | 1,0 s | ✅ | — |
| `BOOST_PAD_MULT` | 1,35 | ✅ | Comme un mini-turbo orange |
| Dimensions | 6 m × 4 m | 🆕 (track) | Lisible à 40 m |

### 3.6 Caméra

| Constante | Valeur | État | Justification |
|---|---|---|---|
| `CAMERA_DISTANCE` / `_HEIGHT` | 6,2 / 2,6 m | ✅ | Kart lisible, horizon visible |
| `CAMERA_LOOK_AHEAD` | 4 m | ✅ | — |
| `CAMERA_SPRING_OMEGA` | 9 rad/s | ✅ | Ressort critique, indépendant du framerate |
| `CAMERA_FOV_MIN` / `_MAX` | 70° / 85° | ✅ | Interpolés sur v/vmax (RESEARCH : 65 → 85) |
| `CAMERA_FOV_BOOST` | +6° | ✅ | Au plus fort d'un boost, selon sa force (§3.7.1), plafonné à 90° |
| `CAMERA_BOOST_ATTACK` / `_RELEASE` | 9 / 2,2 par s | 🆕 | Le champ s'ouvre vite puis revient en douceur |
| `CAMERA_BOOST_EXTRA_DISTANCE` | 0,4 m | 🆕 | Léger recul au plus fort d'un boost |
| `CAMERA_DRIFT_OFFSET` / `_ROLL` | 1,3 m / 0,06 rad | ✅ | — |
| `CAMERA_AIR_EXTRA_DISTANCE` / `_HEIGHT` | 2,2 / 1,0 m | ✅ | On voit où l'on va atterrir |
| `CAMERA_GLIDE_*` | §15.8 | ✅ | Vol plané : s'ajoute aux valeurs « en l'air » |
| `SHAKE_MAX_OFFSET` | 0,35 m | ✅ | Curseur d'accessibilité en M5 |

### 3.7 Affichage

| Constante | Valeur | État | Justification |
|---|---|---|---|
| `SPEED_DISPLAY_FACTOR` | 1,25 | ✅ | km/h affichés = v × 3,6 × 1,25 ⇒ vmax 126 km/h, violet 176 km/h. Exagération arcade modérée |
| `RESPAWN_TIME` / `RESPAWN_SPEED_FRAC` | 1,2 s / 0,4 | 🆕 | A12 |

#### 3.7.1 Sensation de turbo (image et son, aucun effet sur la vitesse)

La force ressentie va de 0 à 1 d'après le multiplicateur du boost : pièce 0, aspiration 0,02, anneau aérien 0,09, mini-turbo bleu 0,39, figure 0,49, mini-turbo orange, pad et départ turbo 0,65, violet et plus 1. Elle règle ensemble les lignes, le champ, le recul et le vent. En écran partagé, chaque vue suit son joueur ; le vent, unique, suit le plus fort des deux.

| Constante | Valeur | État | Justification |
|---|---|---|---|
| `BOOST_FX_MULT_MIN` / `_MAX` / `_CURVE` | ×1,08 / ×1,4 / 2,5 | 🆕 | Écarts nets entre les trois mini-turbos |
| `SPEEDLINES_COUNT` | 44 | 🆕 | Au plus fort, deux côtés réunis ; un seul appel d'affichage par vue |
| `SPEEDLINES_CLEAR` / `_INNER_WEAK` | 0,7 / 0,86 | 🆕 | Aucune ligne à moins de 70 % du centre au bord ; turbo faible : collées au bord |
| `SPEEDLINES_HORIZON` / `_BOTTOM` / `_TOP` | 0,15 / −0,12 / 0,95 | 🆕 | Point de fuite et hauteurs ; rien plus bas, où la route large touche le bord |
| `SPEEDLINES_LENGTH` / `_WIDTH` / `_OPACITY` | 0,16 / 0,009 / 0,85 | 🆕 | Traits fins, en dégradé de la queue à la tête |
| `SPEEDLINES_RATE` | 1,8 par s | 🆕 | Naissance et fin en fondu, sous 2 passages par seconde : aucun clignotement |
| `SPEEDLINES_ATTACK` / `_FADE_TIME` / `_MIN_LEVEL` | 12 par s / 0,25 s / 0,03 | 🆕 | Les lignes finissent avec le boost, jamais après |
| `BOOST_WIND_GAIN_MIN` / `_MAX` / `BOOST_WIND_BRIGHT` | 0,05 / 0,14 / 450 Hz | 🆕 | Vent plus fort et plus clair avec la force du boost |

Mouvements réduits : ni lignes ni recul, champ d'avant (+6° pour tout boost, sans ouverture rapide). Lignes coupées en qualité Basse, économie de batterie, mode Fluide allégé et dès que la qualité automatique coupe les ombres.

### 3.8 Historique des changements de tuning

| Date | Version | Constante | Avant → après | Motif |
|---|---|---|---|---|
| 2026-12-20 | v0.1 → v0.2 | `DRIFT_TURN_BASE` | 1,55 → 0,85 rad/s | Playtest : la jauge ne se remplit qu'en tournant sur place. Violet au neutre ramené de 240° à 102° de cap |
| 2026-12-20 | v0.1 → v0.2 | `DRIFT_TURN_RANGE` | 0,95 → 0,55 rad/s | Même motif ; rotation intérieure 2,5 → 1,4 rad/s |
| 2026-12-20 | v0.1 → v0.2 | `LATERAL_GRIP_DRIFT` | 4 → 8 /s | Playtest : « trop glissant » |
| 2026-12-20 | v0.1 → v0.2 | `DRIFT_VISUAL_ANGLE` | 0,52 → 0,40 rad | Angle visuel cohérent avec la glisse réelle, désormais plus faible |
| 2026-12-20 | v0.1 → v0.2 | `DRIFT_LEVEL1/2/3` | 0,8/1,7/2,7 → 0,6/1,3/2,1 | Règle « violet < 150° de cap » (§3.3) |
| 2026-12-20 | v0.1 → v0.2 | `DRIFT_CHARGE_STEER_BONUS` / 🆕 `DRIFT_CHARGE_OUTWARD_MALUS` | 0,5 des deux côtés → 0,5 en dedans (×1,5) / 0,3 en contre-braquage (×0,7) | Contre-braquage ≥ ×0,7 du neutre. _Correction documentaire du 2026-12-21 : cette ligne indiquait « 0,5 → 0,3 » (×1,3 en dedans), ce qui n'a jamais été le code_ |
| 2026-12-20 | v0.1 → v0.2 | `DRIFT_CHARGE_OFFROAD_MULT` | 0 → 0,5 | Une roue dans l'herbe ne gèle plus la jauge |

### 3.9 Karts et pilotes vivants (image seulement)

La caisse bouge sur ses roues, qui restent au sol ; le pilote bouge sur son siège. Rien n'agit sur la course. Tout vient de la position affichée et de l'état connu : karts en ligne et replay compris. Constantes `MOTION_*` de `tuning.ts`, calcul dans `src/render/KartMotion.ts`.

| Situation | Caisse | Pilote |
|---|---|---|
| Virage, drift | Verse vers l'extérieur : au plus 0,075 rad, + 0,035 au drift | Se penche vers l'intérieur : au plus 0,15 rad, + 0,05 au drift |
| Freinage | Plonge (au plus 0,07 rad) | Buste en avant (0,06 rad) |
| Turbo | Se cabre d'un coup (1,1 rad/s), puis 0,03 rad tenus | Buste en arrière |
| Atterrissage | S'écrase selon la chute (au plus 0,12 m), un seul rebond visible | Petit sursaut (au plus 0,09 m) |
| Choc | S'écrase un peu (1 m/s) | Sursaut |
| Figure réussie, podium à l'arrivée | — | Buste redressé et petits sauts, 0,7 s et 3 s |

| Constante | Valeur | État | Justification |
|---|---|---|---|
| `MOTION_WEIGHT_AMP` / `_RATE` | ±8 % / ±9 % par point de poids | 🆕 | Léger ample et vif, lourd posé |
| `MOTION_BODY_OMEGA` / `_ZETA` | 13 rad/s / 0,6 | 🆕 | Réponse en 0,2 s, sans balancement |
| `MOTION_HEAVE_OMEGA` / `_ZETA` | 17 rad/s / 0,38 | 🆕 | Le second rebond est trop petit pour se voir |
| `MOTION_DRIVER_OMEGA` / `_ZETA` | 15 rad/s / 0,6 | 🆕 | Le pilote suit la caisse de près |
| `MOTION_FILTER_RATE` | 9 /s | 🆕 | Accélérations lissées : une cadence irrégulière ne fait pas trembler |
| `MOTION_ROLL_LIMIT`, `_PITCH_UP_LIMIT` / `_DOWN_LIMIT`, `_HEAVE_DOWN_LIMIT` / `_UP_LIMIT`, `_LEAN_LIMIT`, `_NOD_LIMIT`, `_HOP_LIMIT` | 0,14 ; 0,13 / 0,09 ; 0,12 / 0,07 m ; 0,24 ; 0,12 ; 0,09 m | 🆕 | Butées : ni pilote dans sa caisse, ni pose ridicule |
| `MOTION_CLEARANCE` | 0,05 m | 🆕 | La caisse remonte plutôt que de toucher la route |
| `MOTION_LAND_MIN` / `_KICK` / `_KICK_MAX` / `_WAIT` | 1,5 m/s / 0,22 / 2,6 m/s / 0,25 s | 🆕 | Petites bosses ignorées ; en ligne, attend le contact affiché |
| `MOTION_SHOCK_ACC` | 50 m/s² | 🆕 | Au-dessus du freinage (38) : un mur, pas un coup de frein |
| `MOTION_STEER` / `_DRIFT` / `_DRIFT_RANGE` / `_RATE` | 0,45 / 0,3 / 0,15 rad / 18 par s | 🆕 | Roues avant : mêmes angles qu'avant, lissés |
| `MOTION_HEAD_PITCH_PER_ACC` / `_ROLL_PER_ACC` / `_LIMIT` | 0,01 / 0,005 / 0,3 | 🆕 | Tête moins ballante, le buste bouge aussi |
| `MOTION_REDUCED` | 20 % | 🆕 | Mouvements réduits : toutes les amplitudes, têtes et oscillations de glissade comprises |
| `MOTION_FAR` | 45 m | 🆕 | Au-delà, en qualité Basse, sans ombres ou en mode Fluide : roulis et roues avant seuls |

Les bras ne se lèvent pas : ils sont soudés au buste, et des accessoires tiennent aux mains de plusieurs pilotes.

---

## 4. Roster (45 pilotes)

Les statuts viennent de RESEARCH.md et `docs/party-colors.md` (20/12/2026). **Critère** (décision PO) : personnes testées dans les sondages 2027 + 3 invités. Gérald Darmanin n'est **pas** inclus : la recherche ne le confirme ni comme déclaré ni comme pressenti. Marine Tondelier a retiré sa candidature : elle entre comme **ancienne candidate**, avec Eva Joly, à la demande du PO (2026-12-23, `docs/pilotes-3.md`). Six anciens candidats s'y ajoutent (`docs/pilotes-4.md`) : Bové, Besancenot, Laguiller, Copé, Hue, Taubira. Lassalle et Dupont-Aignan sont **déclarés pour 2027** (groupe `candidat`) ; Bardella ne l'est pas : il passe dans le groupe `ancien` avec son statut exact, « Président du RN », et reste jouable par tous (§9.2 de la même fiche). Six candidats d'autrefois complètent la liste (`docs/pilotes-6.md`) : Coluche, Balladur, de Gaulle, Chirac, Giscard, Mitterrand. **Xavier Bertrand est retiré** (absent des listes de testés) ; **Teddy Riner le remplace** (déclaré, sondé de 1 à 4,5 %). Bardella, Roussel, Villepin et Arthaud sont « listés testés » par l'agrégateur mais leurs scores n'ont pas été relus : **sondage à revérifier** (fiches Ifop/Elabe) avant la v1.0 ; ils restent au roster.

### 4.1 Effet des stats (1..5, total = 12 pour tous)

| Stat | Effet par point d'écart à 3 | Plage (1 → 5) |
|---|---|---|
| Vitesse | `MAX_SPEED` ± `STAT_SPEED_STEP` = 0,8 m/s 🆕 | 26,4 → 29,6 m/s |
| Accélération | `ENGINE_ACCEL` × (1 ± `STAT_ACCEL_STEP` = 0,12) 🆕 | ×0,76 → ×1,24 |
| Maniabilité | `TURN_RATE_*`, `DRIFT_TURN_*` × (1 ± `STAT_HANDLING_STEP` = 0,07) 🆕 | ×0,86 → ×1,14 |
| Poids | Masse de collision 1 + (p − 3) × `STAT_WEIGHT_STEP` = 0,25 🆕 ; durée des effets subis × (1 − (p − 3) × 0,05) | 0,5 → 1,5 |

Catégories : **léger** = Poids 1–2, **moyen** = 3, **lourd** = 4–5. Objectif QA M3 : écart de chrono théorique < 1,5 % au tour entre profils.

### 4.2 Fiches

| Pilote | Statut | Cat. | V | A | M | P | Kart | Signature : effet | Recharge |
|---|---|---|---|---|---|---|---|---|---|
| **Marine Le Pen** | Déclarée (RN) | Lourd | 4 | 2 | 2 | 4 | Berline-kart carrée, bleu marine `#0D378A` et blanc, flamme stylisée sur le capot ; sur le toit, une **éolienne démontée** (mât couché, 3 pales ficelées en fagot) en clin d'œil à ses positions anti-éoliennes. Accessoire pilote : **bracelet électronique** au poignet gauche (boîtier noir, diode verte), purement visuel (exception §1) | **Douane !** : un poste-frontière tricolore (guérite, barrière rayée rouge et blanc, panneau STOP « Contrôle ») tombe 6 m derrière elle et se referme en 0,4 s sur **50 % de la largeur locale de piste** (max 9 m ; il reste toujours ≥ 4 m libres), du côté où elle roule. Actif 5 s. Au contact : la barrière se relève pour ce kart, qui subit vmax ×0,6 pendant 0,8 s, sans culbute ni rebond. Les adversaires doivent slalomer. Réplique : **« Contrôle ! »** | 28 s |
| **Jordan Bardella** _(ancien)_ | Président du RN, pas candidat en 2027 | Léger | 3 | 4 | 4 | 1 | Kart fin et lustré, bleu vif `#2E5FBF` et blanc à chevrons, perche à selfie | **Selfie-flash** : cône de 25 m / 30° vers l'avant ; rivaux éblouis 1,0 s. Humain : voile blanc, 70 % aux bords et 30 % au centre (35 % uniforme en mouvements réduits), une seule montée, sans clignotement. Bot : zigzag à mi-gaz, sans objet ni drift | 24 s |
| **Édouard Philippe** | Déclaré (Horizons) | Moyen | 3 | 3 | 3 | 3 | Remorqueur du Havre, bleu Horizons `#0000BA` et jaune `#FFC83D`, gants de boxe en pare-chocs | **49.3 Turbo** : boost 2,0 s ×1,35 ; ignore le hors-piste et traverse les pièges (« adopté sans vote ») | 32 s |
| **Gabriel Attal** | Déclaré (Renaissance) | Léger | 2 | 5 | 3 | 2 | Kart sport compact, jaune Renaissance `#FFD600` et marine `#0A2D6E`, chronomètre géant | **Turbo Jeunesse** : boost très court, 0,8 s ×1,45. Clin d'œil **purement visuel** : une terrasse de bistrot **vide** apparaît au bord de la route (§4.2.1) | 18 s |
| **Bruno Retailleau** | Déclaré (LR) | Lourd | 3 | 2 | 3 | 4 | Char à voile vendéen, bleu LR `#0066CC` et liseré rouge `#E1000F` | **Sifflet de l'Ordre** : feu rouge géant ; karts de 1 à 40 m devant à vmax ×0,7 pendant 1,0 s | 30 s |
| **David Lisnard** | Déclaré (Nouvelle Énergie) | Léger | 3 | 3 | 4 | 2 | Décapotable de la Croisette, turquoise `#00A0B0` et orange `#FF8A00`, pilote en costume blanc | **Tapis Rouge** : 15 m × 3 m de tapis déroulé devant, actif 8 s ; boost 0,7 s ×1,35 pour **tous** ceux qui l'empruntent, une fois par passage (risque partagé) | 26 s |
| **Jean-Luc Mélenchon** | Déclaré (LFI) | Lourd | 4 | 3 | 1 | 4 | Tribune mobile violet LFI `#56277E` à bandeau rouge `#E53D40`, pupitre à l'avant | **Hologramme** : clone translucide pendant 5 s ; attire les Sondages-Téléguidés et absorbe 1 coup. Réplique : **« La République, c'est moi ! »** | 26 s |
| **Raphaël Glucksmann** | Déclaré (Place publique, primaire PS) | Moyen | 3 | 2 | 4 | 3 | Kart rose `#FF8080` et prune `#8A1F5C`, antenne étoilée | **Étoiles d'Europe** : 12 étoiles en orbite pendant 6 s ; bloquent jusqu'à 3 projectiles et bousculent au contact (×0,8, 0,5 s) | 30 s |
| **Fabien Roussel** | Déclaré (PCF) ; sondage à revérifier | Lourd | 3 | 3 | 1 | 5 | Camionnette d'épicier rouge `#DD0000` à liserés jaunes `#FFD700`, cloche à fromage | **Plateau de Fromages** : 3 flaques de fondue de 4 m derrière lui pendant 10 s ; vmax ×0,6 dedans et 0,5 s après ; lui aussi après 1 s | 24 s |
| **Éric Zemmour** | Déclaré (Reconquête) | Léger | 3 | 4 | 3 | 2 | Bibliothèque roulante bleu nuit Reconquête `#170066`, liserés rouges `#E4002B`, piles de livres | **Pavé** : livre géant lancé en cloche, retombe 35 m devant après 0,9 s (cible visible au sol dès le lancer), zone de 3 m ; culbute 1,0 s. Réplique : **« Hein ? »** | 28 s |
| **Dominique de Villepin** | Déclaré (La France humaniste) ; sondage à revérifier | Moyen | 4 | 2 | 3 | 3 | Limousine diplomatique bleu nuit `#1A3755`, filets or `#C9A24B`, fanions, pilote en costume gris argent | **Tirade** : onde de choc devant (cône 12 m / 60°) ; écarte les karts de 3 m sur le côté, puis vmax ×0,6 pendant 1,0 s ; détruit les objets posés | 26 s |
| **Nathalie Arthaud** | Déclarée (LO) ; sondage à revérifier | Léger | 2 | 4 | 5 | 1 | Vélo-cargo motorisé rouge LO `#AA0000` et blanc, mégaphone | **Grève** : piquet de 3 m de large (palettes et pancartes, aucune personne) posé 3 m derrière pendant 6 s ; il se comporte comme un mur, on glisse vers son bout ; un bouclier le traverse une fois | 24 s |
| **Emmanuel Macron** _(invité)_ | Président, ne se représente pas | Moyen | 4 | 3 | 2 | 3 | Kart « Jupiter » marine `#1F2A6B` et jaune `#FFD600` (inversion d'Attal), double bande, étoiles dorées | **En même temps** : **à la fois** un boost (1,2 s ×1,35) **et** un bouclier (4 s, absorbe 1 coup, sauf la Motion de Censure). Pendant le boost, le kart laisse **deux traînées**, une rouge `#E53D40` à gauche ET une bleue `#0066CC` à droite. Réplique : bulle « En même temps… » à l'activation (1,0 s) puis **« For Sure ! »** à la fin du boost (1,5 s) ; « For Sure ! » aussi lors d'un dépassement pour le podium et à l'arrivée | 30 s |
| **Angela Merkel** _(invitée)_ | Retraitée de la politique | Lourd | 3 | 2 | 2 | 5 | Chancellerie-mobile noir doux `#1F1F23`, panneaux turquoise `#1FA89A` ; pilote en blazer turquoise (variantes de blazer en skin M5) | **Raute** : bouclier en losange pendant 5 s qui renvoie le 1er projectile à son lanceur ; s'il expire intact, boost « Wir schaffen das » de 0,8 s | 30 s |
| **Friedrich Merz** _(invité)_ | Chancelier fédéral | Lourd | 5 | 1 | 2 | 4 | Kart orange `#FF8C00` très allongé, damier noir `#151518`, ailerons et hélice | **Coucou du Sauerland** : petit avion qui largue une caisse sur le kart le plus proche devant (≤ 80 m), 1,3 s après ; culbute 0,8 s. Personne à portée : boost « Rückenwind ! » de 0,6 s ×1,30 | 30 s |
| **Teddy Riner** | Déclaré (indépendant, 9/11/2026 ; « La France qu'on veut ») ; sondé 1 à 4,5 % | Lourd | 4 | 2 | 1 | 5 | **Tatami roulant** : kart bleu judo `#1F4FA8` bordé de blanc ; pilote en judogi blanc, ceinture noire `#111111`, médailles d'or autour du cou | **Ippon** : saisit le kart le plus proche à ≤ 6 m, devant ou à côté (pas derrière), et le projette : culbute 1,0 s puis vmax ×0,6 pendant 1,0 s. Si aucun kart à portée : boost « Hajime ! » de 0,6 s ×1,30. Réplique : **« Ippon ! »** | 28 s |
| **François Hollande** _(ancien)_ | Ancien président (2012-2017) | Moyen | 2 | 3 | 4 | 3 | **Pédalo à roues** : deux flotteurs roses `#E75480`, pont blanc, pédalier, roue à aubes à l'arrière, petit nuage gris sur une tige à gauche | **Courbe inversée** : après 1,5 s, boost 1 s ×1,3 ; le kart classé juste devant (≤ 40 m) ×0,75 pendant 1 s. En vol plané, l'attente se prolonge | 28 s |
| **Philippe Poutou** _(ancien)_ | Ancien candidat (2012, 2017, 2022) | Léger | 2 | 4 | 4 | 2 | **Chariot d'atelier** en tôle grise `#5C6470`, caisse à outils rouge `#E2231A`, clé plate géante en aileron, « 8 » peint à la main | **Photo sans moi** : intouchable 3,5 s, sauf Motion de Censure et chocs entre karts ; aucun boost | 24 s |
| **Christine Boutin** _(ancien)_ | Ancienne ministre, candidate en 2002 | Moyen | 2 | 4 | 3 | 3 | **Maisonnette** crème `#FFF1DA` : toit bleu à deux pans derrière elle, volets `#7CC4EE`, cheminée, boîte aux lettres, barrière blanche | **Maison à 15 €** : maisonnette de 4 m, 6 m derrière, 8 s ; ×0,6 pendant 0,8 s, une fois par rival ; 4 m libres garantis | 26 s |
| **Jean Lassalle** | Déclaré, déjà candidat en 2017 et 2022 | Lourd | 3 | 3 | 2 | 4 | **Charrette de berger** en bois et vert `#4E8B3A`, roues à rayons, deux cloches, bâton, mouton tourné vers les poursuivants | **Se canto** : tous les karts à 14 m, ×0,7 pendant 1,2 s | 28 s |
| **Jacques Cheminade** _(ancien)_ | Ancien candidat (1995, 2012, 2017) | Léger | 5 | 2 | 3 | 2 | **Fusée couchée** blanche `#DDE3EE`, cône et trois ailerons rouge martien `#C1440E`, hublots, tuyère | **Gravité lunaire** : karts au sol à 15 m, adhérence ×0,55 pendant 1,2 s : ils glissent vers l'extérieur sans perdre de vitesse | 28 s |
| **Ségolène Royal** _(ancien)_ | Ancienne candidate (2007), ancienne ministre | Léger | 4 | 2 | 4 | 2 | **Roadster crénelé** rose pâle `#F7B6CF`, bouclier prune `#7A1F4B` en proue et à la poupe, deux tourelles à l'arrière | **Bravitude** : bouclier 5 s, 1 coup sauf Motion de Censure ; le coup encaissé donne un boost 1 s ×1,35. Rien si personne ne la touche | 26 s |
| **Nicolas Sarkozy** _(ancien)_ | Ancien président (2007-2012) | Moyen | 3 | 4 | 2 | 3 | **Grosse basket** bleue `#4FA3FF` et blanche, lacets en relief, chronomètre au talon et au tableau de bord, sans marque | **Jogging présidentiel** : trois boosts de 0,5 s ×1,3, espacés de 0,3 s ; une culbute ou une glissade arrête la série | 24 s |
| **François Bayrou** _(ancien)_ | Ancien Premier ministre (2024-2025) | Lourd | 3 | 3 | 2 | 4 | **Tracteur** orange `#E0601A`, grandes roues arrière, cheminée verticale à gauche, phares ronds, gerbe de blé | **Tracteur** : boost 1,4 s ×1,25 ; chaque kart à moins de 2,4 m est écarté (5 m/s) et ralenti (×0,8, 0,5 s), une fois par usage ; aucune protection | 28 s |
| **Valérie Pécresse** _(ancien)_ | Ancienne candidate (2022) | Moyen | 4 | 1 | 4 | 3 | **Berline** décapotée, deux tiers pervenche `#5B6FB5` à gauche, un tiers blanc à droite, jauge à trois cases à l'arrière | **Deux tiers, un tiers** : bouclier 4 s (1 coup, sauf Motion de Censure), puis boost 2 s ×1,25 même s'il a servi ; une culbute ou une glissade annule la suite | 28 s |
| **Benoît Hamon** _(ancien)_ | Ancien candidat (2017), ancien ministre | Léger | 3 | 3 | 5 | 1 | **Petit kart vert** `#17A673`, distributeur de pièces rond à l'arrière avec manette et bac, cœur rouge | **Revenu universel** : boost 1,4 s ×1,35 pour lui, 0,6 s ×1,15 pour tous les autres karts en course | 28 s |
| **Nicolas Dupont-Aignan** | Déclaré, déjà candidat en 2012, 2017 et 2022 | Léger | 4 | 3 | 4 | 1 | **Plateau de télévision** violet `#5A55D6`, pupitre, panneau arrière à flèche de sortie, deux projecteurs jaunes | **Sortie de plateau** : boost 0,9 s ×1,3 ; fauteuil 3 m derrière, 12 s : le premier rival qui le touche glisse 0,8 s, vitesse ×0,5 | 26 s |
| **Marine Tondelier** _(ancien)_ | Secrétaire nationale des Écologistes | Moyen | 2 | 5 | 2 | 3 | **Brouette-potager** vert anis `#9BE02F` pleine de terre : salades, fanes de carottes, trois poireaux dressés, brancards en bois, petite roue à l'avant ; une veste verte de rechange sur un cintre, à gauche | **Sous la pédale** : boost ×1,3, durée fixée au déclenchement selon la place ramenée sur 8 : 0,6 s en tête, 2,2 s en dernière place | 28 s |
| **Eva Joly** _(ancien)_ | Ancienne candidate (2012) | Léger | 3 | 2 | 5 | 2 | **La Monture** : lunettes géantes vert vif `#14C84B` sur coque menthe `#BFF0CF`, deux cercles devant les roues avant, pont sur le capot, branches recourbées à l'arrière | **Sobriété** : pendant 1,5 s, coupe les boosts des karts à 60 m devant, une fois par kart, sans culbute ni ralentissement ; rien à couper : boost 0,8 s ×1,3 | 26 s |
| **José Bové** _(ancien)_ | Ancien candidat (2007) | Lourd | 2 | 4 | 2 | 4 | **La Fenaison** : charrette à foin olive `#8A8F2A`, roues de bois à rayons, une botte ronde devant, deux derrière, gerbe de blé à gauche | **Transhumance** : à 25 m devant, 5 brebis vont et viennent sur la largeur pendant 6 s ; contact : ×0,6 pendant 0,8 s, sans culbute, une fois par kart, lui compris | 28 s |
| **Olivier Besancenot** _(ancien)_ | Ancien candidat (2002, 2007) | Léger | 2 | 5 | 4 | 1 | **Triporteur de courrier** crème `#F2EFE8`, caisse rouge débordant d'enveloppes, sacoches de cuir ; ni jaune ni logo | **Tournée du facteur** : un objet livré aussitôt ; emplacement déjà pris : boost 0,8 s ×1,3 | 30 s |
| **Arlette Laguiller** _(ancien)_ | Ancienne candidate (6 fois, 1974-2007) | Léger | 2 | 3 | 5 | 2 | **La Ronéo** : duplicateur rouge `#E03127`, gros rouleau noir devant, manivelle à gauche, pile de tracts et feuilles envolées ; aucun texte | **Tous ensemble** : un lien la tire vers le kart de devant (40 m au plus), ×1,25 pendant 3 s ou jusqu'au contact ; sans cible : boost 0,8 s ×1,3 | 26 s |
| **Jean-François Copé** _(ancien)_ | Maire de Meaux (LR), ancien ministre | Léger | 4 | 3 | 3 | 2 | **Meule de brie** couchée sur un plat bleu `#2457C5`, une part découpée devant et posée en aileron ; aucune étiquette | **Décomplexé** : 5 s pendant lesquelles ses mini-turbos chargent 2 fois plus vite | 26 s |
| **Robert Hue** _(ancien)_ | Ancien candidat (1995, 2002) | Lourd | 3 | 1 | 4 | 4 | **La Chrysalide** : petit bus rond rouge brique `#A8322D` à trois anneaux de chenille, antennes, ailes de papillon repliées sur les flancs | **La Mutation** : 6 s avec les qualités du kart classé juste devant (en tête : du deuxième), et un élan 0,5 s ×1,3 | 28 s |
| **Christiane Taubira** _(ancien)_ | Ancienne ministre de la Justice, candidate en 2002 | Léger | 5 | 1 | 4 | 2 | **La Plume** : grand livre ouvert bleu nuit `#283A8F`, nez en bec de plume doré, plume en aileron, encrier | **Tenir bon** : boost 0,8 s ×1,3, puis 6 s pendant lesquelles les coups reçus durent 3 fois moins | 28 s |
| **Sylvain Durif** | Candidat déclaré | Léger | 4 | 1 | 5 | 2 | **Flûte de pan à roues** : longs tuyaux dorés en éventail devant et en aileron, châssis violet, étoiles ; allongé | **Vague de paix** : 4 s, à moins de 15 m de lui (lui compris), aucun objet ni pouvoir ne part ; rien n'est perdu | 28 s |
| **Jean-Marie Le Pen** _(ancien, jamais tiré au sort)_ | Ancien candidat (cinq fois, 1974-2007) | Lourd | 3 | 4 | 1 | 4 | **Chalutier à roues** sarcelle `#1F6F73`, petite cabine, bouées orange, casiers à l'arrière | **Encore candidat !** : 8 s ; à la fin du premier coup reçu, il retrouve sa vitesse d'avant ; aucun coup : boost 0,6 s ×1,3 | 26 s |
| **Coluche** _(ancien)_ | Humoriste, candidat en 1981 (retiré) | Léger | 2 | 4 | 5 | 1 | **La marmite** : émail jaune, couvercle qui fume, louche en aileron ; aucun logo | **Fou rire** : à moins de 15 m, plus aucun drift pendant 3 s, élan 0,5 s ×1,3 ; personne : boost 0,8 s ×1,3 | 28 s |
| **Édouard Balladur** _(ancien)_ | Ancien Premier ministre, candidat en 1995 | Lourd | 2 | 3 | 3 | 4 | **La chaise à porteurs à roulettes** : caisse ardoise, rideaux ivoire, deux brancards dorés | **Arrêtez-vous !** : 2 s ; à 60 m devant au plus, personne ne roule plus vite que lui ; personne devant : boost 0,8 s ×1,3 | 30 s |
| **Charles de Gaulle** _(ancien)_ | Ancien président (1959-1969) | Lourd | 5 | 2 | 1 | 4 | **Le poste de télévision** des années 1960 : bois verni, écran bombé, antenne en râteau | **Prendre de la hauteur** : 2 s au-dessus des pièges, des tirs et des karts, vitesse ×1,1 | 30 s |
| **Jacques Chirac** _(ancien)_ | Ancien président (1995-2007) | Moyen | 5 | 2 | 2 | 3 | **La pomme roulante** : rouge, entière, feuille en antenne, cageot derrière | **Poignées de main** : 8 s ; boost 0,7 s ×1,25 par kart doublé, trois au plus ; élan d'entrée 0,5 s | 26 s |
| **Valéry Giscard d'Estaing** _(ancien)_ | Ancien président (1974-1981) | Léger | 3 | 2 | 5 | 2 | **L'accordéon** : deux caisses bleu ciel, long soufflet, touches nacrées | **L'Accordéon** : 8 s ; aspiration à 35 m au lieu de 14, pleine en 0,5 s ; élan 0,6 s ×1,3 | 26 s |
| **François Mitterrand** _(ancien)_ | Ancien président (1981-1995) | Lourd | 2 | 2 | 4 | 4 | **La pyramide de verre** : panneaux bleutés, arêtes de métal | **La Force tranquille** : la vitesse max monte de ×1 à ×1,15 en 8 s ; un coup reçu y met fin | 26 s |
| **Donald Trump** _(invité)_ | Président des États-Unis | Moyen | 4 | 3 | 2 | 3 | **Porte-conteneurs doré** : trois conteneurs empilés derrière le siège, cravate rouge géante en banderole | **Droits de douane** : boost 1 s ×1,3 dans tous les cas ; chaque rival à moins de 18 m paie 2 pièces (4 au plus en tout) ; sans pièce, ×0,75 pendant 1 s | 30 s |
| **George Washington** _(invité)_ | 1er président des États-Unis (1789-1797) | Lourd | 4 | 1 | 3 | 4 | **Barque à roues** en bois `#7A5230`, plat-bord chamois `#E3C58A`, proue dorée, rames rangées à bord, drapeau à treize étoiles à gauche | **Traversée du Delaware** : boost 3 s ×1,12 ; ni l'herbe ni les pièges ne l'arrêtent, les tirs oui | 30 s |

**Choix du circuit.** Cliquer ou toucher une ville la choisit seulement ; le survol ne change rien. On règle ensuite variante, difficulté et tours, puis « Lancer la course » (ou Entrée) lance.

**Carte « Surprise »** (dernière de la grille). Elle se choisit comme une ville ; « Un circuit et une fête au hasard » remplace alors la variante, tours et difficulté restent réglables. « Lancer la course » tire un circuit (chances égales), puis un de ses modes (chances égales, Normal et Miroir compris), jamais deux fois de suite le même couple dans la session. Sont exclus le circuit d'essai, Les Marches du pouvoir (trop dures pour être imposées ; `SURPRISE_EXCLUDED`, `src/ui/surprise.ts`) et les circuits grisés par le mode de jeu. Le tirage est affiché au départ ; « Recommencer » et « Rejouer » gardent le même, et les records vont au vrai circuit. Les modes viennent du registre : une nouvelle variante entre d'elle-même dans le tirage.

**Fêtes de saison.** Selon la date de l'appareil (jour et mois, l'année ne compte pas), le menu met en avant un mode de fête, sans rien imposer : une étoile sur la carte de la ville et sur le bouton du mode, et une pastille sur l'écran titre, « En ce moment : Nuit de Noël ». La pastille mène au choix du pilote, puis à l'écran circuit avec cette ville et ce mode déjà choisis ; la course ne part pas seule. Sans la pastille, rien n'est présélectionné, et aucun mode n'est masqué hors saison. Sur un petit téléphone (380 px de haut ou moins), la pastille n'est pas montrée, les étoiles si. Table unique : `SEASONS`, `src/ui/seasons.ts`.

| Période (jours inclus) | Mis en avant |
|---|---|
| 1er décembre – 6 janvier | Nuit de Noël (La Chambre) |
| 5 – 12 décembre, prioritaire sur Noël | Nuit, Fête des Lumières (Lyon) |
| 25 janvier – 5 mars | Carnaval (Venise) |
| 1er – 15 mai | Hafengeburtstag (Hambourg) |
| 10 – 25 août | Tapis de fleurs (Bruxelles) |
| 26 août – 12 septembre | Sortie d'école (Caventou) |
| 1er – 8 septembre, prioritaire sur la rentrée | Braderie (Lille) |
| 13 – 30 septembre | Course d'anciennes (Hambourg Parc Planétarium) |
| 5 – 12 novembre | Nuit de 1989 (Berlin) |

**Choix du pilote.** Portraits sur la couleur du kart, nom de famille, fiche fixe, réouverture sur le dernier pilote, dans son onglet. Cinq onglets, les mêmes partout : un joueur, à deux, Relais, en ligne, téléphone (demande du PO, 2027-01-02) :

| Onglet | Pilotes |
|---|---|
| **Candidats 2027** (15, ouvert par défaut) | Arthaud, Attal, Dupont-Aignan, Durif, Glucksmann, Lassalle, M. Le Pen, Lisnard, Mélenchon, Philippe, Retailleau, Riner, Roussel, Villepin, Zemmour |
| **Présidents français** (7) | Chirac, de Gaulle, Giscard, Hollande, Macron, Mitterrand, Sarkozy |
| **Figures françaises** (19) | Balladur, Bardella, Bayrou, Besancenot, Boutin, Bové, Cheminade, Coluche, Copé, Hamon, Hue, Joly, Laguiller, J.-M. Le Pen, Pécresse, Poutou, Royal, Taubira, Tondelier |
| **Invités du monde** (4) | Merkel, Merz, Trump, Washington |
| **A → Z** (45) | Tous, et les pilotes de l'Atelier |

- Toujours par nom de famille, accents et particule ignorés : « de Gaulle » à G, « Le Pen » à L. « + Mon pilote » et les pilotes de l'Atelier sont au bout de chaque onglet.
- Le groupe se déduit de `group` (`src/data/driverGroups.ts`) : `candidat`, puis la liste des présidents français, puis `invite` = étranger, sinon figure française. Un nouvel étranger n'a rien à y inscrire. `cast` n'est plus affiché ; ni lui ni l'onglet ne changent le tirage des bots ou le jeu en ligne.
- « A → Z » est retenu pour chaque joueur (`elysee-kart.driver-sort`, dans la sauvegarde).
- « Au hasard » tire dans l'onglet affiché, jamais un pilote `neverDrawn`, ni un pilote de l'Atelier hors de « A → Z ». Le joueur 2 sans pilote mémorisé se voit proposer le suivant du même onglet.
- **À deux sur un écran, les deux choisissent en même temps** (demande du PO ; `src/ui/duoPick.ts`, `duoScreen.ts`) : chacun a **sa liste et ses onglets**, J1 à gauche (jaune), J2 à droite (cyan) ; changer de groupe ne bouge jamais la liste de l'autre. Un groupe tient sans défiler en 1280×720 ; « A → Z » défile avec le curseur. Chacun se déplace avec ses directions de pilotage et valide avec sa touche Drift ; la même touche annule. Manette : celle du joueur, A et B. Flèches : au premier joueur pas prêt, sauf si l'un des deux pilote avec ; Entrée de même. Un clic agit pour le joueur de la moitié cliquée ; déjà prêt, il change ainsi d'avis. Échap annule le dernier choix, sinon retour. Un pilote validé est pris. En Coalitions, chacun choisit aussi son camp avec ses touches. Les deux prêts, la suite vient seule (0,65 s). Relais et téléphone : J1 puis J2.
- Ordinateur : 10 colonnes (12 ou 13 de A à Z), chaque onglet tient sans défiler en 1280×720, même avec 4 pilotes perso. Salon en ligne : 10 colonnes, 2 rangées. Téléphone : grille défilante, 1er appui pour voir, 2e appui ou « Choisir » pour valider.
- Clavier et manette : haut depuis la 1re rangée mène aux onglets, gauche et droite en changent aussitôt, bas ou Entrée revient aux pilotes. À deux, chacun fait de même avec ses directions.

**Adversaires.** Tirés au sort parmi tous les pilotes débloqués, sans doublon, avec la graine de course. En Grand Prix, un seul tirage pour toute la coupe. En ligne, même liste pour tous.

**Code de partage de l'Atelier.** Version 2, préfixe `EK2.`, pouvoir sur 6 bits (64 choix) ; les codes v1 sont toujours lus. Un nouveau pouvoir s'ajoute à la fin de `CUSTOM_SIGNATURE_IDS`.

Tous les pilotes totalisent 12 points. Répartition (recomptée) : 5 légers (Bardella, Attal, Lisnard, Zemmour, Arthaud), 4 moyens (Philippe, Glucksmann, Villepin, Macron), 7 lourds (Le Pen, Retailleau, Mélenchon, Roussel, Merkel, Merz, Riner). Bertrand (moyen) remplacé par Riner (lourd) ; à surveiller au QA M3. Riner est **le plus lourd du jeu** (Poids 5, comme Roussel et Merkel) avec la pire maniabilité : il gagne les chocs mais paie chaque épingle. Son Ippon a une portée très courte (6 m) : puissant au contact, inutile en tête isolée, d'où le boost de repli. Roster M2 par défaut (8), inchangé : Le Pen, Philippe, Attal, Retailleau, Mélenchon, Glucksmann, Macron, Merkel.

**Pouvoirs des deux écologistes** (`docs/pilotes-3.md`, constantes dans `src/items/itemTuning.ts`)
- **Sous la pédale** : durée = `SIG_PEDALE_TIME_FIRST` 0,6 + (`SIG_PEDALE_TIME_LAST` 2,2 − 0,6) × (place sur 8 − 1) / 7, boost `SIG_PEDALE_MULT` ×1,3. Aucune protection ; le hors-piste freine normalement. Une pédale et une jauge à 8 crans derrière le kart, un cran par place.
- **Sobriété** : fenêtre `SIG_SOBRIETE_TIME` 1,5 s, portée `SIG_SOBRIETE_RANGE` 60 m ; un boost à qui il reste moins de `SIG_SOBRIETE_MIN_BOOST` 0,3 s est ignoré. Un bouclier est consommé et le boost continue, mais seulement si le kart booste. Fusée, étoile, vol plané et intouchables : ignorés. Aucune pièce ni aucun ballon perdus. Repli `SIG_SOBRIETE_FALLBACK_TIME` 0,8 s ×1,3 : tout de suite si personne n'est devant, sinon en fin de fenêtre si rien n'a été coupé ; une culbute l'annule.
- **Bots** (`src/ai/aiTuning.ts`) : Tondelier tire en ligne droite si elle est 5e sur 8 ou plus loin, sinon après 6 s de jauge pleine. Joly tire si un rival à 50 m devant a encore 0,5 s de boost, sinon après 6 s, en ligne droite.
- **En ligne** : l'hôte décide. L'événement `hit` coupe le boost chez l'invité, qui ignore ensuite les hausses de boost des instantanés pendant `NET_BOOST_CUT_GRACE` 0,25 s.

**Pouvoirs des six anciens candidats** (`docs/pilotes-4.md`, constantes dans `src/items/itemTuning.ts`)
- **Transhumance** (`SIG_TROUPEAU_*`) : troupeau de 3,8 m de large à 5 m/s, sans effet pendant les 0,4 première seconde. Il reste sur la route et laisse toujours plus de 6 m libres d'un côté (route de 16 à 18 m). Bouclier, étoile, fusée, vol plané et alliés : règles habituelles des pièges.
- **Tournée du facteur** (`SIG_TOURNEE_*`) : tirage normal de la boîte, comme s'il était 2 places plus loin, sans Censure, Fusée ni Immunité. L'hôte tire, l'invité reçoit.
- **Tous ensemble** (`SIG_ENSEMBLE_*`) : le lien lâche à 4 m, à plus de 60 m, ou si la cible arrive. La cible, alliée ou non, n'est ni freinée ni touchée.
- **Décomplexé** (`SIG_DECOMPLEXE_*`) : multiplie la charge du drift ; les paliers et la durée des mini-turbos ne changent pas. Sans drift, aucun gain.
- **La Mutation** (`SIG_MUTATION_*`) : qualités lues une fois, au déclenchement. L'apparence, le poids des chocs en Coalitions et le modèle copié ne sont pas modifiés. Au Relais, elle s'arrête au passage du témoin.
- **Tenir bon** (`SIG_TENIR_*`) : culbutes, glissades, ralentissements, pertes d'adhérence et éblouissements durent 3 fois moins ; seule la Censure garde sa durée. Aucun coup n'est évité : un ballon ou des pièces se perdent comme d'habitude.
- **Bots** (`src/ai/aiTuning.ts`) : chacun a sa règle dans `powerTactics.ts` ; tous visent le passage que laisse le troupeau.

**Pouvoirs de Durif et de Jean-Marie Le Pen** (`docs/pilotes-4.md` §4, `docs/pilotes-5.md`)
- **Vague de paix** (`SIG_PAIX_*`) : la zone suit Durif et vaut pour tous, alliés compris. Un appui retenu ne consomme ni objet ni jauge ; une fusée armée attend. Ce qui est déjà lancé continue. Retour visuel : pastille TRÊVE sur l'objet, jauge grisée, message à l'appui. En ligne, l'hôte seul dit qui est retenu (bit haut de l'octet `trickKind` de l'instantané).
- **Encore candidat !** (`SIG_ENCORE_*`) : le coup garde sa durée, seule la relance est effacée. La vitesse rendue exclut le boost en cours. La Motion de Censure n'est ni effacée ni comptée ; une remise en piste ne rend rien. S'arrête au passage du témoin.
- **Jamais tiré au sort** : `neverDrawn` dans `CharacterDef`, lu par `drawable()`. Jean-Marie Le Pen n'est ni bot (course, démo, Grand Prix, en ligne, Coalitions, Relais), ni proposé par « Au hasard », ni sur l'écran titre ; son pouvoir n'est pas dans l'Atelier. Il n'apparaît que si un joueur le choisit.

**Pouvoirs des six candidats d'autrefois** (`docs/pilotes-6.md`, constantes dans `src/items/itemTuning.ts`)
- **Fou rire** (`SIG_RIRE_*`) : un drift en cours s'arrête sans mini-turbo ; le bouton de drift ne fait plus rien, sauf en vol plané (il fait piquer). Un bouclier protège, Tenir bon divise la durée par 3, les alliés sont épargnés. « HA HA » saute au-dessus des karts touchés.
- **Arrêtez-vous !** (`SIG_ARRET_*`) : plafond recalculé à chaque pas sur la vitesse du lanceur, boost compris, jamais sous 0,6 fois la vitesse max du kart visé. Fusée, étoile et vol plané : ignorés. Mêmes protections que le Fou rire.
- **Prendre de la hauteur** (`SIG_HAUTEUR_*`) : le vol plané du jeu ne part que d'un tremplin « vol ». Ici le kart est soulevé de 2,4 m **à l'affichage** et protégé ; sa physique reste au sol : il tourne, prend les boîtes et suit les murs comme d'habitude, et l'herbe ne le freine pas. Ni piège, ni tir, ni choc entre karts ; la Motion de Censure l'atteint, les gros obstacles mobiles l'arrêtent.
- **Poignées de main** (`SIG_POIGNEES_*`) : compte un kart vu devant puis derrière, allié ou non, une seule fois. En Bataille, sans classement : un kart qui passe de devant à derrière à moins de 12 m.
- **L'Accordéon** (`SIG_ACCORDEON_*`, `SLIPSTREAM_WIDE_*` dans `physics/tuning.ts`) : 35 m, ±20°, remplissage 0,5 s. Le mini-boost d'aspiration et son délai de 2 s ne changent pas.
- **La Force tranquille** (`SIG_FORCE_*`) : ce n'est pas un boost : la Sobriété ne la coupe pas, l'herbe freine normalement. Culbute, glissade, ralentissement ou remise en piste y met fin.
- **Bots** : une règle chacun dans `powerTactics.ts`. Un bot pris de Fou rire prend ses virages sans drift.
- **En ligne** : l'événement `signature` porte les karts touchés ; chaque poste rejoue le drift interdit, le plafond, la hauteur, l'aspiration et la montée. Les boosts des Poignées de main viennent de l'hôte.
- **Équilibre** : banc de courses jumelles (150cc, avance prise sur la moyenne des rivaux 8 s après l'activation) : Coluche 0,37 s, Mitterrand 0,60 s (40 paires de courses, ± 0,07 à 0,09) ; Balladur 0,16 s, de Gaulle 0,28 s, Chirac 0,25 s, Giscard 0,46 s (120 paires, ± 0,02 à 0,04). Repères : Retailleau 0,11 s, Merz 0,15 s, Joly 0,29 s, Copé 0,36 s, Philippe 0,66 s. Réglés d'après ces mesures : élan de 0,5 s ajouté à Coluche (0,12 s sans lui) mais pas à Balladur, dont il relèverait le plafond, Mitterrand ramené de ×1,2 (0,85 s) à ×1,15

**Donald Trump, 45e pilote** (onglet « Invités du monde », parle anglais ; sous-titres français, allemand et anglais)
- **Allure** : la même que le convive du Repas présidentiel (mèche blonde, costume marine, cravate rouge sans fin). Ni logo, ni marque, ni slogan, ni casquette, ni drapeau. Kart porte-conteneurs doré ; parachute en cravate dépliée.
- **Droits de douane** (`SIG_TARIFF_*`, `src/items/powers/trump.ts`) : les rivaux à 18 m ou moins sont servis du plus proche au plus loin. Chacun paie 2 pièces (ou celle qui lui reste) ; à 4 pièces reçues, les suivants qui en ont passent. Un rival sans pièce roule à ×0,75 pendant 1 s. Un rival en boost est épargné, un bouclier bloque et se consomme, les alliés ne paient rien. Dans tous les cas : boost 1 s ×1,3 (`SIG_TARIFF_BOOST_*`).
- **Solde** : jamais négatif ; au-delà de `COIN_MAX`, les pièces reçues sont perdues. Sans pièces en jeu (Bataille), il ne reste que le ralentissement.
- **Bots** : deux rivaux à taxer à moins de 16 m, un seul après 3 s d'attente ; après 7 s, le boost seul en ligne droite (`AI_TARIFF_*`).
- **En ligne** : l'hôte décide ; l'invité rejoue une fois le paiement sur ses propres comptes, pour garder la même vitesse.
- **Textes** : deux citations seulement, les autres répliques sont inventées. Le bandeau d'info ne nomme pas le pouvoir et écarte pour lui quelques dépêches (`NEWS_AVOID` : recomptage, élection en suspens, attaque).
- **Relais** : hors des duos tirés au sort, comme Durif et Jean-Marie Le Pen.
- **Équilibre** : pas encore mesuré au banc de courses jumelles.

**Équilibrage des deux signatures revues (v0.2)**
- **Douane ! (Le Pen)** contre **Grève (Arthaud)** : la Grève est un mur court (3 m) qu'on doit contourner. La Douane est une barrière large (50 % de la piste) mais molle : elle ralentit (×0,6, 0,8 s) au lieu de bloquer. Les deux restent des pièges posés derrière, utiles surtout en tête. Le Pen, lourde et peu maniable, s'en sert pour défendre sa place, pas pour remonter.
- **En même temps (Macron)** vaut un *Coalition Boost* plus un demi *Bouclier Européen* (4 s au lieu de 8). Recharge de 30 s : plus lent que le Turbo Jeunesse d'Attal (18 s, boost seul), plus court que le 49.3 Turbo de Philippe (2,0 s, 32 s). Effet lisible : le kart accélère et brille, sans objet à suivre des yeux.

#### 4.2.1 Attal : terrasse « 1 000 bistrots » (2026-12-21)

Demande du PO : une allusion à la tournée des bars restée déserte (opération « 1 000 bistrots », septembre 2026, `docs/research-attal-riner.md`). À chaque **Turbo Jeunesse**, une **terrasse de bistrot vide** apparaît au bord de la route, devant Attal, du côté où il roule : store rayé, deux tables rondes avec **une seule tasse de café**, six chaises vides, ardoise sur chevalet « 1 000 BISTROTS — Étape n° 1 — Café : 1 » (blague de jeu, pas une citation). **Purement visuel** : aucune collision, aucun effet de jeu, la signature reste le boost 0,8 s ×1,45. Pas de boisson alcoolisée, aucun personnage (règle §1). Code : `ItemSystem.placeBistrot`, géométrie `makeBistrotGeometry` (`src/items/itemVisuals.ts`) : un seul `InstancedMesh`, 1 terrasse par pilote au plus, masqué quand aucune terrasse n'est affichée.

| Constante (`src/items/itemTuning.ts`) | Valeur | Rôle |
|---|---|---|
| `SIG_ATTAL_BISTROT_TIME` | 2,6 s | Durée d'affichage de la terrasse |
| `SIG_ATTAL_BISTROT_AHEAD` | 14 m | Distance devant le kart, le long de la piste, à l'activation |
| `SIG_ATTAL_BISTROT_EDGE_GAP` | 1,2 m | Écart au bord de la route (hors chaussée) |
| `SIG_ATTAL_BISTROT_POP` | 0,25 s | Durée de l'apparition et de la disparition (échelle) |

La terrasse reste fixe au sol : Attal la dépasse presque aussitôt, les poursuivants la croisent ensuite. Le gag se lit en passant, sans gêner la conduite.

### 4.3 Palette des partis

Source : `docs/party-colors.md` (V = vérifié, P/I = pressenti ou incertain, à ajuster à l'œil). Les couleurs du tableau §4.2 reprennent ces hex. `body` = carrosserie, `accent` = bandes et logos, `driver` = tenue du pilote.

| id | Parti | body | accent | driver | Sondage 2027 |
|---|---|---|---|---|---|
| `lepen` | RN | `#0D378A` | `#FFFFFF` | `#1B1B2F` | oui (Ifop 32 %) |
| `bardella` | RN | `#2E5FBF` | `#FFFFFF` | `#0D1B3D` | à revérifier |
| `philippe` | Horizons | `#0000BA` | `#FFC83D` | `#2A2A3A` | oui (14,4 %) |
| `attal` | Renaissance | `#FFD600` | `#0A2D6E` | `#1F2A6B` | oui (~4-5 %) |
| `retailleau` | LR | `#0066CC` | `#E1000F` | `#23324A` | oui (3-4 %) |
| `lisnard` | Nouvelle Énergie | `#00A0B0` | `#FF8A00` | `#F2F2F2` | oui (Ifop 17 %) |
| `melenchon` | LFI | `#56277E` | `#E53D40` | `#2B2B2B` | oui (Ifop 19 %) |
| `glucksmann` | Place publique / PS | `#FF8080` | `#8A1F5C` | `#F0529A` | oui |
| `roussel` | PCF | `#DD0000` | `#FFD700` | `#3A2A20` | à revérifier |
| `zemmour` | Reconquête | `#170066` | `#E4002B` | `#111111` | oui (3-4 %) |
| `villepin` | La France humaniste | `#1A3755` | `#C9A24B` | `#C8CCD4` | à revérifier |
| `arthaud` | LO | `#AA0000` | `#FFFFFF` | `#5A1A1A` | à revérifier |
| `riner` | Indépendant (candidat) | `#1F4FA8` | `#FFFFFF` | `#FFFFFF` (judogi ; ceinture `#111111`) | oui (1-4,5 %) |
| `tondelier` | Les Écologistes | `#9BE02F` | `#5A3A22` | `#1FA34A` | non (ancienne) |
| `joly` | EELV (2012) | `#BFF0CF` | `#14C84B` | `#2F3E46` | non (ancienne) |
| `bove` | Altermondialiste (2007) | `#8A8F2A` | `#E9CF7A` | `#5A4632` | non (ancien) |
| `besancenot` | LCR, NPA | `#F2EFE8` | `#D7263D` | `#C0392B` | non (ancien) |
| `laguiller` | Lutte ouvrière | `#E03127` | `#1E1E1E` | `#B8C4D0` | non (ancienne) |
| `cope` | UMP, LR | `#2457C5` | `#F5E6B8` | `#1C2238` | non (ancien) |
| `hue` | PCF | `#A8322D` | `#FFD9A0` | `#46424F` | non (ancien) |
| `taubira` | PRG, sans étiquette | `#283A8F` | `#E8B93B` | `#7B2D5E` | non (ancienne) |
| `durif` | Sans étiquette | `#3D2A6D` | `#F2C94C` | `#F4F1E8` | oui |
| `jmlepen` | FN | `#1F6F73` | `#F28C28` | `#2B2B3A` | non (ancien) |
| `coluche` | Sans étiquette (1981) | `#F2C230` | `#D7263D` | `#2F6FB5` | non (ancien) |
| `balladur` | RPR (1995) | `#4A6A8F` | `#F3EBD8` | `#2A2F45` | non (ancien) |
| `degaulle` | UNR (1965) | `#22386B` | `#C8102E` | `#2B2D33` | non (ancien) |
| `chirac` | RPR | `#C9342B` | `#6DB33F` | `#1F4FA0` | non (ancien) |
| `giscard` | RI, UDF | `#4FB3E8` | `#FFFFFF` | `#1F3A5F` | non (ancien) |
| `mitterrand` | PS | `#CFE3EE` | `#D6246E` | `#1E1E26` | non (ancien) |
| `trump` | aucun (invité) | `#C9962B` | `#D0202C` | `#1D2A4A` | non (étranger) |
| `macron` | Renaissance | `#1F2A6B` | `#FFD600` | `#0A1030` | invité |
| `merkel` | CDU | `#1F1F23` | `#1FA89A` | `#1FA89A` | invitée |
| `merz` | CDU | `#FF8C00` | `#151518` | `#6B6F78` | invité |
| `hollande` | Courbe inversée — le kart devant freine, toi tu files | Courbe qui descend puis remonte |
| `poutou` | Photo sans moi — intouchable pendant 3,5 s | Cadre photo vide |
| `boutin` | Maison à 15 € — une maisonnette gêne derrière toi | Maisonnette |
| `lassalle` | Se canto — ton chant ralentit tous les karts proches | Notes de musique |
| `cheminade` | Gravité lunaire — les karts proches glissent | Lune |
| `royal` | Bravitude — encaisse 1 coup et le change en boost | Cœur dans un écu crénelé |
| `sarkozy` | Jogging présidentiel — trois petits boosts à la suite | Basket |
| `bayrou` | Tracteur — boost qui écarte les karts frôlés | Tracteur |
| `pecresse` | Deux tiers, un tiers — bouclier, puis boost | Disque aux deux tiers |
| `hamon` | Revenu universel — boost pour tous, plus fort pour toi | Pièce à cœur partagée |
| `dupontaignan` | Sortie de plateau — boost, et un fauteuil reste derrière | Fauteuil vide |
| `tondelier` | Sous la pédale — boost plus long si tu es mal classé | Pédale et jauge à crans |
| `joly` | Sobriété — coupe les boosts des karts devant toi | Deux cercles verts autour d'une flamme barrée |
| `bove` | Transhumance — des moutons traversent devant | Brebis |
| `besancenot` | Tournée du facteur — un objet t’est livré | Enveloppe et traits de vitesse |
| `laguiller` | Tous ensemble — le kart devant te remorque | Deux chariots reliés, flèche |
| `cope` | Décomplexé — mini-turbos deux fois plus rapides | Roue et gerbe d'étincelles |
| `hue` | La Mutation — copie le kart devant pendant 6 s | Papillon |
| `taubira` | Tenir bon — les coups durent 3 fois moins | Plume qui écrit |
| `durif` | Vague de paix — trêve des objets autour de toi | Flûte de pan et ondes |
| `jmlepen` | Encore candidat ! — après un coup, ta vitesse revient | Boomerang et flèche de retour |
| `coluche` | Fou rire — les karts proches ne peuvent plus déraper | Visage qui rit |
| `balladur` | Arrêtez-vous ! — devant, pas plus vite que toi | Paume levée dans un rond |
| `degaulle` | Prendre de la hauteur — tu planes 2 s | Deux ailes et flèche vers le haut |
| `chirac` | Poignées de main — un boost à chaque kart doublé | Deux mains serrées |
| `giscard` | L'Accordéon — ton aspiration porte bien plus loin | Accordéon ouvert |
| `mitterrand` | La Force tranquille — ta vitesse monte peu à peu | Pente et flèche qui monte |
| `trump` | Droits de douane — boost, et les karts proches te paient | Guichet, barrière levée et pièce |
| `washington` | Traversée du Delaware — boost long, hors-piste ignoré | Barque |

**Partis partagés : comment on les distingue**
- **Le Pen / Bardella (RN)** : Le Pen = marine foncé `#0D378A` + blanc, flamme sur le capot. Bardella = bleu vif `#2E5FBF` + blanc, chevrons. Écart par la luminosité et le motif.
- **Attal / Macron (Renaissance)** : Attal = jaune `#FFD600` dominant + marine. Macron = inversion, marine `#1F2A6B` dominant + jaune, double bande et étoiles.
- **Merkel / Merz (CDU)** : Merkel = noir doux `#1F1F23` + turquoise `#1FA89A` (blazer). Merz = orange `#FF8C00` (P) dominant + damier noir.
- **Lisibilité des bleus** (8 karts à dominante bleue) : on les sépare par la luminosité (Horizons royal saturé, RN marine, LR moyen, Riner bleu judo + blanc, Reconquête violet nuit, Villepin bleu ardoise) et par le motif d'accent. Les pastilles au-dessus des rivaux (§8) utilisent la couleur `body`. Test QA M3 : 8 karts sur la grille, chacun identifiable à 40 m.

### 4.4 Répliques (`catchphrase`)

Bulle BD au-dessus du pilote (1,5 s) lors de l'activation de la signature, d'un dépassement pour le podium et de l'arrivée. Pas de voix enregistrée.

| id | Réplique | Origine |
|---|---|---|
| `macron` | « For Sure ! » (et « En même temps… » à l'activation : « En même temps… » 1,0 s, puis « For Sure ! » à la fin du boost) | Demande PO |
| `lepen` | « Contrôle ! » (à l'activation de Douane ! uniquement) | Mot neutre, qui renvoie à la mesure et pas à des personnes (§1) |
| `melenchon` | « La République, c'est moi ! » | Phrase publique (2018), assumée à nouveau par l'intéressé en octobre 2026 ; seule la phrase est reprise, sans aucune allusion au contexte |
| `zemmour` | « Hein ? » | Demande explicite du PO ; tic exagéré, satire assumée (non documenté par la recherche) |
| `riner` | « Ippon ! » (« Hajime ! » sur le boost de repli) | Vocabulaire du judo |
| autres | `null` pour l'instant ; propositions en M3 | — |

**Répliques vocales (`src/data/voiceLines.ts`, lues par `src/audio/Voice.ts`).** Chaque pilote a des phrases courtes (≤ 90 caractères) par moment ; une phrase est tirée au hasard, jamais deux fois de suite la même. Voix synthétiques parodiques, pas de vraies voix.

| Moment | Quand | Probabilité de parole (joueur / bot proche / bot lointain) |
|---|---|---|
| `signature` | Il déclenche son pouvoir (nom du pouvoir + effet) | 1 / 1 / 0,3 |
| `overtake` | Il double, gagne une place | 0,6 / 0,6 / 0,1 |
| `hit` | Il touche un rival avec un objet ou son pouvoir | 0,8 / 0,5 / 0,1 |
| `win` | Il gagne la course | 1 / 1 / 1 |
| 🆕 `hurt` (optionnel) | Il **se fait** toucher par un objet ou un pouvoir. Seuls les pilotes qui ont des répliques `hurt` réagissent (aucun tirage sinon). **Aujourd'hui : Teddy Riner seulement** | 0,7 / 0,5 / 0 (jamais quand il est loin) |

**Règle des citations (2026-12-21).** Une phrase présentée comme une citation réelle n'est reprise **mot pour mot** que si elle est **vérifiée** dans `docs/research-attal-riner.md` (source datée). Ces citations sont listées dans `VERIFIED_QUOTES` (`src/data/voiceLines.ts` : orateur, texte exact, date, source). La réplique ne peut que mettre une majuscule initiale, utiliser l'apostrophe typographique et ajouter une ponctuation finale. Tout le reste est une **petite phrase de jeu inventée**, marquée comme telle dans le code et jamais présentée comme une citation. Citations vérifiées actuelles :

| Pilote | Citation (texte de `VERIFIED_QUOTES`) | Source | Moment |
|---|---|---|---|
| `attal` | « c'est d'aller partout où sont les Français pour échanger avec eux très directement. » | L'Essentiel, 23/09/2026 (opération « 1 000 bistrots ») | `overtake` |
| `riner` | « le monde, il est méchant, le monde, il est dangereux » | 20 Heures de France 2, 29/11/2026 | `hurt` |
| `riner` | « ma première des guerres, ça sera de m'occuper des Français » | 20 Heures de France 2, 29/11/2026 | `win` |
| `riner` | « Moi je vais rester avec un langage clair, simple » | 20 Heures de France 2, 29/11/2026 | `overtake` |

Les blagues associées (« Tournée générale… il y a quelqu'un ? », « Langage clair, simple : Ippon. ») sont des phrases de jeu, pas des citations. Garde-fous §1 inchangés : ni procédure, ni vie privée.

### 4.5 Historique des décisions de contenu

| Date | Décision | Motif |
|---|---|---|
| 2026-12-20 | Couleurs des karts alignées sur les couleurs des partis (§4.3) | PO : « les couleurs des persos ne sont pas bonnes » |
| 2026-12-20 | **Xavier Bertrand retiré** (`bertrand`) | PO : pas de personnages non sondés ; absent des listes de testés 2027 |
| 2026-12-20 | **Teddy Riner ajouté** (`riner`), lourd, signature « Ippon » | PO ; candidat déclaré le 9/11/2026, sondé de 1 à 4,5 % |
| 2026-12-20 | Bardella, Roussel, Villepin, Arthaud conservés, sondage « à revérifier » | Listés testés, scores non relus |
| 2026-12-20 | Répliques Mélenchon « La République, c'est moi ! », Zemmour « Hein ? », Riner « Ippon ! » | PO |
| 2026-12-20 | **Bracelet électronique** sur le pilote Le Pen (visuel seul) ; garde-fou §1 assoupli en conséquence | Demande explicite du PO. Exception limitée à un clin d'œil visuel à un fait public et documenté, sans gameplay ni texte. **À réévaluer** si la situation judiciaire évolue (appel de Marine Le Pen en cours) |
| 2026-12-20 | Bracelet déplacé de la cheville au **poignet gauche** | Retour du lead : la carrosserie cachait la cheville |
| 2026-12-20 | Le Pen : **Chats-pitre** remplacé par **Douane !** (barrière de poste-frontière derrière elle) ; **éolienne démontée** sur le toit du kart ; réplique « Contrôle ! » | Playtest PO : la signature doit parler de ses positions sur l'immigration et les éoliennes. Nouvelle règle §1 : la satire vise la mesure, jamais des personnes migrantes, et aucun obstacle ne représente des personnes |
| 2026-12-20 | Macron : **En même temps** devient « boost ET bouclier à la fois » (remplace les deux karts-ombres) | Playtest PO : « on ne comprend pas à quoi sert son pouvoir ». Les leurres étaient invisibles en effet ; un boost et un bouclier se comprennent tout de suite |
| 2026-12-20 | Ligne de description courte + pictogramme pour chaque signature (§4.6) | Playtest PO : lisibilité des pouvoirs |
| 2026-12-21 | Attal : terrasse de bistrot vide à l'activation du Turbo Jeunesse (visuel seul, §4.2.1) | PO : allusion à la tournée des bars déserte |
| 2026-12-21 | Riner : citations de campagne vérifiées (29/11/2026) dans ses répliques ; nouveau moment `hurt` (§4.4) | PO : « ses citations ridicules récentes de campagne ». Seules les citations vérifiées sont reprises mot pour mot |
**Règles des signatures (A4)**
- Touche dédiée ; une seule signature active à la fois par kart.
- Les bots la déclenchent avec un délai aléatoire de 0 à 4 s après la recharge.
- Garde-fous : jamais de culbute de plus de 1,2 s, jamais de vol d'objet.
- Les pouvoirs de `src/items/powers` demandés en vol plané partent au poser. Ils ne touchent jamais un kart en vol plané, en fusée, en étoile ou arrivé. Le bot attend une situation utile (cible à portée, poursuivant proche, ligne droite) après son délai aléatoire.
- Adhérence réduite (`Kart.applyGripMult`) : le kart garde son élan au lieu de l'emporter dans sa rotation ; il glisse vers l'extérieur sans être freiné. Seule Gravité lunaire l'utilise.
- **Lisibilité** : l'effet d'une signature doit se comprendre en moins de 1 s, sans lire de texte. Une seule touche, un seul effet principal ; au plus un effet secondaire, s'il se voit sur le kart (bouclier, traînée).
- Noms des objets communs repris de l'énoncé : *Sondage-Téléguidé*, *Tract Glissant*, *Motion de Censure*, *Coalition Boost*, *Bouclier Européen* (§5). *49.3 Turbo* est la signature de Philippe.

### 4.6 Lisibilité des signatures (règle générale)

Chaque signature a une **ligne de description courte** (≤ 60 caractères, nom compris) et un **pictogramme** (icône 64 px, 2 couleurs, lisible à 32 px). Ils s'affichent à trois endroits :
- **(a) Écran de sélection** : sous la fiche du pilote, pictogramme + ligne.
- **(b) HUD** : quand la jauge est pleine, la jauge clignote et affiche « **C : <ligne>** » (bouton du haut sur manette) pendant 3 s, puis seulement le pictogramme + « C » tant que la signature n'est pas utilisée. Exemple : « C : 49.3 Turbo — boost 2 s qui ignore le hors-piste ».
- **(c) Pictogramme** : affiché à côté de la jauge en permanence, en gris pendant la recharge et en couleur quand la jauge est pleine.

| id | Ligne courte (champ `signature.short`) | Pictogramme |
|---|---|---|
| `lepen` | Douane ! — barrière derrière, coupe la moitié de la piste | Barrière rayée rouge et blanc + panneau STOP |
| `bardella` | Selfie-flash — éblouit les karts devant pendant 1 s | Téléphone avec éclair blanc |
| `philippe` | 49.3 Turbo — boost 2 s qui ignore le hors-piste | « 49.3 » sur une flèche |
| `attal` | Turbo Jeunesse — boost éclair, recharge rapide | Chronomètre + éclair |
| `retailleau` | Sifflet de l'Ordre — ralentit les karts juste devant | Sifflet + feu rouge |
| `lisnard` | Tapis Rouge — tapis boost devant, pour tout le monde | Tapis rouge déroulé |
| `melenchon` | Hologramme — un clone leurre qui encaisse 1 coup | Silhouette de kart translucide |
| `glucksmann` | Étoiles d'Europe — 12 étoiles bloquent 3 tirs | Cercle de 12 étoiles |
| `roussel` | Plateau de Fromages — 3 flaques de fondue derrière | Cloche à fromage |
| `zemmour` | Pavé — livre géant en cloche, fait culbuter | Gros livre en arc |
| `villepin` | Tirade — onde de choc qui repousse devant | Pupitre + ondes |
| `arthaud` | Grève — piquet derrière, bloque comme un mur | Mégaphone + barrière |
| `riner` | Ippon — projette le kart collé à toi, sinon boost | Ceinture noire nouée |
| `macron` | En même temps — boost ET bouclier, à la fois | Flèche + bouclier, moitiés rouge et bleue |
| `merkel` | Raute — bouclier qui renvoie le 1er tir | Losange des mains |
| `merz` | Coucou du Sauerland — avion qui largue une caisse devant | Petit avion + caisse |

**En ligne** : un invité voit les mêmes visuels que l'hôte, premiers pouvoirs compris (barrière, terrasse, sifflet, hologramme, étoiles, double traînée et bulle, losange, arc de l'Ippon), rejoués d'après les événements `signature`, `hit` et `shieldBlock` ; l'hôte garde seul les effets. Un visuel attaché au kart dure autant que chez l'hôte à partir de sa réception (retard rattrapé au-delà de `REMOTE_FX_GRACE` = 0,5 s) ; la barrière se ferme et se lève à l'heure de la course. Un invité revenu en cours d'effet ne voit de la barrière qu'un repère.

Règle d'écriture : verbe ou effet concret, chiffre seulement s'il aide (durée courte), aucun jargon interne (« vmax », « mult »). Toute nouvelle signature doit fournir sa ligne et son pictogramme avant d'entrer au roster.

---

## 5. Objets communs (19)

Boîtes à objets en rangées de 4 à 5 ; respawn en 2,0 s ; roulette de 1,2 s (un appui l'accélère).
v0.7 (retour PO « les cadeaux des derniers doivent être plus forts », « plus de cadeaux différents », « pictos plus clairs ») : 6 objets ajoutés, tirage selon le rang **et** l'écart au leader, pictogrammes refaits.

**Familles (une couleur + un pictogramme chacune)** : piège violet `#b05cff` · projectile (offensif, tir) rouge `#ff4b4b` · offensif de zone cramoisi `#ff2f7a` · boost ambre `#ffb000` · défense bleu `#3fa9ff`. Les signatures utilisent les mêmes couleurs de famille.

| Objet | Famille | Effet |
|---|---|---|
| **Tract Glissant** | Piège | Posé derrière, ou lancé 15 m devant. Contact : perte de contrôle 0,8 s, vitesse ×0,5. Disparaît au contact ou après 60 s |
| **Promesse de Campagne** *(v0.7)* | Piège | Fausse boîte « ? » posée 3 m derrière (faces inversées, « ? » à l'envers : repérable de près). Contact : glissade 1,0 s, vitesse ×0,45. Vie 45 s |
| **Sondage Express** | Projectile | Tir droit à 45 m/s, 3 rebonds sur les murs, durée de vie 6 s. Contact : culbute 1,2 s, vitesse ×0,2 |
| **Sondage-Téléguidé** | Projectile | Suit la spline puis se verrouille sur le kart juste devant (40 m/s). Contact : même effet. Gardé derrière soi, il bloque 1 coup |
| **Triple Sondage** *(v0.7, rattrapage)* | Projectile | 1er appui : 3 sondages en orbite (rayon 1,9 m), chacun bloque 1 projectile. Appuis suivants (≥ 0,25 s d'écart) : un Sondage-Téléguidé par appui. Touché ⇒ l'orbite est perdue |
| **Motion de Censure** | Offensif zone | Vole vers le 1er. Impact de rayon 5 m : vmax ×0,5 pendant 1,5 s, sans culbute. Esquivable si l'on est en boost au moment de l'impact. Jamais avant 30 s de course ; une seule à la fois |
| **Référendum** *(v0.7)* | Offensif zone | Le 1er et le 2e (hors lanceur) : vmax ×0,65 pendant 1,4 s, sans culbute. Urne au-dessus des karts visés |
| **Grève Générale** *(v0.7, rattrapage)* | Offensif zone | Tous les karts devant le lanceur : vmax ×0,7 pendant 1,5 s. Pancarte « pause » au-dessus d'eux |
| **Coalition Boost** | Boost | Boost 1,2 s ×1,35. +0,2 s par kart à moins de 15 m à l'activation (+0,6 s max). Bonus de queue (ci-dessous) |
| **Remaniement** *(v0.7, rattrapage)* | Boost | Méga-boost 2,4 s ×1,5, hors-piste ignoré, **intouchable** (traverse les pièges, détruit les projectiles, esquive la Censure) ; bouscule les karts frôlés à < 2,4 m (vmax ×0,7 pendant 0,6 s, poussée 5 m/s). Traînée tricolore. Bonus de queue |
| **Fusée Remontada** *(7e et 8e)* | Boost | Le kart suit la piste seul à 2,05 × vmax pendant 4 s visées (2,8 à 9 s), intouchable, puis rend la main en 0,6 s sur une portion sûre (sol, quasi droite, loin du vide et des tremplins) et reste protégé 0,8 s. Karts percutés : culbute 0,9 s, vitesse ×0,45 ; un bouclier encaisse. En vol plané, elle attend le retour au sol |
| **Immunité étoilée** *(5e à 8e)* | Boost | 6 s : vitesse ×1,3, accélération ×1,6, hors-piste sans ralentir, intouchable. Karts touchés : culbute 1 s, vitesse ×0,35. Un même kart n'est culbuté qu'une fois toutes les 2 s, jamais en vol plané |
| **Grosse Valise** *(2e à 8e)* | Boost risqué | Suspense de 0,6 s, puis 2 chances sur 3 d'un boost de 5 s ×1,75 (hors-piste ignoré), 1 sur 3 de 5 s dans la cage dorée. Le pari est affiché avant l'appui (§5.5) |
| **Révolution** *(très rare, 5e à 8e)* | Offensif zone | Le premier tiers de la course (3 sur 8), sauf le lanceur : annonce de 1,2 s, puis 3 s dans la cage dorée (§5.6) |
| **Coup d'État** *(très rare, dernier seulement)* | Offensif zone | Annonce de 2 s, puis le lanceur et le premier échangent leurs places ; l'ancien premier reçoit une Fusée Remontada (§5.7) |
| **Veste Retournée** *(Coalitions, humains seulement)* | Défense | Le joueur rejoint l'autre camp, un bot d'en face prend sa place ; boost de 1,2 s ×1,35 (§5.8) |
| **Fusion** *(très rare, 4e à 8e, hors ligne)* | Boost | Le kart s'accroche 8 s à celui classé juste devant : vitesse ×1,15, l'un dirige, l'autre drifte, une boîte donne un objet à chacun (§5.9) |
| **Bouclier Européen** | Défense | Bulle étoilée de 8 s qui absorbe 1 coup (sauf la Motion de Censure) |
| **Langue de Bois** *(v0.7)* | Défense | Anneau de planches 8 s : **renvoie** le 1er projectile à son lanceur (il devient un Téléguidé verrouillé), ou absorbe un piège / un ralentissement (Référendum, Grève). Pas la Censure |

Le Bouclier et la Langue de Bois parent aussi le Référendum et la Grève (consommés). Aucun effet ne dépasse 1,2 s de perte de contrôle (§4.2), sauf la cage dorée (§5.5), demandée par le PO : acceptée d'avance par le joueur (Valise), ou subie, annoncée et parable (Révolution, §5.6).
*Échange de place* : longtemps écarté, car téléporter un kart casserait les portes anti-raccourci. Le Coup d'État (§5.7) le permet, en échangeant aussi le tour et la porte attendue. Le Remaniement reste un méga-boost intouchable.

### 5.2 Tirage selon la position et l'écart au leader (v0.7)

Une ligne par place (course à 8). « Faibles/défensifs » = Tract, Express, Bouclier, Langue de Bois, Promesse. « Forts » = tout le reste. « Rattrapage » = Triple Sondage, Grève, Remaniement, Censure.

| Objet (%) | 1er | 2e | 3e | 4e | 5e | 6e | 7e | 8e |
|---|---|---|---|---|---|---|---|---|
| Tract Glissant | 30 | 21 | 15 | 10 | 5 | 2 | 0 | 0 |
| Sondage Express | 20 | 21 | 18 | 13 | 8 | 4 | 2 | 0 |
| Bouclier Européen | 22 | 15 | 10 | 8 | 6 | 4 | 2 | 0 |
| Langue de Bois | 13 | 10 | 8 | 6 | 5 | 4 | 2 | 0 |
| Promesse de Campagne | 15 | 12 | 9 | 7 | 5 | 3 | 0 | 0 |
| Sondage-Téléguidé | 0 | 12 | 16 | 18 | 17 | 14 | 8 | 2 |
| Coalition Boost | 0 | 7 | 12 | 17 | 17 | 15 | 11 | 8 |
| Triple Sondage | 0 | 0 | 5 | 8 | 12 | 14 | 13 | 9 |
| Référendum | 0 | 0 | 3 | 5 | 8 | 10 | 9 | 6 |
| Grève Générale | 0 | 0 | 0 | 0 | 3 | 6 | 10 | 9 |
| Remaniement | 0 | 0 | 0 | 0 | 0 | 5 | 12 | 19 |
| Motion de Censure | 0 | 0 | 0 | 2 | 4 | 6 | 8 | 8 |
| **Fusée Remontada** | 0 | 0 | 0 | 0 | 0 | 0 | 7 | 18 |
| **Immunité étoilée** | 0 | 0 | 0 | 0 | 2 | 5 | 8 | 14 |
| **Grosse Valise** | 0 | 2 | 4 | 6 | 8 | 8 | 8 | 7 |
| **Révolution** *(tirage à part, avant la table)* | 0 | 0 | 0 | 0 | 1,5 | 1,5 | 1,5 | 1,5 |
| **Coup d'État** *(tirage à part, avant la Révolution)* | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 8 |
| **Veste Retournée** *(Coalitions, tirage à part, après la Révolution, humains seulement)* | 0 | 6 | 6 | 6 | 6 | 6 | 6 | 6 |
| **Fusion** *(tirage à part, après la Révolution, hors ligne)* | 0 | 0 | 0 | 0,4 | 0,4 | 0,4 | 0,4 | 0,4 |
| **Forts** | 0 | 21 | 40 | 56 | **71** | **83** | **94** | **100** |

Règles (`src/items/roulette.ts`, constantes `ITEM_*` de `src/items/itemTuning.ts`) :
- **Ligne continue** = (rang − 1) ramené sur 8 places (`(rang−1)/(n−1)×7` si n karts) **+ recul d'écart** : `clamp((écart − 2 s) / 1,5 s, 0, 3)` lignes. On interpole entre les deux lignes voisines. Exemple : 3e à 6,5 s du leader ⇒ ligne 5 (« 6e »).
- **Écart** = (progression du leader − progression du kart) / 24 m/s (`ITEM_GAP_REF_SPEED`).
- **Dopage de rattrapage** : écart ≥ 6 s **et** ligne ≥ 5 (≈ 6e) ⇒ poids de rattrapage ×1,6 avant renormalisation (8e à 8 s : ≈ 70 % de rattrapage).
- **Le 1er** reste en ligne 0 et n'a **jamais** d'objet de rattrapage, ni Référendum ni Grève. Le 2e n'a jamais de Référendum. Censure : jamais avant 30 s, une seule à la fois.
- **Bonus de queue des boosts** : « queue » q = ligne/7 au moment du tirage (0 pour le 1er, 1 pour le 8e) ; Coalition et Remaniement : durée ×(1 + 0,35 q), multiplicateur + 0,06 q (8e : Remaniement 3,2 s ×1,56).
- **Plus de 8 karts** : le rang est ramené sur 8 (`rankOutOf8`), donc la place compte en proportion. À 12, chaque place reçoit au moins aussi fort que la précédente et le 12e tire comme le 8e d'une course à 8. La Fusée s'ouvre aux 11e et 12e, comme aux 7e et 8e à 8.
- **Grosse Valise** : ni en Bataille, ni au tutoriel, ni dans la Tournée du facteur. Pas un objet de rattrapage : aucun dopage.
- **Fusée** : jamais à moins de 5 s du leader, jamais en Bataille. **Étoile** : chances divisées par deux à moins de 3 s. Au 8e, un tirage sur deux donne fusée, étoile ou Remaniement dès 5 s de retard (35 % s'il est au contact).

### 5.3 Usage par les bots (v0.7)

Langue de Bois : comme le Bouclier (tir en approche, sinon après 5 s, ×3 en tête) · Promesse : un rival colle derrière (< 20 m), sinon après 9 s (en tête : jusqu'à 18 s) · Triple Sondage : orbite tout de suite, puis un tir à chaque nouveau délai d'objet · Référendum : dès le 3e rang · Grève : dès le 2e rang · Remaniement : tout de suite, sauf en l'air ou déjà en boost.

Grosse Valise : même chance que les humains ; dès le 3e rang, ouverte au sol hors boost ; 1er ou 2e, gardée 9 s (une boîte peut la remplacer) · Révolution : dès que deux karts peuvent être mis en cage, sinon après 9 s pour un seul ; jamais tirée par un bot en 50cc ; en 150cc et Élysée, un bot visé lève son Bouclier ou sa Langue de Bois s'il en a un · Coup d'État : tout de suite, au sol ; en 50cc et 100cc, jamais tiré ni lancé contre un humain en tête · Fusée : tout de suite, au sol · Étoile : dès qu'un rival est à moins de 45 m devant, sinon après 3 s. · Veste Retournée : jamais tirée, jamais utilisée · Fusion : dès qu'un kart est à portée devant ; en 50cc, jamais avec un joueur

### 5.4 Pictogrammes (v0.7)

`src/ui/itemIcons.ts` : SVG 48×48, une silhouette par objet remplie de la couleur de famille, contour sombre épais (3 px), détails blancs, **aucun texte**. Mêmes icônes dans le slot du HUD et la roulette, l'écran « Pouvoirs », la fiche « Nouvel objet » et les bandeaux. Planche : `docs/screenshots/item-icons.png`.
Tract = feuille + volute · Promesse = cube « ? » fêlé · Express = camembert + traits de vitesse · Téléguidé = camembert dans un viseur · Triple = 3 camemberts en orbite · Censure = marteau de séance · Référendum = urne + bulletin · Grève = pancarte « pause » · Coalition = 3 flèches fusionnées · Remaniement = flèches tournantes + éclair · Bouclier = écu à cercle d'étoiles · Langue de Bois = bulle de planches + flèche de renvoi · Grosse Valise = valise ouverte, billet à smiley, et dessous trois pastilles : deux flèches rondes, une cage carrée (la forme suffit sans la couleur) · Révolution = cage à oiseaux dorée au-dessus d'un podium à l'envers, marqué 1 · Coup d'État = fauteuil doré entre deux flèches, une qui monte, une qui descend. · Veste Retournée = veste à deux faces, framboise ‹ et indigo ›, sous une flèche qui tourne · Fusion = deux karts reliés par un gros nœud

### 5.5 Grosse Valise et cage dorée (2026-12-24)

Retour PO : « des énormes valises à billet : un bonus risqué, 2/3 d'avoir un très très gros boost, 1/3 en prison 5 secondes ». Règles d'origine : `docs/objets-2.md` §2.1 et §4. Code : `src/items/suitcase.ts`, `suitcaseVisuals.ts`, `Kart.startCage`.

**Valise** (constantes `VALISE_*` d'`itemTuning.ts`)

| Règle | Valeur |
|---|---|
| Avant l'appui | Trois pastilles sous la case (flèche, flèche, cage) et « 2 chances sur 3 ». Une boîte ramassée la remplace par un autre tirage : c'est la façon de refuser le pari |
| Appui | `VALISE_REVEAL` = 0,6 s de suspense au-dessus du kart, qui roule normalement ; rien ne trahit le résultat |
| Tirage | À l'appui, `VALISE_WIN_CHANCE` = 2/3, suite pseudo-aléatoire tirée de la graine de la course (`RaceContext.seed`). En ligne, l'hôte seul tire |
| Gagné | `VALISE_BOOST_TIME` = 5 s, `VALISE_BOOST_MULT` = ×1,75, hors-piste ignoré, pluie de billets. Le kart reste touchable |
| Perdu | `VALISE_CAGE_TIME` = 5 s de cage ; bouclier et Langue de Bois n'y changent rien et ne sont pas consommés |
| Après une cage | La Valise suivante gagne à coup sûr et l'affiche (trois flèches, « Cette fois, c'est sûr ! ») : jamais deux cages de suite |
| Cas limites | Fusée ou étoile en cours : appui refusé, objet gardé. En vol plané : armée, elle s'ouvre au poser. Ligne franchie pendant le suspense : rien |

**Cage** (constantes `CAGE_*` de `physics/tuning.ts`), réutilisable : `SuitcaseSystem.cage(kart, durée, avertissement)`.

| Règle | Valeur |
|---|---|
| Début | Au sol et maîtrisé seulement (pas sur un tremplin, en vol, en fusée, en étoile) ; chute ou replacement avant : annulée |
| Capture | Arrêt en `CAGE_STOP_TIME` = 0,3 s, puis montée de `CAGE_LIFT` = 3 m en `CAGE_LIFT_TIME` = 0,5 s. La hauteur est seulement dessinée : la place de course ne bouge pas |
| Pendant | Ni choc, ni objet, ni pièce, ni boîte, ni aspiration ; les autres passent dessous. Objet et pouvoir gardés, inutilisables. Le volant fait balancer la cage. « Replacer » est sans effet |
| Place | Le kart est ramené sur la chaussée (à `CAGE_EDGE_MARGIN` = 1,5 m du bord ; dans un raccourci, à `CAGE_SHORTCUT_LATERAL` = 1 m de son axe), face à la piste, lissage `CAGE_PLACE_RATE` = 5 /s |
| Sortie | À `CAGE_EXIT_SPEED_FRAC` = 60 % de la vitesse max, puis `CAGE_PROTECT_TIME` = 1,5 s sans choc ni objet, kart à 60 % d'opacité (`CAGE_PROTECT_OPACITY`) |
| Répit | `CAGE_COOLDOWN` = 20 s avant une autre cage |

**Équilibre** (banc `powers-bench.test.ts`, `BENCH_ITEM`, 5 circuits, 120 usages par ligne, avance sur la moyenne des 7 rivaux 8 s après) : gagnée +3,36 s (± 0,14) et +2,7 places ; perdue −5,73 s (± 0,20) et −3,1 places ; **en moyenne +0,33 s** et +0,8 place, hors Valise sûre. Fusée : +3,54 s (± 0,09) et +2,9 places. À ×1,6 (fiche d'origine), gagner ne rapportait que +2,62 s : −0,15 s en moyenne, d'où ×1,75. À ×1,85 (+3,83 s), gagner dépasserait la fusée.

**En ligne** (v22) : l'état tient dans l'octet `trickKind` (3 bits d'état, 1 bit « sûre ») ; en cage, les octets du vol plané portent le temps restant et la durée. Taille inchangée. L'invité lance le suspense à l'appui, l'hôte envoie le résultat, les deux le jouent au même pas.

### 5.6 Révolution (2026-12-24)

Demande du PO : « chance très faible d'avoir Révolution : les 3 premiers (le premier tiers) vont en prison pendant 3 secondes ». Règles d'origine : `docs/objets-2.md` §2.3, §3.2 et §5.1. Code : `src/items/revolution.ts`, `revolutionVisuals.ts` ; la cage est celle du §5.5, pas une copie.

| Règle | Valeur |
|---|---|
| Cibles | Places 1 à N, N = nombre de karts ÷ 3, arrondi (3 sur 8, 4 sur 12), choisies à l'appui |
| Lanceur dans le premier tiers | Épargné, non remplacé : deux karts en cage au lieu de trois |
| Annonce | `REVOLUTION_WARN` = 1,2 s : cocarde et ombre sur le kart, qui roule encore. Le visé lit « Révolution ! 3 s en cage », « Tu es dans le premier tiers de la course », et le nom du lanceur |
| Cage | `REVOLUTION_CAGE_TIME` = 3 s pour tous en même temps (un kart en l'air y entre au sol), puis compte à rebours |
| Bouclier, Langue de Bois | Parent la cage et sont consommés, à l'appui **ou pendant l'annonce** |
| Fusée, Étoile, Remaniement, Photo sans moi, kart en hauteur | Épargnés, aussi s'ils sont pris pendant l'annonce |
| Épargnés aussi | Kart arrivé, en cours de replacement, en cage, sorti de cage depuis moins de 20 s, Valise en train de s'ouvrir. Une chute pendant l'annonce l'annule |
| Personne à viser | Appui refusé, objet gardé : « Personne à mettre en cage ! » |
| Deux cages de suite | Répit de 20 s ; la Valise qui suit une cage gagne à coup sûr (§5.5) |
| Sortie côte à côte | Des karts en cage au même endroit sont reposés à `CAGE_EXIT_GAP` = 2,6 m l'un de l'autre (essais tous les `CAGE_EXIT_STEP` = 0,65 m, `CAGE_EXIT_TRIES` = 24), sur la chaussée. Sur une route trop étroite, seule la protection de 1,5 s joue |
| Lanceur | Aucune charge de pouvoir, aucun coup compté |

**Tirage** : un petit tirage à part, avant la table, avec sa propre suite pseudo-aléatoire. `REVOLUTION_CHANCE_SUM` = 6 % partagés entre les places à partir de la 5e sur 8 (`REVOLUTION_MIN_RANK`) : 1,5 % par boîte de la 5e à la 8e place ; à 12 karts, 1,2 % de la 8e à la 12e. Verrous `RARE_*` : pas avant 30 s, pas s'il reste moins d'un demi-tour au premier, **un seul objet très rare par course, Révolution et Coup d'État confondus** (`src/items/rare.ts`), 4 karts au moins, 100 m de progression depuis la boîte précédente. À moins d'un quart de tour de l'arrivée du premier, l'objet en main devient un Coalition Boost.

**Fréquence mesurée** (`BENCH_RARE`, 20 courses complètes de bots par ligne, 3 tours, 5 circuits) : 6,7 tirages permis par course à 8 karts et 7,5 à 12, soit **environ une course sur 10** (9,6 % des courses à 8, 8,6 % à 12). La fiche comptait sur 20 tirages et 2 % au total ; mesurée, elle n'aurait donné qu'une course sur 30, au lieu de la course sur 10 visée.

**Équilibre** (`BENCH_ITEM=revolution`, 71 usages, 8 s après l'appui) : lanceur +1,90 s (± 0,05) sur la moyenne des rivaux et +2,7 places ; chaque kart en cage −4,40 s et −4,4 places. Pour comparer, la Fusée rapporte +3,54 s.

**Mise en scène** : cocardes, bonnet qui saute au-dessus du lanceur, oiseau à bonnet dans la cage, confettis, petite fanfare de cinq notes (composition originale) et sifflet à coulisse jusqu'au « boing ». Ni arme, ni foule, ni personne réelle, ni mouvement actuel. À l'écran : « cage », jamais un autre mot.

**Modes** : course, Grand Prix, Coalitions (seuls les **adversaires** du premier tiers, aucun remplaçant), écran partagé, Relais, 12 karts, en ligne. Jamais en Bataille, au tutoriel, dans la Tournée du facteur, ni sur un circuit dont la liste `allowedItems` ne la cite pas.

**En ligne** (v23) : l'hôte seul tire, choisit et compte. État « cage annoncée » (6) dans les 3 bits existants, taille inchangée ; l'invité fait tomber sa cage au même pas que l'hôte. Joueur parti pendant sa cage : le bot la termine, et un joueur revenu retrouve le temps restant. Pause : le compte à rebours gèle chez tous.

### 5.7 Coup d'État (2026-12-25)

Le dernier échange sa place avec le premier. Règles d'origine : `docs/objets-2.md` §2.3, §3.2 et §5.2. Code : `src/items/coup.ts`, `coupVisuals.ts`, `swapSafe.ts`, `rare.ts` ; échange : `RaceManager.swapPlaces` et `Kart.swapTo`.

| Règle | Valeur |
|---|---|
| Lanceur | Dernier au moment du tirage. S'il est remonté entre-temps, l'objet marche encore, sauf s'il est premier |
| Annonce | `COUP_WARN` = 2 s : un fauteuil doré au-dessus des deux karts, trois notes de fanfare. Les deux lisent « Coup d'État dans 2 s ! » et le nom de l'autre |
| Cible | Le premier **à la fin de l'annonce** ; s'il change pendant l'annonce, le nouveau est prévenu |
| Attente | Les deux au sol, sur la route principale, sans cage, Fusée, replacement ni hauteur. `COUP_WAIT_MAX` = 4 s au plus, puis « Échange impossible : objet gardé ! » |
| Endroit sûr | `COUP_CLEAR` = 80 m de vrai sol devant, sans zone de vol plané ; aucun obstacle solide de `COUP_OBSTACLE_BACK` = 3 m derrière à `COUP_OBSTACLE_AHEAD` = 14 m devant, à moins de `COUP_OBSTACLE_SIDE` = 1,4 m sur le côté |
| Échange | Fondu de `COUP_FADE` = 0,25 s, puis chacun apparaît à la place de l'autre, à `COUP_EDGE_MARGIN` = 1,5 m du bord au moins, face à la piste |
| Échangés | Position, vitesse, tour, porte attendue, ligne de départ franchie, heure de début du tour |
| Gardés | Pilote, pièces, jauge, bouclier, camp ; objet du lanceur : consommé |
| Protection | `COUP_PROTECT_TIME` = 2 s sans choc ni objet pour les deux (la même qu'à la sortie de cage) |
| Consolation | L'ancien premier reçoit une **Fusée Remontada** à la place de son objet |
| Bouclier, Langue de Bois | Ne l'arrêtent pas et ne sont pas consommés, comme pour la Censure |
| Portes et tours | L'échange n'en compte aucun |
| Records | Ni le tour en cours ni le temps de course des deux karts ne valent un record ; leurs tours entiers suivants, si |

**Tirage** : `COUP_CHANCE` = **8 %** par boîte, pour le dernier seul, avec sa propre suite pseudo-aléatoire et les verrous `RARE_*` du §5.6. Un seul objet très rare par course, tous confondus : personne ne subit donc deux fois un tel coup.

**Fréquence mesurée** (`BENCH_RARE`, 50 courses complètes de bots par ligne, 3 tours, 5 circuits) : 1,8 tirage permis par course à 8 karts et 1,6 à 12, soit **une course sur 7,5** à 8 karts et **une sur 8,2** à 12. La fiche comptait 5 tirages à 2,5 % pour viser une course sur 8 ; mesurés, ces 2,5 % n'en donnaient qu'une sur 24.

**Mise en scène** : fauteuil doré à écharpe tricolore, qui tourne de plus en plus vite ; après l'échange, le nouveau premier garde le fauteuil sous des confettis (`COUP_CONFETTI` = 40, `COUP_SHOW_TIME` = 2,4 s, `COUP_SHOW_HEIGHT` = 2,7 m, `COUP_SHOW_SCALE` = 0,72), l'ancien a un tabouret bancal. Ni arme, ni uniforme, ni foule, ni événement ou personne réels.

**Modes** : course, Grand Prix, Coalitions, 2 joueurs (chacun son fondu et son message), 12 karts, en ligne. Jamais en Relais, Bataille, Conjugaison, contre-la-montre, au tutoriel, dans la Tournée du facteur, ni sur « Les Marches du pouvoir ».

**En ligne** : l'hôte seul tire, vise, attend et échange ; chaque étape est un événement `coup` (3 fondu, 2 fondu levé, 1 échange, 0 abandon). À l'échange, l'invité place son kart à sa nouvelle place, avancé du retard de réseau, et repart d'un historique vide. Un kart distant qui change de place d'un coup n'est jamais montré en chemin (`PoseBuffer`). Le code de l'objet est ajouté à la fin de `ITEM_CODES`.

### 5.8 Veste Retournée (2026-12-25)

Coalitions seulement : le joueur rejoint l'autre camp et un **bot** d'en face prend sa place. Règles d'origine : `docs/objets-2.md` §6. Code : `src/items/trahison.ts`, `turncoatBot` et `teamScoreAfter` (`src/core/teams.ts`), échange : `RaceManager.switchTeams`. Constantes : `TRAHISON_*` dans `physics/tuning.ts`.

| Règle | Valeur |
|---|---|
| Effet | Les deux karts échangent leur camp : toujours 4 contre 4 et 39 points. Leurs places ne changent pas |
| Quel bot | Non arrivé, place la plus proche ; à égalité un pilote « Sans boussole », puis le mieux classé |
| Humains | Jamais déplacés par un autre. Sans bot en face : ni tirage, ni usage (« Aucun bot en face : veste gardée ! ») |
| Tirage | `TRAHISON_CHANCE` = 6 % par boîte, humain classé `TRAHISON_MIN_RANK` = 2e ou plus loin, avec sa propre suite pseudo-aléatoire ; 100 m depuis la boîte précédente |
| Limites | Une par course ; jamais avant `TRAHISON_MIN_RACE_TIME` = 30 s ; dès que le premier entame son dernier tour, plus de tirage, et celle en main devient un Coalition Boost |
| Bonus | Boost de `TRAHISON_BOOST_TIME` = 1,2 s × `TRAHISON_BOOST_MULT` = 1,35 |
| Avant d'appuyer | Sous la case, à la place du nom : « Après : ‹ 17 – 22 › », le score qu'on aurait |
| Refuser | Une autre boîte la remplace, comme la Valise |
| Protections | Bouclier, étoile, saut et parachute sont sans effet sur elle. Cage et Vague de paix retiennent l'appui, comme pour tout objet |
| À l'arrivée | Le camp du moment compte. « Nouveau scrutin » repart des camps du départ (`RaceManager.startTeams`) |

**Aussitôt** : chocs, objets déjà posés ou lancés, visée des bots, aspiration et score lisent le camp en direct. Plaques et liseré se retournent en `TRAHISON_FLIP_TIME` = 0,6 s (couleur et chevron, les deux versions sont prêtes au chargement, sans draw call de plus) ; étiquette, classement, bandeau et minimap changent dès le premier instant.

**Messages** (`TRAHISON_MSG_TIME` = 3 s) : le lanceur lit son nouveau camp ; ses anciens alliés, qui les rejoint et que leur camp ne change pas ; les nouveaux, qui arrive et qui part. À deux sur un écran s'ajoute « Vous voilà adversaires ! » ou « Vous voilà alliés ! ». Aucune réplique propre à un pilote, et le journal n'écrit jamais l'objet à côté d'un nom de pilote (comme la Valise) : le lanceur est nommé par son pseudo ou « J1 ».

**Fréquence mesurée** (24 courses de 3 tours, Berlin, Paris et Lyon, un humain piloté par un bot) : 1,5 tirage permis par course, soit environ **une course sur 11** par joueur.

**Modes** : Coalitions, à 1 ou 2 joueurs et en ligne. Jamais ailleurs, ni sur « Les Marches du pouvoir », ni dans la Tournée du facteur.

**En ligne** : l'hôte seul tire et échange. L'événement `itemUse` porte le bot (`targetId`) et le nouveau camp (`team`). Un invité qui revient reçoit les camps du moment (message `camps`, ou le départ renvoyé après un rechargement) ; les résultats portent les camps finals. Un « stagiaire » au volant d'un absent garde l'objet et le camp, sans jamais s'en servir.

### 5.9 Fusion (2026-12-25)

Demande PO : « tu fusionnes ta liste avec le kart de devant ». Règles d'origine : `docs/objets-2.md` §7.1. Code : attelage `src/core/fusion.ts`, tirage et nœud `src/items/fusion.ts`, kart tiré `Kart.hookTo` / `towTo` / `unhook`. Constantes : `FUSION_*` dans `physics/tuning.ts`.

| Règle | Valeur |
|---|---|
| Cible | Kart classé juste devant, à `FUSION_RANGE` = 40 m au plus, les deux au sol, sans cage, Fusée ni Étoile. Sinon « Personne à accrocher ! », objet gardé |
| Attelage | Accroche en `FUSION_HOOK_TIME` = 0,8 s le long du trajet du kart de devant, puis `FUSION_TIME` = 8 s à `FUSION_GAP` = 2,2 m, vitesse ×`FUSION_SPEED_MULT` = 1,15 |
| Deux joueurs | Celui de devant : volant, gaz, frein. Celui de derrière : drift et figures. « J1 dirige · J2 drifte » s'affiche en haut |
| Un joueur et un bot | Le joueur a toutes les commandes, devant comme derrière. Deux bots : celui de devant |
| En commun | Tout boost et mini-turbo ; une boîte donne un objet à chacun ; un bouclier couvre les deux ; ils sont alliés le temps de la Fusion |
| Tirage | `FUSION_CHANCE_SUM` = 2 % partagés de la 4e place (sur 8) à la dernière : 0,4 % par boîte à 8 karts, 0,29 % à 12. 100 m depuis la boîte précédente |
| Limites | Une par course ; jamais avant 30 s, ni à moins d'un demi-tour de la fin du premier ; en main à un quart de tour de la fin, elle devient un Coalition Boost |

| Fin | Ce qui se passe |
|---|---|
| 8 s écoulées | Au sol et hors virage serré (`FUSION_END_MAX_TURN` = 0,7 rad/s), attente de `FUSION_END_WAIT` = 4 s au plus, jamais en l'air. Chacun reçoit un boost de 1 s ×1,3 |
| Coup reçu (culbute ou glissade) | Le kart de devant le subit, l'autre est protégé `FUSION_HIT_GUARD` = 1,5 s. Un simple ralentissement (flaque, Grève) freine l'attelage sans le casser |
| Replacement, chute | Les deux reviennent, l'un `FUSION_FALL_GAP` = 6 m derrière l'autre (avec une règle de chute : même drapeau, voies différentes, une seule chute comptée) |
| Arrivée | Celui de devant finit, l'attelage se défait, l'autre franchit la ligne juste après |

Après la séparation : pas de choc entre les deux pendant `FUSION_NO_BUMP_TIME` = 1,5 s, ni tant qu'ils se touchent (4 s au plus). Pendant la Fusion : ni cage, ni Coup d'État, ni Valise ; Fusée et Étoile sont armées et partent après.

**Pas de triche** : seul le kart de devant est simulé ; l'autre reste entre les murs et passe lui-même ses portes, donc tours et classement se comptent comme d'habitude.

**Modes** : course simple et Grand Prix, à 1 ou 2 joueurs. Jamais en ligne, en Coalitions, Relais, Bataille, Conjugaison, contre-la-montre, tutoriel, ni sur « Les Marches du pouvoir ».

### 5.1 Pièces « 1 € RF »

Retour PO : « il faut récolter des pièces ». Pièces dorées d'1 € frappées « RF » (profil stylisé au bonnet phrygien, aucun logo réel). Code : `src/coins/` (placement, logique, rendu, bip), constantes `COIN_*` de `physics/tuning.ts`.

| Règle | Valeur |
|---|---|
| Placement | Automatique sur tous les circuits, déterministe : 10–14 groupes (cible 12) de 4–6 pièces espacées de 2,6 m. Priorités : arc au-dessus de chaque tremplin (trajectoire de vol estimée à 85 % de la vitesse max), le long de chaque raccourci signalé, intérieur des virages serrés (rayon < 45 m, à 55 % de la demi-largeur, apex espacés d'au moins 1/18 du tour), puis ligne idéale des lignes droites (côté extérieur du virage suivant). Hauteur sol + 0,8 m. Jamais hors des murs, jamais à moins de 4 m d'une boîte à objets, rien à moins de 30 m de la ligne de départ |
| Portées | 10 max par kart. Chaque pièce : +1 % de vitesse max (multiplicateur dédié, distinct du rubber-banding) |
| Ramassage | Au passage (rayon 1,6 m, ±1,8 m en hauteur), joueur et bots. Mini-boost 0,15 s ×1,08. À 10 pièces, on ramasse quand même (mini-boost) sans dépasser 10 |
| Pertes | Touché / culbuté / glissade : −3. Choc de mur fort (vitesse normale ≥ 6 m/s) : −1. Les pièces perdues sont éjectées autour du kart, ramassables par tous après 0,8 s, disparaissent après 10 s (pool partagé de 48) |
| Réapparition | Pièce de circuit ramassée : de retour après 12 s |
| HUD | « 🪙 × n/10 » sous la vitesse, clignote en rouge à la perte ; colonne pièces dans le tableau final |
| Événements | `GameEvent` `coin` (`count` = solde) et `coinLoss` (`count` = pièces perdues), pour l'audio et les voix |
| Perf | 1 InstancedMesh (1 draw call, sans ombre portée), matrices mises à jour sans allocation |

---

## 6. Course

| Règle | Valeur |
|---|---|
| Tours | 3 (`RACE_LAPS`) |
| Concurrents | 8 : le joueur + 7 bots (`RACE_RACERS` = 8). Les bots complètent à 8, jamais au-delà. Une course ne dépasse 8 karts que s'il y a plus de 8 humains, jusqu'à 12 (`RACE_MAX_RACERS` = 12 ; salon en ligne, §12.2.2). Coalitions, Relais, Bataille et Grand Prix : toujours 8 |
| Checkpoints | 8 à 16 portes ordonnées. Un tour compte si toutes sont franchies dans l'ordre ; les raccourcis légaux ont une porte facultative |
| Classement | Tour, puis index de checkpoint, puis `t` projeté |
| Grille | 2 colonnes, 4 m entre colonnes, 6 m entre rangs ; la 2e colonne est reculée de 3 m. 12 places par circuit, les 8 premières inchangées ; le 12e part 33 m derrière le 1er (`tests/unit/douze-karts.test.ts`). Course simple : joueur 8e. Grand Prix : ordre inverse du classement provisoire |
| Départ | Feux 3-2-1-vert (1 s chacun) + départ turbo (A1) |
| Bots au contact des humains | Rôles poursuivants / lièvres / libres ; vmax des bots au plus +4 % (50/100cc), +3 % (150cc), +2 % (Élysée), au moins −8 %, plafond absolu ×1,08 (`RUBBERBAND_CAP`) ; jamais appliqué aux humains. Neutralisé les 4 premières secondes et dans le dernier tiers du dernier tour quand un humain est à moins de 3 s ; rien en Bataille ni en contre-la-montre. Détail et constantes `BOT_PACK_*` : §6.4. _Remplace le rubber-banding ±6 % (`RUBBERBAND_BY_DIFFICULTY`), conservé pour le seul tutoriel._ |
| Difficulté | 4 niveaux : 50cc / 100cc / 150cc / **Élysée — 200cc** (`'elysee'`) : vitesse moteur globale ×0,80 / ×0,90 / ×1,00 / ×1,10 (`DIFFICULTY_SPEED_MULT`, joueur compris). Pilotage des bots : §6.0 |
| Hors-limites | Respawn automatique si le kart passe sous le sol, sort du monde ou reste bloqué contre un mur pendant 3 s |

### 6.0 Difficulté et IA des bots (v0.3, retour PO « les bots sont trop nuls »)

**Mesure.** Bench headless `tests/unit/ai-bench.test.ts` : temps d'un tour départ arrêté de chacun des 7 bots d'une course par défaut, seul en piste, sur les 7 circuits, comparé à une **ligne de référence experte** (`tests/unit/helpers/expertDriver.ts` : ligne optimale, drift jusqu'au violet dans chaque virage, pads, figures, départ turbo, évitement des obstacles mobiles) qui pilote le même personnage. Écart moyen = temps bot / temps référence − 1.

| Niveau | Cible | Avant (v0.2) | Après (v0.3) | Profil (`AI_LEVELS`, `src/ai/aiTuning.ts`) |
|---|---|---|---|---|
| 50cc | **+16 %** ±2 (était +12 %, révisé le 2026-12-21) | +17,0 % | +11,5 % (v0.3) → **+16,1 %** (profil 2026-12-21) | skill 0,35±0,1 · **rythme 0,92** × vmax (était 0,965) · **ligne optimale à 40 %** (était 50 %) · **bruit 1,4** (était 1,2) · mini-turbo bleu (orange si skill ≥ 0,5) · pas de pads ni raccourcis · objets à délai aléatoire. Motif : avec le profil v0.3, un humain « moyen » (95 % du bot parfait) allait aussi vite que les bots 50cc sur trois tours ; le PO veut un 50cc « bien plus lent » |
| 100cc | +6 % ±2 | +14,7 % | **+6,1 %** | skill 0,6±0,1 · rythme 0,98 · ligne à 60 % · bleu/orange · raccourci rentable : chance de base 12 % |
| 150cc | +2 % ±2 | +16,1 % | **+1,8 %** | skill 0,85±0,1 · rythme 0,96 · ligne à 90 % · orange/violet · pads et tremplins · raccourci rentable : chance de base 40 % · objets et signatures tactiques — doit battre un joueur moyen |
| Élysée (200cc) | ≈ 0 % ±2 | +18,8 % (logique v0.2) | **−0,5 %** | skill 1,0 sans erreur de trajectoire · plein rythme · violet systématique · départ turbo à chaque fois · pads, tremplins, **raccourcis rentables** (chance de base 85 %) · objets tactiques |

**Pilotage (tous niveaux, modulé par le skill).**
- Ligne de course précalculée par circuit (`src/ai/racingLine.ts`) : minimisation de la courbure, bornée à la chaussée la plus rapide (évite gués et terre si possible) → extérieur-corde-extérieur. Mélange avec la ligne perso du bot selon le niveau.
- Vitesse admissible = lacet max du kart (maniabilité du perso) / courbure réelle de la ligne, avec anticipation du freinage (`AI_BRAKE_DECEL` = 18 m/s²).
- Drift décidé sur la ligne : virage dont le lacet requis dépasse le minimum de drift + 0,15 rad/s, cap cumulé ≥ seuil du niveau (0,35 rad en Élysée), refusé si plus serré que 95 % du lacet de drift max (pris en grip). Tenu jusqu'au niveau visé, relâché en sortie de virage ou près des bords.
- Figures sur tous les tremplins tant que le temps de vol **restant réel** (hauteur au-dessus du sol + vitesse verticale) dépasse 0,36 s + 0,03 s ; jusqu'à 1 / 2 / 3 / 3 figures (50cc : une fois sur deux).
- Pads et tremplins « aimantés » s'ils sont atteignables (écart latéral ≤ 1,5 m + 0,3 × distance), en 150cc et Élysée.
- Raccourcis (`track.shortcuts`, refonte 2026-12-21, `docs/SHORTCUTS.md`) : une décision par passage, 70 m avant l'entrée (`AI_SHORTCUT_APPROACH`). Le bot le prend si toutes ces conditions sont réunies :
  1. gain estimé > 0,1 s (`AI_SHORTCUT_MIN_GAIN`) pour son niveau, pads et mini-turbos compris ;
  2. il ne lève pas le pied pour attendre un humain (effort de peloton ≥ −0,1, `AI_SHORTCUT_PACK_MIN_EFFORT`, §6.4) ;
  3. il ne garde pas en défense un Tract ou une Promesse ;
  4. il est au sol, en contrôle, bien placé et à au moins 60 % de vmax ;
  5. l'entrée est libre (ni piège ni kart lent sur 20 m) ;
  6. le tirage passe : `shortcutChance` (50cc 0 · 100cc 0,12 · 150cc 0,4 · Élysée 0,85) × (1 + 0,4 × (agressivité − prudence)), plafonné à 0,97.

  Taux mesurés là où le passage est rentable : Élysée 84 %, 150cc 41 %, 100cc 12 %, 50cc 0 %.
- Évitement : karts plus lents devant, pièges, barrière Douane (passage libre), **obstacles mobiles à leur position prédite** (côté qui reste sur la route).
- Anti-blocage : marche arrière 0,8 s si < 2 m/s pendant 1,5 s (0,8 s en 150cc/Élysée) ou nez contre un mur à < 6 m/s pendant 0,6 s ; reprise propre après une culbute.
- Coincé entre un mur et un obstacle (hors route, nez vers la piste, < 3 m/s pendant 0,2 s) : recul de 1,3 s dans l'axe ; bloqué de nouveau à moins de 6 m : recul de 4 s, jusqu'à ressortir ou être reposé sur la piste. Dos au mur (recul immobile pendant 0,4 s) : il repart en avant, sans se croire pincé pendant 1,2 s (`AI_REVERSE_STALL_*`).

**Objets et signatures tactiques (150cc, Élysée).** Motion de Censure seulement si le joueur mène ; Sondage-Téléguidé gardé derrière soi en tête (il bloque un tir), tiré depuis la 2e place (donc sur le 1er), depuis plus loin seulement si le kart devant est le joueur ou après 6 s ; bouclier gardé jusqu'à une menace (plus longtemps en tête) ; Tract gardé en tête pour être posé quand un rival colle. Signatures : boosts en ligne droite hors boost, Coup de sifflet quand un rival est 3–38 m devant, hologramme / étoiles quand un rival suit ou qu'un projectile arrive, 49.3 sur un raccourci. 50cc/100cc : délais aléatoires simples.

**Personnalités** (`src/ai/personality.ts`, par `CharacterDef.id`) : agressivité (délai d'objet, cône de tir, évitement plus serré, drift plus tôt), prudence (marge de vitesse en virage, anticipation des pièges), côté de route préféré, style d'objets attaque / défense / équilibré. Ex. Mélenchon et Zemmour foncent et dégainent, Merkel et Retailleau gèrent, Macron « en même temps ».

**Route étroite au-dessus du vide** (circuits qui déclarent `halfWidthAt`, aujourd'hui « Les Marches du pouvoir »). Les bots lisent la largeur locale, freinent pour les virages, prennent l'élan des sauts, attendent les balanciers et roulent en file dans l'étroit. Leurs chutes viennent d'erreurs réglées par niveau (`AI_VOID_LEVELS`), sans avantage physique. Cible par bot en 3 tours à 8 karts : 0,5 à 1 en 50cc, 1 à 1,5 en 100cc, 1 à 2 en 150cc, 0,5 à 1,5 en Élysée. Détails et mesures : `docs/circuit-tres-dur.md` §0.7. Au bench, la référence de ce circuit est un pilote sans erreur : la ligne experte, qui dérape partout, y tombe sans fin.

Écart des bots au joueur pendant la course : §6.4.

### 6.1 Grands Prix (M4)

Douze circuits dans cinq Grands Prix ; **La Chambre** (§7.10) reste hors coupe. **Barème inchangé** : de la 1re à la 8e place, **15, 12, 10, 8, 6, 4, 2, 1** points. En cas d'égalité : meilleure place sur la **dernière course** du Grand Prix, puis temps cumulé. Podium avec confettis aux couleurs de la coupe.

| Grand Prix | Courses (dans l'ordre) | Durée ≈ | Déblocage | Récompense |
|---|---|---|---|---|
| **Coupe de France** | Lille → Monistrol → Lyon | 9 min | Disponible d'emblée | Confettis tricolores |
| **Sommet Européen** | Hambourg → Rome → **Paris** | 12 min | Disponible d'emblée | Confettis bleu et or étoilés |
| **Coupe des Capitales** | Londres → Bruxelles → **Berlin** | à mesurer | Disponible d'emblée | Confettis rouge, or et noir |
| **Coupe du Banquet** | Marseille → Venise → **Repas présidentiel** | à mesurer | Disponible d'emblée | Confettis or et bordeaux |
| **Tour d'Europe** | Lille → Monistrol → Lyon → Hambourg → Rome → **Paris** | 21 min | Finir la Coupe de France et le Sommet Européen (podium non requis) | Trophée « Élysée » |

**Pourquoi ce format plutôt que 4 + 2 revisites**
- **Des coupes de 3 courses, sans doublon.** Chaque circuit apparaît une seule fois par coupe. Proposer Paris dans la Coupe de France obligeait à remplir la Coupe d'Europe avec deux revisites.
- **Pas de circuits en sens inverse ni de variantes.** Un sens inverse n'est pas gratuit : tremplins, pads, raccourcis, checkpoints et panneaux sont orientés. Il faudrait refaire l'équilibrage de chaque circuit, en plein M4 déjà chargé (Paris, Rome, minimap, ghost). On pourra en faire des variantes « miroir » en M5 si le temps le permet.
- **Une progression de difficulté dans chaque coupe.**
  - Coupe de France : Lille (boulevards larges, un seul danger) → Monistrol (sentier étroit, gués) → Lyon (tunnel, lacets, traboule).
  - Sommet Européen : Hambourg (port large) → Rome (ruelles étroites, scooters) → Paris (le plus long, chaos de l'Étoile).
- **Paris en finale du Sommet et du Tour d'Europe.** La course finit devant l'Élysée, thème du jeu : « le second tour se joue à Paris ». C'est aussi la capitale qui accueille le sommet, ce qui justifie sa place dans la coupe européenne.
- **Sessions courtes.** Deux coupes de 9 à 12 minutes (≈ 25 m/s de moyenne, 3 tours) pour jouer vite, un Tour d'Europe d'environ 21 minutes pour le défi complet.

Les courses simples et le contre-la-montre restent accessibles sur tous les circuits du registre (`src/track/registry.ts` : 13 circuits plus le circuit d'essai) ; M3 n'a pas de Grand Prix. Les six circuits ajoutés après coup ont leurs deux coupes (décision PO du 2026-12-23) : chaque circuit est dans une et une seule coupe de trois courses. Le Tour d'Europe garde ses six villes d'origine.

**Constantes (`physics/tuning.ts`, code `src/grandprix/`)**

| Constante | Valeur | Rôle |
|---|---|---|
| `GP_POINTS` | [15, 12, 10, 8, 6, 4, 2, 1] | Barème de la 1re à la 8e place |
| `GP_LAPS` | 3 | Tours par course de Grand Prix (fixe, non réglable) |
| `GP_LANDSLIDE_GAP` | 9 points | Titre « **Élu au premier tour !** » si le vainqueur a au moins 9 points d'avance sur le 2e (≈ 3 victoires face à un 2e régulier) ; sinon « Élu au second tour, sur le fil ! » |

**Titres du podium final** (`podiumTitle`) : 1er voir ci-dessus ; 2e « Ballottage favorable » ; 3e « Il y aura un second tour » ; 4e–5e « Défaite honorable » ; 6e–7e « Score à deux chiffres… presque » ; 8e « Frais de campagne non remboursés ». Le classement affiche aussi des « intentions de vote » (part des points totaux, arrondie à 0,1 %). Trophées or / argent / bronze du 1er au 3e.

### 6.2 Mode Bataille « Débat télévisé » (A15)

Arène fermée « **Plateau TV** » : 8 karts (`BATTLE_RACERS`), pas de tours, objets et signatures actifs. Code `src/battle/` (règles pures `BattleRules.ts`, arène `arena.ts`, bots `battleBot.ts`, HUD `BattleHud.ts`) ; **toutes les constantes vivent dans `src/battle/battleTuning.ts`** (exception assumée à la règle « tout dans `tuning.ts` », comme `items/itemTuning.ts` et `ai/aiTuning.ts`).

| Règle | Valeur | Constante |
|---|---|---|
| Ballons | 3 « points de sondage » par kart au départ | `BATTLE_BALLOONS` = 3 |
| Perte d'un ballon | Toute touche par un objet ou une signature (événement `hit`), ou toute culbute / glissade (y compris sans événement). **Un coup = un ballon** : invulnérabilité de 1,6 s ensuite (> culbute max 1,2 s) | `BATTLE_INVULN_TIME` = 1,6 s |
| « Arguments marqués » | +1 à l'auteur de chaque ballon crevé chez un autre | — |
| Élimination | 0 ballon ⇒ éliminé : commandes neutralisées, objet et jauge de signature perdus, kart grisé à 30 % d'opacité, caméra spectateur sur le mieux classé encore en jeu | `BATTLE_OUT_OPACITY` = 0,3 |
| Durée | Manche de 180 s à partir du feu vert | `BATTLE_ROUND_TIME` = 180 s |
| Victoire | Dernier survivant ; sinon, au gong, le plus de ballons | — |
| Égalité au gong | **Mort subite** : les ex æquo repartent à 1 ballon (invulnérabilité remise à 0), les autres sont éliminés ; 60 s max | `BATTLE_SUDDEN_DEATH_TIME` = 60 s |
| Départage final | Arguments marqués, puis moins de coups encaissés, puis ordre de grille | — |
| Classement | Vainqueur, puis survivants (ballons, arguments), puis éliminés du plus tardif au plus tôt | — |
| Fin | Écran « Résultats du débat » 2,5 s après la fin de manche | `BATTLE_RESULTS_DELAY` = 2,5 s |
| Technique | Le `RaceManager` reçoit 99 tours fictifs pour ne jamais déclencher la musique « dernier tour » | `BATTLE_FAKE_LAPS` = 99 |

**Arène « Plateau TV »** (≈ 90 × 70 m) : boucle de patrouille en rectangle arrondi (demi-dimensions 25 × 15 m, coins R 10 m), murs à 20 m de la boucle ; **2 pupitres géants** (obstacles, x = ±14 m, 2 cylindres R 1,5 m) ; **2 estrades latérales** en rampe douce (x = ±34 m, plateau 6 × 6 m, pentes 3,5 m, hauteur 1,1 m) ; **dos d'âne central** franchissable dans les deux sens (7 m de large, pentes de 4 m, hauteur 1 m, impulsion 7 m/s : une figure possible) ; départ en cercle de R 24 m, karts tournés vers le centre. Constantes `ARENA_*`.

**Bots de bataille** (`BBOT_*`) : re-choix de cible toutes les 0,4 s ; fuite s'il ne leur reste qu'1 ballon et qu'un adversaire est à < 16 m ; Sondage Express tiré si la cible est à ≤ 38 m dans ±0,14 rad (à skill 1) ; signature si un adversaire est à < 16 m ; boîte ramassée ignorée 3 s ; anti-blocage (< 2 m/s pendant 1 s ⇒ marche arrière 0,9 s) ; évitement des pupitres (anticipation 9 m, marge 3,2 m) ; gain de braquage 2,4.

Ton : on crève des « points de sondage », jamais des personnes ; les annonces (« ballon perdu », « éliminé·e », « mort subite », « temps écoulé », vainqueur) restent dans le registre du plateau télé.

### 6.3 Contre-la-montre et fantôme (A10)

Seul en piste, sans bots ni boîtes. Code `src/ghost/` ; constantes `TT_*` et `GHOST_*` de `physics/tuning.ts`.

| Règle | Valeur | Constante |
|---|---|---|
| Tours | 3 | `TT_LAPS` = 3 |
| Objets | 3 « **Petit Turbo de campagne** » au départ, déclenchés avec la touche Objet ; chacun = boost 1,3 s ×1,4 (≈ Coalition Boost) | `TT_BOOSTS` = 3, `TT_BOOST_DURATION` = 1,3 s, `TT_BOOST_MULT` = 1,4 |
| Fantôme | Échantillonné à 30 Hz, 900 s max (tampons pré-alloués) ; kart translucide (opacité 0,42) teinté de bleu `#7FB8FF` à 45 %, sans collision ; un fantôme par circuit **et par variante** | `GHOST_SAMPLE_RATE` = 30, `GHOST_MAX_DURATION` = 900, `GHOST_OPACITY` = 0,42, `GHOST_TINT` = 0,45, `GHOST_TINT_COLOR` = `0x7fb8ff` |
| Stockage | `localStorage`, au plus 60 000 caractères base64 par fantôme | `GHOST_MAX_STORED_CHARS` = 60 000 |
| Partage | Lien `?ghost=…` (8 192 caractères max) pour défier un ami | `GHOST_MAX_LINK_CHARS` = 8 192 |
| Écarts | Écart au fantôme affiché 2,5 s à chaque porte | `GHOST_SPLIT_SHOW_TIME` = 2,5 s |
| Records (toutes courses) | **Choix du PO** : meilleur tour et temps total ne sont enregistrés **qu'à l'arrivée** d'un humain local ; une course abandonnée ou reprise par l'IA (autopilote, déconnexion) ne compte pas | — |

### 6.4 Bots au contact des humains (2026-12-21, remplace A5 v0.3)

Source : `docs/BOTS-PACK.md` (conception et mesures) ; code `src/ai/packControl.ts`, constantes `BOT_PACK_*` et `BOT_PACK_LEVELS` dans `src/ai/aiTuning.ts`, appliqué par `RaceManager.updateRubberBand` (vmax via `kart.externalSpeedMult`) et `BotDriver.setPackEffort` (pilotage). Propriétaire : `agent-ai-gameplay`.

**Demande du product owner.** Quel que soit le niveau, **aucun joueur ne doit rouler seul** : en tête, des bots juste derrière lui qui mettent la pression, sans le doubler s'il ne le mérite pas au vu du niveau ; dernier, quelques bots pas loin devant ; à plusieurs humains, des bots répartis entre le premier et le dernier. **Mais les niveaux doivent rester bien distincts** (bien meilleurs en Élysée, bien plus lents en 50cc) et **l'ajustement doit rester discret** : un bot qui attend ralentit tranquillement, sans freiner, sans s'arrêter, sans téléportation.

**Rôles, recalculés à chaque pas.** Les écarts sont mesurés en *secondes de course* : écart de progression / (vmax moyenne des humains × `BOT_PACK_GAP_SPEED_FRAC`). Chaque bot reçoit une bande de position [bas, haut] :

| Rôle | Qui | Bande |
|---|---|---|
| **Poursuivant** | `BOT_PACK_PRESSERS_FIRST` = 2 bots juste derrière le 1er humain, 1 derrière chacun des autres | [humain − `BOT_PACK_PRESS_FAR` ; humain + `pressCap`]. `pressCap` négatif (50cc −1 s, 100cc −0,6 s) : le bot reste dans le sillage et ne double que sur une erreur ou un choc de l'humain. `pressCap` libre (150cc, Élysée) : il peut doubler |
| **Lièvre** | `BOT_PACK_RABBITS_LAST` = 2 bots juste devant le dernier humain, 1 devant chacun des autres | Avance au plus `rabbitFar` (2 s en 50/100cc, 2,5 s en 150cc/Élysée) |
| **Libre** | Tous les autres | En solo : laisse [dernier humain − `back` ; premier humain + `front`]. À plusieurs humains : créneaux répartis uniformément entre le premier et le dernier humain, demi-largeur max(écart / (2 × nb libres) + `BOT_PACK_SLOT_MARGIN`, laisse − écart / 2) |

**Effort lissé.** Hors de sa bande, le bot vise un effort e* ∈ [−1 ; 1] proportionnel à la distance (±1 à `BOT_PACK_RAMP` au-delà de la bande), avec une hystérésis `BOT_PACK_HYSTERESIS`. L'effort appliqué suit e* avec la constante de temps `BOT_PACK_TAU` : au plus ≈ 0,33 % de vmax par seconde, aucun à-coup visible.

| Effort | Pilotage (`BotDriver`) | vmax du bot |
|---|---|---|
| e > 0 (attaque) | Rythme qui tend vers 100 % ; un cran de mini-turbo en plus si e > `BOT_PACK_DRIFT_STEP` ; ligne optimale + `BOT_PACK_LINE_GAIN` × e | × (1 + e × `vmaxUp`) : **au plus +4 % (50/100cc), +3 % (150cc), +2 % (Élysée)**, jamais au-delà de `RUBBERBAND_CAP` = 1,08 |
| e < 0 (lever de pied) | Rythme − `paceDrop` × \|e\| (gaz relâché en ligne droite) ; virages plus prudents (− `cornerDrop`) ; un cran de mini-turbo en moins si e < −`BOT_PACK_DRIFT_STEP` ; ligne moins fine | × (1 − \|e\| × `vmaxDown`) : **au plus −8 %** |

Les humains restent toujours à ×1. Plus le niveau est élevé, moins la vmax des bots monte : l'aide aux bots attardés se fait surtout par le pilotage.

**Neutralisations.**
- Pendant les **4 premières secondes** de course (`BOT_PACK_START_DELAY`) : départ naturel.
- **Dernier tiers du dernier tour** (`BOT_PACK_FINAL_FRACTION` = 2/3) : un bot à **moins de 3 s** d'un humain (`BOT_PACK_FINAL_TIGHT`) reprend son pilotage naturel. La fin doit rester méritée : un humain qui n'a pas le niveau se fait doubler.
- Bot ou humain arrivé : plus de modulation.
- **Mode Bataille** et **contre-la-montre** (sans bots) : rien.
- **Tutoriel** : garde l'**ancien** rubber-banding (vmax × lerp selon l'écart au joueur sur ±150 m, bornes `RUBBERBAND_BY_DIFFICULTY` : 50cc 0,94–1,04 · 100cc 0,94–1,06 · 150cc 0,97–1,07 · Élysée 0,98–1,08), sélectionné par `RaceOptions.botSpeedMult` ou `packControl: false`.

**Constantes par niveau (`BOT_PACK_LEVELS`).**

| Niveau | `vmaxUp` | `vmaxDown` | `paceDrop` | `cornerDrop` | `front` | `back` | `rabbitFar` | `pressCap` |
|---|---|---|---|---|---|---|---|---|
| 50cc | 0,04 | 0,08 | **0,18** | **0,18** | 3 s | 5 s | 2 s | −1 s |
| 100cc | 0,04 | 0,08 | 0,05 | 0,08 | 3 s | 4,5 s | 2 s | −0,6 s |
| 150cc | 0,03 | 0,08 | 0,05 | 0,08 | 5 s | 4 s | 2,5 s | libre (`null`) |
| Élysée | 0,02 | 0,08 | 0,05 | 0,08 | 7 s | 4 s | 2,5 s | libre (`null`) |

**Détente (50cc), 2026-12-26.** Trois bots au plus visent l'avant du premier humain (0,1 à 0,3 s) ; les autres visent 1 s derrière le dernier. Un bot qui attend lève le pied (jusqu'à 18 points de vmax), n'entame pas de drift et garde son boost Coalition, y compris près de l'arrivée (`BOT_PACK_50CC_LEAD`). Objectif : un débutant sans drift finit vers la 4e place et gagne parfois ; un bon joueur gagne toujours. Mesuré sur un débutant simulé, 1 tour : Rond-point 2,9, Lyon 2,8, Berlin 3,2, Caventou 6,2 (avant : 6,5 à 7,7, jamais de victoire). Autres niveaux inchangés. Détail : `docs/BOTS-PACK.md`.

- `vmaxUp` / `vmaxDown` : modulation de vmax à effort +1 / −1.
- `paceDrop` : baisse du rythme (fraction de vmax) à effort −1. `cornerDrop` : réduction de la marge de lacet en virage (`turnSafety`) à effort −1.
- `front` : avance max (s) d'un bot libre sur le 1er humain avant de lever le pied. `back` : retard max (s) d'un bot libre sur le dernier humain avant d'attaquer.
- `rabbitFar` : avance max (s) d'un lièvre. `pressCap` : position max (s, relative à l'humain) d'un poursuivant ; négative = reste dans le sillage, `null` = libre de doubler.

**Constantes communes.**

| Constante | Valeur | Rôle |
|---|---|---|
| `BOT_PACK_GAP_SPEED_FRAC` | 0,8 | Conversion des écarts en secondes : vitesse de référence = 0,8 × vmax moyenne des humains |
| `BOT_PACK_START_DELAY` | 4 s | Aucune modulation au départ |
| `BOT_PACK_PRESSERS_FIRST` | 2 | Poursuivants derrière le 1er humain (1 derrière chacun des autres) |
| `BOT_PACK_RABBITS_LAST` | 2 | Lièvres devant le dernier humain (1 devant chacun des autres) |
| `BOT_PACK_PRESS_FAR` | 2 s | Retard max d'un poursuivant sur son humain avant d'attaquer |
| `BOT_PACK_SLOT_MARGIN` | 1 s | Marge ajoutée à la demi-largeur des créneaux des bots libres entre le 1er et le dernier humain |
| `BOT_PACK_HYSTERESIS` | 0,5 s | Activation à 0,5 s hors bande, retour au repos à 0,5 s à l'intérieur |
| `BOT_PACK_RAMP` | 1,5 s | Écart hors bande donnant l'effort maximal |
| `BOT_PACK_TAU` | 2,5 s | Constante de temps du lissage de l'effort |
| `BOT_PACK_FINAL_FRACTION` | 2/3 | Au-delà de cette fraction du dernier tour, plus de modulation près d'un humain… |
| `BOT_PACK_FINAL_TIGHT` | 3 s | …à moins de cet écart |
| `BOT_PACK_DRIFT_STEP` | 0,5 | \|effort\| au-delà duquel le niveau de mini-turbo visé monte ou baisse d'un cran (borné à 1..3) |
| `BOT_PACK_LINE_GAIN` | 0,25 | Poids de ligne optimale ajouté ou retiré à effort ±1 |

**Résultat mesuré** (simulation headless, 3 tours, 7 bots, sans objets, Hambourg / Rome / Lyon, 9 courses par case ; `docs/BOTS-PACK.md`) : place moyenne d'un humain « moyen » 1,4 en 50cc (il gagne), 6,8 en 100cc, 7,0 en 150cc, 8,0 en Élysée (meilleur bot 15 s devant). Les niveaux restent distincts. Part du temps sans aucun bot à moins de 3 s, humain moyen : 8 % (50cc), 3 % (100cc), 15 % (150cc), 23 % (Élysée).

**Limite assumée.** Un humain « lent » (87 % de la référence) reste seul 54 à 85 % du temps en 150cc et en Élysée : les lièvres ne peuvent pas l'attendre sans ralentissement visible. On préfère des niveaux marqués à un bot qui se traîne.

---

## 7. Circuits

Valeurs communes : `roadHalfWidth` = 9 m, `wallHalfWidth` = 13 m. Dans les passages étroits, demi-largeur locale de 4 à 6 m.

**Détails locaux (règle commune, demande PO)** : chaque ville reçoit 5 à 8 props low-poly gourmands ou populaires, reconnaissables au premier coup d'œil. Ils sont posés **hors de la piste**, entre la route et le mur (aucune collision, sauf mention contraire), et regroupés près des lignes droites où le joueur a le temps de les voir. Contraintes :
- **Aucune marque déposée, aucun logo ni enseigne réelle** : enseignes génériques (« Frites », « Gelati », « Café »), véhicules sans logo.
- Aucun personnage, figurant ni foule : les terrasses et les étals sont vides ou garnis d'objets (règle §1). Les animaux (mouettes, chats, vaches) sont autorisés.
- Budget : ≤ 1 500 triangles par prop, instanciés ; ≤ 8 draw calls de détails locaux par ville.

### 7.0 Variantes de circuits

Identifiant composite `ville:variante` (`lyon:night`…), qui sert aussi de clé aux records et aux fantômes (§6.3) : chaque variante a ses propres records. Code `src/track/variants/` et `src/track/props/<ville>/`. _Révise la position du §6.1 (« pas de variantes ») : les variantes existent hors Grands Prix ; les coupes restent en version normale._

| Variante | Circuits | Effet de jeu | Constantes |
|---|---|---|---|
| `normal` | Tous | — | — |
| `mirror` (Miroir) | Tous, y compris les futurs | Symétrie gauche/droite complète (tracé, grille, tremplins, boîtes, raccourcis, obstacles mobiles) ; textes des panneaux remis à l'endroit. Longueur et checkpoints identiques | — |
| `rain` (sous la pluie) | Hambourg | Ciel gris, brouillard dense. Grip ×0,85 sur tout le circuit ; flaques supplémentaires (surface eau) : grip 0,7 et vitesse max ×0,95, puis ×0,85 global | `VARIANT_RAIN_GRIP_MULT` = 0,85, `VARIANT_RAIN_PUDDLE_GRIP` = 0,7, `VARIANT_RAIN_PUDDLE_SPEED` = 0,95 |
| `hafenfest` (Hafengeburtstag, fête du port) | Hambourg | Tracé et physique inchangés. L'anniversaire du port, début mai : douze grands voiliers pavoisés, ballet de remorqueurs devant la ligne de départ, buvettes, manèges, chœur de marins, foule. Ciel doré, puis **feu d'artifice au-dessus de l'Elbe au dernier tour**. Purement visuel. Détail en §7.0.0 ter | Visuelles : `BALLETT`, `SHELL`, `LAUNCHERS` |
| `night` (Fête des Lumières) | Lyon | Nuit. Lumignons multicolores sur les murets et les fenêtres, façades et monuments animés (Fourvière, Saint-Jean, Opéra, grande roue), faisceaux lents dans le ciel, lampions des passants, reflets dans les fleuves. 20 % des fenêtres éclairées. Motifs ≤ 0,5 Hz, jamais de clignotement au-dessus de 2 Hz. Qualité basse : fondus de couleur à la place des motifs, moitié des faisceaux, moins de lumignons. Purement visuel | — |
| `strike` (jour de grève) | Paris | Descente barrée par la grève : détour imposé, tracé modifié. **Grande manif joyeuse** : 11 cortèges sur la chaussée (banderole de tête en deux moitiés, pancartes, drapeaux à motifs), foule aux trottoirs, CRS bon enfant, camions sono, ballons géants, fumigènes, Orchestre du Nouveau Monde à la Concorde. Purement visuel. Exception à la règle « aucun figurant » (§1) : personnages génériques, aucun nom, parti ni syndicat, aucune violence. Détail en §7.0.0 | Visuelles : `MARCH`, `SMOKE`, `MANIF_VIEW` |
| `braderie` (Braderie) | Lille | Tracé inchangé. Tas de moules géants devant les brasseries, près d'un kilomètre d'étals, chineurs, fanfare, géant d'osier, fanions, grand soleil. **Six petits tas de coquilles sur la chaussée** : on les traverse, léger ralentissement. Détail en §7.0.0 bis | `BRADERIE_HEAP_*` |
| `conscrits` (Fête des conscrits) | Monistrol-sur-Loire | Tracé inchangé. Dix-huit chars garés (plateaux à foin tirés par des tracteurs), un grand panneau par classe d'âge, de 20 à 90 ans ; conscrits qui dansent, fanfare, buvettes, tablées, guirlandes, confettis. **Deux chars roulent lentement dans la montée**, toujours à droite : on les double. Détail en §7.0.0 quater | `CONSCRITS_*` |
| `carnaval` (Carnaval) | Venise | Tracé inchangé, début de soirée dorée. Bal costumé et orchestre baroque place Saint-Marc, lanternes en travers de toutes les rues, six portiques à masque géant, gondoles fleuries et barques de parade, étals de masques et de beignets, confettis et grand lâcher au dernier tour. **Six tas de confettis** à traverser ou à éviter. Détail en §7.0.0 quinquies | `CARNAVAL_*` |
| `acqua` (Acqua alta) | Venise | Tracé inchangé, matin gris argenté. Cinq tronçons sous quelques centimètres d'eau, qui freine un peu ; une passerelle de planches traverse chacun, au sec et à pleine vitesse (§ 7.0.0 octodecies). |
| `noel` (Nuit de Noël) | La Chambre | Tracé inchangé, la nuit. Sapin géant et petit train, neige derrière la vitre, guirlandes au-dessus de la route, chaussettes, goûter sur le bureau ; au dernier tour, pluie de flocons en papier brillant et guirlandes plus vives. **Six cadeaux** à contourner. Détail en §7.0.0 sexies | `NOEL_GIFT_*`, `CONSCRITS_BUMP_*` |
| `couronnement` (Couronnement) | Londres | Tracé inchangé, grand soleil. Un roi de fantaisie tout rond, à couronne trop grande : carrosse doré sur le quai de la South Bank, haie de gardes (l'un bâille, un autre perd son bonnet), palais au balcon, drapeaux et fanions sur tout le tour, tables de thé, gâteau géant, foule à chapeaux, chiens royaux. **Trois théières géantes** versent à tour de rôle un filet de thé glissant. Détail en §7.0.0 septies | `CORONATION_TEA_*` |
| `ecole` (Sortie d'école) | Caventou | Tracé inchangé, 16 h 30. École de la rue d'Arsonval au portail ouvert, dessins aux fenêtres, parents, vélos cargos et cartables énormes ; square plein d'enfants (toboggan, marelle, escalade, cerfs-volants) derrière des crayons géants ; craie, fanions, canetons en rang et avion en papier géant ; au dernier tour, avions en papier et confettis. **Personne n'est à portée d'un kart.** Purement visuel. Détail en §7.0.0 octies | — |
| `oldtimer` (Course d'anciennes) | Hambourg Parc Planétarium | Tracé et physique inchangés. Rassemblement de véhicules d'autrefois, ambiance années 1950 : bottes de paille, fanions, arche peinte à la main, paddock à l’Otto-Wels-Straße, grande horloge et tableau d'affichage au planétarium, marché de pièces et jazz sur la pelouse, une famille qui pousse sa voiture sans avancer. Fumigènes et drapeaux au dernier tour. Purement visuel. Détail en §7.0.0 nonies | — |
| `sardine` (La sardine a bouché le port) | Marseille | Tracé inchangé. D'après la galéjade marseillaise : une sardine de 70 m coincée entre les deux quais de la passe, dont l'œil suit le premier de la course ; pointus bloqués, corde, perches, remorqueur et grue à hameçon ; criée, tablées, pétanque et une foule qui exagère sa taille avec les bras ; au dernier tour, elle se dégage à moitié. Purement visuel. Détail en §7.0.0 decies | — |
| `antique` (Rome antique) | Rome | Tracé et physique inchangés. Rome des toges, en couleurs : Colisée neuf sous ses voiles, temples peints, aqueduc, cirque et course de chars, ola, tortue de légionnaires, sénateurs qui votent du pouce ; pétales et trompettes au dernier tour. Musique : celle de Rome. §7.0.0 undecies |
| `fleurs` (Tapis de fleurs) | Bruxelles | Tracé inchangé. D'après la tradition d'août sur la Grand-Place : tapis géant des deux côtés de la chaussée, qui continue à plat sur les pavés ; balcons pleins, guirlandes, montgolfières et arrosoirs géants ; géants d'osier inventés, fanfare, porteurs et jardiniers ; petite fontaine costumée en abeille ; Atomium en boules de fleurs. Au dernier tour, pétales, fontaines colorées et géants qui saluent. Purement visuel. Détail en §7.0.0 duodecies | — |
| `dessert` (Le dessert) | Repas présidentiel | Tracé inchangé. Pièce montée géante qui penche, desserts à la place des plats et des verres (mêmes places, mêmes collisions), convives en serviette et moustache de crème, chef au bord des larmes, serveurs, chariot, souris voleuses ; cotillons et serpentins au dernier tour. **Quatre flaques de chantilly** à la place des trois taches de vin et de sauce. Musique : celle du Repas. §7.0.0 terdecies | `DESSERT_CREAM_*` |
| `nuit89` (Nuit de 1989) | Berlin | Tracé et physique inchangés. La nuit du 9 novembre 1989 : le Mur peint et ses brèches illuminées, la foule qui danse dessus et se hisse, files de petites voitures bondées, retrouvailles, porte de Brandebourg éclairée ; au dernier tour, des pans s'écartent sur une vague de lumière, feu d'artifice et confettis. Musique : celle de Berlin. §7.0.0 quaterdecies |
| `burle` (La burle) | Monistrol-sur-Loire | Tracé inchangé, fin d'après-midi d'hiver. Vent du nord en rafales annoncées, neige tassée un peu glissante, trois plaques de verglas, dix congères molles ; toits et prés enneigés, fenêtres allumées, vaches en bonnet, bonhomme de neige, chasse-neige garé, soupe chaude (§7.0.0 quindecies) |
| `concert` (Soir de concert) | Le Grand Stade | Tracé inchangé, de nuit. Le match est fini : scène géante sur la demi-pelouse, « Les Amendements » et Huit-Gants, vagues de basses à prendre en sautant ou en dérapage (§7.0.0 sexdecies) |

#### 7.0.0 Le cortège de Paris en grève

Code : `src/track/props/paris/manif*.ts` et `orchestre.ts`. Aucun effet sur la physique, les bots ni le réseau.

| Réglage | Valeur | Rôle |
|---|---|---|
| Ouverture de la haie | commence à 50 m devant un kart, complète à 15 m | La foule s'écarte bien avant le contact |
| Fermeture | commence 7 m derrière, complète à 30 m | Le cortège se reforme |
| Passage libre | ≥ 4,4 m de chaque côté de l'axe **et** ≥ 2,6 m entre un kart et la personne la plus proche | On ne touche jamais personne, même sur le bas-côté |
| Avance | 0,4 m/s face aux karts, sur 10 à 60 m, puis le groupe danse sur place | La banderole se lit de face |
| Hauteur sur la chaussée | < 5 m | Laisse la place aux portiques du mode Conjugaison |
| Fumigènes | derrière les murets, dérive vers l'extérieur, vie 10 s, sans clignotement | La trajectoire reste dégagée |
| Distance d'affichage | 230 m ; qualité basse 130 m, moitié des cortèges et des volutes | Fluidité |
| Mouvements réduits | gestes à 25 %, moitié des volutes, plus lentes | Accessibilité (§ options) |

Les positions sont une fonction pure du temps de course et des karts : tous les joueurs en ligne voient le même cortège, sans message réseau. La position de l'orchestre est dans `track.orchestra` (nom, position, direction, rayon), pour y placer la musique ; les formations des trois fêtes y sont aussi, avec `playsTheme` (§ musique).

#### 7.0.0 bis La Braderie de Lille

En mode Conjugaison, les six tas de la chaussée sont retirés (`TrackData.setRoadHazards(false)`) : une bonne voie ne doit jamais freiner. Ceux du décor restent.

Code : `src/track/props/lille/braderie*.ts`. Tout le décor est derrière les murets : les façades reculent de 4,4 m (`BRADERIE_SETBACK`) pour laisser la place aux étals.

| Réglage | Valeur | Rôle |
|---|---|---|
| Tas sur la chaussée | 6 par tour, ellipse de 4,4 × 2,5 m (`BRADERIE_HEAP_HALF_LENGTH` = 2,2, `BRADERIE_HEAP_HALF_WIDTH` = 1,25) | On les voit venir et on choisit |
| Passage libre | au moins 8,5 m d'un côté et 4 m de l'autre | Jamais obligatoires |
| Effet | sol traité comme le bas-côté : environ −12 km/h à pleine vitesse. Ni choc, ni tête-à-queue ; adhérence du bas-côté ×1,2 (`BRADERIE_HEAP_GRIP`). Aucun effet en l'air ; l'étoile l'annule, comme sur le bas-côté | Petite punition, gros plaisir |
| Coquilles | volent à 1,5 m au plus, retombent, puis le tas se reforme 5 s après le dernier passage (`BRADERIE_HEAP_REFORM_DELAY`) | Visuel seulement : le ralentissement est permanent |
| Bots | leur ligne de course contourne les tas, sans code dédié | Contact exceptionnel (1 passage sur 432 en simulation) |
| En ligne | l'effet ne dépend que de la position : identique pour tous, aucun message réseau | Équité |
| Tas de décor | environ 165, dont une cinquantaine de 3 à 5,6 m | La vedette, visible de partout |
| Fanions | plus de 8 m au-dessus de la chaussée, virages relevés compris | Laisse la place aux portiques |
| Qualité basse | étals à 105 m au lieu de 210, bric-à-brac à 20 m au lieu de 70, 38 % des coquilles, 40 % de la foule | Fluidité sur téléphone |
| Mouvements réduits | coquilles deux fois moins vives | Accessibilité |

Enseignes inventées, en français, sans marque ni personne réelle ; bière en gobelets sans marque. Personnages génériques, jamais sur la chaussée.

#### 7.0.0 ter Le Hafengeburtstag de Hambourg

Code : `src/track/props/hambourg/hafenfest*.ts`. Aucun effet sur la physique, aucun obstacle, aucun message réseau.

| Réglage | Valeur | Rôle |
|---|---|---|
| Flotte | 12 grands voiliers (34 à 50 m de mâture), 9 vieux gréements, 6 bateaux de promenade, tous sur l'eau | La vedette, visible du départ, des Landungsbrücken, du port et du pont |
| Quais dégagés | côté Elbe, conteneurs retirés à l'extérieur de la chicane ; au départ, ni arbre ni kiosque devant le bassin | On voit l'eau depuis le kart |
| Ballet (`BALLETT`) | 5 remorqueurs en ronde de 39 × 24 m (44 s), pivot commun (9 s), roulis (4,4 s), 3 jets chacun | Rendez-vous de chaque tour, au pied de l'Elbphilharmonie |
| Guirlandes et enseigne du portique | à plus de 8 m au-dessus de la chaussée | Laisse la place aux portiques |
| Ciel | doré ; il s'assombrit pendant l'avant-dernier tour du meneur. La lumière au sol ne change pas | Route toujours claire |
| Feu d'artifice (`SHELL`, `LAUNCHERS`) | dernier tour du meneur ; 10 tireurs décalés, une gerbe toutes les 11 s chacun, soit 0,9 ouverture par seconde sur tout le circuit ; ouverture en fondu de 0,8 s, extinction en 3,6 s | Fête sans flash : 2 variations par seconde au plus, aucun scintillement |
| Mouvements réduits | un tireur sur deux, fondu deux fois plus long, éclat à 65 %, remorqueurs et manèges plus calmes | Accessibilité |
| En ligne | tout dépend du temps de course et de l'avancement du meneur (`TrackData.updateShow`) : même horaire de tir pour tous | Équité, aucun message |
| Qualité basse | moitié des étincelles et des gouttes, 40 % de la foule | +13 % de triangles et +5 draw calls en moyenne |

Enseignes inventées, en allemand, sans marque ni personne réelle ; bière en chopes sans marque. Personnages génériques, jamais sur la chaussée.

#### 7.0.0 quater La fête des conscrits de Monistrol

Code : `src/track/props/monistrol/conscrits*.ts`. Demande du PO : des plateaux à foin tirés par des tracteurs, l'âge des classes sur des panneaux, la foule et des confettis. Les façades reculent de 5,2 m (`CONSCRITS_SETBACK`) pour loger les chars derrière les murets.

| Réglage | Valeur | Rôle |
|---|---|---|
| Classes | 20, 30, 40, 50, 60, 70, 80 et 90 ans ; une couleur chacune, reprise sur le panneau, le char et les tenues. Les doyens de 90 ans sont dans des fauteuils | On reconnaît la classe de loin |
| Panneau d'âge | 4 × 2 m, à 3,4 m du sol, tourné vers les karts qui arrivent | Lisible à pleine vitesse |
| Chars garés | 18, dont 8 près du départ | La vedette |
| Chars roulants | 2, décalés d'un demi-cycle ; 4,5 m/s (`CONSCRITS_FLOAT_SPEED`), à 5,4 m à droite de l'axe (`CONSCRITS_FLOAT_LATERAL`), dans la montée avant le château | Un à deux chars à doubler par tour |
| Passage libre | plus de 12 m à gauche | On double toujours |
| Entrée et sortie | hangar, barrière de champ, chaussée, puis second hangar. Au-delà de 8,7 m de l'axe, le char n'arrête plus personne | Jamais de kart pincé contre le mur |
| Choc | amorti, mesuré par rapport à la vitesse du char, puis glissade de 3,5 m/s vers le côté libre (`CONSCRITS_SLIP_SPEED`) ; ni tête-à-queue ni arrêt | Jamais coincé |
| Bots | ils évitent les chars comme les autres obstacles mobiles. En simulation (3 courses de 3 tours) : 13 frôlements pour 74 croisements, aucun arrêt | Course fluide |
| En ligne | position fonction pure du temps de course (`TrackData.stepObstacles`) : identique pour tous, aucun message | Équité |
| Conjugaison | les chars roulants restent au hangar, collisions comprises (`setRoadHazards(false)`) | Une bonne voie ne freine jamais |
| Guirlandes et enseigne | à plus de 8 m au-dessus de la chaussée | Laisse la place aux portiques |
| Confettis | canons des chars toutes les 9 s, chute lente de 7 s, tapis au sol, volées derrière les karts ; ils rétrécissent près de la caméra | La fête sans gêner la vue |
| Qualité basse | 40 % des confettis et de la foule, 60 % des danseurs | Fluidité sur téléphone |
| Mouvements réduits | 35 % des confettis, gestes calmés | Accessibilité |

Slogans inventés, personnages génériques, ni drapeau politique, ni marque, ni personne réelle.

#### 7.0.0 quinquies Le carnaval de Venise

Code : `src/track/props/venise/carnaval*.ts`. Demande du PO. Costumes génériques de la commedia et du bal : aucune personne réelle, aucune marque.

| Réglage | Valeur | Rôle |
|---|---|---|
| Silhouettes | cinq : cape et masque blanc à tricorne, médecin à long bec, dame à plumes, soleil doré, arlequin à grelots | Se distinguent de loin, en contre-jour |
| Bal | une trentaine de couples qui valsent, à 1 m au moins des murets ; orchestre de cinq musiciens à perruque, face à la grille | La fête se voit dès le départ |
| Lanternes et portiques | tous les 27 m environ, six portiques ; bas à plus de 8 m au-dessus de la chaussée ; ni au grand saut ni sous l'arche du Rialto | Reconnaissable partout, virages dégagés |
| Tas de confettis | 6 par tour (180, 460, 560, 950, 1200 et 1290 m), 4 × 2,5 m (`CARNAVAL_HEAP_HALF_LENGTH` = 2, `CARNAVAL_HEAP_HALF_WIDTH` = 1,25), à 2 m de l'axe | Voie libre des deux côtés (plus de 5 m) |
| Effet d'un tas | sol « hors-piste » d'adhérence 1,2 (`CARNAVAL_HEAP_GRIP`) : environ 11 km/h perdus à pleine vitesse, ni tête-à-queue ni changement de cap ; le tas se reforme en 5 s (`CARNAVAL_HEAP_REFORM_DELAY`) | Punition légère |
| Bots | les tas sont hors de leur ligne. En simulation (3 courses de 3 tours) : 3 passages sur 432, course de même durée que Venise normale à 1 % près | Course fluide |
| Bateaux | mêmes boucles que Venise ; 7 gondoles et 3 barques à intervalles réguliers, jamais à moins de 5,9 m l'une de l'autre | Aucune traversée ni demi-tour brutal |
| Confettis | fine pluie autour de la caméra, volées derrière les karts, tapis au sol ; au dernier tour du meneur, environ sept fois plus de pièces | La fête sans gêner la vue |
| En ligne | décor à tirages fixes, tas fixes : identiques pour tous, aucun message | Équité |
| Conjugaison | tas retirés (`setRoadHazards(false)`) | Une bonne voie ne freine jamais |
| Qualité basse | 40 % de la foule et des confettis | Fluidité sur téléphone |
| Mouvements réduits | 35 % des confettis, gestes calmés | Accessibilité |
| Musique | celle de Venise, en attendant un thème propre | — |

#### 7.0.0 sexies La Nuit de Noël de La Chambre

Code : `src/track/props/chambre/noel*.ts`. Demande du PO. Rien de religieux, aucune marque, aucun personnage protégé ; le Père Noël est un jouet de bois générique.

| Réglage | Valeur | Rôle |
|---|---|---|
| Lumière | nuit bleue, une seule lumière avec ombres ; halos chauds sous les guirlandes et le sapin (faux éclairage, sans lumière de plus) | Ambiance, route toujours lisible |
| Sapin | 91 m avec son étoile, au sud de la pièce, à 30 m de la route au moins | Repère visible de presque partout |
| Petit train | cinq voitures sur une voie ronde de 28,5 m de rayon autour du sapin, 5,5 m/s | Vie dans le décor, jamais sur la route |
| Guirlandes | 22 traversées, à plus de 8 m au-dessus de la chaussée, portées par des sucres d'orge derrière les murets | Balisent le tour ; aucune dans le vol ni sur l'étagère |
| Cadeaux de la chaussée | 6 par tour (305, 385, 890, 1008, 1165 et 1278 m), 2,3 m de côté (`NOEL_GIFT_SIZE`), rayon de choc 1,3 m (`NOEL_GIFT_RADIUS`), à 1,5 m de l'axe | Au moins 5 m libres de chaque côté ; un anneau clair au sol les annonce |
| Choc | celui des chars de Monistrol (`CONSCRITS_BUMP_*`, `CONSCRITS_SLIP_SPEED`) : vitesse perdue, puis le kart glisse vers le côté le plus large ; ni tête-à-queue ni changement de cap | Punition légère |
| Bots | cadeaux hors de leur ligne. En simulation (3 courses de 3 tours) : 3 touchés sur 432, course plus longue de 1,5 % | Course fluide |
| Clignotement | pulsation de plus de 4 s, un tiers de la lumière au plus ; fixe si les mouvements sont réduits | Enfants, photosensibilité |
| Dernier tour | flocons en papier autour de la caméra, guirlandes plus vives, en quelques secondes | La fête sans gêner la vue |
| En ligne | décor et cadeaux fixes, identiques pour tous, aucun message | Équité |
| Conjugaison | cadeaux de la chaussée retirés, chocs compris (`setRoadHazards(false)`) | Une bonne voie ne freine jamais |
| Qualité basse, mode Fluide | 45 % des flocons ; le mode Fluide retire guirlandes, neige et flocons, jamais le sapin ni les cadeaux | Fluidité sur téléphone |
| Musique | celle de La Chambre | — |

#### 7.0.0 septies Le couronnement à Londres

Code : `src/track/props/londres/couronnement*.ts`. Demande du PO. Le roi, son blason (une théière entre deux petits chiens) et tous les textes sont inventés : aucun nom, chiffre, visage ni symbole royal réel. Le drapeau britannique est le seul élément vrai.

| Réglage | Valeur | Rôle |
|---|---|---|
| Carrosses | deux attelages de quatre chevaux (le roi, puis cinq chiens), 3,4 m/s, boucle de 167 s sur le quai, à 5 m du mur au moins | Longent la route au premier tour, ne la touchent jamais |
| Traversées | guirlandes, drapeaux et cinq arches à couronne, à plus de 8,4 m | Balisent le tour ; aucune sur les ponts |
| Théières | à 48, 728 et 1532 m, à gauche ; une soucoupe peinte marque l'endroit en permanence | On sait toujours où le thé tombe |
| Cycle | 14 s (`CORONATION_TEA_CYCLE`), décalé de 4 s d'une théière à l'autre : penchée et sifflante 2 s (`_WARNING`), verse 3 s (`_POUR`), sèche en 2 s (`_DRY`) ; sec au départ | Annoncé, évitable |
| Flaque | 8,4 × 5 m (`_HALF_LENGTH`, `_HALF_WIDTH`), adhérence 0,5 (`_GRIP`), vitesse max ×0,9 (`_SPEED`) : 10 km/h de moins, pas de tête-à-queue | Punition légère ; 11 m libres à droite |
| Bots | flaques hors de leur ligne : aucune touchée en 3 courses de 3 tours, même temps que Londres normal | Équité |
| En ligne | thé et carrosses calculés à partir du temps de course, aucun message | Même flaque pour tous |
| Conjugaison | thé retiré (`setRoadHazards(false)`) | Une bonne voie ne freine jamais |
| Mode Fluide | retire ballons, confettis et nuages, puis foule, gardes et carrosses ; jamais les théières ni les flaques | Fluidité, jeu inchangé |
| Mouvements réduits | gestes calmés, moins de confettis | Accessibilité |
| Musique | celle de Londres, en attendant un thème propre | — |

#### 7.0.0 octies Caventou agrandi et la sortie d'école

**Le circuit** (demande du PO, tracé dessiné par lui). Code : `src/track/props/caventou/`. Plan réel à l'échelle 1 ; l'école, la barre et la résidence sont interprétées, sans nom.

| Élément | Valeur | Rôle |
|---|---|---|
| Tracé | 1 907 m : rue Caventou, square, rue Le Fort, rue Abélard, rue Michel-Ange, rue Berthelot, parking, passage sous la barre, rue d'Arsonval, rue Louis Spriet, voie ferrée, voie de service, rue Abélard | Un tour du quartier |
| Passages inventés | tunnel sous la barre (large, éclairé, fléché) ; les deux passages à niveau et la voie de service | Le plan réel ne se traverse pas en kart |
| Rues continues | Berthelot et Abélard sont chacune une seule rue droite, visible des deux côtés à chaque croisement (`CROSSINGS`, 14 bouches), bordée de façades jusqu'aux bouts plantés (`STREET_ENDS`) ; barrières basses à claire-voie | On comprend le quartier et où ne pas aller |
| École | un seul bâtiment de plain-pied, continu (132 m), à toit plat, de l'autre côté de la rue d'Arsonval. Depuis la rue Berthelot : porte, médaillons, porte, chenille, porte, chenille ; bandeau de fenêtres basses au-dessus | Fidèle aux photos du PO |
| Collège et abords | à l'ouest du parking, à leur place réelle : barre blanche en trois blocs décalés à toit bombé, gymnase, aile basse grise, blocs et préau rouge orangé, cour, allée, haies, arbres, terrain de foot, petites maisons blanches. L'aile grise est réduite et les maisons décalées pour laisser passer le raccourci ; maisons de fond inventées | Remplace une plaine grise vide |
| Turbos | aucun devant la maison à la fresque de la rue Abélard | On a le temps de la regarder |
| Raccourci | l'allée entre deux immeubles de la rue Berthelot, jusqu'au parking ; turbo à l'entrée | Gain 1,11 s, étroit |
| Tremplins | jeux du square (`launchUp` 5) ; voie ferrée : trois, à 1 424 m à gauche, 1 462 m à droite (6,5) et 1 590 m au milieu (5,5) ; réception dégagée sur 30 m | Placer des figures à la suite |
| Voie ferrée | ligne à deux voies de 1 178 m (`LINE`), indépendante de la piste, visible bien au-delà des deux passages. Karts sur la voie sud, fermée, rails au ras du sol ; heurtoirs fleuris et barrières là où les rails continuent | On arrive sur des rails qui existent déjà |
| Chantier de la voie | `chantier.ts`, 430 m de ligne droite, un geste toutes les 2 à 3 s ; voir le tableau ci-dessous | La partie avec le train était longue et vide (retour du PO) |
| Train | voie nord, à 10,6 m de l'axe de la piste, derrière une clôture basse continue ; deux voitures inventées, 41 m/s, d’ouest en est, un passage toutes les 30 s (`TRAIN`), calculé sur le temps de course ; feux des passages allumés à son approche, sans sonnerie | On croise un train presque à chaque tour ; il ne peut pas toucher un kart |
| Maison à la fresque | brique rouge, combles à la Mansart, fresque de tiges, vagues bleues, soleils et pots jaunes sur la porte et le mur ; toujours affichée, rien devant | Repère de fin de tour, demande du PO |
| Fresques de l'école | quatorze médaillons sur fond noir ; deux longues chenilles bleu et turquoise sur bleu nuit, bec orange et bulle au cœur, dessins originaux du jeu | Couleur et repères |
| Petite manif | 14 adultes sur le trottoir devant l'école, derrière des barrières, banderole et pancartes des deux camps, un chien ; textes en français dans les trois langues | Clin d'œil bon enfant ; figée en qualité Basse, absente de la variante |
| Portiques de conjugaison | le circuit est désormais assez long ; aucun portique de 1 300 à 1 440 m | Le temps de lire |

**Le chantier de la voie ferrée**, dans l'ordre de la course (distance depuis le départ) :

| Où | Quoi | Le choix |
|---|---|---|
| 1 262, 1 291, 1 320 m | chicane : tas de ballast à droite, pile de traverses à gauche, ballast à droite ; pointe à 0,4 m de l'axe | large (6 m) ou à ras de la pointe, avec un turbo étroit à 1 287 m |
| 1 345 m | rangée de quatre boîtes | — |
| 1 374 à 1 391 m | wagon plat à l'arrêt sur les rails | à gauche, 4,3 m et rien ; à droite, 3,7 m entre le wagon et une pile, payés par cinq pièces, un turbo (1 392 m) et une boîte (1 408 m) |
| 1 424, 1 462 m | deux petits tremplins, à gauche puis à droite | une figure sur chacun, ou au milieu les deux de justesse |
| 1 532, 1 562 m | chicane : ballast à gauche, traverses à droite | turbo étroit à 1 558 m, élan pour la suite |
| 1 590 m | tremplin au milieu | dernière figure |
| 1 613 m | rangée de quatre boîtes, puis le virage de sortie | — |

Règles : obstacles fixes au choc amorti (`SoftObstacle`), toujours au moins 3,5 m de passage ; les piles sont en biais pour qu'un kart glisse vers le passage au lieu de s'y coincer. Rayons : `RAIL_HEAP_RADIUS` 4,4 m, `RAIL_STACK_RADIUS` 1,2 m, `RAIL_PINCH_RADIUS` 0,95 m. Panneaux à chevrons et flèches au sol montrent le côté ouvert. Les bots visent le passage annoncé par l'obstacle (`freeLat`) et prennent la voie large du wagon : la voie qui paie est pour le joueur. En Conjugaison, obstacles et panneaux sont retirés (`setRoadHazards`). Rien ne dépasse les murs : le train reste hors de portée.

**La variante « Sortie d'école »**


Code : `src/track/props/caventou/ecole*.ts`. Demande du PO. École, enfants et adultes inventés ; aucun nom.

**Règle de sécurité** : chaque personnage, animé compris, est à 1 m au moins au-delà du mur de piste et du raccourci, bras et cartable compris, et une barrière le sépare toujours des karts. Le code refuse toute autre place ; `tests/unit/track-caventou-ecole.test.ts` le vérifie, y compris avec un kart lancé au hasard.

| Réglage | Valeur | Rôle |
|---|---|---|
| Marge | `KEEP_OUT` 1 m, plus `BODY_RADIUS` 0,7 m autour du corps | Personne à portée d'un kart |
| Barrières | crayons géants (1,3 m) des deux côtés du square, lattes de couleur devant l'école et les groupes, à 0,3 m derrière le mur ; grillage de la pelouse | On voit la limite ; l'entrée du raccourci reste ouverte |
| Foule | 219 personnages fixes en 8 lots, 12 enfants qui jouent, 12 canetons | 40 % des personnages fixes en qualité Basse |
| Cycles | toboggan et marelle 12 s, escalade 16 s | Gestes lisibles en passant |
| Canetons | six rangs de deux, sur 7,4 m de trottoir | Le gag, à côté du panneau de zone 30 |
| Fanions | 30 traversées, point le plus bas 6,8 m (`OVER_ROAD`) | Balisent le tour, sans gêner un saut |
| Avion géant | 7,4 m de long, vers 12 m de haut, 7 m/s, en boucle | Repère de la rue d'Arsonval |
| Dernier tour | avions en papier et confettis quand le premier l'entame | Signal de fin |
| En ligne, pause | tout est calculé à partir du temps de course | Même image pour tous, figée en pause |
| Mode Fluide | retire foule, fanions, avions et confettis, puis jeux, canetons et cerfs-volants, puis craie et avion géant ; barrières et école restent | Fluidité |
| Mouvements réduits | gestes calmés, moins de confettis | Accessibilité |
| Musique | celle de Caventou, en attendant la comptine | — |

#### 7.0.0 nonies La course d'anciennes de Hambourg Parc Planétarium

Code : `src/track/props/stadtpark/oldtimer*.ts`. Demande du PO : un événement local du parc. On montre un rassemblement d'aujourd'hui aux couleurs des années 1950 ; rien sur les années 1930 ni la guerre, aucun uniforme, drapeau national ni croix. Véhicules tous inventés, sans marque, plaque ni numéro de course (un disque, un triangle ou un losange à la place). Le nom de l'événement réel n'est pas repris.

| Réglage | Valeur | Rôle |
|---|---|---|
| Tracé (circuit normal et variante) | 2 798 m, uniquement de vraies rues, dans l'ordre : fourche de l'Ohlsdorfer Straße, place du marché, Alsterdorfer Straße, Himmelstraße pavée, Ohlsdorfer vers le nord, Jahnring, Otto-Wels nord sous les arbres, grand axe (allée nord, tour du planétarium, allée sud), Otto-Wels sud, Südring, Grasweg, Ulmenstraße | Boucle dessinée par le PO, chaque rue relevée en vue de rue ; ville à 75 %, parc à 50 % ; rayon ≥ 15 m ; tour moyen des bots 107 s en 100cc |
| Tremplins | plaque de chantier du Jahnring, marches du planétarium (2,2 m), plaque de l'Otto-Wels sud | Trois sauts ; seules les marches existent en vrai |
| Sentier du bois (`Waldweg`) | vrai chemin du parc, 8,4 m de large, de l'allée sud à l'Otto-Wels sud ; trois pads, vitesse × 0,98 (`LANE_SPEED`) | Raccourci à droite après le planétarium, 1,1 s gagnée |
| Effet de jeu | aucun : sol, murs, grille, boîtes, tremplins et raccourcis du circuit normal, aucun obstacle | Purement visuel |
| Public et objets | derrière les bordures, hors de la limite des karts et des sentiers : 0,95 m pour les gens, 0,25 m pour les objets (`CLEAR`) | On ne touche jamais personne ; vérifié par test |
| Arche et fanions | à plus de 8,3 m au-dessus de la chaussée (`OVER_ROAD`) | Laisse la place aux portiques |
| Voitures garées | trois modèles (petite berline ronde, grande berline, break à flancs de bois) à la place des voitures d'aujourd'hui, une sur sept dans les rues (une sur neuf dans la Himmelstraße), toutes au départ et place du marché | Unité d'époque |
| Paddock de l’Otto-Wels nord | trois monoplaces cigares, berline sur crics et jambes du mécanicien, capots ouverts, side-cars, pneus, fûts, bidons ; sur la contre-chaussée fermée du terre-plein | La vedette |
| Horloge du planétarium | cadran de 8,2 m sur la façade ; la trotteuse fait un tour par minute, la petite aiguille avance de cinq graduations par minute | Lisible depuis tout le grand axe |
| Tableau d'affichage | tour du meneur, nombre de tours, temps ; les plaques basculent en 0,4 s (`FLIP`) | Vraie information de course |
| Famille | la voiture avance de 55 cm en 4,5 s, puis recule ; cycle de 7 s (`FAMILY`) | Gag : elle n'avance jamais |
| Dernier tour | dernier tour du meneur : fumigènes derrière les bordures, grands gestes des drapeaux, en quelques secondes | La fête sans gêner la vue |
| En ligne, pause | tout dépend du temps de course et de l'avancement du meneur (`TrackData.updateShow`) | Même image pour tous, tout s'arrête en pause |
| Qualité basse, mode Fluide | 40 % de la foule ; le mode Fluide retire foule, fanions, drapeaux et fumigènes, puis paille et orchestre, jamais les voitures proches | Fluidité sur téléphone |
| Mouvements réduits | gestes et drapeaux à 35 %, moitié des volutes | Accessibilité |
| Musique | celle du Stadtpark, en attendant un swing | — |

#### 7.0.0 decies La sardine qui a bouché le port de Marseille

Code : `src/track/props/marseille/sardine*.ts`. Ton affectueux : c'est le port entier qui raconte l'histoire. Personnages inventés, aucune marque ni enseigne nouvelle, sirop de menthe sur les tables. La petite sardine du circuit normal laisse la place à la vraie.

| Réglage | Valeur | Rôle |
|---|---|---|
| Sardine | `SARDINE` : 70 m, museau sur le quai sud, queue dressée au-dessus du quai nord | Vue de Rive-Neuve (110 m de piste) ; la queue dépasse aussi des toits au belvédère de la montée et pendant le vol plané |
| Œil | vise le premier de la course, débattement 43° (`GAZE`), cligne toutes les 5,3 s | Elle suit la course |
| Jet d'eau | 26 m/s, 3,6 s toutes les 6,5 s (`JET`) | Repère au-dessus des toits |
| Éclaboussures | retombent à plus de 15 m du mur de piste | Jamais devant la caméra d'un kart sur la route |
| Marge | `KEEP_OUT` 1 m, plus `BODY_RADIUS` 1 m, bras ouverts compris | Personne à portée d'un kart ; le code refuse toute autre place |
| Foule | 184 personnages en 5 lots | 40 % en qualité Basse |
| Grue | un effort toutes les 8 s : c'est elle qui se soulève | Gag ; l'hameçon lâche au dernier tour |
| Guirlandes | 5 traversées, point le plus bas 7,9 m (`OVER_ROAD` 7,6 m) | Ne gênent pas un saut |
| Dernier tour | quand le premier l'entame : coup de queue, cap de 24° vers la mer (`SARDINE.free`), gerbes, sardines qui sautent, chapeaux en l'air | Signal de fin |
| En ligne, pause | tout est calculé à partir du temps de course | Même image pour tous, figée en pause |
| Mode Fluide | retire foule, eau, petites sardines et mouettes, puis remorqueur, grue et hameçon ; la sardine et les bateaux restent | Fluidité |
| Mouvements réduits | gestes, battements et gerbes calmés | Accessibilité |
| Musique | celle de Marseille | — |

#### 7.0.0 undecies La Rome antique

Code : `src/track/props/rome/antique*.ts`. La ville d'aujourd'hui laisse la place à une Rome de dessin animé, aux temples peints. Satire douce : ni combat, ni supplice, ni esclavage ; les porteurs de la litière sont deux sénateurs, et le passager un chat. Étendards au laurier, à la louve rieuse ou au soleil. Les gestes de foule sont des bras en l'air ou des pouces.

| Réglage | Valeur | Rôle |
|---|---|---|
| Effet de jeu | aucun : sol, murs, grille, boîtes, tremplins et raccourci du circuit normal | Purement visuel |
| Obstacles des ruelles | les quatre scooters deviennent char à âne, litière, charrette d'amphores et charrette de foin ; trajectoire, collision et encombrement identiques, vérifiés par test | Seul l'habit change |
| Public et objets | derrière les murs, raccourci compris ; bras levés à 0,6 m autour de chacun | On ne touche jamais personne ; vérifié par test |
| Chaussée | dalles claires hors des pavés, pavés sombres dans les ruelles | Le changement d'adhérence reste lisible |
| Monuments | mêmes emprises : Capitole pour le Vittoriano, nymphée pour Trevi, temple à coupole pour Saint-Pierre, mausolée pour le château, temples pour les églises | Rien de moderne n'est construit |
| Ola du Colisée | deux crêtes, un tour en 9 s | Lisible depuis le grand virage |
| Cirque | quatre chars à deux ânes, 11 m/s ; l'un perd une roue toutes les 11 s, elle roule devant puis revient (`RACE`) | Gag du départ |
| Tortue | 12 légionnaires, 2,4 m d'élan, un choc contre une colonne toutes les 8 s ; le choc remonte de rang en rang (`TORTOISE`) | Gag de la Via |
| Messager | 9 s de course, 2,6 s à tourner son plan, puis demi-tour (`ERRAND`) | Il ne trouve jamais |
| Latin affiché | noms courts (ROMA, AVE, VIA SACRA, VIA LATA, CIRCVS MAXIMVS, CVRIA, FORVM, TIBERIS, SIC, NON, CAVE FELEM), enseignes et bornes I à XII ; COMPENDIVM au raccourci | Correct et très court |
| Dernier tour | dernier tour du meneur : pluie de pétales et de feuilles de laurier, trompettes levées | La fête sans cacher la route |
| En ligne, pause | tout dépend du temps de course et de l'avancement du meneur (`TrackData.updateShow`) ; les obstacles suivent la simulation, comme au circuit normal | Même image pour tous, tout s'arrête en pause |
| Qualité basse, mode Fluide | 40 % de la foule ; le mode Fluide retire foule, étendards et pétales, puis chars, tortue et sénateurs, jamais les obstacles | Fluidité sur téléphone |
| Mouvements réduits | gestes à 35 %, pluie allégée | Accessibilité |

#### 7.0.0 duodecies Le tapis de fleurs de Bruxelles

Code : `src/track/props/bruxelles/fleurs*.ts`. Le tapis de fleurs de la Grand-Place est une vraie tradition du mois d'août ; le motif du jeu (marguerite à seize pétales, abeilles jardinières), les géants et les costumes sont inventés. Dans la variante, ni bière ni drapeau : les réclames et enseignes concernées sont remplacées, les drapeaux deviennent des bannières à rosace.

| Réglage | Valeur | Rôle |
|---|---|---|
| Tapis | `CARPET` : 60 × 84 m ; bandes inclinées de 12° vers la piste | Se lit depuis un kart, par-dessus le muret |
| Sur la chaussée | même motif à plat, opacité 70 % (`ROAD_ALPHA`) ; bordures et damier de départ dégagés | Aucun effet de jeu, route lisible |
| Fleurs | un quart de motif peint (512 px), corolles dessinées par le shader, effacées au loin | Aucune géométrie par fleur |
| Marge | `KEEP_OUT` 1 m, trajet, bras et outil compris (`TOOL_REACH`) | Personne à portée d'un kart ; le code refuse toute autre place |
| Guirlandes | point le plus bas à plus de 8,2 m (`OVER_ROAD`) | Ne gênent pas un saut |
| Géants d'osier | dix, trois coiffes (tulipe, tournesol, pot) | Dansent sur la promenade, derrière le tapis |
| Arrosoirs suspendus | quatre, cycle de 9 s (`POUR`) | Arrosent le tapis, jamais la chaussée |
| Gag du jardinier | un kart passe à moins de 5 m : la fleur perd ses pétales ; pot vidé à 1,2 s, replantée à 1,9 s, éclose à 3 s (`GAG`) | Recommence sans fin ; un peloton compte pour un passage |
| Petite fontaine | l'enfant porte un costume d'abeille intégral et tient un arrosoir | Clin d'œil pudique |
| Pétales | 170 en temps normal, 980 au plus au dernier tour ; ils rétrécissent à moins de 8 m de la caméra ; petites volées derrière les karts sur le tapis | Ne cachent jamais la route |
| Dernier tour | quand le premier l'entame : pétales, six fontaines colorées, géants qui saluent, foule qui saute | Signal de fin |
| En ligne, pause | tout dépend du temps de course (`updateShow`, `updateCrowd`) | Tout se fige en pause |
| Qualité basse, mode Fluide | 40 % de la foule, 45 % de l'eau ; le mode Fluide retire foule, eau, pétales, abeilles et montgolfières, puis géants, outils et arrosoirs ; tapis, massifs et jardinier restent | Fluidité |
| Mouvements réduits | danses et balancements à 30 %, pétales à 35 % | Accessibilité |
| Musique | celle de Bruxelles | — |

#### 7.0.0 terdecies Le dessert du Repas présidentiel

Code : `src/track/props/repas/dessert*.ts`. Le dîner d'État passe au dessert. Les huit convives sont ceux du circuit normal, avec leurs traits ; tous reçoivent exactement les mêmes accessoires, sans réplique ni remarque sur le corps, l'appétit ou la santé. Personnel inventé ; ni alcool (la flûte, la chope et le vin disparaissent), ni marque, ni drapeau.

| Réglage | Valeur | Rôle |
|---|---|---|
| Effet de jeu | quatre flaques de chantilly fixes, demi-axes 5 × 3 m (`DESSERT_CREAM_HALF_LENGTH`, `_HALF_WIDTH`), à 4,7 m de l'axe (`_LATERAL`) : grip 0,62, vitesse ×0,93 | On glisse un peu, comme dans les taches du circuit normal |
| Taches de vin et de sauce | absentes de cette variante : la chantilly les remplace | Un seul effet au sol |
| Places | 52 m après la ligne ; allée intérieure est avant le vol ; allée intérieure ouest avant l'épingle ; sortie du slalom ouest (`CREAM`) | Lignes droites, jamais sur la grille, à la réception d'un saut, sur un pad ou une boîte ; vérifié par test |
| Passage libre | au moins 9 m d'un seul tenant sur 16 | Toujours plus de la moitié de la chaussée |
| Conjugaison | flaques retirées | Une bonne voie ne freine jamais |
| Desserts | biscuit roulé (tunnel), baguette viennoise (raccourci), macarons (fromages), crèmes brûlées, île flottante, charlotte, gaufrette (pont), choux, sucriers, coupes glacées et tours de macarons (verres), tartes | Mêmes places et collisions ; huit verres au plus cèdent la place à la pièce montée et aux souris |
| Nappe | menthe pâle | La chantilly blanche à bords roses se voit de loin |
| Pièce montée | 82 m de haut, à l'est de la table d'honneur (`CAKE_SITE`) ; deux miroirs, murs sud et ouest, la reflètent | Dans le champ sur près des trois quarts du tour |
| Inclinaison | sommet déporté de 8 m, oscillation de 4 m, 10 m de plus au dernier tour (`LEAN`) ; jamais plus de 17° | Elle menace, elle ne tombe pas |
| Convives | regard vers la pièce montée 2,6 s toutes les 11 s, chacun son tour | Gourmandise |
| Personnel | chef dans le vide du U, huit serveurs et le chariot sur le parquet, deux équipes de trois souris derrière le mur de piste (`WAITERS`, `CART`, `MOUSE_LANE`) | Personne à portée d'un kart : 1,9 m au moins derrière le mur, vérifié par test |
| Souris | 5 s de course, arrêt net à mi-chemin | Gag : « on nous a vues ? » |
| Dernier tour | dernier tour du meneur : cotillons, serpentins aux lustres (bas à plus de 40 m), étincelles plus vives et plus nombreuses | La fête sans cacher la route |
| En ligne, pause | tout dépend du temps de course et de l'avancement du meneur (`TrackData.updateShow`), convives et bougies compris | Même image pour tous, tout s'arrête en pause |
| Qualité basse, mode Fluide | 40 % des étincelles et des cotillons ; le mode Fluide les retire avec les serpentins, puis serveurs, chariot et souris ; chantilly, pièce montée et chef restent | Fluidité sur téléphone |
| Mouvements réduits | gestes et oscillation à 35 %, un tiers des étincelles et des cotillons | Accessibilité |

#### 7.0.0 quaterdecies La nuit de 1989 à Berlin

Code : `src/track/props/berlin/nuit89*.ts`. Un événement réel, vécu par beaucoup : on fête les retrouvailles et la liberté, sans moquerie. Ni arme, ni mirador, ni emblème, ni slogan, ni personne réelle, ni alcool. Les deux gardes ont la casquette à la main et reçoivent des fleurs. Drapeaux : fanions à cœur. L'humour vient des petites voitures et des embrassades.

| Réglage | Valeur | Rôle |
|---|---|---|
| Effet de jeu | aucun : sol, murs, grille, boîtes, tremplins et raccourci du circuit normal | Purement visuel |
| Public et objets | derrière les murs de piste, raccourci compris ; 0,6 m de gestes autour de chacun | On ne touche jamais personne ; vérifié par test |
| Le Mur | 3,2 m de haut, 1,5 m d'épaisseur (`WALL`) ; le long de la Spree, à Potsdamer Platz, au Checkpoint et après la Porte ; dix dessins inventés | Repère de la variante |
| Brèches | 9 à 12 m, éclairées ; on se hisse d'un côté et de l'autre, petits marteaux et éclats | La fête se lit en passant |
| Files de voitures | deux files (Unter den Linden, Kiez), une voiture tous les 4,7 m, 0,85 m/s (`CAR`) ; modèle inventé ; une voiture garée pétarade et sautille | Gag |
| Retrouvailles | embrassades, grand-mère et petit-fils, rondes, accordéon sur une chaise, soupe et thé, braseros, « WILLKOMMEN », « HALLO ! » | Émotion |
| Retiré ou remplacé | coupole du Reichstag, tours et toit de Potsdamer Platz, immeubles de verre, fresques de la galerie, ours peints, plage, glaciers, Biergarten, tram moderne | Postérieurs à 1989 ou hors saison |
| Approximations | métro sur l'Oberbaumbrücke, façades rénovées et colorées, quelques enseignes du circuit normal, place du Mur simplifiée | Le circuit reste reconnaissable |
| Lumière | ciel bleu nuit clair, hémisphère à 1,15, phares, halos chauds ; fenêtres éclairées dans l'atlas des façades | Route et objets lisibles |
| Dernier tour | les pans de la Porte s'ouvrent au passage de la ligne, ceux de la Spree à l'approche du meneur (`openAt`) ; feu d'artifice et confettis | La fête sans cacher la route |
| En ligne, pause | tout dépend du temps de course et de l'avancement du meneur (`TrackData.updateShow`) | Même image pour tous, tout s'arrête en pause |
| Qualité basse, mode Fluide | environ un tiers des passants, scènes gardées ; le mode Fluide retire foule et lumignons, puis voitures ; le Mur reste | Fluidité sur téléphone |
| Mouvements réduits | gestes à 35 %, confettis allégés ; aucun clignotement rapide | Accessibilité |

#### 7.0.0 quindecies La burle de Monistrol

La burle est le vent du nord du Velay, qui soulève la neige et forme des congères. Mode d'hiver bon enfant, plus facile que la Tempête (§7.11.1). Fichiers : `src/track/props/monistrol/burle*.ts`, rafales communes avec la Tempête dans `props/common/gusts.ts`.

- **Rafales** : sept par cycle de 47 s, fonction pure du temps de course (rien sur le réseau). Annonce 1,5 s avant : message et flèche, manches à air, traînées au ras du sol. Poussée d'au plus 3 m/s, seulement dans les bois du haut (s 318 à 494 m) et la remontée (s 984 à 1 290 m). Aucune en ville, dans les gorges ni sur les tremplins.
- **Sol** : sur ces tronçons, neige tassée (adhérence × 0,90, vitesse × 0,915, glisse 0,35) ; ailleurs, sol normal. Trois plaques de verglas bleues à liseré blanc (10 × 3,8 m, s ≈ 352, 1 034 et 1 226), chacune d'un seul côté et annoncée 26 m avant par un losange au flocon.
- **Congères** : dix tas au bord de la chaussée ; les traverser ralentit et soulève un nuage. Ils se reforment 5 s plus tard.
- **Aide** : en 50cc, ou avec une aide à la conduite, il ne reste que 35 % du vent, de la glisse et de la perte d'adhérence (`BURLE_GENTLE`, `TrackStorm.gentle`). La baisse de vitesse reste entière.
- **Lisibilité** : neige de la route bleu-gris, bande déneigée sombre et ligne blanche de chaque côté, jalons rouges et jaunes, pads et tremplins inchangés. En rafale, la vue au loin baisse d'au plus 40 %, jamais sous 240 m.
- **Mode Fluide** : poudrerie, traînées, fumées et nuages partent les premiers, puis les habitants ; verglas, congères, jalons et manches restent. Mouvements réduits : moins de flocons, rien qui oscille.
- **Musique** : « Soupe à la fenêtre » (`audio/score/burle.ts`), thème original.

| Constante | Valeur | Rôle |
|---|---|---|
| `BURLE_WIND_SPEED` | 3 m/s | Poussée au plus fort |
| `BURLE_GUST_WARN` / `RISE` / `HOLD` / `FALL` | 1,5 / 0,8 / 1,3 / 1 s | Annonce, montée, plateau, chute |
| `BURLE_SNOW_SPEED` / `GRIP` / `SLIDE` | 0,915 / 0,90 / 0,35 | Neige tassée |
| `BURLE_ICE_GRIP` / `SLIDE` | 0,50 / 0,85 | Verglas |
| `BURLE_DRIFT_GRIP` | 1,2 | Freinage dans une congère |
| `BURLE_GENTLE` | 0,35 | Part gardée en 50cc ou avec une aide |

#### 7.0.0 sexdecies Soir de concert au Grand Stade

Le match est fini, le stade accueille « Les Amendements », groupe inventé. Fichiers : `src/track/props/stade/concert*.ts` et `bass.ts`, `src/physics/bass.ts`, `src/ui/BassHud.ts`.

- **Scène** : sur la demi-pelouse, donc hors de la chaussée ; elle monte avec elle. Écran à deux faces, murs d'enceintes, passerelle lumineuse, scène ronde de Huit-Gants (huit instruments). Deux écrans relais pour la montée et la coursive. Gilda (guitare-pupitre), Basile (basse-urne), Timéa (tampons encreurs), Anonyme (clavier-isoloir).
- **Vagues de basses** : quatre sources (premier virage, demi-tour sous la scène, coursive, slalom ouest), une vague par source toutes les deux mesures, fonction pure du temps de course (rien sur le réseau). Annonce 1,5 s avant : anneaux au sol et bandeau, puis « Saute ! ». Aucune pendant les 5 premières secondes.
- **Prise** : saut juste avant ou juste après le front, ou dérapage en cours : petit bond, puis boost à l'atterrissage. Sinon le kart tremble et perd 6 % de vitesse, sans tête-à-queue. En 50cc ou avec une aide : fenêtre doublée, aucune perte de vitesse.
- **Bots** : ils sautent avec une réussite de 40 % (50cc) à 90 % (Élysée) (`AI_BASS_*`, `ai/aiTuning.ts`).
- **Lumières** : une couleur par seconde, en fondu ; battement d'éclat de 13 % au plus, aucun éclat plein écran. Mouvements réduits : une couleur toutes les 4 s, aucun battement, balancements réduits.
- **Gags** : boule à facettes et caisse à roulettes sur les trajets du ballon et de la tondeuse, stand « Bouchons d'oreilles », file aux toilettes, roadies au repos.
- **Musique** : « Motion de danse » (`audio/score/concert.ts`), thème original à 120 temps par minute. Un peu plus fort près de la scène.

| Constante | Valeur | Rôle |
|---|---|---|
| `CONCERT_BPM` | 120 | Tempo du thème, des lumières et des vagues |
| `BASS_PERIOD` / `BASS_CALM_START` / `BASS_WARN` | 4 / 5 / 1,5 s | Intervalle, calme au départ, annonce |
| `BASS_SPEED` / `BASS_HALF_BAND` | 20 m/s / 1,2 m | Vitesse et demi-largeur du front |
| `BASS_EARLY` / `BASS_LATE` | 0,45 / 0,2 s | Avance et retard permis (`_GENTLE` : 0,9 / 0,4) |
| `BASS_HOP` | 5 m/s | Élan du bond |
| `BASS_BOOST_DURATION` / `BASS_BOOST_MULT` | 0,6 s / 1,3 | Boost à l'atterrissage |
| `BASS_SHAKE_TIME` / `BASS_SHAKE_SPEED_MULT` | 0,4 s / 0,94 | Vague mal prise |
| `BASS_COOLDOWN` | 1,2 s | Délai avant la vague suivante |

#### 7.0.0 septdecies Vernissage au Lou-vroum

Le musée de nuit ouvre ses portes en plein jour : gala d'inauguration. Même tracé, mêmes boîtes, turbos, points de contrôle et raccourci « Derrière le tableau ». Aucune règle nouvelle, rien sur le réseau. Fichiers : `src/track/props/musee/gala*.ts` et `talking.ts` ; le reste du musée se construit en version jour par `withLight(true, …)` (`kit.ts`).

- **Jour** : ciel bleu, soleil et nuages derrière les verrières, murs clairs, tapis rouge (parquet dans les salons, dalles vert d’eau au fossé), drapés de tissu, bouquets à la place des torches. Ni cambrioleur, ni lampes, ni faisceaux d'alarme : le léger frein des faisceaux disparaît donc aussi.
- **Gags** : ciseaux d'or géants au-dessus du ruban coupé ; fontaine de jus d'orange ; artiste vexé devant sa toile blanche ; fromage géant admiré par une souris en nœud papillon. Buffets de petits fours géants, une chaussette monumentale et une pile de pneus au canard complètent la visite.
- **Tableaux bavards** : sept portraits inventés. À l'approche d'un kart, la bouche s'ouvre, les yeux le suivent, une bulle peinte apparaît (`vernissage.*` dans `i18n/*/menu.ts`). Un seul maillage, aucune allocation. Mouvements réduits : bulle toujours visible, visage immobile, invités immobiles.
- **Ronde** : serveurs et chariot à desserts suivent exactement les trajets des gardiens et du chariot de nuit (mêmes rayons).
- **Turbos** : les cinq turbos existants sont servis sur des plateaux d'argent bordés de petits fours ; force et position inchangées.
- **Musique** : « Valse des petits fours » (`audio/score/vernissage.ts`), valse originale à 156 temps par minute ; plus forte près de l'orchestre de chambre.

#### 7.0.0 octodecies Acqua alta à Venise

Matin gris argenté après la pluie, la ville a de l'eau jusqu'aux chevilles et n'en fait pas une affaire. Même tracé, mêmes boîtes, pièces, turbos, tremplins, points de contrôle et raccourci. Fichiers : `src/track/props/venise/acquaFlood.ts` (zones et passerelles, fait foi pour la conduite, le dessin et les bots), `acqua.ts` (ciel, eau, planches, gags), `wadersPalette.ts`.

- **Règle** : cinq tronçons sous l'eau, route sèche entre eux et sur 60 m après le départ. L'eau (surface `'water'`) freine un peu et gicle ; la passerelle vaut la route sèche. Fixe et sans hasard : rien sur le réseau.

| Zone | Eau (m) | Passerelles : abscisses, largeur |
|---|---|---|
| Place Saint-Marc | 62–174 | 57–116 puis 126–179, 4,8 m |
| Fin de la Riva | 440–506 | 435–511, en biais de droite à gauche, 3,9 m |
| Calli | 606–702 | 601–656 puis 664–707, 4,8 m |
| Ruelles nord | 1086–1162 | 1081–1117 à gauche puis 1129–1167 à droite, 3,9 m ; boîtes entre les deux |
| Fondamenta ouest (gué de la version normale) | 1488–1540 | 1484–1544, en biais, 3,9 m |

- **Constantes** (`physics/tuning.ts`) : `ACQUA_WATER_SPEED` 0,885 (vitesse), `ACQUA_WATER_GRIP` 0,92 (adhérence), `ACQUA_GENTLE` 0,5 (part du frein gardée en 50cc ou avec une aide), `ACQUA_WATER_DEPTH` 0,1 m, `ACQUA_BOARD_HEIGHT` 0,22 m (sous le seuil de décollage), `ACQUA_BOARD_RAMP` 5 m, `ACQUA_BOARD_HALF_WIDTH` 1,95 m, `ACQUA_BOARD_HALF_WIDTH_BEND` 2,4 m, `ACQUA_BOARD_EDGE` 0,4 m (bord en pente douce), `ACQUA_FORD_LEVEL` −0,38 m.
- **Gain mesuré** (tour planches contre tour tout dans l'eau, même pilote) : 1,49 s en 150cc, 1,91 s en 100cc, 0,95 s à l'Élysée, 0,89 s en 50cc, 0,75 s en 150cc avec aide. Un tour sur les planches vaut un tour de Venise normale en 150cc (48,9 s contre 49,2 s).
- **Bots** : contrat `TrackData.flood` (`gentle`, `laneAt(t)`). La ligne de course passe sur les planches (`AI_FLOOD_SLACK` 0,5 m) ; à chaque zone, le bot choisit les planches avec la chance `boards` de son niveau (0,75 en 50cc, 0,85, 0,92, 1 à l'Élysée), avec moins d'écart (`AI_FLOOD_NOISE` 0,55, `AI_FLOOD_PERSONAL` 0,4, plafond `AI_FLOOD_SPREAD` 0,9 m) et le même évitement (`AI_FLOOD_AVOID` 1). Mesure (3 courses de 3 tours) : 80 à 88 % du temps sur les planches, durée de course de −4,4 à +1,7 % par rapport à la version normale, aucun bot coincé.
- **Annonce** : deux bandes claires en travers de la route, deux panneaux à vagues, premières planches orange et crème ; rives crème tout du long.
- **Gags** : serveur imperturbable en bottes jaunes et son client au journal ; gondoles garées en double file sur la place, sabot et contravention, gondolier bras au ciel ; orchestre sur chaises hautes d'arbitre ; chats en file sur leur propre passerelle, d'une chatière à l'autre ; pigeons sur bouées canard. Les passants portent des bottes de pêche vives.
- **Budget** : 52 maillages, 168 078 triangles. Pour y tenir, moins de tables et de passants sur la place, ni masques ni estrade de café, un fil à linge sur trois en moins.
- **Eau** : une seule nappe translucide animée, teinte du ciel en vue rasante, aucun reflet calculé.
- **Musique** : « Barcarolle en bottes » (`audio/score/acqua.ts`), composition originale en 6/8 : mandoline, guitare et contrebasse pincées, clarinette ; plus forte près de l'orchestre.
- **Saison** : mis en avant du 10 au 31 octobre.

### 7.0.1 Raccourcis : gains mesurés et turbos (2026-12-22)

Référence : `docs/SHORTCUTS.md` (méthode, essais, décisions des bots). Mesure : kart 150cc, meilleure ligne, sans drift ni objet. **Fourchette visée : 1,0 à 1,8 s ; plafond : 2,0 s.** Tous les raccourcis sont donc gagnants s'ils sont bien passés. Un pilote qui enchaîne les mini-turbos sur la route gagne moins ; un boost d'objet dans le passage ajoute environ 1 s.

| Circuit | Raccourci | Gain | Turbos dans le passage |
|---|---|---|---|
| Essai | Chemin de l'épingle | 1,73 s | — |
| Lyon | Traboule Saint-Jean | 1,24 s | 2 rangées de dalles |
| Hambourg | Allée des conteneurs | 1,52 s | — |
| Monistrol | Lit du ruisseau | 1,59 s | 1 pad, entre les deux rochers |
| Lille | Douves de la Citadelle | 1,29 s | 1 pad |
| Paris | Galerie de la Madeleine | 1,15 s | 2 pads |
| Rome | Forum de Trajan | 1,31 s | 1 pad |
| Berlin | Passage du Checkpoint | 1,51 s | — |
| Marseille | Escaliers du Panier | **2,40 s** | 1 pad de 10 m au dernier tiers |
| Bruxelles | Galeries royales Saint-Hubert | 1,37 s | — |
| Londres | Mews Shortcut | 1,51 s | — |
| Venise | Calle stretta | 1,36 s | — |
| Repas présidentiel | Sous la baguette | 1,12 s | 2 dalles |
| La Chambre | Sous le lit | 1,70 s | 1 pad de 8 m avant la sortie |
| Caventou | Allée de la résidence | 1,11 s | 1 pad, à l’entrée |
| Saint-Quentin | Allée du parking | 1,40 s | aucun |
| Sainte-Foy-lès-Lyon | Passage du chantier | 1,56 s | aucun |
| Sainte-Foy-lès-Lyon | Chemin du bois (discret) | 1,07 s | aucun |

**Exception de Marseille.** Le plafond de 2,0 s est dépassé de 0,40 s. Sans pad assez long, le passage faisait perdre du temps à un expert (−0,52 s en Élysée) ; avec, il lui rapporte +0,21 s. **Exception conservée** avec le vol plané, qui se joue bien avant sur le tour. À Monistrol, l'expert passe de −0,13 à +0,53 s. Au Repas présidentiel, la baguette lui rapporte +1,19 s. Un pad de raccourci suit les mêmes règles qu'un pad de piste (§3.5). Politique de prise par les bots : §6.0.

**Fiches manquantes** : Marseille, Bruxelles, Londres et Venise sont publiés sans fiche ici. En attendant, la référence est l'en-tête de `src/track/cities/<id>.ts`.

### 7.0.2 Raccourcis fous (La Chambre, Berlin, Lyon)

Couloir hors piste, ligne de 4,4 m (`HARD_LINE_HALF` 2,2), gain visé 2,5 à 3,5 s, perte visée 4 à 6,5 s (150cc). Adoucis le 2026-12-25 (« trop durs », PO). Entrée : panneau jaune « ! » 40 m avant, deux mâts rayés. Code : `src/track/hardShortcut.ts` (physique), `hardShortcutLook.ts` (décor), `src/core/hardShortcuts.ts` (issue).

| Circuit | Lieu | Raté | Geste | Gain / perte mesurés (150cc) |
|---|---|---|---|---|
| La Chambre | pied du demi-tour du tapis | slime (piège) | freiner, suivre la règle courbe | 3,25 s / 4,3 à 4,4 s |
| Berlin | parc, avant le rond-point de la colonne | mare (piège) | sentier en S, sans freiner trop | 3,0 s / 4,75 à 5,3 s |
| Lyon | place, sortie du pont | fouille (trou de 20 m) | arriver droit et vite sur le tremplin ; un mini-turbo avant fait gagner plus | 2,1 s sans mini-turbo, 3,3 s avec / 4,8 s |

- **Piège** : plus de `HARD_TRAP_GRACE` 0,35 s hors de la ligne, au sol ⇒ vitesse plafonnée à `HARD_TRAP_SPEED` 20 % pendant `HARD_TRAP_TIME` 0,8 s, puis retour (`HARD_TRAP_RETURN` 1,2 s). L'étoile protège. `HARD_TRAP_THROUGH` = true : on traverse au ralenti, sans retour.
- **Trou** : tremplin de la largeur de la ligne (`HARD_RAMP_LENGTH` 5 m, `HARD_RAMP_HEIGHT` 0,8 m, élan `HARD_RAMP_UP` 11 m/s, divisé par la cylindrée), vide de `HARD_HOLE_DEPTH` 6 m, retour en `HARD_HOLE_TIME` 1,8 s.
- **Retour** `HARD_RETURN_BACK` 25 m avant l'entrée (30 m à La Chambre) ; les portes prises pendant un essai raté sont rendues. Au-delà de `HARD_MAX_TIME` 3 s + longueur / `HARD_SLOWEST` 18 m/s dans le couloir : raté.
- **Fermé** (barrières aux deux bouts, piste identique à celle sans raccourci) : en ligne (`HARD_ONLINE` false), tutoriel, conjugaison, épreuves à règles propres, conduite aidée.
- **Bots** (`aiTuning.ts`) : essai `BOT_HARD_CHANCE` 0 / 1 / 5 / 12 % par passage (50cc → Élysée), dont ratés `BOT_HARD_FAIL` – / 40 / 30 / 25 % ; un seul à la fois ; jamais le premier au dernier tour ; au-dessus d'un trou, renonce sans mini-turbo.

### 7.1 Circuit de test (M1)

Longueur cible **≈ 950 m** ; un bon tour ≈ 38 s. Séquence, dans le sens de la course :

| # | Séquence | Taille | Détail |
|---|---|---|---|
| 1 | Ligne droite de départ | 200 m | **Pad 1** à 120 m |
| 2 | Grand virage à droite | 180°, R ≈ 60 m | Drift neutre ⇒ orange |
| 3 | Montée | 80 m, +6 m | **Tremplin 1 (petit, 11)** sur la crête |
| 4 | Descente + courbe à gauche | 90°, R 35 m | Atterrissage en pente |
| 5 | Épingle à gauche | 180°, R ≈ 20 m (v0.2 : était 15 m) | Drift intérieur ⇒ violet atteint vers 130° de cap. **Pad 2** en sortie |
| 6 | Chicane droite-gauche | 2 × 45°, R 25 m | Enchaînement de drifts |
| 7 | Vallon | −4 m puis +5 m sur 120 m | **Tremplin 2 (grand, 16)** au sommet ⇒ ×3 figures |
| 8 | Virage rapide à droite | 90°, R 45 m | **Raccourci** : coupe de 30 m dans l'herbe, rentable seulement en boost. **Pad 3** avant la ligne droite |

Palette : route `#5B5F66`, vibreurs `#E63946` / `#F1FAEE`, herbe `#7CB342`, ciel `#9ED8F5`.

### 7.2 Lyon — « Circuit des Deux Fleuves » (M3), ≈ 1 600 m

Tracé : place Bellecour (départ, autour de Louis XIV) → Opéra → **tunnel de la Croix-Rousse** → quais du Rhône → pont vers la Presqu'île → pont sur la Saône → Vieux Lyon → montée en lacets de Fourvière (basilique + tour métallique) → tremplin de descente → pont sur la Saône → Bellecour.

| Élément | Détail |
|---|---|
| Signature | **Tunnel de la Croix-Rousse** de 250 m : sombre, brouillard resserré, éclairage orange linéaire, puis tube néon avec 2 pads. Lacets de Fourvière : 3 virages serrés (R 16 m, v0.2 : était 14 m) en montée |
| Raccourci | Traboule du Vieux Lyon : passage couvert de 6 m avec un pilier central ; ≈ −1,5 s |
| Tremplins | Grand tremplin à la descente de Fourvière (16) ; petit sur la rampe du quai (11) |
| Danger | Flaques sur les quais (grip ×0,7) |
| Palette | Ocre `#D9A066`, rose `#E8A2A2`, bleu Rhône `#3E8EBF`, pierre blanche `#F2EEE4`, tuiles `#B5502E` |
| Détails locaux | 1) **Bouchon lyonnais** dans le Vieux Lyon : devanture en bois, tables à **nappes à carreaux rouges et blancs**, ardoise « Menu du jour ». 2) **Théâtre de Guignol** : castelet rouge à rideau mi-clos, bâton et bicorne posés sur la tablette (objets, pas de marionnette visible). 3) **Étal de quenelles et de saucissons** (rosette, cervelas) sous un auvent. 4) **Pots lyonnais** (bouteilles à fond épais) sur les tables. 5) **Illuminations du 8 décembre** : lumignons sur les rebords de fenêtres le long des quais (petits points orange émissifs). 6) Tablier de mâchon et coussin de praslines roses sur un comptoir. 7) Mur peint en trompe-l'œil (fresque générique) près de la Croix-Rousse |
| Note visuelle v2 (2026-12-21) | Retour PO « mieux différencier, plus beau ». La ville n'est plus un semis de cubes isolés : **fronts bâtis continus** (rangées mitoyennes ocre / rose / jaune le long des quais de Saône, Vieux-Lyon face à la Presqu'île, quais du Rhône, rive gauche), îlots de 3 × 3 parcelles pour le reste ; fenêtres dessinées dans le shader des façades (travées et étages) ; **basilique de Fourvière agrandie ×1,3** pour dominer la ville depuis les quais et Bellecour. Tracé et gameplay inchangés. Sources : `src/track/props/lyon/city.ts`, `facades.ts`, `monuments.ts` (`BASILICA_SCALE`) ; l'en-tête de `src/track/cities/lyon.ts` ne décrit pas la v2. Longueur dans le code : ≈ 1 700 m |

### 7.3 Hambourg — « Hafen Grand Prix » (M3), ≈ 1 750 m

Tracé : **Elbphilharmonie** (départ et arrivée) → Speicherstadt (canaux, ponts mobiles) → Landungsbrücken → Alter Elbtunnel → port à conteneurs (chicanes, portiques) → montée de la Köhlbrandbrücke → Reeperbahn (néons génériques) → Michel → retour à l'Elbphilharmonie.

| Élément | Détail |
|---|---|
| **Monument majeur : Elbphilharmonie** | Exigence du product owner. À la pointe de HafenCity : socle d'entrepôt (Kaispeicher) en **brique rouge-brun**, surmonté d'une **verrière bleutée aux fenêtres facettées** et d'un **toit blanc ondulé en vagues**. Elle encadre la ligne de départ et reste visible depuis la Köhlbrandbrücke et la ligne droite d'arrivée. Monument héros : ≤ 10 k triangles, LOD 2 niveaux, outline |
| Signature | **Ponts mobiles** de la Speicherstadt : cycle de 8 s (5 s à plat, 3 s levés à 12°). Levé, le pont devient un tremplin (`launchUp` 13) |
| Raccourci | Allée entre deux rangées de conteneurs : 4 m de large, ≈ −1,2 s, risque de choc |
| Tremplins | Sommet de la Köhlbrandbrücke (16) ; ponts mobiles (13) |
| Danger | Pavés mouillés du port (grip ×0,8), pieds des portiques |
| Palette | Brique `#8E2F23`, cuivre vert-de-gris `#5FA38F`, bleu acier `#46637A`, verre de l'Elbphilharmonie `#9CC3DA`, toit `#F4F6F8`, conteneurs `#D8432F` / `#2E6FB7` / `#F08A24` |
| Détails locaux | 1) **Stand de Fischbrötchen** aux Landungsbrücken : comptoir blanc et bleu, petits pains au hareng. 2) **Fischmarkt** : étals sous halle de brique, caisses de poissons et de fruits. 3) **Vitrine de Franzbrötchen** (roulés à la cannelle) dans une boulangerie d'angle. 4) **Bateaux de port** : remorqueur rouge, bac jaune et vert de la ligne de port (générique), voiliers amarrés. 5) **Mouettes** : vol en cercle au-dessus de l'eau (8 à 12 oiseaux instanciés, animation simple). 6) Bouées de sauvetage rouges et blanches, bittes d'amarrage. 7) **Éoliennes** côté Elbe, en toile de fond (pales qui tournent) |
| Note visuelle v2 (2026-12-21) | **Elbphilharmonie déplacée** : sur l'eau du port, en **avant-gauche de la ligne droite de départ** (≈ 40° de l'axe), sur le môle de la pointe de HafenCity, agrandie ×1,35 pour dominer l'horizon ; visible dès la grille et en fin de Reeperbahn (`ELBPHI_PLACE` = (134 ; −112), `src/track/props/hambourg/decor.ts`). **Petit centre** côté ville de la ligne droite de départ (`props/hambourg/altstadt.ts`, 0 draw call ajouté) : rangée de maisons de marchands façon **Deichstraße** / Cremon (étroites, pignon sur rue, poutres de levage, pignons baroques, façades brique / enduit blanc / crème, toits ardoise, tuile ou cuivre), trouée sur le **Rathausmarkt** (place pavée, Rathaus en grès à toit de cuivre vert et beffroi central) et **Alsterarkaden** blanches à l'est. Aussi : ciel nordique « gris-mouette », brume froide, nuages bas ; palette hanséatique (brique, clinker, enduit blanc) ; tour du Michel aux proportions réelles. Pas de pignons à redans (réservés à Lille). Longueur dans le code : ≈ 1 770 m |

### 7.4 Monistrol-sur-Loire — « Sentiers du Bilhard » (M3, v2), ≈ 1 520 m

Corrections du product owner, prioritaires sur RESEARCH.md : **pas de pont sur la Loire ni d'épingles du Velay dans le tracé**. Course « vieille ville + gorges » sur ≈ 37 m de dénivelé. _Section réalignée sur le code le 2026-12-22 (`src/track/props/monistrol/layout.ts`)._

Tracé : place de la Victoire et église Saint-Marcellin (départ, en haut du bourg) → descente en lacets doux dans les ruelles → plongée sous-bois → **gorges du Bilhard** (route encaissée, deux ponts de pierre, cascades, méandre) → vol plané au-dessus de la **Marmite de Géants** → remontée raide par les prés → cour du **Château des Évêques** (sommet) → place.

| Élément | Détail |
|---|---|
| Monuments | **Château des Évêques** (pierre beige-gris, tours rondes, porche en arc brisé) : monument héros. Église Saint-Marcellin (clocher carré, pierre volcanique alternée). **Marmite de Géants** : vasque rocheuse ronde creusée par l'eau, en basalte sombre, avec une eau turquoise |
| Surfaces | Retour PO « du bitume en dehors du centre-ville ». **Pavés** dans le centre ancien seulement (`MONISTROL_COBBLE_RANGE` : du château au dos-d'âne des ruelles, en passant par la place) : grip ×0,92, vitesse inchangée. **Bitume** partout ailleurs, gorges comprises : route normale. L'eau ne reste que dans le lit du raccourci et la Marmite (grip ×0,7, vmax ×0,6 dans la vasque) |
| Signature | **Gorges du Bilhard** sur ≈ 500 m : route entre falaises de granit d'environ 20 m, le long du ruisseau, avec cascades, vasques et brume. Courbes douces et enchaînées, propices aux drifts orange en série |
| Tremplins | **Tremplin de vol de la Marmite** (`MARMITE_JUMP_LAUNCH_UP` = 21, au lieu de 26) : vol plané de 2 à 4 s, **une seule figure** avant l'ouverture (et non plus trois), détail au §15.6. Dos-d'âne pavé des ruelles (11), deux ponts de pierre en dos-d'âne (6,5) |
| Raccourci | **Lit du ruisseau** : on coupe le méandre par l'eau peu profonde (`STREAM_SHORTCUT` : vmax **×0,75**, grip ×0,7, 6 m de large, deux rochers solides) avec un turbo à mi-parcours. 93 m au lieu de 170 m : **gagnant même sans boost**, 1,59 s sans drift et +0,53 s pour un expert Élysée (§7.0.1). _Corrigé le 2026-12-22 : ce document indiquait ×0,6 et « perte de temps sans boost »._ |
| Danger | Descente des ruelles à ≈ 8 %, remontée à ≈ 10 % ; rochers du lit ; porches du château en goulet |
| Palette | Pierre beige `#CBB89D`, basalte `#3B3A3C`, vert prairie `#6FA34A`, tuiles `#B4522F`, eau du ruisseau `#4FA3A5`, terre du sentier `#8A6A45` |
| Détails locaux | 1) **Lentilles vertes du Puy** en sacs de toile empilés devant une épicerie. 2) **Dentelle du Puy** en guirlande entre deux façades des ruelles (bande blanche ajourée, texture alpha). 3) **Étal de fromages fermiers** (tommes, fourme) sur une planche en bois. 4) **Verveine du Velay** : bouteilles vertes en vitrine et bouquets séchés. 5) Marché de place avec parasols et cagettes. 6) Vaches de race locale dans les prés de la remontée (silhouettes immobiles, hors piste). 7) **Éoliennes** sur la crête des prés, en toile de fond |

### 7.5 Lille — « Pavés du Nord » (M3), ≈ 1 550 m

Tracé : Grand-Place (départ, autour de la colonne de la Déesse) → Vieille Bourse → arcades (tunnel court) → Vieux-Lille pavé → Citadelle (boucle du pentagone) → boulevards → Porte de Paris (rond-point) → ligne droite au pied du Beffroi de l'Hôtel de Ville → Grand-Place.

| Élément | Détail |
|---|---|
| Signature | **Pavés glissants** du Vieux-Lille : grip ×0,75, micro-shake caméra continu (trauma 0,05), charge de drift ×1,1 (le risque est récompensé) |
| Raccourci | Douves de la Citadelle : passage dans l'herbe, ≈ −1,5 s en boost |
| Tremplins | Remparts de la Citadelle (2 × 11) ; dos-d'âne du boulevard avant le Beffroi (16) |
| Danger | Rond-point de la Porte de Paris |
| Palette | Brique `#A63A2B`, pierre blanche `#EFE9DC`, or `#D4A93A`, ardoise `#4A4F57`, douves `#5E8C4A` |
| Détails locaux | 1) **Baraque à frites** sur le boulevard : caravane à auvent rayé, cornets géants, enseigne générique « Frites ». 2) **Terrasse moules-frites** sur la Grand-Place : tables, casseroles noires fumantes, montagne de coquilles vides. 3) **Étals de la Braderie** le long du Vieux-Lille : tréteaux de brocante (lampes, vaisselle, vieux vélos). 4) **Enseigne « Biloute »** sur un estaminet (générique, en clin d'œil au parler local ; berceuse du P'tit Quinquin évoquée par une petite boîte à musique en vitrine). 5) **Estaminet** avec ardoise « Carbonnade — Welsh — Potjevleesch ». 6) Vitrine de gaufres fourrées à la vergeoise. 7) Vitrine de **merveilleux** (meringues à la crème) et pyramide de bocaux de chicorée générique |
| Note visuelle v2 (2026-12-21) | Bâti flamand fusionné par quartier ; **petit centre** de la Grand-Place (immeuble Art déco à gradins, Trois Grâces, Grand'Garde, oriflammes au lys) ; **Beffroi Art déco** de l'Hôtel de Ville (≈ 104 m) ; lucarnes baroques de la Vieille Bourse ; ciel du Nord bas et nuageux, lumière douce ; trottoirs de grès et bas-côtés verts du parc de la Citadelle. 13 meshes, ≈ 135 k triangles. Écart de gameplay constaté dans l'en-tête : pavés du Vieux-Lille à grip ×0,8 et vmax ×0,95 (la ligne Signature ci-dessus indique ×0,75). Longueur dans le code : ≈ 1 530 m |

> **Paris et Rome (M4)** : RESEARCH.md ne couvre pas encore ces deux villes. Les repères ci-dessous sont des monuments notoires ; le lead peut demander à `agent-researcher` une fiche de validation (silhouettes, couleurs, matériaux) avant la modélisation. La géographie est **compressée et assumée** : on garde l'ordre logique des quartiers, pas les distances réelles.

### 7.6 Paris — « Grand Prix de l'Étoile » (M4), ≈ 2 200 m

Le circuit le plus long (≈ 88 s au tour) et la finale des Grands Prix. Tracé, dans le sens de la course :

| # | Séquence | Taille | Détail |
|---|---|---|---|
| 1 | **Place de la Concorde** (départ et arrivée) | Place, 120 m | Grille autour de l'**obélisque** (pierre rose, pyramidion doré) et des deux fontaines. Ligne d'arrivée côté rue Royale |
| 2 | **Champs-Élysées** | Ligne droite montante de 320 m, +5 m | **Pads 1 et 2** ; aspiration (A11) très rentable. Rangées d'arbres taillés en cubes, réverbères |
| 3 | **Rond-point de l'Étoile** autour de l'**Arc de Triomphe** | ¾ de tour, R ≈ 45 m | **Chaos** : 6 petites voitures génériques sans marque tournent en sens de course à 10 m/s (A13). La piste ne passe **jamais** sous l'Arc (tombe du Soldat inconnu). Le virage dure plus de 5 s : violet garanti, en contre-braquage sur la ligne large ; le défi est de ne pas percuter la circulation |
| 4 | Avenue d'Iéna → Trocadéro | Descente de 220 m, −8 m | Courbe à droite R 40 m |
| 5 | Pont d'Iéna → **Tour Eiffel** | 160 m | On passe **entre les quatre piliers** (arches brun Tour Eiffel, treillis en losanges simplifiés). **Pad 3** sous la tour |
| 6 | **Quais de Seine** (voie sur berge, rive gauche) | 260 m, demi-largeur 6 m | Boîtes vertes des bouquinistes sur le parapet haut, péniches amarrées côté eau (mur). **Petit tremplin (11)** sur la rampe de remontée du quai. Tunnel court (60 m) sous un pont |
| 7 | **Notre-Dame** (île de la Cité) | Boucle du parvis, R 25 m | Façade et deux tours carrées en pierre claire, flèche fine. Décor neutre (garde-fous §1) |
| 8 | **Louvre** : cour Napoléon | Slalom de 140 m | Contournement de la **pyramide de verre** à l'échelle réelle (35 × 21,5 m, réseau de losanges) et de **trois petites pyramides** (9 × 5,6 m), bassins triangulaires et jets d'eau. Palais en U : arcades, terrasse à statues, étage noble à pilastres, ardoises, **pavillons à dôme carré** dont celui de l'Horloge dans l'axe de la pyramide (≈ 49 m). Sortie par les guichets (passage de 30 m entre deux pavillons). Code : `src/track/props/paris/louvre.ts` |
| 9 | **Montmartre** | Montée pavée de 250 m, +14 m (≈ 6 %) | Rue pavée (grip ×0,8, surface `cobbles`), façades étroites, deux courbes R 22 m. Arrivée au pied du **Sacré-Cœur** (dômes blancs, campanile). Décor neutre |
| 10 | Descente de la Butte → rue du Faubourg-Saint-Honoré | Descente de 200 m, −14 m | **Grand tremplin (16)** à la bascule de la Butte, panorama sur les toits en zinc ⇒ ×3 figures |
| 11 | **Palais de l'Élysée** (clin d'œil) | Ligne droite de 120 m | Grille dorée, cour pavée, perron avec tapis rouge. Panneau d'agence immobilière : « **Bail de 5 ans à pourvoir. Visites en avril-mai 2027.** » Petit drapeau tricolore. Aucun personnage, aucun gag sur une personne |
| 12 | Rue Royale → Concorde | Virage à gauche, R 30 m | Arrivée |

| Élément | Détail |
|---|---|
| Signature | **L'Étoile** : un rond-point à 270° où l'on drifte au milieu d'une circulation générique (voitures sans marque, au contact : vmax ×0,7 pendant 0,5 s, sans culbute). On y gagne un violet si on garde son sang-froid. Contraste avec les quais étroits et la montée pavée de Montmartre |
| Raccourci | **Galerie de la Madeleine** (`PARIS_PASSAGE`, `src/track/props/paris/passage.ts`), après le retour PO « le passage secret à Paris est nul » : un passage couvert (dallage en damier, devantures, verrière) coupe l'angle intérieur de la rue Royale, entre la rue de l'Élysée et la Concorde. 55 m au lieu de 79 m, **2 pads**, 9 m de large. Risque : deux coudes serrés aux embouchures (R ≈ 12 m) et deux colonnes de fonte à la corde. Gain mesuré : 1,15 s sans drift, +0,59 s pour un expert Élysée (§7.0.1). _Remplace les « Escaliers de la Butte », qui n'existent pas dans le code._ |
| Tremplins | Grand (16) au sommet de Montmartre ; petit (11) sur la rampe de la voie sur berge |
| Pads | 2 sur les Champs-Élysées, 1 sous la Tour Eiffel |
| Danger | Circulation de l'Étoile ; péniches (mur) le long du quai ; pavés de Montmartre |
| Monuments héros | **Tour Eiffel** et **Arc de Triomphe** (≤ 10 k triangles chacun, LOD 2 niveaux, outline). Visibilité : la Tour Eiffel se voit depuis les Champs-Élysées, les quais et le sommet de Montmartre ; le Sacré-Cœur se voit depuis la Concorde |
| Lecture low-poly | Tour Eiffel : silhouette en « A » évasé à 3 étages, couleur brun-bronze ; Arc : bloc massif clair à grande voûte ; obélisque : aiguille rose à pointe dorée ; pyramide : verre bleu pâle à losanges et meneaux clairs ; Sacré-Cœur : dômes blancs ovoïdes ; Notre-Dame : deux tours carrées et une flèche |
| Palette | Pierre haussmannienne `#E6DCC6`, zinc des toits `#7F8C95`, brun Tour Eiffel `#6B4F3A`, or `#D4AF37`, Seine `#5E7F86`, vert bouquiniste `#2F5D3A`, blanc Sacré-Cœur `#F5F2EA`, verre de la pyramide `#A9C6D3` |
| Détails locaux | 1) **Café-terrasse** à chaises tressées et guéridons ronds, auvent rouge « Café ». 2) **Kiosque à journaux** vert à toit en dôme. 3) **Colonne d'affichage** verte à dôme, couverte d'affiches de spectacles inventés. 4) **Station de vélos en libre-service** générique (sans logo), vélos gris-vert alignés. 5) **Boulangerie** : vitrine de baguettes en panier et de croissants, enseigne « Boulangerie ». 6) **Bateau-promenade vitré** qui glisse sur la Seine le long des quais (décor animé, sans collision). 7) Fontaine Wallace vert sombre. 8) Plaques de rue bleues à liseré vert |

#### 7.6.1 La douane du canal
Un douanier inventé (uniforme bleu, casquette, grosse moustache, pistolet à eau de jouet) tient un péage au bord de l'eau, sur les quais, 138 m après la tour Eiffel et avant le souterrain. Un portique à deux panneaux l'annonce de loin.

| Voie | Écart à l'axe | Règle |
|---|---|---|
| « Douane du canal » (large) | du bord de l'eau à +4,8 m | 5 pièces prélevées au passage, sans ralentir, avec un merci ; avec moins de 5 pièces, rien n'est pris mais jet d'eau |
| « Passage libre » (étroit, à droite) | de +4,8 m au mur | gratuit mais risqué : 6 m avant la ligne, une ouverture de 3,3 m entre un fût et une barrière baissée, en biais jusqu'au mur, qui ramène vers l'ouverture ; 9 m après, un second fût presque dans l'axe oblige à un écart |

| Constante (`tuning.ts`) | Valeur | Effet |
|---|---|---|
| `TOLL_PRICE` | 5 | pièces prélevées |
| `TOLL_SPRAY_TIME` | 0,8 s | durée de l'arrosage |
| `TOLL_SPRAY_KEEP` | 0,15 | part de vitesse gardée à l'impact |
| `TOLL_SPRAY_SLOW` | 0,04 | vitesse maximale pendant l'arrosage (jamais 0) |
| `TOLL_IMMUNITY_TIME` | 8 s | immunité après un arrosage |
| `TOLL_STEP_MAX` | 3 m | avance maximale par pas : au-delà, c'est un replacement, pas un passage |
| `TOLL_DRUM_RADIUS` | 0,6 m | rayon des deux fûts |
| `TOLL_GATE_WIDTH` / `TOLL_BAR_RADIUS` | 3,3 m / 0,5 m | ouverture du passage libre, rayon de la barrière |
| `TOLL_BAR_SLANT` | 1 | biais de la barrière (m de recul par m vers le mur) |
| `TOLL_BLOCK_AFTER` / `TOLL_BLOCK_OFFSET` | 9 m / −0,5 m | second fût : distance après la ligne, écart au milieu de l'ouverture |

- **Fusion** : un attelage passe comme un seul kart ; celui de devant paie ou se fait arroser, et l'attelage tient bon.
- **Jamais deux fois de suite** : après un arrosage, immunité de 8 s, puis le passage suivant sans les 5 pièces est offert.
- **Protections** : étoile, fusée et protection après une chute passent sans payer ; le bouclier absorbe le jet et se consomme.
- **Bots** : même règle. À 90 m (`AI_TOLL_AHEAD`), un bot qui a 5 pièces vise la voie payante, sinon le passage libre.
- **En ligne** : l'hôte décide et envoie l'événement `toll` ; l'invité applique l'arrêt à son propre kart dès réception.
- **Où il est absent** : variante grève (le cortège tient la rue). En Conjugaison, décor seulement, sans fût. Miroir : même péage, de l'autre côté.
- **Contrat** : `TrackData.toll` (`types.ts`) ; règle dans `src/coins/Toll.ts`, décor dans `src/track/props/paris/douane.ts`.

### 7.7 Rome — « Circuito dei Sette Colli » (M4), ≈ 1 900 m

Tracé, dans le sens de la course :

| # | Séquence | Taille | Détail |
|---|---|---|---|
| 1 | **Colisée** (départ et arrivée) | Demi-tour de 180°, R 50 m | Grille sur l'esplanade ; on longe l'ellipse à arcades en travertin, côté effondré visible |
| 2 | **Via dei Fori Imperiali** | Ligne droite de 320 m | **Pads 1 et 2**. En contrebas à gauche, le **Forum romain** : colonnes isolées, arcs, temples en ruine. Pins parasols |
| 3 | **Piazza Venezia** | Rond-point, ½ tour, R 35 m | Devant le **Vittoriano** (« la machine à écrire ») : marbre blanc éclatant, longue colonnade courbe, quadriges en bronze vert au sommet. Monument héros |
| 4 | Ruelles vers la **Fontaine de Trevi** | 260 m, demi-largeur 5 m | Pavés `sampietrini` (grip ×0,8, surface `cobbles`), façades ocre et terracotta, **scooters** (A13). Petite place de Trevi : fontaine baroque adossée à un palais, bassin turquoise (mur bas) |
| 5 | **Piazza Navona** | Ovale de 200 m | L'ancien stade de Domitien devient une boucle naturelle : on tourne autour des trois fontaines et de l'obélisque central. Double courbe R 25 m ⇒ deux drifts orange |
| 6 | **Berges du Tibre** (quai bas) | 280 m | Platanes, mur de quai, eau vert-olive. **Petit tremplin (11)** sur un pont en dos d'âne |
| 7 | **Castel Sant'Angelo** | Rampe hélicoïdale ¾ de tour, R 22 m, +10 m | Tour cylindrique massive, ange de bronze au sommet. On monte par la **rampe en spirale** autour du château (drift intérieur ⇒ violet au sommet) |
| 8 | Saut du bastion → Via della Conciliazione | **Grand tremplin (16)** | On saute du bastion vers l'avenue ⇒ ×3 figures. Statues d'anges du pont Sant'Angelo en arrière-plan |
| 9 | **Place Saint-Pierre** | Tour de l'ellipse, R 60 m | On longe l'intérieur de la **colonnade du Bernin** (4 rangs de colonnes simplifiés en 2), obélisque au centre, dôme en fond. Décor neutre (garde-fous §1). **Pad 3** en sortie |
| 10 | Retour par le **Circo Massimo** | Ligne droite de 250 m | Clin d'œil : la piste antique des courses de chars, pelouse et gradins herbeux. Arrivée au Colisée |

| Élément | Détail |
|---|---|
| Signature | **Ruelles et scooters** : passages étroits pavés où circulent 4 scooters génériques (sans marque) en va-et-vient à 7 m/s. Au contact : vmax ×0,7 pendant 0,5 s, sans culbute. Puis la **rampe en spirale** de Castel Sant'Angelo, un drift continu de ¾ de tour en montée |
| Raccourci | **Traversée du Forum** : à la fin de la Via dei Fori Imperiali, on descend dans le Forum et on coupe en diagonale entre les colonnes (terre, grip ×0,85, colonnes renversées en obstacle) pour rejoindre Piazza Venezia ; ≈ −1,3 s en boost |
| Tremplins | Grand (16) depuis le bastion de Castel Sant'Angelo ; petit (11) sur le pont en dos d'âne du Tibre |
| Pads | 2 sur la Via dei Fori Imperiali, 1 en sortie de la place Saint-Pierre |
| Danger | Scooters des ruelles, bassins des fontaines (murs bas), colonnes du Forum dans le raccourci |
| Monuments héros | **Colisée** et **Vittoriano** (≤ 10 k triangles chacun, LOD 2 niveaux, outline). Le Colisée se voit depuis la Via dei Fori Imperiali et le Circo Massimo |
| Lecture low-poly | Colisée : ellipse à 3 rangs d'arcades + attique, un côté plus bas (effondré) ; Vittoriano : gros bloc blanc horizontal à colonnade et quadriges ; Castel Sant'Angelo : cylindre trapu brun-ocre surmonté d'un ange ; Trevi : façade claire + bassin turquoise ; colonnade : deux bras courbes de colonnes blanches |
| Palette | Travertin `#E3D5B8`, ocre romain `#C9783E`, terracotta `#B5562F`, marbre du Vittoriano `#F7F5EF`, bronze vert `#4F7D6B`, pin parasol `#3F6B3A`, Tibre `#6E8B6A`, ciel `#A7D3F0` |
| Détails locaux | 1) **Gelateria** : vitrine réfrigérée de bacs de glace colorés, enseigne « Gelati ». 2) **Pizza al taglio** : comptoir à grandes plaques rectangulaires. 3) **Petite citadine italienne bombée** façon années 60 (générique, sans logo), garée de travers dans les ruelles. 4) **Scooters rétro** génériques garés en épi (distincts des scooters mobiles A13). 5) **Terrasse de trattoria** à nappes à carreaux rouges et blancs, fiasques de chianti. 6) **Chats de Largo Argentina** : 4 à 6 chats posés sur les ruines (décor, sans collision ; aucun lien avec une signature). 7) Fontanelle (borne-fontaine en fonte) sur les places. 8) Linge tendu entre les façades des ruelles |
| Note | Les scooters et les voitures de l'Étoile partagent un même système d'**obstacles mobiles sur spline** (§10) |
| Note visuelle v2 (2026-12-21) | Retouches visuelles, tracé et gameplay inchangés : palazzi générés à leur taille et fusionnés (1 draw call), **piazza du Trastevere** dans un virage des ruelles, Colisée à demi-colonnes avec brèche en rampe de brique, dôme de Saint-Pierre nervuré, Ponte Sisto, attique de Trevi, sampietrini en rangs ; ciel bleu, brume dorée, soleil chaud. Écarts assumés notés dans l'en-tête : rampe de Castel Sant'Angelo en **½ tour** (R 28 m) au lieu de ¾ (le sol est 2D), largeur de ruelle globale. Longueur dans le code : ≈ 1 990 m |

### 7.8 Berlin — « Spree Express » (8e circuit), ≈ 1 935 m

Source : `docs/research-berlin.md` ; code `src/track/cities/berlin.ts` (propriétaire `agent-track-artist`, constantes de surface `BERLIN_*` locales au fichier). Hors Grands Prix (§6.1).

| # | Séquence | Détail |
|---|---|---|
| 1 | **Porte de Brandebourg** (départ) | 5 passages entre les piles (piles = obstacles fixes, R 0,8 m) ; Pariser Platz pavée ; **pad 1** |
| 2 | **Reichstag** | Virage à droite autour de la coupole de verre |
| 3 | **Tiergarten** → **Großer Stern** | Forêt (boîtes 1), puis 135° à gauche en drift autour de la Colonne de la Victoire |
| 4 | **Potsdamer Platz** | Chicane R ≈ 22 m entre tours de verre, rails de tram (grip 0,9), 3 flaques (grip 0,75) |
| 5 | **Checkpoint Charlie** | La piste contourne le bloc ; **raccourci** = corde pavée de 7 m le long de la guérite symbolique (grip 0,9, ≈ −1,2 s) |
| 6 | **East Side Gallery** → **Oberbaumbrücke** | Fresques génériques, boîtes 2 ; passage sous le viaduc en brique, rame de métro jaune animée au-dessus (décor), **2 pads** |
| 7 | **Fernsehturm** | Virage à gauche autour de la tour, rails de tram |
| 8 | **Île aux Musées** (Berliner Dom) | **Grand tremplin** (16) au-dessus du quai |
| 9 | **Unter den Linden** | Ligne droite d'arrivée bordée de tilleuls, **pad 4**, boîtes 3 |

Pavés : grip 0,95, vitesse ×0,98. Garde-fous §1 : guérite et Mur évoqués par des objets et des fresques génériques, aucun personnage, aucune référence mémorielle traversée par la piste.

**Note visuelle v2 (2026-12-21).** Bâti berlinois instancié : Altbauten Gründerzeit crème et gris à corniches alignées, oriels, toits mansardés ; Plattenbauten de la RDA à loggias colorées à l'est. **Kiez** face à l'East Side Gallery : trottoir berlinois, Späti, café, Imbiss, colonnes Litfaß, lanternes à gaz, dent creuse ouverte sur un Hinterhof (enseignes génériques, aucun personnage). Coupole de verre translucide du Reichstag, Fernsehturm effilé, Weltzeituhr, ogives de l'Oberbaumbrücke ; ciel pâle, lumière froide, bordures jaune U-Bahn et anthracite (`src/track/props/berlin/`).

### 7.9 Repas présidentiel — Palais de l'Élysée (M7), ≈ 1,5 km

Code : `src/track/cities/repas.ts`, `src/track/props/repas/`. Les karts, minuscules, font la course sur la nappe d'un grand dîner d'État (1 cm réel ≈ 0,6 m de jeu). La table est un U ouvert, dans une salle dorée à lustres et rideaux rouges, le parquet 45 m plus bas. Demi-largeur de route 8 m, murs à 11 m. Variantes : miroir et « Le dessert » (§7.0.0 terdecies). Musique : « Valse du banquet » (`banquet`, 156 BPM, §8.1).

| # | Séquence | Détail |
|---|---|---|
| 1 | **Table d'honneur** (départ) | Devant l'hôte ; boîtes en début de branche est |
| 2 | **Allée extérieure est** | Bouteille couchée en tunnel ; détour du plateau de fromages, tache de vin à la corde ; assiette plate dont le rebord fait tremplin (4,5) ; verre-pilier |
| 3 | **Assiette creuse** | Épingle relevée, R 22,5 m |
| 4 | **Allée intérieure est**, puis **vol plané** | Virage à gauche, pad, tremplin de vol (`REPAS_LAUNCH_UP_GLIDE` = 15) sur toute la largeur. Traversée **en biais de 20°** du vide de 18 m entre les deux branches, puis grand virage de réception à gauche (R ≈ 62 m) |
| 5 | **Allée intérieure ouest** | Boîtes, pad et flaque de la saucière, tous après la réception ; puis épingle relevée de la pièce montée |
| 6 | **Allée extérieure ouest** | Serviette en tremplin (6,5), pont-couteau, slalom, tache de vin, seconde assiette plate |

| Élément | Détail |
|---|---|
| Surfaces | Nappe = route ; taches de vin et de sauce : grip 0,62, vitesse ×0,93 ; miettes = hors-piste |
| Saut trop court | Le kart retombe sur un **plateau de service incliné** (jusqu'à 6 m sous la nappe, grip 0,85, vitesse ×0,8) et remonte sur la table d'en face |
| Raccourci | **Sous la baguette** : tout droit dans les miettes, couloir de 6,4 m, 2 dalles turbo ; 1,12 s sans drift, +1,19 s pour un expert Élysée (§7.0.1) |
| Danger | Trois verres posés sur la piste (piliers solides) |
| Convives | Bustes géants de dirigeants caricaturés, qui suivent la course du regard. Décor non jouable, sans drapeau ni symbole ; caricature de leurs attitudes publiques, selon les garde-fous du §1. _Exception à la règle « aucun personnage » du §7, propre à ce circuit._ |

Zone de vol plané détaillée au §15.6.

### 7.10 La Chambre — chambre d'enfant (M7), 1,34 km

Fiche complète : `docs/circuit-chambre.md`. Code : `src/track/cities/chambre.ts`, `src/track/props/chambre/`. Même échelle que le Repas (1 cm réel ≈ 0,6 m). Demi-largeur de route 8 m, murs à 11 m, pente au plus 11,6 %. **Hors coupe**, variante miroir seulement. Musique : « Le ressort s'emballe » (`chambre`, 144 BPM, §8.1). La variante de nuit viendra plus tard.

| # | Séquence | Détail |
|---|---|---|
| 1 | **Tapis-circuit** (départ) | Arche en cubes, pad, demi-tour R 25, boîtes ×5 |
| 2 | **La règle** | Montée au bureau (12 m), pad, un grand chiffre tous les 10 m |
| 3 | **Bureau** | Virage de la lampe R 30, boîtes ×4, slalom entre crayons et cahiers (piliers solides), pad |
| 4 | **Vol plané** | Tremplin sur toute la largeur (`CHAMBRE_LAUNCH_UP_GLIDE` = 15), vide de 38 m, arrivée sur le lit (8 m) ; affiches de campagne sur le mur, réveil « 49.3 » en face, qui sonne à l'arrivée des karts |
| 5 | **Lit** | Virage de l'oreiller R 30 : l'extérieur freine (vitesse ×0,8, grip 0,9) ; saut du matelas (11) puis deux plis de couette (4,5) en descente |
| 6 | **Tour du lit-tiroir**, au sol | Boîtes ×5 et ×4 ; entrée du passage secret à droite dans le premier virage |
| 7 | **Étagère couchée** | Livre ouvert en tremplin (5,5), bande roulante de 11 m, tranches de livres hors-piste, quatre serre-livres solides |

| Mesure (2026-12-23) | Valeur |
|---|---|
| Tour en 100cc, 8 bots | ≈ 46 s en course ; 42 à 46 s seul |
| Tour lancé seul, 50cc / 150cc / Élysée | 51 à 53 s / 37 s / 34 s |
| Vol neutre / piqué / redressé | 3,4 à 3,7 s / 1,9 à 2,1 s / 3,9 s ; posé entre 57 et 129 m du pied (réception : 55 à 132 m) |
| Ligne risquée du vol (à gauche, 3 anneaux, 6 pièces) | +0,23 s (50cc) à +0,43 s (Élysée) |
| Passage « Sous le lit » (148 m au lieu de 208 m, grip 0,85, vitesse ×0,9) | 1,70 s sans drift ; +0,16 s pour un expert Élysée |
| Rendu, 8 karts | 78 draw calls au plus, 60 images/s ; décor ≈ 125 k triangles |

**Écarts avec la fiche** : les deux bouts sud sont allongés (tapis et tour du lit), sinon le tour durait 36 s en 100cc ; le passage suit une courbe douce au lieu d'une ligne droite et reçoit le turbo de réserve ; le livre ouvert est moins haut (0,65 m) et les serre-livres sont reculés, pour qu'un kart en boost retombe avant eux.

**Chute dans le vide** : un kart qui tombe entre le bureau et le lit repart sur le bureau, avant le tremplin.

### 7.11 Les Marches du pouvoir — circuit très dur, ≈ 1 340 m

Tracé, difficulté et règle de chute : `docs/circuit-tres-dur.md` et §20. Décor : même document, §0.8.

Un tapis rouge aux barres de marches dorées monte, sur un viaduc sans rambarde, jusqu'à un palais inventé dont le dôme porte un fauteuil vide géant. Quatre étages, chacun ouvert par une plaque à chiffre romain et reconnaissable à ses gags : ascenseur en panne et bureau de vote perché (I), huissiers en gants blancs puis buste colossal qui bâille (II), statues assoupies et échelle graduée 12, 30, 51 % (III), candélabres et lustres pendus aux nuages (IV). Au sommet, l'escalier du palais n'a pas de première marche ; on redescend par « Sortie par ici ».

Satire des honneurs en général : ni personne réelle, ni parti, ni drapeau, ni symbole militaire. Le damier blanc et bleu nuit du bord et les panneaux bleu nuit restent réservés à la conduite ; rien du décor ne se balance.

#### 7.11.1 Variante « Tempête au sommet » (`marches:tempete`)

Même tracé, mêmes sauts, même règle de chute, avec du vent, un sol mouillé et des spectateurs farceurs. Tout dépend du seul temps de course (`props/marches/storm.ts`) : la tempête est la même pour tous, et après un rejeu.

- **Vent** : 8 rafales par cycle de 53 s, en diagonale. Annonce de 1,2 s (manches à air, tracts qui volent, sifflement, flèche au HUD), montée 0,7 s, plein vent 1,2 s, descente 0,8 s. Une rafale pleine déplace le kart de 5,2 m/s dans son sens, soit au plus 3,7 m/s environ en travers, sans toucher au cap ni à l'élan ; elle se contre en braquant. À l'abri : autour des quatre sauts (24 m avant, 40 m avant le saut 2, 12 m après), planche, épingle, étroit, balanciers. Les 4 premières secondes sont calmes.
- **Pluie** : adhérence ×0,85, et 80 % de la rotation du kart n'emporte pas son élan (moitié moins en dérapage) : il élargit en virage. 12 flaques : adhérence ×0,45, glisse totale. Tremplins et planche restent comme sur le sec ; jamais de flaque ni de jet à moins de 45 m d'un tremplin à trou.
- **Jets** : 12 loges, un jet toutes les 4,6 s chacune, tarte ou farine. La cible au sol se voit 1,6 s avant l'impact (élan 0,7 s, vol 0,9 s), puis compte encore 1,5 s ; rayon 1,25 m, il reste toujours la place de passer. Touché : × 0,85 pendant 0,7 s, rien d'autre ; bouclier, Langue de Bois et Remaniement protègent.
- **Écran** : 3 s de crème qui coule ou de farine que la pluie lave, sur la vue touchée ; dense aux bords, 12 % au plus au milieu. « Mouvements réduits » : un simple bord blanc, fixe.
- **Bots** : ils compensent 70 % du vent et contournent les cibles. Constantes : `STORM_*` (`physics/tuning.ts`), `AI_STORM_*` (`ai/aiTuning.ts`).


### 7.12 Nuit au Lou-vroum — musée la nuit, ≈ 1 630 m

Circuit `musee` (sources et règles de droit : `docs/lieux-3.md` § 2). La vraie marque n'est écrite nulle part ; la pyramide est stylisée (losanges, bonnet de nuit), les œuvres sont des caricatures dessinées par nous.

- **Tour** (bots) : 64 à 66 s en 50cc, 56 à 58 s en 100cc, 47 à 49 s en 150cc, 41 à 44 s en Élysée.
- **Ordre** : esplanade et pyramide (y 0) → hall (−8) → grand escalier au tapis rouge, tremplin à figures (élan 15) face à la statue ailée (+2) → galerie dorée → salon rouge → très longue galerie (290 m, deux turbos) → salle bleu nuit, chicane → fossé et donjon, demi-tour relevé (−5) → cour des sculptures, trois terrasses (2,5 / 1,25 / 0, deux tremplins d'élan 7) → passage voûté → esplanade. Les étages se suivent sans se superposer : une seule hauteur de sol par point.
- **Raccourci** « Derrière le tableau » : couloir dérobé de la longue galerie à la salle bleue, largeur 7,2 m, deux turbos, gain ≈ 1,1 s.
- **Ronde de nuit** (`props/musee/night.ts`, fonction du temps de course) : chariot à tableaux (4 m/s) et deux gardiens à lampe (2,4 m/s), chocs amortis ; trois faisceaux d'alarme dans la galerie dorée qui montent et descendent, vitesse × 0,94 sur 1,6 m quand un faisceau bas touche un kart, avec un éclair. Le tout est retiré en Conjugaison.
- **Gentleman cambrioleur** (haut-de-forme, cape, monocle), jamais sur la piste : sur le toit devant la lune avec une baguette, dans un cadre vide avec un chronomètre, au fond du fossé, face aux karts, avec une plante verte, à cheval dans la cour avec le trophée.
- **Gag** : devant l'immense banquet, statues, bustes et convives peints regardent tous le minuscule portrait.
- **Lumière** : peinte dans les couleurs de sommets, salle par salle (`props/musee/kit.ts`, `lightAt`). La chaussée ne descend jamais sous 80 % de sa couleur, les bordures sous 94 %.
- **Musique** : « Sur la pointe des gants », mi dorien, 134 BPM, vibraphone, clarinette, contrebasse, balais.

### 7.13 Le Grand Stade — soir de match loufoque, ≈ 1 590 m

Circuit `stade` (sources et règles de droit : `docs/lieux-3.md` § 3). Stade, clubs, publicités et mascotte sont inventés : FC Pantoufles (violet et menthe) contre AS Moustaches (orange et bleu canard), « Huit-Gants » la pieuvre gardienne de but.

- **Tour** (bots) : 61 à 64 s en 50cc, 54 à 56 s en 100cc, 46 à 48 s en 150cc, 40 à 44 s en Élysée.
- **Ordre** : parvis → tunnel des vestiaires (creux à −3,5 : la pelouse n'apparaît qu'en haut) → pelouse, virage autour de la cage → rampe et demi-tour dans la boîte à spectacles (−8), sous la demi-pelouse → montée dans la tribune est → coursive haute (+14) → grand saut à figures (élan 15) et descente en écharpe → slalom ouest, rond central (élan 8) → tunnel des supporters → parvis, friterie, village des supporters (tremplin, élan 9). Aucune branche ne passe au-dessus d'une autre.
- **Transformation** (`props/stade/show.ts`, fonction du seul temps de course, `updateShow`) : annonce au tableau à 19 s ; le toit s'ouvre de 20 à 48 s (deux moitiés, 70 m) ; la demi-pelouse monte de 25 à 57 s (12,5 m au milieu, bord sud plus haut) sur huit vérins hors piste ; confettis et faisceaux ensuite. La chaussée et ses collisions ne changent jamais ; pelouse fermée, il reste au moins 4 m au-dessus de la rampe et 6 m dans la boîte.
- **Obstacles amortis** (`stepObstacles`) : ballon géant (rayon 2,2 m) et tondeuse-robot (1,5 m), toujours plus de 5 m de libre à côté. Retirés en Conjugaison ; ce circuit y est grisé, faute de lignes droites pour les portiques.
- **Raccourci** « Par la friterie » : on traverse le stand, largeur 7,2 m, un turbo, gain ≈ 1,8 s.
- **Public** (`props/stade/fans.ts`) : ≈ 5 500 silhouettes instanciées, ola et écharpes calculées par la carte graphique ; moitié en mode Fluide, 45 % en qualité basse. Le dedans n'est pas dessiné depuis le parvis, ni l'inverse.
- **Musique** : « Fanfare pour une pelouse volante », fa majeur, 144 BPM, cornet, trombone, tuba, chœur.

### 7.13.1 Tout premier lancement

Joueur sans difficulté enregistrée, record, statistique ni fantôme : Lyon et « Campagne » 100cc présélectionnés jusqu'à la fin de sa première course (course simple, un seul joueur), sans rien écrire. Ensuite, défaut 150cc comme avant. Tutoriel proposé une seule fois ; lancer une course vaut « Plus tard ». Code : `src/ui/firstRun.ts` ; essai : `?firstrun=1`.

### 7.13.2 Écran de course allégé

- Un seul message central à la fois (`src/ui/messagePriority.ts`) : vital (GO, dernier tour, touché, arrivée) > important (tour, bouclier, objet refusé, chute) > normal (figures, pouvoirs) > anecdote (« BOOST ! », mini-turbo). Un message moins important est abandonné, jamais mis en attente ; à égalité, le plus récent gagne.
- Ligne du joueur en jaune plein, flèche et contour blanc (`src/ui/raceFocus.css`).
- Record : enregistré comme avant ; fêté seulement si un temps existant est battu ou si le joueur est sur le podium, sinon « premier temps enregistré » (`src/records/recordParty.ts`).
- « Circuit suivant » au tableau final, course simple hors ligne à 1 ou 2 joueurs : ordre du menu, sans le circuit d'essai ni Les Marches du pouvoir (`src/core/nextTrack.ts`).

### 7.13.2 bis Aides aux débutants (2026-12-26)

- **Aides débutant** : interrupteur sur l'écran du pilote, un par joueur local, éteint par défaut, encadré de jaune pour un nouveau joueur. Allumé = direction forte (ou le niveau déjà choisi), drift et gaz automatiques : les mêmes réglages qu'Accessibilité, et il s'affiche allumé dès que les trois aides sont actives. L'éteindre rend les réglages d'avant. Règles inchangées : temps « assisté », raccourcis fous fermés dès qu'un joueur local est aidé. Pas d'interrupteur au salon en ligne, où les réglages s'appliquent.
- **Départ turbo** : consigne « Accélère juste avant le vert ! » pendant les feux, jusqu'à la première réussite (`elysee-kart.startBoost`, propre à l'appareil). Raté de peu, un message sans effet : « Trop tôt ! » (appui tenu entre −1,0 et −0,55 s) ou « Trop tard ! » (entre −0,25 s et le vert), affiché `START_COACH_TIME` = 1,6 s. Rien sans pédale de gaz (accélération automatique tactile).
- **Mot aux deux derniers** : au tableau final d'une course normale de 4 karts ou plus, 6 phrases en rotation, une sur deux avec une astuce.
- **Étiquettes des rivaux** : quand deux noms se recouvrent, le plus proche de la caméra s'affiche (un vrai joueur avant un bot), l'autre s'efface en fondu, vue par vue. Disparition après `NAME_TAG_HIDE_DELAY` = 0,1 s (fondu `NAME_TAG_FADE_OUT_TIME` = 0,12 s), retour après `NAME_TAG_SHOW_DELAY` = 0,35 s (fondu `NAME_TAG_FADE_IN_TIME` = 0,2 s). Anti-clignotement : `NAME_TAG_KEEP_BONUS` = 0,85, `NAME_TAG_SHOW_MARGIN` = 0,3.

**Tutoriel (2026-12-26).** Gaz automatique (tactile ou « Commandes ») : l'étape 1 dit que le kart avance tout seul et se valide après `DRIVE_AUTO_TIME` = 5 s en roulant. Drift automatique : la charge est validée à l'orange (`DRIFT_ORANGE` = 2), car l'aide relâche à ce niveau. Le haut de l'écran de course (objet, sens inverse, messages, feux, fiche mobile) se place sous le bandeau du tutoriel, jamais tronqué. Le bilan change de ton selon les étapes réussies : moins d'un quart, moins des deux tiers, au-delà.

**Circuit à l'ouverture et textes (2026-12-26).** Le choix du circuit ne s'ouvre jamais sur un circuit grisé (Conjugaison, Relais), même pour un nouveau joueur (`ui/trackFit.ts`). Élision devant un nom inséré (`i18n/elision.ts`) : d'/qu' devant voyelle et h muet ; Hollande, Hamon, Hue et tout h inconnu gardent « de ».

**Écrans de fin et portrait (2026-12-26).** Écrans de fin (classement, Bataille, scrutin, podium) : aucune validation avant `END_CONFIRM_DELAY` = 1 s ; Espace, A/B de la manette et le toucher exigent en plus `END_DRIVE_QUIET` = 0,8 s de repos, car ils servent aussi à conduire (`core/endGuard.ts`). Téléphone en portrait : hors ligne, la course se met en pause (menu habituel) ; en ligne, elle continue.

### 7.13.3 Écran des circuits

- Une image prise dans le jeu par circuit, son tracé, ses records s'il y en a, et sa difficulté (`level` dans `src/track/cityMeta.ts`) : facile (18 m de large, aucun virage serré), moyen, difficile (moins de 13 m), très difficile (Les Marches du pouvoir).
- « Lancer la course » reste visible sans défiler dès 1024×640.
- Un circuit change ? Relancer `node scripts/vignettes.mjs` (images et tracés).
- **Téléphone** (hauteur ≤ 500 px, 2026-12-26) : une seule rangée de vignettes qui défile au doigt, la dernière visible coupée au bord ; nom d'au moins 14 px, difficulté en barres et mot, réglages et départ d'au moins 44 px ; tracé du circuit choisi à droite (masqué à 600 px de large et moins). Un glissement ne change pas la sélection ; la liste défile jusqu'au circuit choisi, à l'ouverture comme à la manette ou au clavier.

### 7.14 (retiré) Crotte géante signature

Retirée de tous les circuits à la demande du PO le 2026-12-26 : hors sujet. Ne pas la remettre.

### 7.15 Rue Mulot — Saint-Quentin

Circuit `saintquentin` (hors Grands Prix), sur de vraies rues, à l'échelle 0,67. Fichiers : `src/track/cities/saintquentin.ts` et `src/track/props/saintquentin/`. Test : `tests/unit/track-saintquentin.test.ts`.

| Élément | Valeur |
|---|---|
| Longueur | 1 772 m, chaussée de 11,2 m, 12 places, rues voisines à 36 m d'axe à axe au moins |
| Tracé | rue du départ, rue Mulot, rond-point, boulevard Roosevelt, grande allée du parc, kiosque, rue du Moulin, rue des Jacobins, chevet, flanc sud et tour ouest de la basilique, rue Raspail, rue Albert Thomas |
| Départ | face à la maison jaune, qui ferme la perspective ; aucun obstacle ne la cache de l'entrée de la rue à l'arrivée (test de ligne de vue) |
| Parc | stabilisé : adhérence 0,94, vitesse 1 ; pelouse roulable jusqu'à 12,5 m de l'axe : adhérence 0,88, vitesse 0,9 |
| Tremplins | butte de l'allée du parc (6,5 × 1,1 m), camion-plateau rue Raspail (6 × 1,15 m), rampe de chantier rue Albert Thomas (5,5 × 1 m) |
| Turbos, boîtes | 7 pads, 9 rangées |
| Raccourci | « Allée du parking », au sud de la basilique, sans toucher l'édifice : 1,40 s, vitesse 0,92, sans turbo |
| Tour des bots | 78 s en 50cc, 69 s en 100cc, 60 s en 150cc, 54 s en Élysée (moyenne sur 3 tours) |
| Gags | chantier où une personne travaille et quatre regardent, déménagement trop chargé ; rien devant la basilique, les monuments ni la maison jaune |
| Musique | « Le Tour des cloches », sol dorien, 138 BPM, composition originale |
| Budget mesuré | 148 900 triangles, 56 maillages, 6,9 Mo |

Écarts avec la réalité : rues élargies, sortie du rond-point décalée au sud, statue et stèle du parc simplifiées, rues quittées par la course réduites à une amorce derrière des barrières.

### 7.16 Sainte-Foy-lès-Lyon — les hauteurs

Circuit `saintefoy` (hors Grands Prix), sur de vraies rues, à l'échelle 1,1. Fichiers : `src/track/cities/saintefoy.ts` et `src/track/props/saintefoy/` (`plan.ts` : emprises des bâtiments, données OpenStreetMap ; `releve.ts` : murs, portails, maisons, arbres, poteaux et panneaux relevés côté par côté, posés par `facades.ts` ; `domaine.ts` : grand bâtiment, chapelle, jardins ; `stade.ts` : terrain de sport, école, atelier ; `annexes.ts` : devantures, horloge, entrée du domaine). Test : `tests/unit/track-saintefoy.test.ts`.

| Élément | Valeur |
|---|---|
| Longueur | 1 846 m, 12 places ; presque plat : 4,6 m de relief, pente maximale 2 % |
| Tracé | rue résidentielle, allée du domaine, bord ouest des jardins, lisière du bois et pignon nord du grand bâtiment, cour derrière la chapelle, terrain de sport en diagonale, allée de l'école, rue droite de 200 m, primeur et grande rue, parking, ruelle, retour |
| Départ | devant une maison crème aux volets bleus ; rien ne la cache au départ ni à l'arrivée (test de ligne de vue) |
| Tremplins | première rue (5,5 × 1,05 m), saut d'entrée sur le terrain de sport (7 × 1,5 m), ralentisseur de la rue droite (4,6 × 0,5 m, presque toute la largeur), ruelle (5,5 × 1 m) |
| Turbos, boîtes | 9 pads, 10 rangées |
| Obstacles doux | 3 paires de caddies qui traversent le parking, 3 pastèques qui roulent devant le primeur, des ballons géants qui traversent le terrain, 3 groupes de bacs dans la première rue, 3 balises de travaux en chicane dans la rue droite (passage libre vers le milieu de la chaussée) |
| Raccourci | « Passage du chantier », vers le parking : 1,56 s, vitesse 0,96, sans turbo |
| Raccourci discret | « Chemin du bois » : trouée dans la palissade du coin nord (627 m), lacets de terre, vieille rue entre ses murs, sortie à l'étoile (1 285 m). 454 m au lieu de 658, large de 7,2 m dont 5 roulants ; terre 0,73 (adhérence 0,85), rue 0,78, bords = hors-piste. Neuf éboulis solides en quinconce (`EBOULIS`) : deux dans les lacets, sept dans la rue droite, passage libre d'environ 2 m de l'autre côté. Gain sans faute : 1,7 s en 50cc, 2,0 en 100cc, 1,1 en 150cc, 0,6 en Élysée ; chaque choc coûte environ 0,5 s, tout droit on perd 2 à 4 s (demande du PO : il était trop facile et rapportait trop). Ni panneau ni scintillement : ornières, feuilles et lanterne. Les bots le prennent 5 fois moins qu'un autre raccourci (`botChance` 0,2) |
| Tour des bots | 81 s en 50cc, 71 s en 100cc, 62 s en 150cc, 54 s en Élysée (moyenne sur 3 tours) |
| Chapelle | ronde, à absides et coupole rouge brique, dans la cour du bâtiment en U qu'on contourne ; toutes les faces sont finies ; aucun gag devant, pas de course à l'intérieur |
| Musique | « La Dégringolade des hauteurs », 12/8, 144 BPM, composition originale |
| Budget mesuré | 167 600 triangles (168 500 au plus), 71 maillages, 8,3 Mo, 74 appels de dessin en course |

Inventé : saut et ballons géants du terrain de sport, ouvertures dans ses clôtures, ralentisseur-tremplin et balises de la rue droite, chicane du parking, passage du chantier et sa grue, objets qui roulent, silhouette de Lyon à l'horizon, magasin « LE MARCHÉ », lavandes et bancs à l'entrée du domaine. Écarts avec la réalité : façades simplifiées, enseignes sans nom, rues élargies, relief adouci, quelques maisons d'angle reculées pour laisser filer la rue. Aux carrefours (`carrefours.ts`), chaque vraie rue continue dans son axe, au niveau de la piste, avec trottoirs et marquage ; des séparateurs de course blanc et rouge ferment toute l'ouverture, avec des chevrons dans les cinq virages à angle droit. Le mur de piste ne change pas.

## 8. Direction artistique & performance

| Aspect | Décision |
|---|---|
| Style | Low-poly toon : `MeshToonMaterial` + gradient 4×1 (`NearestFilter`), couleurs à plat, atlas de palette partagé |
| Outlines | Inverted hull noir de 0,03 m sur les karts, les pilotes, les monuments héros et les objets. Pas sur le décor de masse |
| Personnages | Style chibi (tête ≈ 40 % de la hauteur) ; un accessoire-signature lisible à 30 m |
| Lisibilité | Couleur + forme par famille d'objet ; pastille colorée au-dessus des rivaux au-delà de 40 m |
| Villes | Palette de 5 à 6 couleurs par ville ; brouillard teinté de la couleur du ciel |
| Ombre de contact | Tache douce sous chaque kart (`render/ContactShadows.ts`, un seul maillage) : opacité 0,55 au sol, plus pâle et plus large avec la hauteur, posée sur la pente. S'ajoute à l'ombre portée, sans la remplacer |
| Liseré | Bord éclairé par la couleur du ciel sur les seules surfaces rondes des karts et des pilotes (`render/rimLight.ts`), teinté par la couleur de la pièce : les couleurs des partis et les marques d'équipe ne changent pas |
| Finitions | Ombre de contact, liseré et nuit de Lyon relevée (`render/atmosphere.ts`, ciel ×1,3) : sur ordinateur seulement ; coupés en Basse, en économie de batterie, en mode Fluide allégé et sur téléphone (`Quality.finish`) |

| Budget par frame (Apple Silicon) | Cible | Max |
|---|---|---|
| Draw calls | 100 | **150** |
| Triangles de la scène | 250 k | 400 k |
| Kart + pilote | 2,5 k | 4 k |
| Monument héros | 5 k | 10 k (LOD 2 niveaux) |
| Particules (instanciées) | 1 500 | 3 000 |
| Lumières | 1 directionnelle + 1 hémisphérique | — |
| Ombres | Shadow map 2048 qui suit le joueur (frustum ≈ 60 m) ; `castShadow` sur les karts et les objets ; décor en blob ou ombres précuites | — |
| Pixel ratio | min(devicePixelRatio, 1,5) ; option « Haute » à 2 | — |
| Temps de frame | ≤ 12 ms | 16,6 ms |

### 8.1 Audio : mixage par défaut

100 % Web Audio synthétique (`src/audio/`). Bus séparés réglables (touche M, `ui/AudioSettings.ts`, persistés), puis bus maître (0,8) → compresseur doux → limiteur → écrêteur doux (plafond ≈ −0,5 dBFS). Une petite réverbération commune lie effets, musique et voix.

| Bus | Défaut | Constante (`src/audio/audioMath.ts`) |
|---|---|---|
| Musique | 70 | `DEFAULT_MUSIC_VOLUME` = 0,7 |
| Effets | 80 | `DEFAULT_SFX_VOLUME` = 0,8 |
| Moteur | 35 | `DEFAULT_ENGINE_VOLUME` = 0,35 (le moteur reste présent sans masquer musique ni voix) |
| Voix | 80 | `DEFAULT_VOICE_VOLUME` = 0,8 |

- **Ducking** : la musique baisse de **−10 dB** (gain 0,316, `VOICE_DUCK_GAIN` dans `src/audio/Voice.ts`) pendant une réplique, attaque 50 ms, retour 150 ms. _Vérifié le 2026-12-21 : `VOICE_DUCK_GAIN` = 0,316 (20 × log10(0,316) ≈ −10 dB), appliqué par `AudioEngine.duckMusic`. Le commentaire de `Voice.ts` est corrigé depuis (constaté le 2026-12-22)._

**Effets sonores refaits** (`src/audio/sfx.ts`, `sfxMath.ts`). Intention : un rendu arcade « jouet », rond et doux, jamais strident. Règles pour tout nouveau son, vol plané compris :
- formes d'onde douces à peu d'harmoniques, pas de carré ni de scie bruts ; bruit toujours filtré ;
- fréquences dominantes sous ≈ 2 kHz ; la zone 2–5 kHz, la plus agressive, est à peine effleurée ;
- attaque et relâche jamais nulles (aucun clic) ; légère variation de hauteur à chaque lecture ;
- garde-fou par effet (`SFX_RULES` : nombre simultané, écart minimal, voix) dans un budget de 64 voix (`MAX_VOICES`) ;
- **un geste sonore par famille d'objets** : projectile = sifflet à coulisse, papier = froissement, boost = accord gratté et souffle, défense = nappe ou bois, zone = solennel puis ridicule ;
- la hauteur renseigne : mini-turbo et drift montent du bleu au violet, les pièces ramassées en série montent d'un demi-ton chacune (4 au plus).

### 8.2 Accessibilité : aide au choix du mode daltonien (2026-12-21)

Beaucoup de joueurs daltoniens ne connaissent pas leur type. Le panneau Accessibilité propose, sur la ligne « Mode daltonien », un bouton **« M'aider à choisir »** (`src/ui/ColorBlindPicker.ts`, textes et logique purs dans `src/ui/cvdHelp.ts`).

| Élément | Règle |
|---|---|
| 4 cartes (2 × 2) | **Normal**, **Protanopie** (« rouge faible »), **Deutéranopie** (« vert faible », la plus courante), **Tritanopie** (« bleu faible », très rare), chacune avec une phrase simple, compréhensible par un enfant |
| Image de chaque carte | Un échantillon du jeu (feux, jauge de drift, familles d'objets, karts J1 / J2) dessiné avec les couleurs **normales**, puis passé dans la **simulation de Machado et al. 2009** (sévérité 1,0) : ce que verrait une personne de ce type |
| Consigne | « Regarde l'image Normal. Deux couleurs te semblent pareilles ? Choisis l'image où ces deux couleurs sont pareilles aussi. Toutes les couleurs sont bien différentes ? Garde Normal. » |
| Choix | Cliquer une carte applique le mode (même stockage que le panneau, `elysee-kart.a11y.v1`). Un aperçu « avec le mode » montre l'échantillon avec la palette adaptée et les indices non colorés (chevrons, formes) |
| Mini-test facultatif | 3 paires de pastilles prises sur une ligne de confusion (une par type : perçues identiques par ce type, ΔE < 3 en simulation, bien distinctes pour les autres et en vision normale). Le joueur répond « pareilles ? oui / non » ; suggestion : une paire confondue → ce mode ; plusieurs → la plus fréquente (deutéranopie, puis protanopie, puis tritanopie) ; aucune → Normal |
| Avertissement | « Ceci n'est pas un test médical : en cas de doute, demande à un ophtalmologiste. » |
| Performance | Images générées une seule fois, à la première ouverture (jamais pendant la course), puis mises en cache |
| Navigation | ↑↓←→ déplacer, Entrée choisir, Échap revenir |
- **Jingles** (`src/audio/score/jingles.ts`) : `start` (au vert, transposé dans la tonalité du thème de la ville), `victory` (arrivée 1er), `finish` (arrivée hors 1re place) et `podium` (enchaîné à la coupure du thème si le joueur finit dans le top 3). Le choix du jingle d'arrivée attend un court délai pour que le classement soit stabilisé.
- Un thème chiptune par ville (`lyon`, `hamburg`, `monistrol`, `lille`, `paris`, `rome`, `berlin`), plus `campaign` (thème générique de repli, dont le circuit de test).
- **Musique du menu** (`src/audio/menu/`, partitions `src/audio/score/menuCafe.ts` et `menuJardin.ts`) : acoustique, douce, faite pour rester dans le fond (≈ 3,5 dB de moins à l'oreille que l'ancienne fanfare synthpop, mesure pondérée A). Deux compositions originales ; une seule est jouée, choisie par `MENU_CHOICE` dans `src/audio/score/menu.ts`.

| Proposition | Titre | Tempo, mesure, ton | Durée | Couleur |
|---|---|---|---|---|
| **A, active** (`cafe`) | « Un allongé, s'il vous plaît » | 88, 4/4 à peine balancé, fa majeur | 2 × 131 s | Café du coin : piano feutré, guitare nylon, contrebasse, balais ; accordéon discret au milieu, puis un soliste presque seul |
| B, en réserve (`jardin`) | « Les chaises vertes » | 80, 3/4, sol majeur | 2 × 117 s | Jardin public : harpe, cordes pincées, clarinette et flûte qui se répondent, sans batterie |

  - **Son** : cordes pincées en Karplus-Strong (deux polarisations, caisse, bruit de doigt), piano en partiels inharmoniques, vents en harmoniques choisies avec souffle et vibrato tardif, petite pièce de 1,3 s. Ni onde carrée, ni note au-dessus du sol5.
  - **Jeu humain** : décalages de quelques millisecondes, accents, tempo qui respire sur quatre mesures, accompagnements tirés parmi plusieurs. Deux prises différentes avant de se répéter ; à la seconde, les instruments échangent leurs rôles.
  - **Coût** : les notes (une hauteur sur deux, 24 kHz mono) sont calculées dans un Worker après le premier geste, puis jouées en temps réel : ≈ 8 Mo, contre 33 Mo pour une seule prise enregistrée en stéréo à 32 kHz. Libérées en course, recalculées au retour. Sans Worker : calcul par tranches ; en cas d'échec : menu silencieux.
  - Volume **Musique**, coupure et onglet masqué : comme les autres musiques. Après une coupure, elle reprend où elle en était.
- **« Valse du banquet »** (`banquet`, `src/audio/score/banquet.ts`), propre au Repas présidentiel : composition originale en fa majeur, trois temps à **156 BPM**. Clarinette guindée, verres de cristal, tuba sur le premier temps, guitare sur les deux autres : une réception un peu trop solennelle.
- **« Le ressort s'emballe »** (`chambre`, `src/audio/score/chambre.ts`), propre à La Chambre : composition originale en ré majeur, 4/4 à **144 BPM**, boucle de 80 s. Une boîte à musique d'abord sage (A), rejointe par le xylophone jouet et le petit tambour (A2) ; au piano d'enfant, on remonte la clé (C) ; puis tout s'emballe (B, D, B2). Le dernier tour saute en B et enchaîne ces trois sections. Timbres propres en sinus filtrés sous 3,5 kHz (`musicbox`, `xylo`, `toypiano`, `roundbass`) et percussions jouets (`kit: 'toy'`).
- **Musiques des fêtes**, choisies par l'identifiant du circuit, variante comprise (`lille:braderie`…) ; le miroir et la pluie gardent le thème de la ville. Compositions originales.

| Fête | Titre (`src/audio/score/`) | Tempo, mesure, ton | Boucle | Couleur |
|---|---|---|---|---|
| Braderie | « Moules, frites et bémols » (`braderie.ts`) | 124, 12/8, fa majeur | 77 s | Fanfare du Beffroi : cornet, trombone à coulisse, accordéon, tuba, grosse caisse. Bancale par le rythme (phrases qui partent après le temps, mesures coupées en 3 × 4), jamais par la justesse |
| Hafengeburtstag | « Elf Heringe, kein Ton » (`hafenfest.ts`) | 122, 4/4 chaloupé, ré mixolydien | 79 s | Chœur grave sans paroles (fa4 au plus haut), accordéon, fifre, tuba. L'accordéon et le chœur se répondent |
| Conscrits | « La classe est enrhumée » (`conscrits.ts`) | 148, 4/4, mi bémol majeur | 71 s | Banda : trompettes, trombones, soubassophone, tambours. Quatre mesures de tambours reposent l'oreille |
| Sortie d'école | « Cartable à l'envers » (`ecole.ts`) | 144, 4/4 sautillant, sol majeur | 80 s | Comptine inventée : métallophone, flûte à bec, piano d'enfant, claquements de mains. Sonnette en intro, partie de cache-cache au milieu, jeu de mains où l'un propose et l'autre répète |
| Course d'anciennes | « Zylinder sechs hustet » (`oldtimer.ts`) | 148, swing (12/8), si bémol majeur | 78 s | Années 1950 : contrebasse qui marche, balais, piano (accords de sixte et de septième), clarinette et trompette bouchée |

  - **Timbres propres** (`synth.ts`) : `cornet` (filtre ≤ 3 kHz), `trombone` (coulisse en 70 ms, ≤ 2 kHz), `choir` (deux chanteurs, formant à 480 Hz, ≤ 950 Hz), batterie de rue (`kit: 'street'`) ; pour l'école `metallo`, `recorder`, `schoolbell`, `kit: 'school'` ; pour les anciennes `upright`, `piano`, `muted`, `kit: 'brushes'`.
  - **Dernier tour de l'école et des anciennes** (`finalLap` de la partition) : en plus du saut au refrain et du demi-ton, tempo **+14 %** (école, avec le xylophone en écho et des claquements serrés) ou **+11 %** (anciennes, avec trombone sous la mélodie et grosse caisse sur chaque temps), au lieu de +8 %. Aucune formation dans le décor : pas de hausse de volume.
  - **Devant la formation** (`track.orchestra` avec `playsTheme`) : c'est elle qui joue le thème, qui monte de 3 dB (`BAND_BOOST` = 1,41) à moins de 14 m, puis redevient normal à 70 m (`BAND_RANGE_M`). Aucun son ajouté.
- **Orchestre du Nouveau Monde** (Paris, « Jour de grève » seulement, `src/audio/orchestra/`) : l'orchestre de la Concorde joue la **Symphonie n° 9 « Du Nouveau Monde » de Dvořák** (1893, domaine public), 4e mouvement, mesures 10 à 25, noire = 152 : le thème des cors et des trompettes, puis sa reprise avec la première trompette à l'octave. Notes relevées sur la partition Simrock de 1894 (gravure Mutopia-2011/10/03-1793) ; seul ajout : une nappe de cordes en trémolo, très douce, sur l'harmonie de chaque mesure.
  - **Son** : cuivres, cordes, bois, timbales et salle entièrement synthétisés, rendus **une fois** par le navigateur (OfflineAudioContext, en tranches d'une mesure) au début de la première course, puis lus comme un seul buffer (≈ 7 Mo en mémoire). Tant que le rendu n'est pas prêt, la course continue avec sa musique.

| Réglage (`orchestraAudio.ts`) | Valeur | Rôle |
|---|---|---|
| Départ du thème | à 116 m (`TRIGGER_M`) | Toujours la première note, ≈ 5 s avant l'estrade ; au premier tour, après le jingle de départ |
| Volume | plein jusqu'à 31 m (3 × le rayon), −6 dB à 116 m, muet à 230 m (`RANGE_M`) | S'entend ≈ 12 s par passage à 28 m/s |
| Musique du circuit | −24 dB (`THEME_DUCK` = 0,06) ; descend en 0,35 s, revient en 0,8 s (constantes de temps) | Pas de cacophonie ; les jingles n'y passent pas |
| Foule | 0,075 au plus près (`CROWD_GAIN`) | Murmure sans paroles et sifflets lointains, sous l'orchestre |
| Arrivée du joueur, menu | fondu de 0,15 s | Laisse la place au jingle d'arrivée |

  L'orchestre suit le volume **Musique**, la baisse pendant les répliques, la coupure et la pause. À deux, le niveau suit le joueur le plus proche et l'image sonore reste presque au centre.

- Écran partagé : l'écoute (position de l'écouteur, priorités) suit **J1** (écart validé, §12.1).

### 8.3 Écrans et menus : six règles communes (2026-12-23)
Constat et captures : `docs/REVUE-ECRANS.md`. Tout nouvel écran les suit (`src/ui/screenBar.ts`, `screenStack.ts`, `screens.css`) ; `tests/e2e/screens.spec.ts` les vérifie.
1. **« ← Retour »** : toujours en haut à gauche de l'écran (zones sûres du téléphone comprises), même taille, même style, même place. Un seul par écran, et il ramène à l'écran précédent. Échap et B font de même, sauf dans un salon en ligne, où ils ne quittent pas la séance.
2. **Titre** blanc, centré en haut. **Action principale** rouge, en bas ou à droite, une seule par écran.
3. **Un panneau ouvert remplace** l'écran précédent ; il ne se pose pas dessus.
4. **« Retour » ne veut dire que « revenir »**. Les avis s'appellent « Donner son avis » partout.
5. **Le bouton du son** garde le coin haut droit et ne recouvre rien (minimap masquée en pause).
6. **Pause** : « Reprendre », « Recommencer », « Réglages », « Quitter la course » ; en plus petit : « Revoir », « Mode photo », « Donner son avis ». Tout le reste va dans « Réglages » : Son, Graphismes et batterie, Accessibilité, puis Commandes (clavier) ou Commandes tactiles (téléphone), soit les mêmes panneaux que dans « Options », plus le partage de l'écran à deux. Une entrée sans effet dans le mode en cours est masquée (« Recommencer » en ligne, « Revoir » et « Mode photo » à deux ou en ligne). Le tutoriel ajoute « Passer l'étape ». « Réglages » s'ouvre aussi avant la course par ⚙️, à gauche du son : choix du pilote, du circuit, Bataille, Grand Prix et salon en ligne.

En ligne, « ← Retour » du salon ramène à « En ligne ». Si l'hôte n'est pas seul, un second appui dans les 4 s confirme, car le salon ferme pour tous.

### 8.4 Langues : français, anglais et allemand (2026-12-23)
- **Choix** : à la première visite, français pour un navigateur `fr*`, allemand pour `de*`, anglais pour tout le reste. Bouton discret 🌐 au pied du titre et carte dans « Options » : ils affichent la langue en cours et ouvrent un petit écran à trois cartes (Français, English, Deutsch). Le choix est mémorisé (`elysee-kart.lang`) et recharge la page. Rien en pause ni en course. `<html lang>` suit. `?lang=en|de` sert aux tests et aux liens.
- **Source** : le français. `t('clé', { n })` (`src/i18n/`) est typé sur le dictionnaire français, embarqué et repli ; l'anglais et l'allemand sont chargés à la demande, avant les modules du jeu. En course, un texte n'est cherché qu'au changement d'état, jamais à chaque image.
- **Ton** : anglais britannique et allemand naturels, drôles, compris sans connaître la politique française ; jamais plus durs que le français. Aucune allusion au nazisme en allemand. Noms des pilotes et des circuits gardés ; villes sous leur nom local (London, Rom, Brüssel…).
- **Répliques** : une vraie citation reste en français, suivie de « (translation: …) » ou « (Übersetzung: …) », jamais une traduction entre guillemets. Une blague inventée est simplement traduite.
- **Voix** : toujours françaises (ou dans la langue du pilote) ; seuls les sous-titres sont traduits (`content/*.ts` : `subtitles`, `announcer`, `hitNames`). Une réplique déjà dite dans la langue affichée est montrée telle quelle.
- **Bandeau d'info** : `newsPlaces` suit exactement l'ordre et le nombre de zones de `NEWS_TRACKS` ; `tests/unit/i18n.test.ts` refuse tout écart. Une zone ajoutée en français se traduit donc dans la même livraison.
- **Mise en page** : même règle dans les trois langues, voir §8.5 ; les sous-titres montrent la citation et sa traduction en entier.
- **Textes légaux et cookies** : traduction fidèle, avec la mention que la version française fait foi.
- **En ligne** : le protocole ne change pas. Avis de l'hôte, libellés d'événements, pseudos par défaut et noms de salons circulent en français et sont traduits à l'affichage (`labels.ts`, `wire.ts`) : chacun joue dans sa langue.
- **Fiches des pilotes** : `src/data/characters.ts` fait foi ; tout changement de statut, de signature ou de valeur se reporte dans `content/enRoster.ts` et `de/roster.ts` (nombres comparés par `tests/unit/i18n.test.ts`).
- **Reste en français** : voix, noms propres, textes peints sur les décors des circuits, mode Relais (à traduire après sa livraison).

---

### 8.5 Messages de course : où et comment (2026-12-24)

1. **Rien n'est coupé** : un texte long passe à la ligne ou rapetisse ; jamais de « … » sur un bandeau de pouvoir, une fiche, un nom d'objet ou un message court.
2. **Rien ne se chevauche** : bandeaux, fiche et avis évitent les boutons, la minimap, la case d'objet, la jauge de signature, le classement et se laissent la place entre eux.
3. **Le centre reste libre** : tiers central de chaque vue, de 20 à 75 % de la hauteur. Seuls les messages d'une seconde y touchent, à deux sur un écran.

| Vue | Bandeaux de pouvoir | Fiche « 1re fois » | Avis (réseau, manette, minimap) |
|---|---|---|---|
| Un joueur | À droite, dès 84 px (sous le son et les émotes) ; largeur : la plus petite de 32 % de l'écran, 460 px, moitié de l'écran − 264 px | Dessous, dès 212 px | À droite, au-dessus du journal |
| Haut/bas | À droite, 80 px (J1) ou 98 px (J2, sous la minimap) | Dessous ; le journal s'efface | À gauche de J1, sous le chrono |
| Gauche/droite | À droite de chaque vue, 146 px (sous la jauge de signature) | Dessous | Au centre de l'écran, au-dessus du sous-titre |
| Téléphone | Côté joystick, sous le chrono | À la place de la minimap | En bas, à la place du sous-titre |

- À deux et sur téléphone, **un seul bandeau à la fois** : le plus récent remplace l'autre.
- Le bandeau de l'Ippon sans cible dit seulement ce qui se passe (« personne à portée : boost Hajime ! »).
- `tests/e2e/hud-bandeaux.spec.ts` affiche tous les pouvoirs dans les trois langues et refuse tout texte coupé ou chevauchement : un nouveau pouvoir y passe d'office.

### 8.6 Sauvegarde : emporter sa progression (2026-12-24)

Options → **Sauvegarde**. Ni serveur ni compte : rien n'est envoyé. Code : `src/backup/`, `src/ui/BackupPanel.ts`.

| Emporté | Jamais emporté |
|---|---|
| Records (« assisté » compris) et records de Conjugaison ; palmarès (§ 8.7) ; résultats et déblocages des coupes ; pilotes de l'Atelier ; réglages, langue, pseudos ; fantômes (**fichier seulement**) | Clé d'identité des retours (export à part), clé d'administration, consentement aux statistiques, salon et serveur TURN, coupe en cours, dernière course, raccourcis découverts, astuces déjà vues |

- **Export** : fichier `elysee-kart-<date>.json`, partage du système s'il existe (en `.txt`, car Chrome sur Android peut refuser un `.json`), ou code `EKS1.…` de 8 000 caractères au plus ; au-delà, le fichier est proposé.
- **Import** : aperçu, confirmation, fusion. Cinq meilleurs temps par catégorie ; meilleure place, puis meilleur total par coupe ; fantôme le plus rapide ; palmarès : le plus grand de chaque nombre, jamais la somme. Un pilote identique n'est pas ajouté ; même identifiant mais contenu différent : les deux sont gardés. Atelier plein (`CUSTOM_MAX_DRIVERS`) : le surplus est signalé. Réglages, langue et pseudo remplacés seulement si la case est cochée (pseudo repris d'office s'il n'y en a pas), puis rechargement.
- **Annulation** possible jusqu'au rechargement de la page. Elle efface aussi ce qui a été gagné depuis l'import dans les données touchées.
- **Conservation** : après un export ou un import, `navigator.storage.persist()`. Le résultat est affiché tel quel. Firefox, qui ouvrirait une fenêtre, n'est pas interrogé.

**Format, version 1** : `{ format: "elysee-kart-sauvegarde", version, createdAt, sum, data }`. `sum` = CRC-32 de `JSON.stringify(data)` : elle détecte un fichier abîmé, pas une triche. Le code est ce même texte, compressé (`z`, deflate brut) ou non (`r`), en base64url.

| `data` | Contenu |
|---|---|
| `records` | catégorie (`Records.categoryKey`) → 5 `RecordEntry` au plus |
| `cups` | `best` (coupe et difficulté → place, points, pilote, date), `completed` |
| `drivers` | codes binaires de l'Atelier (§16), base64url |
| `conjugaison` | niveau → `{ pct, streak }` |
| `names` | `p1`, `p2` |
| `settings` | clé de stockage → valeur brute, liste fermée `SETTING_KEYS` |
| `stats` | contenu de `elysee-kart.stats.v1` (§ 8.7) ; absent si vide |
| `ghosts` | clé de `GhostStore` → fantôme encodé ; absent du code |

- **Évolution** : un champ facultatif de plus ne change pas `version`, et un champ inconnu est ignoré. Tout autre changement incrémente `version` et garde la lecture des précédentes. Une version future est refusée avec un message.
- **Fichier non fiable** : 6 Mo au plus, y compris après décompression ; identifiants, bornes (temps de 3 s à 24 h) et textes vérifiés. Une valeur connue mais impossible refuse tout le fichier. Aucun texte importé n'est inséré comme HTML.
- **Nouvelle clé de stockage** : la classer dans `SETTING_KEYS` ou `EXCLUDED_KEYS` ; `tests/unit/backup.test.ts` refuse un oubli.

### 8.7 Mon palmarès (2026-12-25)

Options → **Mon palmarès** : les chiffres du joueur, en une vue. **Ni défi, ni récompense, ni déblocage** : rien n'est verrouillé. Code : `src/stats/`, `src/ui/StatsScreen.ts`.

- **Montré** : courses terminées, victoires, podiums, meilleure série de victoires ; pilote et circuit préférés (les plus utilisés, variantes réunies ; à égalité, le premier utilisé) ; pièces ramassées, figures réussies, chutes, plus long vol plané ; circuits et fêtes essayés, dont les totaux viennent du registre (une fête = toute variante autre que Normal et Miroir).
- **Compté** : une fois, quand le joueur principal de l'appareil (J1) franchit l'arrivée, en course simple (à un ou deux), Grand Prix (chaque course), Coalitions (place du kart, pas du camp), Relais (premier pilote du duo) et en ligne. Une course quittée, recommencée ou fermée avant l'arrivée ne laisse rien, pas même ses pièces ; elle n'interrompt pas la série.
- **Pas compté** : contre-la-montre, Conjugaison, Bataille, tutoriel, et J2.
- **Podium** : trois premières places. **Chutes** : dans le vide sur un circuit à règle de chute, vols planés ratés ailleurs ; « Se replacer » au sol n'en est pas une.
- **Stockage** : `elysee-kart.stats.v1`, `{ v, races, wins, podiums, streak, best, coins, tricks, falls, glide, drivers, tracks }`, sans date. Nombres bornés à 999 999, 100 pilotes et 100 circuits au plus. Une valeur abîmée est corrigée seule ; sans stockage, le palmarès dure le temps de la page. Rien n'est envoyé ; la clé est emportée par la sauvegarde (§ 8.6). « Remettre à zéro » demande confirmation et ne touche pas aux records.

---

## 9. Contrôles

Le clavier est lu par `KeyboardEvent.code`, donc par position physique : WASD sur un clavier QWERTY correspond à ZQSD sur un AZERTY.

| Action | Clavier | Manette (mapping standard) |
|---|---|---|
| Accélérer | ↑ / W(Z) | A (0) ou RT (7) |
| Freiner / reculer | ↓ / S | B (1) ou LT (6) |
| Diriger | ← → / A(Q) D | Stick gauche / croix (deadzone 0,15) |
| Saut / drift (maintenir) | Espace / Maj | RB (5) ou LB (4) |
| Figure (en l'air) | Espace, ou une flèche (direction = type de figure) | RB ou LB, ou coup de stick |
| Vol plané (§15) | ← → diriger ; **drift maintenu = piquer** ; **frein maintenu = se redresser** | Idem, plus stick avant = piquer, stick arrière = se redresser |
| Objet | X ou Q (A en AZERTY) | X (2) |
| Signature (M2) | C ou E | Y (3) |
| Reset | R | Back (8) |
| Revoir le coup ou l'arrivée | V | Back (8), une fois arrivé |
| Pause | Échap / P | Start (9) |
| Aide | H | — |

Aucune touche Ctrl, Option ou ⌘ n'est utilisée (Ctrl+W fermerait l'onglet). L'écran « Commandes » permet de réattribuer et de tester les touches (`elysee-kart.keys.v1`) ; les libellés suivent la disposition réelle du clavier. Touches à 2 joueurs : §12.1.

### 9.1 Manettes et vibrations

**Libellés** (`src/core/padLabels.ts`, d'après `Gamepad.id`) : lettres et formes simples, sans logo.

| Famille | Bas / droite / gauche / haut | Épaules, gâchettes | Replacer, pause |
|---|---|---|---|
| Xbox | A / B / X / Y | LB RB, LT RT | View, Menu |
| PlayStation | ✕ / ○ / □ / △ | L1 R1, L2 R2 | Share (Create sur DualSense), Options |
| Nintendo Switch Pro | **B / A / Y / X** | L R, ZL ZR | −, + |
| Autre | A / B / X / Y | LB RB, LT RT | Back, Start |

- Le mapping standard donne des positions. En course, elles sont les mêmes pour toutes les manettes ; seuls les noms changent. Dans les menus, une manette Nintendo valide avec A (à droite) et revient avec B (en bas), comme sur la console.
- **Appareil en main** : le dernier touché par le joueur. Un nouveau bouton, ou le stick poussé au-delà de 0,5, donne la main à la manette ; une touche du joueur ou un doigt sur l'écran la reprend. Consignes, tutoriel, touches du HUD et ligne d'aide des menus suivent. Une manette branchée mais posée ne change rien.
- **Téléphone** : manette en main, les boutons tactiles disparaissent, sauf la pause ; le premier toucher les ramène.
- **Attribution** : en solo, la dernière manette touchée conduit. À deux, 1re → J1 et 2e → J2, une seule → J2 ; ensuite chacun garde la sienne. Rebranchée, elle revient à son joueur.
- **Débranchée** pendant que le joueur conduit avec : pause et message en tête du menu de pause, hors ligne. L'appui qui la réveille ne relance pas la course. En ligne : un message, jamais de pause.

**Vibrations** (`src/core/haptics.ts`, `playEffect('dual-rumble')`, rien si le navigateur ou la manette ne sait pas). Chaque joueur ne sent que son kart ; en relais à deux, le conducteur sent la route et l'autre reçoit les objets.

| Événement | Durée (ms) | Moteur fort | Moteur léger | Dosé par |
|---|---|---|---|---|
| Mur | 60 à 140 | 0,25 à 0,8 | 0,2 à 0,5 | vitesse contre le mur, 1,5 à 14 m/s |
| Kart ou obstacle | 50 à 110 | 0,15 à 0,6 | 0,25 à 0,55 | vitesse du choc, 2 à 12 m/s |
| Coup reçu (objet, signature) | 120 à 240 | 0,5 à 1 | 0,4 à 0,8 | plein effet pour une culbute |
| Atterrissage (vol de plus de 0,4 s) | 40 à 110 | 0,2 à 0,7 | 0,1 à 0,3 | vitesse de chute, 4 à 20 m/s |
| Palier de mini-turbo 1, 2, 3 | 30, 40, 50 | 0 à 0,1 | 0,25 à 0,55 | palier |
| Turbo violet lâché | 160 | 0,5 | 0,8 | — |
| Objet obtenu | 40 | 0 | 0,35 | — |

- Jamais continues : 80 ms de silence après chaque effet (`HAPTIC_REST_MS`) et 0,1 à 0,5 s avant de rejouer le même ; seul un effet plus important coupe le précédent (coup > turbo > mur, kart > atterrissage > palier, objet).
- Réglage unique « Vibrations » (Accessibilité), activé par défaut, pour la manette et le téléphone. Remis à « Oui », il se fait sentir. « Mouvements réduits » : force × 0,5 (manette) et durée × 0,6 (`HAPTIC_REDUCED_FORCE`, `HAPTIC_REDUCED_TIME`).
- Téléphone : durées inchangées (§13.1) ; il se tait quand la manette en main sait vibrer, et à deux sur le même écran.
- Prise en charge (données MDN, décembre 2026, non essayée sur appareil) : Chrome et Edge oui ; Safari sur Mac depuis 16.4 ; Safari sur iPhone et iPad non, ni pour la manette ni pour le téléphone ; Firefox non.

---

## 10. Impacts code

**`agent-engine-dev` — retuning du drift v0.2 (priorité immédiate, M2)** — voir §3.3 et §3.8
- `DRIFT_TURN_BASE` 1,55 → **0,85**
- `DRIFT_TURN_RANGE` 0,95 → **0,55**
- `LATERAL_GRIP_DRIFT` 4 → **8**
- `DRIFT_VISUAL_ANGLE` 0,52 → **0,40** (`DRIFT_VISUAL_ANGLE_RANGE` reste 0,09)
- `DRIFT_LEVEL1/2/3` 0,8/1,7/2,7 → **0,6/1,3/2,1**
- `DRIFT_CHARGE_STEER_BONUS` reste **0,5** (intérieur ×1,5) ; nouveau `DRIFT_CHARGE_OUTWARD_MALUS` = **0,3** (contre-braquage ×0,7). _Fait ; ligne corrigée le 2026-12-21 (elle indiquait 0,5 → 0,3)._
- `DRIFT_CHARGE_OFFROAD_MULT` 0 → **0,5**
- Test de non-régression conseillé : en drift neutre à vmax, le violet est atteint avec un cap tourné < 150° ; idem en intérieur avec Maniabilité 5.

**`agent-engine-dev` — déjà appliqué en v0.1 (pour mémoire)**
- `ENGINE_ACCEL` 18,5 ; `TRICK_DURATION` 0,36.
- Constantes créées : `OFFROAD_BOOST_MULT`, `RAMP_LAUNCH_UP_SMALL/BIG`, `TRICK_CHAIN_WINDOW`, `TRICK_PERFECT_*`, `CAMERA_FOV_BOOST`, `RESPAWN_*`, `STAT_*_STEP`.
- Règles à vérifier si ce n'est pas fait : cumul des boosts en `max` ; un vrai choc contre un mur annule le drift ; chevrons sur la jauge de drift.

**`agent-engine-dev` — constantes à créer (M3/M4)**
- `MOVING_OBSTACLE_SPEED_MULT` = 0,7 et `MOVING_OBSTACLE_SLOW_TIME` = 0,5 s 🆕 (voitures de l'Étoile, scooters de Rome).
- `GP_POINTS` = [15, 12, 10, 8, 6, 4, 2, 1] ✅ créé, avec `GP_LAPS` et `GP_LANDSLIDE_GAP` (§6.1).
- Fantôme ✅ créé sous les noms `GHOST_SAMPLE_RATE` = 30 et `GHOST_OPACITY` = 0,42 (au lieu de `GHOST_SAMPLE_HZ` / `GHOST_ALPHA` = 0,4), plus `TT_*` (§6.3).

**`agent-track-artist`**
- **Maintenant (v0.2)** : épingle du circuit de test élargie de R 15 m à **R ≈ 20 m** ; règle générale : courbe à drifter **R ≥ 20 m** (≥ 16 m en montée) (§3.3).
- **M3** : Lyon (lacets R 16 m), Hambourg (Elbphilharmonie en monument majeur), Monistrol (sans pont ni épingles ; sentier, gués, cascades, Marmite de Géants), Lille.
- **M4** : Paris (§7.6) et Rome (§7.7) ; monuments héros Tour Eiffel, Arc de Triomphe, Colisée, Vittoriano ; système d'**obstacles mobiles sur spline** (voitures, scooters) ; panneau « Bail de 5 ans » à l'Élysée.

**`agent-ui` / lead (M4)**
- Minimap (A17), ghost du meilleur tour (A10), écran de sélection des Grands Prix, classement intermédiaire et podium (§6.1), déblocages A16 persistés en localStorage.

**`agent-engine-dev` / données des personnages — roster et palette (M2, maintenant)** — voir §4.2 à §4.5
- Ids : **`bertrand` retiré** (données, assets, tests, roster bots) ; **`riner` ajouté**. Liste finale des 16 ids : `lepen`, `bardella`, `philippe`, `attal`, `retailleau`, `lisnard`, `melenchon`, `glucksmann`, `roussel`, `zemmour`, `villepin`, `arthaud`, `riner`, `macron`, `merkel`, `merz`. Roster M2 par défaut inchangé.
- Couleurs : `body` / `accent` / `driver` de chaque personnage = tableau §4.3 (remplace les couleurs actuelles). Riner : champ ou détail `belt: #111111`.
- Stats Riner : `{ speed: 4, accel: 2, handling: 1, weight: 5 }` (total 12 ; test existant « total = 12 » à garder).
- Champ **`catchphrase: string | null`** sur la définition de personnage : `macron` « For Sure ! », `melenchon` « La République, c'est moi ! », `zemmour` « Hein ? », `riner` « Ippon ! » ; les autres `null`. Bulle BD 1,5 s (`CATCHPHRASE_BUBBLE_TIME` = 1,5 🆕).
- Champ **`accessories: string[]`** (ou équivalent visuel) : `lepen` → `'bracelet'` (bracelet électronique au **poignet gauche**, boîtier noir `#1A1A1A`, diode verte `#3BE36B`), **aucun effet de gameplay, aucun texte** ; `lepen` → aussi `'windTurbineRoof'` (éolienne démontée sur le toit du kart : mât couché blanc `#F2F2F2`, 3 pales ficelées, ≤ 300 triangles). `riner` → `'judogi'`, `'blackBelt'`, `'goldMedals'`.
- Signature `riner` (M3, ou M2 si les signatures sont généralisées) 🆕 : `SIG_IPPON_RANGE` = 6 m ; `SIG_IPPON_HALF_ANGLE` = 100° (devant ou à côté, jamais derrière) ; `SIG_IPPON_TUMBLE_TIME` = 1,0 s ; `SIG_IPPON_SPEED_MULT` = 0,6 pendant `SIG_IPPON_SLOW_TIME` = 1,0 s ; repli sans cible : `SIG_IPPON_FALLBACK_BOOST_TIME` = 0,6 s, `SIG_IPPON_FALLBACK_BOOST_MULT` = 1,30 ; `SIG_IPPON_COOLDOWN` = 28 s. Respecte le garde-fou « culbute ≤ 1,2 s ». IA : déclenche si un kart est dans le cône à ≤ 6 m, sinon en ligne droite pour le boost.

**`agent-engine-dev` — signatures revues Le Pen et Macron (M2, maintenant)** — voir §4.2, §4.4, §4.6. Constantes dans `src/items/itemTuning.ts`.
- **Le Pen : supprimer Chats-pitre** (`CATS_*`, cibles « chats » dans `ItemSystem.ts`, nom `'Chats-pitre'` dans `ItemSystem.ts` et `src/data/characters.ts`). Remplacer par **Douane !** 🆕 :
  - `SIG_DOUANE_DROP_BACK` = 6 m (posée derrière, sur la spline) ;
  - `SIG_DOUANE_WIDTH_FRAC` = 0,5 de la largeur locale de piste ; `SIG_DOUANE_MAX_WIDTH` = 9 m ; `SIG_DOUANE_MIN_GAP` = 4 m (passage libre garanti) ;
  - ancrage du côté du bord le plus proche de Le Pen au moment du dépôt ;
  - `SIG_DOUANE_CLOSE_TIME` = 0,4 s (animation de fermeture ; collision active dès 0,2 s) ; `SIG_DOUANE_LIFE` = 5 s ;
  - contact : `SIG_DOUANE_SPEED_MULT` = 0,6 pendant `SIG_DOUANE_SLOW_TIME` = 0,8 s, sans culbute ni rebond ; la barrière se relève pour ce kart seulement (un kart n'est touché qu'une fois) ; n'affecte pas Le Pen ;
  - `SIG_DOUANE_COOLDOWN` = 28 s ;
  - visuel : guérite + barrière rayée rouge `#E1000F` et blanc + panneau STOP « Contrôle ». **Aucun personnage** (règle §1) ;
  - IA : Le Pen déclenche si un kart est à ≤ 30 m derrière ; les autres bots visent le côté libre (traitée comme un obstacle à éviter).
- **Macron : supprimer les karts-ombres** (`SHADOWS_*`, `spawnDecoy(..., 'shadow', ...)`). Remplacer par **En même temps** 🆕 :
  - `SIG_EMT_BOOST_TIME` = 1,2 s ; `SIG_EMT_BOOST_MULT` = 1,35 ;
  - `SIG_EMT_SHIELD_TIME` = 4 s (même règle que le Bouclier Européen : absorbe 1 coup, sauf la Motion de Censure ; réutiliser `shieldTime`) ;
  - `SIG_EMT_COOLDOWN` = 30 s ;
  - visuel : deux traînées pendant le boost, gauche `#E53D40`, droite `#0066CC` ;
  - bulles : « En même temps… » pendant `SIG_EMT_BUBBLE1_TIME` = 1,0 s, puis « For Sure ! » à la fin du boost (`CATCHPHRASE_BUBBLE_TIME` = 1,5 s).
  - IA : déclenche en ligne droite, ou si un projectile la menace (`AI_SHIELD_THREAT_DIST`).
- Le TODO de `src/items/ItemSystem.ts` qui cite encore `bertrand` est à nettoyer (signalé par le lead).

**`agent-ui` + données des personnages — lisibilité des signatures (M2)** — voir §4.6
- `signature` dans `src/data/characters.ts` : ajouter **`short: string`** (≤ 60 caractères, texte du tableau §4.6) et **`icon: string`** (id de pictogramme). Le champ `description` existant reste la version longue (écran de sélection, aide H). Test : `short.length <= 60` pour tous les pilotes.
- Écran de sélection : pictogramme + `short` sous la fiche.
- HUD : pictogramme permanent à côté de la jauge (gris en recharge, couleur quand pleine) ; quand la jauge est pleine, afficher « C : <short> » pendant `SIG_READY_HINT_TIME` = 3 s 🆕 (bouton de la manette si elle est en main, §9.1).
- `catchphrase` : `lepen` → « Contrôle ! ».

**`agent-track-artist` — détails locaux des villes (M3 : Lille, Lyon, Monistrol, Hambourg ; M4 : Paris, Rome)** — voir §7
- 5 à 8 props low-poly par ville, hors piste, sans collision, sans marque ni logo, sans personnage ; ≤ 1 500 triangles par prop, instanciés, ≤ 8 draw calls par ville.

**Contrat `types.ts`** (M3/M4, à valider par le lead) :
- `KartInput.useSignature: boolean` ;
- `SurfaceType` étendu avec `'dirt' | 'water' | 'cobbles'`, ou un champ `grip` / `speedMult` dans `GroundHit`, pour Monistrol, Lille, Lyon, Paris (Montmartre) et Rome (sampietrini, Forum) ;
- type `MovingObstacle` (spline, vitesse, rayon) dans la définition de circuit (M4).

---

## 11. Roadmap des milestones

État au 2026-12-20 : **M2 à M6 sont largement livrés en pré-version** (code présent et branché, build vert), mais **la validation QA complète v0.3 (`npm run test:all` + revue humaine) reste à faire**. Aucune case n'est réputée close tant que `agent-qa-tester` ne l'a pas cochée dans `BACKLOG.md`.

| Milestone | Version | Contenu principal | État |
|---|---|---|---|
| M1 | v0.1 | Physique de conduite, drift et mini-turbos, figures, caméra, circuit de test, HUD de base | ✅ Validé |
| M2 | v0.2 | Retuning du drift (§3.8), objets communs, bots et rubber-banding, départ turbo, aspiration (A11), signatures, pièces « 1 € RF » (§5.1) | 🟡 Livré en pré-version ; bots relevés en v0.3 (§6.0) |
| M3 | v0.3 | Roster complet (16), signatures finalisées ; circuits **Lyon, Hambourg, Monistrol, Lille** ; surfaces terre/eau/pavés ; ponts mobiles et gués | 🟡 Livré en pré-version |
| M4 | v0.4 | Circuits **Paris et Rome** ; obstacles mobiles ; minimap ; contre-la-montre et fantôme (§6.3) ; Grands Prix (§6.1) ; déblocables ; **Berlin, 8e circuit** (§7.8) ; variantes miroir / pluie / nuit / grève (§7.0) | 🟡 Livré en pré-version |
| M5 | v0.5 | Polish ; audio Web Audio et voix (§8.1) ; particules avancées ; menu d'options et accessibilité ; **mode Bataille « Débat télévisé »** (§6.2) ; bandeau d'actu (A14, optionnel) ; application macOS | 🟡 Largement livré en pré-version (A14 et app macOS à confirmer) |
| M6 | v0.6 | **Multijoueur** : écran partagé à 2 (§12.1) et en ligne pair-à-pair jusqu'à 8, hôte autoritaire (§12.2) ; **mobile** : contrôles tactiles, HUD adapté, qualité, PWA (§13). Hébergement statique (GitHub Pages ou GitLab Pages), **sans serveur dédié** | 🟡 Écran partagé et mobile livrés en pré-version ; **en ligne signalé non fonctionnel par le PO**, à diagnostiquer |
| — | v0.3 QA | Validation QA complète de la pré-version (build, unit, e2e, FPS, cases du backlog), puis revue humaine | ⏳ À faire |

---

## 12. Multijoueur (M6)

**Principes**
- Le jeu reste un **site statique**. On n'héberge aucun serveur de jeu et aucune base de données. Le seul service tiers est un **service public gratuit de signalisation**, qui sert uniquement à mettre les navigateurs en relation. Les données de jeu passent ensuite en direct d'un joueur à l'autre (WebRTC).
- La **physique ne change pas** : le pas fixe reste `FIXED_DT` = 1/120 s. Le réseau est cadencé à part : un **tick réseau** vaut 2 pas de physique, soit 60 Hz.
- Partout, le **solo reste la référence** : les modes multi n'ajoutent aucune règle de jeu. Un mode « 1 tour » est disponible en multi comme en solo.

### 12.1 Écran partagé local (2 joueurs)

| Sujet | Décision | Constante / État |
|---|---|---|
| Joueurs | 2 humains, plus 6 bots pour compléter la grille de 8 | `SPLIT_PLAYERS` = 2 🆕 |
| Périphériques | (a) J1 au clavier et J2 sur la manette 1 (**défaut**) ; (b) J1 sur la manette 1 et J2 sur la manette 2 ; (c) dépannage : 2 joueurs sur un seul clavier (voir ci-dessous). Un écran « Appuyez sur A ou Espace pour rejoindre » attribue les périphériques | — |
| Clavier partagé (c) | Touches physiques (`event.code`, `src/core/keyBindings.ts`). Libellés AZERTY Mac. **J1** (main gauche) : Z Q S D, drift Espace, objet A (ou X), signature E (ou C), replacer R. **J2, préréglage « IJKL » (défaut)** : I J K L, drift M, objet U, signature O, replacer Y (miroir de J1). **J2, préréglage « flèches »**, tout à la main droite et sans pavé numérique : flèches, drift `=`, objet `:`, signature `ù`, replacer M. Aucune touche modificatrice (Maj, Option, Ctrl, ⌘). Touches réservées au jeu, jamais attribuées : Échap, P, H, N, M (son, position QWERTY), F, G, B, V, Entrée, Tab, chiffres des émotes. Réattribution par joueur dans l'écran « Commandes ». On prévient du risque de ghosting | `P1_KEYS`, `P2_KEYS_IJKL`, `P2_KEYS_ARROWS`, `DEFAULT_P2_PRESET` ✅ |
| Viewports | Choix **automatique** selon le ratio de la fenêtre : **haut / bas** (J1 en haut, défaut) ; **gauche / droite** (J1 à gauche) si largeur/hauteur ≥ 2,2. Séparateur de 4 px. **Écart validé** : au lieu de réduire le FOV de ×0,8, le **champ horizontal du solo (16:9) est conservé** en haut/bas, le FOV vertical étant réduit d'autant. **Choix manuel** disponible : auto, horizontal (haut/bas) ou vertical (gauche/droite), touche V ou menu, mémorisé (`elysee-kart.splitLayout`) | `SPLIT_VERTICAL_MIN_ASPECT` = 2,2, `SPLIT_FOV_REF_ASPECT` = 16/9 ✅ (`SPLIT_FOV_MULT` abandonné) |
| Rendu | Un seul `WebGLRenderer`, une seule scène, 2 `CameraRig`, rendu avec `setViewport` et `setScissor` | — |
| HUD | Dupliqué pour chaque viewport, à l'échelle ×0,75 : vitesse, tour, position, jauges de drift et de signature, objet, messages et bulles. Restent **communs** : les feux de départ (au centre, sur le séparateur), la minimap (une seule, à droite du séparateur, avec les 2 joueurs mis en évidence), le tableau final et la pause (un seul joueur peut la déclencher, elle met les deux en pause) | `SPLIT_HUD_SCALE` = 0,75 🆕 |
| Minimap toujours de retour | Retours PO « pas de minimap à 2 », puis « on n'a pas de minimap ». La touche N masque la minimap **pour la course en cours seulement**, en solo comme à 2 ; elle revient à la course suivante. Rien n'est mémorisé, et les anciens réglages « masquée » sont ignorés : un appui par erreur ne la fait plus disparaître | `Minimap.setRaceActive` (`src/ui/Minimap.ts`) ✅ |
| Caméra | Une caméra par joueur, avec le même réglage qu'en solo. Shake et FOV boost sont propres à chaque joueur | — |
| Audio | Un seul mix. **Écart validé** : l'écoute (écouteur, moteur principal, spatialisation des autres karts) suit **J1**, au lieu d'un écouteur au milieu des 2 karts (qui donnait une spatialisation incohérente pour les deux) | — |
| Qualité | Préréglage « Écran partagé » appliqué d'office : pixelRatio 1 ; une seule shadow map 1024 centrée sur le barycentre des 2 karts (demi-côté du frustum 40 m) ; `fogFar` × 0,75 et plan lointain = fin du brouillard + 30 m ; LOD des monuments × 0,6 (bascule plus tôt sur le modèle simple) ; particules par kart coupées au-delà de 60 m de la caméra la plus proche ; LOD des karts par vue : roues masquées au-delà de 24 m, visage au-delà de 45 m ; étiquettes de nom masquées au-delà de 45 m | `SPLIT_PIXEL_RATIO` = 1, `SPLIT_SHADOW_MAP` = 1024, `SPLIT_SHADOW_HALF` = 40, `SPLIT_FOG_MULT` = 0,75, `SPLIT_FAR_MARGIN` = 30, `SPLIT_LOD_SCALE` = 0,6, `SPLIT_FX_FAR` = 60, `SPLIT_KART_WHEEL_LOD_DIST` = 24, `SPLIT_KART_FACE_LOD_DIST` = 45, `SPLIT_TAG_DIST` = 45 ✅ (`SPLIT_PARTICLE_MULT`, `SPLIT_PROP_CULL_DIST` non créés) |
| Budget | ≤ 110 draw calls par viewport (≤ 220 au total) ; 60 FPS sur Apple Silicon ; frame ≤ 16,6 ms | — |
| Grille et règles | Les 2 humains partent en dernier, comme le joueur en solo, dans un ordre tiré au hasard. **Bots répartis entre le premier et le dernier humain** (§6.4, 2026-12-21) : 2 poursuivants derrière le 1er humain et 1 derrière l'autre, 2 lièvres devant le dernier et 1 devant l'autre, bots libres sur des créneaux uniformes entre les deux. _Remplace « rubber-banding calculé sur l'humain le mieux classé »._ | `BOT_PACK_*` |
| En ligne | L'écran partagé se combine au jeu en ligne : 2 joueurs sur un poste (§12.2.2) | — |
| Hors périmètre | 3 ou 4 joueurs locaux ; écran partagé sur mobile | — |

### 12.2 En ligne, pair-à-pair, hôte autoritaire

**Vue d'ensemble.** Un joueur, le **Président de séance** (l'hôte), ouvre un **Salon**. Les autres le rejoignent avec un code ou un lien. Le navigateur de l'hôte fait tourner **toute** la simulation : physique, objets, bots, classement. Les autres joueurs envoient seulement leurs **inputs**. Ils prédisent leur propre kart et affichent les autres karts avec un léger retard. Aucun serveur de jeu n'est nécessaire.

#### 12.2.1 Signalisation et connectivité — décision

| Option | Pour | Contre | Verdict |
|---|---|---|---|
| **Trystero, stratégie Nostr** | Aucun compte ni clé. S'appuie sur **plusieurs relais publics en parallèle**, donc une panne n'est pas bloquante. Le code du salon devient directement l'id de la room. Bibliothèque légère, en TypeScript | Les relais publics peuvent être lents à apparier (quelques secondes). Un seul DataChannel fiable par défaut | **Recommandé** |
| Trystero, stratégie MQTT ou BitTorrent | Même API, on change de stratégie en une ligne | Les brokers MQTT publics et les trackers WebTorrent sont moins redondants | **Plan B n°1** (même code) |
| PeerJS (cloud `0.peerjs.com`) | Simple ; id de pair = code du salon | Point de défaillance unique, gratuit sans garantie de service ; serveur auto-hébergeable si besoin | **Plan B n°2** |

- **Décision** : **Trystero, avec Nostr par défaut**, derrière une interface `NetTransport` (`createRoom(code)`, `onPeerJoin`, `onPeerLeave`, `send(peer, channel, bytes)`). La stratégie est un réglage : Options → Réseau → « Relais : Auto / Nostr / MQTT / PeerJS ». En **Auto**, on essaie Nostr pendant 8 s, puis MQTT pendant 8 s, puis on affiche « Impossible de joindre l'hémicycle — réessayez ou changez de relais ». Constante : `NET_SIGNAL_TIMEOUT` = 8 s 🆕.
- **Deux canaux par pair** :
  - `rel` : fiable et ordonné (lobby, événements) ;
  - `fast` : non ordonné, `maxRetransmits: 0` (snapshots, inputs).
  
  Avec Trystero, `fast` est un DataChannel **négocié** (`negotiated: true`, `id` fixe) créé sur le `RTCPeerConnection` du pair, sans renégociation. **À vérifier par `agent-researcher`** : l'accès au `RTCPeerConnection` dans la version de Trystero retenue. Sinon, repli : tout passe par le canal fiable, avec des snapshots à 20 Hz.
- **STUN** : serveurs publics (Google `stun:stun.l.google.com:19302` et un second fournisseur). **TURN** : **optionnel**, désactivé par défaut. Un champ « Serveur TURN (URL, identifiant, mot de passe) » existe dans Options → Réseau. **Limite connue** : environ 10 à 20 % des connexions échouent sans TURN (réseaux d'entreprise, certains opérateurs 4G/5G avec NAT symétrique). Dans ce cas, le message affiché est « Votre réseau bloque la connexion directe. Essayez un autre réseau (partage de connexion, Wi-Fi maison) ou renseignez un serveur TURN. » **À confirmer par `agent-researcher`** : les offres TURN gratuites actuelles (quotas, besoin d'une clé).
- **Version de protocole** : `NET_PROTOCOL_VERSION` = 54 (v54 : éboulis solides dans ce raccourci ; v53 : raccourci du bois à « Sainte-Foy-lès-Lyon » ; v52 : nouveau tracé de « Sainte-Foy-lès-Lyon » ; v51 : nouveau circuit « Sainte-Foy-lès-Lyon » ; v50 : nouveau circuit « Saint-Quentin » ; v49 : mode « Acqua alta » ; v48 : mode « Vernissage » ; v47 : mode « Soir de concert » ; v46 : mode « La burle » ; v45 : nouveau circuit « Le Grand Stade » ; v44 : nouveau circuit « Nuit au Lou-vroum » ; v43 : variante « Tempête au sommet » des Marches du pouvoir ; v42 : Caventou, chantier de la voie ferrée ; v41 : Caventou, turbo retiré devant la maison à la fresque ; v40 : Caventou, école, voie ferrée et raccourci refaits, tracé et abscisses changés ; v39 : Hambourg Parc Planétarium sur un nouveau tracé, abscisses changées ; v37 : Caventou agrandi, tracé et abscisses changés ; v36 : boucle ouest de Hambourg Parc Planétarium, tracé et abscisses changés ; v35 : la partie survit au départ de l'hôte, messages `heir`, `heirOk`, `hostHere`, `go`, `rival`, `over`, `bye`, champs `e` et `slots` de l'état du salon ; v34 : barrière et second fût du passage libre de la douane ; v33 : visuels des premiers pouvoirs chez l'invité, places de la barrière et de la terrasse dans l'événement `signature` ; v32 : péage « La douane du canal » à Paris, événement `toll` ; v31 : objet « Veste Retournée », camps modifiables en course ; v30 : un pilote de plus, Trump, et son pouvoir ; v29 : objet « Coup d'État » (nouvel objet et événement `coup`) ; v28 : variantes « Tapis de fleurs » de Bruxelles, « Le dessert » du Repas présidentiel et « Nuit de 1989 » de Berlin ; v27 : variantes « La sardine a bouché le port » de Marseille et « Rome antique » ; v26 : variantes « Sortie d'école » de Caventou et « Course d'anciennes » de Hambourg Parc Planétarium ; v25 : circuit « Stadtpark » ; v24 : variante « Couronnement » de Londres ; v23 : Révolution ; v22 : Grosse Valise et cage dorée ; v21 : Coluche, Balladur, de Gaulle, Chirac, Giscard et Mitterrand, effets `noDrift` et `speedCap` ; v20 : réservée, jamais utilisée ici ; v19 : variante « Nuit de Noël » de La Chambre, cadeaux sur la chaussée ; v18 : variante « Carnaval » de Venise, tas de confettis ; v17 : salon jusqu'à 12 joueurs, instantanés à 12 karts et 56 objets ; v16 : variante « Fête des conscrits » de Monistrol, chars roulants ; v15 : variante « Hafengeburtstag » de Hambourg ; v14 : variante « Braderie » de Lille ; v3 : vol plané ; v4 : fusée et étoile ; v5 : objets posés par les pouvoirs, transmis dans l'événement `signature` ; v6 : adversaires tirés au sort avec la graine de course ; à augmenter à chaque changement de la liste des pilotes ; v7 : six pilotes du lot 1 ; v8 : six pilotes du lot 2 ; v9 : Tondelier et Joly, effet `boostCut` ; v10 : mode Coalitions, camps et bots dans `start`, rangs dans `results` ; v11 : pause commune, messages `pause` et `pauseNo` ; v12 : six pilotes du lot 4, objet livré par l'hôte, qualités copiées ; v13 : Durif et Jean-Marie Le Pen, trêve dans l'instantané), échangée à la connexion. L'id de room garde un préfixe **figé à 1** (`elysee-kart/v1/<CODE>`, `NET_ROOM_NAMESPACE`) : deux versions différentes se rencontrent dans le même salon et reçoivent un message clair, au lieu d'un salon introuvable.

#### 12.2.2 Salon (lobby)

| Sujet | Décision | Constante |
|---|---|---|
| Code | 5 lettres tirées de l'alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ` (sans I ni O), soit 24⁵ ≈ 8 M de combinaisons. Saisie insensible à la casse. Sur téléphone, le pavé suit le clavier de la langue du jeu : AZERTY en français, QWERTY en anglais, QWERTZ en allemand ; I et O y sont grisés | `NET_ROOM_CODE_LEN` = 5 🆕 |
| Lien | `https://<hôte-pages>/<repo>/#/salon/ABCDE`. Le routage par hash est compatible avec un hébergement statique. Bouton « Copier le lien » et, sur mobile, partage natif (`navigator.share`) | — |
| Capacité | Jusqu'à **12 humains** si l'hôte est sur ordinateur, **8** s'il est sur téléphone ou tablette (calcul et envoi à tous). Un téléphone peut rejoindre un salon de 12. Coalitions : 8 au plus ; à plus de 8, l'hôte ne peut pas choisir ce mode. Les bots complètent à 8, jamais au-delà (9 humains = 9 karts). L'hôte diffuse la limite (`LobbyState.max`) ; le salon affiche « 9/12 » | `NET_MAX_HUMANS` = 12, `NET_MAX_HUMANS_MOBILE_HOST` = 8, `roomLimit` (`src/net/seats.ts`) ✅ |
| **2 joueurs sur un poste** | Case « 👥 2 joueurs sur ce poste (écran partagé) » dans le salon, absente sur écran tactile. Le poste occupe alors **2 places** ; refusé si le salon est complet. J2 a son pseudo (par défaut « <pseudo> (J2) »), son pilote unique, sa couleur, ses touches et ses émotes (7 à 0 ; J1 : 1 à 4). Les places sont attribuées poste par poste, l'hôte en premier, J1 puis J2 | `NET_LOCAL_PLAYERS_MAX` = 2, `src/net/seats.ts` ✅ |
| Pilotes de l'Atelier | Non proposés en ligne (§16). Un pilote perso inconnu d'un poste s'affiche comme Édouard Philippe | — |
| Réglages du salon | Mode, tours, variante et difficulté en un clic, tous les choix visibles ; seul le circuit reste une liste (13 villes) | `src/net/choiceRow.ts` |
| Pseudo | 2 à 16 caractères, espaces en trop retirés, gros mots, insultes et termes haineux refusés (filtre commun `src/text/wordFilter.ts`, aussi pour l'Atelier et les avis ; le texte d'un avis ne refuse que les insultes et la haine), gardé en `localStorage`. Par défaut : « Député·e n°<1..577> » | `NET_NAME_MAX` = 16 🆕 |
| Pilote | **Un pilote par joueur, unique** : le premier qui le réclame l'obtient, l'hôte arbitre. Un pilote pris apparaît grisé avec le pseudo de celui qui l'a choisi. Chaque joueur voit ses propres déblocages. Les bots tirent leurs pilotes dans ce qui reste (`pickOpponents` en excluant les pilotes pris) | — |
| Réglages de l'hôte | Circuit (les 7), tours (**1**, 2 ou 3 ; 3 par défaut), difficulté des bots et cylindrée (50/100/150cc, s'appliquent à tous), bots oui/non (sans bots, la course se joue à N humains) | — |
| Prêt | Chaque joueur coche « Prêt ». L'hôte peut lancer quand **tous les humains** sont prêts. Il peut exclure un joueur (✕). Un joueur qui arrive pendant une course attend dans le lobby | — |
| Ping | Affiché dans le lobby à côté de chaque pseudo : vert < 80 ms, orange < 150 ms, rouge au-delà | `NET_PING_WARN` = 80, `NET_PING_BAD` = 150 🆕 |
| Ton | Lobby = « Salon de l'Élysée ». Hôte = « Président·e de séance ». Lancer = « Ouvrir la séance » | — |

#### 12.2.3 Modèle réseau

| Élément | Décision | Constante |
|---|---|---|
| Simulation | **Sur l'hôte uniquement** : physique (120 Hz), collisions, objets, signatures, bots, checkpoints, classement, arrivée. Le RNG reste celui du `RaceManager` (seedé) | — |
| Tick réseau | 60 Hz = 2 pas de physique. Chaque tick est numéroté (`uint32`) | `NET_TICK_STEPS` = 2 🆕 |
| Inputs client → hôte | Envoyés à **chaque tick (60 Hz)** sur `fast`. Chaque paquet contient le numéro de tick et les **4 derniers inputs** (redondance contre les pertes). Un input tient sur 4 octets : `steer` int8, `throttle` uint8, `brake` uint8, puis un octet de bits (drift, trick, useItem, useSignature, trickDir sur 3 bits) | `NET_INPUT_REDUNDANCY` = 4 🆕 |
| Application côté hôte | **Un tick de l'hôte = un tick de l'invité.** Une entrée en retard est devinée (la dernière connue, 250 ms au plus, puis neutre) et son tick **compte comme simulé** ; arrivée plus tard, elle ne sert plus que pour ses appuis (figure, objet, pouvoir). Le kart n'avance donc jamais d'un tick de trop ou de moins que chez l'invité, ce qui donnait une correction de 0,5 m à chaque retard du Wi-Fi. L'hôte se recale seulement si tout arrive trop tard pendant 0,15 s (page de l'invité figée) ou si plus de 12 ticks attendent. Le **départ turbo** est évalué sur les ticks des inputs, chez l'hôte comme chez l'invité | `NET_INPUT_HOLD` = 0,25 s, `NET_INPUT_RESYNC` = 0,15 s, `NET_INPUT_QUEUE_MAX` = 12 ✅ |
| Avance de l'invité | L'hôte mesure chaque seconde la réserve d'entrées et vise 2 ticks de reste, hors 3 % des cas (blocages rares). À plus d'un tick du but, il l'indique (`lead`, message facultatif : une page plus ancienne l'ignore, l'hôte rend alors l'excès tick par tick) et l'invité simule 3 % plus vite ou plus lentement, sans saut. Pendant les feux, le réglage est immédiat. Réserve moyenne : 7 ticks au plus (32 par relais) | `NET_LEAD_WINDOW` = 1 s, `NET_LEAD_TARGET` = 2, `NET_LEAD_SLACK` = 1, `NET_LEAD_OUTLIERS` = 0,03, `NET_LEAD_RATE` = 0,03, `NET_LEAD_MAX` = 7, `NET_RELAY_LEAD_MAX` = 32, `NET_INPUT_SPARE` = 3, `NET_INPUT_TRIM_S` = 3 s ✅ |
| Snapshots hôte → clients | **30 Hz** (un tick sur 2) sur `fast`. Chaque snapshot porte le tick de l'hôte et, pour chaque client, le **dernier tick d'input reçu de lui** (ack). Si la liaison d'un invité sature (RTT > 250 ms ou envois abandonnés, pendant 2 s) : 20 Hz **pour lui seul**, jusqu'à 4 s sans saturation. Un paquet n'est jamais mis en file derrière plus de 1 500 octets en attente : il est abandonné, le suivant le remplace | `NET_SNAPSHOT_HZ` = 30, `NET_SNAPSHOT_HZ_LOW` = 20, `NET_SATURATED_IN` = 2 s, `NET_SATURATED_OUT` = 4 s, `NET_BACKLOG_MAX` = 1 500 ✅ |
| Contenu d'un snapshot par kart (≈ 22 o) | Position 3 × int16 quantifiée à **2 cm** (± 655 m autour du centre du circuit), yaw uint16, vélocité 3 × int16 à 1 cm/s, bits d'état sur 16 bits (drift, niveau de drift sur 2 bits, boost, en l'air, figure, désactivé, bouclier, signature active), tour et porte (1 o), rang (1 o), objet tenu ou roulette (1 o), charge de signature (1 o, 0..255) | `NET_POS_QUANT` = 0,02 m 🆕 |
| Objets posés ou en vol | Tous ceux que le jeu peut tenir actifs (32 posés + 24 lancés), à 8 o chacun : type, propriétaire, position int16 × 3 | `NET_MAX_PROJECTILES` = 56 ✅ |
| Événements fiables (`rel`) | `itemGet`, `itemUse`, `hit` (avec `effect`), `shieldBlock`, `signature`, `lap`, `finish`, `countdown`, bulles de réplique, `playerLeft`, `hostLeft`. C'est le même format que `GameEvent`, sérialisé en JSON compact (rare, quelques événements par seconde) | — |
| Prédiction locale | Le client simule **son propre kart** avec `Kart.step`, sur la même piste et avec ses propres inputs, sans attendre l'hôte. Un choc avec un autre kart n'est prédit que si ce kart est montré à l'instant présent (voir « Autres karts ») ; sinon l'hôte décide seul, et l'invité inventait des chocs contre des karts affichés en retard | — |
| Réconciliation | **Correction linéaire, sans rejeu** (`src/net/reconcile.ts`). Le client garde l'historique de ses états prédits (128 ticks). À chaque instantané acquittant le tick A, il compare **position, cap et vitesse** en A, retranche ce qui a déjà été corrigé, et efface le reste en continu : 200 ms pour la position et le cap, 60 ms pour la vitesse (250 ms par relais). Pas de zone morte ni de rafale de corrections. Un même choc pris à 4 ticks près des deux côtés n'est pas corrigé deux fois. La correction de position accélère à 120 m/s² et ne dépasse pas 20 m/s : pas de secousse. Au-delà de 3 m (6 m avec de la gigue, 8 m par relais), un choc que l'invité ne pouvait pas prévoir se rattrape de la même façon, jusqu'à 24 m. Replacé d'un coup seulement dans ces cas : replacement ou vol plané de moins d'une seconde, écart de hauteur de plus de 3 m, autre portion de piste (un mur entre les deux), écart de plus de 24 m ou grand écart de cap. Motif de l'absence de rejeu : `Kart.step` a des effets de bord (sons, particules, compteurs). La durée d'un effet subi (boost, culbute…) est diminuée du temps écoulé depuis A | `NET_HISTORY_TICKS` = 128, `NET_CORRECT_TIME` = 0,2 s, `NET_CORRECT_VEL_TIME` = 0,06 s, `NET_RECONCILE_VEL_MIN` = 0,25 m/s, `NET_RECONCILE_MIN` = 0,5 m (seuil du compteur), `NET_SNAP_DIST` = 3 m, `NET_SNAP_DIST_JITTER` = 6 m, `NET_CORRECT_ACCEL` = 120 m/s², `NET_CORRECT_SPEED` = 20 m/s, `NET_GLIDE_DIST` = 24 m ✅ |
| Obstacles mobiles | Voitures, ponts, chariots : `TrackData.update` est appelé **au temps de course**, avant les pas de chaque image, chez l'hôte comme chez l'invité (auparavant : l'horloge de chaque page, donc des obstacles ailleurs sur chaque écran). Le temps de course de l'invité est celui auquel l'hôte jouera son tick courant. Exception connue : les scooters de Rome avancent par accumulation, ils ne sont communs qu'à la première course de la page | `NetRaceDriver.moveTrack` ✅ |
| Autres karts | **Interpolation** entre deux snapshots, avec un **retard adapté à la gigue** mesurée sur 4 s : 60 ms sur un bon Wi-Fi, 300 ms au plus. Il varie en accélérant ou ralentissant l'horloge d'affichage de 10 % (25 % loin de la cible). Entre deux instantanés, courbe d'après les vitesses. Si un snapshot manque, le kart est prolongé 250 ms au plus **sur l'arc qu'il suivait**, puis se fige ; l'écart découvert ensuite s'efface en 250 ms sans à-coup de vitesse, sauf au-delà de 12 m (replacement). **À moins de 20 m du joueur**, il est montré peu à peu à l'instant présent (entièrement sous 7 m) : les chocs se voient là où l'hôte les juge. **Heurté par le joueur, il recule tout de suite**, avant la confirmation de l'hôte : laissé sur sa trajectoire, il était un mur, heurté à chaque pas, et le joueur freinait puis sautait de 3 à 5 m. Cette avance varie de 0,3 s par seconde au plus, et deux karts imbriqués se séparent de 10 cm par pas au plus. Pas par relais. Par relais : réglages propres (`NET_RELAY_*`) | `NET_INTERP_MIN` = 0,06 s, `NET_INTERP_MAX` = 0,3 s, `NET_JITTER_WINDOW` = 4 s, `NET_JITTER_MARGIN` = 0,012 s, `NET_STALL_AHEAD` = 0,25 s, `NET_EXTRAPOLATE_MAX` = 0,15 s (valeur par défaut du tampon), `NET_NEAR_FULL` = 7 m, `NET_NEAR_FAR` = 20 m, `NET_NEAR_TIME` = 0,8 s, `NET_NEAR_AHEAD` = 0,15 s, `NET_BLEND_TIME` = 0,25 s, `NET_BLEND_MAX` = 12 m, `NET_KICK_TIME` = 0,5 s, `NET_BUMP_MOVE_MAX` = 0,1 m ✅ |
| Poste lent | Hôte ou invité, un poste sous 24 images par seconde rattrape le temps perdu (250 ms au plus, 24 ms de calcul par image) au lieu de ralentir la course de tous. L'excédent est abandonné : pas de spirale. Hors ligne, rien ne change (5 pas par image) | `NET_CATCHUP_MAX` = 0,25 s, `NET_STEP_BUDGET_MS` = 24 ✅ |
| Mode Fluide | En ligne, qualité Auto ou Basse : jouer passe avant l'image. Un appareil qui peine perd, en une à deux secondes, ombres, foules, petits décors, étals lointains, visages lointains, étiquettes des bots, puis de la résolution (0,6 au minimum) ; si 60 images par seconde restent hors d'atteinte, 30 régulières. Un téléphone part déjà allégé. Jamais retirés : route, murs, karts, objets, obstacles mobiles, tas de la chaussée. Haute et Moyenne choisies à la main sont respectées | `src/render/Quality.ts` (`ONLINE_LEVELS`), `src/render/FluidDecor.ts` ✅ |
| Cause du lag | À la place du ping, seulement en cas de gêne (2 s pour apparaître, 4 s pour partir) : « Appareil lent », « L'hôte est lent » ou « Réseau lent » (avec le ping). L'hôte en difficulté l'annonce par `hostLag`, message facultatif | `NET_LAG_*`, `src/net/health.ts` ✅ |
| Changement de chemin | Relais ↔ direct en pleine course : les autres karts rejoignent leur nouveau retard à 0,2 s par seconde, sans bond. L'hôte garde la longue file d'entrées du relais encore `NET_RELAY_QUEUE_EASE` = 20 s, le temps que l'invité rende son avance |
| Bilan réseau | Au salon, après une course, bloc replié « Bilan de la dernière course » avec « Copier le bilan » (`src/net/report.ts`), chez l'hôte et l'invité : cause principale (réseau instable, cet appareil, appareil de l'hôte, ou rien d'anormal), liaison, latence, gigue, plus long silence, images par seconde et plus longue image, secondes gênées ; chez l'invité, corrections et replacements ; chez l'hôte, commandes en retard, sautées, recalages. Ni pseudo, ni adresse, ni code de salon ; rien n'est envoyé ni enregistré. Seconde gênée : image de plus de `NET_REPORT_FRAME` = 100 ms (appareil), silence de plus de `NET_REPORT_GAP` = 120 ms, ou 600 ms par relais (`NET_REPORT_GAP_RELAY`) (réseau). Une cause est accusée à partir de `NET_REPORT_SHARE` = 5 % des secondes, 2 au moins |
| Bon hôte | Au salon, si l'hôte est un téléphone ou un ordinateur modeste (4 processeurs ou moins, ou moins de 45 images par seconde à la dernière course), une phrase conseille à la personne ayant un ordinateur rapide de créer le salon. Personne n'est déplacé automatiquement | champ facultatif `power` (`hello`, état du salon) ✅ |
| Horloge | Au lobby, 5 pings ; on garde celui au RTT minimal pour estimer le décalage avec l'horloge de l'hôte. L'estimation est réajustée par les snapshots | — |
| Départ synchronisé | L'hôte envoie `start{ seed, circuit, tours, cc, grille, pilotes, startAt }` avec `startAt` = heure de l'hôte + 2 s. Tous les clients lancent les feux à `startAt` corrigé du décalage. Les feux ont la même durée qu'en solo | `NET_START_DELAY` = 2 s 🆕 |
| Objets utilisés par un client | Le client envoie `useItem` dans ses inputs et n'affiche **rien d'avance**, à part le son de lancer et la case d'objet qui se vide. Le projectile apparaît au snapshot suivant. Les effets subis (culbute, ralentissement) arrivent dans l'état du kart du snapshot et sont donc reproduits par la réconciliation | — |
| Pause | **Commune** : n'importe quel joueur fige la course de tous, bots compris (l'hôte décide et diffuse). Les autres voient « ⏸ Pause demandée par <pseudo> » dans le menu de pause (Réglages et Quitter restent accessibles). Reprise par le demandeur ou l'hôte ; pour les autres, « En attente de <pseudo> ». Puis 3-2-1 chez tous et menus fermés. Reprise automatique après 120 s ou si le demandeur part ; 3 pauses par poste et par course. Refusée pendant les feux et après l'arrivée du poste : Échap ouvre alors le menu par-dessus la course qui continue. Chronos, inactivité et délai de retour (`NET_RESUME_MAX`) ne comptent pas la pause | `NET_PAUSE_MAX` = 120 s, `NET_PAUSE_LIMIT` = 3, `NET_PAUSE_COUNTDOWN` = 3 s, `NET_PAUSE_INPUT_QUEUE` = 45 ticks |

**Budget de bande passante** (calcul), avec 12 karts :
- un snapshot fait 16 + 12 × 34 + 8 par objet : **424 o** sans objet, **552 o** avec 16, **872 o** au pire (56), plus environ 93 o d'en-têtes IP/UDP/DTLS/SCTP ;
- côté client, en réception, avec 16 objets : 30 × 645 o ≈ **19 Ko/s (≈ 155 kbit/s)** ;
- côté client, en émission : 60 × (24 + 93) o ≈ **7 Ko/s (≈ 56 kbit/s)** ;
- côté hôte avec 11 clients, en émission : ≈ **1,7 Mbit/s** avec 16 objets, 2,5 Mbit/s au pire ; en réception : ≈ 0,6 Mbit/s.

Conseil affiché à l'hôte : « Hébergez depuis le Wi-Fi ou la fibre plutôt qu'en 4G. » (`NET_BW_BUDGET_HOST_KBPS` = 800 prévu, non créé : budget indicatif.)

**État des constantes `NET_*` (`physics/tuning.ts`, vérifié)** : `NET_PROTOCOL_VERSION` = 22, `NET_SILENT_COAST` = 1 s et `NET_RELAY_SILENT_COAST` = 2 s (invité sans instantané : son kart roule sans gaz, comme chez l'hôte), `NET_DIVERGE_TIME` = 1,5 s (écart trop grand ou impossible à mesurer : l'invité se recale), `NET_HOST_GRACE` = 20 s, `NET_RESUME_MAX` = 60 s, `NET_RESUME_STAMP` = 5 s, `NET_RESUME_WAIT` = 30 s, `NET_SEAT_KEY_KEEP` = 600 s, `NET_GLIDE_TIME_QUANT` = 0,02 s, `NET_LOCAL_PLAYERS_MAX` = 2, `NET_ROOM_CODE_LEN` = 5, `NET_ROOM_ALPHABET`, `NET_MAX_HUMANS` = 12, `NET_MAX_HUMANS_MOBILE_HOST` = 8, `NET_NAME_MAX` = 16, `NET_TICK_STEPS` = 2, `NET_INPUT_REDUNDANCY` = 4, `NET_INPUT_HOLD` = 0,25 s, `NET_INPUT_QUEUE_MAX` = 12, `NET_SNAPSHOT_HZ` = 30 / `_LOW` = 20, `NET_RTT_SATURATED` = 250 ms, `NET_POS_QUANT` = 0,02 m, `NET_VEL_QUANT` = 0,01 m/s, `NET_MAX_PROJECTILES` = 56, `NET_RECONCILE_MIN` = 0,5 m, `NET_CORRECT_TIME` = 0,2 s, `NET_SNAP_DIST` = 3 m, `NET_HISTORY_TICKS` = 128, `NET_INTERP_DELAY` = 0,1 s, `NET_EXTRAPOLATE_MAX` = 0,15 s, `NET_TIMEOUT` = 7 s, `NET_STALL_MIN` = 1 s (page figée : ce temps ne compte pas comme un silence de l'autre poste), `NET_START_DELAY` = 2 s, `NET_PING_INTERVAL` = 1 s, `NET_PING_WARN` = 80 / `_BAD` = 150 ms, `NET_SIGNAL_TIMEOUT` = 8 s. Les marques 🆕 de §12.2 valent ✅ pour toutes ces constantes. _Le jeu en ligne est signalé non fonctionnel par le PO (pré-version) : diagnostic et salons publics sans serveur en cours d'étude, §12.2.5 susceptible d'évoluer._

#### 12.2.4 Incidents, triche, fin de partie

| Cas | Comportement | Constante |
|---|---|---|
| Un client se déconnecte | Après 7 s sans paquet, son kart **passe en bot** (`BotBrain` de la difficulté choisie). Son étiquette affiche « <pseudo> (stagiaire) » et le bandeau « <pseudo> a quitté l'hémicycle, un stagiaire prend le volant ». S'il revient dans la même page en moins de 60 s (`NET_RESUME_MAX`), il reprend son kart là où le stagiaire l'a mené ; plus tard, il regarde la fin. Pas de reprise après un départ voulu, une exclusion ou une inactivité | `NET_TIMEOUT` = 7 s |
| Un client recharge sa page (ou elle est tuée) | Au retour, « Reprendre la partie » ou « Non merci », jamais d'office. Moins de 60 s : il retrouve son kart (ou les deux du poste), avec son tour et ses objets ; le stagiaire conduit jusqu'à ce que la course soit chargée. Trop tard ou course finie : il retrouve le salon, avec un message. Salon disparu : message, puis menu. Une course reprise ainsi ne donne aucun record | `NET_RESUME_MAX` = 60 s, `NET_RESUME_STAMP` = 5 s, `NET_RESUME_WAIT` = 30 s, `NET_SEAT_KEY_KEEP` = 600 s |
| Salon plein, joueur coupé en course | Sa place (deux pour un poste à 2) lui est réservée 60 s : un nouveau est refusé d'ici là | `NET_RESUME_MAX` |
| L'hôte part ou se déconnecte | **Un invité prend sa suite.** Départ annoncé ou liaison coupée : tout de suite ; silence : après 7 s (liaison encore ouverte : « Hôte muet… », 20 s de plus au maximum, `NET_HOST_GRACE`). La course se fige chez tous (« L'hôte est parti : la partie continue dans un instant… »), puis repart `NET_HEIR_RESUME` (1,5 s) après l'accord des autres. Successeur sans vote : ceux qui roulent d'abord, ordinateur avant téléphone, puis la plus petite place ; un poste relayé n'est jamais choisi. Chaque invité n'accepte que s'il a lui-même perdu l'hôte (`NET_HOST_CONFIRM`, 3 s de silence) et si ce poste est le premier de sa propre liste ; un successeur muet est sauté après `NET_HEIR_WAIT` (6 s). Tours, portes, arrivées, pièces, objets, camps et chrono viennent du dernier état reçu ; chaque poste donne la place de ses karts ; ceux de l'ancien hôte passent à des bots. Les projectiles en vol sont perdus, une pause en cours est levée. Le code reste valable | — |
| Coupure en deux groupes, retour de l'ancien hôte | Hôte disparu sans un mot en même temps que d'autres joueurs : il faut plus de la moitié du salon pour continuer, sinon « Liaison perdue avec la partie ». Deux hôtes qui se retrouvent (`rival`) : celui qui n'a plus d'invité s'efface après `NET_RIVAL_TIME` (5 s) et peut revenir avec le même code, comme invité | — |
| Arrêt propre (inchangé) | Invité joint par le relais de secours avec d'autres joueurs, ou poste isolé : la partie s'arrête pour lui, avec le score provisoire en Coalitions | — |
| Onglet en arrière-plan (hôte) | Les navigateurs ralentissent les onglets en arrière-plan, ce qui gèle la partie. L'hôte voit l'avertissement « Gardez cet onglet au premier plan ». Côté client, un onglet en arrière-plan est traité comme une déconnexion après 7 s de silence | — |
| Anti-triche minimal | Les clients n'envoient **que des inputs**, jamais de position ni de résultat. L'hôte borne les valeurs (`steer` ∈ [−1, 1], `throttle` et `brake` ∈ [0, 1]), ignore les ticks futurs (> tick hôte + 30) et les paquets mal formés (au-delà de 3 par seconde, il exclut le joueur). Il vérifie l'unicité des pilotes. Les arrivées et les classements sont calculés par l'hôte seul. L'hôte lui-même peut tricher : c'est accepté (parties entre amis) | — |
| Fin de course | Le classement final est envoyé par l'hôte (`rel`), puis on revient au **lobby** avec les mêmes joueurs. « Revanche » relance avec les mêmes réglages | — |

#### 12.2.5 Hors périmètre (v0.6)
- Matchmaking automatique (la liste des salons publics existe : `src/net/lobbyDirectory.ts`) ; classements, records ou profils en ligne ; comptes.
- Migration d'hôte, reconnexion en cours de course, spectateurs.
- Grands Prix en ligne (une course à la fois ; on enchaîne avec « Revanche »).
- Chat texte ou vocal. À la place, 4 **émotes** prédéfinies sont envoyées en événement fiable : « For Sure ! », « Hein ? », « 49.3 ! », « Bravo l'artiste ».
- Anti-triche contre un hôte malveillant ; chiffrement au-delà de celui de WebRTC (DTLS, natif).

---

## 13. Mobile (M6)

**Cible** : smartphones et tablettes en **paysage**, Safari iOS 17+ et Chrome Android récent. Objectifs : **60 FPS sur iPhone récents** (A15 et suivants, soit iPhone 13 et plus récents) et **30 FPS minimum** sur iPhone XR/11 (A12–A13) et sur un Android milieu de gamme. Le mode mobile est activé automatiquement si `matchMedia('(pointer: coarse)')` est vrai et qu'aucun pointeur fin n'est détecté. On peut le forcer dans les Options.

### 13.1 Contrôles tactiles

| Zone | Contrôle | Détail | Constante |
|---|---|---|---|
| Moitié gauche | **Joystick virtuel flottant** (défaut) | Il apparaît là où le pouce se pose. Rayon de 60 px CSS, zone morte de 0,12. Seul l'axe X sert à diriger. Pousser vers le bas au-delà de 0,6 = frein ou marche arrière | `TOUCH_STICK_RADIUS` = 60, `TOUCH_STICK_DEADZONE` = 0,12, `TOUCH_BRAKE_Y` = 0,6 🆕 |
| Moitié gauche (option) | **Boutons ← →** | Deux boutons de 80 px ; direction en tout ou rien, comme au clavier (le kart lisse déjà la direction) | — |
| Accélération | **Automatique par défaut** | `throttle` = 1 en permanence, sauf pendant un freinage. Option « Accélérateur manuel » : un bouton supplémentaire, à droite | `TOUCH_AUTO_THROTTLE` = true 🆕 |
| Bas à droite | **Drift / Saut** (le plus gros, 96 px) | À maintenir, comme Espace. Tapé en l'air, il déclenche une figure (frontflip ou selon la direction) | `TOUCH_BTN_DRIFT` = 96 🆕 |
| Au-dessus de Drift | **Objet** (72 px) | Montre l'icône de l'objet tenu, ou la roulette | `TOUCH_BTN_ITEM` = 72 🆕 |
| À gauche de Drift | **Signature** (64 px) | Pictogramme `signature.icon` : gris pendant la recharge, en couleur et pulsant quand il est prêt (remplace le « C : … » du HUD) | `TOUCH_BTN_SIG` = 64 🆕 |
| Figure | **Glisser sur la moitié droite en l'air** | Glissement d'au moins 40 px en moins de 250 ms. Haut = frontflip, bas = backflip, gauche ou droite = tonneau. Fonctionne aussi en partant du bouton Drift | `TOUCH_SWIPE_MIN` = 40, `TOUCH_SWIPE_TIME` = 0,25 s 🆕 |
| Option | **Inclinaison (gyroscope)** | Désactivée par défaut. Une inclinaison de ± 25° (axe `gamma` corrigé selon l'orientation du paysage) donne `steer` = ± 1, avec une zone morte de 3°. Bouton « Recalibrer ». Sur iOS, il faut appeler `DeviceOrientationEvent.requestPermission()` lors d'un toucher | `TILT_MAX_DEG` = 25, `TILT_DEADZONE_DEG` = 3 🆕 |
| Haut à droite | Pause (44 px) | Remplace Échap. Le menu de pause contient « Replacer le kart » (remplace R) et « Aide » | — |

**Valeurs implémentées (écart validé)** : les constantes tactiles vivent dans **`src/mobile/config.ts`** et non dans `physics/tuning.ts` : ce sont des réglages d'ergonomie d'entrée (comme la zone morte manette d'`Input.ts`), sans effet sur la physique. Elles remplacent les noms `TOUCH_*` / `TILT_*` / `MOBILE_*` / `HAPTIC_*` prévus ci-dessus et en §13.3–13.4 :

| Réglage | Valeur | Constante (`src/mobile/config.ts`) |
|---|---|---|
| Joystick : rayon de braquage max, zone morte, courbe | **80 px** (était 70), 0,12, exposant **2,5** (1,35, puis 1,7 : encore trop sensible). Motif : à 70 px, le pouce arrivait trop vite en butée et le kart braquait presque toujours à fond. Mi-course = 12 % de braquage (24 % avant), trois quarts = 43 % (57 %) | `JOYSTICK_RADIUS`, `JOYSTICK_DEADZONE`, `JOYSTICK_EXPO` |
| Montée progressive du braquage tactile | Joystick : 2,8 unités/s (0 → plein en ≈ 0,36 s ; était 3,5) ; retour au centre plus rapide, 7 unités/s (était 9). Gyroscope : inchangé, 3,5 et 9 | `TOUCH_STEER_RISE_RATE`, `TOUCH_STEER_RETURN_RATE`, `GYRO_STEER_RISE_RATE`, `GYRO_STEER_RETURN_RATE` |
| Sensibilité, réglable en pause | 50, 75, **100 %**, 125, 150 %, séparément pour le joystick et le gyroscope. La butée donne toujours le plein braquage ; côté joystick, la sensibilité change la douceur au centre (exposant borné de 1 à 3,8) et la vitesse de montée ; 150 % correspond à peu près à l'ancien 100 % | `STEER_SENS_STEPS`, `GYRO_SENS_STEPS`, `STEER_EXPO_MIN`, `STEER_EXPO_MAX` |
| Joystick flottant : la base suit le doigt au-delà de | 1,4 × rayon | `JOYSTICK_FOLLOW` |
| Glissé de figure | ≥ 36 px en ≤ 0,45 s | `SWIPE_MIN_DIST`, `SWIPE_MAX_TIME` |
| Gyroscope | **±32°** pour braquage max à 100 % (était 28°), zone morte **3°** (2,5°), courbe d'exposant **2** (était 1,4 ; ~20 % de braquage à mi-inclinaison au lieu de 32 %), lissage **120 ms** (60 ms) : l'ancien réglage était trop nerveux. La vitesse de montée suit la sensibilité du gyroscope, plus celle du joystick. Aucune donnée après 1,5 s ⇒ message d'aide (permission iOS) | `GYRO_MAX_DEG`, `GYRO_DEADZONE_DEG`, `GYRO_EXPO`, `GYRO_SMOOTH_TAU`, `GYRO_NO_DATA_S` |
| Vibrations | mini-turbo 15 / 25 / 40 ms ; touché 90 ms | `VIBRATE_MINITURBO_MS`, `VIBRATE_HIT_MS` |
| Qualité | pixelRatio 1,5 max (1 en « low ») ; shadow map 1024 ; particules ×0,5 ; plan lointain = brouillard + 20 m, 420 m max | `MOBILE_MAX_PIXEL_RATIO`, `MOBILE_LOW_PIXEL_RATIO`, `MOBILE_SHADOW_MAP`, `MOBILE_PARTICLE_SCALE`, `MOBILE_FAR_MARGIN`, `MOBILE_MAX_FAR` |
| Dégradation auto | FPS moyen < 40 pendant 4 s ⇒ préréglage « low » | `AUTO_LOW_FPS`, `AUTO_LOW_DELAY` |

**Départ turbo et accélération automatique (choix du PO)** : l'accélérateur automatique ne s'enclenche qu'au feu vert (rien pendant le compte à rebours, donc jamais de calage) ; il n'y a donc **pas de départ turbo** (A1) en accélération auto. C'est assumé pour garder un départ sans piège au pouce. Le départ turbo reste accessible avec le bouton d'accélérateur (option « Accélérateur manuel »).

**Règles communes**
- Cibles tactiles d'au moins 44 × 44 pt. Opacité des boutons : 0,45 au repos, 0,8 quand on les touche.
- Multitouch : on suit chaque doigt par `pointerId`.
- `touch-action: none` sur le canvas ; pas de zoom ni de sélection de texte.
- Les contrôles tactiles produisent un `KartInput`, exactement comme le clavier : aucune règle de jeu propre au mobile.
- Une manette Bluetooth prise en main masque les contrôles tactiles, sauf la pause ; un toucher les ramène (§9.1).

### 13.2 HUD et menus sur mobile

| Sujet | Décision |
|---|---|
| Zones sûres | `viewport-fit=cover` et marges `env(safe-area-inset-*)` sur tous les éléments du HUD et sur les boutons (encoche, Dynamic Island, barre d'accueil) |
| Lisibilité | Texte d'au moins 14 px CSS ; vitesse et position à 1,25 × leur taille desktop. Minimap réduite à 96 px, en haut à gauche, masquable. Pas de compteur FPS ni d'aide clavier. Les bulles BD et les bandeaux restent affichés |
| Disposition | Position et tour en haut au centre ; objet et signature dans les boutons ; jauge de drift au-dessus du bouton Drift |
| Portrait | Le jeu se met en pause. Un écran plein affiche une icône de rotation et le texte « **Tournez votre téléphone : l'Élysée se gouverne à l'horizontale.** ». `screen.orientation.lock('landscape')` est tenté en plein écran sur Android (iOS ne le permet pas) |
| Menus | Navigation **au toucher** : on touche une carte pour la choisir, puis le bouton « Valider ». Les pilotes s'affichent en grille défilante de 5 colonnes avec la fiche à côté. Bouton « Retour » en haut à gauche, tous les boutons font au moins 48 px. Aucun écran ne demande de clavier, sauf la saisie du pseudo et du code de salon (champ natif, en majuscules) |
| Plein écran | Bouton « Plein écran » au titre (Fullscreen API, sur Android et iPad). Sur iPhone, le plein écran passe par la PWA installée (§13.4). Une astuce « Ajouter à l'écran d'accueil » s'affiche une seule fois |

### 13.3 Préréglage qualité « Mobile »

| Paramètre | Mobile | Mobile+ (auto si le FPS reste stable) | Constante |
|---|---|---|---|
| pixelRatio | 1,0 au départ, puis **résolution dynamique** entre 0,75 et 1,5 | 1,5 | `MOBILE_DPR_MIN` = 0,75, `MOBILE_DPR_MAX` = 1,5 🆕 |
| Ombres | **Coupées** ; ombres en blob sous les karts | Shadow map 1024, frustum de 40 m, karts seulement | `MOBILE_SHADOW_SIZE` = 1024 🆕 |
| Antialiasing | Non | Non | — |
| Brouillard / distance de vue | `fogFar` × 0,6 | × 0,8 | `MOBILE_FOG_MULT` = 0,6 🆕 |
| LOD et décor | Props coupés au-delà de 90 m ; monuments au LOD bas au-delà de 60 m ; décor de masse divisé par 2 | Props coupés au-delà de 130 m | `MOBILE_PROP_CULL_DIST` = 90 🆕 |
| Particules | 30 % du plafond desktop | 60 % | `MOBILE_PARTICLE_MULT` = 0,3 🆕 |
| Draw calls | ≤ 90 | ≤ 110 | — |
| Résolution dynamique | FPS moyen < 50 sur 3 s : pixelRatio − 0,25. FPS > 58 pendant 10 s : + 0,25 (dans les bornes) | idem | `MOBILE_DPR_STEP` = 0,25 🆕 |
| Mode économie (option) | Plafond à 30 FPS (rendu une frame sur deux) ; la physique reste à 120 Hz | — | — |
| Économie automatique | Débranché et batterie à 20 % ou moins (`ECO_AUTO_LEVEL`) : activée au départ de la course suivante, dite en une phrase pendant les feux, retirée d'un bouton en pause ou au titre (le bandeau y réserve sa place, variable `--ek-eco-h` : il ne masque aucun bouton) ; rebranché : réglage d'avant à la course suivante. Un choix du joueur (oui ou non à l'économie, qualité Haute ou Moyenne, « Sans limite ») l'emporte toujours. Safari et iPhone ne donnent pas la batterie : réglage manuel seulement | — | — |

La physique (8 karts à 120 Hz) n'est pas allégée : c'est la condition pour que le jeu en ligne entre mobile et desktop reste cohérent. Le garde-fou `MAX_STEPS_PER_FRAME` = 5 ✅ s'applique (§3). Les bots continuent de tourner sur mobile.

### 13.4 PWA, audio, vibrations

| Sujet | Décision |
|---|---|
| Manifeste | `manifest.webmanifest` : `name` « Élysée Kart », `short_name` « Élysée Kart », `display: fullscreen` (repli `standalone`), `orientation: landscape`, `theme_color` bleu nuit `#14213D`, `start_url` et `scope` relatifs (`./`), pour fonctionner sous `/<repo>/` sur GitHub Pages ou GitLab Pages. Côté Vite : `base: './'` |
| Icônes | 192, 512 (dont une variante `maskable`) et `apple-touch-icon` 180. Elles sont **générées au build** par un script qui dessine un kart et une cocarde sur un canvas : la règle « aucun asset externe » est respectée |
| Service worker | Il précharge tous les fichiers de `dist/` (stratégie cache-first, versionnée par le hash du build). Le **solo et l'écran partagé marchent hors ligne**. Le jeu en ligne affiche « Connexion requise » si `navigator.onLine` est faux. À chaque nouvelle version, un message propose « Nouvelle version disponible : toucher pour recharger » |
| Audio | `AudioContext.resume()` au **premier toucher** (`pointerup`), sur l'écran titre (« Touchez pour commencer »). L'audio est suspendu sur `visibilitychange` (caché) et repris au retour. **iOS en mode silencieux** : Web Audio peut être coupé. On tente `navigator.audioSession.type = 'playback'` quand l'API existe (**à vérifier par `agent-researcher`**). Sinon, une astuce s'affiche une fois : « Pas de son ? Vérifiez le bouton silencieux. » |
| Vibrations | `navigator.vibrate` **seulement s'il existe** (Android Chrome ; Safari iOS ne le gère pas, on ne fait rien). Réglage « Vibrations » commun à la manette (§9.1), activé par défaut. Durées : §13.1 |
| Écrans d'attente | Salon en ligne : fond figé, voile sombre à 30 % après 20 s sans action (`LOBBY_REST_S`), levé par un geste, une arrivée, un choix, un message ou le départ. Tableau final : 30 images/s. Podium et course des derniers : 30 images/s après 10 s sans action (`WATCH_CALM_S`). L'hôte en ligne calcule toujours à 60 images/s |
| Ville d'avance | Hors ligne, écran du circuit : la ville choisie (variante comprise) est construite après 0,6 s sans action (`AHEAD_IDLE_S`), par petites étapes (12 ms par image, `AHEAD_FRAME_MS`) : le menu ne se fige pas ; une seule à la fois, libérée si le choix change ou si l'on quitte l'écran (gardée en revenant au pilote). Sur téléphone, la ville affichée derrière le menu est libérée avant. Si le navigateur annonce l'économie de données, aucune ville n'est téléchargée avant le départ |
| Batterie | Le jeu se met en pause dès que l'onglet est caché (en solo). Pas de wake lock par défaut ; option « Garder l'écran allumé » via `navigator.wakeLock` si disponible |

### 13.5 Mobile et jeu en ligne
- Un mobile peut **rejoindre** un salon et en **héberger** un (8 humains au plus, `NET_MAX_HUMANS_MOBILE_HOST`).
- Partage du code ou du lien via `navigator.share`.
- Hôte en 4G : avertissement dans le lobby (§12.2.3, bande passante).
- L'avertissement « Gardez cet onglet au premier plan » s'affiche **en plein écran** sur l'hôte mobile, car iOS suspend les onglets en arrière-plan presque immédiatement.

### 13.6 Impacts code (M6)

**Contrat `types.ts`** (à valider par le lead, rétro-compatible) :
- `RacerState.controller: 'local' | 'remote' | 'bot'` et `RacerState.localIndex?: 0 | 1`. `isPlayer` est conservé et vaut vrai pour un humain local.
- `RacerState.displayName?: string` (pseudo en ligne).
- Nouveau type `NetKartState`, l'état sérialisable d'un kart. Il doit contenir tout ce qui est nécessaire pour reprendre la simulation : position, vélocité, yaw, drift (direction, charge, niveau), timers de boost, de culbute, de ralentissement et de grip, état aérien et figure, ainsi que l'état de respawn.

**`agent-engine-dev`**
- `Kart` : `getState(out: NetKartState)` et `setState(s)` sans allocation. Test : `setState(getState())` suivi de N pas donne le même résultat que N pas directs.
- `RaceManager` :
  - remplacer `step(dt, playerInput)` par `step(dt, inputs: readonly KartInput[])` (ou `setInput(id, input)`) ;
  - `RaceOptions.humans: { characterId, controller, name? }[]` ; humains en fin de grille, dans un ordre seedé ;
  - ~~rubber-banding calculé sur l'humain le mieux classé~~ → remplacé le 2026-12-21 par les bots répartis entre le premier et le dernier humain (§6.4, `src/ai/packControl.ts`) ;
  - `convertToBot(id)` ;
  - événements sérialisables.
- `Input` : instances par joueur (`InputSource` clavier J1, clavier J2, manette n) ; profil de clavier partagé (§12.1) ; nouvelle source `TouchControls` (§13.1) et inclinaison.
- `Game` : écran partagé (2 `CameraRig`, viewports avec scissor, HUD ×2, préréglage qualité) ; préréglages Mobile et Mobile+ avec résolution dynamique ; écran « tournez votre téléphone » ; déblocage audio.
- `src/net/` (**nouveau module ; propriétaire proposé : `agent-engine-dev`, à ajouter au tableau de `CLAUDE.md` par le lead**) :
  - `NetTransport` (Trystero Nostr, MQTT, PeerJS) ;
  - `protocol.ts` (encodage binaire des inputs et snapshots, `NET_PROTOCOL_VERSION`) ;
  - `HostSession` ;
  - `ClientSession` (prédiction, réconciliation, interpolation) ;
  - `Lobby`.
- `ui/` : écrans Salon (créer, rejoindre, code, lien, pilotes, prêt, ping), HUD ×2, mise en page mobile, menus au toucher, boutons tactiles.
- `tuning.ts` : toutes les constantes 🆕 `SPLIT_*`, `NET_*`, `TOUCH_*`, `TILT_*`, `MOBILE_*` ci-dessus.
- Build : `base: './'`, manifeste, service worker, génération des icônes, publication sur GitHub Pages (workflow Actions) ou GitLab Pages (`.gitlab-ci.yml`).

**`agent-ai-gameplay`**
- `ItemSystem` : aucune lecture de `racers[0]` comme « le joueur » ; utiliser `controller`.
- Les projectiles doivent pouvoir être exposés pour les snapshots (type, propriétaire, position).
- Audio : écouteur placé au milieu des karts en écran partagé ; `resume()` au premier toucher ; vibrations branchées sur les événements.

**`agent-researcher`** — à vérifier avant le code réseau :
- Trystero : version actuelle, accès au `RTCPeerConnection` pour un canal non fiable négocié, relais Nostr par défaut ;
- état et quotas du cloud PeerJS ;
- offres TURN gratuites ;
- iOS : `navigator.audioSession`, `vibrate`, verrouillage d'orientation, plein écran.

---

## 14. Retours joueurs et À propos (2026-12-21)

### 14.1 Retours des joueurs

Référence complète : `docs/FEEDBACK.md` (code `src/feedback/`). Résumé côté design :
- **Accès** : Titre → « Donner son avis », Pause → « Donner son avis », et une ligne discrète « Un avis sur le jeu ? » sous le tableau final, au plus une course terminée sur 5. Jamais pendant la course.
- **Formulaire** : pseudo, catégorie (Bug, Idée, Circuit, Pilote / équilibrage, Autre), note 1–5 facultative, texte de 10 à 500 caractères ; contexte joint automatiquement, sans donnée personnelle (version, circuit, difficulté, mode, appareil, FPS moyen).
- **Publication** : publique, **signée** par un pseudo lié à une clé (« Pseudo#abcd »), **non modifiable** après envoi, archivée chaque jour dans le dépôt (`feedback/archive.jsonl`, en ajout seul). Aucun serveur à nous, aucune notification : le PO consulte quand il veut la page publique (`feedback.html`, regroupée par catégorie puis par circuit, doublons fusionnés) ou `feedback/DIGEST.md`.
- **Anti-spam** : preuve de travail calculée en arrière-plan, 5 retours par jour et par clé, doublons refusés ; masquage sans altération via `feedback/hidden.json`.
- **Gratification** : les contributeurs dont l'idée est retenue reçoivent un badge ⭐ et une ligne dans l'écran **Remerciements** du jeu (`feedback/credits.json`).

### 14.1 bis Bilans réseau des parties en ligne (2026-12-24)

Demande du PO : analyser les saccades sur les 10 premières parties de chaque version. Référence : `docs/FEEDBACK.md` § Bilans réseau.
- **Question** posée une fois dans le salon, sans fenêtre ni blocage : « Aider à améliorer le jeu en ligne : envoyer un bilan technique anonyme après chaque course ? » Oui et Non ont le même poids ; sans réponse, c'est non. Choix modifiable dans le salon et dans Options → Graphismes et batterie.
- **Contenu** : des mesures et des mots d'une liste fermée. Ni pseudo, ni code de salon, ni texte libre. Le message exact est lisible dans « Ce qui est envoyé ».
- **Jamais pendant une course** : l'envoi attend l'arrivée du dernier joueur et se fait hors du fil principal.
- **Limite** : `PARTIES_PER_VERSION` = 10, `REPORT_POW` = 16 bits (`src/net/reports/model.ts`).

### 14.2 À propos, ton et licences

Référence : `README.md` (sections « Qui sommes-nous ? », « Que du second degré », « Contact », « Licences », « Mentions légales »).
- Projet personnel, fait pour rire ; co-créateurs, DA, game design et bêta-test crédités dans le README.
- **Second degré assumé** : les personnalités sont des caricatures de leur rôle public. Les répliques inventées sont des blagues de jeu ; seules quelques phrases publiques vérifiées sont reprises telles quelles (§4.4). Aucun parti n'est soutenu ni combattu. Une demande de modification ou de retrait d'une personne représentée est traitée rapidement. C'est le prolongement des garde-fous §1.
- **Licences** : code sous **PolyForm Noncommercial 1.0.0** (`LICENSE.md` : usage, modification et fork libres, sans usage commercial) ; contenus (personnages, textes, musique, décors) sous **CC BY-NC-SA 4.0** (`LICENSE-CONTENT.md` : crédit obligatoire, pas d'usage commercial, partage dans les mêmes conditions). Ces licences ne donnent aucun droit sur le nom ou l'image des personnes réelles.
- Toute nouvelle réplique, signature ou décor doit rester compatible avec ce texte : drôle, caricatural, jamais haineux.

---

## 15. Vol plané — le Parachute doré (2026-12-22)

**État : développé sur Monistrol, Marseille, le Repas présidentiel et La Chambre (§7.10). Reste la validation QA et l'essai du PO (§15.9).** Les valeurs ci-dessous sont celles du code au 2026-12-22 : constantes `GLIDE_*` de `src/physics/tuning.ts`, formules dans `src/physics/glide.ts`, réglages de zone dans les fichiers de circuit.

### 15.1 Intention

Le vol est une récompense visible : on quitte la route, on respire, on choisit où se poser. Il doit rester un moment de course, pas une cinématique. Le joueur prend deux décisions : **quelle ligne** (sûre ou risquée) et **quand piquer ou se redresser**.

Le gag : en politique comme ailleurs, il y a toujours un parachute doré. Tous les parachutes ont donc des suspentes et un ourlet dorés. Message d'ouverture : « Parachute doré ! ».

### 15.2 Déroulé d'un vol

| Phase | Règle | Valeur |
|---|---|---|
| 1. Décollage | **Seuls les tremplins de vol** (`RampInfo.glide`) ouvrent un parachute, pris dans le bon sens. Ils se distinguent au premier coup d'œil : couleur dorée, arche avec pictogramme de parachute, manches à air | `GLIDE_LAUNCH_UP` = 19 m/s par défaut ; 15 ou 21 selon la zone (§15.6) |
| 2. Figure | **Une seule figure**, à placer avant l'ouverture | `GLIDE_OPEN_DELAY` = 0,5 s, `GLIDE_TRICK_MAX` = 1 |
| 3. Ouverture | **Automatique**, sans touche. Une figure en cours se termine d'abord, ce qui retarde l'ouverture | Titre « PARACHUTE DORÉ ! » : `GLIDE_TITLE_TIME` = 1 s |
| 4. Vol | **2 à 4 s** en tout, du décollage au sol, en neutre ou redressé. **Un piqué complet peut durer moins de 2 s (environ 1,5 à 2 s) : accepté**, c'est le choix du joueur pressé. Plus aucune figure après l'ouverture | `GLIDE_MAX_TIME` = 4 s parachute ouvert, réduit par zone si besoin |
| 5. Atterrissage | Kart **aligné** ⇒ boost court. Mal aligné ⇒ pas de boost, sans autre punition | Boost `GLIDE_LAND_BOOST_DURATION` = 0,8 s à `GLIDE_LAND_BOOST_MULT` = ×1,3. Écart maximal de 0,26 rad (15°) avec la vitesse (`GLIDE_LAND_ALIGN_VELOCITY`) et de 0,6 rad (34°) avec la piste (`GLIDE_LAND_ALIGN_TRACK`), après 0,4 s de vol (`GLIDE_LAND_MIN_TIME`) |

Le boost d'atterrissage suit la règle générale : les boosts ne s'additionnent pas, on garde le meilleur (§3.3). Figure réussie et atterrissage aligné ne donnent donc pas deux boosts.

### 15.3 Commandes en vol

| Action | Clavier et tactile | Manette | Vitesse visée (× vmax) | Chute (m/s) | Lacet maximal (rad/s) |
|---|---|---|---|---|---|
| Ne rien faire : suffit pour réussir la ligne sûre | — | — | ×1 (`GLIDE_SPEED_MULT`) | 3,4 (`GLIDE_SINK`) | 1,0 (`GLIDE_TURN_RATE`) |
| **Piquer** : plus rapide, descend plus vite, tourne moins | **Drift maintenu** | Drift, ou stick avant | ×1,15 (`GLIDE_SPEED_MULT_DIVE`) | 8,5 (`GLIDE_SINK_DIVE`) | 0,75 (`GLIDE_TURN_MULT_DIVE` = 0,75) |
| **Se redresser** : plus lent, va plus loin, tourne plus | **Frein maintenu** | Frein, ou stick arrière | ×0,82 (`GLIDE_SPEED_MULT_PULL`) | 2,3 (`GLIDE_SINK_PULL`) | 1,15 (`GLIDE_TURN_MULT_PULL` = 1,15) |

Gauche et droite dirigent dans les trois cas. La chute est donnée pour une vmax de 28 m/s ; la moitié de l'écart de vmax s'y répercute (`GLIDE_SINK_SPEED_SHARE` = 0,5), pour que le vol garde une durée proche du 50cc à l'Élysée. La trajectoire suit le nez avec un léger retard (`GLIDE_LATERAL_GRIP` = 2,6 /s).

| Réglage fin | Valeur |
|---|---|
| Accélération / décélération vers la vitesse visée (`GLIDE_ACCEL` / `GLIDE_DECEL`) | 9 / 8 m/s² |
| Passage d'une posture à l'autre (`GLIDE_PITCH_RATE`) | 6 /s |
| Freinage de la chute à l'ouverture (`GLIDE_VERTICAL_RATE`) | 3,5 /s |
| Stick : course minimale et rapport vertical / horizontal (`GLIDE_STICK_THRESHOLD`, `_RATIO`) | 0,6 et 1,2 : tourner à fond ne fait pas piquer |
| Frein minimal pour se redresser (`GLIDE_PULL_BRAKE_MIN`) | 0,3 |
| Plafond d'un boost en vol (`GLIDE_BOOST_MULT_MAX`) | ×1,2 |

**Pourquoi pas l'accélérateur pour piquer ?** On le garde enfoncé en permanence, et il est automatique sur mobile. Il ne peut donc pas porter un choix. Le drift et le frein sont libres en l'air et tombent déjà sous les doigts.

Règles de détail :
- Un drift déjà tenu à l'ouverture (celui de la figure) ne fait pas piquer : il faut relâcher, puis appuyer de nouveau.
- Après l'ouverture, le stick avant / arrière ne lance plus de figure.
- Drift et frein ensemble : vol neutre.
- Au premier vol, une aide affiche les deux touches (`GLIDE_HINT_TIME` = 3 s).

**Pièces et vol.** Les pièces ne changent pas la distance d'un vol : au décollage d'un tremplin de vol, la vitesse horizontale est divisée par le bonus des pièces (÷ 1,10 avec 10 pièces), et le bonus ne compte plus dans la vitesse visée jusqu'au poser (`GLIDE_COIN_SPEED_SHARE` = 0). Il revient dès que le kart touche le sol ; les pièces restent acquises. Tremplins ordinaires et bonus au sol : inchangés.

### 15.4 Risque, objets et anti-triche

| Sujet | Règle |
|---|---|
| **Choc avec perte de contrôle** (culbute, glissade) | **Seul cas où un objet ferme le parachute** : le kart tombe, la figure est perdue. Il finit sa chute sur la piste, ou est replacé s'il n'y a rien dessous. Touché avant l'ouverture, le parachute ne s'ouvre pas. Un bouclier qui absorbe le coup le garde ouvert |
| **Ralentissement** (Censure, Référendum, Grève) | Le kart ralentit, **le parachute reste ouvert**. Les parades sont celles du §5 : le Bouclier n'arrête toujours pas la Censure |
| Tirer en vol | Autorisé. Les pièges posés en vol tombent au sol |
| **Portes dans l'ordre** | Pas de portes propres au vol : ce sont les checkpoints du circuit, communs aux deux lignes et toujours obligatoires. Le couloir de vol, lui, a des bords (`glide.halfWidth`) : on glisse le long, mais un choc de face à plus de 9 m/s (`GLIDE_WALL_CRASH_SPEED`) ou un poser hors des murs ⇒ replacement |
| **Vol plafonné** | Durée : 4 s ouvert au plus. Distance : fermeture 60 m après le début de la réception (`GLIDE_OVERSHOOT_MAX`). Pas de plafond de hauteur : la vitesse verticale du tremplin suffit. Un boost allonge un peu le vol, sans jamais sauter une section |
| **Chute** | Replacement (§3.7 : 1,2 s, 40 % de vmax) **25 m avant le tremplin** (`GLIDE_RESPAWN_BACK`), jamais plus loin. Déclenché 5 m sous le plus bas du départ et de l'arrivée (`GLIDE_FALL_DEPTH`). Tomber ne fait jamais gagner de temps |
| Aspiration, drift | Inactifs en vol |

### 15.5 Une zone de vol : gabarit commun

- **Deux lignes.** *Sûre* : au centre, large, réussie en vol neutre, avec des pièces. *Risquée* : plus étroite ou plus basse, avec des **anneaux de boost** et davantage de pièces ; elle demande de piquer ou de se redresser au bon moment.
- **Anneaux** : boost de 0,7 s à ×1,2 (`GLIDE_RING_BOOST_DURATION`, `GLIDE_RING_BOOST_MULT`), une fois par anneau et par vol. Rayon 2,6 m par défaut (`GLIDE_RING_RADIUS`), plus 0,6 m de tolérance (`GLIDE_RING_MARGIN`).
- **Pièces en l'air** : mêmes règles que le §5.1 (10 au plus), alignées pour dessiner la trajectoire. Elles augmentent la vmax, donc **allongent un peu le vol**.
- **Équilibre** : la ligne sûre ne fait pas perdre de temps face à la route. La ligne risquée rapporte un gain net mais modeste, **inférieur à celui du raccourci du même circuit** (§7.0.1).
- **Le raccourci secret reste utile** : la zone de vol est ailleurs sur le tour. Les deux gains s'ajoutent, ils ne se remplacent pas.
- **Réception** : longue et dégagée, sans boîte, flaque, tremplin ni obstacle au point de chute.

#### Dimensionner une future zone

À vérifier avec `predictGlide` (`src/physics/glide.ts`) et `simulateGlide` (`src/physics/glideSim.ts`), aux 4 cylindrées, dans les 3 postures, avec et sans boost.

| Élément | Règle |
|---|---|
| Décollage | 15 m/s si la route descend ou reste plate, 21 si elle remonte face au kart, 19 sinon. Pad d'élan avant le tremplin |
| **Vide** | Il finit au moins **8 m avant le poser le plus court** (piqué en 50cc). Repère du Repas : fin du vide à ≈ 30 m du pied, poser le plus court à ≈ 38 m. Sinon, prévoir un rattrapage plus lent, comme le plateau de service |
| **Réception** | Dégagée du poser le plus court au poser le plus long, **plus 10 à 16 m de marge** pour un kart chargé de pièces. Compter 70 m environ. Si la place manque, baisser `maxTime` ou le décollage |
| **Virage** | Préférer une réception droite. Sinon, rayon d'**au moins 60 m**. À fond, un kart à 28 m/s tourne sur 28 m en neutre et sur ≈ 43 m en piqué : il faut garder du braquage pour s'aligner |
| **Anneaux** | 3 ou 4, espacés de **18 m au plus** pour que le boost ne retombe pas entre deux |
| **Draw calls** | Décor de zone fusionné dans les lots existants : **0 de plus**. Anneaux : 1 pour tout le circuit. Parachutes : 1 par kart en vol, soit 8 au pire. Prévoir donc **9 de marge** sous la limite de 150 |

### 15.6 Les trois zones d'essai

Sources : `src/track/props/{monistrol,marseille,repas}/`, `src/track/cities/`. Latéraux : − = gauche, + = droite du sens de la course. Durées et gains : bornes vérifiées par les tests des circuits (`tests/unit/track-*-glide.test.ts`, `track-marseille-flight.test.ts`).

#### Monistrol — « Au-dessus des gorges du Bilhard »

| | |
|---|---|
| Intention | Sortir des gorges par le haut : l'eau et le granit dessous, le Château des Évêques en vue |
| Moment existant | Remplace le grand saut de la Marmite de Géants (t 0,585). **Une seule figure** au lieu de trois |
| Décollage | `MARMITE_JUMP_LAUNCH_UP` = 21, `MARMITE_GLIDE_MAX_TIME` = 3,3 s. Tremplin de 11 m sur une route de 17 m : on peut encore passer à côté, par la route |
| Durée | Environ 2 s en piqué, 4 s redressé |
| Ligne sûre | Au centre, au-dessus de la Marmite puis de la route : 6 pièces |
| Ligne risquée | **À droite, contre la haute falaise et sa cascade** : 3 anneaux à 28, 43 et 58 m après la lèvre (latéral +5 à +7,2 m, hauteur 9,8 à 3,8 m) et 8 pièces. Partir à droite, piquer, puis se redresser, car **la route remonte** à la rencontre du kart |
| Atterrissage | À 55–100 m après la lèvre, au pied de la remontée des prés (`MARMITE_LANDING_T` = 0,628), avant le pad de t 0,705 |
| Gain | Ligne risquée : 0,15 à 0,53 s de mieux que la sûre. **À surveiller : les anneaux n'apportent que 0,07 à 0,09 s de plus qu'un simple piqué**, un peu faible pour le risque. Pistes : anneaux plus serrés, ou boost d'anneau plus fort |
| Risque | Toucher la paroi de face. Vol raté ⇒ retour avant le tremplin |
| Raccourci | Le lit du ruisseau se termine à t 0,527, environ 90 m **avant** le tremplin : intact, et les deux s'enchaînent |

#### Marseille — « De la Bonne Mère au Vieux-Port »

| | |
|---|---|
| Intention | La Bonne Mère dans le dos, survoler la mer et arriver à l'entrée du Vieux-Port |
| Contrainte du tracé | Un vol direct de la basilique aux quais est **impossible sans tricher** : le quai de Rive-Neuve est *avant* la montée et le quai des Belges est l'arrivée. On décolle donc **aux Auffes**, face à la passe |
| Moment existant | Remplace le grand tremplin du **Vallon des Auffes**, sur la Corniche |
| Décollage | `AUFFES_FLIGHT` : `launchUp` = 15 (la route descend), `maxTime` = 3,2 s, couloir de ±26 m jusqu'au-dessus de la mer. Tremplin de 9 m, après la grande courbe et son pad d'élan : la route reste possible à côté |
| Durée | À partir de 1,6 s en piqué ; 3,2 à 4,3 s en neutre ou redressé |
| Ligne sûre | Au centre, au-dessus du viaduc : 4 pièces |
| Ligne risquée | **À gauche, côté mer**, au-dessus de la crique et des pointus : **4 anneaux** tous les 18 m, de 26 à 80 m du pied (latéral −6 à −12,2 m, hauteur 6,4 à 3,2 m) et 6 pièces. Elle passe le muret au 3e anneau : il faut encore revenir sur la route |
| Atterrissage | Ligne droite de la Corniche, à partir de 72 m du pied, dégagée jusqu'à 138 m, **avant** le petit tremplin de la passe (144 m) |
| Gain | Ligne risquée : environ 0,3 s de mieux qu'un piqué au centre, moins de 1 s de mieux que la ligne sûre |
| Risque | Rester trop longtemps au large et finir à l'eau |
| Déplacé | La rangée de 4 boîtes est passée avant la grande courbe : aucune sous le vol ni à la réception |
| Raccourci | Les Escaliers du Panier sont bien plus loin : inchangés, exception au plafond de 2 s conservée (2,40 s, §7.0.1). Ne pas ajouter d'aide entre les deux |

#### Repas présidentiel — « D'une table à l'autre »

| | |
|---|---|
| Intention | Un kart minuscule plane sous les lustres, sous le regard des convives |
| Moment existant | Remplace le grand saut au-dessus du vide entre les deux branches du U |
| Décollage | `REPAS_LAUNCH_UP_GLIDE` = 15, au bord de la branche est, avec son pad d'élan. Le tremplin prend **toute la largeur** : tout le monde vole |
| Tracé refait | Traversée **en biais de 20°** (`REPAS.jumpDeg`), puis **virage de réception à gauche d'environ 62 m de rayon** (au lieu de 20 m). Le vol reste un virage piloté : c'est la zone la plus technique |
| Durée | Moins de 4 s ; plus de 2 s en neutre ou redressé, parfois moins en piqué |
| Ligne sûre | Au centre, au-dessus du virage : 4 pièces |
| Ligne risquée | **À gauche, à la corde** : 3 anneaux étroits (rayon 2 m) à 28, 37 et 46 m du pied (latéral −6,6 à −7,2 m, hauteur 5,6 à 2,6 m) et 6 pièces. Viser la corde dès l'ouverture, et piquer |
| Atterrissage | De 42 à 114 m du pied (`REPAS_LANDING`), dans le virage puis l'allée intérieure ouest. Boîtes, pad, verre et flaque de la saucière sont tous après |
| Gain | Ligne risquée : 0,2 à 1 s de mieux que la sûre, moins que la baguette |
| Risque | Trop court : le **plateau de service** rattrape le kart et le ramène sur la table, plus lentement. Hors du plateau : chute vers le parquet, donc replacement |
| Hauteur | Deux lustres descendus au-dessus du vol : on passe dessous (bas à 24 m au moins, vol sous 9 m), aucune collision |
| Raccourci | La baguette est sur l'autre branche, au début du tour : inchangée, +1,19 s pour un expert (§7.0.1) |

### 15.7 Un parachute par pilote

Même forme de base et mêmes statistiques pour tous : **différence purement visuelle**. La toile reprend les couleurs du §4.3. **Aucun logo réel, aucun slogan réel, aucune allusion judiciaire ni privée** (§1).

| Pilote | Parachute | Le clin d'œil |
|---|---|---|
| Marine Le Pen | Trois pales d'éolienne en toile, bleu marine et blanc | L'éolienne démontée de son toit sert enfin : elle vole grâce au vent |
| Jordan Bardella | Écran de téléphone géant, tenu par une perche à selfie | Même en l'air, il soigne le cadrage |
| Édouard Philippe | Voile de port bleu et jaune, bouées aux suspentes | Le maire du Havre rentre au port par les airs |
| Gabriel Attal | Store de bistrot rayé jaune et marine | La terrasse des « 1 000 bistrots » s'envole, toujours vide |
| Bruno Retailleau | Voile de char à voile bleue, liseré rouge | La Vendée, version altitude ; pli impeccable, ordre oblige |
| David Lisnard | Parasol de plage turquoise et orange | La Croisette se déplace avec lui |
| Jean-Luc Mélenchon | Toile translucide qui scintille, doublée d'un reflet | L'hologramme : il plane à deux endroits à la fois |
| Raphaël Glucksmann | Toile rose ornée d'un cercle de 12 étoiles | L'Europe comme filet de sécurité |
| Fabien Roussel | Nappe à carreaux rouges et blancs, cloche à fromage en lest | Pique-nique suspendu |
| Éric Zemmour | Grand livre ouvert, bleu nuit | Il plane sur ses propres pages |
| Dominique de Villepin | Long parchemin de discours, filets or | La tirade est assez longue pour porter un kart |
| Nathalie Arthaud | Banderole rouge « EN GRÈVE, MÊME EN L'AIR » (blague de jeu) | Le vol est assuré, le service minimum aussi |
| Emmanuel Macron | Deux petites voiles jumelles, l'une rouge, l'autre bleue | « En même temps » |
| Angela Merkel | Losange turquoise parfait | La Raute, stable par tous les temps |
| Friedrich Merz | Aile orange à damier noir, petite hélice | Le seul qui a l'air d'avoir déjà piloté |
| Teddy Riner | Grande veste de judogi blanche, ceinture noire en suspente | Atterrissage : ippon |
| Pilote de l'Atelier | Toile aux deux couleurs du kart, avec le motif du capot | Rien à choisir en plus, donc aucun changement des codes de partage (§16) |
| François Hollande | Grand parapluie rose et blanc | La pluie des cérémonies |
| Philippe Poutou | Grand t-shirt gris, manches en suspentes | Le t-shirt du débat |
| Christine Boutin | Toit bleu à deux pans, avec cheminée | La maison à 15 € s'envole |
| Jean Lassalle | Toile de laine crème bordée de cloches | Le troupeau n'est pas loin |
| Jacques Cheminade | Coupole de capsule rouge et blanche | Retour sur Terre |
| George Washington | Voile carrée chamois à treize étoiles | Les treize premiers États |
| Donald Trump | Cravate rouge dépliée en travers, nœud d'un côté, pointe de l'autre | La cravate sans fin |
| Ségolène Royal | Muraille rose crénelée, écu prune | La bravitude prend de la hauteur |
| Nicolas Sarkozy | Serviette de sport bleue et blanche à franges, deux empreintes de basket | Le jogging continue en l'air |
| François Bayrou | Bâche orange à œillets, trois épis de blé | La bâche du tracteur, toujours au centre |
| Valérie Pécresse | Toile aux deux tiers pervenche, un tiers blanche, une case par tiers | Même en vol, le compte est bon |
| Benoît Hamon | Pièce verte géante à cœur rouge | Le revenu universel tombe du ciel |
| Nicolas Dupont-Aignan | Rideau de scène bleu-violet entrouvert, festons dorés | Il quitte le plateau par le haut |
| Marine Tondelier | Grande feuille de salade nervurée, bord frisé | Le potager prend l'air |
| Eva Joly | Deux coupoles claires cerclées de vert, reliées par un pont | Une paire de lunettes, vue d'en haut |
| José Bové | Torchon à gros carreaux olive et paille, noué aux quatre coins | La toile du goûter dans les prés |
| Olivier Besancenot | Enveloppe géante, rabat et cachet rouge | Courrier par avion |
| Arlette Laguiller | Grand tract à bandeau rouge, lignes grises, coin corné | Un tract qui tombe du ciel |
| Jean-François Copé | Nappe à petits carreaux bleus, une meule de brie au milieu | Le plateau reste à l'horizontale |
| Robert Hue | Deux ailes de papillon rouge brique | La mutation est terminée |
| Christiane Taubira | Page géante réglée, plume dorée en travers | Une page qui se tourne en l'air |
| Sylvain Durif | Ciel étoilé violet, étoiles dorées | Une nuit claire pour la sieste |
| Jean-Marie Le Pen | Filet de pêche sarcelle bordé de bouées orange et crème | Le chalutier remonte son filet |

### 15.8 Autres systèmes

| Système | Règle |
|---|---|
| Bots | Ils volent avec les mêmes commandes que le joueur, sans aide physique. Détail ci-dessous et dans `docs/BOTS-PACK.md` |
| Son | Voir ci-dessous (`src/audio/glideAudio.ts`) |
| Caméra | En plus des valeurs « en l'air » (§3.6) : recul 2,2 m, hauteur 0,6 m, regard 10 m plus loin et 1,4 m plus bas, FOV +3° (`CAMERA_GLIDE_*`), pour voir la réception |
| Aides | L'assistance de direction n'agit qu'au sol : aucune correction en vol. À revoir si l'essai montre que les plus jeunes ratent l'alignement |
| Variantes | Le miroir retourne tremplins, anneaux et pièces |
| En ligne | L'état du vol est dans les snapshots ; `NET_PROTOCOL_VERSION` = 13 (§12.2.1) |
| Contre-la-montre | **Records et fantômes existants conservés** sur les trois circuits, même s'ils datent d'avant le vol |
| Rendu | 1 draw call par parachute, visible seulement en vol et sans ombre ; 1 pour tous les anneaux ; 0 pour le décor des zones. Limite de 150 inchangée : un test e2e la vérifie avec 8 karts en vol à Marseille et à Monistrol (pas encore au Repas) |

**Bots** (`AI_GLIDE_*` dans `src/ai/aiTuning.ts`, `src/ai/glidePlan.ts`). Le bot simule plusieurs vols et garde le plus rapide qui se pose sur la piste.

| Niveau | Envie d'anneaux | Figure au décollage | Erreur de visée | Cherche la posture la plus rapide |
|---|---|---|---|---|
| 50cc | 0 | 0,30 | 1,5 m | Non |
| 100cc | 0,15 | 0,55 | 1 m | Non |
| 150cc | 0,65 | 0,85 | 0,5 m | Oui |
| Élysée | 0,95 | 1 | 0,15 m | Oui |

- Personnalité : envie d'anneaux × (1 + 0,4 × (agressivité − prudence)), 0,98 au plus.
- Les anneaux ne sont suivis que s'ils coûtent au plus 0,05 s de plus que la meilleure ligne sûre.
- Un bot qui attend un humain garde la ligne sûre. En vol, un bot n'utilise que les objets qui ont un sens en l'air.

**Sons.** Palette du §8.1 ; ils suivent le volume Effets.
- Ouverture : claquement de toile, doux et sourd. Fermeture : bref froissement.
- Vol : vent plus fort et plus aigu en piqué ; plus grave en redressé, avec la toile qui bat. Le moteur descend à 35 % (`GLIDE_ENGINE_DUCK`).
- Anneaux : une note qui **monte à chaque anneau** du même vol.
- Atterrissage aligné : fanfare de trois notes. De travers : « pouf » mou. Vol raté : sifflet à coulisse descendant.
- Adversaires : audibles à moins de 45 m, à 40 % du niveau.

### 15.9 Réussite de l'essai et extension

**L'essai est réussi si :**
1. une personne qui découvre le jeu réussit la ligne sûre en 3 essais au plus, sans explication orale ;
2. elle comprend seule comment piquer et se redresser, avec la seule aide à l'écran ;
3. un vol neutre ou redressé dure de 2 à 4 s environ, du 50cc à l'Élysée, au clavier, à la manette et au tactile ; un piqué complet peut descendre vers 1,5 s ;
4. la ligne risquée gagne sur la sûre, mais moins que le raccourci du circuit ;
5. aucune chute ni vol raté ne fait gagner du temps (test automatique) ;
6. les bots terminent chaque zone sans blocage, dans les deux sens (normal et miroir) ;
7. 60 FPS et au plus 150 draw calls en solo, 220 en écran partagé ;
8. **le PO et ses neveux ont envie d'y retourner.** C'est le critère qui tranche.

**Extension aux autres circuits**, seulement si les huit points sont validés et que le PO donne son accord. Ensuite : un circuit à la fois, selon les règles de dimensionnement du §15.5, une seule zone par circuit, placée sur un moment existant et à distance du raccourci. Si un seul des trois essais échoue, on corrige ou on retire cette zone sans bloquer les autres.

---

## 16. Atelier — pilotes personnels

Code : `src/custom/`, `src/ui/Workshop.ts`. Accès : carte « + Mon pilote » de l'écran de sélection. Le joueur crée un personnage **fictif** et son kart.

| Sujet | Règle | Constante |
|---|---|---|
| Nombre | 4 pilotes au plus, gardés sur l'appareil (`elysee-kart.custom-drivers`) | `CUSTOM_MAX_DRIVERS` = 4 |
| Personnage | Visage, teint, coiffure, sourcils, yeux, nez, bouche, pilosité, lunettes, couvre-chef, tenue en 2 couleurs, accessoire, timbre de voix (grave, moyenne, aiguë) | `src/custom/options.ts` |
| Kart | 6 châssis, 2 couleurs parmi 16, roues, aileron, échappement, motif de capot et numéro, fanion | idem |
| Stats | **12 points**, de 1 à 5 par stat, comme le roster. Vitesse + Accélération ≤ 7 : pas de combinaison que le roster n'a pas. Trois gabarits prêts : léger, moyen, lourd | `CUSTOM_STAT_BUDGET` = 12, `CUSTOM_SPEED_ACCEL_MAX` = 7, `CUSTOM_STAT_PRESETS` |
| Signature | Une parmi 5 existantes : 49.3 Turbo, Turbo Jeunesse, Sifflet de l'Ordre, Hologramme, Étoiles d'Europe. Aucun pouvoir nouveau | `CUSTOM_SIGNATURE_IDS` |
| Nom | 16 caractères au plus. Grossièretés, termes haineux et **noms des pilotes** refusés : un pilote perso n'est jamais une personne réelle | `CUSTOM_NAME_MAX` = 16, `nameFilter.ts` |
| Partage | Un code court à copier ; le contenu importé est entièrement revalidé | `codec.ts` |
| Hasard | Bouton de tirage complet (« Tonton Cassoulet », « Mamie Turbo »…) | — |
| Limites | Jamais utilisé par les bots. **Absent du jeu en ligne** (idée à arbitrer, `BACKLOG.md`) | — |

Garde-fous : aucun logo ni symbole de parti dans les options ; répliques génériques, sans citation.

---

## 17. Mode Coalitions — gauche contre droite (2026-12-23)

**Statut : règles et camps validés par le PO le 2026-12-23, développement en cours.** Toutes les constantes `TEAM_*` sont 🆕, à créer dans `src/physics/tuning.ts`. Identifiant du mode : `'teams'` (`'coalition'` et `COALITION_*` désignent déjà l'objet Coalition Boost).

**En une phrase** : une course normale à 8, en 4 contre 4 ; chaque place rapporte des points à son camp, et le camp qui en a le plus gagne, même sans le premier.

| Règle | Valeur | Constante |
|---|---|---|
| Karts | Toujours 8 : 4 par camp, complétés par des bots | `TEAM_SIZE` = 4 |
| Circuits, variantes, tours, difficulté | Comme la course simple | — |
| Tirage des objets, pièces, signatures, tours, classement | Inchangés, sauf §17.4 et §17.5 | — |
| Branchement | Option d'équipe propre dans `RaceOptions` (camp de chaque kart). **Ne pas utiliser `rules` (`RaceRules`)** : il remplace les checkpoints, le classement, l'arrivée et l'élastique | — |

Hors de ce mode, aucun kart n'a de camp et rien ne change dans le jeu.

### 17.1 Camps et composition

Classement d'après les partis et candidatures connus, sans jugement. Au moindre doute, le pilote est **« Sans boussole »** (libellé affiché, choisi par le PO ; dans la suite, « pilote libre » en est le raccourci et ne s'affiche jamais). Donnée à ajouter à chaque fiche de `src/data/characters.ts` : `camp: 'gauche' | 'droite' | 'sans-boussole'`. Aucun effectif n'est codé en dur.

| Camp | Pilotes | Nombre |
|---|---|---|
| **Gauche** | Mélenchon, Glucksmann, Roussel, Arthaud, Hollande, Poutou, Royal, Hamon, Tondelier, Joly, Bové, Besancenot, Laguiller, Hue, Taubira, Mitterrand | 16 |
| **Droite** | Le Pen, Bardella *(à débloquer)*, Retailleau, Lisnard, Zemmour, Boutin, Sarkozy, Pécresse, Dupont-Aignan, Copé, Jean-Marie Le Pen *(jamais bot)*, Balladur, Chirac, Giscard | 14 |
| **Sans boussole** | Philippe, Attal, Macron, Bayrou *(centre et bloc central)* ; Villepin, Lassalle, Cheminade *(hors du clivage ou classement discuté)* ; Riner *(se dit ni de droite ni de gauche)* ; Merkel, Merz, Washington, Trump *(étrangers)* ; Durif *(sans étiquette)* ; Coluche, de Gaulle *(hors des partis)* | 14 |
| **Sans boussole** | Tous les pilotes de l'Atelier (joueur local seulement, jamais bot) | — |

**Choix du joueur**
- Pilote de gauche ou de droite : camp imposé, affiché sur sa fiche.
- Pilote libre : « Gauche », « Droite » ou « Peu importe » (par défaut).

**Composition**, dans cet ordre, avec la graine de course :
1. Humains à camp imposé ou choisi, 4 au plus par camp.
2. Humains « Peu importe », dans l'ordre de leur id : camp qui a le moins d'humains ; à égalité, la graine décide.
3. Bots : on mélange tous les pilotes débloqués non pris et on les parcourt. Un pilote de gauche ou de droite entre si son camp a une place, sinon on le saute. Un pilote libre rejoint le camp le moins rempli ; à égalité, la graine décide. On s'arrête à 8.

**Toujours possible** : un camp qui compte *h* humains (0 à 4) a besoin de 4 − *h* bots. Au pire, ces humains ont pris *h* de ses pilotes et aucun libre ne vient : il lui en reste au moins 8 − *h*, donc assez (15 pilotes à gauche ; 9 à droite sans Bardella ni Jean-Marie Le Pen).

**Grille** : places 1 à 8 = camps **A B B A A B B A**. Les deux camps ont la même somme de places (18).
- Les humains sont pris dans l'ordre actuel (§6 : tirage par la graine s'ils sont plusieurs). A = camp du premier.
- Chaque humain prend la place libre la plus reculée de son camp. Seul : 8e. À deux : 8e et 7e s'ils sont adversaires, 8e et 5e s'ils sont alliés.
- Les bots remplissent le reste dans leur ordre de tirage. Les ids ne changent pas (humains d'abord) : seule la place de grille dépend du camp.

**Exception** : la Veste Retournée (§5.8) fait passer un joueur dans l'autre camp pour le reste de la course, même un pilote de gauche ou de droite. Un bot d'en face prend sa place. La course suivante repart des camps du départ.

### 17.2 Noms, couleurs et formes

| | Gauche | Droite |
|---|---|---|
| Nom complet | **Rive gauche** | **Rive droite** |
| Nom court | GAUCHE | DROITE |
| Couleur (`TEAM_COLORS`) | Framboise `#E64980` | Indigo `#1F3FBF` |
| Forme | Chevron **‹**, pointe à gauche | Chevron **›**, pointe à droite |

- La forme suffit à elle seule : chaque usage de la couleur est accompagné du chevron ou du nom. La framboise est aussi nettement plus claire que l'indigo, ce qui reste visible sans les teintes.
- Chevron blanc et bord blanc de 2 px partout, pour ressortir sur la minimap comme sur la route.
- Ces couleurs ne changent pas avec le mode daltonien. Le jaune et le cyan restent réservés à J1 et J2. Aucun logo, aucune rose, aucune flamme.
- La gauche est toujours affichée à gauche : c'est de la géographie, pas un classement.

**Sur le kart** : un panneau arrière à chevron (0,7 × 0,45 m, au-dessus du pare-chocs, sans cacher le pilote), une plaque sur chaque flanc et un liseré au sol autour du kart. La carrosserie garde la couleur du pilote. Le tout tient en une géométrie fusionnée par camp, en `InstancedMesh`, sans ombre portée : **2 draw calls au plus** pour 8 karts. Paris et Lyon nuit sont déjà à 147 sur 150.

### 17.3 Points

| Place | 1er | 2e | 3e | 4e | 5e | 6e | 7e | 8e | Total |
|---|---|---|---|---|---|---|---|---|---|
| `TEAM_POINTS` | 10 | 8 | 6 | 5 | 4 | 3 | 2 | 1 | **39** |

- **Pas d'égalité possible** : les huit places sont toujours distribuées une fois chacune et le total est impair. Deux entiers égaux ne peuvent pas faire 39. Aucun départage à coder.
- **Le premier seul ne suffit pas** : 1er, 6e, 7e et 8e = 16 points contre 23.

| Places d'un camp | Score | Résultat |
|---|---|---|
| 1, 2, 7, 8 | 21 – 18 | Gagne |
| 1, 4, 5, 8 | 20 – 19 | Gagne |
| 1, 3, 7, 8 | 19 – 20 | Perd |
| 2, 3, 4, 5 | 23 – 16 | Gagne sans le premier |

- Kart non arrivé : il marque les points de sa place finale estimée, comme dans le classement actuel (`finalize()`).
- Le barème du Grand Prix est écarté : son total est pair (58), donc 29 – 29 est possible (1er, 4e, 6e, 7e contre 2e, 3e, 5e, 8e).

### 17.4 Entre alliés

**Allié** = même camp, autre kart. **Adversaire** = l'autre camp.

**Règle générale** : l'effet nuisible d'un allié est ignoré **avant** toute protection. Le bouclier, la Langue de Bois, la Raute ou la Bravitude de l'allié ne sont donc ni consommés ni déclenchés. Pas d'événement `hit`, pas de pièce perdue, pas de charge de signature pour le tireur. Une **cible** est toujours choisie parmi les adversaires. Un objet garde le camp de son propriétaire ; un tir renvoyé prend le camp de celui qui le renvoie. Les effets sur soi-même (son propre tract, sa propre fondue) ne changent pas.

**Objets (16)**

| Objet | Avec un allié |
|---|---|
| Tract Glissant | L'allié roule dessus sans effet ; le tract reste en place |
| Promesse de Campagne | Idem ; la fausse boîte reste en place |
| Sondage Express | Traverse l'allié et continue |
| Sondage-Téléguidé | Vise le premier adversaire devant le tireur au classement, en sautant les alliés, et les traverse. Aucun adversaire devant : il suit la piste sans cible |
| Triple Sondage | Chaque tir comme le Téléguidé. L'orbite ne bloque pas les tirs alliés |
| Motion de Censure | Vise l'adversaire le mieux classé, même s'il est derrière le lanceur, et le suit en vol. Les alliés dans les 5 m sont épargnés |
| Référendum | Vise les **deux adversaires les mieux classés**, où qu'ils soient |
| Grève Générale | Ralentit seulement les adversaires devant |
| Grosse Valise | Aucun effet sur les autres : gain et cage pour le lanceur seul |
| Coup d'État | Vise l'adversaire le mieux classé devant le lanceur, jamais un allié. Aucun adversaire devant : appui refusé, objet gardé |
| Veste Retournée | Ne touche personne. Aussitôt utilisée, les anciens alliés du lanceur sont ses adversaires, les nouveaux ses alliés, objets déjà posés compris (§5.8) |
| Révolution | Seuls les adversaires du premier tiers vont en cage ; un allié n'est ni touché ni remplacé, son bouclier n'est pas consommé |
| Coalition Boost | Les alliés proches reçoivent un petit boost (§17.5). Le bonus de +0,2 s compte toujours tous les karts à 15 m |
| Remaniement | Traverse les alliés sans les bousculer |
| Fusée Remontada | Traverse les alliés sans culbute |
| Immunité étoilée | Traverse les alliés sans culbute |
| Bouclier Européen | Un coup allié ne le consomme pas |
| Langue de Bois | Ne renvoie pas un tir allié et n'est pas consommée : il passe |

**Pouvoirs (30)**

| Pilote : pouvoir | Avec un allié |
|---|---|
| Le Pen : Douane ! | La barrière se lève sans ralentir l'allié. Elle se place du côté de l'adversaire poursuivant le plus proche |
| Bardella : Selfie-flash | Pas d'éblouissement ni de voile |
| Retailleau : Sifflet de l'Ordre | Pas de ralentissement |
| Lisnard : Tapis Rouge | **Aide tout le monde**, comme aujourd'hui, adversaires compris |
| Zemmour : Pavé | Pas de culbute dans la zone |
| Villepin : Tirade | Ni poussée ni ralentissement ; détruit seulement les objets posés par des adversaires |
| Arthaud : Grève | L'allié traverse le piquet, sans dépenser son bouclier |
| Merz : Coucou du Sauerland | Vise l'adversaire le plus proche devant (≤ 80 m) ; personne : boost de repli |
| Riner : Ippon | Saisit l'adversaire le plus proche (≤ 6 m) ; personne : boost de repli |
| Hollande : Courbe inversée | Ralentit l'adversaire le plus proche devant (≤ 40 m) ; personne : boost seul |
| Roussel : Plateau de Fromages | L'allié roule sur la fondue sans ralentir |
| Boutin : Maison à 15 € | L'allié traverse la maison |
| Lassalle : Se canto | Ne ralentit pas les alliés |
| Cheminade : Gravité lunaire | L'allié garde son adhérence |
| Bayrou : Tracteur | L'allié n'est ni écarté ni ralenti |
| Dupont-Aignan : Sortie de plateau | L'allié traverse le fauteuil, qui reste en place |
| Joly : Sobriété | Le boost de l'allié n'est pas coupé et son bouclier n'est pas consommé. Seulement des alliés devant : boost de repli tout de suite |
| Bové : Transhumance | Les alliés traversent le troupeau sans ralentir ; Bové, lui, y est soumis |
| Glucksmann : Étoiles d'Europe | Laissent passer les tirs alliés ; ne bousculent pas les alliés |
| Mélenchon : Hologramme | N'attire et n'absorbe que les tirs adverses |
| Merkel : Raute | Un tir allié passe sans la consommer |
| Royal : Bravitude | Un coup allié ne donne pas de boost et ne la consomme pas |
| Macron : En même temps | Boost et bouclier pour lui seul ; un coup allié ne consomme pas le bouclier |
| Pécresse : Deux tiers, un tiers | Idem |
| Poutou : Photo sans moi | Pour lui seul ; inchangé |
| Hamon : Revenu universel | **Aide tout le monde**, comme aujourd'hui, adversaires compris |
| Philippe : 49.3 Turbo · Attal : Turbo Jeunesse · Sarkozy : Jogging présidentiel · Washington : Traversée du Delaware · Tondelier : Sous la pédale (selon sa place réelle, pas celle de son camp) · Besancenot : Tournée du facteur · Copé : Décomplexé · Hue : La Mutation · Taubira : Tenir bon · Jean-Marie Le Pen : Encore candidat ! · De Gaulle : Prendre de la hauteur · Giscard : L'Accordéon · Mitterrand : La Force tranquille | Pour eux seuls ; inchangé |
| Coluche : Fou rire · Balladur : Arrêtez-vous ! | Adversaires seulement |
| Chirac : Poignées de main | Pour lui seul ; doubler un allié compte aussi, sans le gêner |
| Durif : Vague de paix | Retient tout le monde, alliés et lui compris |
| Laguiller : Tous ensemble | S'accroche au kart le plus proche devant, allié ou non, sans le gêner |

**Contacts et croisements**

| Cas | Règle |
|---|---|
| Choc entre alliés | Les karts se séparent, sans rebond, sans poussée ni perte de vitesse. Pas de traversée. Même règle dans la prédiction locale en ligne |
| Tirs et pièges alliés entre eux | S'annulent comme aujourd'hui : ce sont deux objets, pas deux karts |
| Obstacles du circuit | Inchangés pour tous |

**Où l'appliquer** : un seul test « alliés ? » partagé, appelé dans `ItemSystem` (`guard`, `hitRacer`, choix de cible, boucles de zone, orbites), `PowerSystem.touch` **et sa branche `remote`**, et `resolveKartCollisions`.

### 17.5 Deux entraides

| Entraide | Règle | Constante |
|---|---|---|
| **Aspiration d'équipe** | Derrière un allié, l'aspiration se charge en 1,0 s au lieu de 1,5 s. Distance, cône, boost et délai de 2 s inchangés. La vitesse de charge dépend du kart suivi à cet instant | `TEAM_DRAFT_FILL_TIME` = 1,0 s |
| **Coalition partagée** | Coalition Boost donne aussi un boost de 0,6 s ×1,15 à chaque allié à moins de 15 m (`COALITION_RADIUS`) | `TEAM_COALITION_ALLY_TIME` = 0,6 s, `TEAM_COALITION_ALLY_MULT` = 1,15 |

La Coalition partagée ignore un allié en l'air, en fusée, sous étoile ou arrivé, et ne remplace jamais un boost plus fort. Elle reprend la force du Revenu universel, déjà équilibrée. Rien d'autre : pas d'échange d'objets, pas d'attente automatique.

### 17.6 Bots

- **Même niveau dans les deux camps** : difficulté, personnalité et objets ne dépendent pas du camp.
- Un bot ne vise, ne bloque et ne piège volontairement que des adversaires. Il n'esquive ni les tirs, ni les pièges, ni les zones alliés. Il évite toujours de rentrer dans un allié.
- Fonctions à filtrer dans `BotDriver.ts` et `powerTactics.ts` : cibles dans le cône, poursuivant, menace de tir, Ippon, voisins, piège devant, retombée du Pavé.
- Censure et objets contre la tête de course : les tests « un humain mène » ou « un humain est juste devant » deviennent « un **adversaire** mène » ou « est juste devant ». Sinon, les alliés d'un joueur seul n'utiliseraient jamais la Censure alors que les adversaires le feraient.
- Bot allié en Coalition Boost : il préfère attendre un allié à moins de 15 m, `TEAM_BOT_COALITION_WAIT` = 3 s au plus.
- **Élastique (§6.4) inchangé et aveugle aux camps** : il règle la distance aux humains, pas le score. Il ne lit jamais les points.

### 17.7 Écrans et textes

**Menu** : entrée « Coalitions » dans les modes de jeu. Aide : « 4 contre 4 : chaque place compte. » Parcours : pilote → circuit et difficulté.

**Choix du pilote** : chevron et nom du camp sur chaque carte ; « Sans boussole » pour les autres. Pour un pilote libre, sélecteur sous la fiche : `‹ Gauche` · `Peu importe` · `Droite ›`, utilisable au clavier, à la manette et au toucher.

**HUD**

| Élément | Règle |
|---|---|
| Bandeau de score | En haut au centre, sous les messages : `‹ GAUCHE 21 – 18 DROITE ›`. Score **si la course s'arrêtait maintenant**, mis à jour au plus toutes les `TEAM_SCORE_REFRESH` = 0,25 s. Le camp du joueur est souligné |
| Position | Inchangée, avec les points de la place : « 3e · 6 pts » |
| Mini-classement | Chevron et couleur du camp devant chaque nom |
| Minimap | Médaillon à halo et chevron du camp. J1 et J2 gardent leur halo jaune ou cyan, avec le chevron en plus |
| Étiquettes | Chevron du camp puis nom en blanc. En ligne aussi : les couleurs personnelles (dont un rose) ne servent pas dans ce mode, sauf jaune et cyan pour les joueurs du poste |

Le bandeau passe sur une ligne courte `‹ 21 – 18 ›` sur téléphone et en écran partagé. Il ne recouvre ni les pouvoirs ni le bouton du son.

**Messages** (les mêmes phrases pour les deux camps, `{camp}` = « Rive gauche » ou « Rive droite »)

| Moment | Texte |
|---|---|
| Départ | « Vous roulez pour {camp}. » |
| Changement de tête | « {camp} prend la majorité ! » |
| Dernier tour, écart de 1 à 3 points | « Scrutin serré ! » |
| Coalition partagée reçue | « Accord de coalition ! » |
| Arrivée du joueur, course en cours | « Vote enregistré : {n} pts. On attend les autres bulletins. » |
| Victoire | « Majorité pour {camp} ! » |
| Sous-titre, écart de 1 à 3 | « On recompte ? C'est tout compté. » |
| Sous-titre, écart de 4 à 9 | « Une coalition qui tient la route. » |
| Sous-titre, écart de 10 ou plus | « Pas besoin de second tour. » |
| Pour le camp du joueur s'il perd | « Place à l'opposition constructive. » |

« Changement de tête » s'affiche seulement si l'avance tient `TEAM_LEAD_HOLD` = 1,5 s, et au plus une fois toutes les `TEAM_LEAD_MSG_GAP` = 12 s ; jamais avant `TEAM_LEAD_MSG_START` = 10 s de course.

**Arrivée et podium**
- Le score est officiel quand le classement est figé (`finalize()`). Avant : « Dépouillement en cours… », sans vainqueur.
- Tableau : titre de victoire, les 4 portraits du camp gagnant côte à côte et à la même taille, puis deux colonnes (gauche à gauche, droite à droite). Chaque ligne : place, pilote, temps, points ; total en bas. Confettis à la couleur du camp gagnant.
- Pas de cérémonie 3D en v1.
- Boutons : « Nouveau scrutin » (même circuit, mêmes pilotes humains, **mêmes camps**, bots et graine retirés au sort), « Changer de pilote », « Menu ».
- « Rejouer » de l'écran titre retient le mode et le choix de camp, y compris « Peu importe », qui est alors tiré de nouveau.

### 17.8 À deux sur un écran et en ligne

**À deux sur un écran**
- Chacun choisit son pilote, puis son camp s'il est libre. Alliés ou adversaires, tout est permis. L'écran l'annonce : « Même camp : vous voilà alliés. » ou « Camps opposés : débat en direct. »
- Deux « Peu importe » donnent des camps opposés (règle 2 de composition).
- Un seul bandeau de score, au centre de l'écran, pour les deux vues.

**Salon en ligne**

| Sujet | Règle |
|---|---|
| Mode | L'hôte choisit « Course » ou « Coalitions ». En Coalitions, les bots sont **obligatoires** : la case est cochée et grisée |
| Affichage | Deux colonnes, gauche et droite, et une ligne « Peu importe » |
| Limite | 4 humains au plus par camp. Camp plein : ses pilotes et son bouton sont grisés, « Rive complète ». L'hôte arbitre, premier arrivé, premier servi |
| Équilibrage | Les « Peu importe » sont répartis au lancement (§17.1). Comme il y a 8 places et 4 par camp, une solution existe toujours |
| Passage en Coalitions avec un camp à plus de 4 | On garde les 4 premiers arrivés. Parmi les suivants, un pilote libre passe en « Peu importe » ; un pilote à camp imposé reçoit un pilote libre non pris (12 disponibles) en « Peu importe », et « Prêt » est décoché. Message : « Rive complète : on vous a trouvé un pilote sans boussole. » |
| Deux joueurs sur un poste | Deux places, deux choix de camp indépendants |
| Départ dans le salon | Sa place se libère ; personne n'est déplacé |
| Départ en course | Le stagiaire (§12.2.4) garde le kart, **le camp** et la place ; ses points comptent |
| Départ de l'hôte | La course continue avec un nouvel hôte, camps et score gardés. Poste isolé : arrêt, score marqué « provisoire », **aucun camp déclaré vainqueur** |
| Retour au salon et « Relancer une course » | Mode et choix de camp conservés |

**Protocole** : `NET_PROTOCOL_VERSION` = 13 (la 9 est prise par Tondelier et Joly).

| Donnée | Ajout |
|---|---|
| `LobbySettings` | `mode: 'race' \| 'teams'` |
| `LobbyPlayer`, `SeatDuo`, `hello` | `team: 'gauche' \| 'droite' \| 'auto'` |
| Message client → hôte | `{ t: 'team', team, s }`, où `s` = 0 pour J1 et 1 pour J2 du poste. L'hôte refuse un camp plein ou contraire au pilote |
| `start` | `mode` ; `teams` : 8 camps par **id global** ; `botChars` : pilotes des bots, passés à `opponentIds` |
| Snapshots | **Aucun ajout** : le camp ne change pas pendant la course |

L'hôte compose les camps et les envoie : un invité ne les recalcule pas, car les déblocages (Bardella) diffèrent selon les postes. L'invité convertit `teams` vers ses ids locaux, puis calcule le score à partir des rangs reçus. Une valeur inconnue est lue comme `'race'` ou `'auto'`.

### 17.9 Records et fantômes

Ce mode **n'écrit aucun record** (tour, course, coupe) et n'enregistre ni n'affiche aucun fantôme : les aides entre alliés fausseraient les temps. Les pièces suivent la règle de la course simple.

### 17.10 Hors de la première version

Grand Prix ou Bataille par équipes, podium 3D d'équipe, échange d'objets, ordres aux alliés, messages d'équipe, équipes inégales ou à plus de deux camps, camp changé en course, noms de camp personnalisés, statistiques par camp, mode affiché dans la liste des salons publics.

### 17.11 Tests d'acceptation

| # | Test | Tâche |
|---|---|---|
| 1 | Chaque pilote a un camp, au moins 8 à gauche et 8 à droite sans compter Bardella ; un pilote de l'Atelier est « Sans boussole » | A |
| 2 | 1 000 graines × chaque pilote et chaque choix de camp : toujours 4 contre 4, sans doublon ; un pilote à camp imposé n'est jamais dans l'autre. Même essai avec 4 humains dans un camp | A |
| 3 | Grille A B B A A B B A ; le joueur seul part 8e | A |
| 4 | Les 70 répartitions possibles des places : total 39, jamais d'égalité ; {1, 6, 7, 8} perd 16 – 23 | A |
| 5 | Chaque ligne des tableaux du §17.4 : aucun effet sur un allié, effet normal sur un adversaire, protection de l'allié non consommée, aucune charge de signature | A |
| 6 | Téléguidé, Censure, Référendum, Ippon, Coucou et Courbe ne choisissent jamais un allié, même s'il est premier ou plus proche | A |
| 7 | Choc entre alliés : karts séparés, vitesses inchangées ; choc entre adversaires : comme avant | A |
| 8 | 100 courses où un bot conduit aussi le kart du joueur, circuits variés : chaque camp gagne entre 35 et 65 fois. Sinon, chercher un biais de grille ou de ciblage avant de toucher aux stats | A |
| 9 | Après une course : aucun record ni fantôme écrit ; « Nouveau scrutin » garde les camps ; « Rejouer » retrouve le mode | A |
| 10 | Course simple, Grand Prix, Bataille et contre-la-montre : tests existants verts, comportement inchangé | A, B, C |
| 11 | Captures de la course et de la minimap en vision normale, dans les trois daltonismes simulés et en gris : le camp de chaque kart visible est reconnaissable | B |
| 12 | Paris et Lyon nuit à 8 karts : +2 draw calls au plus et moins de 150 au total | B |
| 13 | À deux, alliés puis adversaires : bons camps, bonnes places de grille, bandeau lisible, rien de recouvert en 1280×720 | B |
| 14 | Aspiration : pleine en 1,0 s derrière un allié, 1,5 s derrière un adversaire. Coalition partagée : l'allié à 14 m la reçoit, l'allié à 16 m et l'adversaire non | B |
| 15 | Le message de changement de tête ne s'affiche pas si l'avance dure moins de 1,5 s | B |
| 16 | En ligne à 2 postes : mêmes camps, mêmes bots et même score final sur les deux ; un pilote libre peut changer de camp ; un 5e joueur est refusé dans un camp plein | C |
| 17 | Départ d'un joueur en course : le stagiaire garde le camp et ses points comptent. Départ de l'hôte : aucun vainqueur | C |
| 18 | Passage en Coalitions avec 6 pilotes de gauche : 4 restent, 2 reçoivent un pilote libre et un message | C |
| 19 | Deux versions de protocole différentes : message clair, pas de course lancée | C |

### 17.12 Découpage

| Tâche | Contenu | Livrable |
|---|---|---|
| **A. Règles, seul** | Camps, composition, grille, points, règle entre alliés, filtres des bots, entrée de menu, choix du camp, bandeau de score simple, chevrons dans le classement, tableau final, aucun record | Mode complet jouable seul |
| **B. Lisibilité et à deux** | Marques sur les karts, minimap, étiquettes, messages, portraits et confettis, deux entraides, écran partagé, contrôle daltonien | Mode lisible et jouable à deux |
| **C. En ligne** | Salon, limites, équilibrage, protocole, départs, règle entre alliés chez l'invité (`remote`, prédiction des chocs) | Mode jouable en ligne |

Ordre : A, puis B, puis C. B et C ne dépendent que de A. Tant qu'une tâche n'est pas livrée, le mode n'est pas proposé là où il manque : ni à deux avant B, ni en ligne avant C. Dans A, les contrats de `src/core/types.ts` passent en premier, puis les objets et bots (`agent-ai-gameplay`) et le reste (`agent-engine-dev`).

### 17.13 Écarts retenus à l'étape A (2026-12-23)

1. Bandeau de score **au-dessus** des messages courts, sous le nom de l'objet : plus bas, il entrerait dans la zone de vision protégée.
2. Valider un pilote « Sans boussole » ouvre l'étape « Choisis ton camp », sauf si un camp a déjà été choisi.
3. « Revoir l'arrivée » est conservé dans le tableau final.
4. Sous-titres : `TEAM_GAP_CLOSE` = 3 et `TEAM_GAP_WIDE` = 10.
5. La Tirade de Villepin épargne aussi ses propres objets dans ce mode.
6. Banc de 100 courses (150cc, 13 circuits) : gauche 44, droite 56 ; aucune touche entre alliés.

### 17.14 Écarts retenus à l'étape B (2026-12-23)

1. Les marques des deux camps passent par **un seul lot de dessin** (1 draw call mesuré). Le liseré au sol a une pointe du côté du camp ; un kart estompé perd ses plaques mais garde son liseré.
2. `TEAM_MSG_TIME` = 1,8 s : durée des messages de camp.
3. « Scrutin serré ! » s'affiche au début du dernier tour, jamais dans une course d'un tour. Un changement de majorité retardé par le délai de 12 s n'est annoncé que s'il est encore vrai.
4. Le message de départ est une note sous les feux ; « vote enregistré » passe ensuite dans le tableau.
5. À deux, des pastilles J1 et J2 remplacent le soulignement du bandeau ; si un seul joueur perd, sa phrase est précédée de « J1 : » ou « J2 : ».
6. Un bot attend un allié 3 s au plus avant d'utiliser le Coalition Boost, comptées depuis qu'il a l'objet.
7. Protanopie : contraste des deux couleurs 1,38 seulement ; le chevron et la pointe du liseré portent l'information.

### 17.15 Écarts retenus à l'étape C (2026-12-23)

Protocole : `NET_PROTOCOL_VERSION` = 13.

1. Rien à décocher au passage en Coalitions : « Prêt » n'existe plus dans le salon.
2. Le message `results` porte aussi le **rang** de chaque kart. L'invité fige ces rangs dès réception : un instantané plus ancien, arrivé après, ne peut plus changer le score ni le vainqueur.
3. Un pilote libre renvoyé en « Peu importe » garde son pilote et lit « Rive complète : vous passez en « Peu importe ». » La phrase du §17.8 est réservée à celui dont le pilote change.
4. Un joueur qui arrive avec un pilote d'un camp déjà plein reçoit lui aussi un pilote sans boussole, avec le même message.
5. La case des bots est cochée et grisée en Coalitions ; le choix de l'hôte revient s'il repasse en « Course ».
6. `teams` et `botChars` ne sont envoyés que dans ce mode. S'ils sont incohérents (pas 4 contre 4, pilote inconnu), l'invité lit le départ comme une course normale.
7. Départ de l'hôte en course : un invité prend sa suite (§12.2). Poste isolé seulement : retour à l'accueil avec « Liaison perdue avec la partie », le score provisoire et « aucun camp n'est déclaré vainqueur », sans tableau. Si la course était finie, le résultat déjà affiché n'est pas démenti.
8. Couleurs des joueurs : jaune et cyan pour ceux du poste, blanc pour les autres humains. Le tableau final ne surligne que les joueurs du poste ; pour les autres, nom de famille et pseudo.
9. « Même camp » et « Camps opposés » ne s'affichent pas dans le salon : les deux colonnes le montrent.
10. Les avis du salon passent par un bandeau de 8 s, aussi en course normale.

## 18. Mode Relais (2026-12-23)

Règles, textes, cas limites et critères : `docs/mode-relais.md`, qui fait foi. En bref : 8 équipes de deux pilotes, un seul kart par équipe, 4 tours (ou 2) ; le pilote change à chaque passage de la ligne. Un appui sur la touche Objet entre 0,45 s avant la ligne et 0,20 s après donne un turbo de 1,0 s (×1,35). Seul, ou à deux sur le même kart en plein écran : l'un conduit, l'autre lance l'objet et le pouvoir, et prend le témoin. Hors ligne seulement.

Constantes : `RELAIS_*` dans `src/physics/tuning.ts`. Règles pures : `src/core/relais.ts`. Duos : `src/data/relaisDuos.ts`. Textes : `src/ui/relaisTexts.ts`.

Choix faits à la réalisation :

1. Les 16 modèles, étiquettes et bulles sont construits au chargement (`src/render/RelaisCast.ts`) ; au passage, on échange des références et la visibilité.
2. L'annonce ne dépend que du temps estimé avant la ligne ; la jauge ne s'ouvre que si toutes les portes du tour sont passées.
3. La protection de 49.3 Turbo et de la Traversée du Delaware suit le pouvoir lancé, même si le pilote change pendant qu'il agit.
4. « Revoir » est masqué : l'enregistrement ne sait pas qui conduisait. Le mode photo reste disponible.
5. Sur téléphone, « Relais à deux » est masqué : il faut deux claviers ou deux manettes.

---

## 19. Mode Conjugaison (2026-12-23)

Règles, textes, cas limites et critères : `docs/mode-conjugaison.md`, qui fait foi. En bref : une course normale contre 7 bots, sans objets, ni pouvoirs, ni jauge. Une question s'affiche en haut ; on roule sous le panneau de son choix. Bonne réponse : turbo, plus long dès trois de suite. Mauvaise réponse : petit coup de frein et bonne forme affichée. Quatre niveaux, CE2 en 50cc par défaut. Un joueur, hors ligne.

Constantes : `CONJ_*` dans `src/physics/tuning.ts`. Langue, portiques, bandeau et bilan : `src/conjugaison/`. Textes : `src/i18n/<langue>/conjugaison.ts` ; les questions restent en français partout.

Choix faits à la réalisation :

1. Le résultat remplace la question dans le même bandeau : aucun message au milieu de la route. Seuls « GO ! » et l'arrivée s'affichent encore, sous le bandeau.
2. Pendant la course, ni répliques, ni bulles, ni bandeau d'info, ni annonces (sauf l'alerte de sens inverse). Les noms des rivaux disparaissent tant qu'une question ou son résultat est affiché.
3. « Lire la question à voix haute » n'est proposé que si l'appareil a une voix française. La voix ne dit jamais les réponses et suit le volume des voix.
4. Records : un par niveau (meilleur pourcentage, meilleure série), à partir de 6 questions (`CONJ_RECORD_MIN_QUESTIONS`), sous la clé `elysee-kart.conjugaison` avec les réglages du mode.
5. « Revoir » est masqué : l'enregistrement ne garde pas les réponses affichées.

---

## 20. Route sans barrière : règle de chute (2026-12-24)

Règles détaillées : `docs/circuit-tres-dur.md` §4. Elles ne s'appliquent qu'aux circuits dont `TrackData.fall` existe ; ailleurs, rien ne change. Hors ligne seulement pour l'instant.

- **Chute définitive** à 1,2 m sous le bord (hauteur de la ligne centrale), ou dès que le kart est au-dessus du vide à plus de `wallHalfWidth` du centre. Aucun mur invisible au-dessus du vide.
- **Strict** (défaut en 100cc, 150cc et Élysée) : retour 6 m après la ligne, tour en cours à refaire, tours finis acquis, chrono continu. Après 3 retours au départ (1 pour un bot), ou si un autre a poussé le kart, retour au dernier drapeau.
- **Doux** (défaut en 50cc) : toujours le dernier drapeau. Le choix est mémorisé par cylindrée (`elysee-kart.fall`).
- **Drapeau** : validé en roulant dessus, au sol, toutes les portes précédentes franchies. Remis à zéro à chaque tour.
- **« Se replacer »** : au-dessus du vide, c'est une chute ; sur la route, dernier drapeau derrière le kart, sans rien perdre d'autre que du temps.
- **Contre-la-montre** : toujours strict, sans limite.
- **Fin** : la course se ferme 120 s après le dernier bot (sans bot : après le premier joueur) ; compte à rebours sous le chrono.
- **Image** : une seule montée puis une seule descente de voile gris-bleu, par vue ; kart protégé à opacité fixe. Aucun clignotement.

| Constante (`src/physics/tuning.ts`) | Valeur | Rôle |
|---|---:|---|
| `FALL_COMMIT_DEPTH` | 1,2 m | Chute définitive |
| `FALL_VEIL_DEPTH` | 2,5 m | Début du voile ; descente maximale de la caméra |
| `FALL_SEEN_TIME` | 0,7 s | Chute visible au plus |
| `FALL_VEIL_IN` / `FALL_VEIL_OUT` | 0,25 / 0,5 s | Montée et descente du voile |
| `FALL_FLAG_HELP_TIME` | 3 s | Message du premier drapeau de la course : il dit à quoi sert un drapeau selon le réglage « En cas de chute » ; les suivants gardent le message court |
| `FALL_RETURN_TIME` / `FALL_FLAG_TIME` | 2,5 / 1,8 s | De la chute au retour des commandes : départ, drapeau |
| `FALL_PROTECT_TIME` | 3 s | Ni choc ni objet subi après le retour |
| `FALL_GHOST_OPACITY` | 0,6 | Kart protégé |
| `FALL_START_OFFSET` | 6 m | Place après la ligne |
| `FALL_LANES`, `FALL_LANE_MARGIN` | ±1,5 et ±4,5 m ; 3 m | Files de dépose, et distance au bord gardée |
| `FALL_FLAG_ZONE` | 12 m | Longueur où un drapeau se valide |
| `FALL_BLAME_TIME` | 1,5 s | Chute provoquée par un autre |
| `FALL_STRICT_MAX` / `FALL_STRICT_MAX_BOT` | 3 / 1 | Retours au départ : joueur, bot |
| `FALL_COINS_LOST` | 3 | Pièces perdues au plus |
| `FALL_RACE_CLOSE`, `FALL_CLOSE_WARNING` | 120 s, 30 s | Fermeture, compte à rebours |
| `NARROW_HALF_WIDTH` | 4,5 m | Route étroite |
| `NARROW_BUMP_MULT` | 0,5 | Poussée latérale des chocs dans l'étroit |

Code : `src/core/falls.ts` (décisions), `src/physics/Kart.ts` (chute et dépose), `src/core/fallMode.ts` (réglage), `src/core/fallView.ts` et `src/ui/FallHud.ts` (affichage). Un circuit peut aussi limiter ses objets (`allowedItems`) et couper les signatures (`signatures: false`).
