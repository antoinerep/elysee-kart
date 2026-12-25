/** Coup d'État (agent-ai-gameplay ; règles : docs/objets-2.md §2.3, §3.2, §5.2 et §10.3, DESIGN §5.7). */
import { describe, expect, it } from 'vitest';
import { Scene, Vector3 } from 'three';
import type { Difficulty, GameEvent, ItemKind } from '../../src/core/types';
import { RaceManager, type RaceOptions } from '../../src/core/RaceManager';
import { createBotBrain } from '../../src/ai/BotDriver';
import { createItemSystem } from '../../src/items/ItemSystem';
import { coupChance, type CoupSystem } from '../../src/items/coup';
import { getHazards } from '../../src/items/hazards';
import type { RareLocks } from '../../src/items/rare';
import type { RevolutionSystem } from '../../src/items/revolution';
import { swapClear, swapSafe } from '../../src/items/swapSafe';
import * as I from '../../src/items/itemTuning';
import * as T from '../../src/physics/tuning';
import { fr } from '../../src/i18n/fr';
import { en } from '../../src/i18n/en';
import { de } from '../../src/i18n/de';
import { RecordBook } from '../../src/records/Records';
import { RaceRecordSession } from '../../src/records/RaceRecordSession';
import { TRACK_REGISTRY } from '../../src/track/registry';

const DT = T.FIXED_DT;
type Inner = { coup: CoupSystem; rare: RareLocks; revolution: RevolutionSystem };

function race(opts: Partial<RaceOptions> & { track?: string; items?: boolean } = {}) {
  const { track = 'berlin', items = true, ...rest } = opts;
  const rm = new RaceManager(
    new Scene(),
    TRACK_REGISTRY.find((e) => e.meta.id === track)!.create!(),
    { playerCharacterId: 'philippe', difficulty: '150cc', demo: true, seed: 5, skipCountdown: true, ...rest },
    { createBotBrain, createItemSystem },
  );
  const inner = rm.items as unknown as Inner;
  const events: GameEvent[] = [];
  /** `items` faux : seul l'objet donné par le test existe. */
  let keep = -1;
  const step = (seconds: number, each?: () => void): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      if (!items) for (const r of rm.racers) if (r.id !== keep && r.item !== 'fusee') r.item = null;
      if (!items) for (const r of rm.racers) r.signatureCharge = 0;
      rm.step(DT, rm.player.input);
      rm.drainEvents((e) => void events.push(e));
      each?.();
    }
  };
  const at = (rank: number): number => rm.racers.findIndex((r) => r.rank === rank);
  const last = (): number => at(rm.racers.length);
  /** Donne l'objet au kart `i` et appuie. */
  const use = (i: number, kind: ItemKind = 'coupEtat'): void => {
    keep = i;
    rm.racers[i].item = kind;
    rm.racers[i].rouletteTime = 0;
    (rm.items as unknown as { useItem(r: unknown): void }).useItem(rm.racers[i]);
    rm.drainEvents((e) => void events.push(e));
  };
  const coups = (count: number): GameEvent[] => events.filter((e) => e.type === 'coup' && e.count === count);
  return { rm, inner, events, step, at, last, use, coups };
}

