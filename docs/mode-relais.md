# Mode Relais — règles prêtes à coder (v1)

Statut : à coder. Identifiant du mode, des fichiers et des constantes : **`relais`** / `RELAIS_*` (jamais `relay` : ce nom désigne déjà les relais réseau de `src/net/`). Les valeurs sont des choix de conception, à confirmer en jeu par les critères du §10.

## 1. Résumé pour le product owner

1. Huit équipes de deux pilotes ; un seul kart par équipe en piste, donc huit karts comme d'habitude.
2. La course fait 4 tours (ou 2 pour aller vite) : les deux pilotes se relaient à chaque tour, à la ligne d'arrivée.
3. Juste avant la ligne, on appuie sur la touche Objet : au bon moment, on gagne un turbo ; sinon le témoin passe quand même, sans rien perdre.
4. Au passage, le kart continue sans s'arrêter : le pilote, son kart, ses qualités et son pouvoir changent ; l'objet, les pièces et la jauge restent.
5. Seul, tu conduis tes deux pilotes ; à deux sur l'ordinateur, vous êtes coéquipiers en plein écran : l'un conduit, l'autre lance les objets et les pouvoirs, puis vous échangez.
6. Les adversaires sont quinze duos comiques, comme « Les Loups de mer » (Philippe et Washington) ; pas de jeu en ligne dans cette première version.

## 2. Règles de course

| Sujet | Règle |
|---|---|
| Équipes | 8 équipes de 2, 8 karts : 1 équipe humaine, 7 équipes de bots. Un kart = un concurrent (`RacerState`) pendant toute la course |
| Longueur | 4 tours par défaut, ou 2. Un tour par relais : le pilote 1 court les tours impairs, le pilote 2 les tours pairs et l'arrivée |
| Passages | Tours − 1 : 3 passages en 4 tours, 1 passage en 2 tours |
| Départ | Feux, départ turbo et grille de la course simple. L'équipe humaine part 8e. Le premier franchissement de la ligne, juste après le départ, n'est pas un passage |
| Classement, arrivée, contresens, objets, pièces, bots au contact | Ceux de la course simple. Les 7 autres karts sont tous des adversaires |
| Circuits, variantes, difficulté | Tous ceux de la course simple. Les 4 niveaux ne changent que les bots et la vitesse, pas la fenêtre du témoin |
| Branchement | Option propre dans `RaceOptions`, comme `teams`. **Ne pas utiliser `rules`**, qui remplace les portes et le classement. `team` reste absent |

## 3. Passage de témoin

**Où** : à la ligne d'arrivée, à la fin de chaque tour sauf le dernier. Il faut que toutes les portes du tour soient franchies (`crossedStart` et `nextCheckpoint === 0`).

**Quelle touche** : celle de l'**Objet**, avec les attributions en cours du joueur.

| Clavier | Manette | Téléphone |
|---|---|---|
| X (ou Q ; A en AZERTY) | X (bouton 2) | Bouton Objet, qui montre un témoin pendant la zone |

**Temps avant la ligne** : `ETA = distance restante le long du tracé / max(vitesse, RELAIS_MIN_SPEED)`. Tout est en secondes : la difficulté du geste est la même à toutes les vitesses.

| Étape | Règle |
|---|---|
| Annonce | À ETA ≤ 4,0 s, une fois par tour. La touche Objet lance encore l'objet |
| Zone de témoin | S'ouvre à ETA ≤ 1,5 s. La jauge apparaît et la touche Objet ne sert plus qu'au témoin. La zone se ferme 0,20 s après la ligne, ou si ETA dépasse 3,0 s |
| Essai | Un seul par passage, sur un nouvel appui. Une touche déjà tenue à l'ouverture ne compte pas |
| **Réussi** | Appui de 0,45 s avant la ligne à 0,20 s après, soit une fenêtre de 0,65 s |
| **Trop tôt** | Appui dans la zone, mais plus de 0,45 s avant la ligne. Les appuis suivants sont ignorés |
| **Sans appui** | Le témoin passe tout seul à la ligne |

