/**
 * Ruisseau du Bilhard : axe du ruisseau le long de la route des gorges (sur le replat, au pied des
 * falaises), qui change de rive sous les deux ponts de pierre, puis coupe le col du méandre — ce lit
 * est le raccourci « Par le ruisseau ». Le ruisseau est creusé dans le relief (terrain.ts) et dessiné
 * par gorge.ts ; le lit du raccourci est dessiné par shortcutHints (ruban d'eau).
 */
import * as THREE from 'three';
import type { TrackSpline } from '../../TrackBuilder';
import { WALL_HALF_WIDTH } from './layout';
import type { MonistrolLayout, StreamInfo } from './shared';

/**
 * Raccourci « Par le ruisseau » : à gauche, au début du méandre, le lit du ruisseau coupe le col du
 * méandre (gorge étroite dans le granit) et rejoint la route à sa sortie. Lit étroit (6 m), surface
 * 'water' et deux rochers solides en quinconce. Abscisses (m) des embouchures.
 */
export const STREAM_SHORTCUT = {
  sIn: 630,
  sOut: 800,
  mouthLat: -6.5,
  approachLat: -16,
  /** Renflement (m) du milieu du lit vers l'apex du méandre. */
  bulge: 4,
  halfWidth: 3,
  grip: 0.7,
  speedMult: 0.75,
  /** Rochers : position relative le long du lit (0..1), décalage latéral (m), rayon (m). */
  rocks: [
    [0.4, 2.0, 0.6],
    [0.62, -2.0, 0.6],
  ] as ReadonlyArray<readonly [number, number, number]>,
  /** Turbo (m le long du lit) : 8 m à mi-parcours, entre les deux rochers (docs/SHORTCUTS.md). */
  pads: [{ u0: 44 }],
  /** Surélévation visuelle (m) du pad : le ruban d'eau est dessiné 1 cm au-dessus des pads standards. */
  padLift: 0.05,
} as const;

/**
 * Latéral (m) du ruisseau hors piste : sur le replat, entre le mur et le pied de la falaise, assez
 * loin du muret (0.9 m) pour rester visible depuis la caméra (2.6 m) quand on roule de son côté.
 */
export const STREAM_OUT = WALL_HALF_WIDTH + 8;
/** Demi-largeur du ruisseau (m). */
export const STREAM_HALF = 2.2;
/** Enfoncement de l'eau sous la chaussée (m). */
export const STREAM_DEPTH = 0.45;

/** Axe du raccourci par le lit du ruisseau (points tous les ~3 m ; y = fond du lit). */
export function monistrolStreamPath(spline: TrackSpline): THREE.Vector3[] {
  const S = STREAM_SHORTCUT;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  const at = (s: number, lat: number): THREE.Vector3 => {
    spline.frameAt(s, p, t, r);
    return p.clone().addScaledVector(r, lat);
  };
  const e2 = at(S.sIn + 14, S.approachLat);
  const x2 = at(S.sOut - 14, S.approachLat);
  const mid = e2.clone().lerp(x2, 0.5);
  const apex = at((S.sIn + S.sOut) / 2, 0);
  mid.addScaledVector(apex.sub(mid).setY(0).normalize(), S.bulge);
  const a = at(S.sIn, S.mouthLat);
  const b = at(S.sOut, S.mouthLat);
  const curve = new THREE.CatmullRomCurve3([a, e2, mid, x2, b], false, 'centripetal');
  const pts = curve.getSpacedPoints(Math.ceil(curve.getLength() / 3));
  // Fond du lit : pente régulière entre les deux embouchures (cotes de la chaussée).
  const n = pts.length;
  for (let i = 0; i < n; i++) pts[i].y = a.y + ((b.y - a.y) * i) / (n - 1);
  return pts;
}

function smooth01(x: number): number {
  const k = Math.min(1, Math.max(0, x));
  return k * k * (3 - 2 * k);
}

/** Ruisseau le long des gorges (hors lit du raccourci). */
export function computeStream(spline: TrackSpline, lay: MonistrolLayout): StreamInfo {
  const S = STREAM_SHORTCUT;
  const [b1, b2] = lay.bridgeS;
  const CROSS = 6;
  const side = lay.shortcutSide; // le ruisseau arrive au raccourci par l'intérieur du méandre
  const lateralAt = (s: number): number => {
    // rive : side → (pont 1) −side → (pont 2) side
    let sign = side;
    for (const b of [b1, b2]) sign *= 1 - 2 * smooth01((s - (b - CROSS)) / (2 * CROSS));
    return sign * STREAM_OUT;
  };
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const R = new THREE.Vector3();
  const along = (s0: number, s1: number): { pts: THREE.Vector3[]; half: number[] } => {
    const pts: THREE.Vector3[] = [];
    const half: number[] = [];
    for (let s = s0; s <= s1 + 1e-6; s += 3) {
      spline.frameAt(s, P, T, R);
      const lat = lateralAt(s);
      pts.push(new THREE.Vector3(P.x + R.x * lat, P.y - STREAM_DEPTH, P.z + R.z * lat));
      half.push(STREAM_HALF);
    }
    return { pts, half };
  };
  // Tronçon aval : de l'entrée des gorges jusqu'au lit du raccourci, précédé d'une queue qui
  // s'éloigne de la piste (vers la Loire, hors champ).
  const a = along(lay.gorgeS0 + 2, S.sIn + 14);
  {
    spline.frameAt(lay.gorgeS0 + 2, P, T, R);
    const lat0 = lateralAt(lay.gorgeS0 + 2);
    const sg = Math.sign(lat0) || 1;
    const tail: THREE.Vector3[] = [];
    const th: number[] = [];
    for (let k = 10; k >= 1; k--) {
      const lat = lat0 + sg * k * 4;
      tail.push(new THREE.Vector3(P.x + R.x * lat - T.x * k * 3, P.y - STREAM_DEPTH - k * 0.25, P.z + R.z * lat - T.z * k * 3));
      th.push(STREAM_HALF + k * 0.15);
    }
    a.pts.unshift(...tail);
    a.half.unshift(...th);
  }
  // Tronçon amont : de la sortie du lit jusqu'à la cascade de la Marmite.
  const b = along(S.sOut - 14, lay.marmiteS - 2);
  return { parts: [a, b], lateralAt };
}
