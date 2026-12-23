/**
 * Atelier : création et modification de jusqu'à CUSTOM_MAX_DRIVERS pilotes personnels (personnage fictif + kart +
 * stats + signature réutilisée), aperçu 3D tournant (glisser, ◀ ▶), bouton « Aléatoire », sauvegarde
 * localStorage, code de partage (export / import). Ouvert depuis le titre (« Atelier ») et l'écran pilote
 * (carte « + Mon pilote »).
 *
 * Navigation identique partout : ↑↓ ligne, ←→ valeur (ou bouton), Entrée valider, Échap retour — clavier, manette
 * (via `nav`, alimenté par Input.nextMenuAction) ; souris et doigt : boutons ‹ › ≥ 44 px, onglets, glisser l'aperçu.
 * Code d'interface (hors boucle chaude) ; l'aperçu n'est reconstruit qu'une fois par frame au plus.
 */
import type { CustomDriverData, KartStats } from '../core/types';
import type { MenuAction } from '../core/Input';
import { CUSTOM_MAX_DRIVERS, CUSTOM_NAME_MAX, CUSTOM_STAT_MAX, CUSTOM_STAT_PRESETS } from '../physics/tuning';
import {
  adjustStat,
  categoryOf,
  checkCustomName,
  cloneCustomDriver,
  customDriverFromCode,
  customDriverToCode,
  DEFAULT_CUSTOM_NAME,
  loadCustomDrivers,
  NAME_PROBLEM_LABELS,
  newCustomId,
  previewCharacterDef,
  randomCustomDriver,
  registerCustomDrivers,
  sanitizeCustomName,
  saveCustomDrivers,
  statPointsLeft,
  validateCustomDriver,
} from '../custom';
import {
  ACCESSORIES,
  BROWS,
  CHASSIS,
  CUSTOM_SIGNATURE_IDS,
  DECALS,
  EXHAUSTS,
  EYE_COLORS,
  EYES,
  FACE_SHAPES,
  FACIAL_HAIR,
  GLASSES,
  HAIR_COLORS,
  HAIR_STYLES,
  HATS,
  MOUTHS,
  NOSES,
  OUTFITS,
  PAINT_COLORS,
  PENNANTS,
  SKIN_TONES,
  SPOILERS,
  VOICES,
  WHEELS,
  type ColorDef,
  type IndexedField,
  type OptionDef,
} from '../custom/options';
import { CHARACTERS } from '../data/characters';
import { WorkshopPreview } from '../render/WorkshopPreview';
import { facePortrait } from '../render/characters/faces';
import { signatureIconSvg } from './sigIcons';
import './workshop.css';

export type WorkshopTab = 'pilote' | 'kart' | 'stats' | 'partage';
const TABS: readonly { id: WorkshopTab; label: string }[] = [
  { id: 'pilote', label: 'Pilote' },
  { id: 'kart', label: 'Kart' },
  { id: 'stats', label: 'Stats & pouvoir' },
  { id: 'partage', label: 'Partager' },
];

interface FieldRow {
  field: IndexedField;
  label: string;
  options?: readonly OptionDef[];
  colors?: readonly ColorDef[];
  /** Ligne visible seulement si… */
  when?: (d: CustomDriverData) => boolean;
}

const PILOT_ROWS: readonly FieldRow[] = [
  { field: 'faceShape', label: 'Visage', options: FACE_SHAPES },
  { field: 'skin', label: 'Teint', colors: SKIN_TONES },
  { field: 'hairStyle', label: 'Coiffure', options: HAIR_STYLES },
  { field: 'hairColor', label: 'Cheveux', colors: HAIR_COLORS },
  { field: 'brows', label: 'Sourcils', options: BROWS },
  { field: 'eyes', label: 'Yeux', options: EYES },
  { field: 'eyeColor', label: 'Couleur des yeux', colors: EYE_COLORS },
  { field: 'nose', label: 'Nez', options: NOSES },
  { field: 'mouth', label: 'Expression', options: MOUTHS },
  { field: 'facialHair', label: 'Pilosité', options: FACIAL_HAIR },
  { field: 'glasses', label: 'Lunettes', options: GLASSES },
  { field: 'hat', label: 'Couvre-chef', options: HATS },
  { field: 'outfit', label: 'Tenue', options: OUTFITS },
  { field: 'outfitColor1', label: 'Tenue : couleur 1', colors: PAINT_COLORS },
  { field: 'outfitColor2', label: 'Tenue : couleur 2', colors: PAINT_COLORS },
  { field: 'accessory', label: 'Accessoire', options: ACCESSORIES },
  { field: 'voice', label: 'Voix', options: VOICES },
];
const KART_ROWS: readonly FieldRow[] = [
  { field: 'chassis', label: 'Châssis', options: CHASSIS },
  { field: 'kartColor1', label: 'Couleur principale', colors: PAINT_COLORS },
  { field: 'kartColor2', label: 'Couleur secondaire', colors: PAINT_COLORS },
  { field: 'wheels', label: 'Roues', options: WHEELS },
  { field: 'spoiler', label: 'Aileron', options: SPOILERS },
  { field: 'exhaust', label: 'Échappement', options: EXHAUSTS },
  { field: 'decal', label: 'Capot', options: DECALS },
  { field: 'decalNumber', label: 'Numéro', when: (d) => d.decal === 1 },
  { field: 'pennant', label: 'Fanion', options: PENNANTS },
];
const STAT_ROWS: readonly { key: keyof KartStats; label: string }[] = [
  { key: 'speed', label: 'Vitesse' },
  { key: 'acceleration', label: 'Accélération' },
  { key: 'handling', label: 'Maniabilité' },
  { key: 'weight', label: 'Poids' },
];

