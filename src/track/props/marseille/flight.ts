/**
 * Marseille — zone de vol plané du Vallon des Auffes (DESIGN §15.6) : réglages et signalétique.
 *
 * Le grand tremplin de la Corniche ouvre le « Parachute doré ». Ligne sûre : au centre, au-dessus du viaduc.
 * Ligne risquée : à gauche, au-dessus de la crique et des pointus, quatre anneaux puis retour sur la route.
 * Réception : ligne droite de la Corniche, dégagée jusqu'au petit tremplin de la passe (entrée du Vieux-Port).
 * Signalétique : tremplin doré et blanc, portique à pictogramme de parachute, manches à air, peinture au sol.
 * Tout est fusionné dans les lots existants (décor statique, or émissif) : aucun draw call ajouté.
 */
import * as THREE from 'three';
import type { AirCoinSpec, AirRingSpec, BuiltTrack, TrackSpline } from '../../TrackBuilder';
import { MRS, recolorTriangles, type PropKit } from './kit';

export const AUFFES_FLIGHT = {
  /**
   * Vitesse verticale au décollage (m/s). Plus basse que GLIDE_LAUNCH_UP (19) : la route descend et le petit tremplin
   * est à 144 m ; au-delà de 15, un vol neutre en Élysée se poserait dessus.
   */
  launchUp: 15,
  /** Début de l'atterrissage prévu : distance (m) depuis le pied du tremplin (6 m de long). */
  landing: 72,
  /** Durée max parachute ouvert (s) : borne un vol entièrement redressé à ≈ 4 s. */
  maxTime: 3.2,
  /** Demi-largeur du couloir de vol (m) : jusqu'au-dessus de la mer. */
  halfWidth: 26,
  /** Fin de la réception dégagée (m depuis le pied) : au-delà, petit tremplin de la passe. */
  clearEnd: 138,
  /**
   * Ligne risquée : distance depuis le pied (m), latéral (m, − = mer), hauteur au-dessus de la route (m). Écart à l'axe
   * mesuré et 18 m entre deux anneaux : le boost ne retombe pas, et la ligne bat un piqué au centre de ≈ 0,3 s en 150cc
   * et Élysée. Elle passe le muret au 3e anneau, au-dessus de la crique, puis le longe : il faut encore revenir.
   */
  rings: [
    { ahead: 26, lateral: -6, height: 6.4 },
    { ahead: 44, lateral: -10.5, height: 5.4 },
    { ahead: 62, lateral: -12.2, height: 4.2 },
    { ahead: 80, lateral: -10, height: 3.2 },
  ],
  /** Pièces en l'air : 4 au centre (ligne sûre, vol neutre), 6 entre les anneaux (ligne risquée). */
  coins: [
    { ahead: 40, lateral: 0, height: 5.2 },
    { ahead: 50, lateral: 0, height: 4.4 },
    { ahead: 60, lateral: 0, height: 3.6 },
    { ahead: 70, lateral: 0, height: 2.8 },
    { ahead: 31, lateral: -7.8, height: 6 },
    { ahead: 36, lateral: -8.8, height: 5.7 },
    { ahead: 50, lateral: -11, height: 4.9 },
    { ahead: 55, lateral: -11.4, height: 4.5 },
    { ahead: 69, lateral: -11.5, height: 3.8 },
    { ahead: 73, lateral: -11.1, height: 3.4 },
  ],
} as const;

/** Anneaux de la ligne risquée, en paramètre t. */
export function flightRings(rampS: number, length: number): AirRingSpec[] {
  return AUFFES_FLIGHT.rings.map((r) => ({ t: (rampS + r.ahead) / length, lateral: r.lateral, height: r.height }));
}

/** Pièces en l'air des deux lignes, en paramètre t. */
export function flightCoins(rampS: number, length: number): AirCoinSpec[] {
  return AUFFES_FLIGHT.coins.map((c) => ({ t: (rampS + c.ahead) / length, lateral: c.lateral, height: c.height }));
}

/** Pointus sous la ligne risquée (x, z, cap), à l'ouest du viaduc. */
export const FLIGHT_POINTUS: ReadonlyArray<readonly [number, number, number]> = [
  [-377, 116, 1.4],
  [-385, 106, 1.9],
  [-376, 98, 1.2],
  [-391, 94, 2.2],
  [-379, 86, 1.7],
  [-388, 79, 1.1],
];

/** Tremplin de vol : bandes or et blanc au lieu de jaune et noir (couleurs de sommets, sans coût). */
export function gildFlightRamp(track: BuiltTrack, rampIndex: number): void {
  const ramp = track.resolvedRamps[rampIndex];
  const black = new THREE.Color(0x222222).r + 1e-3;
  const gold = new THREE.Color(0xf2ab12);
  const white = new THREE.Color(MRS.white);
  const side = new THREE.Color(0xb97a08);
  const dark = new THREE.Color(0x333333).r + 1e-3;
  const p = new THREE.Vector3();
  recolorTriangles((track.root.getObjectByName('structures') as THREE.Mesh).geometry, (cx, _cy, cz, r) => {
    const pr = track.spline.project(p.set(cx, 0, cz));
    const d = track.spline.wrapDelta(pr.t * track.length - ramp.s0);
    if (d < -0.05 || d > ramp.length + 0.05 || Math.abs(pr.lateral - ramp.lateral) > ramp.halfWidth + 0.05) return null;
    return r <= black ? white : r <= dark ? side : gold;
  });
}

