# Performances — profil et optimisations (agent-engine-dev, 20/12/2026)

Retour PO : « le jeu lagge » sur Mac Retina (Chrome). Les mesures headless précédentes (DPR 1, vsync) masquaient le coût.

## Protocole de mesure
- Chrome installé via Playwright (`channel: 'chrome'`, ANGLE Metal, **Apple M2**), `deviceScaleFactor: 2`, fenêtre 1600×1000
  (canvas 3200×2000 avant, 2400×1500 après), `--disable-gpu-vsync --disable-frame-rate-limit` (pas de plafond 60 Hz).
- Build de prod servi sur un port libre (4191 = avant, 4193 = après), `?nosw`.
- Par circuit : course de 8 karts, joueur en autopilote, 3 s de chauffe (compilations) puis 8 s de mesure (temps entre rAF,
  coût par système en instrumentant les méthodes, `renderer.info`, tas JS via `performance.memory`, mutations DOM du HUD
  via MutationObserver), puis profils CDP (CPU échantillonné + allocations) sur un build non minifié.
- La machine était partagée avec d'autres agents (builds/tests en parallèle) : avant/après **entrelacés** circuit par circuit,
  deux tours, moyennes ci-dessous. p95/p99 restent bruités (± 3 ms).
- `gl.finish()` ne bloque pas dans Chrome (0 ms) : le temps GPU n'est pas mesurable directement. Il apparaît comme du
  « CPU » bloqué dans les appels GL (`uniformMatrix4fv`, `drawArrays`) quand le tampon de commandes est plein. Preuve du
  goulot GPU : à DPR 2, `render()` coûte 5–12 ms de « CPU » ; à pixelRatio 1,5 + ombres 1024, 2,8 ms.

## Avant / après (moyenne de 2 tours, ms, DPR 2)
| Circuit | moy. avant | p95 | p99 | render() | reste JS | draw calls | triangles | tas Ko/frame | DOM/frame | moy. après | p95 | p99 | render() | reste JS | draw calls | triangles | tas Ko/frame | DOM/frame |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| test | 8.2 | 15.5 | 21.2 | 3.9 | 1.07 | 124 | 114k | 159 | 1.9 | 4.9 | 13.1 | 18.3 | 2.1 | 0.65 | 115 | 113k | 104 | 0.8 |
| lyon | 8.0 | 12.9 | 17.1 | 5.9 | 0.71 | 133 | 250k | 150 | 1.9 | 5.7 | 12.7 | 16.4 | 3.4 | 0.65 | 128 | 249k | 99 | 0.8 |
| hambourg | 6.9 | 11.3 | 15.8 | 5.0 | 0.76 | 131 | 216k | 148 | 1.7 | 4.7 | 10.2 | 16.2 | 2.6 | 0.65 | 125 | 215k | 94 | 0.6 |
| monistrol | 7.6 | 13.6 | 21.1 | 5.5 | 0.73 | 134 | 266k | 166 | 1.8 | 4.7 | 9.6 | 15.9 | 3.1 | 0.57 | 128 | 265k | 108 | 0.6 |
| lille | 7.3 | 11.7 | 16.8 | 5.4 | 0.68 | 133 | 242k | 157 | 1.9 | 4.7 | 11.6 | 17.4 | 2.6 | 0.54 | 128 | 241k | 96 | 0.8 |
| paris | 7.3 | 13.0 | 18.2 | 5.2 | 0.62 | 130 | 249k | 146 | 1.8 | 4.1 | 6.8 | 14.4 | 2.7 | 0.50 | 124 | 248k | 89 | 0.6 |
| rome | 7.0 | 14.4 | 20.4 | 4.4 | 0.75 | 137 | 263k | 135 | 1.9 | 4.1 | 8.9 | 15.6 | 2.4 | 0.59 | 132 | 262k | 90 | 0.7 |

Le 2e tour « après » (avec la correction des passes DoubleSide/ombres) descend à 64–82 Ko/frame de tas. e2e
`tests/e2e/perf.spec.ts` (préréglage Haute, DPR 2) : Paris moy. 5,0 / p95 15,3 ms ; Rome moy. 5,1 / p95 14,6 ms ;
0 programme compilé en course. Sous charge (1re mesure, machine occupée), Paris à DPR 2 était à moy. 16,3 / p95 32 ms
contre 7,7 / 17,5 ms à pixelRatio 1,5 : c'est le scénario « ça lagge » d'un Mac moins puissant que le M2.

## Constats (Paris, avant)
- **Remplissage GPU** : pixelRatio 2 (4× les pixels d'un écran standard) + MSAA + ombres 2048 → `render()` 5–12 ms.
- **Re-sélection du programme à chaque draw** (three.js `setProgram` → `getProgram` → `getParameters` + clé de cache) :
  ~45 Mo alloués / 5 s et l'essentiel du temps CPU de rendu, trois causes :
  1. le matériau toon « structure » (`TrackBuilder`) partagé entre Mesh, InstancedMesh et InstancedMesh+instanceColor ;
  2. matériaux **transparents DoubleSide** (objets `shields`/`rautes`/`ipponRings`, halos) : three dessine 2 passes en
     basculant `side` + `needsUpdate` à chaque draw ;
  3. **passe d'ombre** : un seul matériau de profondeur partagé entre projecteurs instanciés et non instanciés.
- **Compilations en course** : 2 à 6 nouveaux programmes après le départ (objets, karts estompés), saccades > 33 ms au
  démarrage ; ANGLE/Metal finalise en plus les pipelines au 1er draw (`getProgramInfoLog` 200 ms / 5 s).
- Coûts JS par frame (hors rendu) faibles : physique 8 karts × 120 Hz + IA + objets ≈ 0,4 ms à 60 FPS ; HUD 0,05 ms ;
  minimap 0,05 ms ; particules 0,08–0,12 ms ; HeadLook/modèles 0,09 ms ; audio 0,005 ms. Pas de lecture de layout dans
  la boucle (aucun `getBoundingClientRect`/`offsetWidth` hors aperçu du menu). `speechSynthesis` : appels ponctuels.
- 4 pools de particules toujours dessinés même vides (4 draw calls + upload de 2 400 points / frame).
- Compteur FPS du HUD réécrit à chaque frame. Le reste du HUD n'écrit déjà que sur changement (chrono et vitesse
  changent vraiment à chaque frame).
- Textures 32–39, géométries 84–89, programmes 25→32, 111 meshes dont 26 instanciés, 31–39 projecteurs d'ombre,
  draw calls 115–137 (< 150 ✅).
