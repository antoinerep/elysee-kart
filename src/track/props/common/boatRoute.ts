/**
 * Route d'un bateau : une ligne brisée aux angles arrondis, parcourue sans à-coup. Le bateau ralentit dans les virages et son
 * cap suit la corde entre sa poupe et sa proue. Tout est calculé à la construction : `place` lit une table (fonction pure du
 * temps de course, aucune allocation).
 */
/** Sommet de la route : x, z (m) et rayon de l'arrondi (m). */
export type Waypoint = readonly [x: number, z: number, radius: number];

export interface BoatRouteOptions {
  /** Vitesse de croisière (m/s) et vitesse de virage maximale (rad/s). */
  speed: number;
  turn: number;
  /** Demi-longueur de la coque (m). */
  half: number;
  /** Route ouverte : arrivé au bout, le bateau reprend au début. À réserver aux bouts cachés de toute la piste. */
  open?: boolean;
}

export interface BoatPose {
  x: number;
  z: number;
  /** Cap (rad), proue vers +z à 0. */
  yaw: number;
}

export interface BoatRoute {
  /** Durée (s) d'un parcours complet. */
  period: number;
  place(time: number, out: BoatPose): BoatPose;
}

/** Pas (m) du tracé, pas visé (s) de la table et accélération (m/s²). */
const DS = 0.5;
const DT = 0.25;
const ACCEL = 0.4;

/** Points tous les `DS` m le long de la ligne aux angles arrondis. */
function trace(way: ReadonlyArray<Waypoint>, open: boolean): Array<[number, number]> {
  const n = way.length;
  const raw: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const [x, z, r] = way[i];
    if (open && (i === 0 || i === n - 1)) {
      raw.push([x, z]);
      continue;
    }
    const [px, pz] = way[(i + n - 1) % n];
    const [qx, qz] = way[(i + 1) % n];
    const la = Math.hypot(x - px, z - pz);
    const lb = Math.hypot(qx - x, qz - z);
    const [ax, az, bx, bz] = [(x - px) / la, (z - pz) / la, (qx - x) / lb, (qz - z) / lb];
    const bend = Math.atan2(ax * bz - az * bx, ax * bx + az * bz);
    // l'arrondi prend au plus la moitié de chaque côté
    const cut = Math.min(r * Math.tan(Math.abs(bend) / 2), la / 2, lb / 2);
    if (cut < 1e-3) {
      raw.push([x, z]);
      continue;
    }
    const radius = cut / Math.tan(Math.abs(bend) / 2);
    const s = Math.sign(bend);
    const [sx, sz] = [x - ax * cut, z - az * cut];
    const [cx, cz] = [sx - az * s * radius, sz + ax * s * radius];
    const steps = Math.max(1, Math.ceil((Math.abs(bend) * radius) / DS));
    for (let k = 0; k <= steps; k++) {
      const a = (bend * k) / steps;
      const [ox, oz] = [sx - cx, sz - cz];
      raw.push([cx + ox * Math.cos(a) - oz * Math.sin(a), cz + ox * Math.sin(a) + oz * Math.cos(a)]);
    }
  }
  if (!open) raw.push([...raw[0]]);
  // abscisses régulières
  const cum = [0];
  for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = cum[cum.length - 1];
  const m = Math.round(total / DS);
  const out: Array<[number, number]> = [];
  for (let k = 0, i = 1; k <= m; k++) {
    const d = (total * k) / m;
    while (i < raw.length - 1 && cum[i] < d) i++;
    const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    out.push([raw[i - 1][0] + (raw[i][0] - raw[i - 1][0]) * f, raw[i - 1][1] + (raw[i][1] - raw[i - 1][1]) * f]);
  }
  return out;
}

export function boatRoute(way: ReadonlyArray<Waypoint>, { speed, turn, half, open = false }: BoatRouteOptions): BoatRoute {
  const pts = trace(way, open);
  const m = pts.length - 1; // pts[m] = pts[0] sur une boucle
  const ds = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) || DS;
  const at = (i: number): [number, number] => pts[open ? Math.max(0, Math.min(m, i)) : ((i % m) + m) % m];
  // cap : corde poupe-proue, déroulé (aucun saut de 2π)
  const reach = Math.max(1, Math.round(half / ds));
  const yaw: number[] = [];
  for (let i = 0; i <= m; i++) {
    const [a, b] = [at(i - reach), at(i + reach)];
    let y = Math.atan2(b[0] - a[0], b[1] - a[1]);
    if (i) y += Math.PI * 2 * Math.round((yaw[i - 1] - y) / (Math.PI * 2));
    yaw.push(y);
  }
  // allure : croisière, réduite dans les virages, montée et baissée en douceur (deux tours pour refermer la boucle)
  const v: number[] = [];
  for (let i = 0; i < m; i++) v.push(Math.min(speed, (turn * ds) / Math.max(1e-6, Math.abs(yaw[i + 1] - yaw[i]))));
  const ease = (i: number, from: number): void => void (v[i] = Math.min(v[i], Math.sqrt(v[from] ** 2 + 2 * ACCEL * ds)));
  for (let k = 1; k < 2 * m; k++) if (!open || k % m) ease(k % m, (k - 1) % m);
  for (let k = 2 * m - 2; k >= 0; k--) if (!open || (k + 1) % m) ease(k % m, (k + 1) % m);
  const clock = [0];
  for (let i = 0; i < m; i++) clock.push(clock[i] + ds / v[i]);
  const period = clock[m];

  // table à pas de temps constant : x, z, cap
  const n = Math.ceil(period / DT);
  const table = new Float32Array((n + 1) * 3);
  for (let k = 0, i = 1; k <= n; k++) {
    const t = (period * k) / n;
    while (i < m && clock[i] < t) i++;
    const f = (t - clock[i - 1]) / (clock[i] - clock[i - 1]);
    table[k * 3] = pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f;
    table[k * 3 + 1] = pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f;
    table[k * 3 + 2] = yaw[i - 1] + (yaw[i] - yaw[i - 1]) * f;
  }
  return {
    period,
    place(time, out) {
      const u = ((((time / period) % 1) + 1) % 1) * n;
      const k = Math.min(n - 1, Math.floor(u));
      const f = u - k;
      const j = k * 3;
      out.x = table[j] + (table[j + 3] - table[j]) * f;
      out.z = table[j + 1] + (table[j + 4] - table[j + 1]) * f;
      out.yaw = table[j + 2] + (table[j + 5] - table[j + 2]) * f;
      return out;
    },
  };
}
