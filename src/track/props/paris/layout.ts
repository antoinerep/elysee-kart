/**
 * Paris — tracé « tortue » (lignes droites + arcs de cercle) → points de contrôle de la spline.
 *
 * Repère carte : x = est, z = sud (vu de dessus, nord en haut). Cap θ (degrés) : direction (cos θ, sin θ)
 * dans le plan (x, z) ; θ croissant = virage à DROITE du pilote (cf. TrackBuilder : right = (−tz, tx)).
 *
 * Deux longueurs libres (descente de la Butte, cap ouest ; rue de l'Élysée, cap sud) sont résolues pour
 * fermer exactement la boucle sur le point de départ (Concorde, cap ouest). Les « repères » (markers)
 * nommés servent à placer pads, tremplins, boîtes, checkpoints, zones de pavés et monuments.
 */

export type LayoutSeg =
  | { kind: 'S'; len: number; y?: number; mark?: string }
  | { kind: 'A'; deg: number; r: number; y?: number; mark?: string };

export interface LayoutMarker {
  /** Abscisse curviligne (m) le long du tracé tortue. */
  s: number;
  x: number;
  z: number;
  y: number;
  /** Cap (degrés). */
  heading: number;
}

export interface LayoutResult {
  points: Array<[number, number, number]>;
  length: number;
  markers: Record<string, LayoutMarker>;
  /** Centres des arcs nommés (rond-point de l'Étoile, escaliers…). */
  centers: Record<string, { x: number; z: number; r: number }>;
}

/** Pas max entre deux points de contrôle (m). */
const STEP = 5;

/** Cap de départ : ouest (Champs-Élysées). */
export const PARIS_START_HEADING = 180;
export const PARIS_BASE_Y = 3;
/** Longueur de la voie sur berge (hors rampe). */
export const PARIS_QUAIS_LEN = 120;

/**
 * Variante « Paris un jour de grève » : la descente de la Butte (cap est) est barrée sur sa partie centrale ;
 * détour par la rue parallèle au nord (chicane gauche-droite, rue parallèle, droite-gauche, retour sur l'axe
 * avant le faubourg). `d1` laisse atterrir le grand tremplin avant le premier virage. La longueur de la rue
 * parallèle (`greve`) est la longueur libre résolue pour fermer la boucle.
 */
export const PARIS_STRIKE = {
  /** Ligne droite après la crête avant le détour (m). */
  d1: 55,
  /** Rayon des 4 virages du détour (m). */
  r: 18,
  /** Tronçon droit des branches nord-sud (m) ; décalage de la rue parallèle = 2r + jog. */
  jog: 14,
  /** Ligne droite entre la sortie du détour et le faubourg (m). */
  d3: 15,
} as const;

/**
 * Séquence du tracé. `free` : index des deux segments droits dont la longueur est résolue.
 * Les commentaires reprennent la numérotation de DESIGN.md §7.6.
 */
