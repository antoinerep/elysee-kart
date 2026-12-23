# Fiches de jeu : 12 nouveaux pilotes

Rédigé le 2026-12-22 par `agent-game-designer`. Source des faits et des citations : `docs/research-pilotes-2.md`.
Statut : **proposition, rien n'est codé**. À reporter ensuite dans DESIGN.md §1, §4, §15.7 et §16.

- **Lot 1** (à coder en premier) : Hollande, Poutou, Boutin, Lassalle, Cheminade, Washington.
- **Lot 2** : Royal, Sarkozy, Bayrou, Pécresse, Hamon, Dupont-Aignan.

## 1. Règles communes

### Stats
Budget de 12 points, de 1 à 5 par stat, Vitesse + Accélération ≤ 7 (`CUSTOM_SPEED_ACCEL_MAX`). Notation **V / A / M / P** : Vitesse, Accélération, Maniabilité, Poids. Le Poids décrit **le kart**, jamais le corps du pilote.

### Répliques
| Moment | Clé dans `voiceLines.ts` | État |
|---|---|---|
| Départ | `start` | **N'existe pas encore**. À ajouter comme moment optionnel, au feu vert, pour le joueur et les bots proches |
| Pouvoir | `signature` | Existe. Une réplique doit contenir le nom du pouvoir et dire ce qu'il fait |
| Dépassement | `overtake` | Existe |
| Touche un rival | `hit` | Existe et **obligatoire** : les tests refusent une liste vide |
| Touché | `hurt` | Existe, optionnel |
| Victoire | `win` | Existe |

- **Citation** : texte exact lu à la source, niveau [L] seulement. Une citation coupée l'est au début ou à la fin d'un groupe de mots, avec « … ». Relire la page source avant d'enregistrer.
- **Blague de jeu** : inventée. Jamais entre guillemets à l'écran, jamais suivie d'une source. Dans ce document, les blagues sont en italique, sans guillemets.
- Le champ `catchphrase` et les tirades de l'écran « Pouvoirs » s'affichent **entre guillemets**. N'y mettre qu'une vraie citation, sinon laisser vide ou retirer les guillemets.
- 90 caractères au plus par réplique.

### Pouvoirs
- Aucune culbute dans ces 12 pouvoirs. Aucun ralentissement au-delà de 1,2 s.
- Les effets subis se parent avec le Bouclier Européen, la Langue de Bois et les autres protections, comme le Référendum (`slowHit`).
- **Avance estimée** : mètres gagnés par le boost seul, à vitesse max, profil 3/3/3/3. Formule : `e × durée + 0,043 × e²`, avec `e = 28 × (mult − 1)`. C'est un calcul théorique, à mesurer en jeu.

| Repère actuel | Avance | Recharge | Avance par minute |
|---|---|---|---|
| Turbo Jeunesse (Attal) | 17 m | 18 s | 56 m |
| 49.3 Turbo (Philippe) | 24 m | 32 s | 44 m, plus hors-piste et pièges ignorés |
| En même temps (Macron) | 16 m | 30 s | 32 m, plus un bouclier de 4 s |

Règle : aucun nouveau pouvoir ne dépasse 56 m par minute, et tout pouvoir qui s'en approche n'a pas d'effet secondaire.

### Dessin
Échelles, coiffures et cols cités existent dans `driver.ts` et `faces.ts`, sauf mention « à créer ». Nez, oreilles et carrure restent à leur valeur neutre. **Toutes les descriptions de visage sont à contrôler sur photo** avant de dessiner. Couleurs hex : propositions, aucune charte officielle vérifiée.

---

# Lot 1

## 2. François Hollande

| Champ | Valeur |
|---|---|
| `id` / nom | `hollande` / François Hollande |
| `status` | Ancien président (2012-2017). Aucune mention de 2027 tant que ce n'est pas revérifié |
| Parti | PS, rose |
| Couleurs | body `#E75480` rose vif, accent `#FFFFFF`, driver `#2B3550` |
| Stats | **2 / 3 / 4 / 3**, moyen. Suit bien sa ligne, manque de pointe |
| `kartShape` | `standard` |

**Pouvoir : Courbe inversée** (`icon` : `curve`)
- En jeu : « Dans 1,5 s, le kart juste devant ralentit et toi tu accélères. »
- Ligne courte : `Courbe inversée — le kart devant freine, toi tu files`
- Valeurs : délai annoncé 1,5 s, puis boost 1,0 s ×1,30. Le concurrent classé juste devant, à 40 m au plus : vitesse max ×0,75 pendant 1,0 s. Recharge **28 s**.
- Sans cible (en tête, ou trop loin) : le boost seul.
- Repère visuel : une courbe qui descend au-dessus de la cible, puis se retourne vers le haut au-dessus de Hollande.
- Constantes : `SIG_COURBE_DELAY` 1.5, `SIG_COURBE_BOOST_TIME` 1.0, `SIG_COURBE_BOOST_MULT` 1.3, `SIG_COURBE_RANGE` 40, `SIG_COURBE_SLOW_TIME` 1.0, `SIG_COURBE_SLOW_MULT` 0.75.
- Effet **existant** (boost + ralentissement), avec un délai à ajouter. La cible est choisie à la fin du délai.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Moi, président de la République… » (2 mai 2012, débat du second tour, Wikiquote) | *Un départ normal.* |
| Pouvoir | — | *Courbe inversée ! Celui de devant ralentit, et moi je remonte !* |
| Dépassement | « Oui, cela va mieux. » (14 avril 2016, France 2, transcription Élysée) | *Tranquillement, je passe.* |
| Touche un rival | « Cet adversaire, c'est le monde de la finance. » (22 janvier 2012, Le Bourget, Wikiquote) | *Petite averse pour vous.* |
| Touché | « Je n'aurais pas dû dire "président normal" » (14 octobre 2018, Blois, Public Sénat) | *Ah. La courbe repart du mauvais côté.* |
| Victoire | « C'est le rêve français que je veux réenchanter » (16 octobre 2011, siège du PS, Wikiquote) | *Et il ne pleut même pas !* |

`catchphrase` : Oui, cela va mieux.

