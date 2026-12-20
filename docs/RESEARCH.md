# RESEARCH.md — Recherche préalable (agent-researcher)

_Date : 2026-12-20. Jeu de kart arcade 3D satirique « bon enfant » (Three.js + TypeScript + Vite, navigateur macOS, cible 60 FPS)._

> Légende fiabilité : ✅ vérifié par une source web de nov./déc. 2026 · ⚠️ à revérifier (sources contradictoires ou non datées) · 💡 recommandation d'ingénierie (savoir-faire, pas une source).

---

## 1. Tech arcade kart en Three.js / WebGL

### 1.1 Architecture recommandée 💡
- **Boucle à pas fixe + interpolation** (« Fix Your Timestep ») : simulation à 60 Hz fixe (`dt = 1/60`), accumulateur de temps, rendu interpolé (`alpha = acc/dt`) entre l'état précédent et l'état courant. Clamp du frame time (ex. 0,25 s max) pour éviter la « spirale de la mort » quand l'onglet repasse au premier plan.
- **Classes simples + composition légère plutôt qu'un ECS complet** : 8 karts, ~30 objets actifs, quelques centaines de props → un ECS (bitECS, etc.) n'apporte pas de gain mesurable. Recommandation :
  - `Game` (boucle, états) → `World` (piste, entités) → `Kart` (état physique pur, sans Three.js) + `KartView` (mesh, interpolation, effets).
  - Séparer **logique / rendu** : les `Kart` sont testables en Node (Vitest) sans WebGL.
  - `InputSource` abstrait (clavier, Gamepad API, IA) → le même `Kart` est piloté par un humain ou un bot.
  - Bus d'événements typé (`drift:start`, `boost`, `item:hit`, `lap`) consommé par audio, particules, HUD.
- RNG déterministe (seedé) pour objets et IA → courses reproductibles en test.

### 1.2 Physique : custom vs moteur
| Option | Avantages | Inconvénients |
|---|---|---|
| **Custom (recommandé)** | Contrôle total du « feel » arcade, 0 Ko de dépendance, déterministe, trivial à tuner | Collisions kart-kart/murs à coder (sphères + segments/plans suffisent) |
| **Rapier (WASM)** | Rapide, raycast vehicle intégré, déterministe | Init async WASM, +~1–2 Mo, feel « simulation » qu'il faut combattre |
| **cannon-es** | Pur JS, RaycastVehicle simple | Moins performant, plus maintenu activement de façon limitée, tuning laborieux |

