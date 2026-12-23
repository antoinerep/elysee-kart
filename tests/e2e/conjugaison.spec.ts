/** Mode Conjugaison, partie course (docs/mode-conjugaison.md) : lancement par l'adresse, portique juste puis faux, rendu, aucun record. */
import { test, expect, type Page } from '@playwright/test';

/** Pose le kart 14 m avant le prochain portique, lancé, dans la bonne voie ou dans l'autre. */
const aim = (page: Page, good: boolean): Promise<void> =>
  page.evaluate((good) => {
    const { race, track } = window.__game!;
    const m = race.conjugaison as any;
    const k = race.karts[0];
    const q = m.question;
    const lane = good ? q.correctLane : 1 - q.correctLane;
    const side = lane === 0 ? -4 : 4;
    const s = m.gates[m.gate % m.gates.length] - 14;
    const t = s / track.length;
    const p = track.centerline.getPointAt(t);
    const d = track.centerline.getTangentAt(t);
    k.position.set(p.x - d.z * side, 0, p.z + d.x * side);
    k.position.y = (track.sampleGround(k.position.x, k.position.z)?.height ?? p.y) + 0.02;
    k.prevPosition.copy(k.position);
    k.yaw = k.prevYaw = Math.atan2(d.x, d.z);
    k.speed = 20;
    k.velocity.set(d.x * 20, 0, d.z * 20);
    // Le mode suit la distance parcourue : le déplacement du test ne doit pas passer pour un franchissement.
    k.trackT = m.prevT[0] = t;
    k.lateral = m.prevLateral[0] = side;
    m.dist[0] = Math.floor(m.gate / m.gates.length) * track.length + s;
  }, good);

test('un portique juste donne un turbo, un faux un coup de frein', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mobile=0&nosw=1&conjugaison=ce2&circuit=hambourg');
  await page.waitForFunction(() => window.__game?.conjugaison && window.__game.stats.fps > 0, null, { timeout: 60_000 });
  const start = await page.evaluate(() => {
    const { race, conjugaison: m } = window.__game!;
    return { level: m!.level, difficulty: race.difficulty, laps: race.laps, racers: race.racers.length, visible: m!.visible, answers: m!.question!.answers.length, gates: m!.gates.length };
  });
  expect(start).toEqual({ level: 'ce2', difficulty: '50cc', laps: 3, racers: 8, visible: true, answers: 2, gates: 3 });
  await expect(page.locator('.hud-sig').first()).toBeHidden();
  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 30_000 });
  await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));

  await aim(page, true);
  await page.waitForFunction(() => window.__game!.conjugaison!.history.length === 1, null, { polling: 'raf' });
  const ok = await page.evaluate(() => ({ outcome: window.__game!.conjugaison!.last!.outcome, boost: window.__game!.kart.boostTime, mult: window.__game!.kart.boostMult }));
  expect(ok.outcome).toBe('ok');
  expect(ok.boost).toBeGreaterThan(0.8);
  expect(ok.mult).toBe(1.35);

  await page.waitForFunction(() => window.__game!.conjugaison!.question !== null);
  await aim(page, false);
  await page.waitForFunction(() => window.__game!.conjugaison!.history.length === 2, null, { polling: 'raf' });
  const ko = await page.evaluate(() => {
    const g = window.__game!;
    const m = g.conjugaison!;
    return { outcome: m.last!.outcome, boost: g.kart.boostTime, slow: g.kart.slowMult, streak: m.streak, correct: m.correct, meshes: g.game.gateView!.root.children.length, records: Object.keys(localStorage).filter((k) => /record|ghost/i.test(k)), item: g.race.player.item, sig: g.race.player.signatureCharge };
  });
  expect(ko).toMatchObject({ outcome: 'ko', boost: 0, slow: 0.75, streak: 0, correct: 1, meshes: 3, item: null, sig: 0 });
  expect(ko.records).toEqual([]);

  // « Rejouer » garde le mode ; une course simple n'a plus de portique.
  await page.evaluate(() => window.__game!.game.restartRace());
  expect(await page.evaluate(() => [window.__game!.conjugaison!.level, window.__game!.conjugaison!.history.length])).toEqual(['ce2', 0]);
  await page.evaluate(() => window.__game!.startRace({ trackId: 'hambourg' }));
  expect(await page.evaluate(() => [window.__game!.conjugaison, window.__game!.game.gateView])).toEqual([null, null]);
  expect(errors).toEqual([]);
});
