import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import type { KartInput } from '../../src/core/types';
import { RaceManager } from '../../src/core/RaceManager';
import { CHARACTERS, DEFAULT_ROSTER_IDS, bubbleLines, familyName, getCharacter, pickOpponents } from '../../src/data/characters';
import * as T from '../../src/physics/tuning';
import { BOT_PACK_LEVELS } from '../../src/ai/aiTuning';
import { ringTrack } from './helpers/ringTrack';

const IDLE: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false };

function steps(race: RaceManager, seconds: number, inp: KartInput = IDLE): void {
  const n = Math.round(seconds / T.FIXED_DT);
  for (let i = 0; i < n; i++) race.step(T.FIXED_DT, inp);
}

describe('Roster', () => {
  it('44 pilotes, ids attendus, total de stats = 12, tous jouables', () => {
    expect(CHARACTERS.length).toBe(44);
    const ids = CHARACTERS.map((c) => c.id).sort();
    expect(ids).toEqual(
      ['arthaud', 'attal', 'bardella', 'glucksmann', 'lepen', 'lisnard', 'macron', 'melenchon', 'merkel', 'merz', 'philippe', 'retailleau', 'riner', 'roussel', 'villepin', 'zemmour', 'hollande', 'poutou', 'boutin', 'lassalle', 'cheminade', 'washington', 'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'dupontaignan', 'tondelier', 'joly', 'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'durif', 'jmlepen', 'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand'].sort(),
    );
    for (const c of CHARACTERS) {
      const s = c.stats;
      expect(s.speed + s.acceleration + s.handling + s.weight, c.id).toBe(12);
      expect(c.unlocked).toBe(true);
    }
    expect(DEFAULT_ROSTER_IDS.length).toBe(8);
  });

  // Rouge tant que les six du lot 6 portent un pouvoir provisoire (`PROVISIONAL_SIGNATURE`) : garde-fou avant publication.
  it('chaque pilote a son propre pouvoir', () => {
    for (const c of CHARACTERS) expect(c.signature.id).toBe(c.id);
  });

  it('familles : aucun invité présenté comme candidat, nom de famille lisible', () => {
    for (const c of CHARACTERS) {
      expect(c.group, c.id).toBeDefined();
      expect(c.group === 'candidat', c.id).toBe(/^(Déclaré|Pressenti)/.test(c.status));
    }
    expect(CHARACTERS.filter((c) => c.group === 'invite').map((c) => c.id)).toEqual(['macron', 'merkel', 'merz', 'washington']);
    expect(CHARACTERS.filter((c) => c.group === 'ancien').map((c) => c.id)).toEqual(['bardella', 'hollande', 'poutou', 'boutin', 'cheminade', 'royal', 'sarkozy', 'bayrou', 'pecresse', 'hamon', 'tondelier', 'joly', 'bove', 'besancenot', 'laguiller', 'cope', 'hue', 'taubira', 'jmlepen', 'coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand']);
    // Candidats déclarés en 2027 malgré leurs campagnes passées (docs/pilotes-4.md §9.2).
    for (const id of ['lassalle', 'dupontaignan']) expect(getCharacter(id).group, id).toBe('candidat');
    for (const c of CHARACTERS) if (c.group === 'ancien') expect(c.status, c.id).not.toMatch(/2027/);
    expect(['lepen', 'villepin', 'melenchon', 'riner'].map((id) => familyName(getCharacter(id)))).toEqual(['Le Pen', 'Villepin', 'Mélenchon', 'Riner']);
    expect(['coluche', 'balladur', 'degaulle', 'chirac', 'giscard', 'mitterrand'].map((id) => familyName(getCharacter(id)))).toEqual(['Coluche', 'Balladur', 'de Gaulle', 'Chirac', 'Giscard', 'Mitterrand']);
    expect(familyName(getCharacter('dupontaignan'))).toBe('D.-Aignan'); // le nom entier est coupé dans le salon en ligne
  });

  it('adversaires tirés au sort : reproductibles, sans doublon, variés, tous les pilotes débloqués y passent, sauf Jean-Marie Le Pen', () => {
    const ids = (seed: number, out: string | string[] = 'philippe', n = 7): string[] => pickOpponents(out, n, seed).map((c) => c.id);
    const seen = new Set<string>();
    const lists = new Set<string>();
    for (let s = 0; s < 200; s++) {
      const o = ids(s);
      expect(new Set(o).size).toBe(7);
      expect(o).not.toContain('philippe');
      expect(ids(s)).toEqual(o);
      o.forEach((id) => seen.add(id));
      lists.add(o.join());
    }
    expect([...seen].sort()).toEqual(CHARACTERS.filter((c) => c.unlocked && c.id !== 'philippe' && c.id !== 'jmlepen').map((c) => c.id).sort());
    expect(lists.size).toBeGreaterThan(190);
    // En ligne : chaque poste met ses joueurs en tête, la liste des bots reste la même.
    for (let s = 0; s < 50; s++) expect(ids(s, ['attal', 'merkel', 'lepen'], 5)).toEqual(ids(s, ['lepen', 'attal', 'merkel'], 5));
  });

  it('course avec graine : mêmes bots quel que soit l’ordre des humains, sans doublon avec eux', () => {
    const bots = (p: string, co: string[], seed: number): string[] => {
      const rm = new RaceManager(new Scene(), ringTrack(), { playerCharacterId: p, coPlayerCharacterIds: co, difficulty: '150cc', seed, skipCountdown: true });
      const l = rm.racers.map((r) => r.character.id);
      rm.dispose();
      expect(new Set(l).size).toBe(8);
      return l.slice(1 + co.length);
    };
    expect(bots('lepen', ['merz', 'attal'], 99)).toEqual(bots('attal', ['merz', 'lepen'], 99));
    expect(bots('lepen', [], 1)).not.toEqual(bots('lepen', [], 2));
  });

  it('adversaires sans graine (bancs de mesure) : roster par défaut d’abord, jamais le joueur ni un verrouillé', () => {
    const o = pickOpponents('philippe', 7).map((c) => c.id);
    expect(o).toEqual(['lepen', 'attal', 'retailleau', 'melenchon', 'glucksmann', 'macron', 'merkel']);
    const z = pickOpponents('zemmour', 7).map((c) => c.id);
    expect(z.length).toBe(7);
    expect(z).not.toContain('zemmour');
  });
});