function sequence(freeA: number, freeB: number, quais = PARIS_QUAIS_LEN, strike = false): LayoutSeg[] {
  const K = PARIS_STRIKE;
  const descent: LayoutSeg[] = strike
    ? [
        { kind: 'S', len: K.d1, mark: 'descent' },
        { kind: 'A', deg: -90, r: K.r, mark: 'greveIn' },
        { kind: 'S', len: K.jog, mark: 'greveJogA' },
        { kind: 'A', deg: 90, r: K.r, mark: 'greveTurnA' },
        { kind: 'S', len: freeA, mark: 'greve' },
        { kind: 'A', deg: 90, r: K.r, mark: 'greveTurnB' },
        { kind: 'S', len: K.jog, mark: 'greveJogB' },
        { kind: 'A', deg: -90, r: K.r, mark: 'greveOut' },
        { kind: 'S', len: K.d3, y: 4, mark: 'greveEnd' },
      ]
    : [{ kind: 'S', len: freeA, y: 4, mark: 'descent' }];
  return [
    // 1. Concorde (départ, cap ouest) puis 2. Champs-Élysées (montée +5 m)
    { kind: 'S', len: 60, y: 3, mark: 'concorde' },
    { kind: 'S', len: 280, y: 8, mark: 'champs' },
    // 3. Étoile : bretelle d'entrée à droite, ¾ de tour à gauche (île à gauche), bretelle de sortie
    { kind: 'A', deg: 90, r: 25, y: 8, mark: 'etoileIn' },
    { kind: 'A', deg: -270, r: 45, y: 8, mark: 'etoile' },
    { kind: 'A', deg: 90, r: 25, y: 8, mark: 'etoileOut' },
    // 4. Avenue d'Iéna → Trocadéro : descente −8 m, courbe à droite R 40 puis bascule vers la Seine
    { kind: 'S', len: 30, mark: 'iena' },
    { kind: 'A', deg: 30, r: 40, mark: 'ienaRight' },
    { kind: 'A', deg: -75, r: 40, mark: 'trocadero' },
    { kind: 'S', len: 45, mark: 'trocaderoOut' },
    // 5. Pont d'Iéna (franchit la Seine en diagonale) → Tour Eiffel, rive gauche (entre les 4 piliers)
    { kind: 'S', len: 160, y: 0, mark: 'pontIena' },
    { kind: 'A', deg: -45, r: 45, y: 0, mark: 'quaiTurn' },
    { kind: 'S', len: 170, y: 0, mark: 'eiffel' },
    // 6. Quais de Seine (voie sur berge) : tunnel court, rampe de remontée + petit tremplin
    { kind: 'S', len: quais, y: 0, mark: 'quais' },
    { kind: 'S', len: 55, y: 1.5, mark: 'quaiRamp' },
    // 7. Notre-Dame : boucle du parvis (demi-tour à gauche, l'île de la Cité au milieu)
    { kind: 'A', deg: -180, r: 26, y: 1.5, mark: 'notreDame' },
    // 8. Louvre : slalom autour de la pyramide, sortie par les guichets
    { kind: 'S', len: 15, y: 1.5, mark: 'louvre' },
    { kind: 'A', deg: -25, r: 45, y: 1.5, mark: 'slalom1' },
    { kind: 'A', deg: 50, r: 45, y: 1.5, mark: 'slalom2' },
    { kind: 'A', deg: -25, r: 45, y: 1.5, mark: 'slalom3' },
    { kind: 'S', len: 30, y: 1.5, mark: 'guichets' },
    // 9. Montmartre : montée pavée +14 m, deux courbes R 22
    { kind: 'S', len: 60, mark: 'montmartre' },
    { kind: 'A', deg: 45, r: 22, mark: 'mm1' },
    { kind: 'S', len: 50, mark: 'mm2' },
    { kind: 'A', deg: -15, r: 22, mark: 'mm3' },
    { kind: 'S', len: 50, mark: 'mm4' },
    // 10. Sommet : épingle serrée au pied du Sacré-Cœur. Les deux branches parallèles (26 m) encadrent
    //     les jardins et les escaliers de la Butte (raccourci), puis s'écartent. Grand tremplin à la bascule.
    { kind: 'A', deg: -30, r: 20, mark: 'butteIn' },
    { kind: 'S', len: 14, y: 16, mark: 'butteLegA' },
    { kind: 'A', deg: 180, r: 13, y: 17, mark: 'butte' },
    { kind: 'S', len: 14, y: 17, mark: 'butteLegB' },
    { kind: 'S', len: 12, y: 17, mark: 'crest' },
    ...descent,
    { kind: 'A', deg: -90, r: 30, mark: 'faubourg' },
    // 11. Palais de l'Élysée (ligne droite, cap nord)
    { kind: 'S', len: freeB, y: 3, mark: 'elysee' },
    // 12. Rue Royale → Concorde (virage à gauche R 30)
    { kind: 'A', deg: -90, r: 30, y: 3, mark: 'royale' },
    { kind: 'S', len: 40, y: 3, mark: 'concordeIn' },
  ];
}


