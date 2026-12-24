# Retours des joueurs (sans serveur)

Les joueurs envoient des retours depuis le jeu. Ils sont **publiés publiquement**, **signés** par un pseudo lié à une clé, **non modifiables**, et **archivés chaque jour dans le dépôt**. Aucun serveur à nous, aucune notification.

## Pour le PO : consulter
| Où | Quoi |
|---|---|
| **https://antoinerep.github.io/elysee-kart/feedback.html** (lien « Retours de la communauté ↗ » dans le formulaire) | Vue en direct : relais Nostr + archive du dépôt. Regroupé **par catégorie puis par circuit**, doublons fusionnés (« Aussi signalé par N »), tri **Plus récents / Plus soutenus**, filtres catégorie / période / pseudo, tableau des **contributeurs**. Survoler un pseudo affiche la clé publique complète. |
| **`feedback/DIGEST.md`** dans le dépôt | Résumé groupé (mis à jour 1×/jour par le workflow), avec la clé publique de chaque contributeur. Lisible directement sur GitHub. |
| **`feedback/archive.jsonl`** | Événements bruts signés, un par ligne, **en ajout seul**. Source de vérité si les relais oublient. |

Rien n'est envoyé par e-mail, aucune issue n'est créée, personne n'est mentionné.

## Pour le PO : modérer depuis le site (menu d'admin)
Pas de mot de passe, pas de serveur, pas d'e-mail ni d'API GitHub : **le droit de modérer = posséder une clé privée d'admin** dont la clé publique figure dans **`feedback/admins.json`**.

**Devenir admin (une seule fois)**
1. Ouvrir **https://antoinerep.github.io/elysee-kart/feedback.html#admin** (ou lien discret « Admin » en bas de la page des retours ; rien dans le jeu).
2. « **Créer ma clé d'admin** » → la page affiche ta **clé publique `npub1…`** (bouton « Copier »). La clé privée reste dans ce navigateur (`localStorage`, `elysee-kart.admin.v1`, séparée de l'identité de joueur).
3. « **Exporter** » → copier la clé privée `nsec1…` dans ton **gestionnaire de mots de passe**. Ne la donne jamais, ne la mets jamais dans le dépôt.
4. Sur GitHub : `feedback/admins.json` → crayon « Edit » → `"pubkeys": ["npub1…ta clé…"]` → « Commit changes ».
5. Recharger `feedback.html#admin` (≈ 5 min de cache GitHub) → « **Clé reconnue comme admin ✅** » (sinon « Clé non listée dans feedback/admins.json ❌ » + la marche à suivre).
6. Deuxième appareil : `feedback.html#admin` → coller la `nsec1…` → « **Importer une clé d'admin** » (pas besoin de toucher à `admins.json`).

**Modérer** : chaque retour affiche « **Masquer** » et « **Masquer tous les retours de cet auteur** » → confirmation + motif facultatif → l'action signée est publiée sur les relais (« publié sur N/6 relais ») et la page s'actualise. Case « **Afficher les masqués (admin)** » : les retours masqués réapparaissent grisés, avec la cause et « **Rétablir** » / « **Rétablir l'auteur** ». « Journal de modération » dans le panneau. Les masqués disparaissent pour tout le monde sur la page et dans `DIGEST.md` (au passage suivant du workflow) ; ils **restent dans `archive.jsonl`**, tout comme les actions de modération (intégrité).

**Format** : événement Nostr **kind 1079** (régulier, non remplaçable : chaque action reste, aucune ne s'écrase), tags `t = elysee-kart-mod-v1`, **une seule** cible `e` (id du retour ou d'un +1) **ou** `p` (clé de l'auteur), `alt` ; contenu `{ "v":1, "action":"hide"|"unhide", "reason"?: "…" }` (motif ≤ 200 caractères). Lecture : la page et le script ne demandent aux relais que les actions des clés de `admins.json` (filtre `authors`), puis revérifient tout. Pour une même cible, **la dernière action (`created_at`) gagne** ; la page signe toujours une action strictement plus récente que la précédente sur la même cible. Masquage effectif = `hidden.json` **+** actions signées (ils s'additionnent : « Rétablir » ne lève pas une entrée de `hidden.json`, il faut la retirer du fichier).

## Sécurité de l'admin
**Ce qui protège**
- **La signature** Schnorr secp256k1 (Nostr, NIP-01) de chaque action : l'id est le hash SHA-256 de l'événement, la signature couvre l'id. Modifier la cible, l'action ou le motif, ou se faire passer pour la clé d'admin, casse la signature → action ignorée. Personne ne peut forger d'action sans la **clé privée**.
- **La liste `feedback/admins.json`** dans le dépôt, que seul le compte GitHub du propriétaire peut modifier. Une action n'est appliquée que si sa signature est valide **et** que son auteur y figure. La clé publique (`npub`) est publique sans aucun risque.
- **Une clé non listée peut publier des actions : elles sont simplement ignorées** (ni appliquées par la page, ni archivées par le script).
- **Aucun secret dans le code** : le panneau est public, le lien « Admin » visible ne donne aucun pouvoir. Le texte des joueurs (et les motifs) passe uniquement par `textContent`, jamais par `innerHTML`.

