# Raccourcis signalés : gains mesurés et turbos

Demande du PO (2026-12-21) : « sur toutes les maps, mets des turbos dans les passages secrets qui ne
raccourcissent pas beaucoup ». Paris est traité à part. Marseille et Monistrol ont reçu un turbo le 2026-12-22
(section dédiée plus bas).

## Méthode de mesure

Le test `tests/unit/track-shortcut-turbos.test.ts` s'appuie sur le helper `tests/unit/helpers/shortcutGain.ts`.

- Kart **150cc** (`Kart`, `difficulty: '150cc'`), pas fixe `FIXED_DT`, sans drift (donc sans mini-turbo), sans objet.
- Fenêtre de mesure : départ arrêté 80 m avant l'embouchure d'entrée, arrivée 70 m après la sortie. Les
  deux côtés partent dans les mêmes conditions.
- Deux pilotes simulés : `drivePath` (poursuite pure, plein gaz) et `pilot` (poursuite pure, plus freinage
  selon la courbure à venir, sur un tracé lissé). On garde le **meilleur** temps de chaque côté.
- Piste principale : meilleur temps sur 5 lignes parallèles (−6, −3, 0, +3, +6 m).
- Raccourci : tracé conseillé (`ShortcutInfo.path`), rejoint de deux façons, et on garde la meilleure.
  Soit en prolongeant l'axe du passage, soit par un glissement latéral vers l'embouchure (utile pour les
  embouchures perpendiculaires, comme à Lille). Pour que la mesure compte, la passe doit se faire sans mur
  ni respawn, et les portes de checkpoint doivent être franchies dans l'ordre (logique du `RaceManager`).
- **Gain = temps principal − temps raccourci.** Fourchette visée : 1,0 à 1,8 s. Un raccourci ne doit
  jamais être dominant : au-delà de 2 s, c'est à signaler.

Cette mesure remplace les deux bancs précédents. `shortcutPilot` comparait au centre de la piste
seulement, ce qui donnait 0,96 s pour Lille. `shortcutDrive` prolongeait l'axe du passage, ce qui donnait
−1,76 s pour Lille, car l'embouchure y est perpendiculaire. Les anciens tests restent en place avec leur
fourchette de 0,8 à 2 s.

## Résultats (150cc, ligne idéale sans drift)

| Circuit | Raccourci | Route contournée | Tracé | Gain **avant** | Pads ajoutés | Gain **après** | Miroir / variante |
|---|---|---|---|---|---|---|---|
| Essai | Chemin de l'épingle | 138 m | 53 m | 1,73 s | — | 1,73 s | miroir 1,73 |
| Lyon | Traboule Saint-Jean | 81 m | 60 m | **0,87 s** (une rangée de dalles déjà présente) | +1 rangée de dalles à chevrons à l'entrée (u = 0,15·L, 6 m, toute la largeur) | **1,24 s** | miroir 1,24 · nuit 1,24 |
| Hambourg | Allée des conteneurs | 162 m | 110 m | 1,52 s | — | 1,52 s | miroir 1,52 · pluie 1,54 |
| Lille | Douves de la Citadelle | 230 m | 173 m | **0,80 s** | 1 pad (8 × 4 m) en sortie du pied du bastion (u = 92 m) | **1,29 s** | miroir 1,29 |
| Rome | Forum de Trajan | 126 m | 86 m | **0,83 s** | 1 pad (8 × 4 m) en sortie du tour de la colonne (24 m avant la brèche de sortie, v = −0,8) | **1,31 s** | miroir 1,31 |
| Berlin | Passage du Checkpoint | 181 m | 125 m | 1,51 s | — | 1,51 s | miroir 1,51 |
| Marseille | Escaliers du Panier | 164 m | 87 m | 1,68 s | 1 pad (10 × 4 m) au dernier tiers des escaliers (u = 61 m) | **2,40 s** (au-dessus de 2 s, voir plus bas) | miroir 2,40 |
| Monistrol | Lit du ruisseau | 170 m | 93 m | 1,02 s | 1 pad (8 × 4 m) à mi-parcours, entre les deux rochers (u = 44 m) | **1,59 s** | miroir 1,59 |
| Bruxelles | Galeries royales Saint-Hubert | 197 m | 126 m | 1,37 s | — | 1,37 s | miroir 1,37 |
| Londres | Mews Shortcut | 181 m | 125 m | 1,51 s | — | 1,51 s | miroir 1,51 |
| Venise | Calle stretta | 199 m | 134 m | 1,36 s | — | 1,36 s | miroir 1,36 |
| Saint-Quentin | Allée du parking | 117 m | 97 m | 1,40 s | — | 1,40 s | miroir 1,40 |
| Sainte-Foy-lès-Lyon | Passage du chantier | — | — | 1,56 s | — | 1,56 s | miroir 1,56 |
| Sainte-Foy-lès-Lyon | Chemin du bois | 658 m | 454 m | 1,07 s | — | 1,07 s | discret (`discreetShortcut`, sans indices communs, `botChance` 0,2) ; miroir 1,07 ; neuf éboulis solides à slalomer |