- **Récompense** : boost de 1,0 s ×1,35, comme le départ turbo. Il part à la ligne, ou à l'appui si celui-ci vient après. Il suit la règle habituelle : un boost plus fort n'est pas remplacé.
- **Raté ou sans appui** : aucun ralentissement, aucune perte. On n'a simplement pas le turbo.
- **Boost retenu** : si le kart est en l'air, en culbute, en glissade, en fusée ou en replacement, le turbo attend qu'il soit au sol et maîtrisé, 3,0 s au plus.
- L'appui du témoin ne lance jamais l'objet et n'accélère pas la roulette, même s'il est tenu après la ligne : il faut relâcher puis appuyer de nouveau. Le pouvoir, le drift et la conduite restent disponibles dans la zone.
- Un seul test central décide du résultat ; la jauge ne fait que l'afficher.

## 4. Changement de pilote

Le changement a lieu dans le pas de physique où la ligne est franchie, réussi ou non.

| Élément | Au passage |
|---|---|
| Position, vitesse, cap, drift en cours, saut | Conservés |
| Allure | Le modèle complet (pilote et kart) devient celui du relayeur, avec un petit nuage de confettis de 0,4 s |
| Qualités | Celles du relayeur, tout de suite. La vitesse actuelle n'est pas coupée : elle rejoint la nouvelle vitesse maximale par la physique normale |
| Objet et roulette | Conservés : ils voyagent avec le témoin |
| Pièces | Conservées |
| Jauge de pouvoir | Le pourcentage est conservé ; une jauge pleine lance le pouvoir du relayeur. La recharge suit ensuite sa durée à lui |
| Pouvoir déjà lancé | Va à son terme sur le kart, avec ses effets d'origine (dont la protection de 49.3 et du Delaware : mémoriser l'id du pouvoir lancé). Le relayeur ne peut lancer le sien qu'ensuite |
| Turbo, bouclier, ralentissement, aspiration | Conservés jusqu'à leur fin normale |
| Étiquette, portrait de minimap, HUD, voix, bulle | Ceux du relayeur |

**Technique** : construire les 16 modèles, les deux cerveaux de chaque bot et les visuels des pouvoirs des 16 pilotes au chargement. Au passage, on échange des références et la visibilité : aucune création ni allocation. Seuls 8 modèles sont visibles, donc le nombre de draw calls des karts ne change pas.

## 5. Joueurs

### Seul (ordinateur et téléphone)
Le joueur choisit deux pilotes différents et **conduit les deux** : il joue toute la course. Les pilotes de l'Atelier sont permis.

### À deux sur le même ordinateur
Les deux joueurs sont **coéquipiers**, sur **un seul kart et en plein écran**. Il n'y a pas d'écran partagé dans ce mode. J1 choisit le pilote 1, J2 le pilote 2, avec les touches et manettes habituelles du mode 2 joueurs.

| Moment | Celui qui conduit | L'autre |
|---|---|---|
| Pendant le tour | Dirige, accélère, drifte et fait les figures | Lance l'**objet** et le **pouvoir** avec ses propres touches (demande du product owner, 2026-12-23) |
| Zone de témoin | Continue à conduire | **Prend le témoin** avec sa touche Objet : c'est lui qui part |
| Après la ligne | Devient le copilote : objet et pouvoir | Conduit |

**Reprise en main** : pendant 1,0 s après la ligne, l'accélérateur est tenu automatiquement, sauf si le nouveau conducteur freine. L'ancien garde la direction et le drift jusqu'à la première action du nouveau (direction au-delà de 0,15, accélérateur, frein ou drift). Au bout de 1,0 s, seul le nouveau conduit. Les touches Objet et Pouvoir changent de main à la fermeture de la zone.

**À l'écran** : en haut au centre, une ligne « J1 conduit · J2 lance objets et pouvoirs », avec le jaune de J1 et le cyan de J2. Elle s'inverse au passage. La case objet porte la pastille et la touche de celui qui la tient. L'un ou l'autre peut mettre en pause.

**Téléphone** : la carte « Relais à deux » est masquée en mode mobile ; le Relais s'y joue seul.

## 6. Équipes de bots

