/** Pouvoirs de src/items/powers à l'écran : une capture par pouvoir (solo), écran partagé, Bataille, en ligne (hôte et invité). */
import { expect, test, type Browser, type Page } from '@playwright/test';
import { driverCard, openFeature } from './helpers/menu';

const POWERS = ['bardella', 'lisnard', 'roussel', 'zemmour', 'villepin', 'arthaud', 'merz', 'hollande', 'poutou', 'boutin', 'lassalle', 'cheminade', 'washington', 'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'dupontaignan', 'tondelier', 'joly', 'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'durif', 'jmlepen', 'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand', 'trump'];
/** Pouvoirs posés derrière : filmés depuis le kart qui suit (joueur = Philippe, le bot pose). */
const BEHIND = ['roussel', 'arthaud', 'boutin', 'dupontaignan'];
/** Moment (s) où le pouvoir se voit le mieux, et position des rivaux : [avance (m), côté droit (m)]. */
const SHOT: Record<string, { t: number; rivals: [number, number][] }> = {
  bardella: { t: 0.15, rivals: [[13, 1], [18, -2]] },
  lisnard: { t: 0.5, rivals: [[22, 3]] },
  roussel: { t: 0.35, rivals: [[-18, 2]] },
  zemmour: { t: 0.6, rivals: [[24, 1], [30, -2]] },
  villepin: { t: 0.2, rivals: [[8, 1.5], [9, -1.5]] },
  arthaud: { t: 0.3, rivals: [[-14, 2]] },
  merz: { t: 1.2, rivals: [[14, 1]] },
  hollande: { t: 1.3, rivals: [[14, 1.5]] },
  poutou: { t: 0.12, rivals: [[10, 2.5]] },
  boutin: { t: 0.5, rivals: [[-18, 2]] },
  lassalle: { t: 0.4, rivals: [[8, 2.5], [10, -2.5]] },
  cheminade: { t: 0.4, rivals: [[8, 2.5], [10, -2.5]] },
  washington: { t: 0.8, rivals: [[14, 3]] },
  royal: { t: 0.7, rivals: [[10, 2.5]] },
  sarkozy: { t: 1.0, rivals: [[12, 2.5]] },
  bayrou: { t: 0.3, rivals: [[2, 1.7], [12, -2.5]] },
  pecresse: { t: 2.6, rivals: [[12, 2.5]] },
  hamon: { t: 0.32, rivals: [[9, 2.5], [11, -2.5], [6, 0]] },
  dupontaignan: { t: 0.4, rivals: [[-13, 1.8], [18, -3], [22, 3], [26, -3], [30, 3], [34, -3], [38, 3]] },
  tondelier: { t: 0.2, rivals: [[9, 2.5], [13, -2.5]] },
  joly: { t: 0.35, rivals: [[9, 2], [14, -2.5]] },
  bove: { t: 1.4, rivals: [[14, 3], [38, -3]] },
  besancenot: { t: 0.45, rivals: [[10, 2.5]] },
  laguiller: { t: 0.6, rivals: [[15, 1.5], [22, -2.5], [27, 2.5], [31, -2.5], [35, 2.5], [38, -2.5], [40, 0]] },
  cope: { t: 0.8, rivals: [[10, 2.5]] },
  hue: { t: 0.9, rivals: [[10, 2.5]] },
  taubira: { t: 0.8, rivals: [[10, -2.5]] },
  durif: { t: 1.2, rivals: [[9, 2.5], [12, -2.5]] },
  jmlepen: { t: 0.7, rivals: [[10, -2.5]] },
  coluche: { t: 0.7, rivals: [[9, 2.5], [12, -2.5]] },
  balladur: { t: 0.6, rivals: [[10, 2.5], [16, -2.5], [24, 1]] },
  degaulle: { t: 1, rivals: [[7, 1], [12, -2.5]] },
  chirac: { t: 0.5, rivals: [[1.5, 2.5], [12, -2.5]] },
  giscard: { t: 0.9, rivals: [[22, 1]] },
  mitterrand: { t: 5, rivals: [[14, -2.5]] },
  trump: { t: 0.5, rivals: [[9, 2.5], [12, -2.5]] },
};

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/WebGL|ReadPixels/i.test(m.text())) errors.push(m.text());
  });
  // Mac sur batterie faible : pas de proposition d'économie par-dessus la capture.
  await page.addInitScript(() => Object.defineProperty(navigator, 'getBattery', { value: undefined }));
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

