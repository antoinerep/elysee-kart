/**
 * Aide au choix du mode daltonien : simulation de Machado et al. 2009 (sévérité 1.0), planches numérotées générées
 * (droites de confusion, luminance égalisée, pastilles), diagnostic.
 */
import { describe, expect, it } from 'vitest';
import { CVD_MATRICES, cvdDistance, simulateCvd, simulateCvdHex, simulateCvdPixels, type ColorBlindMode } from '../../src/ui/a11yPrefs';
import { CVD_MODE_ORDER } from '../../src/ui/cvdHelp';
import {
  CVD_CONTROL_DESIGN,
  CVD_MODE_NAMES,
  CVD_NOTHING,
  CVD_PLATE_DESIGNS,
  buildCvdPlates,
  confusionAxis,
  diagnoseCvd,
  hexToLin,
  inNumber,
  linToHex,
  mulberry32,
  plateColors,
  plateDots,
  type CvdPlate,
  type CvdType,
} from '../../src/ui/cvdPlates';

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

const TYPES: readonly CvdType[] = ['protanopia', 'deuteranopia', 'tritanopia'];

/** Clarté L* (vision normale) d'une couleur hex. */
function lightness(c: string): number {
  const [r, g, b] = hexToLin(c);
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y;
}

/** Lab (D65) d'une couleur hex vue par `mode`. */
function labOf(c: string, mode: ColorBlindMode): [number, number, number] {
  const [r, g, b] = simulateCvd(c, mode);
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number): number => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** ΔE CIEDE2000 (plus fidèle à l'œil que CIE76 dans les jaunes / gris). */
function deltaE2000(c1: string, c2: string, mode: ColorBlindMode): number {
  const [L1, a1, b1] = labOf(c1, mode);
  const [L2, a2, b2] = labOf(c2, mode);
  const rad = Math.PI / 180;
  const Cb = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G);
  const a2p = a2 * (1 + G);
  const C1 = Math.hypot(a1p, b1);
  const C2 = Math.hypot(a2p, b2);
  const hue = (b: number, a: number): number => ((Math.atan2(b, a) / rad) + 360) % 360;
  const h1 = hue(b1, a1p);
  const h2 = hue(b2, a2p);
  let dh = h2 - h1;
  if (C1 * C2 === 0) dh = 0;
  else if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(C1 * C2) * Math.sin((dh / 2) * rad);
  const Lb = (L1 + L2) / 2;
  const Cbp = (C1 + C2) / 2;
  let hb = h1 + h2;
  if (C1 * C2 !== 0) hb = Math.abs(h1 - h2) > 180 ? (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2 : (h1 + h2) / 2;
  const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad);
  const dth = 30 * Math.exp(-(((hb - 275) / 25) ** 2));
  const RC = 2 * Math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7));
  const SL = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2);
  const SC = 1 + 0.045 * Cbp;
  const SH = 1 + 0.015 * Cbp * T;
  const RT = -Math.sin(2 * dth * rad) * RC;
  return Math.sqrt(((L2 - L1) / SL) ** 2 + ((C2 - C1) / SC) ** 2 + (dH / SH) ** 2 + RT * ((C2 - C1) / SC) * (dH / SH));
}

/** Couleur moyenne (RVB linéaire) d'une liste de couleurs hex. */
function meanColor(cs: readonly string[]): string {
  const acc = [0, 0, 0];
  for (const c of cs) hexToLin(c).forEach((v, i) => (acc[i] += v / cs.length));
  return linToHex([acc[0], acc[1], acc[2]]);
}

