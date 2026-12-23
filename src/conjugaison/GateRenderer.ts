/**
 * Portiques du mode Conjugaison (docs/mode-conjugaison.md, §9.3) : 3 draw calls par course, sans ombre portée.
 *  - structures (poteaux, poutre, fond des panneaux) : un InstancedMesh ;
 *  - textes : un seul maillage pour tous les panneaux et une texture partagée, redessinée une fois par question ;
 *  - tirets entre les voies avant chaque portique : un seul maillage.
 *
 * Les panneaux ont tous les mêmes couleurs : seuls le symbole et le texte distinguent les voies. Le miroir est géré sans effort :
 * tout est posé d'après la ligne centrale et la droite du kart, jamais recopié du circuit.
 */
import * as THREE from 'three';
import type { TrackData } from '../core/types';
import { getTrackSampler } from '../ai/trackSampler';
import * as T from '../physics/tuning';
import { characterMaterial, PartBuilder } from '../render/characters/builder';
import type { ConjugaisonMode } from './ConjugaisonMode';
import { conjGroup } from './gates';

const NAVY = '#16264f';
const CREAM = '#fff6df';
const STEEL = 0x44506b;
/** Les poteaux sont derrière les murs. */
const POST_OFFSET = 0.4;
const POST_SIZE = 0.3;
/** Les poteaux descendent sous la route : le terrain peut être plus bas derrière les murs. */
const POST_DEPTH = 4;
const PANEL_GAP = 0.4;
const PANEL_MAX_WIDTH = 7.6;
/** Marges intérieures d'un panneau, et place prise par une ligne de texte par rapport à la hauteur des lettres. */
const PAD = 0.22;
const LINE = 1.45;
/** Taille de police pour des capitales et des lettres montantes de la hauteur voulue. */
const EM = 1.3;
const FONT = "system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";

/** Atlas : 2 × 4 cases. Voies 0 à 2, bonne réponse cochée, « ? », vide. */
const COLS = 2;
const ROWS = 4;
const CELL_W = 512;
const CELL_H = 256;
const CELL_OK = 3;
const CELL_UNKNOWN = 4;
const CELL_BLANK = 5;

const DASH = 2;
const DASH_GAP = 2;
const DASH_WIDTH = 0.24;
const DASH_LIFT = 0.05;

