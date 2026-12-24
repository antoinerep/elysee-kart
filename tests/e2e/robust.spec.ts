import { expect, test, type Page } from '@playwright/test';

async function load(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.waitForFunction(() => window.__game !== undefined, null, { timeout: 20_000 });
  return errors;
}

test('affichage 3D coupé en course : message, pause, puis tout repart', async ({ page }) => {
  const errors = await load(page);
  await page.evaluate(() => window.__game!.start());
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const gl = (window.__game!.game as unknown as { renderer: { getContext(): WebGL2RenderingContext } }).renderer.getContext();
    const ext = gl.getExtension('WEBGL_lose_context')!;
    (window as unknown as { __lost: WEBGL_lose_context }).__lost = ext;
    ext.loseContext();
  });
  await expect(page.locator('[data-testid=gl-lost]')).toBeVisible();
  const t0 = await page.evaluate(() => window.__game!.race.raceTime);
  await expect(page.locator('[data-testid=gl-lost] button')).toBeVisible({ timeout: 5000 });
  expect(await page.evaluate(() => window.__game!.race.raceTime)).toBeCloseTo(t0, 1);
  await page.evaluate(() => (window as unknown as { __lost: WEBGL_lose_context }).__lost.restoreContext());
  await expect(page.locator('[data-testid=gl-lost]')).toHaveCount(0);
  await expect(page.locator('.overlay.pause')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => window.__game!.race.raceTime)).toBeGreaterThan(t0);
  await page.screenshot({ path: 'test-results/robust-restored.png' });
  expect(errors).toEqual([]);
});

test('affichage 3D rendu : le décor dont la copie a été jetée revient à l’identique', async ({ page }) => {
  const errors = await load(page);
  await page.evaluate(() => window.__game!.startRace({ trackId: 'lyon', variant: 'night', skipCountdown: true, bots: 0 } as never));
  await page.waitForTimeout(1500);
  /** Image 3D seule, un pixel sur sept, et nombre de tampons jetés. */
  const image = (): Promise<{ pixels: number[]; dropped: number }> =>
    page.evaluate(() => {
      const g = window.__game!.game as any;
      const gl = g.renderer.getContext() as WebGL2RenderingContext;
      g.renderer.render(g.scene, g.split.rigs[0].camera);
      const p = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, p);
      const dropped = g.trackCopies.get(g.track).list.buffers.filter((b: { array: ArrayLike<number> }) => b.array.length === 0).length;
      return { pixels: Array.from(p.filter((_, i) => i % 28 < 3)), dropped };
    });
  await page.evaluate(() => (window.__game!.game as any).setPaused(true));
  await page.waitForTimeout(400);
  const before = await image();
  expect(before.dropped).toBeGreaterThan(10);
  await page.evaluate(() => {
    const ext = (window.__game!.game as any).renderer.getContext().getExtension('WEBGL_lose_context');
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 300);
  });
  await expect(page.locator('[data-testid=gl-lost]')).toBeVisible();
  await expect(page.locator('[data-testid=gl-lost]')).toHaveCount(0);
  await page.waitForTimeout(500);
  const after = await image();
  expect(after.dropped).toBeGreaterThan(10); // jetés de nouveau après le renvoi
  const gap = before.pixels.reduce((n, v, i) => n + Math.abs(v - after.pixels[i]), 0) / before.pixels.length;
  expect(gap).toBeLessThan(0.5);
  expect(errors).toEqual([]);
});

test('course en cours : marque posée, effacée par une sortie normale', async ({ page }) => {
  await load(page);
  await page.evaluate(() => window.__game!.start());
  await page.waitForFunction(() => localStorage.getItem('elysee-kart.run') !== null, null, { timeout: 8000 });
  await page.evaluate(() => window.addEventListener('pagehide', () => sessionStorage.setItem('left', String(localStorage.getItem('elysee-kart.run')))));
  await page.reload();
  expect(await page.evaluate(() => sessionStorage.getItem('left'))).toBe('null');
});
