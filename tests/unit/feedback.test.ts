/**
 * Retours des joueurs (src/feedback, docs/FEEDBACK.md) : filtres de saisie, signature / PoW, limites,
 * dédoublonnage, regroupement, masquage / remerciements, identité locale, archive + résumé, script Node.
 * Les fixtures `fixtures/feedback-events.jsonl` sont de vrais événements signés avec PoW 18 bits.
 */
import { describe, expect, it } from 'vitest';
import { finalizeEvent, generateSecretKey, getPublicKey } from 'nostr-tools/pure';
import { getPow } from 'nostr-tools/nip13';
import { FEEDBACK_KIND, FEEDBACK_POW, FEEDBACK_TAG, REACTION_KIND, TEXT_MAX } from '../../src/feedback/config';
import {
  FeedbackStore,
  applyDailyLimit,
  buildFeedbackTemplate,
  clusterItems,
  displayName,
  hasPow,
  isNearDuplicate,
  parseCredits,
  parseFeedback,
  parseHidden,
  parseReaction,
  similarity,
  toHexPubkey,
  validateNick,
  validateText,
  type FeedbackContext,
  type FeedbackItem,
  type SignedEvent,
} from '../../src/feedback/model';
import { FeedbackIdentity, parseSecretKey, type KeyValueStore } from '../../src/feedback/identity';
import { noteRaceFinished } from '../../src/feedback/prompt';
import { minePowAsync } from '../../src/feedback/pow';
import { FeedbackSender } from '../../src/feedback/send';
import type { FeedbackRelayClient } from '../../src/feedback/relayClient';
import { archiveLine, digestChanged, mergeArchive, mdEscape, renderDigest } from '../../src/feedback/digest';
import { parseJsonl } from '../../src/feedback/remote';
import fixturesText from './fixtures/feedback-events.jsonl?raw';
import keysText from './fixtures/feedback-keys.json?raw';

const keys = JSON.parse(keysText) as Record<'alice' | 'bob' | 'carol' | 'dave' | 'eve', string>;

const T0 = 1797800000;
const NOW = T0 + 86400;
type Labeled = SignedEvent & { _label: string };
const FIX = parseJsonl(fixturesText) as Labeled[];
const ev = (label: string): Labeled => {
  const e = FIX.find((x) => x._label === label);
  if (!e) throw new Error(label);
  return e;
};
const CTX: FeedbackContext = { ver: 't', track: '', trackName: '', diff: '', mode: 'menu', dev: 'desktop', fps: 60 };

function memStore(): KeyValueStore & { m: Map<string, string> } {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
}

/** Événement signé à faible PoW (tests rapides : le lecteur est alors configuré en conséquence). */
function quick(text: string, sk = generateSecretKey(), at = T0, extra: Partial<FeedbackItem['ctx']> = {}, cat: FeedbackItem['cat'] = 'idea', pow = 2): SignedEvent {
  const t = buildFeedbackTemplate({ cat, nick: 'Testeur', text, rating: null }, { ...CTX, ...extra }, at);
  t.tags.push(['nonce', '0', String(pow)]);
  // Cherche un nonce qui donne `pow` bits (petit) en signant directement.
  for (let n = 0; ; n++) {
    t.tags[t.tags.length - 1][1] = String(n);
    const e = finalizeEvent(t, sk);
    if (getPow(e.id) >= pow) return { id: e.id, pubkey: e.pubkey, created_at: e.created_at, kind: e.kind, tags: e.tags, content: e.content, sig: e.sig };
  }
}

