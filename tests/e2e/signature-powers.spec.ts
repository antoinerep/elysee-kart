/** Pouvoirs de src/items/powers à l'écran : une capture par pouvoir (solo), écran partagé, Bataille, en ligne (hôte et invité). */
import { expect, test, type Page } from '@playwright/test';
import { openFeature } from './helpers/menu';

const POWERS = ['bardella', 'lisnard', 'roussel', 'zemmour', 'villepin', 'arthaud', 'merz'];
/** Pouvoirs posés derrière : filmés depuis le kart qui suit (joueur = Philippe, le bot pose). */
const BEHIND = ['roussel', 'arthaud'];
/** Moment (s) où le pouvoir se voit le mieux, et position des rivaux : [avance (m), côté droit (m)]. */
const SHOT: Record<string, { t: number; rivals: [number, number][] }> = {
  bardella: { t: 0.15, rivals: [[13, 1], [18, -2]] },
  lisnard: { t: 0.5, rivals: [[22, 3]] },
  roussel: { t: 0.35, rivals: [[-18, 2]] },
  zemmour: { t: 0.6, rivals: [[24, 1], [30, -2]] },
  villepin: { t: 0.2, rivals: [[8, 1.5], [9, -1.5]] },
  arthaud: { t: 0.3, rivals: [[-14, 2]] },
  merz: { t: 1.2, rivals: [[14, 1]] },
};

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/WebGL|ReadPixels/i.test(m.text())) errors.push(m.text());
  });
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

/** Place les rivaux autour du kart `who`, déclenche son pouvoir, et fige la course `t` s plus tard. `back` : caméra retournée. */
async function stage(page: Page, who: number, t: number, rivals: [number, number][]): Promise<void> {
  await page.evaluate(
    ([w, wait, list]) => {
      const g = window.__game!;
      const race = g.race;
      const me = race.racers[w as number].kart;
      const others = race.racers.filter((r) => r.id !== w);
      (list as [number, number][]).forEach(([ahead, side], i) => {
        const k = others[i].kart as typeof me & { velocity: { set(x: number, y: number, z: number): void } };
        const fx = Math.sin(me.yaw);
        const fz = Math.cos(me.yaw);
        const x = me.position.x + fx * ahead - fz * side;
        const z = me.position.z + fz * ahead + fx * side;
        k.position.set(x, me.position.y + 0.1, z);
        k.prevPosition.copy(k.position);
        k.yaw = k.prevYaw = me.yaw;
        k.velocity.set(me.velocity.x, 0, me.velocity.z);
      });
      const start = race.raceTime;
      g.setSignatureCharge(w as number, 1);
      race.forceUse(w as number, 'signature');
      return new Promise<void>((done) => {
        const tick = (): void => {
          if (race.raceTime - start >= (wait as number)) {
            (g.game as unknown as { paused: boolean }).paused = true;
            done();
          } else requestAnimationFrame(tick);
        };
        tick();
      });
    },
    [who, t, rivals] as const,
  );
  await page.waitForTimeout(250);
}

test.describe('sept pouvoirs', () => {
  for (const id of POWERS) {
    test(`${id} : visible, sans erreur, moins de 150 draw calls à 8 karts`, async ({ page }) => {
      const errors = await load(page);
      await page.evaluate((c) => window.__game!.startRace({ ...c, trackId: 'test', difficulty: '100cc', skipCountdown: true }), BEHIND.includes(id) ? { characterId: 'philippe', opponentIds: [id, 'attal', 'lepen', 'macron', 'retailleau', 'melenchon', 'glucksmann'] } : { characterId: id });
      await page.waitForFunction(() => window.__game!.started);
      await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
      await page.waitForTimeout(1600);
      const who = await page.evaluate((c) => window.__game!.race.racers.findIndex((r) => r.character.id === c), id);
      await stage(page, who, SHOT[id].t, SHOT[id].rivals);
      const st = await page.evaluate(() => {
        const root = window.__game!.race.ctx.scene.getObjectByName('powers')!;
        return { shown: root.children.filter((m) => m.visible).length, dc: window.__game!.stats.drawCalls, karts: window.__game!.race.racers.length };
      });
      await page.screenshot({ path: `test-results/power-${id}.png` });
      console.log(`[power] ${id}`, JSON.stringify(st));
      expect(st.shown).toBeGreaterThan(0);
      expect(st.karts).toBe(8);
      expect(st.dc).toBeLessThan(150);
      expect(errors).toEqual([]);
    });
  }

  test('écran partagé : le voile du Selfie-flash ne couvre que la vue du joueur ébloui', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'bardella', characterId2: 'roussel', players: 2, trackId: 'test', skipCountdown: true }));
    await page.waitForFunction(() => window.__game!.started);
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForTimeout(1500);
    await stage(page, 0, 0.2, [[14, 0.5]]);
    const veils = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.hud-dazzle')].map((v) => v.style.display !== 'none' && Number(v.style.opacity) > 0.3));
    await page.screenshot({ path: 'test-results/power-split.png' });
    expect(veils).toHaveLength(2);
    expect(veils.filter(Boolean)).toHaveLength(1);
    expect(errors).toEqual([]);
  });

  test('Bataille : le piquet se pose dans l’arène', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ mode: 'battle', characterId: 'arthaud', skipCountdown: true }));
    await page.waitForTimeout(1500);
    await stage(page, 0, 0.6, [[-9, 0.3]]);
    const shown = await page.evaluate(() => window.__game!.race.ctx.scene.getObjectByName('powers')!.children.filter((m) => m.visible).length);
    await page.screenshot({ path: 'test-results/power-battle.png' });
    expect(shown).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});