describe('Coup d’État — tirage', () => {
  for (const n of [8, 12]) {
    it(`${n} karts : ${I.COUP_CHANCE * 100} % pour le dernier, jamais ailleurs (100 000 tirages par place)`, () => {
      const { rm, inner } = race({ bots: n - 1 });
      rm.ctx.raceTime = 60;
      const far = (inner.rare as unknown as { far: boolean[] }).far;
      for (let rank = 1; rank <= n; rank++) {
        const i = rm.racers.findIndex((r) => r.rank === rank);
        far[i] = true;
        let got = 0;
        for (let k = 0; k < 100_000; k++) {
          if (inner.coup.draw(rm.racers[i], i)) got++;
          inner.rare.drawn = false;
        }
        expect(coupChance(rank, n)).toBe(rank === n ? I.COUP_CHANCE : 0);
        if (rank < n) expect(got, `place ${rank}`).toBe(0);
        else expect(Math.abs(got / 100_000 / I.COUP_CHANCE - 1)).toBeLessThan(0.15);
      }
    }, 60_000);
  }

  it('verrous : 30 s, dernier demi-tour, un seul très rare par course tous confondus, 4 karts, 100 m, modes exclus', () => {
    const can = (change: (s: ReturnType<typeof race>, i: number) => void, opts: Parameters<typeof race>[0] = {}): boolean => {
      const s = race(opts);
      const i = s.last();
      s.rm.ctx.raceTime = 60;
      (s.inner.coup as unknown as { rng: () => number }).rng = () => 0;
      s.inner.rare.box(i, 1000);
      change(s, i);
      return s.inner.coup.draw(s.rm.racers[i], i);
    };
    const lead = (s: ReturnType<typeof race>, laps: number): void => void (s.rm.racers[s.at(1)].progress = laps * s.rm.track.length);
    expect(can(() => {})).toBe(true);
    expect(can((s) => void (s.rm.ctx.raceTime = 29.9))).toBe(false);
    expect(can((s) => lead(s, 2.45))).toBe(true);
    expect(can((s) => lead(s, 2.55))).toBe(false);
    expect(can((s) => void (s.inner.rare.drawn = true))).toBe(false);
    expect(can((s, i) => s.inner.rare.box(i, 1099))).toBe(false);
    expect(can((s, i) => s.inner.rare.box(i, 1100))).toBe(true);
    expect(can(() => {}, { bots: 3 })).toBe(true);
    expect(can(() => {}, { bots: 2 })).toBe(false);
    expect(can(() => {}, { noGamble: true })).toBe(false);
    expect(can(() => {}, { relais: { partnerId: 'attal' } })).toBe(false);
    expect(can(() => {}, { teams: ['auto'] })).toBe(true);
    expect(can(() => {}, { track: 'marches' })).toBe(false);
    // Et l'autre sens : un Coup d'État déjà sorti ferme la Révolution.
    const s = race();
    s.rm.ctx.raceTime = 60;
    const i = s.last();
    s.inner.rare.box(i, 1000);
    (s.inner.revolution as unknown as { rng: () => number }).rng = () => 0;
    s.inner.rare.drawn = true;
    expect(s.inner.revolution.draw(s.rm.racers[i], i)).toBe(false);
    s.inner.rare.drawn = false;
    expect(s.inner.revolution.draw(s.rm.racers[i], i)).toBe(true);
  });

  it('50cc et 100cc : un bot ne vise jamais un humain ; un humain, si ; 150cc et Élysée : tout le monde', () => {
    for (const [difficulty, ok] of [['50cc', false], ['100cc', false], ['150cc', true], ['elysee', true]] as [Difficulty, boolean][]) {
      const s = race({ difficulty });
      const human = s.rm.racers[0];
      const bot = s.at(1) === 0 ? s.at(2) : s.at(1);
      // Le joueur mène, un bot est dernier.
      s.rm.racers.forEach((r, i) => (r.rank = i + 1));
      expect(s.inner.coup.targetOf(7) >= 0, difficulty).toBe(ok);
      s.use(7);
      expect(s.inner.coup.phase, difficulty).toBe(ok ? 'warn' : 'idle');
      if (!ok) expect(s.rm.racers[7].item).toBe('coupEtat');
      // Un bot mène, le joueur est dernier.
      const h = race({ difficulty });
      h.rm.racers.forEach((r, i) => (r.rank = i === 0 ? 8 : i));
      expect(h.inner.coup.targetOf(0)).toBe(1);
      expect(human.isPlayer && bot > 0).toBe(true);
    }
  });
});

