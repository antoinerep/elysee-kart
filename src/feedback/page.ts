/**
 * Page publique `feedback.html` : retours des joueurs lus sur les relais Nostr + archive figée du dépôt,
 * vérifiés (signature, PoW, schéma), masquage / remerciements du PO appliqués, regroupés par catégorie
 * puis par circuit, doublons fusionnés, filtres et tableau des contributeurs. Aucun texte externe n'est
 * inséré en HTML : tout passe par `textContent`.
 *
 * Menu d'admin (`feedback.html#admin`, lien « Admin » en bas de page) : clé d'admin locale (`admin.ts`),
 * reconnue si sa clé publique figure dans `feedback/admins.json` ; masquer / rétablir = événement signé
 * publié sur les relais (docs/FEEDBACK.md § Sécurité de l'admin). Le panneau ne contient aucun secret.
 */
import './page.css';
import { AdminKey } from './admin';
import { CATEGORIES, FEEDBACK_KIND, FEEDBACK_POW, MOD_KIND, REACTION_POW } from './config';
import { FeedbackIdentity } from './identity';
import { displayName, FeedbackStore, type Cluster, type FeedbackItem, type ModActionKind, type SortMode, type ViewFilter } from './model';
import { FeedbackRelayClient } from './relayClient';
import { loadAdmins, loadArchive, loadCredits, loadHidden } from './remote';
import { FeedbackSender } from './send';
import { fmtDate as fmtDay, fmtTimeOfDay, t, tIf } from '../i18n';
import { trackLabel } from '../i18n/names';
import { addPageLang } from '../ui/LangSelector';

