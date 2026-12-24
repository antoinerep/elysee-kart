# Circuit « La Chambre » : fiche à valider

État : **proposition, rien n'est construit** (2026-12-23). Tâche 20 du `BACKLOG.md`, étape (a).

## 1. Résumé pour le PO

1. Les karts, minuscules, font la course dans une chambre d'enfant : tapis, bureau, lit, étagère.
2. On part du tapis, on monte sur le bureau par une grande règle, puis on slalome entre la lampe, des crayons et une pile de cahiers.
3. Le grand moment : un vol plané du bureau jusqu'au lit, puis un gros oreiller, un matelas qui rebondit et une couette en toboggan.
4. Le passage secret file sous le lit, dans le noir. Une chaussette perdue et des moutons de poussière dorés le trahissent.
5. Un tour fait environ 1 185 m, soit 45 à 51 s en 100cc selon le calcul. À confirmer en jeu.

## 2. Plan vu de dessus

Nord en haut. Un caractère = 5 m en largeur, une ligne = 10 m. La piste ne se croise jamais.

```
         ######################F~~~~~~~~####################      F  tremplin de vol
     ###                                                     ###  ~  vide
   #            BUREAU (y=12)                 LIT (y=8)          #
   #                                                             #
   #                                                             T  matelas qui rebondit
   #                                                             #
   #               #########L####                                #  L  livre ouvert
   #           #                    #                            #
   #         #                        #                          #
   #         #                        # .                        #
   #         #                        #   .                      P  pli de couette
   #         #                        #    .                     #
   #         D                        #      .    LIT-TIROIR     #  D  départ, cap sud
   #         #                        #        .                 P  pli de couette
   #         #                        #          .               #
   #         #                        #            .             #
   #         #                        #             .           #   .  passage secret
   #         #                          #             .        #
   #         #                              ################
   #         #
    #       #
      #####
   règle     tapis                  (colonne ouest, au sol)     couette en toboggan
```

Sens de la course : D vers le sud, demi-tour, règle vers le nord, bureau et vol vers l'est, couette vers le sud, sol vers l'ouest puis le nord, étagère vers l'ouest, retour en D.

**Meubles (emprises en x et z, coins arrondis)**

| Meuble | x | z | Dessus |
|---|---|---|---|
| Bureau | −165 à −1 | −145 à −75 | y = 12 |
| Lit | 37 à 175 | −145 à −72 | y = 8 |
| Lit-tiroir, sorti du lit | 37 à 148 | −72 à 48, coins sud de rayon 18 au plus | y = 7, dessous à 5,5 au moins |
| Étagère basse, couchée devant le bureau | −70 à −17 | −71 à −49 | y = 1 |
| Pièce | −190 à 200 | −170 à 120 | sol à y = 0 |

**Pourquoi un lit-tiroir ?** Le moteur ne connaît qu'une hauteur de sol par point du plan. Une route ne peut donc pas passer sous une autre route. Le passage secret doit filer sous une partie du lit où personne ne roule : c'est le rôle du lit-tiroir.

**Échelle.** Les objets suivent celle du Repas présidentiel (1 cm réel ≈ 0,6 m de jeu). Les hauteurs des meubles sont réduites et le bureau est allongé, sinon la montée serait beaucoup trop longue.

## 3. Tracé

Repère : x = est, z = sud, y = hauteur. Latéral : − à gauche, + à droite du sens de la course. `s` = distance depuis le départ.

**Largeurs.** Demi-largeur de route 8 m, murs à 11 m, constantes sur tout le tour (le moteur n'en accepte qu'une). Dans l'étagère, la partie roulante est réduite à 5,5 m par la surface (§4, étape 9).