- Pas fixe : `MAX_STEPS_PER_FRAME` = 8 (jusqu'à 67 ms de simulation rattrapée dans une seule frame).

## Optimisations livrées (par gain)
1. **pixelRatio plafonné à 1,5 + préréglages + résolution dynamique** (`src/render/Quality.ts`) : −44 % de pixels à DPR 2.
   Auto (défaut) : paliers 1,5 → 1,25 → 1,0 (ombres 1024) → 0,85 si moyenne > 17,5 ms sur 1 s ; remonte si < 12 ms
   (ou travail < 8 ms sur écran 60 Hz vsync) ; délai de 2 s entre changements ; remontée bloquée 8 s après une baisse,
   doublée à chaque rechute. Haute (1,5 / 2048), Moyenne (1,25 / 1024 / particules 70 % / LOD 75 %),
   Basse (1,0 / sans ombres / particules 50 % / LOD 50 %). Panneau **Graphismes** (touche G, `src/ui/GraphicsSettings.ts`),
   persisté (`elysee-kart.graphics`). Mobile : si `src/mobile` applique un préréglage ≠ high, `game.graphics.setManaged(false)`
   lui laisse la main (`main.ts`).
2. **Plus de re-sélection de programme par draw** (`src/render/materialVariants.ts`) : clone par variante de shader des
   matériaux partagés du circuit (`splitSharedMaterials`, au chargement), `forceSinglePass` sur les transparents DoubleSide,
   `customDepthMaterial` dédié aux InstancedMesh projetant une ombre (`optimizeRenderPasses`, à chaque course).
   Rendu inchangé (captures avant/après comparées). `render()` −45 % de CPU, allocations ÷2.
3. **Préchauffage des shaders** (`src/render/warmup.ts`) : `renderer.compile` de toute la scène (objets masqués, karts
   estompés) + un vrai rendu limité à 1 pixel par scissor (finalise les pipelines Metal) au lancement de la course.
   0 programme compilé pendant la course (e2e).
4. Pools de particules vides masqués (−4 à −9 draw calls). FPS du HUD à 4 Hz (DOM 1,9 → 0,6 mutation/frame).
   `MAX_STEPS_PER_FRAME` 8 → 5 (spirale de la mort bornée à 41 ms simulés/frame).

## Non fait / à suivre
- `src/ui/Minimap.ts` : repris par l'agent « têtes sur la minimap » (20–30 Hz + sans allocation), non modifié ici.
- Décor fusionné : frustum culling vérifié sur les objets, mais les gros merges du circuit (`src/track/**`) restent rendus
  en entier ; les découper en tuiles (agent-track-artist) réduirait les triangles (≈ 250 k) — gain GPU modéré.
- `matrixAutoUpdate = false` sur le décor statique (`updateMatrixWorld` ≈ 0,1 ms/frame) : à faire côté track, qui sait
  ce qui est animé.
- Allocations restantes (~65 Ko/frame) : liaisons WebGL de Chrome (`uniformMatrix4fv`), tri des objets transparents de
  three, `BotDriver.update` (src/ai), `Kart.step` (nombres flottants en boîte) ; GC mineurs < 1 ms.
- DESIGN.md (§ boucle, § mobile) mentionne encore `MAX_STEPS_PER_FRAME = 8` → à mettre à jour par agent-game-designer.

# Énergie, passe 1 : cadence et écrans calmes (22/12/2026)

Retour PO : « ça rame un peu, ça fait chuter la batterie, ça fait chauffer les appareils ». L'indicateur n'est plus le
temps par image mais le **temps occupé par seconde réelle** : (CPU + GPU par image) × images par seconde.

## Mesure
- Apple M2, Chrome headless (ANGLE Metal), 1440×900 à DPR 2 ; mobile : iPhone 13 paysage émulé, CPU ralenti ×4.
- GPU : `EXT_disjoint_timer_query_webgl2` autour de chaque `render()` de la scène (hors aperçu du pilote et composition).
  CPU : durée de `runFrame` et `TaskDuration` du fil principal (CDP). Chrome entier : somme des `cpuTime`
  (`SystemInfo.getProcessInfo`), y compris services et processus GPU.
- 3 passages de 8 s par état, versions alternées (ordre inversé un passage sur deux) sur une machine partagée :
  charge de 6 à 71. Médiane [min-max]. Le CPU varie du simple au double selon la charge et la fréquence du processeur ;
  le GPU est bien plus stable. Un écart de CPU inférieur à la dispersion n'est pas un résultat.
- Écran 120 Hz **simulé** (rAF remplacé par une minuterie alignée sur 8,33 ms) : aucun écran 120 Hz sur la machine.
- Mobile : le ralentissement ×4 occupe lui-même le processeur, la colonne « Chrome entier » n'y est pas exploitable.
- La batterie d'un vrai téléphone n'est pas mesurée.

## Avant / après (ms par seconde réelle)
| État | images/s | GPU | fil principal | Chrome entier |
|---|---|---|---|---|
| Titre | 60 → 30 | 209 [205-239] → 58 [48-101] | 65 [48-92] → 52 [50-68] | 190 [143-280] → 163 [157-209] |
| Choix du pilote | 60 → 30 | 210 [209-230] → 53 [51-66] | 96 [80-122] → 57 [47-60] | 341 [286-424] → 213 [172-217] |
| Salon en ligne | 60 → 0 | 212 [209-313] → 0 [0-0] | 94 [69-142] → 4 [4-4] | 281 [208-380] → 20 [16-21] |
| Course Lyon | 60 → 59 | 252 [248-262] → 258 [239-270] | 164 [111-181] → 155 [76-194] | 524 [363-660] → 528 [284-650] |
| Course Marseille | 60 → 60 | 231 [179-235] → 227 [223-229] | 126 [69-193] → 138 [67-200] | 450 [274-638] → 469 [244-666] |
| Course Monistrol | 59 → 60 | 246 [229-254] → 254 [254-277] | 143 [137-237] → 128 [122-234] | 499 [475-779] → 456 [413-827] |
| Pause | 60 → 0 | 229 [227-266] → 0 [0-0] | 63 [59-157] → 4 [3-6] | 200 [191-444] → 17 [16-19] |
| Écran partagé (Lyon) | 60 → 60 | 239 [234-239] → 238 [227-241] | 157 [121-256] → 164 [126-253] | 493 [393-810] → 548 [421-774] |
| Titre, 120 Hz simulé | 120 → 30 | 437 [355-477] → 58 [58-71] | 113 [68-244] → 45 [26-82] | 305 [198-617] → 146 [80-238] |
| Course Lyon, 120 Hz simulé | 120 → 60 | 501 [487-515] → 245 [244-262] | 172 [98-345] → 114 [86-222] | 490 [312-950] → 402 [274-765] |
| Mobile ×4, titre | 60 → 30 | 72 [70-72] → 29 [28-29] | 199 [102-391] → 182 [174-239] | 952 [877-1099] → 945 [940-1004] |
| Mobile ×4, course Lyon | 60 → 60 | 111 [111-112] → 110 [110-110] | 530 [453-642] → 522 [398-675] | 1177 [1118-1306] → 1195 [1064-1270] |

En course sur un écran 60 Hz, rien ne change encore : c'est l'objet de la passe 2 (qualité automatique avec marge, rendu).

## Livré
1. **Limiteur** (`src/core/FrameLimiter.ts`) : une image sur N rafraîchissements, N entier, donc jamais d'alternance.
   60 Hz → 60, 120 → 60, 240 → 60, 144 → 72, 75 → 75, 90 → 45 : un dépassement de 30 % est toléré (`CAP_SLACK`), pour ne pas
   tomber à 37 images par seconde sur un écran 75 Hz ; « Sans limite » en réglage. Graphismes › Images par seconde, mémorisé (`elysee-kart.fpsCap`). Physique à pas fixe inchangée.
   Les seuils de la résolution dynamique et du repli mobile suivent la cadence visée.
2. **Écrans calmes** (`src/core/framePlan.ts`) : menus et tableau final à 30 images par seconde, démo à pixelRatio 1 ;
   démo figée sous un panneau (salon en ligne, Atelier, réglages, Grand Prix) ou après 60 s sans action ; pause et
   téléphone en portrait : aucun dessin. Une action ou un réglage redessine pendant 0,35 s.
   Quand rien n'est dessiné, la boucle passe sur une minuterie : un rAF en attente force Chrome à préparer une image
   vide à chaque rafraîchissement (60 « commits » par seconde mesurés en pause, 0 ensuite).
3. **Onglet masqué** : contexte audio suspendu, voix coupées ; l'hôte en ligne simule sans calcul visuel et garde son
   contexte audio.
- Corrigé au passage : en écran partagé, un changement de palier dynamique relevait le pixelRatio au-dessus de 1.

# Énergie, passe 2 : la course (23/12/2026)

## Où part le GPU en course
Coupure d'un élément à la fois (M2, 1440×900 à DPR 2, préréglage Haute, Lyon et Monistrol). Ordres de grandeur, dispersion
de quelques points :
| Élément coupé | Mac | Téléphone émulé |
|---|---|---|
| Passe d'ombres | −18 à −30 % | −17 à −28 % |
| Réception des ombres (5 lectures par pixel) | −7 à −22 % | −8 à −16 % |
| pixelRatio 1,5 → 1,25 | −18 à −25 % | −10 % |
| Antialias | −15 à −30 % | −5 % |
| Transparents, pièces, particules, terrain | 0 à −8 % | — |
| Scène vide (coût fixe : écran, composition) | reste 35 à 55 % | reste 20 à 30 % |

Le temps GPU en ms dépend de la fréquence du processeur graphique, qui baisse quand il est peu chargé : on compare des
rapports à une charge étalon dessinée dans la même image, sur des images identiques (hasard et temps figés).

## Livré
1. **Ombres** (`src/render/shadowFocus.ts`, `shadowShader.ts`) : zone de 28 m autour d'un point 10 m devant le kart au lieu
   de 38 m centrés sur lui, carte 1536 au lieu de 2048 : même finesse au sol. 3 lectures par pixel, 5 seulement dans les
   bords d'ombre. Zone calée sur la grille de texels, contre le scintillement des bords.
2. **Qualité automatique avec marge** (`src/render/Quality.ts`) : descend si plus de 62 % du temps est occupé pendant 3 s
   (ou si des images sont en retard), remonte sous 36 % pendant 5 s. Testé sans oscillation sur toute la plage de charge.
   Le temps GPU vient d'un sondage (`GpuTimer.ts`, une image sur 12) là où le navigateur le permet ; ailleurs (Safari,
   Firefox) seuls le processeur et les retards comptent. Le téléphone suit les mêmes règles, avec ses paliers.
3. **Automatique plafonnée à 1,25** ; « Haute » reste à 1,5. Un seul commit, réversible.
4. **Économie de batterie** : 30 images par seconde et qualité Basse, dans Graphismes et en pause, mémorisée
   (`elysee-kart.eco`). Proposée une fois par visite, hors course, si l'appareil est débranché sous 30 % (`EcoPrompt.ts`,
   navigateurs qui donnent la batterie). Choisir une qualité ou une cadence la quitte.
5. Écran partagé : la carte d'ombres garde sa taille quand la qualité change.

## Essayé et écarté
- **Décor découpé en tuiles** : aucun gain de plus sur Mac ; sur téléphone −5 à −15 % de GPU, mais 15 à 30 draw calls de
  plus, donc du processeur, et Lyon à la limite des 150.
- **Ombres une image sur deux** : −7 à −12 %, mais l'ombre du kart décroche de 0,5 m à pleine vitesse.
- Ne pas remplir la couleur de la carte d'ombres : aucun gain mesurable.

## Avant / après
Qualité automatique, 3 passages de 8 s par état, versions alternées, médiane [min-max] en ms par seconde réelle, charge de la
machine 8 à 33. Même méthode que la passe 1 ; la base est la passe 1 fusionnée. Au 3e passage la machine était chargée : les
deux versions ont baissé leur qualité, ce qui tire les minimums vers le bas.
| État | GPU | fil principal | pixelRatio par passage |
|---|---|---|---|
| Course Lyon | 259 [179-279] → 191 [152-202] | 151 [114-230] → 122 [112-215] | 1.5/1.5/0.85 → 1.25/1.25/0.85 |
| Course Marseille | 237 [156-265] → 166 [157-170] | 146 [133-195] → 138 [130-204] | 1.5/1.5/1 → 1.25/1.25/0.85 |
| Course Monistrol | 251 [231-307] → 188 [159-206] | 166 [117-223] → 151 [140-228] | 1.5/1.5/1 → 1.25/1.25/0.85 |
| Écran partagé (Lyon) | 240 [235-260] → 226 [225-238] | 157 [113-263] → 194 [122-222] | 1/1/1 → 1/1/1 |
| Pause | 0 [0-0] → 0 [0-0] | 4 [3-5] → 4 [2-6] | 1.5/1.5/1.5 → 1.25/1.25/1.25 |
| Titre | 68 [59-76] → 57 [51-76] | 50 [43-86] → 47 [47-77] | 1/1/1 → 1/1/1 |
| Choix du pilote | 71 [65-116] → 51 [49-67] | 59 [57-104] → 58 [47-98] | 1/1/1 → 1/1/1 |
| Mobile ×4, course Lyon | 119 [116-121] → 105 [105-106] | 797 [594-830] → 663 [644-845] | 1.5/1.5/1.5 → 1.25/1.25/1 |
| Mobile ×4, course Monistrol | 124 [121-127] → 72 [68-108] | 822 [574-889] → 834 [489-893] | 1.5/1.5/1.5 → 1.25/0.85/1 |

- GPU en course sur Mac : −25 à −30 % sur les trois passages, −27 à −33 % sur les deux passages au calme. L'essentiel vient
  du plafond à 1,25. Les ombres seules, en « Haute », donnent un résultat trop dispersé pour être chiffré (−29 à +14 %).
- Processeur : aucun gain démontré, les écarts sont dans la dispersion.

# Énergie, passe 3 : le téléphone (23/12/2026)

## Où partait le processeur
Trace Chrome du fil principal en course (Paris, iPhone 13 émulé, processeur ×4) : 460 ms/s, dont
- **l'interface, environ 165 ms/s.** `textContent =` remplaçait le nœud du chrono à chaque image, et ce changement de
  structure faisait réévaluer les règles CSS `:has()` : style recalculé pour 25 éléments, menus cachés compris (86 ms/s) ;
- **le rendu, environ 180 ms/s** pour 146 draw calls : 73 pour les karts (hors visages et contour), 19 pour des groupes
  d'objets vides.
La passe 2 croyait l'interface négligeable : le profil JavaScript ne montre pas le travail natif qu'elle déclenche.

## Livré
1. **HUD** : texte écrit dans le nœud existant (`src/ui/dom.ts` ; à utiliser pour tout texte qui change souvent), chrono à
   20 écritures par seconde, mini-classement réécrit ligne par ligne, plus de parcours de la page (`querySelector`) ni de
   mise en page forcée (`innerHeight`) à chaque image. Recalcul de style : 86 → 4 ms/s.
