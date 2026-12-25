/** Lot 5 (docs/pilotes-4.md §4, docs/pilotes-5.md) : Vague de paix, Encore candidat !, et Jean-Marie Le Pen jamais tiré au sort. */
import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { CharacterDef, KartInput, RacerState } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { composeRelais, relaisPartner } from '../../src/core/relais';
import { composeTeams } from '../../src/core/teams';
import { CHARACTERS, castOf, drawable, familyName, getCharacter, lastNameOf, pickOpponents } from '../../src/data/characters';
import { GUEST_IDS, shortName } from '../../src/data/newsLines';
import { CUSTOM_SIGNATURE_IDS } from '../../src/custom/options';
import { eventLabel } from '../../src/i18n/labels';
import { truced } from '../../src/items/hazards';
import { createItemSystem } from '../../src/items/ItemSystem';
import * as I from '../../src/items/itemTuning';
import { firstFreeCharacter } from '../../src/net/NetSession';
import { createSnapshot, decodeSnapshot, encodeSnapshot, snapshotBytes } from '../../src/net/protocol';
import { Kart } from '../../src/physics/Kart';
import { FIXED_DT as DT } from '../../src/physics/tuning';
import { pickStars } from '../../src/render/titleStars';
import { makeContext, makeInput, makeRacer, straightTrack } from './aiHelpers';

/** Vrais karts sur une ligne droite : [côté droit (m), avance (m), vitesse (m/s), pilote]. Le kart 0 a le pouvoir. */
function world(at: [number, number, number, string][]) {
  const track = straightTrack();
  const karts = at.map(([side, z, v, id]) => {
    const k = new Kart(track, { stats: getCharacter(id).stats, difficulty: '100cc' });
    k.position.set(-side, 0, 500 + z);
    k.prevPosition.copy(k.position);
    k.yaw = k.prevYaw = 0;
    k.velocity.set(0, 0, v);
    k.speed = v;
    return k;
  });
  const racers: RacerState[] = karts.map((k, i) => ({ ...makeRacer(i, k, at[i][3]), character: getCharacter(at[i][3]) }));
  const ctx = makeContext(track, racers);
  ctx.raceTime = 60;
  const sys = createItemSystem(ctx, { seed: 1 });
  const inputs: KartInput[] = at.map(([, , v]) => ({ ...makeInput(), throttle: v > 0 ? 1 : 0 }));
  const rank = (): void => {
    racers.forEach((r, i) => (r.progress = karts[i].position.z));
    [...racers].sort((a, b) => b.progress - a.progress).forEach((r, i) => (r.rank = i + 1));
  };
  rank();
  const step = (seconds: number, each?: () => void): void => {
    for (let n = Math.round(seconds / DT); n > 0; n--) {
      karts.forEach((k, i) => k.step(DT, inputs[i]));
      rank();
      sys.update(DT, ctx);
      ctx.raceTime += DT;
      each?.();
    }
  };
  const fire = (): void => {
    racers[0].signatureCharge = 1;
    racers[0].input.useSignature = true;
    sys.update(DT, ctx);
    racers[0].input.useSignature = false;
  };
  const hits = (id: number) => ctx.events.filter((e) => e.type === 'hit' && e.targetId === id);
  return { karts, racers, ctx, sys, inputs, step, fire, hits };
}

const JM = 'jmlepen';
const ids = (l: readonly CharacterDef[]): string[] => l.map((c) => c.id);

