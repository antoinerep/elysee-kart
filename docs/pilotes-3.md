# Fiches de jeu : Marine Tondelier et Eva Joly

Rédigé le 2026-12-23 par `agent-game-designer`. Source des faits, des citations et des visages : `docs/research-ecologistes.md`.
Statut : **proposition, rien n'est codé**. À reporter ensuite dans DESIGN.md §1, §4, §6.1, §15.7, §16 et §17.
Pilotes choisies par le PO pour compléter la gauche. Le jeu passe de 28 à **30 pilotes** et de 42 à **44 pouvoirs et objets**.

## 1. Règles communes

Celles de `docs/pilotes-2.md` §1 s'appliquent sans changement : budget de 12 points avec Vitesse + Accélération ≤ 7, 90 caractères au plus par réplique, avance estimée `e × durée + 0,043 × e²` avec `e = 28 × (mult − 1)`, plafond de 56 m par minute.

- **Citation** : texte exact de la source, niveau [L], entre guillemets. La graphie de la source est gardée, y compris ses fautes et ses espaces.
- **Blague de jeu** : inventée. En italique ici, sans guillemets ni source, ici comme à l'écran.
- **Interdits pour les deux** : accent, origine, santé, physique, famille, affaires judiciaires, religion, logos et marques.
- **Constantes** : `src/items/itemTuning.ts` pour les pouvoirs, `src/ai/aiTuning.ts` pour les bots, comme les 28 pouvoirs actuels.

---

## 2. Marine Tondelier

| Champ | Valeur |
|---|---|
| `id` / nom | `tondelier` / Marine Tondelier |
| `status` | Secrétaire nationale des Écologistes. Aucune mention de candidature : elle n'est plus candidate en 2027 |
| `group` | `ancien`, jamais `candidat` (à trancher, §7) |
| `camp` | `gauche` |
| Parti | Les Écologistes, vert |
| Couleurs | body `#9BE02F` vert anis, accent `#5A3A22` brun terre, driver `#1FA34A` veste verte |
| Stats | **2 / 5 / 2 / 3**, moyen. Repart comme une fusée, plafonne vite, et une brouette tourne mal |
| `kartShape` | `haut` |

Le vert anis se distingue de Lassalle (`#4E8B3A`) et de Hamon (`#17A673`).

**Pouvoir : Sous la pédale** (`icon` : `pedalReserve`, une pédale et une jauge à crans)
- En jeu : « Un boost qui dure plus longtemps quand tu es mal classée : 0,6 s en tête, 2,2 s en dernière place. »
- Ligne courte : `Sous la pédale — boost plus long si tu es mal classé`
- Message à l'écran : `Sous la pédale !`
- Valeurs : boost ×1,30. La durée est fixée **au déclenchement** d'après la place ramenée sur 8 (`rankOutOf8`). Recharge **28 s**. Aucune protection, aucun effet secondaire, le hors-piste freine normalement.

| Place sur 8 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Durée (s) | 0,60 | 0,83 | 1,06 | 1,29 | 1,51 | 1,74 | 1,97 | 2,20 |
| Avance estimée (m) | 8,1 | 10,0 | 11,9 | 13,8 | 15,7 | 17,7 | 19,6 | 21,5 |