2. **Karts en 3 draw calls** (`src/render/KartBatch.ts`) : caisses, corps, têtes et roues passent par deux `BatchedMesh`
   qui recopient les matrices des pièces animées. Géométries et matériau inchangés, sommets communs partagés. Visage et
   contour du joueur restent à part ; un kart estompé ou éliminé reprend ses propres pièces. Fantôme, aperçus et Atelier
   ne passent pas par le lot. Les matrices partent au GPU avant toute passe de dessin (`upload`) : laissées à three, elles
   partaient au milieu de la passe d'affichage (GPU : 5 à 8 % de plus, sans doute parce que la passe est interrompue). Aucun modèle simplifié au loin : inutile, les pièces ne coûtent plus de draw call.
3. **Groupes d'objets vides** écartés par leur couche (`EmptyPools`), y compris ceux des futurs objets.
4. **Antialias** coupé en Basse et en économie de batterie, au lancement suivant (WebGL le fixe à la création).
5. **Temps GPU sans extension** : barrière `fenceSync` sur Safari et Firefox (`GpuTimer.ts`). L'extension de Chrome est
   bien disponible sans option de lancement (Chrome 159, macOS). Barrière contre chronomètre dans Chrome, de pixelRatio
   0,85 à 3 : 3,4 contre 2,0 ms ; 5,1 / 2,7 ; 7,3 / 6,7 ; 10,4 / 7,6. C'est une borne haute, la qualité baisse donc un peu
   plus tôt. WebKit : 1,6 → 2,6 → 3,5 → 5,7 ms sur la même plage. Firefox non testé (non installé).

## Avant / après
Médianes [min à max], versions alternées dans la même session, machine partagée (charge médiane 6 à 7, pointes à 40),
qualité figée à ×1,25, 60 images par seconde des deux côtés. Aucun passage écarté. Fil principal = JavaScript, style,
mise en page et préparation de l'affichage, en ms par seconde réelle.

| Téléphone émulé (processeur ×4), 8 karts | Avant | Après | Écart médian par paire | Paires à −25 % ou mieux |
|---|---|---|---|---|
| Paris, fil principal | 361 [225-633] | 229 [116-437] | −38 % | 13 sur 16 |
| Monistrol, fil principal | 366 [246-662] | 235 [137-407] | −37 % | 13 sur 16 |
| Lyon, fil principal | 453 [324-653] | 200 [139-342] | −48 % | 7 sur 7 |
| Paris / Monistrol / Lyon, JavaScript seul | 215 / 212 / 244 | 170 / 171 / 142 | −20 / −20 / −36 % | |
| Paris / Monistrol / Lyon, GPU | 97 / 108 / 99 | 94 / 106 / 94 | −4 / −2 / −5 % | |

| Mac, qualité Auto (4 paires, charge 8 à 18) | Avant | Après | Écart médian par paire |
|---|---|---|---|
| Paris, fil principal | 147 [119-163] | 102 [98-105] | −28 % |
| Écran partagé, fil principal | 160 [137-196] | 127 [90-141] | −27 % |

GPU du Mac : pas d'écart net (+5 % à Paris, −2 % en écran partagé, dans la dispersion). Écran titre et pause : pas d'écart net (2 ou 3 passages, avant le dernier commit).
Draw calls à 8 karts, téléphone émulé : Paris 146 → 55 en moyenne (79 au plus), Lyon 143 → 50 (85 au plus).

