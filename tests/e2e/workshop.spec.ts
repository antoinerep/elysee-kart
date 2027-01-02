/**
 * Atelier (src/ui/Workshop.ts, src/custom) : créer un pilote perso (souris + clavier), l'enregistrer, recharger la
 * page, le retrouver à l'écran pilote, faire une course solo sans erreur ; code de partage ; l'Atelier tient en
 * 1280×720 et en paysage mobile. Captures dans docs/screenshots/ (atelier + 3 créations).
 */
import { test, expect, type Page } from '@playwright/test';
import { driverCard, openFeature, openFeatureByKeys } from './helpers/menu';

async function load(page: Page, query = '?mobile=0&nosw=1'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/' + query);
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  return errors;
}

test('créer, enregistrer, recharger, choisir son pilote perso et courir', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await load(page);
  // Titre → « Atelier » (petit bouton de la rangée des modes)
  await openFeature(page, 'workshop');
  const ws = page.locator('.overlay.workshop');
  await expect(ws).toBeVisible();
  expect(await page.evaluate(() => window.__game!.workshop.open)).toBe(true);
  // Nom : filtré (mot interdit refusé à l'enregistrement), puis un nom correct
  const name = page.getByTestId('ws-name');
  await name.fill('Gros connard');
  await page.getByTestId('ws-save').click();
  await expect(page.locator('.ws-msg')).toContainText('pas autorisé');
  await name.fill('Capitaine Quiche');
  await name.press('Enter');
  // Souris : chapeau suivant ; clavier : ligne suivante + valeur
  await page.locator('.ws-field[data-field="hat"] .ws-arrow').last().click();
  const hat = await page.evaluate(() => window.__game!.workshop.draft.hat);
  await page.locator('.ws-field[data-field="hat"] .ws-arrow').last().click();
  expect(await page.evaluate(() => window.__game!.workshop.draft.hat)).not.toBe(hat);
  const before = await page.evaluate(() => JSON.stringify(window.__game!.workshop.draft));
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  // Les actions clavier sont traitées à la frame suivante (boucle du jeu).
  await expect.poll(() => page.evaluate(() => JSON.stringify(window.__game!.workshop.draft))).not.toBe(before);
  expect(await page.evaluate(() => window.__game!.workshop.focus)).toBeGreaterThan(3);
  // Onglet Kart : châssis « Péniche », numéro 42
  await page.locator('.ws-tab[data-tab="kart"]').click();
  await page.evaluate(() => window.__game!.workshop.set({ chassis: 4, decal: 1, decalNumber: 42 }));
  await expect(page.locator('.ws-field[data-field="chassis"] .ws-value')).toHaveText('Péniche');
  // Stats : gabarit lourd
  await page.locator('.ws-tab[data-tab="stats"]').click();
  await page.locator('.ws-preset[data-preset="lourd"]').click();
  expect(await page.evaluate(() => window.__game!.workshop.draft.stats)).toEqual({ speed: 4, acceleration: 2, handling: 2, weight: 4 });
  await page.getByTestId('ws-save').click();
  await expect(page.locator('.ws-msg.ok')).toContainText('Capitaine Quiche');
  const id = await page.evaluate(() => window.__game!.workshop.draft.id);
  expect(id).toMatch(/^perso-[0-9a-f]{8}$/);
  await page.getByTestId('ws-done').click();
  await expect(ws).toBeHidden();
  await expect(page.locator('.overlay.title')).toBeVisible();

  // Rechargement : le pilote est toujours là
  await page.reload();
  await page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__game!.workshop.characters)).toEqual([{ id, name: 'Capitaine Quiche', custom: true }]);
  await openFeatureByKeys(page, 'race');
  await expect(page.locator('.char-card')).toHaveCount(45);
  const card = page.getByTestId('perso-card');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('Capitaine Quiche');
  for (const tab of ['candidats', 'presidents', 'figures', 'monde', 'az']) {
    await page.locator(`.char-box [data-tab=${tab}]`).click();
    await expect(card, tab).toBeVisible(); // pilotes de l'Atelier : au bout de chaque onglet
  }
  await card.click(); // sélectionne + valide → écran circuit
  await expect(page.locator('.track-card').first()).toBeVisible();
  expect(await page.evaluate(() => window.__game!.game.menus.selection.characterId)).toBe(id);
  await page.getByRole('button', { name: 'Lancer la course' }).click();
  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 15_000 });
  const st = await page.evaluate(() => {
    const g = window.__game!;
    const me = g.racers[0].character;
    return { id: me.id, name: me.name, custom: me.custom, bots: g.racers.slice(1).filter((r) => r.character.custom).length, n: g.racers.length };
  });
  expect(st).toEqual({ id, name: 'Capitaine Quiche', custom: true, bots: 0, n: 8 });
  await page.evaluate(() => window.__game!.setVirtualInput({ throttle: 1 }));
  await page.waitForTimeout(3000);
  const run = await page.evaluate(() => ({ speed: window.__game!.kart.speed, dc: window.__game!.stats.drawCalls }));
  expect(run.speed).toBeGreaterThan(5);
  expect(run.dc).toBeLessThan(150);
  await page.screenshot({ path: 'test-results/workshop-race.png' });
  expect(errors, errors.join('\n')).toEqual([]);
});