describe('feedback — saisie', () => {
  it('pseudo : longueur, caractères, liens, injures', () => {
    expect(validateNick('Marianne')).toBeNull();
    expect(validateNick('Jean-Éric 2')).toBeNull();
    expect(validateNick('Macron Fan')).toBeNull(); // « con » n'est refusé qu'en mot entier
    expect(validateNick('a')).not.toBeNull();
    expect(validateNick('x'.repeat(21))).not.toBeNull();
    expect(validateNick('<b>hi</b>')).not.toBeNull();
    expect(validateNick('www.spam.fr')).not.toBeNull();
    expect(validateNick('gros con')).not.toBeNull();
    expect(validateNick('Connard77')).not.toBeNull();
    expect(validateNick('S A L O P E')).not.toBeNull();
  });
  it('texte : 10–500 caractères, pas de lien, pas de répétition', () => {
    expect(validateText('Le drift est super agréable')).toBeNull();
    expect(validateText('trop court')).toBeNull(); // 10 caractères pile
    expect(validateText('court')).not.toBeNull();
    expect(validateText('a'.repeat(TEXT_MAX + 1))).not.toBeNull();
    expect(validateText('aaaaaaaaaaaaaaaaaaaaa')).not.toBeNull();
    expect(validateText('Allez voir https://example.org pour plus')).not.toBeNull();
    expect(validateText('Mon site jeuxgratuits.com est top')).not.toBeNull();
  });
  it('« Pseudo#abcd » : 4 premiers caractères de la clé publique', () => {
    expect(displayName('Alice', 'abcdef0123')).toBe('Alice#abcd');
  });
});

describe('feedback — signature et PoW', () => {
  it('les fixtures réelles passent la vérification complète (PoW 18 bits)', () => {
    const a = parseFeedback(ev('A'), { nowSec: NOW });
    expect(a).not.toBeNull();
    expect(a!.cat).toBe('bug');
    expect(a!.ctx.track).toBe('paris');
    expect(a!.rating).toBe(2);
    expect(hasPow(ev('A'), FEEDBACK_POW)).toBe(true);
    expect(parseReaction(ev('R1'), { nowSec: NOW })?.target).toBe(ev('C').id);
  });
  it('rejette signature cassée, PoW insuffisante, lien, date future, mauvais kind/tag', () => {
    expect(parseFeedback(ev('X1'), { nowSec: NOW })).toBeNull();
    expect(parseFeedback(ev('X2'), { nowSec: NOW })).toBeNull();
    expect(parseFeedback(ev('X3'), { nowSec: NOW })).toBeNull();
    expect(parseFeedback(ev('A'), { nowSec: T0 - 3600 })).toBeNull();
    expect(parseFeedback({ ...ev('A'), kind: 1 }, { nowSec: NOW })).toBeNull();
    expect(parseFeedback(ev('R1'), { nowSec: NOW })).toBeNull();
    expect(parseFeedback({ foo: 1 }, { nowSec: NOW })).toBeNull();
    // Une PoW « chanceuse » sans engagement dans le tag nonce ne compte pas.
    const e = quick('Une idée sans engagement de PoW', undefined, T0, {}, 'idea', 0);
    expect(hasPow({ ...e, tags: e.tags.filter((t) => t[0] !== 'nonce') }, 0)).toBe(false);
  });
  it('mine une vraie PoW (synchrone hors navigateur) et signe un événement vérifiable', async () => {
    const sk = generateSecretKey();
    const t = buildFeedbackTemplate({ cat: 'bug', nick: 'Mineur', text: 'Test de la preuve de travail', rating: 3 }, CTX, Math.floor(Date.now() / 1000));
    const mined = await minePowAsync(t, getPublicKey(sk), 10);
    expect(getPow(mined.id)).toBeGreaterThanOrEqual(10);
    const s = finalizeEvent(mined, sk);
    expect(s.id).toBe(mined.id);
    expect(parseFeedback(s, { nowSec: s.created_at, feedbackPow: 10 })?.text).toBe('Test de la preuve de travail');
    expect(s.kind).toBe(FEEDBACK_KIND);
    expect(s.tags).toContainEqual(['t', FEEDBACK_TAG]);
  });
});

