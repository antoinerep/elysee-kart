/**
 * Aperçu 3D tournant du pilote sélectionné (écran « Choisis ton pilote »).
 * Petit renderer dédié sur son propre <canvas>, créé à la première utilisation et rendu
 * uniquement quand l'écran de sélection est visible. Modèles construits par `render/characters`
 * (géométries en cache, contour activé) et gardés entre deux sélections.
 * Le pilote fait FACE à la caméra (visage visible) : le kart oscille doucement de ±SWING_ANGLE et la tête
 * compense pour garder le regard vers le joueur ; il rit brièvement quand on le sélectionne.
 */
import * as THREE from 'three';
import type { CharacterDef } from '../core/types';
import { buildCharacterKart, lookRevision, type CharacterKart } from './characters';

/** Oscillation du kart autour de la vue de face (rad, rad/s). */
const SWING_ANGLE = 0.6;
const SWING_SPEED = 0.7;
/** Part de l'oscillation compensée par la tête (1 = regard fixe vers la caméra). */
const HEAD_COMPENSATION = 0.85;
/** Durée du rire à la sélection (s). */
const SELECT_LAUGH = 1.2;

export class CharacterPreview {
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  private readonly turntable = new THREE.Group();
  private readonly models = new Map<string, CharacterKart>();
  private current: CharacterKart | null = null;
  private time = 0;
  private laughTime = 0;
  private failed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x404060, 1.6));
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.4);
    sun.position.set(3, 6, 5);
    this.scene.add(sun, this.turntable);
    this.camera.position.set(0, 2.2, 6.4);
    this.camera.lookAt(0, 0.75, 0);
  }

  setCharacter(def: CharacterDef): void {
    // Clé = id + révision d'apparence (un pilote perso modifié dans l'Atelier est reconstruit).
    const key = `${def.id}#${lookRevision(def.id)}`;
    let m = this.models.get(key);
    if (!m) {
      m = buildCharacterKart(def, { outline: true, castShadow: false });
      this.models.set(key, m);
    }
    if (this.current === m) return;
    if (this.current) {
      this.current.face.setExpression('neutral');
      this.turntable.remove(this.current.root);
    }
    this.current = m;
    this.turntable.add(m.root);
    m.face.setExpression('laugh');
    this.laughTime = SELECT_LAUGH;
  }

  /** Avance la rotation et rend l'aperçu (à appeler seulement quand l'écran est visible). */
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
    const c = r.domElement;
    const pr = r.getPixelRatio();
    if (c.width !== Math.floor(w * pr) || c.height !== Math.floor(h * pr)) {
      r.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.time += dt;
    const swing = Math.sin(this.time * SWING_SPEED) * SWING_ANGLE;
    this.turntable.rotation.y = swing;
    if (this.current) {
      this.current.headLook.rotation.y = -swing * HEAD_COMPENSATION;
      if (this.laughTime > 0) {
        this.laughTime -= dt;
        if (this.laughTime <= 0) this.current.face.setExpression('neutral');
      }
    }
    r.render(this.scene, this.camera);
  }
}
