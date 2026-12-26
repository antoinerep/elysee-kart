/**
 * Tempête (`TrackData.storm`) : flèche de rafale, et crème ou farine sur la vue du joueur touché. Une instance par vue : en
 * écran partagé, seule la moitié touchée est salie. Dense aux bords, au plus STORM_SCREEN_CENTER au milieu, une seule montée
 * puis une seule descente (aucun clignotement). Rien que `transform` et `opacity`, sans flou. « Mouvements réduits » : simple
 * bord coloré, fixe. Placé sous les éléments du HUD ; les images sont créées au premier circuit qui a une tempête.
 */
import type { RaceManager } from '../core/RaceManager';
import type { StormThrow } from '../core/types';
import { gustSide } from '../physics/storm';
import { STORM_SCREEN_CENTER, STORM_SCREEN_TIME } from '../physics/tuning';
import { t } from '../i18n';
import { reducedMotionActive } from './a11yPrefs';
import './storm.css';

const RISE = 0.15;
const HOLD = 1.5;

/** Une seule masse : le contour d'abord, l'aplat par-dessus. */
const layered = (shapes: string): string => `<g class="rim">${shapes}</g><g>${shapes}</g>`;

/** Lobes et coulures de crème sur les quatre bords (repère 160 × 90, étiré à la vue). */
function creamSvg(): string {
  const blobs: string[] = [];
  const put = (x: number, y: number, r: number): void => void blobs.push(`<ellipse cx="${x}" cy="${y}" rx="${r * 1.15}" ry="${r}"/>`);
  for (let i = 0; i <= 10; i++) put(i * 16, i % 2 ? 1 : -2, 11 + ((i * 7) % 5));
  for (let i = 0; i <= 5; i++) {
    put(i % 2 ? -1 : 2, 12 + i * 15, 12 + ((i * 5) % 6));
    put(i % 2 ? 161 : 158, 10 + i * 15, 12 + ((i * 8) % 6));
  }
  for (const [x, r] of [[14, 13], [34, 8], [126, 8], [147, 14]]) put(x, 92, r);
  return layered(blobs.join(''));
}
function dripsSvg(): string {
  const d: string[] = [];
  for (const [x, w, h] of [[9, 7, 44], [23, 5, 30], [37, 6, 22], [54, 4, 14], [104, 4, 13], [121, 6, 24], [135, 5, 34], [150, 7, 46]]) d.push(`<rect x="${x - w / 2}" y="-10" width="${w}" height="${h + 10}" rx="${w / 2}"/>`);
  return layered(d.join(''));
}
const svg = (inner: string): string => `<svg viewBox="0 0 160 90" preserveAspectRatio="none" aria-hidden="true">${inner}</svg>`;

/** Mouchetures de farine, serrées aux bords, absentes du milieu. */
function flourSvg(): string {
  let a = 1789;
  const rnd = (): number => (a = (a * 16807) % 2147483647) / 2147483647;
  let d = '';
  for (let i = 0; i < 260; i++) {
    const x = rnd() * 160;
    const y = rnd() * 90;
    const out = Math.max(Math.abs(x - 80) / 80, Math.abs(y - 45) / 45);
    if (out < 0.62 || rnd() > (out - 0.5) * 2) continue;
    const r = 0.4 + rnd() * 1.5 * out;
    d += `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(2 * r).toFixed(1)} 0a${r.toFixed(1)} ${r.toFixed(1)} 0 1 0 ${(-2 * r).toFixed(1)} 0`;
  }
  return `<path d="${d}"/>`;
}

export class StormHud {
  private built = false;
  private layer!: HTMLDivElement;
  private gust!: HTMLDivElement;
  private drips!: HTMLElement;
  private powder!: HTMLElement;
  private cloud!: HTMLElement;
  private side = 0;
  private label: 'hud.gust' | 'hud.burle' = 'hud.gust';
  private blowing = false;
  private hits = -1;
  private age = Infinity;
  private kind: StormThrow = 'cream';
  private still = false;

  constructor(private readonly root: HTMLElement, private readonly say: (text: string) => void) {}

