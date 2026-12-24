/**
 * Écran partagé (2 joueurs sur le même Mac) : un seul WebGLRenderer, deux viewports (préférence
 * persistée : horizontal haut/bas, vertical gauche/droite, ou auto = gauche/droite si la fenêtre est très large), une caméra ressort par joueur, occlusion caméra / étiquettes
 * par joueur (appliquées avant chaque passe), qualité réduite (une passe d'ombres par frame, LOD plus tôt,
 * plan lointain rapproché). Le Game garde son chemin solo inchangé et délègue ici quand `players > 1`.
 */
import * as THREE from 'three';
import { CameraRig } from '../render/CameraRig';
import type { KartModel } from '../render/KartModel';
import type { NameTag } from '../render/NameTag';
import type { SpeedLines } from '../fx/SpeedLines';
import type { Kart } from '../physics/Kart';
import { isOccluding, isTailgating, shouldHideTag } from '../render/occlusion';
import * as T from '../physics/tuning';
import { t } from '../i18n';

export type SplitLayout = 'none' | 'horizontal' | 'vertical';

/** Rectangle de viewport en px CSS, origine en BAS à gauche (convention `renderer.setViewport`). */
export interface ViewRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Préférence de partage choisie par les joueurs (sélection 2 joueurs, menu pause) ; persistée. */
export type SplitPref = 'auto' | 'horizontal' | 'vertical';
export const SPLIT_PREF_ORDER: readonly SplitPref[] = ['auto', 'horizontal', 'vertical'];
export const SPLIT_PREF_LABELS: Record<SplitPref, string> = {
  auto: t('splitpref.auto'),
  horizontal: t('splitpref.horizontal'),
  vertical: t('splitpref.vertical'),
};
export const SPLIT_PREF_KEY = 'elysee-kart.splitLayout';

function loadSplitPref(): SplitPref {
  try {
    const v = globalThis.localStorage?.getItem(SPLIT_PREF_KEY);
    return v === 'horizontal' || v === 'vertical' ? v : 'auto';
  } catch {
    return 'auto';
  }
}
let splitPref: SplitPref = loadSplitPref();
const splitPrefListeners = new Set<(p: SplitPref) => void>();

export function getSplitPref(): SplitPref {
  return splitPref;
}
export function setSplitPref(p: SplitPref): void {
  splitPref = p;
  try {
    globalThis.localStorage?.setItem(SPLIT_PREF_KEY, p);
  } catch {
    /* stockage indisponible */
  }
  splitPrefListeners.forEach((fn) => fn(p));
}
export function nextSplitPref(p: SplitPref = splitPref): SplitPref {
  return SPLIT_PREF_ORDER[(SPLIT_PREF_ORDER.indexOf(p) + 1) % SPLIT_PREF_ORDER.length];
}
/** Abonnement aux changements de préférence ; renvoie la fonction de désabonnement. */
export function onSplitPrefChange(fn: (p: SplitPref) => void): () => void {
  splitPrefListeners.add(fn);
  return () => splitPrefListeners.delete(fn);
}

/** Mise en page selon le nombre de joueurs locaux, la préférence et le ratio de la fenêtre (`auto`). */
export function chooseLayout(players: number, width: number, height: number, pref: SplitPref = 'auto'): SplitLayout {
  if (players < 2) return 'none';
  if (pref !== 'auto') return pref;
  return width / Math.max(1, height) >= T.SPLIT_VERTICAL_MIN_ASPECT ? 'vertical' : 'horizontal';
}

/** Viewports (J1 puis J2). Haut/bas : J1 en haut. Gauche/droite : J1 à gauche. */
export function viewportRects(layout: SplitLayout, width: number, height: number): ViewRect[] {
  if (layout === 'none') return [{ x: 0, y: 0, w: width, h: height }];
  if (layout === 'horizontal') {
    const h1 = Math.floor(height / 2);
    return [
      { x: 0, y: height - h1, w: width, h: h1 },
      { x: 0, y: 0, w: width, h: height - h1 },
    ];
  }
  const w1 = Math.floor(width / 2);
  return [
    { x: 0, y: 0, w: w1, h: height },
    { x: w1, y: 0, w: width - w1, h: height },
  ];
}

/** Côté (px CSS) de la case objet d'une vue d'écran partagé de `w` × `h` px : proportionnel à la vue, borné. */
export function splitItemSlot(w: number, h: number): number {
  const ref = Math.min(h, (w * 9) / 16);
  return Math.round(Math.max(T.SPLIT_ITEM_SLOT_MIN, Math.min(T.SPLIT_ITEM_SLOT_MAX, ref * T.SPLIT_ITEM_SLOT_FRAC)));
}