describe('Coup d’État — déroulement', () => {
  it('annonce 2 s, fondu 0,25 s, échange ; Fusée à l’ancien premier ; 2 s de protection ; jauge, pièces et bouclier gardés', () => {
    const s = race({ items: false });
    s.step(20);
    const by = s.last();
    const top = s.at(1);
    const [a, b] = [s.rm.racers[by], s.rm.racers[top]];
    b.shieldTime = 30;
    s.rm.racers[top].item = 'tract';
    s.use(by);
    expect(s.events.find((e) => e.type === 'itemUse')).toMatchObject({ racerId: a.id, targetId: b.id, power: 'coupEtat' });
    s.step(1.98);
    expect(s.coups(3)).toHaveLength(0);
    expect(a.item).toBe('coupEtat');
    let waited = 0;
    while (!s.coups(1).length && waited < 5) {
      s.step(DT);
      waited += DT;
    }
    expect(waited).toBeGreaterThan(0.24);
    const e = s.coups(1)[0];
    expect(e).toMatchObject({ racerId: a.id, power: 'coupEtat' });
    const ex = s.rm.racers[e.targetId!];
    expect(a.item).toBeNull();
    expect(ex.item).toBe('fusee');
    expect(a.rank).toBe(1);
    expect(ex.rank).toBe(8);
    if (ex === b) expect(b.shieldTime).toBeGreaterThan(20);
    for (const r of [a, ex]) expect(r.kart.cageGuard).toBeCloseTo(I.COUP_PROTECT_TIME, 1);
    expect(getHazards(s.rm.track)!.coup!.veil(by)).toBeGreaterThan(0.9);
    s.step(0.5);
    expect(getHazards(s.rm.track)!.coup!.veil(by)).toBe(0);
  });

  it('ni bouclier ni Langue de Bois ne l’arrêtent ; le visé est le premier à la fin de l’annonce', () => {
    const s = race({ items: false });
    s.step(20);
    const by = s.last();
    const first = s.at(1);
    s.use(by);
    s.step(1);
    // Le premier du début est doublé pendant l'annonce ; le nouveau porte un bouclier.
    const second = s.at(2);
    s.rm.ctx.swapPlaces!(first, second, I.COUP_EDGE_MARGIN, 0);
    s.rm.racers[second].shieldTime = 30;
    s.step(0.5);
    expect(s.inner.coup.target).toBe(second);
    s.step(6);
    const e = s.coups(1)[0];
    expect(e).toBeDefined();
    expect(e.targetId).toBe(second);
    expect(s.rm.racers[second].shieldTime).toBeGreaterThan(20);
  });

  it('en cage, en fusée, en replacement : il attend ; 4 s au plus, puis l’objet est rendu', () => {
    for (const hold of ['cage', 'fusee', 'replacement'] as const) {
      const s = race({ items: false });
      s.step(20);
      const by = s.last();
      const top = s.at(1);
      s.use(by);
      s.step(1.9);
      const k = s.rm.karts[top];
      s.step(4.2, () => {
        // Il reste premier et indisponible.
        if (hold === 'cage') k.syncCage(1, 1, 0);
        else if (hold === 'fusee') k.rocketTime = Math.max(k.rocketTime, 1);
        else k.respawnTime = 0.5;
      });
      expect(s.coups(1), hold).toHaveLength(0);
      const back = s.coups(0);
      expect(back.length, hold).toBeGreaterThanOrEqual(1);
      expect(back[0].label).toBe(I.COUP_REFUSED);
      expect(s.rm.racers[by].item, hold).toBe('coupEtat');
    }
  });

  it('refusé quand on mène ; en main près de l’arrivée : Coalition Boost, même pendant l’annonce', () => {
    const s = race({ items: false });
    s.step(20);
    s.use(s.at(1));
    expect(s.events.some((e) => e.type === 'boost' && e.label === I.COUP_REFUSED)).toBe(true);
    expect(s.inner.coup.phase).toBe('idle');
    const by = s.last();
    s.use(by);
    s.step(1);
    const top = s.rm.racers[s.at(1)];
    top.lap = s.rm.laps;
    top.nextCheckpoint = 0;
    s.rm.karts[top.id].trackT = 0.9;
    Object.defineProperty(s.inner.rare, 'expired', { value: () => true });
    s.step(DT);
    expect(s.coups(1)).toHaveLength(0);
    expect(s.coups(0)[0].label).toBeUndefined();
    expect(s.events.some((e) => e.type === 'itemGet' && e.racerId === by && e.power === 'coalition')).toBe(true);
  });

  it('Coalitions : jamais un allié ; l’adversaire le mieux classé devant le lanceur, sinon refusé', () => {
    const s = race({ teams: ['gauche'], items: false });
    s.step(20);
    const by = s.last();
    const me = s.rm.racers[by];
    // Les alliés devant, puis les adversaires.
    const order = [...s.rm.racers].filter((r) => r !== me).sort((a, b) => Number(b.team === me.team) - Number(a.team === me.team));
    order.forEach((r, i) => (r.rank = i + 1));
    const t = s.inner.coup.targetOf(by);
    expect(s.rm.racers[t].team).not.toBe(me.team);
    expect(s.rm.racers[t].rank).toBe(4);
    me.rank = 4;
    order.forEach((r, i) => (r.rank = i < 3 ? i + 1 : i + 2));
    expect(s.inner.coup.targetOf(by)).toBe(-1);
  });
});

