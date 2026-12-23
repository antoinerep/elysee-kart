# BACKLOG — Élysée Kart

Légende : `[ ]` à faire · `[x]` validé par `agent-qa-tester` · (agent) = propriétaire.
Chaque milestone se termine par `npm run test:all` vert puis **revue humaine** avant de passer au suivant.

## À décider par le PO (mise à jour : 2026-12-23)
_Tout choix qui attend le PO vit ici, et nulle part ailleurs. Le retirer dès la réponse._

| Sujet | Proposition du lead |
|---|---|
| _(rien en attente)_ | |

**Tranché le 2026-12-23** : Coalitions en ligne et « La Chambre » publiées ensemble, en version **0.8** avec notes de version sur GitHub.

**Tranché le 2026-12-23** : voix françaises avec sous-titres traduits, Merkel et Merz en allemand. Défi du jour, défis à débloquer et tutoriel étoffé non retenus à ce stade : ne pas les reproposer. Seconde passe de ressemblance : attendre les retours des bêta-testeurs.

## File de travail (mise à jour : 2026-12-23)
Règles du PO : **une tâche par agent**, 2 agents au plus et un seul qui lance des tests lourds ; publier chaque sujet dès qu'il est vert.
Ordre : d'abord ce qui bloque les joueurs, puis ce qui est facile. Tout nouveau retour s'ajoute ici avant d'être lancé.

