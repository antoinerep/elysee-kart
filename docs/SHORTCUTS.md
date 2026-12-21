# Raccourcis signalés : gains mesurés et turbos

Demande du PO (2026-12-21) : « sur toutes les maps, mets des turbos dans les passages secrets qui ne
raccourcissent pas beaucoup ». Paris et Monistrol sont traités à part et ne figurent pas ici.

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
| Marseille | Escaliers du Panier | 164 m | 87 m | 1,68 s | — | 1,68 s | miroir 1,68 |
| Bruxelles | Galeries royales Saint-Hubert | 197 m | 126 m | 1,37 s | — | 1,37 s | miroir 1,37 |
| Londres | Mews Shortcut | 181 m | 125 m | 1,51 s | — | 1,51 s | miroir 1,51 |
| Venise | Calle stretta | 199 m | 134 m | 1,36 s | — | 1,36 s | miroir 1,36 |

Aucun raccourci ne dépasse 2 s. Lille a d'abord été essayé avec 2 pads (u = 28 m et 92 m), ce qui donnait
1,78 s : trop près du plafond, donc on n'en a gardé qu'un.

## Implémentation

- `src/track/shortcutPads.ts` : un pad se décrit dans le repère local du passage (u le long de l'axe,
  v latéral). Dans le passage, la requête de sol renvoie la surface `'boost'` (grip 1, vmax ×1). Le kart
  la traite comme un pad de la piste (`BOOST_PAD_DURATION`, `BOOST_PAD_MULT`). Les quads sont **ajoutés
  à la géométrie du maillage `boostPads`** du TrackBuilder, avec le même matériau à chevrons et les mêmes
  UV. Résultat : **0 draw call de plus**.
- Couloir commun `installShortcutCorridor` (`src/track/shortcutHints.ts`) : nouvelle option `pads`
  (utilisée par Lille, disponible pour tous les couloirs). `corridor.pointAt(u, v)` est exposé.
- Lyon (traboule) : `TRABOULE.entryPadU` dans `props/lyon/layout.ts`. Les dalles d'entrée sont dessinées
  dans le lot des lumières, comme la rangée v0.3 (0 draw call).
- Rome (Forum) : `ROME_FORUM_CUT_PADS` et `forumCutPads(cut)` dans `cities/rome.ts`.
- Variantes : le miroir est générique (symétrie du `root` et de la requête de sol), et les pads suivent.
  Lyon de nuit et Hambourg sous la pluie construisent la même géométrie de passage.

## Budget de rendu (e2e `all-tracks`, 8 karts, preset high, 2026-12-21)

Draw calls max : essai 126 / miroir 121 · Lyon 129 / 135 / nuit 139 · Hambourg 130 / 128 / pluie 129 ·
Lille 128 / 128 · Rome 138 / 133 · Berlin 120 / 123 · Marseille 137 / 131 · Bruxelles 125 / 122 ·
Londres 129 / 121 · Venise 140 / 128. Tous sous 150, avec 0 erreur console et environ 59 FPS de moyenne.

## Bots

- Le tracé que suit un bot engagé dans un raccourci (`getBotShortcuts`) passe sur les pads (vérifié pour
  Lyon, Lille et Rome). Un bot Élysée traverse la zone sans mur ni respawn.
- **À signaler (domaine `ai/`, hors périmètre track)** : le modèle 1-D `shortcutGain` des bots juge
  aujourd'hui tous ces raccourcis non rentables, avec ou sans pads. Seul le circuit d'essai donne une
  estimation positive (+0,5 s). Estimations Élysée, en secondes : Lyon −1,8, Hambourg −0,5, Lille −1,1,
  Rome −0,6, Berlin −1,4, Marseille −1,2, Bruxelles −1,25, Londres −1,4, Venise −1,1.
  Ce modèle compte la surface `'boost'` comme ×1, sans le bonus du pad, et applique −5 % à la ligne
  principale. En pratique, les bots Élysée ne prennent donc ces raccourcis sur aucun de ces circuits.
  Correction suggérée à `agent-ai-gameplay` : créditer les pads (vmax × `BOOST_PAD_MULT` pendant
  `BOOST_PAD_DURATION`) et recaler le modèle sur les gains mesurés ci-dessus.

## Limites

- La mesure ne fait pas de drift. Un pilote qui enchaîne les mini-turbos sur la ligne principale réduit
  l'écart d'environ 5 % du temps de la section (≈ 0,5 à 0,6 s). Sur un raccourci en ligne droite, le drift
  rapporte peu.
- Un champignon ou une signature de boost utilisés dans le passage ajoutent environ 1 s. C'est voulu :
  les raccourcis restent « rentables surtout en boost » (DESIGN §7).
