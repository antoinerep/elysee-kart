import { describe, expect, it } from 'vitest';
import { NewsDesk, type NewsRaceView } from '../../src/ui/NewsTicker';
import {
  GUEST_IDS,
  NEWS_FORBIDDEN,
  NEWS_LINES,
  NEWS_TRACKS,
  SIGNATURE_LINES,
  SIG_NAME_HIDDEN,
  fillNews,
  newsTrackKey,
  shortName,
  zoneAt,
  type NewsKind,
} from '../../src/data/newsLines';
import { CHARACTERS } from '../../src/data/characters';

interface FakeRacer {
  id: number;
  isPlayer: boolean;
  character: (typeof CHARACTERS)[number];
  rank: number;
  lap: number;
  finished: boolean;
  finishTime: number;
}

function fakeRace(ids: string[], trackName = 'Hambourg — Hafen Grand Prix'): NewsRaceView & {
  racers: FakeRacer[];
  karts: { trickFailCount: number; respawnCount: number; trackT: number; lateral: number }[];
  raceTime: number;
  phase: string;
  laps: number;
  lapTimes: number[];
} {
  const racers = ids.map((id, i) => ({
    id: i,
    isPlayer: i === 0,
    character: CHARACTERS.find((c) => c.id === id)!,
    rank: i + 1,
    lap: 1,
    finished: false,
    finishTime: 0,
  }));
  const r = {
    racers,
    karts: ids.map(() => ({ trickFailCount: 0, respawnCount: 0, trackT: 0.1, lateral: 0 })),
    raceTime: 0,
    phase: 'racing',
    laps: 3,
    humanIds: [0],
    track: { name: trackName, roadHalfWidth: 8, shortcuts: [{ name: 'Allée des conteneurs', entryT: 0.45, exitT: 0.5 }] },
    lapTimes: ids.map(() => 0),
    lastLapOf(id: number): number {
      return r.lapTimes[id];
    },
  };
  return r;
}

const IDS = ['villepin', 'merz', 'riner', 'attal', 'philippe', 'roussel', 'melenchon', 'merkel'];

/** Avance le bureau avec la course (le temps de course suit). */
function tick(desk: NewsDesk, race: { raceTime: number }, secs: number): void {
  for (let t = 0; t < secs; t += 0.05) {
    race.raceTime += 0.05;
    desk.update(0.05);
  }
}

function drain(desk: NewsDesk): string[] {
  const out: string[] = [];
  for (let it = desk.next(); it; it = desk.next()) out.push(it.text);
  return out;
}

/** Échantillon de variables plausible pour un gabarit. */
const SAMPLE = { a: 'Villepin', b: 'Merz', zone: 'dans la Speicherstadt', city: 'à Hambourg', n: '2e place', sig: 'Tirade', pct: '18', delta: '+3', d: '1,4', time: '58,20 s', sc: 'Allée des conteneurs' };

function allTexts(): string[] {
  const out: string[] = [];
  const lists: (readonly string[])[] = [...Object.values(NEWS_LINES), ...Object.values(SIGNATURE_LINES)];
  for (const lines of lists) for (const l of lines) out.push(fillNews(l, SAMPLE));
  for (const c of CHARACTERS) {
    if (SIG_NAME_HIDDEN.includes(c.id)) continue;
    for (const l of NEWS_LINES.signature) out.push(fillNews(l, { ...SAMPLE, a: shortName(c), sig: c.signature.name.replace(/\s*!+\s*$/, '') }));
  }
  for (const t of Object.values(NEWS_TRACKS)) {
    out.push(t.city);
    for (const z of t.zones) out.push(z[1]);
  }
  return out;
}