| s (m) | x | z | y | Demi-largeur | Surface | Repère |
|---|---|---|---|---|---|---|
| 0 | −100 | 5 | 0 | 8 | Tapis (route) | Départ, cap sud |
| 30 | −100 | 35 | 0 | 8 | Tapis | |
| 60 | −100 | 65 | 0 | 8 | Tapis | Début du demi-tour à droite, R 25 |
| 73 | −103,3 | 77,5 | 0 | 8 | Tapis | |
| 86 | −112,5 | 86,7 | 0 | 8 | Tapis | |
| 99 | −125 | 90 | 0 | 8 | Tapis | |
| 112 | −137,5 | 86,7 | 0 | 8 | Tapis | |
| 125 | −146,7 | 77,5 | 0 | 8 | Tapis | |
| 139 | −150 | 65 | 0 | 8 | Tapis | Fin du demi-tour, cap nord |
| 159 | −150 | 45 | 0 | 8 | Bois (route) | Pied de la règle |
| 169 | −150 | 35 | 0,5 | 8 | Bois | |
| 219 | −150 | −15 | 6 | 8 | Bois | |
| 269 | −150 | −65 | 11,5 | 8 | Bois | |
| 279 | −150 | −75 | 12 | 8 | Bois | Haut de la règle |
| 294 | −150 | −90 | 12 | 8 | Bureau (route) | Virage de la lampe à droite, R 30 |
| 306 | −147,7 | −101,5 | 12 | 8 | Bureau | |
| 318 | −141,2 | −111,2 | 12 | 8 | Bureau | |
| 329 | −131,5 | −117,7 | 12 | 8 | Bureau | |
| 341 | −120 | −120 | 12 | 8 | Bureau | Cap est |
| 349 | −112 | −120 | 12 | 8 | Bureau | |
| 367 | −95 | −124 | 12 | 8 | Bureau | Slalom, crayons |
| 384 | −78 | −120 | 12 | 8 | Bureau | |
| 402 | −61 | −116 | 12 | 8 | Bureau | Slalom, cahiers |
| 419 | −44 | −120 | 12 | 8 | Bureau | |
| 433 | −30 | −120 | 12 | 8 | Bureau | Élan |
| 453 | −10 | −120 | 12 | 8 | Tremplin de vol | Pied du tremplin |
| 463 | −1 | −120 | 12 | 8 | Vide | Bord du bureau |
| 501 | 37 | −120 | 8 | 8 | Couette (route) | Bord du lit |
| 544 | 80 | −120 | 8 | 8 | Couette | Réception |
| 594 | 130 | −120 | 8 | 8 | Couette | Virage de l'oreiller à droite, R 30 |
| 606 | 141,5 | −117,7 | 8 | 8 | Couette, oreiller à gauche | |
| 617 | 151,2 | −111,2 | 8 | 8 | Couette, oreiller à gauche | |
| 629 | 157,7 | −101,5 | 8 | 8 | Couette, oreiller à gauche | |
| 641 | 160 | −90 | 8 | 8 | Couette | Cap sud |
| 659 | 160 | −72 | 8 | 8 | Couette | Haut du toboggan |
| 669 | 160 | −62 | 7,6 | 8 | Couette | |
| 707 | 160 | −24 | 4 | 8 | Couette | |
| 745 | 160 | 14 | 0,4 | 8 | Couette | |
| 757 | 160 | 26 | 0 | 8 | Parquet (route) | |
| 761 | 160 | 30 | 0 | 8 | Parquet | Virage à droite, R 30 |
| 773 | 157,7 | 41,5 | 0 | 8 | Parquet | |
| 785 | 151,2 | 51,2 | 0 | 8 | Parquet | |
| 796 | 141,5 | 57,7 | 0 | 8 | Parquet | |
| 808 | 130 | 60 | 0 | 8 | Parquet | Cap ouest |
| 832 | 106 | 60 | 0 | 8 | Parquet | Entrée du passage, à droite |
| 883 | 55 | 60 | 0 | 8 | Parquet | Virage à droite, R 30 |
| 895 | 43,5 | 57,7 | 0 | 8 | Parquet | |
| 907 | 33,8 | 51,2 | 0 | 8 | Parquet | |
| 919 | 27,3 | 41,5 | 0 | 8 | Parquet | |
| 930 | 25 | 30 | 0 | 8 | Parquet | Cap nord |
| 960 | 25 | 0 | 0 | 8 | Parquet | |
| 990 | 25 | −30 | 0 | 8 | Parquet | Sortie du passage ; virage à gauche, R 30 |
| 1 002 | 22,7 | −41,5 | 0 | 8 | Parquet | |
| 1 014 | 16,2 | −51,2 | 0 | 8 | Parquet | |
| 1 026 | 6,5 | −57,7 | 0 | 8 | Parquet | |
| 1 037 | −5 | −60 | 0 | 8 | Parquet | Cap ouest |
| 1 042 | −10 | −60 | 0,25 | 8 | Bois | Montée sur l'étagère |
| 1 049 | −17 | −60 | 0,9 | 8 | Bois | |
| 1 053 | −21 | −60 | 1 | 8 | Bois | Livre ouvert (tremplin) |
| 1 069 | −37 | −60 | 1 | **5,5** | Bois ; tranches de livres = hors-piste | Passage étroit |
| 1 087 | −55 | −60 | 1 | **5,5** | Bois | |
| 1 102 | −70 | −60 | 0,4 | 8 | Bois | Virage à gauche, R 30 |
| 1 114 | −81,5 | −57,7 | 0 | 8 | Tapis | |
| 1 126 | −91,2 | −51,2 | 0 | 8 | Tapis | |
| 1 138 | −97,7 | −41,5 | 0 | 8 | Tapis | |
| 1 150 | −100 | −30 | 0 | 8 | Tapis | Cap sud, grille |
| 1 185 | −100 | 5 | 0 | 8 | Tapis | Arrivée |

