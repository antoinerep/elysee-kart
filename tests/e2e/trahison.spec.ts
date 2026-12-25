/**
 * Veste Retournée (agent-ai-gameplay, DESIGN §5.8) : score annoncé sous la case, puis camp changé partout à l'écran (marques du kart,
 * classement, bandeau, messages), à 1 et 2 joueurs, sans dessin en plus.
 */
import { test, expect } from '@playwright/test';

for (const players of [1, 2] as const) {
  test(`Veste Retournée, ${players} joueur${players > 1 ? 's' : ''} : aperçu, changement de camp, messages`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
    await page.evaluate((n) => window.__game!.startRace({ mode: 'teams', players: n, characterId: 'philippe', characterId2: 'merkel', team: 'droite', team2: 'droite', trackId: 'berlin', skipCountdown: true }), players);
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForTimeout(5000);
    const team = await page.evaluate(() => {
      const r = window.__game!.race.racers[0];
      r.item = 'trahison';
      r.rouletteTime = 0;
      return r.team!;
    });
    const name = page.locator('.hud-item-name').first();
    await expect(name).toHaveText(/^Après : ‹ \d+ – \d+ ›$/);
    await page.screenshot({ path: `test-results/trahison-${players}-avant.png` });
    const calls = await page.evaluate(() => window.__game!.stats.drawCalls);
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1, useItem: true }));
    await page.waitForTimeout(120);
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForTimeout(900);
    await page.screenshot({ path: `test-results/trahison-${players}-apres.png` });
    const s = await page.evaluate(() => {
      const g = window.__game!;
      const models = (g.game as unknown as { models: { team: string; markParts: { geometry: unknown; scale: { y: number } }[]; marks: { shapes: Record<string, unknown[]> } }[] }).models;
      return {
        teams: g.race.racers.map((r) => r.team),
        shown: models.map((m) => m.team),
        shapes: models.every((m) => m.markParts.every((p, i) => p.geometry === m.marks.shapes[m.team][i] && p.scale.y === 1)),
        calls: g.stats.drawCalls,
        text: [...document.querySelectorAll('.pw-banner:not(.hidden)')].map((e) => e.textContent ?? '').join(' | '),
      };
    });
    expect(s.teams[0]).not.toBe(team);
    expect(s.teams.filter((x) => x === 'gauche')).toHaveLength(4);
    expect(s.shown).toEqual(s.teams);
    expect(s.shapes).toBe(true);
    // Jamais écrite à côté du nom d'un pilote.
    expect(await page.locator('.pw-journal').allTextContents()).not.toContainEqual(expect.stringContaining('Veste'));
    expect(s.text).toContain('Tu roules maintenant pour la Rive gauche');
    if (players === 2) {
      expect(s.teams[1]).toBe(team);
      expect(s.text).toContain('Votre camp ne change pas. Vous voilà adversaires !');
    }
    expect(s.calls).toBeLessThan(150 * players);
    console.log(`dessins ${calls} puis ${s.calls} ; ${s.text}`);
    expect(errors, errors.join('\n')).toEqual([]);
  });
}
