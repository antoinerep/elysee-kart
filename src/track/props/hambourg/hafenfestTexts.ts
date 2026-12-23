/**
 * Hafengeburtstag — enseignes : un atlas de textes (canvas), tous les panneaux fusionnés en UN maillage.
 * Allemand, textes inventés ; aucune marque, aucun nom de personne.
 */
import * as THREE from 'three';

export const HAFEN_SIGNS = {
  fest: 'Hafengeburtstag',
  glueckwunsch: 'Alles Gute, alter Hafen!',
  fisch: 'Fischbrötchen – die Möwe schaut zu',
  matjes: 'Matjes mit viel Zwiebel',
  brezel: 'Brezeln, größer als dein Lenkrad',
  wurst: 'Heiße Würstchen, kühler Wind',
  bier: 'Fassbier – für Fahrer alkoholfrei',
  limo: 'Limo für Leichtmatrosen',
  franz: 'Franzbrötchen, noch warm',
  krabben: 'Krabben, selbst gepult',
  garn: 'Seemannsgarn, frisch gesponnen',
  moewen: 'Möwen füttern? Lieber nicht!',
  ballett: 'Schlepperballett – bitte nicht mittanzen',
  chor: 'Shantychor „Die heiseren Heringe“',
  segler: 'Große Segler, kleine Beiboote',
  feuerwerk: 'Heute Feuerwerk über der Elbe',
  karussell: 'Seekrank? Noch eine Runde!',
  riesenrad: 'Riesenrad: Weitblick inklusive',
  muetzen: 'Kapitänsmützen für jeden Kopf',
  moin: 'Moin! Mehr ist schon Geschwätz',
  watte: 'Zuckerwatte mit Elbblick',
  suess: 'Süßes für Süßwassermatrosen',
  stiefel: 'Nasse Füße? Gummistiefel hier!',
  regen: 'Das ist kein Regen, das ist Ballett',
} as const;
export type HafenSign = keyof typeof HAFEN_SIGNS;
const IDS = Object.keys(HAFEN_SIGNS) as HafenSign[];

const COLS = 4;
const ROWS = 6;
const CW = 512;
const CH = 128;
/** Fond, encre. */
const STYLES: ReadonlyArray<readonly [string, string]> = [
  ['#fbf5e4', '#1c3557'], ['#1c3557', '#fff3cf'], ['#f4c531', '#1c2440'], ['#fbf5e4', '#b8262e'], ['#1f6f78', '#fff6e0'],
];

function createAtlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = COLS * CW;
  cv.height = ROWS * CH;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const font = (px: number): string => `900 ${px}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  IDS.forEach((id, i) => {
    const x = (i % COLS) * CW;
    const y = Math.floor(i / COLS) * CH;
    const [bg, ink] = id === 'fest' ? ['#c8202c', '#ffffff'] : STYLES[i % STYLES.length];
    g.fillStyle = bg;
    g.fillRect(x, y, CW, CH);
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.strokeRect(x + 7, y + 7, CW - 14, CH - 14);
    g.fillStyle = ink;
    // une ou deux lignes : la coupe qui donne les plus grosses lettres
    const words = HAFEN_SIGNS[id].split(' ');
    let best = { fs: 0, lines: [HAFEN_SIGNS[id]] as string[] };
    for (let k = 1; k <= words.length; k++) {
      const lines = [words.slice(0, k).join(' '), words.slice(k).join(' ')].filter(Boolean);
      g.font = font(100);
      const wide = Math.max(...lines.map((l) => g.measureText(l).width));
      const fs = Math.min(((CW - 44) / wide) * 100, (CH - 26) / (lines.length * 1.04));
      if (fs > best.fs) best = { fs, lines };
    }
    g.font = font(best.fs);
    best.lines.forEach((l, n) => g.fillText(l, x + CW / 2, y + CH / 2 + 2 + (n - (best.lines.length - 1) / 2) * best.fs * 1.02));
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Panneaux 4:1 lisibles d'un côté. */
export class HafenSigns {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  count = 0;

  /** `m` : repère du panneau (centre, +z = face lisible). */
  add(m: THREE.Matrix4, w: number, id: HafenSign): void {
    const i = IDS.indexOf(id);
    const u0 = (i % COLS) / COLS;
    const v1 = 1 - Math.floor(i / COLS) / ROWS;
    const v = new THREE.Vector3();
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((a - 0.5) * w, ((b - 0.5) * w) / 4, 0).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      this.uv.push(u0 + (a * 0.996 + 0.002) / COLS, v1 - (1 - (b * 0.98 + 0.01)) / ROWS);
    }
    this.count++;
  }

  build(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const map = createAtlas();
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(map ? { map } : { color: 0xfbf5e4 }));
    mesh.name = 'hafenfest:schilder';
    return mesh;
  }
}