export interface FeedbackPageDebug {
  ready: boolean;
  eose: boolean;
  archive: number;
  items: number;
  groups: { cat: string; tracks: { name: string; clusters: { text: string; who: string; dupes: number; support: number }[] }[] }[];
  contributors: { name: string; count: number; plusOnes: number; credited: boolean }[];
  admin: { status: 'loading' | 'ok' | 'error'; admins: number; hasKey: boolean; pubkey: string; recognized: boolean; actions: number; hidden: number; lastMessage: string };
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
const admin = new AdminKey();
const dbg: FeedbackPageDebug = {
  ready: false,
  eose: false,
  archive: -1,
  items: 0,
  groups: [],
  contributors: [],
  admin: { status: 'loading', admins: 0, hasKey: admin.hasKey, pubkey: admin.pubkey, recognized: false, actions: 0, hidden: 0, lastMessage: '' },
};
window.__feedbackPage = dbg;

/* ── Squelette ── */
const head = el('header', 'fp-head', root);
el('h1', '', head, t('fp.title'));
const intro = el('p', 'fp-intro', head);
intro.append(`${t('fp.intro1')} `);
const back = el('a', '', intro, t('fp.back'));
back.href = './';
addPageLang(head);

const adminEl = el('section', 'fp-admin', root);
adminEl.id = 'admin';
adminEl.dataset.testid = 'fp-admin';
adminEl.hidden = true;

const controls = el('div', 'fp-controls', root);
const sortSel = el('select', '', el('label', '', controls, `${t('fp.sort')} `));
option(sortSel, 'recent', t('fp.recent'));
option(sortSel, 'votes', t('fp.votes'));
const catSel = el('select', '', el('label', '', controls, `${t('fb.category')} `));
catSel.dataset.testid = 'fp-cat';
option(catSel, '', t('fp.all'));
for (const c of CATEGORIES) option(catSel, c.id, `${c.icon} ${c.label}`);
const periodSel = el('select', '', el('label', '', controls, `${t('fp.period')} `));
option(periodSel, '0', t('fp.sinceStart'));
option(periodSel, '7', t('fp.days', { n: 7 }));
option(periodSel, '30', t('fp.days', { n: 30 }));
option(periodSel, '90', t('fp.days', { n: 90 }));
const whoInput = el('input', '', el('label', '', controls, `${t('fb.nick')} `));
whoInput.placeholder = t('fp.whoHint');
whoInput.dataset.testid = 'fp-who';
const showHiddenLabel = el('label', 'fp-admin-only', controls);
const showHidden = el('input', '', showHiddenLabel);
showHidden.type = 'checkbox';
showHidden.dataset.testid = 'fp-show-hidden';
showHiddenLabel.append(` ${t('fp.showHidden')}`);
showHiddenLabel.hidden = true;

const status = el('p', 'fp-status', root);
status.dataset.testid = 'fp-status';
const groupsEl = el('main', 'fp-groups', root);
groupsEl.dataset.testid = 'fp-groups';
const contribHead = el('h2', '', root, t('fp.contributors'));
contribHead.id = 'contributeurs';
const contribTable = el('table', 'fp-contrib', root);
contribTable.dataset.testid = 'fp-contrib';
const foot = el('footer', 'fp-foot', root);
foot.append(t('fp.foot', { kind: FEEDBACK_KIND, pow: FEEDBACK_POW, pow1: REACTION_POW, mod: MOD_KIND }));
const adminLink = el('a', 'fp-admin-link', foot, t('ad.link'));
adminLink.href = '#admin';
adminLink.dataset.testid = 'fp-admin-link';

/* ── Administration (modération signée) ── */
let adminsStatus: 'loading' | 'ok' | 'error' = 'loading';
let adminMsg = '';
let exportShown = false;
/** Confirmation en cours (clé = action:cible), conservée d'un rendu à l'autre. */
let draft: { key: string; reason: string } | null = null;
let publishing = false;

function isAdmin(): boolean {
  return adminsStatus === 'ok' && admin.hasKey && store.admins.has(admin.pubkey);
}

function btn(parent: HTMLElement, label: string, testid: string, onClick: () => void, cls = 'fp-btn'): HTMLButtonElement {
  const b = el('button', cls, parent, label);
  b.type = 'button';
  b.dataset.testid = testid;
  b.addEventListener('click', onClick);
  return b;
}

async function publishMod(target: { type: 'e' | 'p'; value: string }, action: ModActionKind, reason: string): Promise<void> {
  if (!isAdmin() || publishing) return;
  publishing = true;
  adminMsg = t('ad.publishing');
  render();
  try {
    // « Dernière action gagne » à la seconde près : une action doit être strictement plus récente que la
    // précédente sur la même cible (masquer puis rétablir dans la même seconde).
    let at = Math.floor(Date.now() / 1000);
    for (const a of store.adminActions()) if (a.target.type === target.type && a.target.value === target.value) at = Math.max(at, a.at + 1);
    const ev = admin.signAction(target, action, reason, at);
    const r = await relays.publish(ev);
    if (r.ok > 0) {
      store.add(ev);
      adminMsg = t(action === 'hide' ? 'ad.didHide' : 'ad.didRestore', { ok: r.ok, total: r.total });
      draft = null;
    } else adminMsg = t('ad.failRelay', { why: r.errors[0] ?? t('ad.net') });
  } catch (e) {
    adminMsg = t('ad.fail', { why: e instanceof Error ? e.message : String(e) });
  } finally {
    publishing = false;
    render();
  }
}

function copyText(text: string, done: (ok: boolean) => void): void {
  try {
    void navigator.clipboard.writeText(text).then(
      () => done(true),
      () => done(false),
    );
  } catch {
    done(false);
  }
}

function renderAdmin(): void {
  const visible = location.hash === '#admin';
  adminEl.hidden = !visible;
  showHiddenLabel.hidden = !isAdmin();
  if (!isAdmin()) showHidden.checked = false;
  if (!visible) return;
  const nodes: HTMLElement[] = [];
  const box = el('div', 'fp-admin-box', null);
  nodes.push(box);
  el('h2', '', box, t('ad.title'));
  el(
    'p',
    'fp-admin-help',
    box,
    t('ad.help'),
  );

  // État
  const st = el('p', 'fp-admin-status', box);
  st.dataset.testid = 'fp-admin-status';
  if (!admin.hasKey) st.textContent = t('ad.noKey');
  else if (adminsStatus === 'loading') st.textContent = t('ad.checking');
  else if (adminsStatus === 'error') st.textContent = t('ad.unreachable');
  else if (isAdmin()) st.textContent = t('ad.ok');
  else st.textContent = t('ad.notListed');
  st.classList.toggle('ok', isAdmin());

  if (admin.hasKey) {
    const pk = el('div', 'fp-admin-key', box);
    el('span', '', pk, t('ad.pubkey'));
    const code = el('code', '', pk, admin.npub);
    code.dataset.testid = 'fp-admin-npub';
    const copy = btn(pk, t('ws.copy'), 'fp-admin-copy', () =>
      copyText(admin.npub, (ok) => {
        copy.textContent = ok ? t('ad.copied') : t('ad.copyHand');
      }),
    );
    if (adminsStatus === 'ok' && !isAdmin()) {
      const how = el('ol', 'fp-admin-how', box);
      el('li', '', how, t('ad.how1'));
      el('li', '', how, t('ad.how2'));
      el('li', '', how, t('ad.how3'));
    }
    const warn = el('p', 'fp-admin-warn', box, t('ad.backup'));
    warn.dataset.testid = 'fp-admin-warn';
    const row = el('div', 'fp-admin-row', box);
    btn(row, exportShown ? t('ad.hideKey') : t('ad.export'), 'fp-admin-export', () => {
      exportShown = !exportShown;
      render();
    });
    btn(row, t('ad.forget'), 'fp-admin-forget', () => {
      if (!window.confirm(t('ad.forgetSure'))) return;
      admin.forget();
      exportShown = false;
      adminMsg = t('ad.forgotten');
      render();
    });
    if (exportShown) {
      const sec = el('code', 'fp-admin-secret', box, admin.exportKey());
      sec.dataset.testid = 'fp-admin-nsec';
    }
  } else {
    const row = el('div', 'fp-admin-row', box);
    btn(row, t('ad.create'), 'fp-admin-create', () => {
      admin.create();
      exportShown = false;
      adminMsg = t('ad.created');
      render();
    });
    const imp = el('div', 'fp-admin-import', box);
    const input = el('input', '', imp);
    input.type = 'password';
    input.autocomplete = 'off';
    input.placeholder = t('ad.importHint');
    input.dataset.testid = 'fp-admin-import-input';
    btn(imp, t('ad.import'), 'fp-admin-import', () => {
      if (admin.importKey(input.value)) adminMsg = t('ad.imported');
      else adminMsg = t('ad.badKey');
      input.value = '';
      render();
    });
  }

  if (adminMsg) {
    const m = el('p', 'fp-admin-msg', box, adminMsg);
    m.dataset.testid = 'fp-admin-msg';
  }

  // Journal des actions des admins listés.
  const actions = store.adminActions();
  if (actions.length) {
    const d = el('details', 'fp-admin-log', box);
    el('summary', '', d, t('ad.log', { n: actions.length }));
    const ul = el('ul', '', d);
    for (const a of actions.slice(0, 50)) {
      const item = a.target.type === 'e' ? store.getItem(a.target.value) : undefined;
      const what =
        a.target.type === 'p'
          ? t('ad.author', { id: a.target.value.slice(0, 4) })
          : item
            ? t('line.quote', { text: `${item.text.slice(0, 60)}${item.text.length > 60 ? '…' : ''}` })
            : t('ad.event', { id: a.target.value.slice(0, 12) });
      el('li', '', ul, `${fmtDate(a.at)} · ${a.action === 'hide' ? t('ad.hidden') : t('ad.restored')} · ${what}${a.reason ? ` · ${t('ad.reasonIs', { r: a.reason })}` : ''} · ${t('ad.by', { id: a.pubkey.slice(0, 8) })}`);
    }
  }
  adminEl.replaceChildren(...nodes);
}

/** Boutons de modération d'une carte (admin reconnu seulement). */
function modControls(f: FeedbackItem, parent: HTMLElement): void {
  const bar = el('div', 'fp-mod', parent);
  bar.dataset.testid = 'fp-mod';
  const cause = store.hiddenCause(f.id, f.pubkey);
  const ask = (action: ModActionKind, type: 'e' | 'p', label: string): void => {
    const key = `${action}:${type}:${type === 'e' ? f.id : f.pubkey}`;
    btn(bar, label, `fp-mod-${action}-${type}`, () => {
      draft = { key, reason: '' };
      render();
    });
    if (draft?.key !== key) return;
    const form = el('div', 'fp-mod-confirm', parent);
    form.dataset.testid = 'fp-mod-confirm';
    el(
      'p',
      '',
      form,
      action === 'hide'
        ? type === 'e'
          ? t('ad.hideOne')
          : t('ad.hideAll', { name: displayName(f.nick, f.pubkey) })
        : type === 'e'
          ? t('ad.restoreOne')
          : t('ad.restoreAll', { name: displayName(f.nick, f.pubkey) }),
    );
    const reason = el('input', '', form);
    reason.placeholder = t('ad.reason');
    reason.maxLength = 200;
    reason.value = draft.reason;
    reason.dataset.testid = 'fp-mod-reason';
    reason.addEventListener('input', () => {
      if (draft) draft.reason = reason.value;
    });
    const ok = btn(form, publishing ? t('ad.publishingBtn') : t('ad.confirm'), 'fp-mod-ok', () => void publishMod({ type, value: type === 'e' ? f.id : f.pubkey }, action, reason.value));
    ok.disabled = publishing;
    btn(form, t('ui.cancel'), 'fp-mod-cancel', () => {
      draft = null;
      render();
    });
  };
  if (cause.byFile || cause.byId || cause.byAuthor) {
    const why = [cause.byId ? t('ad.thisOne') : '', cause.byAuthor ? t('ad.itsAuthor') : '', cause.byFile ? t('ad.file') : ''].filter(Boolean).join(' + ');
    el('span', 'fp-hidden-badge', bar, t('ad.hiddenBadge', { why }));
    if (cause.byId) ask('unhide', 'e', t('ad.restore'));
    if (cause.byAuthor) ask('unhide', 'p', t('ad.restoreAuthor'));
  } else {
    ask('hide', 'e', t('ad.hide'));
    ask('hide', 'p', t('ad.hideAuthor'));
  }
}

/* ── Rendu ── */
let lastPlusOneError = '';

function stars(n: number | null): string {
  return n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '';
}

function fmtDate(sec: number): string {
  const d = new Date(sec * 1000);
  return `${fmtDay(d)} ${fmtTimeOfDay(d)}`;
}

function card(c: Cluster): HTMLElement {
  const f = c.primary;
  const a = el('article', 'fp-card', null);
  a.dataset.id = f.id;
  const h = el('div', 'fp-card-head', a);
  const who = el('b', 'fp-who', h, displayName(f.nick, f.pubkey));
  who.title = t('fp.pubkey', { key: f.pubkey });
  if (store.isCredited(f.pubkey)) el('span', 'fp-star', h, '⭐').title = t('fp.credited');
  el('time', '', h, fmtDate(f.at));
  if (f.rating) el('span', 'fp-rating', h, stars(f.rating)).title = `${f.rating}/5`;
  el('p', 'fp-text', a, f.text);
  const meta = [f.ctx.diff, tIf(`fb.mode.${f.ctx.mode}`) ?? f.ctx.mode, f.ctx.dev === 'mobile' ? t('fb.mobile') : t('fb.computer'), f.ctx.ver ? `v${f.ctx.ver}` : '', f.ctx.fps ? `${f.ctx.fps} FPS` : ''].filter(Boolean).join(' · ');
  const ft = el('div', 'fp-card-foot', a);
  el('span', 'fp-meta', ft, meta);
  if (c.items.length > 1) {
    const d = el('details', 'fp-dupes', a);
    el('summary', '', d, t('fp.dupes', { n: c.items.length - 1 }));
    for (const o of c.items.slice(1)) el('p', 'fp-dupe', d, `${displayName(o.nick, o.pubkey)} (${fmtDate(o.at)}) : ${o.text}`);
  }
  if (isAdmin()) {
    if (store.isHidden(f.id, f.pubkey)) a.classList.add('fp-hidden');
    modControls(f, a);
  }
  const plus = el('button', 'fp-plus', ft, `+1 · ${c.supporters.size}`);
  plus.type = 'button';
  plus.title = t('fp.plusHint');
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
  return {
    cat: catSel.value || undefined,
    sinceSec: days ? Math.floor(Date.now() / 1000) - days * 86400 : undefined,
    who: whoInput.value || undefined,
    includeHidden: isAdmin() && showHidden.checked,
  };
}

function render(): void {
  // Ne pas reconstruire sous les doigts de l'admin pendant qu'il tape un motif.
  const focused = document.activeElement instanceof HTMLInputElement && document.activeElement.dataset.testid === 'fp-mod-reason';
  renderAdmin();
  const sort = sortSel.value as SortMode;
  const groups = store.grouped(filter(), sort);
  const nodes: HTMLElement[] = [];
  dbg.groups = [];
  for (const g of groups) {
    const sec = el('section', 'fp-cat', null);
    sec.dataset.cat = g.cat;
    el('h2', '', sec, `${CATEGORIES.find((c) => c.id === g.cat)?.icon ?? ''} ${g.label} (${g.count})`);
    const dg: FeedbackPageDebug['groups'][number] = { cat: g.cat, tracks: [] };
    for (const tr of g.tracks) {
      const ts = el('div', 'fp-track', sec);
      ts.dataset.track = tr.track;
      el('h3', '', ts, `${trackLabel(tr.track, tr.name)} (${tr.clusters.reduce((s, c) => s + c.items.length, 0)})`);
      for (const c of tr.clusters) ts.appendChild(card(c));
      dg.tracks.push({
        name: tr.name,
        clusters: tr.clusters.map((c) => ({ text: c.primary.text, who: displayName(c.primary.nick, c.primary.pubkey), dupes: c.items.length - 1, support: c.supporters.size })),
      });
    }
    dbg.groups.push(dg);
    nodes.push(sec);
  }
  if (!nodes.length) nodes.push(el('p', 'fp-empty', null, dbg.eose || dbg.archive >= 0 ? t('fp.none') : t('fp.loading')));
  groupsEl.replaceChildren(...nodes);

  const contributors = store.contributors();
  dbg.contributors = contributors.map((c) => ({ name: c.name, count: c.count, plusOnes: c.plusOnes, credited: c.credits.length > 0 }));
  const rows: HTMLElement[] = [];
  const hr = el('tr', '', null);
  for (const h of [t('fb.nick'), t('fp.th.count'), t('fp.th.plus'), t('fb.thanks')]) el('th', '', hr, h);
  rows.push(hr);
  for (const c of contributors) {
    const tr = el('tr', '', null);
    const td = el('td', '', tr, c.name + (c.credits.length ? ' ⭐' : ''));
    td.title = t('fp.pubkey', { key: c.pubkey });
    el('td', 'num', tr, String(c.count));
    el('td', 'num', tr, String(c.plusOnes));
    el('td', '', tr, c.credits.map((k) => k.note).join(' ; '));
    rows.push(tr);
  }
  contribTable.replaceChildren(...rows);

  dbg.items = store.visibleItems().length;
  dbg.admin = {
    status: adminsStatus,
    admins: store.admins.size,
    hasKey: admin.hasKey,
    pubkey: admin.pubkey,
    recognized: isAdmin(),
    actions: store.adminActions().length,
    hidden: store.hiddenItems().length,
    lastMessage: adminMsg,
  };
  if (focused) groupsEl.querySelector<HTMLInputElement>('[data-testid=fp-mod-reason]')?.focus();
  const parts = [t('fp.visible', { n: dbg.items }), dbg.eose ? t('fp.relayOk') : t('fp.relayWait'), dbg.archive >= 0 ? t('fp.archive', { n: dbg.archive }) : t('fp.noArchive')];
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

for (const c of [sortSel, catSel, periodSel, showHidden]) c.addEventListener('change', render);
window.addEventListener('hashchange', render);
whoInput.addEventListener('input', scheduleRender);

/* ── Chargement ── */
render();
void Promise.all([loadHidden(), loadCredits()]).then(([hidden, credits]) => {
  store.mod = hidden;
  store.credits = credits;
  scheduleRender();
});
// Clés d'admin : seules leurs actions signées sont demandées aux relais (filtre `authors`) et appliquées.
void loadAdmins().then(({ admins, ok }) => {
  store.admins = admins;
  adminsStatus = ok ? 'ok' : 'error';
  relays.subscribeModeration(admins, (e) => {
    if (store.add(e)) scheduleRender();
  });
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