**Dessin**
- Visage rond et souriant, joues légèrement roses, sourire `subtle`. Cheveux bruns, `receding`. Lunettes `thin` sombres.
- Costume bleu nuit, chemise blanche, cravate **inclinée de 15°** : le gag principal.
- Kart : **pédalo à roues**. Deux flotteurs roses (capsules), un pont blanc, un pédalier et une roue à aubes à l'arrière.
- De loin : deux flotteurs roses et un petit **nuage gris** au bout d'une tige (3 sphères, sans pluie permanente).
- Parachute : grand parapluie rose et blanc.
- À vérifier : lunettes, implantation et teinte des cheveux.

**Voix** : français, médium, débit posé avec de petites relances. `pitch` 0.95, `rate` 0.92, `rateJitter` 0.15, base 125 Hz.

**À ne pas faire** : scooter, casque, vie sentimentale, poids. Aucune blague croisée avec Ségolène Royal. Ne pas écrire « capitaine de pédalo ».

## 3. Philippe Poutou

| Champ | Valeur |
|---|---|
| `id` / nom | `poutou` / Philippe Poutou |
| `status` | Ancien candidat (2012, 2017, 2022) |
| Parti | NPA, rouge. Carrosserie grise pour ne pas doubler Arthaud et Roussel |
| Couleurs | body `#5C6470` gris atelier, accent `#E2231A`, driver `#A9B0B8` |
| Stats | **2 / 4 / 4 / 2**, léger. Repart vite, passe partout, plafonne en ligne droite |
| `kartShape` | `fin` |

**Pouvoir : Photo sans moi** (`icon` : `emptyFrame`)
- En jeu : « Tu disparais de la photo : intouchable pendant 3,5 s. »
- Ligne courte : `Photo sans moi — intouchable pendant 3,5 s`
- Valeurs : 3,5 s. Traverse les pièges, annule les projectiles et les ralentissements. **Aucun boost**, aucune bousculade. Les collisions entre karts restent normales et la Motion de Censure passe. Recharge **24 s**.
- Repère visuel : kart à 45 % d'opacité, cadre photo vide posé au sol au départ de l'effet.
- Constante : `SIG_PHOTO_TIME` 3.5.
- Effet **existant** : protection du Remaniement (`remanTime`), sans son boost ni ses chocs. Demande un minuteur séparé et un matériau translucide.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | — | *Allez, au boulot !* |
| Pouvoir | — | *Photo sans moi ! Trois secondes et demie, et rien ne me touche !* |
| Dépassement | « Ce t-shirt, je le mets tout le temps. » (avril 2017, Sud Radio) | *Pardon, j'embauche à huit heures.* |
| Touche un rival | — | *Un petit coup de clé, et c'est réglé !* |
| Touché | « On est un peu déçus mais on savait qu'on n'allait pas voler haut » (10 avril 2022, ICI) | *Bon. Je ressors la caisse à outils.* |
| Victoire | « Si les élections suffisaient, cela se saurait. » (18 mars 2019, La Provence, via Wikiquote) | *Et sans cravate !* |

`catchphrase` : Ce t-shirt, je le mets tout le temps.

La phrase sur « l'immunité ouvrière » est **écartée** : elle ne se comprend que par une affaire judiciaire, et son texte varie selon les sources. Le pouvoir « Pas d'immunité » l'est aussi.

**Dessin**
- Visage neutre, sourire franc. Cheveux courts bruns, `short`.
- **T-shirt à manches longues retroussées** : avant-bras couleur peau, ni veste ni cravate (col simple à créer).
- Kart : **chariot d'atelier** en tôle, grosse caisse à outils rouge à l'arrière, clé plate en aileron, numéro peint à la main.
- De loin : la clé géante et les avant-bras nus.
- Parachute : grand t-shirt gris, manches en suspentes.
- À vérifier : cheveux, teinte du t-shirt de 2017, refus de la photo de groupe (niveau [R]).

**Voix** : français, médium, direct et assez rapide. `pitch` 1.0, `rate` 1.15, base 130 Hz.

**À ne pas faire** : marque automobile, moquerie sur la précarité, police, violences, procédures.

## 4. Christine Boutin

| Champ | Valeur |
|---|---|
| `id` / nom | `boutin` / Christine Boutin (jamais « Bouthin ») |
| `status` | Ancienne ministre du Logement, candidate en 2002, retirée de la vie publique |
| Parti | Forum des républicains sociaux, bleu clair |
| Couleurs | body `#FFF1DA` crème, accent `#7CC4EE` bleu clair, driver `#5B7FA6` |
| Stats | **2 / 4 / 3 / 3**, moyen. Bonnes relances, petite vitesse de pointe |
| `kartShape` | `haut` |

**Pouvoir : Maison à 15 €** (`icon` : `house`)
- En jeu : « Une maisonnette se pose derrière toi : qui la touche ralentit. »
- Ligne courte : `Maison à 15 € — une maisonnette gêne derrière toi`
- Valeurs : posée 6 m derrière, **4 m de large**, active 8 s. Contact : vitesse max ×0,6 pendant 0,8 s, sans culbute, une fois par kart. Au moins 4 m de piste restent libres. Recharge **26 s**.
- Face à « Douane ! » : deux fois moins large, mais plus durable et posée dans l'axe du kart.
- Constantes : `SIG_MAISON_DROP_BACK` 6, `SIG_MAISON_WIDTH` 4, `SIG_MAISON_LIFE` 8, `SIG_MAISON_SLOW_TIME` 0.8, `SIG_MAISON_SPEED_MULT` 0.6. L'écart libre reprend `SIG_DOUANE_MIN_GAP`.
- Effet **existant** : barrière « Douane ! » plus courte, centrée sur le kart. Seul le modèle 3D est nouveau.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | — | *Les clés sont sur le contact !* |
| Pouvoir | — | *Maison à 15 euros ! Livrée derrière moi : contournez, ou ralentissez !* |
| Dépassement | — | *Je déménage devant !* |
| Touche un rival | « Quand on me cherche, on me trouve » (2011, Europe 1, parrainages, La Libre) | *Vous êtes bien chez moi !* |
| Touché | — | *Attention à la boîte aux lettres !* |
| Victoire | « J'ai fait ce qui me tenait à cœur pour loger les gens… » (octobre 2017, Public Sénat) | *Première, avec vue sur le podium !* |