function run(segs: LayoutSeg[]): LayoutResult {
  let x = 0;
  let z = 0;
  let h = PARIS_START_HEADING;
  let s = 0;
  const points: Array<[number, number, number]> = [];
  const ptS: number[] = [];
  const markers: Record<string, LayoutMarker> = {};
  const centers: Record<string, { x: number; z: number; r: number }> = {};
  // Hauteurs clés (s, y) : un segment avec `y` fixe la hauteur à sa fin ; interpolation linéaire en s.
  const keys: Array<[number, number]> = [[0, PARIS_BASE_Y]];
  const rad = Math.PI / 180;
  for (const seg of segs) {
    if (seg.mark) markers[seg.mark] = { s, x, z, y: 0, heading: h };
    if (seg.kind === 'S') {
      const n = Math.max(1, Math.ceil(seg.len / STEP));
      const dx = Math.cos(h * rad);
      const dz = Math.sin(h * rad);
      for (let i = 1; i <= n; i++) {
        const f = i / n;
        points.push([x + dx * seg.len * f, 0, z + dz * seg.len * f]);
        ptS.push(s + seg.len * f);
      }
      x += dx * seg.len;
      z += dz * seg.len;
      s += seg.len;
    } else {
      const side = Math.sign(seg.deg); // +1 droite, −1 gauche
      // centre : à droite (−sin θ, cos θ)·r pour un virage à droite
      const cx = x + -Math.sin(h * rad) * seg.r * side;
      const cz = z + Math.cos(h * rad) * seg.r * side;
      if (seg.mark) centers[seg.mark] = { x: cx, z: cz, r: seg.r };
      const arcLen = Math.abs(seg.deg) * rad * seg.r;
      const n = Math.max(2, Math.ceil(arcLen / STEP));
      const a0 = Math.atan2(z - cz, x - cx);
      for (let i = 1; i <= n; i++) {
        const f = i / n;
        const a = a0 + seg.deg * rad * f;
        points.push([cx + Math.cos(a) * seg.r, 0, cz + Math.sin(a) * seg.r]);
        ptS.push(s + arcLen * f);
      }
      const a = a0 + seg.deg * rad;
      x = cx + Math.cos(a) * seg.r;
      z = cz + Math.sin(a) * seg.r;
      h += seg.deg;
      s += arcLen;
    }
    if (seg.y !== undefined) keys.push([s, seg.y]);
  }
  markers.end = { s, x, z, y: 0, heading: h };
  const yAt = (q: number): number => {
    for (let k = 1; k < keys.length; k++) {
      const [s1, y1] = keys[k];
      if (q <= s1) {
        const [s0, y0] = keys[k - 1];
        return s1 > s0 ? y0 + ((y1 - y0) * (q - s0)) / (s1 - s0) : y1;
      }
    }
    return keys[keys.length - 1][1];
  };
  for (let i = 0; i < points.length; i++) points[i][1] = yAt(ptS[i]);
  for (const m of Object.values(markers)) m.y = yAt(m.s);
  // Lissage du profil vertical (moyenne glissante circulaire) : adoucit les cassures de pente.
  for (let pass = 0; pass < 2; pass++) {
    const ys = points.map((p) => p[1]);
    const n = ys.length;
    for (let i = 0; i < n; i++) points[i][1] = (ys[(i - 1 + n) % n] + 2 * ys[i] + ys[(i + 1) % n]) / 4;
  }
  return { points, length: s, markers, centers };
}

/** Construit le tracé fermé de Paris (dernier point = point de départ (0, 3, 0), retiré pour la spline fermée). */
export function buildParisLayout(strike = false): LayoutResult {
  // Résolution linéaire des deux longueurs libres : fin(a, b) = fin(0, 0) + a·dA + b·dB.
  const zero = run(sequence(0, 0, PARIS_QUAIS_LEN, strike));
  const base = zero.markers.end;
  const hA = (strike ? zero.markers.greve : zero.markers.descent).heading;
  const hB = zero.markers.elysee.heading;
  const rad = Math.PI / 180;
  const ax = Math.cos(hA * rad);
  const az = Math.sin(hA * rad);
  const bx = Math.cos(hB * rad);
  const bz = Math.sin(hB * rad);
  // a·(ax,az) + b·(bx,bz) = (−base.x, −base.z)
  const det = ax * bz - az * bx;
  const a = (-base.x * bz + base.z * bx) / det;
  const b = (ax * -base.z - az * -base.x) / det;
  if (!(a > 10 && b > 10)) throw new Error(`Paris layout : longueurs libres invalides (${a.toFixed(1)}, ${b.toFixed(1)})`);
  const res = run(sequence(a, b, PARIS_QUAIS_LEN, strike));
  // Le dernier point coïncide avec le départ : on le retire (spline fermée), et on met le départ en tête.
  res.points.pop();
  res.points.unshift([0, PARIS_BASE_Y, 0]);
  return res;
}


