# Lieux, lot 3 : Caventou (Lille), musée du Louvre, Grand Stade

Recherche du 2026-12-24. Niveaux : **[V]** vérifié (donnée ouverte, source officielle ou vu sur photo), **[P]** pressenti (déduction, estimation, source unique faible), **[I]** incertain ou inconnu.

Règle pour le jeu : aucun numéro de maison, aucune plaque, aucun nom ni détail sur des habitants. Les photos de rue en montrent : ne pas les reproduire.

---

## 1. Caventou, Lille-Sud (priorité 1)

### 1.1 Identification

| Demande du PO | Nom trouvé | Niveau |
|---|---|---|
| rue Caventou | Rue Caventou | [V] OSM, BD TOPO |
| rue Lefort | **Rue Le Fort** (en deux mots dans OSM et BD TOPO ; « Lefort » circule aussi) | [V] |
| rue Michel Ange | Rue Michel-Ange | [V] |
| le square à côté | **Square de Filbertville** (accès rue de Filbertville, ouvert 24 h/24, chiens en laisse) | [V] pour le square, [P] que ce soit celui du PO |

Les trois rues sont parallèles. Elles relient la rue Abélard (au nord) à la rue Berthelot (au sud), comme les barreaux d'une échelle [V]. La boucle existe donc pour de vrai. Le square est au sud de Berthelot, juste au pied de la rue Caventou. On voit ses arbres au bout de la rue [V, photo].

Repère fort : **l'église Saint-Philibert**, rue Berthelot, visible au bout de la rue Michel-Ange [V, photo].

### 1.2 Repère et carrefours

- Origine (0, 0) : carrefour Caventou × Abélard, lat 50.6129289, lon 3.0690224.
- x vers l'est, z vers le sud, en mètres. Conversion utilisée : 1° de longitude = 70 780 m, 1° de latitude = 111 240 m. Les mètres sont calculés à partir des nœuds OSM (axe de chaussée), précision de l'ordre de 1 à 2 m [P].

| Carrefour | x | z | lat, lon [V] |
|---|---|---|---|
| Caventou × Abélard | 0 | 0 | 50.6129289, 3.0690224 |
| Le Fort × Abélard | 46,3 | 11,2 | 50.6128282, 3.0696761 |
| Michel-Ange × Abélard | 137,2 | 33,5 | 50.6126275, 3.0709610 |
| Caventou × Berthelot | -44,4 | 110,5 | 50.6119355, 3.0683955 |
| Le Fort × Berthelot | 0,9 | 127,2 | 50.6117857, 3.0690351 |
| Michel-Ange × Berthelot | 68,4 | 160,4 | 50.6114867, 3.0699893 |

```
   O(Caventou)---48 m---Le Fort-------94 m-------Michel-Ange      rue Abélard       N en haut
      /                   /                           /
     / 119 m             / 124 m                     / 144 m
    /                   /                           /
   +--------48 m-------+-----------75 m------------+               rue Berthelot
 [Square de Filbertville]              [église Saint-Philibert]
```

### 1.3 Les rues

| Rue | Longueur | Orientation | Sens (voitures) | Chaussée BD TOPO | Façade à façade | Hauteurs à la gouttière (échantillon) |
|---|---|---|---|---|---|---|
| Caventou | 119 m | cap 202° (vers SSO) | unique, nord vers sud | 4 m | env. 12 m | 6,5 à 9 m |
| Le Fort | 124,5 m | cap 21° (vers NNE) | unique, sud vers nord | 4 m | env. 12 m | 7 à 12,5 m |
| Michel-Ange | 144 m | cap 208° (vers SSO) | unique, nord vers sud | 4 m | env. 12,5 m | 8 à 14 m |
| Berthelot (tronçon utile) | 48 + 75 m | cap 110 à 116° (ESE) | pas de sens unique dans OSM | 4 m | inconnu [I] | non mesuré |
| Abélard (tronçon utile) | 48 + 94 m | cap 104° (ESE) | pas de sens unique dans OSM | 4 m | inconnu [I] | non mesuré |

- Longueurs, caps et sens : [V] (OSM, recoupé avec BD TOPO).
- Zone 30, asphalte, éclairage, trottoirs des deux côtés ; les trois rues sont à double sens pour les vélos [V].
- « Façade à façade » : calculé sur quelques emprises de bâtiments BD TOPO, donc [P].
- La « chaussée 4 m » est la bande de roulement. Sur les photos, il faut y ajouter le stationnement des deux côtés puis les trottoirs : environ 2 m de trottoir + 2 m de stationnement + 4 m de chaussée + 2 m + 2 m [P].

