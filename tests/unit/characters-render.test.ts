import { describe, expect, it } from 'vitest';
import { Mesh, Object3D } from 'three';
import { CHARACTERS } from '../../src/data/characters';
import { ACCESSORY_BUILDERS, buildCharacterKart, KART_ACCESSORY_BUILDERS, buildRosterLineup, DRIVER_SPECS, FACE_SPECS } from '../../src/render/characters';
import { KART_BUILDERS } from '../../src/render/characters/karts';

const IDS = [
  'lepen', 'bardella', 'philippe', 'attal', 'retailleau', 'lisnard', 'melenchon',
  'glucksmann', 'roussel', 'zemmour', 'villepin', 'arthaud', 'riner', 'macron', 'merkel', 'merz',
];
/** Budget kart + pilote (DESIGN §8 révisé pour les visages : ≤ ~4,5 k). */
const TRI_BUDGET = 4500;

function countNonWheelMeshes(root: Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (o instanceof Mesh && o.name !== 'wheel') n++;
  });
  return n;
}

function isDescendant(child: Object3D, ancestor: Object3D): boolean {
  for (let p: Object3D | null = child.parent; p; p = p.parent) if (p === ancestor) return true;
  return false;
}

describe('modèles pilotes + karts (M3.6)', () => {
  it('chaque id du roster a un kart et un pilote dédiés', () => {
    for (const id of IDS) {
      expect(KART_BUILDERS[id], id).toBeTypeOf('function');
      expect(DRIVER_SPECS[id], id).toBeDefined();
      expect(CHARACTERS.find((c) => c.id === id), id).toBeDefined();
    }
  });

  for (const id of IDS) {
    it(`${id} : construit, budget triangles, 4 roues, pilote et tête`, () => {
      const def = CHARACTERS.find((c) => c.id === id);
      if (!def) throw new Error(id);
      const k = buildCharacterKart(def);
      expect(k.triangles).toBeGreaterThan(300);
      expect(k.triangles).toBeLessThanOrEqual(TRI_BUDGET);
      expect(k.wheels).toHaveLength(4);
      expect(k.frontWheels).toHaveLength(2);
      for (const w of k.wheels) expect(isDescendant(w, k.root)).toBe(true);
      expect(isDescendant(k.driver, k.root)).toBe(true);
      expect(isDescendant(k.head, k.driver)).toBe(true);
      // Roues avant = pivots portant un pneu
      for (const f of k.frontWheels) expect(k.wheels.some((w) => w.parent === f)).toBe(true);
      // Draw calls hors roues : kart, corps, tête, visage (+3 contours)
      expect(countNonWheelMeshes(k.root)).toBe(4);
      expect(k.drawCalls).toBe(4);
      const withOutline = buildCharacterKart(def, { outline: true });
      expect(countNonWheelMeshes(withOutline.root)).toBeLessThanOrEqual(7);
      expect(withOutline.drawCalls).toBe(7);
      // Visage peint sous le pivot du regard, lui-même enfant de la tête
      expect(k.headLook.parent).toBe(k.head);
      expect(k.headLook.getObjectByName('driver-face')).toBeDefined();
      expect(k.headLook.getObjectByName('driver-head')).toBeDefined();
      // Tête au-dessus du volant (pilote visible), pas de géométrie dégénérée
      k.root.updateMatrixWorld(true);
      const hp = k.head.getWorldPosition(k.head.position.clone());
      expect(hp.y).toBeGreaterThan(0.9);
      expect(Number.isFinite(k.triangles)).toBe(true);
    });
  }

  it('lineup : 16 karts alignés', () => {
    const g = buildRosterLineup(CHARACTERS.filter((c) => IDS.includes(c.id)));
    expect(g.children).toHaveLength(16);
    const xs = g.children.map((c) => c.position.x);
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThan(xs[i - 1]);
  });

  it('retouches PO : Glucksmann (ondulé, veste marine, rasé), lunettes Zemmour et Arthaud', () => {
    expect(DRIVER_SPECS.glucksmann.hairStyle).toBe('wavy');
    expect(DRIVER_SPECS.glucksmann.suit).toBeDefined();
    expect(DRIVER_SPECS.glucksmann.suit).not.toBe(CHARACTERS.find((c) => c.id === 'glucksmann')?.colors.driver);
    expect(FACE_SPECS.glucksmann.beard).toBeUndefined();
    expect(DRIVER_SPECS.zemmour.glasses).toBeDefined();
    expect(DRIVER_SPECS.arthaud.glasses).toBeDefined();
    // Les lunettes ajoutent de la géométrie à la tête, sans changer les draw calls
    for (const id of ['zemmour', 'arthaud']) {
      const def = CHARACTERS.find((c) => c.id === id);
      if (!def) throw new Error(id);
      const k = buildCharacterKart(def);
      expect(k.drawCalls).toBe(4);
      expect(k.triangles).toBeLessThanOrEqual(TRI_BUDGET);
    }
  });

  it('bertrand retiré : ni kart ni pilote dédiés', () => {
    expect(KART_BUILDERS.bertrand).toBeUndefined();
    expect(DRIVER_SPECS.bertrand).toBeUndefined();
  });

  it('accessoires visuels : bracelet + éolienne (Le Pen), judogi/ceinture/médailles (Riner) ajoutent de la géométrie', () => {
    for (const id of ['lepen', 'riner']) {
      const def = CHARACTERS.find((c) => c.id === id);
      if (!def) throw new Error(id);
      for (const a of def.accessories ?? []) expect(ACCESSORY_BUILDERS[a] ?? KART_ACCESSORY_BUILDERS[a], a).toBeTypeOf('function');
      const withAcc = buildCharacterKart(def).triangles;
      const without = buildCharacterKart({ ...def, accessories: [] }).triangles;
      expect(withAcc).toBeGreaterThan(without);
    }
    expect(CHARACTERS.find((c) => c.id === 'lepen')?.accessories).toContain('bracelet');
  });

  it('éolienne démontée sur le toit de Le Pen : ≤ 300 triangles, fusionnée (draw calls inchangés)', () => {
    const def = CHARACTERS.find((c) => c.id === 'lepen');
    if (!def) throw new Error('lepen');
    expect(def.accessories).toEqual(expect.arrayContaining(['bracelet', 'windTurbineRoof']));
    const withTurbine = buildCharacterKart(def);
    const without = buildCharacterKart({ ...def, accessories: def.accessories?.filter((a) => a !== 'windTurbineRoof') });
    const delta = withTurbine.triangles - without.triangles;
    expect(delta).toBeGreaterThan(50);
    expect(delta).toBeLessThanOrEqual(300);
    expect(withTurbine.drawCalls).toBe(4);
    expect(buildCharacterKart(def, { outline: true }).drawCalls).toBe(7);
    expect(withTurbine.triangles).toBeLessThanOrEqual(TRI_BUDGET);
  });

  it('id inconnu : repli générique sans erreur', () => {
    const base = CHARACTERS[0];
    const k = buildCharacterKart({ ...base, id: 'inconnu', kartShape: 'bizarre' });
    expect(k.wheels).toHaveLength(4);
    expect(k.triangles).toBeLessThanOrEqual(TRI_BUDGET);
  });
});
