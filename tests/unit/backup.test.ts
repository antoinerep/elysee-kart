/** Sauvegarde du joueur (src/backup, DESIGN.md § 8.6) : aller-retour, fusion, données abîmées ou fabriquées, clés exclues. */
import { describe, expect, it } from 'vitest';
import { BACKUP_FORMAT, BACKUP_MAX_CHARS, EXCLUDED_KEYS, NAME_KEYS, SETTING_KEYS, backupToText, collectBackup, crc32, parseBackup, type BackupData } from '../../src/backup/format';
import { applyMerge, planMerge, restore } from '../../src/backup/merge';
import { BACKUP_MAX_CODE_CHARS, backupToCode, readBackup } from '../../src/backup/transfer';
import { CONJ_STORAGE_KEY } from '../../src/conjugaison/store';
import { defaultCustomDriver } from '../../src/custom/model';
import { CUSTOM_STORAGE_KEY, loadCustomDrivers, saveCustomDrivers } from '../../src/custom/store';
import { decodeGhost, encodeGhostBytes, bytesToBase64, toBase64Url, type GhostData } from '../../src/ghost/GhostData';
import { GHOSTS_STORAGE_KEY, GhostStore } from '../../src/ghost/GhostStore';
import { GP_STORAGE_KEY, GpStore } from '../../src/grandprix/GpStore';
import { CUSTOM_MAX_DRIVERS } from '../../src/physics/tuning';
import { RECORDS_STORAGE_KEY, RecordBook } from '../../src/records/Records';
import { STATS_STORAGE_KEY, StatsBook } from '../../src/stats/Stats';

