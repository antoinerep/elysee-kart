/**
 * Atelier (src/custom) : encodage aller-retour (taille fixe), codes de partage, validation, enveloppe des stats
 * (aucun pilote perso meilleur partout qu'un pilote du roster), filtre du nom, sauvegarde versionnée,
 * intégration (getCharacter, bots, voix) et budget de draw calls d'un kart perso.
 */
import { describe, expect, it } from 'vitest';
import { Mesh } from 'three';
import type { CustomDriverData, KartStats } from '../../src/core/types';
import { CHARACTERS, customCharacterList, findCharacter, getCharacter, pickOpponents } from '../../src/data/characters';
import { VOICE_LINES, VOICE_PROFILES } from '../../src/data/voiceLines';
import {
  adjustStat,
  allValidStats,
  categoryOf,
  checkCustomName,
  checkStats,
  crc8,
  CUSTOM_CODE_BYTES,
  CUSTOM_SIGNATURE_CAPACITY,
  CUSTOM_SIGNATURE_IDS,
  customDriverFromCode,
  customDriverToCode,
  decodeCustomDriver,
  defaultCustomDriver,
  encodeCustomDriver,
  FIELD_COUNTS,
  INDEXED_FIELDS,
  isCustomId,
  loadCustomDrivers,
  randomCustomDriver,
  registerCustomDrivers,
  sanitizeCustomName,
  saveCustomDrivers,
  validateCustomDriver,
  CUSTOM_STORAGE_KEY,
} from '../../src/custom';
import { CUSTOM_SPEED_ACCEL_MAX, CUSTOM_STAT_BUDGET, CUSTOM_STAT_PRESETS } from '../../src/physics/tuning';
import { buildCharacterKart, lookRevision } from '../../src/render/characters';
import { KartModel } from '../../src/render/KartModel';
import v1Codes from './fixtures/custom-codes-v1.json';

function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

class MemStorage {
  data = new Map<string, string>();
  getItem(k: string): string | null {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.data.set(k, v);
  }
  removeItem(k: string): void {
    this.data.delete(k);
  }
}

const dominates = (a: KartStats, b: KartStats): boolean =>
  a.speed >= b.speed && a.acceleration >= b.acceleration && a.handling >= b.handling && a.weight >= b.weight && (a.speed > b.speed || a.acceleration > b.acceleration || a.handling > b.handling || a.weight > b.weight);

describe('Atelier — encodage', () => {
  it('aller-retour exact, taille fixe ≤ 48 octets, code de partage < 100 caractères', () => {
    const rnd = seeded(7);
    expect(CUSTOM_CODE_BYTES).toBeLessThanOrEqual(48);
    for (let i = 0; i < 60; i++) {
      const d = randomCustomDriver(rnd);
      expect(validateCustomDriver(d)).toEqual({ ok: true, errors: [] });
      const bytes = encodeCustomDriver(d);
      expect(bytes.length).toBe(CUSTOM_CODE_BYTES);
      expect(decodeCustomDriver(bytes)).toEqual(d);
      const code = customDriverToCode(d);
      expect(code.length).toBeLessThan(100);
      expect(code).toMatch(/^EK2\.[A-Za-z0-9_-]+$/);
      expect(customDriverFromCode(code)).toEqual(d);
    }
  }, 60_000);

  it('valeurs extrêmes et nom accentué de 16 caractères', () => {
    const d = defaultCustomDriver('perso-ffffffff');
    for (const f of INDEXED_FIELDS) d[f] = FIELD_COUNTS[f] - 1;
    d.name = 'Ébène Çà-et-là !';
    expect([...d.name].length).toBe(16);
    d.stats = { speed: 2, acceleration: 5, handling: 4, weight: 1 };
    expect(decodeCustomDriver(encodeCustomDriver(d))).toEqual(d);
  });

  it('rejette CRC faux, version inconnue, mauvaise taille, champ hors bornes', () => {
    const d = randomCustomDriver(seeded(3));
    const bytes = encodeCustomDriver(d);
    const flipped = bytes.slice();
    flipped[10] ^= 0x10;
    expect(decodeCustomDriver(flipped)).toBeNull();
    expect(decodeCustomDriver(bytes.slice(0, CUSTOM_CODE_BYTES - 1))).toBeNull();
    expect(customDriverFromCode('EK1.pas-un-code')).toBeNull();
    expect(customDriverFromCode('')).toBeNull();
    const bad = { ...d, hat: 99 };
    expect(() => encodeCustomDriver(bad)).toThrow();
  });
});

