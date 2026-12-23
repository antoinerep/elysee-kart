import { describe, expect, it } from 'vitest';
import { DRIVER_SPECS } from '../../src/render/characters';
import { HAIR_SHAPES, hairlineAt, hairVolumeAt } from '../../src/render/characters/hair';

describe('coiffures partagées 3D / portrait / médaillon', () => {
  it('implantation continue, dans le crâne, passant par les points donnés', () => {
    for (const [name, h] of Object.entries(HAIR_SHAPES)) {
      for (const [deg, f] of h.line) expect(hairlineAt(h, (deg * Math.PI) / 180) / Math.PI, `${name} ${deg}`).toBeCloseTo(f, 5);
      expect(hairlineAt(h, -Math.PI), name).toBeCloseTo(hairlineAt(h, Math.PI), 5);
      for (let d = -180; d < 180; d++) {
        const a = hairlineAt(h, (d * Math.PI) / 180);
        expect(a, `${name} ${d}`).toBeGreaterThan(0.05 * Math.PI);
        expect(a, `${name} ${d}`).toBeLessThan(0.9 * Math.PI);
        expect(Math.abs(hairlineAt(h, ((d + 1) * Math.PI) / 180) - a), `${name} ${d}`).toBeLessThan(0.12);
      }
    }
  });

  it('épaisseur toujours positive, sommet sans pointe', () => {
    for (const [name, h] of Object.entries(HAIR_SHAPES)) {
      const top = hairVolumeAt(h, 0, 0);
      for (let d = -180; d <= 180; d += 5) {
        const ph = (d * Math.PI) / 180;
        expect(hairVolumeAt(h, 0, ph), name).toBeCloseTo(top, 6);
        for (let t = 0; t <= 1; t += 0.05) expect(hairVolumeAt(h, hairlineAt(h, ph) * t, ph), `${name} ${d} ${t}`).toBeGreaterThan(0);
      }
    }
  });

  it('chaque forme sert à au moins un pilote', () => {
    const used = new Set(Object.values(DRIVER_SPECS).map((s) => s.hairStyle));
    for (const name of Object.keys(HAIR_SHAPES)) expect([...used], name).toContain(name);
  });
});
