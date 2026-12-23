/**
 * E2E retours des joueurs (docs/FEEDBACK.md), SANS réseau réel : les relais Nostr sont simulés par
 * `routeWebSocket` (mini-relais en mémoire partagé par les 6 URL), le dépôt GitHub (archive, masquage,
 * remerciements) par `route`. Parcours : titre → « Donner son avis » → envoi (PoW réelle en worker) → la page
 * `feedback.html` affiche le retour groupé avec l'archive, applique les remerciements, accepte un « +1 ».
 */
import { test, expect, type BrowserContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openFeature } from './helpers/menu';

type Ev = { id: string; kind: number; tags: string[][] } & Record<string, unknown>;
type Filter = { kinds?: number[]; '#t'?: string[] };

const FIXTURES = readFileSync(new URL('../unit/fixtures/feedback-events.jsonl', import.meta.url), 'utf8');
const HIDDEN_ID = (FIXTURES.split('\n').filter(Boolean).map((l) => JSON.parse(l) as { _label: string; id: string }).find((e) => e._label === 'E') ?? { id: '' }).id;
const KEYS = JSON.parse(readFileSync(new URL('../unit/fixtures/feedback-keys.json', import.meta.url), 'utf8')) as Record<string, string>;

function matches(f: Filter, e: Ev): boolean {
  if (f.kinds && !f.kinds.includes(e.kind)) return false;
  if (f['#t'] && !e.tags.some((t) => t[0] === 't' && f['#t']!.includes(t[1]))) return false;
  return true;
}

/** Mini-relais Nostr en mémoire (NIP-01 : EVENT / REQ / CLOSE → OK / EVENT / EOSE). */
async function mockNostr(ctx: BrowserContext): Promise<Ev[]> {
  const events: Ev[] = [];
  const subs: { send: (s: string) => void; id: string; filters: Filter[] }[] = [];
  await ctx.routeWebSocket(/^wss:\/\//, (ws) => {
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw)) as unknown[];
      if (m[0] === 'EVENT') {
        const e = m[1] as Ev;
        const fresh = !events.some((x) => x.id === e.id);
        if (fresh) events.push(e);
        ws.send(JSON.stringify(['OK', e.id, true, fresh ? '' : 'duplicate:']));
        if (fresh) for (const s of subs) if (s.filters.some((f) => matches(f, e))) s.send(JSON.stringify(['EVENT', s.id, e]));
      } else if (m[0] === 'REQ') {
        const id = m[1] as string;
        const filters = m.slice(2) as Filter[];
        for (const e of events) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(['EVENT', id, e]));
        ws.send(JSON.stringify(['EOSE', id]));
        subs.push({ send: (s) => ws.send(s), id, filters });
      } else if (m[0] === 'CLOSE') {
        const i = subs.findIndex((s) => s.id === m[1]);
        if (i >= 0) subs.splice(i, 1);
      }
    });
  });
  return events;
}

async function mockRepo(ctx: BrowserContext): Promise<void> {
  await ctx.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('/archive.jsonl')) return route.fulfill({ status: 200, contentType: 'text/plain', body: FIXTURES });
    if (url.endsWith('/credits.json'))
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ credits: [{ pubkey: KEYS.carol, nick: 'Carole', note: 'Idée retenue : Strasbourg' }] }) });
    if (url.endsWith('/hidden.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ids: [HIDDEN_ID], pubkeys: [] }) });
    return route.fulfill({ status: 404, body: '' });
  });
}

