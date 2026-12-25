/**
 * v0.2.3 — Catalogue de lisibilité des pouvoirs (DESIGN §4.6, §5) : 16 objets communs + une signature par pilote.
 * Source unique pour les bandeaux d'action / de conséquence, la fiche « Pouvoir », l'écran « Pouvoirs »,
 * le journal et le télégraphe au sol. Les chiffres viennent de `items/itemTuning.ts` (lecture seule) ou,
 * pour les signatures pas encore codées par src/items, de DESIGN §4.2.
 */
import type { CharacterDef, GameEffect, ItemKind } from '../core/types';
import { fmtNumber, fmtPercent, t } from '../i18n';
import { quoted } from '../i18n/lines';
import { sigDescription, sigName, sigShort } from '../i18n/names';
import * as I from '../items/itemTuning';
import { ROCKET_EXIT_TIME, STAR_SPEED_MULT } from '../physics/tuning';
import { signatureIconSvg } from './sigIcons';
import { FAMILY_COLORS, itemIconSvg, type PowerFamily } from './itemIcons';

/** Familles d'objets (DESIGN §5) : couleur + forme — définies avec les pictogrammes (`itemIcons.ts`). */
export { FAMILY_COLORS, type PowerFamily };
export const FAMILY_LABELS: Record<PowerFamily, string> = {
  piege: t('fam.piege'),
  projectile: t('fam.projectile'),
  boost: t('fam.boost'),
  defense: t('fam.defense'),
  special: t('fam.special'),
};

/** Aperçu au sol (repère local du kart : +Z = avant, mètres). */
export type TelegraphShape =
  | { type: 'sector'; radius: number; halfAngleDeg: number }
  | { type: 'rect'; z0: number; z1: number; width: number }
  | { type: 'disc'; z: number; radius: number }
  | { type: 'ring'; radius: number };

export interface PowerInfo {
  /** `ItemKind` ou `sig:<id>`. */
  key: string;
  kind: 'item' | 'signature';
  name: string;
  family: PowerFamily;
  /** Effet chiffré (écran « Pouvoirs », fiche). */
  effect: string;
  /** Effet en clair, court (bandeau d'action du joueur). */
  action: string;
  /** Tirade (écran « Pouvoirs », fiche, sous-titre de repli). */
  tirade: string;
  /** Pilote propriétaire (signatures). */
  ownerId?: string;
  /** Glyphe (objets) — les signatures utilisent `sigIcons.ts`. */
  glyph?: string;
  sigIcon?: string;
  telegraph?: TelegraphShape;
}

const pct = (m: number): string => fmtPercent(Math.round((1 - m) * 100));
export const fmtS = (s: number): string => `${fmtNumber(Math.round(s * 10) / 10)} s`;

