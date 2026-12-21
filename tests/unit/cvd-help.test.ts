/**
 * Aide au choix du mode daltonien : simulation de Machado et al. 2009 (sévérité 1.0), paires du petit test, suggestion.
 */
import { describe, expect, it } from 'vitest';
import { COLOR_BLIND_ORDER, cvdDistance, simulateCvd, simulateCvdHex, simulateCvdPixels, type ColorBlindMode } from '../../src/ui/a11yPrefs';
import { CVD_CARD_ORDER, CVD_CARD_TEXTS, CVD_TEST_PAIRS, suggestCvdMode } from '../../src/ui/cvdHelp';

/** Teinte (degrés, plan a*b* de CIELAB) d'une couleur perçue par `mode`. */
function hue(c: string, mode: ColorBlindMode): number {
  const [r, g, b] = simulateCvd(c, mode);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return (Math.atan2(200 * (f(y) - f(z)), 500 * (f(x) - f(y))) * 180) / Math.PI;
}

function hueGap(a: string, b: string, mode: ColorBlindMode): number {
  const d = Math.abs(hue(a, mode) - hue(b, mode)) % 360;
  return d > 180 ? 360 - d : d;
}

describe('simulation de daltonisme (Machado 2009)', () => {
  it('rouge et vert purs convergent (même teinte) en protanopie et deutéranopie', () => {
    expect(hueGap('#ff0000', '#00ff00', 'off')).toBeGreaterThan(80);
    for (const m of ['protanopia', 'deuteranopia'] as const) expect(hueGap('#ff0000', '#00ff00', m)).toBeLessThan(5);
  });

  it('bleu et jaune ne convergent pas en protanopie / deutéranopie', () => {
    for (const m of ['protanopia', 'deuteranopia'] as const) {
      expect(hueGap('#0000ff', '#ffff00', m)).toBeGreaterThan(150);
      expect(cvdDistance('#0000ff', '#ffff00', m)).toBeGreaterThan(100);
    }
  });

  it('bleu-cyan et vert convergent en tritanopie, pas en vision normale ni rouge-vert', () => {
    const a = '#00ddff';
    const b = '#66ff00';
    expect(cvdDistance(a, b, 'off')).toBeGreaterThan(100);
    expect(cvdDistance(a, b, 'tritanopia')).toBeLessThan(0.2 * cvdDistance(a, b, 'off'));
    expect(cvdDistance(a, b, 'deuteranopia')).toBeGreaterThan(2 * cvdDistance(a, b, 'tritanopia'));
  });

  it('simulateCvdPixels : identique à simulateCvd, alpha conservé, off = inchangé', () => {
    const px = new Uint8ClampedArray([255, 0, 0, 128, 0, 255, 0, 255]);
    simulateCvdPixels(px, 'off');
    expect([...px]).toEqual([255, 0, 0, 128, 0, 255, 0, 255]);
    simulateCvdPixels(px, 'deuteranopia');
    expect(px[3]).toBe(128);
    const ref = simulateCvd('#ff0000', 'deuteranopia').map((v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055)));
    for (let i = 0; i < 3; i++) expect(Math.abs(px[i] - ref[i])).toBeLessThanOrEqual(2);
    expect(simulateCvdHex('#ffffff', 'protanopia')).toBe('#ffffff');
    // Les gris restent gris (lignes des matrices de somme 1).
    const g = parseInt(simulateCvdHex('#808080', 'tritanopia').slice(1), 16);
    for (const ch of [g >> 16, (g >> 8) & 255, g & 255]) expect(Math.abs(ch - 0x80)).toBeLessThanOrEqual(1);
  });
});

describe('petit test rapide', () => {
  it('chaque paire est confondue par son type seulement', () => {
    for (const p of CVD_TEST_PAIRS) {
      expect(cvdDistance(p.a, p.b, p.mode)).toBeLessThan(3);
      expect(cvdDistance(p.a, p.b, 'off')).toBeGreaterThan(60);
      for (const m of COLOR_BLIND_ORDER) if (m !== 'off' && m !== p.mode) expect(cvdDistance(p.a, p.b, m)).toBeGreaterThan(40);
    }
  });

  it('suggestion : une paire confondue → son mode, aucune → Normal, rien → pas de suggestion', () => {
    expect(suggestCvdMode([null, null, null]).mode).toBeNull();
    expect(suggestCvdMode(['yes', 'no', 'no']).mode).toBe('protanopia');
    expect(suggestCvdMode([null, 'yes', null]).mode).toBe('deuteranopia');
    expect(suggestCvdMode(['no', 'no', 'yes']).mode).toBe('tritanopia');
    expect(suggestCvdMode(['yes', 'yes', 'no']).mode).toBe('deuteranopia');
    expect(suggestCvdMode(['no', 'no', 'no']).mode).toBe('off');
    expect(suggestCvdMode(['no', null, 'no']).mode).toBeNull();
  });

  it('4 cartes nommées, avec description', () => {
    expect(CVD_CARD_ORDER).toEqual(['off', 'protanopia', 'deuteranopia', 'tritanopia']);
    for (const m of CVD_CARD_ORDER) expect(CVD_CARD_TEXTS[m].desc.length).toBeGreaterThan(20);
  });
});
