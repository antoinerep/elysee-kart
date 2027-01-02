/** Choix des pilotes à deux : deux curseurs indépendants (`ui/duoPick.ts`) et touches de chacun (`duoKey`). */
import { describe, expect, it } from 'vitest';
import { Input } from '../../src/core/Input';
import { arrowsPlayer, defaultKeyConfig, duoKey, rebind, setKeyConfig, type KeyConfig } from '../../src/core/keyBindings';
import { DuoPick, type DuoWho } from '../../src/ui/duoPick';

/** 10 cartes en rangées de 4 ; 8 = verrouillé, 9 = « + Mon pilote », 5 = sans boussole en Coalitions. */
const make = (o: { teams?: boolean; arrows?: DuoWho; random?: number } = {}): DuoPick => {
  const d = new DuoPick(
    {
      rows: () => [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9]],
      turn: (p, step) => 4 + p * 2 + (step > 0 ? 1 : 0),
      playable: (i) => i < 8,
      drawable: (i) => i !== 7,
      isPlus: (i) => i === 9,
      freeCamp: (i) => !!o.teams && i === 5,
    },
    () => o.arrows ?? -1,
    () => o.random ?? 0,
  );
  d.restart(0, 1);
  return d;
};
const key = (c: KeyConfig, code: string) => duoKey(code, c.p1, c.p2);

describe('deux curseurs', () => {
  it('déplacement indépendant, en boucle dans une rangée, même carte permise', () => {
    const d = make();
    d.nav('down', 0);
    d.nav('right', 1);
    expect(d.at).toEqual([4, 2]);
    d.nav('left', 1);
    d.nav('left', 1);
    d.nav('left', 1);
    expect(d.at).toEqual([4, 9]);
    d.restart(3, 3);
    expect(d.at).toEqual([3, 3]);
  });

  it('pilote pris : refusé à l’autre, libre de nouveau après annulation ; verrouillé refusé', () => {
    const d = make();
    d.restart(2, 2);
    expect(d.nav('confirm', 1)).toEqual({ event: 'ready', player: 1 });
    expect(d.takenFor(0, 2)).toBe(true);
    expect(d.nav('confirm', 0).event).toBe('refused');
    expect(d.stage).toEqual(['pick', 'ready']);
    expect(d.nav('confirm', 1).event).toBe('undone'); // la même touche annule
    expect(d.nav('confirm', 0).event).toBe('ready');
    d.restart(8, 9);
    expect(d.nav('confirm', 0).event).toBe('refused');
    expect(d.nav('confirm', 1).event).toBe('plus');
  });

  it('prêt : le curseur ne bouge plus ; les deux prêts : Entrée passe à la suite', () => {
    const d = make();
    d.nav('confirm', 0);
    d.nav('right', 0);
    expect(d.at[0]).toBe(0);
    expect(d.bothReady).toBe(false);
    d.nav('confirm', 1);
    expect(d.bothReady).toBe(true);
    expect(d.nav('confirm').event).toBe('finish');
  });

  it('Échap : dernier choix validé d’abord, puis l’autre, puis quitter ; B de la manette : le sien', () => {
    const d = make();
    d.nav('confirm', 1);
    d.nav('confirm', 0);
    expect(d.nav('back')).toEqual({ event: 'undone', player: 0 });
    expect(d.nav('back', 0).event).toBe('none'); // J2 est prêt : on ne lui ferme pas l'écran
    expect(d.nav('back', 1)).toEqual({ event: 'undone', player: 1 });
    expect(d.nav('back').event).toBe('leave');
  });

  it('sans joueur désigné : au premier pas prêt ; Entrée d’abord à celui qui a les flèches', () => {
    const d = make();
    d.nav('down');
    expect(d.at).toEqual([4, 1]);
    d.nav('confirm');
    d.nav('down');
    expect(d.at).toEqual([4, 5]);
    const a = make({ arrows: 1 });
    expect(a.nav('confirm')).toEqual({ event: 'ready', player: 1 });
    expect(a.nav('confirm')).toEqual({ event: 'ready', player: 0 });
  });

  it('onglets au-dessus de la grille : chacun change les siens, sans bouger l’autre', () => {
    const d = make();
    d.nav('up', 0);
    expect(d.zone).toEqual(['tabs', 'grid']);
    d.nav('right', 0);
    expect(d.at).toEqual([5, 1]);
    expect(d.zone[0]).toBe('tabs'); // encore à droite : l'onglet suivant
    d.nav('down', 0);
    expect([d.zone[0], d.at[0]]).toEqual(['grid', 5]);
    d.nav('up', 1);
    d.nav('left', 1);
    expect(d.at).toEqual([5, 6]);
    expect(d.nav('confirm', 1).event).toBe('moved'); // revient aux pilotes, ne valide rien
    expect([d.zone[1], d.stage[1]]).toEqual(['grid', 'pick']);
    d.nav('confirm', 0);
    d.nav('up', 0);
    expect(d.zone[0]).toBe('grid'); // prêt : plus rien ne bouge
  });

  it('sous la grille : aides et « Au hasard », chacun les siens', () => {
    const d = make();
    d.nav('up', 0);
    d.nav('up', 0);
    expect(d.zone).toEqual(['aids', 'grid']);
    expect(d.nav('confirm', 0).event).toBe('aids');
    d.nav('right', 0);
    d.nav('confirm', 0);
    expect(d.at[0]).toBe(2); // ni le sien (0), ni celui de J2 (1)
    expect(d.zone[0]).toBe('grid');
    expect(d.stage[0]).toBe('pick'); // tiré, pas validé
  });

  it('Coalitions : camp choisi avec ses touches, en même temps que l’autre', () => {
    const d = make({ teams: true });
    d.restart(5, 5);
    expect(d.nav('confirm', 0).event).toBe('camp');
    expect(d.takenFor(1, 5)).toBe(true);
    d.nav('left', 1);
    d.nav('left', 0);
    expect(d.at).toEqual([5, 4]);
    expect(d.camp).toEqual(['gauche', 'auto']);
    expect(d.nav('confirm', 0).event).toBe('ready');
    expect(d.nav('confirm', 1).event).toBe('ready'); // camp imposé : pas d'étape
    expect(d.bothReady).toBe(true);
  });

  it('souris : chaque moitié agit pour son joueur, dans n’importe quel ordre ; un pilote pris n’attire pas le curseur', () => {
    const d = make();
    d.point(1, 6);
    expect(d.at).toEqual([0, 6]);
    expect(d.click(1, 6)).toBe('ready');
    expect(d.stage).toEqual(['pick', 'ready']);
    expect(d.point(0, 6)).toBe('none');
    expect(d.click(0, 6)).toBe('refused');
    expect(d.at[0]).toBe(0);
    expect(d.click(0, 3)).toBe('ready');
  });

  it('souris : déjà prêt, une autre carte ou un onglet change d’avis ; sa propre carte ne fait rien', () => {
    const d = make();
    d.click(0, 2);
    d.click(1, 6);
    expect(d.click(0, 2)).toBe('none');
    expect(d.click(0, 6)).toBe('refused');
    expect(d.click(0, 8)).toBe('refused'); // verrouillé : il garde son pilote
    expect([d.at[0], d.stage[0]]).toEqual([2, 'ready']);
    expect(d.click(0, 3)).toBe('ready');
    expect(d.at[0]).toBe(3);
    d.browse(0, 5);
    expect([d.at[0], d.stage[0], d.stage[1]]).toEqual([5, 'pick', 'ready']);
  });
});

