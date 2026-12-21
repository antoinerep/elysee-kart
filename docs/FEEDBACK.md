# Retours des joueurs (sans serveur)

Les joueurs envoient des retours depuis le jeu. Ils sont **publiés publiquement**, **signés** par un pseudo lié à une clé, **non modifiables**, et **archivés chaque jour dans le dépôt**. Aucun serveur à nous, aucune notification.

## Pour le PO : consulter
| Où | Quoi |
|---|---|
| **https://antoinerep.github.io/elysee-kart/feedback.html** (lien « Retours de la communauté ↗ » dans le formulaire) | Vue en direct : relais Nostr + archive du dépôt. Regroupé **par catégorie puis par circuit**, doublons fusionnés (« Aussi signalé par N »), tri **Plus récents / Plus soutenus**, filtres catégorie / période / pseudo, tableau des **contributeurs**. Survoler un pseudo affiche la clé publique complète. |
| **`feedback/DIGEST.md`** dans le dépôt | Résumé groupé (mis à jour 1×/jour par le workflow), avec la clé publique de chaque contributeur. Lisible directement sur GitHub. |
| **`feedback/archive.jsonl`** | Événements bruts signés, un par ligne, **en ajout seul**. Source de vérité si les relais oublient. |

Rien n'est envoyé par e-mail, aucune issue n'est créée, personne n'est mentionné.

## Pour le PO : masquer (sans altérer)
Éditer **`feedback/hidden.json`** sur GitHub (pas besoin de redéployer : la page lit ce fichier sur `raw.githubusercontent.com`, cache ≈ 5 min) :
```json
{ "ids": ["<id de l'événement, 64 hex>"], "pubkeys": ["<clé publique hex ou npub1…>"] }
```
- `ids` masque un retour (ou un « +1 ») ; `pubkeys` masque **tout** ce qu'une clé a publié (retours et +1).
- L'id d'un retour : 12 premiers caractères dans `DIGEST.md` (`` `00000e0a0e52` ``), id complet dans `archive.jsonl`.
- Les événements masqués **restent dans l'archive** ; ils disparaissent de la page et du résumé (au prochain passage du workflow, ou « Run workflow »).

## Pour le PO : remercier (gratification)
Éditer **`feedback/credits.json`** :
```json
{ "credits": [ { "pubkey": "<clé publique hex ou npub>", "nick": "Carole#2e56", "note": "Idée retenue : circuit de Strasbourg", "date": "2027-01-10" } ] }
```
→ badge **⭐** à côté du pseudo sur la page et dans le résumé, ligne dans l'écran **Remerciements** du jeu (formulaire « 💬 Retour » → « Remerciements »). La clé publique se copie dans la colonne « Clé publique » du tableau des contributeurs de `DIGEST.md`. Le suffixe `#abcd` seul ne suffit pas (4 caractères = collisions possibles).

