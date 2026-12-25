# Jouer en ligne (sans serveur)

## Pour jouer
1. Le site est statique (`npm run build` → `dist/` sur GitHub Pages). Aucun serveur de jeu à nous.
2. L'hôte : titre → **À plusieurs** → **En ligne** → pseudo → (case **Salon public** cochée par défaut) → **Créer un salon**. Un code de 5 lettres s'affiche ; **Copier le lien** donne `…/elysee-kart/?room=ABCDE` (`#/salon/ABCDE` marche aussi).
   **À deux sur un ordinateur** : en haut de l'accueil et du salon, carte **2 joueurs sur ce poste** (écran partagé, 2 places du salon) ; pseudo, pilote et touches de J2 s'affichent dessous. Clavier, souris ou manette ; masqué sur téléphone.
3. Les amis : ouvrent le lien, OU saisissent le code puis **Rejoindre**, OU cliquent **Rejoindre** dans la liste **Salons publics** de l'écran En ligne. Ils choisissent un pilote libre. **Pas de bouton « Prêt »** : un invité présent est prêt, l'hôte lance quand il veut.
4. L'hôte règle circuit / tours / difficulté / bots puis **Ouvrir la séance** (jusqu'à 12 humains, 8 si l'hôte est un téléphone ou en Coalitions ; bots pour compléter à 8). En course : la pause (Échap) arrête tout le monde, ping en haut à droite. Chaque humain a une étiquette **👤 pseudo** à sa couleur (J1 jaune, J2 cyan, puis une couleur par joueur, mêmes couleurs chez tous) au-dessus du kart, dans le mini-classement, le tableau final et la minimap (halo) ; les bots gardent le nom du pilote avec un **🤖** discret.
5. **Émotes** : touches **1–4** (ou bouton **💬** en haut à droite → roue de 4 choix, pensé pour le tactile). 1–2 = deux répliques du pilote (tirées de `src/data/voiceLines.ts`, déjà vérifiées), 3 = « Bravo ! », 4 = « Hein ?! Ha ha ! ». Bulle au-dessus du kart chez tous + sous-titre + voix si activée. Anti-spam : 1 toutes les 3 s, 3 max par 15 s (vérifié chez l'émetteur et chez l'hôte). Seul un index circule (le texte est recalculé chez chacun : rien d'injectable). Salon → case **« Émotes des autres : afficher »** pour les masquer.
6. **Fin de course** : chacun finit sa course, même si l'hôte est arrivé (voir « Fin de course » plus bas). Quand tous les humains connectés sont arrivés : tableau final avec **Revenir au salon** (tous) et, pour l'hôte, **Relancer une course** (mêmes joueurs, mêmes réglages, invités en attente inclus). Retour automatique au salon **12 s après l'arrivée du dernier humain**. **Quitter le salon** ferme la session et ramène au menu d’où l’on vient.
7. **Diagnostic** : dans le salon, la ligne « Réseau : Relais N/M · pair(s) · canal direct · ping » (cliquer pour le journal horodaté). Même contenu dans `window.__game.net.log` / `.signal` ; chemin de chaque pair (`direct`, `turn`, `relay`), médiane et p95 dans `.peers`.

## Comment c'est fait (`src/net/`)
- **Où le salon est créé** : nulle part sur un serveur. « Créer » tire un code (`roomCode.ts`), puis le navigateur de l'hôte rejoint la « room » Trystero `elysee-kart/v1/<CODE>` (appId `antoinerep/elysee-kart`, `relays.ts`). L'hôte fait tourner toute la course (hôte autoritaire, `NetSession.ts` / `NetRace.ts`).
- **Comment l'invité le trouve** : il rejoint la même room. Trystero publie sur des **relais publics Nostr** (6 relais explicites vérifiés : nos.lol, relay.primal.net, relay.snort.social, relay.damus.io, nostr.data.haus, relay.mostro.network) une annonce chiffrée « je suis dans cette room » + l'offre WebRTC ; les deux navigateurs échangent ainsi leurs adresses (signalisation), puis ouvrent une **connexion WebRTC directe**.
- **Secours MQTT** (`trysteroTransport.ts`) : l'hôte écoute aussi via des brokers MQTT publics (HiveMQ, EMQX, Mosquitto). Un invité qui ne voit personne via Nostr en 8 s (`NET_SIGNAL_TIMEOUT`) essaie MQTT, puis ferme la stratégie inutile. `?net=mqtt` force MQTT, `?net=nostr` force Nostr.
- **Ce qui transite par les relais publics** : sauf secours (§ Relais de secours), seulement la mise en relation (quelques messages chiffrés au début) et, pour la liste publique, l'annonce du salon. **Ce qui passe en direct** (WebRTC, chiffré DTLS) : tout le jeu — salon, entrées, snapshots 30 Hz, ping. Canal `rel` (fiable) = action Trystero ; canal `fast` (non fiable, pré-négocié id 42) pour inputs/snapshots.
- **Liste publique des salons** (`lobbyAnnounce.ts`, `lobbyDirectory.ts`) : l'hôte d'un salon public publie toutes les 20 s une annonce Nostr kind 30078 (tag `d` = code, `t` = `elysee-kart-lobby-v1`, expiration NIP-40 à 60 s), signée par une clé éphémère (aucun compte). Contenu en liste blanche : `{v, code, name, host, track, players, max, state, build}` ; le nom est **généré** (« Commission du Perchoir 42 »), jamais saisi ; les lecteurs valident chaque champ (pilote et circuit connus, nom généré, build identique, < 45 s) et affichent en `textContent`. À la fermeture, l'annonce est remplacée par une version « fermée ». nostr-tools (`/pure` + `/pool`) est chargé seulement à l'ouverture de l'écran En ligne (≈ 45 ko, 17 ko gzip).
- **Échec du direct** : Trystero ne le signale qu'après ≈ 24 s et refait seul une connexion neuve ensuite (plus fort qu'un redémarrage ICE) ; le relais n'attend donc pas ce signal, et la partie revient en direct si une tentative aboutit. Un échec **entre deux invités** ne concerne pas le joueur (seul l'hôte compte) : il n'affiche plus d'erreur.
- **Service worker** : page en network-first sans cache HTTP (`cache: 'no-cache'`, GitHub Pages sert `index.html` avec `max-age=600`), anciens caches purgés à l'activation, rechargement automatique si un nouveau SW prend la main dans les 15 s qui suivent le chargement.