Modèle custom recommandé 💡 :
- **Kart = sphère/capsule virtuelle** + 4 raycasts (ou 1 raycast central + 4 pour l'inclinaison) **vers le bas** (`-up` local) sur un **mesh de collision simplifié de la route** (BVH : `three-mesh-bvh` rend les raycasts quasi gratuits).
- **Suspension simulée** par ressort-amortisseur par roue : `F = k·(restLength − hitDist) − c·vitesseCompression` ; sert surtout au rendu (rebond du châssis) et au collage au sol.
- **Alignement à la surface** : `up` du kart = moyenne des normales touchées, slerp du quaternion (rapide au sol, lent en l'air) → loopings / pentes / tremplins gérés.
- **Mouvement** : vitesse scalaire avant + vitesse latérale amortie (grip). Accélération, vitesse max, freinage, grip latéral = paramètres par personnage (poids/vitesse/maniabilité).
- **Gravité** plus forte que réaliste (×1,5–2,5) pour des sauts nerveux ; gravité appliquée le long de `-up` de la surface quand au sol (colle aux pentes).
- Murs : rebond + perte de vitesse (pas de blocage sec).

### 1.3 Drift arcade + mini-turbo 3 niveaux
Référence de design : Mario Kart 8 Deluxe — étincelles **bleues (Mini-Turbo) → orange (Super Mini-Turbo, ~2× plus long) → violettes (Ultra Mini-Turbo)** ✅.
Implémentation proposée 💡 :
- **Entrée** : maintenir *drift* + direction → petit **hop** (0,15 s) puis drift verrouillé du côté choisi.
- **Angle de dérapage** : le modèle visuel pivote de 20–35° vers l'intérieur ; la trajectoire suit `steerBase(côté) + input·amplitude` (le joueur module le rayon mais ne peut pas sortir du côté choisi).
- **Charge** : `charge += dt · (1 + 1.5·|contre-braquage serré|)` ; braquer **vers l'intérieur** charge plus vite (≈ MK : « tenir serré » accélère les étincelles), le contre-braquage élargit la courbe. Seuils indicatifs : bleu 0,6 s, orange 1,3 s, violet 2,2 s.
- **Relâche** : boost `{bleu: 0,6 s, orange: 1,1 s, violet: 1,6 s}` à +25–35 % de vitesse max, FOV + particules + son.
- Annulation si vitesse < seuil ou choc mur.

### 1.4 Saut, hop & figures (stunts)
- **Tremplin** = zone tagguée sur la piste → impulsion verticale + léger tangage.
- **Trick** : appui sur *drift/trick* dans une fenêtre de 0,2 s au décollage (ou pendant le vol) → animation (vrille, salto, barrel roll) sur le modèle uniquement ; à l'**atterrissage** boost court (0,5–0,8 s). Plusieurs tricks enchaînés = boost cumulé (plafonné). Atterrissage en pleine animation = petite perte de vitesse (risque/récompense).
- Animations via quaternion local du `KartView` (la physique reste « droite »).

### 1.5 Caméra dynamique 💡
- Position cible derrière/au-dessus du kart dans son repère, **spring critique amorti** (ou `lerp` avec `1 - exp(-k·dt)` pour être indépendant du framerate). `lookAt` vers un point légèrement devant le kart.
- **FOV** : `fov = lerp(65, 85, speed/maxSpeed)` + bonus +5–8 en boost.
- En drift : décalage latéral léger et roll caméra ±3°. En l'air : recul + rehausse.
- Option rétroviseur (touche) : caméra inversée.

### 1.6 Game feel 💡
- **Screen shake** par trauma (`shake = trauma²`, bruit de Perlin, décroissance rapide) sur chocs, explosions d'objets, atterrissages lourds.
- **Hit-stop** 40–80 ms (timeScale≈0,05) quand un objet touche le joueur.
- **Particules** : étincelles de drift (couleur du niveau), fumée de pneus, flamme de boost, confettis d'atterrissage — `InstancedMesh` ou `Points` avec pool, jamais d'allocation en boucle.
- Speed lines (post-process léger ou quads billboard) au-delà de 85 % de vmax.
- Squash & stretch du kart à l'atterrissage, vibration manette (Gamepad `vibrationActuator` si dispo — support Safari limité).

### 1.7 Bots IA 💡
- Piste décrite par une **spline Catmull-Rom fermée** (`THREE.CatmullRomCurve3`) + largeur → sert aussi à générer la route, au comptage des tours et au classement (paramètre `t` projeté).
- **Suivi** : « pure pursuit » — cible = point de la spline à `t + lookahead(vitesse)` ; braquage proportionnel à l'angle vers la cible. Ralentir si la courbure à venir dépasse un seuil.
- **Variation de ligne** : offset latéral par bot (bruit lent) + « personnalité » (agressif = ligne intérieure, prudent = milieu). Drift déclenché si courbure > seuil.
- **Rubber-banding** : multiplicateur de vmax `0,92 → 1,08` selon l'écart au joueur (borné, désactivable en difficulté haute) ; qualité des objets selon la position (derniers = objets puissants).
- Évitement : steering de séparation simple vis-à-vis des karts/objets proches devant.

### Sources (section 1)
- Glenn Fiedler, *Fix Your Timestep!* — https://gafferongames.com/post/fix_your_timestep/
- Super Mario Wiki, *Mini-Turbo* — https://www.mariowiki.com/Mini-Turbo
- Prima Games, guide MK8 Deluxe (Super/Ultra Mini-Turbo) — https://primagames.com/eguides/mario-kart-8-deluxe-eguide/how-to-drive/drivers-manual
- mk3.js (clone MK en JS, drift + mini-turbo) — https://github.com/Pengiie/mk3.js
- M / DRIVE, racer Three.js + Rapier raycast vehicle — https://discourse.threejs.org/t/m-drive-a-three-js-arcade-racer-with-rapier-physics-nitro-and-cinematic-stunts/96147
- Toyful Games / *Very Very Valet* (custom car physics raycast), résumé + implémentation dérivée — https://maydave.github.io/posts/CusomCarController
- three-mesh-bvh (raycasts rapides) — https://github.com/gkjohnson/three-mesh-bvh
- Craig Reynolds, *Steering Behaviors* (path following) — https://www.red3d.com/cwr/steer/

---

## 2. Roster — présidentielle française 2027 (état au 20/12/2026)

Calendrier ✅ : 1er tour le **18 avril 2027** ; parrainages jusqu'au **12 mars 2027**. Aucun candidat n'est « officiel » avant validation des 500 parrainages par le Conseil constitutionnel.

| Personnage | Parti | Statut (déc. 2026) | Traits caricaturaux bon enfant → idée d'objet signature |
|---|---|---|---|
| **Marine Le Pen** | RN | ✅ Déclarée (7 juil. 2026) — candidature suspendue au pourvoi en cassation : audience **4 mars 2027**, décision attendue début avril ; QPC rejetée le 16/12/2026 | Passion publique pour les chats (éleveuse) ; bleu marine → *« Chats-pitre »* : lâche une volée de chats qui bloquent la route |
| **Jordan Bardella** | RN (président) | ⚠️ Non déclaré — « plan B » si Le Pen inéligible | Star de TikTok, costume impeccable, selfies → *« Selfie-flash »* : flash qui éblouit les poursuivants |
| **Édouard Philippe** | Horizons | ✅ Déclaré (depuis sept. 2024) | Barbe (blanchie), boxeur amateur, maire du Havre → *« Uppercut du Havre »* / brouillard portuaire |
| **Gabriel Attal** | Renaissance | ✅ Déclaré (22 mai 2026) ; bloc central sans primaire tranchée | Ex-« plus jeune Premier ministre », rythme ultra-rapide → *« Turbo jeunesse »* : boost court très puissant |
| **Bruno Retailleau** | LR | ✅ Désigné par les adhérents (19 avr. 2026, 73,8 %) | Vendéen, ligne « l'ordre » → *« Sifflet de l'ordre »* : fige brièvement les karts devant (feu rouge) |
| **David Lisnard** | Nouvelle Énergie | ✅ Déclaré (31 mars 2026) | Maire de Cannes → *« Tapis rouge »* : bande d'accélération posée sur la piste |
| **Xavier Bertrand** | ex-LR / indépendant, Hauts-de-France | ⚠️ A dit « Je le serai » (août 2026), officialisation annoncée « d'ici fin 2026 » — non confirmée | Région du Nord, refuse les primaires → *« Pluie du Nord »* : nuage qui rend la piste glissante (clin d'œil Lille) |
| **Jean-Luc Mélenchon** | LFI | ✅ Déclaré (3 mai 2026, 4e candidature) ; **rallié par Les Écologistes** (vote 10–13 déc. 2026, ~67 %) | Meetings en **hologramme** (2017), tribun, « tortue sagace » → *« Hologramme »* : clone fantôme qui leurre les objets |
| **Raphaël Glucksmann** | Place publique (+ PS) | ✅ Vainqueur de la primaire PS « Choisir 2027 » (oct. 2026) | Pro-européen, rose → *« Étoiles d'Europe »* : bouclier circulaire de 12 étoiles |
| **Fabien Roussel** | PCF | ✅ Désigné (6 sept. 2026, 72 %) | Bon vivant « viande, fromage, vin », « la France des jours heureux » → *« Plateau de fromages »* : flaques de fondue collantes |
| **Éric Zemmour** | Reconquête | ✅ Déclaré (Sarah Knafo ne sera pas candidate) | Essayiste, piles de livres → *« Pavé »* : livre géant lancé en cloche |
| **Dominique de Villepin** | La France humaniste | ✅ Déclaré (20 nov. 2026) | Discours à l'ONU (2003), lyrisme, chevelure argentée → *« Tirade »* : onde de choc oratoire en cône |
| **Nathalie Arthaud** | Lutte ouvrière | ✅ Déclarée (habituée) | « Travailleuses, travailleurs ! » → *« Grève »* : barrière de piquets temporaire |
| **Marine Tondelier** | Les Écologistes | ✅ **A retiré sa candidature** (13 déc. 2026) au profit de Mélenchon | Veste verte iconique → utilisable comme **co-pilote / personnage bonus**, objet *« Veste verte »* (camouflage) |
| **François Ruffin** | Debout! | ⚠️ Maintenait sa candidature (sept. 2026) ; statut après la primaire PS non vérifié | Documentariste, ton « Merci patron ! » → *« Caméra cachée »* |
| **François Hollande** | ex-président | ⚠️ Pressenti, décision repoussée à janvier 2027 | Scooter, « moi président » → *« Scooter »* : boost à deux-roues |
| **Gérald Darmanin** | Renaissance | ⚠️ **Non trouvé comme déclaré/pressenti** dans les décomptes LCP / Public Sénat de sept.–déc. 2026 → ne pas l'inclure comme candidat | — |

Autres déclarés (petits candidats, non prioritaires pour le roster) : Dupont-Aignan, Philippot, Asselineau, Lassalle, Polony, Teddy Riner (société civile), Kazib, Labib, etc. Pressentis : Borne, Le Maire, Breton, Batho.

**Recommandation roster (8 pilotes M2 + bonus)** : Le Pen *ou* Bardella (un seul RN par défaut, l'autre en déblocable), Philippe, Attal, Retailleau, Mélenchon, Glucksmann, Roussel, Zemmour, Villepin ; invités : **Macron**, **Merkel**, **Merz**.

### Invités hors-élection
| Personnage | Statut ✅ | Traits bon enfant → objet |
|---|---|---|
| **Emmanuel Macron** | Président jusqu'en mai 2027 ; **ne peut pas se représenter** (2 mandats consécutifs) | « En même temps », « Jupiter » → *« En même temps »* : se dédouble à gauche ET à droite |
| **Angela Merkel** | Retraitée de la politique depuis déc. 2021 ; mémoires *Freiheit* (2024) | **« Raute »** (losange des mains), « Wir schaffen das », blazers colorés → *« Losange »* : bouclier en losange ; boost « Wir schaffen das » |
| **Friedrich Merz** | **Chancelier fédéral (CDU)** depuis mai 2025, toujours en poste en déc. 2026 (Regierungsbefragung du 9/12/2026 ; popularité basse selon ARD-DeutschlandTrend déc. 2026) | Très grand, **pilote d'avion privé** (Sauerland) → *« Coucou du Sauerland »* : petit avion qui survole et largue un obstacle |

Garde-fous contenu : uniquement des traits publics et assumés (slogans, signes, hobbies déclarés) ; pas d'allusions à la vie privée, aux procès (pas d'objet « tribunal »), à l'origine ou à la religion ; même niveau d'autodérision pour tous les bords.

### Sources (section 2)
- LCP, liste des candidats déclarés et potentiels (MAJ 3 déc. 2026) — https://lcp.fr/actualites/presidentielle-2027-la-liste-des-candidats-declares-et-potentiels-444932
- Public Sénat, décompte des candidats (18 sept. 2026) — https://www.publicsenat.fr/actualites/politique/presidentielle-2027-le-dernier-decompte-des-candidats-deja-sur-la-ligne-de-depart
- Euronews, pourvoi Le Pen examiné le 4 mars 2027 — https://fr.euronews.com/2026/12/10/le-pourvoi-en-cassation-de-marine-le-pen-devrait-se-tenir-le-4-mars-prochain
- Le Club des juristes, QPC rejetées — https://www.leclubdesjuristes.com/en-bref/presidentielle-2027-la-cour-de-cassation-rejette-les-onze-qpc-de-marine-le-pen-19121/
- Public Sénat, Écologistes approuvent la coalition avec LFI — https://publicsenat.fr/actualites/politique/presidentielle-67-des-adherents-ecologistes-approuvent-la-coalition-avec-lfi-et-jean-luc-melenchon
- LCP, Xavier Bertrand « Je le serai » — https://lcp.fr/actualites/2027-figure-de-la-droite-xavier-bertrand-confirme-qu-il-sera-candidat-a-l-election
- Stuttgarter Zeitung, ARD-DeutschlandTrend déc. 2026 (Merz) — https://www.stuttgarter-zeitung.de/politik/ard-deutschlandtrend-85-sind-unzufrieden-mit-friedrich-merz-79815989.html
- Bundesregierung, Regierungsbefragung du chancelier — https://www.bundesregierung.de/breg-de/service/newsletter-und-abos/newsletter-verbraucherschutz/regierungsbefragung-bk-2464438

---

## 3. Repères géographiques des 4 circuits (descriptions low-poly)

### 3.1 Lyon — « Circuit des Deux Fleuves »
| # | Repère | Description visuelle low-poly |
|---|---|---|
| 1 | **Place Bellecour** | Immense esplanade rectangulaire **sol ocre-rouge** (sable rose), arbres en bordure, grande roue occasionnelle |
| 2 | **Statue équestre de Louis XIV** | Cavalier bronze vert-de-gris sur socle blanc rectangulaire au centre de Bellecour (rond-point naturel) |
| 3 | **Quais du Rhône (berges)** | Large fleuve bleu-vert, quai bas pavé, péniches amarrées, platanes |
| 4 | **Ponts** (pont Lafayette / pont Bonaparte sur Saône) | Arches en pierre claire / tablier métallique ; passerelle piétonne blanche suspendue (passerelle du Palais de Justice) |
| 5 | **Opéra de Lyon** | Façade néoclassique beige + **demi-cylindre de verre noir** sur le toit |
| 6 | **Tunnel de la Croix-Rousse** | Tunnel rectiligne ~1,7 km, éclairage linéaire orangé ; tube « mode doux » parallèle aux projections lumineuses colorées → section néon |
| 7 | **Vieux Lyon** | Façades Renaissance **ocre / rose / orange**, toits de tuiles rouges, ruelles étroites pavées |
| 8 | **Basilique de Fourvière** | Pierre **blanche**, 4 tours octogonales crénelées, statue dorée de la Vierge à côté, sur la colline (rampe de montée) |
| 9 | **Tour métallique de Fourvière** | Mini-Tour Eiffel **gris acier**, antenne, à côté de la basilique |
| 10 | Bonus : Tour Part-Dieu « le Crayon » / Musée des Confluences | Tour cylindrique brique-orangé à pointe pyramidale ; nuage de verre et inox déstructuré à la pointe de la Presqu'île |

**Tracé proposé** : Départ place Bellecour (tour autour de Louis XIV) → rue vers l'Opéra → **tunnel de la Croix-Rousse** (section néon, ligne droite à boost) → descente sur les **quais du Rhône** (berges, flaques) → retour par un **pont** vers la Presqu'île → traversée de la Saône vers le **Vieux Lyon** (ruelles serrées, drift) → **montée en lacets à Fourvière** (basilique + tour métallique) → **tremplin** de descente de la colline (stunt) → pont sur la Saône → arrivée Bellecour.

### 3.2 Hambourg — « Hafen Grand Prix »
| # | Repère | Description visuelle low-poly |
|---|---|---|
| 1 | **Speicherstadt** | Entrepôts néo-gothiques en **brique rouge foncé**, toits en cuivre **vert-de-gris**, pignons pointus, canaux et petits ponts métalliques verts |
| 2 | **Elbphilharmonie** | Socle **brique** (ancien entrepôt) surmonté d'un volume de **verre bleuté** à toit en vagues blanches |
| 3 | **Port à conteneurs** | Piles de conteneurs multicolores (rouge, bleu, orange, gris) = parfait pour `InstancedMesh` ; portiques **bleus/rouges** géants |
| 4 | **Köhlbrandbrücke** | Pont à haubans, tablier haut et courbe, 2 pylônes en **A** gris-vert, haubans en éventail → grande montée/descente |
| 5 | **Landungsbrücken** | Long bâtiment en pierre grise avec tours à **coupoles vert cuivre**, pontons flottants |
| 6 | **Alter Elbtunnel** | Bâtiment à coupole vert cuivre, tunnel carrelé blanc/crème sous l'Elbe |
| 7 | **Michel (St. Michaelis)** | Clocher baroque brique, sommet **vert cuivre**, grande horloge |
| 8 | **Reeperbahn** | Avenue de nuit, enseignes **néon** (rose, bleu, jaune) génériques — pas d'enseignes réelles ni de contenu adulte |
| 9 | **Rathaus** + Binnenalster | Hôtel de ville néo-renaissance grès, toit vert, haut beffroi ; lac avec jet d'eau |

**Tracé proposé** : Départ devant la **Elbphilharmonie** → slalom dans la **Speicherstadt** (canaux, petits ponts = hops) → **Landungsbrücken** → plongée dans l'**Alter Elbtunnel** → sortie dans le **port à conteneurs** (chicanes de conteneurs, sous les portiques) → grande montée de la **Köhlbrandbrücke** (tremplin au sommet) → retour par **Reeperbahn** (section néon) → montée vers le **Michel** → arrivée Elbphilharmonie.

### 3.3 Monistrol-sur-Loire — « Velay Express »
| # | Repère | Description visuelle low-poly |
|---|---|---|
| 1 | **Château des Évêques du Puy** | Grand logis en **pierre beige-gris**, tours rondes (XVe s.), porte en arc brisé (XIVe s.), toits d'ardoise/tuiles ; ancienne résidence d'été des évêques ✅ |
| 2 | **Église Saint-Marcellin** | Église en pierre (monument historique), clocher carré, appareillage volcanique sombre/clair alterné (typique du Velay) |
| 3 | **Centre ancien** | Ruelles en pente, maisons en pierre crépies beige/ocre, volets colorés, toits de **tuiles rouges** |
| 4 | **Pont sur la Loire** (Bas-Monistrol) | Pont routier en pierre/béton à quelques arches sur une Loire encore étroite et vive ⚠️ (forme exacte non vérifiée — rester générique) |
| 5 | **Gorges de la Loire** | Versants raides boisés (pins, chênes), rochers basaltiques, eau sombre → route en corniche |
| 6 | **Gorges du Bilhard** | Petit ravin rocheux, cascades, sentier ✅ → raccourci risqué |
| 7 | **Château de Rochebaron** (vue en face, vallée) | Ruines de forteresse sur un éperon rocheux ✅ → décor lointain |
| 8 | **Paysage du Velay** | Collines volcaniques arrondies, prés verts, murets de pierre, sucs coniques en fond |

**Tracé proposé** : Départ place du **centre ancien** → passage devant l'**église Saint-Marcellin** → montée au **Château des Évêques** (cour + porche = goulet) → descente rapide par le sentier « du château à la Loire » (PR105) → **pont sur la Loire** (tremplin sur la rampe d'accès) → corniche des **gorges de la Loire** (virages en épingle, drift) avec **Rochebaron** en toile de fond → raccourci des **gorges du Bilhard** → remontée par les prés du Velay → arrivée centre.