describe('feedback — agrégation', () => {
  const store = (): FeedbackStore => {
    const s = new FeedbackStore();
    for (const e of FIX) s.add(e, NOW);
    return s;
  };
  it('dédoublonne les textes proches (même catégorie + circuit) et compte les soutiens', () => {
    expect(isNearDuplicate('Le kart traverse le mur près de la Tour Eiffel', 'le kart traverse le mur pres de la tour eiffel !!')).toBe(true);
    expect(similarity('Ajouter Strasbourg', 'Le drift est trop dur')).toBeLessThan(0.3);
    const s = store();
    const bug = s.grouped().find((g) => g.cat === 'bug')!;
    expect(bug.tracks).toHaveLength(1);
    const c = bug.tracks[0].clusters[0];
    expect(c.items.map((i) => i.nick)).toEqual(['Alice', 'Bob']);
    // Bob (doublon) + Carole (+1) ; le +1 d'Alice sur son propre retour ne compte pas.
    expect(c.supporters.size).toBe(2);
    const idea = s.grouped({ cat: 'idea' }, 'votes').find((g) => g.cat === 'idea')!;
    expect(idea.tracks[0].name).toBe('Général (hors circuit)');
    // Strasbourg : 2 +1 distincts (le 2e +1 de Bob est ignoré) → en tête du tri « votes ».
    expect(idea.tracks[0].clusters[0].primary.text).toContain('Strasbourg');
    expect(idea.tracks[0].clusters[0].supporters.size).toBe(2);
  });
  it('limite à 5 retours par clé et par jour, rejette les invalides', () => {
    const s = store();
    const eve = s.visibleItems().filter((f) => f.pubkey === keys.eve);
    expect(eve).toHaveLength(5);
    expect(eve.some((f) => f.text.includes('sixième'))).toBe(false);
    expect(s.visibleItems()).toHaveLength(5 + 5); // A B C D E + 5 d'Ève
    expect(applyDailyLimit([{ pubkey: 'k', at: 10, id: 'b' }, { pubkey: 'k', at: 10, id: 'a' }, { pubkey: 'k', at: 86400 + 1, id: 'c' }], 1).map((x) => x.id)).toEqual(['a', 'c']);
  });
  it('masquage (ids, clés hex ou npub) et remerciements', () => {
    const s = store();
    s.mod = parseHidden({ ids: [ev('E').id, 'pas-un-id'], pubkeys: [keys.eve] });
    expect(s.visibleItems().map((f) => f.nick).sort()).toEqual(['Alice', 'Bob', 'Bob', 'Carole']);
    s.credits = parseCredits({ credits: [{ pubkey: keys.carol, nick: 'Carole#' + keys.carol.slice(0, 4), note: 'Idée retenue : Strasbourg' }, { pubkey: 'invalide' }] });
    expect(s.credits).toHaveLength(1);
    expect(s.isCredited(keys.carol)).toBe(true);
    const top = s.contributors()[0];
    expect(top.pubkey).toBe(keys.carol);
    expect(top.credits[0].note).toContain('Strasbourg');
    expect(toHexPubkey(keys.alice)).toBe(keys.alice);
    expect(toHexPubkey('npub1nope')).toBeNull();
  });
  it('filtres : catégorie, période, pseudo#tag', () => {
    const s = store();
    expect(s.clusters({ who: 'bob' }).flatMap((c) => c.items).every((i) => i.nick === 'Bob' || i.nick === 'Alice')).toBe(true);
    expect(s.clusters({ who: `#${keys.carol.slice(0, 4)}` })).toHaveLength(1);
    expect(s.clusters({ sinceSec: T0 + 2000 }).every((c) => c.primary.at >= T0 + 2000)).toBe(true);
    expect(s.grouped({ cat: 'balance' }).map((g) => g.cat)).toEqual(['balance']);
  });
  it('regroupe par circuit : pas de fusion entre circuits différents', () => {
    const sk = generateSecretKey();
    const a = parseFeedback(quick('Le virage final est trop serré', sk, T0, { track: 'paris', trackName: 'Paris' }), { nowSec: NOW, feedbackPow: 2 })!;
    const b = parseFeedback(quick('Le virage final est trop serré', generateSecretKey(), T0 + 5, { track: 'lyon', trackName: 'Lyon' }), { nowSec: NOW, feedbackPow: 2 })!;
    expect(clusterItems([a, b])).toHaveLength(2);
  });
});