Quinze duos fixes : chaque pilote apparaît dans un seul duo. On retire les duos qui contiennent un pilote choisi par l'humain ou non débloqué, puis on tire 7 duos avec la graine de course. L'humain en retire au plus 2 : il en reste au moins 13. Le premier pilote cité part en premier.

| Duo | Pilotes | Clin d'œil |
|---|---|---|
| Passation de pouvoirs | Hollande, Macron | Deux présidents qui se sont succédé |
| Chancellerie Express | Merkel, Merz | Même bureau, pas la même allure |
| Les Loups de mer | Philippe, Washington | Un remorqueur et une barque |
| Génération Selfie | Bardella, Attal | Perche à selfie et chronomètre |
| Barrière et Tapis rouge | Le Pen, Lisnard | Leurs deux pouvoirs |
| Union (provisoire) | Mélenchon, Glucksmann | Les accords à durée limitée |
| Fromage et Potager | Roussel, Tondelier | L'épicerie et la brouette |
| Pavé et Tirade | Zemmour, Villepin | Un gros livre et une grande phrase |
| Le Piquet mobile | Arthaud, Poutou | Une grève qui roule vite |
| Judo et Jogging | Riner, Sarkozy | Le tatami et la basket |
| Sifflet et Carton vert | Retailleau, Joly | Les deux arbitres |
| Le Gîte et le Couvert | Boutin, Hamon | La maison et le revenu universel |
| Les Ex-Régionales | Royal, Pécresse | Deux anciennes présidentes de région |
| Les Pyrénées à fond | Lassalle, Bayrou | La charrette et le tracteur |
| Sortie d'orbite | Cheminade, Dupont-Aignan | La fusée et la sortie de plateau |
| Les Camarades | Besancenot, Laguiller | Le triporteur et la ronéo |
| La Moustache et la Plume | Bové, Taubira | La charrette à foin et le grand livre |
| Le Grand Écart | Copé, Hue | Le brie et la chrysalide |
| La Cohabitation | Mitterrand, Chirac | La pyramide et la pomme |
| Les Bonnes Manières | Giscard, Balladur | L'accordéon et la chaise à porteurs |
| La Grande et la Petite Histoire | De Gaulle, Coluche | Le poste de télé et la marmite |

**Sans duo** : Sylvain Durif et Jean-Marie Le Pen. Les bots ne roulent qu'en duos de cette table, et Jean-Marie Le Pen ne doit jamais être tiré au sort : aucun des deux n'est donc bot au Relais. Un joueur peut choisir l'un ou l'autre, avec n'importe quel équipier.

- Nom de l'équipe humaine : celui du duo si les deux pilotes en forment un, quel que soit l'ordre ; sinon « {Nom 1} et {Nom 2} ».
- On rit de la fonction et des gags déjà dans le jeu, jamais de la vie privée. Aucun texte ne dit que ces duos sont de vraies alliances.

**Passage des bots** : un tirage par passage, avec un générateur aléatoire séparé pour ne pas changer les autres tirages. Il est fait à la ligne ; un bot n'appuie sur aucune touche.

| Difficulté | 50cc | 100cc | 150cc | Élysée |
|---|---|---|---|---|
| Chance de réussir | 25 % | 45 % | 65 % | 85 % |

Réussi : même boost que le joueur. Raté : pas de boost. Dans la zone, un bot n'utilise pas d'objet. Chaque pilote garde sa personnalité et ses tactiques de pouvoir.

## 7. Affichage et textes

| Élément | Règle |
|---|---|
| Relayeur en attente | Petit portrait « Prochain : {Nom} » près de la case objet ; au dernier tour, il disparaît |
| Jauge de témoin | Barre horizontale au-dessus de la case objet (téléphone : au-dessus du bouton Objet) ; un curseur avance vers la ligne, la partie réussie est large, claire et **hachurée**, pas seulement colorée. Elle ne couvre pas la route |
| Mini-classement | Une ligne par équipe : place, nom du pilote **en piste** |
| Minimap, étiquettes | Le pilote en piste seulement |
| Bandeau de tour | « TOUR 2/4 » : le texte existant. L'annonce du passage le suit, sans le recouvrir |
| Tableau final | Place · nom du duo · les deux pilotes côte à côte · temps · témoins réussis « 2/3 ». L'équipe humaine est surlignée. Tout tient sur un écran de téléphone en paysage |

