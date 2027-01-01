/**
 * Aperçu 3D tournant du pilote sélectionné (écran « Choisis ton pilote »).
 * Petit renderer dédié sur son propre <canvas>, créé à la première utilisation et rendu
 * uniquement quand l'écran de sélection est visible. Modèles construits par `render/characters`
 * (géométries en cache, contour activé) ; les derniers vus sont gardés entre deux sélections.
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
/** Photo de groupe de l'écran titre : largeur (px CSS), format, places (le premier devant, au centre). */
const GROUP_WIDTH = 620;
const GROUP_ASPECT = 1.75;
const GROUP_POSES = [
  { x: 0, z: 1.1, yaw: -0.22 },
  { x: -2.05, z: -0.9, yaw: 0.42 },
  { x: 2.05, z: -0.9, yaw: -0.5 },
] as const;

/** Choix à deux : écart au centre et recul de la caméra (m). */
const PAIR_X = 1.45;
const PAIR_DISTANCE = 9.4;

/** Modèles gardés : chacun retient son visage (0,8 Mo). Un pilote revu plus tard est remonté en quelques millisecondes. */
const MODELS_KEPT = 4;

export class CharacterPreview {
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  private readonly turntable = new THREE.Group();
  /** Choix à deux : le pilote de J2, à droite de celui de J1. */
  private readonly turntable2 = new THREE.Group();
  private second: CharacterKart | null = null;
  private readonly models = new Map<string, CharacterKart>();
  private current: CharacterKart | null = null;
  private time = 0;
  private laughTime = 0;
  private failed = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x404060, 1.6));
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.4);
    sun.position.set(3, 6, 5);
    this.scene.add(sun, this.turntable, this.turntable2);
    this.camera.position.set(0, 2.2, 6.4);
    this.camera.lookAt(0, 0.75, 0);
  }

  private model(def: CharacterDef): CharacterKart {
    // Clé = id + révision d'apparence (un pilote perso modifié dans l'Atelier est reconstruit).
    const key = `${def.id}#${lookRevision(def.id)}`;
    let m = this.models.get(key);
    if (m) this.models.delete(key); // le plus récent passe en dernier
    else m = buildCharacterKart(def, { outline: true, castShadow: false });
    this.models.set(key, m);
    return m;
  }

  /** Libère les modèles vus il y a le plus longtemps, jamais celui qui est montré. */
  private trim(keep: number): void {
    for (const [key, m] of this.models) {
      if (this.models.size <= keep) return;
      if (m === this.current || m === this.second) continue;
      this.models.delete(key);
      m.face.dispose();
    }
  }

  /** Écran fermé : l'image de l'aperçu et les modèles non montrés sont rendus. Le rendu suivant retrouve sa taille. */
  sleep(): void {
    this.trim(1);
    this.renderer?.setSize(1, 1, false);
  }

  /** Crée le renderer à la première utilisation ; null si WebGL est indisponible. */
  private ensureRenderer(): THREE.WebGLRenderer | null {
    if (this.renderer || this.failed) return this.renderer;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    } catch {
      this.failed = true;
    }
    return this.renderer;
  }

  /**
   * Photo de groupe (le premier au centre, devant), copiée dans le canvas 2D `out`. Un seul rendu.
   * L'aperçu retrouve sa taille et son pilote au rendu suivant.
   */
  photograph(defs: readonly CharacterDef[], out: HTMLCanvasElement): boolean {
    const r = this.ensureRenderer();
    const g = out.getContext('2d');
    if (!r || !g) return false;
    const pr = r.getPixelRatio();
    const w = Math.round(GROUP_WIDTH * pr);
    const h = Math.round(w / GROUP_ASPECT);
    r.setSize(w / pr, h / pr, false);
    const cam = new THREE.PerspectiveCamera(26, GROUP_ASPECT, 0.1, 50);
    cam.position.set(0, 2.1, 9.6);
    cam.lookAt(0, 0.78, 0);
    const group = new THREE.Group();
    const used = defs.slice(0, GROUP_POSES.length).map((d) => this.model(d));
    this.turntable.visible = this.turntable2.visible = false;
    this.scene.add(group);
    used.forEach((m, i) => {
      const p = GROUP_POSES[i];
      const slot = new THREE.Group();
      slot.position.set(p.x, 0, p.z);
      slot.rotation.y = p.yaw;
      slot.add(m.root);
      m.headLook.rotation.y = -p.yaw * HEAD_COMPENSATION;
      m.face.setExpression('laugh');
      group.add(slot);
    });
    r.render(this.scene, cam);
    out.width = r.domElement.width;
    out.height = r.domElement.height;
    g.drawImage(r.domElement, 0, 0);
    this.scene.remove(group);
    this.turntable.visible = this.turntable2.visible = true;
    for (const m of used) {
      m.headLook.rotation.y = 0;
      m.face.setExpression('neutral');
      m.root.removeFromParent();
    }
    if (this.current) this.turntable.add(this.current.root);
    if (this.second) this.turntable2.add(this.second.root);
    this.sleep();
    return true;
  }

  /** Choix à deux : J1 à gauche, J2 à droite ; un seul kart s'ils regardent le même pilote. */
  setPair(a: CharacterDef, b: CharacterDef): void {
    if (a.id === b.id) return this.setCharacter(a);
    const m = this.model(b);
    if (this.current === m) this.current = null; // J1 quitte ce pilote, J2 le garde
    if (this.second !== m) {
      if (this.second) this.release(this.second, this.turntable2);
      this.second = m;
      this.turntable2.add(m.root);
      m.face.setExpression('laugh');
      this.laughTime = SELECT_LAUGH;
    }
    this.show(a);
    this.frame();
  }

  setCharacter(def: CharacterDef): void {
    if (this.second) {
      this.release(this.second, this.turntable2);
      this.second = null;
    }
    this.show(def);
    this.frame();
  }

  private release(m: CharacterKart, from: THREE.Group): void {
    m.face.setExpression('neutral');
    m.headLook.rotation.y = 0;
    from.remove(m.root);
  }

  /** Un kart au centre, ou deux côte à côte vus d'un peu plus loin. */
  private frame(): void {
    const x = this.second ? PAIR_X : 0;
    this.turntable.position.x = -x;
    this.turntable2.position.x = x;
    this.camera.position.set(0, 2.2, this.second ? PAIR_DISTANCE : 6.4);
    this.camera.lookAt(0, 0.75, 0);
  }

  private show(def: CharacterDef): void {
    const m = this.model(def);
    if (this.current === m) return;
    if (this.current) {
      this.release(this.current, this.turntable);
    }
    this.current = m;
    this.turntable.add(m.root);
    m.face.setExpression('laugh');
    this.laughTime = SELECT_LAUGH;
    this.trim(MODELS_KEPT);
  }

  /** Avance la rotation et rend l'aperçu (à appeler seulement quand l'écran est visible). */
  render(dt: number): void {
    const r = this.ensureRenderer();
    if (!r) return;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w === 0 || h === 0) return;
    const c = r.domElement;
    const pr = r.getPixelRatio();
    if (c.width !== Math.floor(w * pr) || c.height !== Math.floor(h * pr)) {
      r.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    this.time += dt;
    const swing = Math.sin(this.time * SWING_SPEED) * SWING_ANGLE;
    this.turntable.rotation.y = this.turntable2.rotation.y = swing;
    if (this.second) this.second.headLook.rotation.y = -swing * HEAD_COMPENSATION;
    if (this.current) {
      this.current.headLook.rotation.y = -swing * HEAD_COMPENSATION;
      if (this.laughTime > 0) {
        this.laughTime -= dt;
        if (this.laughTime <= 0) {
          this.current.face.setExpression('neutral');
          this.second?.face.setExpression('neutral');
        }
      }
    }
    r.render(this.scene, this.camera);
  }
}
