/**
 * Interrupteur « Aides débutant » d'un joueur local (écran du pilote, `Menus.ts`). Pas un réglage de plus : il écrit ceux
 * du panneau « Accessibilité » (direction et drift dans `a11yPrefs.ts`, gaz dans `keyBindings.ts`) et son état s'en déduit.
 *
 * À l'activation, les valeurs d'avant sont gardées (`elysee-kart.beginner.v1`) jusqu'à la désactivation, qui les rend.
 * Un réglage changé à la main entre-temps est laissé tel quel.
 */
import { getKeyConfig, onKeysChange, setKeyConfig } from '../core/keyBindings';
import { STEER_ASSIST_ORDER, getA11yPrefs, onA11yChange, updateA11yPrefs, type SteerAssistLevel } from './a11yPrefs';

export const BEGINNER_STORAGE_KEY = 'elysee-kart.beginner.v1';
/** « Forte » : deux fois l'autorité de « Légère » et rappel vers le centre triple (`ASSIST_*`, tuning) ; le joueur qui braque garde la main. */
export const BEGINNER_STEER: SteerAssistLevel = 'strong';

interface Aids {
  steer: SteerAssistLevel;
  drift: boolean;
  gas: boolean;
}
/** Réglages d'avant l'activation ; `set` : niveau de direction écrit par l'interrupteur. */
interface Before extends Aids {
  set: SteerAssistLevel;
}
type Slot = 'p1' | 'p2';
const slot = (player: number): Slot => (player === 1 ? 'p2' : 'p1');

function loadAll(): Partial<Record<Slot, Before>> {
  const out: Partial<Record<Slot, Before>> = {};
  try {
    const o = JSON.parse(globalThis.localStorage?.getItem(BEGINNER_STORAGE_KEY) ?? '{}') as Record<string, Partial<Before> | undefined> | null;
    for (const s of ['p1', 'p2'] as const) {
      const b = o?.[s];
      if (b && STEER_ASSIST_ORDER.includes(b.steer as SteerAssistLevel) && STEER_ASSIST_ORDER.includes(b.set as SteerAssistLevel))
        out[s] = { steer: b.steer as SteerAssistLevel, drift: b.drift === true, gas: b.gas === true, set: b.set as SteerAssistLevel };
    }
  } catch {
    /* stockage indisponible ou illisible : rien à rendre */
  }
  return out;
}

function saveBefore(player: number, b: Before | undefined): void {
  const all = loadAll();
  if (b) all[slot(player)] = b;
  else delete all[slot(player)];
  try {
    if (Object.keys(all).length) globalThis.localStorage?.setItem(BEGINNER_STORAGE_KEY, JSON.stringify(all));
    else globalThis.localStorage?.removeItem(BEGINNER_STORAGE_KEY);
  } catch {
    /* stockage indisponible */
  }
}

function read(player: number): Aids {
  const p = getA11yPrefs().players[player];
  return { steer: p.steer, drift: p.autoDrift, gas: getKeyConfig().autoGas[player] };
}

function write(player: number, a: Aids): void {
  updateA11yPrefs((p) => (p.players[player] = { steer: a.steer, autoDrift: a.drift }));
  const c = getKeyConfig();
  const autoGas: [boolean, boolean] = [c.autoGas[0], c.autoGas[1]];
  autoGas[player] = a.gas;
  setKeyConfig({ ...c, autoGas });
}

const allOn = (a: Aids): boolean => a.steer !== 'off' && a.drift && a.gas;

/** Les trois aides sont-elles actives pour ce joueur (0 = J1, 1 = J2), quel que soit l'écran qui les a réglées ? */
export function beginnerAidsOn(player: number): boolean {
  return allOn(read(player));
}

export function setBeginnerAids(player: number, on: boolean): void {
  const now = read(player);
  if (on === allOn(now)) return;
  const before = loadAll()[slot(player)];
  if (on) {
    // Un niveau de direction déjà choisi par le joueur est respecté.
    const steer = now.steer === 'off' ? BEGINNER_STEER : now.steer;
    // Restes d'une activation dont une aide a été coupée à la main : les autres gardent leur valeur d'origine.
    saveBefore(player, {
      steer: before && now.steer === before.set ? before.steer : now.steer,
      drift: before && now.drift ? before.drift : now.drift,
      gas: before && now.gas ? before.gas : now.gas,
      set: steer,
    });
    write(player, { steer, drift: true, gas: true });
    return;
  }
  const back: Aids = before
    ? { steer: now.steer === before.set ? before.steer : now.steer, drift: before.drift, gas: before.gas }
    : { steer: 'off', drift: false, gas: false }; // les trois mises à la main : tout couper
  if (before && allOn(back)) back.steer = before.steer; // sinon l'interrupteur resterait allumé
  saveBefore(player, undefined);
  write(player, back);
}

/** Réglages changés, ici ou dans un autre écran. */
export function onBeginnerAidsChange(fn: () => void): void {
  onA11yChange(fn);
  onKeysChange(fn);
}
