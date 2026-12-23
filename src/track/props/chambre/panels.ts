/**
 * La Chambre — tout ce qui porte du texte ou un dessin : affiches de campagne inventées, chiffres de la règle, cubes
 * à lettres, cahiers, bulletin oublié, médaille. Un atlas canvas (navigateur seulement) et un seul maillage : 1 draw
 * call. Le miroir remet les textes à l'endroit (quads alignés sur l'atlas).
 */
import * as THREE from 'three';
import { createToonMaterial } from '../../TrackBuilder';
import { V } from './kit';

const S = 1024;
type Rect = readonly [number, number, number, number];
/** Régions de l'atlas (pixels, origine en haut à gauche). */
const R = {
  doudou: [0, 0, 340, 470],
  sieste: [342, 0, 340, 470],
  recre: [684, 0, 340, 470],
  digits: [0, 474, 1024, 78],
  letters: [0, 556, 640, 160],
  dictee: [644, 556, 220, 160],
  prog: [868, 556, 156, 220],
  ballot: [644, 720, 220, 130],
  medal: [0, 720, 200, 200],
  drawing: [204, 720, 300, 220],
  caution: [508, 720, 132, 132],
  euro: [508, 856, 132, 132],
  white: [1000, 1000, 16, 16],
} as const satisfies Record<string, Rect>;
export type PanelId = keyof typeof R;

function paint(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  if (!g) return null;
  const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
  const box = (r: Rect, c: string): void => {
    g.fillStyle = c;
    g.fillRect(r[0], r[1], r[2], r[3]);
  };
  const text = (t: string, x: number, y: number, size: number, c: string, max = 1000): void => {
    g.font = `900 ${size}px ${FONT}`;
    g.fillStyle = c;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(t, x, y, max);
  };
  const disc = (x: number, y: number, rx: number, ry: number, c: string, a = 0): void => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    g.fill();
  };
  box([0, 0, S, S], '#ffffff');
  const bandeau = (x: number): void => {
    for (const [i, c] of ['#1d4fbf', '#ffffff', '#e5383b'].entries()) box([x + 12 + i * 105.3, 446, 105.3, 12], c);
  };
  // « Votez Doudou » : lapin en tissu, sourire de candidat
  {
    box(R.doudou, '#ffd23c');
    box([12, 12, 316, 446], '#1f63c9');
    text('VOTEZ', 170, 52, 58, '#ffffff', 300);
    disc(128, 158, 26, 74, '#f4c9a0', -0.12);
    disc(212, 158, 26, 74, '#f4c9a0', 0.12);
    disc(128, 162, 12, 52, '#f08fa4', -0.12);
    disc(212, 162, 12, 52, '#f08fa4', 0.12);
    disc(170, 372, 104, 92, '#e2ab7c');
    disc(170, 268, 88, 80, '#f4c9a0');
    disc(138, 256, 11, 14, '#20232c');
    disc(202, 256, 11, 14, '#20232c');
    disc(170, 284, 13, 9, '#e5586e');
    g.strokeStyle = '#20232c';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(170, 290, 34, 0.25, Math.PI - 0.25);
    g.stroke();
    g.save();
    g.translate(170, 372);
    g.rotate(-0.6);
    for (const [i, c] of ['#1d4fbf', '#ffffff', '#e5383b'].entries()) box([-96, -22 + i * 15, 192, 15], c);
    g.restore();
    box([12, 384, 316, 74], '#ffd23c');
    text('DOUDOU', 170, 420, 66, '#e5383b', 300);
    bandeau(0);
  }
  // « La sieste pour tous »
  {
    const x = 342;
    box(R.sieste, '#ffffff');
    box([x + 12, 12, 316, 446], '#5a3fae');
    text('LA SIESTE', x + 170, 56, 54, '#ffe27a', 304);
    disc(x + 170, 232, 112, 112, '#ffe27a');
    disc(x + 222, 200, 96, 96, '#5a3fae');
    g.strokeStyle = '#3b2a78';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(x + 108, 236, 18, 0.2, Math.PI - 0.2);
    g.stroke();
    g.beginPath();
    g.arc(x + 122, 292, 16, 0.2, Math.PI - 0.6);
    g.stroke();
    text('Z', x + 214, 226, 74, '#ffffff');
    text('Z', x + 254, 164, 54, '#ffffff');
    text('Z', x + 284, 118, 38, '#ffffff');
    box([x + 12, 366, 316, 92], '#ff8a2a');
    text('POUR TOUS', x + 170, 408, 54, '#ffffff', 304);
    bandeau(x);
  }
  // « Moins de brocolis, plus de récré »
  {
    const x = 684;
    box(R.recre, '#35b05a');
    box([x + 12, 12, 316, 446], '#fff6df');
    text('MOINS DE', x + 170, 46, 46, '#20232c', 300);
    text('BROCOLIS', x + 170, 98, 58, '#2c8f49', 304);
    box([x + 146, 218, 48, 96], '#8ccf6a');
    for (const [dx, dy, r] of [[-62, 206, 40], [62, 206, 40], [-28, 170, 44], [30, 168, 44], [0, 206, 46]] as const) disc(x + 170 + dx, dy, r, r, '#2c8f49');
    g.strokeStyle = '#e5383b';
    g.lineWidth = 20;
    g.beginPath();
    g.arc(x + 170, 232, 104, 0, Math.PI * 2);
    g.moveTo(x + 98, 306);
    g.lineTo(x + 242, 158);
    g.stroke();
    box([x + 12, 350, 316, 108], '#e5383b');
    text('PLUS DE RÉCRÉ', x + 170, 398, 52, '#ffffff', 300);
    bandeau(x);
  }
  // Chiffres de la règle (0 à 12) : 13 cases
  box(R.digits, '#ffd23c');
  for (let i = 0; i < 13; i++) text(String(i), 39.4 + i * 78.77, 516, 74, '#2a2f3c', 74);
  // Cubes V O T E
  for (const [i, [ch, bg]] of ([['V', '#e5383b'], ['O', '#ffc928'], ['T', '#2467d1'], ['E', '#35b05a']] as const).entries()) {
    box([i * 160, 556, 160, 160], bg);
    box([i * 160 + 12, 568, 136, 136], '#fff6e6');
    text(ch, i * 160 + 80, 640, 128, bg);
  }
  // Cahier : dictée
  const lines = (r: Rect, n: number): void => {
    g.strokeStyle = '#a9c8ea';
    g.lineWidth = 2;
    for (let i = 1; i < n; i++) {
      const y = r[1] + (r[3] * i) / n;
      g.beginPath();
      g.moveTo(r[0], y);
      g.lineTo(r[0] + r[2], y);
      g.stroke();
    }
  };
  box(R.dictee, '#fffdf4');
  lines(R.dictee, 9);
  text('Dictée', 720, 590, 38, '#23408e');
  text('0/20', 800, 646, 54, '#e5383b');
  text('« Promètre »', 754, 694, 26, '#23408e');
  // Couverture : Mon programme
  box(R.prog, '#e5383b');
  box([884, 592, 124, 96], '#ffffff');
  text('Mon', 946, 620, 32, '#23408e');
  text('programme', 946, 660, 26, '#23408e', 116);
  text('(brouillon)', 946, 730, 26, '#ffd23c', 140);
  // Bulletin de vote oublié
  box(R.ballot, '#fffdf4');
  box([652, 728, 204, 114], '#e8eef6');
  text('BULLETIN', 754, 756, 34, '#20232c', 190);
  text('Goûter à 16 h', 754, 796, 28, '#2467d1', 190);
  text('[x] oui   [x] oui', 754, 826, 22, '#e5383b', 190);
  // Médaille du meilleur perdant
  box(R.medal, '#f2b92f');
  disc(100, 820, 92, 92, '#ffdf7a');
  text('MEILLEUR', 100, 792, 34, '#8f5a0c', 160);
  text('PERDANT', 100, 830, 34, '#8f5a0c', 160);
  text('48 %', 100, 872, 32, '#e5383b', 160);
  // Dessin d'enfant : maison, soleil, palais à colonnes
  box(R.drawing, '#fffdf4');
  disc(462, 760, 26, 26, '#ffc928');
  box([236, 826, 200, 84], '#ffe9c2');
  for (let i = 0; i < 6; i++) box([246 + i * 34, 838, 12, 72], '#c99a5a');
  g.fillStyle = '#e5383b';
  g.beginPath();
  g.moveTo(224, 828);
  g.lineTo(336, 768);
  g.lineTo(448, 828);
  g.fill();
  box([330, 734, 4, 40], '#20232c');
  for (const [i, c] of ['#1d4fbf', '#ffffff', '#e5383b'].entries()) box([334 + i * 12, 736, 12, 22], c);
  box([204, 910, 300, 30], '#6fc36a');
  text('mon palai', 330, 926, 24, '#23408e');
  // Étiquette « Maman, laisse allumé »
  box(R.caution, '#ffc928');
  text('ZZZ', 574, 786, 58, '#20232c', 120);
  // Pièce
  box(R.euro, '#f2b92f');
  disc(574, 922, 60, 60, '#ffdf7a');
  text('1 €', 574, 924, 56, '#8f5a0c', 110);
  box([992, 992, 32, 32], '#ffffff');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Accumulateur de panneaux texturés (position, normale, couleur, UV). */
