/** Musiques des fêtes : le bon thème démarre, se fait plus présent devant la formation (s'il y en a une), et se tait à volume nul. */
import { test, expect } from '@playwright/test';

for (const [trackId, variant] of [['lille', 'braderie'], ['hambourg', 'hafenfest'], ['monistrol', 'conscrits'], ['monistrol', 'burle'], ['stade', 'concert'], ['musee', 'vernissage'], ['venise', 'acqua'], ['caventou', 'ecole'], ['stadtpark', 'oldtimer']] as const) {
  test(`musique ${trackId}:${variant}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?nosw');
    await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });
    await page.keyboard.press('Shift'); // geste utilisateur : débloque l'audio
    const r = await page.evaluate(async ([id, v]) => {
      const g = window.__game!;
      const a = g.game.audio;
      const wait = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
      await a.unlock();
      g.startRace({ trackId: id, variant: v as 'braderie', skipCountdown: true });
      const m = (a as unknown as { musicPlayer: { target: { budget: { active: number; acquire(n?: number): boolean } }; background: number; isArmed: boolean } }).musicPlayer;
      for (let i = 0; i < 100 && (m.isArmed || !m.target.budget.active); i++) await wait(100);
      // Bord de route le plus proche de la formation.
      const o = g.track.orchestra;
      let t = 0;
      let best = Infinity;
      for (let i = 0; o && i < 1000; i++) {
        const d = g.track.centerline.getPointAt(i / 1000).distanceTo(o.position);
        if (d < best) [best, t] = [d, i / 1000];
      }
      const at = (u: number): void => {
        const p = g.track.centerline.getPointAt(((u % 1) + 1) % 1);
        g.kart.reset(g.kart.position.clone().copy(p), 0);
      };
      at(t);
      let most = 0;
      for (let i = 0; i < 20; i++) {
        await wait(50);
        most = Math.max(most, m.target.budget.active);
      }
      const near = m.background;
      at(t + 0.5);
      await wait(400);
      const far = m.background;
      a.setMusicVolume(0);
      // Aucune note demandée tant que le volume est à zéro.
      const budget = m.target.budget;
      const acquire = budget.acquire.bind(budget);
      let asked = 0;
      budget.acquire = (n) => (asked++, acquire(n));
      await wait(1500);
      const muted = asked;
      a.setMusicVolume(0.7);
      await wait(1000);
      return { state: a.context?.state, theme: a.theme, best, near, far, most, muted, back: asked > muted, band: !!o };
    }, [trackId, variant] as const);
    console.log(`[musique ${variant}]`, JSON.stringify(r));
    expect(r).toMatchObject({ state: 'running', theme: variant, far: 1, muted: 0, back: true });
    expect(r.band).toBe(!['burle', 'ecole', 'oldtimer'].includes(variant));
    if (r.band) expect(r.near).toBeGreaterThan(1.2);
    else expect(r.near).toBe(1);
    expect(r.most).toBeGreaterThan(0);
    expect(r.most).toBeLessThanOrEqual(16);
    expect(errors).toEqual([]);
  });
}
