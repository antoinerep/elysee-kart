/**
 * Options → Sauvegarde : exporter (fichier, partage, code à copier) et importer par fusion (aperçu, confirmation,
 * annulation). Données : `src/backup/`. Tout texte venu d'une sauvegarde passe par `textContent`.
 */
import '../feedback/feedback.css';
import './backup.css';
import type { MenuAction } from '../core/Input';
import { fmtDate, t } from '../i18n';
import { BACKUP_MAX_CHARS, backupToText, collectBackup, type BackupData, type BackupError } from '../backup/format';
import { applyMerge, planMerge, restore, type Count, type Snapshot } from '../backup/merge';
import { askPersist, backupToCode, canShareBackup, downloadBackup, readBackup, shareBackup } from '../backup/transfer';
import { CUSTOM_MAX_DRIVERS } from '../physics/tuning';
import { MenuGroup } from './MenuGroup';
import { OPTIONS_ENTRIES, TITLE_FOOTER } from './menuTexts';
import { screenBar } from './screenBar';
import { closePanel, openPanel } from './screenStack';

type Step = 'home' | 'code' | 'paste' | 'preview' | 'done';
type Tone = 'ok' | 'error' | '';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent.appendChild(e);
  return e;
}

function openStorage(): Storage | null {
  try {
    localStorage.getItem('');
    return localStorage;
  } catch {
    return null;
  }
}