describe('feedback — identité locale', () => {
  it('crée, exporte (nsec) et importe une clé ; limite 5/jour et doublons', () => {
    const st = memStore();
    const id = new FeedbackIdentity(st);
    expect(id.hasKey).toBe(false);
    id.secretKey();
    expect(id.hasKey).toBe(true);
    expect(id.setNick('  Jo  la  Frite ')).toBeNull();
    expect(id.nick).toBe('Jo la Frite');
    expect(id.setNick('x')).not.toBeNull();
    const code = id.exportKey();
    expect(code.startsWith('nsec1')).toBe(true);
    const other = new FeedbackIdentity(memStore());
    expect(other.importKey(code)).toBe(true);
    expect(other.pubkey).toBe(id.pubkey);
    expect(other.importKey('nsec1invalide')).toBe(false);
    expect(parseSecretKey('ab'.repeat(32))).toBe('ab'.repeat(32));
    // Persistance
    expect(new FeedbackIdentity(st).pubkey).toBe(id.pubkey);
    // Limites locales
    const now = T0;
    id.recordSent('Premier retour très utile', now);
    expect(id.canSend('Premier retour très utile !', now)).toMatch(/déjà envoyé/);
    for (let i = 0; i < 4; i++) id.recordSent(`Retour numéro ${i} différent du reste ${'xyz'.repeat(i)}`, now);
    expect(id.canSend('Une idée complètement neuve', now)).toMatch(/Limite/);
    expect(id.canSend('Une idée complètement neuve', now + 86400)).toBeNull();
  });
  it('proposition du tableau final : au plus une course sur 5', () => {
    const st = memStore();
    const shown = Array.from({ length: 12 }, () => noteRaceFinished(st, T0));
    expect(shown.filter(Boolean)).toHaveLength(2);
    expect(shown[4]).toBe(true);
    expect(shown[9]).toBe(true);
  });
  it('envoi : PoW + signature + publication ; échec réseau → même événement renvoyé', async () => {
    const published: SignedEvent[] = [];
    let fail = true;
    const relays = {
      urls: ['wss://a', 'wss://b'],
      publish: async (e: SignedEvent) => {
        published.push(e);
        return fail ? { ok: 0, total: 2, errors: ['hors ligne'] } : { ok: 2, total: 2, errors: [] };
      },
    } as unknown as FeedbackRelayClient;
    const id = new FeedbackIdentity(memStore());
    const s = new FeedbackSender(id, relays);
    const input = { cat: 'idea' as const, nick: 'Testeuse', text: 'Un mode photo avec des filtres rétro', rating: 4 };
    await expect(s.send(input, CTX)).rejects.toThrow(/Aucun relais/);
    fail = false;
    const r = await s.send(input, CTX);
    expect(published).toHaveLength(2);
    expect(published[0].id).toBe(published[1].id); // pas de nouveau minage
    expect(getPow(r.event.id)).toBeGreaterThanOrEqual(FEEDBACK_POW);
    const parsed = parseFeedback(r.event, { nowSec: r.event.created_at });
    expect(parsed?.nick).toBe('Testeuse');
    expect(parsed?.rating).toBe(4);
    await expect(s.send(input, CTX)).rejects.toThrow(/déjà envoyé/);
    expect(id.sentToday(r.event.created_at)).toBe(1);
  }, 60_000);
});

