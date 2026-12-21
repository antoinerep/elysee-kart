# Élysée Kart sur iPhone (iOS Safari / WebKit)

Retour du product owner sur le site publié : « sur iPhone ça ne tourne pas en gyro, ni en joystick, et ce
n'est pas en plein écran ». Les tests Playwright (émulation Android Chrome) passaient : les trois causes sont
propres à WebKit iOS.

## 1. Le joystick ne braquait pas

**Cause.** `TouchControls.onDown` appelait `root.setPointerCapture(pointerId)` sur la racine `.mk-touch`
et écoutait `lostpointercapture` sur cette racine pour relâcher le doigt. Sur iOS, WebKit applique la
**capture implicite** des pointeurs tactiles : dès `pointerdown`, le doigt est capturé par l'élément touché
(`.mk-zone-left`, `.mk-drift`…). Transférer la capture vers la racine fait émettre par WebKit, au pointermove
suivant, un `lostpointercapture` sur l'élément d'origine. Cet événement **remonte** jusqu'à la racine, et le
handler relâchait aussitôt le pointeur (`release`). Le joystick revenait donc au centre juste après le toucher, et
les pointermove suivants étaient ignorés (pointeur inconnu). Les boutons maintenus (Drift, Frein) étaient
touchés de la même façon. Chrome/Android n'émet pas cet événement pour la capture implicite, et les tests
dispatchaient des pointeurs synthétiques (`setPointerCapture` échoue sur ces pointeurs) : le bug n'apparaissait
donc pas dans les tests.

**Correctifs** (`src/mobile/TouchControls.ts`) :
- doigt (`pointerType === 'touch'`) : pas de `setPointerCapture`, on garde la capture implicite du navigateur ;
  souris et stylet (`?mobile=1` sur Mac) gardent la capture explicite ;
- `lostpointercapture` n'est pris en compte que pour la capture explicite posée sur la racine
  (`e.target === root`, hors doigt) ;
- `touchstart` (sur les zones et boutons de pilotage) et `touchmove` sont écoutés en **non passif** avec
  `preventDefault` : pas de défilement, de zoom, de loupe ni d'événements souris de compatibilité pendant le
  pilotage. Les pastilles (pause, « Activer le gyroscope ») restent cliquables ;
- menu pause : `mouseenter` remplacé par `pointerenter` limité à la souris (`src/ui/Hud.ts`). Sur iPhone, un
  `mouseenter` qui modifie l'affichage peut faire d'un premier tap un simple survol, sans `click`.