| # | Sujet | Urgence | Effort | État |
|---|---|---|---|---|
| 1 | v0.4 : relais de secours en ligne, choix « 2 joueurs » visible | — | — | **publié le 2026-12-22 (v0.4.0)**, essai par vrais relais publics réussi ; à confirmer chez les joueurs bloqués |
| 2 | Mobile : voir le code qu'on tape pour rejoindre | bloquant | — | **publié le 2026-12-22**, à confirmer sur un vrai téléphone |
| 3 | Mobile : consulter les stats d'un pilote (1er appui = voir, 2e = choisir) | haute | faible | **publié le 2026-12-22**, à confirmer sur un vrai téléphone |
| 4 | En ligne : laisser finir les derniers quand l'hôte a terminé | haute | moyen | **publié le 2026-12-22** |
| 6 | Vol plané, étape a : réceptions avec 10 pièces ramassées (Monistrol et Repas en 200cc, Marseille à 4 m du petit tremplin) | haute | faible | **fait** : les pièces ne comptent plus en vol |
| 6b | Vol plané, étape b : fin de la vérification (au doigt, écran partagé, Grand Prix, Bataille, fantôme), puis publication | haute | moyen | **publié le 2026-12-22 (v0.5.0)** |
| 5 | Mobile : veille, petits écrans, boutons réglables et gaucher, son iPhone, finitions | moyenne | — | **publié le 2026-12-22**, à confirmer sur un vrai téléphone |
| 19 | En ligne : changer son pseudo (J1 et J2) aussi depuis le salon | haute | faible | **publié le 2026-12-22** |
| 22 | En ligne : circuit au hasard par défaut dans un nouveau salon | — | faible | **publié le 2026-12-22** |
| 24 | **Énergie et fluidité** : le jeu rame, vide la batterie et fait chauffer (images par seconde sans limite, démo 3D derrière les menus, résolution et ombres) | bloquant | fort | passes 1, 2 et 3 **publiées** ; vrai téléphone à mesurer |
| 23 | Objets bien plus forts pour le 8e : fusée et étoile | haute | moyen | **publié le 2026-12-22** |
| 25 | Test « À propos » instable (1 fois sur 2, déjà en 0.5) : panneau parfois encore ouvert après Entrée puis Échap, ou écran titre très lent ; vérifier si c'est un vrai défaut | moyenne | faible | **corrigé**, avec 26 |
| 26 | **Écran titre regroupé** : 4 entrées au lieu de 17 boutons (voir docs/REVUE-2026-12.md) | haute | moyen | **publié le 2026-12-23** |
| 27 | **Paris refait** : vraies rues et îlots fermés, plus d'immeubles isolés, passants, sol texturé ; sert de modèle aux autres villes | haute | fort | **publié le 2026-12-23** ; 145 à 147 draw calls à 8 karts, à surveiller |
| 28 | Outils communs tirés de Paris : arrière-plan de ville continu, passants et spectateurs, textures de route et trottoirs, pignons habillés | haute | moyen | **fait** : `src/track/props/common/`, modèle dans `props/paris/ville.ts` |
| 29 | Lille (Citadelle), puis Londres, puis Rome | moyenne | moyen | Lille, Londres, Rome, Bruxelles, Marseille, Berlin, Hambourg et Lyon **publiées** ; Venise **publiée le 2026-12-23** |
| 30 | Bruxelles, Marseille, Berlin, puis Hambourg, Lyon, Venise ; lisibilité du Repas ; traits sur la route à Monistrol | faible | moyen | à faire, un par un |
| 31 | Grands Prix : intégrer tous les circuits | moyenne | faible | Coupe des Capitales (Londres, Bruxelles, Berlin) et Coupe du Banquet (Marseille, Venise, Repas) : **publiées le 2026-12-23** |
| 32 | **Mode Coalitions, gauche contre droite** (choix du PO) : course à 8 en 4 contre 4, points additionnés par équipe selon l'arrivée ; pas de dégâts entre alliés ; karts et minimap aux couleurs du camp ; pilotes du centre et invités (Macron, Merkel, Riner…) placés dans le camp en sous-effectif ; seul, à 2 sur un écran et en ligne. Règles à écrire dans DESIGN.md avant de coder | moyenne | fort | étapes A (seul) et B (camps visibles, à deux) **publiées en v0.7** ; reste C (en ligne) ; étape C **prête et testée** avec La Chambre ; **publié en v0.8 le 2026-12-23** |
| 21 | **Sept pouvoirs signature sans leur vrai effet** (Bardella, Lisnard, Roussel, Zemmour, Villepin, Arthaud, Merz) : simple boost de repli au lieu de l'effet annoncé (`src/items/ItemSystem.ts`, cas `default`) | haute | moyen | **publié le 2026-12-23** |
| 7 | Anglais | moyenne | moyen | **en cours** (branche `anglais`, reprise sur la v0.8) : 1. système de langues, menus, réglages, salon ; 2. course, pouvoirs, sous-titres, circuits |
| 8 | Allemand | moyenne | moyen | **en cours** (branche `allemand`) : textes écrits ; **pas de relecture avant publication, Juju vérifiera en jeu** (PO, 2026-12-23) ; reste à brancher et à vérifier à l’écran après l’anglais, puis voix allemandes de Merkel et Merz |
| 9 | Fluidité mesurée sur de vrais téléphones | moyenne | faible | attend le modèle de téléphone du PO |
| 10 | Tests unitaires plus rapides : garder l'essentiel, retirer les redondants, mesurer avant/après | basse | moyen | à faire (demande du PO, non prioritaire) |
| 13 | Mobile : joystick encore trop sensible (adoucir le réglage par défaut et la courbe) | basse | faible | à faire (demande du PO, non prioritaire) ; **fait** (courbe 2,5, montée 2,8/s) ; **publié en v0.8 le 2026-12-23** |
| 11 | Pilotes de l'Atelier visibles en ligne | basse | moyen | à faire |
| 33 | Atelier : élargir le champ « pouvoir » du code de partage (16 choix au plus, 12 utilisés) avant les 12 nouveaux pilotes, sans casser les anciens codes | moyenne | faible | **publié le 2026-12-23** |
| 34 | En ligne : l'invité ne voit pas les visuels propres des neuf anciens pouvoirs | moyenne | moyen | à faire |
| 35 | En ligne : un joueur dont la page se fige 3 s ou plus est expulsé à tort | haute | faible | **publié le 2026-12-23** (délai de 7 s, temps figé non compté) |
| 36 | En course, le bouton du son recouvre la fin des bandeaux de pouvoir en haut à droite ; bandeaux longs coupés par « … » | moyenne | faible | à faire |
| 37 | **Ressemblance des pilotes** (demande du PO) : les 28 visages comparés à des photos publiques ; à corriger surtout Boutin, Poutou, Bayrou, Dupont-Aignan, Hamon, Philippe, Glucksmann, Roussel, Lisnard, Arthaud | haute | moyen | **publiée en v0.6 le 2026-12-23** ; second passage possible : Villepin, Lassalle, Attal, Bardella, Macron |
| 38 | **En ligne : un invité peut être déclaré parti en pleine course** et remplacé par un bot (vu une fois en test, machine chargée) ; trouver la cause, et rendre son kart à un joueur qui revient | haute | moyen | **publié le 2026-12-23**, à confirmer sur de vrais téléphones |
| 39 | **Pilotes écologistes** pour compléter la gauche (demande du PO). Étapes : (a) recherche sourcée, (b) fiches et pouvoirs, (c) visages d'après photos, karts et voix | moyenne | moyen | fiches prêtes (`docs/pilotes-3.md`) ; **publiés le 2026-12-23** (protocole 9) |
| 40 | Hambourg sous la pluie : il pleut aussi dans l'Elbtunnel | basse | faible | à faire |
| 41 | Bardella jouable par tous (demande du PO) | haute | faible | **publié le 2026-12-23** |
| 42 | Mobile : le tableau final n'affichait pas le classement (déjà en ligne) | haute | faible | **publié le 2026-12-23** |
| 43 | Mobile, course d'un tour : « TOUR UNIQUE 1/1 » chevauche la position | moyenne | faible | **corrigé** (« TOUR 1/1 »), publié le 2026-12-23 |
| 44 | **Lyon, Fête des Lumières** (demande du PO) : lumignons multicolores aux fenêtres et le long de la piste, plus présents que les fenêtres éclairées ; façades et monuments illuminés avec des animations multicolores ; projecteurs balayant le ciel | haute | moyen | **publiée le 2026-12-23** |
| 45 | Gyroscope : sans doute trop vif lui aussi (32 % de braquage à mi-inclinaison) et lié par erreur à la sensibilité du joystick ; attendre les retours du test en famille | moyenne | faible | à faire |
| 46 | **Rangement des écrans** (demande du PO) : menu de pause mobile trop chargé ; bouton « Retour » du salon en ligne mobile placé autrement que les autres ; chercher les autres écrans en désordre et les écarts de cohérence | haute | moyen | revue faite (`docs/REVUE-ECRANS.md`), corrections **faites** ; **publié en v0.8 le 2026-12-23** |
| 47 | **Mode relais** (demande du PO, non prioritaire) : par équipes de deux, chacun court à son tour ; règles à écrire et à montrer au PO avant de coder | moyenne | moyen | **en cours** à la demande du PO (branche `relais`) : règles, puis code |
| 48 | **Bandeau d'info : mauvais lieu** sur Berlin, Marseille, Bruxelles, Londres, Venise, Repas et La Chambre (« au rond-point de la République ») | haute | faible | **corrigé**, publication le 2026-12-23. À reprendre dans les traductions : listes de zones en et de alignées sur `NEWS_TRACKS`, nouvelle entrée `inconnu` |
| 12 | Fiches de Marseille, Bruxelles, Londres et Venise dans DESIGN.md | basse | faible | à faire |
| 14 | Menus trop hauts : écran circuit en 1280×720 (13e carte), « Partage » à 2 joueurs sur petit écran | basse | faible | à faire |
| 15 | Écran partagé : le vent de J2 se coupe si J1 est à l'arrêt | basse | faible | à faire |
| 16 | Lyon de nuit : 149 draw calls pour une limite de 150 | basse | faible | à surveiller |
| 17 | **Nouveau circuit très dur** : montée étroite qui serpente, sans barrières, avec des sauts ; en cas de chute, retour au départ de la course. À prévoir : bots capables de tenir la piste, règle de chute en ligne et à 2 joueurs, difficulté affichée dans le menu | basse | fort | à faire (demande du PO, non prioritaire) ; commencer par le tracé et les règles (game designer) |
| 18 | **Nouveaux pilotes** : François Hollande, Philippe Poutou, Christine Boutin, Jean Lassalle, Jacques Cheminade, George Washington, plus d'autres candidats marquants récents. Étapes séparées : (a) recherche de répliques sourcées, (b) fiches, stats et pouvoirs, (c) visages, karts et voix, (d) écran de choix à plus de 16 pilotes | moyenne | fort | **publiés en v0.6 le 2026-12-23** (12 pilotes, 28 au total) |
| 20 | **Nouveau circuit « La Chambre »** : karts minuscules dans une chambre (lit, bureau, étagère, tapis, jouets), même échelle que le Repas présidentiel ; tremplins, raccourci et vol plané possible du bureau au lit. Étapes : (a) tracé et règles, (b) construction, (c) musique et vérification | moyenne | fort | à faire, après la v0.5 ; plan **validé par le PO le 2026-12-23** (`docs/circuit-chambre.md`), **construit**, musique **validée par le PO** ; **publié en v0.8 le 2026-12-23** |