describe('touches du choix à deux', () => {
  it('par défaut : directions et drift de chacun, flèches et Entrée en secours, le reste sans effet', () => {
    const c = defaultKeyConfig();
    expect(key(c, 'KeyW')).toEqual({ player: 0, action: 'up' });
    expect(key(c, 'Space')).toEqual({ player: 0, action: 'confirm' });
    expect(key(c, 'KeyL')).toEqual({ player: 1, action: 'right' });
    expect(key(c, 'Semicolon')).toEqual({ player: 1, action: 'confirm' });
    expect(key(c, 'ArrowLeft')).toEqual({ player: -1, action: 'left' });
    expect(key(c, 'Enter')).toEqual({ player: -1, action: 'confirm' });
    expect(key(c, 'Escape')).toEqual({ player: -1, action: 'back' });
    for (const k of ['KeyV', 'KeyM', 'KeyQ', 'KeyU', 'KeyT']) expect(key(c, k), k).toBeNull();
    expect(arrowsPlayer(c)).toBe(-1);
  });

  it('préréglage « flèches » : elles sont à J2, pas de secours pour J1', () => {
    const c = defaultKeyConfig('arrows');
    expect(key(c, 'ArrowLeft')).toEqual({ player: 1, action: 'left' });
    expect(key(c, 'Slash')).toEqual({ player: 1, action: 'confirm' });
    expect(arrowsPlayer(c)).toBe(1);
  });

  it('touches personnalisées suivies ; une flèche prise éteint les autres', () => {
    let c = rebind(defaultKeyConfig(), 0, 'left', 'KeyT').config;
    c = rebind(c, 0, 'drift', 'KeyZ').config;
    expect(key(c, 'KeyT')).toEqual({ player: 0, action: 'left' });
    expect(key(c, 'KeyA')).toBeNull();
    expect(key(c, 'KeyZ')).toEqual({ player: 0, action: 'confirm' });
    expect(key(c, 'Space')).toBeNull();
    c = rebind(c, 1, 'item', 'ArrowUp').config;
    expect(key(c, 'ArrowUp')).toBeNull();
    expect(key(c, 'ArrowLeft')).toBeNull();
  });

  it('Input : chaque action porte son joueur ; menus communs à la sortie, course intacte', () => {
    setKeyConfig(defaultKeyConfig());
    const ls = new Map<string, (e: unknown) => void>();
    const input = new Input({ addEventListener: (k: string, f: (e: unknown) => void) => ls.set(k, f) } as unknown as Window);
    const press = (code: string): [string | null, number] => {
      ls.get('keydown')!({ code, repeat: false, preventDefault: () => undefined });
      ls.get('keyup')!({ code });
      return [input.nextMenuAction(), input.menuPlayer];
    };
    input.setDuoMenu(true);
    expect(input.players).toBe(2);
    expect(press('KeyA')).toEqual(['left', 0]);
    expect(press('KeyI')).toEqual(['up', 1]);
    expect(press('Semicolon')).toEqual(['confirm', 1]);
    expect(press('ArrowDown')).toEqual(['down', -1]);
    expect(press('KeyU')).toEqual([null, -1]);
    input.setDuoMenu(false);
    expect(input.players).toBe(1);
    expect(press('KeyA')).toEqual(['left', -1]);
    expect(press('KeyI')).toEqual([null, -1]);
    input.setDuoMenu(true);
    input.setDuoMenu(false, false); // la course a commencé
    expect(input.players).toBe(2);
  });
});
