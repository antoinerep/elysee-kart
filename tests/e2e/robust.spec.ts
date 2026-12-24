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

test('affichage 3D rendu : visages et étiquettes, jetés après l’envoi, sont repeints', async ({ page }) => {
  const errors = await load(page);
  await page.evaluate(() => window.__game!.startRace({ trackId: 'rome', skipCountdown: true }));
  await page.waitForTimeout(2500); // des rangs ont changé : leurs étiquettes sont repeintes une à une, sans la feuille
  await page.evaluate(() => (window.__game!.game as any).setPaused(true));
  await page.waitForTimeout(400);
  /** Le kart 2 vu de face, de près : tête et étiquette seules (décor et foule masqués). Octets gardés par les deux feuilles. */
  const image = (): Promise<{ pixels: number[]; kept: number }> =>
    page.evaluate(() => {
      const g = window.__game!.game as any;
      const gl = g.renderer.getContext() as WebGL2RenderingContext;
      const cam = g.split.rigs[0].camera.clone();
      const root = g.models[2].root;
      const ahead = root.position.clone().set(0, 0, 1).applyQuaternion(root.quaternion);
      cam.position.copy(root.position).addScaledVector(ahead, 3);
      cam.position.y += 1.6;
      cam.lookAt(root.position.x, root.position.y + 1.6, root.position.z);
      cam.updateMatrixWorld(true);
      g.track.root.visible = false;
      g.renderer.render(g.scene, cam);
      const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
      const p = new Uint8Array((w / 2) * (h / 2) * 4);
      gl.readPixels(w / 4, h / 4, w / 2, h / 2, gl.RGBA, gl.UNSIGNED_BYTE, p);
      g.track.root.visible = true;
      const sheets = ['kart-faces', 'kart-tags'].map((n) => g.scene.getObjectByName(n).material.map.image);
      return { pixels: Array.from(p.filter((_, i) => i % 4 < 3)), kept: sheets.reduce((n, c) => n + c.width * c.height * 4, 0) };
    });
  await image(); // premier rendu de près
  const before = await image();
  expect(before.kept).toBe(0);
  await page.evaluate(() => {
    const ext = (window.__game!.game as any).renderer.getContext().getExtension('WEBGL_lose_context');
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 300);
  });
  await expect(page.locator('[data-testid=gl-lost]')).toBeVisible();
  await expect(page.locator('[data-testid=gl-lost]')).toHaveCount(0);
  await page.waitForTimeout(500);
  await image();
  const after = await image();
  expect(after.kept).toBe(0);
  const changed = before.pixels.filter((v, i) => Math.abs(v - after.pixels[i]) > 24).length / before.pixels.length;
  console.log('pixels changés', changed);
  expect(changed).toBeLessThan(0.002);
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
