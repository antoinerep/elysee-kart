# Mode Conjugaison — règles prêtes à coder (v1)

Statut : étapes 1 (langue), 2 (piste) et 3 (écran) codées ; restent l’essai avec un enfant (test 17) et le mode à deux. Identifiant du mode : **`conjugaison`** ; constantes : `CONJ_*`. Les valeurs sont des choix de conception ; le §12 dit comment les confirmer et donne les premières mesures.

## 1. Résumé pour le product owner

1. On fait une course normale contre 7 adversaires. Environ trois fois par tour, une question très courte s'affiche en haut : « **Jouer · futur · nous** ».
2. Les réponses s'affichent juste dessous, dans l'ordre des voies : à gauche « jouons », à droite « jouerons ».
3. Plus loin, un portique barre la route, avec un panneau par voie. On roule sous la réponse de son choix.
4. **Bonne réponse : turbo**, plus long à partir de trois bonnes réponses de suite. **Mauvaise réponse : petit coup de frein**, et la bonne forme s'affiche. Pile entre deux voies : « Abstention ! », ni turbo ni frein.
5. Une question ratée revient plus tard dans la même course, pour se rattraper.
6. Quatre niveaux : **CE2 (choisi par défaut)**, CM1-CM2, Collège et Académie. La vitesse se règle à part.
7. À la fin : la place, les bonnes réponses, la meilleure série, et chaque faute avec la bonne forme.

**Le niveau CE2 est fait pour les plus jeunes** : présent, futur, imparfait et passé composé ; verbes en -er et dix verbes courants ; deux réponses, jamais de phrase longue ; vitesse la plus basse, 12 secondes pour lire, frein léger, adversaires qui se trompent souvent.

**Choix à confirmer**

| Sujet | Choix proposé | Autre possibilité |
|---|---|---|
| Objets et pouvoirs | **Retirés** : on lit tranquillement, et c'est la conjugaison qui fait gagner | Les garder, pour une course plus agitée |
| Adversaires | Ils ont **chacun leur question** : les suivre n'aide pas | Même question pour tous, mais il suffirait de les copier |
| Phrases à trou | À partir du CM1 seulement : trop longues à lire en roulant au CE2 | Quelques phrases de trois mots au CE2 |
| Entre deux voies | « Abstention », sans effet | Compter une faute |
| À deux | Dans une 2e étape, avec **un niveau par joueur** (utile entre oncle et neveu) | Seul uniquement |
| Anglais et allemand | Mode proposé comme **exercice de français** | Le masquer |

Les niveaux suivent l'ordre habituel d'apprentissage. Ils n'ont pas été comparés ligne à ligne aux programmes officiels : un avis d'enseignant serait utile.

## 2. Règles de course

| Sujet | Règle |
|---|---|
| Concurrents, départ, tours, classement, arrivée, contresens | Ceux de la course simple : 8 karts, 3 tours par défaut |
| Vitesse | Les 4 niveaux habituels, choisis à part du niveau scolaire. Présélection : **50cc au CE2**, 100cc en CM1-CM2 et au Collège, 150cc à l'Académie |
| Boîtes à objets, objets, pouvoirs, jauge | **Absents**, pour le joueur et les bots. Trois raisons : un tir reçu devant le portique ferait rater une réponse connue ; certains pouvoirs cachent ou barrent la route ; les boîtes occupent les lignes droites dont les portiques ont besoin |
| Pièces | Gardées, sauf de 60 m avant à 10 m après un portique : elles attireraient vers une voie |
| Drift, figures, tremplins, vol plané, pads, raccourcis, aspiration | Inchangés |
| Circuits et variantes | Tous ceux où l'on peut poser assez de portiques (§3.2). En miroir, les textes restent à l'endroit |
| Branchement | Option propre dans `RaceOptions`, comme `relais`. **Ne pas utiliser `rules`**, qui remplace les tours et le classement |

## 3. Portiques

### 3.1 Voies

Un portique couvre toute la largeur, **jusqu'aux murs**. La route fait 16 à 18 m de large selon le circuit (`roadHalfWidth` de 8 à 9 m).

| Réponses | Limites entre voies (`lateral`, R = `roadHalfWidth`) | Largeur d'une voie |
|---|---|---|
| 2 (CE2) | 0 | 8 à 9 m, bas-côté en plus |
| 3 (autres niveaux) | −R/3 et +R/3 | 5,3 à 6 m, bas-côté en plus pour les voies extérieures |

- Le résultat dépend du **centre du kart** à l'instant où il franchit le plan du portique, interpolé entre deux pas de physique.
- **Abstention** : centre à moins de 0,35 m d'une limite. Ni turbo ni frein, la bonne forme s'affiche, la série repart à zéro. Au CE2, rouler toujours au milieu ne donne donc jamais de turbo.
- Impossible de contourner un portique : les voies extérieures vont jusqu'aux murs, et aucun portique n'est posé le long d'un raccourci.
- Seul le premier passage de chaque tour compte. Faire demi-tour ne redonne pas de chance.
- Les poteaux sont derrière les murs et le bas des panneaux est à 3,5 m du sol : aucune collision. Au sol, des tirets séparent les voies sur les 40 m qui précèdent.

### 3.2 Placement

Calcul automatique et déterministe, comme `src/coins/placement.ts`, avec la courbure de `TrackSampler`. Une abscisse `s` convient si toutes ces conditions sont vraies :

| Condition | Valeur |
|---|---|
| Route presque droite | Rayon ≥ 80 m de `s − 45` à `s + 25` |
| Sol | `sampleGround` ne rend que `road`, `dirt` ou `cobbles` de `s − 45` à `s + 10`, au centre et à ±(R − 0,5) et entre les deux : pas de pad, de tremplin ni d'eau |
| Tremplins | Hors de 50 m avant à 90 m après le pied |
| Vol plané | Hors de 50 m avant le tremplin à 60 m après `landingT` |
| Raccourcis | Hors de 40 m avant `entryT` à 40 m après `exitT` |
| Ligne de départ | Hors de 60 m avant à 120 m après |
| Obstacles mobiles, ponts bas, tunnels, décor au-dessus de la route | Table d'exclusions par circuit (`CONJ_GATE_EXCLUDE`), remplie après examen des captures : `TrackData` ne donne ni la hauteur libre ni le trajet des obstacles |

Le nombre et l'écart dépendent du niveau. L'écart se mesure aussi entre le dernier portique d'un tour et le premier du suivant.

| | CE2 | Autres niveaux |
|---|---|---|
| Portiques par tour : visé, minimum, maximum | 3, 2, 4 | 4, 3, 5 |
| Écart normal | ≥ 300 m | ≥ 250 m |
| Écart assoupli | ≥ 270 m | ≥ 225 m |