export const ITEM_POWERS: Record<ItemKind, PowerInfo> = {
  tract: {
    key: 'tract',
    kind: 'item',
    name: t('item.tract'),
    family: 'piege',
    glyph: '■',
    effect: t('item.tract.fx', { m: I.TRACT_THROW_DIST, s: fmtS(I.TRACT_SLIP_TIME), p: pct(I.TRACT_SPEED_MULT) }),
    action: t('item.tract.act', { s: fmtS(I.TRACT_SLIP_TIME) }),
    tirade: t('item.tract.say'),
  },
  sondageExpress: {
    key: 'sondageExpress',
    kind: 'item',
    name: t('item.sondageExpress'),
    family: 'projectile',
    glyph: '◆',
    effect: t('item.sondageExpress.fx', { v: I.EXPRESS_SPEED, n: I.EXPRESS_BOUNCES, s: fmtS(I.PROJECTILE_SPIN_TIME), p: pct(I.PROJECTILE_SPEED_MULT) }),
    action: t('item.sondageExpress.act', { s: fmtS(I.PROJECTILE_SPIN_TIME) }),
    tirade: t('item.sondageExpress.say'),
  },
  sondageGuide: {
    key: 'sondageGuide',
    kind: 'item',
    name: t('item.sondageGuide'),
    family: 'projectile',
    glyph: '◆',
    effect: t('item.sondageGuide.fx', { s: fmtS(I.PROJECTILE_SPIN_TIME) }),
    action: t('item.sondageGuide.act', { s: fmtS(I.PROJECTILE_SPIN_TIME) }),
    tirade: t('item.sondageGuide.say'),
  },
  coalition: {
    key: 'coalition',
    kind: 'item',
    name: t('item.coalition'),
    family: 'boost',
    glyph: '▲',
    effect: t('item.coalition.fx', { s: fmtS(I.COALITION_BOOST_TIME), x: I.COALITION_BOOST_MULT, k: fmtS(I.COALITION_PER_KART), r: I.COALITION_RADIUS, max: fmtS(I.COALITION_MAX_BONUS) }),
    action: t('item.coalition.act', { s: fmtS(I.COALITION_BOOST_TIME) }),
    tirade: t('item.coalition.say'),
    telegraph: { type: 'ring', radius: I.COALITION_RADIUS },
  },
  bouclier: {
    key: 'bouclier',
    kind: 'item',
    name: t('item.bouclier'),
    family: 'defense',
    glyph: '●',
    effect: t('item.bouclier.fx', { s: fmtS(I.SHIELD_TIME) }),
    action: t('item.bouclier.act', { s: fmtS(I.SHIELD_TIME) }),
    tirade: t('item.bouclier.say'),
  },
  censure: {
    key: 'censure',
    kind: 'item',
    name: t('item.censure'),
    family: 'special',
    glyph: '★',
    effect: t('item.censure.fx', { r: I.CENSURE_IMPACT_RADIUS, p: pct(I.CENSURE_VMAX_MULT), s: fmtS(I.CENSURE_SLOW_TIME) }),
    action: t('item.censure.act', { p: pct(I.CENSURE_VMAX_MULT), s: fmtS(I.CENSURE_SLOW_TIME) }),
    tirade: t('item.censure.say'),
  },
  langueDeBois: {
    key: 'langueDeBois',
    kind: 'item',
    name: t('item.langueDeBois'),
    family: 'defense',
    glyph: '●',
    effect: t('item.langueDeBois.fx', { s: fmtS(I.LDB_TIME) }),
    action: t('item.langueDeBois.act', { s: fmtS(I.LDB_TIME) }),
    tirade: t('item.langueDeBois.say'),
  },
  promesse: {
    key: 'promesse',
    kind: 'item',
    name: t('item.promesse'),
    family: 'piege',
    glyph: '■',
    effect: t('item.promesse.fx', { m: I.PROMESSE_DROP_BACK, s: fmtS(I.PROMESSE_SLIP_TIME), p: pct(I.PROMESSE_SPEED_MULT) }),
    action: t('item.promesse.act', { s: fmtS(I.PROMESSE_SLIP_TIME) }),
    tirade: t('item.promesse.say'),
  },
  tripleSondage: {
    key: 'tripleSondage',
    kind: 'item',
    name: t('item.tripleSondage'),
    family: 'projectile',
    glyph: '◆',
    effect: t('item.tripleSondage.fx', { n: I.TRIPLE_COUNT, s: fmtS(I.PROJECTILE_SPIN_TIME) }),
    action: t('item.tripleSondage.act', { n: I.TRIPLE_COUNT }),
    tirade: t('item.tripleSondage.say'),
    telegraph: { type: 'ring', radius: I.TRIPLE_ORBIT_RADIUS },
  },
  referendum: {
    key: 'referendum',
    kind: 'item',
    name: t('item.referendum'),
    family: 'special',
    glyph: '★',
    effect: t('item.referendum.fx', { p: pct(I.REFERENDUM_VMAX_MULT), s: fmtS(I.REFERENDUM_SLOW_TIME) }),
    action: t('item.referendum.act', { s: fmtS(I.REFERENDUM_SLOW_TIME) }),
    tirade: t('item.referendum.say'),
  },
  greve: {
    key: 'greve',
    kind: 'item',
    name: t('item.greve'),
    family: 'special',
    glyph: '★',
    effect: t('item.greve.fx', { p: pct(I.GREVE_VMAX_MULT), s: fmtS(I.GREVE_SLOW_TIME) }),
    action: t('item.greve.act', { s: fmtS(I.GREVE_SLOW_TIME) }),
    tirade: t('item.greve.say'),
  },
  remaniement: {
    key: 'remaniement',
    kind: 'item',
    name: t('item.remaniement'),
    family: 'boost',
    glyph: '▲',
    effect: t('item.remaniement.fx', { s: fmtS(I.REMANIEMENT_TIME), x: I.REMANIEMENT_MULT, p: pct(I.REMANIEMENT_BUMP_MULT), b: fmtS(I.REMANIEMENT_BUMP_TIME) }),
    action: t('item.remaniement.act', { s: fmtS(I.REMANIEMENT_TIME) }),
    tirade: t('item.remaniement.say'),
  },
  fusee: {
    key: 'fusee',
    kind: 'item',
    name: t('item.fusee'),
    family: 'boost',
    glyph: '▲',
    effect: t('item.fusee.fx', { s: fmtS(I.FUSEE_TIME + ROCKET_EXIT_TIME) }),
    action: t('item.fusee.act'),
    tirade: t('item.fusee.say'),
  },
  etoile: {
    key: 'etoile',
    kind: 'item',
    name: t('item.etoile'),
    family: 'defense',
    glyph: '●',
    effect: t('item.etoile.fx', { s: fmtS(I.ETOILE_TIME), p: fmtPercent(Math.round((STAR_SPEED_MULT - 1) * 100)) }),
    action: t('item.etoile.act', { s: fmtS(I.ETOILE_TIME) }),
    tirade: t('item.etoile.say'),
  },
  valise: {
    key: 'valise',
    kind: 'item',
    name: t('item.valise'),
    family: 'boost',
    glyph: '▲',
    effect: t('item.valise.fx', { n: Math.round(I.VALISE_WIN_CHANCE * 3), l: 3 - Math.round(I.VALISE_WIN_CHANCE * 3), d: 3, s: fmtS(I.VALISE_CAGE_TIME) }),
    action: t('item.valise.act'),
    tirade: t('item.valise.say'),
  },
  revolution: {
    key: 'revolution',
    kind: 'item',
    name: t('item.revolution'),
    family: 'special',
    glyph: '★',
    effect: t('item.revolution.fx', { s: fmtS(I.REVOLUTION_CAGE_TIME) }),
    action: t('item.revolution.act', { n: 3 }),
    tirade: t('item.revolution.say'),
  },
  coupEtat: {
    key: 'coupEtat',
    kind: 'item',
    name: t('item.coupEtat'),
    family: 'special',
    glyph: '★',
    effect: t('item.coupEtat.fx'),
    action: t('item.coupEtat.act', { s: fmtS(I.COUP_WARN) }),
    tirade: t('item.coupEtat.say'),
  },
  trahison: {
    key: 'trahison',
    kind: 'item',
    name: t('item.trahison'),
    family: 'defense',
    glyph: '⇄',
    effect: t('item.trahison.fx'),
    action: t('item.trahison.act'),
    tirade: t('item.trahison.say'),
  },
  fusion: {
    key: 'fusion',
    kind: 'item',
    name: t('item.fusion'),
    family: 'boost',
    glyph: '∞',
    effect: t('item.fusion.fx'),
    action: t('item.fusion.act', { who: '…' }),
    tirade: t('item.fusion.say'),
  },
};