Aucun raccourci ne dépasse 2 s sans drift, sauf Marseille (2,40 s, choix expliqué ci-dessous). Lille a d'abord été essayé avec 2 pads (u = 28 m et 92 m), ce qui donnait
1,78 s : trop près du plafond, donc on n'en a gardé qu'un.

## Marseille et Monistrol : turbos pour les experts (2026-12-22)

Ces deux raccourcis gagnaient du temps sans drift, mais en faisaient perdre à un expert qui enchaîne les
mini-turbos sur la route. Cibles : gain réel Élysée (banc A/B) de +0,2 à +0,8 s, et au plus 2,0 s sans drift.

| Circuit | Sans drift avant → après | Expert Élysée avant → après | Cibles |
|---|---|---|---|
| Marseille | 1,68 → **2,40 s** | −0,52 → **+0,21 s** | expert tenue, plafond sans drift dépassé de 0,40 s |
| Monistrol | 1,02 → **1,59 s** | −0,13 → **+0,53 s** | les deux tenues |

À Marseille, les deux cibles sont incompatibles avec des pads seuls : l'écart entre les deux mesures est de
2,2 s sans pad, et un pad les fait monter presque autant l'une que l'autre. Configurations essayées :

| Pads à Marseille | Sans drift | Expert |
|---|---|---|
| 1 pad de 8 m, u = 20 | 2,18 s | −0,03 s |
| 1 pad de 8 m, u = 60 | 2,27 s | +0,12 s |
| 1 pad de 8 m, u = 68 | 2,38 s | +0,18 s |
| **1 pad de 10 m, u = 61 (retenu)** | **2,40 s** | **+0,21 s** |
| 2 pads de 8 m, u = 4 et 16 | 2,42 s | +0,21 s |
| 2 pads de 8 m, u = 48 et 64 | 2,65 s | +0,45 s |

On a retenu le plus petit dépassement qui atteint +0,2 s pour l'expert. Le plafond du test passe à 2,5 s pour
Marseille seulement.

Rendu : les nez de marche (Marseille) et le ruban d'eau (Monistrol) sont dessinés plus haut que les pads
standards. Le pad y est donc relevé de 6 et 5 cm, visuellement seulement. La surface `'boost'` est prioritaire
sur `'cobbles'` et `'water'`. Captures : `docs/screenshots/marseille-raccourci-turbo.png` et
`docs/screenshots/monistrol-raccourci-turbo.png`.

## Implémentation

- `src/track/shortcutPads.ts` : un pad se décrit dans le repère local du passage (u le long de l'axe,
  v latéral). Dans le passage, la requête de sol renvoie la surface `'boost'` (grip 1, vmax ×1). Le kart
  la traite comme un pad de la piste (`BOOST_PAD_DURATION`, `BOOST_PAD_MULT`). Les quads sont **ajoutés
  à la géométrie du maillage `boostPads`** du TrackBuilder, avec le même matériau à chevrons et les mêmes
  UV. Résultat : **0 draw call de plus**.
- Couloir commun `installShortcutCorridor` (`src/track/shortcutHints.ts`) : nouvelle option `pads`
  (utilisée par Lille, Marseille et Monistrol, disponible pour tous les couloirs). `corridor.pointAt(u, v)` est exposé.
- Lyon (traboule) : `TRABOULE.entryPadU` dans `props/lyon/layout.ts`. Les dalles d'entrée sont dessinées
  dans le lot des lumières, comme la rangée v0.3 (0 draw call).
- Rome (Forum) : `ROME_FORUM_CUT_PADS` et `forumCutPads(cut)` dans `cities/rome.ts`.
- Variantes : le miroir est générique (symétrie du `root` et de la requête de sol), et les pads suivent.
  Lyon de nuit et Hambourg sous la pluie construisent la même géométrie de passage.

## Budget de rendu (e2e `all-tracks`, 8 karts, preset high, 2026-12-21)

Draw calls max : essai 126 / miroir 121 · Lyon 129 / 135 / nuit 139 · Hambourg 130 / 128 / pluie 129 ·
Lille 128 / 128 · Rome 138 / 133 · Berlin 120 / 123 · Marseille 134 / 128 et Monistrol 131 / 134 (2026-12-22) · Bruxelles 125 / 122 ·
Londres 129 / 121 · Venise 140 / 128. Tous sous 150, avec 0 erreur console et environ 59 FPS de moyenne.

## Bots