  /** Nouvelle course : écran propre, flèche éteinte. */
  clear(): void {
    this.hits = -1;
    this.age = Infinity;
    if (!this.built) return;
    this.layer.style.display = 'none';
    this.setGust(0, false);
  }

  private build(): void {
    this.built = true;
    const center = STORM_SCREEN_CENTER;
    this.layer = document.createElement('div');
    this.layer.className = 'hud-splat';
    this.layer.style.display = 'none';
    this.layer.innerHTML =
      `<div class="sp-veil" style="--c:${center}"></div><div class="sp-cream">${svg(creamSvg())}</div><div class="sp-drips">${svg(dripsSvg())}</div>` +
      `<div class="sp-cloud" style="--c:${center}"></div><div class="sp-powder">${svg(flourSvg())}</div>`;
    this.root.insertBefore(this.layer, this.root.firstChild);
    this.drips = this.layer.querySelector<HTMLElement>('.sp-drips')!;
    this.powder = this.layer.querySelector<HTMLElement>('.sp-powder')!;
    this.cloud = this.layer.querySelector<HTMLElement>('.sp-cloud')!;
    this.gust = document.createElement('div');
    this.gust.className = 'hud-gust hidden';
    this.gust.setAttribute('role', 'status');
    this.gust.innerHTML = `<svg viewBox="0 0 48 24" aria-hidden="true"><path d="M2 8h26V1l18 11-18 11v-7H2z"/></svg><span>${t('hud.gust')}</span>`;
    this.root.appendChild(this.gust);
  }

  private setGust(side: number, blowing: boolean): void {
    if (side === this.side && blowing === this.blowing) return;
    this.side = side;
    this.blowing = blowing;
    this.gust.classList.toggle('hidden', side === 0);
    this.gust.classList.toggle('left', side < 0);
    this.gust.classList.toggle('blow', blowing);
  }

  update(dt: number, race: RaceManager, id: number): void {
    const storm = race.track.storm;
    if (!storm) {
      if (this.built && (this.side !== 0 || this.age < STORM_SCREEN_TIME)) this.clear();
      return;
    }
    if (!this.built) this.build();
    const key = race.track.variant === 'burle' ? 'hud.burle' : 'hud.gust';
    if (key !== this.label) this.gust.lastElementChild!.textContent = t((this.label = key));
    const kart = race.karts[id];
    const live = race.phase === 'racing' && !race.racers[id].finished;
    this.setGust(live ? gustSide(race.track, kart) : 0, storm.force > 0);

    if (this.hits < 0) this.hits = kart.splatCount;
    if (kart.splatCount !== this.hits) {
      this.hits = kart.splatCount;
      this.start(kart.flourTime > 0 ? 'flour' : 'cream');
    }
    if (this.age >= STORM_SCREEN_TIME) return;
    this.age += dt;
    const a = this.age;
    if (a >= STORM_SCREEN_TIME) {
      this.layer.style.display = 'none';
      return;
    }
    const out = 1 - Math.max(0, (a - HOLD) / (STORM_SCREEN_TIME - HOLD));
    this.layer.style.opacity = Math.min(1, a / RISE, out).toFixed(2);
    if (this.still) return;
    if (this.kind === 'cream') this.drips.style.transform = `translateY(${(-34 + 40 * Math.min(1, a / 2.4)).toFixed(1)}%)`;
    else {
      // Le nuage se dissipe d'abord, puis la pluie fait descendre la poudre.
      this.cloud.style.opacity = Math.max(0.4, 1 - a / 1.6).toFixed(2);
      this.powder.style.transform = `translateY(${(Math.max(0, a - 1) * 9).toFixed(1)}%)`;
    }
  }

  private start(kind: StormThrow): void {
    this.kind = kind;
    this.age = 0;
    this.still = reducedMotionActive();
    this.layer.className = `hud-splat ${kind}${this.still ? ' still' : ''}`;
    this.layer.style.opacity = '0';
    this.layer.style.display = '';
    this.say(t(kind === 'cream' ? 'hud.hitCream' : 'hud.hitFlour'));
  }
}
