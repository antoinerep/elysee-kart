/**
 * Modération signée des retours (docs/FEEDBACK.md § Sécurité de l'admin) : une action n'est appliquée que
 * si sa signature est valide ET que son auteur figure dans `admins.json` ; la dernière action gagne ;
 * masquage par auteur ; le résumé (`DIGEST.md`) et le script Node appliquent la modération.
 */
import { describe, expect, it } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { npubEncode } from 'nostr-tools/nip19';
import { MOD_KIND, MOD_TAG } from '../../src/feedback/config';
import { AdminKey } from '../../src/feedback/admin';
import { FeedbackStore, applyModActions, buildModTemplate, parseAdmins, parseHidden, parseModAction, type SignedEvent } from '../../src/feedback/model';
import { mergeArchive, renderDigest, applyOwnerFiles } from '../../src/feedback/digest';
import { parseJsonl } from '../../src/feedback/remote';
import fixturesText from './fixtures/feedback-events.jsonl?raw';

const T0 = 1797800000;
const NOW = T0 + 86400;
type Labeled = SignedEvent & { _label: string };
const FIX = parseJsonl(fixturesText) as Labeled[];
const ev = (label: string): Labeled => {
  const e = FIX.find((x) => x._label === label);
  if (!e) throw new Error(label);
  return e;
};

function memStore(): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}

const adminSk = generateSecretKey();
const adminPk = getPublicKey(adminSk);
const otherSk = generateSecretKey();

function mod(sk: Uint8Array, target: { type: 'e' | 'p'; value: string }, action: 'hide' | 'unhide', at: number, reason = ''): SignedEvent {
  const e = finalizeEvent(buildModTemplate(target, action, reason, at), sk);
  return { id: e.id, pubkey: e.pubkey, created_at: e.created_at, kind: e.kind, tags: e.tags, content: e.content, sig: e.sig };
}

function storeWithFixtures(admins: string[] = [adminPk]): FeedbackStore {
  const s = new FeedbackStore();
  for (const e of FIX) s.add(e, NOW);
  s.admins = new Set(admins);
  return s;
}

const texts = (s: FeedbackStore): string[] => s.visibleItems().map((f) => f.text);