`catchphrase` : Quand on me cherche, on me trouve

Citations écartées par prudence :
- « Je n'ai aucune leçon à recevoir de votre part. » : sujet de l'échange non documenté.
- « Je suis heureuse de ne pas avoir renié mes convictions » : peut renvoyer aux sujets interdits.
- La fin de la phrase de victoire (« protéger les plus faibles ») : même raison.
- La « bombe atomique », même en confettis, et la phrase piège du Gorafi.

**Dessin**
- Visage neutre, sourire `smile`. Cheveux courts clairs, `short`. Tailleur bleu, foulard uni (tore aplati).
- Kart : **maisonnette sur roues**. Cube crème, toit à deux pans bleu, deux volets, boîte aux lettres à l'avant. Le toit reste derrière le pilote pour ne pas cacher son visage.
- De loin : le toit pointu et la cheminée.
- Parachute : toit bleu à deux pans.
- À vérifier : **toute l'apparence**, non documentée. Vérifier aussi « 15 euros par jour » (niveau [R]).

**Voix** : français, voix de femme, médium, débit posé et ferme. `pitch` 1.0, `rate` 0.98, base 205 Hz.

**À ne pas faire** : homosexualité, mariage, PACS, avortement, religion, croix, santé, condamnation. Aucune allusion, même indirecte.

## 5. Jean Lassalle

| Champ | Valeur |
|---|---|
| `id` / nom | `lassalle` / Jean Lassalle |
| `status` | Ancien candidat (2017, 2022) |
| Parti | Résistons !, vert montagne |
| Couleurs | body `#4E8B3A`, accent `#E8D9A8` laine, driver `#3B4A3A` |
| Stats | **3 / 3 / 2 / 4**, lourd. La charrette tient les chocs, moins les épingles |
| `kartShape` | `haut` |

**Pouvoir : Se canto** (`icon` : `songNotes`)
- En jeu : « Ton chant ralentit tous les karts à moins de 14 m pendant 1,2 s. »
- Ligne courte : `Se canto — ton chant ralentit tous les karts proches`
- Valeurs : rayon 14 m, tout autour. Vitesse max ×0,70 pendant 1,2 s. Aucun effet sur lui. Recharge **28 s**.
- Face au Sifflet de l'Ordre : bien moins loin, mais agit aussi sur les côtés et derrière.
- Repère visuel : trois anneaux de notes dorées au sol. Son : mélodie originale de 4 notes, pas l'air réel.
- Constantes : `SIG_CANTO_RADIUS` 14, `SIG_CANTO_SLOW_TIME` 1.2, `SIG_CANTO_VMAX_MULT` 0.7.
- Effet **existant** (ralentissement), appliqué dans un rayon.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Je suis le candidat qui connaît mieux la France dans ses plis et ses replis » (10 avril 2017, franceinfo) | *En route, le troupeau suit !* |
| Pouvoir | — | *Se canto ! Approchez, écoutez, et ralentissez tous !* |
| Dépassement | « Je vais les attaquer au Tourmalet… » (10 avril 2017, franceinfo) | *Je connais un sentier !* |
| Touche un rival | — | *Un petit couplet pour vous !* |
| Touché | — | *Doucement, il y a un mouton derrière !* |
| Victoire | « J'ai eu la certitude que je serai le prochain président… » (10 avril 2017, franceinfo) | *On l'entend jusque dans la vallée !* |

`catchphrase` : Je vais les attaquer au Tourmalet…

La citation du Tourmalet est coupée avant « et les flinguer » : le jeu est joué par des enfants. La phrase sur sa mère n'est pas reprise.

**Dessin**
- Visage neutre, sourire `grin`. Cheveux gris-blanc, `swept`. Costume vert sombre, chemise ouverte.
- Kart : **charrette de berger** en bois et vert, roues à rayons, deux cloches à l'avant, un **mouton** à l'arrière (4 sphères blanches et une tête noire).
- De loin : le mouton et le bâton de marche dressé.
- Parachute : toile de laine crème, bordée de cloches.
- À vérifier : visage et cheveux. **Pas de béret** : non confirmé. Gilet jaune non retenu, trop chargé. Épisode du chant à l'Assemblée au niveau [R].

**Voix** : français, grave, ample et lente. `pitch` 0.65, `rate` 0.85, `rateJitter` 0.2, base 95 Hz. Aucun accent imité.

**À ne pas faire** : sa mère, sa famille, accusations, santé, alcool, « QI ».

## 6. Jacques Cheminade

| Champ | Valeur |
|---|---|
| `id` / nom | `cheminade` / Jacques Cheminade |
| `status` | Ancien candidat (1995, 2012, 2017) |
| Parti | Solidarité et progrès. Palette de jeu : blanc fusée et rouge martien |
| Couleurs | body `#DDE3EE`, accent `#C1440E`, driver `#2B3142` |
| Stats | **5 / 2 / 3 / 2**, léger. Très rapide une fois lancé, fragile au moindre choc |
| `kartShape` | `long` |

**Pouvoir : Gravité lunaire** (`icon` : `moon`)
- En jeu : « Les karts à moins de 15 m glissent comme sur la Lune pendant 1,2 s. »
- Ligne courte : `Gravité lunaire — les karts proches glissent`
- Valeurs : rayon 15 m, adhérence ×0,55 pendant 1,2 s, **sans perte de vitesse**. Aucun effet sur lui, ni sur un kart en l'air ou en vol plané. Recharge **28 s**.
- Repère visuel : les karts touchés se soulèvent de 0,2 m (visuel seul), avec une poussière grise.
- Constantes : `SIG_LUNE_RADIUS` 15, `SIG_LUNE_GRIP_TIME` 1.2, `SIG_LUNE_GRIP_MULT` 0.55.
- Effet **nouveau comme pouvoir** : `applyGripMult` existe dans `Kart.ts`, mais aucun pouvoir ne l'utilise. Prévoir un type d'effet `grip` pour le HUD et un essai avec les bots.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Je suis vraiment le candidat hors-système ! » (2017, Europe 1) | *Trois, deux, un, décollage !* |
| Pouvoir | — | *Gravité lunaire ! Autour de moi, plus rien n'accroche !* |
| Dépassement | « Mes idées leur faisaient peur, pas moi. » (4 avril 2016, France 2, franceinfo) | *Je passe en orbite haute.* |
| Touche un rival | — | *Un petit pas pour moi, une glissade pour vous !* |
| Touché | « Ça porte bonheur ! » (11 avril 2017, Villefontaine, franceinfo) | *Ici la base : léger choc.* |
| Victoire | « Nous avons entrouvert une porte… » (23 avril 2017, franceinfo) | *Prochain arrêt : Mars !* |

