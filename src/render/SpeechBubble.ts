/**
 * Bulle de dialogue BD au-dessus d'un kart (sprite canvas réutilisé, invisible = 0 draw call).
 * `say(lines)` enchaîne une ou plusieurs répliques (ex. Macron : « En même temps… » puis « For Sure ! »),
 * chacune avec un pop + léger rebond.
 */
import * as THREE from 'three';
import { CATCHPHRASE_BUBBLE_TIME } from '../physics/tuning';

const W = 320;
const H = 112;
/** Durée d'affichage d'une réplique (s) ; la dernière d'une séquence reste BUBBLE_TIME. */
export const BUBBLE_TIME = CATCHPHRASE_BUBBLE_TIME;
export const BUBBLE_STEP_TIME = 0.9;
const BASE_SCALE_X = 3.2;
const BASE_SCALE_Y = (BASE_SCALE_X * H) / W;

export class SpeechBubble {
  readonly sprite: THREE.Sprite;
  private readonly canvas: HTMLCanvasElement;
  private readonly tex: THREE.CanvasTexture;
  private readonly queue: string[] = [];
  private time = 0;
  private duration = 0;
  private current = '';

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W;
    this.canvas.height = H;
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, depthTest: false });
    this.sprite = new THREE.Sprite(mat);
    this.sprite.position.set(0, 3.4, 0);
    this.sprite.renderOrder = 4;
    this.sprite.visible = false;
  }

  get active(): boolean {
    return this.sprite.visible;
  }
  get text(): string {
    return this.sprite.visible ? this.current : '';
  }

  /** Affiche une séquence de répliques (remplace la séquence en cours). */
  /** Ferme la bulle en cours et oublie la suite. */
  clear(): void {
    this.queue.length = 0;
    this.sprite.visible = false;
  }

  say(lines: readonly string[]): void {
    this.queue.length = 0;
    for (const l of lines) if (l) this.queue.push(l);
    this.next();
  }

  private next(): void {
    const line = this.queue.shift();
    if (line === undefined) {
      this.sprite.visible = false;
      this.current = '';
      return;
    }
    this.current = line;
    this.time = 0;
    this.duration = this.queue.length > 0 ? BUBBLE_STEP_TIME : BUBBLE_TIME;
    this.draw(line);
    this.sprite.visible = true;
  }

  /** `lift` : remontée au-dessus du parachute en vol plané (m). */
  update(dt: number, lift = 0): void {
    if (!this.sprite.visible) return;
    this.time += dt;
    if (this.time >= this.duration) {
      this.next();
      if (!this.sprite.visible) return;
    }
    // Pop (0 → 1.15 → 1) puis léger rebond vertical, fondu sur la fin.
    const t = this.time;
    const pop = t < 0.12 ? (t / 0.12) * 1.15 : t < 0.22 ? 1.15 - ((t - 0.12) / 0.1) * 0.15 : 1;
    this.sprite.scale.set(BASE_SCALE_X * pop, BASE_SCALE_Y * pop, 1);
    this.sprite.position.y = 3.4 + lift + Math.abs(Math.sin(t * 7)) * 0.12 * Math.max(0, 1 - t);
    const mat = this.sprite.material as THREE.SpriteMaterial;
    mat.opacity = Math.min(1, (this.duration - t) / 0.2);
  }

  private draw(text: string): void {
    const g = this.canvas.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#fff';
    g.strokeStyle = '#10132a';
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(6, 6, W - 12, H - 40, 26);
    g.fill();
    g.stroke();
    // Pointe de la bulle
    g.beginPath();
    g.moveTo(W / 2 - 18, H - 36);
    g.lineTo(W / 2, H - 6);
    g.lineTo(W / 2 + 14, H - 36);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillRect(W / 2 - 15, H - 40, 26, 8);
    g.fillStyle = '#10132a';
    g.textAlign = 'center';
    // Police réduite pour les répliques longues (« La République, c'est moi ! ») plutôt qu'un texte écrasé.
    let size = 34;
    g.font = `italic 900 ${size}px system-ui, -apple-system, sans-serif`;
    while (size > 20 && g.measureText(text).width > W - 40) {
      size -= 2;
      g.font = `italic 900 ${size}px system-ui, -apple-system, sans-serif`;
    }
    g.textBaseline = 'middle';
    g.fillText(text, W / 2, (H - 34) / 2 + 3, W - 40);
    this.tex.needsUpdate = true;
  }

  dispose(): void {
    this.tex.dispose();
    (this.sprite.material as THREE.SpriteMaterial).dispose();
  }
}
