/**
 * Hambourg — ciel nordique (retour product owner v2 : « mieux différencier »).
 *
 * Ciel « gris-mouette » (bleu pâle voilé), brume froide, soleil bas et blanc-bleuté, lumière
 * hémisphérique fraîche avec un rebond brique/pavés au sol, et bancs de **nuages bas low-poly** (cumulus
 * aplatis, dessus blanc, dessous gris ardoise) qui dérivent lentement avec le vent d'ouest.
 *
 * Draw calls : 1 (nuages fusionnés, `MeshBasicMaterial` sans brouillard ni ombre).
 * La variante pluie remplace l'environnement (cf. `rain.ts`) et masque les nuages (brouillard dense).
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../../../core/types';
import { GeometryBatch } from '../../TrackBuilder';

export const HAMBOURG_ENVIRONMENT: TrackEnvironment = {
  skyColor: 0xa6c8e0,
  fogColor: 0xc9d9e2,
  fogNear: 240,
  fogFar: 1050,
  light: { sunColor: 0xf6f8fb, sunIntensity: 2.4, hemiSky: 0xdceaf4, hemiGround: 0x8a7c70, hemiIntensity: 1.6 },
};

const CLOUD_TOP = 0xf5f7f9;
const CLOUD_MID = 0xdfe5ea;
const CLOUD_BOTTOM = 0xaab5bf;

export interface HambourgSky {
  clouds: THREE.Mesh;
  /** Nombre de bancs de nuages. */
  banks: number;
  update(time: number): void;
}

/**
 * Nuages autour du point (cx, cz) : anneau de rayon [r0, r1], altitude [y0, y1].
 * Chaque banc = 4–6 icosaèdres aplatis ; couleur par sommet selon la normale (dessus clair, dessous gris).
 */
export function buildHambourgSky(rand: () => number, cx: number, cz: number, r0 = 420, r1 = 820, y0 = 150, y1 = 230): HambourgSky {
  const b = new GeometryBatch();
  const ico = new THREE.IcosahedronGeometry(1, 0);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const BANKS = 16;
  for (let i = 0; i < BANKS; i++) {
    const a = (i / BANKS) * Math.PI * 2 + (rand() - 0.5) * 0.3;
    const r = r0 + rand() * (r1 - r0);
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const by = y0 + rand() * (y1 - y0);
    const size = 26 + rand() * 30;
    const puffs = 4 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const t = puffs === 1 ? 0 : p / (puffs - 1) - 0.5;
      const s = size * (0.55 + 0.45 * Math.cos(t * Math.PI) + rand() * 0.2);
      e.set(0, rand() * Math.PI, 0);
      q.setFromEuler(e);
      m.compose(
        new THREE.Vector3(bx + t * size * 2.4 * Math.cos(a + Math.PI / 2), by + rand() * size * 0.15, bz + t * size * 2.4 * Math.sin(a + Math.PI / 2)),
        q,
        new THREE.Vector3(s * 1.25, s * 0.42, s),
      );
      b.add(ico, m, 0xffffff);
    }
  }
  ico.dispose();
  const geo = b.build();
  // Teinte par sommet selon la normale (normales plates : dessus clair, flancs moyens, dessous gris).
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
  const col = geo.getAttribute('color') as THREE.BufferAttribute;
  const top = new THREE.Color(CLOUD_TOP);
  const mid = new THREE.Color(CLOUD_MID);
  const bot = new THREE.Color(CLOUD_BOTTOM);
  for (let i = 0; i < nrm.count; i++) {
    const ny = nrm.getY(i);
    const c = ny > 0.35 ? top : ny > -0.35 ? mid : bot;
    col.setXYZ(i, c.r, c.g, c.b);
  }
  col.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const clouds = new THREE.Mesh(geo, mat);
  clouds.name = 'hamburg-clouds';
  clouds.castShadow = false;
  clouds.receiveShadow = false;
  const pivot = new THREE.Vector3(cx, 0, cz);
  clouds.position.copy(pivot);
  return {
    clouds,
    banks: BANKS,
    update(time: number): void {
      // Dérive très lente (vent d'ouest) : un tour en ≈ 35 min.
      clouds.rotation.y = time * 0.003;
    },
  };
}