### 3.4 Lille — « Pavés du Nord »
| # | Repère | Description visuelle low-poly |
|---|---|---|
| 1 | **Grand-Place (place du Général-de-Gaulle)** | Grande place pavée, colonne de la Déesse (colonne + statue dorée) au centre avec fontaine |
| 2 | **Vieille Bourse** | Bâtiment carré flamand XVIIe : **brique rouge + pierre blanche sculptée**, toits d'ardoise, cour intérieure à arcades, petit beffroi central |
| 3 | **Théâtre / Opéra + Beffroi de la CCI** | Façades néoclassiques claires ; beffroi de la Chambre de commerce en brique avec horloge |
| 4 | **Beffroi de l'Hôtel de Ville** | Très haute tour **brique et béton**, ~104 m, sommet en couronne → repère visible de partout |
| 5 | **Vieux-Lille** | Rues **pavées** (secousses caméra), maisons étroites brique rouge/beige, encadrements blancs, façades colorées |
| 6 | **Citadelle Vauban** | Étoile pentagonale, **remparts de brique** bas, douves vertes, porte Royale en pierre, bois autour |
| 7 | **Porte de Paris** | Arc de triomphe XVIIe en **pierre blanche et brique**, ornements sculptés, au milieu d'un rond-point |
| 8 | Bonus : Cathédrale de la Treille / Euralille | Cathédrale gothique avec façade moderne en marbre translucide ; tours de verre contemporaines |

