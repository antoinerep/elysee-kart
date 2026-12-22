/**
 * Outils communs aux villes — atlas de façades peint par le code : chaque cellule (façade, pignon, toit…) est
 * dessinée dans un canvas unique, donc UN matériau et UN draw call pour toute la ville « de fond ».
 *
 * Emploi : `createFacadeAtlas({ haussA: { w: 256, h: 384, paint: (p) => {…} }, … })`, puis `atlas.uv('haussA')`.
 * `paint` reçoit un pinceau en mètres (origine en bas à gauche). La cellule blanche `white` est ajoutée d'office
 * (faces teintées par couleur de sommet). Sans DOM (tests Node), la texture est nulle : couleurs de sommets seules.
 */
import * as THREE from 'three';

export interface AtlasCell {
  /** Taille en pixels. */
  w: number;
  h: number;
  /** Taille représentée (m). */
  mw: number;
  mh: number;
  paint(p: FacadeBrush): void;
}

/** Pinceau en mètres, y vers le haut. */
export class FacadeBrush {
  constructor(
    readonly g: CanvasRenderingContext2D,
    private readonly ox: number,
    private readonly oy: number,
    private readonly sx: number,
    private readonly sy: number,
    readonly mw: number,
    readonly mh: number,
  ) {}
  X(m: number): number {
    return this.ox + m * this.sx;
  }
  Y(m: number): number {
    return this.oy - m * this.sy;
  }
  /** Rectangle [xa, xb] × [ya, yb] en mètres. */
  rect(xa: number, ya: number, xb: number, yb: number, color: string): void {
    this.g.fillStyle = color;
    this.g.fillRect(this.X(xa), this.Y(yb), (xb - xa) * this.sx, (yb - ya) * this.sy);
  }
  /** Baie en plein cintre (base ya, sommet yb). */
  arch(xa: number, ya: number, xb: number, yb: number, color: string): void {
    const r = (xb - xa) / 2;
    this.rect(xa, ya, xb, yb - r, color);
    this.g.beginPath();
    this.g.ellipse(this.X((xa + xb) / 2), this.Y(yb - r) + 0.5, r * this.sx, r * this.sy, 0, Math.PI, 0);
    this.g.fill();
  }
  /** Fenêtre : chambranle, vitre sombre à reflet, meneau. */
  window(cx: number, y: number, w: number, h: number, frame = '#f4ecdb', glass = '#38454f'): void {
    this.rect(cx - w / 2 - 0.16, y - 0.12, cx + w / 2 + 0.16, y + h + 0.16, frame);
    this.rect(cx - w / 2, y, cx + w / 2, y + h, glass);
    this.rect(cx - w / 2, y + h * 0.55, cx + w / 2, y + h, 'rgba(150,175,195,0.28)');
    this.rect(cx - 0.05, y, cx + 0.05, y + h, frame);
    this.rect(cx - w / 2, y + h * 0.68, cx + w / 2, y + h * 0.68 + 0.09, frame);
  }
  /** Texte centré, réduit pour tenir dans `maxW` mètres. */
  text(s: string, cx: number, y: number, hM: number, maxW: number, color: string, font = 'bold', family = 'serif'): void {
    const g = this.g;
    let px = hM * this.sy;
    g.fillStyle = color;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (; px > 6; px -= 1) {
      g.font = `${font} ${px}px ${family}`;
      if (g.measureText(s).width <= maxW * this.sx) break;
    }
    g.fillText(s, this.X(cx), this.Y(y));
  }
}

export interface FacadeAtlas {
  texture: THREE.Texture | null;
  /** Région [u0, v0, u1, v1] de la cellule (v = 0 en bas). */
  uv(cell: string): readonly [number, number, number, number];
}

export function createFacadeAtlas(cells: Record<string, AtlasCell>, size = 1024): FacadeAtlas {
  const all: Record<string, AtlasCell> = {
    ...cells,
    white: { w: 32, h: 32, mw: 1, mh: 1, paint: (p) => p.rect(0, 0, 1, 1, '#ffffff') },
  };
  // rangement en étagères, des plus hautes aux plus basses
  const names = Object.keys(all).sort((a, b) => all[b].h - all[a].h);
  const uv = new Map<string, readonly [number, number, number, number]>();
  const at = new Map<string, [number, number]>();
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const n of names) {
    const c = all[n];
    if (x + c.w > size) {
      x = 0;
      y += shelf;
      shelf = 0;
    }
    if (y + c.h > size) throw new Error(`Atlas de façades : la cellule ${n} ne tient pas dans ${size} px`);
    at.set(n, [x, y]);
    const m = n === 'white' ? 12 : 1; // marge contre le débordement des mipmaps
    uv.set(n, [(x + m) / size, 1 - (y + c.h - m) / size, (x + c.w - m) / size, 1 - (y + m) / size]);
    x += c.w;
    shelf = Math.max(shelf, c.h);
  }
  let texture: THREE.Texture | null = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d');
    if (g) {
      for (const n of names) {
        const c = all[n];
        const [px, py] = at.get(n) as [number, number];
        g.save();
        g.beginPath();
        g.rect(px, py, c.w, c.h);
        g.clip();
        c.paint(new FacadeBrush(g, px, py + c.h, c.w / c.mw, c.h / c.mh, c.mw, c.mh));
        g.restore();
      }
      texture = new THREE.CanvasTexture(cv);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
    }
  }
  return {
    texture,
    uv: (cell) => {
      const r = uv.get(cell);
      if (!r) throw new Error(`Atlas de façades : cellule inconnue ${cell}`);
      return r;
    },
  };
}
