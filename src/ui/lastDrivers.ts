/** Derniers pilotes validés à l'écran de choix (J1, J2) : il rouvre dessus, même après un rechargement. */
export const LAST_DRIVERS_KEY = 'elysee-kart.last-drivers';

export function loadLastDrivers(): (string | undefined)[] {
  try {
    const l = JSON.parse(localStorage.getItem(LAST_DRIVERS_KEY) ?? '[]') as unknown;
    return Array.isArray(l) ? l.slice(0, 2).map((x) => (typeof x === 'string' ? x : undefined)) : [];
  } catch {
    return [];
  }
}

export function saveLastDriver(player: number, id: string): void {
  try {
    const l = loadLastDrivers();
    l[player] = id;
    localStorage.setItem(LAST_DRIVERS_KEY, JSON.stringify([l[0] ?? null, l[1] ?? null]));
  } catch {
    /* stockage indisponible */
  }
}