Le chemin Input → kart est inchangé et vérifié : `input.touch.steer` est fusionné dans `Input.poll()` (la plus
grande amplitude gagne, le clavier à 0 n'écrase pas le tactile), puis `kart.steer` suit.

## 2. Le gyroscope ne faisait rien

**Causes.**
1. **La permission iOS 13+ ne survit pas au rechargement.** La préférence « gyroscope : oui » était mémorisée
   dans `localStorage`. Au chargement suivant, on écoutait `deviceorientation` sans redemander
   `DeviceOrientationEvent.requestPermission()`. Sans cette permission, iOS n'envoie aucun événement : l'option
   affichait « oui » mais rien ne se passait, et aucun bouton ne permettait de relancer la demande.
2. **Bouton introuvable.** La pastille GYRO est masquée sur mobile (`hudLayout.css`, choix du PO pour alléger
   l'écran). Seule l'option du menu pause restait.
3. **Angle d'écran.** Avant iOS 16.4, il n'y a pas de `screen.orientation`. L'angle valait alors 0 (formule
   « portrait ») alors que le téléphone est en paysage, et c'était le mauvais axe qui pilotait.
4. Le neutre n'était calibré qu'à la première mesure (parfois dans les menus), pas au départ.

**Correctifs** :
- `setGyro()` appelle `requestPermission()` **de façon synchrone** dans le handler `click` (avant tout `await`) :
  depuis la pastille, depuis l'option « Gyroscope » de la pause, ou depuis le nouveau bouton
  **« Activer le gyroscope »** (`.mk-gyro-ask`). Ce bouton apparaît en course tant que le gyroscope est voulu
  mais inactif (`needs-permission` après un rechargement sur iOS, ou `nodata` si aucune mesure n'arrive au bout
  de `GYRO_NO_DATA_S` = 1,5 s) ;
- refus (`denied`) : toast « Gyroscope refusé : Réglages › Safari › Mouvement et orientation (ou ferme puis
  rouvre Safari), puis réessaie ». La préférence repasse à « non » ;
- angle d'écran : `resolveScreenAngle(screen.orientation?.angle, window.orientation)` (`-90` ≡ `270`). En paysage,
  c'est `beta` qui pilote, avec un signe qui dépend de landscape-primary/secondary (`landscapeTiltDeg`) ;
- neutre recalibré au passage en `countdown` (feux de départ), en plus de « Recalibrer le gyroscope » dans la pause ;
  la zone morte (`GYRO_DEADZONE_DEG`) et le lissage restent les mêmes ;
- état exposé : `window.__game.mobile.gyroStatus` (`off | needs-permission | pending | on | denied | nodata | unsupported`).

## 3. Pas de plein écran

**Cause.** Safari sur iPhone n'a pas d'API Fullscreen pour les éléments autres que `<video>` :
`document.fullscreenEnabled` et `webkitFullscreenEnabled` valent faux. Le code s'arrêtait proprement, mais rien
ne l'expliquait au joueur. Sur iPhone, le seul vrai plein écran est la web app ajoutée à l'écran d'accueil. Le
manifest déclarait `display: standalone`.

**Correctifs** :
- bandeau discret `.mk-a2hs`, uniquement sur iPhone et dans Safari (pas en PWA : `navigator.standalone` ou
  `display-mode`) : « Pour jouer en plein écran : Partager › Sur l'écran d'accueil ». Il est visible aux menus,
  masqué en course, et une fois fermé il ne revient plus (`localStorage` `elysee-kart.a2hs-dismissed`) ;
- `goFullscreen()` : API standard (Android), sinon `webkitRequestFullscreen` (iPad), sinon rien (iPhone), sans
  aucune erreur. Le compteur de requêtes est exposé dans `window.__game.mobile.fullscreenRequests` ;
- `public/manifest.webmanifest` : `display: fullscreen` (repli standard → `standalone`), avec
  `display_override` inchangé et `orientation: landscape`. `index.html` garde `apple-mobile-web-app-capable`,
  `black-translucent`, `viewport-fit=cover` et `apple-touch-icon` 180×180 (PNG généré par `scripts/gen-icons.mjs`) ;
- CSS : `height: 100dvh` (repli `100%`) sur html/body en mode mobile. Les contrôles et le HUD utilisent déjà
  `env(safe-area-inset-*)` ;
- `orientationchange` : un `resize` est relancé 300 ms plus tard, car iOS met parfois à jour
  `innerWidth`/`innerHeight` après l'événement.

## 4. Son

Déjà correct : `AudioEngine.unlock()` crée le contexte, joue un buffer silencieux et appelle `ctx.resume()`
de façon synchrone dans `touchend` / `pointerup` (et `autoUnlock` sur pointerdown/keydown/touchend).
`navigator.audioSession.type = 'playback'` (iOS 17+) empêche le commutateur silencieux de couper le son.

## Tests

- `tests/e2e/mobile-ios.spec.ts`, émulation Chromium d'un iPhone 14 en paysage, sans `?mobile=1`, Safari iPhone
  simulé (pas de Fullscreen, `requestPermission` mocké) :
  - vrais touchers CDP : le joystick fait braquer (`input.touch.steer`, `kart.steer`, cap modifié), y compris
    avec Drift tenu par un second doigt ;
  - régression : un `lostpointercapture` après `pointerdown` ne relâche plus le joystick ;
  - gyroscope mémorisé : le bouton « Activer le gyroscope » appelle `requestPermission` dans le `click`
    (`window.event.type === 'click'`), puis l'inclinaison (simulée avec `window.orientation` = 90, comme avant
    iOS 16.4) fait braquer ;
  - option de la pause : la permission est demandée dans le click ; en cas de refus, le message Réglages
    s'affiche ;
  - bandeau écran d'accueil : visible sur iPhone, mémorisé une fois fermé, absent sur desktop et Android ;
  - aucune erreur console.
- `tests/e2e/mobile-ios-webkit.spec.ts` : même parcours dans le moteur **WebKit** de Playwright (profil iPhone 14),
  ignoré si `npx playwright install webkit` n'a pas été fait.
- `tests/unit/mobile-ios.test.ts` : `resolveScreenAngle`, `isIPhone` / `isIOS` / `isStandalone`.

## À vérifier sur un vrai iPhone

WebKit sous macOS n'active pas le chemin tactile d'iOS (capture implicite, permission de mouvement). À tester
à la main sur le site publié :

1. joystick seul, puis joystick et Drift en même temps ; glisser depuis le bord gauche (le geste « retour » de
   Safari peut encore l'emporter tout au bord) ;
2. pause › Gyroscope : la fenêtre iOS « Autoriser l'accès au mouvement » s'affiche. Incliner à droite doit faire
   tourner à droite, dans les deux sens de paysage (encoche à gauche, puis à droite) ;
3. recharger la page : le bouton « Activer le gyroscope » apparaît en course, et un tap suffit ;
4. le bandeau écran d'accueil s'affiche, puis Partager › Sur l'écran d'accueil : la web app s'ouvre en plein écran
   sans barre Safari, et le bandeau n'y apparaît pas ;
5. le son démarre au premier tap, même avec le commutateur silencieux activé (iOS 17+).