/** Une ligne navigable (clavier / manette). */
interface Line {
  el: HTMLElement;
  left?: () => void;
  right?: () => void;
  confirm?: () => void;
  /** Bouton actif d'une ligne de boutons. */
  items?: HTMLElement[];
  sel?: number;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement | null, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent?.appendChild(e);
  return e;
}

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

/** Copie du portrait (visage peint) d'un pilote dans un nouveau canvas (le cache ne peut pas être inséré 2 fois). */
export function portraitElement(id: string, size = 40): HTMLCanvasElement | null {
  const src = facePortrait(id, 'neutral', 64);
  if (!src || typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = size * 2;
  c.height = size * 2;
  c.style.width = `${size}px`;
  c.style.height = `${size}px`;
  c.getContext('2d')?.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export interface WorkshopDebug {
  open: boolean;
  tab: WorkshopTab;
  slot: number;
  dirty: boolean;
  drivers: string[];
  draft: CustomDriverData;
  message: string;
  focus: number;
}

export class Workshop {
  readonly root: HTMLElement;
  open = false;
  private readonly preview: WorkshopPreview;
  private readonly slotsEl: HTMLElement;
  private readonly tabsEl: HTMLElement;
  private readonly rowsEl: HTMLElement;
  private readonly stageLine: HTMLElement;
  private readonly actionsEl: HTMLElement;
  private readonly msgEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private drivers: CustomDriverData[] = [];
  /** Pilote édité : indice dans `drivers`, ou -1 = nouveau (non enregistré). */
  private slot = -1;
  private draft: CustomDriverData;
  private dirty = false;
  /** Nouveau pilote tiré au hasard, pas encore modifié : le quitter ne demande pas de confirmation. */
  private untouched = false;
  private nameTouched = false;
  private tab: WorkshopTab = 'pilote';
  private lines: Line[] = [];
  private focus = 0;
  private message = '';
  private previewDirty = true;
  private confirmDelete = false;
  private confirmLeave = false;
  private nameInput: HTMLInputElement | null = null;
  private importInput: HTMLInputElement | null = null;
  /** Appelé à la fermeture avec l'id du pilote édité s'il est enregistré (pré-sélection à l'écran pilote). */
  onClose: ((selectedId: string | null) => void) | null = null;
  /** Liste enregistrée modifiée (le menu reconstruit ses cartes). */
  onSaved: (() => void) | null = null;
  onUiSound: ((kind: 'move' | 'confirm' | 'back') => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'overlay workshop hidden', parent);
    this.root.dataset.testid = 'workshop';
    const box = el('div', 'ws-box', this.root);
    const head = el('div', 'ws-head', box);
    const back = el('button', 'menu-btn ws-back', head, '← Retour');
    back.type = 'button';
    back.addEventListener('click', () => this.nav('back'));
    this.titleEl = el('h2', 'ws-title', head, 'Atelier');
    this.slotsEl = el('div', 'ws-slots', head);
    const main = el('div', 'ws-main', box);
    const stage = el('div', 'ws-stage', main);
    const canvas = el('canvas', 'ws-preview', stage);
    this.preview = new WorkshopPreview(canvas);
    this.stageLine = el('div', 'ws-stage-btns', stage);
    const panel = el('div', 'ws-panel', main);
    this.tabsEl = el('div', 'ws-tabs', panel);
    this.rowsEl = el('div', 'ws-rows', panel);
    this.actionsEl = el('div', 'ws-actions', box);
    this.msgEl = el('div', 'ws-msg', box);
    this.msgEl.setAttribute('role', 'status');
    this.draft = randomCustomDriver();
    this.drivers = loadCustomDrivers();
  }

  /** Pilotes enregistrés au chargement (le Game les enregistre dans le jeu au démarrage). */
  get savedDrivers(): CustomDriverData[] {
    return this.drivers.map(cloneCustomDriver);
  }

  /** Ouvre l'Atelier sur un pilote enregistré (`editId`) ou sur un nouveau pilote. */
  show(editId: string | null = null): void {
    this.drivers = loadCustomDrivers();
    const i = editId ? this.drivers.findIndex((d) => d.id === editId) : -1;
    if (i >= 0) this.loadSlot(i);
    else if (this.drivers.length >= CUSTOM_MAX_DRIVERS) this.loadSlot(0);
    else this.newDriver();
    this.open = true;
    this.root.classList.remove('hidden');
    this.tab = 'pilote';
    this.focus = 0;
    this.confirmLeave = false;
    this.setMessage(this.slot < 0 ? 'Nouveau pilote : personnalise-le puis « Enregistrer ».' : '');
    this.rebuild();
  }

  hide(): void {
    this.open = false;
    this.root.classList.add('hidden');
    this.nameInput?.blur();
    this.importInput?.blur();
    const id = this.slot >= 0 ? (this.drivers[this.slot]?.id ?? null) : null;
    this.onClose?.(id);
  }

  // ───────────────────────────── État ─────────────────────────────

  private newDriver(): void {
    this.slot = -1;
    this.draft = randomCustomDriver(Math.random, newCustomId());
    this.nameTouched = false;
    this.dirty = true;
    this.untouched = true;
    this.previewDirty = true;
  }

  private loadSlot(i: number): void {
    this.slot = i;
    this.draft = cloneCustomDriver(this.drivers[i]);
    this.nameTouched = true;
    this.dirty = false;
    this.previewDirty = true;
    this.confirmDelete = false;
  }

  private changed(): void {
    this.dirty = true;
    this.untouched = false;
    this.confirmLeave = false;
    this.confirmDelete = false;
    this.previewDirty = true;
    this.renderSlots();
  }

  private setField(f: IndexedField, v: number): void {
    this.draft[f] = v;
    this.changed();
  }

  private cycle(f: IndexedField, n: number, dir: number): void {
    this.setField(f, (this.draft[f] + dir + n) % n);
    this.onUiSound?.('move');
    this.refreshRows();
  }

  private setMessage(m: string, kind: 'info' | 'error' | 'ok' = 'info'): void {
    this.message = m;
    this.msgEl.textContent = m;
    this.msgEl.className = `ws-msg ${kind}`;
  }

  /** Aléatoire : apparence, kart, stats, signature (le nom tapé est conservé). */
  randomize(): void {
    const keepName = this.nameTouched ? this.draft.name : null;
    this.draft = randomCustomDriver(Math.random, this.draft.id);
    if (keepName) this.draft.name = keepName;
    this.changed();
    this.previewLaugh = true;
    this.refreshRows();
    if (this.nameInput) this.nameInput.value = this.draft.name;
    this.onUiSound?.('confirm');
  }
  private previewLaugh = false;

  /** Enregistre le brouillon (nom vérifié). */
  save(): boolean {
    const problem = checkCustomName(this.draft.name);
    if (problem) {
      this.setMessage(NAME_PROBLEM_LABELS[problem], 'error');
      this.tab = 'pilote';
      this.rebuild();
      this.focus = this.lines.findIndex((l) => l.el.classList.contains('ws-name-row'));
      this.paintFocus();
      return false;
    }
    const v = validateCustomDriver(this.draft);
    if (!v.ok) {
      this.setMessage(`Pilote invalide (${v.errors.join(', ')}).`, 'error');
      return false;
    }
    if (this.slot < 0) {
      if (this.drivers.length >= CUSTOM_MAX_DRIVERS) {
        this.setMessage(`${CUSTOM_MAX_DRIVERS} pilotes au maximum : supprime-en un d’abord.`, 'error');
        return false;
      }
      this.drivers.push(cloneCustomDriver(this.draft));
      this.slot = this.drivers.length - 1;
    } else this.drivers[this.slot] = cloneCustomDriver(this.draft);
    const stored = saveCustomDrivers(this.drivers);
    registerCustomDrivers(this.drivers);
    this.dirty = false;
    this.confirmLeave = false;
    this.setMessage(stored ? `« ${this.draft.name} » enregistré ! Il t’attend à l’écran « Choisis ton pilote ».` : 'Enregistré pour cette session (stockage indisponible).', 'ok');
    this.onSaved?.();
    this.onUiSound?.('confirm');
    this.renderSlots();
    this.renderActions();
    return true;
  }

  private remove(): void {
    if (this.slot < 0) {
      // Brouillon jamais enregistré : on repart d'un pilote enregistré ou d'un nouveau.
      if (this.drivers.length > 0) this.loadSlot(0);
      else this.newDriver();
      this.rebuild();
      return;
    }
    if (!this.confirmDelete) {
      this.confirmDelete = true;
      this.setMessage(`Supprimer « ${this.drivers[this.slot].name} » ? Valide encore « Supprimer » pour confirmer.`, 'error');
      this.renderActions();
      return;
    }
    const name = this.drivers[this.slot].name;
    this.drivers.splice(this.slot, 1);
    saveCustomDrivers(this.drivers);
    registerCustomDrivers(this.drivers);
    this.onSaved?.();
    if (this.drivers.length > 0) this.loadSlot(Math.min(this.slot, this.drivers.length - 1));
    else this.newDriver();
    this.setMessage(`« ${name} » supprimé.`);
    this.rebuild();
  }

  private importCode(code: string): void {
    const d = customDriverFromCode(code);
    if (!d) {
      this.setMessage('Code invalide : vérifie qu’il est complet (il commence par EK2. ou EK1.).', 'error');
      return;
    }
    const keepId = this.draft.id;
    this.draft = { ...d, id: keepId };
    this.nameTouched = true;
    this.changed();
    this.setMessage(`Pilote « ${d.name} » importé : « Enregistrer » pour le garder.`, 'ok');
    this.rebuild();
  }

  // ───────────────────────────── Rendu ─────────────────────────────

  private rebuild(): void {
    this.renderSlots();
    this.renderStage();
    this.renderTabs();
    this.renderRows();
    this.renderActions();
    this.collectLines();
    this.paintFocus();
  }

  private renderSlots(): void {
    const s = this.slotsEl;
    s.textContent = '';
    this.drivers.forEach((d, i) => {
      const b = el('button', `ws-slot${i === this.slot ? ' selected' : ''}`, s);
      b.type = 'button';
      b.dataset.testid = `ws-slot-${i}`;
      const p = portraitElement(d.id, 28);
      if (p) b.appendChild(p);
      el('span', '', b, esc(i === this.slot ? this.draft.name : d.name) + (i === this.slot && this.dirty ? ' •' : ''));
      b.addEventListener('click', () => this.pickSlot(i));
    });
    if (this.drivers.length < CUSTOM_MAX_DRIVERS) {
      const b = el('button', `ws-slot ws-new${this.slot < 0 ? ' selected' : ''}`, s, this.slot < 0 ? `+ ${esc(this.draft.name)}${this.dirty ? ' •' : ''}` : '+ Nouveau');
      b.type = 'button';
      b.dataset.testid = 'ws-new';
      b.addEventListener('click', () => this.pickSlot(-1));
    }
    this.titleEl.textContent = `Atelier — ${this.drivers.length}/${CUSTOM_MAX_DRIVERS}`;
  }

  private pickSlot(i: number): void {
    if (i === this.slot) return;
    if (i < 0) this.newDriver();
    else this.loadSlot(i);
    this.setMessage('');
    this.onUiSound?.('move');
    this.rebuild();
  }

  private renderStage(): void {
    const s = this.stageLine;
    s.textContent = '';
    const mk = (cls: string, html: string, fn: () => void, label: string): HTMLButtonElement => {
      const b = el('button', `ws-btn ${cls}`, s, html);
      b.type = 'button';
      b.setAttribute('aria-label', label);
      b.addEventListener('click', fn);
      return b;
    };
    mk('ws-rot-l', '◀', () => this.preview.rotate(-1), 'Tourner à gauche');
    const r = mk('ws-random', '🎲 Aléatoire', () => this.randomize(), 'Aléatoire');
    r.dataset.testid = 'ws-random';
    mk('ws-rot-r', '▶', () => this.preview.rotate(1), 'Tourner à droite');
  }

  private renderTabs(): void {
    const t = this.tabsEl;
    t.textContent = '';
    for (const tab of TABS) {
      const b = el('button', `ws-tab${tab.id === this.tab ? ' selected' : ''}`, t, tab.label);
      b.type = 'button';
      b.dataset.tab = tab.id;
      b.addEventListener('click', () => {
        this.setTab(tab.id);
        this.focus = 2;
        this.paintFocus();
      });
    }
  }

  private setTab(t: WorkshopTab): void {
    if (t === this.tab) return;
    this.tab = t;
    this.onUiSound?.('move');
    this.renderTabs();
    this.renderRows();
    this.collectLines();
    this.rowsEl.scrollTop = 0;
  }

  private renderRows(): void {
    const r = this.rowsEl;
    r.textContent = '';
    this.nameInput = null;
    this.importInput = null;
    if (this.tab === 'pilote') {
      const row = el('div', 'ws-row ws-name-row', r, `<span class="ws-label">Nom</span>`);
      const inp = el('input', 'ws-name', row);
      inp.type = 'text';
      inp.maxLength = CUSTOM_NAME_MAX * 2;
      inp.value = this.draft.name;
      inp.autocomplete = 'off';
      inp.spellcheck = false;
      inp.setAttribute('aria-label', 'Nom du pilote');
      inp.dataset.testid = 'ws-name';
      const hint = el('small', 'ws-name-hint', row);
      const check = (): void => {
        const p = checkCustomName(this.draft.name);
        hint.textContent = p ? NAME_PROBLEM_LABELS[p] : `${[...this.draft.name].length}/${CUSTOM_NAME_MAX}`;
        hint.classList.toggle('bad', !!p);
      };
      inp.addEventListener('input', () => {
        const clean = sanitizeCustomName(inp.value);
        if (clean !== inp.value) inp.value = clean;
        this.draft.name = clean;
        this.nameTouched = true;
        this.changed();
        check();
      });
      inp.addEventListener('blur', () => {
        const t = this.draft.name.trim();
        if (t !== this.draft.name) {
          this.draft.name = t;
          inp.value = t;
          check();
        }
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === 'Escape') {
          e.preventDefault();
          inp.blur();
        }
      });
      check();
      this.nameInput = inp;
      for (const f of PILOT_ROWS) this.fieldRow(f);
    } else if (this.tab === 'kart') {
      for (const f of KART_ROWS) this.fieldRow(f);
    } else if (this.tab === 'stats') {
      this.statsRows();
    } else this.shareRows();
  }

  private fieldRow(f: FieldRow): void {
    if (f.when && !f.when(this.draft)) return;
    const row = el('div', 'ws-row ws-field', this.rowsEl);
    row.dataset.field = f.field;
    el('span', 'ws-label', row, f.label);
    const prev = el('button', 'ws-arrow', row, '‹');
    prev.type = 'button';
    prev.setAttribute('aria-label', `${f.label} : précédent`);
    el('span', 'ws-value', row);
    const next = el('button', 'ws-arrow', row, '›');
    next.type = 'button';
    next.setAttribute('aria-label', `${f.label} : suivant`);
    const n = f.options?.length ?? f.colors?.length ?? 100;
    prev.addEventListener('click', () => this.cycle(f.field, n, -1));
    next.addEventListener('click', () => this.cycle(f.field, n, 1));
    this.paintField(row, f);
  }

  private paintField(row: HTMLElement, f: FieldRow): void {
    const v = this.draft[f.field];
    const val = row.querySelector('.ws-value') as HTMLElement;
    if (f.colors) {
      const c = f.colors[v];
      val.innerHTML = `<i class="ws-swatch" style="background:${hex(c.hex)}"></i>${c.label}`;
    } else if (f.options) val.textContent = f.options[v].label;
    else val.textContent = String(v);
    val.title = val.textContent ?? '';
  }

  /** Met à jour les valeurs affichées (et les lignes conditionnelles) sans tout reconstruire. */
  private refreshRows(): void {
    const rows = this.tab === 'pilote' ? PILOT_ROWS : this.tab === 'kart' ? KART_ROWS : [];
    const shown = new Set([...this.rowsEl.querySelectorAll<HTMLElement>('.ws-field')].map((r) => r.dataset.field));
    const want = rows.filter((f) => !f.when || f.when(this.draft)).map((f) => f.field);
    if (want.length !== shown.size || want.some((f) => !shown.has(f))) {
      const keep = this.focus;
      const scroll = this.rowsEl.scrollTop;
      this.renderRows();
      this.collectLines();
      this.focus = Math.min(keep, this.lines.length - 1);
      this.rowsEl.scrollTop = scroll;
      this.paintFocus();
      return;
    }
    for (const f of rows) {
      const row = this.rowsEl.querySelector<HTMLElement>(`.ws-field[data-field="${f.field}"]`);
      if (row) this.paintField(row, f);
    }
    if (this.tab === 'stats') this.paintStats();
  }

  private statsRows(): void {
    const r = this.rowsEl;
    const presets = el('div', 'ws-row ws-presets', r, '<span class="ws-label">Gabarit</span>');
    for (const p of CUSTOM_STAT_PRESETS) {
      const b = el('button', 'ws-btn ws-preset', presets, p.id);
      b.type = 'button';
      b.dataset.preset = p.id;
      b.addEventListener('click', () => this.applyPreset(p.id));
    }
    for (const s of STAT_ROWS) {
      const row = el('div', 'ws-row ws-stat', r);
      row.dataset.stat = s.key;
      el('span', 'ws-label', row, s.label);
      const minus = el('button', 'ws-arrow', row, '−');
      minus.type = 'button';
      minus.setAttribute('aria-label', `${s.label} −1`);
      el('span', 'ws-value ws-bar', row);
      const plus = el('button', 'ws-arrow', row, '+');
      plus.type = 'button';
      plus.setAttribute('aria-label', `${s.label} +1`);
      minus.addEventListener('click', () => this.stat(s.key, -1));
      plus.addEventListener('click', () => this.stat(s.key, 1));
    }
    el('p', 'ws-note ws-stat-note', r);
    const sig = el('div', 'ws-row ws-field ws-sig-row', r);
    sig.dataset.field = 'signature';
    el('span', 'ws-label', sig, 'Pouvoir');
    const prev = el('button', 'ws-arrow', sig, '‹');
    prev.type = 'button';
    prev.setAttribute('aria-label', 'Pouvoir précédent');
    el('span', 'ws-value', sig);
    const next = el('button', 'ws-arrow', sig, '›');
    next.type = 'button';
    next.setAttribute('aria-label', 'Pouvoir suivant');
    prev.addEventListener('click', () => this.cycleSignature(-1));
    next.addEventListener('click', () => this.cycleSignature(1));
    el('p', 'ws-note ws-sig-desc', r);
    this.paintStats();
  }

  private cycleSignature(dir: number): void {
    this.cycle('signature', CUSTOM_SIGNATURE_IDS.length, dir);
    this.paintStats();
  }

  private applyPreset(id: string): void {
    const p = CUSTOM_STAT_PRESETS.find((x) => x.id === id);
    if (!p) return;
    this.draft.stats = { ...p.stats };
    this.changed();
    this.onUiSound?.('confirm');
    this.paintStats();
  }

  private stat(key: keyof KartStats, dir: 1 | -1): void {
    const before = this.draft.stats;
    const after = adjustStat(before, key, dir);
    if (after === before) {
      this.setMessage(dir > 0 ? 'Impossible : budget de points ou plafond Vitesse + Accélération (7) atteint.' : 'Minimum atteint.', 'error');
      return;
    }
    this.draft.stats = after;
    this.changed();
    this.setMessage('');
    this.onUiSound?.('move');
    this.paintStats();
  }

  private paintStats(): void {
    const st = this.draft.stats;
    for (const s of STAT_ROWS) {
      const bar = this.rowsEl.querySelector<HTMLElement>(`.ws-stat[data-stat="${s.key}"] .ws-bar`);
      if (bar) bar.innerHTML = `${'<i class="on"></i>'.repeat(st[s.key])}${'<i></i>'.repeat(CUSTOM_STAT_MAX - st[s.key])}<b>${st[s.key]}</b>`;
    }
    this.rowsEl.querySelectorAll<HTMLElement>('.ws-preset').forEach((b) => {
      const p = CUSTOM_STAT_PRESETS.find((x) => x.id === b.dataset.preset);
      b.classList.toggle('on', !!p && STAT_ROWS.every((s) => p.stats[s.key] === st[s.key]));
    });
    const note = this.rowsEl.querySelector('.ws-stat-note');
    if (note)
      note.innerHTML = `Gabarit <b>${categoryOf(st)}</b> · points restants : <b>${statPointsLeft(st)}</b>. Budget fixe de 12 points comme tous les pilotes : un point gagné ici est perdu ailleurs (Vitesse + Accélération ≤ 7).`;
    const sigId = CUSTOM_SIGNATURE_IDS[this.draft.signature];
    const src = CHARACTERS.find((c) => c.id === sigId);
    const val = this.rowsEl.querySelector<HTMLElement>('.ws-sig-row .ws-value');
    if (val && src) val.innerHTML = `${signatureIconSvg(src.signature.icon, 22)}<span>${src.signature.name}</span>`;
    const desc = this.rowsEl.querySelector('.ws-sig-desc');
    if (desc && src) desc.textContent = `${src.signature.short ?? src.signature.name} (recharge ${src.signature.cooldown} s).`;
  }

  private shareRows(): void {
    const r = this.rowsEl;
    const valid = validateCustomDriver(this.draft).ok;
    const code = valid ? customDriverToCode(this.draft) : '';
    el('p', 'ws-note', r, 'Partage ton pilote avec un code compact : ton ami le colle ici dans son Atelier. (En ligne, un pilote perso s’affiche pour l’instant comme un pilote par défaut.)');
    const ex = el('div', 'ws-row ws-export', r, '<span class="ws-label">Mon code</span>');
    const out = el('input', 'ws-code', ex);
    out.readOnly = true;
    out.value = valid ? code : 'Corrige le nom pour obtenir un code';
    out.dataset.testid = 'ws-export-code';
    out.setAttribute('aria-label', 'Code de partage');
    const copy = el('button', 'ws-btn ws-copy', ex, 'Copier');
    copy.type = 'button';
    copy.disabled = !valid;
    copy.addEventListener('click', () => this.copyCode(code, out));
    const im = el('div', 'ws-row ws-import', r, '<span class="ws-label">Importer</span>');
    const inp = el('input', 'ws-code ws-code-in', im);
    inp.placeholder = 'EK2.…';
    inp.autocomplete = 'off';
    inp.spellcheck = false;
    inp.dataset.testid = 'ws-import-code';
    inp.setAttribute('aria-label', 'Code à importer');
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.importCode(inp.value);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        inp.blur();
      }
    });
    const go = el('button', 'ws-btn ws-import-go', im, 'Importer');
    go.type = 'button';
    go.dataset.testid = 'ws-import-go';
    go.addEventListener('click', () => this.importCode(inp.value));
    this.importInput = inp;
  }

  private copyCode(code: string, out: HTMLInputElement): void {
    out.select();
    const done = (): void => this.setMessage('Code copié !', 'ok');
    try {
      const clip = navigator.clipboard;
      if (clip) void clip.writeText(code).then(done, () => this.setMessage('Sélectionne le code et copie-le (⌘C / Ctrl+C).'));
      else this.setMessage('Sélectionne le code et copie-le (⌘C / Ctrl+C).');
    } catch {
      this.setMessage('Sélectionne le code et copie-le (⌘C / Ctrl+C).');
    }
  }

  private renderActions(): void {
    const a = this.actionsEl;
    a.textContent = '';
    const mk = (cls: string, label: string, fn: () => void): HTMLButtonElement => {
      const b = el('button', `menu-btn ${cls}`, a, label);
      b.type = 'button';
      b.addEventListener('click', fn);
      return b;
    };
    const save = mk('ws-save', 'Enregistrer', () => this.save());
    save.dataset.testid = 'ws-save';
    const del = mk('ws-delete', this.confirmDelete ? 'Confirmer la suppression' : this.slot < 0 ? 'Annuler' : 'Supprimer', () => this.remove());
    del.dataset.testid = 'ws-delete';
    const done = mk('ws-done', 'Terminé', () => this.nav('back'));
    done.dataset.testid = 'ws-done';
    if (this.lines.length) this.collectLines();
  }

  // ───────────────────────────── Navigation ─────────────────────────────

  /** Construit la liste des lignes navigables dans l'ordre visuel. */
  private collectLines(): void {
    const lines: Line[] = [];
    const btnLine = (container: HTMLElement, sel: number): Line => {
      const items = [...container.querySelectorAll<HTMLElement>('button')];
      const line: Line = { el: container, items, sel: Math.max(0, Math.min(sel, items.length - 1)) };
      line.left = () => {
        line.sel = ((line.sel ?? 0) + items.length - 1) % items.length;
        this.paintFocus();
      };
      line.right = () => {
        line.sel = ((line.sel ?? 0) + 1) % items.length;
        this.paintFocus();
      };
      line.confirm = () => items[line.sel ?? 0]?.click();
      return line;
    };
    // 0 : pilotes enregistrés (← → change de pilote)
    const slots = [...this.slotsEl.querySelectorAll<HTMLElement>('.ws-slot')];
    const cur = Math.max(0, this.slot < 0 ? slots.length - 1 : this.slot);
    lines.push({
      el: this.slotsEl,
      items: slots,
      sel: cur,
      left: () => this.stepSlot(-1),
      right: () => this.stepSlot(1),
    });
    // 1 : aperçu (← → tourner, Entrée = aléatoire)
    lines.push({ el: this.stageLine, left: () => this.preview.rotate(-1), right: () => this.preview.rotate(1), confirm: () => this.randomize() });
    // 2 : onglets
    const tabIdx = TABS.findIndex((t) => t.id === this.tab);
    lines.push({
      el: this.tabsEl,
      left: () => this.stepTab(-1),
      right: () => this.stepTab(1),
      items: [...this.tabsEl.querySelectorAll<HTMLElement>('.ws-tab')],
      sel: tabIdx,
    });
    // Lignes de l'onglet
    for (const row of this.rowsEl.querySelectorAll<HTMLElement>('.ws-row')) {
      if (row.classList.contains('ws-name-row')) {
        lines.push({ el: row, confirm: () => this.nameInput?.focus() });
      } else if (row.classList.contains('ws-stat')) {
        const k = row.dataset.stat as keyof KartStats;
        lines.push({ el: row, left: () => this.stat(k, -1), right: () => this.stat(k, 1) });
      } else if (row.classList.contains('ws-sig-row')) {
        lines.push({ el: row, left: () => this.cycleSignature(-1), right: () => this.cycleSignature(1) });
      } else if (row.classList.contains('ws-field')) {
        const f = row.dataset.field as IndexedField;
        const def = [...PILOT_ROWS, ...KART_ROWS].find((x) => x.field === f);
        const n = def?.options?.length ?? def?.colors?.length ?? 100;
        lines.push({ el: row, left: () => this.cycle(f, n, -1), right: () => this.cycle(f, n, 1) });
      } else if (row.classList.contains('ws-presets')) {
        const l = btnLine(row, CUSTOM_STAT_PRESETS.findIndex((p) => p.id === categoryOf(this.draft.stats)));
        lines.push(l);
      } else if (row.classList.contains('ws-export')) {
        lines.push(btnLine(row, 0));
      } else if (row.classList.contains('ws-import')) {
        const l = btnLine(row, 0);
        l.confirm = () => {
          if (this.importInput && this.importInput.value.trim()) this.importCode(this.importInput.value);
          else this.importInput?.focus();
        };
        lines.push(l);
      }
    }
    // Dernière : actions
    const prevAct = this.lines.find((l) => l.el === this.actionsEl)?.sel ?? 0;
    lines.push(btnLine(this.actionsEl, prevAct));
    this.lines = lines;
    if (this.focus >= lines.length) this.focus = lines.length - 1;
    // Souris / doigt : la ligne touchée devient la ligne active du clavier / de la manette.
    lines.forEach((l, i) => {
      l.el.onpointerdown = () => {
        if (this.focus === i) return;
        this.focus = i;
        this.paintFocus(false);
      };
    });
  }

  private stepSlot(dir: number): void {
    const n = this.drivers.length + (this.drivers.length < CUSTOM_MAX_DRIVERS ? 1 : 0);
    if (n <= 1) return;
    const cur = this.slot < 0 ? this.drivers.length : this.slot;
    const next = (cur + dir + n) % n;
    this.pickSlot(next >= this.drivers.length ? -1 : next);
  }

  private stepTab(dir: number): void {
    const i = TABS.findIndex((t) => t.id === this.tab);
    this.setTab(TABS[(i + dir + TABS.length) % TABS.length].id);
    this.paintFocus();
  }

  private paintFocus(scroll = true): void {
    this.lines.forEach((l, i) => {
      l.el.classList.toggle('ws-focus', i === this.focus);
      l.items?.forEach((b, j) => b.classList.toggle('ws-cur', i === this.focus && j === l.sel && !l.el.classList.contains('ws-tabs') && l.el !== this.slotsEl));
    });
    const f = this.lines[this.focus];
    if (scroll && f && this.rowsEl.contains(f.el)) f.el.scrollIntoView({ block: 'nearest' });
  }

  /** Actions de menu (clavier / manette). */
  nav(a: MenuAction): void {
    if (!this.open) return;
    if (a === 'back') {
      if (this.dirty && !this.untouched && !this.confirmLeave) {
        this.confirmLeave = true;
        this.setMessage('Modifications non enregistrées : « Enregistrer », ou Retour encore pour quitter sans enregistrer.', 'error');
        this.onUiSound?.('back');
        return;
      }
      this.onUiSound?.('back');
      this.hide();
      return;
    }
    const line = this.lines[this.focus];
    if (a === 'up' || a === 'down') {
      const n = this.lines.length;
      this.focus = (this.focus + (a === 'up' ? n - 1 : 1)) % n;
      this.onUiSound?.('move');
      this.paintFocus();
    } else if (a === 'left') line?.left?.();
    else if (a === 'right') line?.right?.();
    else if (a === 'confirm') line?.confirm?.();
  }

  /** Rendu de l'aperçu (à appeler chaque frame quand l'Atelier est ouvert). */
  render(dt: number): void {
    if (!this.open) return;
    if (this.previewDirty) {
      this.previewDirty = false;
      this.preview.setCharacter(previewCharacterDef(this.draft), this.previewLaugh);
      this.previewLaugh = false;
    }
    this.preview.render(dt);
  }

  debug(): WorkshopDebug {
    return {
      open: this.open,
      tab: this.tab,
      slot: this.slot,
      dirty: this.dirty,
      drivers: this.drivers.map((d) => d.id),
      draft: cloneCustomDriver(this.draft),
      message: this.message,
      focus: this.focus,
    };
  }

  /** Tests : remplace le brouillon (champs partiels) et rafraîchit l'affichage. */
  setDraft(p: Partial<CustomDriverData>): void {
    Object.assign(this.draft, p);
    if (p.name !== undefined) this.nameTouched = true;
    this.changed();
    this.rebuild();
  }

  /** Tests / captures : angle fixe de l'aperçu (rad, 0 = face caméra), rotation automatique suspendue 1 min. */
  setPreviewYaw(yaw: number): void {
    this.preview.hold(yaw, 60);
  }

  /** Nom par défaut tant que rien n'a été tapé (affichage). */
  get draftName(): string {
    return this.draft.name || DEFAULT_CUSTOM_NAME;
  }
}