## À suivre
- Visages (8) et étiquettes (7) : fait, voir « Visages et étiquettes : 2 draw calls ».
- Circuit : 21 draw calls à Paris (+ 7 d'ombres), chacun avec son matériau, donc les plus chers. À voir côté circuits.
- `:has()` sur `html` et `#hud` : chaque changement de structure du HUD reste coûteux ; préférer une classe posée en JS.

## Téléphone en ligne (2026-12-23)

_Remplacé par « En ligne : la fluidité avant l’image » ci-dessous._

Retour du product owner : ça lague. En ligne sur téléphone, Auto part de la qualité Basse (résolution 1, sans ombres, moitié moins de particules, détails coupés plus tôt) au lieu d'attendre les saccades, et peut descendre à 0,85. Haute ou Moyenne choisies à la main sont respectées. Hors ligne, rien ne change. Effet sur un vrai téléphone : non mesuré.

## Paris allégé (2026-12-24)

Chrome 1280×720, qualité Auto, 8 karts, tour complet par pas de 20 m. Triangles affichés, ombres et karts compris (les 7 rivaux tirés au sort font varier le total de ± 10k). Un kart qui lance son pouvoir ajoute des appels.

| | Paris avant | Paris après | Grève avant | Grève après |
|---|---|---|---|---|
| Triangles au départ | 255k | 169k | 456k | 260k |
| Triangles, pire endroit du tour | 273k | 201k | 503k | 276k |
| Triangles, moyenne du tour | 247k | 148k | 370k | 204k |
| Appels, pire endroit | 76 | 77 | 104 | 92 |
| Textures du circuit (Mo, mipmaps compris) | 33,1 | 15,7 | 47,1 | 19,2 |
| Géométrie (Mo) | 12,5 | 13,8 | 16,6 | 17,6 |

- Manifestants : trois silhouettes (158, 60, 30 triangles) dans les mêmes tampons ; la plage dessinée est choisie avant chaque rendu, donc pour chaque caméra. Ombres : silhouette moyenne.
- Gros maillages (`cullByRange`) : triangles triés par cases de 40 m, seule la plage visible est dessinée, dans l'image comme dans la zone d'ombre.
- Textures : un atlas pour la ville, le Louvre et les enseignes ; façades haussmanniennes à 33 px par mètre ; pancartes en masque à un canal (deux couleurs par pancarte, même finesse). Les outils qui comptent 4 octets par pixel affichent 29,7 Mo pour la grève.
- Pas de réduction des textures propre au téléphone : aucun mécanisme n'existe dans `src/track/`.

## Lille et la Braderie allégés (2026-12-24)

Mêmes conditions que pour Paris : Chrome 1280×720, qualité Auto, 8 karts regroupés devant la caméra, tour complet par pas de 20 m, ombres et karts compris (± 10k selon les rivaux).

| | Lille avant | Lille après | Braderie avant | Braderie après |
|---|---|---|---|---|
| Triangles au départ | 286k | 129k | 373k | 187k |
| Triangles, pire endroit du tour | 315k | 223k | 413k | 271k |
| Triangles, moyenne du tour | 292k | 143k | 352k | 175k |
| Appels, pire endroit | 46 | 53 | 96 | 82 |
| Géométrie (Mo) | 15,2 | 7,8 | 37,9 | 17,5 |
| Textures du circuit (Mo, mipmaps compris) | 9,1 | 9,1 | 20,2 | 11,9 |

- Géométrie : les coquilles étaient déjà instanciées ; le poids venait des étals (21 Mo, 10 000 petites formes fusionnées). `compactMesh` range normale et couleur sur 4 octets et partage les sommets identiques, sans appel de plus. À appeler en dernier.
- `cullByRange(mesh, cell, true)` : deux plages au lieu d'une, le plus grand trou hors champ est sauté. Le maillage jumeau (`:suite`) partage la géométrie : un outil qui additionne les triangles par maillage compte ces lots deux fois.
- Étals : un triangle disparaît quand son plus long côté passe sous 3 pixels ; dessous des tables retirés. Coquilles et chineurs : de moins en moins nombreux avec la distance, sans palier.
- Enseignes : masque à deux couleurs, quatre quarts dans les quatre canaux d'une texture 2048 × 256, même finesse.
- Construction : environ 0,1 s de plus pour Lille, 0,2 s pour la Braderie (mesure bruitée, machine chargée).

# En ligne : la fluidité avant l'image (24/12/2026)

Demande : « que ce soit jouable est plus important que beau ». Dans leurs parties, l'hôte est un ordinateur et les téléphones sont invités.

## Mesure
Deux pages Chrome sans fenêtre en `?net=loopback` (Apple M2), 8 karts, joueurs en pilotage automatique, mêmes graines avant et
après, versions alternées. Gigue 40 ± 40 ms et 3 % de pertes ajoutées sous `BroadcastChannel`. Processeur ralenti par Chrome :
×4 et ×6 tiennent 60 images par seconde sur ce Mac (5 à 6 ms de travail par image), il faut ×20 pour qu'un poste décroche.
**Ce ralentissement ne touche pas le GPU** : l'effet de la résolution sur un vrai téléphone n'est pas mesuré ici.
« À-coup » = écart entre le déplacement affiché d'un kart et celui que donne sa vitesse, par image.

## Causes
1. **Un poste sous 24 images par seconde ralentissait la course de tous** : 5 pas de simulation par image au plus, le reste
   était perdu. Hôte ×20 : la course avançait à 81 % de sa vitesse, chez lui et chez l'invité. Invité ×20 : son kart
   manquait d'entrées chez l'hôte 4 à 8 fois par seconde.
2. **La gigue faisait trembler les autres karts** : l'horloge d'affichage suivait chaque paquet, avec un retard fixe de
   100 ms. À-coup P95 de 0,18 m par image contre 0,01 sans gigue, pour un déplacement d'environ 0,5 m.
3. **Rendu** : la moitié du travail d'un invité lent (10 à 13 ms sur 17 à 22), surtout à Lille Braderie.
4. Interface (0,1 à 0,3 ms), réseau (moins de 0,1 ms) et réflexion des bots : négligeables, laissés tels quels.

## Livré
- **Temps rattrapé** (`NET_CATCHUP_MAX`, `NET_STEP_BUDGET_MS`) et file d'entrées plus longue, vidée en douceur.
- **`AdaptiveClock`** : retard de 60 ms sur un bon Wi-Fi, 120 à 180 ms dans ces essais, et raccord des extrapolations
  (`PoseBlend`).
- **Mode Fluide** (`ONLINE_LEVELS`, `FluidDecor`), Auto et Basse, en ligne seulement. Décision en une demi-seconde, deux paliers d'un
  coup si l'appareil est loin du compte.

| Palier | Résolution | Coupé |
|---|---|---|
| 0, 1 (ordinateur) | 1,25 puis 1 | rien (ombres 1024 au palier 1) |
| 2 | 1 | ombres, `passants*`, coquilles, nuages, fumigènes ; cortège, étals et chineurs au-delà de 70 m |
| 3 (départ du téléphone) | 0,85 | toutes les foules, petits décors, visages au-delà de 16 m, étiquettes des bots ; étals à 50 m, brouillard × 0,75 |
| 4, 5 | 0,7 puis 0,6 | étals à 35 m, brouillard × 0,6 puis × 0,5 |
| 6 | 0,6 | 30 images par seconde |

- Les ombres se coupent en course **sans recompiler** les matériaux (`ShadowPause` : carte vidée une fois, passe suspendue).
- Envois abandonnés plutôt que mis en file (`NET_BACKLOG_MAX`), cadence réduite pour le seul invité dont la liaison sature.

## Avant / après
Médianes [min à max], 4 passages de 12 s par case, gigue 40 ± 40 ms, 3 % de pertes.

| Invité téléphone, processeur ×20 | Paris avant | Paris après | Braderie avant | Braderie après |
|---|---|---|---|---|
| Images par seconde | 36 [33-48], irrégulières | 29 [29-29] (visées : 30) | 30 [24-37] | 28 [25-29] |
| Images de plus de 50 ms | 2,5 % [1,4-5,3] | 1,2 % [0,3-2,6] | 8,3 % [2,2-12,8] | 1,4 % [0,3-12,3] |
| Travail par image (ms) | 17,0 [12,0-18,5] | 14,4 [12,6-15,5] | 21,9 [17,6-26,1] | 15,4 [14,8-21,1] |
| À-coup des autres karts, P95 (m) | 0,53 [0,32-0,66] | 0,10 [0,09-0,11] | 0,82 [0,46-0,96] | 0,12 [0,09-0,12] |
| À-coup de son kart, P99 (m) | 0,86 [0,73-1,32] | 0,52 [0,21-0,97] | 1,71 [0,97-3,07] | 0,15 [0,09-0,61] |
| Entrées manquantes chez l'hôte (par s) | 4,5 [3,4-6,4] | 0,8 [0,5-1,2] | 8,5 [4,2-11,1] | 0,5 [0-1,8] |

| Braderie, **hôte** ordinateur ×20 | Hôte avant | Hôte après | Invité rapide avant | Invité rapide après |
|---|---|---|---|---|
| Vitesse de la course | 81 % [78-88] | 100 % [100-100] | 81 % [79-87] | 100 % [99-100] |
| Images par seconde | 23 [22-28] | 27 [27-28] | 60 | 60 |
| Images de plus de 50 ms | 12,2 % [5,0-17,9] | 3,9 % [2,9-6,0] | 0 | 0 |
| À-coup des autres karts, P95 (m) | 1,10 [0,66-1,31] | 0,02 [0,02-0,02] | 0,31 [0,27-0,32] | 0,06 [0,05-0,06] |
| Sauts francs du kart de l'invité (12 s) | | | 3 [1-8] | 0 |

Deux postes rapides, même gigue (5 graines, 14 s, Paris) : à-coup des autres karts 0,18 → 0,04 m ; sauts francs du kart de l'invité 4 → 0
sur l'ensemble ; à-coup de son kart inchangé (0,18 → 0,17 m). L'écart entre sa position et celle de l'hôte se résorbe un peu
moins vite (P95 d'environ 0,8 m avant, 1,5 m après) : c'est le prix du lissage. Ces passages-là utilisaient
`NET_SMOOTH_TIME_JITTER` = 0,22 s ; la valeur livrée, 0,14 s, corrige plus vite, mais ce cas n'a pas été remesuré avec elle.

## Mémoire : les circuits déjà joués
`trackCache` ne libérait rien. Sept courses dans six villes, téléphone émulé, ramasse-miettes forcé : tas JavaScript 280 → 75 Mo,
géométries 384 → 258, textures 95 → 76. Sans bots, le compte revient exactement au premier circuit (113 géométries). Le reste
vient des pilotes tirés au sort (3 géométries et une texture chacun, en nombre fini). Un téléphone garde 1 circuit, un ordinateur 3
(`src/core/trackMemory.ts`). C'est une explication plausible des plantages d'un téléphone hôte, **pas une preuve**.
Suite : « Mémoire du circuit affiché », en fin de document.

## À suivre
- Vrai téléphone : palier atteint, chauffe et tenue après 3 courses (`__game.graphics.dynLevel`).
- Un hôte ×20 garde 5 ms de simulation par image : les bots ne pèsent que si l'appareil est très lent, rien n'a été changé.

## Autres villes allégées (2026-12-24)

Chrome 1280×720, qualité Haute (ombres comme en Auto, sans changement de palier), 8 karts regroupés devant la caméra, tour complet par pas de 40 m, ombres et karts compris (environ 54k triangles de karts, identiques avant et après).

| | Triangles, moyenne du tour | Écart | Triangles, pire endroit | Triangles au départ | Appels, pire endroit | Géométrie (Mo) |
|---|---|---|---|---|---|---|
| Lyon | 238k → 143k | −40 % | 294k → 190k | 286k → 163k | 57 → 54 | 15,7 → 7,5 |
| Lyon, nuit | 237k → 143k | −40 % | 293k → 189k | 285k → 162k | 67 → 64 | 20,7 → 11,1 |
| Hambourg | 170k → 125k | −26 % | 207k → 175k | 196k → 134k | 72 → 72 | 14,1 → 6,6 |
| Hambourg, fête du port | 197k → 142k | −28 % | 236k → 196k | 222k → 153k | 78 → 79 | 17,3 → 8,2 |
| Hambourg, pluie | 177k → 133k | −25 % | 213k → 182k | 202k → 140k | 74 → 74 | 14,3 → 6,7 |
| Berlin | 190k → 139k | −27 % | 246k → 209k | 218k → 154k | 68 → 66 | 14,9 → 6,5 |
| Marseille | 214k → 144k | −33 % | 262k → 202k | 218k → 161k | 64 → 59 | 16,5 → 7,8 |
| Bruxelles | 190k → 132k | −30 % | 244k → 210k | 237k → 158k | 68 → 66 | 15,8 → 6,9 |
| Londres | 214k → 145k | −32 % | 262k → 197k | 197k → 132k | 58 → 59 | 14,9 → 6,6 |
| Rome | 226k → 157k | −31 % | 278k → 215k | 191k → 104k | 67 → 72 | 14,3 → 7,0 |
| Venise | 204k → 133k | −35 % | 257k → 174k | 249k → 165k | 72 → 69 | 15,8 → 7,0 |
| Monistrol | 262k → 161k | −38 % | 266k → 208k | 259k → 189k | 51 → 54 | 13,4 → 7,5 |

- `lightenMeshes(root, cases, deuxPlages)` (`props/common/compact.ts`) : `cullByRange` puis `compactMesh` sur les maillages nommés, secteurs compris. À appeler tout à la fin de `createTrack`, après les variantes (la nuit et la pluie retouchent les sommets).
- Calques de route non marqués `bankAware` : relevés après coup dans les virages (`bankDrape.ts`), leurs cases seraient fausses. Ils sont seulement compactés (`Infinity`). La chaussée de Monistrol, dont une teinte dépasse 1, n'est pas touchée.
- Arbres de Hambourg, Berlin, Bruxelles et Rome, conteneurs de Hambourg : `splitInstances`.
- Vérifié : image identique au pixel près avec et sans découpe (3 033 vues, miroir et format large compris). Face à l'ancienne version, les écarts viennent des couleurs sur 8 bits, du seuil toon et de surfaces superposées déjà présentes à Rome.
- Construction du circuit : pas d'écart mesurable (39 à 48 ms pour lancer la course, meilleur de quatre essais).
- Repas et Chambre : non mesurés, laissés tels quels.

# Visages et étiquettes : 2 draw calls (24/12/2026)

Paris, 8 karts, Chrome 1280×720, qualité Haute. Draw calls, avant → après :

| | Visages | Étiquettes | Total au départ | Total en mêlée |
|---|---|---|---|---|
| Solo | 8 → 1 | 7 → 1 | 53 → 41 | 49 → 37 |
| Deux joueurs (deux vues) | 16 → 2 | 13 ou 14 → 2 | 107 → 82 | 109 → 83 |

Inchangés : ombres (4 en solo, 5 à deux) et bulles (une par réplique affichée et par vue, aucune sinon). Totaux « après » hors bulles.
Un kart estompé redessine son visage lui-même : +1, comme ses autres pièces.

- `FaceSheet` : une case par pilote de la course, avec une marge contre le mélange des couleurs au loin ; une géométrie par
  expression dans un `BatchedMesh`. Les textures individuelles ne partent plus au GPU en course (55 → 37 textures à Paris).
- `TagBatch` : un maillage, rectangles posés face à la caméra avant chaque rendu (`scene.onBeforeRender`), donc pour chaque vue.
  Une étiquette modifiée est repeinte seule et seule sa case est envoyée.
- Images fixes comparées : écarts du même ordre qu'entre deux captures de l'ancienne version de près ; de loin, environ
  200 pixels sur 921 600 diffèrent, sans que cela se voie.
- Temps de préparation d'une image, processeur ×4, 5 paires alternées : solo 1,06 → 0,95 ms, deux joueurs 1,99 → 1,73 ms.
  Sur le Mac sans ralentissement, aucun gain mesurable, ni processeur ni GPU. Vrai téléphone : non mesuré.

# Ouverture du jeu : un fichier par ville, le reste à la demande (24/12/2026)

## Mesure
Chrome, 844×390 tactile, première visite, serveur local gzip sous `/elysee-kart/`, `navigator.webdriver` masqué (vrai
comportement des joueurs), médiane de 3. « Lent » : 1,6 Mbit/s, 150 ms, processeur ×4. Titre cliquable = « Jouer »
reçoit réellement le clic. Course = de « Lancer » aux premières images du circuit (décompte ensuite).

| | avant | après |
|---|---|---|
| Téléchargé avant le titre (compressé) | 1 103 Ko | 546 Ko |
| Titre cliquable, lent | 7,2 s | 4,2 s |
| Titre cliquable, sans ralentissement | 0,39 s | 0,33 s |
| Lancer Berlin, ville préchargée, lent | 1,6 s | 1,6 s |
| Lancer Lyon dès l'apparition du titre, rien de préchargé, lent | 1,8 s | 2,8 s |

Le navigateur attend surtout le réseau : le temps d'exécution avant le titre (tâches longues) ne baisse que de 1,2 à 0,9 s.

## Découpage (compressé)
- 13 villes : 16 à 55 Ko chacune, plus `decors` (32 Ko, commun) ; fiches du menu à part (`track/cityMeta.ts`).
- `raceKit` (bots, objets : 46 Ko + 10 Ko partagés avec la Bataille) : demandé dès que le titre répond, attendu avant toute course ;
  la démo du menu roule d'ici là avec les suppléants de `fallbacks.ts`.
- En ligne 42 Ko, Bataille 12 Ko, Atelier 7 Ko : à la première ouverture.
- `three` (153 Ko), `circuit` et les villes gardent leur nom de fichier quand seul le reste du code change.
- Restent dans le premier téléchargement, trop liés au HUD, aux menus ou à `RaceManager` pour leur poids : Conjugaison,
  Grand Prix, tutoriel, fantômes, replay, audio. Les textes anglais et allemands étaient déjà séparés ; le français
  (29 Ko) reste, c'est la langue de repli.

## Règles
- `TrackEntry.create` lève une erreur si la ville n'est pas chargée. `Game.startRace` est immédiat quand tout est là, sinon
  renvoie une promesse (faux : échec, ou joueur parti ailleurs).
- Navigateur piloté (`navigator.webdriver`) : tout est chargé avant que `__game` n'apparaisse, pour que les tests
  restent synchrones. `?alademande=1` garde le vrai chargement (`tests/e2e/chargement.spec.ts`). Vitest charge les villes en important le registre.
- Échec : 3 essais en 2 s, puis « Recharger le jeu » / « Fermer », menu toujours utilisable. Avant le titre, même bouton dans `index.html`.
- Service worker : enregistré 2 s après le titre, deux fichiers à la fois ; un cache par version, celui de la précédente gardé
  pour les onglets encore ouverts, installation refusée si la page en ligne n'est pas celle de sa version.
- En ligne : le salon précharge sa ville ; l'hôte attend au plus `NET_CITY_WAIT` (20 s). L'invité l'annonce avec l'ancien
  message `ready` (`v` vrai ou faux), que les versions précédentes ignorent ; un poste muet est réputé prêt.

# Énergie, passe 4 : batterie basse, attente et silence (24/12/2026)

## Livré
1. **Économie automatique** à 20 % ou moins, au départ d'une course (`GraphicsQuality.autoEco`, `Game.checkBattery`,
   `EcoPrompt`). Non mémorisée ; la réponse du joueur l'est (`elysee-kart.eco` : absent = jamais répondu, `0` = non, `1` = oui).
   « Non merci » à la proposition des 30 % vaut désormais refus durable.
2. **Son** : un oscillateur ou un bruit à volume nul coûte autant qu'un autre. `SilentGate` débranche moteurs, dérapage, vent,
   roulement et voix de vol 2 s après leur silence. Son coupé ou volume général à zéro : contexte audio suspendu. Musique
   à zéro : aucune note créée.
3. **Salon** : voile sombre après 20 s (le fond était déjà figé dès l'ouverture) ; journal réseau réécrit seulement s'il change.
4. **Tableau final** réécrit seulement s'il change (avant : 4 fois par seconde). Podium et spectateur : 30 images par seconde
   après 10 s sans action.
5. **Hôte en ligne à 30 images par seconde** (économie, tableau final) : il calcule à 60 et dessine une image sur deux
   (`drawEvery`). Exceptions : écran de 90 Hz, ou image trop longue à dessiner (plus de 12 ms).

## Mesure
Ce n'est **pas** une mesure de batterie : temps processeur en ms par seconde réelle. Chrome sans fenêtre, M2, 1440×900 à
DPR 2, qualité Moyenne figée, versions alternées, son actif. « Fil principal » : `TaskDuration` (dont `ScriptDuration`) ;
« Chrome entier » : somme des processus, seule colonne qui voit le fil audio.
| État (passages par version) | images/s | fil principal | dont JavaScript | Chrome entier |
|---|---|---|---|---|
| Titre (5) | 30 → 30 | 127 → 135 | 113 → 121 | 573 [549-591] → 469 [465-491], **−18 %** |
| Salon en attente, 30 s (2) | 0,3 → 0,3 | 29 → 21 | 11 → 10 | 368 → 233, **−37 %** |
| Course Lyon (6) | 60 → 60 | 162 → 164 | 125 → 128 | 627 [611-641] → 614 [609-615], −2 % : pas d'écart net |
| Tableau final (4) | 30 → 30 | 140 → 146 | 95 → 107 | 568 [555-621] → 516 [482-554], **−9 %** |

- Fil principal au titre et au tableau final : 4 à 6 % de plus, à chaque passage au titre. Contexte audio suspendu dans les deux versions, l'écart
  disparaît (124 → 123) : il ne vient pas de la boucle de jeu, cause non établie. Le gain vient du fil audio.
- Un septième passage (course et tableau final) est écarté : la machine a changé de régime entre les deux versions (temps divisés par deux).
- Salon, processus de rendu seul : 274 à 334 avec le son, 25 à 27 contexte suspendu. Tableau final, son coupé : −20 à −30 % (Chrome entier).
- Onglet réellement masqué (autre onglet devant, en course) : 0 image, audio suspendu, 4 ms/s de fil principal.
- Le bandeau d'information défile sous le tableau final : 20 à 70 ms/s de Chrome entier, laissé car visible.
- Non mesuré : vrai téléphone, batterie, gain du voile sombre (nul sur un écran LCD à rétroéclairage fixe).

## Garde-fou de poids (`tests/unit/poids-circuits.test.ts`, 24/12/2026)
Chaque circuit du registre et chacune de ses variantes propres (miroir exclu) est construit sous Node et pesé. La liste
vient du registre : une nouvelle ville ou fête est contrôlée d'office. Le test tourne avec `npm test`, donc au déploiement.

| Mesure | Ce qui est compté | Plafond commun |
|---|---|---|
| géométrie | tampons de sommets, d'index et d'instances, une seule fois s'ils sont partagés | 13,5 Mo |
| maillages | `Mesh`, `InstancedMesh`, `Points` et lignes du circuit | 90 |
| triangles | passe principale au pire point : caméra de poursuite (16:9, FOV de pleine vitesse) tous les 20 m, champ de vision, portées par quartier et foules en qualité haute ; hors ombres et karts | 170 k |
| textures | RVBA et mipmaps, canvas factice aux dimensions réelles | 17,5 Mo, 10 textures |

Exceptions (seule la mesure citée change) :

| Carte | Plafonds relevés | Pourquoi |
|---|---|---|
| paris | 15,5 Mo | monuments détaillés |
| paris:strike | 18,5 Mo, 230 k, textures 32,5 Mo et 12 | cortège et pancartes |
| repas | 16 Mo | convives animés |
| lille:braderie | 20 Mo, 135 maillages, 220 k | étals et chineurs sur tout le tour |
| monistrol:conscrits | 210 k, textures 21,5 Mo | chars, foule, banderoles |
| stadtpark:oldtimer | 210 k | public, bottes de paille et vieilles voitures sur un parc déjà boisé |
| rome:antique | 240 k | temples peints, cirque, ola et passants en toge |
| repas:dessert | 210 k | coupes glacées, macarons, pièce montée et ses deux reflets, personnel |
| lyon:night | textures 31,5 Mo | second atlas de façades |
| hambourg:hafenfest | textures 27 Mo | atlas des manèges |
| caventou:ecole | 200 k | enfants, parents, barrières et fanions |

Valeurs au 24/12/2026 (`POIDS=1 npx vitest run tests/unit/poids-circuits.test.ts` les réaffiche) :

| Carte | Géométrie (Mo) | Maillages | Triangles (k) | Textures (Mo) | Textures |
|---|---|---|---|---|---|
| test | 3,7 | 9 | 43 | 0,7 | 4 |
| lyon | 7,5 | 28 | 132 | 15,4 | 6 |
| lyon:night | 11,1 | 30 | 131 | 28,0 | 7 |
| hambourg | 6,6 | 68 | 117 | 15,4 | 6 |
| hambourg:rain | 6,7 | 70 | 124 | 15,4 | 6 |
| hambourg:hafenfest | 8,2 | 80 | 139 | 23,8 | 7 |
| monistrol | 7,6 | 21 | 130 | 0,8 | 7 |
| monistrol:conscrits | 11,3 | 68 | 188 | 19,0 | 8 |
| lille | 7,8 | 20 | 145 | 8,4 | 6 |
| lille:braderie | 17,5 | 119 | 194 | 11,2 | 7 |
| paris | 13,7 | 45 | 141 | 15,1 | 9 |
| paris:strike | 16,5 | 78 | 206 | 29,1 | 11 |
| rome | 7,0 | 42 | 148 | 8,4 | 6 |
| berlin | 6,5 | 40 | 140 | 15,4 | 6 |
| marseille | 7,8 | 33 | 137 | 15,4 | 6 |
| bruxelles | 6,9 | 40 | 137 | 15,4 | 6 |
| londres | 6,6 | 32 | 131 | 9,8 | 7 |
| londres:couronnement | 9,9 | 75 | 167 | 15,4 | 8 |
| venise | 7,0 | 44 | 113 | 15,5 | 7 |
| venise:carnaval | 8,7 | 85 | 133 | 15,5 | 7 |
| repas | 14,3 | 16 | 133 | 3,1 | 6 |
| chambre | 12,0 | 17 | 118 | 6,3 | 5 |
| chambre:noel | 9,7 | 28 | 135 | 6,3 | 5 |
| caventou:ecole (25/12) | 8,2 | 48 | 177 | 9,1 | 6 |
| stadtpark | 10,0 | 85 | 164 | 2,2 | 5 |
| stadtpark:oldtimer | 13,0 | 89 | 185 | 7,8 | 6 |
| marseille:sardine (25/12) | 9,1 | 46 | 167 | 15,4 | 6 |
| rome:antique (25/12) | 9,5 | 83 | 219 | 14,0 | 7 |
| bruxelles:fleurs (25/12) | 10,5 | 64 | 183 | 16,8 | 7 |
| repas:dessert (25/12) | 10,4 | 29 | 195 | 3,1 | 6 |
| berlin:nuit89 (25/12) | 6,5 | 81 | 168 | 15,4 | 6 |

**Quand le test échoue** : le message nomme la carte, la mesure, l'excès et les trois maillages les plus lourds.
1. Mémoire : `lightenMeshes` / `compactMesh` (`props/common/compact.ts`), géométries partagées, `InstancedMesh`.
2. Triangles : `splitIntoSectors`, `cullByRange`, `splitInstances`, `cullBeyond` (`props/common/sectors.ts`), silhouettes plus simples au loin.
3. Maillages : fusion par matériau, `bakeInstances`, secteurs plus grands.
4. Textures : atlas partagé, canvas plus petit, une texture commune entre variantes.
5. En dernier recours, une exception commentée dans le test (environ 12 % au-dessus de la mesure) et reportée ici.

Non couvert : temps GPU et FPS réels, passe d'ombres, karts et effets, taille JavaScript et temps de chargement, miroir,
vues hors ligne centrale (raccourcis, vol plané, ralenti, écran partagé), textures injectées par `onBeforeCompile`.

# Passe d'ombres : arbres et rochers hors zone (24/12/2026)

Chrome 1280×720, qualité Haute, 8 karts en peloton, 12 points par tour. En Moyenne, passe d'ombres identique (vérifié avant correction sur 3 points par circuit).
« Inutile » : triangles de la passe d'ombres hors du volume de lumière ou dont l'ombre tombe hors champ, comptés par case de 28 m ou par arbre, ce qu'un tri réaliste pourrait enlever.

| | Part des ombres dans les triangles | Inutile, avant | Inutile, après | Triangles affichés | Appels d'ombres |
|---|---|---|---|---|---|
| Paris | 19,9 % | 5,8 % | 5,2 % | −0,6 % | 5,5 → 4,7 |
| Paris, grève | 19,5 % | 7,4 % | 6,9 % | −0,5 % | 7,8 → 6,9 |
| Lille, braderie | 19,8 % | 4,7 % | 4,7 % | 0 | 7,9 |
| Monistrol, conscrits | 25,6 % | 13,5 % | 7,1 % | −7 % | 11,5 → 9,2 |
| Berlin | 26,2 % | 8,6 % | 7,1 % | −2 % | 6,6 → 5,9 |
| À deux joueurs | 12 à 17 % | 4 à 8 % | 4 à 6 % | 0 à −3 % | une seule passe pour les deux vues |

- Plus de la moitié de cette passe vient des karts, sauf à Monistrol (40 %) : ils sont dans la zone, le tri n'y peut rien (voir « Ombres des karts : silhouettes allégées »).
- Cause à Monistrol : `broadleaf`, `pines` et `rocks` couvrent tout le circuit en un InstancedMesh chacun, donc toujours dessinés en entier, souvent sans un seul arbre dans la zone.
- `src/render/ShadowCull.ts` : avant la passe, on s'arrête au dernier exemplaire qui touche la zone ; aucun, aucun appel. Branché par `Game` au départ de chaque course, sur tout InstancedMesh qui projette une ombre et ne règle pas déjà sa passe. Environ 10 µs par image à Monistrol (722 exemplaires, Mac), sans allocation.
- Image identique : 0 pixel d'écart sur 543 vues (11 circuits ou variantes, deux joueurs, démo des menus ; vols, vues arrière et caméras libres compris), et entre ancienne et nouvelle version sur 7 captures.
- Laissé de côté, sous 10 % en moyenne : maillages fusionnés (`parisProps`, `structures`, `props`), dont la plage enjambe des cases hors zone. Au départ de Paris, cela pèse encore 14 à 16 % : à voir dans `cullByRange` (boîtes au lieu de sphères, plage coupée en deux).
- Ranger les arbres dans l'ordre du circuit rendrait le tri plus efficace : un arbre utile en fin de liste fait dessiner tous les précédents.
- Non mesuré : temps GPU, vrai téléphone.

# Ombres des karts : silhouettes allégées (24/12/2026)

Chrome 1280×720, qualité Haute, 8 karts en peloton, moyenne de 12 points par tour, scène figée, un passage par version. Deux grilles :
« simple » (bardella, macron, lepen, attal, melenchon, merkel, zemmour, riner ; à deux joueurs, roussel remplace riner) et
« détaillée » (bardella, tondelier, durif, jmlepen, hollande, bove, washington, philippe ; à deux, roussel remplace philippe).

Triangles des 8 karts dans la passe d'ombres, en un seul appel (roues, visage et voile n'y ont jamais été) :

| | Caisse et accessoires | Corps du pilote | Tête | Total |
|---|---|---|---|---|
| Grille simple | 4 424 → 2 438 | 3 374 → 1 904 | 8 254 → 1 400 | 16 052 → 5 742 (−64 %) |
| Grille détaillée | 12 380 → 5 766 | 3 602 → 1 810 | 8 984 → 1 764 | 24 966 → 9 340 (−63 %) |

Triangles affichés, ombres comprises, grille simple puis détaillée :

| | Passe d'ombres | Total affiché | Gain |
|---|---|---|---|
| Paris | 25,5k → 15,2k ; 34,4k → 18,8k | 148k → 137k ; 164k → 149k | 7,0 % ; 9,5 % |
| Paris, grève | 32,7k → 22,4k ; 41,6k → 26,0k | 188k → 178k ; 207k → 191k | 5,5 % ; 7,6 % |
| Monistrol, conscrits | 32,7k → 22,4k ; 41,6k → 26,0k | 173k → 162k ; 192k → 176k | 6,0 % ; 8,2 % |
| Berlin | 28,5k → 18,2k ; 37,5k → 21,8k | 120k → 109k ; 139k → 123k | 8,6 % ; 11,3 % |
| Paris, deux joueurs | 28,7k → 18,3k ; 37,5k → 22,1k | 290k → 280k ; 319k → 303k | 3,6 % ; 4,8 % |

- À deux, le gain passe sous 5 % : une seule passe d'ombres sert aux deux vues, qui comptent chacune leurs triangles.
- Appels inchangés. Préparation d'une image : 0,3 à 0,5 ms avant comme après (horloge au dixième) ; aucun gain mesurable.
- `ShadowShape.ts` : bloc par bloc, enveloppe convexe à 3,4 cm près (un texel = 3,6 cm) ; petits blocs et blocs noyés dans un plus gros retirés.
- `KartBatch` range ces silhouettes dans le tampon des caisses et n'échange que les plages dessinées, le temps de la passe d'ombres. Les
  matrices sont communes : l'ombre suit sauts, figures et tête. Il s'appuie sur `_multiDrawStarts` et `_multiDrawCounts`, privés dans three
  r187 : `tests/unit/kart-batch.test.ts` le vérifie, à revoir si three est mis à jour.
- Forme : `tests/unit/shadow-shape.test.ts` compare les ombres des 38 pilotes et de 5 karts de l'Atelier sous 6 directions. Au plus 10 % des
  texels changent, presque tous sur le bord ; moins de 1,5 % disparaissent à plus d'un texel. L'ombre de la tête perd un trou de lumière,
  dû au visage qui ne projette rien.
- Kart estompé : il dessine toujours lui-même son ombre complète (3 appels, comme avant).
- Coût : premier départ avec des pilotes nouveaux, environ 35 ms de plus (médiane 479 → 516 ms ; processeur ralenti 4 fois : 1 816 → 1 940 ms).
  Rejouer avec les mêmes : pas d'écart net, les silhouettes sont gardées avec les géométries des pilotes.
- Non mesuré : temps GPU, vrai téléphone, Safari.

# Mémoire du circuit affiché (24/12/2026)

## Livré (`src/core/trackMemory.ts`, tous appareils sauf mention)
- **Copie du processeur jetée après l'envoi** (`freeAfterUpload`) : sommets, index et images d'au moins 32 Ko. Gardés : instances, tampons
  dynamiques, cibles de déformation, petites formes.
  Les deux atlas de Paris sont jetés aussi, puis redessinés pour le circuit suivant (`sharedTexture`). Rien d'autre ne relit ces
  données : `tests/unit/track-memory.test.ts` piège toute lecture ultérieure sur
  chaque circuit et variante, miroir compris, et vérifie que rien de jeté n'est partagé entre deux constructions.
- **Contexte graphique perdu** : `Game.restoreTrack` reconstruit le même circuit et rend les données (`refill`). S'il diffère, le
  message et le bouton « recharger » restent.
- **Téléphone seulement** (`shrinkTextures`) : textures peintes en couleurs d'au moins 0,8 million de pixels (façades et leurs
  enseignes, panneaux de la fête du port, atlas de la Chambre) réduites de moitié dans chaque sens, quelle que soit la qualité choisie.
  Inchangés : âges des conscrits, pancartes de la grève, indices de raccourci, portiques de la Conjugaison.

