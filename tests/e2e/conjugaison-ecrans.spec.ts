/**
 * Mode Conjugaison à l'écran (docs/mode-conjugaison.md §12, tests 13 à 16) : menu au clavier et à la souris, circuits
 * grisés, bandeau lisible sans rien recouvrir, gris et daltonisme, bilan, record à part, coût d'une question.
 */
import { test, expect, type Page } from '@playwright/test';
import { openFeature, openFeatureByKeys } from './helpers/menu';

const KEY = 'elysee-kart.conjugaison';
const errorsOf = (page: Page): string[] => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
};
const ready = (page: Page): Promise<unknown> => page.waitForFunction(() => !!window.__game && window.__game.stats.fps > 0, null, { timeout: 60_000 });

/** Réponses et phrases les plus longues de chaque niveau (relevées sur 4 500 tirages). */
const LONGEST: Record<string, { label: string; sentence?: string; instruction?: string; answers: string[]; full: string }[]> = {
  ce2: [{ label: 'Regarder · passé composé · nous', answers: ['avons regarder', 'avons regardé'], full: 'nous avons regardé' }],
  cm: [
    { label: 'Connaître · conditionnel présent · elles', answers: ['connaîtrais', 'connaîtraient', 'connaîtrait'], full: 'elles réfléchiraient' },
    { label: 'Applaudir · passé composé · nous', answers: ['avons applaudir', 'avez applaudi', 'avons applaudi'], full: 'nous avons applaudi' },
  ],
  college: [
    { label: 'x', sentence: 'Il faut que nous ___ un compromis avant midi.', instruction: '(trouver, subjonctif présent)', answers: ['trouvions', 'trouverons', 'trouvons'], full: 'que nous applaudissions' },
    { label: 'Commencer · plus-que-parfait · ils', answers: ['avaient commencé', 'avaient commencer', 'avais commencé'], full: 'ils avaient commencé' },
  ],
  academie: [{ label: 'Accueillir · conditionnel passé · tu', answers: ['auraient accueilli', 'aurait accueilli', 'aurais accueilli'], full: "qu'elles convainquissent" }],
};

const SIZES = [
  { w: 1280, h: 720, mobile: 0, part: 0.22 },
  { w: 844, h: 390, mobile: 1, part: 0.22 },
  { w: 667, h: 375, mobile: 1, part: 0.22 },
  { w: 568, h: 320, mobile: 1, part: 0.27 },
];

/** Hauteur du bandeau, textes coupés, éléments recouverts. */
const layout = (page: Page): Promise<{ part: number; bad: string[] }> =>
  page.evaluate(() => {
    const bad: string[] = [];
    const banner = document.querySelector('.cj-banner') as HTMLElement;
    const r = banner.getBoundingClientRect();
    if (r.left < 0 || r.right > innerWidth || r.top < 0) bad.push('hors écran');
    for (const e of banner.querySelectorAll<HTMLElement>('.cj-question, .cj-note:not(.hidden), .cj-answer:not(.hidden) .cj-text')) {
      const box = (e.closest('.cj-face') ?? banner).getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(e);
      const t = range.getBoundingClientRect();
      if (t.left < box.left || t.right > box.right || t.bottom > box.bottom + 1 || t.top < box.top - 1) bad.push(`coupé : ${e.textContent}`);
    }
    const others = '.hud-lapnum, .hud-laptime, .hud-pos-num, .cj-score:not(.hidden), .hud-speed-num, .hud-lights:not(.hidden), .hud-minimap, .mk-btn, .mk-top, .mute-btn';
    for (const e of document.querySelectorAll<HTMLElement>(others)) {
      const b = e.getBoundingClientRect();
      if (b.width === 0 || getComputedStyle(e).visibility === 'hidden') continue;
      if (b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom - 1 && b.bottom > r.top + 1) bad.push(`recouvre ${e.className}`);
    }
    return { part: r.height / innerHeight, bad };
  });