## Villes téléchargées à la demande
Chaque poste précharge la ville du salon dès qu'elle est choisie. L'invité dit à l'hôte s'il l'a par le message `ready`
(`{ t: 'ready', v: true | false }`), hérité de l'ancien bouton « Prêt » et ignoré par les versions précédentes : le protocole garde sa
version. L'hôte attend au plus `NET_CITY_WAIT` (20 s) puis lance ; un retardataire rejoint la course dès que sa ville arrive.
Un poste qui n'annonce rien est réputé prêt.

## Fin de course

- **Joueur arrivé** (les deux joueurs du poste, en écran partagé) : classement provisoire avec « en attente de N joueur(s)… ». **Regarder la course** suit les joueurs encore en course (← → pour changer, Entrée pour revenir au classement).
- **Hôte** : tant qu'un autre joueur roule, « Relancer » et « Revenir au salon » sont remplacés par **Terminer pour tout le monde**, avec confirmation. Le menu de pause demande la même confirmation. Les temps des joueurs coupés sont alors estimés, et marqués comme tels.
- **Invité** : il peut revenir seul au salon sans gêner les autres ; s'il roulait encore, un bot finit à sa place.
- **Fin** : tous les humains connectés sont arrivés. Les bots ne la retardent pas ; un joueur déconnecté n'est plus attendu.
- **Joueur immobile** : seulement si quelqu'un l'attend déjà. Avertissement après `NET_IDLE_WARN` (45 s) sans avancer, bot au volant à `NET_IDLE_LIMIT` (60 s), toujours au moins 15 s après l'avertissement. Un joueur lent qui avance n'est jamais arrêté ; être poussé par d'autres karts ne compte pas comme avancer.
- **Onglet de l'hôte masqué** : la course continue grâce à une minuterie (`backgroundTicker.ts`), sans rendu. Fermer l'onglet ou mettre l'ordinateur en veille arrête toujours la course de tous.

