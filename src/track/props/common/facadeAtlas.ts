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

/** Atlas rectangulaire à rangement serré (chaque cellule va dans le premier trou, le plus haut possible). */
export interface DenseAtlas {
  width: number;
  height: number;
}

/** Coin haut gauche de chaque cellule, dans l'ordre `names` ; null si tout ne tient pas. */
function packDense(names: readonly string[], cells: Record<string, AtlasCell>, W: number, H: number): Map<string, [number, number]> | null {
  let free: Array<[number, number, number, number]> = [[0, 0, W, H]];
  const at = new Map<string, [number, number]>();
  for (const n of names) {
    const { w, h } = cells[n];
    let best: [number, number, number, number] | null = null;
    for (const f of free) if (f[2] >= w && f[3] >= h && (!best || f[1] < best[1] || (f[1] === best[1] && f[0] < best[0]))) best = f;
    if (!best) return null;
    const [x, y] = best;
    at.set(n, [x, y]);
    free = free.flatMap((f): Array<[number, number, number, number]> => {
      const [fx, fy, fw, fh] = f;
      if (x >= fx + fw || x + w <= fx || y >= fy + fh || y + h <= fy) return [f];
      const cut: Array<[number, number, number, number]> = [
        [fx, fy, x - fx, fh],
        [x + w, fy, fx + fw - x - w, fh],
        [fx, fy, fw, y - fy],
        [fx, y + h, fw, fy + fh - y - h],
      ];
      return cut.filter((c) => c[2] > 0 && c[3] > 0);
    });
  }
  return at;
}

/** `size` : côté de l'atlas carré, rangé en étagères ; ou un atlas rectangulaire serré. */
export function createFacadeAtlas(cells: Record<string, AtlasCell>, size: number | DenseAtlas = 1024): FacadeAtlas {
  const dense = typeof size === 'number' ? null : size;
  const W = typeof size === 'number' ? size : size.width;
  const H = typeof size === 'number' ? size : size.height;
  const all: Record<string, AtlasCell> = {
    ...cells,
    white: { w: 32, h: 32, mw: 1, mh: 1, paint: (p) => p.rect(0, 0, 1, 1, '#ffffff') },
  };
  // rangement en étagères, des plus hautes aux plus basses
  const names = Object.keys(all).sort((a, b) => all[b].h - all[a].h || (dense ? all[b].w - all[a].w : 0));
  const uv = new Map<string, readonly [number, number, number, number]>();
  const packed = dense && packDense(names, all, W, H);
  if (dense && !packed) throw new Error(`Atlas de façades : les cellules ne tiennent pas dans ${W} × ${H} px`);
  const at = packed ?? new Map<string, [number, number]>();
  let x = 0;
  let y = 0;
  let shelf = 0;
  for (const n of names) {
    const c = all[n];
    if (packed) [x, y] = packed.get(n) as [number, number];
    else {
      if (x + c.w > W) {
        x = 0;
        y += shelf;
        shelf = 0;
      }
      if (y + c.h > H) throw new Error(`Atlas de façades : la cellule ${n} ne tient pas dans ${W} px`);
      at.set(n, [x, y]);
    }
    const m = n === 'white' ? 12 : 1; // marge contre le débordement des mipmaps
    uv.set(n, [(x + m) / W, 1 - (y + c.h - m) / H, (x + c.w - m) / W, 1 - (y + m) / H]);
    x += c.w;
    shelf = Math.max(shelf, c.h);
  }
  let texture: THREE.Texture | null = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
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
