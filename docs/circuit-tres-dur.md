# Circuit très dur : « Les Marches du pouvoir »

Fiche de conception du 24 décembre 2026. **Le tracé est construit**, a été durci après l'essai du PO (« pas assez dur »), puis a reçu son décor (0.8). **La partie 0 donne les chiffres réels et remplace les parties 3, 5.1 et 8.5 quand elles disent autre chose.**

Comment lire les chiffres :
- **[V] Vérifié** : lu dans le code à jour.
- **[C] Calculé** : calcul à la main à partir des constantes du code, pas encore essayé.
- **[S] Supposé** : choix ou estimation à confirmer en jouant.

Demande du PO : « fais une carte très dure, par exemple une carte qui monte étroite sans barrière qui serpente, avec des sauts, si on tombe on retourne au début de la course ».

---

## 0. Tracé construit, version durcie

Chiffres mesurés par `tests/unit/track-marches.test.ts`, sauf mention contraire. Code : `src/track/props/marches/`.

### 0.1 Difficulté mesurée

Pilote simulé « humain moyen » (`tests/unit/helpers/humanPilot.ts`) : 0,25 s de retard, ligne tenue à 0,035 s de route près (0,8 m à 80 km/h réels), freinage à 0,15 s près, vitesse de virage à 12 % près. Tirages fixes, mêmes erreurs avant et après. Il est seul en piste, sans objet, et ne prend jamais la planche.

| Chutes par tour | 50cc | 100cc | 150cc | Élysée |
|---|---:|---:|---:|---:|
| Avant, 20 tours | 0 | 0 | 0 | 0,10 |
| Après, 20 tours | 0,40 | 0,30 | 1,40 | 1,75 |
| Avant, 100 tours | 0 | 0 | 0 | 0,09 |
| **Après, 100 tours** | **0,28** | **0,84** | **1,57** | **2,47** |
| Cible | 0,5 | 1 | 1,5 | 2 |

Vingt tours ne suffisent pas à trancher : le hasard y pèse trop. Se fier aux 100 tours. Le 50cc reste sous la cible, l'Élysée la dépasse. Ce pilote n'est pas un joueur : seul l'essai du PO dira si c'est juste.

Un pilote parfait ne tombe jamais (4 cylindrées, tous les gabarits, miroir compris). Tour sans chute : 59 à 62 s en 50cc, 54 à 56 s en 100cc, 50 à 52 s en 150cc, 47 à 49 s en Élysée.

### 0.2 Tracé

1 342 m, 26 m de montée, pente de 12 % au plus, rayon minimal 8,2 m, 20 m entre les deux bras de l'épingle. Départ et premier virage inchangés : 16 m de large, rayon 20.

| s | Passage | Largeur | Ce qui le rend difficile |
|---:|---|---:|---|
| 145 → 197 | S du bas | 11 → 9 m | Rayon 18, premier vide |
| 245 → 262 | **Saut 1** | 9 m | Trou de 16,7 m, puis virage à gauche |
| 379 → 397 | **Saut 2** | 7 m | Trou de 17,7 m, réception en léger virage |
| 440 → 560 | **Épingle** | 11 m | Rayon 10 : il faut freiner ; ou la planche |
| 560 → 610 | **Gauche-droite** | 5,2 m | Rayon 8, sur la partie la plus étroite |
| 651 → 669 | **Saut 3** | 7 m | Trou de 18,7 m ; virage de rayon 12 juste après la réception |
| 715 → 760 | **Droite-gauche** | 5,8 m | Entre deux virages à gauche |
| 780 → 820 | Passage étroit | 5,2 m | La route ondule jusqu'au tremplin |
| 829 → 849 | **Saut 4** | 5,2 m | Trou de 19,7 m, réception de 7 m en léger virage |
| 885 → 935 | **Trois balanciers** | 6,2 m | Voir 0.4 |
| 1031 → 1079 | Vol, puis toboggan | 14 à 16 m | Récompense, inchangé |

Drapeaux : après le saut 1, à l'épingle, après le saut 3, après les balanciers. Repartir à l'arrêt du départ ou de n'importe lequel permet toujours de finir le tour.

### 0.3 Sauts

Chaque saut demande **84 à 85 % de la vitesse du pilote le plus lent en 50cc** (18,2 à 18,4 m/s ; avant : 9,6 à 12,5). Il se rate à 75 % et passe à 90 %. L'élan ne fait donc tomber que ceux qui ont trop freiné ; dans les cylindrées rapides, c'est la trajectoire qui compte. Écart de cap toléré, du 50cc à l'Élysée : 15 → 13° au saut 1, 12 → 10° au saut 2, 12 → 12° au saut 3, 10 → 9° au saut 4.

**Référendum et Grève sont retirés des objets de ce circuit** : un rival ralenti juste avant un tremplin tomberait à coup sûr. Restent Coalition Boost, Bouclier et Langue de Bois.

### 0.4 Balanciers

Trois boules dorées de 3 m de large, une toutes les 23 m. Aller-retour en 2,8 s, décalées comme une vague. Position calculée sur le temps de course seul : même rythme pour tous, à chaque tour. Une ombre ronde suit la boule au sol, deux damiers marquent le couloir. Attente la plus longue avant un passage libre : 0,45 s. La toucher pousse dans son sens, donc vers le bord.