describe('Bandeau ÉLYSÉE INFO — textes', () => {
  it('4 à 7 variantes par type, toutes non vides', () => {
    for (const [kind, lines] of Object.entries(NEWS_LINES)) {
      expect(lines.length, kind).toBeGreaterThanOrEqual(4);
      expect(lines.length, kind).toBeLessThanOrEqual(7);
      for (const l of lines) expect(fillNews(l, SAMPLE).length, `${kind}: ${l}`).toBeGreaterThan(10);
    }
    for (const lines of Object.values(SIGNATURE_LINES)) expect(lines.length).toBeGreaterThanOrEqual(4);
  });

  it('aucun mot de la liste interdite (justice, immigration, religion, vie privée…)', () => {
    for (const text of allTexts()) {
      const low = text.toLowerCase();
      for (const w of NEWS_FORBIDDEN) expect(low.includes(w), `« ${w} » dans : ${text}`).toBe(false);
    }
  });

  it('pas de jeton non remplacé et aucune « citation » attribuée (guillemets réservés aux noms de pouvoirs)', () => {
    for (const text of allTexts()) expect(text).not.toMatch(/\{[a-z]+\}/);
    for (const lines of [...Object.values(NEWS_LINES), ...Object.values(SIGNATURE_LINES)])
      for (const l of lines) {
        const quoted = l.match(/«[^»]*»/g) ?? [];
        for (const q of quoted) expect(['« {sig} »', '« {sc} »', '« En même temps »']).toContain(q);
        expect(l).not.toMatch(/"/);
      }
  });

  it('les invités ne sont jamais « élus » ni sondés comme candidats', () => {
    for (const l of [...NEWS_LINES.finishGuest, ...NEWS_LINES.pollGuest]) expect(l.toLowerCase()).not.toMatch(/élu|sondage|intention|candidat|scrutin|premier tour/);
    expect([...GUEST_IDS].sort()).toEqual(CHARACTERS.filter((c) => c.group !== 'candidat').map((c) => c.id).sort());
  });

  it('zones : nom du lieu selon le circuit, repli sur la ville', () => {
    expect(newsTrackKey('Hambourg — Hafen Grand Prix')).toBe('hambourg');
    expect(newsTrackKey('Monistrol-sur-Loire — Sentiers du Bilhard')).toBe('monistrol');
    expect(newsTrackKey('Paris — Grand Prix de l’Étoile')).toBe('paris');
    expect(newsTrackKey('Ovale de repli')).toBe('inconnu');
    expect(zoneAt('hambourg', 0.1)).toBe('dans la Speicherstadt');
    expect(zoneAt('monistrol', 0.4)).toBe('dans les gorges du Bilhard');
    expect(zoneAt('hambourg', 1.1)).toBe('dans la Speicherstadt');
    expect(zoneAt('nulle-part', 0.5)).toBe(NEWS_TRACKS.inconnu.zones[0][1]);
  });
});

describe('Bandeau ÉLYSÉE INFO — rédaction', () => {
  it('dépassement pour la tête → « URGENT »-type avec les deux noms et la zone', () => {
    const race = fakeRace(IDS);
    const desk = new NewsDesk(7);
    desk.bind(race);
    tick(desk, race, 5);
    // Merz (2e) passe 3e, Riner (3e) passe 2e : Riner double Merz
    race.racers[1].rank = 3;
    race.racers[2].rank = 2;
    race.karts[2].trackT = 0.1;
    tick(desk, race, 0.2);
    const out = drain(desk);
    expect(out.length).toBe(1);
    expect(out[0]).toContain('Riner');
    expect(out[0]).toContain('Merz');
    expect(out[0]).toContain('Speicherstadt');
  });

  it('changement de leader → dépêche « leader », prioritaire sur un sondage', () => {
    const race = fakeRace(IDS);
    const desk = new NewsDesk(3);
    desk.bind(race);
    tick(desk, race, 13); // un sondage est publié vers t = 12 s
    race.racers[0].rank = 2;
    race.racers[1].rank = 1;
    tick(desk, race, 0.2);
    const first = desk.next();
    expect(first?.kind).toBe('leader');
    expect(first?.text).toMatch(/Merz/);
    expect(first?.text).toMatch(/Villepin/);
    const second = desk.next();
    expect(second?.kind).toMatch(/^poll/);
  });

  it('coups : Riner → Ippon ; censure ; générique', () => {
    const race = fakeRace(IDS);
    const desk = new NewsDesk(11);
    desk.bind(race);
    desk.onEvent({ type: 'hit', racerId: 2, targetId: 3, power: 'sig:riner' });
    const a = desk.next()!;
    expect(NEWS_LINES.hitRiner.some((l) => fillNews(l, { a: 'Riner', b: 'Attal', zone: zoneAt('hambourg', 0.1) }) === a.text)).toBe(true);
    tick(desk, race, 4);
    desk.onEvent({ type: 'hit', racerId: 1, targetId: 0, power: 'censure' });
    expect(desk.next()!.kind).toBe('hitCensure');
    tick(desk, race, 4);
    desk.onEvent({ type: 'hit', racerId: 1, targetId: 0, power: 'coalition' });
    expect(desk.next()!.kind).toBe('hit');
  });

  it('signatures : 49.3 de Philippe ; nom caché pour Le Pen', () => {
    const race = fakeRace(['philippe', 'lepen', 'attal', 'merz']);
    const desk = new NewsDesk(5);
    desk.bind(race);
    desk.onEvent({ type: 'signature', racerId: 0 });
    const t = desk.next()!.text;
    expect(t).toMatch(/Philippe/);
    expect(t.toLowerCase()).toMatch(/49\.3|passe en force|force/);
    tick(desk, race, 3);
    desk.onEvent({ type: 'signature', racerId: 1 });
    const t2 = desk.next()!.text;
    expect(t2).toMatch(/Le Pen/);
    expect(t2.toLowerCase()).not.toContain('douane');
  });

  it('pièces au plafond, dernier tour, record, chute, raccourci, arrivée', () => {
    const race = fakeRace(IDS);
    const desk = new NewsDesk(9);
    desk.bind(race);
    tick(desk, race, 5);
    desk.onEvent({ type: 'coin', racerId: 5, count: 10 });
    expect(desk.next()!.text).toMatch(/Roussel.*10 pièces|10 pièces.*Roussel|Roussel/);
    // record : le 1er tour fixe la référence, le 2e plus rapide est annoncé
    race.lapTimes[0] = 62;
    race.racers[0].lap = 2;
    desk.onEvent({ type: 'lap', racerId: 0 });
    expect(desk.next()).toBeNull();
    race.lapTimes[1] = 58.2;
    race.racers[1].lap = 3; // Merz (2e) entame le dernier tour : pas d'annonce « dernier tour » (pas en tête)
    desk.onEvent({ type: 'lap', racerId: 1 });
    const rec = desk.next()!;
    expect(rec.kind).toBe('record');
    expect(rec.text).toMatch(/Merz/);
    expect(rec.text).toMatch(/58,20/);
    race.racers[0].lap = 3;
    race.lapTimes[0] = 70;
    desk.onEvent({ type: 'lap', racerId: 0 });
    const ll = desk.next()!;
    expect(ll.kind).toBe('lastLap');
    expect(ll.text).toMatch(/Villepin/);
    // figure ratée du leader
    race.karts[0].trickFailCount++;
    tick(desk, race, 0.2);
    expect(desk.next()!.kind).toBe('fallTrick');
    // raccourci : hors de la route entre entrée et sortie, puis sortie vers l'avant
    race.karts[0].trackT = 0.47;
    race.karts[0].lateral = 14;
    tick(desk, race, 0.2);
    race.karts[0].trackT = 0.52;
    race.karts[0].lateral = 0;
    tick(desk, race, 0.2);
    const sc = desk.next()!;
    expect(sc.kind).toBe('shortcut');
    expect(sc.text).toMatch(/Villepin/);
    // arrivée : le 1er, puis le 2e donne l'écart
    race.racers[0].finished = true;
    race.racers[0].finishTime = 180;
    desk.onEvent({ type: 'finish', racerId: 0 });
    expect(desk.next()!.kind).toBe('finishLead');
    race.racers[1].finished = true;
    race.racers[1].finishTime = 181.4;
    desk.onEvent({ type: 'finish', racerId: 1 });
    const res = desk.next()!;
    expect(res.kind).toBe('finish');
    expect(res.text).toMatch(/Villepin/);
    expect(res.text).toMatch(/1,4 s/);
  });

  it('un invité vainqueur n’est jamais présenté comme élu', () => {
    const race = fakeRace(['merkel', 'attal', 'merz', 'riner']);
    const desk = new NewsDesk(2);
    desk.bind(race);
    race.racers[0].finishTime = 100;
    desk.onEvent({ type: 'finish', racerId: 0 });
    desk.next();
    race.racers[1].finishTime = 102;
    desk.onEvent({ type: 'finish', racerId: 1 });
    const t = desk.next()!;
    expect(t.kind).toBe('finishGuest');
    expect(t.text.toLowerCase()).not.toMatch(/élu|premier tour/);
  });

  it('sondages périodiques dérivés de la position (+ variation)', () => {
    const race = fakeRace(['melenchon', 'merz', 'attal', 'riner']);
    const desk = new NewsDesk(1);
    desk.bind(race);
    tick(desk, race, 13);
    const p = desk.next()!;
    expect(p.kind).toBe('poll');
    expect(p.text).toMatch(/Mélenchon \D*\d+ %|Mélenchon à \d+ %/);
    expect(p.text).toMatch(/\(=\)|\(=\),/);
  });

  it('pas de répétition immédiate du même texte', () => {
    const race = fakeRace(IDS);
    const desk = new NewsDesk(42);
    desk.bind(race);
    let prev = '';
    for (let i = 0; i < 60; i++) {
      const it = desk.next(true)!;
      expect(it.text.length).toBeGreaterThan(0);
      expect(it.text).not.toBe(prev);
      prev = it.text;
    }
    for (let i = 0; i < 30; i++) {
      tick(desk, race, 3.1);
      desk.onEvent({ type: 'hit', racerId: 1, targetId: 0, power: 'tract' });
      const t = desk.next()!.text;
      expect(t).not.toBe(prev);
      prev = t;
    }
  });

  it('file à priorité bornée : une dépêche prioritaire évince la moins importante', () => {
    const race = fakeRace(IDS);
    const desk = new NewsDesk(4);
    desk.bind(race);
    const kinds: NewsKind[] = [];
    for (let i = 0; i < 8; i++) {
      tick(desk, race, 11); // délai du sondage
      (desk as unknown as { nextPollAt: number }).nextPollAt = 0;
      tick(desk, race, 0.2);
    }
    expect(desk.pending).toBeLessThanOrEqual(8);
    race.racers[0].finishTime = 100;
    desk.onEvent({ type: 'finish', racerId: 0 });
    for (let it = desk.next(); it; it = desk.next()) kinds.push(it.kind);
    expect(kinds[0]).toBe('finishLead');
  });
});
