/**
 * Page publique `feedback.html` : retours des joueurs lus sur les relais Nostr + archive figée du dépôt,
 * vérifiés (signature, PoW, schéma), masquage / remerciements du PO appliqués, regroupés par catégorie
 * puis par circuit, doublons fusionnés, filtres et tableau des contributeurs. Aucun texte externe n'est
 * inséré en HTML : tout passe par `textContent`.
 */
import './page.css';
import { CATEGORIES, FEEDBACK_KIND, FEEDBACK_POW, REACTION_POW } from './config';
import { FeedbackIdentity } from './identity';
import { displayName, FeedbackStore, type Cluster, type SortMode, type ViewFilter } from './model';
import { FeedbackRelayClient } from './relayClient';
import { loadArchive, loadCredits, loadHidden } from './remote';
import { FeedbackSender } from './send';

export interface FeedbackPageDebug {
  ready: boolean;
  eose: boolean;
  archive: number;
  items: number;
  groups: { cat: string; tracks: { name: string; clusters: { text: string; who: string; dupes: number; support: number }[] }[] }[];
  contributors: { name: string; count: number; plusOnes: number; credited: boolean }[];
}

declare global {
  interface Window {
    __feedbackPage?: FeedbackPageDebug;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement | null, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

function option(sel: HTMLSelectElement, value: string, label: string): void {
  const o = el('option', '', sel, label);
  o.value = value;
}

const root = document.getElementById('fb-page') ?? document.body;
const store = new FeedbackStore();
const relays = new FeedbackRelayClient();
const sender = new FeedbackSender(new FeedbackIdentity(), relays);
const dbg: FeedbackPageDebug = { ready: false, eose: false, archive: -1, items: 0, groups: [], contributors: [] };
window.__feedbackPage = dbg;

/* ── Squelette ── */
const head = el('header', 'fp-head', root);
el('h1', '', head, '💬 Élysée Kart — Retours de la communauté');
const intro = el('p', 'fp-intro', head);
intro.append(
  'Retours envoyés depuis le jeu (bouton « 💬 Retour »). Chacun est signé par la clé de son auteur et ne peut plus être modifié : ',
  'le pseudo est suivi des 4 premiers caractères de sa clé (« Pseudo#abcd ») pour qu’on ne puisse pas l’usurper. ',
);
const back = el('a', '', intro, '← Retour au jeu');
back.href = './';

const controls = el('div', 'fp-controls', root);
const sortSel = el('select', '', el('label', '', controls, 'Tri '));
option(sortSel, 'recent', 'Plus récents');
option(sortSel, 'votes', 'Plus soutenus (+1)');
const catSel = el('select', '', el('label', '', controls, 'Catégorie '));
catSel.dataset.testid = 'fp-cat';
option(catSel, '', 'Toutes');
for (const c of CATEGORIES) option(catSel, c.id, `${c.icon} ${c.label}`);
const periodSel = el('select', '', el('label', '', controls, 'Période '));
option(periodSel, '0', 'Depuis le début');
option(periodSel, '7', '7 derniers jours');
option(periodSel, '30', '30 derniers jours');
option(periodSel, '90', '90 derniers jours');
const whoInput = el('input', '', el('label', '', controls, 'Pseudo '));
whoInput.placeholder = 'Pseudo ou #abcd';
whoInput.dataset.testid = 'fp-who';

const status = el('p', 'fp-status', root);
status.dataset.testid = 'fp-status';
const groupsEl = el('main', 'fp-groups', root);
groupsEl.dataset.testid = 'fp-groups';
const contribHead = el('h2', '', root, '🏅 Contributeurs');
contribHead.id = 'contributeurs';
const contribTable = el('table', 'fp-contrib', root);
contribTable.dataset.testid = 'fp-contrib';
const foot = el('footer', 'fp-foot', root);
foot.append(
  `Technique : événements Nostr kind ${FEEDBACK_KIND} (non remplaçables) et « +1 » kind 7 (NIP-25), avec preuve de travail NIP-13 (${FEEDBACK_POW} bits pour un retour, ${REACTION_POW} pour un +1), lus sur des relais publics. `,
  'Les retours ignorés : signature invalide, preuve de travail insuffisante, texte hors limites, au-delà de 5 par auteur et par jour. ',
  'Une archive quotidienne signée est conservée dans le dépôt (feedback/archive.jsonl).',
);

/* ── Rendu ── */
let lastPlusOneError = '';

function stars(n: number | null): string {
  return n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '';
}

function fmtDate(sec: number): string {
  const d = new Date(sec * 1000);
  return `${d.toLocaleDateString('fr-FR')} ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

function card(c: Cluster): HTMLElement {
  const f = c.primary;
  const a = el('article', 'fp-card', null);
  a.dataset.id = f.id;
  const h = el('div', 'fp-card-head', a);
  const who = el('b', 'fp-who', h, displayName(f.nick, f.pubkey));
  who.title = `Clé publique : ${f.pubkey}`;
  if (store.isCredited(f.pubkey)) el('span', 'fp-star', h, '⭐').title = 'Contributeur remercié';
  el('time', '', h, fmtDate(f.at));
  if (f.rating) el('span', 'fp-rating', h, stars(f.rating)).title = `${f.rating}/5`;
  el('p', 'fp-text', a, f.text);
  const meta = [f.ctx.diff, f.ctx.mode, f.ctx.dev === 'mobile' ? 'mobile' : 'ordinateur', f.ctx.ver ? `v${f.ctx.ver}` : '', f.ctx.fps ? `${f.ctx.fps} FPS` : ''].filter(Boolean).join(' · ');
  const ft = el('div', 'fp-card-foot', a);
  el('span', 'fp-meta', ft, meta);
  if (c.items.length > 1) {
    const d = el('details', 'fp-dupes', a);
    el('summary', '', d, `Aussi signalé par ${c.items.length - 1} autre(s) retour(s)`);
    for (const o of c.items.slice(1)) el('p', 'fp-dupe', d, `${displayName(o.nick, o.pubkey)} (${fmtDate(o.at)}) : ${o.text}`);
  }
  const plus = el('button', 'fp-plus', ft, `+1 · ${c.supporters.size}`);
  plus.type = 'button';
  plus.title = 'Soutenir ce retour (signé par ta clé locale, un seul +1 par retour)';
  if (sender.identity.hasVoted(f.id)) {
    plus.disabled = true;
    plus.classList.add('voted');
  }
  plus.addEventListener('click', () => {
    plus.disabled = true;
    plus.textContent = '…';
    sender
      .plusOne(f)
      .then((r) => {
        store.add(r.event);
        lastPlusOneError = '';
        render();
      })
      .catch((e: unknown) => {
        lastPlusOneError = e instanceof Error ? e.message : String(e);
        render();
      });
  });
  return a;
}

function filter(): ViewFilter {
  const days = Number(periodSel.value);
  return { cat: catSel.value || undefined, sinceSec: days ? Math.floor(Date.now() / 1000) - days * 86400 : undefined, who: whoInput.value || undefined };
}

function render(): void {
  const sort = sortSel.value as SortMode;
  const groups = store.grouped(filter(), sort);
  const nodes: HTMLElement[] = [];
  dbg.groups = [];
  for (const g of groups) {
    const sec = el('section', 'fp-cat', null);
    sec.dataset.cat = g.cat;
    el('h2', '', sec, `${CATEGORIES.find((c) => c.id === g.cat)?.icon ?? ''} ${g.label} (${g.count})`);
    const dg: FeedbackPageDebug['groups'][number] = { cat: g.cat, tracks: [] };
    for (const t of g.tracks) {
      const ts = el('div', 'fp-track', sec);
      ts.dataset.track = t.track;
      el('h3', '', ts, `${t.name} (${t.clusters.reduce((s, c) => s + c.items.length, 0)})`);
      for (const c of t.clusters) ts.appendChild(card(c));
      dg.tracks.push({
        name: t.name,
        clusters: t.clusters.map((c) => ({ text: c.primary.text, who: displayName(c.primary.nick, c.primary.pubkey), dupes: c.items.length - 1, support: c.supporters.size })),
      });
    }
    dbg.groups.push(dg);
    nodes.push(sec);
  }
  if (!nodes.length) nodes.push(el('p', 'fp-empty', null, dbg.eose || dbg.archive >= 0 ? 'Aucun retour ne correspond.' : 'Chargement des retours…'));
  groupsEl.replaceChildren(...nodes);

  const contributors = store.contributors();
  dbg.contributors = contributors.map((c) => ({ name: c.name, count: c.count, plusOnes: c.plusOnes, credited: c.credits.length > 0 }));
  const rows: HTMLElement[] = [];
  const hr = el('tr', '', null);
  for (const h of ['Pseudo', 'Retours', '+1 reçus', 'Remerciements']) el('th', '', hr, h);
  rows.push(hr);
  for (const c of contributors) {
    const tr = el('tr', '', null);
    const td = el('td', '', tr, c.name + (c.credits.length ? ' ⭐' : ''));
    td.title = `Clé publique : ${c.pubkey}`;
    el('td', 'num', tr, String(c.count));
    el('td', 'num', tr, String(c.plusOnes));
    el('td', '', tr, c.credits.map((k) => k.note).join(' ; '));
    rows.push(tr);
  }
  contribTable.replaceChildren(...rows);

  dbg.items = store.visibleItems().length;
  const parts = [`${dbg.items} retour(s) visible(s)`, dbg.eose ? 'relais : historique reçu, suivi en direct' : 'relais : connexion…', dbg.archive >= 0 ? `archive du dépôt : ${dbg.archive} événement(s)` : 'archive du dépôt : indisponible'];
  if (lastPlusOneError) parts.push(`+1 : ${lastPlusOneError}`);
  status.textContent = parts.join(' · ');
}

let pending: ReturnType<typeof setTimeout> | null = null;
function scheduleRender(): void {
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    render();
  }, 250);
}

for (const c of [sortSel, catSel, periodSel]) c.addEventListener('change', render);
whoInput.addEventListener('input', scheduleRender);

/* ── Chargement ── */
render();
void Promise.all([loadHidden(), loadCredits()]).then(([hidden, credits]) => {
  store.mod = hidden;
  store.credits = credits;
  scheduleRender();
});
void loadArchive().then((events) => {
  dbg.archive = events?.length ?? -1;
  // Archive figée : date de référence lointaine (déjà vérifiée à l'archivage, revérifiée ici).
  for (const e of events ?? []) store.add(e, Number.MAX_SAFE_INTEGER / 2);
  scheduleRender();
});
relays.subscribe(
  (e) => {
    if (store.add(e)) scheduleRender();
  },
  () => {
    dbg.eose = true;
    dbg.ready = true;
    scheduleRender();
  },
);
// Relais muets : la page devient « prête » quand même (affichage de l'archive seule).
setTimeout(() => {
  dbg.ready = true;
  scheduleRender();
}, 10_000);