### 0.5 Planche

3 m de large au-dessus du vide, à droite avant l'épingle, annoncée par une flèche dorée au sol et un panneau. Gain sur l'épingle, pour un pilote qui la réussit : 3,2 s en 50cc, 2,7 s en 100cc, 2,2 s en 150cc, 1,9 s en Élysée. Elle n'est pas déclarée dans `TrackData.shortcuts` : les bots l'ignorent, et elle n'apparaît pas sur la minicarte.

### 0.6 Pas fait

- **Dévers vers le vide** : dans ce moteur, une route penchée ne tire pas le kart sur le côté, et elle ajoute même de l'adhérence. Il aurait été seulement visuel.

### 0.7 Bots

Code : `src/ai/voidRoad.ts` (lecture du circuit) et `BotDriver.driveVoid`. Actif sur tout circuit qui déclare `halfWidthAt`, dès que le vide est à moins de 50 m devant ; ailleurs, rien ne change. Réglages : `AI_VOID_*` dans `src/ai/aiTuning.ts`.

- **Ligne** : au centre dans l'étroit et avant un saut, un peu de côté au large. Ni dérapage ni figure au-dessus du vide.
- **Freinage** : pour tout virage à moins de 75 m, un peu plus prudent quand la route est étroite.
- **Sauts** : l'élan nécessaire est calculé depuis le trou réel ; un bot qui lève le pied le garde quand même. Coalition Boost seulement si le vide est à plus de 60 m.
- **Balanciers** : leur rythme est appris au chargement. Le bot change de côté, ralentit, ou s'arrête 5 m avant.
- **Peloton** : en file dans l'étroit, dépassement seulement là où c'est large, droit et loin d'un saut. Un kart arrêté est contourné.
- **Erreurs** : seules causes voulues de chute (ligne, freinage, vitesse de virage, moment du passage), par niveau dans `AI_VOID_LEVELS`. Un bot déjà tombé fait moins d'erreurs (× 0,7 par chute).

| Chutes par bot, 3 tours à 8 karts, objets compris, 12 courses | 50cc | 100cc | 150cc | Élysée |
|---|---:|---:|---:|---:|
| Avant (4 courses) | 12,6 | 20,4 | 8,3 | 12,6 |
| **Après** | **0,66** | **1,35** | **1,20** | **0,83** |
| Cible | 0,5 à 1 | 1 à 1,5 | 1 à 2 | 0,5 à 1,5 |

En Élysée, la plupart des chutes ont lieu à l'épingle. Test : `tests/unit/ai-marches.test.ts`.

### 0.8 Décor (25 décembre 2026)

Tracé, largeurs, sauts, balanciers, planche, bots et règle de chute inchangés. Assemblage : `decor.ts`.

| Endroit | Ce qu'on voit | Code |
|---|---|---|
| Partout | Tapis rouge à galon doré, barre dorée tous les 3 m dans les montées ; viaduc à piles et arches ; mer de nuages ; ciel doré du côté du palais | `road.ts`, `viaduct.ts`, `sky.ts` |
| Départ | Portique au nom du circuit, buis taillés, urne géante au premier virage | `landmarks.ts` |
| Étage I | Ascenseur en panne, cabine coincée de travers ; bureau de vote perché, échelle de corde trop courte | `landmarks.ts` |
| Étage II | Huissiers en gants blancs sur leurs colonnes ; à l'épingle, un buste colossal qui bâille | `landmarks.ts`, `figures.ts` |
| Étage III | Statues qui bâillent, dorment ou regardent l'heure ; échelle graduée 12, 30, 51 % | `landmarks.ts`, `figures.ts` |
| Étage IV | Candélabres de plus en plus hauts, galerie, lustres pendus à leur nuage | `landmarks.ts`, `palace.ts` |
| Sommet | Palais inventé, dôme coiffé d'un fauteuil vide géant, fauteuil réservé, escalier auquel il manque la première marche | `palace.ts` |
| Descente | « Sortie par ici » | `landmarks.ts` |

- **Se situer** : une plaque ronde claire à chiffre romain (I à IV) ouvre chaque étage. Son dos est en pierre, pour ne pas ressembler à un balancier.
- **Règles tenues par test** : rien à moins de 2,2 m du bord, ni à moins de 5 m au-dessus de la route ; couloir du vol vide. Les écriteaux du décor sont clairs, les panneaux de conduite bleu nuit.
- **Mouvement** : seuls les pigeons bougent, 50 m au-dessus du sommet ; figés en mouvement réduit. Les lustres ne se balancent pas.
- **Mode Fluide** : nuages, pigeons, montgolfières, puis lustres disparaissent ; le reste demeure.
- **Textes** : trois langues, clés `marches.*` de `src/i18n/*/menu.ts`.

| Poids | Avant | Après | Limite |
|---|---:|---:|---:|
| Maillages du circuit | 12 | 40 | 90 |
| Triangles du circuit | 54 000 | 126 000 | 130 000 |
| Appels de dessin, moyenne / pire, 8 karts | 24 / 58 | 40 / 86 | 100 |
| Triangles dessinés, moyenne / pire, 8 karts | 101 000 / 104 000 | 152 000 / 177 000 | 130 000 au pire point (§7.1) : dépassé |