- Formule : `durée = FIRST + (LAST − FIRST) × (rankOutOf8(rank, n) − 1) / 7`.
- Équilibre : 17 m par minute en tête, 46 en dernière place, sous le plafond de 56. Se laisser glisser exprès en queue rapporte 13 m au plus, bien moins que ce que coûte la place perdue.
- Repère visuel : une grosse pédale s'enfonce derrière le kart, à côté d'une jauge verte à 8 crans. Le nombre de crans allumés est la place sur 8 ; ils s'éteignent pendant le boost.
- Constantes : `SIG_PEDALE_TIME_FIRST` 0.6, `SIG_PEDALE_TIME_LAST` 2.2, `SIG_PEDALE_MULT` 1.3.
- Effet **existant** (boost). Nouveauté : la place compte. `family` : boost.
- **Code** : `fire` calcule la durée, crée une entité de cette durée avec le nombre de crans dans `a`, appelle `applyBoost` et renvoie `active` = durée. `step` éteint l'entité si le kart est culbuté.
- **Bataille** : la « place » est le classement de la Bataille. Même formule.
- **Bots** : hors boost, en ligne droite (`st.clear`), et : soit place sur 8 ≥ `AI_PEDALE_RANK` 5, soit jauge pleine depuis plus de `AI_PEDALE_PATIENCE` 6 s. La ligne droite est exigée dans les deux cas, comme pour Sarkozy.
- **Coalitions** : l'effet ne concerne qu'elle. La durée suit sa place réelle, pas celle de son camp. Rien pour les alliés.
- **En ligne, chez l'invité** : l'hôte calcule la durée. Le boost arrive par l'instantané, comme les autres boosts ; la durée et les crans du dessin arrivent avec l'entité. L'invité ne recalcule rien à partir de sa propre place.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Au milieu des vestes sombres, on ne voyait que moi » (publié le 11 juillet 2024, La Libre) | *Une veste, un casque, on y va !* |
| Pouvoir | — | *Sous la pédale ! Plus je suis derrière, plus ma réserve dure !* |
| Dépassement | « J'en ai encore sous la pédale, sachez le ! » (18 juillet 2024, Society n° 236, p. 20, via Wikiquote) | *Attention, brouette prioritaire !* |
| Touche un rival | — | *Une poignée de compost, c'est cadeau !* |
| Touché | — | *Mes salades ! Elles étaient bien rangées !* |
| Victoire | « Ensemble, nous pouvons gagner » (15 décembre 2026, meeting de Lille, Sud Radio) | *Première ! Et les poireaux n'ont pas bougé.* |

`catchphrase` et tirade de l'écran « Pouvoirs » : J'en ai encore sous la pédale, sachez le !

Écartées : la phrase sur la « pression » du compte consacré à ses vestes (elle cite une marque et ne peut pas être coupée au début) et celle sur sa « fameuse veste verte » (le contexte est un témoignage sur le sexisme, pas une blague).