**Ce qui peut casser, et quoi faire**
- **Fuite de la clé privée** (appareil volé ou partagé, copie de la `nsec` envoyée à quelqu'un, extension de navigateur malveillante) → l'attaquant peut masquer / rétablir. **Révoquer** : retirer la clé de `admins.json` → effet immédiat (aux ≈ 5 min de cache près), **aucun redéploiement**, et toutes les actions passées de cette clé cessent de compter ; créer une nouvelle clé et l'ajouter.
- **Compromission du compte GitHub** → l'attaquant peut ajouter sa clé (et modifier tout le dépôt). **Activer la double authentification (2FA) GitHub**, idéalement avec une clé de sécurité ou une app TOTP, et garder les codes de récupération.
- **Perte de la clé** (données du navigateur effacées sans export) → aucun dégât : en créer une nouvelle et remplacer l'ancienne dans `admins.json`. D'où « **Exporter** et ranger dans le gestionnaire de mots de passe ».
- **`raw.githubusercontent.com` injoignable** → la page n'applique **aucune** action signée (statut « admins.json injoignable ») : elle ne fait jamais confiance par défaut. Seul effet : des retours masqués peuvent réapparaître pour ce visiteur le temps de la panne.
- Ce n'est **pas une suppression** : un retour masqué reste sur les relais publics et dans l'archive signée (c'est voulu : rien n'est altéré). Seule l'interface du jeu le cache.

## Pour le PO : masquer à la main (`hidden.json`, sans altérer)
Moyen manuel, toujours disponible (il s'ajoute au menu d'admin). Éditer **`feedback/hidden.json`** sur GitHub (pas besoin de redéployer : la page lit ce fichier sur `raw.githubusercontent.com`, cache ≈ 5 min) :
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
→ badge **⭐** à côté du pseudo sur la page et dans le résumé, ligne dans l'écran **Remerciements** du jeu (formulaire « Donner son avis » → « Remerciements »). La clé publique se copie dans la colonne « Clé publique » du tableau des contributeurs de `DIGEST.md`. Le suffixe `#abcd` seul ne suffit pas (4 caractères = collisions possibles).

## Côté joueur
- **Titre → « Donner son avis »** (rangée secondaire), **Pause → « Donner son avis »**, et une ligne discrète « Un avis sur le jeu ? » sous le **tableau final** au plus **une course terminée sur 5** (jamais si la limite du jour est atteinte).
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
- **Modération signée** : voir « Pour le PO : modérer depuis le site » et « Sécurité de l'admin ». Le script d'archive lit `admins.json`, n'archive que les actions des clés listées et applique la modération dans `DIGEST.md`.
- Fichiers : `config.ts` (constantes), `model.ts` (validation, vérification, agrégation, modération signée — pur), `admin.ts` (clé d'admin locale), `identity.ts`, `pow.ts` + `powWorker.ts`, `relayClient.ts`, `send.ts`, `remote.ts` (fichiers du dépôt), `digest.ts` + `node.ts` (script), `launcher.ts` + `prompt.ts` (léger, chargé avec le jeu), `FeedbackPanel.ts` + `feedback.css` (formulaire), `page.ts` + `page.css` + `/feedback.html` (page publique, 2e entrée Vite).

## Bilans réseau des parties en ligne
Pour comprendre les saccades, le jeu peut envoyer après chaque course en ligne les mesures du bilan affiché dans le salon (`src/net/report.ts`). Code : `src/net/reports/`.

**Lire** : `feedback/NET-REPORTS.md` (mis à jour chaque jour par le même workflow que les avis), ou tout de suite `node scripts/net-reports.mjs [--version 0.10.0+abc1234] [--dir dossier]`. Une ligne par joueur, regroupées par partie, puis une synthèse par version. Événements bruts signés : `feedback/net-reports.jsonl`, en ajout seul. Rien de tout cela n'apparaît sur la page des avis ni dans `DIGEST.md`.

- **Accord** : question Oui / Non posée une seule fois, dans le salon, pour cet envoi seulement (l'accord aux statistiques ne compte pas). Sans réponse = non. Choix modifiable dans le salon et dans Options → Graphismes et batterie (`elysee-kart.net.reports`, jamais emporté par une sauvegarde).
- **Contenu** : mesures (cause, secondes gênées, latence, gigue, silences, images par seconde, corrections, direct / TURN / relais), version, rôle, téléphone ou ordinateur, famille de navigateur, humains et bots, circuit, variante, mode, cylindrée, durée. Jamais de pseudo, de code de salon, d'identifiant de joueur ni de texte libre. « Ce qui est envoyé » montre le message exact.
- **Partie** : `game`, 64 bits tirés au hasard par l'hôte à chaque départ et joints au message `start` (champ facultatif, protocole inchangé). Il relie l'hôte et ses invités, rien d'autre. Hôte d'une version plus ancienne : pas de champ, donc pas de bilan de ses invités.
- **Événement** : kind **1080** (régulier), tags `t = elysee-kart-net-report-v1`, `t = …/<version>`, `alt`, `nonce` (16 bits). Clé **neuve à chaque envoi**, sans lien avec l'identité des avis. Date arrondie à l'heure ; un relais voit tout de même l'heure de réception et l'adresse IP.
- **Limite** : les **10 premières parties** par version et commit. Le jeu compte d'abord sur les relais ; il n'envoie que s'il en manque ou si sa partie y est déjà. Aucun relais ne répond : rien ne part. Des courses finies au même moment peuvent dépasser 10 ; le script en garde 20 au plus.
- **Quand** : après l'arrivée du dernier joueur, dans un Web Worker (lecture, preuve de travail, signature, envoi). Un nouveau départ l'interrompt, il reprend ensuite. Échec silencieux. Seulement sur `antoinerep.github.io`, sans `?net=` ni navigateur piloté. Tests : `?reports=ws://127.0.0.1:<port>`.
- **Lecture stricte** : signature, preuve de travail, date, étiquettes, et contenu identique au caractère près à ce que le jeu aurait écrit (mots d'une liste fermée, nombres bornés).
- **Limites** : la clé jetable empêche de reconnaître un tricheur, et n'importe qui peut fabriquer de faux bilans, y compris pour remplir les 10 places d'une version. Ce sont des indices, pas des preuves. Un bilan publié ne peut pas être effacé.

## Tester
- `npx vitest run tests/unit/net-reports.test.ts` et `npx playwright test tests/e2e/online-bilan.spec.ts` : bilans réseau (relais simulé, aucun envoi réel).
- `npx vitest run tests/unit/feedback.test.ts` — filtres, vraie PoW + signature, fixtures signées (`tests/unit/fixtures/feedback-events.jsonl`, PoW réelle 18 bits), limites, doublons, masquage / remerciements, identité, archive, résumé, **script Node** hors ligne.
- `npx vitest run tests/unit/feedback-admin.test.ts` — modération : action d'admin appliquée, clé non listée ignorée, signature / cible / auteur falsifiés ignorés, dernière action gagne, masquage par auteur, révocation, clé locale, résumé + script Node avec `admins.json`.
- `npx playwright test tests/e2e/feedback-admin.spec.ts` — menu d'admin (relais + `admins.json` simulés) : créer la clé → non listée ❌ → ajoutée → reconnue ✅ → masquer → disparu pour un visiteur non admin (qui n'a aucun bouton, même avec sa propre clé) → rétablir.
- `npx playwright test tests/e2e/feedback.spec.ts` — relais Nostr simulés (`routeWebSocket`, aucun réseau réel), dépôt simulé (`route`) : envoi depuis le titre (PoW réelle en worker), doublon refusé, remerciements, page publique groupée + archive + masquage + filtre + « +1 » ; pause + proposition du tableau final.
- Local : `node scripts/feedback-digest.mjs --offline --input tests/unit/fixtures/feedback-events.jsonl --dir /tmp/fb --now 1797886400` (ou sans `--offline` pour lire les vrais relais, lecture seule ; Node ≥ 22 recommandé, sinon le paquet `ws` est utilisé).
- Debug : `window.__game.feedback` (panneau chargé/ouvert, statut, clé publique, envois du jour, dernier id), `window.__game.feedbackUi.show()` ; sur la page : `window.__feedbackPage` (dont `admin` : statut d'`admins.json`, clé reconnue, nombre d'actions et de masqués).

## Limites connues
- **Relais publics** : ils peuvent oublier, filtrer un kind inconnu ou limiter le nombre d'événements renvoyés ; l'archive quotidienne compense pour l'historique, la page fusionne archive + relais. L'acceptation du kind 1078 par les 6 relais n'a pas été vérifiée en publication réelle (aucun événement de test publié) : à contrôler au premier vrai retour (« Retour publié sur N/6 relais »).
- **Suppression NIP-09** : un auteur peut demander aux relais d'effacer son retour (kind 5). La page et le script l'ignorent ; un retour déjà archivé reste dans le dépôt, un retour pas encore archivé peut disparaître des relais.
- **Spam déterminé** : la PoW rend le spam coûteux, pas impossible (nouvelles clés à volonté). Les limites par clé, les filtres et `hidden.json` (masquage par clé) restent le dernier rempart.
- **Identité** : la clé vit dans le navigateur ; effacer les données du site sans l'avoir exportée = nouvelle identité (nouveau `#abcd`). Le suffixe à 4 caractères distingue les homonymes à l'œil mais n'est pas unique : créditer avec la clé complète.
- **Filtre d'injures** volontairement simple (liste courte, mots entiers ou radicaux longs) : faux négatifs possibles → menu d'admin ou `hidden.json`.
- **Le workflow** ajoute un fichier `.github/workflows/feedback-digest.yml` : pousser un workflow demande un jeton avec le droit `workflow`. GitHub peut envoyer un e-mail si un workflow planifié échoue (le script évite les échecs) et **désactive les workflows planifiés après 60 jours sans activité** du dépôt : relancer via « Actions → Feedback digest → Enable / Run workflow ».
