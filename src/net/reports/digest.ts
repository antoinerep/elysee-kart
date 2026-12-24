/**
 * Archive et tableau des bilans réseau (`scripts/net-reports.mjs`, sans accès fichier ici) :
 *  - `feedback/net-reports.jsonl` : un événement signé et vérifié par ligne, en ajout seul ;
 *  - `feedback/NET-REPORTS.md` : par version, une ligne par joueur, regroupées par partie, puis la synthèse.
 */
import { archiveLine } from '../../feedback/digest';
import { PARTIES_PER_VERSION, parseReport, type NetReport, type ReportItem } from './model';

/** Marge pour les courses finies en même temps, quand la limite du jeu n'a pas encore été vue. */
const PARTIES_KEPT = PARTIES_PER_VERSION * 2;
/** Lignes ajoutées au plus en un passage : un envoi massif ne gonfle pas le dépôt. */
const APPEND_MAX = 500;

export interface Merged {
  items: ReportItem[];
  append: string[];
  rejected: number;
}

/** Garde un hôte par partie, pas plus d'invités qu'annoncé, et PARTIES_KEPT parties par version. */
function room(items: readonly ReportItem[], r: NetReport): boolean {
  const version = items.filter((x) => x.report.version === r.version);
  const game = version.filter((x) => x.report.game === r.game);
  if (game.length === 0) return new Set(version.map((x) => x.report.game)).size < PARTIES_KEPT;
  if (r.role === 'host') return !game.some((x) => x.report.role === 'host');
  return game.filter((x) => x.report.role === 'guest').length < r.humans - 1;
}

export function mergeReports(existing: readonly unknown[], incoming: readonly unknown[], nowSec: number, tracks: ReadonlySet<string>): Merged {
  const items: ReportItem[] = [];
  const known = new Set<string>();
  for (const e of existing) {
    const x = parseReport(e, nowSec, tracks);
    if (x) items.push(x);
    const id = (e as { id?: unknown } | null)?.id;
    if (typeof id === 'string') known.add(id);
  }
  const fresh: ReportItem[] = [];
  let rejected = 0;
  for (const e of incoming) {
    const id = (e as { id?: unknown } | null)?.id;
    if (typeof id === 'string' && known.has(id)) continue; // le même, reçu d'un autre relais ou déjà archivé
    const x = parseReport(e, nowSec, tracks);
    if (!x) {
      rejected++;
      continue;
    }
    known.add(x.ev.id);
    fresh.push(x);
  }
  fresh.sort((a, b) => a.ev.created_at - b.ev.created_at || (a.ev.id < b.ev.id ? -1 : 1));
  const append: string[] = [];
  for (const x of fresh) {
    if (append.length >= APPEND_MAX || !room(items, x.report)) {
      rejected++;
      continue;
    }
    items.push(x);
    append.push(archiveLine(x.ev));
  }
  return { items, append, rejected };
}

const CAUSE = { ok: 'rien d’anormal', network: 'réseau', device: 'appareil', host: 'hôte' } as const;
const DEVICE = { phone: 'téléphone', computer: 'ordinateur' } as const;