### 1.4 Plan prêt à tracer

**Boucle A, petit tour (env. 340 m), respecte les sens uniques :** Caventou vers le sud, Berthelot vers l'est, Le Fort vers le nord, Abélard vers l'ouest.

**Boucle B, recommandée (env. 528 m) :** Caventou vers le sud, Berthelot vers l'est jusqu'à l'église, Michel-Ange vers le nord (à contresens du réel, sans importance en jeu), Abélard vers l'ouest. Le Fort devient un raccourci ou le tour 2. Trois tours font environ 1,6 km.

Points de la boucle B, dans l'ordre (x, z) :

```
( 0.0,   0.0)   départ, coin Abélard
( -2.5,  5.9)
(-41.6, 103.4)
(-44.4, 110.5)  virage à gauche, 92°
(-38.3, 112.8)
( -6.9, 124.1)
(  0.9, 127.2)  débouché de Le Fort
(  6.9, 129.5)
( 21.1, 136.1)
( 32.0, 142.0)  église côté droit (sud)
( 54.4, 153.4)
( 68.4, 160.4)  virage à gauche, 88°
( 71.7, 154.1)
(134.8, 37.9)
(137.2, 33.5)   virage à gauche, 105°
( 52.3, 12.7)
( 46.3, 11.2)   débouché de Le Fort
(  8.7,  2.2)
(  0.0,  0.0)   virage à gauche, 82°, fin de tour
```

Raccourci Le Fort, du sud vers le nord : (0.9, 127.2), (3.8, 119.7), (44.7, 15.1), (46.3, 11.2).

Détour par le square, à la place du tronçon (-44.4, 110.5) → (-6.9, 124.1). **[P], tracé de jeu inventé dans l'emprise réelle** :

```
(-44.4, 110.5) (-46, 121) portail  (-60, 133) (-70, 150) (-66, 160)
(-60, 147) (-48, 140) (-33, 132) (-20, 122) (-6.9, 124.1)
```

Conseil d'échelle [P] : faire rouler les karts sur toute la largeur de 12 m (trottoirs compris), avec les voitures garées en obstacles. Si le tour est trop court, allonger les longueurs d'un facteur 1,3 à 1,5 sans toucher aux angles.

### 1.5 Emprises utiles

| Élément | x (min, max) | z (min, max) | Niveau |
|---|---|---|---|
| Square de Filbertville (polygone irrégulier) | -88, -27 | 112, 170 | [V] OSM |
| Aire de jeux dans le square (env. 20 × 20 m) | -59, -33 | 122, 144 | [V] OSM |
| Église Saint-Philibert | 42, 72 | 165, 208 | [V] OSM |

Contour du square : (-73.0, 111.6), (-78.9, 127.6), (-88.0, 152.1), (-84.8, 155.7), (-82.8, 158.5), (-62.8, 169.5), (-62.6, 169.0), (-49.9, 145.5), (-37.3, 152.7), (-36.1, 153.5), (-34.6, 149.3), (-26.7, 128.0), (-28.5, 127.4).

### 1.6 Le bâti

**Données** (BD TOPO, 308 bâtiments dans le rectangle des rues, comptage approximatif) [V] :
- 132 résidentiels, 90 annexes, 79 indifférenciés, 4 commerces ou services, 1 religieux.
- Sur 147 bâtiments datés : 1900-1909 : 6 ; 1910-1919 : 35 ; **1920-1929 : 48** ; **1930-1939 : 24** ; 1950-1959 : 20. L'intuition « maisons de 1930 » est à élargir : surtout 1910 à 1930.
- Sur les 227 bâtiments avec un nombre d'étages : 1 niveau 94 (surtout des annexes), 2 niveaux 29, 3 niveaux 96, 4 ou plus 8.
- Codes matériaux dominants « murs 40 / toiture 10 » : lus comme brique et tuile [P], conforme aux photos.

