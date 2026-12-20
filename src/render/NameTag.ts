/**
 * Étiquette de nom au-dessus d'un kart rival : sprite à texture canvas (1 draw call, créée une fois).
 * Pastille de la couleur du pilote + nom de famille ; le rang est mis à jour seulement s'il change.
 */
import * as THREE from 'three';
import type { CharacterDef } from '../core/types';

const W = 256;
const H = 64;

export class NameTag {
  readonly sprite: THREE.Sprite;
  private readonly canvas: HTMLCanvasElement;
  private readonly tex: THREE.CanvasTexture;
  private readonly label: string;
  private readonly color: string;
  private rank = -1;

  constructor(def: CharacterDef) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    const parts = def.name.split(' ');
    this.label = parts.length > 1 ? parts.slice(1).join(' ') : def.name;
    this.color = `#${def.colors.body.toString(16).padStart(6, '0')}`;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false });
    this.sprite = new THREE.Sprite(mat);
    this.sprite.scale.set(2.6, 0.65, 1);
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
    g.fillStyle = 'rgba(16,19,42,0.72)';
    g.beginPath();
    g.roundRect(4, 8, W - 8, H - 16, 18);
    g.fill();
    g.fillStyle = this.color;
    g.beginPath();
    g.arc(30, H / 2, 13, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#fff';
    g.font = 'italic 900 28px system-ui, -apple-system, sans-serif';
    g.textBaseline = 'middle';
    const txt = rank > 0 ? `${rank}. ${this.label}` : this.label;
    g.fillText(txt, 52, H / 2 + 1, W - 64);
    this.tex.needsUpdate = true;
  }

  dispose(): void {
    this.tex.dispose();
    (this.sprite.material as THREE.SpriteMaterial).dispose();
  }
}