## 4. Le tour, vécu par le joueur

| # | Séquence | Ce que le joueur vit |
|---|---|---|
| 1 | **Tapis** (départ) | Grille entre des cubes de bois plus hauts que les karts et une voiture miniature. Pad après la ligne, puis demi-tour à droite : premier drift |
| 2 | **La règle** | Longue montée graduée, un gros chiffre tous les 10 m. Le bureau grandit, puis la chambre entière apparaît |
| 3 | **La lampe** | Virage à droite autour du pied de la lampe, dans son rond de lumière |
| 4 | **Slalom du bureau** | Deux crayons debout à droite, une pile de cahiers à gauche. Tout droit, on touche les deux |
| 5 | **Vol plané** | Pad, tremplin doré, et le vide jusqu'au lit. On passe devant les affiches de campagne |
| 6 | **L'oreiller** | Virage à droite. À la corde, on garde sa vitesse. Trop large, on s'enfonce dans l'oreiller |
| 7 | **Le matelas et la couette** | Grand rebond au bord du matelas (deux figures possibles), puis descente en toboggan avec deux plis qui font sauter |
| 8 | **Autour du lit** | Longue courbe au sol. Une fente sombre s'ouvre à droite : passage secret ou route ? |
| 9 | **L'étagère** | Saut par-dessus le livre ouvert, puis passage étroit entre les livres. Dépasser reste risqué |
| 10 | **Retour au tapis** | Virage à gauche sous l'urne-tirelire, ligne d'arrivée |

## 5. Éléments de jeu

### 5.1 Tremplins

Aucun nouveau mécanisme : le matelas et les plis sont des tremplins ordinaires, dans les valeurs déjà utilisées (4,5 à 11 m/s, et 15 pour le vol).

| Tremplin | Pied (x, z) | s | Longueur / hauteur | Demi-largeur | Élan vertical | Constante proposée |
|---|---|---|---|---|---|---|
| **Vol du bureau** | (−10, −120) | 453 | 7 / 1,6 m | 8 | 15 | `CHAMBRE_LAUNCH_UP_GLIDE` |
| **Matelas** | (160, −78) | 653 | 5 / 0,9 m | 8 | 11 | `CHAMBRE_LAUNCH_UP_MATTRESS` |
| Pli 1 | (160, −20) | 711 | 4 / 0,35 m | 8 | 4,5 | `CHAMBRE_LAUNCH_UP_FOLD` |
| Pli 2 | (160, 6) | 737 | 4 / 0,35 m | 8 | 4,5 | `CHAMBRE_LAUNCH_UP_FOLD` |
| Livre ouvert | (−22, −60) | 1 054 | 5 / 0,9 m | 8 | 6,5 | `CHAMBRE_LAUNCH_UP_BOOK` |