| Moment | Texte |
|---|---|
| Carte « Jouer » | **Relais** — « Deux pilotes, un témoin : un tour chacun » (icône 🤝) |
| Carte « À plusieurs » | **Relais à deux** — « Même équipe : l'un conduit, l'autre lance objets et pouvoirs » |
| Choix du pilote, seul | « Relais : ton 1er pilote », puis « Relais : ton 2e pilote » |
| Choix du pilote, à deux | « Joueur 1 : tu pars en premier », puis « Joueur 2 : tu prends le relais » |
| Choix du circuit | « Relais : choisis ton circuit » ; à deux : « Relais : choisissez votre circuit » |
| Tours | « 2 tours », « 4 tours » |
| Départ | « {Duo} : {Nom 1} part, {Nom 2} attend. » |
| Annonce, seul | « Témoin dans un instant : {Nom} se prépare. Touche {touche} sur la ligne ! » |
| Annonce, à deux | « J{n}, à toi ! Touche {touche} sur la ligne ! » |
| Annonce, téléphone | « {Nom} se prépare : touche le témoin sur la ligne ! » |
| Réussi | « Passation réussie ! » |
| Trop tôt | « Un peu tôt… le témoin est passé quand même. » |
| Sans appui | « Témoin passé. À {Nom} ! » |
| Le conducteur appuie sur Objet ou Pouvoir, à deux (une fois par course) | « C'est ton équipier qui lance objets et pouvoirs ! » |
| Résultat : 1re place | « Passation de pouvoirs réussie ! » |
| Résultat : 2e ou 3e | « Belle cohabitation ! » |
| Résultat : 4e à 8e | « Le témoin est arrivé, c'est l'essentiel. » |
| Boutons du tableau | « Nouveau relais », « Changer de pilotes », « Menu » |

Le résultat du passage s'affiche 0,20 s après la ligne au plus tard, pendant 1,8 s : un appui tardif n'affiche donc jamais deux messages. Les passages des bots n'ont aucun message. Tous les textes vont dans un seul fichier, `src/ui/relaisTexts.ts`, pour les traductions.

## 8. Menus, records, limites

**Menus**, selon DESIGN.md § 8.3 (« ← Retour » en haut à gauche, une seule action principale rouge) :
- **Jouer** : carte « Relais » après « Coalitions » et avant « Tutoriel ». Avec 7 cartes, passer cet écran à 4 par ligne (4 + 3), sans défilement en 1280×720 ni sur téléphone en paysage.
- **À plusieurs** : carte « Relais à deux » après « Coalitions à deux » et avant « En ligne », sur 2 lignes de 2.
- Parcours : pilote 1 → pilote 2 → circuit, difficulté et tours → « Lancer la course ». « ← Retour » au pilote 2 ramène au pilote 1. La ligne « Partage de l'écran » est masquée, ici et en pause.
- Le choix de 2 ou 4 tours est mémorisé à part et ne modifie pas celui de la course simple.
- « Rejouer » (titre) retient le mode, les deux pilotes dans l'ordre, le nombre de joueurs, le circuit, la difficulté et les tours.
- « Nouveau relais » et « Recommencer » gardent tout cela et tirent de nouveaux duos de bots.

**Records et fantômes** : désactivés. Rien n'est lu, écrit ni affiché, comme en Coalitions.

**Hors de la v1** : jeu en ligne, deux équipes humaines ou écran partagé, Relais à deux sur téléphone, Grand Prix et Bataille en relais, plus de deux relayeurs, ordre changé en course, témoin en 3D, records de relais.

**Cas limites**