## Phase 0 — Recherche & cadrage
- [x] Rapport de recherche technique, roster 2027, repères des 4 villes, DA → `docs/RESEARCH.md` (agent-researcher)
- [x] GDD initial + auto-critique & améliorations → `DESIGN.md` (agent-game-designer)
- [x] Projet TypeScript + Vite + Three.js, configs, agents `.claude/agents/`, `CLAUDE.md`, `BACKLOG.md` (lead)

## Milestone 1 — v0.1 Core Driving & Feel
- [x] M1.1 Boucle de jeu à pas fixe (1/120 s) + interpolation, pause, resize, reset `R` (agent-engine-dev)
- [x] M1.2 Input clavier (flèches + WASD/ZQSD physiques) + Gamepad API (agent-engine-dev)
- [x] M1.3 Physique arcade : accélération nerveuse, grip, offroad, murs, suivi du sol par requête de sol (agent-engine-dev)
- [x] M1.4 Drift avec hop, angle de dérapage, charge de mini-turbo 3 niveaux (bleu/orange/violet) + boost (agent-engine-dev)
- [x] M1.5 Tremplins : décollage, figures en l'air (salto/vrille/tonneau, jusqu'à ×3), boost d'atterrissage, wobble si raté (agent-engine-dev)
- [x] M1.6 Caméra dynamique : ressort, FOV selon vitesse, décalage en drift, shake, recul en l'air (agent-engine-dev)
- [x] M1.7 Particules : étincelles de drift colorées, flammes de boost, poussière, burst d'atterrissage (agent-engine-dev)
- [x] M1.8 Kart low-poly toon + pilote stylisé (agent-engine-dev)
- [x] M1.9 Circuit de test : spline, route, vibreurs, murs, épingle, chicane, relief, 2 tremplins, 3 pads de boost, décor low-poly (agent-track-artist)
- [x] M1.10 HUD : vitesse, chrono du tour, meilleur temps, jauge de drift, popups figures/turbo, FPS, aide touches, écran titre (agent-engine-dev)
- [x] M1.11 Tests unitaires (kart, track) + e2e Playwright (chargement sans erreur, conduite, drift, saut, FPS) (agent-qa-tester)
- [x] M1.12 Script `scripts/play.sh` de build + lancement macOS (agent-engine-dev)