## Côté joueur
- **Titre → « 💬 Retour »** (rangée secondaire), **Pause → « 💬 Retour »**, et une ligne discrète « Un avis sur le jeu ? » sous le **tableau final** au plus **une course terminée sur 5** (jamais si la limite du jour est atteinte).
- Formulaire : pseudo (2–20 caractères, lettres/chiffres/espace/`.-_'`, pas de lien ni d'injure), catégorie (**Bug, Idée, Circuit, Pilote / équilibrage, Autre**), note 1–5 facultative, texte 10–500 caractères (pas de lien). Avertissement affiché : publication publique et définitive, signée par le pseudo, aucune donnée personnelle ; les relais voient l'adresse IP (comme le jeu en ligne). Aucun cookie, envoi uniquement au clic : le choix sur la mesure d'audience ne change rien ici.
- **Contexte joint automatiquement** (rien de personnel) : version (`package.json` + commit court), circuit (en course), difficulté, mode (menu, course, grand prix, contre-la-montre, bataille, 2 joueurs, en ligne), appareil (mobile / ordinateur), FPS moyen.
- **Identité** : à la 1re remontée, une paire de clés Nostr est créée et gardée dans `localStorage` (`elysee-kart.feedback.v1`, avec le pseudo et le journal d'envoi). Affichage « **Pseudo#abcd** » (4 premiers caractères hex de la clé publique) : personne ne peut signer sous ce pseudo à la place de l'auteur. « Mon identité » → **Exporter ma clé** (code `nsec1…`, affiché seulement après clic, avec avertissement) / **Importer** sur un autre appareil.
- **« +1 »** sur la page publique : un par clé et par retour (même identité locale que le jeu, même origine).

## Comment c'est fait (`src/feedback/`)
- **Événement de retour** : Nostr **kind 1078**, kind *régulier* (plage 1000–9999) donc **non remplaçable** : un relais garde chaque version, l'auteur ne peut pas publier une version qui écrase l'ancienne (contrairement aux kinds 10000–19999 et 30000–39999 ; le 30078 de la liste des salons est, lui, remplaçable). Kind non attribué par les NIP au 2026-12-21. Tags : `t = elysee-kart-feedback-v1`, `alt` (NIP-31, texte de repli pour les clients Nostr), `nonce` (NIP-13). Contenu JSON en liste blanche : `{ v:1, cat, nick, text, rating, ctx:{ ver, track, trackName, diff, mode, dev, fps } }`.
- **« +1 »** : réaction NIP-25 (kind 7, contenu `+`, tags `e` = retour, `p`, `k = 1078`, `t`).
- **Anti-spam** : preuve de travail **NIP-13** de **18 bits** par retour (≈ 1 à 3 s sur Mac, calculée dans un **Web Worker** `powWorker.ts`, le jeu ne fige pas), **14 bits** par +1 (≈ 0,1 s) ; limite locale **5 retours / jour**, doublons (texte identique ou très proche d'un envoi précédent) refusés. Le **lecteur** (page + script) ignore : signature ou id invalides, PoW insuffisante (bits réels **et** cible annoncée dans `nonce`), kind/tag/schéma inattendus, pseudo/texte hors règles, contenu > 1600 caractères, date > 10 min dans le futur, au-delà de **5 retours par clé et par jour UTC** (les plus anciens gardés) et de 60 +1 par clé et par jour ; le +1 d'un auteur sur son propre retour ne compte pas.
- **Regroupement** (`model.ts`) : catégorie → circuit (« Général (hors circuit) » en dernier) → **groupes de doublons** (même catégorie et même circuit, textes identiques après normalisation ou similarité de trigrammes ≥ 0,6). Soutiens d'un groupe = auteurs des doublons + votants distincts, hors auteur du premier retour.
- **Relais** : les 6 relais de `src/net/relays.ts` (mêmes que le jeu en ligne). nostr-tools et le panneau sont chargés **à la demande** (le bundle principal ne grossit que du lanceur, ~2 ko).
- **Archive** : `.github/workflows/feedback-digest.yml` (planifié 05:17 UTC + « Run workflow ») → `node scripts/feedback-digest.mjs` lit les relais jusqu'à EOSE, revérifie chaque événement, **ajoute** les nouveaux à `archive.jsonl` (lignes existantes jamais réécrites), régénère `DIGEST.md` si son contenu change, commit `feedback: archive du AAAA-MM-JJ [skip ci]` seulement s'il y a du nouveau. Le script ne fait jamais échouer le job pour une panne de relais. `deploy.yml` ignore `feedback/**` (pas de redéploiement). L'intégrité se prouve deux fois : chaque ligne est signée par son auteur (toute modification casse la signature), et l'historique git montre que le fichier n'a fait que grandir.
- Fichiers : `config.ts` (constantes), `model.ts` (validation, vérification, agrégation — pur), `identity.ts`, `pow.ts` + `powWorker.ts`, `relayClient.ts`, `send.ts`, `remote.ts` (fichiers du dépôt), `digest.ts` + `node.ts` (script), `launcher.ts` + `prompt.ts` (léger, chargé avec le jeu), `FeedbackPanel.ts` + `feedback.css` (formulaire), `page.ts` + `page.css` + `/feedback.html` (page publique, 2e entrée Vite).

## Tester
- `npx vitest run tests/unit/feedback.test.ts` — filtres, vraie PoW + signature, fixtures signées (`tests/unit/fixtures/feedback-events.jsonl`, PoW réelle 18 bits), limites, doublons, masquage / remerciements, identité, archive, résumé, **script Node** hors ligne.
- `npx playwright test tests/e2e/feedback.spec.ts` — relais Nostr simulés (`routeWebSocket`, aucun réseau réel), dépôt simulé (`route`) : envoi depuis le titre (PoW réelle en worker), doublon refusé, remerciements, page publique groupée + archive + masquage + filtre + « +1 » ; pause + proposition du tableau final.
- Local : `node scripts/feedback-digest.mjs --offline --input tests/unit/fixtures/feedback-events.jsonl --dir /tmp/fb --now 1797886400` (ou sans `--offline` pour lire les vrais relais, lecture seule ; Node ≥ 22 recommandé, sinon le paquet `ws` est utilisé).
- Debug : `window.__game.feedback` (panneau chargé/ouvert, statut, clé publique, envois du jour, dernier id), `window.__game.feedbackUi.show()` ; sur la page : `window.__feedbackPage`.

## Limites connues
- **Relais publics** : ils peuvent oublier, filtrer un kind inconnu ou limiter le nombre d'événements renvoyés ; l'archive quotidienne compense pour l'historique, la page fusionne archive + relais. L'acceptation du kind 1078 par les 6 relais n'a pas été vérifiée en publication réelle (aucun événement de test publié) : à contrôler au premier vrai retour (« Retour publié sur N/6 relais »).
- **Suppression NIP-09** : un auteur peut demander aux relais d'effacer son retour (kind 5). La page et le script l'ignorent ; un retour déjà archivé reste dans le dépôt, un retour pas encore archivé peut disparaître des relais.
- **Spam déterminé** : la PoW rend le spam coûteux, pas impossible (nouvelles clés à volonté). Les limites par clé, les filtres et `hidden.json` (masquage par clé) restent le dernier rempart.
- **Identité** : la clé vit dans le navigateur ; effacer les données du site sans l'avoir exportée = nouvelle identité (nouveau `#abcd`). Le suffixe à 4 caractères distingue les homonymes à l'œil mais n'est pas unique : créditer avec la clé complète.
- **Filtre d'injures** volontairement simple (liste courte, mots entiers ou radicaux longs) : faux négatifs possibles → `hidden.json`.
- **Le workflow** ajoute un fichier `.github/workflows/feedback-digest.yml` : pousser un workflow demande un jeton avec le droit `workflow`. GitHub peut envoyer un e-mail si un workflow planifié échoue (le script évite les échecs) et **désactive les workflows planifiés après 60 jours sans activité** du dépôt : relancer via « Actions → Feedback digest → Enable / Run workflow ».
