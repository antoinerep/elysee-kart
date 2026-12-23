import { describe, expect, it } from 'vitest';
import { SIGNATURE_ICON_IDS, signatureIconSvg } from '../../src/ui/sigIcons';
import { CHARACTERS } from '../../src/data/characters';

describe('pictogrammes de signature (DESIGN §4.6)', () => {
  it('un pictogramme SVG par pilote, repli générique pour un id inconnu', () => {
    expect(SIGNATURE_ICON_IDS.length).toBe(CHARACTERS.length);
    for (const id of SIGNATURE_ICON_IDS) expect(signatureIconSvg(id)).toMatch(/^<svg[\s\S]*<\/svg>$/);
    expect(signatureIconSvg('inconnu')).toContain('<svg');
    expect(signatureIconSvg(undefined)).toContain('<svg');
  });

  it('si renseignés, short ≤ 60 caractères et icon connu', () => {
    for (const c of CHARACTERS) {
      if (c.signature.short !== undefined) expect(c.signature.short.length, c.id).toBeLessThanOrEqual(60);
      if (c.signature.icon !== undefined) expect(SIGNATURE_ICON_IDS, c.id).toContain(c.signature.icon);
    }
  });
});
