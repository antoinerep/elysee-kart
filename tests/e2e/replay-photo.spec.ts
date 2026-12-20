/**
 * Replay instantané & mode photo (src/replay) : une course d'1 tour finie → invite « R : revoir », replay lancé
 * (bandes cinéma, caméras, simulation suspendue) puis quitté sans erreur ; mode photo (F) → export PNG non vide.
 */
import { test, expect, type Page } from '@playwright/test';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

/** Fait avancer le kart du joueur le long de la ligne centrale jusqu'à l'arrivée. */
async function driveOneLap(page: Page): Promise<void> {
  await page.evaluate(() => {
    const g = window.__game!;
    const race = g.race;
    const tr = g.track;
    const k = race.karts[0];
    let t = tr.project(k.position).t;
    const tick = (): void => {
      if (g.race !== race || race.racers[0].finished) return;
      t = (t + 0.012) % 1;
      const p = tr.centerline.getPointAt(t);
      const tan = tr.centerline.getTangentAt(t);
      const gr = tr.sampleGround(p.x, p.z);
      k.position.set(p.x, (gr?.height ?? p.y) + 0.05, p.z);
      k.prevPosition.copy(k.position);
      k.velocity.set(tan.x * 20, 0, tan.z * 20);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.waitForFunction(() => window.__game!.race.racers[0].finished, null, { timeout: 30_000 });
}

test.describe('Replay & mode photo', () => {
  test('arrivée → replay lancé (R) puis quitté (Échap) sans erreur', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'merkel', difficulty: '150cc', laps: 1, trackId: 'test', skipCountdown: true }));
    await driveOneLap(page);
    // invite discrète à l'arrivée
    await expect(page.locator('.rp-prompt.show')).toBeVisible({ timeout: 3_000 });
    const buf = await page.evaluate(() => window.__game!.game.replay.buffer.count);
    expect(buf).toBeGreaterThan(30);
    await page.keyboard.press('KeyR');
    await page.waitForFunction(() => window.__game!.game.replay.playing, null, { timeout: 5_000 });
    await expect(page.locator('.rp-cine.on')).toBeVisible();
    await expect(page.locator('.rp-label')).toHaveText('REPLAY');
    const s0 = await page.evaluate(() => {
      const g = window.__game!.game;
      return { t: g.replay.t, raceTime: g.race.raceTime, clip: { ...g.replay.clip } };
    });
    expect(Number.isFinite(s0.clip.key)).toBe(true);
    await page.waitForTimeout(1200);
    const s1 = await page.evaluate(() => {
      const g = window.__game!.game;
      return { t: g.replay.t, raceTime: g.race.raceTime, shot: g.replay.director.shot, cam: g.cameraRig.camera.position.toArray() };
    });
    expect(s1.t).toBeGreaterThan(s0.t); // le replay avance…
    expect(s1.raceTime).toBe(s0.raceTime); // …la course est suspendue
    expect(s1.cam.every((v: number) => Number.isFinite(v))).toBe(true);
    await page.screenshot({ path: 'test-results/replay.png' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__game!.game.replay.playing, null, { timeout: 5_000 });
    await expect(page.locator('.rp-cine.on')).toHaveCount(0);
    expect(await page.evaluate(() => window.__game!.game.replay.finished)).toBe(1);
    // retour au tableau final, puis « Revoir l'arrivée » depuis le bouton
    await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 10_000 });
    await page.locator('.overlay.results .menu-btn', { hasText: 'Revoir' }).click();
    await page.waitForFunction(() => window.__game!.game.replay.playing, null, { timeout: 5_000 });
    // le clip se termine tout seul (ou tap pour quitter)
    await page.locator('.rp-cine').click({ position: { x: 640, y: 360 } });
    await page.waitForFunction(() => !window.__game!.game.replay.playing, null, { timeout: 5_000 });
    expect(errors).toEqual([]);
  });

  test('mode photo (F) → caméra libre, cadre affiche, PNG non vide', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', difficulty: '150cc', laps: 3, trackId: 'test', skipCountdown: true }));
    await page.waitForTimeout(800);
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => window.__game!.game.replay.photo.open, null, { timeout: 5_000 });
    await expect(page.locator('.rp-photo-panel')).toBeVisible();
    const t0 = await page.evaluate(() => window.__game!.race.raceTime);
    // orbite clavier + filtre affiche + cadre
    await page.keyboard.down('ArrowLeft');
    await page.waitForTimeout(400);
    await page.keyboard.up('ArrowLeft');
    await page.keyboard.press('Digit2');
    await page.keyboard.press('KeyV');
    const st = await page.evaluate(() => {
      const p = window.__game!.game.replay.photo;
      return { filter: p.filter, frame: p.frame, slogan: p.slogan.title, raceTime: window.__game!.race.raceTime };
    });
    expect(st.filter).toBe('sepia');
    expect(st.frame).toBe(true);
    expect(st.slogan).toMatch(/^VOTEZ /);
    expect(st.raceTime).toBe(t0); // jeu figé
    await expect(page.locator('.rp-photo-frame.on .pf-title')).toContainText('VOTEZ');
    const size = await page.evaluate(async () => {
      const b = await window.__game!.game.replay.photo.capture();
      return b ? b.size : 0;
    });
    expect(size).toBeGreaterThan(10_000);
    await page.screenshot({ path: 'test-results/photo.png' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__game!.game.replay.photo.open, null, { timeout: 5_000 });
    // depuis la pause aussi
    await page.keyboard.press('Escape');
    await expect(page.locator('.overlay.pause')).toBeVisible();
    await page.locator('.overlay.pause .menu-btn', { hasText: 'Mode photo' }).click();
    await page.waitForFunction(() => window.__game!.game.replay.photo.open, null, { timeout: 5_000 });
    await page.locator('.rp-photo-panel button', { hasText: 'Quitter' }).click();
    await page.waitForFunction(() => !window.__game!.game.replay.photo.open, null, { timeout: 5_000 });
    await expect(page.locator('.overlay.pause')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