test('code de partage : compact, import dans un autre navigateur', async ({ page, browser }) => {
  const errors = await load(page);
  await page.evaluate(() => window.__game!.workshop.show(null));
  await page.evaluate(() => window.__game!.workshop.set({ name: 'Mamie Brioche', hairStyle: 9, hat: 5, chassis: 2, signature: 3 }));
  const code = await page.evaluate(() => window.__game!.workshop.code());
  expect(code.length).toBeLessThan(100);
  expect(await page.evaluate(() => window.__game!.workshop.bytes())).toBeLessThanOrEqual(48);
  await page.locator('.ws-tab[data-tab="partage"]').click();
  await expect(page.getByTestId('ws-export-code')).toHaveValue(code);

  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  const errors2 = await load(p2);
  await p2.evaluate(() => window.__game!.workshop.show(null));
  await p2.locator('.ws-tab[data-tab="partage"]').click();
  await p2.getByTestId('ws-import-code').fill('EK1.nimportequoi');
  await p2.getByTestId('ws-import-go').click();
  await expect(p2.locator('.ws-msg.error')).toBeVisible();
  await p2.getByTestId('ws-import-code').fill(code);
  await p2.getByTestId('ws-import-go').click();
  await expect(p2.locator('.ws-msg.ok')).toContainText('Mamie Brioche');
  const d = await p2.evaluate(() => window.__game!.workshop.draft);
  expect(d).toMatchObject({ name: 'Mamie Brioche', hairStyle: 9, hat: 5, chassis: 2, signature: 3 });
  expect(errors.concat(errors2)).toEqual([]);
  await ctx2.close();
});

