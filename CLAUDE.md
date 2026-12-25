# Élysée Kart — règles du projet

Jeu de course arcade 3D façon kart (drift à 3 niveaux de mini-turbo, figures sur tremplins, objets satiriques politiques, bots), en **TypeScript + Three.js + Vite**, cible **macOS** (Chrome/Safari, Apple Silicon, 60 FPS). Ton satirique bon enfant, caricatural, jamais haineux.

## Commandes (macOS)
| Commande | Effet |
|---|---|
| `npm install` | Dépendances (une fois) |
| `npm run dev` | Serveur de dev Vite sur http://127.0.0.1:5173 (ouvre le navigateur) |
| `npm run build` | Typecheck `tsc --noEmit` + bundle de production dans `dist/` |
| `npm run preview` | Sert `dist/` sur http://127.0.0.1:4173 |
| `npm test` | Tests unitaires Vitest (`tests/unit/`) |
| `npm run test:e2e` | Tests e2e Playwright headless avec le Chrome installé (`tests/e2e/`) |
| `npm run test:all` | build + unit + e2e (rare, à la demande) |
| `scripts/verif.sh <mots>` | Types, compilation et tests concernés en parallèle ; n'affiche que le verdict et les échecs |
| `scripts/carte.sh <mot>` | Où est quoi : fichiers, rôles, chapitres de `DESIGN.md` avec leurs lignes |
| `scripts/publier.sh` | Pousse, attend GitHub, vérifie le site (à lancer en arrière-plan) |
| `./scripts/play.sh` | Build + lance la preview et ouvre le jeu |

## Architecture (`src/`)
- `core/` — boucle de jeu (`Game.ts` : pas fixe `FIXED_DT` = 1/120 s + interpolation, menus ↔ course, démo derrière les menus), `RaceManager.ts` (course : grille, feux + départ turbo, checkpoints ordonnés anti-raccourci, tours, classement temps réel, arrivée, rubber-banding des bots, jauge de signature ; ordre d'un pas : bots → karts → collisions → objets → classement), `fallbacks.ts` (bot/objets de repli si `ai/`/`items/` absents), `Input.ts` (clavier + Gamepad API + navigation de menu), `types.ts` (**contrats partagés**).
- `physics/` — `Kart.ts` (physique arcade maison : raycast au sol, drift, mini-turbos, saut/figures, stats/difficulté, `KartControl`, respawn auto), `collisions.ts` (kart-kart par masse, obstacles mobiles), `tuning.ts` (**toutes** les constantes de gameplay).
- `data/` — `characters.ts` : les 16 pilotes (`CHARACTERS`, `DEFAULT_ROSTER_IDS`, `pickOpponents`).
- `render/` — `CameraRig.ts` (caméra ressort, FOV dynamique, shake), `KartModel.ts` (kart paramétré par `CharacterDef`, géométrie fusionnée = 6 draw calls/kart), `NameTag.ts` (étiquette des rivaux).
- `fx/` — particules partagées par tous les karts (étincelles de drift, flammes de boost, poussière, bursts).
- `track/` — circuits (spline centrale + largeur → route, murs, décor, tremplins, pads, boîtes, checkpoints, grille) ; `registry.ts` liste les circuits du menu. Contrat `TrackData`.
- `ui/` — `Hud.ts` (vitesse, chrono, tour, position, drift, objet + roulette, signature, feux, messages, mini-classement, tableau final, pause), `Menus.ts` (titre → pilote → circuit + difficulté).
- `ai/` (bots), `items/` (boîtes, roulette, objets, signatures) — branchés dans `main.ts` via `import.meta.glob` .
- `audio/` — `AudioEngine` (moteur, drift, SFX, spatialisation des bots) + `Music` (séquenceur chiptune, un thème par ville), 100 % Web Audio, branché dans `Game.ts` ; réglages touche M (`ui/AudioSettings.ts`).
- `render/characters/` — modèles low-poly des 16 pilotes et de leurs karts (`buildCharacterKart`), utilisés par `KartModel` et l’aperçu de sélection.
- `conjugaison/` — mode Conjugaison (docs/mode-conjugaison.md) : `questions.ts` (tirage), `gates.ts` (placement des portiques, voies, exclusions), `ConjugaisonMode.ts` (règles et état lus par l'affichage), `GateRenderer.ts` (portiques, 3 draw calls).
- `track/registry.ts` + `track/cities/<id>.ts` — registre des circuits (une ville = `meta` + `createTrack()`), détection automatique.

## Conventions
- TypeScript `strict`, pas de `any` hors tests/config. Fichiers en PascalCase pour les classes, camelCase sinon.
- Unités : mètres, secondes, radians. Axe Y vers le haut. Le kart avance selon son +Z local.
- Zéro allocation dans la boucle chaude (vecteurs temporaires réutilisés en module).
- Aucune constante magique de gameplay hors de `physics/tuning.ts` ; chaque valeur est documentée dans `DESIGN.md`.
- Aucun asset externe : géométrie procédurale low-poly + `MeshToonMaterial`, audio Web Audio synthétique.
- `window.__game` expose l'état de debug (utilisé par Playwright). Ne pas le retirer.
- Perf : viser < 150 draw calls, `InstancedMesh` pour les props répétés, une seule lumière directionnelle avec ombres.

## Protocole de délégation (strict)
Le lead (session principale) ne code pas directement une tâche du backlog : il la délègue au bon sous-agent (`.claude/agents/`), avec un brief autonome (fichiers, contrat, critère de fin).
| Domaine | Agent |
|---|---|
| Recherche web, faits, sources | `agent-researcher` → `docs/RESEARCH.md` |
| GDD, équilibrage, tables, tracés | `agent-game-designer` → `DESIGN.md`, `BACKLOG.md` |
| core / physics / render / fx / ui | `agent-engine-dev` |
| net (multijoueur en ligne `src/net/`), mobile (`src/mobile/`), pièces (`src/coins/`) | `agent-engine-dev` |
| track (circuits, monuments, tremplins, minimap) | `agent-track-artist` |
| ai / items / audio | `agent-ai-gameplay` |
| build, tests, FPS, cases du backlog | `agent-qa-tester` |

Règles :
1. Un fichier = un propriétaire. Les changements de contrat passent par `src/core/types.ts` et sont signalés.
2. Toute tâche se termine par `scripts/verif.sh <mots>` vert (tests concernés seulement) ; une tâche n'est cochée dans `BACKLOG.md` que par `agent-qa-tester`.
3. Un changement de gameplay ⇒ mise à jour de `DESIGN.md` par `agent-game-designer`.
4. Une tâche = un agent neuf, avec un brief court (fichiers, contrat, critère de fin) et le modèle le moins coûteux qui suffit : `sonnet` pour recherche, tests, textes et réglages simples ; `opus` pour physique, réseau et décors.
5. Sorties courtes partout : filtrer les commandes, lire par plages, ne jamais afficher `DESIGN.md` ou un journal en entier.