**Tracé proposé** : Départ **Grand-Place** (tour de la colonne de la Déesse) → longe la **Vieille Bourse** → passage sous les arcades (tunnel court) → **Vieux-Lille** pavé (chicanes, glissance) → sortie vers la **Citadelle** : boucle autour du pentagone (tremplins sur les remparts/douves) → retour par les boulevards → **Porte de Paris** (rond-point) → ligne droite au pied du **Beffroi de l'Hôtel de Ville** → arrivée Grand-Place.

### Sources (section 3)
- Château des Évêques du Puy (Monistrol), Mérimée PA00092715 — https://www.pop.culture.gouv.fr/notice/merimee/PA00092715
- PR105 « du château des évêques à la Loire » (Haute-Loire) — https://www.cirkwi.com/fr/circuit/380797-pr105-du-chateau-des-eveques-a-la-loire
- Monistrol-sur-Loire (Wikipédia EN) — https://en.wikipedia.org/wiki/Monistrol-sur-Loire
- Lyon, Hambourg et Lille : repères décrits de notoriété publique (pas de source spécifique consultée) ⚠️ à confronter à des photos de référence avant modélisation.

---

## 4. Direction artistique & performance (60 FPS Mac)

### 4.1 Style 💡
- **Low-poly toon** : `MeshToonMaterial` + `gradientMap` 3 ou 4 tons (texture `DataTexture` 4×1, `NearestFilter`) ; pas de textures photo, couleurs à plat via vertex colors ou un **atlas de palette** (1 texture 256×1 partagée = 1 seul matériau pour tout un décor).
- **Contours** par **inverted hull** : mesh dupliqué, `side: BackSide`, matériau noir unlit, extrusion le long des normales dans le vertex shader (`onBeforeCompile`) — uniquement sur karts, personnages et monuments clés (pas sur le décor massif). Alternative globale : post-process de détection de contours (normales + profondeur) — plus cher en fill-rate sur écrans Retina.
- **Palette limitée** par ville : Lyon (ocre/rose/bleu Rhône), Hambourg (brique rouge, vert cuivre, bleu acier), Monistrol (pierre beige, vert prairie, basalte), Lille (brique rouge, pierre blanche, or).
- **Fog** (`THREE.Fog` linéaire teinté de la couleur du ciel) : masque la distance de rendu, unifie la palette, permet de réduire `camera.far`.
- Personnages : **grosses têtes « chibi »** sur petit corps, silhouettes et accessoires-signatures très lisibles (barbe, veste verte, losange de mains…), sans viser le photoréalisme.