`catchphrase` : Ça porte bonheur !

Le **Décollage vers Mars** n'est pas retenu : le vol plané n'existe que dans des zones prévues (DESIGN §15). « Je veux coloniser la planète Mars » reste interdit : probable sketch.

**Dessin**
- Visage neutre, sourire `smile`. Cheveux blancs, `short`. Lunettes `thin`. Costume sombre.
- **Bulle d'astronaute** ouverte devant, en arceau : elle ne doit pas masquer le visage.
- Kart : **fusée couchée** sur quatre roues. Long cylindre blanc, cône rouge, trois ailerons, tuyère arrière.
- De loin : le cône rouge et les ailerons.
- Parachute : coupole blanche et rouge de capsule spatiale.
- À vérifier : cheveux, lunettes et forme du visage, non décrits par les sources.

**Voix** : français, médium-grave, débit posé de conférencier. `pitch` 0.85, `rate` 0.88, base 112 Hz.

**À ne pas faire** : âge, LaRouche, secte, complot, Wall Street, City, « occupation financière », Mélenchon.

## 7. George Washington

| Champ | Valeur |
|---|---|
| `id` / nom | `washington` / George Washington |
| `status` | Invité, premier président des États-Unis (1789-1797) |
| Parti | Aucun. Bleu d'uniforme et chamois |
| Couleurs | body `#7A5230` bois, accent `#E3C58A` chamois, driver `#24407A` |
| Stats | **4 / 1 / 3 / 4**, lourd. Une barque lancée ne s'arrête plus, mais il faut la lancer |
| `kartShape` | `long` |

