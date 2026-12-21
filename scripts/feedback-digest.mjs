#!/usr/bin/env node
/**
 * Archive quotidienne des retours des joueurs (docs/FEEDBACK.md).
 *
 *   node scripts/feedback-digest.mjs                    # lit les relais publics, met à jour feedback/
 *   node scripts/feedback-digest.mjs --offline --input fixtures.jsonl --dir /tmp/fb --now 1766300000
 *
 * Options : --dir <dossier feedback> (défaut ./feedback) · --input <fichier .jsonl/.json d'événements>
 *           --offline (pas de relais) · --timeout <ms> (lecture des relais, défaut 15000) · --now <s Unix>
 *
 * Effets : AJOUTE à `archive.jsonl` les événements nouveaux, signés et valides (retours, « +1 », actions de
 * modération des clés listées dans `admins.json`) — jamais de réécriture —, applique le masquage
 * (`hidden.json` + actions signées des admins),
 * réécrit `DIGEST.md` seulement si son contenu change (hors ligne de date). N'échoue jamais pour une
 * panne de relais (code 0) : le workflow planifié ne doit déclencher aucune notification.
 * Le code TypeScript partagé (src/feedback/) est chargé via le module runner de Vite.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const dir = resolve(opt('--dir') ?? join(root, 'feedback'));
const input = opt('--input');
const offline = args.includes('--offline');
const timeout = Number(opt('--timeout') ?? 15000);
const nowSec = Number(opt('--now') ?? Math.floor(Date.now() / 1000));

// Node < 22 : pas de WebSocket global (nostr-tools en a besoin pour les relais).
if (!offline && typeof globalThis.WebSocket === 'undefined') {
  try {
    globalThis.WebSocket = (await import('ws')).default;
  } catch {
    console.warn('[feedback] WebSocket indisponible (Node ≥ 22 recommandé) : relais ignorés');
  }
}

// Panne de relais : jamais d'échec du job (aucune notification d'échec de workflow).
process.on('unhandledRejection', (e) => console.warn(`[feedback] erreur ignorée : ${e}`));

const { runnerImport } = await import('vite');
const load = async (p) => (await runnerImport(join(root, p), { configFile: false, root, logLevel: 'error' })).module;
const fb = await load('src/feedback/node.ts');
const digest = fb;
const model = fb;
const remote = fb;

const readJson = (f, fallback) => {
  try {
    return JSON.parse(readFileSync(f, 'utf8'));
  } catch {
    return fallback;
  }
};

mkdirSync(dir, { recursive: true });
const archivePath = join(dir, 'archive.jsonl');
const digestPath = join(dir, 'DIGEST.md');
const existing = existsSync(archivePath) ? remote.parseJsonl(readFileSync(archivePath, 'utf8')) : [];
const admins = model.parseAdmins(readJson(join(dir, 'admins.json'), null));

const incoming = [];
if (input) {
  const text = readFileSync(resolve(input), 'utf8');
  const t = text.trim();
  if (t.startsWith('[')) incoming.push(...JSON.parse(t));
  else incoming.push(...remote.parseJsonl(text));
}
if (!offline && typeof globalThis.WebSocket !== 'undefined') {
  const { SimplePool } = await import('nostr-tools/pool');
  const client = new fb.FeedbackRelayClient(undefined, async () => new SimplePool());
  try {
    const got = await client.fetchAll(timeout, admins);
    console.log(`[feedback] ${got.length} événement(s) lus sur ${client.urls.length} relais`);
    incoming.push(...got);
  } catch (e) {
    console.warn(`[feedback] lecture des relais impossible : ${e}`);
  }
  await client.close().catch(() => {});
}

const res = digest.mergeArchive(existing, incoming, nowSec, admins);
digest.applyOwnerFiles(res.store, model.parseHidden(readJson(join(dir, 'hidden.json'), null)), model.parseCredits(readJson(join(dir, 'credits.json'), null)), admins);

if (res.append.length) {
  const cur = existsSync(archivePath) ? readFileSync(archivePath, 'utf8') : '';
  const sep = cur.length && !cur.endsWith('\n') ? '\n' : '';
  appendFileSync(archivePath, sep + res.append.join('\n') + '\n');
}
const md = digest.renderDigest(res.store, nowSec);
const before = existsSync(digestPath) ? readFileSync(digestPath, 'utf8') : '';
const changed = digest.digestChanged(before, md);
if (changed) writeFileSync(digestPath, md);
console.log(
  `[feedback] ${admins.size} clé(s) d'admin · archive : ${res.archived} existant(s), +${res.append.length} nouveau(x), ${res.duplicates} déjà archivé(s), ${res.rejected} rejeté(s) · DIGEST.md ${changed ? 'mis à jour' : 'inchangé'}`,
);
process.exit(0);