## Milestone 2 — v0.2 Course, Bots & Objets
- [x] M2.0 Retouche drift suite au playtest v0.1 : moins glissant, rotation réduite, charge atteignable dans un vrai virage (agent-engine-dev / agent-game-designer) — QA v0.2 : violet atteint à ~94° (contrôleur, épingle), 106° niveau 2 en braquage intérieur total
- [x] M2.1 Checkpoints ordonnés + tours (3), anti-triche raccourcis, classement en temps réel (agent-engine-dev) — QA : course 1 tour complète, arrivée, tableau 8 lignes
- [x] M2.2 Départ arrêté avec feu tricolore + départ turbo (agent-engine-dev) — QA : feux, départ, phase racing
- [x] M2.3 7 bots IA : suivi de spline avec lookahead, lignes variées, drift en virage, gestion des tremplins (agent-ai-gameplay) — QA : 7 bots avancent sur les 7 circuits, aucun NaN/hors-monde (8 s)
- [ ] M2.4 Difficulté (50cc/100cc/150cc) + rubber-banding documenté (agent-ai-gameplay)  <!-- QA : non validé (seul 150cc testé) -->
- [ ] M2.5 Boîtes à objets (respawn), roulette d'objet pondérée selon la position (agent-ai-gameplay / agent-track-artist)  <!-- QA : non validé explicitement en e2e (giveItem utilisé, boîtes non testées) -->
- [x] M2.6 6 objets communs (cf. DESIGN.md) + objets signature (agent-ai-gameplay) — QA partiel : 6 objets communs OK ; signatures Le Pen/Macron/Riner/Philippe OK SAUF 49.3 sans ignoreOffroad (BUG)
- [ ] M2.7 Collisions kart-kart (poids) (agent-engine-dev)  <!-- QA : seulement tests unitaires, non validé en e2e -->
- [x] M2.8 Écran de sélection personnage/circuit (agent-engine-dev) — QA : menus clavier titre → pilote (16) → circuit (7) → course
- [x] M2.9 Validation QA M2 (agent-qa-tester)  <!-- 49.3 corrigé par le lead, e2e 41/41 -->