## Piège
three calcule certaines sphères de visibilité **après** l'envoi. Sur des sommets jetés, la sphère est invalide et les lectures hors limites
ralentissent de 130 ms la construction des circuits suivants. Elles sont donc mesurées avant.

## Mesure
Chrome, téléphone simulé (844×390, DPR 3), sans bots, un tour en 40 étapes pour tout afficher, trois ramasse-miettes. Page entière (karts,
interface, démo compris), en Mo. Un passage par case. `ArrayBuffer` : mémoire externe de V8. Canvas : largeur × hauteur × 4. Textures et
tampons : comptés aux appels WebGL, mipmaps compris. La somme est une estimation, pas la mémoire réelle du système.

| | Tas JS | ArrayBuffer | Canvas | Textures GPU | Tampons GPU | Somme |
|---|---|---|---|---|---|---|
| paris:strike | 27,5 → 27,4 | 34,1 → 16,3 | 47,1 → 28,2 | 32,5 → 24,4 | 21,3 → 21,1 | 163 → 117 (−28 %) |
| lyon:night | 28,5 → 28,5 | 43,6 → 31,7 | 45,5 → 27,7 | 41,9 → 23,0 | 16,0 → 16,0 | 176 → 127 (−28 %) |
| hambourg:hafenfest | 21,9 → 22,0 | 45,2 → 37,2 | 42,3 → 27,7 | 37,7 → 21,9 | 13,0 → 13,1 | 160 → 122 (−24 %) |
| monistrol:conscrits | 23,9 → 23,9 | 38,5 → 25,1 | 27,4 → 26,9 | 19,0 → 19,0 | 16,4 → 16,4 | 125 → 111 (−11 %) |
| berlin | 22,3 → 22,3 | 39,8 → 32,2 | 36,0 → 27,7 | 29,3 → 19,9 | 11,3 → 11,0 | 139 → 113 (−18 %) |
| rome | 21,1 → 21,0 | 33,8 → 24,7 | 32,4 → 26,1 | 22,3 → 18,1 | 11,9 → 11,6 | 122 → 102 (−16 %) |
| après 5 courses | 27,2 → 27,3 | 33,4 → 25,0 | 44,0 → 33,2 | 22,4 → 18,2 | 12,0 → 11,9 | 139 → 116 (−17 %) |