À titre de comparaison, même mesure, moyenne de triangles dessinés : Londres 118 000, Lyon 157 000, Paris 185 000, la Chambre 219 000.

---

## 1. Résumé pour le PO

Un tapis rouge étroit grimpe en serpentant jusqu'à un palais perché dans les nuages. Il n'y a aucune barrière. Il faut passer trois sauts au-dessus du vide, de plus en plus longs, sur une route de plus en plus étroite. Au sommet, on saute en parachute et on redescend vers le départ par un large toboggan. **Si on tombe, on repart de la ligne de départ et le tour est à refaire.**

La blague : tout le monde veut arriver au sommet, et la chute est toujours plus rapide que la montée.

| | Thème | En une ligne |
|---|---|---|
| **Retenu** | **Les Marches du pouvoir** | Un tapis rouge sans rambarde monte vers un palais dans les nuages. |
| Variante A | L'Échelle des sondages | On roule sur une courbe de popularité géante, avec ses montées et ses trous. |
| Variante B | La Montagne de dossiers | On escalade une pile de parapheurs et de formulaires en trois exemplaires. |

Identifiant : `marches`. Aucune personne réelle, citation, marque ou ressemblance recherchée avec un circuit d'un autre jeu.

---

## 2. Forme : une boucle

**Décision : circuit bouclé, 3 tours par défaut, sans croisement.** La descente se fait par un vol en parachute, puis un toboggan large et sûr.

| Point | Ce que fait le moteur | Conséquence |
|---|---|---|
| Tracé | La courbe centrale est toujours fermée [V] | Une course d'un point à un autre demanderait de refaire tours, classement et carte |
| Tours, classement | Fondés sur la distance le long de la boucle et des portes ordonnées [V] | Rien à changer pour une boucle |
| Position sur la piste | Cherchée en x et z seulement, sans la hauteur [V] | Aucune route au-dessus d'une autre |
| Écart entre portions | Au moins 2 × (W + 4) = 34 m avec W = 13 [V] | Ici, 40 m au minimum [C] |
| Grille | 12 places sur 2 colonnes, 38 m derrière la ligne [V] | 70 m de ligne droite prévus derrière la ligne |
| Minicarte | Dessine toute boucle, largeur constante [V] | Fonctionne sans changement |
| Largeur | `roadHalfWidth` est constant sur tout le tour [V] | Il faut une largeur locale (partie 8) |

---

## 3. Tracé chiffré

Repère : x vers l'est, z vers le sud, y vers le haut, en mètres. `s` est la distance depuis la ligne. Constantes : **R = 8**, **W = 13**. La demi-largeur réelle `h(s)` est plus petite ; au-delà, `sampleGround` rend `null` : c'est le vide.

### 3.1 Vue de dessus

```
                         NORD
 (-150,-40) .--- sommet, palais --- SAUT 3 --- bras 4 (très étroit) ---.
            |                                                          | épingle 2
  parachute |         .--------------- SAUT 2 --------- bras 3 --------'
     (vide) |         | épingle 1
            |         '--------------- SAUT 1 --------- bras 2 --------.
  toboggan  |                                                          |
            |                                                montée en S |
            |                                                          |
            '------- DÉPART > ------------------------------ virage 1 -'
                         SUD
```

### 3.2 Points et arcs

Longueur totale : environ **1 200 m** [C]. Les lignes « arc » sont des arcs de cercle de rayon 20 m : poser un point de contrôle tous les 22,5°.

| s | x | z | y | Élément |
|---:|---:|---:|---:|---|
| 0 | −60 | 220 | 0 | Ligne de départ, cap est |
| 100 | 40 | 220 | 0 | Fin de la ligne droite |
| 100 à 131 | 40 → 60 | 220 → 200 | 0 | Arc à gauche, centre (40, 200) |
| 152 | 66 | 180 | 1,3 | Montée en S |
| 174 | 72 | 160 | 2,5 | |
| 195 | 66 | 140 | 3,8 | |
| 216 | 60 | 120 | 5 | |
| 237 | 66 | 100 | 6,3 | |
| 258 | 72 | 80 | 7,5 | |
| 279 | 66 | 60 | 8,8 | |
| 300 | 60 | 40 | 10 | Fin du S |
| 300 à 332 | 60 → 40 | 40 → 20 | 10 → 11,5 | Arc à gauche, centre (40, 40) |
| 372 | 0 | 20 | 14,5 | Bras 2, cap ouest, puis plat |
| 432 | −60 | 20 | 14,5 | Fin du bras 2 |
| 432 à 495 | −60 → −60 | 20 → −20 | 14,5 → 17 | Épingle 1 à droite, centre (−60, 0) |
| 540 | −15 | −20 | 20 | Bras 3, cap est, puis plat |
| 595 | 40 | −20 | 20 | Fin du bras 3 |
| 595 à 657 | 40 → 40 | −20 → −60 | 20 → 22,5 | Épingle 2 à gauche, centre (40, −40) |
| 727 | −30 | −60 | 26 | Bras 4, cap ouest, puis plat |
| 827 | −130 | −60 | 26 | Sommet |
| 827 à 859 | −130 → −150 | −60 → −40 | 26 | Arc à gauche, centre (−130, −40) |
| 891 | −150 | −8 | 26 | Lèvre du tremplin de vol (27,6 sur la lèvre) |
| 939 | −150 | 40 | 19,2 | Haut du toboggan, cap sud |
| 1099 | −150 | 200 | 0 | Bas du toboggan |
| 1099 à 1130 | −150 → −130 | 200 → 220 | 0 | Arc à gauche, centre (−130, 200) |
| 1200 | −60 | 220 | 0 | Ligne |

