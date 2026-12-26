# Bots au contact des humains (v0.8)

_Auteur : `agent-ai-gameplay`. Code : `src/ai/packControl.ts`, constantes `BOT_PACK_*` dans `src/ai/aiTuning.ts`, intégration dans `src/core/RaceManager.ts` (`updateRubberBand`) et `src/ai/BotDriver.ts` (`setPackEffort`). Tests : `tests/unit/bots-pack.test.ts`, simulation `tests/unit/helpers/packSim.ts`._

## Demande du product owner

Quel que soit le niveau, aucun joueur ne doit rouler seul :
- humain en tête : des bots juste derrière lui qui lui mettent la pression, sans le doubler s'il ne le mérite pas au vu du niveau ;
- humain dernier : au moins quelques bots pas loin devant ;
- plusieurs humains : bots répartis proportionnellement entre le premier et le dernier.

Contraintes : les niveaux restent nets (bien meilleurs en 200cc, bien plus lents en 50cc) et l'aide ne doit pas se voir. Un bot qui attend ralentit tranquillement.

## Conception

**Rôles, recalculés à chaque pas.** Les écarts sont exprimés en *secondes de course* : progression divisée par la vmax moyenne des humains × `BOT_PACK_GAP_SPEED_FRAC` (0,8). Chaque bot reçoit une bande de position [lo, hi] :

| Rôle | Qui | Bande |
|---|---|---|
| Poursuivant | 2 bots juste derrière le 1er humain, 1 derrière chacun des autres | [humain − 2 s, humain + `pressCap`]. `pressCap` < 0 (50cc −1 s, 100cc −0,6 s) : le bot reste dans le sillage. Il ne double que si l'humain ralentit, par une erreur ou un choc. `null` (150cc, Élysée) : libre de doubler. |
| Lièvre | 2 bots juste devant le dernier humain, 1 devant chacun des autres | avance max `rabbitFar` (2 à 2,5 s) |
| Libre | les autres | En solo : laisse [dernier humain − `back`, premier humain + `front`]. En multi : créneaux répartis uniformément entre le premier et le dernier humain. La demi-largeur vaut max(écart / (2 × nb libres) + 1 s, laisse − écart / 2), ce qui donne une transition continue avec le cas solo. |

**Effort lissé.** Hors de sa bande, un bot vise un effort e* proportionnel à la distance : ±1 à `BOT_PACK_RAMP` = 1,5 s au-delà de la bande. Une hystérésis de 0,5 s s'applique : le bot s'active à 0,5 s hors bande et ne revient au repos qu'à 0,5 s à l'intérieur. L'effort réellement appliqué suit e* avec une constante de temps `BOT_PACK_TAU` = 2,5 s, soit au plus 0,33 % de vmax par seconde : aucun à-coup visible.

**Comment l'effort agit.** Uniquement par les entrées du bot, plus une petite modulation de vmax déjà documentée comme rubber-banding :

| Effort | Pilotage (`BotDriver`) | vmax (`externalSpeedMult`) |
|---|---|---|
| e > 0 (attaque) | Rythme qui tend vers 100 % (plus de lever de pied). Un cran de mini-turbo en plus si e > 0,5. Ligne optimale +25 % × e. | × (1 + e × `vmaxUp`), au plus +4 % (50/100cc), +3 % (150cc), +2 % (Élysée) |
| e < 0 (lever de pied) | Rythme − `paceDrop` × \|e\|, soit gaz relâché en ligne droite. Virages pris plus prudemment (`cornerDrop`). Un cran de mini-turbo en moins si e < −0,5. Ligne moins fine. | × (1 − \|e\| × `vmaxDown`), au plus −8 % |

Le bot ne freine jamais, ne s'arrête jamais et n'est jamais téléporté. La modulation vers le haut est plus faible aux niveaux élevés et ne dépasse jamais `RUBBERBAND_CAP` (1,08). Les humains restent toujours à ×1.

**Neutralisations.**
- Pas de modulation pendant les 4 premières secondes de course.
- Dans le dernier tiers du dernier tour, un bot à moins de 3 s d'un humain reprend son pilotage naturel : la fin doit rester méritée. Un humain qui n'est pas au niveau se fait alors doubler.
- Bots ou humains arrivés : pas de modulation.
- Mode Bataille, contre-la-montre (sans bots) et tutoriel : pas de modulation. Le tutoriel garde le rubber-banding historique, sélectionné via `botSpeedMult` ou `packControl: false`.

