/**
 * Lisibilité de l'écran partagé (retours PO) : taille de la case objet par vue, taille des étiquettes de nom à distance.
 */
import { describe, expect, it } from 'vitest';
import { splitItemSlot, viewportRects } from '../../src/core/SplitScreen';
import { fitTagHeight } from '../../src/render/NameTag';
import * as T from '../../src/physics/tuning';

describe('case objet en écran partagé', () => {
  it('≥ 72 px par vue à 1280×720, en haut/bas comme en gauche/droite, proportionnelle et bornée', () => {
    for (const layout of ['horizontal', 'vertical'] as const) {
      for (const r of viewportRects(layout, 1280, 720)) expect(splitItemSlot(r.w, r.h)).toBeGreaterThanOrEqual(72);
    }
    const big = viewportRects('horizontal', 2560, 1440)[0];
    expect(splitItemSlot(big.w, big.h)).toBeGreaterThan(72);
    expect(splitItemSlot(10_000, 10_000)).toBe(T.SPLIT_ITEM_SLOT_MAX);
    // Le centre de la vue reste dégagé : la case occupe moins du quart de la hauteur d'une vue haut/bas.
    const h = viewportRects('horizontal', 1280, 720)[0];
    expect(splitItemSlot(h.w, h.h)).toBeLessThan(h.h / 4);
  });
});

describe('étiquettes de nom', () => {
  it('taille de base de près, grandit avec la distance pour garder la hauteur minimale à l’écran', () => {
    const base = 0.78;
    expect(fitTagHeight(base, T.NAME_TAG_HUMAN_MIN_PX, 5, 720, 70)).toBe(base);
    for (const d of [30, 40]) {
      for (const vh of [720, 360]) {
        const h = fitTagHeight(base, T.NAME_TAG_HUMAN_MIN_PX, d, vh, 70);
        const px = (h / (2 * d * Math.tan((70 * Math.PI) / 360))) * vh;
        expect(px).toBeGreaterThanOrEqual(T.NAME_TAG_HUMAN_MIN_PX - 0.01);
      }
    }
    expect(fitTagHeight(base, T.NAME_TAG_HUMAN_MIN_PX, 10_000, 360, 70)).toBe(base * T.NAME_TAG_MAX_SCALE);
    expect(T.HUMAN_TAG_DIST).toBeGreaterThan(T.SPLIT_TAG_DIST);
  });
});