export class PanelKit {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];

  /** Quad libre : coins bas-gauche, bas-droit, haut-droit, haut-gauche vus de face. `cell` = case (i, n) d'une bande. */
  quad(id: PanelId, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, cell?: readonly [number, number]): void {
    const r = R[id];
    const w = cell ? r[2] / cell[1] : r[2];
    const x0 = r[0] + (cell ? cell[0] * w : 0);
    const e = 1.5;
    const u0 = (x0 + e) / S;
    const u1 = (x0 + w - e) / S;
    const v0 = 1 - (r[1] + r[3] - e) / S;
    const v1 = 1 - (r[1] + e) / S;
    const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    for (const [p, u, v] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [a, u0, v0], [c, u1, v1], [d, u0, v1]] as const) {
      this.pos.push(p.x, p.y, p.z);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(u, v);
    }
  }

  /** Panneau vertical : centre, largeur, hauteur, cap `yaw` de la face visible (0 = vers +z). */
  wall(id: PanelId, x: number, y: number, z: number, w: number, h: number, yaw: number, cell?: readonly [number, number], tilt = 0): void {
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    const P = (u: number, v: number): THREE.Vector3 => V(x + rx * (u * c - v * s), y + u * s + v * c, z + rz * (u * c - v * s));
    this.quad(id, P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2), cell);
  }

  /** Panneau posé à plat, lu par un kart de cap `yaw` (0 = vers +z) : le bas du dessin est du côté du kart. `slope` = dy/dm. */
  floor(id: PanelId, x: number, y: number, z: number, w: number, h: number, yaw: number, cell?: readonly [number, number], slope = 0): void {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const P = (u: number, v: number): THREE.Vector3 => V(x - fz * u + fx * v, y + slope * v, z + fx * u + fz * v);
    this.quad(id, P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2), cell);
  }

  build(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const m = new THREE.Mesh(g, createToonMaterial({ map: paint() }));
    m.name = 'chambrePanels';
    m.receiveShadow = true;
    m.userData.bankAware = true;
    return m;
  }
}
