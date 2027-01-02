/**
 * Choix des pilotes à deux sur un écran : à gauche la grille et la fiche du J1 (jaune), à droite celles du J2 (cyan).
 * Chacun a ses onglets : changer de groupe ne touche jamais la liste de l'autre. Fiche (pilote, pouvoir, camp, aides, touches, « Prêt »). Les règles sont dans `duoPick.ts` ; `Menus.ts` ouvre l'écran et
 * reçoit le résultat. Sur téléphone et en Relais, `Menus.ts` garde le choix l'un après l'autre.
 */
import type { MenuAction } from '../core/Input';
import type { CharacterDef, TeamChoice } from '../core/types';
import { arrowsPlayer, dirsHtml, getKeyConfig, kbdList } from '../core/keyBindings';
import type { PadButtons } from '../core/padLabels';
import { chooseLayout, getSplitPref } from '../core/SplitScreen';
import { campOf, duoAllied, resolveChoice, TEAM_CHOICES } from '../core/teams';
import { t } from '../i18n';
import { playerTag, sigDescription, sigName, sigShort } from '../i18n/names';
import { beginnerAidsOn, onBeginnerAidsChange, setBeginnerAids } from './beginnerAids';
import { driverNameHtml, statBarsHtml, type DriverPicker } from './driverPicker';
import { DuoPick, type DuoEvent, type DuoWho } from './duoPick';
import { signatureIconSvg } from './sigIcons';
import { TEAM_NAMES, TEAM_SIDES, TEAM_TEXTS, teamChip } from './teamTexts';
import './duoScreen.css';

/** Temps laissé pour voir les deux « Prêt » avant la suite (ms). */
const READY_DELAY_MS = 650;
/** Attente avant de monter les modèles 3D : rien pendant que le curseur file (ms). */
const PREVIEW_DELAY_MS = 120;
const PLAYERS = [0, 1] as const;

export interface DuoHost {
  characters(): readonly CharacterDef[];
  /** Mode Coalitions. */
  teams(): boolean;
  /** Nouveau joueur : l'interrupteur des aides est mis en avant. */
  firstRun(): boolean;
  /** Bouton de la manette qui valide pour ce joueur (null : clavier). */
  pad(player: number): PadButtons | null;
  /** Le joueur vient de valider ce pilote. */
  chosen(player: number, id: string): void;
  done(): void;
  leave(): void;
  workshop(editId: string | null): void;
  preview(a: CharacterDef, b: CharacterDef): void;
}

interface Sheet {
  root: HTMLElement;
  who: HTMLElement;
  state: HTMLButtonElement;
  name: HTMLElement;
  stats: HTMLElement;
  sig: HTMLElement;
  camp: HTMLElement;
  campLabel: HTMLElement;
  campButtons: HTMLButtonElement[];
  aids: HTMLButtonElement;
  dice: HTMLButtonElement;
  keys: HTMLElement;
  /** Pilote affiché : la fiche n'est réécrite que s'il change. */
  shown: string;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement, html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  if (html) e.innerHTML = html;
  parent.appendChild(e);
  return e;
}

export class DuoScreen {
  readonly pick: DuoPick;
  private on = false;
  private readonly sheets: Sheet[];
  private readonly foot: HTMLElement;
  private readonly allies: HTMLElement;
  private readyTimer = 0;
  private previewTimer = 0;
  /** Joueur parti dans l'Atelier : le pilote créé est pour lui. */
  private builder: 0 | 1 = 0;
  private stale: [readonly CharacterDef[], readonly CharacterDef[]] | null = null;

  constructor(
    sheetsParent: HTMLElement,
    footParent: HTMLElement,
    /** Grilles du J1 (celle du choix à un joueur) et du J2 (ajoutée à côté le temps du choix). */
    private readonly pickers: readonly [DriverPicker, DriverPicker],
    private readonly host: DuoHost,
  ) {
    const def = (i: number): CharacterDef | undefined => host.characters()[i];
    this.pick = new DuoPick(
      {
        rows: (p) => pickers[p].shownRows,
        turn: (p, step) => pickers[p].turnTab(step),
        playable: (i) => def(i)?.unlocked === true,
        drawable: (i, p) => pickers[p].drawn(i),
        isPlus: (i) => i === pickers[0].plusIndex,
        freeCamp: (i) => {
          const c = def(i);
          return host.teams() && c !== undefined && campOf(c) === 'sans-boussole';
        },
      },
      () => arrowsPlayer(),
    );
    this.sheets = PLAYERS.map((p) => this.sheet(sheetsParent, p));
    this.foot = el('div', 'duo-foot hidden', footParent);
    this.allies = el('b', 'duo-allies', this.foot);
    this.allies.dataset.testid = 'duo-allies';
    el('span', '', this.foot, t('duo.groups'));
    el('span', '', this.foot, t('duo.escape'));
    onBeginnerAidsChange(() => this.refresh());
  }

