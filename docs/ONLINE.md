# Jouer en ligne (sans serveur)

## Pour jouer
1. Le site est statique (`npm run build` → `dist/` sur GitHub Pages). Aucun serveur de jeu à nous.
2. L'hôte : titre → **En ligne** → pseudo → (case **Salon public** cochée par défaut) → **Créer un salon**. Un code de 5 lettres s'affiche ; **Copier le lien** donne `…/elysee-kart/?room=ABCDE` (`#/salon/ABCDE` marche aussi).
3. Les amis : ouvrent le lien, OU saisissent le code puis **Rejoindre**, OU cliquent **Rejoindre** dans la liste **Salons publics** de l'écran En ligne. Ils choisissent un pilote libre. **Pas de bouton « Prêt »** : un invité présent est prêt, l'hôte lance quand il veut.
4. L'hôte règle circuit / tours / difficulté / bots puis **Ouvrir la séance** (jusqu'à 8 humains, bots pour compléter). En course : pas de pause, ping en haut à droite. Chaque humain a une étiquette **👤 pseudo** à sa couleur (J1 jaune, J2 cyan, puis une couleur par joueur, mêmes couleurs chez tous) au-dessus du kart, dans le mini-classement, le tableau final et la minimap (halo) ; les bots gardent le nom du pilote avec un **🤖** discret.
5. **Émotes** : touches **1–4** (ou bouton **💬** en haut à droite → roue de 4 choix, pensé pour le tactile). 1–2 = deux répliques du pilote (tirées de `src/data/voiceLines.ts`, déjà vérifiées), 3 = « Bravo ! », 4 = « Hein ?! Ha ha ! ». Bulle au-dessus du kart chez tous + sous-titre + voix si activée. Anti-spam : 1 toutes les 3 s, 3 max par 15 s (vérifié chez l'émetteur et chez l'hôte). Seul un index circule (le texte est recalculé chez chacun : rien d'injectable). Salon → case **« Émotes des autres : afficher »** pour les masquer.
6. **Fin de course** : tableau final en ligne avec **Revenir au salon** (tous) et, pour l'hôte, **Relancer une course** (même joueurs, mêmes réglages, invités en attente inclus, sans repasser par le salon). Retour automatique au salon pour tous **12 s après l'arrivée du dernier humain** (compte à rebours sur le tableau final et dans le salon). **Quitter le salon** ferme la session et ramène au menu principal.
7. **Diagnostic** : dans le salon, la ligne « Réseau : Relais N/M · pair(s) · canal direct · ping » (cliquer pour le journal horodaté). Même contenu dans `window.__game.net.log` / `.signal`.

## Comment c'est fait (`src/net/`)
- **Où le salon est créé** : nulle part sur un serveur. « Créer » tire un code (`roomCode.ts`), puis le navigateur de l'hôte rejoint la « room » Trystero `elysee-kart/v1/<CODE>` (appId `antoinerep/elysee-kart`, `relays.ts`). L'hôte fait tourner toute la course (hôte autoritaire, `NetSession.ts` / `NetRace.ts`).
- **Comment l'invité le trouve** : il rejoint la même room. Trystero publie sur des **relais publics Nostr** (6 relais explicites vérifiés : nos.lol, relay.primal.net, relay.snort.social, relay.damus.io, nostr.data.haus, relay.mostro.network) une annonce chiffrée « je suis dans cette room » + l'offre WebRTC ; les deux navigateurs échangent ainsi leurs adresses (signalisation), puis ouvrent une **connexion WebRTC directe**.
- **Secours MQTT** (`trysteroTransport.ts`) : l'hôte écoute aussi via des brokers MQTT publics (HiveMQ, EMQX, Mosquitto). Un invité qui ne voit personne via Nostr en 8 s (`NET_SIGNAL_TIMEOUT`) essaie MQTT, puis ferme la stratégie inutile. `?net=mqtt` force MQTT, `?net=nostr` force Nostr.
- **Ce qui transite par les relais publics** : seulement la mise en relation (quelques messages chiffrés au début) et, pour la liste publique, l'annonce du salon. **Ce qui passe en direct** (WebRTC, chiffré DTLS) : tout le jeu — salon, entrées, snapshots 30 Hz, ping. Canal `rel` (fiable) = action Trystero ; canal `fast` (non fiable, pré-négocié id 42) pour inputs/snapshots.
- **Liste publique des salons** (`lobbyAnnounce.ts`, `lobbyDirectory.ts`) : l'hôte d'un salon public publie toutes les 20 s une annonce Nostr kind 30078 (tag `d` = code, `t` = `elysee-kart-lobby-v1`, expiration NIP-40 à 60 s), signée par une clé éphémère (aucun compte). Contenu en liste blanche : `{v, code, name, host, track, players, max, state, build}` ; le nom est **généré** (« Commission du Perchoir 42 »), jamais saisi ; les lecteurs valident chaque champ (pilote et circuit connus, nom généré, build identique, < 45 s) et affichent en `textContent`. À la fermeture, l'annonce est remplacée par une version « fermée ». nostr-tools (`/pure` + `/pool`) est chargé seulement à l'ouverture de l'écran En ligne (≈ 45 ko, 17 ko gzip).
- **Service worker** : page en network-first sans cache HTTP (`cache: 'no-cache'`, GitHub Pages sert `index.html` avec `max-age=600`), anciens caches purgés à l'activation, rechargement automatique si un nouveau SW prend la main dans les 15 s qui suivent le chargement.

## Relais TURN de secours (à configurer par le PO)
**Pourquoi** : 10–20 % des connexions directes échouent (4G/5G à NAT symétrique, réseau d'entreprise, VPN). Un relais TURN fait transiter le trafic quand le direct est impossible.

**Comportement** (`src/net/turn.ts`, `trysteroTransport.ts`) : sans configuration, rien ne change. Avec configuration, en mode `fallback` (défaut) on tente d'abord le direct ; si le pair est vu mais la connexion échoue (`peer-connect-failed`), le joueur voit « Votre réseau bloque la connexion directe : nouvel essai via un relais TURN… », l'invité rejoint de nouveau la room avec TURN et l'hôte ajoute TURN pour les connexions suivantes. En mode `always`, TURN est proposé dès le départ (ICE choisit quand même le direct s'il marche). Un TURN saisi à la main dans **En ligne → Réseau (avancé)** reste prioritaire. Diagnostic : `window.__game.net.signal.turn` (`off` / `ready` / `active` / `manuel`) + journal.

**Options gratuites sans serveur à nous** (recherche du 2026-12-20, faite sans accès web : **à vérifier** sur les sites avant de choisir) :
| Offre | Coût | Utilisable sans serveur ? | Remarque |
|---|---|---|---|
| Metered « Open Relay » / TURN Metered | offre gratuite (~20 Go/mois, à vérifier) | **Oui** : compte gratuit → clé API publique ; le navigateur appelle `https://<app>.metered.live/api/v1/turn/credentials?apiKey=<clé>` ; ou identifiants statiques du tableau de bord | recommandé ; restreindre la clé au domaine si l'option existe |
| ExpressTURN | offre gratuite (quota mensuel, à vérifier) | **Oui** : identifiants statiques après inscription | URL du type `turn:relay1.expressturn.com:3478` (à vérifier) |
| Cloudflare Realtime/Calls TURN | gratuit jusqu'à un quota | **Non** sans serveur : identifiants courts générés via une API à jeton secret (il faudrait un Worker) | exclu |
| Twilio Network Traversal | payant | identifiants via API secrète | exclu |

Les identifiants TURN mis dans un site statique sont **lisibles par tous** (bundle JS) : quelqu'un pourrait consommer le quota. Avec une offre gratuite plafonnée, le risque se limite à l'épuisement du quota (le jeu retombe alors sur le direct).

**Ce que le PO doit faire** (Metered, exemple) :
1. Créer un compte gratuit sur metered.ca (TURN Server / Open Relay), créer une « app » TURN, copier la **clé API** (ou les identifiants statiques).
2. GitHub → dépôt `elysee-kart` → **Settings → Secrets and variables → Actions → onglet Variables → New repository variable** :
   - `VITE_TURN_API_URL` = `https://<votre-app>.metered.live/api/v1/turn/credentials?apiKey=<votre-clé>` (le format exact est affiché par Metered : à recopier tel quel) ;
   - OU (identifiants statiques, ExpressTURN/Metered) `VITE_TURN_URLS` = `turn:…:3478,turns:…:443?transport=tcp` (séparées par des virgules), `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` ;
   - optionnel : `VITE_TURN_MODE` = `always` (sinon `fallback`).
3. Relancer le workflow **Deploy to GitHub Pages** (Actions → Run workflow). Pour un build local : `VITE_TURN_API_URL=… npm run build`.
4. Vérifier : salon → journal réseau ; en partage de connexion 4G côté invité, « TURN activé » doit apparaître si le direct échoue.

Aucun identifiant n'est inventé ni livré dans le dépôt : sans ces variables, il n'y a pas de TURN par défaut.

## Panne corrigée le 2026-12-20
Trystero 0.27 livre les messages binaires en `Uint8Array` ; le code n'acceptait que des `ArrayBuffer` et **jetait tous les messages** : les pairs se voyaient (signalisation OK, canal ouvert) mais l'invité restait sur « Connexion à l'hôte… ». Corrigé (`toArrayBuffer`), plus : relais explicites, identité éphémère (deux onglets = deux joueurs), journal de diagnostic, secours MQTT.

## Tests
- Hors ligne : `?net=loopback` (BroadcastChannel), `?net=loopback-rtc` (vrai WebRTC signalé localement), options `&lag=80&loss=0.05` ; `tests/e2e/online.spec.ts` (salon sans « Prêt », étiquettes 👤/🤖, émotes + anti-spam + roue, tableau final en ligne, retour auto au salon, relance par l'hôte), `tests/e2e/online-public.spec.ts` (liste publique en loopback). Unitaires : `tests/unit/net-emotes-turn.test.ts`.
- **Réel, via Internet** (optionnel, deux contextes navigateur distincts) : `ONLINE_REAL=1 npx playwright test tests/e2e/online-real.spec.ts` (ajouter `ONLINE_REAL_URL=https://antoinerep.github.io/elysee-kart/` pour viser le site publié) : lien, code, MQTT, liste publique + course.

## Limites
- L'hôte simule toute la course : s'il quitte, « Dissolution ! » ; son onglet doit rester au premier plan. Un client déconnecté est remplacé par un bot « stagiaire ».
- Sans TURN configuré (§ Relais TURN), ~10–20 % des connexions échouent (réseau d'entreprise, 4G/5G à NAT symétrique, certains VPN) : message « Votre réseau bloque la connexion directe… » et `peer-connect-failed` dans le journal. Le joueur peut aussi saisir son propre TURN dans **En ligne → Réseau (avancé)**.
- Relais et brokers publics : gratuits, sans garantie (un relais peut tomber ou limiter le débit) ; 6 relais Nostr + 3 brokers MQTT donnent de la marge. Les relais voient l'adresse IP des joueurs (pas le contenu du jeu).
- Liste publique : contenu non modéré par un tiers, d'où l'absence totale de texte libre. Un salon fermé brutalement disparaît au plus tard en 45–60 s.