Formules à utiliser telles quelles :
- S : `x = 60 + 6 × (1 − cos(2π × (200 − z) / 80))`, z de 200 à 40. Rayon minimal d'environ 27 m [C].
- Toboggan : `y = 0,12 × (200 − z)`, z de 40 à 200.
- Adoucir chaque changement de pente sur 8 à 10 m, **sauf** entre le pied d'un tremplin et sa réception, qui restent à la même hauteur.

### 3.3 Largeurs et bords

| s | Tronçon | Demi-largeur h | Bord | Doubler ? |
|---|---|---:|---|---|
| 1099 → 131 (par la ligne) | Départ et virages d'entrée | 8 | Murets ordinaires | Oui |
| 131 → 332 | Montée en S et virage | 6 | **Vide** | Oui |
| 332 → 377 | Bras 2, élan du saut 1 | 4,5 | **Vide** | Difficile |
| 391 → 495 | Réception 1 et épingle 1 | 6 | **Vide** | Oui |
| 495 → 540 | Bras 3, élan du saut 2 | 4,5 | **Vide** | Difficile |
| 556 → 657 | Réception 2 et épingle 2 | 6 | **Vide** | Oui |
| 657 → 727 | **Bras 4, le passage le plus dur** | **3,5** | **Vide** | Non, sauf erreur |
| 727 → 748 | Élan final et tremplin 3 | 5 | **Vide** | Difficile |
| 760 → 891 | Réception 3 et sommet | 7 | **Vide** | Oui |
| 891 → 939 | Parachute | couloir ±12 | **Vide** | Oui |
| 939 → 1099 | Toboggan | 7 | Rebords ronds | Oui |

Les tremplins gardent la largeur de leur élan. Les changements de largeur se font sur 10 m, jamais d'un coup. Un kart fait environ 1,8 m de large (rayon 0,9 [V]) : sur le bras 4, il reste 2,6 m de chaque côté quand il est centré.

Pentes : 5,9 % dans le S, 7,5 % sur le bras 2, 6,7 % sur le bras 3, 5 % sur le bras 4, 12 % en descente [C]. La norme testée sur « La Chambre » est de 12 % au plus [V]. La pente ne ralentit pas le kart dans ce moteur [V] : la montée se sent par l'image et le son.

### 3.4 Les trois sauts

Temps de vol : `T = (v + √(v² + 60 × hauteur)) / 30`, avec `launchUp = v` et la gravité de 30 [V]. Tremplins de 6 m de long, sur toute la largeur.

| Saut | Pied → lèvre (x) | Fin du trou (x) | Trou | `launchUp` | Hauteur | Vol | Vitesse minimale |
|---|---|---:|---:|---:|---:|---:|---:|
| 1 | −5 → −11 | −19 | 8 m | 11 | 1,2 | 0,83 s | **9,6 m/s** |
| 2 | −15 → −9 | 1 | 10 m | 12 | 1,3 | 0,90 s | **11,1 m/s** |
| 3 | −45 → −51 | −63 | 12 m | 13 | 1,4 | 0,96 s | **12,5 m/s** |

Distance atteinte depuis la lèvre [C] :

| Saut | 50cc | 100cc | 150cc | Élysée | Élysée avec boost ×1,4 | Place avant le virage |
|---|---:|---:|---:|---:|---:|---:|
| 1 | 18,6 | 20,9 | 23,2 | 25,6 | 36 | 49 |
| 2 | 20,1 | 22,6 | 25,1 | 27,6 | 39 | 49 |
| 3 | 21,6 | 24,3 | 27,0 | 29,7 | 41,5 | 79 |

- Chaque saut passe largement à vitesse normale : le pilote le plus lent en 50cc roule à environ 21 m/s. **Le danger vient de la trajectoire, pas du calcul de l'élan.**
- Chaque tremplin est précédé d'au moins 45 m de ligne droite.
- Le saut 2 avec le plus gros boost ne laisse que 10 m avant l'épingle : c'est la marge la plus faible. C'est voulu : garder son boost ici est un pari.

### 3.5 Le vol final

| Élément | Valeur |
|---|---|
| Accélérateur au sol | z −38 à −30, sur toute la largeur utile |
| Tremplin doré | pied z −15, lèvre z −8, longueur 7, hauteur 1,6, `launchUp` 15 |
| `glide` | atterrissage visé z ≈ 88 (s ≈ 987), `maxTime` 2,6 s, `halfWidth` 12 |
| Vide | z −8 à 40, soit 48 m |
| Atterrissage neutre | z ≈ 88 en 100cc, z ≈ 110 en Élysée [C] |
| Cas le plus court | z ≈ 52 en 50cc en piquant, soit 12 m de marge [C] |

### 3.6 Portes, objets, pièces