## Relais de secours (automatique, sans compte ni réglage)
**Quand** : l'invité n'a pas joint l'hôte en direct au bout de 6 s (`NET_RELAY_DELAY`), WebRTC signale un échec, ou la liaison directe se tait en pleine course (2,2 s). Avec un TURN configuré, il est essayé avant (+8 s). Par paire : dans un même salon, un invité peut être en direct et un autre relayé. L'écran affiche « Connexion relayée · 140 ms », sans message d'erreur ; un message n'apparaît que si tout échoue.

**Comment** (`src/net/`) :
| Fichier | Rôle |
|---|---|
| `hybridTransport.ts` | un pair = un seul id quel que soit le chemin ; bascule direct → relais → direct, sans perte de message fiable au retour en direct |
| `relayLeg.ts` | raccord (appel / réponse), choix du service, reprise si un service tombe, envoi groupé |
| `relayWire.ts` | canal fiable (séquence, acquittement, réémission, dédoublonnage), entrées regroupées |
| `relayCrypto.ts` | chiffrement, signature, anti-rejeu |
| `relayLinks.ts` | client MQTT 3.1.1 minimal et événements éphémères Nostr, sur WebSocket |
| `rtcProbe.ts` | en cas d'échec WebRTC, écrit dans le journal les types de candidats et si les deux postes ont la même adresse publique (aucune adresse n'est écrite) |

- **Se retrouver** : l'hôte écoute tous les services dès l'ouverture du salon, sans rien publier. L'invité appelle sur ceux qu'il atteint et garde le mieux classé, plus un en réserve. Si le service tombe, il rappelle sur les autres : même flux, même joueur.
- **Débit** : l'hôte publie **une** trame pour tous ses invités relayés (une par service, s'ils n'atteignent pas le même). Au plus 11 trames/s par poste (5/s sur Nostr) ; instantanés ≈ 10 Hz ; entrées 60 Hz regroupées ; état inchangé non répété ; tout s'arrête quand l'invité quitte le relais ou le salon.
- **Confort** : retard d'affichage des autres karts adapté à la gigue (180 à 500 ms, `JitterClock`), petit tampon d'entrées chez l'hôte, corrections plus douces. Votre kart répond toujours tout de suite ; objets et chocs sont confirmés par l'hôte, donc avec la latence du relais.

**Services** (`src/net/relays.ts`, essais réels du 2026-12-22, depuis un seul poste en France) :
| Service | Port | Écho brut (médiane / max) | Conditions affichées par l'exploitant |
|---|---|---|---|
| `public.cloud.shiftr.io` | **443** | 44 / 163 ms | instance publique avec accès `public:public` publié sur shiftr.io/try, « to quickly test the system » ; aucune limite de débit trouvée |
| `broker.hivemq.com` | 8884 | 31 / 101 ms | public, sans compte ; pour tests et essais, « not intended for private or production data » |
| `broker.emqx.io` | 8084 | 305 / 386 ms | public, sans compte ; « prototype, learn, and test » ; messages visibles des autres |
| Nostr `relay.primal.net`, `nos.lol` (dernier recours) | **443** | 153 / 158 ms (p95 ≈ 300-345) | relais ouverts ; événements éphémères acceptés, 64/64 reçus à 8 par seconde |

