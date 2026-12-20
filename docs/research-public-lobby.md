# Recherche : liste publique de salons sans serveur (2026-12-20)

Légende : [V] vérifié (source citée, 2026-12-20), [P] pressenti (connaissance générale, non revérifié), [I] incertain.
Limite de cette passe : aucun test réseau réel (publish sur relais) n'a été fait. Tout point "accepté par le relais X" reste à tester par un petit script de smoke test.

## 1. Nostr comme annuaire

### Faits NIP-01 [V]
Source : https://github.com/nostr-protocol/nips/blob/master/01.md
- Éphémère : 20000 <= kind < 30000, les relais ne sont pas tenus de les stocker (donc un nouvel arrivant ne voit PAS les annonces passées, seulement celles émises après son abonnement). Inadapté à un annuaire "je consulte quand j'arrive".
- Remplaçable adressable : 30000 <= kind < 40000, le relais garde le dernier événement par (kind, pubkey, tag `d`). Adapté : une annonce = un événement, mise à jour en le republiant.
- Filtre : `kinds`, `#<lettre>` (ex. `#t`), `since`, `limit` ; une requête renvoie d'abord le stocké puis EOSE puis le flux live.
- Un relais peut répondre `OK false` ou `rate-limited` : il faut gérer l'échec.

### Choix recommandé [P]
- `kind: 30078` (NIP-78, données applicatives arbitraires, adressable) avec :
  - `d` = code du salon (ex. `K7QF`),
  - `t` = `elysee-kart-lobby-v1` (tag propre au jeu, le `v1` permet de casser le schéma),
  - `expiration` (NIP-40) = now + 60 s.
- Alternative : un kind adressable "maison" (ex. 31337-like) évite de se mélanger aux autres apps NIP-78 mais risque d'être filtré par certains relais ; 30078 est le plus probablement accepté [I].
- Le relais ne garantit pas l'effacement : toujours filtrer côté client `created_at > now - 45 s` ET ignorer les événements dont `expiration` est passé.

### Relais publics [V partiel]
- relay.damus.io : NIP-11 liste les NIPs 1, 2, 4, 9, 11, 28, 40, 45, 59, 70 (NIP-40 expiration et NIP-09 suppression supportés). Pas d'auth ni paiement annoncés. Source : https://relay.damus.io
- nos.lol : NIPs 1, 2, 4, 9, 11, 28, 40, 45, 70 ; "accepte généralement les notes sauf spam". Source : https://nos.lol
- relay.nostr.band : injoignable (timeout 30 s) lors du test [I], à ne pas retenir sans re-test.
- relay.snort.social : non vérifié [I].
- Acceptation effective du kind 30078 sans POW/auth : [I], non testée. Les relais peuvent limiter par taille, débit ou rejeter les pubkeys inconnues. Prévoir 4 relais (damus, nos.lol, + 2 autres à tester : offchain.pub, relay.primal.net, nostr.mom [P]) et considérer l'annonce publiée si au moins 1 `OK true`.
- Débit : pas de chiffres publics fiables [I]. Un heartbeat toutes les 20 s par hôte (3 événements/min) est très modeste ; éviter plus d'1 événement / 10 s.

