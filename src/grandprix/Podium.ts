/**
 * Podium 3D de fin de Grand Prix : trois marches tricolores devant le décor (monument) de la dernière ville,
 * les 3 premiers sur leur kart (modèles `render/characters`, le 1er rit), trophée « Marianne dorée » low-poly
 * stylisé (aucun logo réel) et pluie de confettis (un seul InstancedMesh).
 *
 * Scène dédiée : le décor du circuit (`track.root`) y est déplacé le temps du podium — l'appelant le remet dans
 * la scène de course ensuite (`Game`). `update` ne fait aucune allocation (objets temporaires de module).
 */
import * as THREE from 'three';
import type { CharacterDef, TrackData } from '../core/types';
import { buildCharacterKart, type CharacterKart } from '../render/characters';

/** Hauteurs des marches (m) : 2e (gauche), 1er (centre), 3e (droite) vus de la caméra. */
const STEP_H = [1.1, 1.6, 0.75];
const STEP_W = 2.7;
const STEP_D = 2.6;
const STEP_COLORS = [0x0055a4, 0xf4f4f4, 0xef4135];
const CONFETTI_COUNT = 320;
const CONFETTI_AREA = 7;
const CONFETTI_TOP = 11;
const CAM_DIST = 10.5;
const CAM_HEIGHT = 3.4;
const CAM_SWAY = 0.22;
/** Distance du podium devant la ligne de départ quand le circuit ne fournit pas d'emplacement (m). */
const FALLBACK_AHEAD = 16;

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

function toon(color: number, emissive = 0): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, emissive, emissiveIntensity: emissive ? 0.25 : 0 });
}

function numberTexture(n: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (!g) return null;
  g.font = 'italic 900 96px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 10;
  g.strokeStyle = '#10132a';
  g.strokeText(String(n), 64, 70);
  g.fillStyle = '#ffd23f';
  g.fillText(String(n), 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Trophée « Marianne dorée » stylisée : socle, coupe tournée, buste à bonnet phrygien. */
export function buildTrophy(): THREE.Group {
  const gold = toon(0xffc93a, 0xffa000);
  const dark = toon(0x1f2a66);
  const g = new THREE.Group();
  g.name = 'gp-trophy';
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.28, 8), dark);
  base.position.y = 0.14;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0),
    new THREE.Vector2(0.24, 0),
    new THREE.Vector2(0.08, 0.12),
    new THREE.Vector2(0.07, 0.4),
    new THREE.Vector2(0.34, 0.62),
    new THREE.Vector2(0.4, 0.95),
    new THREE.Vector2(0.36, 0.95),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), gold);
  cup.position.y = 0.28;
  const handleGeo = new THREE.TorusGeometry(0.17, 0.04, 5, 10, Math.PI);
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(handleGeo, gold);
    h.position.set(side * 0.4, 1.0, 0);
    h.rotation.z = side * -Math.PI / 2;
    g.add(h);
  }
  // Buste de Marianne stylisé : épaules, tête, bonnet phrygien (cône penché vers l'avant).
  const bust = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), gold);
  bust.position.y = 1.23;
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), gold);
  head.position.y = 1.55;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 8), gold);
  cap.position.set(0, 1.76, -0.02);
  cap.rotation.x = 0.55;
  const cockade = new THREE.Mesh(new THREE.CircleGeometry(0.05, 8), toon(0xef4135));
  cockade.position.set(0.12, 1.68, 0.1);
  cockade.rotation.y = 0.6;
  g.add(base, cup, bust, head, cap, cockade);
  g.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  return g;
}

export interface PodiumOptions {
  /** Les 3 premiers, du 1er au 3e (moins si la course en compte moins). */
  top: CharacterDef[];
  confetti: readonly number[];
}