**Niveaux.** La demande « bien plus lents en 50 » a imposé de ralentir le profil 50cc (`AI_LEVELS['50cc']`) : rythme 0,965 → 0,92, ligne optimale 50 → 40 %, bruit 1,2 → 1,4. L'écart au tour vs la référence experte passe de +12 % à **+16,1 %** (cible du bench mise à jour à 16 %). Avant ce changement, un humain « moyen » (95 % du bot parfait) était aussi rapide que les bots 50cc sur trois tours.

## Constantes (`src/ai/aiTuning.ts`)

| Niveau | vmaxUp | vmaxDown | paceDrop | cornerDrop | front | back | rabbitFar | pressCap |
|---|---|---|---|---|---|---|---|---|
| 50cc | 0,04 | 0,08 | **0,18** | **0,18** | 3 s | 5 s | 2 s | −1 s |
| 100cc | 0,04 | 0,08 | 0,05 | 0,08 | 3 s | 4,5 s | 2 s | −0,6 s |
| 150cc | 0,03 | 0,08 | 0,05 | 0,08 | 5 s | 4 s | 2,5 s | libre |
| Élysée | 0,02 | 0,08 | 0,05 | 0,08 | 7 s | 4 s | 2,5 s | libre |

Constantes communes :

| Constante | Valeur |
|---|---|
| `BOT_PACK_GAP_SPEED_FRAC` | 0,8 |
| `BOT_PACK_START_DELAY` | 4 s |
| `BOT_PACK_PRESSERS_FIRST` | 2 |
| `BOT_PACK_RABBITS_LAST` | 2 |
| `BOT_PACK_PRESS_FAR` | 2 s |
| `BOT_PACK_SLOT_MARGIN` | 1 s |
| `BOT_PACK_HYSTERESIS` | 0,5 s |
| `BOT_PACK_RAMP` | 1,5 s |
| `BOT_PACK_TAU` | 2,5 s |
| `BOT_PACK_FINAL_FRACTION` | 2/3 |
| `BOT_PACK_FINAL_TIGHT` | 3 s |
| `BOT_PACK_DRIFT_STEP` | 0,5 |
| `BOT_PACK_LINE_GAIN` | 0,25 |

## Détente (50cc) : le peloton autour du débutant

Demande : un débutant qui ne drifte pas et fait quelques erreurs finit vers la 4e place et gagne parfois. Avant, il finissait 7e ou 8e : les mini-turbos des bots annulaient leur lever de pied, et la fin de course « naturelle » les laissait repasser.