describe('planches : couleurs sur les droites de confusion', () => {
  it('la direction de confusion est écrasée par la simulation (protan / deutan exactement, tritan au mieux)', () => {
    for (const t of TYPES) {
      const d = confusionAxis(t);
      const m = CVD_MATRICES[t];
      const md = [0, 1, 2].map((r) => m[r * 3] * d[0] + m[r * 3 + 1] * d[1] + m[r * 3 + 2] * d[2]);
      const norm = Math.hypot(...md);
      if (t !== 'tritanopia') expect(norm).toBeLessThan(1e-3);
      // Aucune autre direction n'est moins visible.
      const rnd = mulberry32(42);
      for (let k = 0; k < 200; k++) {
        const v = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
        const l = Math.hypot(...v);
        const mv = [0, 1, 2].map((r) => (m[r * 3] * v[0] + m[r * 3 + 1] * v[1] + m[r * 3 + 2] * v[2]) / l);
        expect(Math.hypot(...mv)).toBeGreaterThanOrEqual(norm - 1e-6);
      }
    }
  });

  it('2 planches par type ; chiffre quasi invisible pour le type visé (ΔE < 6), bien visible en vision normale (ΔE > 20)', () => {
    for (const t of TYPES) expect(CVD_PLATE_DESIGNS.filter((d) => d.kind === t)).toHaveLength(2);
    for (const d of CVD_PLATE_DESIGNS) {
      const [bg, fg] = plateColors(d);
      const kind = d.kind as CvdType;
      expect(cvdDistance(bg, fg, kind), `${kind} ${bg}/${fg}`).toBeLessThan(6);
      expect(cvdDistance(bg, fg, 'off'), `${kind} normal`).toBeGreaterThan(20);
      // Contre-vérification avec CIEDE2000 (CIE76 surestime les écarts dans les jaunes) : nettement visible.
      expect(deltaE2000(bg, fg, 'off'), `${kind} normal CIEDE2000`).toBeGreaterThan(15);
      expect(deltaE2000(bg, fg, kind), `${kind} CIEDE2000`).toBeLessThan(6);
      // Les deux autres types lisent la planche (utile pour distinguer rouge / vert / bleu).
      for (const o of TYPES) if (o !== kind) expect(cvdDistance(bg, fg, o), `${kind} vu en ${o}`).toBeGreaterThan(15);
    }
  });

  it('luminance égalisée : l’écart de clarté entre chiffre et fond reste petit (< 4 L*), en vision normale comme simulée', () => {
    for (const d of CVD_PLATE_DESIGNS) {
      const [bg, fg] = plateColors(d);
      expect(Math.abs(lightness(bg) - lightness(fg))).toBeLessThan(4);
      const kind = d.kind as CvdType;
      expect(Math.abs(lightness(simulateCvdHex(bg, kind)) - lightness(simulateCvdHex(fg, kind)))).toBeLessThan(4);
    }
  });

  it('planche de contrôle lisible par tous (ΔE > 20 dans les 4 visions)', () => {
    const [bg, fg] = plateColors(CVD_CONTROL_DESIGN);
    for (const m of CVD_MODE_ORDER) expect(cvdDistance(bg, fg, m), m).toBeGreaterThan(20);
  });
});

describe('planches : pastilles et numéros', () => {
  const plates = buildCvdPlates(1);
  /** Pastilles calculées une fois par planche (génération ~10 ms, le test reste rapide sur une machine chargée). */
  const dotCache = new Map<CvdPlate, ReturnType<typeof plateDots>>();
  const dotsOf = (p: CvdPlate): ReturnType<typeof plateDots> => {
    let d = dotCache.get(p);
    if (!d) dotCache.set(p, (d = plateDots(p)));
    return d;
  };
  const SLOW = { timeout: 30_000 };

  it('série : contrôle puis 2 planches par type, numéros de 1–2 chiffres tous différents, 3 choix dont le bon', () => {
    expect(plates).toHaveLength(7);
    expect(plates[0].kind).toBe('control');
    for (const t of TYPES) expect(plates.filter((p) => p.kind === t)).toHaveLength(2);
    expect(new Set(plates.map((p) => p.number)).size).toBe(7);
    for (const p of plates) {
      expect(p.number).toMatch(/^[1-9][0-9]?$/);
      expect(p.choices).toHaveLength(3);
      expect(new Set(p.choices).size).toBe(3);
      expect(p.choices).toContain(p.number);
      for (const c of p.choices) expect(c).toMatch(/^[1-9][0-9]?$/);
    }
  });

  it('déterministe : même graine → mêmes planches et mêmes pastilles ; autre graine → autres numéros', SLOW, () => {
    expect(buildCvdPlates(1)).toEqual(plates);
    expect(plateDots(buildCvdPlates(1)[2])).toEqual(dotsOf(plates[2]));
    expect(buildCvdPlates(2).map((p) => p.number)).not.toEqual(plates.map((p) => p.number));
  });

  it('tracé des chiffres', () => {
    expect(inNumber('7', 0, -0.48)).toBe(true); // barre du haut
    expect(inNumber('0', 0, 0)).toBe(false); // centre du zéro
    expect(inNumber('8', 0, 0.8)).toBe(false); // hors du numéro
    expect(inNumber('11', -0.95, 0)).toBe(false);
  });

  it('disque rempli de pastilles sans chevauchement, numéro bien dessiné', SLOW, () => {
    for (const p of plates) {
      const dots = dotsOf(p);
      const fig = dots.filter((d) => d.figure);
      expect(dots.length).toBeGreaterThan(400);
      expect(fig.length).toBeGreaterThan(30);
      expect(dots.length - fig.length).toBeGreaterThan(fig.length);
      for (const d of dots) expect(Math.hypot(d.x, d.y) + d.r).toBeLessThanOrEqual(1 + 1e-9);
      const sizes = new Set(dots.map((d) => Math.round(d.r * 200)));
      expect(sizes.size).toBeGreaterThan(5);
    }
    const d0 = dotsOf(plates[1]);
    for (let i = 0; i < d0.length; i += 7)
      for (let j = i + 1; j < d0.length; j++) expect(Math.hypot(d0[i].x - d0[j].x, d0[i].y - d0[j].y)).toBeGreaterThan(d0[i].r + d0[j].r);
  });

  it('sur les pastilles réelles : chiffre quasi invisible pour le type visé, visible en vision normale, sans indice de clarté', SLOW, () => {
    for (const set of [plates, buildCvdPlates(2)]) {
      for (const p of set) {
        const dots = dotsOf(p);
        const fig = meanColor(dots.filter((d) => d.figure).map((d) => d.color));
        const bg = meanColor(dots.filter((d) => !d.figure).map((d) => d.color));
        if (p.kind === 'control') {
          for (const m of CVD_MODE_ORDER) expect(cvdDistance(fig, bg, m)).toBeGreaterThan(20);
          continue;
        }
        expect(cvdDistance(fig, bg, p.kind), `${p.kind} graine ${p.seed}`).toBeLessThan(6);
        expect(cvdDistance(fig, bg, 'off')).toBeGreaterThan(20);
        // La clarté varie plus d'une pastille à l'autre qu'entre le chiffre et le fond.
        const ls = dots.map((d) => lightness(d.color));
        const spread = Math.max(...ls) - Math.min(...ls);
        expect(spread).toBeGreaterThan(3 * Math.abs(lightness(fig) - lightness(bg)));
      }
    }
  });
});