Écartés ce jour-là : `mqtt.eclipseprojects.io` (443) et `test.mosquitto.org` (8081), connexion sans réponse. HiveMQ, EMQX et Mosquitto n'écoutent pas en 443.

**À savoir** : ces services sont offerts pour des essais, sans garantie de disponibilité. L'usage du jeu (non commercial, débit plafonné, seulement en secours) reste modeste, mais un exploitant peut couper ou limiter l'accès à tout moment. Pour un usage régulier par beaucoup de joueurs, un compte à soi est préférable (TURN ci-dessous).

**Mesures en jeu par Internet** (deux navigateurs sur le même Mac très chargé, WebRTC neutralisé, 55 s de course, hôte + 1 invité) :
| | shiftr (443 seul) | Nostr seul |
|---|---|---|
| Aller-retour complet vu par le jeu, médiane / p95 | 329 / 529 ms | 300 / 476 ms |
| Instantanés reçus | 10,4 /s | 4,9 /s |
| Émis par l'hôte / par l'invité | 4,5 / 1,8 ko/s | 2,3 / 0,9 ko/s |
| Trames perdues | 0 sur 590 | 0 sur 286 |

L'aller-retour comprend l'attente d'envoi (jusqu'à 90 ms, ou 200 ms sur Nostr, à chaque bout), le chiffrement et la charge de la machine : il dépasse donc nettement l'écho brut.

### Confidentialité du relais
- **Contenu** : AES-GCM 256, clé dérivée du code du salon (PBKDF2 200 000 tours + HKDF). Chaque trame est signée par une clé éphémère du poste (ECDSA P-256) : ni le service, ni un autre participant ne peut se faire passer pour l'hôte ou pour un joueur déjà raccordé. Trames rejouées, malformées ou de plus de 24 ko : ignorées.
- **Sujets** : dérivés du code, sans donnée personnelle. Le service voit les **adresses IP**, les horaires et le volume.
- **Limites** : le code n'a que 5 lettres (≈ 8 millions de combinaisons). Quelqu'un qui enregistre le trafic pourrait le retrouver avec du calcul. C'est suffisant pour une partie de kart, pas pour des secrets (il ne circule que pseudos, pilotes, positions et émotes).
- **Salon public** : le code est visible dans la liste, donc **le contenu n'est pas confidentiel** (tout le monde peut entrer ou lire). La signature protège encore les joueurs déjà raccordés contre l'usurpation, mais pas contre quelqu'un qui répondrait à la place de l'hôte au tout premier contact par relais.

## Relais TURN (facultatif, à configurer par le PO)
**Pourquoi** : le relais ci-dessus suffit pour jouer. Un TURN donne une latence plus basse et des conditions d'usage claires (compte à vous). Il passe avant le relais.

**Comportement** (`src/net/turn.ts`, `trysteroTransport.ts`) : sans configuration, rien ne change. Avec configuration, en mode `fallback` (défaut) on tente d'abord le direct ; sans liaison au bout de 6 s, ou sur `peer-connect-failed`, l'invité rejoint de nouveau la room avec TURN et l'hôte ajoute TURN pour les connexions suivantes. En mode `always`, TURN est proposé dès le départ (ICE choisit quand même le direct s'il marche). Un TURN saisi à la main dans **En ligne → Réseau (avancé)** reste prioritaire. Diagnostic : `window.__game.net.signal.turn` (`off` / `ready` / `active` / `manuel`) + journal.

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