## Milestone 3 — v0.3 Les 4 Villes & le Roster complet
- [x] M3.1 Circuit Lyon : Presqu'île, quais du Rhône, tunnel de la Croix-Rousse, montée de Fourvière (agent-track-artist) — QA : 8 karts, 8 s, 59.9 FPS, drawCalls ≤ 120 (monuments non tous inspectés)
- [x] M3.2 Circuit Hambourg : Speicherstadt, Elbphilharmonie, port à conteneurs, ponts de l'Elbe, Reeperbahn (agent-track-artist) — QA : 8 karts, 8 s, 59.9 FPS, drawCalls ≤ 120 (monuments non tous inspectés)
- [x] M3.3 Circuit Monistrol-sur-Loire : Château des Évêques, ruelles en pente, sentiers en bord de ruisseau avec petites cascades (gorges du Bilhard, Marmite de Géants) (agent-track-artist) — QA : 8 karts, 8 s, 59.9 FPS, drawCalls ≤ 120 (monuments non tous inspectés)
- [x] M3.4 Circuit Lille : Grand-Place, Vieux-Lille pavé, Citadelle, Beffroi (agent-track-artist) — QA : 8 karts, 8 s, 59.9 FPS, drawCalls ≤ 120 (monuments non tous inspectés)
- [x] M3.6 Roster complet (candidats 2027 + Macron, Merkel, Merz) : stats, karts, caricatures low-poly distinctes (agent-engine-dev / agent-game-designer) — QA : 16 cartes, Bardella verrouillé, pas de Bertrand
- [ ] M3.7 Tous les objets signature implémentés et équilibrés (agent-ai-gameplay)  <!-- QA partiel : Le Pen, Macron, Riner, Philippe testés ; autres non -->
- [x] M3.8 Validation QA M3 + perf 60 FPS sur les 4 circuits (agent-qa-tester) — QA : perf OK sur les 4 circuits (59.9 FPS headless, ≤ 120 draw calls)

