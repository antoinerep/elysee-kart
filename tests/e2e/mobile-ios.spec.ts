/**
 * iPhone (bugs remontés sur un vrai iPhone : joystick et gyroscope inertes, pas de plein écran) — docs/MOBILE-IOS.md.
 * Émulation Chromium d'un iPhone 14 en paysage (UA iOS, tactile, pointeur grossier) SANS `?mobile=1` :
 * - Safari iPhone simulé : pas d'API Fullscreen, `DeviceOrientationEvent.requestPermission` (mock) ;
 * - vrais touchers via CDP (`Input.dispatchTouchEvent`) : capture implicite, multi-touch, hit-test réels.
 * Le même parcours tourne dans WebKit (mobile-ios-webkit.spec.ts) si `npx playwright install webkit` a été fait.
 */
import { test, expect, devices, type Page, type CDPSession } from '@playwright/test';
import { openFeature } from './helpers/menu';

// defaultBrowserType ne peut pas être surchargé dans un fichier : on garde Chrome (channel du config).
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const { defaultBrowserType: _ignored, ...iphone } = devices['iPhone 14 landscape'];
test.use({ ...iphone });

interface PermWindow {
  __perm: { event: string | null; active: boolean | null }[];
  __permAnswer: 'granted' | 'denied';
}

/** Simule Safari iPhone : ni Fullscreen API (hors vidéo), et permission iOS 13+ pour l'orientation. */
async function simulateIOSSafari(page: Page, opts: { answer?: 'granted' | 'denied'; gyroPref?: boolean; legacyOrientation?: boolean } = {}): Promise<void> {
  await page.addInitScript(
    ({ answer, gyroPref, legacyOrientation }) => {
      if (legacyOrientation) {
        // iOS < 16.4 : pas de screen.orientation, seulement window.orientation (90 = paysage, encoche à gauche)
        Object.defineProperty(Screen.prototype, 'orientation', { get: () => undefined, configurable: true });
        Object.defineProperty(window, 'orientation', { get: () => 90, configurable: true });
      }
      Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => false, configurable: true });
      Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined, configurable: true, writable: true });
      // iPhone : la variante préfixée n'est pas disponible non plus (seul <video> passe en plein écran)
      Object.defineProperty(Document.prototype, 'webkitFullscreenEnabled', { get: () => false, configurable: true });
      Object.defineProperty(Element.prototype, 'webkitRequestFullscreen', { value: undefined, configurable: true, writable: true });
      const w = window as unknown as PermWindow & { event?: Event };
      w.__perm = [];
      w.__permAnswer = answer;
      (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission = () => {
        // `window.event` = événement en cours de dispatch : 'click' seulement si l'appel est synchrone dans le handler.
        const ua = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
        w.__perm.push({ event: w.event?.type ?? null, active: ua ? ua.isActive : null });
        return Promise.resolve(w.__permAnswer);
      };
      if (gyroPref) localStorage.setItem('elysee-kart.touch', JSON.stringify({ autoAccel: true, gyro: true }));
    },
    { answer: opts.answer ?? 'granted', gyroPref: opts.gyroPref ?? false, legacyOrientation: opts.legacyOrientation ?? false },
  );
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

async function load(page: Page, query = '?nosw=1'): Promise<void> {
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
}

async function startRace(page: Page): Promise<void> {
  await openFeature(page, 'race', 'tap');
  await page.locator('.char-card:not(.locked)').first().tap();
  await page.locator('.pick-btn').tap();
  await page.locator('.track-card:not(.soon)').first().tap();
  await page.locator('.go-btn:visible').tap();
  await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 10_000 });
}

type Pt = { x: number; y: number; id: number };
async function touch(cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Pt[]): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
}