describe('feedback — archive et résumé', () => {
  it('ajoute seulement les événements nouveaux et valides, sans réécrire l’existant', () => {
    const first = mergeArchive([], FIX, NOW);
    // 5 + 6 retours valides (le 6e d'Ève est archivé : la limite s'applique à l'affichage) + 5 réactions.
    expect(first.append).toHaveLength(16);
    expect(first.rejected).toBe(2); // X2 (PoW), X3 (lien)
    expect(first.duplicates).toBe(1); // X1 (même id que A, contenu altéré)
    const existing = parseJsonl(first.append.join('\n'));
    const again = mergeArchive(existing, FIX, NOW);
    expect(again.append).toHaveLength(0);
    expect(again.archived).toBe(16);
    const fresh = quick('Un événement tout neuf pour l’archive', undefined, T0 + 99);
    expect(mergeArchive(existing, [fresh], NOW).append).toHaveLength(0); // PoW de test insuffisante
    expect(archiveLine(ev('A'))).not.toContain('_label');
  });
  it('résumé groupé, masquage, remerciements, échappement Markdown', () => {
    const r = mergeArchive([], FIX, NOW);
    r.store.mod = parseHidden({ ids: [ev('E').id] });
    r.store.credits = parseCredits({ credits: [{ pubkey: keys.carol, note: 'Idée retenue : Strasbourg' }] });
    const md = renderDigest(r.store, NOW);
    expect(md).toContain('## Bug (2)');
    expect(md).toContain('### Paris (2)');
    expect(md).toContain('aussi signalé par : Bob#');
    expect(md).toContain(`Carole#${keys.carol.slice(0, 4)} ⭐`);
    expect(md).not.toContain('fous rires'); // masqué
    expect(md).not.toContain('sixième');
    expect(md).toContain(keys.carol);
    expect(digestChanged(md, md.replace(/_Généré le .*/, '_Généré le demain_'))).toBe(false);
    expect(digestChanged(md, md + '\nx')).toBe(true);
    expect(mdEscape('a|b <script> @user\n# [lien]')).toBe('a\\|b \\<script\\> @\u200buser # \\[lien\\]');
  });
  it('script Node : met à jour archive.jsonl et DIGEST.md hors ligne, idempotent', async () => {
    const fs = (await import('node:fs' as string)) as {
      mkdtempSync(p: string): string;
      readFileSync(p: string, e: string): string;
      writeFileSync(p: string, d: string): void;
      statSync(p: string): { mtimeMs: number };
    };
    const os = (await import('node:os' as string)) as { tmpdir(): string };
    const cp = (await import('node:child_process' as string)) as { execFileSync(cmd: string, args: string[], o: { encoding: string }): string };
    const dir = fs.mkdtempSync(`${os.tmpdir()}/ek-fb-`);
    const fix = `${dir}/in.jsonl`;
    fs.writeFileSync(fix, fixturesText);
    fs.writeFileSync(`${dir}/hidden.json`, JSON.stringify({ ids: [ev('E').id] }));
    fs.writeFileSync(`${dir}/credits.json`, JSON.stringify({ credits: [{ pubkey: keys.carol, nick: 'Carole', note: 'Idée retenue' }] }));
    const run = (): string => cp.execFileSync('node', ['scripts/feedback-digest.mjs', '--offline', '--input', fix, '--dir', dir, '--now', String(NOW)], { encoding: 'utf8' });
    expect(run()).toContain('+16 nouveau');
    const archive = fs.readFileSync(`${dir}/archive.jsonl`, 'utf8');
    expect(archive.trim().split('\n')).toHaveLength(16);
    const digest = fs.readFileSync(`${dir}/DIGEST.md`, 'utf8');
    expect(digest).toContain('## Idée');
    expect(digest).not.toContain('fous rires');
    const out2 = run();
    expect(out2).toContain('+0 nouveau');
    expect(out2).toContain('DIGEST.md inchangé');
    expect(fs.readFileSync(`${dir}/archive.jsonl`, 'utf8')).toBe(archive);
  }, 60_000);
});

describe('feedback — kinds', () => {
  it('retour = kind régulier non remplaçable, +1 = réaction NIP-25', () => {
    expect(FEEDBACK_KIND).toBeGreaterThanOrEqual(1000);
    expect(FEEDBACK_KIND).toBeLessThan(10000);
    expect(REACTION_KIND).toBe(7);
  });
});
