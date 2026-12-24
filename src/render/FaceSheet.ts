/**
 * Visages d'une course dans une seule texture : une case par pilote (ses 3 expressions côte à côte), copiée de son
 * atlas. Construite au départ, libérée avec le lot des karts. L'image (7 Mo) est jetée dès son envoi à la carte
 * graphique ; si le contexte 3D est perdu puis rendu, `restore` la repeint.
 *
 * Une marge prolonge les bords de chaque case : vu de loin (petits niveaux de la texture), un visage ne prend jamais
 * la couleur du voisin.
 */
import * as THREE from 'three';
import { dropPixels } from '../core/trackMemory';
import { FACE_EXPRESSIONS, FACE_FRAME, faceAtlas, type FaceRig } from './characters/faces';

const CELL_W = FACE_FRAME * FACE_EXPRESSIONS.length;
/** Multiple de 16 : les niveaux réduits (jusqu'à 1/16) tombent sur les mêmes pixels que la texture d'un pilote seul. */
const PAD = 16;
const PITCH_X = CELL_W + 2 * PAD;
const PITCH_Y = FACE_FRAME + 2 * PAD;
/** Au-delà (Relais : jusqu'à 16 pilotes), une 2e colonne : la texture reste sous 4096 pixels de haut. */
const MAX_ROWS = 8;

/** Case d'un pilote, en coordonnées de texture. */
export interface FaceCell {
  readonly u: number;
  readonly v: number;
  readonly w: number;
  readonly h: number;
}
const WHOLE: FaceCell = { u: 0, v: 0, w: 1, h: 1 };

export class FaceSheet {
  readonly texture: THREE.Texture;
  private readonly cells = new Map<string, FaceCell>();
  private readonly rigs: readonly FaceRig[];
  private readonly ids: readonly string[];
  private readonly canvas: HTMLCanvasElement | null = null;
  private readonly width: number;
  private readonly height: number;

  constructor(rigs: readonly FaceRig[]) {
    this.rigs = rigs;
    const ids = (this.ids = [...new Set(rigs.map((r) => r.id))]);
    const rows = Math.min(MAX_ROWS, Math.max(1, ids.length));
    const W = (this.width = PITCH_X * Math.max(1, Math.ceil(ids.length / MAX_ROWS)));
    const H = (this.height = PITCH_Y * rows);
    const canvas = rigs.length > 0 && rigs.every((r) => r.painted) ? document.createElement('canvas') : null;
    if (!canvas?.getContext('2d')) {
      // Sans canvas (tests) : pas d'image commune, chaque visage garde sa couleur unie.
      this.texture = new THREE.Texture();
      return;
    }
    this.canvas = canvas;
    this.paint();
    ids.forEach((id, i) => {
      const { x, y } = this.corner(i);
      this.cells.set(id, { u: x / W, v: 1 - (y + FACE_FRAME) / H, w: CELL_W / W, h: FACE_FRAME / H });
    });
    // Mêmes réglages que les atlas individuels : un kart estompé dessine son visage depuis cette même image GPU.
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = faceAtlas(ids[0]).texture.anisotropy;
    this.texture.name = 'face-sheet';
    // Même image GPU pour tous : elle part une seule fois, avec la première texture affichée.
    this.texture.onUpdate = dropPixels;
    for (const r of rigs) {
      r.bindSheet(this.texture, this.cell(r.id));
      r.texture.onUpdate = dropPixels;
    }
  }

  private corner(i: number): { x: number; y: number } {
    return { x: PAD + PITCH_X * Math.floor(i / MAX_ROWS), y: PAD + PITCH_Y * (i % MAX_ROWS) };
  }

  private paint(): void {
    const canvas = this.canvas;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    canvas.width = this.width;
    canvas.height = this.height;
    g.imageSmoothingEnabled = false;
    this.ids.forEach((id, i) => {
      const { x, y } = this.corner(i);
      const src = faceAtlas(id).texture.image as HTMLCanvasElement;
      g.drawImage(src, x, y);
      g.drawImage(src, 0, 0, CELL_W, 1, x, y - PAD, CELL_W, PAD);
      g.drawImage(src, 0, FACE_FRAME - 1, CELL_W, 1, x, y + FACE_FRAME, CELL_W, PAD);
      g.drawImage(canvas, x, y - PAD, 1, PITCH_Y, x - PAD, y - PAD, PAD, PITCH_Y);
      g.drawImage(canvas, x + CELL_W - 1, y - PAD, 1, PITCH_Y, x + CELL_W, y - PAD, PAD, PITCH_Y);
    });
  }

  /** Contexte graphique rendu après une perte : l'image jetée est repeinte, three la renverra au prochain rendu. */
  restore(): void {
    this.paint();
  }

  cell(id: string): FaceCell {
    return this.cells.get(id) ?? WHOLE;
  }

  /** Une copie de `geo` par expression, ses coordonnées de texture ramenées dans la case du pilote. */
  geometries(geo: THREE.BufferGeometry, id: string): THREE.BufferGeometry[] {
    const c = this.cell(id);
    return FACE_EXPRESSIONS.map((_, k) => {
      const g = geo.clone();
      const uv = g.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, c.u + (uv.getX(i) + k / FACE_EXPRESSIONS.length) * c.w, c.v + uv.getY(i) * c.h);
      return g;
    });
  }

  /** L'image GPU est commune : elle n'est libérée qu'avec la dernière texture qui s'en sert. */
  dispose(): void {
    this.texture.dispose();
    for (const r of this.rigs) r.texture.dispose();
  }
}