test('iPhone : détecté sans ?mobile, bandeau écran d’accueil, pas d’appel Fullscreen, joystick + drift multi-touch font braquer', async ({ page }) => {
  const errors = trackErrors(page);
  await simulateIOSSafari(page);
  await load(page);
  expect(await page.evaluate(() => window.__game!.mobile.enabled)).toBe(true);

  // Bandeau « Partager › Sur l'écran d'accueil » aux menus
  await expect(page.locator('.mk-a2hs')).toBeVisible();
  await expect(page.locator('.mk-a2hs')).toContainText('écran d’accueil');

  await startRace(page);
  await expect(page.locator('.mk-a2hs')).toBeHidden(); // pas pendant la course
  await expect(page.locator('.mk-touch')).toBeVisible();
  // Les taps des menus n'ont tenté aucun plein écran (indisponible sur iPhone) et rien n'a planté.
  expect(await page.evaluate(() => window.__game!.mobile.fullscreenRequests)).toBe(0);

  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 15_000 });
  await page.waitForFunction(() => window.__game!.kart.speed > 4, null, { timeout: 10_000 });

  const vp = page.viewportSize()!;
  const sx = Math.round(vp.width * 0.2);
  const sy = Math.round(vp.height * 0.6);
  // Le doigt tombe bien sur la zone joystick (aucun overlay au-dessus)
  expect(await page.evaluate(([x, y]) => (document.elementFromPoint(x, y) as HTMLElement).className, [sx, sy])).toContain('mk-zone-left');

  const cdp = await page.context().newCDPSession(page);
  const yaw0 = await page.evaluate(() => window.__game!.kart.yaw);
  await touch(cdp, 'touchStart', [{ x: sx, y: sy, id: 1 }]);
  for (let i = 1; i <= 6; i++) {
    await touch(cdp, 'touchMove', [{ x: sx + i * 12, y: sy, id: 1 }]);
    await page.waitForTimeout(20);
  }
  await page.waitForFunction(() => window.__game!.input.touch.steer > 0.5);
  await page.waitForFunction(() => window.__game!.kart.steer > 0.5, null, { timeout: 3_000 });

  // Drift appuyé avec un 2e doigt : le joystick ne doit pas être relâché
  const db = (await page.locator('.mk-drift').boundingBox())!;
  const drift = { x: Math.round(db.x + db.width / 2), y: Math.round(db.y + db.height / 2), id: 2 };
  await touch(cdp, 'touchStart', [{ x: sx + 72, y: sy, id: 1 }, drift]);
  await page.waitForFunction(() => window.__game!.input.touch.drift === true);
  await touch(cdp, 'touchMove', [{ x: sx + 80, y: sy + 4, id: 1 }, drift]);
  await page.waitForTimeout(600);
  const st = await page.evaluate(() => ({ steer: window.__game!.input.touch.steer, drift: window.__game!.input.touch.drift, yaw: window.__game!.kart.yaw }));
  expect(st.steer).toBeGreaterThan(0.5);
  expect(st.drift).toBe(true);
  expect(Math.abs(st.yaw - yaw0)).toBeGreaterThan(0.15); // le kart a réellement tourné

  await touch(cdp, 'touchEnd', []);
  await page.waitForFunction(() => window.__game!.input.touch.steer === 0 && window.__game!.input.touch.drift === false);
  expect(errors).toEqual([]);
});

test('iOS : le lostpointercapture de la capture implicite WebKit ne relâche plus le joystick', async ({ page }) => {
  // Sur iPhone, WebKit capture implicitement le doigt sur l'élément touché ; l'ancien setPointerCapture(racine)
  // provoquait un `lostpointercapture` (qui remonte jusqu'à la racine) juste après pointerdown → joystick relâché.
  await simulateIOSSafari(page);
  await load(page);
  await startRace(page);
  const vp = page.viewportSize()!;
  const sx = vp.width * 0.2;
  const sy = vp.height * 0.6;
  const zone = page.locator('.mk-zone-left');
  const ev = { pointerId: 11, pointerType: 'touch', isPrimary: true, bubbles: true, clientY: sy };
  await zone.dispatchEvent('pointerdown', { ...ev, clientX: sx });
  await zone.dispatchEvent('lostpointercapture', { ...ev, clientX: sx });
  await zone.dispatchEvent('pointermove', { ...ev, clientX: sx + 72 });
  await page.waitForFunction(() => window.__game!.input.touch.steer > 0.5);
  await zone.dispatchEvent('pointerup', { ...ev, clientX: sx + 72 });
  await page.waitForFunction(() => window.__game!.input.touch.steer === 0);
});