describe('Vague de paix (Durif)', () => {
  it('retient objets et pouvoirs à moins de 15 m, lui compris, sans rien consommer ; plus loin, tout part', () => {
    const w = world([[0, 0, 0, 'durif'], [0, 14, 0, 'attal'], [0, 17, 0, 'attal']]);
    w.fire();
    w.step(0.1);
    expect([0, 1, 2].map((i) => truced(w.ctx.track, i))).toEqual([true, true, false]);
    for (const r of w.racers) {
      r.item = 'bouclier';
      r.signatureCharge = 1;
      r.input.useItem = r.input.useSignature = true;
    }
    w.step(DT);
    expect(w.racers.map((r) => r.item)).toEqual(['bouclier', 'bouclier', null]);
    expect(w.racers.map((r) => r.signatureCharge)).toEqual([1, 1, 0]);
    // Le joueur retenu est prévenu, dans sa langue ; pas les autres.
    expect(w.ctx.events.filter((e) => e.label === I.SIG_PAIX_BLOCKED).map((e) => e.racerId)).toEqual([0, 1]);
    expect(eventLabel(I.SIG_PAIX_BLOCKED)).toBe(I.SIG_PAIX_BLOCKED);
  });

  it('dure 4 s, puis le même objet et la même jauge servent', () => {
    const w = world([[0, 0, 0, 'durif'], [0, 6, 0, 'attal']]);
    w.fire();
    let held = 0;
    w.step(I.SIG_PAIX_TIME + 0.5, () => (held += truced(w.ctx.track, 1) ? DT : 0));
    expect(held).toBeGreaterThan(I.SIG_PAIX_TIME - 0.05);
    expect(held).toBeLessThanOrEqual(I.SIG_PAIX_TIME + DT);
    Object.assign(w.racers[1], { item: 'bouclier', signatureCharge: 1 });
    w.racers[1].input.useItem = w.racers[1].input.useSignature = true;
    w.step(DT);
    expect([w.racers[1].item, w.racers[1].signatureCharge]).toEqual([null, 0]);
  });

  it('suit Durif : on en sort en s’éloignant ; ce qui est déjà lancé continue', () => {
    const w = world([[0, 0, 0, 'durif'], [0, -8, 0, 'attal']]);
    w.racers[1].item = 'sondageExpress';
    w.racers[1].input.useItem = true;
    w.step(DT);
    w.racers[1].input.useItem = false;
    w.fire();
    w.step(1);
    expect(w.hits(0)).toHaveLength(1);
    expect(truced(w.ctx.track, 1)).toBe(true);
    w.karts[1].position.z -= 12;
    w.step(DT * 2);
    expect(truced(w.ctx.track, 1)).toBe(false);
  });

  it('chez un invité : l’hôte seul dit qui est retenu, même si la distance affichée diffère', () => {
    const host = world([[0, 0, 0, 'durif'], [0, 9, 0, 'attal']]);
    host.fire();
    const guest = world([[0, 0, 0, 'durif'], [0, 9, 0, 'attal']]);
    guest.sys.applyRemote!(host.ctx.events.find((e) => e.type === 'signature')!, 0.1);
    guest.step(DT);
    expect(truced(guest.ctx.track, 1)).toBe(false);
    guest.karts[1].position.z += 8;
    guest.sys.syncTruce!(1, true);
    guest.step(DT * 3);
    expect(truced(guest.ctx.track, 1)).toBe(true);
    guest.sys.syncTruce!(1, false);
    guest.step(DT);
    expect(truced(guest.ctx.track, 1)).toBe(false);
  });

  it('instantané : la trêve voyage avec le kart, à taille égale, sans toucher à la figure', () => {
    const s = createSnapshot(2);
    s.kartCount = 2;
    s.karts[0].trickKind = 3;
    s.karts[0].truce = true;
    s.karts[1].trickKind = 2;
    const buf = new ArrayBuffer(2048);
    const len = encodeSnapshot(buf, s, 0, 0, 0);
    expect(len).toBe(snapshotBytes(2, 0));
    const d = createSnapshot(2);
    expect(decodeSnapshot(buf.slice(0, len), d, 0, 0, 0)).toBe(true);
    expect(d.karts.slice(0, 2).map((k) => [k.trickKind, k.truce])).toEqual([[3, true], [2, false]]);
  });
});

