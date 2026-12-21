/**
 * E2E menu d'admin de la modération (feedback.html#admin, docs/FEEDBACK.md § Sécurité de l'admin), SANS
 * réseau réel : relais Nostr simulés (`routeWebSocket`, mémoire partagée entre l'admin et le visiteur),
 * dépôt simulé (`route`, dont `admins.json`). Parcours : créer la clé → non listée ❌ → déclarée dans
 * admins.json → reconnue ✅ → masquer un retour → il disparaît pour un visiteur non admin.
 */
import { test, expect, type BrowserContext } from '@playwright/test';
import { readFileSync } from 'node:fs';

type Ev = { id: string; kind: number; pubkey: string; tags: string[][] } & Record<string, unknown>;
type Filter = { kinds?: number[]; authors?: string[]; '#t'?: string[] };

const FIXTURES = readFileSync(new URL('../unit/fixtures/feedback-events.jsonl', import.meta.url), 'utf8');

function matches(f: Filter, e: Ev): boolean {
  if (f.kinds && !f.kinds.includes(e.kind)) return false;
  if (f.authors && !f.authors.includes(e.pubkey)) return false;
  if (f['#t'] && !e.tags.some((t) => t[0] === 't' && f['#t']!.includes(t[1]))) return false;
  return true;
}

type Sub = { send: (s: string) => void; id: string; filters: Filter[] };
/** Mini-relais Nostr en mémoire ; `events` et `subs` sont partagés entre contextes (même « réseau » public). */
async function mockNostr(ctx: BrowserContext, events: Ev[], subs: Sub[]): Promise<void> {
  await ctx.routeWebSocket(/^wss:\/\//, (ws) => {
    const send = (s: string): void => {
      try {
        ws.send(s);
      } catch {
        /* page fermée ou rechargée */
      }
    };
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw)) as unknown[];
      if (m[0] === 'EVENT') {
        const e = m[1] as Ev;
        const fresh = !events.some((x) => x.id === e.id);
        if (fresh) events.push(e);
        send(JSON.stringify(['OK', e.id, true, fresh ? '' : 'duplicate:']));
        if (fresh) for (const s of subs) if (s.filters.some((f) => matches(f, e))) s.send(JSON.stringify(['EVENT', s.id, e]));
      } else if (m[0] === 'REQ') {
        const id = m[1] as string;
        const filters = m.slice(2) as Filter[];
        for (const e of events) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(['EVENT', id, e]));
        ws.send(JSON.stringify(['EOSE', id]));
        subs.push({ send, id, filters });
      } else if (m[0] === 'CLOSE') {
        const i = subs.findIndex((s) => s.id === m[1] && s.send === send);
        if (i >= 0) subs.splice(i, 1);
      }
    });
  });
}

async function mockRepo(ctx: BrowserContext, admins: string[]): Promise<void> {
  await ctx.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('/archive.jsonl')) return route.fulfill({ status: 200, contentType: 'text/plain', body: FIXTURES });
    if (url.endsWith('/credits.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"credits":[]}' });
    if (url.endsWith('/hidden.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ids":[],"pubkeys":[]}' });
    // Lu à chaque requête : le test « ajoute » la clé au fichier comme le PO sur GitHub.
    if (url.endsWith('/admins.json')) return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ _doc: 'e2e', pubkeys: admins }) });
    return route.fulfill({ status: 404, body: '' });
  });
}

