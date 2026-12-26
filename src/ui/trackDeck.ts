/**
 * Écran circuit : vignette et difficulté de chaque carte, panneau du circuit choisi (image, tracé, difficulté, records).
 * Images et tracés viennent de `scripts/vignettes.mjs` ; ils ne sont demandés qu'à la première ouverture de l'écran.
 * Sans eux (réseau coupé, circuit nouveau), les cartes et le panneau gardent leur texte.
 */
import './trackDeck.css';
import { t } from '../i18n';
import type { TrackLevel } from '../track/cityMeta';

const SHOTS = import.meta.glob<string>('./vignettes/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });
const LEVELS: readonly TrackLevel[] = ['easy', 'medium', 'hard', 'veryHard'];
const LEVEL_KEYS = { easy: 'menu.easy', medium: 'menu.medium', hard: 'menu.hard', veryHard: 'menu.veryHard' } as const;

export interface DeckTrack {
  id: string;
  name: string;
  city: string;
  level?: TrackLevel;
}

/** Une à quatre barres et le mot : jamais la couleur seule. */
export function levelBadge(level: TrackLevel | undefined): string {
  if (!level) return '';
  return `<div class="track-level lv-${level}">${'<i></i>'.repeat(LEVELS.indexOf(level) + 1)}<span>${t(LEVEL_KEYS[level])}</span></div>`;
}

/** Tracé fermé (x, y alternés dans un carré de 100), départ marqué. */
export function pathSvg(p: readonly number[]): string {
  const pts: string[] = [];
  for (let i = 0; i + 1 < p.length; i += 2) pts.push(`${p[i]},${p[i + 1]}`);
  const line = `points="${pts.join(' ')}"`;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon class="tp-edge" ${line}/><polygon class="tp-road" ${line}/><circle cx="${p[0]}" cy="${p[1]}" r="5"/></svg>`;
}

export class TrackDeck {
  private readonly panel: HTMLElement;
  private paths: Readonly<Record<string, readonly number[]>> = {};
  private loaded = false;
  private sel = -1;

  /** `cards` : une par circuit, puis « Surprise ». */
  constructor(
    private readonly list: HTMLElement,
    private readonly cards: readonly HTMLElement[],
    private readonly tracks: readonly DeckTrack[],
  ) {
    this.panel = document.createElement('div');
    this.panel.className = 'track-panel';
    list.append(this.panel);
    this.panel.dataset.testid = 'track-panel';
    window.addEventListener('resize', () => this.reveal()); // téléphone tourné ou clavier refermé
  }

  /** Écran ouvert : demande les images et les tracés, une seule fois. */
  load(): void {
    if (this.loaded) return;
    this.loaded = true;
    this.tracks.forEach((tr, i) => {
      const url = SHOTS[`./vignettes/${tr.id}.webp`];
      if (url) this.cards[i].style.setProperty('--shot', `url("${url}")`);
    });
    this.show(this.sel);
    import('./trackPaths').then(
      (m) => {
        this.paths = m.TRACK_PATHS;
        this.show(this.sel);
      },
      () => {
        this.loaded = false; // hors ligne : nouvel essai à la prochaine ouverture
      },
    );
  }

  /** La liste défile (téléphone) : un appui peut être le début d'un glissement. */
  get scrolls(): boolean {
    return this.list.scrollWidth > this.list.clientWidth;
  }

  /** Amène la carte choisie au milieu de la liste si elle n'y est pas en entier. */
  reveal(): void {
    const card = this.cards[this.sel];
    if (!card || !this.scrolls) return;
    const left = card.getBoundingClientRect().left - this.list.getBoundingClientRect().left;
    const width = card.offsetWidth;
    if (left < 0 || left + width > this.list.clientWidth) this.list.scrollLeft += left - (this.list.clientWidth - width) / 2;
  }

  /** Circuit choisi, ou ses records changés. */
  show(i: number): void {
    const moved = i !== this.sel;
    this.sel = i;
    const card = this.cards[i];
    if (!card) return;
    if (moved) this.reveal();
    const tr = this.tracks[i];
    this.panel.classList.toggle('surprise', !tr);
    this.panel.style.setProperty('--shot', card.style.getPropertyValue('--shot') || 'none');
    if (!tr) {
      this.panel.innerHTML = `<div class="tp-shot"><b>${t('menu.surprise')}</b></div><div class="tp-path">?</div>`;
      return;
    }
    const path = this.paths[tr.id];
    this.panel.innerHTML = `<div class="tp-shot"><b>${tr.city}</b><span>${tr.name}</span></div><div class="tp-path">${path ? pathSvg(path) : ''}</div><div class="tp-info">${levelBadge(tr.level)}<div class="tp-rec">${card.querySelector('.track-rec')?.innerHTML ?? ''}</div></div>`;
  }
}