- **14 portes**, s = 0, 90, 180, 270, 365, 460, 535, 625, 715, 810, 880, 970, 1060, 1130. Aucune n'est au-dessus d'un trou de saut. Écart maximal : 95 m, sous la limite de 0,1 tour, soit 120 m [V/C].
- **Boîtes à objets**, 3 rangées : s 60 (6 boîtes), s 460 (4 boîtes, épingle 1), s 800 (5 boîtes, sommet). Aucune sur les bras étroits.
- **Pièces** : au centre sur les bras, en arc au-dessus des sauts, en deux files sur le toboggan. Toujours à 1,5 m au moins du vide.

### 3.7 Temps au tour

| Cylindrée | Vitesse maximale | Longueur ÷ vitesse [C] | Fourchette visée sans chute [S] |
|---|---:|---:|---:|
| 50cc | 22,4 m/s | 53,6 s | 51 à 60 s |
| 100cc | 25,2 m/s | 47,6 s | 45 à 54 s |
| 150cc | 28,0 m/s | 42,9 s | 41 à 48 s |
| Élysée | 30,8 m/s | 39,0 s | 37 à 44 s |

---

## 4. Règle de chute

### 4.1 Règle stricte, « Retour au départ »

| Étape | Règle |
|---|---|
| Quand tombe-t-on ? | Le centre du kart est à plus de **1,2 m sous le bord**. Dès lors, la chute est définitive : on ne peut plus être « aspiré » sur la route |
| Image | Chute visible de 0,7 s au plus, puis fondu doux. Un drone ramasse le kart |
| Où ? | **6 m après la ligne**, face à la piste, sur 4 files à −4,5, −1,5, 1,5 et 4,5 m |
| Quand ? | **2,5 s** en tout entre la chute et le retour des commandes |
| Vitesse | 40 % de la vitesse maximale, comme les réapparitions actuelles |
| Protection | **3 s** sans collision ni objet subi, kart légèrement transparent, sans clignotement |
| Tour | **Le tour en cours est à refaire.** Les tours finis restent acquis |
| Chrono | Il continue : le temps perdu compte |
| Pièces, objet | 3 pièces perdues au plus ; l'objet tenu est perdu |

**Point à signaler au PO :** en une course de 3 tours, « début de la course » devient ici « début du tour ». Avec 1 tour, choix qui existe déjà dans le menu, la règle est exactement celle demandée.

Technique : placer le kart **après** la ligne avec `nextCheckpoint = 1`, `crossedStart = true` et `lap` inchangé. Le replacer derrière la ligne ferait gagner un tour à tort, ou fausserait le classement [V].

### 4.2 Cas particuliers

| Cas | Règle |
|---|---|
| Poussé dans le vide par un kart ou un objet dans les 1,5 s avant la chute | Retour au **dernier drapeau** : on ne perd pas son tour à cause d'un autre |
| **Trop de chutes** | Après **3 retours au départ** dans la course, les chutes suivantes ramènent au dernier drapeau |
| Bots | Un seul retour au départ par course, puis drapeau |
| 2 joueurs | Chacun sa chute et son fondu, dans sa moitié d'écran. L'autre continue |
| Touche « Se replacer » | Dans le vide ou en l'air au-dessus d'un trou : compte comme une chute. Sur la route : dernier drapeau, jamais plus loin que la position actuelle |
| Contre-la-montre | Toujours strict, sans limite de 3. Pas d'objets, chrono continu |
| Vol final | Tomber dans le vide compte comme une chute |
| Après l'arrivée | Aucun effet : le pilote automatique reprend au drapeau |

### 4.3 La course finit toujours

Aujourd'hui, la course ne se ferme que lorsque tous les humains ont fini, plus 20 s [V]. Un joueur bloqué la rendrait donc sans fin.

- **120 s après l'arrivée du dernier bot** (ou du premier joueur s'il n'y a pas de bot), la course se ferme. Les joueurs restants reçoivent un temps estimé, comme le fait déjà `finalize()`.
- Compte à rebours affiché sur les 30 dernières secondes.
- Pourquoi 120 s : une chute juste avant le vol coûte environ 38 s en 100cc, donc trois en coûtent 112 [C].
- « Abandonner » reste possible à tout moment dans la pause.

### 4.4 En ligne

1. **L'hôte décide seul.** L'invité peut montrer le début de la chute, mais ne se replace jamais de lui-même. Il attend l'état « réapparition » et un message fiable « chute ».
2. **Invité en retard :** quand ses commandes manquent, l'hôte répète la dernière pendant 0,25 s, puis met tout au neutre [V]. Sur cette route, le kart irait droit dans le vide. Pendant ce manque et **0,5 s après**, les bords agissent donc comme une barrière invisible pour ce kart.
3. **Petite tolérance :** pour les karts distants, l'hôte compte 0,6 m de route en plus de chaque côté.
4. Pas d'abus possible : pendant la protection de bord, le kart est limité à 60 % de sa vitesse, et elle dure 3 s au plus par coupure.
5. La règle choisie par l'hôte est affichée à tous dans le salon.

### 4.5 Option douce, « Retour au dernier drapeau »

| Drapeau | s | Où | Validé après |
|---|---:|---|---|
| Départ | 6 | Après la ligne | Le passage de la ligne |
| 1 | 322 | Virage avant le bras 2 | La montée en S |
| 2 | 440 | Épingle 1 | Le saut 1 |
| 3 | 602 | Épingle 2 | Le saut 2 |
| 4 | 790 | Sommet | Le saut 3 |

