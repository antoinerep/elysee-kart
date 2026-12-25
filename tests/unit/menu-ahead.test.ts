/** Ville construite d'avance sur l'écran du circuit : quand, laquelle, une seule en mémoire, rien de refait. */
import { describe, expect, it } from 'vitest';
import { AHEAD_IDLE_S, aheadMove, savesData, type AheadView } from '../../src/core/menuAhead';
import { TrackAhead } from '../../src/core/TrackAhead';

const view = (over: Partial<AheadView> = {}): AheadView => ({
  screen: 'track',
  idle: AHEAD_IDLE_S,
  busy: false,
  choice: () => 'paris',
  built: () => false,
  failed: null,
  crowded: false,
  ...over,
});

describe('ville préparée sur l’écran du circuit', () => {
  it('attend que le joueur ne touche à rien, sans panneau ni départ en cours', () => {
    expect(aheadMove(view())).toBe('build');
    expect(aheadMove(view({ idle: AHEAD_IDLE_S - 0.1 }))).toBe('wait');
    expect(aheadMove(view({ busy: true }))).toBe('wait');
    expect(aheadMove(view({ choice: () => null }))).toBe('wait');
    expect(aheadMove(view({ failed: 'paris' }))).toBe('wait');
    expect(aheadMove(view({ failed: 'lyon' }))).toBe('build');
  });

  it('libérée en quittant le choix, gardée le temps de changer de pilote ; la ville affichée part avant sur téléphone', () => {
    for (const screen of ['title', 'play', null]) expect(aheadMove(view({ screen }))).toBe('drop');
    expect(aheadMove(view({ screen: 'character' }))).toBe('wait');
    expect(aheadMove(view({ crowded: true }))).toBe('clear');
    expect(aheadMove(view({ crowded: true, built: () => true }))).toBe('wait'); // même ville rejouée : rien à refaire
  });

  it('choix changé en cours : une construction par choix, l’ancienne libérée, jamais la mauvaise ville au départ', () => {
    const log: string[] = [];
    const ahead = new TrackAhead<string>(
      function* (id) {
        log.push(id);
        yield;
        return id;
      },
      (made) => log.push(`libère ${made}`),
    );
    let choice = 'paris';
    const v = view({ choice: () => choice, built: (k) => ahead.id === k && ahead.value !== null });
    const frames = (n: number): void => {
      for (let i = 0; i < n; i++)
        if (aheadMove(v) === 'build') {
          ahead.want(choice);
          ahead.step();
        }
    };
    frames(10);
    choice = 'lyon:mirror';
    frames(1); // en cours
    choice = 'lyon';
    frames(10);
    expect(log).toEqual(['paris', 'libère paris', 'lyon:mirror', 'lyon']);
    expect(ahead.take('caventou')).toBeNull();
    expect([log.at(-1), ahead.value]).toEqual(['libère lyon', null]);
  });

  it('économie de données annoncée par le navigateur', () => {
    expect([savesData({}), savesData({ connection: { saveData: false } }), savesData({ connection: { saveData: true } })]).toEqual([false, false, true]);
  });
});