describe('modération signée — format', () => {
  it('action = kind régulier 1079, tag t, une seule cible, contenu en liste blanche', () => {
    expect(MOD_KIND).toBeGreaterThanOrEqual(1000);
    expect(MOD_KIND).toBeLessThan(10000);
    const e = mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 10, 'spam <b>\n répété');
    expect(e.tags).toContainEqual(['t', MOD_TAG]);
    expect(e.tags).toContainEqual(['e', ev('A').id]);
    const a = parseModAction(e, { nowSec: NOW });
    expect(a?.action).toBe('hide');
    expect(a?.reason).toBe('spam b répété');
    expect(() => buildModTemplate({ type: 'e', value: 'nope' }, 'hide', '', T0)).toThrow();
    // Deux cibles, action inconnue, date future : refusés.
    const two = finalizeEvent({ ...buildModTemplate({ type: 'e', value: ev('A').id }, 'hide', '', T0), tags: [['t', MOD_TAG], ['e', ev('A').id], ['p', adminPk]] }, adminSk);
    expect(parseModAction(two, { nowSec: NOW })).toBeNull();
    const bad = finalizeEvent({ ...buildModTemplate({ type: 'e', value: ev('A').id }, 'hide', '', T0), content: '{"v":1,"action":"delete"}' }, adminSk);
    expect(parseModAction(bad, { nowSec: NOW })).toBeNull();
    expect(parseModAction(mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', NOW + 3600), { nowSec: NOW })).toBeNull();
  });
  it('admins.json : hex ou npub, entrées invalides ignorées', () => {
    const s = parseAdmins({ _doc: 'x', pubkeys: [npubEncode(adminPk), adminPk.toUpperCase(), 'nsec1abc', 42] });
    expect([...s]).toEqual([adminPk]);
    expect(parseAdmins({ pubkeys: [] }).size).toBe(0);
    expect(parseAdmins(null).size).toBe(0);
  });
});

describe('modération signée — application', () => {
  it('une action valide d’un admin listé masque le retour', () => {
    const s = storeWithFixtures();
    expect(texts(s).some((t) => t.includes('Tour Eiffel'))).toBe(true);
    expect(s.add(mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 100), NOW)).toBe(true);
    expect(s.visibleItems().some((f) => f.id === ev('A').id)).toBe(false);
    expect(s.hiddenItems().map((f) => f.id)).toEqual([ev('A').id]);
    expect(s.hiddenCause(ev('A').id, ev('A').pubkey)).toEqual({ byFile: false, byId: true, byAuthor: false });
    expect(s.adminActions()).toHaveLength(1);
    // Vue admin : les masqués sont inclus sur demande.
    expect(s.clusters({ includeHidden: true }).some((c) => c.items.some((i) => i.id === ev('A').id))).toBe(true);
    expect(s.clusters().some((c) => c.items.some((i) => i.id === ev('A').id))).toBe(false);
  });
  it('une action d’une clé non listée est ignorée (admins.json vide ou autre clé)', () => {
    const s = storeWithFixtures();
    const before = s.visibleItems().length;
    expect(s.add(mod(otherSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 100), NOW)).toBe(true); // signature OK, stockée…
    expect(s.visibleItems().length).toBe(before); // …mais sans effet
    expect(s.adminActions()).toHaveLength(0);
    const empty = storeWithFixtures([]);
    empty.add(mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 100), NOW);
    expect(empty.visibleItems().length).toBe(before);
  });
  it('une signature altérée (ou un contenu modifié) est ignorée', () => {
    const s = storeWithFixtures();
    const before = s.visibleItems().length;
    const good = mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 100);
    const forgedSig = { ...good, sig: (good.sig[0] === '0' ? '1' : '0') + good.sig.slice(1) };
    expect(s.add(forgedSig, NOW)).toBe(false);
    // Action d'un autre retour réécrite pour viser A en gardant la signature : l'id ne correspond plus.
    const other = mod(adminSk, { type: 'e', value: ev('B').id }, 'hide', T0 + 100);
    const retarget = { ...other, tags: [['t', MOD_TAG], ['e', ev('A').id]] };
    expect(s.add(retarget, NOW)).toBe(false);
    // Usurpation : pubkey de l'admin, signée par une autre clé.
    const imposter = mod(otherSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 100);
    expect(s.add({ ...imposter, pubkey: adminPk }, NOW)).toBe(false);
    expect(s.visibleItems().length).toBe(before);
  });
  it('dernière action gagne (created_at), dans n’importe quel ordre d’arrivée', () => {
    const hide = mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 100);
    const unhide = mod(adminSk, { type: 'e', value: ev('A').id }, 'unhide', T0 + 200);
    const hideAgain = mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 300);
    const visible = (order: SignedEvent[]): boolean => {
      const s = storeWithFixtures();
      for (const e of order) s.add(e, NOW);
      return s.visibleItems().some((f) => f.id === ev('A').id);
    };
    expect(visible([hide, unhide])).toBe(true);
    expect(visible([unhide, hide])).toBe(true);
    expect(visible([unhide, hideAgain, hide])).toBe(false);
    // Un « rétablir » d'admin ne lève pas un masquage de hidden.json (les deux s'additionnent).
    const s = storeWithFixtures();
    s.mod = parseHidden({ ids: [ev('A').id] });
    s.add(unhide, NOW);
    expect(s.visibleItems().some((f) => f.id === ev('A').id)).toBe(false);
    expect(s.hiddenCause(ev('A').id, ev('A').pubkey).byFile).toBe(true);
    // Fonction pure : clés non listées filtrées avant le « dernier gagne ».
    const late = parseModAction(mod(otherSk, { type: 'e', value: ev('A').id }, 'unhide', T0 + 999), { nowSec: NOW })!;
    const first = parseModAction(hide, { nowSec: NOW })!;
    expect(applyModActions([first, late], new Set([adminPk])).ids.has(ev('A').id)).toBe(true);
  });
  it('masquage par auteur : tous ses retours et +1, rétablissement par auteur', () => {
    const s = storeWithFixtures();
    const author = ev('A').pubkey;
    const mine = s.visibleItems().filter((f) => f.pubkey === author).length;
    expect(mine).toBeGreaterThan(0);
    s.add(mod(adminSk, { type: 'p', value: author }, 'hide', T0 + 100, 'spam'), NOW);
    expect(s.visibleItems().filter((f) => f.pubkey === author)).toHaveLength(0);
    expect(s.contributors().some((c) => c.pubkey === author)).toBe(false);
    for (const v of s.votesByTarget().values()) expect(v.has(author)).toBe(false);
    s.add(mod(adminSk, { type: 'p', value: author }, 'unhide', T0 + 200), NOW);
    expect(s.visibleItems().filter((f) => f.pubkey === author)).toHaveLength(mine);
  });
  it('révocation : retirer la clé de admins.json annule l’effet de ses actions', () => {
    const s = storeWithFixtures();
    s.add(mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 100), NOW);
    expect(s.isHidden(ev('A').id, ev('A').pubkey)).toBe(true);
    s.admins = new Set();
    expect(s.isHidden(ev('A').id, ev('A').pubkey)).toBe(false);
  });
});