test('retour depuis le menu → publié (relais simulés) → visible et groupé dans feedback.html', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext();
  const relayEvents = await mockNostr(ctx);
  await mockRepo(ctx);

  const page = await ctx.newPage();
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30_000 });
  await expect(page.locator('.pause-feedback')).toHaveCount(1); // option de la pause
  await openFeature(page, 'feedback');
  const panel = page.locator('[data-testid=fb-panel]');
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await expect(panel.locator('[data-testid=fb-info]')).toContainText('ne pourra plus être modifié ni supprimé');

  // Contrôles : envoi refusé sans catégorie, le texte tapé n'atteint pas le jeu (M = panneau Son).
  await panel.locator('[data-testid=fb-nick]').fill('Testeuse e2e');
  await panel.locator('[data-testid=fb-text]').pressSequentially('Mmmh : ajouter un circuit à Bordeaux avec le miroir d’eau');
  await panel.locator('[data-testid=fb-send]').click();
  await expect(panel.locator('[data-testid=fb-status]')).toContainText('catégorie');
  expect(await page.evaluate(() => window.__game!.game.audioSettings.open)).toBe(false);

  await panel.locator('[data-testid=fb-cat-idea]').click();
  await panel.locator('[data-testid=fb-rate-4]').click();
  await panel.locator('[data-testid=fb-send]').click();
  await expect(panel.locator('[data-testid=fb-status]')).toContainText('publié sur 6/6 relais', { timeout: 60_000 });
  const dbg = await page.evaluate(() => window.__game!.feedback);
  expect(dbg.sentToday).toBe(1);
  expect(dbg.pubkey).toMatch(/^[0-9a-f]{64}$/);
  const mine = relayEvents.find((e) => e.id === dbg.lastEventId);
  expect(mine?.kind).toBe(1078);
  expect(String(mine?.content)).toContain('Bordeaux');
  expect(mine?.tags.some((t) => t[0] === 'nonce')).toBe(true);
  const tag = `Testeuse e2e#${dbg.pubkey!.slice(0, 4)}`;

  // Même texte une 2e fois : refusé localement (doublon).
  await panel.locator('[data-testid=fb-text]').fill('Mmmh : ajouter un circuit à Bordeaux avec le miroir d’eau !');
  await panel.locator('[data-testid=fb-send]').click();
  await expect(panel.locator('[data-testid=fb-status]')).toContainText('déjà envoyé');

  // Remerciements (credits.json du dépôt simulé)
  await panel.locator('[data-testid=fb-thanks-btn]').click();
  await expect(panel.locator('[data-testid=fb-credits]')).toContainText('Idée retenue : Strasbourg');
  // Échap : retour au formulaire puis fermeture ; le titre reste affiché, rien n'a été lancé.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  expect(await page.evaluate(() => [window.__game!.game.menus.screen, window.__game!.game.mode])).toEqual(['title', 'menu']);

  // Page publique
  const pub = await ctx.newPage();
  await pub.goto('/feedback.html');
  const groups = pub.locator('[data-testid=fp-groups]');
  const idea = groups.locator('section[data-cat=idea]');
  await expect(idea).toContainText('Bordeaux', { timeout: 20_000 });
  await expect(idea).toContainText(tag);
  await expect(idea).toContainText('★★★★☆');
  // Archive du dépôt : doublon Tour Eiffel regroupé sous « Bug » › Paris.
  const bug = groups.locator('section[data-cat=bug]');
  await expect(bug.locator('.fp-track[data-track=paris]')).toContainText('Aussi signalé par 1 autre');
  // Masquage (id du retour de Dave) et invalides absents ; limite 5/jour appliquée.
  await expect(groups).not.toContainText('fous rires');
  await expect(groups).not.toContainText('sixième');
  await expect(groups).not.toContainText('example.com');
  // Remerciements : badge ⭐ et contributeurs.
  const strasbourg = idea.locator('.fp-card', { hasText: 'Strasbourg' });
  await expect(strasbourg).toContainText('⭐');
  await expect(pub.locator('[data-testid=fp-contrib]')).toContainText(tag);
  // Filtre par pseudo
  await pub.locator('[data-testid=fp-who]').fill('testeuse');
  await expect(groups.locator('.fp-card')).toHaveCount(1);
  await pub.locator('[data-testid=fp-who]').fill('');
  // +1 (même identité que le jeu : même origine) sur la carte de Strasbourg : 2 → 3 soutiens.
  await expect(strasbourg.locator('.fp-plus')).toHaveText('+1 · 2');
  await strasbourg.locator('.fp-plus').click();
  await expect(idea.locator('.fp-card', { hasText: 'Strasbourg' }).locator('.fp-plus')).toHaveText('+1 · 3', { timeout: 30_000 });
  expect(relayEvents.filter((e) => e.kind === 7)).toHaveLength(1);
  await ctx.close();
});

test('pause → « Donner son avis » : les touches tapées ne reprennent pas la course ; proposition du tableau final 1 fois sur 5', async ({ browser }) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext();
  await mockNostr(ctx);
  await mockRepo(ctx);
  const page = await ctx.newPage();
  await page.goto('/');
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30_000 });
  await page.evaluate(() => window.__game!.start());
  await page.waitForFunction(() => window.__game!.game.mode === 'race', null, { timeout: 30_000 });
  await page.evaluate(() => window.__game!.game.setPaused(true));
  await page.locator('.pause-feedback').click();
  const panel = page.locator('[data-testid=fb-panel]');
  await expect(panel).toBeVisible({ timeout: 15_000 });
  await expect(panel).toContainText('Joint automatiquement');
  // « P » et « Échap » mettent / enlèvent la pause en jeu : dans le panneau, ils n'atteignent pas la course.
  await panel.locator('[data-testid=fb-text]').pressSequentially('Pas de pause ici please');
  expect(await page.evaluate(() => window.__game!.game.paused)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__game!.game.paused)).toBe(true);
  // Proposition discrète : au plus 1 tableau final sur 5.
  const shown = await page.evaluate(() => {
    const out: boolean[] = [];
    for (let i = 0; i < 10; i++) {
      window.__game!.feedbackUi.onResultsShown(window.__game!.game.hud.resultsExtra);
      out.push(window.__game!.feedback.promptShown);
    }
    return out;
  });
  expect(shown.filter(Boolean)).toHaveLength(2);
  await ctx.close();
});
