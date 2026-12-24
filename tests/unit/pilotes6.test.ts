import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { castOf, CHARACTERS, drawable, pickOpponents } from '../../src/data/characters';
import { buildCharacterKart, DRIVER_SPECS, FACE_SPECS } from '../../src/render/characters';
import { CANOPY_IDS } from '../../src/render/characters/canopies';

/** Lot 6 (docs/pilotes-6.md) : modèles et fiches ; pouvoirs et voix viennent ensuite. */
const LOT6 = ['coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand'];
const get = (id: string) => CHARACTERS.find((c) => c.id === id)!;

describe('lot 6', () => {
  it('onglet Bonus, camps et qualités de la fiche', () => {
    const row = (id: string): unknown[] => {
      const { camp, category, kartShape, stats: s } = get(id);
      return [camp, category, kartShape, s.speed, s.acceleration, s.handling, s.weight];
    };
    expect(LOT6.map(row)).toEqual([
      ['sans-boussole', 'léger', 'standard', 2, 4, 5, 1],
      ['droite', 'lourd', 'haut', 2, 3, 3, 4],
      ['sans-boussole', 'lourd', 'gros', 5, 2, 1, 4],
      ['droite', 'moyen', 'gros', 5, 2, 2, 3],
      ['droite', 'léger', 'long', 3, 2, 5, 2],
      ['gauche', 'lourd', 'standard', 2, 2, 4, 4],
    ]);
    for (const id of LOT6) expect(castOf(get(id)), id).toBe('bonus');
  });

  it('tirés au sort comme les autres', () => {
    const seen = new Set<string>();
    for (let s = 0; s < 200; s++) for (const c of pickOpponents('philippe', 7, s)) seen.add(c.id);
    for (const id of LOT6) {
      expect(drawable(get(id)), id).toBe(true);
      expect(seen, id).toContain(id);
    }
  });

  it('visage, tenue, kart et parachute à soi ; de Gaulle le plus grand, sans trait hors des proportions des autres', () => {
    for (const id of LOT6) {
      expect(CANOPY_IDS, id).toContain(id);
      expect(FACE_SPECS[id], id).toBeDefined();
    }
    const top = (id: string): number => new THREE.Box3().setFromObject(buildCharacterKart(get(id)).head).max.y;
    const bare = CHARACTERS.filter((c) => !DRIVER_SPECS[c.id].hat && c.id !== 'degaulle').map((c) => top(c.id));
    expect(top('degaulle')).toBeGreaterThan(Math.max(...bare) - 0.02);
    const others = Object.entries(FACE_SPECS).filter(([id]) => id !== 'degaulle').map(([, f]) => f);
    for (const k of ['w', 'l', 'p'] as const) expect(FACE_SPECS.degaulle.nose[k]).toBeLessThanOrEqual(Math.max(...others.map((f) => f.nose[k])));
    expect(FACE_SPECS.degaulle.ears).toBeLessThanOrEqual(Math.max(...others.map((f) => f.ears)));
    expect(DRIVER_SPECS.mitterrand).toMatchObject({ hat: 'fedora', collar: 'scarf' });
    expect(DRIVER_SPECS.coluche).toMatchObject({ collar: 'bib', sash: true, glasses: 'roundThin' });
  });
});
