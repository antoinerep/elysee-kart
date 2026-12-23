/**
 * Étiquette de nom au-dessus d'un kart rival : sprite à texture canvas (1 draw call, créée une fois).
 * Pastille de la couleur du pilote + nom de famille ; le rang est mis à jour seulement s'il change.
 * Humain (écran partagé / en ligne) : icône 👤 + pseudo, cadre à la couleur du joueur, étiquette plus grande.
 * Bot (quand il y a plusieurs humains) : icône 🤖 + nom du pilote, style discret (fond pâle, plus petite).
 * Lisibilité (retour PO « on ne voit pas les noms ») : texture 2× (texte net), texte cerné de sombre, et `fit()`
 * agrandit l'étiquette avec la distance pour garder au moins NAME_TAG_HUMAN_MIN_PX (humain) / NAME_TAG_MIN_PX px
 * de haut à l'écran, dans chaque vue de l'écran partagé.
 */
import * as THREE from 'three';
import type { CharacterDef, TeamId } from '../core/types';
import { BOT_ICON, HUMAN_ICON } from '../core/humans';
import { NAME_TAG_HUMAN_MIN_PX, NAME_TAG_MAX_SCALE, NAME_TAG_MIN_PX } from '../physics/tuning';
import { drawTeamChip } from './teamChip';

/** Repère de dessin (logique) ; la texture est rendue à RES × ce repère. */
const W = 256;
const H = 64;
const RES = 2;
/** Hauteur du bas de l'étiquette au-dessus du kart (m). */
const TAG_BOTTOM_Y = 2.12;

export interface NameTagOptions {
  /** Humain : pseudo + couleur joueur (CSS). */
  human?: { name: string; color: string };
  /** Bot à distinguer des humains (icône 🤖, style discret). */
  bot?: boolean;
  /** Mode Coalitions : chevron du camp à la place de la pastille, nom en blanc. */
  team?: TeamId;
}

export class NameTag {
  readonly sprite: THREE.Sprite;
  private readonly canvas: HTMLCanvasElement;
  private readonly tex: THREE.CanvasTexture;
  private readonly label: string;
  private readonly color: string;
  private readonly frame: string | null;
  private readonly icon: string;
  private readonly discreet: boolean;
  private readonly team: TeamId | undefined;
  private rank = -1;
  /** Taille de base (m) : hauteur ; la largeur vaut 4 × la hauteur (texture 256 × 64). */
  private readonly baseH: number;
  private readonly minPx: number;
  private curH = 0;
  /** Texte affiché (tests, debug). */
  text = '';
  readonly kind: 'human' | 'bot' | 'rival';