  private sheet(parent: HTMLElement, p: 0 | 1): Sheet {
    const root = el('section', `duo-sheet p${p + 1} hidden`, parent);
    root.dataset.testid = `duo-sheet-${p + 1}`;
    const button = (cls: string, to: HTMLElement, html: string, run: () => DuoEvent): HTMLButtonElement => {
      const b = el('button', cls, to, html);
      b.type = 'button';
      b.tabIndex = -1; // clavier et manette passent par `nav`
      b.addEventListener('click', () => {
        b.blur();
        this.apply(run(), p);
      });
      return b;
    };
    const head = el('div', 'duo-head', root);
    const who = el('div', `menu-player p${p + 1}`, head);
    const state = button('duo-state', head, '', () => this.pick.clickState(p));
    const name = el('div', 'duo-name', root);
    const stats = el('div', 'duo-stats', root);
    const sig = el('div', 'duo-sig', root);
    const camp = el('div', 'duo-camp', root);
    const campLabel = el('span', '', camp);
    const campButtons = TEAM_CHOICES.map((c) => {
      const b = button(`team-btn ${c}`, camp, c === 'auto' ? TEAM_TEXTS.auto : TEAM_SIDES[c], () => this.pick.clickCamp(p, c));
      b.dataset.team = c;
      return b;
    });
    const row = el('div', 'duo-tools', root);
    const aids = button('duo-aids', row, `<span>${t('aids.label')}</span><i class="aid-knob" aria-hidden="true"></i>`, () => 'aids');
    aids.setAttribute('role', 'switch');
    aids.title = `${t('aids.what')} ${t('aids.note')}`;
    const dice = button('duo-dice', row, `<span aria-hidden="true">🎲</span> ${t('menu.random')}`, () => this.pick.draw(p));
    const keys = el('div', 'duo-keys', root);
    return { root, who, state, name, stats, sig, camp, campLabel, campButtons, aids, dice, keys, shown: '' };
  }

  get active(): boolean {
    return this.on;
  }

  /** Affiche ou retire l'écran à deux ; `a`, `b` : pilotes montrés d'abord. */
  enable(on: boolean, a = 0, b = 0): void {
    window.clearTimeout(this.readyTimer);
    window.clearTimeout(this.previewTimer);
    this.on = on;
    for (const s of this.sheets) s.root.classList.toggle('hidden', !on);
    this.foot.classList.toggle('hidden', !on);
    const [one, two] = this.pickers;
    one.setDuo(on);
    if (!on) return two.root.remove();
    two.setDuo(true);
    if (this.stale) two.setDrivers(...this.stale);
    this.stale = null;
    one.root.after(two.root);
    this.pick.restart(a, b);
    this.refresh();
  }

  /** Liste de la grille du J2, montée au premier choix à deux. */
  setDrivers(base: readonly CharacterDef[], customs: readonly CharacterDef[] = []): void {
    if (this.on) this.pickers[1].setDrivers(base, customs);
    else this.stale = [base, customs];
  }

  /** L'écran s'affiche (la grille du J1 est ouverte par `Menus`). */
  open(teams: boolean): void {
    if (!this.on) return;
    this.pickers[1].setTeams(teams);
    this.pickers[1].open();
  }

  /** Pilotes validés ou montrés (J1, J2), une fois la liste `characters` connue. */
  characterOf(p: 0 | 1): CharacterDef | undefined {
    return this.host.characters()[this.pick.at[p]];
  }

  setCamps(a: TeamChoice, b: TeamChoice): void {
    this.pick.camp[0] = a;
    this.pick.camp[1] = b;
  }

