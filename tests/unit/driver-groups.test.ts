/** Groupes et ordre alphabétique du choix du pilote (`data/driverGroups.ts`). */
import { describe, expect, it } from 'vitest';
import type { CharacterDef } from '../../src/core/types';
import { CHARACTERS } from '../../src/data/characters';
import { byFamilyName, driverGroup, DRIVER_GROUPS, sortName, type DriverGroup } from '../../src/data/driverGroups';

const ids = (g: DriverGroup): string[] => CHARACTERS.filter((c) => driverGroup(c) === g).map((c) => c.id).sort();

describe('groupes', () => {
  it('chaque pilote a exactement un groupe, connu et non vide', () => {
    for (const c of CHARACTERS) expect(DRIVER_GROUPS, c.id).toContain(driverGroup(c));
    expect(DRIVER_GROUPS.flatMap(ids).sort()).toEqual(CHARACTERS.map((c) => c.id).sort());
    expect(DRIVER_GROUPS.map((g) => ids(g).length)).toEqual([15, 7, 19, 4]);
  });

  it('aucun libellé ne ment : candidats déclarés, présidents français, étrangers', () => {
    for (const c of CHARACTERS) expect(driverGroup(c) === 'candidats', c.id).toBe(/^Déclarée?[ ,]/.test(c.status));
    expect(ids('candidats')).toEqual(expect.arrayContaining(['riner', 'durif']));
    expect(ids('presidents')).toEqual(['chirac', 'degaulle', 'giscard', 'hollande', 'macron', 'mitterrand', 'sarkozy']);
    expect(ids('monde')).toEqual(['merkel', 'merz', 'trump', 'washington']);
    expect(ids('figures')).toEqual(expect.arrayContaining(['bardella', 'coluche', 'jmlepen', 'tondelier']));
  });

  it('un futur invité étranger tombe dans « Invités du monde » ; un président qui se représente est candidat', () => {
    expect(driverGroup({ id: 'nouveau', group: 'invite' })).toBe('monde');
    expect(driverGroup({ id: 'nouveau', group: 'ancien' })).toBe('figures');
    expect(driverGroup({ id: 'hollande', group: 'candidat' })).toBe('candidats');
  });
});

describe('ordre alphabétique', () => {
  it('sans prénom ni particule', () => {
    const of = (id: string): string => sortName((CHARACTERS.find((c) => c.id === id) as CharacterDef).name);
    expect(['degaulle', 'villepin', 'lepen', 'jmlepen', 'giscard', 'coluche', 'dupontaignan'].map(of)).toEqual(['Gaulle', 'Villepin', 'Le Pen', 'Le Pen', 'Giscard d’Estaing', 'Coluche', 'Dupont-Aignan']);
  });

  it('les 45 pilotes, accents ignorés, homonymes par prénom', () => {
    expect([...CHARACTERS].sort(byFamilyName).map((c) => c.id)).toEqual(
      `arthaud attal balladur bardella bayrou besancenot boutin bove cheminade chirac coluche cope dupontaignan durif degaulle giscard glucksmann hamon hollande hue joly laguiller lassalle jmlepen lepen lisnard
       macron melenchon merkel merz mitterrand pecresse philippe poutou retailleau riner roussel royal sarkozy taubira tondelier trump villepin washington zemmour`.split(/\s+/),
    );
  });
});
