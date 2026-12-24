# Fiches de jeu : six candidats mémorables

Rédigé le 2026-12-24 par `agent-researcher`. Statut : **codé le 2026-12-24** (écarts avec la fiche : DESIGN.md §4.2).
Pilotes demandés par le PO : Coluche, Édouard Balladur, Charles de Gaulle, Jacques Chirac, Valéry Giscard d'Estaing, François Mitterrand. Le jeu passerait de 38 à **44 pilotes**.

**Les six sont morts** (Édouard Balladur depuis quatre mois seulement, voir §3). Aucune réplique, aucun visuel ne doit y renvoyer.

## 1. Règles communes

Celles de `docs/pilotes-4.md` §1 (budget de 12 points, Vitesse + Accélération ≤ 7, 90 caractères au plus par réplique), avec en plus :

- Satire du **rôle public** seulement. Interdits : santé, mort, agonie, famille, vie privée, affaires judiciaires, logos et marques. Pas de « me revoilà », de fantôme ni de transparence.
- Joué en famille, dès le CE2 : ni gros mot, ni insulte, même dans une citation.
- **Citation** : texte de la source, entre guillemets. **Blague de jeu** : inventée, *en italique*, jamais entre guillemets, jamais attribuée.
- Aucune parole d'imitateur ou de marionnette. Voix de synthèse, aucune imitation.
- **Niveaux** : « vérifié » (source lue ou relevée le 2026-12-24), « pressenti » (connaissance générale ou source unique fragile), « incertain ».
- **Limite** : pages lues par un outil d'extraction automatique ou relevées dans un résumé de recherche. **Chaque citation doit être relue à sa source avant d'être enregistrée.**
- Couleurs : propositions, aucune charte officielle vérifiée. Apparences : **pressenties**, à contrôler sur les photos.
- Menu proposé pour les six : **Bonus** (`cast: 'bonus'`), `group: 'ancien'`.
- Répliques en français seulement ; anglais et allemand à faire avant de coder.

---

## 2. Coluche