for (const s of [
  { w: 1280, h: 720, q: '?mobile=0&nosw=1' },
  { w: 844, h: 390, q: '?mobile=1&nosw=1' },
  { w: 667, h: 375, q: '?mobile=1&nosw=1' },
]) {
  test(`l'Atelier tient en ${s.w}×${s.h} (onglets, boutons, au doigt)`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: s.w < 1000 });
    const page = await ctx.newPage();
    const errors = await load(page, s.q);
    await page.evaluate(() => window.__game!.workshop.show(null));
    for (const tab of ['pilote', 'kart', 'stats', 'partage']) {
      await page.locator(`.ws-tab[data-tab="${tab}"]`).click();
      const r = await page.evaluate(() => {
        const box = document.querySelector('.ws-box') as HTMLElement;
        const cut: string[] = [];
        for (const b of document.querySelectorAll<HTMLElement>('.workshop .ws-head button, .workshop .ws-tabs button, .workshop .ws-stage-btns button, .workshop .ws-actions button')) {
          const q = b.getBoundingClientRect();
          if (q.width === 0) continue;
          if (q.top < -0.5 || q.bottom > innerHeight + 0.5 || q.left < -0.5 || q.right > innerWidth + 0.5) cut.push((b.textContent ?? '').trim());
        }
        const small = [...document.querySelectorAll<HTMLElement>('.workshop button')]
          .filter((b) => b.offsetWidth > 0 && (b.offsetHeight < 44 || b.offsetWidth < 44))
          .map((b) => b.textContent);
        const pv = (document.querySelector('.ws-preview') as HTMLElement).getBoundingClientRect();
        return { overflow: box.scrollHeight > box.clientHeight + 1, cut, small, preview: pv.width > 100 && pv.height > 80 };
      });
      expect(r.overflow, tab).toBe(false);
      expect(r.cut, tab).toEqual([]);
      expect(r.preview, tab).toBe(true);
      if (s.w < 1000) expect(r.small, tab).toEqual([]);
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });
}

test('captures : atelier et 3 créations', async ({ page }) => {
  test.setTimeout(120_000);
  await load(page);
  await page.evaluate(() => window.__game!.workshop.show(null));
  const base = { brows: 0, eyes: 1, eyeColor: 0, nose: 1, mouth: 0, facialHair: 0, glasses: 0, hat: 0, accessory: 0, voice: 1, signature: 0 };
  const looks = [
    { file: 'atelier', yaw: 0.55, p: { ...base, name: 'Capitaine Quiche', faceShape: 0, skin: 1, hairStyle: 1, hairColor: 3, eyeColor: 3, mouth: 2, facialHair: 2, glasses: 1, hat: 4, outfit: 3, outfitColor1: 8, outfitColor2: 0, accessory: 2, chassis: 1, kartColor1: 7, kartColor2: 2, wheels: 2, spoiler: 0, exhaust: 0, decal: 1, decalNumber: 42, pennant: 1 } },
    { file: 'atelier-creation-1', yaw: 0.45, p: { ...base, name: 'Mamie Brioche', faceShape: 4, skin: 6, hairStyle: 9, hairColor: 6, eyes: 3, eyeColor: 1, mouth: 1, glasses: 2, outfit: 4, outfitColor1: 10, outfitColor2: 13, accessory: 3, chassis: 2, kartColor1: 1, kartColor2: 13, wheels: 1, spoiler: 3, exhaust: 2, decal: 6, decalNumber: 0, pennant: 4 } },
    { file: 'atelier-creation-2', yaw: 0.7, p: { ...base, name: 'Baron Paprika', faceShape: 3, skin: 3, hairStyle: 4, hairColor: 5, brows: 2, eyes: 2, eyeColor: 4, nose: 3, mouth: 5, facialHair: 4, hat: 5, outfit: 0, outfitColor1: 15, outfitColor2: 11, accessory: 5, chassis: 4, kartColor1: 8, kartColor2: 13, wheels: 2, spoiler: 0, exhaust: 3, decal: 5, decalNumber: 0, pennant: 3 } },
    { file: 'atelier-creation-3', yaw: -0.5, p: { ...base, name: 'Kid Turbo', faceShape: 1, skin: 4, hairStyle: 2, hairColor: 7, brows: 3, eyes: 0, eyeColor: 3, mouth: 2, glasses: 4, hat: 3, outfit: 1, outfitColor1: 3, outfitColor2: 15, accessory: 1, chassis: 5, kartColor1: 3, kartColor2: 15, wheels: 1, spoiler: 2, exhaust: 1, decal: 3, decalNumber: 0, pennant: 0 } },
  ];
  for (const l of looks) {
    await page.evaluate((p) => window.__game!.workshop.set(p), l.p);
    await page.evaluate((y) => window.__game!.game.workshop.setPreviewYaw(y), l.yaw);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `docs/screenshots/${l.file}.png` });
  }
});
