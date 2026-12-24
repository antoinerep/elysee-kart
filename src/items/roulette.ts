/**
 * Tirage pondéré de la roulette (logique pure, testable). DESIGN.md §5.2.
 * Le tirage dépend du rang ET de l'écart en temps au leader : la ligne de la table « recule » vers la queue
 * quand on est loin, et au-delà de 6 s les objets de rattrapage sont dopés.
 */
import type { ItemKind } from '../core/types';
import {
  CATCHUP_ITEMS,
  CENSURE_MIN_RACE_TIME,
  drawRow,
  ITEM_GAP_CATCHUP,
  ITEM_GAP_CATCHUP_MIN_ROW,
  ITEM_GAP_CATCHUP_MULT,
  ITEM_ETOILE_MIN_RANK,
  ITEM_ETOILE_NEAR_GAP,
  ITEM_ETOILE_NEAR_MULT,
  ITEM_FUSEE_MIN_GAP,
  ITEM_FUSEE_MIN_RANK,
  ITEM_ORDER,
  ITEM_WEIGHTS_BY_RANK,
  rankOutOf8,
} from './itemTuning';

const IS_CATCHUP: readonly boolean[] = ITEM_ORDER.map((k) => CATCHUP_ITEMS.includes(k));

/**
 * Poids effectifs pour un rang donné (interpolés entre deux lignes de la table selon l'écart au leader).
 * Retraits : la Motion de Censure avant 30 s ou si une censure est déjà en jeu (`censureInPlay`) ;
 * tous les objets de rattrapage, le Référendum et la Grève pour le 1er ; le Référendum pour le 2e
 * (il viserait son propre rang) ; la Fusée hors des 7e–8e assez loin du leader (et toujours si `noRocket` : arène de
 * bataille) ; l'Étoile si `noStar` (Tournée du facteur), avant le 5e, et à moitié pour qui est encore au contact du leader.
 * La Grosse Valise ni avec `noRocket` (arène, Tournée du facteur) ni avec `noGamble` (tutoriel).
 * `allowed` (objets du circuit, `TrackData.allowedItems`) : tous les autres sont retirés.
 * Écrit dans `out` (longueur ITEM_ORDER.length) et renvoie le total.
 */
export function itemWeights(rank: number, raceTime: number, censureInPlay: boolean, out: number[], gapSeconds = 0, racerCount = 8, noRocket = false, noStar = false, noGamble = false, allowed?: readonly ItemKind[]): number {
  const row = drawRow(rank, gapSeconds, racerCount);
  const r0 = Math.floor(row);
  const r1 = Math.min(7, r0 + 1);
  const f = row - r0;
  const a = ITEM_WEIGHTS_BY_RANK[r0];
  const b = ITEM_WEIGHTS_BY_RANK[r1];
  const dope = gapSeconds >= ITEM_GAP_CATCHUP && row >= ITEM_GAP_CATCHUP_MIN_ROW ? ITEM_GAP_CATCHUP_MULT : 1;
  const place = rankOutOf8(rank, racerCount) + 1e-6;
  let total = 0;
  for (let i = 0; i < ITEM_ORDER.length; i++) {
    const k = ITEM_ORDER[i];
    let w = a[i] + (b[i] - a[i]) * f;
    if (IS_CATCHUP[i]) w *= dope;
    if (rank <= 1 && (IS_CATCHUP[i] || k === 'referendum' || k === 'greve')) w = 0;
    if (rank === 2 && k === 'referendum') w = 0;
    if (k === 'censure' && (raceTime < CENSURE_MIN_RACE_TIME || censureInPlay)) w = 0;
    if (k === 'fusee' && (noRocket || place < ITEM_FUSEE_MIN_RANK || gapSeconds < ITEM_FUSEE_MIN_GAP)) w = 0;
    if (k === 'etoile') w *= noStar || place < ITEM_ETOILE_MIN_RANK ? 0 : gapSeconds < ITEM_ETOILE_NEAR_GAP ? ITEM_ETOILE_NEAR_MULT : 1;
    if (k === 'valise' && (noRocket || noGamble)) w = 0;
    if (allowed && !allowed.includes(k)) w = 0;
    out[i] = w;
    total += w;
  }
  return total;
}

const _w: number[] = ITEM_ORDER.map(() => 0);

/** Tire un objet. `rnd` ∈ [0,1). `gapSeconds` = écart au leader (s), `racerCount` = karts en course. */
export function rollItem(rank: number, raceTime: number, censureInPlay: boolean, rnd: number, gapSeconds = 0, racerCount = 8, noRocket = false, noStar = false, noGamble = false, allowed?: readonly ItemKind[]): ItemKind {
  const total = itemWeights(rank, raceTime, censureInPlay, _w, gapSeconds, racerCount, noRocket, noStar, noGamble, allowed);
  let r = rnd * total;
  for (let i = 0; i < ITEM_ORDER.length; i++) {
    r -= _w[i];
    if (r < 0 && _w[i] > 0) return ITEM_ORDER[i];
  }
  // Repli (arrondis) : dernier objet de poids non nul.
  for (let i = ITEM_ORDER.length - 1; i >= 0; i--) if (_w[i] > 0) return ITEM_ORDER[i];
  return allowed?.[0] ?? 'tract';
}