On garde les positions les mieux réparties. On en pose un de plus que visé quand la longueur du circuit vaut au moins 1,5 fois l'écart normal par portique (1 800 m au CE2, 1 875 m ailleurs). 220 m d'écart assoupli laissait 5,46 s de lecture à Marseille, sous le plancher de 5,5 s : d'où 225 m. Sur des circuits de 1,3 à 2,2 km, cela donne 6 à 12 questions en 3 tours au CE2, et 9 à 15 aux autres niveaux.

**S'il n'y en a pas autant que visé**, assouplir dans cet ordre : rayon 60 m, puis écart assoupli. S'il y en a encore moins que le minimum, la carte du circuit est grisée avec « Pas assez de lignes droites pour ce niveau ». Les boîtes à objets sont absentes du mode, donc sans effet ; si elles revenaient, garder 40 m d'écart.

**Résultat** (`placeGates`, les variantes comme le circuit normal sauf mention) :

| Circuit | CE2 | Autres niveaux |
|---|---|---|
| Paris, Paris en grève, Berlin | 4 | 5, 4, 4 |
| Hambourg (et pluie), Rome, Bruxelles, Londres | 3 | 4 |
| Marseille | 3 | 3 |
| Monistrol, Lille | 2 | 3 |
| Lyon (et nuit), Repas présidentiel | 2 | Grisés |
| Circuit d'essai, Venise, La Chambre | Grisés (1 seul) | Grisés |

