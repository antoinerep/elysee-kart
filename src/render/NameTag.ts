/**
 * Étiquette de nom au-dessus d'un kart rival : sprite à texture canvas (1 draw call, créée une fois).
 * Pastille de la couleur du pilote + nom de famille ; le rang est mis à jour seulement s'il change.
 * Humain (écran partagé / en ligne) : icône 👤 + pseudo, cadre à la couleur du joueur, étiquette plus grande.
 * Bot (quand il y a plusieurs humains) : icône 🤖 + nom du pilote, style discret (fond pâle, plus petite).
 */
import * as THREE from 'three';
import type { CharacterDef } from '../core/types';
import { BOT_ICON, HUMAN_ICON } from '../core/humans';

const W = 256;
const H = 64;

export interface NameTagOptions {
  /** Humain : pseudo + couleur joueur (CSS). */
  human?: { name: string; color: string };
  /** Bot à distinguer des humains (icône 🤖, style discret). */
  bot?: boolean;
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
  private rank = -1;
  /** Texte affiché (tests, debug). */
  text = '';
  readonly kind: 'human' | 'bot' | 'rival';

  constructor(def: CharacterDef, opts: NameTagOptions = {}) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    const parts = def.name.split(' ');
    const short = parts.length > 1 ? parts.slice(1).join(' ') : def.name;
    this.kind = opts.human ? 'human' : opts.bot ? 'bot' : 'rival';
    this.label = opts.human ? opts.human.name : short;
    this.color = `#${def.colors.body.toString(16).padStart(6, '0')}`;
    this.frame = opts.human ? opts.human.color : null;
    this.icon = opts.human ? HUMAN_ICON : opts.bot ? BOT_ICON : '';
    this.discreet = !!opts.bot;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false });
    this.sprite = new THREE.Sprite(mat);
    const k = opts.human ? 1.12 : opts.bot ? 0.85 : 1;
    this.sprite.scale.set(2.6 * k, 0.65 * k, 1);
    this.sprite.position.set(0, 2.45, 0);
    this.sprite.renderOrder = 3;
    this.draw(0);
  }

  setRank(rank: number): void {
    if (rank !== this.rank) this.draw(rank);
  }

  private draw(rank: number): void {
    this.rank = rank;
    const g = this.canvas.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, W, H);
    g.fillStyle = this.discreet ? 'rgba(16,19,42,0.42)' : 'rgba(16,19,42,0.78)';
    g.beginPath();
    g.roundRect(4, 8, W - 8, H - 16, 18);
    g.fill();
    if (this.frame) {
      g.strokeStyle = this.frame;
      g.lineWidth = 5;
      g.stroke();
    }
    g.fillStyle = this.color;
    g.beginPath();
    g.arc(30, H / 2, 13, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.stroke();
    g.textBaseline = 'middle';
    let x = 52;
    if (this.icon) {
      g.font = '24px system-ui, "Apple Color Emoji", sans-serif';
      g.fillText(this.icon, x, H / 2 + 1);
      x += 30;
    }
    g.fillStyle = this.frame ?? (this.discreet ? 'rgba(255,255,255,0.78)' : '#fff');
    g.font = `italic ${this.discreet ? 700 : 900} ${this.discreet ? 24 : 28}px system-ui, -apple-system, sans-serif`;
    const txt = rank > 0 ? `${rank}. ${this.label}` : this.label;
    this.text = `${this.icon ? `${this.icon} ` : ''}${txt}`;
    g.fillText(txt, x, H / 2 + 1, W - x - 12);
    this.tex.needsUpdate = true;
  }

  dispose(): void {
    this.tex.dispose();
    (this.sprite.material as THREE.SpriteMaterial).dispose();
  }
}
