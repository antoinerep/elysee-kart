# Fiches de jeu : sept nouveaux pilotes

Rédigé le 2026-12-23 par `agent-researcher`. Statut : **proposition, rien n'est codé**.
Pilotes demandés par le PO : José Bové, Olivier Besancenot, Sylvain Durif, Arlette Laguiller, Jean-François Copé, Robert Hue, Christiane Taubira. Le jeu passerait de 30 à **37 pilotes**.

**À lire avant tout : Sylvain Durif présente un risque élevé** (§4). Recommandation : ne pas l'ajouter sans décision explicite du PO.

## 1. Règles communes

Celles de `docs/pilotes-2.md` §1 s'appliquent sans changement : budget de 12 points, Vitesse + Accélération ≤ 7, 90 caractères au plus par réplique, avance estimée `e × durée + 0,043 × e²` avec `e = 28 × (mult − 1)`, plafond de 56 m par minute.

- **Citation** : texte de la source, entre guillemets, graphie conservée. **Blague de jeu** : inventée, en italique, jamais entre guillemets.
- **Niveaux** : « vérifié » (au moins une source lue ce jour), « pressenti » (connaissance générale ou source unique fragile), « incertain ».
- **Limite de la vérification** : les pages ont été lues par un outil d'extraction automatique, pas dans un navigateur. **Chaque citation doit être relue à sa source avant d'être enregistrée** (mot, ponctuation, contexte).
- **Couleurs** : propositions, aucune charte officielle vérifiée. **Apparences** : toutes à contrôler sur photo.
- **Interdits pour les sept** : santé, vie privée, famille, origines, couleur de peau, religion, affaires judiciaires, logos et marques.
- Constantes proposées : `src/items/itemTuning.ts`. Les noms de constantes et les réglages sont à fixer par le game designer.

---

## 2. José Bové