class MemStorage {
  readonly m = new Map<string, string>();
  quota = Infinity;
  getItem(k: string): string | null {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    let n = v.length;
    for (const [o, x] of this.m) if (o !== k) n += x.length;
    if (n > this.quota) throw new Error('QuotaExceededError');
    this.m.set(k, v);
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
  dump(): Record<string, string> {
    return Object.fromEntries([...this.m].sort());
  }
}

const DAY = Date.UTC(2026, 11, 24);
const RACE = { characterId: 'macron', trackId: 'lyon:night', place: 1, coins: 12, tricks: 3, falls: 1, glide: 2.5 };

function ghost(time = 40, yaw = 0): GhostData {
  const n = 60;
  const f = (v: number): Float32Array => new Float32Array(n).fill(v);
  return { kind: 'lap', trackId: 'lyon', characterId: 'macron', time, laps: 1, rate: 30, t0: 0, date: DAY, splits: Float32Array.from([time]), count: n, x: f(3), y: f(1), z: f(2), yaw: f(yaw), ux: f(0), uz: f(0), dvy: f(0), flags: new Uint8Array(n), trick: new Uint8Array(n) };
}

/** Un joueur qui a tout : chaque contenu emporté, et chaque clé exclue. */
function player(): MemStorage {
  const s = new MemStorage();
  const r = new RecordBook(s);
  r.submit('lyon', '150cc', 'lap', 0, 41.5, 'macron', DAY);
  r.submit('lyon', '150cc', 'lap', 0, 43, 'attal', DAY, true, true);
  r.submit('lyon:mirror', 'elysee', 'total', 3, 130, 'riner', DAY, true, true);
  new GpStore(s).submit('france', '100cc', { rank: 2, points: 30, characterId: 'attal', date: DAY });
  saveCustomDrivers([{ ...defaultCustomDriver('perso-0000000a'), name: 'Zoé' }], s);
  new GhostStore(s).submit(ghost());
  new StatsBook(s).add(RACE);
  s.setItem(CONJ_STORAGE_KEY, JSON.stringify({ level: 'cm1', difficulty: '50cc', laps: 1, read: true, seen: true, records: { cm1: { pct: 80, streak: 6 } } }));
  s.setItem(NAME_KEYS.p1, 'Zoé');
  s.setItem('elysee-kart.lang', 'de');
  s.setItem('elysee-kart.laps', '5');
  s.setItem('elysee-kart.audio', JSON.stringify({ v: 2, muted: true, music: 0.4, sfx: 1, engine: 0.2, voice: 1 }));
  for (const k of EXCLUDED_KEYS) s.setItem(k, `SECRET-${k}`);
  return s;
}

/** Fichier fabriqué, somme de contrôle juste. */
const forge = (data: unknown, over: object = {}): string => JSON.stringify({ format: BACKUP_FORMAT, version: 1, createdAt: DAY, sum: crc32(JSON.stringify(data)), data, ...over });
const parsed = (text: string): BackupData => {
  const r = parseBackup(text);
  if (!r.ok) throw new Error(r.error);
  return r.data;
};
const errorOf = (text: string): string => {
  const r = parseBackup(text);
  return r.ok ? 'ok' : r.error;
};

describe('aller-retour', () => {
  it('fichier importé sur un appareil neuf : tout arrive, à l’identique', () => {
    const a = player();
    const b = new MemStorage();
    const plan = planMerge(b, parsed(backupToText(collectBackup(a, true), DAY)), true);
    expect(plan.summary).toEqual({ records: { total: 3, better: 3 }, cups: { total: 1, better: 1 }, drivers: { total: 1, added: 1, noRoom: 0 }, ghosts: { total: 1, better: 1 }, stats: { total: 1, better: 1 }, hasSettings: true });
    expect(applyMerge(b, plan).ok).toBe(true);
    expect(new RecordBook(b).snapshot()).toEqual(new RecordBook(a).snapshot());
    expect(new RecordBook(b).top('lyon', '150cc', 'lap').map((e) => e.assisted)).toEqual([undefined, true]);
    expect(new GpStore(b).best('france', '100cc')).toEqual(new GpStore(a).best('france', '100cc'));
    expect(new GpStore(b).completed).toEqual(['france']);
    expect(loadCustomDrivers(b)).toEqual(loadCustomDrivers(a));
    expect(new GhostStore(b).get('lyon', 'lap')?.time).toBe(40);
    expect(b.getItem(STATS_STORAGE_KEY)).toBe(a.getItem(STATS_STORAGE_KEY));
    for (const k of [NAME_KEYS.p1, 'elysee-kart.lang', 'elysee-kart.laps', 'elysee-kart.audio']) expect(b.getItem(k), k).toBe(a.getItem(k));
    expect(JSON.parse(b.getItem(CONJ_STORAGE_KEY)!)).toEqual({ level: 'cm1', difficulty: '50cc', laps: 1, read: true, records: { cm1: { pct: 80, streak: 6 } } });
  });

  it('code : sans fantômes, malgré les espaces ajoutés par une messagerie, court même bien rempli', async () => {
    const a = player();
    const code = (await backupToCode(collectBackup(a, true), DAY))!;
    const r = await readBackup(` ${code.replace(/(.{60})/g, '$1\n')} `);
    expect(r).toEqual({ ok: true, createdAt: DAY, data: collectBackup(a, false) });
    const book = new RecordBook(a);
    for (const c of ['lille', 'paris', 'rome', 'berlin', 'londres', 'venise', 'marseille', 'monistrol'])
      for (const d of ['50cc', '150cc']) for (let i = 0; i < 5; i++) book.submit(c, d, 'lap', 0, 40 + Math.sin(c.length * 7 + i) * 9, 'macron', DAY - i * 98_765_432);
    expect((await backupToCode(collectBackup(a, false)))!.length).toBeLessThan(BACKUP_MAX_CODE_CHARS);
  });

  it('trop de temps pour un code : il n’est pas proposé', async () => {
    const s = new MemStorage();
    const book = new RecordBook(s);
    let seed = 1;
    for (let c = 0; c < 200; c++) for (let i = 0; i < 5; i++) book.submit(`ville-${c}`, '150cc', 'lap', 0, 40 + ((seed = (seed * 16807) % 2147483647) % 1e6) / 1e5, 'macron', DAY - (seed % 1e10));
    expect(await backupToCode(collectBackup(s, false))).toBeNull();
  });
});

describe('fusion', () => {
  it('le meilleur record l’emporte, l’autre reste au tableau, « assisté » est gardé, réimporter ne change rien', () => {
    const a = player();
    const b = new MemStorage();
    const book = new RecordBook(b);
    book.submit('lyon', '150cc', 'lap', 0, 42, 'riner', DAY + 5);
    book.submit('lyon:mirror', 'elysee', 'total', 3, 120, 'riner', DAY + 5);
    book.submit('rome', '50cc', 'lap', 0, 50, 'riner', DAY + 5);
    new GpStore(b).submit('france', '100cc', { rank: 1, points: 40, characterId: 'riner', date: DAY });
    const data = parsed(backupToText(collectBackup(a, true)));
    const plan = planMerge(b, data, false);
    expect(plan.summary.records).toEqual({ total: 3, better: 2 }); // Lyon et Conjugaison ; pas Lyon en miroir
    expect(plan.summary.cups).toEqual({ total: 1, better: 0 });
    applyMerge(b, plan);
    const after = new RecordBook(b);
    expect(after.top('lyon', '150cc', 'lap').map((e) => [e.time, !!e.assisted])).toEqual([[41.5, false], [42, false], [43, true]]);
    expect(after.top('lyon:mirror', 'elysee', 'total', 3).map((e) => [e.time, !!e.assisted])).toEqual([[120, false], [130, true]]);
    expect(after.bestLap('rome', '50cc')?.time).toBe(50);
    expect(new GpStore(b).best('france', '100cc')?.rank).toBe(1);
    const again = planMerge(b, data, false);
    expect([again.writes.size, again.ghosts]).toEqual([0, null]);
  });

  it('palmarès : le plus grand de chaque nombre, sans addition ; réimporter ne change rien', () => {
    const b = new MemStorage();
    const mine = new StatsBook(b);
    for (const place of [1, 1, 5]) mine.add({ ...RACE, characterId: 'riner', trackId: 'rome', place, coins: 2, glide: 0 });
    const data = parsed(backupToText(collectBackup(player(), true)));
    applyMerge(b, planMerge(b, data, false));
    mine.load();
    expect(mine.data).toEqual({ races: 3, wins: 2, podiums: 2, streak: 0, best: 2, coins: 12, tricks: 9, falls: 3, glide: 2.5, drivers: { riner: 3, macron: 1 }, tracks: { rome: 3, 'lyon:night': 1 } });
    const again = planMerge(b, data, false);
    expect([again.writes.size, again.summary.stats]).toEqual([0, { total: 1, better: 0 }]);
  });

  it('un meilleur fantôme d’ici n’est pas remplacé', () => {
    const b = new MemStorage();
    new GhostStore(b).submit(ghost(39));
    expect(planMerge(b, parsed(backupToText(collectBackup(player(), true))), false).ghosts).toBeNull();
  });

  it('pilotes : ni doublon ni écrasement, et l’Atelier plein est signalé', () => {
    const b = new MemStorage();
    const mine = { ...defaultCustomDriver('perso-0000000a'), name: 'Léo' }; // même identifiant, autre pilote
    const zoe = { ...defaultCustomDriver('perso-0000000a'), name: 'Zoé' };
    saveCustomDrivers([mine], b);
    applyMerge(b, planMerge(b, parsed(backupToText(collectBackup(player(), false))), false));
    const l = loadCustomDrivers(b);
    expect(l.map((d) => d.name)).toEqual(['Léo', 'Zoé']);
    expect(l[0].id).toBe('perso-0000000a');
    expect(l[1].id).not.toBe(l[0].id);
    const c = new MemStorage();
    saveCustomDrivers(Array.from({ length: CUSTOM_MAX_DRIVERS }, (_, i) => ({ ...defaultCustomDriver(`perso-1000000${i}`), name: `Pilote ${i}` })), c);
    const full = planMerge(c, parsed(backupToText(collectBackup(player(), false))), false);
    expect(full.summary.drivers).toEqual({ total: 1, added: 0, noRoom: 1 });
    expect(full.writes.has(CUSTOM_STORAGE_KEY)).toBe(false);
    saveCustomDrivers([{ ...zoe, id: 'perso-0000000b' }], c);
    expect(planMerge(c, parsed(backupToText(collectBackup(player(), false))), false).summary.drivers.added).toBe(0);
  });

  it('réglages, langue et pseudo d’ici gardés sans accord ; pseudo repris s’il n’y en a pas', () => {
    const data = parsed(backupToText(collectBackup(player(), true)));
    const b = new MemStorage();
    b.setItem(NAME_KEYS.p1, 'Tom');
    b.setItem('elysee-kart.lang', 'fr');
    b.setItem(CONJ_STORAGE_KEY, JSON.stringify({ level: 'ce2', seen: true, records: { ce2: { pct: 50, streak: 2 } } }));
    applyMerge(b, planMerge(b, data, false));
    expect([b.getItem(NAME_KEYS.p1), b.getItem('elysee-kart.lang'), b.getItem('elysee-kart.audio')]).toEqual(['Tom', 'fr', null]);
    expect(JSON.parse(b.getItem(CONJ_STORAGE_KEY)!)).toEqual({ level: 'ce2', seen: true, records: { ce2: { pct: 50, streak: 2 }, cm1: { pct: 80, streak: 6 } } });
    applyMerge(b, planMerge(b, data, true));
    expect([b.getItem(NAME_KEYS.p1), b.getItem('elysee-kart.lang')]).toEqual(['Zoé', 'de']);
    expect(JSON.parse(b.getItem(CONJ_STORAGE_KEY)!)).toMatchObject({ level: 'cm1', seen: true });
    const c = new MemStorage();
    c.setItem(NAME_KEYS.p1, 'Député·e n°12'); // donné d'office
    applyMerge(c, planMerge(c, data, false));
    expect(c.getItem(NAME_KEYS.p1)).toBe('Zoé');
  });

  it('annulation : retour exact à l’état d’avant ; coupe en cours conservée par l’import', () => {
    const b = new MemStorage();
    b.setItem(GP_STORAGE_KEY, JSON.stringify({ version: 1, best: {}, completed: [], resume: { ici: 1 } }));
    b.setItem('elysee-kart.lang', 'fr');
    const before = b.dump();
    const r = applyMerge(b, planMerge(b, parsed(backupToText(collectBackup(player(), true))), true));
    expect(JSON.parse(b.getItem(GP_STORAGE_KEY)!).resume).toEqual({ ici: 1 });
    expect(b.dump()).not.toEqual(before);
    if (r.ok) restore(b, r.before);
    expect(b.dump()).toEqual(before);
  });

  it('stockage plein : rien ne change ; s’il ne manque de place que pour les fantômes, le reste passe', () => {
    const data = parsed(backupToText(collectBackup(player(), true)));
    const b = new MemStorage();
    b.setItem('elysee-kart.lang', 'fr');
    const before = b.dump();
    const plan = planMerge(b, data, true);
    b.quota = 300;
    expect(applyMerge(b, plan)).toEqual({ ok: false });
    expect(b.dump()).toEqual(before);
    b.quota = [...plan.writes.values()].reduce((n, v) => n + v.length, 10);
    expect(applyMerge(b, plan)).toMatchObject({ ok: true, ghostsSkipped: true });
    expect(b.getItem(RECORDS_STORAGE_KEY)).not.toBeNull();
    expect(b.getItem(GHOSTS_STORAGE_KEY)).toBeNull();
  });
});

describe('données non fiables', () => {
  const good = (): BackupData => collectBackup(player(), true);
  const withRecord = (e: object, key = 'lyon|150cc|lap'): string => forge({ records: { [key]: [{ time: 40, characterId: 'macron', date: DAY, ...e }] } });

  it('fichier abîmé, étranger, vide, trop gros, ou d’une version future', async () => {
    const text = backupToText(good(), DAY);
    expect(errorOf(text)).toBe('ok');
    expect(errorOf(text.slice(0, -40))).toBe('damaged');
    expect(errorOf(text.replace('41.5', '11.5'))).toBe('damaged');
    for (const x of ['', 'bonjour', '[]', 'null', '{"a":1}']) expect(errorOf(x), x).toBe('format');
    expect(errorOf(forge({}))).toBe('empty');
    expect(errorOf(forge(good(), { version: 2 }))).toBe('version');
    expect(errorOf(forge(good(), { createdAt: 'hier' }))).toBe('invalid');
    expect(errorOf(' '.repeat(BACKUP_MAX_CHARS + 1))).toBe('size');
    const code = (await backupToCode(good()))!;
    expect(await readBackup(code.slice(0, -20))).toEqual({ ok: false, error: 'damaged' });
    expect(await readBackup('EKS2.zabc')).toEqual({ ok: false, error: 'version' });
    expect(await readBackup(`EKS1.r${'A'.repeat(300_000)}`)).toEqual({ ok: false, error: 'size' });
  });

  it('code minuscule qui se décompresse en un contenu énorme : arrêté', async () => {
    const stream = new Blob([new Uint8Array(BACKUP_MAX_CHARS * 4)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const z = new Uint8Array(await new Response(stream).arrayBuffer());
    expect(await readBackup(`EKS1.z${toBase64Url(z)}`)).toEqual({ ok: false, error: 'damaged' });
  });

  it('une seule valeur impossible fait refuser le fichier entier', () => {
    expect(errorOf(withRecord({}))).toBe('ok');
    const html = '<img src=x onerror=alert(1)>';
    const bad: Record<string, string> = {
      'temps nul': withRecord({ time: 0 }),
      'temps négatif': withRecord({ time: -4 }),
      'temps texte': withRecord({ time: '40' }),
      'temps éclair': withRecord({ time: 0.001 }),
      'date absurde': withRecord({ date: 1e20 }),
      'assisté texte': withRecord({ assisted: 'non' }),
      'pilote HTML': withRecord({ characterId: html }),
      'circuit HTML': withRecord({}, `${html}|150cc|lap`),
      'tours HTML': withRecord({}, `lyon|150cc|total|${html}`),
      'six temps': forge({ records: { 'lyon|150cc|lap': Array(6).fill({ time: 40, characterId: 'macron', date: DAY }) } }),
      'trop de circuits': forge({ records: Object.fromEntries(Array.from({ length: 3001 }, (_, i) => [`c${i}|150cc|lap`, [{ time: 40, characterId: 'macron', date: DAY }]])) }),
      'records en liste': forge({ records: [] }),
      proto: `{"format":"${BACKUP_FORMAT}","version":1,"createdAt":${DAY},"sum":${crc32('{"records":{"__proto__":[]}}')},"data":{"records":{"__proto__":[]}}}`,
      'place 9': forge({ cups: { best: { 'france|100cc': { rank: 9, points: 1, characterId: 'macron', date: DAY } } } }),
      'coupe HTML': forge({ cups: { completed: [html] } }),
      'pilote illisible': forge({ drivers: ['AAAA'] }),
      'niveau à 101 %': forge({ conjugaison: { cm1: { pct: 101, streak: 1 } } }),
      'pseudo HTML': forge({ names: { p1: '<b>Zoé' } }),
      'pseudo long': forge({ names: { p1: 'Z'.repeat(25) } }),
      'pseudo inversé': forge({ names: { p1: 'Zo\u202eé' } }),
      'palmarès : plus de victoires que de courses': forge({ stats: { ...good().stats, wins: 9 } }),
      'palmarès : pilote HTML': forge({ stats: { ...good().stats, drivers: { [html]: 1 } } }),
      'palmarès : nombre énorme': forge({ stats: { ...good().stats, coins: 1e12 } }),
      'réglage HTML': forge({ settings: { 'elysee-kart.laps': html } }),
      'touche HTML': forge({ settings: { 'elysee-kart.keys.v1': JSON.stringify({ p1: { left: [html] } }) } }),
      'réglage énorme': forge({ settings: { 'elysee-kart.variants': JSON.stringify(Object.fromEntries(Array.from({ length: 900 }, (_, i) => [`c${i}`, 'a']))) } }),
      'fantôme illisible': forge({ ghosts: { 'lyon|lap': { time: 40, characterId: 'macron', date: DAY, data: 'R0E=' } } }),
      'fantôme d’un autre circuit': forge({ ghosts: { 'rome|lap': good().ghosts!['lyon|lap'] } }),
      'fantôme au temps truqué': forge({ ghosts: { 'lyon|lap': { ...good().ghosts!['lyon|lap'], time: 10 } } }),
    };
    for (const [what, text] of Object.entries(bad)) expect(errorOf(text), what).toBe('invalid');
  });

  it('fantôme au cap démesuré : refusé sans bloquer la page', () => {
    expect(decodeGhost(bytesToBase64(encodeGhostBytes(ghost(40, 1e9))))).toBeNull();
    expect(decodeGhost(bytesToBase64(encodeGhostBytes(ghost(40, 300))))).not.toBeNull();
  });
});

describe('clés exclues', () => {
  it('jamais dans l’export, ni écrites par un fichier fabriqué', () => {
    const text = backupToText(collectBackup(player(), true));
    expect(text).not.toContain('SECRET');
    for (const k of EXCLUDED_KEYS) expect(text, k).not.toContain(k);
    const data = parsed(forge({ settings: { ...Object.fromEntries(EXCLUDED_KEYS.map((k) => [k, 'granted'])), 'elysee-kart.laps': '5' }, 'elysee-kart.admin.v1': 'x' }));
    const b = new MemStorage();
    applyMerge(b, planMerge(b, data, true));
    expect(b.dump()).toEqual({ 'elysee-kart.laps': '5' });
  });

  it('toute clé de stockage du jeu est classée : emportée ou exclue', () => {
    const known = new Set([...SETTING_KEYS, ...EXCLUDED_KEYS, ...Object.values(NAME_KEYS), RECORDS_STORAGE_KEY, GP_STORAGE_KEY, CUSTOM_STORAGE_KEY, GHOSTS_STORAGE_KEY, STATS_STORAGE_KEY]);
    const found = new Set<string>();
    const sources = import.meta.glob<string>('../../src/**/*.ts', { query: '?raw', import: 'default', eager: true });
    for (const [f, text] of Object.entries(sources)) {
      if (f.includes('/src/backup/')) continue;
      for (const m of text.matchAll(/(?:const|readonly) \w*KEY\w* = '(elysee-kart\.[\w.-]+)'/g)) found.add(m[1]);
    }
    expect(found.size).toBeGreaterThan(35);
    expect([...found].filter((k) => !known.has(k))).toEqual([]);
    expect([...known].filter((k) => !found.has(k))).toEqual([]);
  });
});