/** `inset` CSS de la couche HUD du joueur `p`. */
export function hudInset(layout: SplitLayout, p: number): string | null {
  if (layout === 'horizontal') return p === 0 ? '0 0 50% 0' : '50% 0 0 0';
  if (layout === 'vertical') return p === 0 ? '0 50% 0 0' : '0 0 0 50%';
  return null;
}

const KART_CENTER_Y = 0.7;
const DEFAULT_FAR = 1500;
const _pc = new THREE.Vector3();
const _kc = new THREE.Vector3();

export class SplitScreen {
  layout: SplitLayout = 'none';
  players = 1;
  /** Préférence courante (auto / horizontal / vertical). */
  get pref(): SplitPref {
    return splitPref;
  }
  rects: ViewRect[] = [{ x: 0, y: 0, w: 1, h: 1 }];
  /** Caméras par joueur (la 1re est celle du Game). */
  readonly rigs: CameraRig[];
  /** Opacité lissée de chaque kart vue par le joueur p : `opacity[p][i]`. */
  readonly opacity: number[][] = [[], []];
  /** Étiquette du kart i masquée dans la vue du joueur p. */
  readonly tagHidden: boolean[][] = [[], []];
  /** Draw calls de la dernière frame (toutes passes) et par passe (la 1re inclut les ombres). */
  drawCalls = 0;
  readonly passCalls: number[] = [0, 0];
  /** Draw calls de la passe d'ombres seule (mesurée quand elle est faite). */
  shadowCalls = 0;
  private readonly lodBase = new WeakMap<THREE.LOD, number[]>();
  private lodScale = 1;
  /** Faux : passe d'ombres suspendue (mode Fluide). */
  shadowPass = true;

  constructor(primary: CameraRig) {
    this.rigs = [primary, new CameraRig(primary.camera.aspect)];
  }

  /** Nombre de karts suivis : réinitialise l'état d'occlusion. */
  reset(kartCount: number): void {
    for (let p = 0; p < this.opacity.length; p++) {
      this.opacity[p] = new Array<number>(kartCount).fill(1);
      this.tagHidden[p] = new Array<boolean>(kartCount).fill(false);
    }
  }

  /** (Re)calcule la mise en page ; renvoie true si elle a changé. */
  configure(players: number, width: number, height: number, fogFar: number): boolean {
    const layout = chooseLayout(players, width, height, splitPref);
    const changed = layout !== this.layout || players !== this.players;
    this.layout = layout;
    this.players = layout === 'none' ? 1 : Math.min(2, players);
    this.rects = viewportRects(layout, width, height);
    for (let p = 0; p < this.rigs.length; p++) {
      const r = this.rects[Math.min(p, this.rects.length - 1)];
      this.rigs[p].resize(r.w / Math.max(1, r.h));
      this.rigs[p].fovRefAspect = layout === 'horizontal' ? T.SPLIT_FOV_REF_ASPECT : 0;
      // Gauche/droite : vue étroite → FOV vertical élargi pour garder un champ horizontal large.
      this.rigs[p].fovMinAspect = layout === 'vertical' ? T.SPLIT_V_FOV_REF_ASPECT : 0;
      const cam = this.rigs[p].camera;
      const far = layout === 'none' ? DEFAULT_FAR : Math.min(DEFAULT_FAR, fogFar + T.SPLIT_FAR_MARGIN);
      if (layout !== 'none' || changed) {
        if (Math.abs(cam.far - far) > 0.5) {
          cam.far = far;
          cam.updateProjectionMatrix();
        }
      }
    }
    return changed;
  }

  /** LOD des monuments : distances × `scale` (1 = d'origine). Mémorise les distances d'origine. */
  scaleLods(root: THREE.Object3D, scale: number): void {
    this.lodScale = scale;
    root.traverse((o) => {
      if (!(o instanceof THREE.LOD)) return;
      let base = this.lodBase.get(o);
      if (!base) {
        base = o.levels.map((l) => l.distance);
        this.lodBase.set(o, base);
      }
      for (let i = 0; i < o.levels.length; i++) o.levels[i].distance = (base[i] ?? o.levels[i].distance) * this.lodScale;
    });
  }

  /** Caméra ressort de chaque joueur local (tailgate compris). */
  updateCameras(dt: number, karts: readonly Kart[], pos: readonly THREE.Vector3[], yaws: readonly number[]): void {
    for (let p = 0; p < this.players; p++) {
      let tail = false;
      for (let i = 0; i < karts.length && !tail; i++) if (i !== p) tail = isTailgating(pos[p], yaws[p], pos[i]);
      const rig = this.rigs[p];
      rig.setTailgate(tail);
      rig.update(dt, karts[p], pos[p], yaws[p]);
    }
  }