  /** L'écran se rouvre : depuis les circuits, seul le dernier choix est à refaire ; d'ailleurs, les deux. */
  reopen(fromTrack: boolean): void {
    window.clearTimeout(this.readyTimer);
    if (this.pick.bothReady) {
      if (fromTrack) this.pick.nav('back');
      else this.pick.restart();
    }
    this.refresh();
  }

  close(): void {
    window.clearTimeout(this.readyTimer);
    window.clearTimeout(this.previewTimer);
  }

  /** La liste des pilotes a changé (Atelier) : chacun retrouve le sien ; `madeId` va à celui qui l'a créé. */
  relist(ids: readonly (string | undefined)[], madeId: string | null): void {
    const list = this.host.characters();
    for (const p of PLAYERS) {
      const i = list.findIndex((c) => c.id === (madeId && p === this.builder ? madeId : ids[p]));
      if (i >= 0) this.pick.at[p] = i;
      else {
        if (this.pick.stage[p] !== 'pick') this.pick.undo(p);
        this.pick.at[p] = Math.max(0, list.findIndex((c, j) => c.unlocked && j !== this.pick.at[1 - p]));
      }
      this.sheets[p].shown = '';
    }
    this.refresh();
  }

  nav(a: MenuAction, who: DuoWho): void {
    const r = this.pick.nav(a, who);
    this.apply(r.event, r.player);
  }

  point(p: 0 | 1, i: number): void {
    if (this.pick.point(p, i) !== 'none') this.refresh();
  }

  click(p: 0 | 1, i: number): void {
    const e = this.pick.click(p, i);
    if (e === 'none') return; // déjà prêt avec ce pilote : la suite arrive
    if (e === 'refused') this.pickers[p].shake(i);
    this.apply(e, p, false);
  }

  /** Onglet ouvert à la souris ou au doigt. */
  browse(p: 0 | 1, i: number): void {
    this.apply(this.pick.browse(p, i), p);
  }

  private apply(e: DuoEvent, p: 0 | 1, shake = true): void {
    window.clearTimeout(this.readyTimer);
    if (e === 'leave') return this.host.leave();
    if (e === 'finish') return this.host.done();
    if (e === 'aids') {
      setBeginnerAids(p, !beginnerAidsOn(p));
      return;
    }
    if (e === 'plus') {
      this.builder = p;
      return this.host.workshop(null);
    }
    if (e === 'refused' && shake) this.pickers[p].shake(this.pick.at[p]);
    const c = this.characterOf(p);
    if (e === 'ready' && c) this.host.chosen(p, c.id);
    this.refresh();
    if (this.pick.bothReady) this.readyTimer = window.setTimeout(() => this.host.done(), READY_DELAY_MS);
  }

  /** Coalitions : « alliés » ou « adversaires » avec les camps du moment ; '' dans les autres modes. */
  alliance(): string {
    const [a, b] = PLAYERS.map((p) => this.characterOf(p));
    if (!this.host.teams() || !a || !b) return '';
    return duoAllied(resolveChoice(a, this.pick.camp[0]), resolveChoice(b, this.pick.camp[1])) ? TEAM_TEXTS.duoSame : TEAM_TEXTS.duoOpposed;
  }

  refresh(): void {
    if (!this.on) return;
    const { at, stage, zone } = this.pick;
    for (const p of PLAYERS) {
      const o = (1 - p) as 0 | 1;
      const other = stage[o] === 'pick' ? undefined : this.characterOf(o);
      this.pickers[p].setTaken((c) => (c === other ? playerTag(o) : null));
      this.pickers[p].select(at[p]);
      const z = zone[p];
      this.pickers[p].markDuo({ tag: `${playerTag(p)}${stage[p] === 'pick' ? '' : ' ✓'}`, locked: stage[p] !== 'pick', zone: z === 'grid' || z === 'tabs' ? z : 'below' });
    }
    const vertical = chooseLayout(2, window.innerWidth, window.innerHeight, getSplitPref()) === 'vertical';
    for (const p of PLAYERS) this.refreshSheet(p, vertical ? (p === 0 ? 'left' : 'right') : p === 0 ? 'top' : 'bottom');
    const [a, b] = PLAYERS.map((p) => this.characterOf(p));
    this.allies.textContent = this.alliance();
    window.clearTimeout(this.previewTimer);
    const one = a ?? b;
    const two = b ?? a;
    if (one && two) this.previewTimer = window.setTimeout(() => this.host.preview(one, two), PREVIEW_DELAY_MS);
  }