**Vu sur les photos** (MEL, septembre 2026) [V] :
- Maisons de ville mitoyennes en bande, étroites, rez-de-chaussée + 1 étage + toit à la Mansart en tuiles avec lucarne. Ce ne sont pas des courées (aucune vue ; présence dans l'îlot inconnue [I]).
- Briques rouges à brun foncé, quelques façades peintes en saumon ou rose. Bandes et arcs en briques blanches ou crème, linteaux cintrés, quelques décors en briques vernissées turquoise.
- Portes hautes et étroites (bois brun, noir, vert sombre ou blanc) avec imposte ; petite marche ; soupiraux au ras du trottoir.
- Volets roulants blancs, fenêtres blanches, quelques grandes baies arrondies, pignons à pas de moineaux.
- Plantes grimpantes, poubelles sur le trottoir, antennes sur les toits, câbles en façade.
- Trottoirs en asphalte gris (Caventou) ou rouge brun (Le Fort) ; pavés autobloquants rouges sur au moins un angle côté Abélard ; bordures en pierre, herbes dans les joints.
- Stationnement des deux côtés, marqué par des tirets blancs. « 30 » et pictogrammes vélo peints au sol.
- Abris vélos en demi-tonneau gris « Lille », potelets blancs ou gris.
- Arbres : presque aucun dans les trois rues ; ils sont dans le square.

**Repères à modéliser (les « pile comme il faut »)** :

| Repère | Description | Niveau |
|---|---|---|
| Maison en meulière, rue Le Fort | Pierre brune rocailleuse, oriel bleu à pans sous un toit débordant, frise en damier turquoise, deux grandes arches, porte en bois. Art nouveau. | [V] photo, Commons |
| Église Saint-Philibert | 1911, architecte Maurice Cockenpot, néo-romane, brique polychrome, rosace, toit à deux pentes, **pas de clocher**, croix métallique en façade, nef à bas-côtés | [V] Mérimée |
| Ancien presbytère | À l'ouest de l'église, un étage, brique polychrome, trois travées | [V] Mérimée |
| Maison à pignon à redents | En face de l'église, à l'angle de la rue Michel-Ange | [P] source ancienne |
| Grand immeuble crème | Rue Michel-Ange, 3 à 4 niveaux, façade courbe d'aspect, porche à grille | [V] photo |
| Long bâtiment de brique rouge | Rue Berthelot, côté sud près de Le Fort, 2 à 3 niveaux, grandes fenêtres blanches en bandes, soupiraux grillagés ; usage inconnu | [V] aspect, [I] usage |
| Mur du square | Haut mur de brique à panneaux, lierre, portail métallique, grands arbres derrière, toboggan visible | [V] photo |
| Entrepôts | Angle Caventou × Berthelot, côté ouest : murs blanchis, toits à redans (sheds), graffiti | [V] photo 2023 |
| Au-delà du square | Logements modernes gris et blancs, espace vert, lampadaires fins | [V] photo |

Commerces : aucun repéré sur les photos vues ni dans les extraits OSM consultés [I]. École : d'après les sources paroissiales, un ensemble église, presbytère, école existait ; activité actuelle inconnue [I]. Le diocèse envisageait une démolition (notice de 2004) ; l'église apparaît debout sur les photos de 2026 [V].

Intérieur du square, d'après trois photos envoyées par le PO le 2026-12-24 [V] (modèle seulement : ni dans le jeu, ni en ligne ; aucune personne à reproduire) :
- **Arbres** : une dizaine de grands platanes au tronc clair tacheté, très hauts, branches nues l'hiver ; un ou deux conifères sombres au fond ; un arbuste à fleurs roses au printemps.
- **Sol des jeux** : grande nappe souple vert clair, avec une zone bleue, une bande terre cuite et des ronds jaune et orange ; bordure noire épaisse et basse, cassée en angles.
- **Jeux** : une arche de tubes gris clair (échelle à singe) d'environ 6 à 8 m, avec un mur d'escalade gris courbe et percé de prises, des cordes et un anneau noir à attaches jaunes ; une petite tour à panneaux bleu, vert et rouge avec un toboggan jaune ; une assise de toboggan bleu nuit ; un jeu à ressort rouge et orange ; bacs ronds de terre bordés de noir au pied des arbres.
- **Allées** : large allée de bitume gris moucheté, plus claire à un croisement ; herbe et feuilles mortes en bordure ; haie basse aux feuilles brunes ; massifs verts denses (type bambou) contre la clôture.
- **Mobilier** : bancs de béton bas sans dossier, poubelles cylindriques gris-bleu, lampadaires fins.
- **Autour** : bâtiment de brique rouge à deux niveaux, toit plat, bandeaux rouge vif au-dessus de grandes fenêtres blanches à petits carreaux, gouttières blanches ; son aile basse derrière ; clôture métallique brun foncé ; mur blanc peint à soubassement gris à gauche ; de l'autre côté, immeuble moderne gris clair de quatre niveaux à fenêtres décalées encadrées de blanc, rez-de-chaussée vitré sombre.

### 1.6 bis Vues de rue envoyées par le PO le 2026-12-24 [V] (modèle seulement, ni dans le jeu ni en ligne)
- **Entrée du square, rue Berthelot** : ouverture entre deux murs de brique rose à panneaux en creux, coiffés d'une bande sombre et couverts de lierre ; portail gris bas à deux battants, à barreaux ; derrière, un très grand platane, l'aire de jeux à gauche, une allée claire toute droite et des herbes hautes à droite. Au sol, pochoir blanc « TROTTOIR PAS CROTTOIR ».
- **Position de l'entrée (précisée par le PO)** : elle est cachée derrière le long mur. En roulant rue Berthelot avec le mur à sa gauche, on ne la voit qu'à son extrémité, à hauteur du carrefour avec la rue Caventou, qui débouche en face. Le mur couvert de lierre reprend de l'autre côté de l'ouverture. Au fond de la rue : bâtiment de brique à deux niveaux, hangars à toit clair à droite, grue de chantier rouge et blanche au loin.
- **Début de la rue Caventou, côté Abélard, vers le square (PO)** : rue droite et étroite entre deux rangées continues de maisons à deux étages, brique brune, rouge et rose mêlées, bandeaux et arcs blancs, lucarnes et cheminées ; au bout, dans l'axe, les grands arbres du square au-dessus d'un mur vert de lierre. À droite, garage de brique à linteau de béton en arc et petites fenêtres carrées, porte de garage blanche, garage crème, puis haut pignon aveugle de brique sombre ; plantes grimpantes et buissons sur le trottoir. Voitures garées des deux côtés, un câble tendu en travers, marques jaunes en zigzag au sol.
- **Carrefour Abélard × Caventou, vers le square (PO)** : passage piéton, bande cyclable verte à gauche, flèche blanche au sol. À gauche : petit bâtiment d'angle de brique orangée à pan coupé avec plaque bleue, puis une rangée de garages bas à rideaux gris et blancs, puis un grand pignon triangulaire de brique brune. À droite : maison plus récente de brique beige-brun à large toit d'ardoise débordant et haute cheminée carrée, volets clairs, haies taillées, une grande haie arrondie, abri à vélos gris et rouge, barrières à croisillons, panneau bleu de sens unique. Grands arbres du square dans l'axe.
- **Rue Abélard depuis Caventou (PO)** : longue rue droite ; à gauche, maisons de brique rouge vif à décors de briques vernissées vertes et blanches, arcs blancs, toits de tuiles orange, lierre, trottoir terre cuite, poubelles à couvercle jaune ; à droite, haut pignon de brique avec grands graffitis blancs et bleus, bâtiment bas de brique à porte métallique grise, panneau rond de priorité. Le pochoir « TROTTOIR PAS CROTTOIR » y est aussi.
- **Le long mur du square** borde Berthelot : brique rose, panneaux, lierre par touffes régulières, grands arbres qui débordent.
- **Bâtiment de brique rouge** à la suite du mur : deux niveaux sur soubassement, piliers saillants, grandes fenêtres blanches, soupiraux à grilles grises.
- **Carrefour Berthelot × Le Fort** : maison d'angle en brique à pan coupé, avec oriel blanc et beige à l'étage, linteaux blancs, toit de tuiles brunes à grande lucarne, rez-de-chaussée à volets blancs ; à côté, garages bas en brique ; plus loin, maisons à cheminées et une verrière bleue. Trottoir terre cuite et mur de béton à poteaux en face.
- **Carrefour Berthelot × Caventou** : hangar blanc écaillé à pignon et toit de tôle ondulée à gauche ; maison de brique orangée à volets blancs à droite ; deux sens interdits, dont un « sauf vélos » ; rangée de maisons de brique à lucarnes.
- **Maisons de Berthelot** : brique rouge, fenêtres cintrées à encadrement clair, damier de briques sous les fenêtres, porte en bois à hublot ovale, jardinières.
- **Chaussée** : bitume, bande cyclable verte, passages piétons, dents de requin blanches, « 30 » au sol, stationnement en pointillés, potelets gris à tête blanche, dalles podotactiles, abri à vélos rouge en demi-cylindre (sans logo), lampadaires gris à crosse, câbles entre façades, plaques de rue bleues.

Cinq vues de plus, envoyées le 2026-12-24 (photos 10 à 14) [V], et leur traduction en jeu :
- **Rue Berthelot vers l'ouest (10)** : à gauche, immeuble récent de brique rouge sombre, quatre niveaux, loggias et fenêtres hautes décalées à cadre gris, grille à barreaux et portillon côté église ; puis mur bas à soubassement blanc et bâtiment de brique à baies blanches. À droite, maison basse au rez-de-chaussée de brique orangée et à l'étage habillé de zinc à joints debout, petites baies sombres ; puis maison à haut pignon brun. Fils tendus le long de la rue. En jeu : immeuble au sud juste avant l'église, maison de zinc en face, au nord.
- **Église, vue de la rue Michel-Ange (11)** : brique brune ; tour centrale à gradins entre deux épaulements, couronnements de pierre ; bas-côtés en pente à petits redents ; rosace à huit lobes ; baies en plein cintre, frise en damier et filets clairs ; porte bleue ; haute croix de métal sur l'arête droite de la tour ; haies taillées et barrières basses. Hauteurs estimées sur la photo [P] : tour 17,5 m, croix 23,5 m. À gauche, mur bas à damier puis maison à redents. Au sol, bande cyclable terre cuite à contresens et hachures.
- **Milieu de la rue Michel-Ange (12)** : à droite, maison rouge à arcs, bandeaux et ancres en briques vernissées bleu-vert et pâles, soubassement gris, puis maisons à arcs clairs ; à gauche, maison orangée à grande baie, immeuble brun à trois niveaux et garage blanc, façade blanche, façades ocre.
- **Début de la rue Michel-Ange (13)** : avancées de trottoir en pavés de brique posés en chevrons ; bande bleue et pictogrammes de place réservée ; à droite, maison rouge à garage et dalle de balcon, façade ocre, plantes grimpantes ; à gauche, façade blanche à arcs.
- **Début de la rue Le Fort, depuis Abélard (14)** : à gauche, pignon à garage blanc sous bandeau crème, maison orangée, façade rouge peinte, oriel bleu plus loin ; à droite, pignon à soubassement blanc, clôture sombre à lierre, appentis, très grand pignon aveugle brun ; au bout, long bâtiment de brique à baies blanches et arbres (nus en jeu). Trottoirs en chevrons.
- **Écarts assumés** : rues élargies pour la course (§ 1.4), donc façades plus écartées que sur les photos ; ordre des maisons repris des photos, mais largeurs et maisons entre deux vues inventées ; voitures toutes du même modèle, sans marque. Le code est dans `src/track/props/caventou/landmarks.ts` et `streets.ts`.

### 1.7 Photos déjà disponibles (Panoramax, Métropole Européenne de Lille, Licence Ouverte 2.0)

Vues à 360°, à utiliser comme références (crédit « Métropole Européenne de Lille » si une image est publiée). Préfixe commun : `https://panoramax-storage-public-fast.s3.gra.perf.cloud.ovh.net/derivates/`

| Vue | Fin d'adresse |
|---|---|
| Caventou, milieu, vers le square | `66/0b/ec/4f/0339-42c5-88ed-dd950a4e9799/sd.jpg` |
| Le Fort, milieu, maison en meulière | `72/c1/d4/61/7f7e-49b7-aa0b-1fc74d55b07e/sd.jpg` |
| Michel-Ange, vers l'église | `2b/77/9d/59/4b31-44e8-a31e-2f818c9d0c86/sd.jpg` |
| Berthelot au débouché de Le Fort | `c6/8e/66/07/5397-4656-af9e-26188210a087/sd.jpg` |
| Caventou × Berthelot, mur et portail du square | `8f/f0/b9/e6/20ba-4364-8fb6-dff374b65bc4/sd.jpg` |
| Berthelot vers l'ouest (2023) | `e5/d3/dc/f5/eee6-41be-92a2-80dfb8fc2639/sd.jpg` |
| Abélard près de Le Fort | `12/56/20/8c/9aa0-4711-935a-d31073274846/sd.jpg` |
| Logements modernes au sud du square | `71/59/5f/3f/3673-44f3-bec1-d21fe04f88ef/sd.jpg` |

Recherche d'autres vues : `https://api.panoramax.xyz/api/search?bbox=3.0678,50.6113,3.0715,50.6132`

### 1.8 Photos à demander au PO

1. Intérieur du square : aire de jeux, sol, bancs, clôtures, arbres, panneau d'entrée.
2. Portail du square côté Berthelot, de face et de près.
3. Façade complète de l'église, de face, et son parvis.
4. La vue « souvenir » : le coin, la maison ou le détail auquel le PO tient (sans personnes ni plaques).
5. Gros plan des briques, des arcs et des décors turquoise, par temps clair (pour les couleurs).

### 1.9 Sources Caventou

- [OSM, rue Caventou](https://api.openstreetmap.org/api/0.6/way/37498175/full.json), [rue Le Fort](https://api.openstreetmap.org/api/0.6/way/37498176/full.json), [rue Michel-Ange](https://api.openstreetmap.org/api/0.6/way/37498177/full.json), [rue Berthelot](https://api.openstreetmap.org/api/0.6/way/42728755/full.json), [rue Abélard](https://api.openstreetmap.org/api/0.6/way/37498173/full.json) (© contributeurs OpenStreetMap, ODbL)
- [OSM, square](https://api.openstreetmap.org/api/0.6/way/521776532/full.json), [aire de jeux](https://api.openstreetmap.org/api/0.6/way/681090193/full.json), [église](https://api.openstreetmap.org/api/0.6/way/108766448/full.json)
- [IGN BD TOPO, WFS Géoplateforme](https://data.geopf.fr/wfs/ows) (couches `batiment` et `troncon_de_route`)
- [Ville de Lille, aires de jeux](https://www.lille.fr/fr/Actualites/Des-aires-de-jeux-de-qualite)
- [Mérimée IA59002269, église Saint-Philibert](https://pop.culture.gouv.fr/notice/merimee/IA59002269)
- [Lille d'Antan, église Saint-Philibert](https://www.lilledantan.com/image/eglise_saint_philibert.htm)
- [Commons, maison Art nouveau rue Le Fort](https://commons.wikimedia.org/wiki/File:Lille_maison_14_rue_le_fort.jpg) (Velvet, CC BY-SA 4.0)

Si la carte est publiée, ajouter le crédit « © contributeurs OpenStreetMap ».

---

## 2. Course de nuit au musée du Louvre, avec Lupin

### 2.1 Enchaînement proposé

Ordre simplifié pour le jeu [P] (la topologie réelle est plus complexe) :

Pyramide → hall Napoléon → escalier Daru et Victoire → galerie d'Apollon → Grande Galerie → salle des États → fossés du Louvre médiéval → cour Marly → retour sous la Pyramide.

| Lieu | Dimensions | Couleurs et décor | À caricaturer (domaine public) | Jeu |
|---|---|---|---|---|
| Pyramide | 21,6 m de haut, base 34 m [V] | Verre et métal ; nuit bleue, éclairage doré [P] | La pyramide (voir 2.3) | Départ |
| Hall Napoléon | inconnu [I] | Pierre claire, escalier hélicoïdal [P] | | Spirale descendante |
| Escalier Daru | marches : 53 selon un blog [I] | Pierre et marbre clairs, voûtes [P] | Victoire de Samothrace : statue 2,75 m, ensemble 5,57 m [V] | Grand tremplin |
| Galerie d'Apollon | env. 60 × 9 m [V] | Or, stucs, plafond peint [V] | Plafond d'Apollon de Delacroix, soleils de Le Brun | Couloir doré étroit |
| Grande Galerie | 288 × 13 m [V] | Longue voûte à verrières, colonnes par groupes [V], parquet [P] | Tableaux italiens encadrés | Ligne droite de vitesse |
| Salle des États | env. 698 m² [V] | Murs bleu nuit [V], parquet ciré [V] | Joconde (79,4 × 53 cm [V]) face aux Noces de Cana (env. 7 × 10 m [V]) | Chicane autour de la Joconde |
| Louvre médiéval | donjon : diamètre env. 15 m, hauteur d'origine env. 30 m ; fossé env. 6 m de profondeur, 9 à 10 m de large [P] | Pierre blonde, pénombre [P] | | Virage relevé autour de la base du donjon |
| Cour Marly | verrière env. 57 × 43 m [P, source unique] | Pierre claire, terrasses, ciel [P] | Chevaux de Marly de Coustou, env. 3,55 m [P] | Sauts entre terrasses |

Réserve possible : Vénus de Milo, Radeau de la Méduse, Liberté guidant le peuple (domaine public ; leurs salles n'ont pas été vérifiées [I]).

### 2.2 Arsène Lupin

- Maurice Leblanc est mort en 1941 : textes dans le **domaine public en France et dans l'UE depuis le 1er janvier 2012** [V].
- États-Unis : les textes publiés avant 1931 sont libres ; ceux de 1931 le deviennent le 1er janvier 2027 ; les plus tardifs ensuite [P].
- Le droit moral subsiste en France : citer « d'après Maurice Leblanc », ne pas salir le personnage [P].
- **Libre** : le nom et le personnage des romans, gentleman cambrioleur, roi du déguisement. Haut-de-forme, monocle, cape, canne sont des accessoires d'époque.
- **Attention** : cette silhouette vient surtout des illustrateurs, notamment Léo Fontan (1884-1965) [V] : ses dessins sont protégés en France jusqu'à fin 2035 [P]. Dessiner notre propre Lupin, sans copier une couverture.
- **Interdit** : série Netflix « Lupin » (personnage, visage de l'acteur, logo, musique), manga et dessins animés « Lupin III » (Edgar), films récents.
- Marque « Arsène Lupin » à l'INPI ou à l'EUIPO : **non vérifiée** [I]. À contrôler avant d'en faire un titre.

### 2.3 Le nom « Louvre » et les bâtiments

- L'établissement public a déposé à l'INPI une marque semi-figurative « Louvre » (n° 99776026) et la défend ; elle est jugée renommée (décision INPI du 10 octobre 2023) [V].
- La Pyramide est protégée par le droit d'auteur (I. M. Pei, mort en 2019) et le musée détient les droits patrimoniaux ; il exige autorisation et mention [V].
- L'usage commercial de l'image d'un domaine national peut demander une autorisation (Code du patrimoine, art. L621-42) [V pour la règle, P pour son application ici].
- Recommandation [P] : nom de circuit sans la marque (« La Nuit au Musée », « Musée du Lou-vroum »), aucun logo, pyramide stylisée et caricaturale, pas de vente. Ce n'est pas un avis juridique.

### 2.4 Fait divers à traiter avec tact

- **19 octobre 2025** : vol de bijoux de la Couronne dans la galerie d'Apollon, avec un monte-meubles ; bijoux toujours non retrouvés en 2026, procédure en cours (présomption d'innocence) ; galerie rouverte le 22 juillet 2026 sans les bijoux [V].
- Suites : départ de la directrice (24 février 2026), grèves début 2026, dégât des eaux [V pour la démission, P pour le reste]. Aucun nouvel incident trouvé en décembre 2026 [I].
- **À éviter** : monte-meubles ou nacelle, gilets fluo, disqueuse, vitrines brisées, couronne ou parure en butin, allusion à la direction ou aux suspects.
- Lupin voleur au Louvre reste possible si le butin est absurde (une baguette, le trophée de la course, le chronomètre). La galerie d'Apollon se traverse sans vitrines.

### Sources Louvre et Lupin

- [Vol de 2025](https://en.wikipedia.org/wiki/2025_Louvre_heist), [réouverture de la galerie d'Apollon](https://www.artnewspaper.fr/2026/07/24/reouverture-de-la-galerie-dapollon-au-louvre)
- [Pyramide](https://en.wikipedia.org/wiki/Louvre_Pyramid), [galerie d'Apollon](https://fr.wikipedia.org/wiki/Galerie_d%27Apollon), [Grande Galerie](https://en.wikipedia.org/wiki/Grande_Galerie), [escalier Daru](https://en.wikipedia.org/wiki/Escalier_Daru), [Victoire](https://en.wikipedia.org/wiki/Winged_Victory_of_Samothrace)
- [Salle des États, presse du Louvre](https://presse.louvre.fr/reopening-of-the-newly-renovated-salle-des-etatsbr-the-emmona-lisa-em-back-in-its-rightful-place), [château médiéval](https://fr.wikipedia.org/wiki/Ch%C3%A2teau_du_Louvre), [verrières](http://arthur22.free.fr/Louvre/louvre_verriere.htm), [Chevaux de Marly](https://www.larousse.fr/encyclopedie/oeuvre/les_Chevaux_de_Marly/181471)
- [Lupin, domaine public](https://www.jacobavocats.com/arsene-lupin-dans-le-domaine-public/), [Léo Fontan](https://histoire08ardennes.over-blog.com/2017/10/leo-fontan-celui-qui-donna-un-visage-a-arsene-lupin.html), [Arsène Lupin, gentleman-cambrioleur](https://fr.wikipedia.org/wiki/Ars%C3%A8ne_Lupin,_gentleman-cambrioleur)
- [Marque Louvre](https://marques.expert/etablissement-public-du-musee-du-louvre/louvre-99776026.html), [décision INPI](https://justice.pappers.fr/decision/737e67c601a6c4ecf444a7d5619da3f3a85494a3), [images d'œuvres](https://contact.louvre.fr/hc/fr/articles/18987411618077-Puis-je-utiliser-des-images-d-%C5%93uvres-du-mus%C3%A9e-du-Louvre), [UGGC, image des domaines nationaux](https://www.uggc.com/episode-1-le-droit-dauteur-en-campagne/)

---

## 3. Grand Stade

### 3.1 Identité

C'est le stade Pierre-Mauroy, à Villeneuve-d'Ascq, ouvert en août 2012 sous le nom **« Grand Stade Lille Métropole »**, renommé en 2013 [V]. Que le PO parle bien de lui : [P].

### 3.2 Faits

- Architectes Valode & Pistre et Pierre Ferret [V].
- Capacité football env. 50 000 [V].
- Hauteur 31 m [V] (OSM indique 41, écart non expliqué). Emprise : rectangle englobant d'environ 214 m (est-ouest) × 243 m (nord-sud) dans OSM [P]. Terrain 105 × 68 m [P].
- **Toit mobile** : deux demi-toitures rigides, fermeture en 30 min (15 selon Wikipédia en anglais) [V pour le principe, I pour la durée]. Env. 50 000 m² de toiture [P]. Deux méga-poutres de 205 m de portée et 17 m de haut [P].
- Enveloppe translucide en forme de « vaisseau », env. 12 000 tubes de polycarbonate, façade lumineuse de 1 800 m² à 70 000 LED [V, Wikipédia].
- **Boîte à spectacles** : la moitié nord de la pelouse se soulève et glisse sur la moitié sud, ce qui découvre des gradins et un second sol [V] ; levée d'environ 5,5 m [P]. Transformation annoncée en 24 h [P].
- Abords : Cité scientifique de l'université, zones commerciales, grand parvis avec hôtels et commerces, métro ligne 1 (« 4 Cantons » et « Cité Scientifique »), échangeur A22, parkings [V].
- Couleur des sièges et forme précise des tribunes : non vérifiées [I].

### 3.3 Idées de tracé [P]

Parvis → couloirs → tour de pelouse → la pelouse se soulève au tour 2 → descente dans l'aire de spectacle → montée dans les tribunes → rampe sous le toit qui s'ouvre. L'événement du tour 2 est le clou du circuit.

### 3.4 À éviter

« Decathlon » (nom de parrainage), « LOSC » et son écusson, sa mascotte, maillots et chants, fédérations (FFF, FFR), publicités réelles, joueurs réels [P]. Utiliser « Le Grand Stade », des bannières et des clubs fictifs. Ne pas chercher la copie exacte de la façade.

### Sources Grand Stade

- [Wikipédia FR](https://fr.wikipedia.org/wiki/Stade_Pierre-Mauroy), [Wikipédia EN](https://en.wikipedia.org/wiki/Stade_Pierre-Mauroy), [MEL](https://www.lillemetropole.fr/decathlon-arena-stade-pierre-mauroy)
- [Greisch, toiture](https://www.greisch.com/en/projet/pierre-mauroy-stadium-in-lille/), [Construction21](https://www.construction21.org/infrastructure/fr/pierre-mauroy-stadium.html), [OSM Nominatim](https://nominatim.openstreetmap.org/search?q=Decathlon+Arena,+Villeneuve-d%27Ascq&format=jsonv2)

---

## 4. Hamza la douane

Aucune recherche faite ici : le coordinateur s'en charge lui-même. Rien à signaler.