describe('Répliques (bulle BD)', () => {
  it('Macron : « For Sure ! », signature = « En même temps… » puis « For Sure ! »', () => {
    const m = getCharacter('macron');
    expect(m.catchphrase).toBe('For Sure !');
    expect(bubbleLines(m, 'signature')).toEqual(['En même temps…', 'For Sure !']);
    expect(bubbleLines(m, 'finish')).toEqual(['For Sure !']);
    expect(bubbleLines(m, 'overtake')).toEqual(['For Sure !']);
  });
  it('sans réplique : signature = nom de la signature, pas de bulle sinon', () => {
    const p = getCharacter('philippe');
    expect(p.catchphrase ?? null).toBeNull();
    expect(bubbleLines(p, 'signature')).toEqual([p.signature.name]);
    expect(bubbleLines(p, 'finish')).toEqual([]);
  });
  it('Le Pen : « Contrôle ! » à l’activation de Douane ! uniquement (DESIGN §4.4)', () => {
    const l = getCharacter('lepen');
    expect(l.signature.name).toBe('Douane !');
    expect(l.catchphrase).toBe('Contrôle !');
    expect(bubbleLines(l, 'signature')).toEqual(['Contrôle !']);
    expect(bubbleLines(l, 'finish')).toEqual([]);
    expect(bubbleLines(l, 'overtake')).toEqual([]);
  });
  it('répliques PO (DESIGN §4.4) : bulle = catchphrase, nom de signature inchangé', () => {
    const cases: [string, string, string][] = [
      ['melenchon', 'La République, c’est moi !', 'Hologramme'],
      ['zemmour', 'Hein ?', 'Pavé'],
      ['riner', 'Ippon !', 'Ippon'],
      ['macron', 'For Sure !', 'En même temps'],
    ];
    for (const [id, line, sig] of cases) {
      const c = getCharacter(id);
      expect(c.catchphrase, id).toBe(line);
      expect(c.signature.name, id).toBe(sig);
      expect(bubbleLines(c, 'finish'), id).toEqual([line]);
    }
    expect(bubbleLines(getCharacter('zemmour'), 'signature')).toEqual(['Hein ?']);
  });
  it('Riner : stats §4.2, recharge 28 s ; couleurs §4.3 distinctes pour les partis partagés', () => {
    const r = getCharacter('riner');
    expect(r.stats).toEqual({ speed: 4, acceleration: 2, handling: 1, weight: 5 });
    expect(r.signature.cooldown).toBe(28);
    expect(r.colors).toEqual({ body: 0x1f4fa8, accent: 0xffffff, driver: 0xffffff });
    for (const [a, b] of [['lepen', 'bardella'], ['attal', 'macron'], ['merkel', 'merz']]) {
      expect(getCharacter(a).colors.body, `${a}/${b}`).not.toBe(getCharacter(b).colors.body);
    }
    expect(getCharacter('lepen').colors.body).toBe(0x0d378a);
    expect(() => getCharacter('bertrand')).toThrow();
  });
});

