# Jouer en ligne (sans serveur)

## Pour jouer
1. Le site est statique (`npm run build` → `dist/` sur GitHub Pages). Aucun serveur de jeu à nous.
2. L'hôte : titre → **En ligne** → pseudo → (case **Salon public** cochée par défaut) → **Créer un salon**. Un code de 5 lettres s'affiche ; **Copier le lien** donne `…/elysee-kart/?room=ABCDE` (`#/salon/ABCDE` marche aussi).
3. Les amis : ouvrent le lien, OU saisissent le code puis **Rejoindre**, OU cliquent **Rejoindre** dans la liste **Salons publics** de l'écran En ligne. Ils choisissent un pilote libre et cochent **Prêt**.
4. L'hôte règle circuit / tours / difficulté / bots puis **Ouvrir la séance** (jusqu'à 8 humains, bots pour compléter). En course : pas de pause, émotes 1–4, ping en haut à droite.
5. **Diagnostic** : dans le salon, la ligne « Réseau : Relais N/M · pair(s) · canal direct · ping » (cliquer pour le journal horodaté). Même contenu dans `window.__game.net.log` / `.signal`.

## Comment c'est fait (`src/net/`)
- **Où le salon est créé** : nulle part sur un serveur. « Créer » tire un code (`roomCode.ts`), puis le navigateur de l'hôte rejoint la « room » Trystero `elysee-kart/v1/<CODE>` (appId `antoinerep/elysee-kart`, `relays.ts`). L'hôte fait tourner toute la course (hôte autoritaire, `NetSession.ts` / `NetRace.ts`).
- **Comment l'invité le trouve** : il rejoint la même room. Trystero publie sur des **relais publics Nostr** (6 relais explicites vérifiés : nos.lol, relay.primal.net, relay.snort.social, relay.damus.io, nostr.data.haus, relay.mostro.network) une annonce chiffrée « je suis dans cette room » + l'offre WebRTC ; les deux navigateurs échangent ainsi leurs adresses (signalisation), puis ouvrent une **connexion WebRTC directe**.
- **Secours MQTT** (`trysteroTransport.ts`) : l'hôte écoute aussi via des brokers MQTT publics (HiveMQ, EMQX, Mosquitto). Un invité qui ne voit personne via Nostr en 8 s (`NET_SIGNAL_TIMEOUT`) essaie MQTT, puis ferme la stratégie inutile. `?net=mqtt` force MQTT, `?net=nostr` force Nostr.
- **Ce qui transite par les relais publics** : seulement la mise en relation (quelques messages chiffrés au début) et, pour la liste publique, l'annonce du salon. **Ce qui passe en direct** (WebRTC, chiffré DTLS) : tout le jeu — salon, entrées, snapshots 30 Hz, ping. Canal `rel` (fiable) = action Trystero ; canal `fast` (non fiable, pré-négocié id 42) pour inputs/snapshots.
- **Liste publique des salons** (`lobbyAnnounce.ts`, `lobbyDirectory.ts`) : l'hôte d'un salon public publie toutes les 20 s une annonce Nostr kind 30078 (tag `d` = code, `t` = `elysee-kart-lobby-v1`, expiration NIP-40 à 60 s), signée par une clé éphémère (aucun compte). Contenu en liste blanche : `{v, code, name, host, track, players, max, state, build}` ; le nom est **généré** (« Commission du Perchoir 42 »), jamais saisi ; les lecteurs valident chaque champ (pilote et circuit connus, nom généré, build identique, < 45 s) et affichent en `textContent`. À la fermeture, l'annonce est remplacée par une version « fermée ». nostr-tools (`/pure` + `/pool`) est chargé seulement à l'ouverture de l'écran En ligne (≈ 45 ko, 17 ko gzip).
- **Service worker** : page en network-first sans cache HTTP (`cache: 'no-cache'`, GitHub Pages sert `index.html` avec `max-age=600`), anciens caches purgés à l'activation, rechargement automatique si un nouveau SW prend la main dans les 15 s qui suivent le chargement.

## Panne corrigée le 2026-12-20
Trystero 0.27 livre les messages binaires en `Uint8Array` ; le code n'acceptait que des `ArrayBuffer` et **jetait tous les messages** : les pairs se voyaient (signalisation OK, canal ouvert) mais l'invité restait sur « Connexion à l'hôte… ». Corrigé (`toArrayBuffer`), plus : relais explicites, identité éphémère (deux onglets = deux joueurs), journal de diagnostic, secours MQTT.

## Tests
- Hors ligne : `?net=loopback` (BroadcastChannel), `?net=loopback-rtc` (vrai WebRTC signalé localement), options `&lag=80&loss=0.05` ; `tests/e2e/online.spec.ts`, `tests/e2e/online-public.spec.ts` (liste publique en loopback).
- **Réel, via Internet** (optionnel, deux contextes navigateur distincts) : `ONLINE_REAL=1 npx playwright test tests/e2e/online-real.spec.ts` (ajouter `ONLINE_REAL_URL=https://antoinerep.github.io/elysee-kart/` pour viser le site publié) : lien, code, MQTT, liste publique + course.

## Limites
- L'hôte simule toute la course : s'il quitte, « Dissolution ! » ; son onglet doit rester au premier plan. Un client déconnecté est remplacé par un bot « stagiaire ».
- Sans TURN, ~10–20 % des connexions échouent (réseau d'entreprise, 4G/5G à NAT symétrique, certains VPN) : le journal affiche alors `peer-connect-failed`. Solution : renseigner un serveur TURN dans **En ligne → Réseau (avancé)** (ex. clé personnelle Metered). Pas de TURN gratuit intégré (identifiants publics = volables).
- Relais et brokers publics : gratuits, sans garantie (un relais peut tomber ou limiter le débit) ; 6 relais Nostr + 3 brokers MQTT donnent de la marge. Les relais voient l'adresse IP des joueurs (pas le contenu du jeu).
- Liste publique : contenu non modéré par un tiers, d'où l'absence totale de texte libre. Un salon fermé brutalement disparaît au plus tard en 45–60 s.