| Champ | Valeur |
|---|---|
| `id` / nom | `coluche` / Coluche |
| Candidature | Présidentielle de 1981 : annoncée fin octobre 1980, retirée au printemps 1981 avant le vote (vérifié, [franceinfo](https://www.franceinfo.fr/culture/spectacles/humour/coluche-le-jour-ou-il-s-est-declare-candidat-a-la-presidentielle_4813821.html)). Jour exact incertain : 20 ou 30 octobre selon les sources ; ne pas l'afficher |
| `status` | Humoriste, candidat en 1981 (retiré) |
| `camp` | `sans-boussole` |
| Couleurs | Aucun parti. body `#F2C230` jaune, accent `#D7263D`, driver `#2F6FB5` |
| Stats | **2 / 4 / 5 / 1**, léger. Vif et très maniable |
| `kartShape` | `standard` |
| Bots | Oui |

**Vraies citations**

| Citation | Date, contexte | Source | Niveau |
|---|---|---|---|
| « Jusqu'à présent la France était coupée en deux, avec moi elle sera pliée en quatre ! » | Slogan de candidat, 1980-1981 | [RTS](https://www.rts.ch/archives/grands-formats/12276991-coluche-portrait-dun-humoriste.html) | vérifié (une variante commence par « Avant moi ») |
| « le seul candidat qui n'a pas de raison de mentir » | Signature de son appel de candidat | [franceinfo, 13h15](https://www.franceinfo.fr/culture/video-13h15-humour-politique-quand-coluche-a-pousse-la-provocation-jusqu-a-l-absurde-pour-la-presidentielle-de-1981_1962757.html) | vérifié |

Écartés : le reste de cet appel (grossièretés et insultes), dont le slogan « Tous ensemble… ». La phrase « on vote pour un imbécile » (même franceinfo) : trop longue et lue tronquée. Tout extrait de sketch.

**Répliques**

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « le seul candidat qui n'a pas de raison de mentir » | *Allez, on y va, et on rigole !* |
| Pouvoir | « Jusqu'à présent la France était coupée en deux, avec moi elle sera pliée en quatre ! » | *Fou rire ! Essayez donc de déraper !* |
| Dépassement | | *Pardon, c'est pour une candidature !* |
| Dépassement | | *Doubler, c'est dans mon programme. Page une. Il n'y a qu'une page.* |
| Touche un rival | | *C'est cadeau, c'est la campagne !* |
| Touché | | *Ah ben ça, c'était pas au programme !* |
| Touché | | *Qui a mis un virage ici ?* |
| Victoire | | *Gagné ! Et maintenant, je fais quoi ?* |
| Victoire | | *Premier ! Comme quoi, tout arrive.* |
| Arrivée après les autres | | *J'ai pris le temps de saluer tout le monde.* |

**Dessin** (pressenti, sauf la tenue de candidat) : cheveux bouclés en couronne, front dégagé, **petites lunettes rondes**, **salopette** et **écharpe tricolore** sur une veste de soirée (tenue rapportée pour sa conférence de candidat ; à contrôler sur photo). De loin : la salopette, l'écharpe, les lunettes. Ni nez rouge ajouté, ni proportions moquées.

**Kart : la marmite.** Grosse marmite fumante sur quatre roues, louche en aileron, couvercle qui tressaute. Clin d'œil discret aux Restos du Cœur : **aucun logo, cœur, nom ni inscription**. Pas de moto, rien à deux roues. Parachute : grand torchon à carreaux.

**Pouvoir : Fou rire** (`icon` : `laugh`)
- En jeu : « Les karts à moins de 15 m rient trop pour déraper pendant 3 s. »
- Ligne courte : `Fou rire — les karts proches ne peuvent plus déraper`
- Proposition : drift interdit 3 s ; un drift en cours s'arrête sans mini-turbo. Bulle « HA HA » au-dessus des karts touchés. Personne à portée : boost 0,8 s ×1,3. Recharge 28 s.
- Nouveauté : aucun pouvoir n'interdit le drift.

`catchphrase` : avec moi elle sera pliée en quatre ! (précédée de « … »)
**Voix** : médium, gouailleuse sans accent imité. `pitch` 1.05, `rate` 1.12.
**À éviter** : drogue, alcool, moto, accident, sketchs racistes ou grossiers, faux accents, tenue rayée copiée d'un sketch précis, poids.

---

## 3. Édouard Balladur

| Champ | Valeur |
|---|---|
| `id` / nom | `balladur` / Édouard Balladur |
| Candidature | 1995, 18,58 % au premier tour, troisième (vérifié, [Wikipédia](https://fr.wikipedia.org/wiki/%C3%89douard_Balladur)). Premier ministre 1993-1995 |
| Actualité | **Mort le 31 août 2026** (vérifié, [INA](https://www.ina.fr/ina-eclaire-actu/edouard-balladur-deces-election-presidentielle-1995-petite-phrase-defaite-chirac-jospin-militant), Wikipédia) |
| `status` | Ancien Premier ministre, candidat en 1995 |
| `camp` | `droite` |
| Couleurs | RPR, candidature soutenue au centre droit. body `#4A6A8F` bleu ardoise, accent `#F3EBD8` ivoire, driver `#2A2F45` |
| Stats | **2 / 3 / 3 / 4**, lourd. Posé, difficile à bousculer |
| `kartShape` | `haut` |
| Bots | Oui (voir §10) |

**Vraie citation** (une seule retenue)

| Citation | Date, contexte | Source | Niveau |
|---|---|---|---|
| « Je vous demande de vous arrêter ! » | 23 avril 1995, soir du premier tour : il fait taire les huées de ses partisans, à deux reprises | [INA, article](https://www.ina.fr/ina-eclaire-actu/edouard-balladur-en-1995-je-vous-demande-de-vous-arreter), [INA, vidéo](https://www.ina.fr/ina-eclaire-actu/video/i09085581/edouard-balladur-je-vous-demande-de-vous-arreter) | vérifié |

**Répliques**

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | | *Partons, si vous le voulez bien.* |
| Pouvoir | « Je vous demande de vous arrêter ! » | *Un peu de calme, devant.* |
| Dépassement | | *Vous permettez ? Je passe.* |
| Dépassement | | *Avec toute ma considération.* |
| Touche un rival | | *Croyez bien que j'en suis navré.* |
| Touché | | *Voyons, voyons, voyons.* |
| Touché | | *Ce cahot n'était pas prévu au protocole.* |
| Victoire | | *C'est tout à fait convenable.* |
| Victoire | | *Les sondages l'avaient dit. Une fois.* |
| Arrivée après les autres | | *Je préfère parler d'un léger retard.* |

**Dessin** (pressenti) : cheveux gris clairsemés bien peignés vers l'arrière, visage calme au sourire mince, sourcils hauts, **costume croisé** sombre, cravate, pochette. De loin : le port de tête droit, le costume, la chaise à porteurs.

**Kart : la chaise à porteurs à roulettes.** Caisse haute à fenêtres, rideaux, deux brancards dorés. C'est l'image des dessins de presse de 1995 (Plantu dans Le Monde, avec perruque : vérifié par une source secondaire) ; **ne pas copier son dessin**, et **pas de perruque** sur le pilote. De loin : la grande caisse et les brancards. Parachute : rideau à embrasses.

**Pouvoir : Arrêtez-vous !** (`icon` : `palmStop`)
- En jeu : « Pendant 2 s, les karts devant toi ne peuvent plus rouler plus vite que toi. »
- Ligne courte : `Arrêtez-vous ! — devant, pas plus vite que toi`
- Proposition : karts à 60 m devant au plus ; leur vitesse max est plafonnée à ta vitesse, jamais sous ×0,6 de la leur. L'écart cesse de se creuser. Personne devant : boost 0,8 s ×1,3. Recharge 30 s.
- Nouveauté : ralentissement **lié à ta vitesse**, à la différence du sifflet de Retailleau (×0,7 fixe) et de la Grève Générale.

`catchphrase` : Je vous demande de vous arrêter !
**Voix** : médium, lente, très posée. `pitch` 0.95, `rate` 0.85.
**À éviter** : sa mort, son âge, toute affaire de financement, toute moquerie de ses origines ou de sa naissance, la « trahison » présentée comme un fait.

---

## 4. Charles de Gaulle

Ton digne et tendre : il est grand, solennel, et il prend de la hauteur.

| Champ | Valeur |
|---|---|
| `id` / nom | `degaulle` / Charles de Gaulle |
| Candidature | Présidentielle de 1965, première au suffrage direct, élu au second tour (pressenti : fait historique, non recontrôlé) |
| `status` | Ancien président (1959-1969) |
| `camp` | `sans-boussole` (il se voulait au-dessus des partis ; `droite` se défendrait) |
| Couleurs | UNR. body `#22386B` bleu profond, accent `#C8102E`, driver `#2B2D33` costume civil |
| Stats | **5 / 2 / 1 / 4**, lourd. Majestueux en ligne droite, tourne large |
| `kartShape` | `gros` |
| Bots | Oui |

**Vraies citations**

| Citation | Date, contexte | Source | Niveau |
|---|---|---|---|
| « on peut sauter sur sa chaise comme un cabri, en disant : l'Europe, l'Europe, l'Europe ! » | 14 décembre 1965, entretien avec Michel Droit, entre les deux tours | [INA, fresque](https://fresques.ina.fr/de-gaulle/fiche-media/Gaulle00111/entretien-avec-michel-droit-deuxieme-partie.html), [INA, vidéo](http://www.ina.fr/video/I12107935) | vérifié. La phrase commence par « Bien entendu, » |
| « … quelque esperanto ou volapük intégré. » | 15 mai 1962, conférence de presse sur l'Europe | [INA, fresque](https://fresques.ina.fr/de-gaulle/fiche-media/Gaulle00078/conference-de-presse-du-15-mai-1962-questions-europeennes.html) | vérifié (fin de phrase seule). Obscur pour un enfant : facultatif |

**Pas des citations de jeu**
- « La réforme, oui ; la chienlit, non » : propos **rapporté** (par Georges Pompidou, 19 mai 1968), dans un contexte de crise. Écartée.
- La phrase sur les 246 fromages : chiffre variable (227 à 365), jugée probablement apocryphe par [Wikipédia](https://fr.wikipedia.org/wiki/Liste_de_fromages_fran%C3%A7ais). Jamais entre guillemets.
- « Je vous ai compris » : exclue (consigne).

**Répliques**

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | | *En avant, et avec allure.* |
| Pouvoir | | *Prenons un peu de hauteur.* |
| Dépassement | « on peut sauter sur sa chaise comme un cabri, en disant : l'Europe, l'Europe, l'Europe ! » | *Une certaine idée de la trajectoire.* |
| Dépassement | | *La grandeur passe à gauche.* |
| Touche un rival | « … quelque esperanto ou volapük intégré. » | *Il fallait me laisser le passage.* |
| Touché | | *Fâcheux. Très fâcheux.* |
| Touché | | *On ne me fera pas sortir de la route. Enfin, pas longtemps.* |
| Victoire | | *Voilà qui est à la hauteur.* |
| Victoire | | *Tant de fromages, et une seule coupe !* |
| Arrivée après les autres | | *Je regardais plus loin que la ligne.* |

**Dessin** (pressenti) : **très grand** (un peu plus haut que les autres, sans grossir un trait), cheveux courts plaqués, petite moustache, longs bras levés au micro, **costume civil** sombre et cravate. De loin : la haute silhouette et les bras levés (en montée de podium). **Ni képi, ni uniforme, ni signe en V, ni croix de Lorraine**. Visage long, long nez, grandes oreilles et poches sous les yeux, dessinés d'après photos, sans moquerie.

**Kart : le poste de télévision des années 1960.** Gros téléviseur en bois sur quatre roues, écran bombé, deux boutons ronds, antenne en râteau : le temps des conférences télévisées. De loin : l'antenne et l'écran. Parachute : mire à bandes, sans logo. (Repli : paquebot à deux cheminées, sans nom ; moins conseillé, deux bateaux existent déjà.)

**Pouvoir : Prendre de la hauteur** (`icon` : `wings`)
- En jeu : « Tu décolles et planes 2 s au-dessus des pièges et des karts. »
- Ligne courte : `Prendre de la hauteur — tu planes 2 s`
- Proposition : petit saut plané sans tremplin, vitesse conservée ×1,1, règles habituelles du vol plané (intouchable). Déclenchement retenu près du vide, d'un tremplin ou d'un virage serré. Recharge 30 s.
- Nouveauté : aucun pouvoir ne fait voler. **Faisabilité à confirmer par `agent-engine-dev`** (le vol plané existe, pas son déclenchement libre).

`catchphrase` : laisser vide (la citation du cabri dépasse le besoin d'une devise).
**Voix** : grave, ample, lente. `pitch` 0.7, `rate` 0.82.
**À éviter** : guerre, 18 juin, Algérie, uniforme, attentats, âge, famille, Mai 68, « Vive le Québec libre ».

---

## 5. Jacques Chirac

| Champ | Valeur |
|---|---|
| `id` / nom | `chirac` / Jacques Chirac |
| Candidature | 1981, 1988, 1995 (élu), 2002 (réélu) (pressenti : non recontrôlé) |
| `status` | Ancien président (1995-2007) |
| `camp` | `droite` |
| Couleurs | RPR, sur une carrosserie pomme. body `#C9342B` rouge pomme, accent `#6DB33F` feuille, driver `#1F4FA0` bleu RPR |
| Stats | **5 / 2 / 2 / 3**, moyen. Fonceur |
| `kartShape` | `gros` |
| Bots | Oui |

**Vraies citations**

| Citation | Date, contexte | Source | Niveau |
|---|---|---|---|
| « Notre maison brûle et nous regardons ailleurs. » | 2 septembre 2002, Sommet de la Terre à Johannesburg | [élysée.fr](https://www.elysee.fr/jacques-chirac/2002/09/02/declaration-de-m-jacques-chirac-president-de-la-republique-sur-la-situation-critique-de-lenvironnement-planetaire-et-les-propositions-de-la-france-pour-un-developpement-durable-johannesburg-le-2-septembre-2002) | vérifié |
| « … vous me permettrez donc de vous appeler monsieur Mitterrand. » | 28 avril 1988, débat du second tour | [élysée.fr](https://www.elysee.fr/francois-mitterrand/1988/04/28/face-a-face-televise-entre-mm-francois-mitterrand-et-jacques-chirac-lors-de-la-campagne-electorale-pour-le-second-tour-de-lelection-presidentielle-paris-jeudi-28-avril-1988) | vérifié. La transcription écrit « appelez » : faute corrigée ici |

**Écartées**
- « abracadabrantesque » : le mot est réel (« Aujourd'hui, on rapporte une histoire abracadabrantesque. », [élysée.fr, 21 septembre 2000](https://www.elysee.fr/jacques-chirac/2000/09/21/discours-et-interview-televisee-de-m-jacques-chirac-president-de-la-republique-sur-la-democratie-la-reforme-de-letat-le-referendum-instituant-le-quinquennat-laffaire-mery-le-financement-des-partis-politiques-la-question-corse-le-partage-des-fr)), mais il répondait à une **affaire judiciaire**. Exclu.
- « Mangez des pommes » : **pas une citation**. Selon [Politis](https://www.politis.fr/articles/2012/12/la-politique-du-rire-20440/), formule inventée par les Guignols puis reprise par Chirac (source unique pour l'origine). La phrase est à ne pas écrire. **La pomme, elle, reste acceptable** : il en a fait le symbole de sa campagne de 1995 ([Public Sénat](https://www.publicsenat.fr/article/politique/serie-1995-la-fracture-sociale-et-des-pommes-191594)).

**Répliques**

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | | *Allez, on serre des mains et on démarre !* |
| Pouvoir | | *Enchanté ! Ravi ! Comment ça va ?* |
| Dépassement | | *Bonjour chez vous !* |
| Dépassement | « … vous me permettrez donc de vous appeler monsieur Mitterrand. » (seulement en doublant Mitterrand) | |
| Touche un rival | | *Et une pomme, une !* |
| Touché | « Notre maison brûle et nous regardons ailleurs. » | *Aïe, mon cageot !* |
| Touché | | *Je regardais ailleurs, justement.* |
| Victoire | | *Quel appétit ! Encore un tour ?* |
| Victoire | | *Je serre la main à tout le podium, deux fois.* |
| Arrivée après les autres | | *Il y avait trop de monde à saluer.* |

**Dessin** (pressenti) : **grand**, cheveux bruns lissés en arrière et front haut, grand sourire, **main tendue**, costume bleu, cravate. De loin : la main levée et la pomme.

**Kart : la pomme roulante.** Grosse pomme rouge entière à quatre roues, queue et feuille en antenne, cageot à l'arrière. **Jamais croquée** (marque). Parachute : grande feuille.

**Pouvoir : Poignées de main** (`icon` : `handshake`)
- En jeu : « Pendant 8 s, chaque kart que tu doubles te donne un petit boost. »
- Ligne courte : `Poignées de main — un boost à chaque kart doublé`
- Proposition : boost 0,7 s ×1,25 par rival doublé, une fois par rival, trois au plus. Boost d'entrée 0,5 s ×1,25. Recharge 26 s.
- Nouveauté : aucun pouvoir ne récompense un dépassement.

`catchphrase` : Notre maison brûle et nous regardons ailleurs.
Attention : cette phrase sert aux bulles de victoire et de pouvoir si elle est mise en `catchphrase`. La réserver au moment « touché » (`HURT_ONLY_CATCHPHRASE`), car elle parle du climat.
**Voix** : médium-grave, énergique, chaleureuse. `pitch` 0.9, `rate` 1.08.
**À éviter** : « le bruit et l'odeur », affaires judiciaires, santé, famille, alcool (bière, verres), tabac, Guignols.

---

## 6. Valéry Giscard d'Estaing

| Champ | Valeur |
|---|---|
| `id` / nom | `giscard` / Valéry Giscard d'Estaing |
| `shortName` | **Giscard** |
| Candidature | 1974 (élu), 1981 (battu au second tour) (pressenti : non recontrôlé) |
| `status` | Ancien président (1974-1981) |
| `camp` | `droite` |
| Couleurs | Républicains indépendants, puis UDF. body `#4FB3E8` bleu ciel, accent `#FFFFFF`, driver `#1F3A5F` |
| Stats | **3 / 2 / 5 / 2**, léger. Trajectoires élégantes |
| `kartShape` | `long` |
| Bots | Oui |

**Vraies citations**

| Citation | Date, contexte | Source | Niveau |
|---|---|---|---|
| « Au revoir » | 19 mai 1981, allocution de départ ; il se lève et laisse sa chaise | [INA](https://www.ina.fr/ina-eclaire-actu/1981-valery-giscard-d-estaing-dit-au-revoir-aux-francais), [Wikiquote](https://fr.wikiquote.org/wiki/Val%C3%A9ry_Giscard_d%27Estaing) | vérifié |
| « Vous n'avez pas, monsieur Mitterrand, le monopole du cœur, vous ne l'avez pas. » | 10 mai 1974, débat du second tour | [franceinfo](https://www.franceinfo.fr/politique/mort-de-valery-giscard-d-estaing/vous-n-avez-pas-le-monopole-du-coeur-cinq-phrases-cultes-de-valery-giscard-d-estaing_4205029.html) ; Wikiquote ajoute « , vous ne l'avez pas » | vérifié |
| « J'ai dit que je voulais regarder la France au fond des yeux, mais je voudrais aussi atteindre son cœur. » | 22 avril 1974, campagne | même franceinfo | vérifié (une source). 99 caractères : **à couper** avant « , mais » |

**Répliques**

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « J'ai dit que je voulais regarder la France au fond des yeux… » | *Un, deux, trois, en mesure !* |
| Pouvoir | | *Et maintenant, un petit air d'accordéon !* |
| Dépassement | « Au revoir » | *Je passe, avec élégance.* |
| Dépassement de Mitterrand | « Vous n'avez pas, monsieur Mitterrand, le monopole du cœur, vous ne l'avez pas. » | |
| Touche un rival | « Au revoir » | *Mes hommages !* |
| Touché | | *Voilà qui manque de tenue.* |
| Touché | | *Mon soufflet est tout froissé !* |
| Victoire | | *Modernité, vitesse et belles manières.* |
| Victoire | | *Cette fois, je reste un moment.* |
| Arrivée après les autres | | *J'étais invité à dîner en route.* |

**Dessin** (pressenti) : front très dégagé, cheveux sur les côtés et la nuque, silhouette **grande et mince**, costume clair ou col roulé, **accordéon** en bandoulière ou sur le kart. De loin : le front, la silhouette, l'accordéon. L'accordéon est lié à son image dans la mémoire collective : **pressenti**, aucune archive trouvée.

**Kart : l'accordéon.** Deux caisses bleu ciel reliées par un long soufflet plié qui s'étire et se referme avec la vitesse, touches nacrées sur les flancs. De loin : le soufflet en zigzag. Parachute : soufflet ouvert en éventail. Pas de chaise (déjà le fauteuil de Dupont-Aignan).

**Pouvoir : L'Accordéon** (`icon` : `accordion`)
- En jeu : « Pendant 8 s, ton aspiration porte bien plus loin et se remplit bien plus vite. »
- Ligne courte : `L'Accordéon — ton aspiration porte bien plus loin`
- Proposition : `SLIPSTREAM_MAX_DIST` 14 → 35 m, demi-angle 12 → 20°, remplissage 1,5 → 0,5 s, pour lui seul. Boost d'entrée 0,6 s ×1,3. Recharge 26 s.
- Nouveauté : aucun pouvoir n'agit sur l'aspiration.

`catchphrase` : Au revoir
**Voix** : médium, lente, distinguée. `pitch` 1.0, `rate` 0.88. Aucune imitation de sa diction.
**À éviter** : diamants, affaires, noblesse et nom moqués, vie privée, chasse, âge, chuintement caricaturé.

---

## 7. François Mitterrand

| Champ | Valeur |
|---|---|
| `id` / nom | `mitterrand` / François Mitterrand |
| Candidature | 1965, 1974, 1981 (élu), 1988 (réélu) (pressenti : non recontrôlé) |
| `status` | Ancien président (1981-1995) |
| `camp` | `gauche` |
| Couleurs | PS. body `#CFE3EE` verre pâle, accent `#D6246E` rose PS, driver `#1E1E26` manteau sombre |
| Stats | **2 / 2 / 4 / 4**, lourd. Lent à lancer, difficile à déstabiliser |
| `kartShape` | `standard` |
| Bots | Oui |

**Vraies citations et slogan**

| Texte | Date, contexte | Source | Niveau |
|---|---|---|---|
| « Mais vous avez tout à fait raison, monsieur le Premier ministre. » | 28 avril 1988, débat : réponse à Chirac | [élysée.fr](https://www.elysee.fr/francois-mitterrand/1988/04/28/face-a-face-televise-entre-mm-francois-mitterrand-et-jacques-chirac-lors-de-la-campagne-electorale-pour-le-second-tour-de-lelection-presidentielle-paris-jeudi-28-avril-1988) | vérifié |
| « La force tranquille » | Slogan d'affiche, campagne de 1981 (à présenter comme slogan, pas comme propos tenu) | [Public Sénat](https://www.publicsenat.fr/actualites/politique/serie-1981-la-force-tranquille-de-mitterrand-la-campagne-du-futur-de-l-homme-du), [INA, Séguéla](https://mediaclip.ina.fr/en/i21118243-jacques-seguela-evokes-his-famous-poster-la-force-tranquille.html) | vérifié |

**Non retenues**
- « Il faut laisser du temps au temps » : **incertain**. Datation divergente (Nouvel Observateur d'avril 1981, ou Le Point du 2 mai 1981 où la formule ne figurerait pas), proverbe plus ancien ([Phrasitude](https://www.phrasitude.fr/2016/10/centenaire-de-mitterrand-la-recherche.html)). Jamais entre guillemets.
- « l'homme du passif » (1981) : texte exact non lu à la source.

**Répliques**

| Moment | Texte réel | Blague de jeu |
|---|---|---|
| Départ | | *Rien ne presse. Partons.* |
| Pouvoir | « La force tranquille » (slogan) | *Le temps travaille pour moi.* |
| Dépassement | | *Chaque chose en son temps : c'est le mien.* |
| Dépassement | | *Je passe, sans hâte.* |
| Touche un rival | « Mais vous avez tout à fait raison, monsieur le Premier ministre. » (contre Chirac, à qui elle fut dite) | *Vous m'en voyez surpris.* |
| Touché | | *Tiens donc.* |
| Touché | | *Mon écharpe !* |
| Victoire | | *J'avais tout mon temps.* |
| Victoire | | *On inaugure le podium ?* |
| Arrivée après les autres | | *Je reviendrai. J'ai de la patience.* |

**Dessin** (pressenti) : **grand chapeau noir** à large bord, **longue écharpe rouge**, manteau sombre, visage rond et calme, sourire en coin, cheveux clairsemés. De loin : le chapeau et l'écharpe. Dents, poids et teint : rien de marqué.

**Kart : la pyramide de verre.** Pyramide basse à panneaux bleutés sur quatre roues, arêtes métalliques : les grands travaux. Géométrie générique, ni musée ni texte. De loin : le triangle brillant. Parachute : triangles de verre. Pas de rose au poing (logo).

**Pouvoir : La Force tranquille** (`icon` : `risingArrow`)
- En jeu : « Pendant 8 s, ta vitesse monte peu à peu. Un choc la remet à zéro. »
- Ligne courte : `La Force tranquille — ta vitesse monte peu à peu`
- Proposition : vitesse max ×1,00 à ×1,20, en rampe sur 8 s ; culbute, glissade ou ralentissement subi : retour à ×1,00 et fin de la rampe. Recharge 26 s.
- Nouveauté : aucun boost progressif ni conditionnel à l'absence de choc.

`catchphrase` : La force tranquille
**Voix** : grave-médium, très posée, pauses. `pitch` 0.85, `rate` 0.82.
**À éviter** : maladie, fille, vie privée, Vichy, francisque, guerre, Observatoire, écoutes, toute affaire, « forces de l'esprit » (vœux d'adieu), pèlerinages et religion.

---

## 8. Photos de référence (pour le dessin seulement)

Aucune n'a été ouverte : contenu et tenue **non contrôlés**. Vérifier la page de licence avant tout usage ; ne publier aucune photo dans le jeu.

| Pilote | Fichier (Wikimedia Commons) | Auteur | Licence |
|---|---|---|---|
| Coluche | [Toulouse, 1985, recadrée](https://commons.wikimedia.org/wiki/File:Toulouse-Baudis-Coluche-2Fi4500_(cropped).png) | Francis Alexandre / Ville de Toulouse | CC BY-SA 4.0 |
| Coluche | [Parlement européen, avril 1981](https://commons.wikimedia.org/wiki/File:Coluche,_European_Parliament,_1981.jpg) | © Union européenne 1981 | Conditions du Parlement européen (mention de la source), pas une CC ; **non revue sur Commons** |
| Coluche | [Parlement européen, 1986](https://commons.wikimedia.org/wiki/File:Coluche,_1986,_European_Parliament.jpg) | Communauté européenne | Mêmes conditions |
| Balladur | [1993, recadrée](https://commons.wikimedia.org/wiki/File:%C3%89douard_Balladur_-_1993_(cropped).jpg) | Communautés européennes, 1993 | CC BY 4.0 |
| Balladur | [1986](https://commons.wikimedia.org/wiki/File:%C3%89douard_Balladur-1.png) | Archives nationales néerlandaises | CC BY-SA 3.0 nl |
| Balladur | [1989](https://commons.wikimedia.org/wiki/File:19._Internationales_Management-Gespr%C3%A4ch-Edouard_Balladur-HSGN_028-00794.jpg) | Regina Kühne | CC BY-SA 4.0 |
| De Gaulle | [1963, recadrée](https://commons.wikimedia.org/wiki/File:Charles_de_Gaulle-1963_(cropped).jpg) | Ludwig Wegmann (Bundesarchiv) | CC BY-SA 3.0 de |
| De Gaulle | [1961, recadrée](https://commons.wikimedia.org/wiki/File:Charles_de_Gaulle_1961_(crop).jpg) | Egon Steiner (Bundesarchiv) | CC BY-SA 3.0 de |
| De Gaulle | [Rambouillet, 1963](https://commons.wikimedia.org/wiki/File:Photographie_de_Charles_de_Gaulle_dans_la_cour_de_la_Bergerie_nationale_-_20190362-NC_-_Archives_nationales_(France).jpg) | Archives nationales (France) | CC BY-SA 4.0 |
| Chirac | [1986](https://commons.wikimedia.org/wiki/File:Chirac_1986.jpg) | Bart Molendijk / Anefo | CC0 |
| Chirac | [1986, recadrée](https://commons.wikimedia.org/wiki/File:J._Chirac_1986_(cropped).jpg) | Bart Molendijk / Anefo | CC0 |
| Chirac | [Conseil européen de Madrid, 1995](https://commons.wikimedia.org/wiki/File:Madrid_European_Council_(1995).jpg) | Communautés européennes | CC BY 4.0 (photo de groupe) |
| Giscard | [ONU, 1978, recadrée](https://commons.wikimedia.org/wiki/File:Valery_Giscard_d%27Estaing_at_UN_(United_Nations,_New_York)_(cropped).jpg) | Bernard Gotfryd | Domaine public |
| Giscard | [1978](https://commons.wikimedia.org/wiki/File:Val%C3%A9ry_Giscard_d%27Estaing_1978.jpg) | Photographes de la Maison-Blanche | Domaine public |
| Giscard | [1978 (2)](https://commons.wikimedia.org/wiki/File:Val%C3%A9ry_Giscard_d%27Estaing_1978(2).jpg) | Gouvernement des États-Unis | Domaine public |
| Mitterrand | [Avril 1981](https://commons.wikimedia.org/wiki/File:Fran%C3%A7ois_Mitterrand_avril_1981.jpg) | Philippe Roos | CC BY-SA 2.0 |
| Mitterrand | [1er avril 1981](https://commons.wikimedia.org/wiki/File:Mitterrand_1_avril_1981.jpg) | Philippe Roos | CC BY-SA 2.0 |
| Mitterrand | [Meeting de Caen, 1981](https://commons.wikimedia.org/wiki/File:Meeting_Fran%C3%A7ois_MITTERRAND_Caen_1981.jpg) | Jacques Paillette | CC BY-SA 3.0 |

---

## 9. Synthèse

| Pilote | V/A/M/P | Cat. | Camp | Pouvoir | Recharge | Kart | Citations |
|---|---|---|---|---|---|---|---|
| Coluche | 2/4/5/1 | léger | sans boussole | Fou rire | 28 s | marmite | 2 |
| Balladur | 2/3/3/4 | lourd | droite | Arrêtez-vous ! | 30 s | chaise à porteurs | 1 |
| De Gaulle | 5/2/1/4 | lourd | sans boussole | Prendre de la hauteur | 30 s | poste de télé | 2 |
| Chirac | 5/2/2/3 | moyen | droite | Poignées de main | 26 s | pomme | 2 |
| Giscard | 3/2/5/2 | léger | droite | L'Accordéon | 26 s | accordéon | 3 |
| Mitterrand | 2/2/4/4 | lourd | gauche | La Force tranquille | 26 s | pyramide de verre | 1 + 1 slogan |

- Les six profils de stats ne sont utilisés par aucun des 38 pilotes (contrôlé sur `characters.ts`).
- Pouvoirs : aucun des six effets ne figure parmi les pouvoirs ni les objets de DESIGN §4.2 et §5. Équilibre **non simulé** ; avance à vérifier contre le plafond de 56 m par minute.
- Duos Relais proposés : « La Cohabitation » (Mitterrand, Chirac), « Les Bonnes Manières » (Giscard, Balladur), « La Grande et la Petite Histoire » (de Gaulle, Coluche).
- Répliques croisées (`versus`) : Chirac et Mitterrand (débat de 1988), Giscard vers Mitterrand (1974).
- `familyName` : `shortName` à prévoir pour Giscard ; « Coluche » et « de Gaulle » passent tels quels.
- Avant de coder : `NET_PROTOCOL_VERSION` + 1, ajout des citations à `VERIFIED_QUOTES`, vérifier que l'onglet Bonus (20 pilotes, « Mon pilote », pilotes perso) tient encore en 1280×720.

## 10. Points à trancher par le PO

**Tranché le 2026-12-24** : Balladur est gardé.

1. **Balladur** est mort le 31 août 2026 : l'ajouter maintenant ? Si oui, le laisser au tirage des bots (proposé) ou le réserver au choix du joueur (`neverDrawn`).
2. **Onglet** : Bonus (proposé) ou troisième onglet « Mémorables » (plus lisible, mais code d'écran à revoir).
3. **Chirac** : garder la pomme (proposé), sans la phrase des Guignols ; « abracadabrantesque » exclu à cause de l'affaire.
4. **Camps** : de Gaulle en `sans-boussole` ou `droite`.
5. **De Gaulle** : valider un pouvoir de vol, qui demande un peu de développement moteur.