  /** Occlusion par joueur : rivaux entre SA caméra et le kart qu'elle suit (`follow`, le sien par défaut) estompés, étiquettes masquées. */
  updateOcclusion(dt: number, pos: readonly THREE.Vector3[], follow?: readonly number[]): void {
    const blend = 1 - Math.exp(-T.CAMERA_OCCLUSION_FADE_RATE * dt);
    for (let p = 0; p < this.players; p++) {
      const rig = this.rigs[p];
      const cam = rig.camera.position;
      const look = rig.lookTarget;
      const f = follow?.[p] ?? p;
      _pc.copy(pos[f] ?? pos[p]);
      _pc.y += KART_CENTER_Y;
      const op = this.opacity[p];
      const th = this.tagHidden[p];
      for (let i = 0; i < pos.length; i++) {
        if (i === f) {
          op[i] = 1;
          th[i] = true; // l'étiquette du kart suivi n'est jamais affichée dans sa vue
          continue;
        }
        _kc.copy(pos[i]);
        _kc.y += KART_CENTER_Y;
        const occ = isOccluding(cam, _pc, look, _kc);
        const target = occ ? T.CAMERA_OCCLUSION_OPACITY : 1;
        let o = op[i] + (target - op[i]) * blend;
        if (Math.abs(o - target) < 0.01) o = target;
        op[i] = o;
        th[i] = shouldHideTag(cam, _pc, _kc, occ);
      }
    }
  }

  /** Distance à la caméra la plus proche (particules). */
  nearestCameraDist(p: THREE.Vector3): number {
    let d = Infinity;
    for (let i = 0; i < this.players; i++) d = Math.min(d, p.distanceTo(this.rigs[i].camera.position));
    return d;
  }

  /**
   * Rend les deux vues. Une seule mise à jour des ombres par frame (1re passe). `renderer.info` doit être en
   * `autoReset = false` (remis à zéro ici) pour compter les draw calls cumulés.
   */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, models: readonly KartModel[], tags: readonly (NameTag | null)[], lines: SpeedLines, linesOn: boolean): void {
    const size = renderer.getSize(_size);
    renderer.info.reset();
    renderer.shadowMap.autoUpdate = false;
    renderer.setScissorTest(true);
    for (let p = 0; p < this.players; p++) {
      const r = this.rects[p];
      renderer.setViewport(r.x, r.y, r.w, r.h);
      renderer.setScissor(r.x, r.y, r.w, r.h);
      const op = this.opacity[p];
      const th = this.tagHidden[p];
      const cam = this.rigs[p].camera;
      const camPos = cam.position;
      for (let i = 0; i < models.length; i++) {
        const m = models[i];
        const o = op[i] ?? 1;
        if (m.opacity !== o) m.setOpacity(o);
        // LOD par vue : roues puis visage masqués au loin (son propre kart toujours complet).
        const d = i === p ? 0 : m.root.position.distanceTo(camPos);
        m.setLod(d > T.SPLIT_KART_FACE_LOD_DIST ? 2 : d > T.SPLIT_KART_WHEEL_LOD_DIST ? 1 : 0);
        const t = tags[i];
        if (t) {
          // Humains (👤 pseudo) visibles de loin dans chaque vue ; étiquette dimensionnée pour CETTE vue.
          const far = t.kind === 'human' ? T.HUMAN_TAG_DIST : T.SPLIT_TAG_DIST;
          const td = m.root.position.distanceTo(camPos);
          t.sprite.visible = !th[i] && td < far;
          if (t.sprite.visible) t.fit(td, r.h, cam.fov);
        }
      }
      renderer.shadowMap.needsUpdate = p === 0 && this.shadowPass;
      lines.show(linesOn ? this.rigs[p].lines : 0, cam.aspect); // chacun son turbo, dans sa vue
      const before = renderer.info.render.calls;
      renderer.render(scene, this.rigs[p].camera);
      this.passCalls[p] = renderer.info.render.calls - before;
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, size.x, size.y);
    this.drawCalls = renderer.info.render.calls;
  }

  /** Retour au solo : ombres automatiques, viewport plein écran, LOD et plan lointain d'origine. */
  restoreSolo(renderer: THREE.WebGLRenderer, models: readonly KartModel[]): void {
    renderer.shadowMap.autoUpdate = this.shadowPass;
    renderer.setScissorTest(false);
    const size = renderer.getSize(_size);
    renderer.setViewport(0, 0, size.x, size.y);
    for (let i = 0; i < models.length; i++) {
      if (models[i].opacity !== 1) models[i].setOpacity(1);
      models[i].setLod(0);
    }
  }
}

const _size = new THREE.Vector2();
