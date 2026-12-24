/**
 * Aperçu 3D de l'Atelier : le pilote perso en cours d'édition sur un plateau tournant (glisser au doigt / à la
 * souris, flèches ou boutons ◀ ▶). Petit renderer dédié sur son propre <canvas>, créé à la première utilisation
 * et rendu seulement quand l'Atelier est ouvert. Modèle construit par `render/characters` (contour activé).
 * Le modèle précédent est simplement retiré : ses géométries appartiennent au cache de render/characters, qui les
 * libère quand l'apparence du brouillon change (`registerCustomLook`).
 */
import * as THREE from 'three';
import type { CharacterDef } from '../core/types';
import { buildCharacterKart, type CharacterKart } from './characters';

/** Rotation automatique lente quand on ne touche à rien (rad/s) et pas des flèches (rad). */
const IDLE_SPIN = 0.35;
export const WORKSHOP_ROTATE_STEP = Math.PI / 8;
/** Délai avant la reprise de la rotation automatique après une interaction (s). */
const IDLE_DELAY = 2.5;
/** Sensibilité du glisser (rad par pixel). */
const DRAG_RAD_PER_PX = 0.012;

export class WorkshopPreview {
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  private readonly turntable = new THREE.Group();
  private current: CharacterKart | null = null;
  private failed = false;
  /** Angle du plateau (rad, 0 = pilote face caméra). */
  yaw = 0.5;
  private idle = 0;
  private dragX: number | null = null;
  private laugh = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x404060, 1.6));
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.4);
    sun.position.set(3, 6, 5);
    this.scene.add(sun, this.turntable);
    // Socle
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.2, 0.12, 32), new THREE.MeshToonMaterial({ color: 0x2a2f5a }));
    disc.position.y = -0.06;
    this.turntable.add(disc);
    this.camera.position.set(0, 2.3, 7.2);
    this.camera.lookAt(0, 0.85, 0);
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      this.dragX = e.clientX;
      this.idle = IDLE_DELAY;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.dragX === null) return;
      this.yaw += (e.clientX - this.dragX) * DRAG_RAD_PER_PX;
      this.dragX = e.clientX;
      this.idle = IDLE_DELAY;
    });
    const end = (): void => {
      this.dragX = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  /** Remplace le modèle affiché (appelé à chaque modification du brouillon). */
  setCharacter(def: CharacterDef, laugh = false): void {
    const old = this.current;
    if (old) this.turntable.remove(old.root);
    this.current = buildCharacterKart(def, { outline: true, castShadow: false });
    this.turntable.add(this.current.root);
    old?.face.dispose();
    if (laugh) {
      this.current.face.setExpression('laugh');
      this.laugh = 1;
    }
  }

  /** Fixe l'angle et suspend la rotation automatique `seconds` secondes (captures, tests). */
  hold(yaw: number, seconds: number): void {
    this.yaw = yaw;
    this.idle = seconds;
  }

  /** Tourne le plateau d'un pas (flèches, boutons). */
  rotate(dir: -1 | 1): void {
    this.yaw += dir * WORKSHOP_ROTATE_STEP;
    this.idle = IDLE_DELAY;
  }

  render(dt: number): void {
    if (this.failed) return;
    if (!this.renderer) {
      try {
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      } catch {
        this.failed = true;
        return;
      }
    }
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w === 0 || h === 0) return;
    const r = this.renderer;
    const pr = r.getPixelRatio();
    if (this.canvas.width !== Math.floor(w * pr) || this.canvas.height !== Math.floor(h * pr)) {
      r.setSize(w, h, false);
      this.camera.aspect = w / h;
      // Cadrage : le kart (≈ 3,2 m de long, 2,6 m de haut avec parapluie) tient en portrait comme en paysage.
      this.camera.position.set(0, 2.3, this.camera.aspect < 1 ? 9.5 : 7.2);
      this.camera.lookAt(0, 0.85, 0);
      this.camera.updateProjectionMatrix();
    }
    if (this.idle > 0) this.idle -= dt;
    else if (this.dragX === null) this.yaw += IDLE_SPIN * dt;
    this.turntable.rotation.y = this.yaw;
    if (this.laugh > 0) {
      this.laugh -= dt;
      if (this.laugh <= 0) this.current?.face.setExpression('neutral');
    }
    r.render(this.scene, this.camera);
  }
}