export class BackupPanel {
  readonly root: HTMLElement;
  /** Le stockage vient de changer (import ou annulation) : le jeu relit ses données. */
  onDataChange: (() => void) | null = null;
  onToggle: ((open: boolean) => void) | null = null;
  private readonly group: MenuGroup;
  private readonly steps = {} as Record<Step, HTMLElement>;
  private readonly file: HTMLInputElement;
  private readonly codeOut: HTMLTextAreaElement;
  private readonly codeIn: HTMLTextAreaElement;
  private readonly previewTitle: HTMLElement;
  private readonly previewList: HTMLElement;
  private readonly settingsBox: HTMLButtonElement;
  private readonly reloadBox: HTMLElement;
  private readonly undoButtons: HTMLButtonElement[] = [];
  private readonly status: HTMLElement;
  private readonly persist: HTMLElement;
  private step: Step = 'home';
  private pending: BackupData | null = null;
  private withSettings = false;
  private before: Snapshot | null = null;
  /** Numéro de la lecture en cours : une réponse tardive (fichier lourd, écran quitté) est ignorée. */
  private reading = 0;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'fb-overlay backup-panel hidden', parent);
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-label', OPTIONS_ENTRIES.backup.label);
    this.root.dataset.testid = 'backup-panel';
    const box = el('div', 'fb-box bk-box', this.root);
    screenBar(this.root, box, el('h2', '', box, OPTIONS_ENTRIES.backup.label), () => this.back());
    this.group = new MenuGroup(this.root);
    for (const s of ['home', 'code', 'paste', 'preview', 'done'] as const) this.steps[s] = el('div', `bk-step bk-${s}`, box);

    const cols = el('div', 'bk-cols', this.steps.home);
    const out = el('section', 'bk-col', cols);
    el('h3', '', out, t('bk.export'));
    el('p', '', out, t('bk.exportText'));
    this.button(out, 'download', t('bk.download'), () => this.exportFile());
    if (canShareBackup()) this.button(out, 'share', t('bk.share'), () => void this.share());
    this.button(out, 'code', t('bk.code'), () => void this.showCode());
    const inc = el('section', 'bk-col', cols);
    el('h3', '', inc, t('bk.import'));
    el('p', '', inc, t('bk.importText'));
    this.button(inc, 'pick', t('bk.pickFile'), () => this.pickFile());
    this.button(inc, 'paste', t('bk.pasteCode'), () => {
      this.codeIn.value = '';
      this.go('paste');
      this.codeIn.focus();
    });
    this.undoButtons.push(this.button(inc, 'undo-home', t('bk.undo'), () => this.undo()));
    el('p', 'bk-note', this.steps.home, t('bk.excluded', { feedback: TITLE_FOOTER.feedback.label }));

    el('p', '', this.steps.code, t('bk.codeText'));
    this.codeOut = this.textarea(this.steps.code, 'backup-code-out', t('bk.code'));
    this.codeOut.readOnly = true;
    this.button(this.steps.code, 'copy', t('bk.copy'), () => void this.copy(), 'go-btn');

    el('p', '', this.steps.paste, t('bk.pasteText'));
    this.codeIn = this.textarea(this.steps.paste, 'backup-code-in', t('bk.pasteCode'));
    this.button(this.steps.paste, 'check', t('bk.check'), () => void this.read(async () => this.codeIn.value), 'go-btn');

    this.previewTitle = el('h3', '', this.steps.preview);
    this.previewList = el('ul', 'bk-list', this.steps.preview);
    this.previewList.dataset.testid = 'backup-preview';
    this.settingsBox = this.button(this.steps.preview, 'settings', t('bk.withSettings'), () => {
      this.withSettings = !this.withSettings;
      this.renderPreview();
    }, 'bk-check');
    this.settingsBox.setAttribute('role', 'checkbox');
    this.button(this.steps.preview, 'confirm', t('bk.confirm'), () => this.confirm(), 'go-btn');

    this.reloadBox = el('div', '', this.steps.done);
    el('p', '', this.reloadBox, t('bk.reloadText'));
    this.button(this.reloadBox, 'reload', t('bk.reload'), () => location.reload(), 'go-btn');
    el('p', '', this.steps.done, t('bk.undoText'));
    this.undoButtons.push(this.button(this.steps.done, 'undo', t('bk.undo'), () => this.undo()));

    this.status = el('p', 'bk-status', box);
    this.status.setAttribute('role', 'status');
    this.status.dataset.testid = 'backup-status';
    this.persist = el('p', 'bk-note', box);
    this.persist.dataset.testid = 'backup-persist';

    this.file = el('input', 'hidden', this.root);
    this.file.type = 'file';
    this.file.accept = '.json,.txt,application/json,text/plain';
    this.file.tabIndex = -1;
    this.file.dataset.testid = 'backup-file';
    this.file.addEventListener('click', (e) => e.stopPropagation());
    this.file.addEventListener('change', () => {
      const f = this.file.files?.[0];
      this.file.value = ''; // le même fichier peut être choisi deux fois de suite
      if (!f) return;
      if (f.size > BACKUP_MAX_CHARS) this.fail('size');
      else void this.read(() => f.text());
    });
  }

  get open(): boolean {
    return !this.root.classList.contains('hidden');
  }

  show(): void {
    if (this.open) return;
    this.persist.textContent = '';
    openPanel(this.root);
    this.go('home');
    this.onToggle?.(true);
  }

  nav(a: MenuAction): void {
    if (!this.group.nav(a)) this.back();
  }

  private back(): void {
    this.reading++;
    if (this.step !== 'home') {
      this.go('home');
      return;
    }
    closePanel(this.root);
    this.onToggle?.(false);
  }

  private button(parent: HTMLElement, id: string, label: string, run: () => void, cls = ''): HTMLButtonElement {
    const b = el('button', `menu-btn bk-btn ${cls}`.trim(), parent, label);
    b.type = 'button';
    b.dataset.testid = `backup-${id}`;
    this.group.add(id, b, run);
    return b;
  }

  private textarea(parent: HTMLElement, id: string, label: string): HTMLTextAreaElement {
    const a = el('textarea', 'fb-text fb-code bk-field', parent);
    a.dataset.testid = id;
    a.setAttribute('aria-label', label);
    a.spellcheck = false;
    a.autocapitalize = 'off';
    a.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key !== 'Escape') return;
      e.preventDefault();
      this.group.restore(); // quitte la saisie ; Échap encore : étape précédente
    });
    return a;
  }

  private go(step: Step): void {
    this.step = step;
    for (const [k, e] of Object.entries(this.steps)) e.classList.toggle('hidden', k !== step);
    for (const b of this.undoButtons) b.classList.toggle('hidden', !this.before);
    if (step !== 'preview') this.pending = null;
    this.say('');
    this.persist.textContent = '';
    this.group.select('');
    this.group.restore();
  }

  private say(text: string, tone: Tone = ''): void {
    this.status.textContent = text;
    this.status.dataset.tone = tone;
    if (text) this.status.scrollIntoView({ block: 'nearest' });
  }

  private fail(e: BackupError | 'quota' | 'read'): void {
    this.say(t(`bk.e.${e}`), 'error');
  }

  /** Données à exporter ; null (et message) s'il n'y a rien ou pas de stockage. */
  private collect(withGhosts: boolean): BackupData | null {
    const s = openStorage();
    if (!s) return this.say(t('bk.noStorage'), 'error'), null;
    const d = collectBackup(s, withGhosts);
    const progress = [d.records, d.cups.best, d.cups.completed, d.drivers, d.conjugaison, d.names, d.stats ?? {}, d.ghosts ?? {}, d.settings];
    if (progress.every((x) => Object.keys(x).length === 0)) return this.say(t('bk.nothing')), null;
    return d;
  }

  private exportFile(): void {
    const d = this.collect(true);
    if (!d) return;
    downloadBackup(backupToText(d));
    this.say(t('bk.downloaded'), 'ok');
    void this.keep();
  }

  /** Une action qui exige un geste reconnu du navigateur : la manette n'en est pas un. */
  private gesture(): boolean {
    if (navigator.userActivation?.isActive !== false) return true;
    this.say(t('bk.needClick'));
    return false;
  }

  private async share(): Promise<void> {
    if (!this.gesture()) return;
    const d = this.collect(true);
    if (!d) return;
    const r = await shareBackup(backupToText(d));
    if (r === 'cancelled') return;
    this.say(t(r === 'shared' ? 'bk.shared' : 'bk.shareFail'), r === 'shared' ? 'ok' : 'error');
    if (r === 'shared') void this.keep();
  }

  private async showCode(): Promise<void> {
    const d = this.collect(false);
    if (!d) return;
    const id = ++this.reading;
    const code = await backupToCode(d);
    if (id !== this.reading || !this.open) return;
    if (!code) return this.say(t('bk.codeLong'));
    this.codeOut.value = code;
    this.go('code');
    void this.keep();
  }

  private async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.codeOut.value);
      this.say(t('bk.copied'), 'ok');
    } catch {
      this.codeOut.focus();
      this.codeOut.select();
      this.say(t('bk.copyFail'));
    }
  }

  private pickFile(): void {
    if (this.gesture()) this.file.click();
  }

  private async read(get: () => Promise<string>): Promise<void> {
    const id = ++this.reading;
    let text: string;
    try {
      text = await get();
    } catch {
      if (id === this.reading) this.fail('read');
      return;
    }
    const r = await readBackup(text);
    if (id !== this.reading || !this.open) return;
    if (!r.ok) return this.fail(r.error);
    if (!openStorage()) return this.say(t('bk.noStorage'), 'error');
    this.go('preview');
    this.pending = r.data;
    this.withSettings = false;
    this.previewTitle.textContent = t('bk.preview', { date: fmtDate(r.createdAt) });
    this.renderPreview();
    this.group.select('confirm');
    this.group.restore();
  }

  private renderPreview(): void {
    const s = openStorage();
    if (!this.pending || !s) return;
    const plan = planMerge(s, this.pending, this.withSettings);
    const { records, cups, drivers, ghosts, stats, hasSettings } = plan.summary;
    this.previewList.replaceChildren();
    const line = (what: string, detail: string): void => {
      const li = el('li', '', this.previewList);
      el('b', '', li, what);
      li.append(` · ${detail}`);
    };
    const count = (c: Count, what: string): void => {
      if (c.total > 0) line(what, c.better > 0 ? t('bk.better', { n: c.better }) : t('bk.same'));
    };
    count(records, t('bk.records', { n: records.total }));
    count(cups, t('bk.cups', { n: cups.total }));
    if (drivers.total > 0) {
      const parts = drivers.added > 0 ? [t('bk.toAdd', { n: drivers.added })] : [];
      if (drivers.noRoom > 0) parts.push(t('bk.noRoom', { n: drivers.noRoom, max: CUSTOM_MAX_DRIVERS }));
      line(t('bk.drivers', { n: drivers.total }), parts.join(' · ') || t('bk.known'));
    }
    if (stats.total > 0) line(OPTIONS_ENTRIES.stats.label, t(stats.better > 0 ? 'bk.statsMore' : 'bk.same'));
    count(ghosts, t('bk.ghosts', { n: ghosts.total }));
    if (plan.writes.size === 0 && !plan.ghosts) el('li', '', this.previewList, t('bk.nothingNew'));
    this.settingsBox.classList.toggle('hidden', !hasSettings);
    this.settingsBox.setAttribute('aria-checked', String(this.withSettings));
  }

  private confirm(): void {
    const s = openStorage();
    if (!this.pending || !s) return;
    const settings = this.withSettings;
    const plan = planMerge(s, this.pending, settings);
    if (plan.writes.size === 0 && !plan.ghosts) return this.go('home'), this.say(t('bk.nothingNew'));
    const r = applyMerge(s, plan);
    if (!r.ok) return this.fail('quota');
    this.before = r.before;
    this.reloadBox.classList.toggle('hidden', !settings);
    this.onDataChange?.();
    this.go('done');
    this.say(r.ghostsSkipped ? `${t('bk.done')} ${t('bk.ghostsSkipped')}` : t('bk.done'), 'ok');
    void this.keep();
  }

  private undo(): void {
    const s = openStorage();
    if (!this.before || !s) return;
    try {
      restore(s, this.before);
    } catch {
      return this.fail('quota');
    }
    this.before = null;
    this.onDataChange?.();
    this.go('home');
    this.say(t('bk.undone'), 'ok');
  }

  private async keep(): Promise<void> {
    const kept = await askPersist();
    this.persist.textContent = t(kept ? 'bk.persistYes' : 'bk.persistNo');
  }
}