Ces constantes vont dans `src/track/cities/chambre.ts`, comme celles du Repas. Rien à changer dans `src/physics/tuning.ts`.

### 5.2 Vol plané « Du bureau au lit »

| | |
|---|---|
| Décollage | 15 m/s, sur toute la largeur : **tout le monde vole**. `maxTime` = 3,0 s (`CHAMBRE_GLIDE_MAX_TIME`), couloir ±11,4 m |
| Dénivelé | Le lit est 4 m plus bas que le bureau : le vol dure plus longtemps qu'au Repas |
| Vide | 38 m, de 9 à 47 m après le pied du tremplin |
| Début de la réception (`landingT`) | s = 513, soit 60 m après le pied |
| Réception | Droite et dégagée jusqu'à 140 m après le pied |
| Ligne sûre | Au centre, en vol neutre. 4 pièces à 40, 50, 60 et 70 m du pied, à 7,9 / 6,7 / 5,4 / 4,1 m au-dessus du lit |
| Ligne risquée | À gauche, le long du mur aux affiches : décoller à gauche, puis piquer. 3 anneaux et 6 pièces entre eux |
| Vol raté | Chute vers le parquet, replacement 25 m avant le tremplin (règle existante) |

**Anneaux**, rayon 2 m, espacés de 12 m :

| Distance au pied | Latéral | Hauteur absolue (y) | Hauteur au-dessus de la ligne centrale |
|---|---|---|---|
| 26 m | −5 | 17,5 | 7,3 |
| 38 m | −6,5 | 15,4 | 6,4 |
| 50 m | −5 | 12,4 | 4,4 |

**Durées et points de chute calculés**, à vitesse maximale, sans pièces ni boost. Distances depuis le pied du tremplin.

| Cylindrée | Piqué | Neutre | Redressé |
|---|---|---|---|
| 50cc | 2,1 s, 59 m | 3,7 s, 90 m | 3,9 s, 83 m |
| 100cc | 2,0 s, 63 m | 3,6 s, 98 m | 3,9 s, 92 m |
| 150cc | 2,0 s, 67 m | 3,5 s, 106 m | 3,9 s, 101 m |
| Élysée | 1,9 s, 71 m | 3,4 s, 112 m | 3,8 s, 110 m |

### 5.3 Passage secret « Sous le lit »

| | |
|---|---|
| Tracé | Ligne droite de 109 m, de (106, 51) à (34, −31). La route fait 159 m entre les deux |
| Couloir | Demi-largeur 4 m, surface `dirt` : grip 0,85, vitesse ×0,9 (`CHAMBRE_SHORTCUT`) |
| Hauteur libre | 5,5 m au moins (la caméra est à 2,6 m) |
| Turbo | **Aucun au départ.** Un pad de 8 m en réserve si le gain mesuré est inférieur à 1,0 s |
| Gain estimé | ≈ 1,3 s en 150cc sans drift. Fourchette visée : 1,0 à 1,8 s |
| Contenu | Moutons de poussière, chaussette perdue, bille, pièce de puzzle, bulletin de vote oublié. Tout est au bord, rien ne bloque |

**Indices pour le trouver**, du plus discret au plus clair :
1. sur la couette, puis dans le virage, on aperçoit de loin une lueur sous le lit ;
2. une chaussette rayée dépasse de l'entrée, en travers du bas-côté ;
3. des moutons de poussière dorés mènent de la route à l'entrée : c'est le fil doré commun à tous les circuits, redessiné ;
4. à l'entrée, le panneau « ? » commun et une étiquette d'écolier « Sous le lit ».