describe('Encore candidat ! (Jean-Marie Le Pen)', () => {
  const V = 24;
  const run = (hit: (k: Kart) => void, seconds: number, power = true, at = 1): { v: number; hitTime: number; w: ReturnType<typeof world> } => {
    const w = world([[0, 0, V, JM], [0, 300, V, 'attal']]);
    if (power) w.fire();
    w.step(at);
    hit(w.karts[0]);
    let hitTime = 0;
    w.step(seconds, () => (hitTime += w.karts[0].disabled || w.karts[0].slowTime > 0 ? DT : 0));
    return { v: w.karts[0].speed, hitTime, w };
  };

  it('culbute, glissade, ralentissement : même durée de coup, puis la vitesse d’avant', () => {
    for (const hit of [(k: Kart) => k.applySpinout(1.2, 0.4), (k: Kart) => k.applySlip(0.8, 0.5), (k: Kart) => k.applySlow(1, 0.5)]) {
      const off = run(hit, 1.6, false);
      const on = run(hit, 1.6);
      expect(on.hitTime).toBeCloseTo(off.hitTime, 5);
      expect(on.v).toBeGreaterThan(V - 1.5);
      expect(on.v).toBeGreaterThan(off.v + 1);
      expect(on.w.ctx.events.filter((e) => e.label === I.SIG_ENCORE_BACK)).toHaveLength(1);
    }
  });

  it('un seul coup compté ; le boost en cours n’est pas rendu', () => {
    const { w } = run((k) => k.applySpinout(1, 0.4), 1.6);
    w.karts[0].applySpinout(1, 0.4);
    w.step(1.4);
    expect(w.karts[0].speed).toBeLessThan(V - 3);
    const b = world([[0, 0, V, JM], [0, 300, V, 'attal']]);
    b.fire();
    b.karts[0].applyBoost(2, 1.35);
    b.step(1);
    expect(b.karts[0].speed).toBeGreaterThan(b.karts[0].vmax * 1.1);
    b.karts[0].applySpinout(1, 0.4);
    let top = 0;
    b.step(1.6, () => (top = b.karts[0].disabled ? 0 : Math.max(top, b.karts[0].speed)));
    expect(top).toBeLessThanOrEqual(b.karts[0].vmax * 1.02);
  });

  it('Motion de Censure : ni effacée ni comptée', () => {
    const { v, w } = run((k) => k.applySlow(2, 0.5, { full: true }), 1);
    expect(v).toBeLessThan(V * 0.75);
    expect(w.ctx.events.some((e) => e.label === I.SIG_ENCORE_BACK)).toBe(false);
  });

  it('aucun coup en 8 s : petit boost, une fois', () => {
    const w = world([[0, 0, V, JM], [0, 300, V, 'attal']]);
    w.fire();
    let boost = 0;
    let first = 0;
    let t = 0;
    w.step(I.SIG_ENCORE_TIME + 2, () => {
      t += DT;
      if (w.karts[0].boosting) {
        first ||= t;
        boost += DT;
      }
    });
    expect(first).toBeCloseTo(I.SIG_ENCORE_TIME, 1);
    expect(boost).toBeCloseTo(I.SIG_ENCORE_BOOST_TIME, 1);
  });
});