Réglages (`BOT_PACK_50CC_LEAD`, `src/physics/tuning.ts` ; `lead: null` aux autres niveaux, donc rien n'y change) :

| Constante | Valeur | Effet |
|---|---|---|
| `leaders` | 3 | bots admis devant les humains |
| `leadGap` | 0,1 s | le k-ième bot garde au plus (3 − k + 1) × 0,1 s d'avance sur le premier humain, à l'hystérésis près |
| `tailGap` | 1 s | les autres bots visent au moins 1 s derrière le dernier humain |
| `calm` | 0,3 | lever de pied au-delà duquel un bot n'entame plus de drift et garde son boost Coalition |
| `paceDrop`, `cornerDrop` | 0,18 | lever de pied maximal en ligne droite et en virage |

Près d'un humain, dans le dernier tiers du dernier tour, le bot peut encore lever le pied, mais plus attaquer.

Mesures (débutant simulé de `tests/unit/helpers/beginnerSim.ts`, objets actifs, 24 courses par case en 1 tour, 10 en 3 tours, mêmes graines avant et après ; place moyenne, puis victoires) :

| Circuit | 1 tour avant | 1 tour après | 3 tours avant | 3 tours après |
|---|---|---|---|---|
| Rond-point | 6,8 / 0 % | 2,9 / 29 % | 6,3 / 0 % | 2,6 / 60 % |
| Lyon | 7,7 / 0 % | 2,8 / 17 % | 8,0 / 0 % | 2,7 / 20 % |
| Berlin | 6,5 / 0 % | 3,2 / 21 % | 6,8 / 0 % | 4,6 / 10 % |
| Caventou (difficile) | 6,9 / 0 % | 6,2 / 4 % | 7,3 / 0 % | 5,7 / 10 % |

`leadGap` = 0,3 s est plus sévère : 3,0 / 3,7 / 4,2 / 5,9 en 1 tour, 4 % de victoires. Un bon joueur (drift, sans erreur) gagne toujours, avec 1,4 à 3 s d'avance en 2 tours sur trois circuits, comme avant. Une grosse erreur (chute, demi-tour) ne se rattrape pas : les bots ne s'arrêtent pas.

## Mesures (simulation headless)

**Protocole.** Vrai `RaceManager`, 3 tours, 7 bots `BotDriver`, sans objets. Circuits Hambourg, Rome et Lyon ; graines 7, 21 et 42, soit 9 courses par case, moyennées. Paris est écarté : l'humain scripté y est anormalement lent, 12 % derrière l'expert.

**Humains scriptés** (`packSim.ts`), qui partent de la dernière place de la grille :
- « moyen » : profil de pilotage Élysée, gaz coupé au-delà de 90 % de vmax. Il atteint 95,5 % de la vitesse de la référence experte sur un tour seul.
- « lent » : profil 100cc, skill 0,5, gaz coupé au-delà de 85 % de vmax. Il atteint 87 % de cette vitesse.

**Définitions des colonnes.**
- « plus proche » : écart moyen (s) au bot le plus proche.
- « seul » : part du temps sans aucun bot à moins de 3 s.
- « devant / derrière » : nombre moyen de bots à moins de 3 s devant le dernier humain / derrière le premier.

« Avant » = code v0.7 : rubber-banding historique et profil 50cc d'origine.

### 1 humain

| Niveau | Humain | Plus proche (s) avant → après | Seul avant → après | Bots à < 3 s devant / derrière, après | Place moyenne avant → après | Meilleur bot − humain (s), après |
|---|---|---|---|---|---|---|
| 50cc | moyen | 0,92 → 1,37 | 6 % → 8 % | 0,55 / 2,47 | 3,6 → **1,4** | +0,9 (l'humain gagne) |
| 50cc | lent | 2,01 → **0,97** | 24 % → **6 %** | 1,80 / 1,99 | 6,9 → 4,3 | −3,9 |
| 100cc | moyen | 1,38 → **0,98** | 11 % → **3 %** | 2,57 / 0,99 | 7,0 → 6,8 | −6,4 |
| 100cc | lent | 4,08 → **2,18** | 61 % → **23 %** | 1,83 / 0,14 | 7,9 → 7,8 | −10,7 |
| 150cc | moyen | 2,30 → **1,57** | 38 % → **15 %** | 2,05 / 0,57 | 7,8 → 7,0 | −9,6 |
| 150cc | lent | 6,12 → **3,29** | 87 % → **54 %** | 0,96 / 0,05 | 8,0 → 7,7 | −17,6 |
| Élysée | moyen | 4,31 → **2,38** | 68 % → **23 %** | 1,75 / 0,24 | 8,0 → 8,0 | −15,0 |
| Élysée | lent | 7,59 → **5,28** | 95 % → 85 % | 0,38 / 0,00 | 8,0 → 8,0 | −19,2 |

Le 50cc « moyen » se rapproche un peu en moyenne (0,92 → 1,37 s) : avant, l'humain restait coincé au milieu des bots ; désormais il gagne avec 2 à 3 bots dans son sillage.

### 2 humains (moyen + lent)

| Niveau | Plus proche (s) | Seul | Bots entre les 2 humains | Places (moyen / lent) |
|---|---|---|---|---|
| 50cc | 5,75 → **1,66** | 47 % → **15 %** | 2,50 → **3,87** (écart moyen entre humains 17,5 s) | 3,8 / 8,0 → 1,4 / 6,1 |
| 100cc | 6,57 → **3,10** | 52 % → **36 %** | 0,55 → **2,90** | 6,4 / 8,0 → 4,1 / 8,0 |
| 150cc | 7,94 → **4,87** | 74 % → **49 %** | 0,11 → **1,19** | 6,9 / 8,0 → 5,9 / 8,0 |
| Élysée | 9,28 → **5,89** | 85 % → **52 %** | 0,27 → **0,72** | 6,8 / 8,0 → 6,3 / 8,0 |

### Ordre des niveaux (humain moyen)

| Niveau | Place moyenne | Lecture |
|---|---|---|
| 50cc | 1,4 | gagne |
| 100cc | 6,8 | course disputée |
| 150cc | 7,0 | battu, mais au contact |
| Élysée | 8,0 | battu de 15 s par le meilleur bot |

Le meilleur bot devance l'humain moyen de −0,9 s en 50cc, 6,4 s en 100cc, 9,6 s en 150cc et 15 s en Élysée. Les tests vérifient que l'humain moyen bat le bot médian sur chaque circuit en 50cc et que le meilleur bot Élysée le devance d'au moins 5 s.

## Raccourcis et peloton

Un bot qui lève le pied (effort < `AI_SHORTCUT_PACK_MIN_EFFORT` = −0,1 : lièvre trop loin devant, poursuivant
bridé par `pressCap`, bot libre en avance) ne prend pas de raccourci. Il renonce aussi à une prise décidée si
l'effort passe sous ce seuil avant la bascule sur la route. Le tirage de raccourci utilise un flux aléatoire
séparé : une décision « non » ne modifie pas le pilotage, donc les simulations restent comparables
(docs/SHORTCUTS.md § Bots).

## Vol plané

_Code : `src/ai/glidePlan.ts` (zones, prédiction, choix de ligne), `src/ai/BotDriver.ts` (élan, vol), constantes `AI_GLIDE_*` dans `src/ai/aiTuning.ts`. Tests : `tests/unit/ai-glide.test.ts`._

Un bot n'agit que par `KartInput` : direction, drift (piquer), frein (se redresser), figure. Aucune aide physique.

1. **Élan** (70 m avant le tremplin) : il s'aligne sur sa propre ligne, ne lance plus de drift à moins de 30 m. L'envie d'anneaux est tirée une fois par passage ; s'il en veut, il décolle du côté du premier.
2. **Décollage** : une figure au plus, seulement si elle se termine avant l'ouverture.
3. **Vol** : il simule plusieurs vols (postures, visées, anneaux) avec les formules du moteur et garde le moins coûteux en temps qui se pose sur la piste. Il recalcule régulièrement et finit nez dans l'axe.
4. **Anneaux** : suivis seulement si la ligne ne coûte pas plus de 0,05 s face à la meilleure ligne sûre.

| Niveau | Envie d'anneaux | Figure | Erreur de visée | Nouveau calcul | Piqué / redressé optimisés |
|---|---|---|---|---|---|
| 50cc | 0 | 0,30 | 1,5 m | 0,40 s | non |
| 100cc | 0,15 | 0,55 | 1,0 m | 0,30 s | non |
| 150cc | 0,65 | 0,85 | 0,5 m | 0,25 s | oui |
| Élysée | 0,95 | 1 | 0,15 m | 0,18 s | oui |

L'envie d'anneaux est multipliée par 1 + 0,4 × (agressivité − prudence), plafonnée à 0,98.

**Peloton.** Un bot qui lève le pied (effort < −0,1) renonce aux anneaux et garde la ligne sûre, comme pour les raccourcis.

**Raccourcis.** L'estimation du gain parcourt en vol toute ligne qui franchit un tremplin `glide` : ni freinage pour un virage survolé, ni drift, ni pad survolé, puis boost d'atterrissage. Écart avec un vrai kart : au plus 0,4 s dans les tests.

**Objets en vol.** Seulement ceux qui ont un sens en l'air : bouclier (si un projectile menace), langue de bois, sondages téléguidés, censure, grève, référendum. Les autres attendent l'atterrissage.

## Limites

- **Autorité bornée (voulu).** Un humain « lent » (87 %) en 150cc ou en Élysée reste seul 54 à 85 % du temps : même avec −8 % de vmax et le lever de pied, les lièvres ne peuvent pas l'attendre sans un ralentissement visible. Les niveaux restent ainsi marqués.
- **Fin de course.** À l'arrivée, les écarts se rouvrent en 150cc et Élysée : les bots retrouvent leur pilotage naturel dans le dernier tiers du dernier tour.
- **Simulation sans objets.** Les objets resserrent encore le peloton en jeu réel.
- **Bruit.** L'humain scripté double mal en peloton, et une course isolée varie fortement (chocs, raccourcis). Les tests unitaires ne vérifient que des moyennes et des tendances.
- **Vitesse de référence.** Les écarts « en secondes » utilisent une vitesse fixe (0,8 × vmax des humains). Sur un circuit très sinueux, 1 s affichée vaut un peu plus d'une seconde réelle.