interface SigExtra {
  family: PowerFamily;
  action: string;
  /** Absente : la `catchphrase` de la fiche. */
  tirade?: string;
  telegraph?: TelegraphShape;
}

/** Compléments par signature (l'effet chiffré complet = `signature.description` des fiches). */
const SIG_EXTRA: Record<string, SigExtra> = {
  lepen: {
    family: 'piege',
    action: t('sig.lepen.act', { m: I.SIG_DOUANE_DROP_BACK, p: pct(I.SIG_DOUANE_SPEED_MULT) }),
    tirade: t('sig.lepen.say'),
    telegraph: { type: 'rect', z0: -I.SIG_DOUANE_DROP_BACK - 1, z1: -I.SIG_DOUANE_DROP_BACK + 1, width: I.SIG_DOUANE_MAX_WIDTH },
  },
  bardella: {
    family: 'special',
    action: t('sig.bardella.act', { s: fmtS(I.SIG_SELFIE_DAZZLE), m: I.SIG_SELFIE_RANGE }),
    tirade: t('sig.bardella.say'),
    telegraph: { type: 'sector', radius: I.SIG_SELFIE_RANGE, halfAngleDeg: I.SIG_SELFIE_HALF_ANGLE },
  },
  philippe: {
    family: 'boost',
    action: t('sig.philippe.act', { s: fmtS(I.SIG_493_TIME) }),
    tirade: t('sig.philippe.say'),
  },
  attal: {
    family: 'boost',
    action: t('sig.attal.act', { s: fmtS(I.SIG_ATTAL_TIME) }),
    tirade: t('sig.attal.say'),
  },
  retailleau: {
    family: 'special',
    action: t('sig.retailleau.act', { m: I.SIFFLET_RANGE, p: pct(I.SIFFLET_VMAX_MULT), s: fmtS(I.SIFFLET_SLOW_TIME) }),
    tirade: t('sig.retailleau.say'),
    telegraph: { type: 'rect', z0: I.SIFFLET_MIN_AHEAD, z1: I.SIFFLET_RANGE, width: 6 },
  },
  lisnard: {
    family: 'boost',
    action: t('sig.lisnard.act', { s: fmtS(I.SIG_TAPIS_BOOST_TIME) }),
    tirade: t('sig.lisnard.say'),
    telegraph: { type: 'rect', z0: I.SIG_TAPIS_START, z1: I.SIG_TAPIS_START + I.SIG_TAPIS_LENGTH, width: I.SIG_TAPIS_WIDTH },
  },
  melenchon: {
    family: 'defense',
    action: t('sig.melenchon.act', { s: fmtS(I.HOLO_LIFE) }),
    tirade: quoted('La République, c’est moi !'),
    telegraph: { type: 'disc', z: -I.HOLO_BACK, radius: 1.3 },
  },
  glucksmann: {
    family: 'defense',
    action: t('sig.glucksmann.act', { n: I.STARS_COUNT, b: I.STARS_BLOCKS }),
    tirade: t('sig.glucksmann.say'),
    telegraph: { type: 'ring', radius: I.STARS_BUMP_RADIUS },
  },
  roussel: {
    family: 'piege',
    action: t('sig.roussel.act', { p: pct(I.SIG_FONDUE_SPEED_MULT) }),
    tirade: t('sig.roussel.say'),
    telegraph: { type: 'rect', z0: -I.SIG_FONDUE_SPOTS[2][0] - I.SIG_FONDUE_RADIUS, z1: -I.SIG_FONDUE_SPOTS[0][0] + I.SIG_FONDUE_RADIUS, width: 7.6 },
  },
  zemmour: {
    family: 'projectile',
    action: t('sig.zemmour.act', { m: I.SIG_PAVE_RANGE, s: fmtS(I.SIG_PAVE_TUMBLE) }),
    tirade: t('sig.zemmour.say'),
    telegraph: { type: 'disc', z: I.SIG_PAVE_RANGE, radius: I.SIG_PAVE_RADIUS },
  },
  villepin: {
    family: 'special',
    action: t('sig.villepin.act'),
    tirade: t('sig.villepin.say'),
    telegraph: { type: 'sector', radius: I.SIG_TIRADE_RANGE, halfAngleDeg: I.SIG_TIRADE_HALF_ANGLE },
  },
  arthaud: {
    family: 'piege',
    action: t('sig.arthaud.act', { s: fmtS(I.SIG_PIQUET_LIFE) }),
    tirade: t('sig.arthaud.say'),
    telegraph: { type: 'rect', z0: -I.SIG_PIQUET_BACK - 0.6, z1: -I.SIG_PIQUET_BACK + 0.6, width: I.SIG_PIQUET_WIDTH },
  },
  riner: {
    family: 'special',
    action: t('sig.riner.act', { m: I.SIG_IPPON_RANGE, s: fmtS(I.SIG_IPPON_TUMBLE_TIME) }),
    tirade: t('sig.riner.say'),
    telegraph: { type: 'sector', radius: I.SIG_IPPON_RANGE, halfAngleDeg: I.SIG_IPPON_HALF_ANGLE },
  },
  macron: {
    family: 'defense',
    action: t('sig.macron.act', { s: fmtS(I.SIG_EMT_BOOST_TIME), b: fmtS(I.SIG_EMT_SHIELD_TIME) }),
    tirade: t('sig.macron.say'),
  },
  merkel: {
    family: 'defense',
    action: t('sig.merkel.act', { s: fmtS(I.RAUTE_LIFE) }),
    tirade: quoted('Wir schaffen das !'),
  },
  merz: {
    family: 'projectile',
    action: t('sig.merz.act', { s: fmtS(I.SIG_COUCOU_TUMBLE) }),
    tirade: t('sig.merz.say'),
  },
  // Lot « anciens et invités » : entre guillemets, seulement une citation de VERIFIED_QUOTES (data/voiceLines.ts).
  hollande: {
    family: 'boost',
    action: t('sig.hollande.act', { s: fmtS(I.SIG_COURBE_DELAY) }),
    tirade: quoted('Oui, cela va mieux.'),
    telegraph: { type: 'rect', z0: 1, z1: I.SIG_COURBE_RANGE, width: 6 },
  },
  poutou: {
    family: 'defense',
    action: t('sig.poutou.act', { s: fmtS(I.SIG_PHOTO_TIME) }),
    tirade: quoted('Ce t-shirt, je le mets tout le temps.'),
  },
  boutin: {
    family: 'piege',
    action: t('sig.boutin.act', { p: pct(I.SIG_MAISON_SPEED_MULT) }),
    tirade: quoted('Quand on me cherche, on me trouve'),
    telegraph: { type: 'rect', z0: -I.SIG_MAISON_DROP_BACK - I.SIG_MAISON_DEPTH / 2, z1: -I.SIG_MAISON_DROP_BACK + I.SIG_MAISON_DEPTH / 2, width: I.SIG_MAISON_WIDTH },
  },
  lassalle: {
    family: 'special',
    action: t('sig.lassalle.act', { m: I.SIG_CANTO_RADIUS, p: pct(I.SIG_CANTO_VMAX_MULT), s: fmtS(I.SIG_CANTO_SLOW_TIME) }),
    tirade: quoted('Je vais les attaquer au Tourmalet…'),
    telegraph: { type: 'ring', radius: I.SIG_CANTO_RADIUS },
  },
  cheminade: {
    family: 'special',
    action: t('sig.cheminade.act', { m: I.SIG_LUNE_RADIUS, s: fmtS(I.SIG_LUNE_GRIP_TIME) }),
    tirade: quoted('Ça porte bonheur !'),
    telegraph: { type: 'ring', radius: I.SIG_LUNE_RADIUS },
  },
  washington: {
    family: 'boost',
    action: t('sig.washington.act', { s: fmtS(I.SIG_DELAWARE_TIME) }),
    // Blague de jeu : sans guillemets.
    tirade: t('sig.washington.say'),
  },
  // Lot 2 : aucune citation vérifiée, donc des blagues de jeu, sans guillemets.
  royal: {
    family: 'defense',
    action: t('sig.royal.act', { s: fmtS(I.SIG_BRAVITUDE_TIME) }),
    tirade: t('sig.royal.say'),
  },
  sarkozy: {
    family: 'boost',
    action: t('sig.sarkozy.act', { n: I.SIG_JOGGING_COUNT, s: fmtS(I.SIG_JOGGING_TIME) }),
    tirade: t('sig.sarkozy.say'),
  },
  bayrou: {
    family: 'boost',
    action: t('sig.bayrou.act', { s: fmtS(I.SIG_TRACTEUR_TIME) }),
    tirade: t('sig.bayrou.say'),
    telegraph: { type: 'ring', radius: I.SIG_TRACTEUR_BUMP_RADIUS },
  },
  pecresse: {
    family: 'defense',
    action: t('sig.pecresse.act', { s: fmtS(I.SIG_TIERS_SHIELD_TIME), b: fmtS(I.SIG_TIERS_BOOST_TIME) }),
    tirade: t('sig.pecresse.say'),
  },
  hamon: {
    family: 'boost',
    action: t('sig.hamon.act'),
    tirade: t('sig.hamon.say'),
  },
  dupontaignan: {
    family: 'boost',
    action: t('sig.dupontaignan.act'),
    tirade: t('sig.dupontaignan.say'),
    telegraph: { type: 'disc', z: -I.SIG_PLATEAU_DROP_BACK, radius: I.TRACT_RADIUS },
  },
  // Écologistes : la tirade est leur `catchphrase`, une citation vérifiée.
  tondelier: {
    family: 'boost',
    action: t('sig.tondelier.act', { a: fmtS(I.SIG_PEDALE_TIME_FIRST), b: fmtS(I.SIG_PEDALE_TIME_LAST) }),
    tirade: quoted('J’en ai encore sous la pédale, sachez le !'),
  },
  joly: {
    family: 'special',
    action: t('sig.joly.act', { s: fmtS(I.SIG_SOBRIETE_TIME) }),
    tirade: quoted('Je ne suis que la petite voix de la raison.'),
  },
  // Lot 4 : la tirade est leur `catchphrase` (citation sourcée dans docs/pilotes-4.md).
  bove: { family: 'piege', action: t('sig.bove.act', { s: fmtS(I.SIG_TROUPEAU_LIFE) }), telegraph: { type: 'rect', z0: I.SIG_TROUPEAU_AHEAD - 2, z1: I.SIG_TROUPEAU_AHEAD + 2, width: 14 } },
  besancenot: { family: 'special', action: t('sig.besancenot.act', { s: fmtS(I.SIG_TOURNEE_BOOST_TIME) }) },
  laguiller: { family: 'boost', action: t('sig.laguiller.act', { s: fmtS(I.SIG_ENSEMBLE_TIME) }) },
  cope: { family: 'boost', action: t('sig.cope.act', { n: I.SIG_DECOMPLEXE_CHARGE_MULT, s: fmtS(I.SIG_DECOMPLEXE_TIME) }) },
  hue: { family: 'special', action: t('sig.hue.act', { s: fmtS(I.SIG_MUTATION_TIME) }) },
  taubira: { family: 'defense', action: t('sig.taubira.act', { n: Math.round(1 / I.SIG_TENIR_HIT_MULT), s: fmtS(I.SIG_TENIR_TIME) }) },
  // Lot 5 : blagues de jeu, sans guillemets (Durif n'a aucune citation ; celle de Jean-Marie Le Pen est réservée aux coups reçus).
  durif: { family: 'defense', action: t('sig.durif.act', { s: fmtS(I.SIG_PAIX_TIME) }), tirade: t('sig.durif.say'), telegraph: { type: 'ring', radius: I.SIG_PAIX_RADIUS } },
  jmlepen: { family: 'defense', action: t('sig.jmlepen.act', { s: fmtS(I.SIG_ENCORE_TIME) }), tirade: t('sig.jmlepen.say') },
  // Lot 6 (docs/pilotes-6.md) : tirade = `catchphrase` sourcée ; blague de jeu, sans guillemets, pour de Gaulle, Chirac et Mitterrand.
  coluche: { family: 'special', action: t('sig.coluche.act', { s: fmtS(I.SIG_RIRE_TIME) }), telegraph: { type: 'ring', radius: I.SIG_RIRE_RADIUS } },
  balladur: { family: 'special', action: t('sig.balladur.act', { s: fmtS(I.SIG_ARRET_TIME) }) },
  degaulle: { family: 'defense', action: t('sig.degaulle.act', { s: fmtS(I.SIG_HAUTEUR_TIME) }), tirade: t('sig.degaulle.say') },
  chirac: { family: 'boost', action: t('sig.chirac.act', { s: fmtS(I.SIG_POIGNEES_TIME) }), tirade: t('sig.chirac.say') },
  giscard: { family: 'boost', action: t('sig.giscard.act', { s: fmtS(I.SIG_ACCORDEON_TIME) }) },
  mitterrand: { family: 'boost', action: t('sig.mitterrand.act', { s: fmtS(I.SIG_FORCE_TIME) }), tirade: t('sig.mitterrand.say') },
  // Tirade = `catchphrase` sourcée.
  trump: { family: 'special', action: t('sig.trump.act', { n: I.SIG_TARIFF_COINS }), telegraph: { type: 'ring', radius: I.SIG_TARIFF_RADIUS } },
};