describe('Jean-Marie Le Pen : jamais tiré au sort', () => {
  it('hors du tirage : bots, démo, Grand Prix, en ligne, écran titre, remplaçants, pouvoir de l’Atelier', () => {
    expect(CHARACTERS.filter((c) => !drawable(c)).map((c) => c.id)).toEqual([JM]);
    for (let s = 0; s < 3000; s++) expect(ids(pickOpponents(['philippe'], 7, s))).not.toContain(JM);
    // Même en demandant tout le monde, avec ou sans graine.
    for (const seed of [undefined, 1, 42]) {
      const all = ids(pickOpponents([], 99, seed));
      expect(all).toHaveLength(CHARACTERS.length - 1);
      expect(all).not.toContain(JM);
    }
    for (let k = 0; k < 400; k++) expect(ids(pickStars(undefined, CHARACTERS, () => (k + 0.5) / 400))).not.toContain(JM);
    expect(firstFreeCharacter('philippe', new Set(ids(CHARACTERS).filter((id) => id !== JM)))).toBe('philippe');
    expect(CUSTOM_SIGNATURE_IDS).not.toContain(JM);
  });

  it('Coalitions : jamais parmi les bots, même quand il est choisi par un joueur ailleurs', () => {
    for (let s = 0; s < 2000; s++) {
      const h = getCharacter(['philippe', 'lepen', 'melenchon', 'durif'][s % 4]);
      const l = composeTeams([h], ['auto'], s);
      expect(l.bots).toHaveLength(7);
      expect(ids(l.bots)).not.toContain(JM);
    }
    const mine = composeTeams([getCharacter(JM)], ['auto'], 3);
    expect(mine.teams[0]).toBe('droite');
    expect(ids(mine.bots)).not.toContain(JM);
  });

  it('Relais : aucun duo de bots avec lui ni Durif ; tous deux jouables avec n’importe qui', () => {
    for (let s = 0; s < 2000; s++) {
      const crews = composeRelais(getCharacter('philippe'), getCharacter('macron'), s);
      const bots = crews.slice(1).flatMap((c) => ids(c.drivers));
      expect(bots).toHaveLength(14);
      expect(bots).not.toContain(JM);
      expect(bots).not.toContain('durif');
    }
    for (const [a, b] of [[JM, 'durif'], ['lepen', JM], ['durif', 'macron']]) {
      const crews = composeRelais(getCharacter(a), getCharacter(b), 7);
      expect([crews.length, crews[0].duo, ids(crews[0].drivers)]).toEqual([8, null, [a, b]]);
    }
    for (const c of CHARACTERS) expect(relaisPartner(c, undefined).id).not.toBe(JM);
  });

  it('vraies courses, tous modes : absent sauf s’il est choisi', () => {
    const grid = (o: Partial<ConstructorParameters<typeof RaceManager>[2]>): string[] => {
      const race = new RaceManager(new Scene(), straightTrack(), { playerCharacterId: 'philippe', difficulty: '150cc', skipCountdown: true, ...o });
      const out = race.racers.flatMap((r) => (r.relais ? ids(r.relais.drivers) : [r.character.id]));
      race.dispose();
      return out;
    };
    for (let seed = 0; seed < 12; seed++) {
      for (const o of [{}, { coPlayerCharacterIds: ['macron'] }, { teams: ['auto' as const] }, { relais: { partnerId: 'macron' } }]) expect(grid({ seed, ...o })).not.toContain(JM);
      for (const o of [{}, { teams: ['auto' as const] }, { relais: { partnerId: 'durif' } }]) expect(grid({ seed, playerCharacterId: JM, ...o }).filter((id) => id === JM)).toHaveLength(1);
    }
  });
});

describe('noms et familles', () => {
  it('Jean-Marie et Marine Le Pen ne se confondent nulle part', () => {
    const [jm, m] = [getCharacter(JM), getCharacter('lepen')];
    for (const f of [familyName, shortName, (c: CharacterDef) => lastNameOf(c.name)]) expect([f(jm), f(m)]).toEqual(['J.-M. Le Pen', 'Le Pen']);
    // Les autres noms affichés en course ne changent pas.
    expect(lastNameOf('Dominique de Villepin')).toBe('de Villepin');
    expect(lastNameOf('Zoé')).toBe('Zoé');
    const all = CHARACTERS.map((c) => lastNameOf(c.name));
    expect(new Set(all).size).toBe(CHARACTERS.length);
  });

  it('deux onglets : 25 principaux (tous les candidats 2027 et dix figures), 14 bonus', () => {
    for (const c of CHARACTERS) expect(['main', 'bonus'], c.id).toContain(c.cast);
    const main = CHARACTERS.filter((c) => castOf(c) === 'main');
    expect(main).toHaveLength(25);
    expect(CHARACTERS.filter((c) => c.group === 'candidat' && c.cast !== 'main')).toEqual([]);
    expect(main.filter((c) => c.group !== 'candidat').map((c) => c.id).sort()).toEqual(['bardella', 'bayrou', 'besancenot', 'hollande', 'laguiller', 'macron', 'royal', 'sarkozy', 'taubira', 'trump']);
    expect(castOf(getCharacter(JM))).toBe('bonus');
    expect(castOf({ ...getCharacter('macron'), custom: true })).toBe('bonus'); // pilote de l'Atelier
  });

  it('Durif parmi les candidats de 2027, Jean-Marie Le Pen parmi les anciens', () => {
    expect([getCharacter('durif').group, getCharacter(JM).group]).toEqual(['candidat', 'ancien']);
    expect([GUEST_IDS.includes('durif'), GUEST_IDS.includes(JM)]).toEqual([false, true]);
  });
});
