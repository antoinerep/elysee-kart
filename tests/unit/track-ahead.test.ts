/** Circuit construit d'avance : annulation, un seul à la fois, libération, choix changé au dernier moment ; départ en ligne. */
import { describe, expect, it, vi } from 'vitest';
import { runSteps, timedSteps, type Steps } from '../../src/core/steps';
import { TrackAhead } from '../../src/core/TrackAhead';

function setup(steps = 3): { ahead: TrackAhead<string>; log: string[] } {
  const log: string[] = [];
  const ahead = new TrackAhead<string>(
    function* (id): Steps<string> {
      for (let i = 1; i <= steps; i++) {
        log.push(`${id}${i}`);
        yield;
      }
      return id.toUpperCase();
    },
    (made) => log.push(`libère ${made}`),
  );
  return { ahead, log };
}
const finish = (a: TrackAhead<string>): void => {
  while (!a.step());
};

describe('circuit construit d’avance', () => {
  it('avance d’une étape à la fois, puis ne fait plus rien', () => {
    const { ahead, log } = setup();
    ahead.want('a');
    expect(log).toEqual([]);
    expect(ahead.step()).toBe(false);
    expect(log).toEqual(['a1']);
    finish(ahead);
    expect([ahead.value, log.length]).toEqual(['A', 3]);
    for (let i = 0; i < 5; i++) expect(ahead.step()).toBe(true);
    ahead.want('a'); // même choix : rien à refaire
    expect([ahead.value, log.length]).toEqual(['A', 3]);
  });

  it('choix changé en route : l’ancien s’arrête, sans rien à libérer', () => {
    const { ahead, log } = setup();
    ahead.want('a');
    ahead.step();
    ahead.want('b');
    finish(ahead);
    expect(log).toEqual(['a1', 'b1', 'b2', 'b3']);
    expect(ahead.value).toBe('B');
  });

  it('un seul circuit d’avance : le précédent, fini, est libéré une fois', () => {
    const { ahead, log } = setup(1);
    for (const id of ['a', 'b', 'c']) {
      ahead.want(id);
      finish(ahead);
    }
    expect(log).toEqual(['a1', 'libère A', 'b1', 'libère B', 'c1']);
    ahead.want(null);
    ahead.want(null);
    expect(log.slice(5)).toEqual(['libère C']);
    expect([ahead.id, ahead.value, ahead.step()]).toEqual([null, null, true]);
  });

  it('pris : fini d’une traite s’il était commencé, jamais libéré, puis oublié', () => {
    const { ahead, log } = setup();
    ahead.want('a');
    ahead.step();
    expect(ahead.take('a')).toBe('A');
    ahead.want(null);
    expect(log).toEqual(['a1', 'a2', 'a3']);
    ahead.want('a');
    finish(ahead);
    expect(log.length).toBe(6); // une nouvelle construction, pas celle déjà prise
  });

  it('autre circuit au dernier moment : rien n’est donné, celui d’avance est libéré', () => {
    const { ahead, log } = setup(1);
    ahead.want('a');
    finish(ahead);
    expect(ahead.take('b')).toBeNull();
    expect(log).toEqual(['a1', 'libère A']);
    expect(ahead.take('a')).toBeNull();
  });

  it('échec : signalé, puis nouvelle construction à la demande suivante', () => {
    let broken = true;
    const drop = vi.fn();
    const ahead = new TrackAhead<string>(function* (id): Steps<string> {
      yield;
      if (broken) throw new Error('raté');
      return id;
    }, drop);
    ahead.want('a');
    ahead.step();
    expect(() => ahead.step()).toThrow('raté');
    expect(ahead.id).toBeNull();
    broken = false;
    ahead.want('a');
    expect(ahead.take('a')).toBe('a');
    expect(drop).not.toHaveBeenCalled();
  });

  it('budget par image : plusieurs petites étapes, la main rendue dès qu’il est dépassé', () => {
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    const costs = [4, 4, 4, 90, 4, 4];
    const seen: number[] = [];
    const ahead = new TrackAhead<string>(
      function* (id): Steps<string> {
        for (const ms of costs) {
          now += ms;
          seen.push(ms);
          yield;
        }
        return id;
      },
      () => {},
    );
    ahead.want('a');
    const frames: number[] = [];
    for (let done = false; !done; ) {
      const t0 = now;
      done = ahead.step(12);
      frames.push(now - t0);
      now += 16; // la démo du menu tourne entre deux images
    }
    clock.mockRestore();
    expect(frames).toEqual([12, 90, 8]);
    expect(seen).toEqual(costs);
  });

  it('durée d’une construction étalée : le calcul seul, pas les images entre deux étapes', () => {
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    let ms = 0;
    const steps = timedSteps(
      (function* (): Steps<string> {
        now += 30;
        yield;
        now += 20;
        return 'fini';
      })(),
      (v) => (ms = v),
    );
    steps.next();
    now += 5000;
    expect(runSteps(steps)).toBe('fini');
    clock.mockRestore();
    expect(ms).toBe(50);
  });
});