describe('Atelier — versions du code', () => {
  it('anciens codes v1 (vrais codes d’avant la v2) : lus à l’identique, avec ou sans préfixe', () => {
    for (const { code, driver } of v1Codes) {
      expect(customDriverFromCode(code)).toEqual(driver);
      expect(customDriverFromCode(code.slice(4))).toEqual(driver);
      const again = customDriverToCode(driver);
      expect(again).toMatch(/^EK2\./);
      expect(customDriverFromCode(again)).toEqual(driver);
    }
  });
  it('pilotes enregistrés en v1 : tous rechargés, puis réécrits en v2 sans perte', () => {
    const st = new MemStorage();
    st.setItem(CUSTOM_STORAGE_KEY, JSON.stringify({ version: 1, drivers: v1Codes.map((c) => c.code.slice(4)) }));
    const drivers = loadCustomDrivers(st);
    expect(drivers).toEqual(v1Codes.map((c) => c.driver));
    expect(saveCustomDrivers(drivers, st)).toBe(true);
    expect(loadCustomDrivers(st)).toEqual(drivers);
  });
  it('place pour au moins 32 pouvoirs ; version future refusée', () => {
    expect(CUSTOM_SIGNATURE_CAPACITY).toBeGreaterThanOrEqual(32);
    expect(CUSTOM_SIGNATURE_IDS.length).toBeLessThanOrEqual(CUSTOM_SIGNATURE_CAPACITY);
    const bytes = encodeCustomDriver(defaultCustomDriver('perso-0123abcd'));
    bytes[0] = 3;
    bytes[CUSTOM_CODE_BYTES - 1] = crc8(bytes, CUSTOM_CODE_BYTES - 1);
    expect(decodeCustomDriver(bytes)).toBeNull();
  });
});

describe('Atelier — validation et stats', () => {
  it('validation stricte', () => {
    const d = defaultCustomDriver('perso-0123abcd');
    expect(validateCustomDriver(d).ok).toBe(true);
    expect(validateCustomDriver({ ...d, id: 'lepen' }).ok).toBe(false);
    expect(validateCustomDriver({ ...d, chassis: -1 }).ok).toBe(false);
    expect(validateCustomDriver({ ...d, glasses: 1.5 }).ok).toBe(false);
    expect(validateCustomDriver({ ...d, stats: { speed: 5, acceleration: 5, handling: 1, weight: 1 } }).errors).toContain('stats:speedAccel');
    expect(validateCustomDriver({ ...d, stats: { speed: 4, acceleration: 3, handling: 3, weight: 3 } }).errors).toContain('stats:budget');
    expect(validateCustomDriver({ ...d, stats: { speed: 6, acceleration: 1, handling: 4, weight: 1 } }).errors).toContain('stats:range');
    expect(validateCustomDriver(null).ok).toBe(false);
  });

  it('les pilotes du roster sont dans l’enveloppe ; aucune répartition perso ne domine un pilote du roster', () => {
    for (const c of CHARACTERS) expect(checkStats(c.stats), c.id).toBeNull();
    const all = allValidStats();
    expect(all.length).toBeGreaterThan(30);
    for (const s of all) {
      expect(s.speed + s.acceleration + s.handling + s.weight).toBe(CUSTOM_STAT_BUDGET);
      expect(s.speed + s.acceleration).toBeLessThanOrEqual(CUSTOM_SPEED_ACCEL_MAX);
      for (const c of CHARACTERS) expect(dominates(s, c.stats), `${JSON.stringify(s)} > ${c.id}`).toBe(false);
    }
    for (const p of CUSTOM_STAT_PRESETS) expect(checkStats(p.stats)).toBeNull();
    expect(CUSTOM_STAT_PRESETS.map((p) => categoryOf(p.stats))).toEqual(['léger', 'moyen', 'lourd']);
  });

  it('adjustStat reste dans l’enveloppe (budget constant)', () => {
    let s: KartStats = { speed: 3, acceleration: 3, handling: 3, weight: 3 };
    for (let i = 0; i < 6; i++) s = adjustStat(s, 'speed', 1);
    expect(s.speed).toBe(5);
    expect(checkStats(s)).toBeNull();
    for (let i = 0; i < 6; i++) s = adjustStat(s, 'acceleration', 1);
    expect(s.speed + s.acceleration).toBeLessThanOrEqual(CUSTOM_SPEED_ACCEL_MAX);
    expect(checkStats(s)).toBeNull();
    for (let i = 0; i < 6; i++) s = adjustStat(s, 'weight', -1);
    expect(s.weight).toBe(1);
    expect(checkStats(s)).toBeNull();
  });
});