for (const s of SIZES)
  test(`bandeau lisible en ${s.w}×${s.h}, réponses les plus longues`, async ({ browser }) => {
    test.setTimeout(150_000);
    const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, hasTouch: s.mobile === 1 });
    const page = await ctx.newPage();
    const errors = errorsOf(page);
    for (const [level, list] of Object.entries(LONGEST)) {
      await page.goto(`/?mobile=${s.mobile}&nosw=1&conjugaison=${level}&circuit=hambourg`);
      await ready(page);
      await expect(page.locator('.hud-lights')).toBeVisible({ timeout: 10_000 });
      expect((await layout(page)).bad, `${level}, feux`).toEqual([]);
      if (s.mobile) for (const b of ['.mk-item', '.mk-sig']) await expect(page.locator(b)).toBeHidden();
      for (const q of list)
        for (const retry of [false, true])
          for (const result of [null, 'ok', 'ko'] as const) {
            await page.evaluate(
              ({ q, result, retry }) => {
                const m = window.__game!.conjugaison as any;
                const x = { ...m.question, ...q, retry, sentence: q.sentence, instruction: q.instruction, correctLane: 1, answers: q.answers.map((text: string, i: number) => ({ text, correct: i === 1, hint: '' })) };
                m.question = x;
                m.visible = true;
                m.last = result ? { question: x, outcome: result, lane: result === 'ok' ? 1 : 0, streak: 3, boost: 1, gate: 0, time: 0, lap: 1 } : null;
                m.messageTime = result ? 1e6 : 0;
              },
              { q, result, retry },
            );
            await expect(page.locator('.cj-banner')).toHaveAttribute('data-result', result ?? '');
            await expect(page.locator('.cj-answer .cj-text').first()).toHaveText(q.answers[0]);
            const l = await layout(page);
            expect(l.bad, `${level} ${q.answers[0]} ${result} ${retry}`).toEqual([]);
            expect(l.part, `${level} ${q.answers[0]} ${result} ${retry}`).toBeLessThanOrEqual(s.part);
          }
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });

/** Descend jusqu'à la ligne `row` ; chaque appui est traité à l'image suivante. */
async function down(page: Page, row: string): Promise<void> {
  for (let i = 0; i < 6 && !(await page.locator(`${row}.row-active`).count()); i++) {
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(150);
  }
  await expect(page.locator(row)).toHaveClass(/row-active/);
}

test('menu au clavier : CE2 et 50cc d’abord, vitesse conseillée, circuits grisés, réglages à part', async ({ page }) => {
  test.setTimeout(150_000);
  const errors = errorsOf(page);
  await page.goto('/?mobile=0&nosw=1');
  await ready(page);
  await openFeatureByKeys(page, 'conjugaison');
  await expect(page.locator('.char-box h2')).toHaveText('Conjugaison : choisis ton pilote');
  await page.keyboard.press('Enter');
  const screen = page.locator('.menu-box.conj-menu');
  await expect(screen.locator('h2')).toHaveText('Conjugaison : choisis ton circuit et ton niveau');
  await expect(page.locator('.level-btn.selected')).toHaveText('CE2');
  await expect(page.locator('.diff-card.selected .dc-tag')).toHaveText('50cc');
  const over = await screen.evaluate((e) => [e.scrollHeight - e.clientHeight, e.parentElement!.scrollHeight - e.parentElement!.clientHeight, Math.max(0, e.querySelector('.go-btn')!.getBoundingClientRect().bottom - innerHeight)]);
  expect(Math.max(...over), over.join()).toBeLessThanOrEqual(1);

  // Circuit trop court : raison écrite, pas de départ.
  const short = page.locator('.track-card.short');
  await expect(short.first()).toContainText('Trop court pour les questions');
  await short.first().click();
  await expect(screen.locator('.go-btn')).toBeDisabled();
  await expect(page.locator('.conj-note')).toContainText('Choisis-en un autre');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => window.__game!.game.menus.screen)).toBe('track');
  await page.locator('.track-card', { hasText: 'Hafen Grand Prix' }).click(); // cliquer une ville ne lance rien
  expect(await page.evaluate(() => window.__game!.game.menus.screen)).toBe('track');

  // Circuit → variante → niveau : la vitesse conseillée suit, puis se change.
  await down(page, '.conj-row');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.level-btn.selected')).toHaveText('CM1-CM2');
  await expect(page.locator('.diff-card.selected .dc-tag')).toHaveText('100cc');
  await page.keyboard.press('ArrowLeft');
  await down(page, '.diff-levels');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.conj-note')).toHaveText('Plus vite, c’est moins de temps pour lire.');
  const kept = await page.evaluate((k) => [JSON.parse(localStorage.getItem(k)!), localStorage.getItem('elysee-kart.difficulty')], KEY);
  expect(kept[0]).toMatchObject({ level: 'ce2', difficulty: '100cc' });
  expect(kept[1]).not.toBe('100cc');

  await page.keyboard.press('Escape');
  await expect(page.locator('.char-box')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.conj-btn')).toBeVisible();
  await openFeature(page, 'race');
  await expect(page.locator('.char-box h2')).toHaveText('Choisis ton pilote');
  await page.keyboard.press('Enter');
  await expect(page.locator('.track-card.short')).toHaveCount(0);
  await expect(page.locator('.diff-card.selected .dc-tag')).toHaveText('150cc');
  await expect(page.locator('.conj-row')).toBeHidden();
  expect(errors).toEqual([]);
});