export class Podium {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 900);
  /** Modèles des pilotes du podium (1er, 2e, 3e). */
  readonly karts: CharacterKart[] = [];
  readonly trophy: THREE.Group;
  private readonly center = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private readonly confetti: THREE.InstancedMesh;
  /** Par confetti : x, y, z (local au centre), vitesse de chute, phase, vitesse de rotation. */
  private readonly cf: Float32Array;
  private readonly kartBaseY: number[] = [];
  private time = 0;
  private readonly owned: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  constructor(track: TrackData, opts: PodiumOptions) {
    const env = track.environment ?? { skyColor: 0x9fd4ff, fogColor: 0xbfe3ff, fogNear: 120, fogFar: 520 };
    this.scene.background = new THREE.Color(env.skyColor);
    this.scene.fog = new THREE.Fog(env.fogColor, env.fogNear, env.fogFar);
    this.scene.add(new THREE.HemisphereLight(0xdff1ff, 0x5b6b45, 1.5));
    const sun = new THREE.DirectionalLight(0xfff3dc, 2.4);
    this.scene.add(sun, sun.target);
    this.scene.add(track.root);

    // Emplacement : fourni par le circuit, sinon devant la ligne de départ, tourné vers la grille.
    const spot = track.podium;
    if (spot) {
      this.center.copy(spot.position);
      this.fwd.copy(spot.facing).setY(0).normalize();
    } else {
      const f = track.spawn.forward;
      this.center.copy(track.spawn.position).addScaledVector(f, FALLBACK_AHEAD);
      this.fwd.set(-f.x, 0, -f.z).normalize();
    }
    if (this.fwd.lengthSq() < 0.5) this.fwd.set(0, 0, 1);
    const gr = track.sampleGround(this.center.x, this.center.z);
    if (gr) this.center.y = gr.height;

    sun.position.copy(this.center).add(new THREE.Vector3(18, 30, 12));
    sun.target.position.copy(this.center);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -10;
    sc.right = 10;
    sc.top = 10;
    sc.bottom = -10;
    sc.near = 1;
    sc.far = 80;

    const root = new THREE.Group();
    root.name = 'gp-podium';
    root.position.copy(this.center);
    root.rotation.y = Math.atan2(this.fwd.x, this.fwd.z);
    this.scene.add(root);

    // Marches en repère local (avant = +Z = vers la caméra).
    const order = [1, 0, 2]; // marche gauche = 2e, centre = 1er, droite = 3e (vu de face)
    const xs = [-STEP_W, 0, STEP_W]; // +X local = droite vue de la caméra
    for (let i = 0; i < 3; i++) {
      const h = STEP_H[i];
      const geo = new THREE.BoxGeometry(STEP_W, h, STEP_D);
      const mat = toon(STEP_COLORS[i]);
      this.owned.push(geo, mat);
      const step = new THREE.Mesh(geo, mat);
      step.position.set(xs[i], h / 2, 0);
      step.castShadow = true;
      step.receiveShadow = true;
      root.add(step);
      const tex = numberTexture(order[i] + 1);
      if (tex) {
        const pg = new THREE.PlaneGeometry(0.9, 0.9);
        const pm = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
        this.owned.push(pg, pm, tex);
        const label = new THREE.Mesh(pg, pm);
        label.position.set(xs[i], h * 0.5, STEP_D / 2 + 0.01);
        root.add(label);
      }
      const def = opts.top[order[i]];
      if (!def) continue;
      const k = buildCharacterKart(def, { outline: true, castShadow: true });
      k.root.position.set(xs[i], h, 0);
      k.face.setExpression(order[i] === 0 ? 'laugh' : 'neutral');
      root.add(k.root);
      this.karts[order[i]] = k;
      this.kartBaseY[order[i]] = h;
    }

    this.trophy = buildTrophy();
    this.trophy.position.set(0, STEP_H[1] + 2.3, 0.4);
    this.trophy.scale.setScalar(0.9);
    root.add(this.trophy);
    this.trophy.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) this.owned.push(m.geometry, m.material as THREE.Material);
    });

    // Confettis tricolores (ou aux couleurs de la coupe)
    const cg = new THREE.PlaneGeometry(0.14, 0.09);
    const cm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.owned.push(cg, cm);
    this.confetti = new THREE.InstancedMesh(cg, cm, CONFETTI_COUNT);
    this.confetti.frustumCulled = false;
    this.cf = new Float32Array(CONFETTI_COUNT * 6);
    const col = new THREE.Color();
    const palette = opts.confetti.length ? opts.confetti : [0xffffff];
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const o = i * 6;
      this.cf[o] = (Math.random() * 2 - 1) * CONFETTI_AREA;
      this.cf[o + 1] = Math.random() * CONFETTI_TOP;
      this.cf[o + 2] = (Math.random() * 2 - 1) * CONFETTI_AREA * 0.6;
      this.cf[o + 3] = 1.2 + Math.random() * 1.6;
      this.cf[o + 4] = Math.random() * Math.PI * 2;
      this.cf[o + 5] = 2 + Math.random() * 5;
      this.confetti.setColorAt(i, col.setHex(palette[i % palette.length]));
    }
    root.add(this.confetti);
    this.update(0);
  }

  /** Centre du podium (monde). */
  get position(): THREE.Vector3 {
    return this.center;
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    // Caméra : léger balancement autour de l'axe du podium.
    const a = Math.sin(t * 0.25) * CAM_SWAY;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const fx = this.fwd.x * c - this.fwd.z * s;
    const fz = this.fwd.x * s + this.fwd.z * c;
    this.camera.position.set(this.center.x + fx * CAM_DIST, this.center.y + CAM_HEIGHT, this.center.z + fz * CAM_DIST);
    this.camera.lookAt(this.center.x, this.center.y + 1.9, this.center.z);

    // Le vainqueur sautille, les autres se balancent.
    for (let i = 0; i < this.karts.length; i++) {
      const k = this.karts[i];
      if (!k) continue;
      const base = this.kartBaseY[i];
      k.root.position.y = base + (i === 0 ? Math.abs(Math.sin(t * 3.2)) * 0.35 : 0);
      k.root.rotation.y = Math.sin(t * 0.9 + i) * 0.18;
      k.head.rotation.z = Math.sin(t * (i === 0 ? 6 : 2.2) + i) * (i === 0 ? 0.18 : 0.06);
    }
    this.trophy.rotation.y = t * 1.1;
    this.trophy.position.y = STEP_H[1] + 2.3 + Math.sin(t * 1.7) * 0.12;

    // Confettis : chute + oscillation, recyclés en haut.
    const cf = this.cf;
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      const o = i * 6;
      cf[o + 1] -= cf[o + 3] * dt;
      if (cf[o + 1] < 0) cf[o + 1] += CONFETTI_TOP;
      const ph = cf[o + 4] + t * cf[o + 5];
      _p.set(cf[o] + Math.sin(ph * 0.5) * 0.4, cf[o + 1], cf[o + 2] + Math.cos(ph * 0.4) * 0.3);
      _q.setFromEuler(_e.set(ph, ph * 0.7, 0));
      _m.compose(_p, _q, _s);
      this.confetti.setMatrixAt(i, _m);
    }
    this.confetti.instanceMatrix.needsUpdate = true;
  }

  render(renderer: THREE.WebGLRenderer): void {
    const size = renderer.getSize(_size);
    const aspect = size.x / Math.max(1, size.y);
    if (Math.abs(aspect - this.camera.aspect) > 1e-3) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, size.x, size.y);
    renderer.render(this.scene, this.camera);
  }

  /** Libère les ressources du podium (le décor du circuit est rendu à l'appelant, non libéré). */
  dispose(trackRoot: THREE.Object3D): void {
    this.scene.remove(trackRoot);
    for (const k of this.karts) {
      k?.root.removeFromParent();
      k?.face.dispose();
    }
    for (const o of this.owned) o.dispose();
    this.confetti.dispose();
  }
}

const _size = new THREE.Vector2();
