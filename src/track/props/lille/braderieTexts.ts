/**
 * Braderie de Lille — enseignes : un atlas de textes (canvas), tous les panneaux fusionnés en UN maillage. Chaque texte
 * n'a que deux couleurs, portées par les sommets : l'atlas n'est qu'un masque, et ses quatre quarts sont rangés dans les
 * quatre canaux d'une texture quatre fois plus petite, à la même finesse.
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
/** Rangées par canal de la texture. */
const BAND = ROWS / 4;

/** Fond, encre. */
const STYLES: ReadonlyArray<readonly [string, string]> = [
  ['#f7f0dc', '#1f2c52'], ['#f2c230', '#1d1d22'], ['#c92a3b', '#fff6e0'], ['#1f2c52', '#f7e7b0'], ['#f7f0dc', '#b3202f'], ['#2c6b47', '#fff6e0'],
];

const styleOf = (i: number): readonly [string, string] => (IDS[i] === 'braderie' ? STYLES[2] : i < 8 ? STYLES[i % 2 ? 3 : 1] : STYLES[i % STYLES.length]);

/** Masque des textes (noir : fond, blanc : encre), une bande de `BAND` rangées dans chacun des canaux R, V, B, A. */
function createAtlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = COLS * CW;
  cv.height = ROWS * CH;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const font = (px: number): string => `900 ${px}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  IDS.forEach((id, i) => {
    const x = (i % COLS) * CW;
    const y = Math.floor(i / COLS) * CH;
    g.fillStyle = '#000000';
    g.fillRect(x, y, CW, CH);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 5;
    g.strokeRect(x + 7, y + 7, CW - 14, CH - 14);
    g.fillStyle = '#ffffff';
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
  const w = COLS * CW;
  const h = BAND * CH;
  const data = new Uint8Array(w * h * 4);
  const src = g.getImageData(0, 0, w, h * 4).data;
  for (let band = 0; band < 4; band++)
    for (let y = 0; y < h; y++) {
      const from = (band * h + y) * w * 4;
      const to = (h - 1 - y) * w * 4 + band; // v = 0 en bas
      for (let x = 0; x < w * 4; x += 4) data[to + x] = src[from + x];
    }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.userData.text = true; // à remettre à l'endroit sur un circuit en miroir
  tex.needsUpdate = true;
  return tex;
}

/** Panneaux 4:1 lisibles d'un côté. */
export class SignBatch {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
  private readonly paper: number[] = [];
  private readonly ink: number[] = [];
  private readonly band: number[] = [];
  count = 0;

  /** `m` : repère du panneau (centre, +z = face lisible). */
  add(m: THREE.Matrix4, w: number, id: SignId): void {
    const i = IDS.indexOf(id);
    const u0 = (i % COLS) / COLS;
    const row = Math.floor(i / COLS);
    const v1 = 1 - (row % BAND) / BAND;
    const [paper, ink] = styleOf(i).map((c) => new THREE.Color(c));
    const h = w / 4;
    const v = new THREE.Vector3();
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(m);
      this.pos.push(v.x, v.y, v.z);
      this.uv.push(u0 + (a * 0.996 + 0.002) / COLS, v1 - (1 - (b * 0.98 + 0.01)) / BAND);
      this.paper.push(paper.r, paper.g, paper.b);
      this.ink.push(ink.r, ink.g, ink.b);
      for (let k = 0; k < 4; k++) this.band.push(k === Math.floor(row / BAND) ? 1 : 0);
    }
    this.count++;
  }

  build(): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.paper, 3));
    g.setAttribute('aInk', new THREE.Float32BufferAttribute(this.ink, 3));
    g.setAttribute('aBand', new THREE.Float32BufferAttribute(this.band, 4));
    const map = createAtlas();
    const mat = new THREE.MeshBasicMaterial({ map, vertexColors: true });
    if (map) {
      mat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 aInk;\nattribute vec4 aBand;\nvarying vec3 vInk;\nvarying vec4 vBand;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInk = aInk;\nvBand = aBand;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vInk;\nvarying vec4 vBand;')
          .replace('#include <map_fragment>', '')
          .replace('#include <color_fragment>', 'diffuseColor.rgb = mix( vColor.rgb, vInk, dot( texture2D( map, vMapUv ), vBand ) );');
      };
      mat.customProgramCacheKey = () => 'ek-braderie-textes';
    }
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = 'lille:braderie:enseignes';
    return mesh;
  }
}