/** Portique, manches à air et peinture de réception. `gold` = lot émissif, `k` = décor statique. */
export function flightSigns(k: PropKit, gold: PropKit, spline: TrackSpline, rampS: number, heightAt: (x: number, z: number) => number): void {
  const W = spline.wallHalfWidth;
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const r = new THREE.Vector3();
  /** Point à `d` m du pied du tremplin, latéral `lat`, `dy` au-dessus de la chaussée. */
  const at = (d: number, lat: number, dy: number): THREE.Vector3 => {
    spline.frameAt(rampS + d, p, t, r);
    return new THREE.Vector3(p.x + r.x * lat, spline.surfaceY(rampS + d, lat) + dy, p.z + r.z * lat);
  };
  const up = new THREE.Vector3(0, 1, 0);

  /** Manche à air : mât, puis trois manchons or / blanc / or, gonflés dans le sens de la course. */
  const windsock = (d: number, lat: number, h: number): void => {
    const top = at(d, lat, h);
    const base = Math.min(heightAt(top.x, top.z), top.y - 2) - 0.5;
    k.cyl(top.x, base, top.z, 0.14, top.y - base, MRS.steel, undefined, 6);
    const yaw = Math.atan2(t.x, t.z);
    for (let i = 0; i < 3; i++) {
      const c = 0.6 + i * 1.3;
      const rad = 0.75 - i * 0.15;
      (i === 1 ? k : gold).prim('cyl6', top.x + t.x * c, top.y - 0.3 - i * 0.16, top.z + t.z * c, rad, 1.3, rad, i === 1 ? MRS.white : MRS.gold, yaw, undefined, Math.PI / 2 + 0.12);
    }
  };

  // ------------------------------------------------------------------ Portique du décollage, 5 m avant le pied
  {
    const D = -5;
    const barY = 8.2;
    const post = W + 1.4;
    for (const sd of [-1, 1]) {
      const top = at(D, sd * post, barY + 1.2);
      const base = Math.min(heightAt(top.x, top.z), top.y - 9) - 1;
      gold.box(top.x, base, top.z, 0.9, top.y - base, 0.9, MRS.gold);
      windsock(D, sd * (post + 1.2), barY + 3);
    }
    const c = at(D, 0, barY);
    const back = Math.atan2(-t.x, -t.z); // face au pilote qui arrive
    gold.box(c.x, c.y, c.z, 2 * post, 1.2, 0.8, MRS.gold, back);
    // Panneau rond : parachute (toile à fuseaux or et blanc, suspentes, kart)
    const R = 3.7;
    const cy = c.y + 1.2 + R - 0.3;
    const front = new THREE.Vector3(-t.x, 0, -t.z);
    const right = new THREE.Vector3(r.x, 0, r.z);
    const plate = (off: number, rad: number, color: number, kit: PropKit): void =>
      kit.prim('circle', c.x + front.x * off, cy, c.z + front.z * off, rad, rad, 1, color, back);
    plate(0.1, R, MRS.gold, gold);
    plate(0.14, R - 0.35, MRS.navy, k);
    k.prim('circle', c.x, cy, c.z, R, R, 1, MRS.navy, back + Math.PI);
    const q = (x: number, y: number, off: number): THREE.Vector3 => new THREE.Vector3(c.x + right.x * x + front.x * off, cy + y, c.z + right.z * x + front.z * off);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (1 - i / n);
      const b = Math.PI * (1 - (i + 1) / n);
      const kit = i % 2 ? k : gold;
      kit.batch.tri(q(0, 0.35, 0.2), q(2.5 * Math.cos(a), 0.35 + 2.3 * Math.sin(a), 0.2), q(2.5 * Math.cos(b), 0.35 + 2.3 * Math.sin(b), 0.2), new THREE.Color(i % 2 ? MRS.white : MRS.gold), front);
    }
    for (const x of [-2.4, -0.85, 0.85, 2.4]) k.quad(q(x - 0.07, 0.35, 0.2), q(x + 0.07, 0.35, 0.2), q(x * 0.2 + 0.07, -1.6, 0.2), q(x * 0.2 - 0.07, -1.6, 0.2), MRS.white, front);
    k.quad(q(-0.8, -2.2, 0.2), q(0.8, -2.2, 0.2), q(0.8, -1.55, 0.2), q(-0.8, -1.55, 0.2), MRS.white, front);
  }

  // ------------------------------------------------------------------ Réception : seuil de piste, chevrons, manches à air
  {
    const d0 = AUFFES_FLIGHT.landing;
    const Y = 0.05;
    for (let i = 0; i < 8; i++) {
      const lat = -7 + i * 2;
      (i % 2 ? k : gold).quad(at(d0, lat - 0.6, Y), at(d0, lat + 0.6, Y), at(d0 + 5, lat + 0.6, Y), at(d0 + 5, lat - 0.6, Y), i % 2 ? MRS.white : MRS.gold, up);
    }
    for (let d = d0 + 10; d <= d0 + 42; d += 16) {
      for (const sd of [-1, 1]) gold.quad(at(d + 3, 0, Y), at(d + 5, 0, Y), at(d + 2, sd * 4.5, Y), at(d, sd * 4.5, Y), MRS.gold, up);
    }
    for (const sd of [-1, 1]) windsock(d0 + 58, sd * (W + 2.6), 5); // au-delà du plus long vol
  }
}