test('iPhone : gyroscope mémorisé → bouton « Activer le gyroscope », permission demandée dans le tap, l’inclinaison braque', async ({ page }) => {
  const errors = trackErrors(page);
  await simulateIOSSafari(page, { gyroPref: true, legacyOrientation: true });
  await load(page);
  expect(await page.evaluate(() => window.__game!.mobile.gyroStatus)).toBe('needs-permission');
  await startRace(page);
  const ask = page.locator('.mk-gyro-ask');
  await expect(ask).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as PermWindow).__perm.length)).toBe(0); // jamais demandé hors geste

  await ask.tap();
  const perm = await page.evaluate(() => (window as unknown as PermWindow).__perm);
  expect(perm).toHaveLength(1);
  expect(perm[0].event).toBe('click'); // synchrone dans le handler du tap
  expect(perm[0].active).not.toBe(false);
  await expect(ask).toBeHidden();

  // Mesures d'orientation (paysage, iOS < 16.4 : window.orientation) : la 1re sert de neutre, puis on incline
  expect(await page.evaluate(() => screen.orientation)).toBeUndefined();
  const angle = 90;
  const send = (beta: number): Promise<void> =>
    page.evaluate((b) => {
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: b, gamma: -60 }));
    }, beta);
  await send(0);
  await page.waitForFunction(() => window.__game!.mobile.gyroStatus === 'on');
  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 15_000 });
  await send(0); // neutre recalibré au départ
  for (let i = 0; i < 10; i++) {
    await send(angle === 90 ? 25 : -25);
    await page.waitForTimeout(30);
  }
  await page.waitForFunction(() => window.__game!.input.touch.steer > 0.5);
  await page.waitForFunction(() => window.__game!.kart.steer > 0.5, null, { timeout: 3_000 });
  expect(errors).toEqual([]);
});

test('iPhone : Gyroscope (pause → Réglages → Commandes tactiles) → permission dans le click ; refus ⇒ message Réglages', async ({ page }) => {
  const errors = trackErrors(page);
  await simulateIOSSafari(page, { answer: 'denied' });
  await load(page);
  await startRace(page);
  await page.locator('.mk-pause').tap();
  await page.waitForFunction(() => window.__game!.game.paused === true);
  await page.locator('.pause-settings').tap();
  await page.locator('.set-touch').tap();
  const opt = page.locator('.pause-gyro');
  await expect(opt).toContainText('non');
  await opt.tap();
  const perm = await page.evaluate(() => (window as unknown as PermWindow).__perm);
  expect(perm).toHaveLength(1);
  expect(perm[0].event).toBe('click');
  await page.waitForFunction(() => window.__game!.mobile.gyroStatus === 'denied');
  await expect(page.locator('.hud-toast')).toContainText('Réglages');
  await expect(opt).toContainText('non');

  // Accordé au 2e essai
  await page.evaluate(() => ((window as unknown as PermWindow).__permAnswer = 'granted'));
  await opt.tap();
  await page.waitForFunction(() => window.__game!.mobile.gyro === true);
  await expect(opt).toContainText('oui');
  expect(errors).toEqual([]);
});

test('iPhone : bandeau écran d’accueil fermé ⇒ mémorisé', async ({ page }) => {
  await simulateIOSSafari(page);
  await load(page);
  await page.locator('.mk-a2hs-close').tap();
  await expect(page.locator('.mk-a2hs')).toHaveCount(0);
  await load(page);
  await page.waitForTimeout(200);
  await expect(page.locator('.mk-a2hs')).toHaveCount(0);
  expect(await page.evaluate(() => window.__game!.mobile.homeScreenBanner)).toBe(false);
});

test('desktop et Android : pas de bandeau écran d’accueil', async ({ browser }) => {
  // newContext() hérite des options `use` (iPhone) : on repasse explicitement en Mac de bureau.
  const desk = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    hasTouch: false,
    isMobile: false,
    deviceScaleFactor: 1,
  });
  const p1 = await desk.newPage();
  await load(p1, '?nosw=1');
  await expect(p1.locator('.mk-a2hs')).toHaveCount(0);
  await desk.close();
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { defaultBrowserType: _d, ...pixel } = devices['Pixel 7 landscape'];
  const android = await browser.newContext({ ...pixel });
  const p2 = await android.newPage();
  await load(p2, '?nosw=1');
  expect(await p2.evaluate(() => window.__game!.mobile.enabled)).toBe(true);
  await expect(p2.locator('.mk-a2hs')).toHaveCount(0);
  await android.close();
});