/** Fiche de lisibilité d'une signature (repli générique si le pilote est inconnu du catalogue). */
export function signaturePower(c: CharacterDef): PowerInfo {
  const s = c.signature;
  const x = SIG_EXTRA[s.id];
  return {
    key: `sig:${s.id}`,
    kind: 'signature',
    name: sigName(c),
    family: x?.family ?? 'special',
    effect: sigDescription(c),
    action: x?.action ?? (sigShort(c).split('—')[1]?.trim() || sigDescription(c)),
    tirade: x?.tirade ?? quoted(c.catchphrase ?? sigName(c)),
    ownerId: c.id,
    sigIcon: s.icon,
    telegraph: x?.telegraph,
  };
}

/** Pouvoir d'après une clé d'événement (`ItemKind` ou `sig:<id>`). */
export function powerByKey(key: string | undefined, characters: readonly CharacterDef[]): PowerInfo | null {
  if (!key) return null;
  if (key.startsWith('sig:')) {
    const id = key.slice(4);
    const c = characters.find((ch) => ch.signature.id === id);
    return c ? signaturePower(c) : null;
  }
  return (ITEM_POWERS as Record<string, PowerInfo>)[key] ?? null;
}

/** Retrouve un objet commun d'après un libellé d'événement (« Sondage Express ! », « Tract Glissant (lancé) »). */
export function itemFromLabel(label: string | undefined): ItemKind | null {
  if (!label) return null;
  for (const k of Object.keys(ITEM_POWERS) as ItemKind[]) if (label.startsWith(I.ITEM_LABELS[k])) return k;
  return null;
}