test.describe('pouvoirs', () => {
  for (const id of POWERS) {
    test(`${id} : visible, sans erreur, moins de 150 draw calls à 8 karts`, async ({ page }) => {
      const errors = await load(page);
      await page.evaluate((c) => window.__game!.startRace({ ...c, trackId: 'test', difficulty: '100cc', skipCountdown: true }), BEHIND.includes(id) ? { characterId: 'philippe', opponentIds: [id, 'attal', 'lepen', 'macron', 'retailleau', 'melenchon', 'glucksmann'] } : { characterId: id });
      await page.waitForFunction(() => window.__game!.started);
      await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
      await page.waitForTimeout(1600);
      const who = await page.evaluate((c) => window.__game!.race.racers.findIndex((r) => r.character.id === c), id);
      // Sobriété : il faut des boosts à couper.
      if (id === 'joly') await page.evaluate(() => window.__game!.race.racers.filter((r) => r.character.id !== 'joly').forEach((r) => r.kart.applyBoost(3, 1.3)));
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

  test('écran partagé : fauteuil et créneaux visibles dans les deux vues', async ({ page }) => {
    const errors = await load(page);
    await page.evaluate(() => window.__game!.startRace({ characterId: 'dupontaignan', characterId2: 'royal', players: 2, trackId: 'test', skipCountdown: true }));
    await page.waitForFunction(() => window.__game!.started);
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      window.__game!.setSignatureCharge(1, 1);
      window.__game!.race.forceUse(1, 'signature');
    });
    await stage(page, 0, 0.4, [[-14, 1.5]]);
    const names = await page.evaluate(() => window.__game!.race.ctx.scene.getObjectByName('powers')!.children.filter((m) => m.visible).map((m) => m.name));
    await page.screenshot({ path: 'test-results/power-split-lot2.png' });
    expect(names).toEqual(expect.arrayContaining(['plateauChairs', 'bravitudeWalls']));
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

/** Hôte et invité dans la même course (deux onglets, réseau local simulé). */
async function duel(browser: Browser, errors: string[], hostChar: string, guestChar: string): Promise<{ host: Page; guest: Page }> {
  const ctx = await browser.newContext();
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
  await (await driverCard(host, hostChar, 'click', '[data-testid=net-chars]')).click();
  await (await driverCard(guest, guestChar, 'click', '[data-testid=net-chars]')).click();
  await expect(host.locator(`.net-char[data-char="${guestChar}"]`)).toHaveClass(/taken/, { timeout: 10_000 });
  await host.getByTestId('net-track').selectOption('test');
  await host.getByTestId('net-launch').click();
  for (const p of [host, guest]) await p.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 40_000 });
  return { host, guest };
}

test('en ligne : l’invité voit les flaques et le piquet de l’hôte, au même endroit', async ({ browser }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  const { host, guest } = await duel(browser, errors, 'roussel', 'arthaud');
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

/** Lot « anciens et invités » : l'hôte et l'invité jouent chacun un de ces pilotes. Numéros locaux : chacun est le 0 chez lui, l'autre est le 1. */
const DUELS: { host: string; guest: string }[] = [
  { host: 'cheminade', guest: 'hollande' },
  { host: 'lassalle', guest: 'washington' },
  { host: 'boutin', guest: 'poutou' },
  { host: 'dupontaignan', guest: 'royal' },
  { host: 'bayrou', guest: 'sarkozy' },
  { host: 'hamon', guest: 'pecresse' },
  { host: 'joly', guest: 'tondelier' },
  { host: 'bove', guest: 'besancenot' },
  { host: 'laguiller', guest: 'cope' },
  { host: 'hue', guest: 'taubira' },
  { host: 'durif', guest: 'jmlepen' },
];
interface Peek {
  slow: number;
  slip: number;
  shield: number;
  grip: number;
  ghost: number;
  boost: number;
  grass: boolean;
  /** Vitesse max propre, facteur de charge du drift, facteur de durée des coups. */
  top: number;
  charge: number;
  resist: number;
  entities: [number, number, number][];
}

for (const pair of DUELS)
  test(`en ligne, ${pair.host} et ${pair.guest} : l’invité voit les deux pouvoirs et subit le même effet`, async ({ browser }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    const { host, guest } = await duel(browser, errors, pair.host, pair.guest);
    for (const p of [host, guest]) await p.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await host.waitForTimeout(3000);
    const peek = (p: Page, id: number, power: string): Promise<Peek> =>
      p.evaluate(
        ([i, c]) => {
          const items = window.__game!.race.items as unknown as { powers: { ghostTime: ArrayLike<number>; entities: { active: boolean; power: string; x: number; z: number; part: number }[] } };
          const k = window.__game!.race.racers[i as number].kart;
          return {
            slow: k.slowTime > 0 ? k.slowMult : 1,
            slip: k.slipTime,
            shield: window.__game!.race.racers[i as number].shieldTime,
            grip: k.gripTime > 0 ? k.gripMult : 1,
            ghost: items.powers.ghostTime[i as number] ?? 0,
            boost: k.boostTime > 0 ? k.boostMult : 1,
            grass: k.boostIgnoreOffroad,
            top: (k as unknown as { vmax: number }).vmax,
            charge: (k as unknown as { driftChargeTime: number; driftChargeK: number }).driftChargeTime > 0 ? (k as unknown as { driftChargeK: number }).driftChargeK : 1,
            resist: k.resistMult ?? 1,
            entities: items.powers.entities.filter((e) => e.active && e.power === c).map((e) => [e.part, e.x, e.z] as [number, number, number]),
          };
        },
        [id, power] as const,
      );
    /** Chez l'hôte : `who` lance son pouvoir, l'autre joueur est placé `ahead` m devant et `side` m à droite. */
    const cast = (who: 0 | 1, ahead: number, side: number): Promise<void> =>
      host.evaluate(
        ([w, d, sd]) => {
          const race = window.__game!.race;
          const r = race.racers[w];
          const k = r.kart;
          const t = race.racers[1 - w].kart as typeof k & { velocity: { copy(v: unknown): void } };
          for (const q of race.racers) for (const f of ['slowTime', 'boostTime', 'spinoutTime', 'slipTime'] as const) (q.kart as unknown as Record<string, number>)[f] = 0;
          t.position.set(k.position.x + Math.sin(k.yaw) * d - Math.cos(k.yaw) * sd, k.position.y + 0.1, k.position.z + Math.cos(k.yaw) * d + Math.sin(k.yaw) * sd);
          t.prevPosition.copy(t.position);
          t.yaw = t.prevYaw = k.yaw;
          t.velocity.copy((k as typeof t).velocity);
          r.signatureActiveTime = 0;
          r.signatureCharge = 1;
          race.forceUse(w, 'signature');
        },
        [who, ahead, side] as const,
      );
    const until = (p: Page, racer: number, power: string, ok: (s: Peek) => boolean): Promise<void> =>
      expect.poll(async () => ok(await peek(p, racer, power)), { timeout: 6000, intervals: [30], message: `${power} chez ${p === host ? 'l’hôte' : 'l’invité'}` }).toBe(true);
    const shots = (id: string): Promise<unknown> => Promise.all([host.screenshot({ path: `test-results/power-net-${id}-hote.png` }), guest.screenshot({ path: `test-results/power-net-${id}-invite.png` })]);

    if (pair.host === 'cheminade') {
      await cast(0, 7, 2);
      await until(guest, 0, 'cheminade', (s) => s.grip === 0.55 && s.entities.length >= 2);
      await shots('cheminade');
      await host.waitForTimeout(2500);
      await cast(1, 14, 2);
      await until(guest, 0, 'hollande', (s) => s.entities.length === 1);
      await shots('hollande');
      await until(guest, 0, 'hollande', (s) => s.boost > 1.25);
    } else if (pair.host === 'lassalle') {
      await cast(0, 7, 2);
      await until(guest, 0, 'lassalle', (s) => s.slow > 0.69 && s.slow < 0.71 && s.entities.length >= 2);
      await shots('lassalle');
      await host.waitForTimeout(2500);
      await cast(1, -8, 2);
      await until(guest, 0, 'washington', (s) => s.boost > 1.1 && s.grass && s.entities.length === 1);
      await shots('washington');
    } else if (pair.host === 'dupontaignan') {
      // Relevé dans la page de l'invité, dès maintenant : la glissade (0,8 s) peut finir pendant les captures.
      const slipped = guest.waitForFunction(() => window.__game!.race.racers[0].kart.slipTime > 0.2, null, { timeout: 12_000, polling: 30 });
      await cast(0, -16, 0);
      await until(guest, 1, 'dupontaignan', (s) => s.entities.length === 1);
      const [a, b] = await Promise.all([peek(host, 0, 'dupontaignan'), peek(guest, 0, 'dupontaignan')]);
      if (a.entities.length) expect(b.entities).toEqual(a.entities.map((e) => [e[0], expect.closeTo(e[1], 1), expect.closeTo(e[2], 1)]));
      await shots('dupontaignan');
      // Il glisse dessus, et le fauteuil disparaît aussi chez lui.
      await slipped;
      await until(guest, 0, 'dupontaignan', (s) => s.entities.length === 0);
      await host.waitForTimeout(2500);
      await cast(1, -8, 2);
      await until(guest, 0, 'royal', (s) => s.shield > 0 && s.entities.length === 1);
      await shots('royal');
      await host.waitForTimeout(500);
      // L'hôte juge : un coup encaissé par le bouclier de l'invité le propulse chez lui aussi.
      await host.evaluate(() => {
        const race = window.__game!.race;
        (race.items as unknown as { guard(t: unknown, by: number, trap: boolean, blast: boolean): number }).guard(race.racers[1], 0, false, false);
      });
      await until(guest, 0, 'royal', (s) => s.shield === 0 && s.boost > 1.3);
      await shots('royal-coup');
    } else if (pair.host === 'bayrou') {
      await cast(0, 0.5, 2);
      await until(guest, 0, 'bayrou', (s) => s.slow > 0.79 && s.slow < 0.81 && s.entities.length >= 1);
      await shots('bayrou');
      await host.waitForTimeout(2500);
      await cast(1, -8, 2);
      await until(guest, 0, 'sarkozy', (s) => s.boost > 1.25 && s.entities.length >= 1);
      await guest.waitForFunction(() => {
        const items = window.__game!.race.items as unknown as { powers: { entities: { active: boolean; power: string; part: number; mask: number }[] } };
        return items.powers.entities.some((e) => e.active && e.power === 'sarkozy' && e.part === 0 && e.mask === 3) && window.__game!.race.racers[0].kart.boostTime > 0;
      }, null, { timeout: 5000, polling: 30 });
      await shots('sarkozy');
    } else if (pair.host === 'joly') {
      await cast(1, -8, 2);
      await until(guest, 0, 'tondelier', (s) => s.boost > 1.25 && s.entities.length === 1);
      await shots('tondelier');
      // Relevé dans la page de l'invité : boost et pédale au moment où les cercles de la coupure apparaissent chez lui.
      const cut = guest.waitForFunction(() => {
        const items = window.__game!.race.items as unknown as { powers: { entities: { active: boolean; power: string; part: number }[] } };
        const on = items.powers.entities.filter((e) => e.active);
        return on.some((e) => e.power === 'joly' && e.part === 2) ? { boost: window.__game!.race.racers[0].kart.boostTime, pedal: on.some((e) => e.power === 'tondelier') } : null;
      }, null, { timeout: 15_000, polling: 'raf' });
      await host.evaluate(() => {
        const race = window.__game!.race;
        race.racers[1].kart.applyBoost(3, 1.3);
        race.racers[0].signatureActiveTime = 0;
        race.racers[0].signatureCharge = 1;
        race.forceUse(0, 'signature');
      });
      expect(await (await cut).jsonValue()).toEqual({ boost: 0, pedal: false });
      await shots('joly');
    } else if (pair.host === 'bove') {
      await cast(0, 4, 4);
      await until(guest, 1, 'bove', (s) => s.entities.length === 1);
      const [a, b] = await Promise.all([peek(host, 0, 'bove'), peek(guest, 0, 'bove')]);
      expect(b.entities).toEqual(a.entities.map((e) => [e[0], expect.closeTo(e[1], 1), expect.closeTo(e[2], 1)]));
      await shots('bove');
      await host.waitForTimeout(6500);
      await cast(1, -8, 2);
      await until(guest, 0, 'besancenot', (s) => s.entities.length === 1);
      await shots('besancenot');
      // L'objet livré par l'hôte arrive dans l'emplacement de l'invité.
      await guest.waitForFunction(() => !!window.__game!.race.racers[0].item, null, { timeout: 5000, polling: 30 });
    } else if (pair.host === 'laguiller') {
      // Les bots loin derrière, l'invité devant : c'est lui que le lien accroche (cible choisie sur le dernier classement).
      await host.evaluate(() => {
        const race = window.__game!.race;
        const k = race.racers[0].kart;
        race.racers.slice(1).forEach((r, i) => {
          const d = i === 0 ? 20 : -20 - 6 * i;
          const t = r.kart;
          t.position.set(k.position.x + Math.sin(k.yaw) * d, k.position.y + 0.1, k.position.z + Math.cos(k.yaw) * d);
          t.prevPosition.copy(t.position);
        });
      });
      await host.waitForTimeout(150);
      await cast(0, 20, 1.5);
      await until(guest, 1, 'laguiller', (s) => s.entities.length === 1 && s.entities[0][0] === 0);
      await shots('laguiller');
      await host.waitForTimeout(3500);
      await cast(1, -8, 2);
      await until(guest, 0, 'cope', (s) => s.entities.length === 1 && s.charge === 2);
      await shots('cope');
    } else if (pair.host === 'hue') {
      const own = (await peek(guest, 1, 'hue')).top;
      await cast(0, 9, 2);
      await until(guest, 1, 'hue', (s) => s.entities.length === 1 && s.top !== own);
      await shots('hue');
      await until(host, 0, 'hue', (s) => s.entities.length === 0 && s.top === own);
      await until(guest, 1, 'hue', (s) => s.entities.length === 0 && s.top === own);
      await cast(1, -8, 2);
      await until(guest, 0, 'taubira', (s) => s.entities.length === 1 && s.resist < 0.4 && s.boost > 1.2);
      await shots('taubira');
    } else if (pair.host === 'durif') {
      const held = (p: Page): Promise<unknown> => p.evaluate(() => { const r = window.__game!.race.racers[0]; return [r.item, r.signatureCharge]; });
      const pose = await host.evaluate(() => { const k = window.__game!.race.racers[0].kart as unknown as { position: { x: number; y: number; z: number }; yaw: number; velocity: { x: number; z: number } }; return [k.position.x, k.position.y, k.position.z, k.yaw, k.velocity.x, k.velocity.z]; });
      // L'invité, à 9 m, appuie pendant la trêve : rien ne part, rien n'est perdu, et son écran le dit.
      await host.evaluate(() => { const r = window.__game!.race.racers[1]; r.item = 'bouclier'; r.signatureCharge = 1; });
      await guest.waitForFunction(() => window.__game!.race.racers[0].item === 'bouclier', null, { timeout: 5000 });
      await cast(0, 9, 2);
      await host.evaluate(() => { window.__game!.race.racers[1].signatureCharge = 1; });
      await until(guest, 1, 'durif', (s) => s.entities.length === 1);
      await expect(guest.locator('.hud-race.truced .hud-truce')).toBeVisible();
      await expect(host.locator('.hud-race.truced .hud-truce')).toBeVisible();
      await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, useItem: true, useSignature: true }));
      await expect(guest.locator('.hud-popup').filter({ hasText: 'Trêve' })).toBeVisible();
      await shots('durif');
      expect(await held(guest)).toEqual(['bouclier', 1]);
      expect(await host.evaluate(() => window.__game!.race.racers[1].item)).toBe('bouclier');
      await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
      await expect(guest.locator('.hud-race.truced')).toHaveCount(0, { timeout: 8000 });
      // Sorti des 15 m ou non, la vague elle-même doit être finie avant la suite.
      await until(host, 0, 'durif', (st) => st.entities.length === 0);
      await until(guest, 1, 'durif', (st) => st.entities.length === 0);
      // La trêve finie, le même objet part.
      await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, useItem: true }));
      await guest.waitForFunction(() => window.__game!.race.racers[0].item === null, null, { timeout: 5000 });
      await guest.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
      await host.evaluate(() => { window.__game!.race.racers[1].shieldTime = 0; });
      await host.waitForTimeout(1500);
      // Retour en pleine ligne droite : ni mur ni sortie de piste ne doivent compter comme un coup.
      await host.evaluate((p) => {
        window.__game!.race.racers.forEach((q, i) => {
          const k = q.kart as unknown as { position: { x: number; y: number; z: number }; prevPosition: { copy(v: unknown): void }; yaw: number; prevYaw: number; velocity: { x: number; z: number } };
          const d = i * 8;
          Object.assign(k.position, { x: p[0] + Math.sin(p[3]) * d, y: p[1] + 0.1, z: p[2] + Math.cos(p[3]) * d });
          k.prevPosition.copy(k.position);
          k.yaw = k.prevYaw = p[3];
          Object.assign(k.velocity, { x: p[4], z: p[5] });
        });
      }, pose);
      await host.waitForTimeout(400);
      await cast(1, -8, 2);
      await until(guest, 0, 'jmlepen', (s) => s.entities.length === 1);
      await shots('jmlepen');
      // Coup reçu : la vitesse d'avant revient aussi chez l'invité.
      const at = (p: Page, i: number): Promise<number> => p.evaluate((n) => window.__game!.race.racers[n].kart.speed, i);
      const before = await at(guest, 0);
      const beforeHost = await at(host, 1);
      await host.evaluate(() => window.__game!.race.racers[1].kart.applySpinout(1.2, 0.5));
      await guest.waitForFunction(() => window.__game!.race.racers[0].kart.disabled, null, { timeout: 5000, polling: 30 });
      await guest.waitForFunction((v) => !window.__game!.race.racers[0].kart.disabled && window.__game!.race.racers[0].kart.speed > v * 0.8, before, { timeout: 3000, polling: 30 });
    } else if (pair.host === 'hamon') {
      await cast(0, 7, 2);
      await until(guest, 0, 'hamon', (s) => s.boost > 1.1 && s.boost < 1.2 && s.entities.length >= 2);
      await shots('hamon');
      await host.waitForTimeout(2500);
      await cast(1, -8, 2);
      await until(guest, 0, 'pecresse', (s) => s.shield > 0 && s.entities.length === 1);
      await shots('pecresse');
      await until(guest, 0, 'pecresse', (s) => s.shield === 0 && s.boost > 1.2);
    } else {
      await cast(0, -16, 0);
      await until(guest, 1, 'boutin', (s) => s.entities.length === 1);
      const [a, b] = await Promise.all([peek(host, 1, 'boutin'), peek(guest, 0, 'boutin')]);
      expect(b.entities).toEqual(a.entities.map((e) => [e[0], expect.closeTo(e[1], 1), expect.closeTo(e[2], 1)]));
      await until(guest, 0, 'boutin', (s) => s.slow > 0.59 && s.slow < 0.61);
      await shots('boutin');
      await host.waitForTimeout(2500);
      await cast(1, -8, 2);
      await until(guest, 0, 'poutou', (s) => s.ghost > 1 && s.entities.length === 1);
      await shots('poutou');
    }
    expect(errors).toEqual([]);
  });