describe('RaceManager', () => {
  it('grille : 8 concurrents, joueur 8e derrière, compte à rebours bloque les karts', () => {
    const tr = ringTrack();
    const race = new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc' });
    expect(race.racers.length).toBe(8);
    expect(race.player.rank).toBe(8);
    expect(race.phase).toBe('countdown');
    expect(race.raceTime).toBeCloseTo(-3);
    const p0 = race.playerKart.position.clone();
    steps(race, 2, { ...IDLE, throttle: 1 });
    expect(race.playerKart.position.distanceTo(p0)).toBeLessThan(0.01);
    // le joueur est le plus en arrière
    for (let i = 1; i < 8; i++) expect(race.racers[i].progress).toBeGreaterThan(race.player.progress);
  });

  it('départ turbo : appui dans [−0.55 ; −0.25] → boost ; trop tôt → calage', () => {
    const tr = ringTrack();
    const good = new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc', bots: 0 });
    steps(good, 2.6); // raceTime ≈ −0.4
    steps(good, 0.5, { ...IDLE, throttle: 1 });
    expect(good.phase).toBe('racing');
    expect(good.playerKart.boostTime).toBeGreaterThan(0.5);

    const bad = new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc', bots: 0 });
    steps(bad, 1.0); // raceTime ≈ −2
    steps(bad, 2.2, { ...IDLE, throttle: 1 });
    expect(bad.phase).toBe('racing');
    expect(bad.playerKart.boostTime).toBe(0);
    expect(bad.playerKart.stallTime).toBeGreaterThan(0.4);
    expect(bad.playerKart.speed).toBeLessThan(0.5);
  });

  it('course complète (bots de repli) : tours, classement, arrivée et temps', () => {
    const tr = ringTrack(60, 13, { checkpoints: [0, 0.25, 0.5, 0.75] });
    const race = new RaceManager(new Scene(), tr, { playerCharacterId: 'attal', difficulty: '150cc', skipCountdown: true, laps: 2, bots: 3, demo: true });
    expect(race.gates).toEqual([0, 0.25, 0.5, 0.75]);
    let guard = 0;
    while (race.phase !== 'finished' && guard++ < 120 * 120) race.step(T.FIXED_DT, IDLE);
    expect(race.phase).toBe('finished');
    const st = race.standings();
    expect(st.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
    for (let i = 0; i < st.length; i++) {
      expect(st[i].finished).toBe(true);
      expect(st[i].lap).toBe(3);
      if (i > 0) expect(st[i].finishTime).toBeGreaterThanOrEqual(st[i - 1].finishTime);
    }
    // ≈ 2 tours de 377 m à ~28 m/s
    expect(st[0].finishTime).toBeGreaterThan(20);
    expect(st[0].finishTime).toBeLessThan(40);
  });

  it('anti-raccourci : téléporter le kart au-delà de portes ne compte pas le tour', () => {
    const tr = ringTrack(60, 13);
    const race = new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc', skipCountdown: true, bots: 0 });
    steps(race, 1.2, { ...IDLE, throttle: 1 }); // franchit la ligne de départ
    expect(race.player.nextCheckpoint).toBe(1);
    // téléportation juste avant la ligne (t = 0.98)
    const k = race.playerKart;
    const a = 0.98 * Math.PI * 2;
    k.reset(new Vector3(60 * Math.sin(a), 0, 60 * Math.cos(a)), a + Math.PI / 2);
    k.velocity.set(Math.cos(a) * 20, 0, -Math.sin(a) * 20);
    steps(race, 1.0, { ...IDLE, throttle: 1 });
    // la ligne est repassée mais les portes intermédiaires n'ont pas été franchies : pas de tour
    expect(race.player.lap).toBe(1);
    expect(race.player.nextCheckpoint).toBeLessThanOrEqual(2);
  });

  it('marche arrière sur la ligne : aucune porte validée', () => {
    const tr = ringTrack(60, 13);
    const race = new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc', skipCountdown: true, bots: 0 });
    steps(race, 3, { ...IDLE, brake: 1 });
    expect(race.player.nextCheckpoint).toBe(0);
    expect(race.player.lap).toBe(1);
  });

  it('rubber-banding (v0.8 : bots au contact, src/ai/packControl.ts) : borné, jamais appliqué au joueur', () => {
    const tr = ringTrack();
    const race = new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '100cc', skipCountdown: true });
    steps(race, 6); // le joueur ne bouge pas, les bots partent devant
    expect(race.playerKart.externalSpeedMult).toBe(1);
    for (let i = 1; i < 8; i++) {
      const m = race.karts[i].externalSpeedMult;
      expect(m).toBeGreaterThanOrEqual(1 - BOT_PACK_LEVELS['100cc'].vmaxDown - 1e-9);
      expect(m).toBeLessThan(1);
    }
    const r150 = new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc', skipCountdown: true });
    steps(r150, 8);
    for (let i = 1; i < 8; i++) expect(r150.karts[i].externalSpeedMult).toBeGreaterThanOrEqual(1 - BOT_PACK_LEVELS['150cc'].vmaxDown - 1e-9);
  });

  it('signature : la jauge se remplit en `cooldown` s', () => {
    const tr = ringTrack();
    const race = new RaceManager(new Scene(), tr, { playerCharacterId: 'attal', difficulty: '150cc', skipCountdown: true, bots: 0 });
    const cd = race.player.character.signature.cooldown;
    steps(race, cd / 2);
    expect(race.player.signatureCharge).toBeGreaterThan(0.45);
    expect(race.player.signatureCharge).toBeLessThan(0.55);
    steps(race, cd / 2 + 0.1);
    expect(race.player.signatureCharge).toBe(1);
  });

  it('évènement hit : +5 % de jauge pour l’attaquant', () => {
    const tr = ringTrack();
    const race = new RaceManager(new Scene(), tr, { playerCharacterId: 'philippe', difficulty: '150cc', bots: 2 });
    race.ctx.emit({ type: 'hit', racerId: 1, targetId: 0 });
    expect(race.racers[1].signatureCharge).toBeCloseTo(T.SIGNATURE_BONUS_HIT);
    const seen: string[] = [];
    race.drainEvents((e) => seen.push(e.type));
    expect(seen).toEqual(['hit']);
  });
});