describe('diagnostic', () => {
  const plates = buildCvdPlates(5);
  const answer = (miss: (p: CvdPlate) => boolean, wrong = CVD_NOTHING): string[] => plates.map((p) => (miss(p) ? (wrong === 'decoy' ? p.choices.find((c) => c !== p.number)! : wrong) : p.number));

  it('tout lu → Normal', () => {
    const r = diagnoseCvd(plates, answer(() => false));
    expect(r.mode).toBe('off');
    expect(r.sure).toBe(true);
    expect(r.text).toContain('Normal');
  });

  it('planches d’un type ratées → mode de ce type (rien vu ou leurre)', () => {
    for (const t of TYPES) {
      for (const wrong of [CVD_NOTHING, 'decoy']) {
        const r = diagnoseCvd(plates, answer((p) => p.kind === t, wrong));
        expect(r.mode).toBe(t);
        expect(r.sure).toBe(true);
        expect(r.misses[t]).toBe(2);
        expect(r.text).toContain(CVD_MODE_NAMES[t]);
      }
    }
  });

  it('une seule erreur → mode proposé, à confirmer', () => {
    const first = plates.findIndex((p) => p.kind === 'tritanopia');
    const r = diagnoseCvd(plates, answer((p) => p === plates[first]));
    expect(r.mode).toBe('tritanopia');
    expect(r.sure).toBe(false);
    expect(r.text).toMatch(/refais/i);
  });

  it('égalité rouge / vert → Vert faible (le plus fréquent) ; plus d’erreurs rouges → Rouge faible', () => {
    expect(diagnoseCvd(plates, answer((p) => p.kind === 'protanopia' || p.kind === 'deuteranopia')).mode).toBe('deuteranopia');
    const oneDeutan = plates.find((p) => p.kind === 'deuteranopia');
    expect(diagnoseCvd(plates, answer((p) => p.kind === 'protanopia' || p === oneDeutan)).mode).toBe('protanopia');
  });

  it('planche de contrôle ratée → Normal, à refaire', () => {
    const r = diagnoseCvd(plates, answer((p) => p.kind === 'control' || p.kind === 'protanopia'));
    expect(r.controlOk).toBe(false);
    expect(r.mode).toBe('off');
    expect(r.sure).toBe(false);
    expect(r.text).toMatch(/refais/i);
  });

  it('4 modes en accès direct, noms simples', () => {
    expect(CVD_MODE_ORDER).toEqual(['off', 'protanopia', 'deuteranopia', 'tritanopia']);
    expect(CVD_MODE_ORDER.map((m: ColorBlindMode) => CVD_MODE_NAMES[m])).toEqual(['Normal', 'Rouge faible', 'Vert faible', 'Bleu faible']);
  });
});