test('admin : créer la clé, la déclarer dans admins.json, masquer un retour → disparu pour un visiteur', async ({ browser }) => {
  test.setTimeout(90_000);
  const relayEvents: Ev[] = [];
  const relaySubs: Sub[] = [];
  const admins: string[] = [];

  const actx = await browser.newContext();
  await actx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await mockNostr(actx, relayEvents, relaySubs);
  await mockRepo(actx, admins);
  const page = await actx.newPage();
  await page.goto('/feedback.html');
  // Sans #admin : panneau caché, lien discret « Admin » en bas de page.
  await expect(page.locator('[data-testid=fp-admin]')).toBeHidden();
  await page.locator('[data-testid=fp-admin-link]').click();
  const panel = page.locator('[data-testid=fp-admin]');
  await expect(panel).toBeVisible();
  await expect(panel.locator('[data-testid=fp-admin-status]')).toHaveText('Aucune clé d’admin sur cet appareil.');

  // 1. Créer la clé : npub affichée, avertissement, clé privée masquée tant qu'on ne clique pas.
  await panel.locator('[data-testid=fp-admin-create]').click();
  const npub = (await panel.locator('[data-testid=fp-admin-npub]').textContent()) ?? '';
  expect(npub).toMatch(/^npub1[0-9a-z]{58}$/);
  await expect(panel.locator('[data-testid=fp-admin-warn]')).toContainText('Ne la donne jamais');
  await expect(panel.locator('[data-testid=fp-admin-nsec]')).toHaveCount(0);
  await panel.locator('[data-testid=fp-admin-export]').click();
  await expect(panel.locator('[data-testid=fp-admin-nsec]')).toContainText('nsec1');
  await panel.locator('[data-testid=fp-admin-export]').click();
  await expect(panel.locator('[data-testid=fp-admin-nsec]')).toHaveCount(0);
  // Non listée : aucun pouvoir, explication affichée.
  await expect(panel.locator('[data-testid=fp-admin-status]')).toContainText('non listée dans feedback/admins.json ❌');
  await expect(panel).toContainText('Ajoute ta clé publique');
  await expect(page.locator('[data-testid=fp-groups]')).toContainText('Strasbourg', { timeout: 20_000 });
  await expect(page.locator('[data-testid=fp-mod]')).toHaveCount(0);

  // 2. Le PO ajoute la npub dans admins.json → reconnue après rechargement.
  admins.push(npub);
  await page.reload();
  await expect(panel.locator('[data-testid=fp-admin-status]')).toHaveText('Clé reconnue comme admin ✅', { timeout: 15_000 });
  const groups = page.locator('[data-testid=fp-groups]');
  const card = groups.locator('.fp-card', { hasText: 'Strasbourg' });
  await expect(card).toHaveCount(1, { timeout: 20_000 });

  // 3. Masquer : confirmation + motif, action signée publiée, le retour disparaît.
  await card.locator('[data-testid=fp-mod-hide-e]').click();
  await card.locator('[data-testid=fp-mod-reason]').fill('Test de modération');
  await card.locator('[data-testid=fp-mod-ok]').click();
  await expect(panel.locator('[data-testid=fp-admin-msg]')).toContainText('Masquage publié sur 6/6 relais', { timeout: 20_000 });
  await expect(groups).not.toContainText('Strasbourg');
  const action = relayEvents.find((e) => e.kind === 1079);
  expect(action?.tags).toContainEqual(['t', 'elysee-kart-mod-v1']);
  expect(String(action?.content)).toContain('"action":"hide"');
  expect(String(action?.content)).toContain('Test de modération');
  // Filtre « Afficher les masqués » réservé à l'admin : la carte revient avec « Rétablir ».
  await page.locator('[data-testid=fp-show-hidden]').check();
  const hiddenCard = groups.locator('.fp-card.fp-hidden', { hasText: 'Strasbourg' });
  await expect(hiddenCard).toContainText('Masqué : ce retour');
  await expect(hiddenCard.locator('[data-testid=fp-mod-unhide-e]')).toHaveCount(1);
  await expect(panel).toContainText('Journal de modération (1)');

  // 4. Visiteur non admin (autre navigateur, mêmes relais, même dépôt) : retour masqué, aucun bouton admin.
  const vctx = await browser.newContext();
  await mockNostr(vctx, relayEvents, relaySubs);
  await mockRepo(vctx, admins);
  const visitor = await vctx.newPage();
  await visitor.goto('/feedback.html#admin');
  const vgroups = visitor.locator('[data-testid=fp-groups]');
  await expect(vgroups).toContainText('Tour Eiffel', { timeout: 20_000 });
  await visitor.waitForFunction(() => window.__feedbackPage?.admin.status === 'ok' && window.__feedbackPage.admin.actions === 1, null, { timeout: 20_000 });
  await expect(vgroups).not.toContainText('Strasbourg');
  await expect(visitor.locator('[data-testid=fp-admin-status]')).toHaveText('Aucune clé d’admin sur cet appareil.');
  await expect(visitor.locator('[data-testid=fp-mod]')).toHaveCount(0);
  await expect(visitor.locator('[data-testid=fp-show-hidden]')).toBeHidden();

  // 5. Une clé non listée qui publie une action est ignorée : le visiteur crée sa clé et « masque »… rien.
  await visitor.locator('[data-testid=fp-admin-create]').click();
  await expect(visitor.locator('[data-testid=fp-admin-status]')).toContainText('non listée');
  await expect(visitor.locator('[data-testid=fp-mod]')).toHaveCount(0);

  // 6. Rétablir côté admin → réapparaît chez le visiteur (suivi en direct).
  await hiddenCard.locator('[data-testid=fp-mod-unhide-e]').click();
  await hiddenCard.locator('[data-testid=fp-mod-ok]').click();
  await expect(panel.locator('[data-testid=fp-admin-msg]')).toContainText('Rétablissement publié', { timeout: 20_000 });
  await expect(vgroups).toContainText('Strasbourg', { timeout: 20_000 });

  await vctx.close();
  await actx.close();
});
