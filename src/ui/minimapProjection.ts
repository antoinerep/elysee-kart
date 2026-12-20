/**
 * Projection monde (x, z) → minimap (px), « nord en haut » : +X vers la droite, -Z vers le haut.
 * Zoom automatique : la boîte englobante est inscrite (ratio conservé, centrée) dans un carré de `size` px
 * moins une marge `pad`. Fonctions pures (tests : tests/unit/minimap.test.ts).
 */
export interface MinimapProjection {
  /** px par mètre. */
  scale: number;
  minX: number;
  minZ: number;
  offX: number;
  offY: number;
  size: number;
}

export interface Bounds2 {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function computeMinimapProjection(b: Bounds2, size: number, pad: number): MinimapProjection {
  const w = Math.max(1e-3, b.maxX - b.minX);
  const h = Math.max(1e-3, b.maxZ - b.minZ);
  const inner = Math.max(1, size - 2 * pad);
  const scale = Math.min(inner / w, inner / h);
  return {
    scale,
    minX: b.minX,
    minZ: b.minZ,
    offX: pad + (inner - w * scale) / 2,
    offY: pad + (inner - h * scale) / 2,
    size,
  };
}

export function mapX(p: MinimapProjection, x: number): number {
  return p.offX + (x - p.minX) * p.scale;
}

export function mapY(p: MinimapProjection, z: number): number {
  return p.offY + (z - p.minZ) * p.scale;
}

/** Boîte englobante (x, z) d'une liste de points, élargie de `margin` mètres. */
export function boundsOf(points: readonly { x: number; z: number }[], margin: number): Bounds2 {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  if (!Number.isFinite(minX)) return { minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
  return { minX: minX - margin, maxX: maxX + margin, minZ: minZ - margin, maxZ: maxZ + margin };
}