| Cas | Règle |
|---|---|
| Dépassement ou choc dans la zone | Règles normales. Chaque kart passe son témoin seul, sans zone réservée ni protection ; deux karts peuvent passer dans le même pas |
| Culbute après un appui réussi | L'appui reste réussi ; le turbo est retenu (§3) |
| Culbute ou choc avant l'appui | ETA est recalculé en continu. Au-delà de 3,0 s la zone se ferme, puis se rouvre à 1,5 s ; un essai déjà fait n'est pas rendu |
| Chute et replacement avant la ligne | Zone et annonce remises à zéro, **essai rendu**. Pas de passage tant que la ligne n'est pas franchie |
| Chute juste après la ligne | Le passage est acquis ; c'est le relayeur qui est replacé |
| Demi-tour sur la ligne, raccourci non valide | Pas de passage : il suit exactement le compteur de tours. Repasser la ligne ne redonne pas de témoin |
| Dernier tour | Ni annonce, ni zone, ni jauge : la touche Objet sert à l'objet jusqu'à l'arrivée |
| Équipe pas encore arrivée quand la course se termine | Temps estimé comme aujourd'hui ; les passages non faits comptent comme non réussis |
| Pause dans la zone | Tout est figé. À la reprise, la touche doit être relâchée puis appuyée : l'appui du menu ne compte pas |
| Quitter la course | Retour au menu, aucun résultat. À deux, la course s'arrête pour les deux |
| Manette débranchée à deux | Même comportement que dans le mode 2 joueurs actuel |
| 1 tour ou nombre impair (lien, test, ancien réglage) | Minimum 2, arrondi au nombre pair supérieur, maximum 4 : 1 → 2, 3 → 4, 5 → 4. « 1 tour » n'est jamais proposé |
| Pilotes identiques ou inconnus | Le second est remplacé par le premier pilote débloqué différent |

## 9. Constantes (`src/physics/tuning.ts`)

| Constante | Valeur | Rôle |
|---|---|---|
| `RELAIS_TEAM_SIZE` | 2 | Pilotes par équipe |
| `RELAIS_LAP_CHOICES` | [2, 4] | Tours proposés |
| `RELAIS_LAPS_DEFAULT` | 4 | Tours par défaut |
| `RELAIS_ANNOUNCE_TIME` | 4,0 s | ETA de l'annonce |
| `RELAIS_ZONE_TIME` | 1,5 s | ETA d'ouverture de la zone |
| `RELAIS_ZONE_EXIT_TIME` | 3,0 s | ETA au-delà duquel la zone se referme |
| `RELAIS_MIN_SPEED` | 8 m/s | Vitesse plancher du calcul d'ETA |
| `RELAIS_WINDOW_BEFORE` | 0,45 s | Fenêtre réussie avant la ligne |
| `RELAIS_WINDOW_AFTER` | 0,20 s | Fenêtre réussie après la ligne |
| `RELAIS_BOOST_DURATION` | 1,0 s | Durée du turbo |
| `RELAIS_BOOST_MULT` | 1,35 | Force du turbo |
| `RELAIS_BOOST_HOLD_MAX` | 3,0 s | Attente maximale du turbo retenu |
| `RELAIS_BOT_SUCCESS` | `{ '50cc': 0.25, '100cc': 0.45, '150cc': 0.65, elysee: 0.85 }` | Chance de réussite d'un bot |
| `RELAIS_TAKEOVER_TIME` | 1,0 s | Reprise en main à deux |
| `RELAIS_TAKEOVER_STEER` | 0,15 | Direction à partir de laquelle le nouveau conducteur prend la main |
| `RELAIS_MSG_TIME` | 1,8 s | Durée des messages de passage |
| `RELAIS_SWAP_FX_TIME` | 0,4 s | Durée des confettis du changement |

## 10. Critères d'acceptation