### Rafraîchissement et suppression
- Heartbeat 20 s : republier le même `d` (remplace l'ancien). Expiration à 60 s : si l'hôte plante, l'annonce disparaît seule côté client.
- Suppression propre : republier avec `expiration` = now (ou contenu `{"closed":true}`) ; NIP-09 (kind 5) est supporté par damus/nos.lol mais n'est qu'une demande [P]. L'expiration courte + filtrage client suffit.
- Clé éphémère : `generateSecretKey()` à chaque session d'hôte, pas de compte nécessaire.

### nostr-tools [V partiel]
Source : https://cdn.jsdelivr.net/npm/nostr-tools@2.26.0/README.md (et https://unpkg.com/nostr-tools@2.17.0/README.md)
- Dépend seulement de @scure/@noble. Importer par sous-chemins pour le tree-shaking : `nostr-tools/pure` (`generateSecretKey`, `finalizeEvent`, `verifyEvent`) et `nostr-tools/pool` (`SimplePool`).
- Taille bundle : non mesurée [I] ; mesurer avec `vite build` + rollup visualizer. Alternative sans dépendance : WebSocket brut + `@noble/curves` schnorr (~quelques ko) [P], ou écrire le protocole à la main (REQ/EVENT sont du JSON ; seule la signature schnorr secp256k1 est non triviale).
- API : `pool.publish(relays, event)` (renvoie des promesses par relais), `pool.subscribeMany(relays, filter, { onevent, oneose })`, `sub.close()`.

### Réutiliser Trystero ? [V]
Sources : https://github.com/dmotz/trystero/blob/main/docs/signaling.md , https://github.com/dmotz/trystero/blob/main/docs/troubleshooting.md
- `getRelaySockets()` renvoie la table url -> WebSocket (stratégie nostr), `defaultRelayUrls` exporte la liste par défaut, `relayConfig.urls` impose ses propres relais (redondance 5 par défaut, ignorée si `urls` fournie).
- Trystero n'expose pas d'API de liste de salons (https://github.com/dmotz/trystero).
- On pourrait envoyer ses propres `REQ/EVENT` sur ces sockets, mais ils portent les messages de Trystero (kind éphémère, à ma connaissance 29333 [P], non confirmé dans le code) : fragile. Mieux : connexion séparée avec les MÊMES URLs (`defaultRelayUrls`) pour éviter la divergence, ou liste fixe commune aux deux usages.

## 2. Alternatives

| Option | Fiabilité | Latence | Vie privée | Modération | Verdict |
|---|---|---|---|---|---|
| Nostr 30078 | moyenne-bonne (multi-relais) | ~1 s | IP visible des relais ; clé éphémère | contenu libre, filtrer côté client | Principal |
| MQTT retained (broker.hivemq.com wss 8884, test.mosquitto.org wss 8081) | bonne mais brokers "de test" | <1 s | idem | topics ouverts, spam possible | Plan B |
| Trackers WebTorrent | tracker = pairs d'un infohash, pas de métadonnées | moyenne | IP visibles | pas de nom de salon | Possible : un infohash fixe liste les pairs hôtes, sans métadonnées, trop pauvre |
| Firebase/Supabase gratuit | bonne | rapide | compte à nous, clé publique exposée | règles de sécurité à écrire | Contraire à "pas de serveur à nous", écarté sauf secours |
| GitHub Issues/Discussions | : | : | : | : | Exclu : écrire exige un token (OAuth/PAT) ; un token dans un site statique est public donc volable ; quotas API 60 req/h anonyme en lecture |
| PeerJS listAllPeers | : | : | : | : | Exclu : désactivé par défaut (`allow_discovery` false) ; sur le cloud public il faut demander l'activation par email |

- MQTT [V] : HiveMQ public : WSS 8884, clients à débit de connexion limité (erreur RATE_EXCEEDED si reconnexions trop fréquentes) ; un message retenu à payload vide supprime le retained. Mosquitto : WSS 8081. Pas de limites chiffrées publiées sur les messages retenus. Sources : https://www.hivemq.com/public-mqtt-broker , https://community.hivemq.com/t/public-online-broker-retained-messages/491 , https://www.github.com/mqtt/mqtt.org/wiki/public_brokers . Avantage : retained = annuaire natif (on s'abonne à `elysee-kart/v1/lobbies/+`, on reçoit tout de suite l'état) ; suppression via Last Will (LWT) à payload vide, très propre. Inconvénient : 2 brokers seulement, test.mosquitto.org notoirement instable [P].
- PeerJS [V] : source https://www.jsdocs.io/package/peerjs et https://peerjs.com/peerserver.html.
- Modération (toutes options) : ne publier JAMAIS de texte libre. Nom de salon = généré (ex. "Salon-Baguette-42" depuis 2 listes de mots), pseudo hôte filtré/limité à un pilote du roster, longueur max, validation stricte du schéma côté lecteur, ignorer tout champ inconnu, affichage en `textContent` (jamais innerHTML).

## 3. Pourquoi le mode en ligne peut échouer

Causes classées par probabilité [P sauf indication] :
1. Relais Nostr injoignables/lents : Trystero en utilise 5 par défaut, mais des relais tombent ; réseau d'entreprise ou DNS filtrant les `wss://`. Test : `getRelaySockets()` et lire `readyState` (1 = ouvert) [V].
2. Pas de connexion pair-à-pair après signalement : environ 10-15 % des paires (NAT strict, entreprise, CGNAT, VPN) nécessitent TURN ; l'erreur est `peer-connect-failed` avec `turnConfigured: false` dans `room.onError` [V, troubleshooting.md]. Trystero accepte `turnConfig` dans `joinRoom()`. Éviter les identifiants TURN longue durée dans le code public.
3. `appId` ou nom de salon différents entre les deux joueurs (casse, espaces, version du jeu dans le nom) ; collisions possibles si appId trop générique : utiliser un identifiant propre type `antoinerep/elysee-kart` [V, troubleshooting.md].
4. Deux onglets du même navigateur : identité persistante partagée, pas de `onUserJoin` ; utiliser une fenêtre privée ou `identity: 'none'` [V].
5. Mixed content : GitHub Pages est en HTTPS, donc tout relais doit être `wss://` (un `ws://` est bloqué) [P]. Aucun problème d'origine WebRTC en HTTPS.
6. CSP : GitHub Pages n'impose pas de CSP par défaut [P] ; vérifier qu'aucune balise `<meta http-equiv="Content-Security-Policy">` n'a été ajoutée au `index.html` (sinon autoriser `connect-src wss:`).
7. Version de Trystero 0.27 : relire le changelog et vérifier que le paquet importé est bien celui de la stratégie nostr (`@trystero-p2p/nostr` ou `trystero`, selon la version) [I : nom du paquet non vérifié].
8. Navigateur : mode strict de Safari/Firefox (anti-fingerprinting) peut masquer les candidats ICE locaux ; Brave bloque parfois WebRTC [P].

Diagnostic :
- Ouvrir `chrome://webrtc-internals` : voir si des candidats `srflx`/`relay` apparaissent et l'état ICE (`failed` = NAT/TURN).
- Console réseau, filtre WS : voir si les connexions vers les relais s'ouvrent (101) et si des `EVENT` sont échangés.
- Journaliser `onPeerJoin`/`onUserJoin`, `onError`, `getRelaySockets()` toutes les 2 s dans un panneau debug (touche dédiée), et `room.ping(userId)`.
- Test de contrôle : deux navigateurs sur le même Wi-Fi, puis un en 4G (partage de connexion).

## Recommandation

Principal : Nostr, kind 30078 adressable, abonnement par `#t`, 4 relais (damus, nos.lol + 2 à valider par smoke test), clé éphémère, heartbeat 20 s, expiration 60 s, filtrage client. Isoler la liste de relais dans une constante partagée avec Trystero (`relayConfig.urls`). Ajouter un champ "mode dégradé" : si aucun relais ne répond, bouton "Rejoindre par code" (marche déjà avec Trystero).

Plan B : MQTT retained sur broker.hivemq.com wss 8884 (topic `elysee-kart/v1/lobbies/<code>`, LWT pour la suppression), puis test.mosquitto.org en secours.

Schéma d'annonce minimal (contenu JSON, < 300 octets) :
```
kind: 30078
tags: [["d","K7QF"],["t","elysee-kart-lobby-v1"],["expiration","<now+60>"]]
content: {"v":1,"code":"K7QF","name":"Salon-Baguette-42","host":"<characterId>",
          "track":"<trackId>","players":2,"max":8,"state":"lobby|racing","build":"<version>"}
```
Lecture : `{kinds:[30078],"#t":["elysee-kart-lobby-v1"],since:now-60,limit:50}`, dédupliquer par `d` (garder le plus récent), ignorer `state=racing` ou `players>=max`, valider chaque champ (whitelist characterId/trackId, nom limité à 32 car).

À faire avant implémentation : smoke test (Node ou console navigateur) publiant un 30078 sur chaque relais candidat et le relisant ; mesurer la taille de bundle de nostr-tools/pure + pool.