**Dans le noir** veut dire couleurs très sombres et bords soulignés de points phosphorescents. Aucune lumière ajoutée. Le joueur doit voir les deux bords à 30 m au moins.

### 5.4 Boîtes, pads, pièces, obstacles

| Élément | Position (x, z) | s | Détail |
|---|---|---|---|
| Boîtes A | (−150, 55) | 149 | 5 boîtes, avant la règle |
| Boîtes B | (−116, −120) | 345 | 4 boîtes, avant le slalom |
| Boîtes C | (122, 60) | 816 | 5 boîtes, avant le choix du passage |
| Boîtes D | (25, 0) | 960 | 4 boîtes, **sur la route seulement** : consolation pour qui ignore le passage |
| Pad 1 | (−100, 25) | 20 | Latéral 0, 8 m |
| Pad 2 | (−150, 42) | 162 | Latéral 0, 8 m, pour lancer la montée |
| Pad 3 | (−34, −120) | 430 | Latéral 0, 8 m, élan du vol |
| Crayons | (−95, −119,5) | 367 | Deux crayons debout, serrés : un seul pilier solide, rayon 1,5 m, latéral +4,5 |
| Pile de cahiers | (−61, −120,5) | 402 | Pilier solide, rayon 1,8 m, latéral −4,5 |
| Serre-livres (4) | x = −50 et −60, z = −52,5 et −67,5 | 1 082 et 1 092 | Piliers solides, rayon 1,5 m, latéral ±7,5 |

- **Oreiller** : latéral −8 à −2, du deuxième au dernier quart du virage. Vitesse ×0,8, grip 0,9 (`CHAMBRE_PILLOW_SPEED`, `CHAMBRE_PILLOW_GRIP`).
- **Pièces** : placement automatique habituel (10 à 14 groupes, §5.1 du `DESIGN.md`), plus les 10 pièces du vol.

### 5.5 Portes et réapparition

**13 portes**, aucune dans la section contournée par le passage :

| Porte | Position (x, z) | s |
|---|---|---|
| 0 | (−100, 5) | 0 |
| 1 | (−125, 90) | 99 |
| 2 | (−150, −15) | 219 |
| 3 | (−150, −75) | 279 |
| 4 | (−78, −120) | 384 |
| 5 | (−20, −120) | 443 |
| 6 | (80, −120) | 544 |
| 7 | (151, −111) | 617 |
| 8 | (160, −24) | 707 |
| 9 | (113, 60) | 825 |
| 10 | (16, −51) | 1 014 |
| 11 | (−37, −60) | 1 069 |
| 12 | (−91, −51) | 1 126 |

**Où peut-on tomber ?** Seulement dans le vide du vol. Partout ailleurs, des bords arrêtent le kart : rebords de la règle, ourlet de la couette, tranches des livres.

| Cas | Réapparition |
|---|---|
| Chute pendant le vol | (−35, −120), sur le bureau, face au tremplin et juste avant le pad 3 |
| Bloqué plus de 3 s contre un mur | Sur la ligne centrale, à la même hauteur du tour |

## 6. Décor, par priorité

**Priorité 1 : sans eux, le circuit ne se comprend pas**
- Bureau, lit et lit-tiroir, étagère, tapis rond, parquet, quatre murs, plinthes, fenêtre.
- Règle graduée, lampe de bureau, crayons, pile de cahiers, livre ouvert, livres debout, oreiller, couette à plis.
- Tremplin de vol doré, entrée du passage et ses indices.

**Priorité 2 : le sourire**
- **Réveil** à gros chiffres sur le mur du lit : il affiche « 49.3 », sonne et tremble quand le premier kart se pose sur le lit.
- **Urne en tirelire** transparente au-dessus de l'étagère, pleine de pièces « 1 € ».
- **Trois affiches de campagne inventées** : « Votez Doudou », « La sieste pour tous », « Moins de brocolis, plus de récré ».
- Cubes de bois à lettres qui forment « VOTE » sur le tapis, voiture miniature à cocarde sans marque.
- Peluche ours avec une écharpe tricolore, assise au bord du lit.