La liste des circuits grisés est écrite dans `CONJ_TRACKS_TOO_SHORT` (le menu n'a pas à construire les circuits) et vérifiée par le test 6. À Lille, le premier portique est dans la cour de la Vieille Bourse, à ciel ouvert : ses colonnes le cachent en partie de loin. L'exclure griserait Lille à tous les niveaux.

### 3.3 Temps de lecture

La question apparaît quand le temps restant est inférieur ou égal au temps du niveau. Calcul : `distance / max(vitesse, vmax du kart)`. Elle attend la fin du message précédent. Celle du premier portique s'affiche dès le compte à rebours.

| Niveau et vitesse présélectionnée | vmax (kart moyen) | Temps visé | Distance | Plancher accepté |
|---|---|---|---|---|
| **CE2, 50cc** | 22,4 m/s | **12 s** | 269 m | **8 s** |
| CM1-CM2 et Collège, 100cc | 25,2 m/s | 9 s | 227 m | 5,5 s |
| Académie, 150cc | 28,0 m/s | 9 s | 252 m | 4,5 s |
| Pour mémoire : Élysée | 30,8 m/s | 9 s | 277 m | — |

**Vérification pour un CE2.** Hypothèse prudente : un lecteur lent, à 50 mots par minute, soit 1,2 s par mot. La question et les deux réponses font 5 à 7 mots : 6 à 8,5 s de lecture. Il reste 1,5 à 2 s pour choisir et 1 s pour changer de voie. 12 s suffisent ; dans le pire cas (écart de 270 m, 10 pièces, turbo, message de 2,5 s), il reste environ 8 s, ce qui convient à presque toutes les questions, surtout au présent, au futur et à l'imparfait.

Ralentir pour réfléchir est permis à tous les niveaux ; on y perd seulement du temps. Si un joueur choisit le CE2 en 150cc, le jeu l'accepte mais affiche : « Plus vite, c'est moins de temps pour lire. »

### 3.4 Effets

| Résultat | CE2 | Autres niveaux |
|---|---|---|
| Bonne réponse | Turbo 1,2 s ×1,35 (≈ 0,5 s gagnée) | Le même |
| 3e bonne réponse de suite et suivantes | Turbo 1,6 s ×1,35 (≈ 0,7 s gagnée) | Le même |
| Mauvaise réponse | **Frein léger : 0,8 s, vmax ×0,75** (≈ 0,3 s perdue) | 1,2 s, vmax ×0,6 (≈ 0,5 à 0,6 s perdue) |
| Abstention | Rien | Rien |

- Turbo : `applyBoost`. Frein : `cancelBoost()`, puis `applySlow`. Le joueur garde toute sa direction : ni culbute, ni secousse.
- Une réponse vaut donc 0,8 à 1,2 s d'écart : assez pour compter, pas assez pour perdre la course sur une faute.
- Au CE2, une bonne réponse rapporte plus qu'une mauvaise ne coûte.
- Les effets s'appliquent même en l'air ou en drift.

## 4. Adversaires

- **Chaque bot a sa propre question**, invisible. Il garde sa trajectoire normale : il ne choisit pas de voie et n'en change pas pour un portique.
- Au passage, un tirage indépendant de sa voie décide : réussi = turbo de 1,2 s ; raté = le frein du niveau du joueur. Sa voie et son résultat n'apprennent donc rien. Les bots n'ont ni série ni abstention.
- Générateur aléatoire séparé, pour ne pas changer les autres tirages de la course.
- Aucun son, message ni coche pour les bots.
- Au premier départ dans ce mode : « Chacun sa question : inutile de copier les autres ! »

| Bonnes réponses des bots | 50cc | 100cc | 150cc | Élysée |
|---|---|---|---|---|
| **CE2** | **30 %** | 35 % | 45 % | 60 % |
| Autres niveaux | 45 % | 60 % | 72 % | 85 % |

En 50cc au CE2, les bots ne gagnent donc presque rien aux portiques, et leur pilotage est déjà le plus lent du jeu (DESIGN.md § 6.0).

## 5. Niveaux

| | **CE2 (par défaut)** | CM1-CM2 | Collège | Académie |
|---|---|---|---|---|
| Réponses | **2** | 3 | 3 | 3 |
| Temps | Présent, futur, imparfait, passé composé | + impératif, conditionnel présent, passé simple (il, ils) | + passé simple (toutes personnes), subjonctif présent, plus-que-parfait | + futur antérieur, conditionnel passé, subjonctif imparfait (il, ils) |
| Verbes | Liste A et 1er groupe « CE2 » | + liste B, 2e groupe, reste du 1er groupe | + liste C | + liste D |
| Phrases à trou | **Jamais** | 1 question sur 3 | 1 sur 3 | 1 sur 3 |

**Nom du présent** : « présent » au CE2 et en CM1-CM2, « présent de l'indicatif » au Collège et à l'Académie, où le subjonctif présent est aussi appris. Vaut pour la question, la consigne et l'aide du bilan.

**Règles propres au CE2**
- Question en trois éléments seulement : « Jouer · futur · nous ». 32 caractères au plus.
- Répartition : présent 35 %, futur 25 %, imparfait 20 %, passé composé 20 %.
- Les fausses réponses ne viennent **que des quatre temps du CE2**. Pas de « voterais » face à « voterai » : l'enfant n'a pas appris le conditionnel.
- Au passé composé avec être, seule la personne « il » est demandée : l'accord du participe vient au niveau suivant.
- La première question de la course est au présent, avec être, avoir ou un verbe en -er.

**Règles communes**
- Aux autres niveaux, environ 70 % des questions portent sur les nouveautés du niveau, le reste sur les précédents.
- À tout niveau, une fausse réponse vient d'un temps déjà vu à ce niveau, ou de la liste des fautes classiques (§7.5).
- Personnes : je, tu, il ou elle, nous, vous, ils ou elles.
- **Le temps est toujours écrit**, même dans une phrase. « Demain » ou « hier » ne suffit jamais à départager deux réponses.

## 6. Produire une question sans erreur

### 6.1 Règle

1. Tirer un temps, un verbe et une personne permis. Écarter les trios déjà vus dans la course.
2. Calculer l'ensemble **`accepted`** : la forme affichée et ses variantes admises.
3. Construire les fausses réponses avec les recettes du §6.2.
4. **Retirer toute réponse qui est dans `accepted`**, les doublons et la liste interdite du §6.3. La comparaison se fait lettre à lettre, accents compris.
5. S'il reste trop peu de fausses réponses, **jeter la question** et recommencer. Au bout de 20 essais, prendre une question toute prête du §8, qui est sûre.
6. Tirer les voies dans un sac équilibré : chaque voie est bonne aussi souvent que les autres, jamais plus de deux fois de suite.

Une question ratée ou abstenue revient **une fois**, après au moins 2 autres questions, avec des voies retirées au sort. S'il ne reste pas assez de portiques, elle ne revient pas.

Les questions sont préparées entre deux portiques, jamais dans le pas de physique.

### 6.2 Recettes de fausses réponses

| # | Recette | Exemple (bonne réponse → fausse) | Aide affichée au bilan |
|---|---|---|---|
| R1 | Même temps, autre personne | ils votent → vote | « Regarde bien qui fait l'action. » |
| R2 | Même personne, temps voisin | nous gouvernerons → gouvernerions | « Futur : -rons. Conditionnel : -rions. » |
| R3 | Faute classique, **écrite à la main** (§7.5) | vous dites → disez | « Verbe irrégulier : à connaître par cœur. » |
| R4 | Infinitif à la place du participe | a voté → a voter | « Après avoir ou être : participe passé. » |
| R5 | Mauvais auxiliaire | est allé → a allé | « Aller se conjugue avec être. » (nom du verbe) |
| R6 | Mauvais accord avec être (à partir du CM1) | elles sont arrivées → arrivés | « Avec être, on accorde avec le sujet. » |

**Temps voisins (R2)**
- CE2 : présent ↔ futur, présent ↔ imparfait.
- Ensuite : futur ↔ conditionnel présent ; imparfait ↔ passé simple ; présent ↔ subjonctif présent ; passé composé ↔ plus-que-parfait ; futur antérieur ↔ conditionnel passé ; subjonctif imparfait ↔ passé simple ; impératif → infinitif. Un couple ne sert que si ses deux temps ont été vus ; sinon, prendre ceux du CE2.
- L'aide de R2 dépend du couple : une ligne par couple, dans le fichier des textes.

**Priorité** : R3 si elle existe, puis une réponse qui se prononce pareil (R1, R2 ou R4), puis le reste. Au CE2, au plus une question sur deux oppose deux formes qui se prononcent pareil. Jamais de lettres mélangées au hasard.

### 6.3 Pièges à exclure

| Piège | Règle |
|---|---|
| Deux temps, même forme (« il finit » : présent et passé simple ; « nous votions » : imparfait et subjonctif) | Le temps est écrit, et l'étape 4 retire la fausse réponse identique |
| Verbes à deux conjugaisons : payer et tous les -ayer, asseoir, bénir, haïr | **Absents de la banque** |
| 1990, verbes comme céder, espérer, répéter (espérerai / espèrerai) | **Absents de la banque** |
| 1990, verbes en -eler et -eter (ruissèle / ruisselle) | Seuls appeler et jeter, que la réforme ne change pas, et acheter |
| 1990, accent circonflexe : connaître et naître | On affiche « connaît, connaîtra, naît, naîtra ». `accepted` contient aussi « connait, naitra… » : jamais proposées comme fautes |
| Accent resté obligatoire (il fut / qu'il fût) | Bonne fausse réponse, permise à l'Académie |
| « je puis » | Admis pour « je peux » : jamais proposé comme faute |
| « que nous veuillions », « que vous veuilliez » | Jamais proposés comme fautes |
| Impératif de vouloir, pouvoir, devoir, valoir, naître | Pas de question |
| Verbes à deux auxiliaires (sortir, entrer, monter, descendre, passer…) | Sortir : aucune question à un temps composé. Les autres sont absents |
| Accord avec avoir (« la loi qu'elle a votée » est juste) | Pas de fausse réponse sur l'accord hors d'une phrase. Dans une phrase, complément absent ou placé **après** le verbe |
| Accord avec être pour je, tu, nous, vous | Genre inconnu : ces personnes ne sont pas demandées. Seulement il, elle, ils, elles (au CE2 : il) |
| Conditionnel passé 2e forme (« il eût voté ») | Juste aussi : jamais proposé comme faute |
| « Vas-y », « parles-en » | Aucun impératif suivi de « y » ou « en » |
| Durer | Seulement il, elle, ils, elles |

**Élision** : les réponses n'ont pas de pronom. La forme complète, avec pronom, apparaît dans le résultat : « j' » devant voyelle ou h muet, et « que », « qu' » au subjonctif (« qu'il finisse », « que j'aille »).

## 7. Banque de verbes

Trois étages : le code génère les verbes réguliers, lit les formes irrégulières dans les tables, puis compose les temps restants par règle. **Un test compare toutes les formes générées à un fichier de référence relu par une personne** (§12, critère 1).

### 7.1 Règles communes à tous les verbes

| Temps | Construction |
|---|---|
| Imparfait | « nous » du présent sans -ons, + ais, ais, ait, ions, iez, aient. Exception : être → **ét-** (étais, étais, était, étions, étiez, étaient) |
| Futur | Radical du futur + ai, as, a, ons, ez, ont |
| Conditionnel présent | Même radical + ais, ais, ait, ions, iez, aient |
| Subjonctif présent | « ils » du présent sans -ent, + e, es, e, ent ; nous et vous = imparfait. Exceptions : §7.4 |
| Impératif | Présent de tu, nous, vous. Le -s de tu tombe si la forme finit en -es, et pour aller (« va »). Exceptions : §7.4 |
| Passé simple en -a | ai, as, a, âmes, âtes, èrent |
| Passé simple en -i | is, is, it, îmes, îtes, irent |
| Passé simple en -u | us, us, ut, ûmes, ûtes, urent |
| Passé simple en -in (venir, tenir) | ins, ins, int, înmes, întes, inrent |
| Subjonctif imparfait (il, ils) | « il » : passé simple de « il » avec un accent circonflexe, et un -t s'il manque (votât, finît, fût, vînt). « ils » : passé simple de « tu » + -sent (votassent, finissent, fussent, vinssent) |
| Passé composé | Auxiliaire au présent + participe |
| Plus-que-parfait | Auxiliaire à l'imparfait + participe |
| Futur antérieur | Auxiliaire au futur + participe |
| Conditionnel passé | Auxiliaire au conditionnel présent + participe |

Auxiliaire **être** : aller, venir, partir, naître, arriver, rester. Tous les autres : avoir. Accord avec être : rien, -e, -s, -es (allé, allée, allés, allées).

### 7.2 Verbes réguliers

**1er groupe, « CE2 » (16)** : jouer, parler, chanter, danser, regarder, écouter, aimer, donner, gagner, rouler, chercher, trouver, inviter, voter, arriver, rester.

**1er groupe, simples, à partir du CM1 (8)** : gouverner, proposer, discuter, décider, freiner, déraper, laisser, durer.

**1er groupe, particuliers, à partir du CM1 (17)** : oublier, étudier, négocier, manger, voyager, partager, avancer, annoncer, commencer, nettoyer, employer, appuyer, acheter, mener, appeler, jeter, créer.

**2e groupe, à partir du CM1 (8)** : finir, choisir, réussir, réfléchir, applaudir, ralentir, unir, élargir.

Modèles complets (je, tu, il, nous, vous, ils ; impératif : tu, nous, vous) :

| Temps | gouverner | finir |
|---|---|---|
| Présent | gouverne, gouvernes, gouverne, gouvernons, gouvernez, gouvernent | finis, finis, finit, finissons, finissez, finissent |
| Imparfait | gouvernais, gouvernais, gouvernait, gouvernions, gouverniez, gouvernaient | finissais, finissais, finissait, finissions, finissiez, finissaient |
| Futur | gouvernerai, gouverneras, gouvernera, gouvernerons, gouvernerez, gouverneront | finirai, finiras, finira, finirons, finirez, finiront |
| Conditionnel | gouvernerais, gouvernerais, gouvernerait, gouvernerions, gouverneriez, gouverneraient | finirais, finirais, finirait, finirions, finiriez, finiraient |
| Passé simple | gouvernai, gouvernas, gouverna, gouvernâmes, gouvernâtes, gouvernèrent | finis, finis, finit, finîmes, finîtes, finirent |
| Subjonctif présent | gouverne, gouvernes, gouverne, gouvernions, gouverniez, gouvernent | finisse, finisses, finisse, finissions, finissiez, finissent |
| Subjonctif imparfait (il, ils) | gouvernât, gouvernassent | finît, finissent |
| Impératif | gouverne, gouvernons, gouvernez | finis, finissons, finissez |
| Participe | gouverné | fini |

Particularités du 1er groupe :

| Verbes | Règle | Formes de contrôle |
|---|---|---|
| -ger | « ge » devant a, â et o | mange, mangeons, mangent ; mangeais, mangions ; mangeai, mangea, mangeâmes, mangèrent ; mangerai |
| -cer | « ç » devant a, â et o | avance, avançons, avancent ; avançais, avancions ; avançai, avança, avançâmes, avancèrent ; avancerai |
| -oyer, -uyer | « i » devant un e muet, futur compris | nettoie, nettoies, nettoie, nettoyons, nettoyez, nettoient ; nettoierai ; nettoyions ; appuie, appuyons, appuient ; appuierai |
| -ier | Rien ne tombe : deux « i » à l'imparfait et au subjonctif | oublie, oublions ; oubliions, oubliiez ; oublierai |
| acheter, mener | « è » devant un e muet, futur compris | achète, achetons, achètent ; achèterai ; mène, menons, mènent ; mènerai |
| appeler, jeter | Consonne doublée devant un e muet, futur compris | appelle, appelons, appellent ; appellerai ; jette, jetons, jettent ; jetterai |
| créer | Régulier, é toujours gardé | crée, crées, crée, créons, créez, créent ; créais, créions ; créerai ; créai, créèrent ; créé |

### 7.3 Verbes irréguliers (51)

Présent : je, tu, il, nous, vous, ils. Futur : « je ». Passé simple : je, puis ils ; la série (§7.1) donne le reste. Imparfait, conditionnel, subjonctif et impératif suivent les règles du §7.1 et les exceptions du §7.4.

**Liste A — CE2**

| Verbe | Présent | Futur | Passé simple | Participe |
|---|---|---|---|---|
| être | suis, es, est, sommes, êtes, sont | serai | fus, furent | été |
| avoir | ai, as, a, avons, avez, ont | aurai | eus, eurent | eu |
| aller | vais, vas, va, allons, allez, vont | irai | allai, allèrent | allé |
| faire | fais, fais, fait, faisons, faites, font | ferai | fis, firent | fait |
| dire | dis, dis, dit, disons, dites, disent | dirai | dis, dirent | dit |
| venir | viens, viens, vient, venons, venez, viennent | viendrai | vins, vinrent | venu |
| pouvoir | peux, peux, peut, pouvons, pouvez, peuvent | pourrai | pus, purent | pu |
| voir | vois, vois, voit, voyons, voyez, voient | verrai | vis, virent | vu |
| vouloir | veux, veux, veut, voulons, voulez, veulent | voudrai | voulus, voulurent | voulu |
| prendre | prends, prends, prend, prenons, prenez, prennent | prendrai | pris, prirent | pris |

Formes de contrôle à l'imparfait : étais, avais, allais, faisais, disais, venais, pouvais, voyais (nous voyions), voulais, prenais.

**Liste B — CM1-CM2**

| Verbe | Présent | Futur | Passé simple | Participe |
|---|---|---|---|---|
| savoir | sais, sais, sait, savons, savez, savent | saurai | sus, surent | su |
| devoir | dois, dois, doit, devons, devez, doivent | devrai | dus, durent | dû |
| mettre | mets, mets, met, mettons, mettez, mettent | mettrai | mis, mirent | mis |
| tenir | tiens, tiens, tient, tenons, tenez, tiennent | tiendrai | tins, tinrent | tenu |
| partir | pars, pars, part, partons, partez, partent | partirai | partis, partirent | parti |
| sortir | sors, sors, sort, sortons, sortez, sortent | sortirai | sortis, sortirent | sorti |
| courir | cours, cours, court, courons, courez, courent | courrai | courus, coururent | couru |
| lire | lis, lis, lit, lisons, lisez, lisent | lirai | lus, lurent | lu |
| écrire | écris, écris, écrit, écrivons, écrivez, écrivent | écrirai | écrivis, écrivirent | écrit |
| boire | bois, bois, boit, buvons, buvez, boivent | boirai | bus, burent | bu |
| croire | crois, crois, croit, croyons, croyez, croient | croirai | crus, crurent | cru |
| connaître | connais, connais, connaît, connaissons, connaissez, connaissent | connaîtrai | connus, connurent | connu |

**Liste C — Collège**

| Verbe | Présent | Futur | Passé simple | Participe |
|---|---|---|---|---|
| recevoir | reçois, reçois, reçoit, recevons, recevez, reçoivent | recevrai | reçus, reçurent | reçu |
| envoyer | envoie, envoies, envoie, envoyons, envoyez, envoient | enverrai | envoyai, envoyèrent | envoyé |
| vivre | vis, vis, vit, vivons, vivez, vivent | vivrai | vécus, vécurent | vécu |
| suivre | suis, suis, suit, suivons, suivez, suivent | suivrai | suivis, suivirent | suivi |
| battre | bats, bats, bat, battons, battez, battent | battrai | battis, battirent | battu |
| répondre | réponds, réponds, répond, répondons, répondez, répondent | répondrai | répondis, répondirent | répondu |
| défendre | défends, défends, défend, défendons, défendez, défendent | défendrai | défendis, défendirent | défendu |
| ouvrir | ouvre, ouvres, ouvre, ouvrons, ouvrez, ouvrent | ouvrirai | ouvris, ouvrirent | ouvert |
| dormir | dors, dors, dort, dormons, dormez, dorment | dormirai | dormis, dormirent | dormi |
| servir | sers, sers, sert, servons, servez, servent | servirai | servis, servirent | servi |
| naître | nais, nais, naît, naissons, naissez, naissent | naîtrai | naquis, naquirent | né |
| craindre | crains, crains, craint, craignons, craignez, craignent | craindrai | craignis, craignirent | craint |
| conduire | conduis, conduis, conduit, conduisons, conduisez, conduisent | conduirai | conduisis, conduisirent | conduit |
| rire | ris, ris, rit, rions, riez, rient | rirai | ris, rirent | ri |
| valoir | vaux, vaux, vaut, valons, valez, valent | vaudrai | valus, valurent | valu |
| élire | élis, élis, élit, élisons, élisez, élisent | élirai | élus, élurent | élu |
| promettre | promets, promets, promet, promettons, promettez, promettent | promettrai | promis, promirent | promis |

**Liste D — Académie**

| Verbe | Présent | Futur | Passé simple | Participe |
|---|---|---|---|---|
| convaincre | convaincs, convaincs, convainc, convainquons, convainquez, convainquent | convaincrai | convainquis, convainquirent | convaincu |
| résoudre | résous, résous, résout, résolvons, résolvez, résolvent | résoudrai | résolus, résolurent | résolu |
| acquérir | acquiers, acquiers, acquiert, acquérons, acquérez, acquièrent | acquerrai | acquis, acquirent | acquis |
| coudre | couds, couds, coud, cousons, cousez, cousent | coudrai | cousis, cousirent | cousu |
| moudre | mouds, mouds, moud, moulons, moulez, moulent | moudrai | moulus, moulurent | moulu |
| bouillir | bous, bous, bout, bouillons, bouillez, bouillent | bouillirai | bouillis, bouillirent | bouilli |
| accueillir | accueille, accueilles, accueille, accueillons, accueillez, accueillent | accueillerai | accueillis, accueillirent | accueilli |
| conclure | conclus, conclus, conclut, concluons, concluez, concluent | conclurai | conclus, conclurent | conclu |
| peindre | peins, peins, peint, peignons, peignez, peignent | peindrai | peignis, peignirent | peint |
| joindre | joins, joins, joint, joignons, joignez, joignent | joindrai | joignis, joignirent | joint |
| fuir | fuis, fuis, fuit, fuyons, fuyez, fuient | fuirai | fuis, fuirent | fui |
| émouvoir | émeus, émeus, émeut, émouvons, émouvez, émeuvent | émouvrai | émus, émurent | ému |

### 7.4 Exceptions écrites en entier

| Verbe | Subjonctif présent | Impératif |
|---|---|---|
| être | sois, sois, soit, soyons, soyez, soient | sois, soyons, soyez |
| avoir | aie, aies, ait, ayons, ayez, aient | aie, ayons, ayez |
| aller | aille, ailles, aille, allions, alliez, aillent | va, allons, allez |
| faire | fasse, fasses, fasse, fassions, fassiez, fassent | (règle) fais, faisons, faites |
| pouvoir | puisse, puisses, puisse, puissions, puissiez, puissent | Aucun |
| savoir | sache, saches, sache, sachions, sachiez, sachent | sache, sachons, sachez |
| vouloir | veuille, veuilles, veuille, voulions, vouliez, veuillent | Pas de question |
| valoir | vaille, vailles, vaille, valions, valiez, vaillent | Pas de question |

Contrôles de la règle du subjonctif : vienne, venions, viennent ; prenne, prenions, prennent ; boive, buvions, boivent ; voie, voyions, voient ; envoie, envoyions, envoient ; reçoive, recevions, reçoivent ; rie, riions, rient ; acquière, acquérions, acquièrent ; convainque, convainquions, convainquent ; couse, cousions, cousent ; conclue, concluions, concluent.

### 7.5 Fautes classiques (R3)

Chaque ligne ne sert que pour le temps indiqué. En gras : celles du CE2.

| Temps | Bonne forme → fausse réponse |
|---|---|
| Présent | **vous faites → faisez** ; **vous dites → disez** ; **ils voient → voyent** ; **nous prenons → prendons** ; ils croient → croivent ; nous buvons → boivons ; il résout → résoud ; il peint → peind ; il craint → craind ; il joint → joind ; nous cousons → coudons ; nous moulons → moudons ; il convainc → convainct ; il conclut → conclue ; il bout → bouille ; il acquiert → acquérit |
| Futur | **j'irai → allerai** ; **je verrai → voirai** ; **il viendra → venira** ; **je pourrai → pourai** ; **nous voudrons → voulerons** ; il tiendra → tenira ; il courra → courira ; nous saurons → saverons ; j'enverrai → envoyerai ; il recevra → recevera ; il vivra → vivera ; il conclura → concluera ; il accueillera → accueillira ; il acquerra → acquérira ; il bouillira → bouera |
| Passé simple | ils prirent → prendirent ; il vécut → vivit ; il naquit → naissa ; ils conclurent → concluèrent ; il cousit → couda ; il résolut → résolva |
| Subjonctif présent | que je voie → voye ; que je sache → save ; qu'il soit → soye ; qu'il ait → aie ; que je fasse → faise ; que je puisse → peuve |
| Participe (temps composés) | **pris → prendu** ; ouvert → ouvri ; résolu → résoudu ; cousu → coudu ; vécu → vivu ; peint → peindu |

## 8. Questions toutes prêtes

Écrites en toutes lettres : le code ne les fabrique pas. Toute nouvelle ligne demande une relecture. Elles servent aussi de secours (§6.1).

### 8.1 CE2 : questions courtes

| Question | Bonne | Fausse |
|---|---|---|
| Être · présent · nous | sommes | êtes |
| Avoir · présent · ils | ont | sont |
| Jouer · présent · tu | joues | joue |
| Voter · présent · ils | votent | vote |
| Faire · présent · vous | faites | faisez |
| Aller · futur · je | irai | allerai |
| Jouer · futur · nous | jouerons | jouons |
| Être · futur · tu | seras | étais |
| Avoir · imparfait · elle | avait | a |
| Danser · imparfait · ils | dansaient | dansait |
| Gagner · passé composé · je | ai gagné | ai gagner |
| Aller · passé composé · il | est allé | a allé |

### 8.2 CM1 et au-dessus : phrases à trou

Deux lignes au plus, environ 50 caractères. Aucune personne, aucun parti réel : on rit du métier, des réunions et du goûter.

| Niveau | Phrase et consigne | Bonne | Fausses |
|---|---|---|---|
| CM1-CM2 | Les ministres ___ leur cartable. (chercher, présent) | cherchent | cherche · cherches |
| CM1-CM2 | Autrefois, le député ___ à vélo. (rouler, imparfait) | roulait | roulais · roulaient |
| CM1-CM2 | Demain, nous ___ après le goûter. (voter, futur) | voterons | votons · voterions |
| CM1-CM2 | Vous ___ encore un discours ? (faire, présent) | faites | faisez · fait |
| CM1-CM2 | Les micros ___ très fatigués. (être, imparfait) | étaient | était · étais |
| CM1-CM2 | Hier, la réunion ___ onze heures. (durer, passé composé) | a duré | a durer · a durée |
| CM1-CM2 | ___ la parole à votre voisin ! (laisser, impératif, vous) | Laissez | Laisser · Laissé |
| CM1-CM2 | Élu, je ___ une sieste nationale. (proposer, conditionnel présent) | proposerais | proposerai · proposerait |
| CM1-CM2 | Elles ___ en retard, en tracteur. (arriver, passé composé) | sont arrivées | sont arrivés · ont arrivé |
| CM1-CM2 | Les urnes ___ aussitôt. (partir, passé simple) | partirent | partir · partaient |
| Collège | Il faut que nous ___ un compromis avant midi. (trouver, subjonctif présent) | trouvions | trouvons · trouverons |
| Collège | Il faut que le rapport ___ sur dix pages. (tenir, subjonctif présent) | tienne | tient · tiendra |
| Collège | Le discours ___ tard et chacun applaudit. (finir, passé simple) | finit | finis · finissait |
| Collège | L'huissier ___ les clés sur la tribune. (oublier, plus-que-parfait) | avait oublié | avait oublier · avait oubliée |
| Académie | Tu ___ le café de la séance de nuit. (moudre, présent de l'indicatif) | mouds | moud · moules |
| Académie | Ils ___ la question avant le dessert. (résoudre, futur) | résoudront | résoudraient · résolveront |
| Académie | Quand vous ___ cette loi, il fera jour. (lire, futur antérieur) | aurez lu | auriez lu · avez lu |
| Académie | On craignait que la séance ne ___ jamais. (finir, subjonctif imparfait) | finît | finit · finisse |

## 9. Affichage, son et textes

### 9.1 Pourquoi les réponses sont aussi en haut de l'écran

À la vitesse maximale, le champ de vision vertical est de 85°. Un objet de `h` mètres, à `d` mètres, mesure donc `hauteur de l'écran × h / (1,83 × d)` pixels. Les voies du CE2 sont plus larges : ses lettres mesurent 0,8 m au lieu de 0,55 m.

| Écran (hauteur) | Lettre de 0,8 m (CE2), lisible (10 px) à | Lettre de 0,55 m, lisible à | Symbole de 1,6 m, visible (12 px) à |
|---|---|---|---|
| 1080 px | 47 m, soit 2,1 s en 50cc | 32 m, soit 1,2 s en 150cc | 79 m |
| 720 px | 31 m, soit 1,4 s | 22 m, soit 0,8 s | 52 m |
| Téléphone, 375 px | 16 m, soit 0,7 s | 11 m, soit 0,4 s | 27 m |

Un texte posé seulement sur la route arriverait trop tard, surtout pour un lecteur de CE2. Le bandeau sert donc à **lire**, le portique à **viser**.

### 9.2 Bandeau

| Élément | Règle |
|---|---|
| Place | En haut au centre, 22 % de la hauteur au plus. Sur téléphone, position et tour passent sous la minimap. Rien au milieu ni en bas de la route |
| Question | « Jouer · futur · nous », ou la phrase et sa consigne. CE2 : 30 px sur ordinateur, 22 px sur téléphone. Autres : 26 et 20 px |
| Réponses | Une case par voie, **dans l'ordre de la route** : symbole et texte. CE2 : 30 et 22 px. Autres : 24 et 18 px |
| Police | Celle du jeu si « a », « é », « è » et « ê » y sont bien distincts ; sinon police système. Minuscules, jamais tout en capitales |
| Voie actuelle | Case à bord épais et petit kart dessous, mis à jour en direct ; aucune case entre deux voies |
| Temps restant | Fine barre sous la question, sans tic-tac ni clignotement |
| Score | « ✓ 5/7 · série 3 » près de la position |

**Symboles** : ● à gauche, ▲ au milieu, ■ à droite ; ● et ■ à deux voies. Mêmes symboles sur le bandeau et le portique. Les voies sont **toutes de la même couleur** : aucune ne semble « bonne » d'avance.

**Résultat** : « ✓ » et cadre plein, ou « ✗ » et cadre barré. La couleur (bleu ou orange) ne fait que s'ajouter.

### 9.3 Portique

- Panneaux crème, texte bleu nuit, symbole de 1,6 m. Lettres réduites si le mot dépasse 4,8 m à trois voies, 7 m à deux. Brouillard désactivé sur les panneaux.
- Seul le prochain portique porte des réponses. Les autres montrent « ? ».
- Après le passage du joueur, le bon panneau garde une grande coche pendant 1,2 s.
- Au plus 4 draw calls : structures instanciées, un seul maillage de panneaux avec une texture partagée, tirets au sol. La texture est redessinée une fois par question, juste après le portique précédent.

### 9.4 Son

- Bonne réponse : deux notes montantes, plus aiguës avec la série. Mauvaise réponse : « pouêt » doux, jamais de sirène.
- **Lecture de la question**, facultative et désactivée par défaut : la voix française du système lit « Jouer, au futur, nous ». Elle ne lit **pas** les réponses, qui se prononcent souvent pareil. Elle passe avant les répliques des pilotes. Le réglage est bien visible à côté du niveau CE2 ; il est masqué si aucune voix française n'existe.

### 9.5 Textes exacts

| Moment | Texte |
|---|---|
| Carte « Jouer » | **Conjugaison** — « Roule sur la bonne réponse : turbo ! » (icône ✏️) |
| Choix du pilote | « Conjugaison : choisis ton pilote » |
| Choix du circuit | « Conjugaison : choisis ton circuit et ton niveau » |
| Niveaux | « CE2 », « CM1-CM2 », « Collège », « Académie » |
| Réglage | « Lire la question à voix haute » |
| Départ, première fois | « Lis la question en haut, puis roule sous la bonne réponse. », puis « Chacun sa question : inutile de copier les autres ! » |
| Bonne réponse | « ✓ Nous jouerons ! » |
| 3e bonne réponse de suite et suivantes | « ✓ Nous jouerons ! Série de 3 : grand turbo ! » (nombre réel) |
| Mauvaise réponse | « ✗ On écrit : nous jouerons » |
| Abstention | « Entre deux voies : abstention ! On écrit : nous jouerons » |
| Question qui revient | « Deuxième essai » au-dessus de la question |
| Boutons du bilan | « Rejouer », « Changer de niveau », « Menu » |

Une bonne réponse s'affiche 1,2 s, une mauvaise ou une abstention 2,5 s. Pour l'impératif, la personne s'écrit « toi », « nous » ou « vous ».

### 9.6 Bilan de fin

- En tête : la place, puis « **7 bonnes réponses sur 9** » et « Meilleure série : 4 ».
- « **À revoir** » : une ligne par faute, par exemple « Jouer · futur · nous : ✗ jouons → ✓ **jouerons** », et l'aide de la recette. Abstention : « — → ✓ … ». Une question rattrapée porte « Rattrapée ! ». La liste défile au-delà de 4 lignes.
- Sans faute : « Rien à revoir. Même le règlement intérieur est impressionné. »

| Bonnes réponses | Mention |
|---|---|
| 100 % | « Majorité absolue : zéro faute ! » |
| 80 à 99 % | « Adopté à une large majorité ! » |
| 60 à 79 % | « Adopté après quelques corrections. » |
| 40 à 59 % | « En bonne voie : encore un petit tour ! » |
| Moins de 40 % | « Premier essai terminé. Le prochain sera meilleur ! » |

Le pourcentage porte sur tous les portiques passés, retours et abstentions compris. La mention ne dépend pas de la place.

**Records à part** (`elysee-kart.conjugaison`) : par niveau, le meilleur pourcentage et la meilleure série, sur une course terminée d'au moins 6 questions. Message : « Nouveau record de conjugaison ! ». Rien n'est lu ni écrit dans les records de temps et les fantômes. Les réponses restent sur l'appareil : elles ne partent pas dans les statistiques d'usage.

## 10. Menus, joueurs et langues

**Menu** : dans « Jouer », carte « Conjugaison » après « Relais » et avant « Tutoriel ». Avec 8 cartes, l'écran fait 4 + 4. Parcours : pilote → circuit, niveau, vitesse et tours → « Lancer la course ». **CE2 et 50cc sont choisis à la première ouverture.** Changer de niveau remet la vitesse conseillée, que l'on peut ensuite modifier. Niveau, vitesse et lecture vocale sont mémorisés à part de la course simple. « Rejouer » retient aussi le niveau. La présentation suit DESIGN.md § 8.3.

**Seul** : première version, sur ordinateur et téléphone.

**À deux, écran partagé (étape 4)** : carte « Conjugaison à deux » dans « À plusieurs », sur ordinateur. Chacun a **son niveau, sa question, son bandeau et son frein**. Le portique étant commun, ses panneaux ne montrent que les symboles ; les textes sont dans chaque bandeau. Si l'un des deux est au CE2, les deux jouent à 2 réponses, avec les portiques et les bots du CE2.

**En ligne** : plus tard. Il faudra que l'hôte valide les résultats.

**Anglais et allemand** : mode visible. Menus, consignes et bilan sont traduits ; questions, noms des temps et réponses restent en français. Les noms de niveaux sont remplacés, sans équivalence officielle.

| | Anglais | Allemand |
|---|---|---|
| Carte | **French verbs** — “Practise your French: drive through the right answer!” | **Französische Verben** — „Übe Französisch: Fahr durch die richtige Antwort!“ |
| Niveaux | Beginner, Elementary, Intermediate, Expert | Anfänger, Grundstufe, Mittelstufe, Experte |

## 11. Cas limites et constantes

| Cas | Règle |
|---|---|
| Portique franchi en l'air, en glissade ou poussé par un kart | Le passage compte selon la position du centre |
| Deux karts dans la même voie | Chacun a son résultat ; collisions normales |
| Chute avant le portique | Question et réponses gardées ; le temps restant est recalculé |
| Replacement au-delà du portique, sans le franchir | Question annulée : ni effet, ni faute, ni compte dans le total. Série conservée |
| Marche arrière dans le portique | Ne compte pas : il faut le franchir dans le sens de la course |
| Demi-tour après le passage | Le portique est déjà utilisé pour ce tour |
| Pause | Tout est figé, la question reste visible. La lecture vocale s'arrête |
| Portique situé après l'arrivée | Sa question n'apparaît pas |
| Turbo déjà en cours et bonne réponse | Règle habituelle : on garde le plus fort. À force égale, on garde la durée la plus longue |
| Course quittée | Aucun bilan, aucun record |

**Constantes (`src/physics/tuning.ts`)**. « CE2 / autres » : deux valeurs, selon le niveau.

| Constante | Valeur | Rôle |
|---|---|---|
| `CONJ_GATES_TARGET`, `_MIN`, `_MAX` | 3, 2, 4 / 4, 3, 5 | Portiques par tour |
| `CONJ_GATE_GAP`, `CONJ_GATE_GAP_MIN` | 300, 270 m / 250, 225 m | Écart normal, écart assoupli |
| `CONJ_GATE_ROOM` | 1,5 | Longueur, en écarts normaux par portique, qui permet un portique de plus que visé |
| `CONJ_MAX_STEP_DIST` | 5 m | Avance maximale en un pas ; au-delà, le kart a été replacé |
| `CONJ_READ_TIME` | 12 s / 9 s | Affichage de la question |
| `CONJ_SLOW_DURATION`, `CONJ_SLOW_MULT` | 0,8 s, 0,75 / 1,2 s, 0,6 | Coup de frein |
| `CONJ_BOT_SUCCESS` | Table du §4 | Réussite des bots |
| `CONJ_PANEL_LETTER` | 0,8 m / 0,55 m | Hauteur des lettres |
| `CONJ_GATE_RADIUS`, `CONJ_GATE_RADIUS_MIN` | 80 m, 60 m | Rayon normal, rayon assoupli |
| `CONJ_GATE_CLEAR_BEFORE`, `_AFTER` | 45 m, 25 m | Partie presque droite |
| `CONJ_RAMP_BEFORE`, `_AFTER` | 50 m, 90 m | Marge des tremplins |
| `CONJ_GLIDE_AFTER` | 60 m | Marge après un atterrissage |
| `CONJ_SHORTCUT_MARGIN` | 40 m | Marge des raccourcis |
| `CONJ_START_BEFORE`, `_AFTER` | 60 m, 120 m | Marge de la ligne de départ |
| `CONJ_COIN_BEFORE`, `_AFTER` | 60 m, 10 m | Zone sans pièces |
| `CONJ_PANEL_BOTTOM` | 3,5 m | Bas des panneaux |
| `CONJ_LANE_MARK_LENGTH` | 40 m | Tirets au sol |
| `CONJ_LINE_TOLERANCE` | 0,35 m | Demi-largeur de la zone d'abstention |
| `CONJ_BOOST_DURATION`, `CONJ_BOOST_STREAK_DURATION` | 1,2 s, 1,6 s | Turbo normal, turbo de série |
| `CONJ_BOOST_MULT` | 1,35 | Force du turbo |
| `CONJ_STREAK_MIN` | 3 | Début de la série |
| `CONJ_MSG_OK_TIME`, `CONJ_MSG_KO_TIME` | 1,2 s, 2,5 s | Durée des messages |
| `CONJ_RETRY_GAP` (`questions.ts`) | 2 | Questions avant le retour d'une faute |
| `CONJ_NEW_SHARE` (`questions.ts`) | 0,7 | Part des nouveautés du niveau (sauf CE2) |
| `CONJ_RECORD_MIN_QUESTIONS` | 6 | Minimum pour un record |

## 12. Critères de réussite

| # | Test |
|---|---|
| 1 | Toutes les formes générées sont égales au fichier de référence relu par une personne. Les formes du §7 y figurent toutes à l'identique |
| 2 | 100 000 questions par niveau : exactement une réponse dans `accepted`, aucun doublon, bon nombre de réponses, aucune forme du §6.3 proposée comme faute |
| 3 | Toute fausse réponse du §7.5 et du §8 est absente de `accepted` pour sa question |
| 4 | CE2 : seulement les 4 temps, les 26 verbes de son niveau, 2 réponses, 32 caractères au plus par question, aucune phrase, aucune forme d'un autre temps |
| 5 | Chaque voie est la bonne dans 1/2 ou 1/3 des cas, à ±2 points ; jamais trois fois de suite |
| 6 | Les 14 circuits et leurs variantes, au CE2 et aux autres niveaux : nombre de portiques permis, conditions du §3.2, deux calculs identiques. Une capture relue par portique |
| 7 | Kart de test avec 10 pièces, à la vitesse présélectionnée : le temps entre l'affichage et le portique ne descend jamais sous le plancher du §3.3 (8 s au CE2) |
| 8 | Passage à 0,34 m d'une limite : abstention. À 0,36 m : réponse de la voie. Mêmes résultats en 50cc et en Élysée |
| 9 | Sur une ligne droite. CE2 en 50cc : turbo +0,3 à 0,7 s, frein −0,2 à −0,45 s. Académie en 150cc : turbo +0,3 à 0,7 s, frein −0,4 à −0,8 s. Sinon, régler les durées |
| 10 | 10 000 passages de bots par case de la table du §4 : réussite à ±2 points, et indépendante de la voie |
| 11 | CE2 en 50cc : un pilote de test au rythme d'un bot 50cc, avec 60 % de bonnes réponses, finit dans les 4 premiers au moins une fois sur deux sur 100 courses |
| 12 | Aucune boîte, aucun objet ni pouvoir. Aucune pièce dans les zones interdites. Une faute revient une seule fois, après au moins 2 autres questions |
| 13 | Le bandeau tient en 1280×720 et en 667×375 avec la plus longue réponse de chaque niveau ; `screens.spec.ts` vert |
| 14 | En niveaux de gris, on distingue chaque voie et chaque résultat |
| 15 | Moins de 150 draw calls sur Paris, aucune image de plus de 33 ms à l'arrivée d'une question sur Apple Silicon |
| 16 | Records de temps et fantômes inchangés après une course. Tests de la course simple et du Relais toujours verts |
| 17 | **Essai avec un enfant de CE2** : il comprend sans aide avant le 3e portique et a fini de lire avant d'arriver, au moins 8 fois sur 10. Sinon, allonger `CONJ_GATE_GAP` et `CONJ_READ_TIME` ensemble, ou réduire la vitesse des karts dans ce niveau |

**Mesures de l'étape 2** (tests 6 à 12, `CONJ_MESURES=1`)

| Test | Résultat |
|---|---|
| 7. Lecture, avec 10 pièces | CE2 : 9,7 s au moins, 12,1 s en médiane. CM1-CM2 et Collège : 6,0 et 8,2 s. Académie : 4,6 et 8,3 s |
| 9. Gain, gain en série, perte | CE2 50cc : +0,54, +0,68, −0,32 s. CM1-CM2 100cc : +0,56, +0,70, −0,60 s. Académie 150cc : +0,57, +0,71, −0,56 s |
| 11. 100 courses, 60 % de bonnes réponses | 4 premiers : 61 fois ; victoires : 11 ; place moyenne : 4,0 |
| 11 bis. Autres taux, 100 courses chacun | 40 % : 52 fois dans les 4 premiers, 4 victoires. 80 % : 68 fois, 25 victoires |

Le pilote du test 11 garde sa trajectoire : le temps perdu à changer de voie n'est pas compté.

**Essayer sans menu** : `?conjugaison=ce2&circuit=lille&variante=mirror&vitesse=50cc` (seul le premier paramètre est obligatoire), ou `__game.startRace({ mode: 'conjugaison', level: 'ce2', trackId: 'lille' })`. L'état est dans `__game.conjugaison`.

## 13. Étapes de développement

| Étape | Contenu | Fichiers probables |
|---|---|---|
| 1. Langue | Banque, règles, questions, phrases, tests 1 à 5. Aucun affichage. **Relecture humaine du fichier de référence avant la suite**, en commençant par le CE2 | `src/conjugaison/verbs.ts`, `conjugate.ts`, `questions.ts`, `sentences.ts` 🆕, `tests/unit/conjugaison*.test.ts` 🆕 |
| 2. Piste | Placement, portiques, passages, effets, bots, pièces, tests 6 à 12 | `src/conjugaison/gates.ts`, `GateRenderer.ts`, `ConjugaisonMode.ts` 🆕 ; `src/core/types.ts`, `RaceManager.ts`, `Game.ts`, `src/coins/placement.ts`, `src/physics/tuning.ts` |
| 3. Mode seul complet | Menu, bandeau, bilan, records, sons, lecture vocale, traductions, tests 13 à 17. **Publiable** | `src/conjugaison/ConjugaisonHud.ts`, `texts.ts`, `store.ts` 🆕 ; `src/ui/Menus.ts`, `menuTexts.ts`, `lastRace.ts`, `Hud.ts` ; `src/audio/Voice.ts`, `sfx.ts` ; `src/i18n/` ; `src/analytics/index.ts` (`PlayMode`) ; `tests/e2e/conjugaison.spec.ts` 🆕 |
| 4. À deux | Deux niveaux, deux bandeaux, panneaux à symboles | `src/core/SplitScreen.ts`, `Menus.ts`, `ConjugaisonHud.ts` |

Si le temps manque, livrer d'abord le CE2 seul : les étapes 1 à 3 avec la liste A, 16 verbes en -er et 4 temps.

**Hors de la v1** : jeu en ligne, Grand Prix, Bataille, Coalitions et Relais en conjugaison, objets, voix qui lit les réponses, course faite uniquement des anciennes fautes, verbes ajoutés par le joueur, suivi des progrès dans le temps.