/** Juge `n` questions (les fautes sont celles des rangs `wrong`), puis fait arriver tout le monde. */
const finish = (page: Page, n: number, wrong: number[]): Promise<void> =>
  page.evaluate(
    ({ n, wrong }) => {
      const race = window.__game!.race as any;
      const m = race.conjugaison;
      for (let i = 0; i < n; i++) {
        m.prepare();
        const q = m.question;
        m.answer(race.karts[0], wrong.includes(i) ? 1 - q.correctLane : q.correctLane, i);
      }
      race.onEvent?.({ type: 'finish', racerId: 0 });
      for (const r of race.racers) {
        r.finished = true;
        r.finishTime = 60 + r.id;
      }
      race.phase = 'finished';
    },
    { n, wrong },
  );

test('bilan : score, fautes corrigées avec leur aide, record du niveau à part, « Changer de niveau »', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = errorsOf(page);
  await page.goto('/?mobile=0&nosw=1&conjugaison=ce2&circuit=hambourg');
  await ready(page);
  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 30_000 });
  const before = await page.evaluate((k) => Object.fromEntries(Object.entries({ ...localStorage }).filter(([x]) => x !== k)), KEY);
  await finish(page, 9, [2, 5]);
  const box = page.locator('.results-box.conj');
  await expect(box).toBeVisible({ timeout: 15_000 });
  await expect(box.locator('.cj-total')).toContainText('7 bonnes réponses sur 9');
  await expect(box.locator('.cj-total')).toContainText('Meilleure série : 3');
  await expect(box.locator('.cj-mention')).toHaveText('Adopté après quelques corrections.');
  const lines = box.locator('.cj-review li');
  expect(await lines.count()).toBeGreaterThan(0);
  for (const l of await lines.all()) await expect(l).toHaveText(/✗.+→ ✓ .+\S/);
  await expect(box.locator('.menu-btn:visible')).toHaveText(['Rejouer', 'Changer de niveau', 'Menu']);
  const after = await page.evaluate((k) => Object.fromEntries(Object.entries({ ...localStorage }).filter(([x]) => x !== k)), KEY);
  delete after['elysee-kart.feedback.prompt']; // compte des courses finies, sans rapport avec le mode
  delete before['elysee-kart.feedback.prompt'];
  expect(after).toEqual(before);
  await expect(box.getByTestId('conj-record')).toContainText('Nouveau record de conjugaison !');
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).records, KEY)).toEqual({ ce2: { pct: 77, streak: 3 } });
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(1100); // écran de fin : rien ne se valide tout de suite
  await page.keyboard.press('Enter');
  await expect(page.locator('.conj-row')).toBeVisible();
  await expect(page.locator('.conj-row')).toHaveClass(/row-active/);
  expect(errors).toEqual([]);
});