  private refreshSheet(p: 0 | 1, side: 'left' | 'right' | 'top' | 'bottom'): void {
    const s = this.sheets[p];
    const { at, stage, zone } = this.pick;
    const c = this.characterOf(p);
    const ready = stage[p] === 'ready';
    const taken = stage[p] === 'pick' && this.pick.takenFor(p, at[p]);
    s.root.classList.toggle('ready', ready);
    s.who.innerHTML = t('duo.player', { n: p + 1, side: t(`menu.side.${side}`), icon: `<i class="side-icon ${side}" aria-hidden="true"></i>` });
    s.state.className = `duo-state${ready ? ' ready' : taken ? ' taken' : ''}`;
    s.state.disabled = taken;
    s.state.textContent = ready ? `✓ ${t('duo.ready')}` : taken ? t('menu.takenBy', { name: playerTag(1 - p) }) : t('menu.pick');
    const shown = c?.id ?? '+';
    if (s.shown !== shown) {
      s.shown = shown;
      this.describe(s, c, p);
    }

    const free = c !== undefined && campOf(c) === 'sans-boussole';
    s.camp.classList.toggle('hidden', !this.host.teams());
    s.camp.classList.toggle('active', stage[p] === 'camp');
    s.camp.style.visibility = c ? '' : 'hidden';
    if (c) {
      const camp = campOf(c);
      s.campLabel.innerHTML = camp === 'sans-boussole' ? t('duo.camp') : TEAM_TEXTS.campOf(`${teamChip(camp)} ${TEAM_NAMES[camp]}`);
    }
    for (const b of s.campButtons) {
      const on = b.dataset.team === this.pick.camp[p];
      b.classList.toggle('hidden', !free);
      b.classList.toggle('selected', on);
      b.setAttribute('aria-pressed', String(on));
      b.disabled = ready;
    }

    const aids = beginnerAidsOn(p);
    s.aids.classList.toggle('on', aids);
    s.aids.classList.toggle('new', this.host.firstRun() && !aids);
    s.aids.classList.toggle('cursor', zone[p] === 'aids');
    s.aids.setAttribute('aria-checked', String(aids));
    s.dice.classList.toggle('cursor', zone[p] === 'random');
    s.dice.disabled = stage[p] !== 'pick';

    const pad = this.host.pad(p);
    const keys = getKeyConfig()[p === 0 ? 'p1' : 'p2'];
    const ok = pad ? `<kbd>${pad.okIndex === 1 ? pad.right : pad.bottom}</kbd>` : kbdList(keys.drift, 1);
    const dirs = pad ? t('help.leftStick') : stage[p] === 'camp' ? `${kbdList(keys.left, 1)}${kbdList(keys.right, 1)}` : dirsHtml(keys);
    s.keys.innerHTML = ready ? t('duo.keysUndo', { ok }) : t(stage[p] === 'camp' ? 'duo.keysCamp' : 'duo.keys', { dirs, ok });
  }

  /** Nom, barres et pouvoir ; carte « + Mon pilote » : son explication. */
  private describe(s: Sheet, c: CharacterDef | undefined, p: 0 | 1): void {
    if (!c) {
      s.name.innerHTML = `<b style="color:#ffd23f">+ ${t('menu.myDriver')}</b>`;
      s.stats.innerHTML = '';
      s.sig.innerHTML = `<span>${t('menu.myDriverText')}</span>`;
      s.sig.title = '';
      return;
    }
    s.name.innerHTML = driverNameHtml(c);
    s.stats.innerHTML = statBarsHtml(c);
    s.sig.innerHTML = `${signatureIconSvg(c.signature.icon, 26)}<span>${c.unlocked ? sigShort(c) : t('menu.lockedLong')}</span>`;
    s.sig.title = `${sigName(c)} : ${sigDescription(c)}`;
    if (!c.custom) return;
    const edit = el('button', 'duo-edit', s.name, `🔧 ${t('menu.edit')}`);
    edit.type = 'button';
    edit.tabIndex = -1;
    edit.addEventListener('click', () => {
      this.builder = p;
      this.host.workshop(c.id);
    });
  }
}