**Pouvoir : Traversée du Delaware** (`icon` : `rowboat`)
- En jeu : « Ta barque file 3 s, sans craindre le hors-piste ni les pièges. »
- Ligne courte : `Traversée du Delaware — boost long, hors-piste ignoré`
- Valeurs : boost 3,0 s ×1,20, hors-piste et pièges ignorés. Les projectiles touchent toujours. Recharge **30 s**.
- Face au 49.3 Turbo : plus long, mais nettement moins rapide (18 m d'avance au lieu de 24).
- Constantes : `SIG_DELAWARE_TIME` 3.0, `SIG_DELAWARE_MULT` 1.2.
- Effet **existant** (49.3 Turbo). L'immunité aux pièges est aujourd'hui réservée à `philippe` dans `hitRacer` : à généraliser.

| Moment | Vraie citation, voix en anglais | Sous-titre français |
|---|---|---|
| Départ | "To be prepared for war is one of the most effectual means of preserving peace." (8 janvier 1790, Avalon) | Être prêt à la guerre est l'un des moyens les plus efficaces de préserver la paix. |
| Dépassement | "It is our true policy to steer clear of permanent alliances…" (discours d'adieu, 1796, Avalon) | Notre vraie politique est de nous tenir à l'écart des alliances permanentes… |
| Touche un rival | "Knowledge is in every country the surest basis of publick happiness." (8 janvier 1790, Avalon) | Dans tout pays, le savoir est la base la plus sûre du bonheur public. |
| Victoire | "Observe good faith and justice towards all nations…" (discours d'adieu, 1796, Avalon) | Soyez de bonne foi et justes envers toutes les nations… |

| Moment | Blague de jeu, en français |
|---|---|
| Départ | *Ramez, messieurs !* |
| Pouvoir | *Traversée du Delaware ! Ma barque file, même dans l'herbe !* |
| Dépassement | *Je passe, et sans carte routière !* |
| Touche un rival | *Un peu de tenue, je vous prie !* |
| Touché | *Qui a mis un rond-point dans ma rivière ?* |
| Victoire | *Premier. J'ai l'habitude.* |

`catchphrase` : aucune, pour éviter une bulle en anglais non traduite.

**Dessin**
- Visage neutre, bouche `firm`. **Cheveux blancs poudrés**, deux rouleaux de chaque côté (cylindres) et queue nouée d'un ruban noir. Ce n'est pas une perruque.
- **Tricorne** noir (cône aplati à trois bords), habit bleu, parements chamois, épaulettes dorées.
- Kart : **barque à roues** en bois, proue dorée, deux rames, petit drapeau à treize étoiles.
- De loin : le tricorne et la proue relevée.
- Parachute : voile carrée chamois à treize étoiles.
- Coiffure et tricorne à créer. À vérifier : coupe de l'uniforme et rouleaux, sur un portrait d'époque.

**Voix** : anglais `en-US` par défaut, grave, lente et solennelle. Blagues et pouvoir en `fr-FR` par le champ `lang`. `pitch` 0.7, `rate` 0.82, base 98 Hz.

**À ne pas faire** : cerisier, « I cannot tell a lie », dentier, dents en bois, esclavage, peuples autochtones, armes à feu, politique américaine actuelle. Aucune légende dans le jeu.

---

# Lot 2

Aucune citation du lot 2 n'a été lue à la source. Les phrases connues sont au niveau [R] ou [P] : elles sont listées comme **en attente** et ne doivent pas être enregistrées. Les répliques ci-dessous sont donc **toutes des blagues de jeu**, et `catchphrase` reste vide.

## 8. Ségolène Royal

| Champ | Valeur |
|---|---|
| `id` / nom | `royal` / Ségolène Royal |
| `status` | Ancienne candidate (2007), ancienne ministre |
| Parti | PS, rose pâle et prune pour la distinguer de Hollande et de Glucksmann |
| Couleurs | body `#F7B6CF`, accent `#7A1F4B`, driver `#F4F0EA` |
| Stats | **4 / 2 / 4 / 2**, léger. Belle vitesse et belles courbes, relances lentes |
| `kartShape` | `fin` |

**Pouvoir : Bravitude** (`icon` : `braveHeart`)
- En jeu : « Bouclier de 5 s : s'il encaisse un coup, il te propulse. »
- Ligne courte : `Bravitude — encaisse 1 coup et le change en boost`
- Valeurs : bouclier 5 s, 1 coup, sauf la Motion de Censure. Coup encaissé ⇒ boost 1,0 s ×1,35. Rien si personne ne tire. Recharge **26 s**.
- Face à la Raute, c'est l'inverse : la Raute récompense le bouclier intact et renvoie le tir.
- Constantes : `SIG_BRAVITUDE_TIME` 5, `SIG_BRAVITUDE_BOOST_TIME` 1.0, `SIG_BRAVITUDE_BOOST_MULT` 1.35.
- Effet **existant** : bouclier (`shieldTime`) et boost déclenché par le blocage.

| Moment | Blague de jeu |
|---|---|
| Départ | *Du courage, et de la vitesse !* |
| Pouvoir | *Bravitude ! Touchez-moi, et je repars plus vite !* |
| Dépassement | *Avec bravoure, et avec le sourire !* |
| Touche un rival | *Il fallait être brave !* |
| Touché | *Même pas mal !* |
| Victoire | *Le dictionnaire peut m'attendre à l'arrivée !* |

**En attente** : « Qui va sur la grande muraille conquiert la bravitude. » (6 janvier 2007, [R]). Le nom du pouvoir en dépend : confirmer la source avant de coder.

**Dessin** : visage neutre, sourire `smile` ; cheveux bruns mi-longs, `long` ; veste blanc cassé, `blouse`. Kart : roadster rose pâle, pare-chocs en **créneaux** de muraille, bouclier prune en proue. De loin : les créneaux et la veste claire. Parachute : muraille rose crénelée. À vérifier : longueur et teinte des cheveux, tenue emblématique.

**Voix** : français, voix de femme, médium, calme et articulée. `pitch` 1.05, `rate` 0.93, base 210 Hz.

**À ne pas faire** : vie de couple, toute interaction avec Hollande, clichés sexistes.

## 9. Nicolas Sarkozy

| Champ | Valeur |
|---|---|
| `id` / nom | `sarkozy` / Nicolas Sarkozy |
| `status` | Ancien président (2007-2012) |
| Parti | Droite (UMP), bleu ciel vif pour se détacher des nombreux bleus foncés |
| Couleurs | body `#4FA3FF`, accent `#FFFFFF`, driver `#1B2740` |
| Stats | **3 / 4 / 2 / 3**, moyen. Très nerveux, trop pour les épingles |
| `kartShape` | `standard` |

**Pouvoir : Jogging présidentiel** (`icon` : `sneaker`)
- En jeu : « Trois foulées : trois petits boosts à la suite. »
- Ligne courte : `Jogging présidentiel — trois petits boosts à la suite`
- Valeurs : 3 boosts de 0,5 s ×1,30, séparés de 0,3 s, soit 2,1 s en tout. Une culbute arrête la série. Recharge **24 s**. Avance estimée : 20 m.
- Face au Turbo Jeunesse : un peu plus de distance par usage, mais étalée, et une recharge plus longue.
- Constantes : `SIG_JOGGING_COUNT` 3, `SIG_JOGGING_TIME` 0.5, `SIG_JOGGING_GAP` 0.3, `SIG_JOGGING_MULT` 1.3.
- Effet **existant** (boost), répété par un petit minuteur.

| Moment | Blague de jeu |
|---|---|
| Départ | *Échauffement terminé !* |
| Pouvoir | *Jogging présidentiel ! Une, deux, trois foulées, et je file !* |
| Dépassement | *Allez, on accélère, on accélère !* |
| Touche un rival | *Il fallait s'échauffer !* |
| Touché | *Je refais mes lacets et je reviens !* |
| Victoire | *Et maintenant, les étirements !* |

**En attente** : « Travailler plus pour gagner plus » (slogan de 2007, formulation [P]).

**Dessin** : visage neutre, sourire `smirk` ; cheveux bruns foncés, `side` ; costume bleu nuit, cravate bleue, **bandeau de sport tricolore** au front. Kart : **grosse basket bleue et blanche** sur roues, lacets en relief, chronomètre au tableau de bord, sans logo ni bandes de marque. De loin : la semelle blanche et la languette relevée. Parachute : serviette de sport bleue et blanche. À vérifier : cheveux et sourcils.

**Voix** : français, médium, nerveuse, par courtes salves. `pitch` 1.0, `rate` 1.25, `rateJitter` 0.2, base 135 Hz.

**À ne pas faire** : **toute** allusion judiciaire, y compris prison, bracelet, juge, argent, valise et Libye. Ni taille, ni famille, ni « Kärcher », ni insultes célèbres. Le Poids reste à 3 pour qu'aucune stat ne passe pour une moquerie.

## 10. François Bayrou

| Champ | Valeur |
|---|---|
| `id` / nom | `bayrou` / François Bayrou |
| `status` | Ancien Premier ministre (2024-2025), candidat en 2002, 2007 et 2012 |
| Parti | MoDem, orange brûlé, plus sombre que Merz |
| Couleurs | body `#E0601A`, accent `#FFF3C4`, driver `#4A3B2E` |
| Stats | **2 / 3 / 2 / 5**, lourd. Lent mais indéplaçable |
| `kartShape` | `haut` |

**Pouvoir : Tracteur** (`icon` : `tractor`)
- En jeu : « Boost de 1,4 s qui écarte les karts que tu frôles. »
- Ligne courte : `Tracteur — boost qui écarte les karts frôlés`
- Valeurs : boost 1,4 s ×1,25. Kart frôlé à moins de 2,4 m : poussée 5 m/s et vitesse max ×0,8 pendant 0,5 s, une fois par seconde. **Aucune protection**. Recharge **28 s**.
- Constantes : `SIG_TRACTEUR_TIME` 1.4, `SIG_TRACTEUR_MULT` 1.25, `SIG_TRACTEUR_BUMP_RADIUS` 2.4, `SIG_TRACTEUR_BUMP_TIME` 0.5, `SIG_TRACTEUR_BUMP_MULT` 0.8, `SIG_TRACTEUR_BUMP_PUSH` 5.
- Effet **existant** : bousculade du Remaniement, plus faible et sans immunité. Demande un minuteur séparé.

| Moment | Blague de jeu |
|---|---|
| Départ | *Ni à gauche, ni à droite : tout droit !* |
| Pouvoir | *Tracteur ! Poussez-vous un peu, je laboure au centre !* |
| Dépassement | *Le centre passe devant !* |
| Touche un rival | *Un petit sillon, rien de grave !* |
| Touché | *Ça ne m'a pas décentré !* |
| Victoire | *Le troisième homme est premier !* |

**En attente** : slogan de 2007 « La France de toutes nos forces » ([R]).

**Dessin** : visage neutre, sourire `subtle` ; cheveux gris-brun, `swept` ; veste de velours brune, chemise claire. Kart : **tracteur** orange, deux très grandes roues arrière (visuel seul, même boîte de collision), cheminée verticale, phares ronds. De loin : les roues arrière et la cheminée. Parachute : bâche orange à épis de blé. À vérifier : cheveux, et la réalité de l'image du tracteur.

**Voix** : français, médium-grave, tranquille et **parfaitement régulière**, sans `rateJitter` ni répétition. `pitch` 0.85, `rate` 0.9, base 115 Hz.

**À ne pas faire** : bégaiement, gifle de 2002, enfants, affaires, établissements scolaires.

## 11. Valérie Pécresse

| Champ | Valeur |
|---|---|
| `id` / nom | `pecresse` / Valérie Pécresse |
| `status` | Ancienne candidate (2022), présidente de la région Île-de-France (à confirmer) |
| Parti | LR, bleu pervenche pour se distinguer de Retailleau |
| Couleurs | body `#5B6FB5`, accent `#F4F4F8`, driver `#2A3566` |
| Stats | **4 / 1 / 4 / 3**, moyen. Rapide et précise, très lente à relancer |
| `kartShape` | `long` |

**Pouvoir : Deux tiers, un tiers** (`icon` : `twoThirds`)
- En jeu : « Deux tiers de bouclier (4 s), puis un tiers de boost (2 s). »
- Ligne courte : `Deux tiers, un tiers — bouclier, puis boost`
- Valeurs : bouclier 4 s, 1 coup, sauf la Motion de Censure. Ensuite, boost 2,0 s ×1,25, **même si le bouclier a servi**. Une culbute pendant les 4 s annule le boost. Recharge **28 s**.
- Face à « En même temps » : boost un peu plus long, mais moins fort et surtout différé de 4 s.
- Constantes : `SIG_TIERS_SHIELD_TIME` 4, `SIG_TIERS_BOOST_TIME` 2.0, `SIG_TIERS_BOOST_MULT` 1.25.
- Effet **existant** : bouclier, puis boost à l'expiration comme la Raute.

| Moment | Blague de jeu |
|---|---|
| Départ | *Tout est calculé, au tiers près !* |
| Pouvoir | *Deux tiers, un tiers ! D'abord je me protège, ensuite je fonce !* |
| Dépassement | *Un tiers de virage, deux tiers de talent !* |
| Touche un rival | *Vous voilà réduit d'un tiers !* |
| Touché | *J'avais prévu une marge !* |
| Victoire | *Trois tiers de victoire !* |

**En attente** : « deux tiers Merkel et un tiers Thatcher » ([R], formulation française à confirmer). Pas de réplique adressée à Merkel tant que ce n'est pas fait.

**Dessin** : visage neutre, sourire `smile` ; cheveux blonds mi-longs, `bob` ; tailleur bleu. Kart : berline allongée **peinte aux deux tiers en pervenche et un tiers en blanc**, jauge à trois cases à l'arrière. De loin : la coupure nette bleu et blanc. Parachute : même toile en deux tiers et un tiers. À vérifier : cheveux, tenue.

**Voix** : français, voix de femme, médium, débit normal, volontairement sans effet comique. `pitch` 1.0, `rate` 1.05, base 208 Hz.

**À ne pas faire** : moquer sa voix ou le meeting de 2022, « Kärcher », appel aux dons.

## 12. Benoît Hamon

| Champ | Valeur |
|---|---|
| `id` / nom | `hamon` / Benoît Hamon |
| `status` | Ancien candidat (2017), ancien ministre |
| Parti | PS puis Génération.s, vert vif et rouge |
| Couleurs | body `#17A673`, accent `#E4344A`, driver `#2D3A45` |
| Stats | **3 / 3 / 5 / 1**, léger. Tourne sur un mouchoir, vole au premier choc |
| `kartShape` | `fin` |

**Pouvoir : Revenu universel** (`icon` : `sharedCoin`)
- En jeu : « Un boost pour tout le monde, et un plus gros pour toi. »
- Ligne courte : `Revenu universel — boost pour tous, plus fort pour toi`
- Valeurs : lui, boost 1,4 s ×1,35. **Tous les autres karts en course**, boost 0,6 s ×1,15. Recharge **28 s**.
- Avance nette estimée : 18 m moins 3 m offerts, soit 15 m. Le cadeau peut aussi sauver un rival de la Motion de Censure : c'est voulu.
- Repère visuel : une pièce verte générique au-dessus de chaque kart. Elle ne compte pas dans les pièces ramassées.
- Constantes : `SIG_REVENU_SELF_TIME` 1.4, `SIG_REVENU_SELF_MULT` 1.35, `SIG_REVENU_ALL_TIME` 0.6, `SIG_REVENU_ALL_MULT` 1.15.
- Effet **existant** (boost), appliqué à tous.

| Moment | Blague de jeu |
|---|---|
| Départ | *Bon départ pour tout le monde !* |
| Pouvoir | *Revenu universel ! Un boost pour chacun, et un peu plus pour moi !* |
| Dépassement | *Je redistribue les places !* |
| Touche un rival | *Celui-là aussi était universel !* |
| Touché | *Il me reste de quoi repartir !* |
| Victoire | *La victoire est à partager. Le podium, un peu moins !* |

**En attente** : slogan de 2017 « Faire battre le cœur de la France » ([R]).

**Dessin** : visage neutre, sourire `smile` ; cheveux bruns courts, `short` ; barbe de quelques jours `stubble`, seulement si les photos de 2017 le confirment ; veste sombre, col ouvert. Kart : petit kart vert, gros **distributeur de pièces** rond à l'arrière, cœur rouge sur le capot. De loin : le disque vert et rouge. Parachute : pièce verte géante. À vérifier : barbe, cheveux.

**Voix** : français, médium, chaleureuse et vive. `pitch` 1.05, `rate` 1.08, base 138 Hz.

**À ne pas faire** : physique, score de 2017, ralliements.

## 13. Nicolas Dupont-Aignan

| Champ | Valeur |
|---|---|
| `id` / nom | `dupontaignan` / Nicolas Dupont-Aignan |
| `status` | Ancien candidat (2012, 2017, 2022) |
| Parti | Debout la France, bleu-violet |
| Couleurs | body `#5A55D6`, accent `#F2C14E`, driver `#20223A` |
| Stats | **4 / 3 / 4 / 1**, léger. Vif et rapide, mais tout le monde le bouscule |
| `kartShape` | `fin` |

**Pouvoir : Sortie de plateau** (`icon` : `emptyChair`)
- En jeu : « Tu files avec un boost et laisses un fauteuil glissant derrière toi. »
- Ligne courte : `Sortie de plateau — boost, et un fauteuil reste derrière`
- Valeurs : boost 0,9 s ×1,30. Un fauteuil pivotant est posé 3 m derrière pendant 12 s, rayon 1,4 m. Contact : glissade 0,8 s, vitesse ×0,5, puis il disparaît. Recharge **26 s**.
- Constantes : `SIG_PLATEAU_BOOST_TIME` 0.9, `SIG_PLATEAU_BOOST_MULT` 1.3, `SIG_PLATEAU_DROP_BACK` 3, `SIG_PLATEAU_LIFE` 12. La glissade reprend les valeurs du Tract Glissant.
- Effet **existant** : boost et piège du Tract Glissant avec un autre modèle.
- L'idée « disparaît et réapparaît plus loin » est écartée : elle contournerait les checkpoints (DESIGN §5).

| Moment | Blague de jeu |
|---|---|
| Départ | *Je ne fais que passer !* |
| Pouvoir | *Sortie de plateau ! Je file, et je vous laisse le fauteuil !* |
| Dépassement | *Ne me raccompagnez pas !* |
| Touche un rival | *Asseyez-vous, je vous en prie !* |
| Touché | *Dans ces conditions, je repars !* |
| Victoire | *Cette fois, je reste !* |

**Aucune vraie citation vérifiée.** Tout est inventé et doit rester présenté comme tel.

**Dessin** : visage neutre, bouche `firm` ; cheveux gris-brun courts, `side` ; costume sombre, cravate bleue. Kart : **plateau de télévision** miniature : socle violet, pupitre à l'avant, deux projecteurs jaunes, flèche de sortie sans texte. De loin : les deux projecteurs. Parachute : rideau de scène bleu-violet. À vérifier : cheveux, lunettes éventuelles.

**Voix** : français, médium, ferme, assez rapide. `pitch` 0.95, `rate` 1.12, base 122 Hz.

**À ne pas faire** : nom ou logo de chaîne, alliances, santé publique.

---

# Synthèse

## 14. Tableau récapitulatif

« Existant » : assemblé à partir d'effets déjà dans le code. Un cas à ajouter dans `fireSignature` et des visuels restent nécessaires partout.

| Pilote | V / A / M / P | Cat. | Pouvoir | Recharge | Avance estimée | Contrepartie | Effet |
|---|---|---|---|---|---|---|---|
| Hollande | 2/3/4/3 | moyen | Courbe inversée | 28 s | 11 m | Délai de 1,5 s, une seule cible | Existant + délai |
| Poutou | 2/4/4/2 | léger | Photo sans moi | 24 s | 0 m | Aucun gain de vitesse | Existant + minuteur |
| Boutin | 2/4/3/3 | moyen | Maison à 15 € | 26 s | 0 m | Contournable, inutile en queue | Existant |
| Lassalle | 3/3/2/4 | lourd | Se canto | 28 s | 0 m | Portée courte | Existant |
| Cheminade | 5/2/3/2 | léger | Gravité lunaire | 28 s | 0 m | Sans effet en ligne droite | **Nouveau comme pouvoir** |
| Washington | 4/1/3/4 | lourd | Traversée du Delaware | 30 s | 18 m | Boost faible, projectiles non parés | Existant |
| Royal | 4/2/4/2 | léger | Bravitude | 26 s | 0 ou 14 m | Rien si personne ne tire | Existant |
| Sarkozy | 3/4/2/3 | moyen | Jogging présidentiel | 24 s | 20 m | Aucun effet secondaire | Existant + répétition |
| Bayrou | 2/3/2/5 | lourd | Tracteur | 28 s | 12 m | Aucune protection | Existant + minuteur |
| Pécresse | 4/1/4/3 | moyen | Deux tiers, un tiers | 28 s | 16 m | Boost différé de 4 s | Existant |
| Hamon | 3/3/5/1 | léger | Revenu universel | 28 s | 15 m net | Aide aussi les rivaux | Existant |
| Dupont-Aignan | 4/3/4/1 | léger | Sortie de plateau | 26 s | 11 m | Boost court, piège isolé | Existant |

**Contrôle de l'équilibre.** Le plus rapide des nouveaux, Sarkozy, est à 50 m par minute : entre Philippe (44) et Attal (56). Tous les autres boosts restent à 36 m ou moins, en échange d'un effet secondaire. À valider par une simulation de bots : aucun pouvoir ne doit gagner plus de 1,5 % au tour face à la moyenne.

## 15. Stats face aux 16 pilotes actuels

Les 28 profils sont tous différents, à 12 points chacun.

| | 16 actuels | 12 nouveaux | 28 au total |
|---|---|---|---|
| Légers (Poids 1-2) | 5 | 5 | **10** |
| Moyens (Poids 3) | 4 | 4 | **8** |
| Lourds (Poids 4-5) | 7 | 3 | **10** |
| Vitesse moyenne | 3,31 | 3,17 | 3,25 |
| Accélération moyenne | 2,81 | 2,75 | 2,79 |
| Maniabilité moyenne | 2,69 | 3,33 | 2,96 |
| Poids moyen | 3,19 | 2,75 | 3,00 |

Nombre de pilotes par niveau, format « actuels + nouveaux = total » :

| Niveau | Vitesse | Accélération | Maniabilité | Poids |
|---|---|---|---|---|
| 1 | 0 + 0 = 0 | 1 + 2 = 3 | 3 + 0 = 3 | 2 + 2 = 4 |
| 2 | 2 + 4 = 6 | 6 + 2 = 8 | 4 + 3 = 7 | 3 + 3 = 6 |
| 3 | 8 + 3 = 11 | 5 + 5 = 10 | 5 + 3 = 8 | 4 + 4 = 8 |
| 4 | 5 + 4 = 9 | 3 + 3 = 6 | 3 + 5 = 8 | 4 + 2 = 6 |
| 5 | 1 + 1 = 2 | 1 + 0 = 1 | 1 + 1 = 2 | 3 + 1 = 4 |

Les nouveaux corrigent deux déséquilibres : trop de lourds et peu de pilotes maniables. Profils les plus proches à surveiller : Cheminade (5/2/3/2) et Merz (5/1/2/4), seuls à 5 en vitesse.

## 16. Écran de choix à 28 pilotes

Il faut prévoir 28 cartes, plus « + Mon pilote » et jusqu'à 4 pilotes perso, soit **33 au maximum**.

**Commun**
- Remplacer l'aplat de couleur par le **portrait** (`facePortrait`, déjà en cache) sur fond de la couleur du kart. À 28, la couleur seule ne suffit plus.
- Nom de famille seul sur la carte, nom complet dans la fiche.
- _(Remplacé le 2026-12-23 par deux onglets « Principaux » et « Bonus », DESIGN §4.)_ Filtres : **Tous**, **2027**, **Anciens**, **Invités**. « Tous » par défaut, sans séparateur dans la grille.
- Bouton « Au hasard ». Rouvrir sur le dernier pilote choisi.
- La fiche garde la même place et la même hauteur pour tous.

**Ordinateur**
- Grille de **10 colonnes sur 3 rangées** : 28 pilotes et « + Mon pilote ». Les pilotes perso vont sur une 4e rangée, affichée seulement s'il y en a.
- Cartes d'environ 80 px de haut, sans la ligne de catégorie. Tout doit tenir en 1280×720 sans défilement.
- Survol ou flèches : voir. Clic ou Entrée : choisir. `GRID_COLS` et la grille CSS doivent venir de la même valeur.

**Téléphone, en paysage**
- Deux zones : à gauche, la grille en **5 colonnes** qui défile verticalement. À droite, la fiche **fixe** : portrait, 4 barres, pouvoir en une ligne, bouton « Choisir ».
- **1er appui : voir les stats. 2e appui sur la même carte, ou bouton « Choisir » : valider.** Toucher une autre carte change seulement la fiche.
- Au moins 44 px de côté par carte, et 8 px d'écart.
- Sélectionner au relâchement du doigt, pas au contact : un défilement ne doit jamais choisir un pilote.
- Texte d'aide jusqu'au premier choix : « Touche encore pour choisir ».

**En ligne et à 2 joueurs**
- Même composant et mêmes gestes dans le salon (`LobbyUI.ts`). Un pilote pris reste visible, grisé, avec « J1 » ou le pseudo.

## 17. Liste pour le futur développement

Aucun travail à lancer maintenant : le vol plané passe devant.

1. **Données** : `characters.ts`, `voiceLines.ts` (répliques et profils), `personality.ts`, `newsLines.ts`, `powers.ts`, 12 pictogrammes dans `sigIcons.ts`, noms réservés dans `nameFilter.ts`.
2. **Pouvoirs** : `ItemSystem.ts` et `itemTuning.ts` (constantes ci-dessus). `slowHit` n'accepte que des objets communs : l'ouvrir aux clés `sig:<id>`. Les règles des bots sont dans `BotDriver.ts`.
3. **Modèles** : `drivers.ts`, `faces.ts`, `karts.ts`, `canopies.ts`.
4. **Citations** : le test `voice-quotes.test.ts` ne lit que `research-attal-riner.md`. L'étendre à `research-pilotes-2.md`, y compris aux guillemets droits de Washington.
5. **Sous-titres traduits** : le système affiche la phrase prononcée. Ajouter une traduction optionnelle pour Washington.
6. **Tests à mettre à jour** : `race`, `voice`, `powers`, `sig-icons`, `characters-render` et ceux qui comptent 16 pilotes ou 28 pouvoirs.
7. **Bots** : `pickOpponents` prend d'abord les 8 pilotes par défaut. Sans tirage au sort, les nouveaux n'apparaîtront **jamais** comme adversaires.

**Point découvert dans le code actuel** : 7 signatures existantes n'ont pas d'effet dédié dans `ItemSystem.ts` et donnent un boost de repli de 1,0 s ×1,30, avec la mention « (version brouillon) » : Bardella, Lisnard, Roussel, Zemmour, Villepin, Arthaud et Merz. L'écran leur annonce pourtant un autre pouvoir. À traiter avant d'en ajouter 12.

## 18. À trancher et à vérifier

**À trancher par le PO**
1. Le critère « testé dans les sondages 2027, plus trois invités » (DESIGN §1) ne couvre pas ces pilotes. Proposition : ajouter une catégorie « Anciens candidats et présidents ».
2. Pilotes tous débloqués dès le départ ? Proposition : oui.
3. Traiter d'abord les 7 signatures en brouillon ? Proposition : oui.
4. Adversaires tirés au sort parmi tous les pilotes débloqués ? Proposition : oui.
5. Les anciens candidats du lot 2 sans citation peuvent-ils sortir avec des blagues seules ? Proposition : oui.

**Non vérifié**
- Apparence des 12 pilotes, à contrôler sur photo. Boutin et Cheminade : aucune description dans les sources.
- Couleurs exactes des partis.
- Citations du lot 2, et ponctuation des citations du lot 1.
- Statut de Hollande pour 2027, fonction actuelle de Pécresse, dates de mandat et de candidature notées [P] ou [R] dans la recherche.
- Équilibre des pouvoirs : calculé, jamais joué ni simulé.
- Effet de la perte d'adhérence sur les bots et sur les circuits étroits.
