# Mesure d'audience (Google Analytics 4 via Google Tag Manager)

Module : `src/analytics/` (`config.ts`, `Analytics.ts`, `ConsentBanner.ts`, `setup.ts`, `consent.css`).
ID par défaut : conteneur **`GTM-NMS9ZRCV`** (`GA_ID_FALLBACK`, `src/analytics/config.ts`), remplaçable au build par
`VITE_GA_ID` (accepte `GTM-…` ou un ID GA4 direct `G-…`). ID vide ⇒ module **inerte** (aucun bandeau, aucune requête).
Le serveur de dev (`npm run dev`) et les navigateurs pilotés (Playwright, CI) ne sont **jamais** mesurés, sauf avec
`?ga=<ID>` (vérification : `?ga=GTM-TEST000`, `?ga=G-TEST000000`).

## 1. Côté GA4 : créer la propriété (une fois)

1. <https://analytics.google.com> → **Admin** → **Créer** → **Propriété** « Élysée Kart » (France, EUR).
2. **Collecte des données** → **Web** → URL `https://antoinerep.github.io/elysee-kart/`, flux « GitHub Pages ».
3. Copier l'**ID de mesure** `G-XXXXXXXXXX` du flux (il sert dans GTM, pas dans le code).
4. Conseillé : Admin → Conservation des données → 14 mois ; signaux Google **désactivés** (aucune publicité).

## 2. Côté Google Tag Manager : configurer le conteneur `GTM-NMS9ZRCV`

<https://tagmanager.google.com> → conteneur `GTM-NMS9ZRCV` (type Web).

1. **Consentement** : Admin → Paramètres du conteneur → cocher « Activer la vue d'ensemble du consentement ».
   Le jeu pousse lui-même `consent default` (tout `denied`) puis `consent update` (`analytics_storage: granted`) :
   **ne pas** ajouter de modèle CMP ni de balise de consentement par défaut.
2. **Variables** → Variables intégrées → cocher **Event**. Puis Variables définies par l'utilisateur → Nouvelle →
   type **Variable de couche de données**, une par paramètre (nom de la variable = nom de la clé, version 2) :
   `ek_name`, `track`, `variant`, `laps`, `difficulty`, `mode`, `character`, `position`, `time_s`, `players`, `via`,
   `screen`, `cup`, `won`.
3. **Balise « Google tag »** (Balise Google) : ID de balise = ton `G-XXXXXXXXXX` ; déclencheur **Initialisation –
   Toutes les pages** (*Consent Initialization – All Pages*) ou **All Pages**. Paramètres de consentement de la balise :
   « Consentement supplémentaire requis : aucun » (GA gère `analytics_storage` nativement).
4. **Déclencheur** → Nouveau → **Événement personnalisé**, nom d'événement `^ek_`, cocher **Utiliser la
   correspondance d'expression régulière**, « Tous les événements personnalisés ». Nom : « Événements Élysée Kart ».
5. **Balise « Google Analytics : événement GA4 »** : ID de mesure = `G-XXXXXXXXXX` (ou la balise Google ci-dessus) ;
   **Nom de l'événement** = `{{ek_name}}` (donne `race_start`, `race_finish`… ; `{{Event}}` donnerait `ek_race_start`) ;
   **Paramètres d'événement** : une ligne par paramètre, nom = clé, valeur = variable correspondante
   (`track` → `{{track}}`, `mode` → `{{mode}}`, `difficulty`, `character`, `position`, `time_s`, `players`, `via`,
   `variant`, `laps`, `screen`, `cup`, `won`). Déclencheur : « Événements Élysée Kart » (étape 4).
6. **Aperçu** (Tag Assistant) sur `https://antoinerep.github.io/elysee-kart/` : cliquer **Accepter** dans le bandeau,
   lancer une course → vérifier `ek_race_start` et le déclenchement des deux balises, et l'état de consentement
   (`analytics_storage: granted`). Avec **Refuser**, rien ne doit se charger.
7. **Envoyer** → **Publier** le conteneur. Contrôler ensuite GA4 → Rapports → **Temps réel**.

Pas de snippet `<script>` ni d'iframe `<noscript>` GTM dans `index.html` : le jeu charge `gtm.js` lui-même, et
seulement après acceptation.

### Variante : GA4 direct (sans GTM)

Mettre un ID `G-XXXXXXXXXX` dans `VITE_GA_ID` (ou `GA_ID_FALLBACK`) : le jeu charge alors `gtag.js` et envoie les
événements avec leur nom GA4 (`gtag('event', 'race_start', …)`), sans configuration GTM.

### Changer d'ID

- **Variable GitHub Actions** : dépôt → Settings → Secrets and variables → Actions → Variables → `VITE_GA_ID`
  (`.github/workflows/deploy.yml` la passe au build ; variable absente ⇒ ID par défaut `GTM-NMS9ZRCV`).
- Ou modifier `GA_ID_FALLBACK` dans `src/analytics/config.ts` (`''` = mesure désactivée).
- En local : `VITE_GA_ID=G-XXXXXXXXXX npm run build`.