| # | Test |
|---|---|
| 1 | Table des duos : 21 duos, 42 pilotes, chacun une seule fois ; Durif et Jean-Marie Le Pen sans duo. 1 000 graines avec des pilotes humains variés : toujours 8 équipes et 16 pilotes différents |
| 2 | 4 tours : pilotes 1, 2, 1, 2 et exactement 3 passages par équipe ; 2 tours : 1, 2 et 1 passage. Aucun passage au départ ni à l'arrivée |
| 3 | Appui à 0,46 s avant : trop tôt. À 0,44 s avant et 0,19 s après : réussi. À 0,21 s après : aucun turbo de témoin. Mêmes résultats en 50cc et en Élysée |
| 4 | Réussi : un seul boost de 1,0 s ×1,35. Trop tôt ou sans appui : aucun boost, et vitesse identique juste avant et juste après le changement |
| 5 | Sur une ligne droite en 150cc, le turbo fait gagner entre 0,2 et 0,6 s. Sinon, régler `RELAIS_BOOST_DURATION` |
| 6 | Avec un objet en main, l'appui de témoin ne le lance pas, même tenu 2 s. Relâcher puis appuyer après la zone le lance |
| 7 | Après un passage : stats, vitesse maximale, masse, pouvoir, portrait et étiquette du relayeur ; objet, pièces et jauge inchangés |
| 8 | 49.3 lancé 0,5 s avant la ligne : boost et protection vont à leur terme, puis le relayeur peut lancer son propre pouvoir |
| 9 | Chaque cas limite du §8 : essai rendu après une chute, turbo retenu en culbute, aucune zone au dernier tour, pause sans appui parasite, 1 → 2 tours |
| 10 | 1 000 passages de bots par niveau : taux de réussite à ±5 points de la table |
| 11 | À deux : le conducteur ne peut pas lancer l'objet, l'autre ne peut pas diriger, les rôles s'inversent à chaque passage. Un nouveau conducteur sans action pendant 1,0 s ne fait pas ralentir le kart |
| 12 | Course complète jouable au clavier, à la manette et au toucher ; menus et tableau sans débordement en 1280×720 et sur téléphone en paysage ; `screens.spec.ts` vert |
| 13 | 8 modèles visibles au plus, moins de 150 draw calls sur Paris, aucune création d'objet 3D au passage et aucune image de plus de 33 ms due au passage sur Apple Silicon |
| 14 | Après la course : aucun record ni fantôme écrit. « Rejouer » et « Nouveau relais » retrouvent les bons réglages |
| 15 | Course simple et Coalitions : leurs tests existants restent verts. Pas de tests en ligne à lancer, `src/net/` n'est pas touché |

## 11. Fichiers probablement touchés (ni `SplitScreen.ts`, ni `src/net/`)

| Fichier | Changement |
|---|---|
| `src/core/types.ts` | D'abord : `RacerState.relais?` (deux pilotes, indice actif, nom du duo, passages réussis) et événement `relais` (`GameEvent`) |
| `src/core/relais.ts` 🆕 | Règles pures : tours, tirage des duos, ETA, fenêtre, tirage des bots, partage des commandes à deux |
| `src/data/relaisDuos.ts` 🆕 | Table des 21 duos |
| `src/physics/tuning.ts`, `src/physics/Kart.ts` | Constantes ; changement de stats en course (`setStats`), aujourd'hui figées à la construction |
| `src/core/RaceManager.ts` | Option `relais`, passage dans `passGate`, zone, turbo retenu, deux cerveaux par bot |
| `src/core/Game.ts`, `src/core/Input.ts` | Mode, 16 modèles et étiquettes, échange, deux entrées pour une seule vue, records et fantômes coupés |
| `src/items/ItemSystem.ts`, `src/items/powers/PowerSystem.ts` | Appui consommé, id du pouvoir lancé (`trapProof`), visuels des pouvoirs des 16 pilotes |
| `src/render/KartBatch.ts`, `src/render/KartModel.ts` | Modèles en réserve masqués, y compris visage et contour |
| `src/ui/Menus.ts`, `menuTexts.ts`, `menus.css`, `lastRace.ts` | Cartes, parcours, tours 2 ou 4, « Rejouer » avec un 2e pilote même en solo |
| `src/ui/RelaisHud.ts` 🆕, `relaisTexts.ts` 🆕, `Hud.ts`, `PowerHud.ts`, `Minimap.ts` | Jauge, prochain pilote, rôles à deux, classement, tableau, portrait |
| `src/mobile/TouchControls.ts` | Témoin dans le bouton Objet |
| `src/analytics/index.ts` | `PlayMode` : ajouter `'relais'` |
| `tests/unit/relais.test.ts` 🆕, `tests/e2e/relais.spec.ts` 🆕 | Critères du §10 |
