# QA v0.3 — 2026-12-21

Environnement : macOS, Chrome installé (Playwright `channel: 'chrome'`, headless, Metal), preview Vite sur le port 4190.

## Commandes
| Commande | Résultat |
|---|---|
| `npx tsc --noEmit` | propre |
| `npx vitest run` | 60 fichiers, 729/729 |
| `npx vite build` | OK |
| e2e initial (116 tests) | 98 verts, 14 rouges, 4 ignorés |
| e2e final | tout vert après correction de 6 specs obsolètes (+ 27 cas `all-tracks.spec.ts`) ; `online-real` ignoré (réseau réel, `ONLINE_REAL=1`) |

## e2e : avant / après (14 échecs, tous des tests obsolètes, aucun bug de jeu)
| Spec | Cause | Correction |
|---|---|---|
| `m2`, `split`, `v02-qa` (menus clavier) | 7 circuits attendus, 12 livrés | 12 |
| `integration`, `v02-qa` (audio M) | `.audio-settings` ambigu (panneau Graphismes réutilise la classe) | `.audio-settings:not(.graphics-settings)` |
| `v02-qa` (bulle + aide, x5) | hint « C : » ; le préréglage par défaut affiche « E : » (libellé adapté au clavier) | `/^[CE] : /` |
| `v023-powers` (1 tour) | nouvelle ligne « Variante » (miroir sur tous les circuits) avant Difficulté/Tours | 3 flèches bas |
| `v023-powers` (difficulté) | idem | 2 flèches bas |
| `v023-powers` (écran Pouvoirs) | 12 objets au lieu de 6 | 12 |
| `coins` (−3 pièces) | course contre le ramassage de pièces fixes pendant les 300 ms d'attente (échec 3/3) | kart immobilisé avant le coup |

## Circuits (`tests/e2e/all-tracks.spec.ts`, 8 karts, joueur en autopilote, preset Haut, 2 workers en parallèle)
Normal = 1 tour complet ; variantes = 25 s. Erreurs console : 0 partout.

| Circuit | Draw calls max | FPS moy / min | 1 tour | Miroir (draw) |
|---|---|---|---|---|
| test | 119 | 60,0 / 59,0 | 35 s | 121 |
| lyon | 130 | 60,0 / 59,9 | 55 s | 138 ; nuit 147 |
| hambourg | 129 | 60,0 / 58,9 | 56 s | 134 ; pluie 125 |
| monistrol | 132 | 60,0 / 60,0 | 52 s | 137 |
| lille | 130 | 60,0 / 60,0 | 49 s | 130 |
| paris | 130 | 60,0 / 58,8 | 75 s | 131 ; grève 134 |
| rome | 135 | 60,0 / 58,6 | 60 s | 138 |
| berlin | 119 | 60,0 / 58,4 | 66 s | 119 |
| marseille | 131 | 60,0 / 60,0 | 56 s | 129 |
| bruxelles | 132 | 60,0 / 58,8 | 56 s | 131 |
| londres | 135 | 60,0 / 58,5 | 59 s | 121 |
| venise | 141 | 60,0 / 58,6 | 57 s | 135 |

Aucun dépassement de 150 ; le plus proche : Lyon nuit (147). Perf Retina (`perf.spec.ts`, DPR 2, sans vsync) : Paris p95 13,8 ms (124 draw), Rome p95 14,0 ms (135 draw). Écran partagé : 176 draw calls (2 viewports).

## Bugs corrigés (code de jeu)
Cause : `frameAt` renvoie `right = (−tz, 0, tx)` ; la base `(right, up, tangente)` est indirecte (déterminant −1) et `GeometryBatch.add` ne corrige pas le sens des faces, d'où des primitives retournées (faces arrière).
- `src/track/props/paris/decor.ts` `trackFrame` mode `along` : x = −right (péniches, pont de quai, guichets, dalles).
- `src/track/props/monistrol/gorge.ts` : ponts de pierre (repère z inversé, `zc` nié).
- `src/track/cities/monistrol.ts` `addJumpMarkers` : portique et fanions du grand saut (z inversé, décalages z niés).
- `src/track/testTrack.ts` : bottes de paille du raccourci (z = −d).
- Contrôlés et sains (base directe) : Lille, Lyon, Rome, Hambourg, Londres, Berlin/Marseille/Bruxelles/Venise (pas de `makeBasis` indirect), château de Monistrol (`castleFrame`). `trackFrame` de `lyon/kit.ts` est exporté mais inutilisé.
Réserve : correction validée par calcul du déterminant + build + e2e sans erreur, pas par capture d'écran.

## CI
`.github/workflows/deploy.yml` : `npx tsc --noEmit` + `npx vitest run` avant `npx vite build` (séquence passée en local). E2E non inclus (lourds ; lancer `npm run test:e2e` en local).

## Ouvert
Voir `BACKLOG.md` § « QA v0.3 » : Lyon nuit à 147 draw calls ; écran partagé à 176 ; items historiques non validés (M2.4/2.5/2.7/3.7/5.x) ; mesures sur appareils et réseaux réels ; contrôle visuel des correctifs de géométrie.