function median(v: readonly number[]): number {
  if (v.length === 0) return 0;
  const s = v.slice().sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const mid = (l: readonly NetReport[], f: (r: NetReport) => number): string => (l.length ? String(Math.round(median(l.map(f)))) : '–');

function link(r: NetReport): string {
  const parts = [['direct', r.directPct], ['TURN', r.turnPct], ['relais', r.relayPct]] as const;
  const used = parts.filter(([, p]) => p > 0);
  return used.map(([n, p]) => (used.length > 1 ? `${n} ${p} %` : n)).join(' + ') || '–';
}

function row(r: NetReport, n: number): string {
  const guest = r.role === 'guest';
  const cells = [
    `${n}`,
    `${r.track}${r.variant === 'normal' ? '' : ` (${r.variant})`} ${r.cc}${r.mode === 'teams' ? ' coalitions' : ''}`,
    `${r.humans} + ${r.bots}`,
    guest ? 'invité' : '**hôte**',
    `${DEVICE[r.device]} ${r.browser}`,
    link(r),
    CAUSE[r.cause],
    `${r.badNetworkS} / ${r.badDeviceS} / ${r.badHostS} sur ${r.seconds}`,
    `${r.latencyMs} (${r.latencyMaxMs})`,
    guest ? `${r.jitterMs} (${r.jitterMaxMs})` : '–',
    `${r.silenceMs} (${r.stalls})`,
    `${r.fps} (${r.longestFrameMs})`,
    guest ? `${r.fixesPerMin}/min, ${r.jumps} sauts` : `entrées : ${r.lateInputs} en retard, ${r.skippedInputs} sautées, ${r.resyncs} recalages`,
  ];
  return `| ${cells.join(' | ')} |`;
}

function synthesis(l: readonly NetReport[], games: number): string {
  const causes = (['network', 'device', 'host', 'ok'] as const).map((c) => [c, l.filter((r) => r.cause === c).length] as const).filter(([, n]) => n > 0);
  const hosts = l.filter((r) => r.role === 'host');
  const guests = l.filter((r) => r.role === 'guest');
  const relayed = l.filter((r) => r.relayPct > 0).length;
  const side = (x: readonly NetReport[]): string => `${mid(x, (r) => r.fps)} images/s, image la plus longue ${mid(x, (r) => r.longestFrameMs)} ms, silence ${mid(x, (r) => r.silenceMs)} ms`;
  return (
    `**Synthèse** : ${games} partie(s), ${l.length} bilan(s). Causes : ${causes.map(([c, n]) => `${CAUSE[c]} ${n}`).join(', ')}. ` +
    `Par relais : ${relayed} sur ${l.length}. Médianes, hôtes : ${side(hosts)} ; invités : ${side(guests)}, latence ${mid(guests, (r) => r.latencyMs)} ms, gigue ${mid(guests, (r) => r.jitterMs ?? 0)} ms.`
  );
}

/** `version` : une seule version (affichage à la demande). */
export function renderReports(items: readonly ReportItem[], version?: string): string {
  const out = [
    '# Bilans réseau des parties en ligne',
    '',
    `Écrit par \`scripts/net-reports.mjs\` à partir de \`net-reports.jsonl\`. Bilans anonymes, envoyés avec l’accord des joueurs, pour les ${PARTIES_PER_VERSION} premières parties de chaque version (docs/FEEDBACK.md). Ils viennent de postes inconnus : ce sont des indices, pas des preuves.`,
    '',
    'Joueurs : humains + bots. Gêne : secondes gênées par le réseau / l’appareil / l’hôte. Latence, gigue : moyenne (pire), en ms. Silence : le plus long, en ms (nombre de blocages). Images : par seconde (la plus longue, en ms).',
    '',
  ];
  // Dernière version recueillie en tête.
  const versions = [...new Set(items.map((x) => x.report.version).reverse())].filter((v) => !version || v === version);
  if (versions.length === 0) out.push('_Aucun bilan pour l’instant._', '');
  for (const v of versions) {
    const list = items.filter((x) => x.report.version === v).map((x) => x.report);
    const games = [...new Set(list.map((r) => r.game))];
    out.push(`## ${v}`, '', synthesis(list, games.length), '');
    out.push('| Partie | Circuit | Joueurs | Rôle | Appareil | Liaison | Cause | Gêne (s) | Latence | Gigue | Silence | Images | Corrections |', '|---:|---|---|---|---|---|---|---|---|---|---|---|---|');
    games.forEach((g, i) => {
      const players = list.filter((r) => r.game === g).sort((a, b) => Number(b.role === 'host') - Number(a.role === 'host'));
      for (const r of players) out.push(row(r, i + 1));
    });
    out.push('');
  }
  return out.join('\n');
}