## Absence et retour en course
- **Hôte muet** : à `NET_TIMEOUT` (7 s), l'invité regarde si la liaison tient encore (`NetTransport.alive`). Liaison perdue (plantage, réseau) : un invité prend sa suite aussitôt. Liaison ouverte (page figée) : « Hôte muet… », attente de `NET_HOST_GRACE` (20 s) au plus. Par le relais, rien ne distingue les deux cas : pas d'attente.
- **Invité disparu** : un stagiaire prend le volant après le même délai qu'avant. S'il revient dans la même page en moins de `NET_RESUME_MAX` (60 s), il reprend son kart là où il est ; plus tard, il regarde le stagiaire finir. Son `hello` porte la graine de la course (`race`, facultatif). Pas de reprise après un retour voulu au salon, une exclusion ou un remplacement pour inactivité.
- **Place réservée** : dans un salon plein, la place (ou les deux) d'un joueur coupé en pleine course compte comme occupée pendant `NET_RESUME_MAX`, y compris dans la liste publique. Après, elle est libre.
- **Réseau coupé sur ce poste** (`navigator.onLine` faux) : l'invité ne déclare pas l'hôte parti tant que la coupure dure, dans la limite ci-dessus.
- Tests : `tests/unit/net-return.test.ts`, `tests/e2e/online-return.spec.ts`.

## Reprise après rechargement
Page d'un invité rechargée ou tuée (iPhone à court de mémoire) : au chargement, « Reprendre la partie » ou « Non merci ». Code : `src/net/resumeMemo.ts`, `NetSession.resumeSeat`, `HostRaceDriver.claim`, `ClientRaceDriver.joinAt`.
- **Clé** : 128 bits (`crypto.getRandomValues`), une par poste et par salon, créée par l'hôte et envoyée à ce poste seul (`{t:'seat', key}`). Jamais dans l'état du salon ni le journal. L'invité ne la renvoie qu'à l'identifiant d'hôte mémorisé. Effacée quand la session se termine (départ voulu, exclusion, salon fermé) ou sur « Non merci ».
- **Mémoire** : `sessionStorage`, qui suit l'onglet (un second onglet ne propose pas la place du premier). Exception : jeu lancé depuis l'écran d'accueil d'un iPhone (`navigator.standalone`), fenêtre unique dont le `sessionStorage` disparaît à la fermeture : `localStorage`. Signe de vie toutes les `NET_RESUME_STAMP` (5 s) ; expire `NET_RESUME_MAX` (60 s) après le dernier.
- **Échange** : `hello` avec `seat` (la clé) → l'hôte remplace l'ancienne place, même pas encore déclarée partie, et répond `{t:'seat', key, as}` (`race`, `late`, `done`, `lobby`). Pour `race`, suit un `start` avec les poses actuelles et `now: {time, wait, fin}`. Le stagiaire garde le volant pendant le chargement ; l'invité envoie `{t:'here'}` quand sa course tourne, puis le retour suit le mécanisme ci-dessus.
- **Refus** : clé inconnue → `refused`. L'hôte oublie une clé `NET_SEAT_KEY_KEEP` (600 s) après le départ. Hôte introuvable en `NET_RESUME_WAIT` (30 s) : « Salon introuvable », retour au menu.
- **Protocole inchangé (17)** : seulement des messages et des champs facultatifs en plus. Un hôte ou un invité sans cette fonction les ignore ; aucun format binaire ne change.
- **Limites** : l'hôte qui recharge ferme toujours le salon. Un pouvoir posé avant le rechargement (flaque, avion) n'est pas redessiné ; ses effets restent justes. Course reprise = aucun record.
- Tests : `tests/unit/net-reprise.test.ts`, `tests/e2e/online-reprise.spec.ts`.

