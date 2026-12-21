/**
 * Archive figée + résumé lisible (utilisés par `scripts/feedback-digest.mjs`, sans accès fichier ici) :
 *  - `feedback/archive.jsonl` : une ligne JSON par événement signé vérifié (retour, « +1 » ou action de
 *    modération d'une clé de `admins.json`), en ajout
 *    seul — les lignes existantes ne sont jamais réécrites ; l'historique git + les signatures prouvent
 *    que rien n'a été altéré ;
 *  - `feedback/DIGEST.md` : retours visibles regroupés par catégorie puis circuit, doublons fusionnés,
 *    contributeurs ; masquage (`hidden.json` + actions signées des admins) et remerciements appliqués.
 */
import { CATEGORIES, FEEDBACK_POW, MOD_KIND, REACTION_POW } from './config';
import { displayName, FeedbackStore, isEventShape, type Credit, type Moderation, type SignedEvent } from './model';

/** Ligne d'archive canonique (ordre des clés fixe). */
export function archiveLine(e: SignedEvent): string {
  return JSON.stringify({ id: e.id, pubkey: e.pubkey, created_at: e.created_at, kind: e.kind, tags: e.tags, content: e.content, sig: e.sig });
}

export interface MergeResult {
  store: FeedbackStore;
  /** Lignes à AJOUTER à la fin de l'archive (événements nouveaux et valides), triées par date. */
  append: string[];
  /** Événements de l'archive existante (lignes lisibles). */
  archived: number;
  /** Événements entrants rejetés (invalides) ou déjà connus. */
  rejected: number;
  duplicates: number;
}

/**
 * Fusionne l'archive existante (lignes déjà parsées) et les événements entrants (relais / fichier).
 * Les lignes existantes sont relues pour construire la vue mais jamais modifiées. Une action de
 * modération entrante n'est archivée que si son auteur figure dans `admins` (le spam d'actions par des
 * clés quelconques n'entre pas dans le dépôt) ; à l'affichage, `admins.json` est de toute façon revérifié.
 */
export function mergeArchive(existing: readonly unknown[], incoming: readonly unknown[], nowSec: number, admins: ReadonlySet<string> = new Set()): MergeResult {
  const store = new FeedbackStore({ feedbackPow: FEEDBACK_POW, reactionPow: REACTION_POW });
  const known = new Set<string>();
  let archived = 0;
  for (const e of existing) {
    if (!isEventShape(e)) continue;
    archived++;
    known.add(e.id);
    // Date de référence lointaine : une ligne déjà archivée n'est pas refusée pour « date future ».
    store.add(e, Number.MAX_SAFE_INTEGER / 2);
  }
  const fresh: SignedEvent[] = [];
  let rejected = 0;
  let duplicates = 0;
  for (const e of incoming) {
    if (isEventShape(e) && known.has(e.id)) {
      duplicates++;
      continue;
    }
    if (isEventShape(e) && e.kind === MOD_KIND && !admins.has(e.pubkey)) {
      rejected++;
      continue;
    }
    if (isEventShape(e) && store.add(e, nowSec)) {
      known.add(e.id);
      fresh.push(store.raw.get(e.id) as SignedEvent);
    } else rejected++;
  }
  fresh.sort((a, b) => a.created_at - b.created_at || (a.id < b.id ? -1 : 1));
  return { store, append: fresh.map(archiveLine), archived, rejected, duplicates };
}

/**
 * Texte utilisateur sûr dans du Markdown GitHub : une ligne, caractères de mise en forme neutralisés
 * (le texte n'est jamais en début de ligne : `#`, `+`, `-` n'ont pas besoin d'échappement), `@` désamorcé.
 */
