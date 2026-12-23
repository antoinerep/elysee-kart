# Fiche de jeu : Jean-Marie Le Pen

Rédigé le 2026-12-23 par `agent-researcher`. Statut : **proposition, rien n'est codé**. Demandé par le PO.

**À lire avant tout : risque élevé** (§8). Avis : ne pas l'ajouter. S'il est ajouté, appliquer les conditions du §9.

## 1. Règles communes

Celles de `docs/pilotes-4.md` §1 (budget de 12 points, Vitesse + Accélération ≤ 7, 90 caractères au plus par réplique), avec en plus :

- On rit **de lui**, figure politique du passé. Jamais avec lui contre quelqu'un.
- **Interdits** : ses propos condamnés et tout ce qui y renvoie, antisémitisme, racisme, Shoah, guerre (dont Algérie), immigration, homosexualité, œil, santé, mort, flamme, logo, slogan de parti.
- **Une seule citation réelle**, demandée par le PO le 2026-12-23 : « Jeanne, au secours ! » (§4). Toutes les autres répliques sont inventées.

## 2. Vérification des faits

| Fait | Niveau | Source |
|---|---|---|
| Cinq candidatures présidentielles : 1974 (0,75 %), 1988 (14,4 %), 1995 (15,0 %), 2002 (16,9 % puis 17,8 %), 2007 (10,4 %) | vérifié | [Wikipédia](https://fr.wikipedia.org/wiki/Jean-Marie_Le_Pen) |
| 1981 : pas candidat, faute des 500 parrainages | vérifié | même page |
| Second tour 2002 perdu contre Jacques Chirac | vérifié | même page, [Universalis](https://www.universalis.fr/encyclopedie/jean-marie-le-pen/) |
| Suspendu du FN le 4 mai 2015, exclu le 20 août 2015 par le bureau exécutif ; présidence du parti transmise à sa fille en 2011 | vérifié | Wikipédia, [Europe 1](https://www.europe1.fr/politique/exclusion-du-fn-execution-dit-jean-marie-le-pen-2504269) |
| Réputation d'orateur à l'imparfait du subjonctif | vérifié (réputation étudiée) | [B. Peeters, La Linguistique, 2019](https://shs.cairn.info/revue-la-linguistique-2019-2-page-51?lang=fr) (résumé vu, article non lu en entier) |
| Tribun théâtral : deux heures sans notes à Marseille en 2002 | vérifié (une source) | [La Libre, 3 mai 2002](https://www.lalibre.be/international/2002/05/03/avec-le-pen-le-tribun-B7TRCIHWGVCQXCZB43KTZY2HGU/) |
| La mer : né à La Trinité-sur-Mer, propriétaire d'un langoustier en 1961 ; planche à voile et voilier filmés en août 1987 | vérifié | Wikipédia, [INA, 7 août 1987](https://www.ina.fr/ina-eclaire-actu/video/cab87027911/vacances-le-pen) |
| Maison de disques SERP (1963), condamnée en 1968 pour apologie de crimes de guerre | vérifié (date exacte non recoupée) | [recherche de synthèse](https://en.wikipedia.org/wiki/Soci%C3%A9t%C3%A9_d%27%C3%A9tudes_et_de_relations_publiques) |

- Score 2007 : Universalis écrit 10,58 %, Wikipédia 10,4 %. Ne pas afficher ce chiffre sans le contrôler au Conseil constitutionnel.
- **SERP et chanson : à retirer du jeu.** La condamnation porte sur le catalogue. Un disque, un vinyle ou un air de marche y renverraient. Aucun visuel ni son musical.
- **Exclusion de 2015** : elle découle de propos condamnés. La brouille peut s'évoquer d'un mot (« plus sur la liste »), **jamais** sa cause, sa date ni une citation de la période.
- Toutes les pages ont été lues par un outil d'extraction automatique.

## 3. Fiche

| Champ | Valeur |
|---|---|
| `id` / nom | `jmlepen` / Jean-Marie Le Pen |
| `shortName` | **J.-M. Le Pen** (obligatoire, voir §10) |
| Candidatures | Cinq (1974, 1988, 1995, 2002, 2007) |
| `status` / `group` | Ancien candidat (cinq fois, 1974-2007) / `ancien` |
| `camp` | `droite` (repli possible : `sans-boussole`) |
| Menu | **Bonus** |
| Parti | Aucun affiché, aucun symbole |
| Couleurs | body `#1F6F73` sarcelle, accent `#F28C28` orange bouée, driver `#2B2B3A`. Distinctes du marine de Marine Le Pen ; couleurs de bateau, pas de parti |
| Stats | **3 / 4 / 1 / 4**, lourd. Part bien, pèse dans les chocs, vire mal. Profil non pris par les 30 pilotes du jeu ni par `pilotes-4` |
| `kartShape` | `haut` |
| `catchphrase` | Jeanne, au secours ! |

### 3.1 Pouvoir : Encore candidat ! (`icon` : `boomerang`)

- En jeu : « Pendant 8 s, après un coup reçu, tu retrouves aussitôt ta vitesse. »
- Ligne courte : `Encore candidat ! — après un coup, ta vitesse revient`
- Proposition : à la fin de la première culbute, glissade ou de la première baisse de vitesse subie, le kart reprend la vitesse qu'il avait juste avant (boosts exclus). La durée du coup est inchangée. Sauf la Motion de Censure. Aucun coup en 8 s : boost 0,6 s ×1,3. Recharge 26 s.
- Nouveauté : ni bouclier (Royal, Macron), ni coup raccourci (Taubira), ni intouchabilité (Poutou). Contrôlé sur DESIGN §4.2, §5.1 et `pilotes-4`. Équilibre **non simulé**.
- **Nom « Le revenant » écarté** : un revenant est aussi un fantôme ; pour un homme mort en 2025, c'est une blague sur sa mort. Même raison : pas de transparence, de halo ni de fondu à la réapparition, et pas de « me revoilà ».

Pictogramme : un boomerang et une flèche de retour, deux couleurs (ambre, famille boost, et crème).

### 3.2 Répliques (**inventées** sauf « Jeanne, au secours ! » ; les inventées ne sont jamais mises entre guillemets dans le jeu)

| Moment | Français (inventée) | English | Deutsch |
|---|---|---|---|
| Départ | *Encore fallait-il que je partisse !* | *Well, one had to get going!* | *Man müsste ja erst einmal losfahren!* |
| Pouvoir | *Encore candidat, n'est-ce pas !* | *Running again, you see!* | *Schon wieder Kandidat, nicht wahr?* |
| Dépassement | *Je passe, n'est-ce pas ?* | *I'm coming through, you see!* | *Ich ziehe vorbei, nicht wahr?* |
| Dépassement | *Il fallait bien que je passasse !* | *It was only proper that I should pass!* | *Es ziemte sich, dass ich vorbeizöge!* |
| Touche un rival | *J'eusse aimé que vous freinassiez.* | *Would that you had braked!* | *Hätten Sie doch nur gebremst!* |
| Touché (citation, la plus fréquente) | « Jeanne, au secours ! » | “Joan, help!” | „Johanna, zu Hilfe!“ |
| Touché | *Encore eût-il fallu que je le visse !* | *Had I but seen it coming!* | *Hätte ich das nur kommen sehen!* |
| Victoire | *Un second tour que je gagne, n'est-ce pas ? Enfin !* | *A final round I actually win, isn't it? At last!* | *Eine Stichwahl gewonnen, nicht wahr? Na endlich!* |
| Arrivée dernier (si le moment existe) | *Cinq candidatures, et pas une clef !* | *Five campaigns, and still no keys!* | *Fünf Kandidaturen und immer noch kein Schlüssel!* |

**Tic de langage « n'est-ce pas »** (ajout du product owner, 23/12/2026) : il ponctue environ une réplique inventée sur deux, sans guillemets dans le jeu, car ce n'est pas une citation datée. Les autres gardent l'imparfait du subjonctif. Anglais : *isn't it?* ou *you see* ; allemand : *nicht wahr?*.

L'imparfait du subjonctif ne se traduit pas : l'anglais et l'allemand le rendent par un registre guindé. Faire relire les trois colonnes avant de coder. « Pas une clef » désigne les clefs de l'Élysée.

| Texte | English | Deutsch |
|---|---|---|
| Nom du pouvoir | Running Again! | Wieder Kandidat! |
| Ligne courte | `Running Again! — get your speed back after a hit` | `Wieder Kandidat! — nach Treffer gleich wieder Tempo` |
| En jeu | For 8 s, after a hit you get your speed straight back. | 8 s lang: Nach einem Treffer hast du sofort wieder dein Tempo. |
| Statut | Former candidate (five times, 1974-2007) | Ehemaliger Kandidat (fünfmal, 1974-2007) |

### 3.3 Dessin, kart, voix

- **Époque : la campagne de 2002**, la plus reconnaissable. Cheveux clairs, costume sombre, cravate, large sourire de tribun. **Pressenti : à contrôler sur photo** avant de dessiner.
- **Aucune caricature physique** : deux yeux identiques à ceux des autres pilotes, ni bandeau, ni lunettes ajoutées, ni asymétrie ; mêmes proportions que les autres, aucun trait lié à l'âge ou au poids.
- **Kart : chalutier à roues** : coque sarcelle, petite cabine, bouées orange, casiers à l'arrière. Sans voile (char à voile de Retailleau), sans rames (barque de Washington), sans nom peint ni drapeau. Casquette de marin facultative. **Jamais de béret** (renvoi militaire). De loin : la cabine et les casiers. Parachute : filet et bouées.
- **Voix** : grave, ample, théâtrale. `pitch` 0.8, `rate` 0.92. Voix de synthèse, aucune imitation.

### 3.4 Interaction avec Marine Le Pen (inventée)

Quand l'un double l'autre, une fois par course :

| Qui double | Français | English | Deutsch |
|---|---|---|---|
| Jean-Marie | *Encore eût-il fallu que tu m'attendisses !* | *You might have waited for me!* | *Du hättest ruhig auf mich warten können!* |
| Marine | *Papa, tu n'es plus sur la liste !* | *Dad, you're off the list!* | *Papa, du stehst nicht mehr auf der Liste!* |

Pas d'objet spécial, pas d'alliance, pas de duo Relais commun. Sa « Douane ! » le touche comme les autres, **sans réplique particulière** (sa signature porte sur l'immigration).

## 4. Citations

**« Jeanne, au secours ! »**, crié devant la statue de Jeanne d'Arc, place des Pyramides à Paris, le 1er mai 2015, en pleine brouille avec le parti ([Times of Israel, photo AP](https://www.timesofisrael.com/frances-national-front-family-feud-on-display-for-may-day/), [Paperblog](https://www.paperblog.fr/7616640/jeanne-au-secours-mais-la-pucelle-est-restee-muette/amp)). Choix du PO. La réplique seule : ni statue, ni étendard, ni slogan, ni allusion religieuse ou nationaliste.

**Aucune autre citation retenue.** Aucune autre phrase trouvée n'est à la fois vérifiée en français, inoffensive seule et inoffensive dans son contexte.

| Écartée | Motif |
|---|---|
| « Socialement je suis de gauche, économiquement je suis de droite, nationalement je suis de France ! » ([Wikiquote](https://fr.wikiquote.org/wiki/Jean-Marie_Le_Pen), 16 avril 2002) | Slogan politique |
| « J'ai été désavoué » ([La Libre](https://www.lalibre.be/international/2015/05/04/jean-marie-le-pen-jai-ete-desavoue-DVUW24F465HZ5OBZZG4BU7DGJM/), 4 mai 2015) et les autres phrases de la rupture | Contexte : propos sur la Shoah |
| Phrase sur la politique qu'on oublie en mer ([INA, 1987](https://mediaclip.ina.fr/en/i20210523-the-holidays-of-jean-marie-le-pen-in-brittany.html)) | Vue seulement en anglais. **Seule piste sérieuse** : à écouter par un humain pour relever le français |
| Citations de la page Wikiquote (égalité, extrémisme, etc.) | Doctrine politique |

## 5. Sujets à éviter

Ses propos et condamnations ; antisémitisme, Shoah, racisme, immigration, homosexualité ; Algérie, Indochine, tout uniforme ; œil, santé, âge, mort, tombe, fantôme, résurrection ; SERP, disques, chants ; flamme, logo, slogans, Jeanne d'Arc (sauf la réplique du §4) ; violences ; argent, héritage, justice ; famille au-delà de la brouille politique avec Marine Le Pen.

## 6. Mode Relais (37 pilotes)

**Règle la plus simple : Jean-Marie Le Pen n'a pas de duo.**
- Les bots sont tirés parmi les duos : il n'y apparaît jamais en Relais.
- Le joueur peut le choisir avec n'importe quel partenaire : équipe libre, sans nom de duo (`duo: null`, déjà prévu par `composeRelais`).
- Aucune logique à coder. Les 18 duos prévus (`pilotes-4` §9.3, sans Durif) restent inchangés.
- À ajuster : le test « chaque pilote une fois » (`tests/unit/relais.test.ts`) avec cette seule exception, et `docs/mode-relais.md` §6.

Ce compte suppose les 36 pilotes (30 en jeu + 6 de `pilotes-4`, sans Durif). Les six n'étaient pas dans la copie du jeu lue.

## 7. Récapitulatif

| V/A/M/P | Cat. | Camp | Menu | Pouvoir | Recharge | Kart | Citations |
|---|---|---|---|---|---|---|---|
| 3/4/1/4 | lourd | droite | Bonus | Encore candidat ! | 26 s | chalutier | 0 |

## 8. Risques et avis

1. **Haine (critique).** Plusieurs condamnations pour ses propos ; il reste un symbole. Même sans aucune allusion, sa présence peut être lue comme un hommage, et les pistes « sympathiques » (marin, verve, subjonctif) le rendent attachant.
2. **Les blagues sont courtes.** Ses traits les plus connus sont interdits. Restent le candidat à répétition, le subjonctif et la brouille, elle-même née de propos condamnés.
3. **Voisinages (élevé).** Le tirage des bots est aléatoire : il courra à côté de Taubira, visée par des attaques racistes, et pourra la percuter ou lui lancer un objet. En Coalitions, il fait équipe avec toute la droite.
4. **Mort récente (élevé).** Janvier 2025. Le jeu permet de le culbuter ; des proches ou du public peuvent le juger déplacé.
5. **Public et image (élevé).** Jeu public, joué par des enfants. Captures sorties de leur contexte. Le nom seul peut suffire.
6. **Détournement en ligne (moyen).** Pseudos et captures associant ce pilote à d'autres.
7. **Juridique** : non étudié ici.

**Avis franc : je déconseille l'ajout.** Le jeu n'y gagne qu'un nom de plus, déjà représenté en partie par Marine Le Pen, et il prend le risque le plus lourd du roster. La fiche est faisable proprement, mais sa propreté vient de tout ce qu'on lui retire.

## 9. Si le PO l'ajoute quand même

1. Menu **Bonus**, **exclu du tirage aléatoire des bots** (demande un réglage de code : à ne pas faire avec `unlocked: false` sans vérifier son effet sur la sélection).
2. Aucune autre citation que celle du §4, aucun symbole, aucun son musical, aucune réplique ajoutée sans relecture.
3. Validation visuelle et textuelle par le PO avant publication.

## 10. Avant de coder et points à trancher

- **Homonymie** : `familyName` retire le premier mot et donnerait « Le Pen » aux deux. `shortName` obligatoire pour lui ; « M. Le Pen » conseillé pour elle.
- `NET_PROTOCOL_VERSION` + 1.
- À trancher : l'ajout ; le camp (`droite` ou `sans-boussole`) ; l'exclusion du tirage des bots ; les deux répliques avec Marine Le Pen (les seules qui touchent à sa famille, brouille publique uniquement).
- Incertain : apparence (non contrôlée sur photo), score 2007, couleurs (libres), équilibrage.
