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
