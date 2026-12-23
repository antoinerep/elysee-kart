/**
 * Validation QA v0.2 (agent-qa-tester) : 7 circuits, course complète, drift v0.2, signatures, objets,
 * minimap, caméra, audio, menus. Pilotage dans la page via window.__game.
 */
import { test, expect, type Page, type ConsoleMessage } from '@playwright/test';
import { openFeatureByKeys } from './helpers/menu';

const IGNORED = [/GPU stall due to ReadPixels/i, /Automatic fallback to software WebGL/i, /WebGL.*(performance|deprecated)/i, /\[\.WebGL-.*\]/i];
const TRACKS = ['test', 'lyon', 'hambourg', 'monistrol', 'lille', 'paris', 'rome'];

function watch(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m: ConsoleMessage) => {
    if (m.type() === 'error' && !IGNORED.some((r) => r.test(m.text()))) errors.push(`console.error: ${m.text()}`);
  });
  return errors;
}

async function load(page: Page): Promise<string[]> {
  const errors = watch(page);
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
  return errors;
}

/** Autopilote joueur (suit la ligne centrale) tournant dans la page via rAF ; renvoie via window.__ap. */
async function installAutopilot(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __ap: { on: boolean; drift?: boolean } };
    w.__ap = { on: true };
    const wrap = (a: number): number => {
      while (a > Math.PI) a -= 2 * Math.PI;
      while (a < -Math.PI) a += 2 * Math.PI;
      return a;
    };
    const tick = (): void => {
      const g = window.__game!;
      if (w.__ap.on && g.started && g.race) {
        const k = g.kart;
        const tr = g.track;
        const p = tr.project(k.position);
        const tgt = tr.centerline.getPointAt((p.t + 0.012) % 1);
        const err = wrap(Math.atan2(tgt.x - k.position.x, tgt.z - k.position.z) - k.yaw);
        const steer = Math.max(-1, Math.min(1, -err * 2.5));
        g.setVirtualInput({ throttle: 1, steer, brake: Math.abs(err) > 1.2 ? 0.5 : 0 });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function pulse(page: Page, key: 'useItem' | 'useSignature', ms = 150): Promise<void> {
  await page.evaluate(
    ([k, d]) =>
      new Promise<void>((res) => {
        const g = window.__game!;
        g.setVirtualInput({ [k]: true } as never);
        setTimeout(() => {
          g.setVirtualInput({});
          res();
        }, d);
      }),
    [key, ms] as const,
  );
}

test.describe('v0.2 QA — circuits', () => {
  for (const id of TRACKS) {
    test(`circuit ${id} : 8 karts, 8 s de conduite, perf, capture`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = await load(page);
      await page.evaluate((t) => window.__game!.startRace({ trackId: t, skipCountdown: true, characterId: 'philippe' }), id);
      await installAutopilot(page);
      const n = await page.evaluate(() => window.__game!.racers.length);
      expect(n).toBe(8);
      const res = await page.evaluate(async () => {
        const g = window.__game!;
        let dcMax = 0;
        let fpsSum = 0;
        let fpsN = 0;
        let bad = '';
        const t0 = performance.now();
        await new Promise<void>((resolve) => {
          const tick = (): void => {
            const t = performance.now() - t0;
            if (t > 1000) {
              dcMax = Math.max(dcMax, g.stats.drawCalls);
              fpsSum += g.stats.fps;
              fpsN++;
            }
            for (let i = 0; i < g.race.karts.length; i++) {
              const k = g.race.karts[i];
              const p = k.position;
              if (![p.x, p.y, p.z, k.speed, k.yaw].every(Number.isFinite)) bad = `kart ${i} NaN`;
              else if (g.track.sampleGround(p.x, p.z) === null || p.y < -50) bad = `kart ${i} hors du monde (${p.x.toFixed(0)},${p.y.toFixed(0)},${p.z.toFixed(0)})`;
            }
            if (t >= 8000) resolve();
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        return { dcMax, fps: fpsSum / Math.max(1, fpsN), bad, prog: g.racers.map((r) => Math.round(r.progress)), tri: g.stats.triangles };
      });
      console.log(`[v02] ${id} : fps ${res.fps.toFixed(1)} drawCalls max ${res.dcMax} tri ${res.tri} bad='${res.bad}' progress ${res.prog.join(',')}`);
      await page.screenshot({ path: `docs/screenshots/v02-${id}.png` });
      expect(res.bad).toBe('');
      expect(res.dcMax).toBeLessThan(150);
      expect(res.fps).toBeGreaterThan(30);
      expect(res.prog[0]).toBeGreaterThan(100);
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }
});

test.describe('v0.2 QA — course & drift', () => {
  test('course complète (1 tour) sur le circuit d\'essai : feux, départ, arrivée, tableau final', async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ trackId: 'test', laps: 1, skipCountdown: false, characterId: 'philippe' }));
    await installAutopilot(page);
    expect(await page.evaluate(() => window.__game!.race.phase)).toBe('countdown');
    await expect(page.locator('.hud-lights')).toBeVisible();
    await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 8000 });
    await page.waitForFunction(() => window.__game!.racers[0].finished, null, { timeout: 120_000 });
    const info = await page.evaluate(() => ({ t: window.__game!.racers[0].finishTime, rank: window.__game!.racers[0].rank, lap: window.__game!.racers[0].lap }));
    console.log('[v02] course complète :', JSON.stringify(info));
    await expect(page.locator('.overlay.results')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.results-table tr')).toHaveCount(8);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('drift v0.2 : niveau 3 dans l\'épingle sans tourner de plus de ~150°', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.start());
    const res = await page.evaluate(async () => {
      const g = window.__game!;
      const k = g.kart;
      const tr = g.track;
      const wrap = (a: number): number => {
        while (a > Math.PI) a -= 2 * Math.PI;
        while (a < -Math.PI) a += 2 * Math.PI;
        return a;
      };
      const a = tr.project(tr.centerline.getPointAt(0.25)).tangent;
      const b = tr.project(tr.centerline.getPointAt(0.32)).tangent;
      const dir = wrap(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z)) > 0 ? -1 : 1;
      const out: Record<string, { level: number; deg: number; ms: number; maxSlip: number }> = {};
      for (const mode of ['fullSteer', 'ctrl']) {
        const pr = tr.project(tr.centerline.getPointAt(0.24));
        const yaw = Math.atan2(pr.tangent.x, pr.tangent.z);
        k.reset(k.position.clone().set(pr.point.x, pr.point.y, pr.point.z), yaw);
        k.velocity.set(Math.sin(yaw) * 24, 0, Math.cos(yaw) * 24);
        k.speed = 24;
        g.game.cameraRig.snap();
        let startYaw = 0;
        let cum = 0;
        let last = 0;
        let started = false;
        let lvl = 0;
        let ms = 0;
        let maxSlip = 0;
        await new Promise<void>((resolve) => {
          const t0 = performance.now();
          const tick = (): void => {
            const t = performance.now() - t0;
            if (!started && k.drifting) {
              started = true;
              startYaw = last = k.yaw;
            }
            if (started && k.drifting) {
              cum += wrap(k.yaw - last);
              last = k.yaw;
              lvl = Math.max(lvl, k.driftLevel);
              ms = t;
            }
            const done = lvl >= 3 || t > 4500 || (started && !k.drifting);
            if (done) {
              g.setVirtualInput({ throttle: 1 });
              resolve();
              return;
            }
            let steer = dir;
            if (mode === 'ctrl' && k.drifting) {
              const p = tr.project(k.position);
              const tg = tr.centerline.getPointAt((p.t + 0.02) % 1);
              const want = wrap(Math.atan2(tg.x - k.position.x, tg.z - k.position.z) - k.yaw) * 3;
              steer = k.driftDir * Math.max(-1, Math.min(1, (-want * k.driftDir - 1.55) / 0.95));
            }
            g.setVirtualInput({ throttle: 1, steer, drift: true });
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        void startYaw;
        out[mode] = { level: lvl, deg: Math.abs((cum * 180) / Math.PI), ms, maxSlip };
        g.setVirtualInput({ throttle: 1 });
        await new Promise((r) => setTimeout(r, 300));
      }
      return out;
    });
    console.log('[v02] drift :', JSON.stringify(res));
    // fullSteer (braquage intérieur à fond dès l'entrée) coupe le virage et finit sur le bas-côté/mur (drift annulé) : informatif.
    expect(res.fullSteer.level).toBeGreaterThanOrEqual(2);
    expect(res.ctrl.level).toBe(3);
    expect(res.ctrl.deg).toBeLessThanOrEqual(160);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('v0.2 QA — signatures, bulles, objets', () => {
  const BUBBLES: [string, string, RegExp][] = [
    ['macron', 'Macron', /For Sure/],
    ['melenchon', 'Mélenchon', /La République, c.est moi/],
    ['zemmour', 'Zemmour', /Hein/],
    ['lepen', 'Le Pen', /Contrôle/],
    ['riner', 'Riner', /Ippon/],
  ];
  for (const [id, label, re] of BUBBLES) {
    test(`bulle + ligne d'aide : ${label}`, async ({ page }) => {
      const errors = await load(page);
      await page.evaluate((c) => window.__game!.startRace({ characterId: c, skipCountdown: true }), id);
      await page.evaluate(() => window.__game!.setSignatureCharge(0, 1));
      await expect(page.locator('.hud-sig-hint')).toBeVisible();
      await expect(page.locator('.hud-sig-hint')).toContainText(/^[CE] : .+/);
      await pulse(page, 'useSignature');
      const texts = await page.evaluate(async () => {
        const g = window.__game! as unknown as { game: { bubbles: { text: string }[] } };
        const seen = new Set<string>();
        const t0 = performance.now();
        while (performance.now() - t0 < 3500) {
          const t = g.game.bubbles[0].text;
          if (t) seen.add(t);
          await new Promise((r) => setTimeout(r, 50));
        }
        return [...seen];
      });
      console.log(`[v02] bulle ${label} :`, JSON.stringify(texts));
      expect(texts.some((t) => re.test(t))).toBe(true);
      expect(errors, errors.join('\n')).toEqual([]);
    });
  }

  test('Le Pen « Douane ! » : barrière posée, poursuivant ralenti', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'lepen', skipCountdown: true }));
    await page.evaluate(() => window.__game!.setSignatureCharge(0, 1));
    await page.waitForTimeout(500);
    await pulse(page, 'useSignature');
    await page.waitForTimeout(600);
    const r = await page.evaluate(async () => {
      const g = window.__game!;
      const hz = (g.game as unknown as { minimap: { hazards: ((t: unknown) => { traps: { active: boolean; barrier: boolean; x: number; z: number; ownerId: number }[] } | undefined) | null } }).minimap.hazards;
      const view = hz ? hz(g.track) : undefined;
      const bar = view?.traps.find((t) => t.active && t.barrier);
      if (!bar) return { barrier: false, slow: 0, v0: 0, v1: 0 };
      const bot = g.race.karts[1];
      // la barrière couvre la moitié de la route : on place le poursuivant en plein dessus (lacet = sens course)
      const pr = g.track.project(bot.position.clone().set(bar.x, 0, bar.z));
      const yaw = Math.atan2(pr.tangent.x, pr.tangent.z);
      bot.reset(bot.position.clone().set(bar.x - pr.tangent.x * 3, pr.point.y, bar.z - pr.tangent.z * 3), yaw);
      bot.speed = 30;
      bot.velocity.set(Math.sin(yaw) * 30, 0, Math.cos(yaw) * 30);
      let slow = 0;
      let vmax = 0;
      for (let i = 0; i < 60; i++) {
        await new Promise((res) => requestAnimationFrame(() => res(null)));
        slow = Math.max(slow, bot.slowTime);
        vmax = Math.max(vmax, bot.speed);
      }
      return { barrier: true, slow, v0: 30, v1: bot.speed, vmax };
    });
    console.log('[v02] Douane :', JSON.stringify(r));
    expect(r.barrier).toBe(true);
    expect(r.slow).toBeGreaterThan(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('Macron « En même temps » : boost + bouclier ; Philippe « 49.3 » : boost ; Riner « Ippon » : cible renversée', async ({ page }) => {
    const errors = await load(page);
    // Macron
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true }));
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__game!.setSignatureCharge(0, 1));
    await pulse(page, 'useSignature');
    await page.waitForTimeout(150);
    const m = await page.evaluate(() => ({ boost: window.__game!.kart.boostTime, shield: window.__game!.racers[0].shieldTime }));
    console.log('[v02] Macron :', JSON.stringify(m));
    expect(m.boost).toBeGreaterThan(0);
    expect(m.shield).toBeGreaterThan(0);
    // Philippe
    await page.evaluate(() => window.__game!.startRace({ characterId: 'philippe', skipCountdown: true }));
    await page.waitForTimeout(500);
    await page.evaluate(() => window.__game!.setSignatureCharge(0, 1));
    await pulse(page, 'useSignature');
    await page.waitForTimeout(150);
    const p = await page.evaluate(() => ({ boost: window.__game!.kart.boostTime, ign: (window.__game!.kart as unknown as { boostIgnoreOffroad: boolean }).boostIgnoreOffroad }));
    console.log('[v02] Philippe 49.3 :', JSON.stringify(p));
    expect(p.boost).toBeGreaterThan(0);
    // DESIGN §4 : le 49.3 ignore le hors-piste.
    expect(p.ign, "49.3 : ignoreOffroad doit être appliqué").toBe(true);
    // Riner : bot 1 collé devant
    await page.evaluate(() => window.__game!.startRace({ characterId: 'riner', skipCountdown: true }));
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__game!.setSignatureCharge(0, 1));
    const ip = await page.evaluate(async () => {
      const g = window.__game!;
      const me = g.race.karts[0];
      const bot = g.race.karts[1];
      const stick = (): void => {
        bot.position.set(me.position.x + Math.sin(me.yaw) * 3, me.position.y, me.position.z + Math.cos(me.yaw) * 3);
        bot.prevPosition.copy(bot.position);
        bot.velocity.set(0, 0, 0);
      };
      stick();
      g.setVirtualInput({ useSignature: true });
      let tumble = 0;
      let slow = 0;
      for (let i = 0; i < 150; i++) {
        await new Promise((res) => requestAnimationFrame(() => res(null)));
        if (i < 5) stick();
        if (i === 6) g.setVirtualInput({});
        tumble = Math.max(tumble, bot.spinoutTime);
        slow = Math.max(slow, bot.slowTime);
      }
      return { tumble, slow, sig: g.racers[0].signatureCharge };
    });
    console.log('[v02] Riner Ippon :', JSON.stringify(ip));
    expect(ip.sig).toBeLessThan(1);
    expect(ip.tumble > 0 || ip.slow > 0).toBe(true);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('objets : les 6 objets communs s\'utilisent sans erreur', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'philippe', skipCountdown: true }));
    await installAutopilot(page);
    await page.waitForTimeout(1500);
    for (const kind of ['tract', 'sondageExpress', 'sondageGuide', 'coalition', 'bouclier', 'censure']) {
      await page.evaluate((k) => window.__game!.giveItem(0, k as never), kind);
      expect(await page.evaluate(() => window.__game!.racers[0].item)).toBe(kind);
      // l'autopilote écrase l'input : on le suspend le temps de l'impulsion
      await page.evaluate(() => ((window as unknown as { __ap: { on: boolean } }).__ap.on = false));
      await pulse(page, 'useItem', 200);
      await page.evaluate(() => ((window as unknown as { __ap: { on: boolean } }).__ap.on = true));
      await page.waitForTimeout(700);
      const after = await page.evaluate(() => ({ item: window.__game!.racers[0].item, shield: window.__game!.racers[0].shieldTime }));
      console.log(`[v02] objet ${kind} → après usage :`, JSON.stringify(after));
      expect(after.item, `${kind} non consommé`).toBeNull();
    }
    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test.describe('v0.2 QA — minimap, caméra, audio, menus', () => {
  test('minimap (N), caméra (bot collé → semi-transparent), audio (M)', async ({ page }) => {
    const errors = await load(page);
    expect(await page.evaluate(() => !!window.__game!.audio)).toBe(true);
    await page.evaluate(() => localStorage.removeItem('elysee-kart.minimap'));
    await page.evaluate(() => window.__game!.startRace({ characterId: 'philippe', skipCountdown: false }));
    await expect(page.locator('canvas.hud-minimap')).toBeVisible();
    await page.keyboard.press('KeyN');
    await expect(page.locator('canvas.hud-minimap')).toBeHidden();
    await page.keyboard.press('KeyN');
    await expect(page.locator('canvas.hud-minimap')).toBeVisible();
    await page.evaluate(() => {
      const g = window.__game!;
      const stick = (): void => {
        const r = g.race;
        if (r.phase !== 'countdown') return;
        const me = r.karts[0];
        const bot = r.karts[1];
        bot.position.set(me.position.x - Math.sin(me.yaw) * 3, me.position.y, me.position.z - Math.cos(me.yaw) * 3);
        bot.prevPosition.copy(bot.position);
        bot.velocity.set(0, 0, 0);
        requestAnimationFrame(stick);
      };
      requestAnimationFrame(stick);
    });
    await page.waitForTimeout(1500);
    const st = await page.evaluate(() => ({ phase: window.__game!.race.phase, op: window.__game!.kartOpacity(1), tail: window.__game!.cameraTailgate }));
    console.log('[v02] caméra :', JSON.stringify(st));
    expect(st.phase).toBe('countdown');
    expect(st.op).toBeLessThan(0.9);
    expect(st.tail).toBeGreaterThan(0.3);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.audio-settings:not(.graphics-settings)')).not.toHaveClass(/hidden/);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.audio-settings:not(.graphics-settings)')).toHaveClass(/hidden/);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('menus au clavier : titre → pilote (28, Bardella verrouillé, pas de Bertrand) → circuit (13) → course', async ({ page }) => {
    const errors = await load(page);
    await expect(page.locator('.overlay.title')).toBeVisible();
    await openFeatureByKeys(page, 'race');
    await expect(page.locator('.char-card')).toHaveCount(28);
    await expect(page.locator('.char-card.locked')).toHaveCount(1);
    await expect(page.locator('.char-card.locked')).toContainText('Bardella');
    await expect(page.locator('.char-card', { hasText: 'Bertrand' })).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(page.locator('.track-card')).toHaveCount(13);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game!.started && window.__game!.racers.length === 8, null, { timeout: 8000 });
    const t = await page.evaluate(() => window.__game!.track.name);
    console.log('[v02] menu → circuit sélectionné :', t);
    expect(errors, errors.join('\n')).toEqual([]);
  });
});