## Milestone 4 — v0.4 Paris, Rome & Grands Prix
- [x] M4.1 Circuit Paris : Champs-Élysées, Arc de Triomphe (rond-point de l'Étoile), Concorde, quais de Seine, Tour Eiffel, Louvre, Notre-Dame, montée de Montmartre (agent-track-artist) — QA : charge, conduite, perf 113 dc, Arc de Triomphe visible (autres monuments non inspectés)
- [x] M4.2 Circuit Rome : Colisée, Forum, Piazza Venezia, Fontaine de Trevi, Piazza Navona, Tibre, Castel Sant'Angelo, place Saint-Pierre (agent-track-artist) — QA : charge, conduite, perf 120 dc (monuments non tous inspectés)
- [x] M4.3 Minimap par circuit (6 villes) (agent-track-artist) — QA : minimap présente sur les 7 circuits (captures), touche N
- [x] M4.4 Ghost du meilleur tour (contre-la-montre) (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [ ] M4.5 Grands Prix (DESIGN §6.1 : Coupe de France, Sommet Européen, Tour d'Europe verrouillé tant que les 2 coupes ne sont pas finies) : titre → « Grand Prix » (coupe, difficulté, 1 ou 2 joueurs, reprise) → pilote(s) ; 3 tours fixes, mêmes 7 adversaires (grille = ordre du général) ; barème 15-12-10-8-6-4-2-1, égalité → dernière course puis temps cumulé ; écran « Résultats du scrutin » (intentions de vote % animées) ; rappel du général dans le HUD ; podium 3D (marches tricolores, 1er qui rit, Marianne dorée, confettis, jingles victoire/podium, titre humoristique) ; sauvegarde `elysee-kart.gp.v1` (trophée or/argent/bronze par coupe × difficulté, reprise d'une coupe interrompue). Code : `src/grandprix/`. Tests : `tests/unit/grandprix.test.ts`, e2e `tests/e2e/grandprix.spec.ts`. Reste : récompenses A16 (Bardella / Tondelier), emplacement `TrackData.podium` par ville (agent-engine-dev)
- [x] M4.6 Validation QA M4 + perf 60 FPS sur les 6 circuits (agent-qa-tester) — QA : perf OK sur les 6 circuits + essai (59.9 FPS, ≤ 120 draw calls)

## Milestone 5 — v0.5 Polish, Audio & App macOS
- [ ] M5.1 Audio Web Audio synthétique : moteur (pitch selon vitesse), drift, mini-turbo, objets, musique chiptune procédurale (agent-ai-gameplay)  <!-- QA partiel : window.__game.audio présent, panneau M OK, aucune erreur ; non écouté -->
- [ ] M5.2 Particules et feedbacks avancés (hit-stop, traînées, lignes de vitesse, confettis électoraux) (agent-engine-dev)
- [ ] M5.3 Options (qualité graphique, volume, remapping, assist drift, mode daltonien), sauvegarde locale des records (agent-engine-dev)
- [ ] M5.4 Build desktop macOS (app `.app` via Tauri ou Electron, à arbitrer) + script de lancement rapide (agent-engine-dev)
- [ ] M5.5 Validation QA finale (agent-qa-tester)
- [x] M5.6 Pièces « 1 € RF » (retour PO) : placement auto sur les 7 circuits, max 10 (+1 % vmax chacune), −3 sur un coup / −1 sur un mur fort, réapparition 12 s, HUD + tableau final, `window.__game.coins`. Tests : `tests/unit/coins.test.ts`, `tests/e2e/coins.spec.ts` (agent-engine-dev, DESIGN §5.1)  <!-- QA v0.3 : e2e vert (2026-12-21) -->

## Milestone 6 — v0.6 Multi & Mobile
_Spécifications : DESIGN.md §12 (multijoueur) et §13 (mobile). Hébergement statique, sans serveur dédié._
- [ ] M6.0 Vérifications avant le code réseau : Trystero (version, canal non fiable négocié sur le `RTCPeerConnection`, relais Nostr), état du cloud PeerJS, offres TURN gratuites, iOS (`audioSession`, `vibrate`, verrouillage d'orientation, plein écran) → `docs/RESEARCH.md` (agent-researcher)
- [ ] M6.1 Contrat `types.ts` multi-humains : `RacerState.controller` / `localIndex` / `displayName`, type `NetKartState` ; `RaceManager.step` avec les inputs par racer, `RaceOptions.humans`, `convertToBot(id)` ; le solo est inchangé (e2e existants verts) (agent-engine-dev, validé par le lead)
- [ ] M6.2 `Kart.getState/setState` sans allocation. Test unitaire : `setState(getState())` + 120 pas = 120 pas directs (écart < 1e-6) (agent-engine-dev)
- [ ] M6.3 `ItemSystem`, audio et IA sans hypothèse « racer 0 = joueur » ; projectiles exposés pour la sérialisation (type, propriétaire, position) (agent-ai-gameplay)
- [x] M6.4 Écran partagé à 2 : attribution des périphériques (clavier + manette, 2 manettes, clavier partagé), viewports haut/bas, HUD ×0,75 dupliqué, minimap et feux communs, préréglage qualité. Test e2e : 2 inputs simulés font avancer 2 karts, ≤ 220 draw calls, 60 FPS headless (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [x] M6.5 `src/net/` transport : interface `NetTransport` avec Trystero (Nostr par défaut, MQTT en plan B, PeerJS en plan C), deux canaux `rel` et `fast`, STUN, TURN optionnel dans les Options. Test : 2 pages Playwright se connectent via un transport local simulé (pas de réseau public en CI) (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [x] M6.6 `protocol.ts` : encodage binaire des inputs (4 o, redondance ×4) et des snapshots (position à 2 cm, ≈ 22 o par kart), version de protocole. Test unitaire : aller-retour encodage/décodage, écart de position ≤ 1 cm, snapshot de 8 karts + 16 projectiles ≤ 320 o (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [x] M6.7 Salon : création, code de 5 lettres et lien `#/salon/CODE`, pseudo, pilote unique par joueur, réglages de l'hôte (circuit, tours 1/2/3, cc, bots), prêt, ping, exclusion. Test e2e : 2 pages, conflit sur un même pilote → un seul gagnant (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [x] M6.8 Hôte autoritaire et client : inputs à 60 Hz, snapshots à 30 Hz, prédiction et réconciliation du kart local, interpolation des autres (100 ms), événements fiables, départ synchronisé. Test e2e (transport simulé avec 100 ms de latence et 5 % de pertes) : le client finit une course d'1 tour, sa position est identique chez l'hôte et chez le client à l'arrivée, aucune téléportation > 3 m hors culbute (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [x] M6.9 Incidents : client déconnecté → bot « stagiaire » après 3 s ; départ de l'hôte → « Dissolution ! » et retour au menu ; inputs hors bornes ignorés ; « Revanche ». Tests e2e sur chaque cas (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [x] M6.10 Contrôles tactiles : joystick flottant ou boutons ← →, accélération automatique, Drift / Objet / Signature, figure par glissement, gyroscope en option, masqués si une manette est connectée. Test e2e (émulation tactile Playwright, iPhone en paysage) : finir 1 tour au toucher (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [x] M6.11 HUD et menus mobiles : zones sûres, tailles minimales, menus au toucher, écran « tournez votre téléphone » en portrait. Test e2e : captures iPhone 13 et Pixel 7 en paysage, aucun élément coupé ; en portrait, le jeu est en pause et l'écran de rotation s'affiche (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [ ] M6.12 Préréglages qualité Mobile et Mobile+ avec résolution dynamique ; ≤ 90 draw calls en Mobile. Mesure manuelle : 60 FPS sur iPhone 13+, ≥ 30 FPS sur iPhone XR/11 (agent-engine-dev, mesure par agent-qa-tester)
- [ ] M6.13 Audio et vibrations sur mobile : `resume()` au premier toucher, suspension quand l'onglet est caché, astuce pour le mode silencieux iOS, `navigator.vibrate` seulement s'il existe, option on/off (agent-ai-gameplay)
- [ ] M6.14 PWA et hébergement : `base: './'`, manifeste, icônes générées au build, service worker (solo hors ligne), workflow GitHub Pages et `.gitlab-ci.yml`. Test : Lighthouse « installable », jeu solo chargé hors ligne après une première visite (agent-engine-dev)
- [x] M6.16 Perf « le jeu lagge » (Mac Retina) : profil par circuit (`docs/PERF.md`), pixelRatio plafonné à 1,5 + résolution dynamique (paliers 1,5/1,25/1,0/0,85), préréglages Graphismes Auto/Haute/Moyenne/Basse (touche G, `src/render/Quality.ts`, `src/ui/GraphicsSettings.ts`, localStorage), plus de re-sélection de programme par draw (matériaux partagés entre variantes, DoubleSide transparent, ombres instanciées), préchauffage des shaders (compile + rendu 1 px), pools de particules vides non dessinés, FPS HUD à 4 Hz, `MAX_STEPS_PER_FRAME` 8 → 5. Tests : `tests/unit/perf-quality.test.ts`, `tests/unit/perf-hud.test.ts`, e2e `tests/e2e/perf.spec.ts` (DPR 2, Paris/Rome, p95 rapporté) (agent-engine-dev)  <!-- QA v0.3 : e2e vert (2026-12-21) -->
- [ ] M6.15 Validation QA M6 : `npm run test:all`, essai réel à 2 machines sur 2 réseaux différents (4G + Wi-Fi), essai réel sur un iPhone et un Android (agent-qa-tester)

## Jalon « Vol plané — le Parachute doré »
_Spécifications : DESIGN.md §15 (règles validées par le PO, document à jour). Essai sur 3 circuits, puis revue du PO avant toute extension._
- [x] VP.1 Moteur : contrat `types.ts` (tremplin de vol, portes, anneaux), constantes `GLIDE_*` dans `tuning.ts`, décollage → figure → ouverture automatique → vol de 2 à 4 s, piquer (drift) / se redresser (frein), stick avant/arrière à la manette, boost si l'atterrissage est aligné. Les tremplins ordinaires ne changent pas (agent-engine-dev)
- [x] VP.2 Moteur : parachute fermé en cas de perte de contrôle, portes dans l'ordre, vol plafonné, replacement sans gain de temps. Tests unitaires sur chaque règle (agent-engine-dev)
- [ ] VP.3 Rendu : tremplin de vol reconnaissable, 16 parachutes (DESIGN §15.7) et celui de l'Atelier, anneaux, caméra de vol, aide à l'écran ; parachutes et anneaux instanciés ou fusionnés (agent-engine-dev)
- [ ] VP.4 En ligne et variantes : état du vol dans les snapshots, version de protocole, miroir, écran partagé, tactile (agent-engine-dev)
- [ ] VP.5 Zone Monistrol : grand saut de la Marmite, deux lignes, réception au pied de la remontée (agent-track-artist)
- [ ] VP.6 Zone Marseille : du Vallon des Auffes à la passe du Vieux-Port, boîtes de la Corniche déplacées ; tracé à valider par le PO (agent-track-artist)
- [ ] VP.7 Zone Repas présidentiel : vol en virage entre les deux branches de la table, réception dégagée dans l'allée intérieure ouest (agent-track-artist)
- [ ] VP.8 Pièces en l'air sur les deux lignes de chaque zone (agent-engine-dev)
- [ ] VP.9 Bots : pilotage du vol, choix de la ligne selon le niveau et la personnalité, ligne sûre quand ils attendent un humain (agent-ai-gameplay)
- [ ] VP.10 Sons : ouverture, souffle du vol, anneau, atterrissage aligné, dans la palette du DESIGN §8.1 (agent-ai-gameplay)
- [ ] VP.11 Reporter les valeurs mesurées dans DESIGN §15 et retirer les ⏳ (agent-game-designer)
- [ ] VP.12 QA : `npm run test:all`, critères du DESIGN §15.9 (durée de vol par niveau, gains sûre / risquée / raccourci, aucune chute gagnante, bots en normal et miroir, FPS et draw calls), puis essai du PO (agent-qa-tester)
_QA du 2026-12-22 (en pause) : VP.1 et VP.2 vérifiés (Vitest 1155/1155, vol au clavier sur les 3 zones en normal et miroir ; stick de manette non essayé dans le jeu). Reste : portée avec pièces (VP.5 à VP.8), draw calls et temps d'image (VP.3, VP.9), tactile (VP.4), écoute des sons (VP.10)._

## Idées à arbitrer
_Proposées, **non validées par le PO** : ne pas commencer sans son accord._
- [ ] Défis et déblocages : objectifs par circuit ou par pilote, récompenses visuelles seulement
- [ ] Pilotes de l'Atelier visibles en ligne : transmettre leur apparence aux autres postes, avec le même filtre de nom
- [ ] Tutoriel étoffé : raccourcis, aspiration, signatures, vol plané
- [ ] Défi du jour : même circuit, même pilote et même tirage pour tous, sans serveur

## QA v0.3 (2026-12-21) — voir `docs/QA-v03.md`
Vérifié : build/tsc, 729 tests unitaires, e2e 119 verts (hors `online-real`, volontairement désactivé), 12 circuits + 15 variantes (1 tour / 25 s, 8 karts, 0 erreur console, draw calls max 147, ~60 FPS headless).
Livré hors backlog (vérifié par la QA ou par e2e) :
- [x] 12 circuits : Berlin, Marseille, Bruxelles, Londres, Venise (+ miroir générique sur tous) ; 12 objets ; écran « Pouvoirs » (28 entrées)
- [x] Menus compacts (`menu-compact.spec.ts`), tutoriel interactif (`tutorial.spec.ts`), accessibilité (`accessibility.spec.ts`), bouton muet (`MuteButton`), touches J2 IJKL par défaut, libellés de touches adaptés au préréglage clavier
- [x] Mode Bataille, Grand Prix, contre-la-montre + fantôme, rejouer / photo, bandeau d'actualité, analytics, lobby public
Problèmes ouverts :
- [ ] Lyon nuit : 147 draw calls max (marge de 3 sous la limite de 150) — à surveiller à toute nouvelle prop
- [ ] Écran partagé : 176 draw calls (2 viewports) mesurés par `hud-zone.spec.ts` (limite 220 de M6.4 respectée, mais > 150 par définition)
- [ ] M2.4 (50/100cc), M2.5 (boîtes, respawn), M2.7 (collisions en e2e), M3.7 (toutes les signatures), M5.1 (audio non écouté), M5.2, M5.3, M5.4 (build macOS), M4.5 (récompenses A16, `TrackData.podium` par ville) : non validés / incomplets
- [ ] M6.12–M6.15 : mesures sur appareils réels (iPhone/Android), essai 2 réseaux 4G+Wi-Fi, TURN : hors portée headless (`online-real` désactivé par défaut)
- [ ] Géométrie retournée corrigée dans Paris (péniches, pont de quai, guichets), Monistrol (ponts, portique du grand saut), circuit d'essai (bottes) : correction vérifiée par calcul de déterminant, pas par capture — à contrôler à l'œil