describe('Atelier — nom', () => {
  it('accepte les noms bon enfant, refuse insultes, vraies personnalités et hors alphabet', () => {
    for (const ok of ['Capitaine Quiche', 'Hercule', 'Conrad', 'Technique 2000', 'Député Pistache', 'Mme Rillettes', 'Philippe', 'Zoé-Lou !', 'Chamonix', 'Jolyne', 'Kart Royal']) expect(checkCustomName(ok), ok).toBeNull();
    for (const bad of ['merde', 'Gros Connard', 'C0NNARD', 'p u t a i n', 'con', 'Nazi Kart', 'fuck it']) expect(checkCustomName(bad), bad).toBe('banned');
    expect(checkCustomName('Macron 2')).toBe('reserved');
    for (const n of ['Hollande', 'Super Poutou', 'Boutin', 'Lassalle', 'Cheminade 2', 'Washington', 'Ségolène Royal', 'Sarkozy', 'Super Bayrou', 'Pécresse', 'Hamon', 'Dupont-Aignan', 'Super Tondelier', 'Eva Joly', 'Joly']) expect(checkCustomName(n), n).toBe('reserved');
    expect(checkCustomName('Le Pen Junior')).toBe('reserved');
    expect(checkCustomName('')).toBe('empty');
    expect(checkCustomName('   ')).toBe('empty');
    expect(checkCustomName('Un nom bien trop long')).toBe('tooLong');
    expect(checkCustomName('Kart 🚗')).toBe('charset');
    expect(sanitizeCustomName('  Kart  🚗 du   Nord’s  ')).toBe("Kart du Nord's ");
    expect([...sanitizeCustomName('abcdefghijklmnopqrstuvwxyz')].length).toBe(16);
  });
});

describe('Atelier — sauvegarde', () => {
  it('schéma versionné, entrées invalides ignorées, au plus 4 pilotes', () => {
    const st = new MemStorage();
    const rnd = seeded(11);
    const ds = [0, 1, 2, 3, 4].map(() => randomCustomDriver(rnd));
    expect(saveCustomDrivers(ds, st)).toBe(true);
    const raw = JSON.parse(st.getItem(CUSTOM_STORAGE_KEY) as string) as { version: number; drivers: string[] };
    expect(raw.version).toBe(1);
    expect(raw.drivers.length).toBe(4);
    expect(loadCustomDrivers(st)).toEqual(ds.slice(0, 4));
    raw.drivers.splice(1, 0, 'garbage', 42 as unknown as string);
    st.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(raw));
    expect(loadCustomDrivers(st).length).toBe(4);
    st.setItem(CUSTOM_STORAGE_KEY, '{oops');
    expect(loadCustomDrivers(st)).toEqual([]);
    st.setItem(CUSTOM_STORAGE_KEY, JSON.stringify({ version: 99, drivers: raw.drivers }));
    expect(loadCustomDrivers(st)).toEqual([]);
    expect(loadCustomDrivers(null)).toEqual([]);
  });
});