Lancement d'une course : pas d'écart au-delà du bruit (4 passages alternés, 4 circuits, téléphone et ordinateur). Ordinateur : 84 vues comparées,
pas plus d'écart avec l'ancienne version qu'entre deux passages de celle-ci.

Le garde-fou de poids mesure le circuit construit, avant tout envoi et sans réduction : ses plafonds gardent leur sens.

## À suivre
- Vrai téléphone : non mesuré. Le lien entre mémoire et plantages reste une hypothèse.
- Après une perte de contexte en pause, le fond reste noir jusqu'à la reprise (déjà le cas avant).

# Images gardées hors circuits (24/12/2026)

## D'où elles venaient (téléphone, écran de choix du pilote ouvert une fois)
| Images | Avant | Après |
|---|---|---|
| Atlas des visages, 768×256 par pilote : l'écran de choix en peignait 38, gardés jusqu'à la fin | 29,9 Mo | 0,8 Mo (pilote de l'aperçu) |
| Texture commune des visages d'une course (`FaceSheet`) | 7,4 Mo | 0 après l'envoi |
| Karts des courses passées, gardés par le registre des regards (`HeadLook.instances`) jusqu'à ce qu'un pilote cherche un rival (4 à 9 s) | 8,5 Mo par course enchaînée | 0 |
| Portraits intermédiaires 128×128 des cartes | 2,5 Mo | 0 |
| Planches du test daltonien, créées au lancement | 2,5 Mo | 0 écran fermé |
| Étiquettes (`TagBatch`), feuille complète | 1,8 Mo | 0 après l'envoi |
| Aperçu 3D du pilote, resté à la taille de la photo du titre | 3,5 Mo au titre, 0,2 ensuite | 0 hors de l'écran |
| Atlas de Paris (téléphone / ordinateur) | 2,0 / 8,1 Mo | 0 après l'envoi |

Restent surtout : photo du titre 3,5 Mo, 38 cartes 2,5 Mo, bulles 1,1 Mo, minimap et médaillons 2 Mo.

## Comment
- `faces.ts` : un atlas vit tant qu'un `FaceRig` s'en sert (`dispose`, `trimFaceAtlases` en fin de construction). Un portrait ne
  peint que son expression, dans un brouillon commun.
- `CharacterPreview` garde 4 modèles, un seul hors de l'écran.
- Contexte graphique perdu : `Game.restoreTrack` appelle `KartBatch.restore`, qui repeint visages et étiquettes.
- Tout nouveau propriétaire d'un kart (`buildCharacterKart`) doit appeler `face.dispose()` quand il le retire.

## Mesure
Même script avant et après : Chrome, 7 bots, trois ramasse-miettes, canvas encore vivants suivis depuis leur création
(largeur × hauteur × 4), écran de jeu exclu. En Mo, un passage par case. Téléphone : 844×390, DPR 3. Ordinateur : 1280×720.

| Moment | Téléphone | Ordinateur |
|---|---|---|
| Titre | 31,4 → 8,2 | 25,2 → 4,7 |
| Choix du pilote | 54,2 → 11,1 | 50,7 → 7,6 |
| Choix du circuit | 54,2 → 11,1 | 50,7 → 7,6 |
| Course (Rome), 2,5 s / 12 s | 63,0 / 54,5 → 11,3 / 11,3 | 59,5 / 51,0 → 7,7 / 7,7 |
| Retour au menu | 63,0 → 11,4 | 59,5 → 7,9 |
| Troisième course, 2,5 s / 12 s | 80,5 / 55,0 → 11,6 / 11,6 | 77,1 / 51,5 → 8,2 / 8,2 |

Première course à Paris, à 12 s : 56,6 → 11,4 (téléphone), 59,2 → 7,9 (ordinateur).

Le chiffre à 2,5 s compte les karts des courses précédentes, pas encore purgés avant correction.

Temps, trois passages alternés, processeur normal puis ralenti 4 fois : portraits de l'écran de choix, premier départ et départ ralenti
sans écart au-delà du bruit. Relancer la même ville sur Mac non ralenti : environ 10 ms de plus (médianes 70 à 91 → 90 à 97 ms), les
visages étant repeints. Portraits des 38 cartes : 5 pixels diffèrent de plus de 2 niveaux sur 255.

Non mesuré : vrai téléphone, Safari, mémoire réelle du système.

# Karts et pilotes vivants (24/12/2026)

Six ressorts par kart (`src/render/KartMotion.ts`) et un nœud de plus (`sprung`). Aucun appel d'affichage de plus : les pièces restent dans
`KartBatch`, l'ombre suit leurs matrices. Chrome 1280×720, Paris, 8 karts, processeur ralenti 4 fois, 4 passages alternés :

| Temps (ms, médianes des 4 passages) | Avant | Après |
|---|---|---|
| Pose des 8 karts et leurs matrices | 0,065 à 0,075 | 0,075 à 0,080 |
| Préparation d'une image, hors rendu | 0,2 à 0,4 | 0,3 à 0,5 |

L'horloge du navigateur avance par pas de 0,1 ms : la seconde ligne ne distingue pas les deux versions, la première (20 répétitions) si.

- `Track.sampleGround` a des effets (repère de recherche, éclaboussures) : ne pas l'appeler pour un simple visuel. Un kart conduit ailleurs
  lit sa pente sur son trajet (`Kart.stepRemoteVisual`).

# Jusqu'à 12 karts (24/12/2026)

La course normale reste à 8 (`RACE_RACERS`). Le moteur accepte 12 karts (`RACE_MAX_RACERS`), atteints dans un salon en ligne de plus de 8 joueurs.
Essai : `await __game.startRace({ bots: 11 })`.

## Mesure
Chrome sur Apple M2, 60 images par seconde visées, même version, nombres de karts alternés, 3 passages de 6 s juste après le départ : tous
les karts sont à moins de 60 m de la caméra. Charge de la machine 3 à 19. Médiane [min à max]. Ordinateur : 1440×900, DPR 2, Haute. Téléphone
émulé : 844×390, DPR 3 ; Fluide figé à son palier de départ (2). Image = calcul d'une image entière (simulation, préparation, envoi du rendu).

| Paris en grève | 8 karts | 10 karts | 12 karts |
|---|---|---|---|
| Ordinateur, Haute : image (ms) | 1,25 [1,17-2,50] | 1,42 [1,28-2,07] | 1,55 [1,43-2,52] |
| Ordinateur, Haute : GPU (ms) | 4,1 | 4,1 | 4,3 |
| Téléphone ×4, Basse : image (ms) | 3,7 [2,7-3,8] | 4,0 [3,9-4,4] | 4,2 [2,9-4,5] |
| Téléphone ×6, Basse : image (ms) | 6,2 [4,2-6,5] | 5,9 [4,9-7,7] | 7,6 [4,9-8,0] |
| Téléphone ×4, Fluide : image (ms) | 3,3 [2,8-3,4] | 3,3 [3,2-3,4] | 3,6 [2,1-3,7] |
| Téléphone ×6, Fluide : image (ms) | 4,4 [3,7-5,1] | 4,5 [4,2-5,1] | 4,4 [3,7-4,8] |
| Triangles, Haute, moyenne / maximum | 223k / 249k | 230k / 261k | 240k / 272k |
| Triangles, Basse, moyenne / maximum | 160k / 181k | 167k / 198k | 176k / 206k |
| Appels d'affichage, maximum, Haute / Basse / Fluide | 75 / 61 / 38 | 69 / 59 / 37 | 79 / 62 / 30 |
| Tas JavaScript, Haute (Mo) | 44 | 45 | 45 |

Lyon : 1,2 → 1,3 ms (ordinateur), 5,5 → 6,7 ms (Basse ×6), 4,5 → 5,8 ms (Fluide ×6) de 8 à 12 karts. Les images par seconde restent entre 59 et 60 partout.
Les écarts d'une image sont souvent dans la dispersion ; ceux d'un pas de simulation sont nets :

| Un pas de simulation, Paris en grève (ms) | 8 | 10 | 12 |
|---|---|---|---|
| Hôte, tous humains (sans IA), ordinateur | 0,016 | 0,020 | 0,023 |
| Hôte, tous humains, processeur ×4 / ×6 | 0,065 / 0,107 | 0,077 / 0,122 | 0,091 / 0,153 |
| Avec IA, ordinateur / ×4 / ×6 | 0,026 / 0,112 / 0,158 | 0,035 / 0,126 / 0,206 | 0,039 / 0,158 / 0,250 |

Deux pas par image à 60 Hz : l'hôte à 12 dépense 0,3 ms par image au processeur ×6, autant qu'une course actuelle à 8 avec IA.

## Débit de l'hôte (calcul, non mesuré)
Instantané = 16 + 34 × karts + 8 × dangers (56 au plus, soit 872 o à 12 karts), 30 fois par seconde et par invité, plus environ 93 octets d'en-têtes (IP, UDP, DTLS, SCTP).

| | 8 joueurs | 10 joueurs | 12 joueurs |
|---|---|---|---|
| Instantané, 16 dangers | 416 o | 484 o | 552 o |
| Envoi de l'hôte | 0,86 Mbit/s | 1,25 Mbit/s | 1,70 Mbit/s |
| Envoi à 20 par seconde (repli) | 0,57 Mbit/s | 0,83 Mbit/s | 1,14 Mbit/s |
| Paquets envoyés par seconde | 210 | 270 | 330 |

## Départs (6 graines, 6 circuits, bots 150cc)
Chocs par kart dans les 10 premières secondes : 3,1 à 4,4 à 8 karts, 3,2 à 4,2 à 10, 3,5 à 4,9 à 12. Sur 60 s : 12 à 22, puis 14 à 24, puis 17 à 28.
Presque aucun kart replacé (0,03 par kart au plus). Le peloton s'étire de 31 à 57 m à 8, de 42 à 76 m à 12.

Circuit d'essai : la 12e place est sous une rangée de boîtes ; la boîte n'apparaît qu'après le départ (`ItemSystem`, courses de plus de 8 karts).

Non mesuré : vrai téléphone, chauffe, coût des envois WebRTC de l'hôte, réseau réel.

# Départ d'une course : attente et gel (24/12/2026)

## Où part le temps
Première course après l'ouverture, avant changement. Chrome sans fenêtre, tout déjà téléchargé, médianes de 3 passages en ms. Ordinateur :
1440×900, DPR 2. Téléphone : 844×390, DPR 3, `?mobile=1`, processeur ralenti 4 fois. Machine partagée, charge 5 à 10.

| Poste | Ordinateur (Berlin / Paris / Braderie) | Téléphone |
|---|---|---|
| Construction du circuit (foule comprise) | 353 / 316 / 556 | 1 417 / 1 195 / 2 188 |
| Course : karts, visages, objets, HUD, shaders | 176 / 192 / 197 | 692 / 643 / 647 |
| La même, seconde course dans la même ville | 133 / 124 / 117 | 377 / 398 / 420 |

Profil de la partie « Course » au téléphone (Berlin, 731) : lots de karts 326 (dont silhouettes d'ombre 161), shaders et premier dessin 225,
modèles et visages 78, objets 49. Le circuit n'a pas de point chaud : décor 687, soudure et tri 397, allègement 266, route 97.

## Livré
- **Écran de chargement** (`ui/LoadingScreen.ts`) : ville, étape, barre qui n'avance qu'aux étapes finies. Seules des animations CSS de
  `transform` : le compositeur les joue pendant que la construction bloque la page (vérifié : 177 images affichées en 2 954 ms de
  blocage). Affiché si l'attente prévue dépasse 300 ms (`LOADING_MIN_MS`), d'après les durées mesurées sur l'appareil ; avant toute
  mesure, il est affiché. Échap y renonce avant la mise en place des pilotes, sauf en Grand Prix.
- **Shaders compilés sans bloquer** (`warmupShadersAsync`) : hors ligne, derrière l'écran. La course ne calcule et ne dessine rien avant la fin.
- **Circuit d'avance au salon en ligne** (`TrackAhead`, `Game.planTrack`) : construit après 0,6 s sans action (`AHEAD_IDLE_S`), quand
  l'image est fixe ; un seul, libéré si le choix change ou si le salon ferme ; ensuite, plus aucun travail.
- **En ligne** : l'hôte construit son circuit *avant* de fixer l'heure du départ (`NetSession.begin`). Auparavant ce temps était pris sur les
  2 s de `NET_START_DELAY` : hôte lent, ordre reçu en retard par tous. L'invité sans circuit d'avance le construit à la réception du départ,
  comme avant, mais derrière l'écran. Protocole inchangé.
- Navigateur piloté : départ immédiat, sans écran (`Game.instantStart`) ; `?alademande=1` garde le vrai parcours.

## Avant / après
Versions alternées, mêmes conditions que ci-dessus mais charge de 12 à 44 : comparer les colonnes entre elles, pas au premier tableau. Temps
jusqu'à la première image de course / plus long blocage de la page, en ms.

| | Avant | Après | Après, circuit construit d'avance |
|---|---|---|---|
| Ordinateur, Berlin | 966 / 978 | 1 111 / 665 | 386 / 231 |
| Ordinateur, Paris | 746 / 757 | 829 / 458 | 366 / 184 |
| Ordinateur, Braderie | 1 108 / 1 119 | 1 062 / 750 | 356 / 193 |
| Téléphone, Berlin | 3 798 / 3 854 | 3 328 / 2 341 | 1 347 / 1 045 |
| Téléphone, Paris | 3 513 / 3 572 | 3 693 / 2 235 | 1 240 / 980 |
| Téléphone, Braderie | 5 002 / 5 059 | 4 595 / 3 518 | 1 401 / 1 071 |
| Téléphone, même ville rejouée | 488 à 689 / 496 à 698 | 650 à 792 / 423 à 586 | |

- **Hors ligne, l'attente ne baisse pas** : elle n'est plus figée à l'écran, et le plus long blocage baisse de 30 à 40 %. Rejouer
  au téléphone prend parfois jusqu'à 0,2 s de plus (affichage de l'écran).
- La colonne de droite est mesurée par un départ hors ligne avec circuit d'avance forcé ; en ligne, les shaders restent compilés d'une traite.

Mémoire, téléphone simulé, un passage, en Mo (tas + tampons + canvas) :

| | Avant | Après |
|---|---|---|
| Course Rome / Paris / Braderie | 61 / 59 / 118 | 61 / 59 / 118 |
| Menu après Paris | 62 | 62 |
| Salon, Braderie choisie | 66 | 150 |

Le salon garde deux circuits, le pic qui existait déjà un instant à chaque départ ; il dure maintenant tant que le salon attend.

## Écarté
- Garder karts et visages d'une course à l'autre : 78 ms sur environ 2 300, contre la mémoire rendue par « Images gardées hors circuits ».

## À suivre
- Vrai téléphone et Safari : non mesurés. Le ralentissement de Chrome ne touche pas la compilation des shaders, sans doute plus longue en vrai.

## Hors ligne : ville construite sur l'écran du circuit (25/12/2026)
La ville choisie se construit par étapes après 0,6 s sans action (`core/menuAhead.ts`), pendant que le joueur règle sa course, puis ses
shaders sont lancés, un matériau par image. Téléphone simulé (844×390, processeur ralenti 4 fois, 10 Mbit/s), Chrome sans fenêtre, après 5 s
sur l'écran, en ms. « Avant » : la même préparation, mais d'un seul bloc. Médianes de 3, deux séries alternées, charge de la machine 5 à 10.

| | Départ, avant | Départ, après | Plus long blocage du menu, avant | Après |
|---|---|---|---|---|
| Paris | 864 / 811 | 725 / 883 | 1 249 / 1 296 | 111 / 132 |
| Caventou | 817 / 717 | 756 / 804 | 1 981 / 1 876 | 91 / 90 |
| Lyon | 754 / 802 | 852 / 805 | 1 419 / 1 434 | 84 / 102 |

Sans aucune préparation, le départ prenait 2,5 à 4,2 s. Un seul passage pour les autres, après : Stadtpark 122 (2 591 avant), Monistrol 119,
Berlin 114, Rome 108 (1 624 avant), Hambourg 104, Londres 103, Bruxelles 99, Repas 98, Marseille 95, Venise 93, Chambre 93, Lille 81 ; départ de 0,7 à 1,0 s.
- **Marches du pouvoir** : pas encore découpée, donc plus préparée d'avance ; son départ passe de 0,8 à 1,3 s, sans blocage du menu (329 avant).
- Prête 1,2 à 4,6 s après le choix. Appui avant la fin : l'écran de chargement s'affiche et la construction se termine (2,0 à 2,2 s contre 2,3).
- Autre ville après une course (téléphone) : la démo passe sur le circuit d'essai en trois images, 190 ms au pire (380 d'un bloc).
- Morceaux restés entiers, 80 à 130 ms : route et murs (`buildTrack`), arbres et réverbères versés dans le décor de Paris (`bakeInstances`),
  atlas de textures peints au canvas. Retour au menu après une course : 0,2 à 0,3 s, inchangé.