describe('Coup d’État — progression', () => {
  it('sur tous les circuits : progressions permutées à 2 m près, aucun tour ni porte gagnés, personne ne tombe', () => {
    const FINISH_ON = ['hambourg', 'repas', 'chambre'];
    let swaps = 0;
    for (const e of TRACK_REGISTRY) {
      if (!e.create || e.meta.id === 'marches' || e.meta.id === 'test') continue;
      const s = race({ track: e.meta.id, items: false, laps: 3, seed: 11 });
      s.step(12);
      for (let k = 0; k < 4 && s.rm.phase === 'racing' && !s.inner.rare.expired(); k++) {
        const by = s.last();
        s.use(by);
        const n = s.coups(1).length;
        let before = s.rm.racers.map((r) => ({ p: r.progress, lap: r.lap, gate: r.nextCheckpoint }));
        const laps = (): number => s.events.filter((x) => x.type === 'lap' || x.type === 'finish').length;
        let told = laps();
        let done = false;
        s.step(7, () => {
          if (done) return;
          if (s.coups(1).length === n) {
            before = s.rm.racers.map((r) => ({ p: r.progress, lap: r.lap, gate: r.nextCheckpoint }));
            told = laps();
            return;
          }
          done = true;
          const x = s.coups(1)[n];
          const [a, b] = [x.racerId, x.targetId!];
          const R = s.rm.racers;
          expect(Math.abs(R[a].progress - before[b].p), `${e.meta.id} a`).toBeLessThan(2);
          expect(Math.abs(R[b].progress - before[a].p), `${e.meta.id} b`).toBeLessThan(2);
          // Une porte franchie dans ce pas même l'est par le mouvement, pas par l'échange : au plus une.
          const gates = s.rm.gates.length;
          for (const [i, j] of [[a, b], [b, a]]) expect((R[i].lap - before[j].lap) * gates + ((R[i].nextCheckpoint + gates - 1) % gates) - ((before[j].gate + gates - 1) % gates), e.meta.id).toBeLessThanOrEqual(1);
          expect(laps() - told).toBeLessThanOrEqual(2);
          for (const i of [a, b]) {
            const kart = s.rm.karts[i];
            expect(Math.abs(kart.lateral), e.meta.id).toBeLessThanOrEqual(s.rm.track.roadHalfWidth - I.COUP_EDGE_MARGIN + 0.3);
            expect(Math.sin(kart.yaw) * kart.trackTangent.x + Math.cos(kart.yaw) * kart.trackTangent.z).toBeGreaterThan(0.98);
            expect(kart.prevPosition.distanceTo(kart.position)).toBeLessThan(1e-6);
          }
          swaps++;
        });
      }
      const falls = s.rm.karts.map((k) => k.fallCount);
      // Finir la course après les échanges : sur trois circuits (route étroite, vide, figures). Que les bots bouclent
      // chaque circuit est déjà vérifié par les courses complètes d'ai-bench.test.ts.
      if (FINISH_ON.includes(e.meta.id)) {
        for (let t = 0; t < 360 && !s.rm.racers.every((r) => r.finished); t += 5) s.step(5);
        expect(s.rm.racers.every((r) => r.finished), e.meta.id).toBe(true);
      }
      expect(falls.every((f) => f === 0), e.meta.id).toBe(true);
    }
    expect(swaps).toBeGreaterThan(30);
  }, 900_000);

  it('mains lâchées 3 s après l’échange, partout où il est permis : jamais de chute', async () => {
    const { Kart } = await import('../../src/physics/Kart');
    const none = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };
    const v = new Vector3();
    for (const e of TRACK_REGISTRY) {
      if (!e.create) continue;
      const track = e.create();
      const k = new Kart(track, { difficulty: 'elysee' });
      for (let s = 0; s < track.length; s += 20)
        for (const lat of [-0.8, 0, 0.8]) {
          const p = track.project(track.centerline.getPointAt(s / track.length, v));
          v.set(p.point.x - p.tangent.z * lat * track.roadHalfWidth, p.point.y, p.point.z + p.tangent.x * lat * track.roadHalfWidth);
          k.reset(v, 0);
          if (!swapSafe(track, k.trackT)) continue;
          k.swapTo(v, k.vmax, I.COUP_EDGE_MARGIN, I.COUP_PROTECT_TIME);
          if (!k.swapReady || !swapSafe(track, k.trackT)) continue;
          const falls = k.fallCount + k.respawnCount;
          for (let i = 0; i < 3 / DT; i++) k.step(DT, none);
          expect(k.fallCount + k.respawnCount, `${e.meta.id} ${s} m, ${lat}`).toBe(falls);
        }
    }
  }, 300_000);

  it('le premier à l’envers, en vol, dans un raccourci ou juste avant la ligne : placement sûr ou attente', () => {
    const s = race({ items: false });
    s.step(20);
    const by = s.last();
    const top = s.at(1);
    const k = s.rm.karts[top];
    // À l'envers, au bord : face à la piste, à l'arrêt, à 1,5 m du bord.
    const p = s.rm.track.project(k.position);
    k.reset(new Vector3(p.point.x - p.tangent.z * 8.8, p.point.y, p.point.z + p.tangent.x * 8.8), Math.atan2(-p.tangent.x, -p.tangent.z));
    k.velocity.set(-p.tangent.x * 12, 0, -p.tangent.z * 12);
    k.trackTangent.copy(p.tangent);
    s.rm.ctx.swapPlaces!(by, top, I.COUP_EDGE_MARGIN, I.COUP_PROTECT_TIME);
    const m = s.rm.karts[by];
    expect(m.speed).toBe(0);
    expect(Math.sin(m.yaw) * m.trackTangent.x + Math.cos(m.yaw) * m.trackTangent.z).toBeGreaterThan(0.99);
    expect(Math.abs(m.lateral)).toBeLessThanOrEqual(s.rm.track.roadHalfWidth - I.COUP_EDGE_MARGIN + 0.05);
    // En vol : pas prêt.
    k.grounded = false;
    expect(k.swapReady).toBe(false);
    k.grounded = true;
    expect(k.swapReady).toBe(true);
  });

  it('Porte de Brandebourg : jamais d’échange juste devant un pilier', () => {
    const track = TRACK_REGISTRY.find((e) => e.meta.id === 'berlin')!.create!();
    const o = track.movingObstacles![0];
    const tan = track.project(o.position).tangent.clone();
    expect(swapClear(track, o.position.clone().addScaledVector(tan, -8))).toBe(false);
    expect(swapClear(track, track.centerline.getPointAt(0.5, new Vector3()))).toBe(true);
  });

  it('dans un raccourci : pas d’échange, on attend le retour sur la route', async () => {
    const { Kart } = await import('../../src/physics/Kart');
    let seen = 0;
    for (const e of TRACK_REGISTRY) {
      const track = e.create?.();
      if (!track?.shortcuts?.length) continue;
      const k = new Kart(track, { difficulty: '150cc' });
      for (const sc of track.shortcuts) {
        const p = sc.path[Math.floor(sc.path.length / 2)];
        // Le milieu du raccourci, s'il est vraiment hors de la route principale.
        let near = Infinity;
        for (let i = 0; i < 2000; i++) near = Math.min(near, track.centerline.getPointAt(i / 2000, new Vector3()).distanceTo(p));
        if (near < track.wallHalfWidth + 3) continue;
        k.reset(p.clone(), 0);
        expect(k.swapReady, `${e.meta.id} ${sc.name}`).toBe(false);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('juste avant la ligne : elle est franchie une seule fois, par celui qui a pris la place', () => {
    const s = race({ items: false });
    s.step(25);
    const by = s.last();
    let top = s.at(1);
    // On attend que le premier soit à moins de 3 m de la ligne.
    for (let i = 0; i < 90 / DT; i++) {
      top = s.at(1);
      const left = (1 - s.rm.karts[top].trackT) * s.rm.track.length;
      if (left < 3 && s.rm.racers[top].nextCheckpoint === 0) break;
      s.step(DT);
    }
    const lap = s.rm.racers[top].lap;
    const mine = s.rm.racers[by].lap;
    const n = s.events.length;
    s.rm.ctx.swapPlaces!(by, top, I.COUP_EDGE_MARGIN, I.COUP_PROTECT_TIME);
    expect(s.rm.racers[by].lap).toBe(lap);
    expect(s.rm.racers[top].lap).toBe(mine);
    expect(s.events.length).toBe(n);
    s.step(1);
    expect(s.events.slice(n).filter((e) => e.type === 'lap' && e.racerId === by)).toHaveLength(1);
    expect(s.events.slice(n).filter((e) => e.type === 'lap' && e.racerId === top)).toHaveLength(0);
    expect(s.rm.racers[by].lap).toBe(lap + 1);
    // Ce tour-là, partagé, n'est le meilleur tour de personne.
    expect(s.rm.lastLapOf(by)).toBeGreaterThan(0);
    expect(s.rm.bestLapOf(by)).not.toBe(s.rm.lastLapOf(by));
  });
});

describe('Coup d’État — records', () => {
  const store = (): Storage => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage;
  };
  it('ni le tour en cours ni le temps de course ne comptent ; un tour entier fait ensuite, si', () => {
    const book = new RecordBook(store());
    const s = new RaceRecordSession(book, { trackId: 'berlin', difficulty: '150cc', laps: 3, humans: [{ racerId: 0, characterId: 'attal' }] });
    s.swapped(0);
    s.swapped(5); // un bot : ignoré
    expect(s.lap(0, 12, 12)).toBeNull();
    expect(s.lap(0, 60, 48)?.lapTime).toBe(48);
    const f = s.finish(0, 60);
    expect(f?.totalRank).toBe(0);
    expect(book.bestLap('berlin', '150cc')?.time).toBe(48);
    expect(book.bestTotal('berlin', '150cc', 3)).toBeNull();
    const t = new RaceRecordSession(book, { trackId: 'berlin', difficulty: '150cc', laps: 1, humans: [{ racerId: 0, characterId: 'attal' }] });
    t.swapped(0);
    t.lap(0, 5, 5);
    expect(t.finish(0, 5)).toBeNull();
    expect(book.bestLap('berlin', '150cc')?.time).toBe(48);
  });
});

describe('Coup d’État — textes', () => {
  it('au plus 90 caractères, dans les trois langues ; ni arme, ni armée, ni révolte', () => {
    for (const d of [fr, en, de] as unknown as Record<string, string>[]) {
      const keys = Object.keys(d).filter((k) => /coup(Etat|In|Soon|By|You|Top|Lost|Refused|Other)/.test(k));
      expect(keys).toHaveLength(12);
      for (const k of keys) {
        expect(d[k].length, k).toBeLessThanOrEqual(90);
        expect(d[k], k).not.toMatch(/arm[ée]e|soldat|tank|gun|army|panzer|waffe|militär|putsch/i);
      }
      expect(d['hud.coupIn'].length).toBeLessThan(30);
    }
  });
});

describe('Coup d’État — courses de bots', () => {
  for (const mode of ['simple', 'teams', 'douze'] as const) {
    it(`${mode} : les bots le lancent tout de suite, l’échange se fait, tout le monde repart`, () => {
      const s = race(mode === 'teams' ? { teams: ['auto'] } : mode === 'douze' ? { bots: 11 } : {});
      s.step(8);
      for (let k = 0; k < 3; k++) {
        const i = s.last();
        s.rm.racers[i].item = 'coupEtat';
        s.rm.racers[i].rouletteTime = 0;
        s.step(16);
      }
      expect(s.events.filter((e) => e.type === 'itemUse' && e.power === 'coupEtat').length).toBeGreaterThanOrEqual(3);
      expect(s.coups(1).length).toBeGreaterThanOrEqual(2);
      const from = s.rm.racers.map((r) => r.progress);
      s.step(12);
      s.rm.racers.forEach((r, i) => expect(r.finished || r.progress > from[i] + 60, `kart ${i}`).toBe(true));
    }, 120_000);
  }
});
