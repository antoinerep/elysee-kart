/**
 * Lumière du ciel par ville et par variante. Les circuits gardent leurs réglages (`TrackData.environment`) ; seule la nuit de
 * Lyon est relevée ici, pour lire la route. Teinter aussi le soleil et la brume des villes de jour a été essayé puis retiré :
 * discret, rien ne se voyait ; assez fort pour se voir, les bandes blanches et les bordures bleues se salissaient.
 */
import * as THREE from 'three';
import type { TrackEnvironment } from '../core/types';
import { setRim } from './rimLight';

/** Clé : `circuit:variante`. Couleur du ciel et facteur d'intensité. */
export const SKY_LIGHT: Readonly<Record<string, { readonly color: number; readonly gain: number }>> = {
  'lyon:night': { color: 0x5c74d8, gain: 1.3 },
};

const DEFAULT_SKY = 0xdff1ff;
const DEFAULT_INTENSITY = 1.4;

/** Pose la lumière du ciel du circuit `id`, relevée si `on`, et la couleur du liseré des karts. */
export function applySkyLight(id: string, env: TrackEnvironment | undefined, on: boolean, hemi: THREE.HemisphereLight): void {
  const l = env?.light;
  const own = on ? SKY_LIGHT[id] : undefined;
  hemi.color.setHex(own?.color ?? l?.hemiSky ?? DEFAULT_SKY);
  hemi.intensity = (l?.hemiIntensity ?? DEFAULT_INTENSITY) * (own?.gain ?? 1);
  setRim(on ? hemi.color : null, hemi.intensity / DEFAULT_INTENSITY);
}