const _p = new THREE.Vector3();
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _z = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class GateRenderer {
  readonly root = new THREE.Group();
  private readonly lanes: number;
  private readonly panelW: number;
  private readonly panelH: number;
  private readonly letter: number;
  private readonly canvas: HTMLCanvasElement | null;
  private readonly texture: THREE.CanvasTexture | null;
  private readonly uv: THREE.BufferAttribute;
  /** État affiché : question et nombre de résultats dessinés, portique qui porte les réponses, portique qui garde la coche. */
  private drawn = -2;
  private judged = -1;
  private pending = -1;
  private passed = -1;

  constructor(
    private readonly mode: ConjugaisonMode,
    track: TrackData,
  ) {
    this.root.name = 'conjugaison';
    const { gates, limits, lanes } = mode;
    const R = track.roadHalfWidth;
    this.lanes = lanes;
    this.letter = T.CONJ_PANEL_LETTER[conjGroup(mode.level)];
    this.panelW = Math.min((2 * R) / lanes - PANEL_GAP, PANEL_MAX_WIDTH);
    this.panelH = PAD * 2.5 + T.CONJ_PANEL_SYMBOL + this.letter * LINE;
    const edges = [-R, ...limits, R];
    const centers = Array.from({ length: lanes }, (_, i) => (edges[i] + edges[i + 1]) / 2);
    const frames = gates.map((s) => frameAt(track, s));

    // Structures. Repère local : x à droite du sens de la course, y en haut, z vers le kart qui arrive.
    const top = T.CONJ_PANEL_BOTTOM + this.panelH + PAD;
    const half = track.wallHalfWidth + POST_OFFSET;
    const b = new PartBuilder();
    for (const side of [-1, 1]) b.box(STEEL, POST_SIZE, top + POST_DEPTH, POST_SIZE, side * half, (top - POST_DEPTH) / 2, 0);
    b.box(STEEL, 2 * half + POST_SIZE, POST_SIZE, POST_SIZE, 0, top, 0);
    for (const x of centers) b.box(0x16264f, this.panelW + 0.24, this.panelH + 0.24, 0.16, x, T.CONJ_PANEL_BOTTOM + this.panelH / 2, 0);
    const frame = new THREE.InstancedMesh(b.build(), characterMaterial(), frames.length);
    frame.name = 'conjugaison-portiques';
    frames.forEach((m, i) => frame.setMatrixAt(i, m));
    frame.computeBoundingSphere();

    // Panneaux.
    const quads = frames.length * lanes;
    const pos = new Float32Array(quads * 12);
    const index: number[] = [];
    for (let g = 0; g < frames.length; g++)
      for (let l = 0; l < lanes; l++) {
        const q = g * lanes + l;
        for (let c = 0; c < 4; c++) {
          _p.set(centers[l] + (c & 1 ? 0.5 : -0.5) * this.panelW, T.CONJ_PANEL_BOTTOM + (c & 2 ? this.panelH : 0), 0.12).applyMatrix4(frames[g]);
          _p.toArray(pos, (q * 4 + c) * 3);
        }
        index.push(q * 4, q * 4 + 1, q * 4 + 3, q * 4, q * 4 + 3, q * 4 + 2);
      }
    const panels = new THREE.BufferGeometry();
    panels.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.uv = new THREE.BufferAttribute(new Float32Array(quads * 8), 2);
    panels.setAttribute('uv', this.uv);
    panels.setIndex(index);
    this.canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
    this.texture = null;
    if (this.canvas) {
      this.canvas.width = COLS * CELL_W;
      this.canvas.height = ROWS * CELL_H;
      this.texture = new THREE.CanvasTexture(this.canvas);
      this.texture.colorSpace = THREE.SRGBColorSpace;
      this.texture.anisotropy = 8;
      this.paint(CELL_UNKNOWN, (c) => this.drawText(c, '?', this.panelH / 2, this.panelH * 0.6));
      this.paint(CELL_BLANK, () => undefined);
    }
    // Ni brouillard, ni ombre, ni lumière : le texte reste lisible de loin, de nuit et sous la pluie.
    const panelMesh = new THREE.Mesh(panels, new THREE.MeshBasicMaterial({ color: this.texture ? 0xffffff : CREAM, map: this.texture, fog: false, toneMapped: false }));
    panelMesh.name = 'conjugaison-panneaux';

    const dashes = new THREE.Mesh(
      dashGeometry(track, gates, limits),
      new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    );
    dashes.name = 'conjugaison-tirets';
    this.root.add(frame, panelMesh, dashes);
    this.sync();
  }

  /** À chaque image, après `mode.prepare()` : ne fait rien hors d'un passage et de la fin de la coche. */
  sync(): void {
    const m = this.mode;
    const n = m.gates.length;
    const pending = m.pendingGate;
    const since = m.last ? (m.last.outcome === 'ok' ? T.CONJ_MSG_OK_TIME : T.CONJ_MSG_KO_TIME) - m.messageTime : Infinity;
    const passed = m.last && m.messageTime > 0 && since < T.CONJ_MSG_OK_TIME ? (m.last.gate % n) : -1;
    const id = m.question?.id ?? -1;
    if (id !== this.drawn || m.history.length !== this.judged) {
      this.drawn = id;
      this.judged = m.history.length;
      this.paintAnswers();
    } else if (pending === this.pending && passed === this.passed) return;
    this.pending = pending;
    this.passed = passed;
    const right = m.last?.question.correctLane ?? -1;
    for (let g = 0; g < n; g++)
      for (let l = 0; l < this.lanes; l++) this.setCell(g * this.lanes + l, g === passed ? (l === right ? CELL_OK : CELL_BLANK) : g === pending ? l : CELL_UNKNOWN);
    this.uv.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const o of this.root.children as THREE.Mesh[]) {
      o.geometry.dispose();
      if (o.material !== characterMaterial()) (o.material as THREE.Material).dispose();
      (o as THREE.InstancedMesh).dispose?.();
    }
    this.texture?.dispose();
  }

  /** Réponses du prochain portique et bonne réponse du précédent : la texture n'est envoyée qu'une fois. */
  private paintAnswers(): void {
    const { question, last } = this.mode;
    if (question)
      for (let l = 0; l < this.lanes; l++)
        this.paint(l, (c) => {
          this.drawSymbol(c, l);
          this.drawAnswer(c, question.answers[l].text);
        });
    if (last)
      this.paint(CELL_OK, (c) => {
        this.drawTick(c);
        this.drawAnswer(c, last.question.answers[last.question.correctLane].text);
      });
    if (this.texture) this.texture.needsUpdate = true;
  }

  /** Dessine une case en mètres : origine en haut au centre du panneau, y vers le bas. */
  private paint(cell: number, draw: (c: CanvasRenderingContext2D) => void): void {
    const c = this.canvas?.getContext('2d');
    if (!c) return;
    c.save();
    c.translate((cell % COLS) * CELL_W, Math.floor(cell / COLS) * CELL_H);
    c.beginPath();
    c.rect(0, 0, CELL_W, CELL_H);
    c.clip();
    c.fillStyle = CREAM;
    c.fillRect(0, 0, CELL_W, CELL_H);
    c.scale(CELL_W / this.panelW, CELL_H / this.panelH);
    c.translate(this.panelW / 2, 0);
    c.fillStyle = c.strokeStyle = NAVY;
    draw(c);
    c.restore();
  }

  private drawAnswer(c: CanvasRenderingContext2D, text: string): void {
    this.drawText(c, text, PAD * 1.5 + T.CONJ_PANEL_SYMBOL + (this.letter * LINE) / 2, this.letter * EM);
  }

  /** Texte centré, réduit s'il dépasse la largeur utile. */
  private drawText(c: CanvasRenderingContext2D, text: string, y: number, size: number): void {
    const room = this.panelW - 2 * PAD;
    // Police dessinée en grand puis réduite : en dessous de quelques pixels, les navigateurs arrondissent la taille.
    c.font = `700 100px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const k = Math.min(size / 100, room / c.measureText(text).width);
    c.save();
    c.translate(0, y);
    c.scale(k, k);
    c.fillText(text, 0, 0);
    c.restore();
  }

  /** ● à gauche, ▲ au milieu, ■ à droite ; tracés, donc identiques sur tous les appareils. */
  private drawSymbol(c: CanvasRenderingContext2D, lane: number): void {
    const h = T.CONJ_PANEL_SYMBOL;
    const y = PAD;
    c.beginPath();
    if (lane === 0) c.arc(0, y + h / 2, h / 2, 0, Math.PI * 2);
    else if (lane === this.lanes - 1) c.rect(-h * 0.45, y + h * 0.05, h * 0.9, h * 0.9);
    else {
      c.moveTo(0, y);
      c.lineTo(h * 0.58, y + h);
      c.lineTo(-h * 0.58, y + h);
      c.closePath();
    }
    c.fill();
  }

  private drawTick(c: CanvasRenderingContext2D): void {
    const h = T.CONJ_PANEL_SYMBOL;
    c.lineWidth = h * 0.2;
    c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-h * 0.5, PAD + h * 0.55);
    c.lineTo(-h * 0.12, PAD + h * 0.88);
    c.lineTo(h * 0.6, PAD + h * 0.15);
    c.stroke();
  }

  private setCell(quad: number, cell: number): void {
    // Un demi-pixel de retrait : la case voisine ne déborde pas.
    const u0 = ((cell % COLS) * CELL_W + 0.5) / (COLS * CELL_W);
    const v1 = 1 - (Math.floor(cell / COLS) * CELL_H + 0.5) / (ROWS * CELL_H);
    const u1 = u0 + (CELL_W - 1) / (COLS * CELL_W);
    const v0 = v1 - (CELL_H - 1) / (ROWS * CELL_H);
    for (let c = 0; c < 4; c++) this.uv.setXY(quad * 4 + c, c & 1 ? u1 : u0, c & 2 ? v1 : v0);
  }
}

/** Repère d'un portique : posé sur le point le plus haut de la chaussée, d'un mur à l'autre. */
function frameAt(track: TrackData, s: number): THREE.Matrix4 {
  const sampler = getTrackSampler(track);
  let y = -Infinity;
  for (let i = -2; i <= 2; i++) {
    sampler.pointAt(s, (i / 2) * track.roadHalfWidth, _p);
    y = Math.max(y, track.sampleGround(_p.x, _p.z)?.height ?? _p.y);
  }
  sampler.pointAt(s, 0, _p);
  _p.y = y;
  sampler.tangentAt(s, _f);
  _r.set(-_f.z, 0, _f.x);
  return new THREE.Matrix4().makeBasis(_r, UP, _z.copy(_f).negate()).setPosition(_p);
}

/** Tirets entre les voies, posés sur la route, sur les derniers mètres avant chaque portique. */
function dashGeometry(track: TrackData, gates: readonly number[], limits: readonly number[]): THREE.BufferGeometry {
  const sampler = getTrackSampler(track);
  const pos: number[] = [];
  const index: number[] = [];
  for (const s of gates)
    for (const limit of limits)
      for (let d = T.CONJ_LANE_MARK_LENGTH; d >= DASH; d -= DASH + DASH_GAP) {
        const v = pos.length / 3;
        for (let c = 0; c < 4; c++) {
          sampler.pointAt(s - d + (c & 2 ? DASH : 0), limit + (c & 1 ? 0.5 : -0.5) * DASH_WIDTH, _p);
          _p.y = (track.sampleGround(_p.x, _p.z)?.height ?? _p.y) + DASH_LIFT;
          pos.push(_p.x, _p.y, _p.z);
        }
        index.push(v, v + 1, v + 3, v, v + 3, v + 2);
      }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}