Un drapeau est validé en roulant dessus, au sol. Il se lève et change de forme. Il reste au moins 54 m avant le tremplin suivant. Délai de 1,8 s, même protection, tour conservé.

**Avis : strict par défaut en 100cc, 150cc et Élysée ; doux par défaut en 50cc**, la cylindrée des enfants. Un seul réglage dans le menu du circuit permet de changer dans les deux sens.

---

## 5. Équité

### 5.1 Objets

| Autorisés | Interdits ici | Pourquoi |
|---|---|---|
| Coalition Boost, Bouclier, Langue de Bois, Référendum, Grève | Tract, Promesse, les trois Sondages, Motion de Censure, Remaniement, Fusée, Étoile | Ils font glisser, poussent, ou coupent l'élan avant un saut |

- Référendum (vitesse × 0,65) laisse au plus lent 13,7 m/s : le saut 3 passe encore, avec 1,2 m/s de marge. Censure (× 0,5) donnerait 10,5 m/s : chute assurée aux sauts 2 et 3 [C].
- **Signatures coupées** : plusieurs poussent ou font déraper.
- Le mode Conjugaison coupe déjà objets et signatures [V] : le principe existe.
- La liste réduite doit garder un tirage possible à **chaque rang**. Sinon, la roulette rend un Tract par défaut [V], qui est interdit ici.
- Chocs entre karts : poussée latérale réduite de moitié là où h ≤ 4,5 m.

### 5.2 Départ

70 m larges avec murets derrière la ligne, 131 m larges après. Le premier vide arrive donc quand le peloton est déjà étiré. Un départ turbo ne crée pas de danger immédiat.

### 5.3 Bots

**Remplacé par la partie 0.7** (bots construits et mesurés). Les cibles de chutes ci-dessous sont périmées.

Vitesse visée, en part de la vitesse maximale [S] :

| Tronçon | 50cc | 100cc | 150cc | Élysée |
|---|---:|---:|---:|---:|
| Départ, toboggan, sommet | 100 % | 100 % | 100 % | 100 % |
| Montée en S | 92 % | 95 % | 98 % | 100 % |
| Épingles | 88 % | 90 % | 93 % | 95 % |
| Bras 2 et 3 | 92 % | 95 % | 98 % | 100 % |
| Bras 4 (h = 3,5) | 85 % | 88 % | 94 % | 98 % |
| **Chutes par bot, sur 3 tours** | **0,5** | **0,4** | **0,3** | **0,2** |

- Une épingle de 20 m demande 1,26 rad/s en 100cc et 1,54 en Élysée, pour 1,85 disponibles [V/C] : elle passe sans freiner si la trajectoire est propre.
- Pas de dérapage ni de dépassement dans les 25 m avant un saut ou là où h ≤ 4,5 m.
- Tous les bots doivent finir. Un joueur qui ne tombe pas doit pouvoir gagner.

---

## 6. Lisibilité et sécurité visuelle

| Sujet | Règle |
|---|---|
| Bord | Bande de 0,6 m, tirets **blanc et bleu nuit** de 2 m, sur un liseré en relief de 8 cm sans effet physique. Le contraste de clarté suffit, sans rouge contre vert |
| Limite honnête | La bande est **dans** la route : la dépasser, c'est tomber. Le bord dessiné et le bord physique s'écartent de 10 cm au plus |
| Épaisseur | Tranche de la route visible, 1,5 m, plus sombre que le dessus |
| Bornes | Petites bornes claires fixes tous les 10 m, **sous** le bord et hors de la route |
| Virages | 3 panneaux à chevrons 30 m avant chaque épingle, tournés vers le pilote |
| Sauts | Tremplin à chevrons clairs, symbole « saut » 40 m avant, bord d'arrivée blanc bien épais |
| Passage très étroit | Panneau « rétrécissement » (forme, pas seulement couleur) à s 640 |
| Vide | Nuages pâles et bleutés, toujours **6 m au moins sous la route**, jamais devant elle |
| Caméra | Rien au-dessus de la route à moins de 5 m, ni à moins de 8 m derrière un virage. En montée, la caméra (2,6 m au-dessus du kart [V]) doit laisser voir 30 m de route |
| Chute | La caméra suit au plus 2,5 m de descente, puis fondu en 0,25 s vers un gris-bleu |
| Confort | Aucun flash, stroboscope ni clignotement. Mode calme : fondu simple, sans tremblement |
| Téléphone | Bord et flèches lisibles à 30 m sur un écran de 6 pouces. Message de chute en haut, loin des boutons |

---

## 7. Décor, ambiance et textes

### 7.1 Budget

| | Limite de la tâche | Visée |
|---|---:|---:|
| Maillages | moins de 90 | 65 à 80 |
| Triangles au pire point | moins de 130 000 | 100 000 |
| Appels de dessin | moins de 100 | 80 |

Pire point supposé : le bras 2, regard vers le palais avec les trois bras visibles.

### 7.2 Par priorité