/** Pictogramme HTML d'un pouvoir (SVG des signatures, pictogramme SVG des objets — `itemIcons.ts`). */
export function powerIconHtml(p: PowerInfo, size = 32): string {
  if (p.kind === 'signature') return signatureIconSvg(p.sigIcon, size);
  return itemIconSvg(p.key, size);
}

const speed = (e: GameEffect): string => (e.mult !== undefined ? t('fx.speed', { p: pct(e.mult) }) : '');

/** Texte d'un effet subi (« culbute 1,2 s, vitesse −80 % », « −40 % de vitesse pendant 0,8 s »). */
export function effectText(e: GameEffect): string {
  switch (e.kind) {
    case 'spinout':
      return t('fx.spinout', { s: fmtS(e.duration) }) + speed(e);
    case 'slip':
      return t('fx.slip', { s: fmtS(e.duration) }) + speed(e);
    case 'slow':
      return t('fx.slow', { p: pct(e.mult ?? 1), s: fmtS(e.duration) });
    case 'push':
      return t('fx.push');
    case 'dazzle':
      return t('fx.dazzle', { s: fmtS(e.duration) });
    case 'grip':
      return t('fx.grip', { p: pct(e.mult ?? 1), s: fmtS(e.duration) });
    case 'boostCut':
      return t('fx.boostCut');
    case 'noDrift':
      return t('fx.noDrift', { s: fmtS(e.duration) });
    case 'speedCap':
      return t('fx.speedCap', { s: fmtS(e.duration) });
    case 'toll':
      return t(e.count === 1 ? 'fx.toll1' : 'fx.toll', { n: e.count ?? 0 });
  }
}

/** Liste ordonnée de l'écran « Pouvoirs » : les 16 objets, puis une signature par pilote. */
export function allPowers(characters: readonly CharacterDef[]): PowerInfo[] {
  const out: PowerInfo[] = [];
  for (const k of I.ITEM_ORDER) out.push(ITEM_POWERS[k]);
  for (const c of characters) out.push(signaturePower(c));
  return out;
}