  constructor(def: CharacterDef, opts: NameTagOptions = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W * RES;
    this.canvas.height = H * RES;
    const parts = def.name.split(' ');
    const short = parts.length > 1 ? parts.slice(1).join(' ') : def.name;
    this.kind = opts.human ? 'human' : opts.bot ? 'bot' : 'rival';
    this.label = opts.human ? opts.human.name : short;
    this.color = `#${def.colors.body.toString(16).padStart(6, '0')}`;
    this.frame = opts.human ? opts.human.color : null;
    this.icon = opts.human ? HUMAN_ICON : opts.bot ? BOT_ICON : '';
    this.discreet = !!opts.bot;
    this.team = opts.team;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false });
    this.sprite = new THREE.Sprite(mat);
    const k = opts.human ? 1.2 : opts.bot ? 0.85 : 1;
    this.baseH = 0.65 * k;
    this.minPx = opts.human ? NAME_TAG_HUMAN_MIN_PX : NAME_TAG_MIN_PX;
    this.setHeight(this.baseH);
    this.sprite.renderOrder = 3;
    this.draw(0);
  }

  /** Hauteur affichée (m) — tests / debug. */
  get height(): number {
    return this.curH;
  }

  /** Vol plané : remonte l'étiquette au-dessus du parachute (m). */
  setLift(m: number): void {
    if (m === this.lift) return;
    this.lift = m;
    this.sprite.position.y = TAG_BOTTOM_Y + this.curH / 2 + m;
  }
  private lift = 0;

  private setHeight(h: number): void {
    if (Math.abs(h - this.curH) < 1e-3) return;
    this.curH = h;
    this.sprite.scale.set(h * 4, h, 1);
    this.sprite.position.set(0, TAG_BOTTOM_Y + h / 2 + this.lift, 0);
  }

  /**
   * Adapte la taille à la vue : à `dist` m d'une caméra de champ vertical `fovDeg`, dans une vue de `viewHeightPx` px
   * CSS, l'étiquette fait au moins `minPx` px de haut (bornée à NAME_TAG_MAX_SCALE × sa taille de base). Sans allocation.
   */
  fit(dist: number, viewHeightPx: number, fovDeg: number): void {
    this.setHeight(fitTagHeight(this.baseH, this.minPx, dist, viewHeightPx, fovDeg));
  }

  setRank(rank: number): void {
    if (rank !== this.rank) this.draw(rank);
  }

  private draw(rank: number): void {
    this.rank = rank;
    const g = this.canvas.getContext('2d');
    if (!g) return;
    g.setTransform(RES, 0, 0, RES, 0, 0);
    g.clearRect(0, 0, W, H);
    g.fillStyle = this.discreet ? 'rgba(16,19,42,0.5)' : 'rgba(16,19,42,0.86)';
    g.beginPath();
    g.roundRect(4, 8, W - 8, H - 16, 18);
    g.fill();
    if (this.frame) {
      g.strokeStyle = this.frame;
      g.lineWidth = 5;
      g.stroke();
    }
    if (this.team) drawTeamChip(g, this.team, 30, H / 2, 32);
    else {
      g.fillStyle = this.color;
      g.beginPath();
      g.arc(30, H / 2, 13, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.stroke();
    }
    g.textBaseline = 'middle';
    let x = 52;
    if (this.icon) {
      g.font = '24px system-ui, "Apple Color Emoji", sans-serif';
      g.fillText(this.icon, x, H / 2 + 1);
      x += 30;
    }
    g.font = `italic ${this.discreet ? 700 : 900} ${this.discreet ? 24 : 30}px system-ui, -apple-system, sans-serif`;
    const txt = rank > 0 ? `${rank}. ${this.label}` : this.label;
    this.text = `${this.icon ? `${this.icon} ` : ''}${txt}`;
    // Contour sombre : le pseudo coloré reste lisible sur le ciel, la route ou un monument clair.
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.92)';
    g.lineWidth = this.discreet ? 4 : 6;
    g.strokeText(txt, x, H / 2 + 1, W - x - 12);
    g.fillStyle = this.team ? '#fff' : this.frame ?? (this.discreet ? 'rgba(255,255,255,0.82)' : '#fff');
    g.fillText(txt, x, H / 2 + 1, W - x - 12);
    this.tex.needsUpdate = true;
  }

  dispose(): void {
    this.tex.dispose();
    (this.sprite.material as THREE.SpriteMaterial).dispose();
  }
}

/**
 * Hauteur (m) d'une étiquette de base `baseH` pour qu'elle fasse au moins `minPx` px à l'écran à `dist` m d'une caméra
 * de champ vertical `fovDeg` dans une vue de `viewHeightPx` px, bornée à NAME_TAG_MAX_SCALE × `baseH`.
 */
export function fitTagHeight(baseH: number, minPx: number, dist: number, viewHeightPx: number, fovDeg: number): number {
  const need = (minPx * 2 * Math.max(0, dist) * Math.tan((fovDeg * Math.PI) / 360)) / Math.max(1, viewHeightPx);
  return Math.min(baseH * NAME_TAG_MAX_SCALE, Math.max(baseH, need));
}