| Priorité | Éléments |
|---|---|
| **1, indispensable** | Route en grandes marches sous un tapis rouge ; bords et bornes ; piliers sous la route ; palais dans les nuages (façade simple, drapeau, balcon) ; arche de départ ; 4 drapeaux ; 3 tremplins et le tremplin doré ; mer de nuages ; panneaux |
| **2, les gags** | Échelle géante graduée « 12 %, 30 %, 51 % » ; dernière marche plus haute avec l'écriteau « Attention à la dernière marche » ; fauteuil vide au sommet ; pupitre avec une forêt de micros ; urne géante au virage 1 ; ascenseur « En panne depuis 1958 » ; drone de repêchage avec petit parapluie |
| **3, si le budget reste** | Montgolfières, oiseaux, collines au loin, parapheurs empilés, confettis d'arrivée peu nombreux |

Tout est répété par instances. Les gags restent hors de la route et sans collision. Le constructeur crée murs, talus et grand sol : il faut les retirer ou les filtrer hors des zones sûres, comme dans `src/track/props/chambre/skin.ts` [V].

### 7.3 Ambiance et musique

- Grand matin clair ; l'air devient plus doré vers le sommet.
- Marche originale, un peu trop solennelle, 150 battements par minute. Un instrument s'ajoute à chaque bras. Fanfare au vol final. Une fausse note de trompette à la chute.
- Vent plus présent en hauteur, à volume modéré.

### 7.4 Menu et textes

Pastille « Très difficile » sur la carte du circuit : texte **et** trois petits pics, pas seulement une couleur. Hors Grand Prix et hors tirage au hasard en ligne.

| Usage | Français | English | Deutsch |
|---|---|---|---|
| Circuit | Les Marches du pouvoir | The Steps of Power | Die Stufen der Macht |
| Lieu | Le Sommet | The Summit | Der Gipfel |
| Pastille | Très difficile | Very hard | Sehr schwer |
| Réglage | En cas de chute | If you fall | Bei einem Sturz |
| Choix strict | Retour au départ | Back to the start | Zurück zum Start |
| Choix doux | Retour au dernier drapeau | Back to the last flag | Zurück zur letzten Flagge |
| Chute | Chute libre ! Retour au départ. | Free fall! Back to the start. | Freier Fall! Zurück zum Start. |
| Chute, drapeau | On vous repêche au dernier drapeau. | Picked up at the last flag. | Weiter ab der letzten Flagge. |
| Après 3 chutes | L'opposition est clémente : retour au drapeau. | The opposition shows mercy: back to the flag. | Die Opposition ist gnädig: zurück zur Flagge. |
| Drapeau validé | Drapeau atteint | Flag reached | Flagge erreicht |
| Fin proche | Clôture du scrutin dans {n} s | Polls close in {n} s | Wahllokale schließen in {n} s |
| Panneau | Attention à la dernière marche | Mind the last step | Vorsicht, letzte Stufe |

---

## 8. Construction et validation

### 8.1 Ce qui manque au moteur

| Fichier | À ajouter |
|---|---|
| `src/core/types.ts` | Champs facultatifs de `TrackData` : largeur locale `halfWidthAt(t)`, règle de chute, drapeaux, objets autorisés, signatures. Absents : comportement actuel inchangé |
| `src/physics/tuning.ts` | Les constantes du tableau 8.2 |
| `src/physics/Kart.ts` | Chute définitive. **Défaut actuel : un kart déjà sous la route est remonté dessus s'il repasse au-dessus du sol** [V], ce qui sauverait les sauts ratés. Aussi : pas de mur invisible dans le vide, protection de 3 s, barrière de bord en ligne |
| `src/core/RaceManager.ts` | Retour au départ ou au drapeau, compteur de chutes, chute provoquée, fermeture à 120 s |
| `src/core/Game.ts` | Touche « Se replacer », fondu par joueur, messages |
| `src/net/NetRace.ts`, `src/net/protocol.ts` | Événement « chute », lecture de l'état de réapparition (envoyé mais jamais lu par l'invité [V]), protection de bord, règle dans le salon, version de protocole 18 → 19 |
| `src/ai/BotDriver.ts` | Largeur **locale** au lieu de `roadHalfWidth` : aujourd'hui, les écarts personnels, l'évitement et le bruit enverraient les bots dans le vide [V]. Aussi : alignement avant les sauts ordinaires |
| `src/items/roulette.ts`, `src/items/ItemSystem.ts` | Liste d'objets par circuit, signatures coupées |
| `src/core/assists.ts` | Aide à la conduite calée sur la largeur locale |
| `src/ui/Menus.ts`, `src/net/LobbyUI.ts`, `src/track/cityMeta.ts` | Pastille de difficulté et réglage de chute |
| `src/net/randomTrack.ts`, `src/conjugaison/gates.ts` | Exclure `marches` du tirage et de la Conjugaison |
| `src/audio/themes.ts`, `src/i18n/{fr,en,de}/` | Thème musical et textes |
| `src/track/cities/marches.ts`, `src/track/props/marches/` | Le circuit |

**Ordre conseillé :** contrat et constantes, puis chute et largeur locale, puis circuit sans décor, puis bots et objets, puis réseau, puis décor. **Faire essayer le circuit nu au PO avant le décor.**

### 8.2 Constantes pour `src/physics/tuning.ts`

