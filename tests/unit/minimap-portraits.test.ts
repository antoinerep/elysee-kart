/**
 * Minimap à médaillons : cache des portraits créé une seule fois, aucun canvas créé dans `update`,
 * redessin ≤ 30 Hz, grimace au coup, raccourcis découverts persistés. Faux DOM minimal (canvas 2D factice).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { RaceManager } from '../../src/core/RaceManager';
import type { ShortcutInfo, TrackData } from '../../src/core/types';
import { CHARACTERS } from '../../src/data/characters';

let created = 0;
const drawn: unknown[] = [];
const store = new Map<string, string>();

function fakeCtx(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {
    drawImage: (img: unknown) => {
      drawn.push(img);
    },
  };
  return new Proxy(target, {
    get(t, k: string) {
      if (k in t) return t[k];
      return () => undefined;
    },
    set(t, k: string, v) {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

function fakeCanvas(): HTMLCanvasElement {
  created++;
  const ctx = fakeCtx();
  return {
    width: 0,
    height: 0,
    style: {},
    className: '',
    classList: { toggle: () => true, contains: () => false, add: () => undefined, remove: () => undefined },
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
}

const g = globalThis as Record<string, unknown>;
const saved = { document: g.document, localStorage: g.localStorage };

beforeAll(() => {
  g.document = { createElement: () => fakeCanvas() };
  g.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});
afterAll(() => {
  g.document = saved.document;
  g.localStorage = saved.localStorage;
});

function fakeTrack(): TrackData {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * 60, 0, Math.sin(a) * 40));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  const sc: ShortcutInfo = {
    name: 'Traboule',
    entryT: 0.1,
    exitT: 0.2,
    entry: new THREE.Vector3(50, 0, 10),
    exit: new THREE.Vector3(30, 0, 30),
    path: [new THREE.Vector3(50, 0, 10), new THREE.Vector3(30, 0, 30)],
  };
  const tr = {
    name: 'Fausse piste',
    root: new THREE.Group(),
    centerline: curve,
    roadHalfWidth: 6,
    wallHalfWidth: 10,
    length: curve.getLength(),
    spawn: { position: new THREE.Vector3(60, 0, 0), forward: new THREE.Vector3(0, 0, 1) },
    ramps: [],
    sampleGround: () => null,
    project: () => ({ t: 0, point: new THREE.Vector3(), tangent: new THREE.Vector3(0, 0, 1), lateral: 0 }),
    shortcuts: [sc],
    touchShortcuts: (p: THREE.Vector3) => (p.x === 40 && p.z === 20 ? 0 : -1),
  };
  return tr as unknown as TrackData;
}

function fakeRace(n: number): RaceManager {
  const racers = CHARACTERS.slice(0, n).map((c, id) => ({ id, character: c }));
  return { racers, humanIds: [0] } as unknown as RaceManager;
}

describe('minimap — médaillons des pilotes', () => {
  it('portraits/médaillons construits une seule fois par pilote, aucun canvas créé par frame, ≤ 30 Hz', async () => {
    const { Minimap } = await import('../../src/ui/Minimap');
    const portraits = await import('../../src/ui/minimapPortraits');
    const faces = await import('../../src/render/characters/faces');
    const root = { appendChild: () => undefined, classList: { toggle: () => true } } as unknown as HTMLElement;
    const mm = new Minimap(root);
    mm.setRaceActive(true);
    const track = fakeTrack();
    mm.bind(fakeRace(8), track, { trackId: 'fake', localHumans: 1 });
    const builds = portraits.medalBuilds;
    const portraitsN = faces.facePortraitCacheSize();
    expect(builds).toBe(16); // 8 pilotes × (neutre + grimace)
    expect(portraitsN).toBe(16);
    // Nouvelle course avec les mêmes pilotes : rien n'est reconstruit
    mm.bind(fakeRace(8), track, { trackId: 'fake', localHumans: 1 });
    expect(portraits.medalBuilds).toBe(builds);
    expect(faces.facePortraitCacheSize()).toBe(portraitsN);

    const pos = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i * 3, 0, 0));
    const c0 = created;
    let t = 1000;
    const draws0 = mm.drawCount;
    // 120 frames à 60 Hz = 2 s → au plus 60 redessins (30 Hz)
    for (let f = 0; f < 120; f++) {
      mm.update(pos, 0.3, t);
      t += 1000 / 60;
    }
    const draws = mm.drawCount - draws0;
    expect(draws).toBeGreaterThanOrEqual(55);
    expect(draws).toBeLessThanOrEqual(61);
    expect(created).toBe(c0); // aucune allocation de canvas dans update
    expect(portraits.medalBuilds).toBe(builds);
  });

  it('grimace brève quand un kart est touché', async () => {
    const { Minimap } = await import('../../src/ui/Minimap');
    const root = { appendChild: () => undefined, classList: { toggle: () => true } } as unknown as HTMLElement;
    const mm = new Minimap(root);
    mm.setRaceActive(true);
    mm.bind(fakeRace(2), fakeTrack(), { trackId: 'fake2' });
    const pos = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(5, 0, 0)];
    drawn.length = 0;
    mm.update(pos, 0, 10_000);
    const normal = drawn.slice(-2);
    mm.flashHit(1, 10_000);
    drawn.length = 0;
    mm.update(pos, 0, 10_050);
    const hit = drawn.slice(-2);
    expect(hit[0]).not.toBe(normal[0]); // kart 1 (dessiné en premier) : médaillon « aïe »
    expect(hit[1]).toBe(normal[1]); // joueur inchangé
    drawn.length = 0;
    mm.update(pos, 0, 12_000);
    expect(drawn.slice(-2)[0]).toBe(normal[0]);
  });

  it('raccourci découvert via touchShortcuts : persisté par circuit et redessiné', async () => {
    const { Minimap, SHORTCUTS_STORAGE_KEY } = await import('../../src/ui/Minimap');
    const root = { appendChild: () => undefined, classList: { toggle: () => true } } as unknown as HTMLElement;
    const mm = new Minimap(root);
    mm.setRaceActive(true);
    const track = fakeTrack();
    mm.bind(fakeRace(2), track, { trackId: 'lyon-test' });
    expect(mm.discoveredShortcuts).toEqual([]);
    mm.update([new THREE.Vector3(40, 0, 20), new THREE.Vector3()], 0, 20_000);
    expect(mm.discoveredShortcuts).toEqual(['Traboule']);
    expect(JSON.parse(store.get(SHORTCUTS_STORAGE_KEY)!)).toEqual({ 'lyon-test': ['Traboule'] });
    // Nouvelle minimap (rechargement) : relu depuis le stockage
    const mm2 = new Minimap(root);
    mm2.bind(fakeRace(2), track, { trackId: 'lyon-test' });
    expect(mm2.discoveredShortcuts).toEqual(['Traboule']);
  });
  it('préférence N distincte en écran partagé : un N du solo (persisté) ne masque pas la minimap à 2', async () => {
    const { Minimap, MINIMAP_STORAGE_KEY, MINIMAP_SPLIT_STORAGE_KEY } = await import('../../src/ui/Minimap');
    const root = { appendChild: () => undefined, classList: { toggle: () => true } } as unknown as HTMLElement;
    store.set(MINIMAP_STORAGE_KEY, '0'); // ancien état du PO : N pressé (solo / ancienne minimap à 2)
    store.delete(MINIMAP_SPLIT_STORAGE_KEY);
    const mm = new Minimap(root);
    mm.setRaceActive(true);
    expect(mm.visible).toBe(false); // solo : préférence respectée
    mm.setSplit(true);
    expect(mm.isSplit).toBe(true);
    expect(mm.visible).toBe(true); // 2 joueurs : affichée par défaut
    mm.toggle(); // N à 2 : persisté sous la clé de l'écran partagé seulement
    expect(mm.visible).toBe(false);
    expect(store.get(MINIMAP_SPLIT_STORAGE_KEY)).toBe('0');
    expect(store.get(MINIMAP_STORAGE_KEY)).toBe('0');
    mm.setSplit(false);
    mm.toggle();
    expect(store.get(MINIMAP_STORAGE_KEY)).toBe('1');
    expect(store.get(MINIMAP_SPLIT_STORAGE_KEY)).toBe('0');
    const mm2 = new Minimap(root); // rechargement
    mm2.setRaceActive(true);
    expect(mm2.visible).toBe(true);
    mm2.setSplit(true);
    expect(mm2.visible).toBe(false);
    store.delete(MINIMAP_STORAGE_KEY);
    store.delete(MINIMAP_SPLIT_STORAGE_KEY);
  });
});
