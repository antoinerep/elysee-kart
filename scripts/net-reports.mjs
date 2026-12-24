#!/usr/bin/env node
/**
 * Bilans réseau des parties en ligne (docs/FEEDBACK.md § Bilans réseau) : lit les relais publics, vérifie chaque bilan,
 * AJOUTE les nouveaux à `net-reports.jsonl`, réécrit `NET-REPORTS.md` et affiche le tableau.
 *
 *   node scripts/net-reports.mjs                       # tout
 *   node scripts/net-reports.mjs --version 0.9.1+abc1234   # n'affiche que cette version
 *
 * Options : --dir <dossier> (défaut ./feedback) · --input <fichier .jsonl> · --offline (pas de relais)
 *           --timeout <ms> (défaut 15000) · --now <s Unix>
 * Une panne de relais n'est pas un échec (code 0).
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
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
const nowSec = Number(opt('--now') ?? Math.floor(Date.now() / 1000));

const { runnerImport } = await import('vite');
const { module: net } = await runnerImport(join(root, 'src/net/reports/node.ts'), { configFile: false, root, logLevel: 'error' });

// Un fichier par ville : les seuls noms de circuit acceptés.
const tracks = new Set(['test', ...readdirSync(join(root, 'src/track/cities')).filter((f) => f.endsWith('.ts')).map((f) => f.slice(0, -3))]);

const incoming = input ? net.parseJsonl(readFileSync(resolve(input), 'utf8')) : [];
if (!args.includes('--offline')) {
  const Socket = globalThis.WebSocket ?? (await import('ws').then((m) => m.default, () => null)); // Node < 22
  if (Socket) {
    const { answered, events } = await net.readRelays(net.NOSTR_RELAYS, net.reportFilter(), Number(opt('--timeout') ?? 15000), Socket);
    console.log(`[bilans] ${answered}/${net.NOSTR_RELAYS.length} relais, ${events.length} événement(s)`);
    incoming.push(...events);
  } else console.warn('[bilans] WebSocket indisponible : relais ignorés');
}

mkdirSync(dir, { recursive: true });
const archive = join(dir, 'net-reports.jsonl');
const table = join(dir, 'NET-REPORTS.md');
const before = existsSync(archive) ? readFileSync(archive, 'utf8') : '';
const { items, append, rejected } = net.mergeReports(net.parseJsonl(before), incoming, nowSec, tracks);
if (append.length) appendFileSync(archive, (before && !before.endsWith('\n') ? '\n' : '') + append.join('\n') + '\n');
const md = net.renderReports(items);
if (!existsSync(table) || readFileSync(table, 'utf8') !== md) writeFileSync(table, md);
console.log(`[bilans] +${append.length} nouveau(x), ${rejected} rejeté(s), ${items.length} au total\n`);
console.log(net.renderReports(items, opt('--version')));
process.exit(0);