| Nom | Valeur | Rôle |
|---|---:|---|
| `FALL_COMMIT_DEPTH` | 1,2 m | Chute définitive |
| `FALL_VEIL_DEPTH` | 2,5 m | Début du fondu |
| `FALL_RETURN_TIME` | 2,5 s | Délai du retour au départ |
| `FALL_FLAG_TIME` | 1,8 s | Délai du retour au drapeau |
| `FALL_PROTECT_TIME` | 3 s | Protection |
| `FALL_START_OFFSET` | 6 m | Place après la ligne |
| `FALL_BLAME_TIME` | 1,5 s | Chute provoquée par un autre |
| `FALL_STRICT_MAX` | 3 | Retours au départ par joueur |
| `FALL_STRICT_MAX_BOT` | 1 | Retours au départ par bot |
| `FALL_COINS_LOST` | 3 | Pièces perdues au plus |
| `FALL_RACE_CLOSE` | 120 s | Fermeture de la course |
| `NARROW_HALF_WIDTH` | 4,5 m | Seuil « étroit » : chocs et bots |
| `NARROW_BUMP_MULT` | 0,5 | Poussée latérale dans l'étroit |
| `NET_EDGE_GUARD_TIME` | 0,5 s | Bord protégé après une coupure |
| `NET_EDGE_GUARD_MAX` | 3 s | Durée maximale par coupure |
| `NET_EDGE_GUARD_SPEED` | 0,6 | Vitesse pendant la protection |
| `NET_EDGE_TOLERANCE` | 0,6 m | Route en plus pour un kart distant |

Quand ce sera construit, ces valeurs seront à reprendre dans `DESIGN.md`.

### 8.3 Vérifications

| Point | État |
|---|---|
| Vols, vitesses minimales, distances des sauts | Calculé |
| Pentes, rayons, écart entre portions, longueur | Calculé |
| Portée du parachute | Calculé, à mesurer pour chaque cylindrée et le vol piqué |
| Taux de chute des bots, temps réels, plaisir de jeu | Supposé, à mesurer |
| Images par seconde, maillages, triangles | Supposé, à mesurer |

### 8.4 Risques

| Risque | Réponse |
|---|---|
| Trop frustrant | Option douce, limite de 3, essai du PO avant le décor. Premier réglage : bras 4 de 3,5 à 4 m |
| Bots qui tombent en chaîne | Largeur locale obligatoire avant tout réglage |
| Saccades en ligne, déjà signalées chez l'invité | Corriger d'abord ce défaut, puis tester la protection de bord |
| Joueurs qui reviennent dans le peloton au départ | Protection, 4 files, zone large |
| Autres circuits modifiés par erreur | Champs facultatifs ; aucun changement s'ils sont absents |

### 8.5 Critères d'acceptation

1. Rayon ≥ 19,5 m, pente ≤ 12,5 %, écart entre portions ≥ 34 m, aucun croisement. **Le test de « La Chambre » exige 22 m de rayon [V] : ce circuit a sa propre limite.**
2. De s 131 à 891, aucun mur ni sol au-delà de `h(s)` + 0,1 m.
3. Le pilote le plus lent en 50cc rate chaque saut à 75 % de sa vitesse et le passe à 90 % (mis à jour : partie 0.3).
4. Un kart à 1,3 m sous le bord ne remonte jamais sur la route.
5. Après une chute : s = 6 ± 1 m, tour inchangé, aucun tour gagné, commandes rendues en 2,5 ± 0,1 s, aucun choc pendant 3 s.
6. La 4e chute, ou une chute provoquée, ramène au dernier drapeau.
7. 20 courses de 8 bots par cylindrée : tous finissent, aucun bloqué plus de 5 s, chutes moyennes à ± 0,2 de la cible.
8. Un joueur immobile n'empêche pas la fin : fermeture en 120 ± 1 s.
9. En ligne, avec 150 ms de retard et des coupures de 0,5 s, un invité qui roule droit au centre ne tombe jamais. Hôte et invité affichent le même nombre de chutes.
10. À 2 joueurs, la chute de l'un ne change ni l'image ni la course de l'autre.
11. Aucun objet interdit en 10 000 tirages, à tous les rangs.
12. Moins de 90 maillages, 130 000 triangles et 100 appels de dessin ; 60 images par seconde sur Mac.
13. Bords et flèches reconnus sur captures de téléphone et en simulation de daltonisme.
14. Textes complets en trois langues, variante miroir jouable, autres circuits inchangés.

Lancer seulement les tests liés à ces changements.

---

## 9. Choix du PO

On peut avancer avec les recommandations sans attendre.

| | Question | Recommandation |
|---|---|---|
| 1 | Une chute fait-elle perdre le tour en cours, ou **tous** les tours ? | **Le tour en cours.** Tout perdre au 3e tour serait décourageant. En course de 1 tour, c'est exactement la demande |
| 2 | Le retour au dernier drapeau est-il activé d'office ? | **Seulement en 50cc.** Ailleurs, il se choisit dans le menu |
| 3 | Après 3 retours au départ, passe-t-on au dernier drapeau ? | **Oui**, pour que chacun puisse finir |
| 4 | Réduire les objets et couper les pouvoirs signature ici ? | **Oui.** Tomber par sa faute est drôle, à cause d'un tract beaucoup moins |
| 5 | Garder « Les Marches du pouvoir » ? | **Oui** |