## 3. Consentement (CNIL / RGPD)

- **Avant le choix, rien n'est chargé** : pas de gtag.js, pas de cookie, pas de requête. Les événements survenus
  avant le choix restent en mémoire (30 au plus) et ne partent qu'en cas d'acceptation.
- **GTM** : à l'acceptation, ordre garanti dans `dataLayer` : `consent default` (tout `denied`) → `gtm.start` →
  injection de `gtm.js?id=GTM-…` → `consent update` (`analytics_storage: granted`) → événements en attente.
- Bandeau discret en bas de l'écran (hors zone de vision protégée), **seulement dans les menus**, jamais en course :
  « Élysée Kart mesure son audience (nombre de visiteurs, provenance, parties jouées) avec Google Analytics, à des fins
  statistiques uniquement. Aucune publicité. » Boutons **Accepter** / **Refuser** de même taille et même style.
- Choix stocké en localStorage `elysee-kart.consent.v1` (`{ v: 'granted' | 'denied', t: date }`), **redemandé après
  13 mois**. Rien n'est pré-coché ; Global Privacy Control / Do Not Track : le bandeau est affiché normalement.
- **Changer d'avis** : lien « Paramètres des cookies » en bas à droite de l'écran titre. Retirer son consentement ⇒
  Consent Mode `update` `analytics_storage: denied` (+ `window['ga-disable-<ID>'] = true` en GA4 direct), suppression des cookies
  `_ga`, `_ga_<ID>` (domaine courant et parents).
- **Google Consent Mode v2** : `consent default` tout `denied` (`ad_storage`, `ad_user_data`, `ad_personalization`,
  `analytics_storage`), puis à l'acceptation `consent update` `analytics_storage: granted` uniquement ; les trois
  signaux publicitaires restent `denied`.
- IP : l'option `anonymize_ip` n'existe plus en GA4 — GA4 **ne journalise ni ne stocke les adresses IP** (elles ne
  servent qu'à déduire la géolocalisation approximative, pays / ville, puis sont écartées).

## 4. Événements envoyés (seulement si accepté)

Aucune donnée personnelle (ni pseudo, ni code de salon). Jamais depuis les bots ni dans la boucle de jeu.
Avec GTM, chaque événement est poussé ainsi : `dataLayer.push({ event: 'ek_race_start', ek_name: 'race_start',
track: 'paris', mode: 'solo', … })` (les autres clés connues valent `undefined` pour éviter qu'un paramètre d'un
événement précédent ne fuie dans le suivant).

| Événement | Paramètres | Quand |
|---|---|---|
| `page_view` | (auto GA) | chargement (le site est une page unique) |
| `menu_view` | `screen` : title, character, track, powers, records, battle, online | changement d'écran (≤ 1 / écran / 30 s) |
| `race_start` | `track`, `variant`, `laps`, `difficulty`, `mode` (solo, split, online, gp, timetrial, battle), `character` | départ d'une course / bataille (Rejouer compris) |
| `race_finish` | `track`, `position`, `time_s`, `mode` | arrivée du joueur 1 |
| `race_quit` | `mode` | retour au menu avant l'arrivée |
| `online_room_create` | — | salon en ligne créé |
| `online_join` | `via` : link, code, list | salon rejoint |
| `online_race_start` | `players` | course en ligne lancée |
| `race_crash` | `track`, `variant`, `mode` (local, online-host, online-guest), `via` (mobile, desktop) | au démarrage, si la course précédente s'est arrêtée sans sortie normale depuis moins de 2 minutes |
| `gl_lost` | `mode` (local, online), `via` | l'appareil a coupé l'affichage 3D |
| `gp_finish` | `cup`, `difficulty`, `position` | fin d'un Grand Prix |
| `battle_finish` | `won` (0/1) | fin d'une bataille |
| `photo_export` | — | photo enregistrée (mode photo) |
| `ghost_share` | — | lien de fantôme copié |
| `mobile_session` | — | session en mode mobile (une fois) |

## 5. Lire les chiffres dans GA4

- **Visiteurs uniques** : Rapports → Engagement / Acquisition → métrique « Utilisateurs » (ou « Utilisateurs actifs »).
- **Provenance** : Rapports → Acquisition → Acquisition de trafic (source / support : Google, lien direct, réseaux
  sociaux…) ; Rapports → Utilisateurs → Données démographiques (pays, ville).
- **Parties jouées** : Rapports → Engagement → Événements → `race_start` (nombre) ; pour ventiler par circuit ou mode,
  déclarer `track`, `mode`, `difficulty`, `character` comme **dimensions personnalisées** (Admin → Définitions
  personnalisées → Créer, portée « Événement », paramètre = nom ci-dessus).
- Temps réel : Rapports → Temps réel (utile pour vérifier l'installation après acceptation du bandeau).
- Seuls les visiteurs ayant **accepté** sont comptés (le refus n'envoie rien, pas même un ping anonyme).