test('gris et daltonisme : voies et résultats se distinguent sans la couleur ; effets réduits', async ({ page }) => {
  await page.goto('/?mobile=0&nosw=1&conjugaison=cm&circuit=hambourg');
  await ready(page);
  const shapes = await page.locator('.cj-answer .cj-shape').evaluateAll((l) => l.map((e) => e.innerHTML));
  expect(new Set(shapes).size).toBe(3);
  const colors = await page.locator('.cj-answer:not(.here) .cj-face').evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundColor));
  expect(new Set(colors).size).toBe(1); // aucune voie n'a sa couleur : pas d'indice
  await page.evaluate(() => {
    const m = window.__game!.conjugaison as any;
    m.last = { question: m.question, outcome: 'ko', lane: (m.question.correctLane + 1) % 3, streak: 0, boost: 0, gate: 0, time: 0, lap: 1 };
    m.messageTime = 1e6;
  });
  await expect(page.locator('.cj-banner')).toHaveAttribute('data-result', 'ko');
  const marks = await page.evaluate(() => ['right', 'wrong'].map((c) => {
    const e = document.querySelector(`.cj-answer.${c}`)!;
    return [getComputedStyle(e.querySelector('.cj-text')!, '::before').content, getComputedStyle(e.querySelector('.cj-face')!).borderStyle];
  }));
  expect(marks).toEqual([['"✓ "', 'solid'], ['"✗ "', 'dashed']]);
  // Rien ne clignote ni ne tourne en boucle dans le bandeau.
  expect(await page.locator('.cj-banner').evaluate((e) => e.getAnimations({ subtree: true }).length)).toBe(0);
});

test('Paris : appels de dessin et coût d’un changement de question (test 15)', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?mobile=0&nosw=1&conjugaison=academie&circuit=paris');
  await ready(page);
  await page.waitForFunction(() => window.__game!.race.phase === 'racing', null, { timeout: 40_000 });
  await page.waitForTimeout(1500);
  const res = await page.evaluate(async () => {
    const m = window.__game!.conjugaison as any;
    const frame = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));
    const change: number[] = [];
    const calm: number[] = [];
    let calls = 0;
    for (let i = 0; i < 15; i++) {
      let t = await frame();
      for (let k = 0; k < 20; k++) {
        const n = await frame();
        calm.push(n - t);
        t = n;
      }
      m.question = null;
      m.prepare();
      m.visible = true;
      m.messageTime = 0;
      for (let k = 0; k < 4; k++) {
        const n = await frame();
        change.push(n - t);
        t = n;
      }
      calls = Math.max(calls, window.__game!.stats.drawCalls);
    }
    const sum = (l: number[]): { max: number; median: number; late: string } => ({ max: Math.round(Math.max(...l) * 10) / 10, median: Math.round([...l].sort((a, b) => a - b)[l.length >> 1] * 10) / 10, late: `${l.filter((x) => x > 25).length}/${l.length}` });
    return { calls, change: sum(change), calm: sum(calm) };
  });
  test.info().annotations.push({ type: 'mesure', description: JSON.stringify(res) });
  console.log(`test 15 : ${JSON.stringify(res)}`);
  expect(res.calls).toBeLessThan(150);
  expect(res.change.max).toBeLessThan(34); // deux rafraîchissements d'un écran à 60 Hz
});

test('nouveau joueur : la Conjugaison ne s’ouvre pas sur un circuit grisé', async ({ page }) => {
  const errors = errorsOf(page);
  await page.goto('/?mobile=0&nosw=1&firstrun=1');
  await ready(page);
  await openFeature(page, 'conjugaison');
  await page.locator('.char-card[data-char=attal]').click();
  await expect(page.locator('.track-list')).toBeVisible();
  await expect(page.locator('.track-card.selected')).not.toHaveClass(/short/);
  await expect(page.locator('.overlay.menu:not(.hidden) .go-btn')).toBeEnabled();
  expect(errors).toEqual([]);
});
