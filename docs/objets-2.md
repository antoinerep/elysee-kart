# Cinq nouveaux objets : Valise, Coup d'État, Révolution, Trahison, Fusion

Fiche de conception du 24 décembre 2026. **Proposition : rien n'est codé ni essayé en jeu.**

- **[V] Vérifié** : lu dans le code ou le `DESIGN.md` à jour.
- **[C] Calculé** : à la main, à partir de ces valeurs.
- **[S] Supposé** : choix ou estimation à confirmer en jouant.

Sans marque, une phrase est une règle proposée ici.

---

## 1. Résumé pour le PO

| Objet | Ce qui se passe | Fréquence | Effort | Ordre |
|---|---|---|---|---:|
| **Grosse Valise** | 2 chances sur 3 : boost ×1,6 pendant 5 s. 1 sur 3 : 5 s en cage | Environ 3 par course à 8 | Moyen (crée la cage) | 1 |
| **Révolution** | Le premier tiers passe 3 s en cage, sauf le lanceur | 1 course sur 10 | Faible, une fois la cage faite | 2 |
| **Coup d'État** | Le dernier échange sa place avec le premier | 1 course sur 8 | Moyen | 3 |
| **Trahison** (à l'écran : « Veste Retournée ») | On passe dans l'équipe d'en face, un bot fait le chemin inverse | 1 course de Coalitions sur 5 par joueur | Moyen | 4 |
| **Fusion** | On s'accroche 8 s au kart de devant : plus vite, objets en double | 1 course sur 10 | Fort | 5 |

Hors Coalitions, environ une course sur trois contient un des trois événements très rares [C, à partir de tirages supposés].

**À savoir avant de coder.** Le jeu s'interdit les objets « tribunal » et toute allusion judiciaire (`DESIGN.md` §1 [V]). La fiche de Sarkozy interdit nommément « prison », « argent » et « valise » (`docs/pilotes-2.md` [V]). Une cage qui tombe sur une vraie personnalité peut donc être mal lue. La partie 2.2 réduit ce risque sans le supprimer ; aucun avis juridique n'a été demandé.

---

## 2. Règles communes

### 2.1 La cage

Un seul mécanisme pour la Valise (5 s) et la Révolution (3 s).

| Étape | Règle |
|---|---|
| Avertissement | Une ombre ronde grandit sous le kart, qui roule encore : 0,6 s pour la Valise, 1,2 s pour la Révolution |
| Capture | La cage tombe avec un « boing ». Le kart s'arrête en 0,3 s |
| **Hors de la route** | Un drone soulève la cage 3 m au-dessus de la piste. **Le kart ne bloque personne** : ni choc, ni objet reçu, et on passe dessous. La hauteur est seulement visuelle : sa position de course ne bouge pas |
| Pendant | Gros compte à rebours. Tourner à gauche ou à droite balance la cage, sans raccourcir l'attente. Objet et pouvoir bloqués, mais conservés |
| Sortie | La cage s'ouvre en pétales. Le kart est reposé au même endroit, ramené sur la chaussée si besoin, face à la piste, à 60 % de sa vitesse maximale |
| Protection | 1,5 s sans choc ni objet subi, kart légèrement transparent, sans clignotement |
| Coût réel | Durée de la cage + environ 0,5 s de relance [C] |

- La durée est **la même pour tous** : ni le poids du pilote ni « Tenir bon » ne la changent.
- Aucune pièce perdue. Aucune charge de pouvoir pour le lanceur.
- Un kart sorti de cage ne peut pas y retourner pendant **20 s**. Une Révolution l'ignore donc.
- **En l'air ou en parachute** : la cage attend que le kart soit au sol et maîtrisé. S'il tombe ou se fait replacer entre-temps, elle est annulée : la chute suffit.
- Le jeu limite aujourd'hui toute perte de contrôle à 1,2 s [V]. La cage est une **exception demandée par le PO**, à écrire dans `DESIGN.md` §5.

### 2.2 Images et mots

| À faire | Interdit |
|---|---|
| Grande **cage à oiseaux dorée**, avec perchoir, balançoire et grosse poignée | Mur gris, uniforme rayé, menottes, juge, police, gyrophare |
| Mots à l'écran : « cage », « cage dorée » | Le mot « prison », en jeu comme dans les notes de version |
| Valise jaune trop pleine, billets multicolores à smiley | Euros ou dollars, enveloppe, pays, parti, financement, jeu de casino |
| Exactement la même scène pour chaque pilote | Réplique, bulle, voix ou texte propre à un pilote |

- Le **bracelet** de Marine Le Pen [V] est masqué pendant la cage : les deux images ensemble feraient une allusion directe.
- Aucune image de promotion ne montre un pilote réel en cage.
- Le pilote attend, bras croisés, un petit oiseau sur le volant. Il n'est ni triste ni humilié.
- **Solution de repli** si le PO juge la cage risquée : une grande cloche de service. Mêmes règles, autre modèle.

### 2.3 Les trois objets très rares : verrous

Pour Coup d'État, Révolution et Fusion. La Trahison a un verrou de fin plus strict (partie 6).

| Sujet | Règle |
|---|---|
| Début | Jamais tirés avant **30 s** de course, comme la Motion de Censure [V] |
| Nombre | **Un de chaque par course** au plus, y compris s'il est encore en main |
| Fin, tirage | Plus tirés quand il reste moins d'un **demi-tour** au premier |
| Fin, usage | Plus utilisables quand il lui reste moins d'un **quart de tour**, ou s'il est arrivé. L'objet en main devient alors un **Coalition Boost** |
| Même victime | Une personne visée par un Coup d'État ou une Révolution ne subit ni l'un ni l'autre une seconde fois dans la course |
| Peu de karts | Au moins 4 karts en course |
| Anti-triche | Tirage rare seulement après 100 m de progression depuis la boîte précédente : tourner autour d'une rangée ne sert à rien |
| Vague de paix | L'objet reste en main, comme les autres [V] |

### 2.4 Où ils existent

| Mode | Valise | Révolution | Coup d'État | Trahison | Fusion |
|---|:-:|:-:|:-:|:-:|:-:|
| Course simple, Grand Prix | Oui | Oui | Oui | – | Oui |
| Coalitions | Oui | Oui | Oui | **Oui** | Non en v1 |
| 2 joueurs, même écran | Oui | Oui | Oui | Oui | Oui |
| En ligne | Oui | Oui | Oui | Oui | **Non en v1** |
| Relais | Oui | Oui | Non | – | Non |
| Bataille, tutoriel | Non | Non | Non | – | Non |
| Contre-la-montre, Conjugaison | – | – | – | – | – |
| Circuit « Les Marches du pouvoir » | Non | Non | Non | Non | Non |

- Relais : le pilote dépend du numéro du tour [V] ; échanger les tours casserait cet ordre.
- Contre-la-montre et Conjugaison n'ont ni boîtes ni ces objets [V]. Rien à faire.
- Les Marches du pouvoir : une chute y fait refaire le tour. La liste d'objets y est déjà réduite ; ces cinq-là n'y entrent pas.
- La Tournée du facteur de Besancenot ne donne aucun des cinq.

---

## 3. Tirage

### 3.1 La Valise entre dans la table

Elle prend quelques points aux objets ordinaires. Chaque ligne totalise toujours 100. Les colonnes non citées ne changent pas.

| Objet (%) | 1er | 2e | 3e | 4e | 5e | 6e | 7e | 8e |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Grosse Valise** | **0** | **2** | **4** | **6** | **8** | **8** | **8** | **7** |
| Tract | 30 | 21 | 15 | 10 | 5 | 2 | 0 | 0 |
| Sondage Express | 20 | 21 | 18 | 13 | 8 | 4 | 2 | 0 |
| Promesse | 15 | 12 | 9 | 7 | 5 | 3 | 0 | 0 |
| Téléguidé | 0 | 12 | 16 | 18 | 17 | 14 | 8 | 2 |
| Coalition Boost | 0 | 7 | 12 | 17 | 17 | 15 | 11 | 8 |
| Triple Sondage | 0 | 0 | 5 | 8 | 12 | 14 | 13 | 9 |

- La Valise est un objet fort, **pas** un objet de rattrapage : elle n'est pas dopée quand on est loin.
- Le 8e distancé garde au moins 51 % de Fusée, Étoile ou Remaniement [C]. Le test actuel exige 50 % [V].

**À 12 karts**, la table est ramenée à 8 lignes par le code existant [V] :

| Place | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Valise (%) [C] | 0 | 1,3 | 2,5 | 3,8 | 5,1 | 6,4 | 7,6 | 8 | 8 | 8 | 7,6 | 7 |

### 3.2 Les très rares passent avant la table

Un petit tirage séparé a lieu d'abord. S'il échoue, on lit la table normale. Motif : le dopage de rattrapage et les retraits changent les poids réels ; ici, la chance affichée reste exacte.

| Objet | À 8 karts | À 12 karts |
|---|---|---|
| Coup d'État | 8e : **2,5 %** | 12e : **2,5 %** |
| Révolution | 5e à 8e : **0,5 %** | 8e à 12e : **0,4 %** |
| Fusion | 4e à 8e : **0,4 %** | 6e à 12e : **0,29 %** |
| Trahison | Humains, 2e à 8e : **6 %** | Sans objet : Coalitions toujours à 8 [V] |

Pour Révolution et Fusion, la règle est `2 % ÷ nombre de places concernées` : la fréquence par course ne dépend pas du nombre de karts.

### 3.3 Fréquences obtenues

Les circuits ont 3 à 5 rangées de boîtes par tour [V]. Hypothèse pour 3 tours et 3 rangées : **8 tirages par kart**, dont **5 dans la période autorisée** pour les rares [S].

| Événement | Calcul | Résultat [C] |
|---|---|---|
| Valise, 8 karts | 64 tirages × 5,4 % | 3,4 par course |
| Valise, 12 karts | 96 × 5,4 % | 5,2 par course |
| Un joueur finit en cage par sa Valise | 8 × 5,4 % × 1/3 | 1 course sur 7 |
| Coup d'État | 5 × 2,5 % | 1 course sur 8 |
| Révolution | 4 × 5 × 0,5 % | 1 course sur 10 |
| Fusion | 5 × 5 × 0,4 % | 1 course sur 10 |
| Trahison, un humain | 3,5 × 6 % | 1 course sur 5 |

En course d'un tour, les rares deviennent presque introuvables : c'est accepté. Sur les circuits à 4 ou 5 rangées, ils sont un peu plus fréquents.

---

## 4. Grosse Valise

**Identifiant** `valise`, famille boost. **Pictogramme** : valise jaune ouverte, un billet à smiley dépasse ; en dessous, trois pastilles : flèche, flèche, cage.

### Effet

| Étape | Règle |
|---|---|
| En main | Les **trois pastilles** restent affichées, avec « 2 chances sur 3 ». Le joueur connaît le risque avant d'appuyer |
| Appui | La valise s'ouvre au-dessus du kart pendant 0,6 s. Le kart roule normalement |
| **Gagné, 2/3** | Boost **×1,6 pendant 5 s**, hors-piste ignoré, pluie de billets à smiley |
| **Perdu, 1/3** | Cage de **5 s** (partie 2.1) |

- **Équilibre** [C] : le boost gagne environ 3 s, la cage en coûte 5,5. En moyenne : +0,2 s. C'est un vrai pari, jamais un piège.
- Pour comparer, le Remaniement du 8e donne ×1,56 pendant 3,2 s [V].
- Le boost ne rend **pas** intouchable : un coup l'arrête.
- **On peut refuser le pari** : prendre une autre boîte remplace la Valise par un nouveau tirage. Aucune touche en plus.
- **Jamais deux cages de suite** pour un même joueur dans une course. Après une cage, sa Valise suivante montre trois flèches et gagne à coup sûr. L'affichage dit toujours la vérité.
- Aucun lien avec les pièces du jeu, ni avec de l'argent réel.

### Qui voit quoi

| | Gagné | Perdu |
|---|---|---|
| Lanceur | « Jackpot de sourires ! » et traînée de billets | Compte à rebours et cage qui balance |
| Autres | Billets derrière le kart, décor sans effet | Cage en l'air, visible de loin. Aucun bandeau, sauf pour l'autre joueur du même écran |

### Cas difficiles

| Cas | Règle |
|---|---|
| Bouclier, Langue de Bois | Ne protègent pas : on se l'inflige soi-même. Ils ne sont pas consommés |
| Fusée ou Étoile en cours | L'appui est refusé et l'objet gardé : « Une chose à la fois ! » |
| Saut | Le boost part tout de suite ; la cage attend le sol |
| Parachute | La Valise s'arme et s'ouvre au poser, comme la Fusée [V] |
| Près de l'arrivée | Autorisée jusqu'au bout. Si la ligne est franchie pendant les 0,6 s, rien ne se passe |
| Coalitions | Chacun pour soi ; aucun allié touché |

### Bots

Même hasard que les joueurs. Dès la 3e place, ils l'ouvrent après leur délai habituel, au sol et hors boost. En 2e place, ils la gardent 9 s, puis l'ouvrent.

---

## 5. Révolution et Coup d'État

### 5.1 Révolution

**Identifiant** `revolution`, famille offensif de zone. **Pictogramme** : podium renversé sous une petite cage. Ni arme, ni guillotine, ni foule.

| Sujet | Règle |
|---|---|
| Cibles | Places 1 à N, avec N = nombre de karts ÷ 3, arrondi : **3 sur 8, 4 sur 12** |
| Moment du choix | À l'appui. Les cibles ne changent plus ensuite |
| **Lanceur dans le premier tiers** | **Épargné et non remplacé** : à 8, seuls deux karts vont en cage |
| Effet | Avertissement de 1,2 s, puis cage de **3 s** pour tous en même temps |
| Bouclier ou Langue de Bois actifs | Absorbent la cage et sont consommés, comme pour la Grève [V] |
| Fusée, Étoile, Remaniement, Photo sans moi | Épargnés |
| Kart arrivé | Ignoré, non remplacé |
| Aucune cible possible | L'appui est refusé, l'objet reste en main |
| Coalitions | Seuls les **adversaires** du premier tiers sont touchés. Aucun allié, aucun remplaçant |
| 2 joueurs | Le bandeau nomme toujours le lanceur, pour que l'autre comprenne |

**À l'écran** : le lanceur lit « Révolution : {n} en cage ! ». Les cibles voient l'ombre, puis le compte à rebours. Les autres ont un bandeau et voient les cages sur la minimap.

**Bots** : ils l'utilisent dès qu'au moins deux cibles sont possibles, sinon après 9 s. En 50cc, ils ne la tirent jamais.

### 5.2 Coup d'État

**Identifiant** `coupEtat`, famille offensif de zone. **Pictogramme** : fauteuil doré entre deux flèches qui se croisent. Ni arme, ni uniforme, ni char.

Le `DESIGN.md` avait écarté l'échange de place, car il cassait les portes anti-raccourci [V]. La solution : échanger **toute la progression**, pas seulement la position.

| Étape | Règle |
|---|---|
| Qui | Le dernier au moment du tirage. S'il a remonté avant d'appuyer, l'objet marche encore, sauf s'il est premier |
| Avertissement | 2 s : fauteuil doré au-dessus des deux karts, trois notes de fanfare |
| Cible | Le premier **à la fin** de l'avertissement |
| Attente | Les deux doivent être au sol, sur la route principale, sans cage ni replacement. Sinon, on attend 4 s au plus, puis l'objet revient en main |
| Échange | Fondu de 0,25 s, puis chacun apparaît à la place de l'autre |
| Protection | 2 s sans choc ni objet subi, pour les deux |
| **Consolation** | L'ancien premier reçoit une **Fusée Remontada**, qui remplace son objet |

| Échangé | Pas échangé |
|---|---|
| Position, vitesse, tour, prochaine porte, passage du départ, heure de début du tour | Pilote, objet du lanceur, pièces, jauge, bouclier, équipe |

- **Pas de demi-tour ni de chute** : le kart est placé sur la chaussée, à 1,5 m au moins du bord, toujours face à la piste, même si l'autre roulait à l'envers.
- **Pas de porte gagnée** : le repère de position interne est mis à jour dans le même pas. Aucun tour ni aucune porte n'est compté par l'échange.
- **Records** : le tour en cours et le temps de course des deux karts ne donnent aucun record.
- **Protections** : ni bouclier ni Langue de Bois ne l'arrêtent, comme la Censure [V]. Un objet aussi rare ne doit pas finir en pétard mouillé.
- **Coalitions** : si le premier est un allié, la cible est l'adversaire le mieux classé devant le lanceur. S'il n'y en a pas, l'appui est refusé.
- **2 joueurs** : si l'un renverse l'autre, chacun a son fondu et son message.
- **Grand Prix** : mêmes règles. La même personne n'est visée deux courses de suite qu'une fois sur 64 au plus [C].

**À l'écran**

| Lanceur | Premier | Autres |
|---|---|---|
| « Le fauteuil est à toi ! » | « Coup d'État ! Prends ta Fusée et reviens ! » | « {Nom} prend la place de {Nom} ! » |

**Bots** : ils l'utilisent tout de suite, au sol. Contre un **humain** en tête, seulement en 150cc et Élysée. En 50cc et 100cc, un bot ne le tire pas si un humain mène ; s'il l'a déjà en main, il attend.

---

## 6. Trahison, « Veste Retournée »

**Identifiant** `trahison`, famille défense, Coalitions seulement. **Nom affiché** : « Veste Retournée ». L'expression est plus drôle et n'accuse personne. **Pictogramme** : veste à deux faces, framboise ‹ et indigo ›, avec une flèche tournante.

| Sujet | Règle |
|---|---|
| Effet | Le joueur rejoint l'autre camp. **Un bot d'en face prend sa place** : on reste à 4 contre 4 |
| Quel bot | Celui dont la place est la plus proche de la sienne, non arrivé. À égalité, un pilote « Sans boussole » |
| **Humains** | Un humain n'est **jamais** déplacé par un autre. Sans bot en face, l'objet n'est ni tiré ni utilisable |
| Bonus | Boost de 1,2 s ×1,35, pour que l'objet serve même si son camp mène |
| Avant d'appuyer | Sous la case objet : « Après : ‹ 17 – 22 › », le score qu'on aurait |
| Refuser | Prendre une autre boîte la remplace, comme la Valise |
| Limites | Une par course. Jamais avant 30 s. **Plus utilisable dès que le premier entame son dernier tour** : pas de victoire volée au dernier moment |

- **Score** : les points suivent la place, et le camp de chaque kart **à l'arrivée** compte. Le total reste 39, donc jamais d'égalité [V/C]. Le bot échangé étant proche, le score bouge peu.
- **Couleur** : plaques, liseré, étiquette, classement et minimap changent en 0,6 s. La forme du chevron change aussi, pas seulement la couleur.
- **Objets déjà posés ou lancés** : ils suivent leur propriétaire dans son nouveau camp.
- **Bouclier, étoile, saut, parachute** : sans effet sur la Trahison. Personne n'est touché physiquement.
- **« Nouveau scrutin »** repart avec les camps du début de la course.
- Un pilote de gauche ou de droite peut ainsi changer de camp. C'est une exception au §17.1, limitée à la course en cours, sans réplique propre au pilote.

**À l'écran**

| Qui | Message |
|---|---|
| Lanceur | « Tu roules maintenant pour {camp} ! » |
| Ses anciens alliés humains | « {Nom} a retourné sa veste ! {Bot} vous rejoint. Votre camp ne change pas. » |
| Ses nouveaux alliés humains | « {Nom} vous rejoint ! {Bot} passe en face. » |
| 2 joueurs, même écran | S'ajoute « Vous voilà adversaires ! » ou « Vous voilà alliés ! » |

**Bots** : en v1, ils ne la tirent jamais. Un joueur ne perd donc pas parce qu'un bot l'a quitté.

---

## 7. Fusion

**Identifiant** `fusion`, famille boost. **Pictogramme** : deux karts reliés par un gros nœud.

**Interprétation** [S] : dans la demande, « fusionne la liste » est compris comme « mettre en commun les objets et les bonus ».

### 7.1 Version simple, à construire d'abord

| Sujet | Règle |
|---|---|
| Cible | Le kart classé juste devant, à **40 m au plus**, au sol. Sinon l'appui est refusé : « Personne à accrocher ! » |
| Accroche | En 0,8 s, le lanceur est tiré jusqu'à 2,2 m derrière l'autre. Il suit la piste et passe donc ses portes normalement |
| Durée | **8 s** |
| Vitesse | **×1,15** pour l'attelage. Le kart de devant y gagne aussi : il n'est pas puni |
| Physique | Seul le kart de devant roule vraiment ; l'autre suit sa trace, sans choc |
| Objets et bonus | Deux cases visibles par les deux. Chacun lance **le sien** et son pouvoir. Tout boost sert à l'attelage. **Une boîte donne un objet à chacun** |
| Protection | Un bouclier de l'un couvre les deux |

**Qui commande ?**

| Devant / derrière | Commandes |
|---|---|
| Humain / humain | Devant : direction, accélérateur, frein. **Derrière : drift et figures** |
| Humain / bot | L'humain garde **toutes** ses commandes. Le bot lance seulement ses objets |
| Bot / humain | L'humain prend **toutes** les commandes : il ne reste jamais spectateur |
| Bot / bot | Le bot de devant conduit ; chacun lance ses objets |

**Fin**

| Cas | Règle |
|---|---|
| 8 s écoulées | Séparation au sol, hors virage serré, avec 4 s d'attente au plus. Chacun reçoit un boost de 1 s ×1,3. Pas de choc entre eux pendant 1,5 s |
| Coup reçu | L'attelage casse. Seul le kart de devant subit le coup ; l'autre est protégé 1,5 s |
| Saut, parachute | Les deux volent ensemble ; la séparation attend le sol |
| Chute | Les deux sont replacés, l'un 6 m derrière l'autre |
| Cage, Coup d'État | Un kart accroché n'est jamais mis en cage ni échangé. La Valise est refusée pendant la Fusion |
| Arrivée | Celui de devant finit, l'attelage se défait et celui de derrière franchit la ligne juste après. **Chacun garde sa place** |
| Fusée ou Étoile en cours sur l'un des deux | Fusion refusée. Ces deux objets attendent aussi la séparation |

**À l'écran** : « J1 dirige · J2 drifte », comme au Relais. Un nœud relie les deux karts. À 2 joueurs, chacun garde sa vue. Les autres joueurs voient un simple bandeau.

**Bots** : ils l'utilisent dès qu'une cible est à 40 m, au sol. En 50cc, jamais sur un humain.

### 7.2 Ce que le Relais apporte

Le Relais fond déjà deux entrées en une seule (`RelaisCrew.combine`) [V]. L'idée se réutilise, pas la classe telle quelle : elle partage « conduite » et « objets », alors que la Fusion partage « direction » et « drift ». Il faut une petite fonction voisine.

### 7.3 Plus tard

En ligne, Coalitions, vrai modèle de kart double. En ligne, chaque poste calcule son kart avec ses seules touches [V] : le drift venu d'un autre joueur arriverait en retard et ferait sauter l'image. Il faut résoudre cela avant d'ouvrir la Fusion en ligne.

---

## 8. En ligne

L'hôte décide de tout : tirage, 2/3 ou 1/3, cibles, fin de cage. L'invité n'envoie que ses touches, comme aujourd'hui [V].

| Sujet | Règle |
|---|---|
| Invité en retard | Il n'annonce jamais un résultat lui-même. Les 0,6 s de la Valise, 1,2 s de la Révolution et 2 s du Coup d'État cachent le délai |
| Cage | Un message fiable donne la victime et la durée. L'état « en cage » est aussi dans chaque instantané : un message en retard ne libère ni ne bloque personne |
| Place pour ces états | Les 16 bits d'état sont tous pris [V]. L'octet `trickKind` a des bits libres : la taille du paquet ne change pas [V/C] |
| Boost de la Valise | L'instantané transmet au plus 5,1 s de boost [V/C]. **Ne pas dépasser 5 s** |
| Coup d'État | Un saut de plus de 6 m est déjà appliqué d'un coup [V]. L'invité doit aussi vider son historique, au message, pour ne pas voir un kart traverser la carte |
| Trahison | Les camps ne sont envoyés qu'au départ [V]. Il faut un message de changement, les camps actuels au retour d'un joueur coupé, et les camps finals dans les résultats |
| Joueur coupé | Son remplaçant garde la cage, l'objet et le camp |
| Version | `NET_PROTOCOL_VERSION` vaut 19 [V]. Prendre le prochain numéro libre au moment de coder |

---

## 9. Textes

Textes courts : 90 caractères au plus.

| Objet | Français | English | Deutsch |
|---|---|---|---|
| Valise | **Grosse Valise** | **Big Suitcase** | **Dicker Koffer** |
| | Risqué : 2 chances sur 3 de boost énorme, 1 sur 3 de 5 s en cage. | Risky: 2 in 3 chance of a huge boost, 1 in 3 of 5 s in a cage. | Riskant: 2 von 3 Mal ein Riesen-Boost, 1 von 3 Mal 5 s im Käfig. |
| Révolution | **Révolution** | **Revolution** | **Revolution** |
| | Le premier tiers de la course passe 3 s en cage. Toi, jamais. | The front third of the race spends 3 s in a cage. Never you. | Das vordere Drittel muss 3 s in den Käfig. Du nie. |
| Coup d'État | **Coup d'État** | **Coup d'État** | **Staatsstreich** |
| | Tu échanges ta place avec le premier. Très rare, pour le dernier. | Swap places with the leader. Very rare, for last place. | Tausche den Platz mit dem Ersten. Sehr selten, für den Letzten. |
| Trahison | **Veste Retournée** | **Turncoat** | **Seitenwechsel** |
| | Tu passes dans l'équipe d'en face ; un bot prend ta place. | You join the other team; a bot takes your place. | Du wechselst ins andere Team, ein Bot übernimmt deinen Platz. |
| Fusion | **Fusion** | **Fusion** | **Fusion** |
| | Accroche-toi 8 s au kart de devant : plus vite, objets en double. | Hook onto the kart ahead for 8 s: more speed, double items. | Häng dich 8 s an das Kart vor dir: mehr Tempo, doppelte Items. |

| Message | Français | English | Deutsch |
|---|---|---|---|
| Risque affiché | 2 chances sur 3 | 2 in 3 chance | 2 von 3 Chancen |
| Après une cage | Cette fois, c'est sûr ! | Safe this time! | Diesmal klappt es sicher! |
| Valise gagnée | Jackpot de sourires ! | Jackpot of smiles! | Volltreffer voller Lächeln! |
| Valise refusée | Une chose à la fois ! | One thing at a time! | Eins nach dem anderen! |
| En cage | En cage ! Sortie dans {n} s | Caged! Out in {n} s | Im Käfig! Frei in {n} s |
| Révolution, lanceur | Révolution : {n} en cage ! | Revolution: {n} caged! | Revolution: {n} im Käfig! |
| Coup d'État, alerte | Coup d'État dans {n} s ! | Coup d'État in {n} s! | Staatsstreich in {n} s! |
| Coup d'État, lanceur | Le fauteuil est à toi ! | The top seat is yours! | Der Chefsessel gehört dir! |
| Coup d'État, premier | Coup d'État ! Prends ta Fusée et reviens ! | Coup d'État! Take your Rocket and come back! | Staatsstreich! Nimm deine Rakete und hol auf! |
| Coup d'État, autres | {a} prend la place de {b} ! | {a} takes {b}'s place! | {a} übernimmt den Platz von {b}! |
| Trahison, lanceur | Tu roules maintenant pour {camp} ! | You now drive for {camp}! | Du fährst jetzt für {camp}! |
| Trahison, anciens alliés | {a} a retourné sa veste ! {bot} vous rejoint. Votre camp ne change pas. | {a} switched sides! {bot} joins you. Your team stays the same. | {a} hat die Seite gewechselt! {bot} kommt zu euch. Euer Team bleibt. |
| Trahison, nouveaux alliés | {a} vous rejoint ! {bot} passe en face. | {a} joins you! {bot} switches sides. | {a} kommt zu euch! {bot} wechselt die Seite. |
| Fusion, rôles | {a} dirige · {b} drifte | {a} steers · {b} drifts | {a} lenkt · {b} driftet |
| Fusion refusée | Personne à accrocher ! | No one to hook onto! | Niemand zum Anhängen! |

---

## 10. Construction

### 10.1 Ce qui manque au moteur

| Objet | À ajouter | Coût |
|---|---|---|
| Commun | Cinq noms dans `ItemKind`, `ITEM_CODES` (**à la fin** de la liste), pictogrammes, `src/ui/powers.ts` et textes. Tirage rare dans `src/items/roulette.ts` | Faible |
| **Cage** | État « en cage » dans `src/physics/Kart.ts`, sur le modèle du replacement. À ignorer par les chocs, les objets et l'aspiration. Un seul modèle instancié, un appel de dessin | Moyen |
| Valise | Résultat, remplacement par une boîte, affichage du risque, mémoire de la dernière cage | Faible |
| Révolution | Choix des cibles, minimap | Faible |
| Coup d'État | Échange dans `src/core/RaceManager.ts`, appelé par les objets : tour, porte, `prevT`, `trackT`, `crossedStart`, `lapStart`. Fondu de caméra, exclusion des records, remise à zéro réseau | Moyen |
| Trahison | Camp modifiable : `RacerState.team` et `Kart.team` sont fixés au départ [V]. Marques du kart et étiquette aussi [V] : préparer les deux versions au chargement. Messages réseau | Moyen |
| Fusion | Attelage, partage des touches, caméras, séparation sûre, bots, tous les cas de fin | Fort |

Tests existants à mettre à jour [V] : `items-v07.test.ts` attend 14 objets, `cadeaux-net.test.ts` attend Fusée et Étoile en fin de liste réseau.

### 10.2 Constantes

Dans `src/items/itemTuning.ts`, où vivent déjà celles des objets [V], sauf la cage, qui va dans `src/physics/tuning.ts`.

| Nom | Valeur | Nom | Valeur |
|---|---:|---|---:|
| `CAGE_STOP_TIME` | 0,3 s | `COUP_CHANCE` | 0,025 |
| `CAGE_LIFT` | 3 m | `COUP_WARN` | 2 s |
| `CAGE_EXIT_SPEED_FRAC` | 0,6 | `COUP_WAIT_MAX` | 4 s |
| `CAGE_PROTECT_TIME` | 1,5 s | `COUP_PROTECT_TIME` | 2 s |
| `CAGE_COOLDOWN` | 20 s | `COUP_EDGE_MARGIN` | 1,5 m |
| `VALISE_WIN_CHANCE` | 2/3 | `COUP_FADE` | 0,25 s |
| `VALISE_REVEAL` | 0,6 s | `TRAHISON_CHANCE` | 0,06 |
| `VALISE_BOOST_TIME` | 5 s | `TRAHISON_BOOST_TIME` | 1,2 s |
| `VALISE_BOOST_MULT` | 1,75 (1,6 ne valait pas le coup en moyenne : DESIGN §5.5) | `TRAHISON_BOOST_MULT` | 1,35 |
| `VALISE_CAGE_TIME` | 5 s | `FUSION_CHANCE_SUM` | 0,02 |
| `REVOLUTION_CHANCE_SUM` | 0,06 (0,02 ne donnait qu'une course sur 30 : DESIGN §5.6) | `FUSION_MIN_RANK` (sur 8) | 4 |
| `REVOLUTION_MIN_RANK` (sur 8) | 5 | `FUSION_RANGE` | 40 m |
| `REVOLUTION_WARN` | 1,2 s | `FUSION_HOOK_TIME` | 0,8 s |
| `REVOLUTION_CAGE_TIME` | 3 s | `FUSION_TIME` | 8 s |
| `RARE_MIN_RACE_TIME` | 30 s | `FUSION_GAP` | 2,2 m |
| `RARE_DRAW_END` | 0,5 tour | `FUSION_SPEED_MULT` | 1,15 |
| `RARE_USE_END` | 0,25 tour | `FUSION_END_WAIT` | 4 s |
| `RARE_MIN_PROGRESS` | 100 m | `FUSION_END_BOOST_TIME` | 1 s |
| `RARE_MIN_KARTS` | 4 | `FUSION_END_BOOST_MULT` | 1,3 |

### 10.3 Critères d'acceptation

**Commun**
1. Chaque ligne de la table totalise 100. En 100 000 tirages par place, à 8 et à 12, chaque chance rare est à ±15 % de sa valeur, et nulle aux autres places.
2. Aucun rare avant 30 s, après la limite de fin, ou deux fois dans la même course. Un rare en main à la limite devient un Coalition Boost.
3. Aucun des cinq dans les modes et circuits exclus de la partie 2.4.
4. Tous les textes tiennent dans les trois langues, sans coupure ni chevauchement (`hud-bandeaux.spec.ts`). Le mot « prison » n'apparaît nulle part en jeu.

**Cage et Valise**

5. 3 000 ouvertures : entre 64 et 69,5 % de gains, quel que soit le pilote. Jamais deux cages de suite pour un joueur dans une course.
6. Cage de 5 ± 0,05 s et de 3 ± 0,05 s, identique pour un pilote léger ou lourd.
7. Un kart traverse la position d'un kart en cage sans perdre de vitesse. Aucun objet ne touche le kart en cage.
8. Cage demandée en l'air ou en parachute : elle commence au sol. Après une chute : aucune cage.
9. Sortie sur la chaussée et face à la piste, sur tous les circuits où l'objet existe, tous les 20 m.
10. Les trois pastilles sont lisibles sur téléphone et en simulation de daltonisme.

**Révolution**

11. À 8 karts : places 1 à 3. À 12 : places 1 à 4. Lanceur 2e à 8 karts : seuls le 1er et le 3e.
12. Bouclier et Langue de Bois consommés, sans cage. En Coalitions, aucun allié touché.

**Coup d'État**

13. Après l'échange, les progressions des deux karts sont permutées à 2 m près, sans porte ni tour gagné. Les deux peuvent finir la course normalement.
14. Même résultat si le premier est dans un raccourci, à l'envers, en saut ou juste avant la ligne : attente ou placement sûr, jamais de chute dans les 3 s à touches relâchées.
15. L'ancien premier a une Fusée en main. Aucun record n'est écrit pour les deux karts.
16. 50cc et 100cc : un bot ne vise jamais un humain.

**Trahison**

17. Toujours 4 contre 4 et 39 points. Aucun autre humain ne change de camp. Sans bot en face, l'objet n'est jamais tiré.
18. Chocs, objets, visée des bots, chevrons et score suivent le nouveau camp dès le pas suivant.

**Fusion**

19. Deux humains : la direction vient de devant, le drift de derrière. Avec un bot : l'humain a toutes les commandes.
20. Chaque cas de fin sépare les karts au sol, sans chute ni choc entre eux. Chacun a une place distincte à l'arrivée.

**En ligne**, 150 ms de retard et 5 % de pertes

21. Hôte et invité voient le même résultat, la même durée de cage à 0,2 s près, les mêmes camps et le même score final. Aucun kart ne traverse la carte pendant un Coup d'État.

Lancer seulement les tests liés à l'objet en cours.

### 10.4 Ordre conseillé

1. **Cage + Grosse Valise** : drôle tout de suite, et la cage sert ensuite.
2. **Révolution** : presque gratuite après la cage.
3. **Coup d'État** : très spectaculaire, mais demande des tests sérieux sur les tours et les portes.
4. **Veste Retournée** : un seul mode concerné.
5. **Fusion simple**, hors ligne. **Faire essayer au PO** avant toute suite.

Livrer un objet à la fois, jouable par le PO. Après chaque objet, reporter ses règles dans `DESIGN.md` : §1 (exception de la cage), §5 (objets, tirage, bots), §12 (réseau), §17 (Trahison).

### 10.5 Ce qui reste supposé

| Point | Comment le vérifier |
|---|---|
| 8 tirages par kart, dont 5 autorisés | Compter dans des courses de bots, puis ajuster les chances |
| Boost ×1,6 pilotable dans les virages | Essai du PO. Premier réglage : ×1,5 |
| 5 s en cage supportables pour un enfant | Essai en famille |
| Peloton de bots stable après un Coup d'État | Courses de bots |
| Plaisir de la Fusion à deux | Prototype avant les finitions |

---

## 11. Choix du PO

On peut avancer avec les recommandations sans attendre.

| | Question | Recommandation |
|---|---|---|
| 1 | Garder l'idée de prison, mais avec une **cage à oiseaux dorée**, sans le mot « prison », et une « Grosse Valise » aux billets rigolos ? | **Oui.** Cela évite de viser une affaire réelle. Si le doute reste : la cloche de service |
| 2 | Le Coup d'État échange-t-il aussi les **tours** ? L'ancien premier peut perdre plus d'un tour | **Oui**, sinon l'échange n'a pas de sens. Il reçoit une Fusée pour revenir |
| 3 | Un **bot** peut-il renverser un humain en tête ? | **Seulement en 150cc et Élysée.** Jamais en 50cc et 100cc, pour les enfants |
| 4 | Trahison : échange avec un **bot** seulement, et objet réservé aux humains ? | **Oui.** Personne ne change de camp sans l'avoir choisi |
| 5 | Fusion : version simple **hors ligne** d'abord ? | **Oui.** C'est la plus longue à faire ; le jeu en ligne viendra si elle est amusante |