### Construction par étapes (`core/steps.ts`)
- Une ville exporte `trackSteps` (générateur) et `createTrack`, qui le déroule d'une traite : tests, jeu en ligne et départ immédiat n'ont pas changé.
  `TrackEntry.steps` est null pour une ville sans `trackSteps` : elle n'est jamais préparée d'avance.
- Outils communs découpés : `weldSteps`, `coordSteps`, `filterSteps`, `fillSteps`, `hintSteps`, `lightenMeshes`, `Mass.buildBySize`. Appelé
  sans `yield*`, un générateur ne fait rien, et le compilateur ne le dit pas.
- `TrackAhead.step(12)` enchaîne les étapes pendant 12 ms, puis rend la main : le blocage est celui de la plus longue étape.
- Un vecteur temporaire de module ne garde rien d'un côté à l'autre d'un `yield` : une autre construction peut l'avoir changé (c'était le cas de la
  tour Eiffel). `tests/unit/track-steps.test.ts` croise deux constructions pendant qu'une démo tourne et compare tous les sommets.
- Pas de `Worker` : un circuit contient des fonctions, des objets three.js et des shaders retouchés, qui ne passent pas d'un fil à l'autre.

# Mêlées à plusieurs karts (25/12/2026)

## Mesure
`tests/e2e/helpers/melee.ts` : horloge et hasard figés, karts tenus en formation serrée, deux sur trois en dérapage, deux sur trois en turbo,
tous les pouvoirs des rivaux puis une douzaine d'objets, toujours aux mêmes images. Chrome, Apple M2, 1440×900, DPR 2 ; appels et triangles sont des comptes.