**Dessin**
- Visage, contrôlé sur photo : longs cheveux lisses châtain foncé `0x3b2618`, sous les épaules, **raie sur le côté**, sans frange. Yeux verts `0x5f8f5a`. **Sans lunettes.** Sourire franc. Nez, oreilles et carrure neutres.
- Coiffure `longStraight` **à créer** dans `hair.ts`. Partir de `longSwept`, avec moins de volume et sans ondulation (`vol` 0,06, `top` 0,06, `side` 0,03, pas de `wave`, `sweep` 0,6), et ajouter deux pans lisses qui descendent devant les épaules : la coque actuelle s'arrête à la nuque.
- Tenue : **veste verte** de travail `0x1fa34a`, boutonnée, deux grandes poches plaquées, col simple, haut clair dessous. Ni écusson, ni marque, ni logo.
- Kart : **brouette-potager**. Bac vert anis rempli de terre brune ; deux salades, quatre fanes de carottes et trois poireaux dressés à l'arrière ; deux brancards en bois vers l'arrière ; une petite roue décorative à l'avant, en plus des quatre vraies.
- De loin : les trois poireaux et une **veste verte de rechange sur un cintre**, à gauche du kart.
- Parachute : une grande feuille de salade nervurée. Pas de veste-parachute, trop proche du t-shirt de Poutou.
- Pas de vélo-cargo (kart d'Arthaud), pas de terril ni d'autre allusion à sa région.

**Voix** : français, féminine, vive et enjouée. `pitch` 1.1, `rate` 1.12, `voiceHints` Sandy, Audrey, Flo. Babillage : base 222 Hz, `triangle`, `sylRate` 8.5, `wobble` 0.25.

**Personnalité des bots** : aggression 0.6, caution 0.4, lineBias −1.0, style `balanced`.

**Clin d'œil avec Mélenchon** : la citation de victoire suffit, elle vient d'un meeting commun avec LFI. En option, quand l'un double l'autre, un message sans aucun effet : *Coalition : on partage la route !* (à trancher, §7).

**À ne pas faire** : grossesse, enfant, insultes reçues, vie interne du parti, marque de la veste, jeu de mots sur son prénom avec Marine Le Pen.

---

## 3. Eva Joly

| Champ | Valeur |
|---|---|
| `id` / nom | `joly` / Eva Joly |
| `status` | Ancienne candidate (2012) |
| `group` | `ancien` |
| `camp` | `gauche` |
| Parti | Europe Écologie Les Verts (2012), vert |
| Couleurs | body `#BFF0CF` menthe pâle, accent `#14C84B` vert vif, driver `#2F3E46` gris ardoise |
| Stats | **3 / 2 / 5 / 2**, léger. Une précision de géomètre, une relance prudente |
| `kartShape` | `fin` |

**Pouvoir : Sobriété** (`icon` : `sobriety`, deux cercles verts autour d'une flamme barrée)
- En jeu : « Pendant 1,5 s, les boosts des karts devant toi (60 m) sont coupés net. Aucun à couper ? Boost pour toi. »
- Ligne courte : `Sobriété — coupe les boosts des karts devant toi`
- Message à l'écran : `Sobriété !` À la victime : `boost coupé`
- Valeurs : fenêtre de 1,5 s. Tout boost en cours ou lancé pendant la fenêtre par un adversaire devant elle, à 60 m au plus, est annulé, **une fois par kart**. Recharge **26 s**.
- La victime ne subit **ni culbute, ni ralentissement, ni glissade**. Elle revient à sa vitesse normale, et un 49.3 coupé dans l'herbe redevient sensible à l'herbe. Elle ne perd aucune pièce et peut relancer un boost aussitôt.
- Ignoré : un boost auquel il reste moins de 0,3 s, dont le petit élan d'une pièce.
- **Repli** : boost 0,8 s ×1,30 (9,8 m, 22,5 m par minute). Il part **tout de suite** si aucun adversaire n'est devant à 60 m, sinon **à la fin de la fenêtre** si aucun boost n'a été coupé, même paré. Une culbute de Joly pendant la fenêtre annule tout.
- « Devant » : avance de 0 à 60 m le long de la piste, tours compris. En arène : à 60 m au plus, dans la moitié avant.
- Repère visuel : deux grands cercles verts se referment sur les flammes du kart touché, qui s'éteignent dans un petit nuage blanc. Autour de Joly, les deux mêmes cercles restent ouverts pendant la fenêtre.
- Constantes : `SIG_SOBRIETE_TIME` 1.5, `SIG_SOBRIETE_RANGE` 60, `SIG_SOBRIETE_MIN_BOOST` 0.3, `SIG_SOBRIETE_FALLBACK_TIME` 0.8, `SIG_SOBRIETE_FALLBACK_MULT` 1.3.
- Effet **nouveau** : aucun pouvoir actuel n'annule un boost. `family` : special.

**Protections**

| Situation de la cible | Résultat |
|---|---|
| Pas de boost | Rien. Son bouclier n'est **pas** consommé |
| En boost, avec bouclier, leurre ou Langue de Bois | La protection est consommée, le boost continue, le kart est marqué comme traité |
| Fusée, étoile, Remaniement, Photo sans moi, vol plané | Ignorée, sans message ni marque : réessai tant que la fenêtre dure |
| Jogging présidentiel (Sarkozy) | Une seule foulée coupée, les suivantes partent |
| Traversée du Delaware (Washington) | Boost et barque s'arrêtent |

**Code**
- `KartControl` : ajouter `readonly boostTime?: number` et `cancelBoost?(): void`. `cancelBoost` remet `boostTime` à 0, `boostMult` à 1 et `boostIgnoreOffroad` à `false`, sans augmenter `hitCount`.
- `GameEffect.kind` : ajouter `'boostCut'`. `effectText` renvoie « boost coupé ». `HIT_LABEL_NAMES['Sobriété !']` vaut « la Sobriété ».
- `fire` crée une entité de 1,5 s, ou lance le repli et une entité de 0,8 s si personne n'est devant. `mask` retient les karts traités, `mask2` vaut 1 dès qu'un boost a été coupé.
- `step`, chez l'hôte seulement : chercher les cibles, vérifier d'abord le boost restant et l'immunité, puis appeler `h.touch`. Si le résultat est `TOUCH_APPLIED`, appeler `cancelBoost`.
- Couper une Traversée du Delaware éteint aussi l'entité `washington` du kart. Sinon l'invité peut relancer le boost à la réception de l'entité (`washington.ts`, lignes 43 à 45).
- **Bataille** : l'événement `hit` y retire normalement un ballon. Une Sobriété n'en retire **aucun** : `BattleRules` ignore les `hit` dont l'effet est `boostCut`.
- La jauge gagne +5 % par boost coupé, comme pour tout coup réussi.

**Bots** : tirer si un adversaire devant, à `AI_SOBRIETE_RANGE` 50 m au plus, a au moins `AI_SOBRIETE_MIN_BOOST` 0,5 s de boost restant. Sinon, après `AI_SOBRIETE_PATIENCE` 6 s de jauge pleine, tirer en ligne droite hors boost, pour le repli. Un bot en tête suit la même règle des 6 s.

**Coalitions** : les alliés sont ignorés avant toute protection, sans message ni bouclier consommé. Ils ne comptent pas non plus comme « karts devant » : s'il n'y a que des alliés devant, le repli part tout de suite.

**En ligne, chez l'invité**
- L'hôte seul décide qui est coupé et envoie l'événement `hit` avec `boostCut`.
- L'instantané **ne suffit pas** : l'invité n'y adopte un boost que lorsqu'il augmente (`NetRace.ts`, ligne 1000), donc jamais une coupure. À la réception du `hit`, `PowerSystem.remoteContact` appelle `cancelBoost` sur la victime. Cet appel doit se faire avant la recherche d'entité `single` de cette fonction.
- Un boost lancé localement par l'invité peut donc durer un aller-retour réseau de trop avant d'être coupé. C'est accepté.
- Juste après la coupure, un instantané parti avant elle peut encore annoncer l'ancien boost. Ignorer les hausses de boost pendant 0,25 s, sauf si l'invité lance lui-même un nouveau boost : `NET_BOOST_CUT_GRACE` 0.25, dans `src/physics/tuning.ts` à côté de `NET_PROTOCOL_VERSION`.
- Le repli de Joly, si elle est pilotée par un invité, arrive par l'instantané.
- `NET_PROTOCOL_VERSION` augmente d'**un seul** cran pour les deux pilotes, après celui des Coalitions.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Oui, je les garde! Je ne peux plus changer de couleur. » (25 mai 2011, JDD, à propos de ses lunettes rouges) | *Lunettes ajustées, contact !* |
| Pouvoir | — | *Sobriété ! Devant moi, on coupe les boosts !* |
| Dépassement | « Préparez vous à tenir bon… » (18 avril 2012, Le Sauvage, coupée à la fin) | *Je passe au vert.* |
| Touche un rival | « la douceur n'est pas une qualité présidentielle » (21 août 2011, France 24 / AFP, fragment : garder la minuscule) | *Boost coupé : on éteint en sortant !* |
| Touché | « Mon sens éthique est plus développé que mon sens tactique, je le concède. » (18 avril 2012, Le Sauvage) | *Attention à ma monture !* |
| Victoire | « Je ne suis que la petite voix de la raison. » (28 mars 2012, meeting de Bordeaux, archives EELV) | *Première, et sans gaspiller une goutte !* |

`catchphrase` et tirade de l'écran « Pouvoirs » : Je ne suis que la petite voix de la raison.

Écartée : « Je suis la candidate de l'écologie… ». Au présent, elle ferait croire à une candidature actuelle.

**Dessin**
- Visage, contrôlé sur photo : cheveux blonds courts `0xe6cf96`, coiffure `pixie`. Couleur des yeux non vérifiée : garder la teinte neutre par défaut. Sourire `subtle`. Nez, oreilles et carrure neutres.
- **Petites lunettes rondes vert vif, portées bas** : le trait principal. `glasses: 'round'`, `glassesColor: 0x19d24b`. Les photos la montrent souvent en rouge ; le vert est celui de l'affiche de 2012.
- Deux champs facultatifs **à créer** dans `DriverSpec`, appliqués aux lunettes `round` et `roundThin`, en 3D (`head.ts`) et dans le portrait (`portraitHead.ts`) :
  - `glassesDrop` : descente, en fraction de la demi-hauteur du visage. Joly 0.10, défaut 0.
  - `glassesScale` : taille des verres. Joly 0.8, défaut 1.
  - Les yeux doivent rester visibles au-dessus ou au travers des verres. Valeurs à ajuster à l'image.
- Tenue : veste gris ardoise, haut blanc, sans écharpe ni insigne.
- Kart : **la Monture**. Une paire de lunettes géante : deux grands cercles vert vif encadrent les roues avant, un pont vert passe en travers du capot, deux branches longent les flancs et se recourbent à l'arrière. Coque menthe pâle.
- De loin : les deux cercles verts à l'avant.
- Parachute : deux coupoles rondes et claires, cerclées de vert, reliées par un pont.

**Voix** : français, féminine, calme et posée. `pitch` 0.92, `rate` 0.9, `voiceHints` Audrey, Shelley, Flo. Babillage : base 196 Hz, `triangle`, `sylRate` 6, `wobble` 0.12. **Voix `fr-FR` ordinaire : aucun accent imité, aucune voix étrangère, aucune faute de prononciation écrite.**

**Personnalité des bots** : aggression 0.4, caution 0.6, lineBias −0.8, style `defense`.

**À ne pas faire** : son ancien métier, tout tribunal, marteau, dossier, perquisition ou saisie, sa double nationalité, la polémique du 14 juillet, sa chute, ses yeux. « Sobriété » parle d'énergie : aucune blague sur l'alcool.

---

# Synthèse

## 4. Stats face aux 28 pilotes

| Pilote | V | A | M | P | Total | V + A | Poids | Voisins les plus proches |
|---|---|---|---|---|---|---|---|---|
| Tondelier | 2 | 5 | 2 | 3 | 12 | 7 | moyen | Attal 2/5/3/2 : 1 de maniabilité contre 1 de poids |
| Joly | 3 | 2 | 5 | 2 | 12 | 5 | léger | Hamon 3/3/5/1 : 1 d'accélération contre 1 de poids. Glucksmann 3/2/4/3 : 1 de maniabilité contre 1 de poids |

- Les deux profils sont libres : aucun des 28 pilotes n'a ces quatre valeurs.
- **Personne n'est meilleur partout.** Les 30 pilotes ont tous 12 points et des profils différents. Être au moins égal partout et supérieur quelque part demanderait plus de 12 points.
- À 30 : 11 légers, 9 moyens, 10 lourds. Moyennes : Vitesse 3,20, Accélération 2,83, Maniabilité 3,00, Poids 2,97.
- Gauche : de 8 à **10 pilotes**, contre 9 à droite. Le mode Coalitions ne doit contenir aucun effectif écrit en dur.

## 5. Pouvoirs face aux 28 existants

| Famille | Pouvoirs existants | Sous la pédale | Sobriété |
|---|---|---|---|
| Boost pour soi | Attal, Philippe, Washington, Sarkozy | Seul boost dont la durée dépend de la place. Attal recharge plus vite, Philippe et Washington ignorent l'herbe, Sarkozy court en trois fois | Boost de repli seulement, plus faible que tous |
| Boost et autre effet | Macron, Pécresse, Royal, Bayrou, Dupont-Aignan, Hamon, Lisnard | Aucun effet secondaire | Hamon et Lisnard donnent des boosts aux autres, elle les retire |
| Ralentit ou gêne devant | Retailleau, Hollande, Villepin, Bardella | — | Le Sifflet ralentit toujours, à 40 m ; la Courbe vise un seul kart ; la Tirade repousse ; le Selfie gêne la vue. La Sobriété ne freine que ceux qui boostent |
| Fait culbuter | Zemmour, Riner, Merz | — | Aucune culbute. Riner et Merz ont aussi un boost de repli |
| Zone autour de soi | Lassalle, Cheminade | — | Seulement devant, sans toucher à l'adhérence |
| Posé derrière | Le Pen, Roussel, Arthaud, Boutin | — | Rien n'est posé |
| Protection | Mélenchon, Glucksmann, Merkel, Poutou | Aucune protection | Aucune protection |

La Grève Générale, qui est un objet, ralentit tous les karts devant. La Sobriété est plus courte et sans effet sur un kart à vitesse normale.

**À mesurer par simulation de bots** : aucun des deux pouvoirs ne doit gagner plus de 1,5 % au tour face à la moyenne. La Sobriété vaut surtout au départ et en paquet. Si elle frustre, réduire d'abord la portée (60 à 45 m), puis la fenêtre (1,5 à 1,0 s).

## 6. Fichiers à toucher pour coder

Le numéro donne l'ordre conseillé. Les Coalitions passent d'abord : elles ajoutent `camp` et changent les mêmes fichiers.

| # | Agent | Fichiers | Travail |
|---|---|---|---|
| 1 | `agent-engine-dev` | `src/core/types.ts`, `src/physics/Kart.ts` | `boostTime?`, `cancelBoost?`, effet `boostCut` |
| 2 | `agent-engine-dev` | `src/data/characters.ts` | Les deux fiches, avec `camp` et `group` |
| 3 | `agent-ai-gameplay` | `src/items/itemTuning.ts`, `src/items/powers/tondelier.ts` et `joly.ts` (à créer), `powers/index.ts`, `powers/PowerSystem.ts` | Les deux pouvoirs et la coupure chez l'invité |
| 4 | `agent-ai-gameplay` | `src/ai/aiTuning.ts`, `src/ai/powerTactics.ts`, `src/ai/personality.ts`, `src/audio/powerSfx.ts`, `src/data/voiceLines.ts` | Bots, sons, répliques, voix |
| 5 | `agent-engine-dev` | `src/net/NetRace.ts`, `src/physics/tuning.ts`, `src/battle/BattleRules.ts` | Délai de 0,25 s, version réseau, aucun ballon perdu |
| 6 | `agent-engine-dev` | `src/render/characters/` : `driver.ts`, `drivers.ts`, `faces.ts`, `hair.ts`, `head.ts`, `karts.ts`, `canopies.ts` | Visages, coiffure `longStraight`, lunettes basses, brouette, Monture, parachutes |
| 7 | `agent-engine-dev` | `src/ui/` : `portraitHead.ts`, `powers.ts`, `sigIcons.ts`, `driverPicker.ts`, `Hud.ts` | Portraits, fiches, icônes, écran de choix, message à la victime |
| 8 | `agent-engine-dev` | `src/data/newsLines.ts`, `src/custom/nameFilter.ts`, `src/custom/options.ts` | Noms courts du bandeau, noms réservés, deux pouvoirs ajoutés **à la fin** de `CUSTOM_SIGNATURE_IDS` |
| 9 | `agent-qa-tester` | `tests/unit/` : `race`, `powers`, `signature-powers`, `characters-render`, `custom-driver`, `voice-quotes` ; `tests/e2e/` : `driver-picker`, `integration`, `m2`, `menu-compact`, `v02-qa`, `v023-powers`, `workshop`, `signature-powers`, `helpers/fakeDrivers.ts` | Compteurs 28 → 30 et 42 → 44. `voice-quotes` doit aussi lire `research-ecologistes.md` |
| 10 | `agent-game-designer` | `DESIGN.md`, `BACKLOG.md` | Report des fiches |

- **Noms réservés** : « tondelier » peut être cherché partout dans un pseudo. « joly » est un nom et un mot courants : mot entier seulement (`RESERVED_WORDS`).
- **Écran de choix** : 30 pilotes, « Mon pilote » et 4 pilotes perso font 35 cartes. Contrôler l'absence de défilement en 1280×720.

**Tests à écrire**
- Sous la pédale : durée 0,6 s en 1re place et 2,2 s en 8e, avec 8, 4 et 2 karts.
- Sobriété : coupe un boost à 59 m, pas à 61 m, ni derrière ; une seule fois par kart ; ne consomme pas le bouclier d'un kart sans boost.
- Sobriété : repli immédiat sans cible, différé si rien n'est coupé ; allié ignoré ; aucun ballon ni pièce perdus.
- Sobriété en ligne : le boost de l'invité s'arrête à la réception du `hit` et ne revient pas avec un ancien instantané.

## 7. À trancher et à vérifier

**À trancher par le PO**
1. **Groupe de Tondelier.** Proposition : `ancien`, avec son vrai statut affiché. Elle a déclaré sa candidature puis s'est retirée dans l'accord avec LFI ; `candidat` serait faux.
2. **Déblocage.** Proposition : les deux sont jouables dès le départ. DESIGN.md (A16 et §6.1) fait de Tondelier une co-pilote à débloquer avec le Tour d'Europe : cette récompense se réduirait au trophée.
3. **Message Tondelier et Mélenchon.** Proposition : ne garder que la citation de victoire dans un premier temps.
4. **Lunettes de Joly.** Vertes comme sur l'affiche de 2012 (choix de cette fiche), alors que sa citation de départ parle de ses lunettes **rouges**. Si la contradiction gêne, garder seulement la blague au départ.

**À vérifier pendant le développement**
- Relire chaque citation à sa source avant de l'enregistrer. Celle de Society n'a été lue que sur Wikiquote.
- Revoir le statut de Tondelier avant chaque version : la campagne de 2027 est en cours.
- Couleurs : propositions, aucune charte officielle vérifiée.
- Équilibre : calculé seulement. Aucune simulation ni partie n'a été faite.

## Choix du lead (2026-12-23), le PO peut les changer
1. Tondelier dans le groupe `ancien`.
2. Les deux pilotes ouverts dès le départ ; la récompense du Tour d'Europe se réduit au trophée.
3. Clin d'œil avec Mélenchon : la citation du meeting commun seulement.
4. Joly : lunettes vertes ; au départ, la blague de jeu. La citation sur les lunettes rouges n'est pas utilisée, elle contredirait l'image.