## Pause
- **Règles** (`src/net/pause.ts`, `PauseRules`, chez l'hôte) : tout joueur encore en course fige la course de tous ; seuls lui et l'hôte la reprennent ; reprise automatique à `NET_PAUSE_MAX` (120 s) ou dès qu'il part ; `NET_PAUSE_LIMIT` (3) pauses par poste et par course. Refus pendant les feux, après l'arrivée du poste, à la limite : le menu s'ouvre par-dessus la course qui continue.
- **Messages** (canal `rel`, JSON, donc aussi par le relais chiffré ; protocole v11) : invité → hôte `{t:'pause', on}` ; hôte → tous `{t:'pause', n, by, ms, go?, why?}` (`n` : numéro de la pause, 0 = aucune ; `by` : kart ; `ms` : durée déjà écoulée ; `go` : durée totale, envoyée quand le 3-2-1 commence ; `why` : `left` ou `time`) ; hôte → demandeur `{t:'pauseNo', why}`. Un poste revenu ou qui a changé de chemin reçoit l'état courant.
- **Sans saut à la reprise** : chaque poste reste figé la même durée, comptée depuis son propre arrêt (`FreezeClock`). L'avance de l'invité et le retard des instantanés sont conservés sans dépendre des horloges ; les entrées en route attendent chez l'hôte. Le 3-2-1 finit donc chez l'invité une demi-latence après l'hôte.
- Les pings continuent : aucun délai de silence n'est touché. Le temps de pause ne compte ni pour l'inactivité, ni pour `NET_RESUME_MAX`.
- Tests : `tests/unit/net-pause.test.ts`, `tests/e2e/online-pause.spec.ts`.

## Tests
- Hors ligne : `?net=loopback` (BroadcastChannel), `?net=loopback-rtc` (vrai WebRTC signalé localement), options `&lag=80&loss=0.05` ; `tests/e2e/online.spec.ts` (salon sans « Prêt », étiquettes 👤/🤖, émotes + anti-spam + roue, tableau final en ligne, retour auto au salon, relance par l'hôte), `tests/e2e/online-public.spec.ts` (liste publique en loopback). Unitaires : `tests/unit/net-emotes-turn.test.ts`.
- **Relais** : `tests/unit/net-relay.test.ts` ; `tests/e2e/online-relay.spec.ts` (broker local : `?net=relay-local&relay=ws://127.0.0.1:<port>`, adresses de ce poste uniquement) ; réel : `ONLINE_REAL=1 npx playwright test tests/e2e/online-relay-real.spec.ts` (`?net=relay` neutralise WebRTC, `&ports=443` ne garde que ce port).
- **Fin de course** : `tests/unit/net-finish.test.ts`, `tests/e2e/online-finish.spec.ts` (3 postes en direct et par relais, 2 joueurs chez l'hôte, déconnexion, onglet masqué, inactivité).
- **Réel, via Internet** (optionnel, deux contextes navigateur distincts) : `ONLINE_REAL=1 npx playwright test tests/e2e/online-real.spec.ts` (ajouter `ONLINE_REAL_URL=https://antoinerep.github.io/elysee-kart/` pour viser le site publié) : lien, code, MQTT, liste publique + course.

## Limites
- L'hôte simule toute la course : s'il quitte, un invité prend sa suite sous le même code (tout de suite s'il ferme l'onglet ; jusqu'à 7 s après un plantage), sauf pour un invité joint par le relais de secours, dont la partie s'arrête ; son onglet peut passer à l'arrière-plan mais doit rester ouvert. Un client déconnecté est remplacé par un bot « stagiaire ».
- Quand le direct échoue (même Wi-Fi isolé, réseau d'entreprise, 4G/5G à NAT symétrique, certains VPN), la partie passe par le relais : latence plus haute. Si le réseau bloque aussi les WebSocket vers ces services, le jeu en ligne est impossible. Le joueur peut aussi saisir son propre TURN dans **En ligne → Réseau (avancé)**.
- Relais et brokers publics : gratuits, sans garantie (un relais peut tomber ou limiter le débit) ; 6 relais Nostr + 3 brokers MQTT donnent de la marge. Les relais voient l'adresse IP des joueurs (pas le contenu du jeu).
- Liste publique : contenu non modéré par un tiers, d'où l'absence totale de texte libre. Un salon fermé brutalement disparaît au plus tard en 45–60 s.