**Priorité 3 : si le budget de rendu le permet**
- Mobile d'avions en papier au-dessus du vol (à y = 24 au moins), taille-crayon, gomme, trombones, globe.
- Isoloir miniature en rideau de poupée, médaille « Meilleur perdant ».
- Bulletins en papier froissé autour de la corbeille.

**Garde-fous.** Aucune marque, aucun jouet ni personnage existant : cubes en bois lisses, sans plots emboîtables. Aucune personne réelle dans cette version, donc aucune citation à vérifier.

## 7. Ambiance

| | De jour | Variante de nuit |
|---|---|---|
| Lumière | Fin d'après-midi chaude, par la fenêtre | Lune bleutée par la fenêtre |
| Couleurs | Murs bleu pâle, parquet miel, tapis vert, couette rouge et blanche | Mêmes objets, assombris |
| Repères | Bords de piste contrastés : la nappe trop claire du Repas a été critiquée | Étoiles phosphorescentes au plafond, veilleuse, points lumineux au bord de la piste, phares des karts |
| Jeu | — | **Identique** : purement visuel, comme Lyon de nuit |

- **Musique** : une berceuse de boîte à musique qui s'emballe. Composition originale, clochettes, xylophone et basse ronde, 144 BPM. Musique livrée : « Le ressort s’emballe ».
- **Sons** : réveil au passage du premier, ressort du matelas. Sous le lit, un écho étouffé serait un plus facultatif.
- Le miroir est automatique, comme pour tous les circuits.

## 8. Vérifications par le calcul

| Point | Résultat | Limite | Verdict |
|---|---|---|---|
| Longueur | ≈ 1 185 m, droites et arcs additionnés | — | Écart attendu avec la courbe du jeu : ±1 % |
| Temps au tour en 100cc | 1 185 / 25,2 = 47,0 s à vitesse constante. Fourchette : 45 à 49 s seul, 48 à 51 s pour les bots | 40 à 55 s | Conforme |
| Pente de la règle | 11 % | 12 % (norme visée) | Conforme |
| Pente de la couette | 9,5 % | 12 % | Conforme |
| Montée de l'étagère | 9,3 % | 12 % | Conforme |
| Rayon minimal | 25 m (demi-tour du tapis), environ 29 m dans le slalom | 20 m | Conforme |
| Croisements | Aucun, même à des hauteurs différentes | 0 | Conforme |
| Distance entre deux portions non voisines | 50 m (règle et tapis) | 30 m, soit 2 × (11 + 4) | Conforme |
| Passage secret et routes | Le lit-tiroir ne porte aucune route | 0 superposition | Conforme |
| Fin du vide avant le poser le plus court | 59 − 47 = 12 m (piqué 50cc) | 8 m | Conforme |
| Durée de vol neutre ou redressé | 3,4 à 3,9 s | 2 à 4 s | Conforme, **près du haut** |
| Marge après le poser le plus long | 140 − 112 = 28 m. Avec un gros boost en Élysée : poser à ≈ 124 m, marge 16 m | 10 à 16 m | Conforme |
| Saut du matelas | ≈ 25 m en 100cc, ≈ 47 m en Élysée avec boost : poser à z = −26 au plus loin | Pli 1 à z = −20 | Conforme, **6 m de marge** |
| Saut des plis | ≈ 13 m en 100cc, ≈ 24 m en Élysée avec boost | Virage à z = 30 | Conforme. En Élysée, le pli 2 peut être avalé |
| Saut du livre | ≈ 14 m en 100cc, ≈ 22 m en Élysée avec boost : poser à x = −49 au plus loin | Serre-livres à x = −50 | **Très juste : à mesurer** |
| Grille de 8 karts | 26 m derrière la ligne, pour 35 m droits | — | Conforme |

**Reste à mesurer en jeu** : longueur exacte, temps par cylindrée, points de chute réels (`simulateGlide`), gain du passage (sans drift, puis expert), anneaux à toutes les cylindrées, saut du livre, FPS et draw calls.