| Champ | Valeur |
|---|---|
| `id` / nom | `bove` / José Bové |
| Candidature | 2007, 1,32 % (vérifié, [Wikipédia](https://fr.wikipedia.org/wiki/Jos%C3%A9_Bov%C3%A9)). Député européen 2009-2019 (vérifié, même page). Pas sur la liste des candidats 2027 du 18/12/2026 |
| `status` / `group` | Ancien candidat (2007) / `ancien` |
| `camp` | `gauche` |
| Parti | Candidature altermondialiste de 2007, puis Europe Écologie. Vert olive et paille |
| Couleurs | body `#8A8F2A`, accent `#E9CF7A` paille, driver `#5A4632` |
| Stats | **2 / 4 / 2 / 4**, lourd. Démarre bien, se bouscule mal, tourne large |
| `kartShape` | `gros` |

**Pouvoir : Transhumance** (`icon` : `sheep`)
- En jeu : « Un troupeau traverse la piste devant toi pendant 6 s : on le contourne ou on ralentit. »
- Ligne courte : `Transhumance — des moutons traversent devant`
- Proposition : 5 moutons à 25 m devant, en va-et-vient sur la largeur. Contact : vitesse max ×0,6 pendant 0,8 s, sans culbute, une fois par kart. Toujours un passage libre. Bové est soumis à la même règle. Recharge 28 s.
- Nouveauté : obstacle **mobile** posé devant (aucun des 30 pouvoirs ne le fait). Le mouton de Lassalle n'est qu'un décor de kart : prévoir des moutons de forme différente, à tête claire.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Il se passe quelque chose. » (Q1) | *On sort le troupeau !* |
| Pouvoir | — | *Transhumance ! Laissez passer les brebis !* |
| Dépassement | « J’ai le sentiment que c’est réussi. » (Q2) | *Par les prés, ça passe !* |
| Touche un rival | « Le mouvement n’a plus de boussole. » (Q3) | *Attention, ça bêle !* |
| Touché | « Oui, épuisé, mais je suis heureux. » (Q4) | *Ma botte de foin !* |
| Victoire | « Pour moi les choses sont simples et claires. » (Q5) | *Premier, et sans engrais !* |

Sources :
- Q1, Q2, Q3, Q5 : entretien au [blog politique de France 3 Midi-Pyrénées](https://france3-regions.blog.franceinfo.fr/midi-pyrenees-politiques-france3/2015/09/20/linterview-du-dimanche-jose-bove-il-se-passe-quelque-chose-je-le-ressens.html), 20 septembre 2015, sur les régionales et son parti écologiste.
- Q4 : [Politis](https://www.politis.fr/articles/2007/03/jose-bove-mes-trois-revolutions-659/), 22 mars 2007, pendant la campagne présidentielle.
- Q6, en réserve : « Si l'on ne construit pas un monde de partage des richesses, c'est un monde de conflits multilatéraux qui nous attend. » (L'Express, 15 novembre 2001, via [Wikiquote](https://fr.wikiquote.org/wiki/Jos%C3%A9_Bov%C3%A9)). Trop longue pour une réplique (plus de 90 caractères).

`catchphrase` : Pour moi les choses sont simples et claires.

**Dessin** (pressenti ; la moustache est notée dans `docs/research-ecologistes.md`)
- **Grande moustache tombante** : le trait principal. Cheveux courts châtain grisonnant. Pull ou veste de travail.
- Pipe : **ne pas la dessiner** (jeu joué par des enfants).
- Kart : **charrette à foin** (bottes rondes à l'arrière). Pas de tracteur, pris par Bayrou. De loin : les bottes et la moustache. Parachute : toile à carreaux.

**Voix** : médium-grave, posée, chaleureuse. `pitch` 0.85, `rate` 0.95. Aucun accent imité.

**Duo Relais** : avec Taubira, « La Moustache et la Plume ».

**À éviter** : l'enseigne de Millau (ne pas la nommer ni la suggérer), tout démontage, fauchage, procès ou prison, les OGM détruits, les accusations personnelles. Aucun menu, hamburger ou restaurant à l'image.

---

## 3. Olivier Besancenot

| Champ | Valeur |
|---|---|
| `id` / nom | `besancenot` / Olivier Besancenot |
| Candidature | 2002 (4,25 %) et 2007 (environ 4,1 %). 2002 : vérifié ([résultats relayés par maire-info](https://maire-info.com/les-resultats-officiels-annonces-par-le-conseil-constitutionnel-article2-1774)) ; score 2007 à recontrôler. Pas candidat 2027 : son parti, le NPA, ne présente personne ([LCP](https://lcp.fr/actualites/presidentielle-2027-philippe-poutou-renonce-a-se-presenter-et-se-range-derriere-jean-luc)) |
| `status` / `group` | Ancien candidat (2002, 2007) / `ancien` |
| `camp` | `gauche` |
| Parti | LCR puis NPA. Rouge, avec carrosserie claire pour le distinguer de Roussel, Arthaud et Poutou |
| Couleurs | body `#F2EFE8`, accent `#D7263D` rouge, driver `#C0392B` |
| Stats | **2 / 5 / 4 / 1**, léger. Sprinteur de quartier |
| `kartShape` | `fin` |

**Pouvoir : Tournée du facteur** (`icon` : `envelope`)
- En jeu : « Tu reçois aussitôt un objet. Déjà servi ? Petit boost. »
- Ligne courte : `Tournée du facteur — un objet t'est livré`
- Proposition : objet tiré comme si Besancenot était deux places plus loin, jamais Censure, Fusée ni Immunité. Si la case est pleine : boost 0,8 s ×1,3. Recharge 30 s.
- Nouveauté : aucun pouvoir ne donne d'objet.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Notre campagne commence aujourd’hui. » (Q1) | *La tournée commence !* |
| Pouvoir | — | *Tournée du facteur ! Un colis pour moi !* |
| Dépassement | « Alors oui, nous sommes motivés pour défendre ce projet et cette politique. » (Q2) | *Pardon, j'ai du courrier !* |
| Touche un rival | « Notre politique, c’est une autre répartition des richesses. » (Q3) | *Vous avez un recommandé !* |
| Touché | « Oui, la période est grave et inquiétante. » (Q4) | *Colis fragile, voyons !* |
| Victoire | « nos vies valent toujours plus que leurs profits. » (Q5, coupée au début) | *Livré dans les temps !* |

Sources :
- Q1, Q2, Q3 : [conférence de presse du 24 juin 2001](https://www.marxists.org/francais/4int/doc_uc/2001/07/lcr2002-4.htm), candidature à la présidentielle de 2002.
- Q4 : [Politis](https://www.politis.fr/articles/2023/08/olivier-besancenot-lextreme-droite-nhesite-jamais-sur-la-marche-a-suivre/), 30 août 2023.
- Q5 : [Politis](https://www.politis.fr/articles/2007/03/olivier-besancenot-lindependance-peut-etre-payante-714/), 29 mars 2007 : « Donc, cinq ans après, nos vies valent toujours plus que leurs profits. »
- Q6, en réserve : « Aujourd’hui, trouver un emploi ne protège pas de la pauvreté. » (24 juin 2001, même page que Q1). « Quitté La Poste, non. » (30 août 2023) : écartée, elle nomme une entreprise.

`catchphrase` : Notre campagne commence aujourd’hui.

**Dessin** (pressenti) : visage juvénile, cheveux bruns très courts, sweat ou pull simple, sans cravate. Kart : **triporteur de courrier**, caisse rouge pleine d'enveloppes, **sans le jaune postal ni logo**. De loin : la pile d'enveloppes. Parachute : enveloppe géante.

**Voix** : médium, vive, enthousiaste. `pitch` 1.1, `rate` 1.15.

**Duo Relais** : avec Laguiller, « Les Camarades ».

**À éviter** : le nom et les couleurs de La Poste, les procédures et incidents le visant, ses revenus, sa famille. Attention au doublon avec Poutou (même famille politique, déjà dans le jeu) : garder kart, couleur et pouvoir très différents. `docs/research-pilotes-2.md` l'avait écarté pour cette raison.

---

## 4. Sylvain Durif

### 4.1 Vérification de la candidature et risques

**Vérifié** : il a annoncé sa candidature à la présidentielle de 2027 dans une vidéo du 23 août 2026 ([Wikipédia](https://fr.wikipedia.org/wiki/Sylvain_Durif), [Cultinfos](https://cultinfos.com/buzz/1656902-presidentielle-2027-christ-cosmique-de-bugarach-annonce-candidature-ecarte-un-revers-de-main-francis-lalanne-dieudonne)). Il figure parmi les 37 candidats déclarés recensés par [franceinfo au 18/12/2026](https://www.franceinfo.fr/elections/presidentielle/portraits-qui-sont-les-candidats-declares-a-l-election-presidentielle-de-2027_8208032.html). Ses parrainages ne sont pas connus.

**Risques, à soumettre au PO**
1. **Contenus haineux (critique).** Il a pris la parole le 18 novembre 2026 à une réunion à Montauban à laquelle participait Dieudonné (vérifié : [Wikipédia](https://fr.wikipedia.org/wiki/Sylvain_Durif), [France 3](https://france3-regions.franceinfo.fr/occitanie/tarn-et-garonne/montauban/presidentielle-2027-francis-lalanne-invite-dieudonne-la-ville-de-montauban-lui-retire-la-salle-pour-sa-reunion-publique-3450747.html)). Son programme comporterait l'interdiction de l'homosexualité (**source unique**, [Zinfos974](https://www.zinfos974.com/il-se-prend-pour-le-christ-cosmique-et-veut-interdire-le-wi-fi-qui-est-sylvain-durif-candidat-lunaire-a-la-presidentielle-2027/) : incertain).
2. **Complotisme (élevé)** : propos sur des « reptiliens » et sur les attentats du 13 novembre 2015 (Wikipédia).
3. **Moquerie sur la santé mentale (élevé)** : le public le connaît surtout par des vidéos moquées. Un kart « tendre » peut quand même être reçu comme une moquerie, ou comme une promotion.
4. **Religion** : ses titres autoproclamés sont religieux. Ils sont interdits dans le jeu.
5. **Actualité mouvante** : campagne en cours, à revérifier avant chaque version.

La fiche ci-dessous ne sert que si le PO accepte ces risques.

### 4.2 Fiche

| Champ | Valeur |
|---|---|
| `id` / nom | `durif` / Sylvain Durif |
| Candidature | Candidat déclaré 2027 (voir ci-dessus). En 2017, annonce sans parrainages suffisants |
| `status` / `group` | Candidat déclaré (sans étiquette) / `candidat` |
| `camp` | `sans-boussole` |
| Parti | Aucun. Violet nuit et or |
| Couleurs | body `#3D2A6D`, accent `#F2C94C`, driver `#F4F1E8` |
| Stats | **4 / 1 / 5 / 2**, léger. Lent à lancer, plane dans les courbes |
| `kartShape` | `long` |

**Pouvoir : Vague de paix** (`icon` : `peaceWave`)
- En jeu : « Trêve de 4 s : autour de toi, plus aucun objet ni pouvoir ne part. »
- Ligne courte : `Vague de paix — trêve des objets autour de toi`
- Proposition : karts à moins de 15 m, **lui compris**. Objets et pouvoirs bloqués (ni perdus ni consommés). Ceux déjà lancés continuent. Recharge 28 s.
- Nouveauté : aucun pouvoir n'interdit de tirer.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Oui. Sinon, je ne serais pas là, pas là devant vous. » (Q1) | *Décollage en douceur.* |
| Pouvoir | « Si vous êtes en paix, vous allez dégager une vague de paix autour de vous. » (Q2) | *Vague de paix ! On pose les objets !* |
| Dépassement | « Donc, je pense que j'ai de fortes chances de gagner. » (Q3) | *Je passe en musique.* |
| Touche un rival | « On ne peut rien construire sur le mensonge. » (Q4) | *Une petite note de flûte !* |
| Touché | « Je suis très, très sérieux. » (Q5) | *Ma flûte !* |
| Victoire | « Je vous annonce à toutes et à tous ma candidature officielle et publique » (Q6) | *Bonne journée à tous !* |

Sources :
- Q1 à Q5 : émission Legend (Guillaume Pley), [transcription automatique Happyscribe](https://podcasts.happyscribe.com/fr/legend/sylvain-durif-il-se-presente-comme-le-christ-cosmique-et-veut-devenir-president-de-la-republique), diffusion fin 2026 (**date exacte non vérifiée**). Seuls les 100 000 premiers caractères ont été lus. **À réécouter avant tout usage** : une transcription automatique n'est pas une preuve mot pour mot. Q2 fait 76 caractères.
- Q6 : vidéo du 23 août 2026, citée par [Cultinfos](https://cultinfos.com/buzz/1656902-presidentielle-2027-christ-cosmique-de-bugarach-annonce-candidature-ecarte-un-revers-de-main-francis-lalanne-dieudonne).

`catchphrase` : laisser vide tant que l'audio n'est pas réécouté.

**Dessin** : apparence **non vérifiée**, à relever sur ses vidéos publiques. Kart : **flûte de pan roulante** (l'instrument qu'il tenait en 2012 à Bugarach, vérifié : [Le Tribunal du Net](https://www.letribunaldunet.fr/videos/sylvain-durif-christ-cosmique-militant-presidentielle-2027.html)), tubes dorés en échappement, étoiles. Pas de soucoupe, pas de voiture de marque. Parachute : ciel étoilé.

**Voix** : calme, lente, douce. `pitch` 1.0, `rate` 0.85. Jamais de voix « illuminée ».

**Duo Relais** : aucun conseillé (voir §9.3).

**À éviter** : santé mentale, tous les titres religieux, extraterrestres et reptiliens, complots, soins et guérison, argent et revenus, Bugarach comme « fin du monde » moquée, programme, Dieudonné et Lalanne.

---

## 5. Arlette Laguiller

| Champ | Valeur |
|---|---|
| `id` / nom | `laguiller` / Arlette Laguiller |
| Candidatures | 1974 (2,33 %), 1981 (2,30 %), 1988 (1,99 %), 1995 (5,30 %), 2002 (5,72 %), 2007 (1,33 %). Vérifié, [Wikipédia](https://fr.wikipedia.org/wiki/Arlette_Laguiller). Retirée pour l'essentiel du débat public ; pas candidate 2027 |
| `status` / `group` | Ancienne candidate (6 fois, 1974-2007) / `ancien` |
| `camp` | `gauche` |
| Parti | Lutte ouvrière. Rouge vif, accent noir pour la distinguer d'Arthaud |
| Couleurs | body `#E03127`, accent `#1E1E1E`, driver `#B8C4D0` |
| Stats | **2 / 3 / 5 / 2**, léger. Ligne parfaite, pointe modeste |
| `kartShape` | `standard` |

**Pouvoir : Tous ensemble** (`icon` : `tow`)
- En jeu : « Un lien te tire vers le kart de devant pendant 3 s. »
- Ligne courte : `Tous ensemble — le kart devant te remorque`
- Proposition : cible à 40 m au plus. Vitesse max ×1,25 tant qu'elle est devant à plus de 4 m ; fin dès le contact. La cible n'est pas freinée. Sans cible : boost 0,8 s ×1,3. Recharge 26 s.
- Nouveauté : remorquage. Aucun pouvoir ne s'accroche à un rival.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Travailleuses, travailleurs, » (Q1) | *On démarre tous ensemble !* |
| Pouvoir | — | *Tous ensemble ! Emmène-moi, camarade !* |
| Dépassement | « Tout a passé très très vite ! » (Q2) | *Je ne change pas de ligne !* |
| Touche un rival | « Eh bien oui, c'est ce pouvoir-là qu'il faut ôter au patronat ! » (Q3) | *Tract en pleine visière !* |
| Touché | « Ce n'est pas négociable. » (Q4) | *Je repars, même discours !* |
| Victoire | « On nous dit que nous vivons en démocratie. » (Q5) | *Première, et au programme !* |

Sources :
- Q1, Q3, Q5 : [discours au Zénith, Paris, 6 juin 1999](https://www.lutte-ouvriere.org/mensuel/article/documents-archives-la-revue-lutte-de-classe-serie-actuelle-1993-texte-du-discours-d-arlette-919.html).
- Q2 : [franceinfo, « Le monde d'Élodie »](https://www.franceinfo.fr/replay-radio/le-monde-d-elodie/arlette-laguiller-desormais-en-retrait-mais-avec-les-idees-trotskistes-communistes-revolutionnaires-bien-chevillees-au-corps_4091145.html), 15 septembre 2020, sur sa vie militante.
- Q4 : [débat à la fête de Lutte ouvrière, 3 juin 2001](https://www.marxists.org/francais/4int/doc_uc/2001/07/lcr2002-7.htm), sur les alliances.
- Q6, en réserve, même source : « Pourquoi donc changerions-nous de politique ? »
- Q7, en réserve, discours de 1999 : « Voilà la cause du chômage. »

`catchphrase` : Travailleuses, travailleurs,

**Dessin** (pressenti) : cheveux courts, visage souriant, veste simple. Kart : **ronéo roulante** (machine à tracts, rouleau à l'avant, feuilles qui volent). De loin : le rouleau et les feuilles. Parachute : grand tract sans texte.

**Voix** : femme, médium, claire, débit de tribune régulier. `pitch` 1.05, `rate` 1.0.

**Duo Relais** : avec Besancenot, « Les Camarades ».

**À éviter** : âge, ancien métier en banque tourné en dérision, vie privée, imitations des marionnettes, chanson qui porte son nom (droits d'auteur).

---

## 6. Jean-François Copé

| Champ | Valeur |
|---|---|
| `id` / nom | `cope` / Jean-François Copé |
| Candidature | **Jamais candidat à la présidentielle.** Candidat à la primaire de la droite de 2016 ([France 24](https://www.france24.com/fr/20160215-republicains-jean-francois-cope-sixieme-candidat-primaire-sarkozy-juppe), vérifié). Pas candidat 2027 ; en mai 2026 il jugeait Édouard Philippe le mieux placé ([LCP](https://lcp.fr/actualites/2027-jean-francois-cope-plaide-pour-une-droite-a-la-fois-decomplexee-et-etanche-au)) |
| `status` / `group` | Maire de Meaux (LR), ancien ministre / `ancien` |
| `camp` | `droite` |
| Parti | LR (ex-UMP). Bleu roi et ivoire |
| Couleurs | body `#2457C5`, accent `#F5E6B8`, driver `#1C2238` |
| Stats | **4 / 3 / 3 / 2**, léger |
| `kartShape` | `standard` |

**Pouvoir : Décomplexé** (`icon` : `driftSparks`)
- En jeu : « Pendant 5 s, tes mini-turbos chargent deux fois plus vite. »
- Ligne courte : `Décomplexé — mini-turbos deux fois plus rapides`
- Proposition : charge de drift ×2 pendant 5 s. Aucun effet sur les rivaux. Recharge 26 s. Plafond de 56 m par minute à vérifier par simulation.
- Nouveauté : aucun pouvoir n'agit sur le drift.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « La reconquête commence aujourd'hui » (Q1, voir réserve) | *Sans aucun complexe, on y va !* |
| Pouvoir | — | *Décomplexé ! Je drifte comme je veux !* |
| Dépassement | « je crois bien plus à l'incitation à l'achat de véhicules propres » (Q2) | *Passage à droite, évidemment !* |
| Touche un rival | _(retirée à la relecture : non confirmée)_ | *Sans rancune !* |
| Touché | « Personne n'a de solution miracle » (Q4) | *Bon, on recompte.* |
| Victoire | « Personne n’a vu venir Emmanuel Macron. » (Q5, voir réserve) | *Meaux sur la première marche !* |

Sources :
- Q1 : discours à Châteaurenard, 26 août 2012 ([La Libre](https://www.lalibre.be/international/2012/08/26/cope-candidat-a-la-presidence-de-lump-et-a-lelysee-AYJMK26W2NDPZIK277C7YKSZMU/)). **Réserve** : c'est la campagne interne de 2012, sujet sensible. Recommandation : ne pas la retenir.
- Q2 : Assemblée nationale, 2 octobre 2007, Grenelle de l'environnement ([Wikiquote](https://fr.wikiquote.org/wiki/Jean-Fran%C3%A7ois_Cop%C3%A9)).
- Q3 : France 2, 1er octobre 2003, sur croissance et popularité (même page Wikiquote).
- Q4 : LCP, « Lundi c'est politique », 11 mai 2026 ([LCP](https://lcp.fr/actualites/2027-jean-francois-cope-plaide-pour-une-droite-a-la-fois-decomplexee-et-etanche-au)).
- Q5 : [Public Sénat](https://www.publicsenat.fr/actualites/politique/macron-un-president-de-droite-qu-on-n-attendait-pas-se-felicite-jean-francois-cope), 7 mai 2018. **Réserve** : une réplique sur Macron en écran de victoire est étrange ; à réserver à un dépassement de Macron, ou à écarter.
- Q6, en réserve : « un euro dépensé, un euro économisé » (LCP, 11 mai 2026).
- Écartée : « Je serai candidat à cette élection » (2016), elle ferait croire à une candidature actuelle.

Cinq citations sont proposables sans Q1. `catchphrase` : Personne n'a de solution miracle

**Dessin** (pressenti) : cheveux courts et front dégagé, sourire assuré, costume bleu, chemise blanche. Kart : **roue de brie de Meaux** (grande meule blanche couchée sur quatre roues, sans étiquette ni marque). De loin : la meule avec sa part découpée. Parachute : nappe à carreaux.

**Angle léger proposé** : le maire de Meaux et son brie, plus la « droite décomplexée », formule qu'il revendique (titre de son livre de 2012). **Le pain au chocolat est à laisser de côté** : la polémique de 2012 touche à la religion. La blague sur son prix (2016) est plus légère mais rappelle la première : déconseillée.

**Voix** : médium, assurée. `pitch` 1.0, `rate` 1.08.

**Duo Relais** : avec Hue, « Le Grand Écart ».

**À éviter** : pain au chocolat, élection interne de l'UMP de 2012, toute affaire judiciaire ou financière, immigration, origines, religion. À la différence du Fromage de Roussel, le brie n'est qu'un kart, sans flaque.

---

## 7. Robert Hue

| Champ | Valeur |
|---|---|
| `id` / nom | `hue` / Robert Hue |
| Candidatures | 1995 (8,64 %) et 2002 (3,37 %). Vérifié, [Wikipédia](https://fr.wikipedia.org/wiki/Robert_Hue). Retrait de la vie politique annoncé en 2017 (même page) ; pas candidat 2027 |
| `status` / `group` | Ancien candidat (1995, 2002) / `ancien` |
| `camp` | `gauche` (candidatures au nom du PCF). Il a soutenu Macron en 2017 : `sans-boussole` se défendrait |
| Parti | PCF à ses candidatures. Rouge brique et blanc |
| Couleurs | body `#A8322D`, accent `#FFD9A0`, driver `#46424F` |
| Stats | **3 / 1 / 4 / 4**, lourd |
| `kartShape` | `gros` |

**Pouvoir : La Mutation** (`icon` : `butterfly`)
- En jeu : « Pendant 6 s, ton kart prend les qualités de celui qui te précède. »
- Ligne courte : `La Mutation — copie le kart devant pendant 6 s`
- Proposition : copie vitesse, accélération, maniabilité et poids du kart classé juste devant ; en tête, copie le 2e. Ajoute un boost 0,5 s ×1,3. La vitesse en cours n'est pas coupée. Recharge 28 s. Le mécanisme `setStats` prévu pour le Relais (`docs/mode-relais.md` §11) peut servir.
- Nouveauté : aucun pouvoir ne copie les stats.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « C'est un choix raisonnable, c'est un choix sérieux. » (Q1) | *Allez, les amis !* |
| Pouvoir | « le Parti communiste a changé, il change et il va encore changer » (Q2) | *Mutation ! Je change de kart en roulant !* |
| Dépassement | _(retirée à la relecture : contexte)_ | *Je passe, tranquillement.* |
| Touche un rival | « Il ne faut pas tomber dans ce piège. » (Q4) | *Un coup de mutation !* |
| Touché | « Je n'ai pas d'opinion. » (Q5) | *J'ai déjà muté pire.* |
| Victoire | « Je suis communiste autrement. » (Q6) | *Une victoire nouvelle formule !* |

Sources :
- Q1 : [Public Sénat](https://www.publicsenat.fr/actualites/politique/soutien-a-macron-c-est-un-choix-raisonnable-selon-robert-hue-57150), 13 mars 2017, à propos de son soutien à Macron.
- Q2 : formule répétée dans ses meetings de 1995, rapportée par la [Fondation Jean-Jaurès](https://www.jean-jaures.org/publication/la-gauche-et-les-elections-de-1995-derriere-lechec-lamorce-dun-nouvel-elan/) (jour non précisé).
- Q3, Q5 : [entretien au WSWS](https://www.wsws.org/francais/News/2002/juin02/15juin02_entrevueHue.shtml), juin 2002, législatives. Site militant critique envers lui ; Q5 est tirée d'une question difficile. **À relire pour le contexte.**
- Q4, Q6 : [Public Sénat, repris par son mouvement](https://www.md-progressistes.fr/robert-hue-invite-de-public-senat-il-faut-laisser-a-sarkozy-linitiative-de-la-politique-spectacle/), 16 novembre 2009.

`catchphrase` : Je suis communiste autrement.

**Dessin** (pressenti) : **barbe** courte et bien taillée, cheveux gris-brun, lunettes éventuelles, costume sombre, col ouvert. Kart : **chenille-papillon** : bus rond rouge dont deux ailes se déploient pendant le pouvoir. De loin : les ailes repliées. Parachute : deux ailes.

**Voix** : médium-grave, ronde, bonhomme. `pitch` 0.85, `rate` 0.95.

**Duo Relais** : avec Copé, « Le Grand Écart ».

**À éviter** : physique et poids, procédures judiciaires, financement du parti, URSS et ses crimes, santé, famille.

---

## 8. Christiane Taubira

| Champ | Valeur |
|---|---|
| `id` / nom | `taubira` / Christiane Taubira |
| Candidatures | 2002 (2,32 %). En 2022, annonce le 15 janvier, victoire à la Primaire populaire, retrait le 2 mars faute de parrainages. Ministre de la Justice 2012-2016. Vérifié, [Wikipédia](https://fr.wikipedia.org/wiki/Christiane_Taubira). Pas sur la liste des candidats 2027 |
| `status` / `group` | Ancienne ministre de la Justice, candidate en 2002 / `ancien` |
| `camp` | `gauche` |
| Parti | Candidature PRG en 2002, mouvement citoyen en 2022. Indigo et or |
| Couleurs | body `#283A8F` indigo, accent `#E8B93B` or, driver `#7B2D5E` prune |
| Stats | **5 / 1 / 4 / 2**, léger. Longue à lancer, magistrale une fois partie |
| `kartShape` | `long` |

**Pouvoir : Tenir bon** (`icon` : `quill`)
- En jeu : « Pendant 6 s, les coups reçus durent trois fois moins longtemps. »
- Ligne courte : `Tenir bon — les coups durent 3 fois moins`
- Proposition : culbutes, glissades et ralentissements divisés par 3, sauf la Motion de Censure. Départ avec un boost 0,8 s ×1,3. Recharge 28 s.
- Nouveauté : ni bouclier ni intouchabilité, elle encaisse et repart.

| Moment | Vraie citation | Blague de jeu |
|---|---|---|
| Départ | « Il y a une urgence. » (Q1) | *Prenons la route.* |
| Pouvoir | « Parfois résister c'est rester, parfois résister c'est partir. » (Q2) | *Tenir bon ! Rien ne m'arrêtera longtemps.* |
| Dépassement | « L’urgent, ce n’est pas la gauche, ce sont les gens. » (Q3) | *Permettez que je passe.* |
| Touche un rival | _(retirée à la relecture : sujet interdit)_ | *Argument imparable.* |
| Touché | « Je ne suis encartée dans aucun parti. » (Q5) | *Je reprends mon propos.* |
| Victoire | « les partis restent nécessaires et même indispensables à la démocratie » (Q6, coupée au début) | *Une belle arrivée, et sans notes.* |

Sources :
- Q1, Q3, Q5 : [entretien à têtu·](https://tetu.com/2022/03/01/politique-election-presidentielle-2022-interview-ex-candidate-christiane-taubira-gauche/), 1er mars 2022.
- Q2 : « Parfois résister c'est rester, parfois résister c'est partir. », message public du 27/01/2016, jour de sa démission ([La Libre](https://www.lalibre.be/international/2016/01/27/france-la-ministre-de-la-justice-christiane-taubira-demissionne-JJXSGZSOEFHMTJVY4L5POGRPWY/), [Aleteia](https://fr.aleteia.org/2016/01/27/et-christiane-taubira-sen-alla/)). Phrase entière obligatoire : coupée, elle dit le contraire.
- Q4 : réponse à un député, Assemblée nationale, 19 décembre 2012, via la même page Wikiquote.
- Q6 : [Public Sénat](https://www.publicsenat.fr/actualites/politique/presidentielle-christiane-taubira-annonce-qu-elle-retire-sa-candidature-196538), 2 mars 2022, annonce du retrait.

`catchphrase` : Parfois résister c'est rester, parfois résister c'est partir.

**Dessin** : **aucune caricature physique.** Mêmes proportions et même style que les autres, aucun trait grossi. Coiffure et lunettes éventuelles relevées fidèlement sur photo, tenue élégante à couleurs franches. Validation visuelle par le PO avant publication. Kart : **grande plume sur roues** : fuselage en livre ouvert, plume d'écriture en aileron, encrier. De loin : la plume dorée. Parachute : page géante sans texte.

**Voix** : femme, médium, ample et posée. `pitch` 0.95, `rate` 0.9. Aucun accent imité.

**Duo Relais** : avec Bové, « La Moustache et la Plume ».

**À éviter** : tout trait physique, origine, couleur de peau, région, animaux à proximité d'elle (objets, moutons en décor de duo compris : **ne pas déclencher « Transhumance » comme gag de duo**), insultes racistes même pour les dénoncer, mariage pour tous et religion, lois et affaires de justice. **Les vers d'autres auteurs qu'elle cite ne sont pas reproduits.** En ligne, prévoir la modération : ce pilote a été visé par des attaques racistes.

---

# Synthèse

## 9. Tableaux

### 9.1 Récapitulatif

| Pilote | V/A/M/P | Cat. | Camp | 2027 | Pouvoir | Recharge | Kart | Citations proposables |
|---|---|---|---|---|---|---|---|---|
| Bové | 2/4/2/4 | lourd | gauche | non | Transhumance | 28 s | charrette à foin | 5 répliques + 1 longue |
| Besancenot | 2/5/4/1 | léger | gauche | non | Tournée du facteur | 30 s | triporteur | 6 |
| Durif | 4/1/5/2 | léger | sans boussole | **oui** | Vague de paix | 28 s | flûte de pan | 6, à réécouter |
| Laguiller | 2/3/5/2 | léger | gauche | non | Tous ensemble | 26 s | ronéo | 7 |
| Copé | 4/3/3/2 | léger | droite | non | Décomplexé | 26 s | brie de Meaux | 5 (+1 déconseillée) |
| Hue | 3/1/4/4 | lourd | gauche | non | La Mutation | 28 s | chenille-papillon | 6 |
| Taubira | 5/1/4/2 | léger | gauche | non | Tenir bon | 28 s | plume | 6 |

- Les sept profils de stats ne sont utilisés par aucun des 30 pilotes (contrôlé sur `characters.ts`).
- Camps à 37 : gauche 15, droite 10, sans boussole 12. Le mode Coalitions reste jouable (aucun effectif codé en dur).
- Pouvoirs : aucun des sept effets ne figure parmi les 30 pouvoirs ni les objets de DESIGN §5. Équilibre **non simulé**.

### 9.2 Deux menus

Candidats 2027 : liste [franceinfo au 18/12/2026](https://www.franceinfo.fr/elections/presidentielle/portraits-qui-sont-les-candidats-declares-a-l-election-presidentielle-de-2027_8208032.html) (37 candidats). Absent de cette liste = « non recensé », à revérifier avant chaque version.

**Menu « Principaux » (23)**

| Sous-groupe | Pilotes |
|---|---|
| Candidats 2027 (14) | Le Pen, Philippe, Attal, Retailleau, Lisnard, Mélenchon, Glucksmann, Roussel, Zemmour, Villepin, Arthaud, Riner, Lassalle, Dupont-Aignan |
| Figures marquantes (9) | Macron, Bardella, Hollande, Sarkozy, Royal, Bayrou, Laguiller, Besancenot, Taubira |

**Menu « Bonus » (14)** : Merkel, Merz, Washington, Poutou, Boutin, Cheminade, Pécresse, Hamon, Tondelier, Joly, Bové, Copé, Hue, Durif.

La répartition des « figures marquantes » est un jugement éditorial, à valider par le PO.

**Écarts avec `characters.ts` (à corriger, hors de ce document)**
- **Lassalle** et **Dupont-Aignan** sont candidats déclarés 2027, mais rangés en `ancien` avec le statut « Ancien candidat ».
- **Bardella** est en `group: 'candidat'`, alors que la candidate du RN est Le Pen.
- Candidatures retirées confirmées : Royal (juillet 2026), Tondelier (13 décembre 2026). Poutou a renoncé ([LCP](https://lcp.fr/actualites/presidentielle-2027-philippe-poutou-renonce-a-se-presenter-et-se-range-derriere-jean-luc)).
- Hollande : non déclaré au 18/12, mais sa décision est évoquée dans la presse (incertain, à surveiller). Cheminade, Bayrou : non recensés.

### 9.3 Mode Relais

`relaisDuos.ts` contient 15 duos pour 30 pilotes. À 37, le compte est impair.
- **Si Durif est écarté (recommandé)** : 36 pilotes, 18 duos. Trois duos à ajouter : « Les Camarades » (Laguiller, Besancenot), « La Moustache et la Plume » (Bové, Taubira), « Le Grand Écart » (Hue, Copé). La note de Taubira sur le gag animal s'applique.
- **S'il est gardé** : prévoir un pilote sans duo ou un duo tournant ; règle à écrire.
- À mettre à jour : `docs/mode-relais.md` §6 et critère 1 du §10 (« 15 duos, 30 pilotes »).

### 9.4 Avant de coder

- `NET_PROTOCOL_VERSION` + 1 (consigne en tête de `characters.ts`).
- Étendre le test des citations à ce document.
- Noms réservés : « hue » et « cope » sont des mots courants, mot entier seulement.
- Écran de choix : les deux menus doivent tenir en 1280×720 sans défilement.

## 10. À trancher par le PO

1. **Durif** : l'ajouter malgré les risques du §4.1 ? Recommandation : non.
2. **Deux menus** : valider la liste des 9 figures marquantes.
3. **Hue** : camp `gauche` (proposé) ou `sans-boussole`.
4. **Copé** : kart brie de Meaux, sans pain au chocolat.
5. Lassalle, Dupont-Aignan et Bardella : corriger `group` et `status`.

## 11. Relecture des citations (2026-12-23)

29 citations relues à la source : 25 confirmées, 1 corrigée (Taubira, phrase entière), 3 retirées (Hue « Ça, je peux vous l'assurer », Copé « loi éternelle », Taubira « igloo »). Une seule source secondaire pour Hue 1995.
