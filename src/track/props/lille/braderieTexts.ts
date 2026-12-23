/**
 * Braderie de Lille — enseignes : un atlas de textes (canvas), tous les panneaux fusionnés en UN maillage.
 * Textes inventés ; aucune marque, aucun nom de personne.
 */
import * as THREE from 'three';

export const SIGNS = {
  concours: 'CONCOURS DU PLUS GROS TAS',
  tas7: 'TAS N° 7 : ON NE TOUCHE PAS !',
  champion: 'CHAMPION EN TITRE',
  midi: 'ON EMPILE DEPUIS MIDI',
  kilos: '3 412 KILOS (SANS LES FRITES)',
  sommet: 'SOMMET INTERDIT AUX MOUETTES',
  jury: 'LE JURY A ENCORE FAIM',
  record: 'RECORD À BATTRE : 5 MÈTRES',
  euro: 'TOUT À 1 € (OU PRESQUE)',
  antiquites: 'ANTIQUITÉS D\u2019HIER',
  grenier: 'VIDE-GRENIER, GRENIER COMPRIS',
  vaisselle: 'VAISSELLE DÉPAREILLÉE',
  lampes: 'LAMPES QUI MARCHENT PARFOIS',
  vinyles: 'VINYLES À PEINE RAYÉS',
  tableaux: 'CHEFS-D\u2019ŒUVRE ANONYMES',
  fripes: 'FRIPES CHIC, PRIX CHOC',
  velos: 'VÉLOS : DEUX ROUES GARANTIES',
  meubles: 'ARMOIRE NORMANDE, ACCENT DU NORD',
  bibelots: 'BIBELOTS DE MÉMÉ',
  ferme: 'PRIX FERME (ENFIN, ON DISCUTE)',
  marchander: 'MARCHANDAGE OBLIGATOIRE',
  livres: 'LIVRES DÉJÀ LUS',
  jouets: 'JOUETS PRESQUE SAGES',
  surprise: 'LOT SURPRISE : 2 €',
  moules: 'MOULES-FRITES À TOUTE HEURE',
  frites: 'FRITES : GRANDE OU TRÈS GRANDE',
  buvette: 'BUVETTE DU COIN DE LA RUE',
  braderie: 'GRANDE BRADERIE',
  fanfare: 'LA FANFARE DU BEFFROI',
  geant: 'NE PAS NOURRIR LE GÉANT',
  perdus: 'OBJETS TROUVÉS, PUIS PERDUS',
  lundi: 'ON REMBALLE LUNDI, PROMIS',
} as const;
export type SignId = keyof typeof SIGNS;
const IDS = Object.keys(SIGNS) as SignId[];

const COLS = 4;
const ROWS = 8;
const CW = 512;
const CH = 128;

/** Fond, encre. */
const STYLES: ReadonlyArray<readonly [string, string]> = [
  ['#f7f0dc', '#1f2c52'], ['#f2c230', '#1d1d22'], ['#c92a3b', '#fff6e0'], ['#1f2c52', '#f7e7b0'], ['#f7f0dc', '#b3202f'], ['#2c6b47', '#fff6e0'],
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
    const big = i < 8 || id === 'braderie';
    const [bg, ink] = id === 'braderie' ? STYLES[2] : big ? STYLES[i % 2 ? 3 : 1] : STYLES[i % STYLES.length];
    g.fillStyle = bg;
    g.fillRect(x, y, CW, CH);
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.strokeRect(x + 7, y + 7, CW - 14, CH - 14);
    g.fillStyle = ink;
    // une ou deux lignes : la coupe qui donne les plus grosses lettres
    const words = SIGNS[id].split(' ');
    let best = { fs: 0, lines: [SIGNS[id]] as string[] };
    for (let k = 1; k <= words.length; k++) {
      const lines = [words.slice(0, k).join(' '), words.slice(k).join(' ')].filter(Boolean);
      g.font = font(100);
      const wide = Math.max(...lines.map((l) => g.measureText(l).width));
      const fs = Math.min(((CW - 44) / wide) * 100, (CH - 30) / (lines.length * 0.98));
      if (fs > best.fs) best = { fs, lines };
    }
    g.font = font(best.fs);
    best.lines.forEach((l, n) => g.fillText(l, x + CW / 2, y + CH / 2 + 3 + (n - (best.lines.length - 1) / 2) * best.fs * 0.98));
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Panneaux 4:1 lisibles d'un côté. */
export class SignBatch {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  count = 0;

  /** `m` : repère du panneau (centre, +z = face lisible). */
  add(m: THREE.Matrix4, w: number, id: SignId): void {
    const i = IDS.indexOf(id);
    const u0 = (i % COLS) / COLS;
    const v1 = 1 - Math.floor(i / COLS) / ROWS;
    const h = w / 4;
    const v = new THREE.Vector3();
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(m);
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
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial(map ? { map } : { color: 0xf7f0dc }));
    mesh.name = 'lille:braderie:enseignes';
    return mesh;
  }
}