## 9. Risques

| Risque | Parade |
|---|---|
| Élan trop faible (choc juste avant le tremplin) : le kart tombe | Le pad 3 suit la réapparition. Si c'est frustrant : poser un coussin plus lent en rattrapage, comme le plateau du Repas |
| Atterrissage du livre dans le passage étroit | Baisser l'élan de 6,5 à 4,5, ou reculer les serre-livres de 5 m |
| Passage étroit : bouchon à 8 karts et bots bloqués | 11 m roulants restent libres. Retirer deux serre-livres si les bots s'y coincent |
| Largeur réelle non réglable localement | Rétrécissement par la surface et les piliers. Déplacer les murs demanderait une évolution du moteur : non demandé |
| Le lit-tiroir ou la couette masque la caméra ou la vue du passage | Vérifier la hauteur libre et vider l'espace au-dessus de la caméra |
| Passage trop fort ou trop faible pour un expert | Longueur fixe ; on règle avec le pad en réserve et la surface |
| Décor trop lourd | Décor fusionné, livres et cubes en `InstancedMesh`, 30 maillages au plus pour le circuit |
| Nuit illisible sur téléphone | Bords lumineux obligatoires ; livrer la nuit après validation du jour |

## 10. Critères d'acceptation

1. Tour de 40 à 55 s en 100cc pour un bot seul en piste.
2. Quatre bots, puis huit, finissent 3 tours à chaque cylindrée, en normal et en miroir, sans blocage.
3. Vol : posé sur le lit aux 4 cylindrées et dans les 3 postures, avec un élan de ×0,75 à ×1,35. Neutre et redressé : 2 à 4 s.
4. Ligne risquée plus rapide que la sûre, mais moins rentable que le passage secret. Estimation : 0,4 à 0,6 s de gain.
5. Passage secret : 1,0 à 1,8 s de gain en 150cc sans drift, sans mur, portes dans l'ordre.
6. Une chute ne fait jamais gagner de temps.
7. Pentes de 12 % au plus, portions séparées de 30 m au moins, aucun croisement.
8. Moins de 150 draw calls avec 8 karts, y compris tous en vol, et 60 FPS.
9. Une personne qui découvre le circuit trouve le passage en 3 tours, sans aide orale.
10. Aucune marque, aucun jouet reconnaissable, aucune citation réelle.

**Impacts code après validation**

| Agent | Fichiers |
|---|---|
| `agent-track-artist` | `src/track/cities/chambre.ts`, `src/track/props/chambre/`, thème « chambre » dans `src/track/shortcutHints.ts` |
| `agent-ai-gameplay` | Thème musical, son du réveil |
| `agent-qa-tester` | Tests du circuit, du vol et du passage |
| `agent-game-designer` | Fiche dans `DESIGN.md` §7, avec les valeurs mesurées |

## 11. Choix à trancher par le PO

| # | Question | Recommandation |
|---|---|---|
| 1 | Un **lit-tiroir** à côté du lit, pour loger le passage secret sans croisement ? | Oui, c'est ce qui rend le passage possible |
| 2 | Vol plané **obligatoire** pour tous, sans route de secours ? | Oui, c'est le moment fort, et le Repas fait déjà ainsi |
| 3 | Passage signalé comme ailleurs (panneau « ? »), ou seulement par la chaussette et la lueur ? | Panneau conservé, pour les plus jeunes |
| 4 | Musique originale, ou reprise de la « Valse du banquet » ? | Originale, livrée après le tracé |
| 5 | Variante de nuit tout de suite ou plus tard ? | Plus tard, une fois le jour validé |
| 6 | Dans quel Grand Prix ? | Hors coupe au lancement |

## Variante « Nuit de Noël »

Construite le 24/12/2026 : même tracé, décor de nuit et six cadeaux sur la chaussée. Réglages et règles : `DESIGN.md`, §7.0.0 sexies.