Où partent les appels d'affichage à un instant donné (Paris, 12 karts, Basse, 81 en tout) : **pouvoirs 17, icônes d'état et halos 13**, objets 8,
particules 4, étiquettes 1. Le reste pèse peu : particules, 0,2 ms par image au processeur ×4 sur 7,6 et un quart d'écran de pixels
superposés en Haute (15 % en Basse) ; icônes, boucliers, halos et étiquettes, 3 % ensemble.

## Livré
- `src/render/EffectBatch.ts` : les modèles opaques de même matériau (objets, pouvoirs, valise, Révolution, Coup d'État) partent en un appel. Ceux qui
  les remplissent n'ont pas changé. Sans `WEBGL_multi_draw`, ou avec un seul modèle actif, rien ne change.
- `StatusIcons` : une feuille et un maillage pour toutes les icônes, 13 appels → 2 ; triées et tournées vers la caméra de chaque vue.
- `Particles` : dans les derniers 10 % d'une réserve (`FX_ROOM_SHARE`), les rivaux émettent moins ; les joueurs de l'écran, jamais. Avant, une réserve
  pleine effaçait ses plus anciennes particules, celles du joueur comprises. C'est une priorité, pas un gain de vitesse.
- `replayAnimation` (`src/ui/dom.ts`) : messages, pièces et bandeaux n'appellent plus `getAnimations()`, qui recalculait le style sur-le-champ.

## Avant / après
| Appels d'affichage sur 4 s, moyenne / maximum | Avant | Après |
|---|---|---|
| Paris, 8 karts, Haute | 74 / 85 | 57 / 65 |
| Paris, 8 karts, Basse | 66 / 77 | 50 / 57 |
| Paris, 12 karts, Haute | 86 / 102 | 62 / 72 |
| Paris, 12 karts, Basse | 78 / 94 | 54 / 64 |
| Caventou, 8 karts, Haute | 89 / 103 | 76 / 87 |
| Caventou, 8 karts, Basse | 70 / 82 | 56 / 66 |
| Caventou, 12 karts, Haute | 99 / 116 | 77 / 93 |
| Caventou, 12 karts, Basse | 80 / 96 | 57 / 71 |
| Paris, 12 karts, Basse, deux joueurs | 171 / 198 | 117 / 136 |

- Triangles inchangés. Lot actif ou non, même image : 0 pixel différent sur 12 instants à Paris et Caventou (Haute).
- Téléphone émulé, processeur ×4, Basse, Paris à 12, 2 paires alternées : envoi du rendu 3,8 et 4,2 → 3,4 et 3,3 ms ; image entière 7,6 et 8,8 →
  7,4 et 6,8 ms, soit un gain de 0,3 à 1,9 ms, dans le bruit de la machine pour une part.
- Un message court : 8,4 → 0,4 ms sur le moment (×4), mais l'essentiel du calcul de style est seulement reporté à la fin de l'image.
- Vrai téléphone, Safari, temps GPU et allocations après : non mesurés.

## Ombre de contact et liseré
Un maillage instancié de plus par vue (`ContactShadows`), un calcul de bord dans le shader des karts (`rimLight`), 2 programmes de plus. Mac, 12 karts,
420 images par passe, 3 paires avant/après alternées, médianes ; appels moyens / au pire.

| Cas | Processeur (ms) | GPU (ms) | Appels |
|---|---|---|---|
| Paris, Haute | 2,00 → 1,70 | 3,94 → 3,84 | 61 / 76 → 62 / 77 |
| Caventou, Haute | 2,20 → 2,40 | 3,99 → 3,98 | 77 / 93 → 78 / 94 |
| Paris, Haute, deux joueurs | 3,30 → 3,10 | 3,77 → 5,33 (bruit : 3,5 à 6,1 avant, 3,6 à 6,6 après) | 124 / 149 → 126 / 151 |
| Caventou, Haute, deux joueurs | 3,10 → 3,00 | 3,74 → 3,81 | 141 / 168 → 143 / 170 |
| Paris, Basse | 2,00 → 2,10 | 1,43 → 1,48 | 53 / 67, inchangé |
| Caventou, Basse | 2,00 → 2,00 | 1,43 → 1,47 | 57 / 71, inchangé |

- Départ de la course (compilation comprise) : écart dans le bruit, 0,9 à 1,6 s des deux côtés.
- Téléphone émulé (×4), finitions actives : Caventou 9,5 → 12,1 ms et GPU 1,88 → 2,25 ms. Elles y sont donc coupées ; ensuite Paris 8,6 → 8,4 ms, GPU 1,70 → 1,63 ms.
- Écarté : teinter soleil et brume ville par ville. Discret, rien ne se voyait ; plus fort, bandes blanches et bordures bleues se salissaient.

## Écarté
- Regrouper aussi les effets transparents : un appel de moins à Paris, mais les ondes et marques au sol superposées changeaient de teinte à Caventou.
- Moins de particules en Basse : moins de 3 % du temps d'une image, pour une perte visible.