Refonte 2026-12-21 (`agent-ai-gameplay`) : avant, le modèle `shortcutGain` jugeait tous les raccourcis non
rentables pour un bot Élysée (sauf l'essai), et les bots ne les prenaient jamais. Trois causes : les pads de
boost comptés ×1 ; un cap d'approche calculé sur des points confondus (`atan2(0, 0)`, plein sud) qui faisait
partir le kart à ≈ 4 m/s ; et une approche en zigzag (de la ligne de course à l'embouchure en 20 m) jugée comme
une épingle.

### Route suivie par un bot (`src/ai/shortcutPaths.ts`, `BotShortcut.route`)

Ligne de course jusqu'à 40 m avant l'entrée, glissement latéral progressif (smoothstep sur 30 m) vers
l'embouchure. Le raccord se fait dans l'axe du passage (prolongé de 8 m) quand ce point est sur la chaussée,
sinon au latéral de l'embouchure borné à la route (embouchures perpendiculaires, comme à Lille). Ensuite le
tracé conseillé, puis un retour symétrique sur la ligne de course jusqu'à 40 m après la sortie. La polyligne est
lissée comme la roule un kart. Le bot la suit en poursuite pure, avec une vitesse plafonnée par la courbure. Il
ne lance pas de drift sur la route ni pendant les 0,5 s qui suivent. Résultat : plus de mur à l'embouchure de
Marseille ni de sortie dans l'herbe à Lille ou Monistrol.

### Modèle de temps (`estimateShortcut`, `shortcutGain`)

Intégration à pas fixe (1/60 s) des règles de `Kart` :

- vmax × `speedMult` de la surface ; hors-piste × `OFFROAD_SPEED_MULT`, plus la décélération de survitesse ;
- **pad** : boost `BOOST_PAD_DURATION` à vmax × `BOOST_PAD_MULT` (× `OFFROAD_BOOST_MULT` hors piste), montée à
  `BOOST_ACCEL` ;
- moteur a·(1 − (v/vmax)²) et lacet dépendant de la vitesse (de `TURN_RATE_LOW` à l'arrêt à `TURN_RATE_HIGH`
  à vmax), avec freinage anticipé ;
- pour un bot qui drifte : drift dans les virages assez marqués (lacet requis ≥ 0,45 rad/s, cap cumulé ≥
  `driftMinHeading`) et mini-turbo du niveau visé à la sortie ; rythme `pace` du niveau ; pads visés (`seekPads`).
  La route du raccourci est roulée sans drift, avec un crédit de 0,35 s : la poursuite à lookahead coupe les
  raccords mieux que le plafond de courbure (biais mesuré sur le banc A/B).

Aucune constante par circuit : tout vient du tracé conseillé et de `sampleGround`. Un circuit refondu (Paris,
Repas…) est donc réévalué automatiquement.

**Recalage** (`tests/unit/ai-shortcuts.test.ts`) : kart 150cc sans drift, mêmes lignes que la mesure de
référence. L'écart est au plus de 0,23 s sur les 13 circuits et toutes leurs variantes (test : ≤ 0,4 s).

| Circuit | Mesuré | Estimé | Élysée **avant** (ancien modèle) | Élysée décision **après** | Élysée banc A/B réel | 150cc décision | 100cc décision |
|---|---|---|---|---|---|---|---|
| Essai | 1,73 | 1,80 | +0,5 | +0,95 | +0,76 | +0,83 | +0,88 |
| Lyon (miroir, nuit identiques) | 1,24 | 1,47 | −1,8 | +0,88 | +1,03 | +1,53 | +1,43 |
| Hambourg (pluie 1,54 / 1,47) | 1,52 | 1,47 | −0,5 | +0,78 | +0,40 | +0,83 | +0,95 |
| Monistrol (turbo, 2026-12-22) | 1,59 | 1,47 | — | +0,63 | +0,53 | +0,55 | +0,87 |
| Lille | 1,29 | 1,18 | −1,1 | −0,28 | +0,24 | +0,37 | +1,07 |
| Paris (grève 1,17 / 1,15) | 1,15 | 1,15 | ≈ −0,87 | +0,97 | +0,59 | +1,07 | +1,10 |
| Rome | 1,31 | 1,45 | −0,6 | +0,53 | +0,37 | +0,62 | +0,68 |
| Berlin | 1,51 | 1,50 | −1,4 | +0,57 | +0,56 | +0,55 | +0,65 |
| Marseille (turbo, 2026-12-22) | 2,40 | 2,22 | −1,2 | +0,23 | +0,21 | −0,10 | −0,12 |
| Bruxelles | 1,37 | 1,28 | −1,25 | +0,23 | +0,32 | −0,23 | +0,85 |
| Londres | 1,51 | 1,50 | −1,4 | +0,53 | +0,16 | +0,53 | +0,63 |
| Venise | 1,36 | 1,23 | −1,1 | −0,28 | +0,59 | −0,40 | +1,28 |
| Repas présidentiel (vol plané, 2026-12-22) | 1,12 | 1,10 | — | +0,95 | +1,19 | +1,25 | +1,15 |

« Mesuré » et « Estimé » : 150cc sans drift. Ces valeurs sont identiques en miroir. « Décision » : gain estimé
par un bot de ce niveau, de 70 m avant l'entrée à 70 m après la sortie, avec ses mini-turbos sur la ligne
principale. « Banc A/B » : un vrai bot Élysée, raccourci forcé contre raccourci interdit, départ 150 m avant
l'entrée. L'écart moyen entre ce banc et le modèle sur la même fenêtre est de 0,27 s ; le pire cas est Venise,
à 0,9 s, parce que le modèle surestime les mini-turbos sur la ligne principale.

Lecture : un bot Élysée qui enchaîne les mini-turbos violets gagne bien moins qu'un pilote sans drift. Depuis
l'ajout des turbos, Marseille et Monistrol lui font gagner du temps. À Marseille, le passage reste jugé non
rentable en 150cc et en 100cc. À Lille et à
Venise, le gain réel est positif mais faible, et le modèle le juge légèrement négatif. Les raccourcis restent
« rentables surtout en boost » (DESIGN §7) : avec un Coalition Boost en poche, le bot ajoute 0,5 s à
l'estimation et garde l'objet pour la partie « tracé ».

### Politique de prise (`BotDriver.decideShortcut`, constantes `AI_SHORTCUT_*` de `aiTuning.ts`)

Une décision par passage, 70 m avant l'entrée. Le bot prend le raccourci si :

1. il est rentable pour lui (décision > `AI_SHORTCUT_MIN_GAIN` = 0,1 s) ;
2. il ne lève pas le pied (effort de peloton ≥ −0,1). Un lièvre ou un poursuivant bridé ne s'en sert pas pour
   fuir l'humain. La prise est aussi annulée si l'effort passe sous ce seuil avant la bascule ;
3. il ne garde pas en défense un piège qu'il posera sur la ligne principale (Tract, Promesse) ;
4. il est bien placé : en contrôle, au sol, à ≥ 60 % de vmax, assez près de sa ligne pour rejoindre la route,
   et la décision ne tombe pas plus de 10 m après le début de la route (cas d'un respawn) ;
5. la porte n'est pas encombrée : aucun piège ni kart lent (< 50 % de sa vitesse) sur les 20 premiers mètres
   du tracé (rayon 4 m). Cette condition est revérifiée jusqu'à la bascule ;
6. le tirage passe : `shortcutChance` du niveau × (1 + 0,4 × (agressivité − prudence)), plafonné à 0,97. Le
   tirage utilise un flux aléatoire séparé, pour ne pas décaler le bruit de pilotage.

Chances de base : 50cc 0 · 100cc 0,12 · 150cc 0,4 · Élysée 0,85. Écart selon la personnalité : de Merkel
(−0,5) à Mélenchon (+0,7), soit ×0,8 à ×1,28.

**Taux de prise mesurés** (16 pilotes × graines distinctes, sur les circuits où le raccourci est rentable pour
le niveau) :

| Niveau | Circuits rentables | Taux |
|---|---|---|
| Élysée | essai, Lyon, Hambourg, Monistrol, Paris, Rome, Berlin, Marseille, Bruxelles, Londres, Repas (11/13) | 84 % (108/128) |
| 150cc | essai, Lyon, Hambourg, Monistrol, Lille, Paris, Rome, Berlin, Londres, Repas | 41 % (78/192) |
| 100cc | tous sauf Marseille | 12 % (17/144) |
| 50cc | — | 0 % |

Mesure ciblée du 2026-12-22 (16 pilotes × 2 graines, identique en miroir) : Marseille, Élysée 27/32 (84 %),
150cc et 100cc 0/32. Monistrol, Élysée 27/32 (84 %), 150cc 12/32 (38 %), 100cc 3/32 (9 %). Aucun mur ni respawn.

**Traversée** : un bot Élysée engagé traverse chaque raccourci des 13 circuits, ainsi que les miroirs, Lyon de
nuit, Hambourg sous la pluie et Paris en grève. Il le fait sans mur ni respawn, et franchit les portes de
checkpoint dans l'ordre. Les bots 100cc et 150cc (skill 0,5 et 0,85) passent aussi sans incident.

## Limites

- La mesure ne fait pas de drift. Un pilote qui enchaîne les mini-turbos sur la ligne principale réduit
  l'écart d'environ 5 % du temps de la section (≈ 0,5 à 0,6 s). Sur un raccourci en ligne droite, le drift
  rapporte peu.
- Un champignon ou une signature de boost utilisés dans le passage ajoutent environ 1 s. C'est voulu :
  les raccourcis restent « rentables surtout en boost » (DESIGN §7).