test('en ligne : l’invité voit les flaques et le piquet de l’hôte, au même endroit', async ({ browser }) => {
  test.setTimeout(150_000);
  const ctx = await browser.newContext();
  const errors: string[] = [];
  ctx.on('weberror', (e) => errors.push(e.error().message));
  const open = async (q: string): Promise<Page> => {
    const p = await ctx.newPage();
    await p.goto(`/${q}`);
    await p.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
    return p;
  };
  const host = await open('?net=loopback');
  await openFeature(host, 'online');
  await host.getByTestId('net-create').click();
  const code = (await host.getByTestId('net-room-code').textContent())!.trim();
  const guest = await open(`?net=loopback&room=${code}`);
  for (const p of [host, guest]) await p.waitForFunction(() => ((window.__game!.net as { players?: unknown[] }).players?.length ?? 0) === 2, null, { timeout: 20_000 });
  await host.locator('.net-char[data-char="roussel"]').click();
  await guest.locator('.net-char[data-char="arthaud"]').click();
  await host.waitForFunction(() => /Arthaud/.test(document.querySelector('[data-testid=net-players]')?.textContent ?? ''), null, { timeout: 10_000 });
  await host.getByTestId('net-track').selectOption('test');
  await host.getByTestId('net-launch').click();
  for (const p of [host, guest]) await p.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 40_000 });
  const seven = await host.evaluate((ids) => window.__game!.race.racers.filter((r) => ids.includes(r.character.signature.id)).map((r) => r.character.id), POWERS);
  console.log('[power] en ligne, pilotes concernés :', seven.join(', '));
  expect(seven.length).toBeGreaterThan(1);
  const read = (p: Page, id: string): Promise<number[][]> =>
    p.evaluate((c) => {
      const items = window.__game!.race.items as unknown as { powers: { entities: { active: boolean; power: string; x: number; z: number; part: number }[] } };
      return items.powers.entities.filter((e) => e.active && e.power === c).map((e) => [e.part, e.x, e.z]);
    }, id);
  for (const p of [host, guest]) await p.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
  await host.waitForTimeout(3000);
  for (const char of seven) {
    const sig = await host.evaluate((c) => {
      const r = window.__game!.race.racers.find((x) => x.character.id === c)!;
      r.signatureActiveTime = 0;
      r.signatureCharge = 1;
      window.__game!.race.forceUse(r.id, 'signature');
      return r.character.signature.id;
    }, char);
    await guest.waitForFunction(
      (c) => (window.__game!.race.items as unknown as { powers: { entities: { active: boolean; power: string }[] } }).powers.entities.some((e) => e.active && e.power === c),
      sig,
      { timeout: 5000 },
    );
    const [a, b] = await Promise.all([read(host, sig), read(guest, sig)]);
    console.log(`[power] ${sig} hôte`, JSON.stringify(a), 'invité', JSON.stringify(b));
    if (['roussel', 'arthaud', 'lisnard', 'zemmour'].includes(sig)) expect(b).toEqual(a.map((e) => [e[0], expect.closeTo(e[1], 1), expect.closeTo(e[2], 1)]));
    await Promise.all([host.screenshot({ path: `test-results/power-net-${sig}-hote.png` }), guest.screenshot({ path: `test-results/power-net-${sig}-invite.png` })]);
  }
  expect(errors).toEqual([]);
});