### 4.2 Performance Apple Silicon (Safari + Chrome) 💡
- **Draw calls < 200** : `InstancedMesh` pour arbres, conteneurs, lampadaires, pavés décoratifs, public ; `BufferGeometryUtils.mergeGeometries` pour le décor statique par tronçon.
- **Ombres** : une seule `DirectionalLight` avec shadow map 1024–2048 qui **suit le joueur** (frustum serré), `castShadow` seulement sur karts/objets ; décor statique : ombres **baked** dans les vertex colors ou blob shadows (disque sombre sous les karts).
- `renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))` (Retina 2× = 4× pixels) ; option qualité « Haute » à 2.
- Éviter les allocations par frame (réutiliser `Vector3`/`Quaternion`), pas de `new` dans `update()` → évite les pauses GC visibles sous Safari.
- Particules en pool + `InstancedMesh`/`Points` ; `AdditiveBlending` modéré (fill-rate).
- Frustum culling par tronçons de piste ; LOD simples pour monuments (2 niveaux).
- **WebGL2** par défaut (stable sur Safari 17+) ; `WebGPURenderer` de Three.js possible mais à garder optionnel (support Safari récent, moins éprouvé).
- Post-processing minimal (bloom léger optionnel). Mesurer avec `renderer.info.render.calls`, `stats.js`, et un compteur FPS dans le HUD debug.
- Audio : Web Audio API synthétique (oscillateurs moteur pitchés par la vitesse) ; débloquer l'`AudioContext` sur la première interaction (contrainte Safari).
- Gamepad API : fonctionne dans Safari et Chrome macOS (manettes Xbox/PS/MFi) ; nécessite un appui de bouton avant détection.

### Sources (section 4)
- three.js, MeshToonMaterial — https://threejs.org/docs/#api/en/materials/MeshToonMaterial
- three.js, InstancedMesh — https://threejs.org/docs/#api/en/objects/InstancedMesh
- three.js, exemple outline toon (`webgl_materials_toon` / OutlineEffect) — https://threejs.org/examples/#webgl_materials_toon
- MDN, Gamepad API — https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API

---
## Corrections du product owner (20/12/2026) — prioritaires sur ce qui précède
- **Hambourg** : l'**Elbphilharmonie** est un monument obligatoire du circuit (socle de brique, verrière ondulée en vagues, pointe de la HafenCity).
- **Monistrol-sur-Loire** : **pas de pont sur la Loire** ni d'**épingles du Velay** dans le tracé. À la place : **sentiers en bord de ruisseau avec petites cascades**, **gorges du Bilhard** et la **Marmite de Géants** (vasque rocheuse creusée par l'eau). Conserver le Château des Évêques et les ruelles en pente.