export function mdEscape(s: string): string {
  return s
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/([\\`*_[\]<>|~])/g, '\\$1')
    .replace(/@/g, '@\u200b');
}

function day(sec: number): string {
  return new Date(sec * 1000).toISOString().slice(0, 10);
}

/** Ligne de date du résumé (ignorée pour savoir si le résumé a changé). */
export const DIGEST_DATE_PREFIX = '_Généré le ';

export function renderDigest(store: FeedbackStore, nowSec: number): string {
  const groups = store.grouped({}, 'votes');
  const visible = store.visibleItems();
  const hiddenCount = store.hiddenItems().length;
  const all = store.raw.size;
  const lines: string[] = [];
  lines.push('# Retours des joueurs — résumé groupé', '');
  lines.push(`${DIGEST_DATE_PREFIX}${new Date(nowSec * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC par \`scripts/feedback-digest.mjs\`._`, '');
  lines.push(
    `${visible.length} retour(s) visible(s)${hiddenCount ? ` (${hiddenCount} masqué(s) par la modération)` : ''} · ${all} événement(s) signé(s) archivé(s) dans \`feedback/archive.jsonl\` (ajout seul). ` +
      'Tri : nombre de soutiens (« +1 » + doublons d’autres joueurs), puis récence. Consultation en direct : https://antoinerep.github.io/elysee-kart/feedback.html',
    '',
  );
  if (!groups.length) lines.push('_Aucun retour pour l’instant._', '');
  else {
    lines.push('## Sommaire', '');
    for (const g of groups) lines.push(`- ${CATEGORIES.find((c) => c.id === g.cat)?.icon ?? ''} ${g.label} : ${g.count}`);
    lines.push('');
  }
  for (const g of groups) {
    lines.push(`## ${g.label} (${g.count})`, '');
    for (const t of g.tracks) {
      lines.push(`### ${mdEscape(t.name)} (${t.clusters.reduce((s, c) => s + c.items.length, 0)})`, '');
      for (const c of t.clusters) {
        const f = c.primary;
        const star = store.isCredited(f.pubkey) ? ' ⭐' : '';
        const meta = [day(f.at), f.rating ? `note ${f.rating}/5` : '', f.ctx.diff, f.ctx.mode, f.ctx.dev, f.ctx.ver ? `v${f.ctx.ver}` : '', f.ctx.fps ? `${f.ctx.fps} FPS` : ''].filter(Boolean).join(' · ');
        lines.push(`- **[+${c.supporters.size}]** « ${mdEscape(f.text)} » — ${mdEscape(displayName(f.nick, f.pubkey))}${star} · ${mdEscape(meta)} · \`${f.id.slice(0, 12)}\``);
        const others = c.items.slice(1);
        if (others.length) lines.push(`  - aussi signalé par : ${others.map((o) => `${mdEscape(displayName(o.nick, o.pubkey))} (\`${o.id.slice(0, 12)}\`)`).join(', ')}`);
      }
      lines.push('');
    }
  }
  const contributors = store.contributors();
  lines.push('## Contributeurs', '');
  if (!contributors.length) lines.push('_Personne pour l’instant._', '');
  else {
    lines.push('| Pseudo | Retours | +1 reçus | Remerciements | Clé publique (à copier dans credits.json) |', '|---|---:|---:|---|---|');
    for (const c of contributors)
      lines.push(`| ${mdEscape(c.name)}${c.credits.length ? ' ⭐' : ''} | ${c.count} | ${c.plusOnes} | ${c.credits.map((k) => mdEscape(k.note)).join(' ; ')} | \`${c.pubkey}\` |`);
    lines.push('');
  }
  return lines.join('\n');
}

/** Vrai si deux résumés diffèrent autrement que par leur ligne de date. */
export function digestChanged(before: string, after: string): boolean {
  const strip = (s: string): string =>
    s
      .split('\n')
      .filter((l) => !l.startsWith(DIGEST_DATE_PREFIX))
      .join('\n');
  return strip(before) !== strip(after);
}

/** Construit la vue avec masquage (fichier + clés d'admin pour les actions signées) et remerciements. */
export function applyOwnerFiles(store: FeedbackStore, hidden: Moderation, credits: Credit[], admins: ReadonlySet<string> = new Set()): void {
  store.mod = hidden;
  store.credits = credits;
  store.admins = new Set(admins);
}
