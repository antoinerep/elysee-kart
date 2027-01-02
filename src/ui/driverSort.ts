/** Joueurs qui rangent les pilotes de A à Z plutôt que par groupe (J1, J2) : l'écran de choix rouvre ainsi. */
const KEY = 'elysee-kart.driver-sort';
type Pair = [boolean, boolean];

function load(): Pair {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(l) ? [l[0] === 'az', l[1] === 'az'] : [false, false];
  } catch {
    return [false, false];
  }
}

export const sortsAz = (player: 0 | 1): boolean => load()[player];

export function saveSortAz(player: 0 | 1, az: boolean): void {
  try {
    const l = load();
    if (l[player] === az) return;
    l[player] = az;
    localStorage.setItem(KEY, JSON.stringify(l.map((x) => (x ? 'az' : 'group'))));
  } catch {
    /* stockage indisponible */
  }
}