describe('modération signée — clé d’admin locale', () => {
  it('crée, exporte, importe, oublie ; signe des actions vérifiables', () => {
    const kv = memStore();
    const k = new AdminKey(kv);
    expect(k.hasKey).toBe(false);
    expect(() => k.signAction({ type: 'e', value: ev('A').id }, 'hide', '')).toThrow();
    const npub = k.create();
    expect(npub.startsWith('npub1')).toBe(true);
    expect(kv.m.get('elysee-kart.admin.v1')).toContain('"sk"');
    expect(kv.m.has('elysee-kart.feedback.v1')).toBe(false); // séparée de l'identité de joueur
    const nsec = k.exportKey();
    expect(nsec.startsWith('nsec1')).toBe(true);
    const k2 = new AdminKey(memStore());
    expect(k2.importKey('pas une clé')).toBe(false);
    expect(k2.importKey(nsec)).toBe(true);
    expect(k2.pubkey).toBe(k.pubkey);
    expect(new AdminKey(kv).pubkey).toBe(k.pubkey); // relue depuis le stockage
    const e = k2.signAction({ type: 'e', value: ev('A').id }, 'hide', 'doublon', T0 + 5);
    expect(parseModAction(e, { nowSec: NOW })?.pubkey).toBe(k.pubkey);
    k.forget();
    expect(k.hasKey).toBe(false);
    expect(new AdminKey(kv).hasKey).toBe(false);
  });
});

describe('modération signée — archive et résumé', () => {
  it('le résumé applique la modération ; seules les actions des admins sont archivées', () => {
    const hide = mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 100, 'test');
    const spam = mod(otherSk, { type: 'e', value: ev('B').id }, 'hide', T0 + 100);
    const admins = new Set([adminPk]);
    const r = mergeArchive([], [...FIX, hide, spam], NOW, admins);
    expect(r.append.some((l) => l.includes(hide.id))).toBe(true);
    expect(r.append.some((l) => l.includes(spam.id))).toBe(false);
    applyOwnerFiles(r.store, parseHidden(null), [], admins);
    const md = renderDigest(r.store, NOW);
    expect(md).not.toContain('Le kart traverse le mur près de la Tour Eiffel');
    expect(md).toContain('masqué(s) par la modération');
    // Archive relue avec admins.json vidé : l'action reste archivée mais n'a plus d'effet.
    const again = mergeArchive(parseJsonl(r.append.join('\n')), [], NOW);
    applyOwnerFiles(again.store, parseHidden(null), [], new Set());
    expect(renderDigest(again.store, NOW)).toContain('Le kart traverse le mur près de la Tour Eiffel');
  });
  it('script Node : lit admins.json, archive l’action et masque le retour dans DIGEST.md', async () => {
    const fs = (await import('node:fs' as string)) as {
      mkdtempSync(p: string): string;
      readFileSync(p: string, e: string): string;
      writeFileSync(p: string, d: string): void;
    };
    const os = (await import('node:os' as string)) as { tmpdir(): string };
    const cp = (await import('node:child_process' as string)) as { execFileSync(cmd: string, args: string[], o: { encoding: string }): string };
    const dir = fs.mkdtempSync(`${os.tmpdir()}/ek-fb-admin-`);
    const hide = mod(adminSk, { type: 'e', value: ev('A').id }, 'hide', T0 + 100);
    const spam = mod(otherSk, { type: 'e', value: ev('B').id }, 'hide', T0 + 100);
    fs.writeFileSync(`${dir}/in.jsonl`, fixturesText + '\n' + JSON.stringify(hide) + '\n' + JSON.stringify(spam) + '\n');
    fs.writeFileSync(`${dir}/admins.json`, JSON.stringify({ _doc: 'test', pubkeys: [npubEncode(adminPk)] }));
    const out = cp.execFileSync('node', ['scripts/feedback-digest.mjs', '--offline', '--input', `${dir}/in.jsonl`, '--dir', dir, '--now', String(NOW)], { encoding: 'utf8' });
    expect(out).toContain('1 clé(s) d\'admin');
    expect(out).toContain('+17 nouveau');
    const archive = fs.readFileSync(`${dir}/archive.jsonl`, 'utf8');
    expect(archive).toContain(hide.id);
    expect(archive).not.toContain(spam.id);
    const digest = fs.readFileSync(`${dir}/DIGEST.md`, 'utf8');
    expect(digest).not.toContain('Le kart traverse le mur près de la Tour Eiffel');
    expect(digest).toContain('Strasbourg');
  }, 60_000);
});