describe('Atelier — intégration et rendu', () => {
  const rnd = seeded(5);
  const a: CustomDriverData = randomCustomDriver(rnd);
  const b: CustomDriverData = { ...randomCustomDriver(rnd), signature: 2 };

  it('jouable via getCharacter, jamais choisi par les bots, voix générique', () => {
    const defs = registerCustomDrivers([a, b]);
    expect(defs.map((d) => d.id)).toEqual([a.id, b.id]);
    expect(isCustomId(a.id)).toBe(true);
    expect(getCharacter(a.id).name).toBe(a.name);
    expect(getCharacter(a.id).custom).toBe(true);
    expect(getCharacter(b.id).signature.id).toBe(CUSTOM_SIGNATURE_IDS[2]);
    expect(findCharacter(b.id)?.stats).toEqual(b.stats);
    expect(customCharacterList().length).toBe(2);
    expect(CHARACTERS.some((c) => c.custom)).toBe(false);
    expect(pickOpponents(a.id, 7).some((c) => c.custom)).toBe(false);
    expect(VOICE_LINES[a.id]?.overtake.length).toBeGreaterThan(0);
    expect(VOICE_PROFILES[a.id]).toBeDefined();
    // Pilote supprimé : remplacé par un pilote par défaut (fantômes, records), plus de voix.
    registerCustomDrivers([b]);
    expect(findCharacter(a.id)).toBeUndefined();
    expect(getCharacter(a.id).custom).toBeUndefined();
    expect(VOICE_LINES[a.id]).toBeUndefined();
    expect(() => getCharacter('inconnu')).toThrow();
  });

  it('kart perso : même budget de draw calls qu’un pilote du roster, géométrie fusionnée', () => {
    registerCustomDrivers([a, b]);
    const roster = new KartModel(getCharacter('philippe'));
    for (const d of [a, b]) {
      const def = getCharacter(d.id);
      const k = buildCharacterKart(def);
      expect(k.drawCalls).toBe(4);
      let meshes = 0;
      k.root.traverse((o) => {
        if ((o as Mesh).isMesh) meshes++;
      });
      expect(meshes).toBe(8); // kart + corps + tête + visage + 4 roues
      expect(k.triangles).toBeLessThan(6000);
      const m = new KartModel(def);
      expect(m.drawCalls).toBe(roster.drawCalls);
      expect(new KartModel(def, { outline: true }).drawCalls).toBe(new KartModel(getCharacter('philippe'), { outline: true }).drawCalls);
    }
  }, 120_000);

  it('toutes les options se construisent (chaque valeur de chaque champ)', () => {
    const base = defaultCustomDriver('perso-00c0ffee');
    for (const f of INDEXED_FIELDS) {
      for (let v = 0; v < FIELD_COUNTS[f]; v += f === 'decalNumber' ? 33 : 1) {
        const d = { ...base, [f]: v, decal: f === 'decalNumber' ? 1 : f === 'decal' ? v : base.decal };
        registerCustomDrivers([d]);
        const k = buildCharacterKart(getCharacter(d.id));
        expect(k.triangles, `${f}=${v}`).toBeGreaterThan(500);
      }
    }
    const rev = lookRevision(base.id);
    registerCustomDrivers([{ ...base, hat: 3 }]);
    expect(lookRevision(base.id)).toBe(rev + 1);
  }, 300_000);
});
