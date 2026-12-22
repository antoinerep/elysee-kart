/**
 * Intégration v0.2 (agent-engine-dev) : modèles des 16 pilotes dans la course + AudioEngine.
 */
import { test, expect } from '@playwright/test';
import { openFeatureByKeys } from './helpers/menu';

test.describe('Intégration v0.2 — pilotes 3D + audio', () => {
  test('course Macron : 8 karts, < 150 draw calls, audio branché, aucune erreur', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await page.goto('/');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
    // Geste utilisateur : débloque l'audio (autoUnlock)
    await page.keyboard.press('Shift');
    await page.evaluate(() => window.__game!.startRace({ characterId: 'macron', skipCountdown: true }));
    await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
    await page.waitForTimeout(2000);

    const st = await page.evaluate(() => {
      const g = window.__game!;
      const scene = g.game.scene;
      const roots = new Set(g.racers.map((r) => `kart-${r.character.id}`));
      let karts = 0;
      let heads = 0;
      scene.traverse((o) => {
        if (roots.has(o.name) && o.visible && o.parent === scene) karts++;
        if (o.name === 'head') heads++;
      });
      const a = g.audio;
      return {
        me: g.racers[0].character.id,
        phase: g.race.phase,
        karts,
        heads,
        drawCalls: g.stats.drawCalls,
        audio: !!a && typeof a.onEvent === 'function' && typeof a.update === 'function',
        theme: a.theme,
        vols: a.getVolumes(),
      };
    });
    console.log('[integration]', JSON.stringify(st));
    expect(st.me).toBe('macron');
    expect(st.phase).toBe('racing');
    expect(st.karts).toBe(8);
    expect(st.heads).toBe(8);
    expect(st.drawCalls).toBeGreaterThan(0);
    expect(st.drawCalls).toBeLessThan(150);
    expect(st.audio).toBe(true);
    expect(st.theme).not.toBeNull();
    expect(errors).toEqual([]);
  });

  test('menu : aperçu 3D du pilote et panneau Son (M) persisté', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 20_000 });
    await openFeatureByKeys(page, 'race');
    await expect(page.locator('canvas.char-preview')).toBeVisible();
    await page.keyboard.press('KeyM');
    await expect(page.locator('.audio-settings:not(.graphics-settings)')).toBeVisible();
    await page.keyboard.press('Enter'); // ligne « Muet »
    await expect.poll(() => page.evaluate(() => window.__game!.audio.isMuted)).toBe(true);
    const saved = await page.evaluate(() => localStorage.getItem('elysee-kart.audio'));
    expect(saved).toContain('"muted":true');
    await page.keyboard.press('Escape');
    await expect(page.locator('.audio-settings:not(.graphics-settings)')).toBeHidden();
    // l'écran pilote est toujours là (Échap a fermé le panneau, pas le menu)
    await expect(page.locator('.char-card')).toHaveCount(16);
    expect(errors).toEqual([]);
  });
});
