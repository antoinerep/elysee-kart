/**
 * v0.2.3 — Catalogue de lisibilité des pouvoirs (DESIGN §4.6, §5) : 14 objets communs + 16 signatures.
 * Source unique pour les bandeaux d'action / de conséquence, la fiche « Pouvoir », l'écran « Pouvoirs »,
 * le journal et le télégraphe au sol. Les chiffres viennent de `items/itemTuning.ts` (lecture seule) ou,
 * pour les signatures pas encore codées par src/items, de DESIGN §4.2.
 */
import type { CharacterDef, GameEffect, ItemKind } from '../core/types';
import * as I from '../items/itemTuning';
import { ROCKET_EXIT_TIME, STAR_SPEED_MULT } from '../physics/tuning';
import { signatureIconSvg } from './sigIcons';
import { FAMILY_COLORS, itemIconSvg, type PowerFamily } from './itemIcons';

/** Familles d'objets (DESIGN §5) : couleur + forme — définies avec les pictogrammes (`itemIcons.ts`). */
export { FAMILY_COLORS, type PowerFamily };
export const FAMILY_LABELS: Record<PowerFamily, string> = {
  piege: 'Piège',
  projectile: 'Projectile',
  boost: 'Boost',
  defense: 'Défense',
  special: 'Spécial',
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

const pct = (m: number): string => `${Math.round((1 - m) * 100)} %`;
export const fmtS = (s: number): string => `${(Math.round(s * 10) / 10).toString().replace('.', ',')} s`;

export const ITEM_POWERS: Record<ItemKind, PowerInfo> = {
  tract: {
    key: 'tract',
    kind: 'item',
    name: 'Tract Glissant',
    family: 'piege',
    glyph: '■',
    effect: `Posé derrière toi (ou lancé ${I.TRACT_THROW_DIST} m devant en tenant Saut). Au contact : glissade ${fmtS(I.TRACT_SLIP_TIME)}, vitesse −${pct(I.TRACT_SPEED_MULT)}.`,
    action: `posé derrière toi : qui roule dessus glisse ${fmtS(I.TRACT_SLIP_TIME)}`,
    tirade: '« Lisez mon programme ! »',
  },
  sondageExpress: {
    key: 'sondageExpress',
    kind: 'item',
    name: 'Sondage Express',
    family: 'projectile',
    glyph: '◆',
    effect: `Tir droit devant (${I.EXPRESS_SPEED} m/s, ${I.EXPRESS_BOUNCES} rebonds). Touché : culbute ${fmtS(I.PROJECTILE_SPIN_TIME)}, vitesse −${pct(I.PROJECTILE_SPEED_MULT)}.`,
    action: `tir droit devant : culbute ${fmtS(I.PROJECTILE_SPIN_TIME)} pour qui est touché`,
    tirade: '« Sondage du jour : tu perds ! »',
  },
  sondageGuide: {
    key: 'sondageGuide',
    kind: 'item',
    name: 'Sondage-Téléguidé',
    family: 'projectile',
    glyph: '◆',
    effect: `Suit la piste puis fonce sur le kart juste devant. Culbute ${fmtS(I.PROJECTILE_SPIN_TIME)}. Gardé en main, il bloque 1 tir arrivant de derrière.`,
    action: `traque le kart juste devant toi : culbute ${fmtS(I.PROJECTILE_SPIN_TIME)}`,
    tirade: '« Ce sondage vous suit partout. »',
  },
  coalition: {
    key: 'coalition',
    kind: 'item',
    name: 'Coalition Boost',
    family: 'boost',
    glyph: '▲',
    effect: `Boost ${fmtS(I.COALITION_BOOST_TIME)} ×${I.COALITION_BOOST_MULT.toString().replace('.', ',')}, +${fmtS(I.COALITION_PER_KART)} par kart à moins de ${I.COALITION_RADIUS} m (max +${fmtS(I.COALITION_MAX_BONUS)}). Jusqu'à +35 % de durée quand on le tire en queue de peloton.`,
    action: `boost ${fmtS(I.COALITION_BOOST_TIME)}, plus long si des karts t'entourent`,
    tirade: '« L’union fait la force ! »',
    telegraph: { type: 'ring', radius: I.COALITION_RADIUS },
  },
  bouclier: {
    key: 'bouclier',
    kind: 'item',
    name: 'Bouclier Européen',
    family: 'defense',
    glyph: '●',
    effect: `Bulle étoilée ${fmtS(I.SHIELD_TIME)} qui absorbe 1 coup (sauf la Motion de Censure).`,
    action: `tu encaisses le prochain coup (${fmtS(I.SHIELD_TIME)})`,
    tirade: '« Protégé par Bruxelles ! »',
  },
  censure: {
    key: 'censure',
    kind: 'item',
    name: 'Motion de Censure',
    family: 'special',
    glyph: '★',
    effect: `Vole vers le 1er. Impact ${I.CENSURE_IMPACT_RADIUS} m : vitesse max −${pct(I.CENSURE_VMAX_MULT)} pendant ${fmtS(I.CENSURE_SLOW_TIME)}. Esquivable en boost.`,
    action: `vole vers le 1er : −${pct(I.CENSURE_VMAX_MULT)} de vitesse ${fmtS(I.CENSURE_SLOW_TIME)}`,
    tirade: '« Le gouvernement est renversé ! »',
  },
  langueDeBois: {
    key: 'langueDeBois',
    kind: 'item',
    name: 'Langue de Bois',
    family: 'defense',
    glyph: '●',
    effect: `Bulle de planches ${fmtS(I.LDB_TIME)} : renvoie le 1er projectile à son lanceur, ou absorbe un piège / un ralentissement (pas la Motion de Censure).`,
    action: `le prochain tir repart chez son lanceur (${fmtS(I.LDB_TIME)})`,
    tirade: '« Je ne répondrai pas à cette question. »',
  },
  promesse: {
    key: 'promesse',
    kind: 'item',
    name: 'Promesse de Campagne',
    family: 'piege',
    glyph: '■',
    effect: `Fausse boîte « ? » posée ${I.PROMESSE_DROP_BACK} m derrière toi (le « ? » est à l'envers). Au contact : glissade ${fmtS(I.PROMESSE_SLIP_TIME)}, vitesse −${pct(I.PROMESSE_SPEED_MULT)}.`,
    action: `fausse boîte derrière toi : qui la prend glisse ${fmtS(I.PROMESSE_SLIP_TIME)}`,
    tirade: '« Demain, on rase gratis ! »',
  },
  tripleSondage: {
    key: 'tripleSondage',
    kind: 'item',
    name: 'Triple Sondage',
    family: 'projectile',
    glyph: '◆',
    effect: `1er appui : ${I.TRIPLE_COUNT} sondages en orbite (chacun bloque 1 tir). Appuis suivants : un Téléguidé vers le kart devant (culbute ${fmtS(I.PROJECTILE_SPIN_TIME)}).`,
    action: `${I.TRIPLE_COUNT} sondages en orbite, puis un tir téléguidé par appui`,
    tirade: '« Trois sondages valent mieux qu’un ! »',
    telegraph: { type: 'ring', radius: I.TRIPLE_ORBIT_RADIUS },
  },
  referendum: {
    key: 'referendum',
    kind: 'item',
    name: 'Référendum',
    family: 'special',
    glyph: '★',
    effect: `Le 1er et le 2e : vitesse max −${pct(I.REFERENDUM_VMAX_MULT)} pendant ${fmtS(I.REFERENDUM_SLOW_TIME)}, sans culbute. Paré par un bouclier.`,
    action: `le 1er et le 2e ralentis ${fmtS(I.REFERENDUM_SLOW_TIME)}`,
    tirade: '« Le peuple a tranché : freinez ! »',
  },
  greve: {
    key: 'greve',
    kind: 'item',
    name: 'Grève Générale',
    family: 'special',
    glyph: '★',
    effect: `Rattrapage : TOUS les karts devant toi : vitesse max −${pct(I.GREVE_VMAX_MULT)} pendant ${fmtS(I.GREVE_SLOW_TIME)}. Paré par un bouclier.`,
    action: `tous les karts devant toi ralentis ${fmtS(I.GREVE_SLOW_TIME)}`,
    tirade: '« Tout le monde s’arrête… sauf moi ! »',
  },
  remaniement: {
    key: 'remaniement',
    kind: 'item',
    name: 'Remaniement',
    family: 'boost',
    glyph: '▲',
    effect: `Rattrapage : méga-boost ${fmtS(I.REMANIEMENT_TIME)} ×${I.REMANIEMENT_MULT.toString().replace('.', ',')}, hors-piste ignoré, intouchable ; bouscule les karts frôlés (−${pct(I.REMANIEMENT_BUMP_MULT)} ${fmtS(I.REMANIEMENT_BUMP_TIME)}). Plus long en queue de peloton.`,
    action: `méga-boost intouchable ${fmtS(I.REMANIEMENT_TIME)}`,
    tirade: '« Nouveau gouvernement, nouvelle vitesse ! »',
  },
  fusee: {
    key: 'fusee',
    kind: 'item',
    name: 'Fusée Remontada',
    family: 'boost',
    glyph: '▲',
    effect: `Ton kart devient une fusée : il suit la piste tout seul environ ${fmtS(I.FUSEE_TIME + ROCKET_EXIT_TIME)}, intouchable, et fait culbuter les karts percutés. Lâche tout, tu reprends la main en ligne droite. En vol plané, elle part au poser.`,
    action: 'elle pilote, lâche tout !',
    tirade: '« Donné perdant à 20 heures… en tête à 20 h 05 ! »',
  },
  etoile: {
    key: 'etoile',
    kind: 'item',
    name: 'Immunité étoilée',
    family: 'defense',
    glyph: '●',
    effect: `${fmtS(I.ETOILE_TIME)} d'invincibilité : +${Math.round((STAR_SPEED_MULT - 1) * 100)} % de vitesse, l'herbe ne ralentit plus, et tout kart touché part en culbute. En vol plané, elle protège sans accélérer.`,
    action: `intouchable ${fmtS(I.ETOILE_TIME)}, fonce !`,
    tirade: '« Les poursuites ? Quelles poursuites ? »',
  },
};

interface SigExtra {
  family: PowerFamily;
  action: string;
  tirade: string;
  telegraph?: TelegraphShape;
}

/** Compléments par signature (l'effet chiffré complet = `signature.description` des fiches). */
const SIG_EXTRA: Record<string, SigExtra> = {
  lepen: {
    family: 'piege',
    action: `barrière ${I.SIG_DOUANE_DROP_BACK} m derrière toi : qui la touche perd ${pct(I.SIG_DOUANE_SPEED_MULT)} de vitesse`,
    tirade: '« Contrôle ! »',
    telegraph: { type: 'rect', z0: -I.SIG_DOUANE_DROP_BACK - 1, z1: -I.SIG_DOUANE_DROP_BACK + 1, width: I.SIG_DOUANE_MAX_WIDTH },
  },
  bardella: {
    family: 'special',
    action: `flash devant toi : les karts à moins de ${I.SIG_SELFIE_RANGE} m sont éblouis ${fmtS(I.SIG_SELFIE_DAZZLE)}`,
    tirade: '« Souriez, vous êtes filmés ! »',
    telegraph: { type: 'sector', radius: I.SIG_SELFIE_RANGE, halfAngleDeg: I.SIG_SELFIE_HALF_ANGLE },
  },
  philippe: {
    family: 'boost',
    action: `boost ${fmtS(I.SIG_493_TIME)}, le hors-piste ne te ralentit plus`,
    tirade: '« Adopté sans vote ! »',
  },
  attal: {
    family: 'boost',
    action: `boost éclair ${fmtS(I.SIG_ATTAL_TIME)}, recharge rapide`,
    tirade: '« Plus vite que mon ombre ! »',
  },
  retailleau: {
    family: 'special',
    action: `les karts jusqu'à ${I.SIFFLET_RANGE} m devant : −${pct(I.SIFFLET_VMAX_MULT)} pendant ${fmtS(I.SIFFLET_SLOW_TIME)}`,
    tirade: '« L’ordre, l’ordre, l’ordre ! »',
    telegraph: { type: 'rect', z0: I.SIFFLET_MIN_AHEAD, z1: I.SIFFLET_RANGE, width: 6 },
  },
  lisnard: {
    family: 'boost',
    action: `tapis rouge devant : boost ${fmtS(I.SIG_TAPIS_BOOST_TIME)} pour tous ceux qui roulent dessus`,
    tirade: '« Bienvenue sur la Croisette ! »',
    telegraph: { type: 'rect', z0: I.SIG_TAPIS_START, z1: I.SIG_TAPIS_START + I.SIG_TAPIS_LENGTH, width: I.SIG_TAPIS_WIDTH },
  },
  melenchon: {
    family: 'defense',
    action: `un clone te suit ${fmtS(I.HOLO_LIFE)} : il attire les tirs et encaisse 1 coup`,
    tirade: '« La République, c’est moi ! »',
    telegraph: { type: 'disc', z: -I.HOLO_BACK, radius: 1.3 },
  },
  glucksmann: {
    family: 'defense',
    action: `${I.STARS_COUNT} étoiles bloquent ${I.STARS_BLOCKS} tirs et bousculent au contact`,
    tirade: '« L’Europe vous protège ! »',
    telegraph: { type: 'ring', radius: I.STARS_BUMP_RADIUS },
  },
  roussel: {
    family: 'piege',
    action: `3 flaques de fondue derrière toi : qui roule dedans perd ${pct(I.SIG_FONDUE_SPEED_MULT)} de vitesse`,
    tirade: '« À table, camarades ! »',
    telegraph: { type: 'rect', z0: -I.SIG_FONDUE_SPOTS[2][0] - I.SIG_FONDUE_RADIUS, z1: -I.SIG_FONDUE_SPOTS[0][0] + I.SIG_FONDUE_RADIUS, width: 7.6 },
  },
  zemmour: {
    family: 'projectile',
    action: `livre géant lancé à ${I.SIG_PAVE_RANGE} m : culbute ${fmtS(I.SIG_PAVE_TUMBLE)} à l’impact`,
    tirade: '« Hein ? »',
    telegraph: { type: 'disc', z: I.SIG_PAVE_RANGE, radius: I.SIG_PAVE_RADIUS },
  },
  villepin: {
    family: 'special',
    action: `onde de choc devant : écarte les karts de ${I.SIG_TIRADE_PUSH} m, les freine et balaie les pièges`,
    tirade: '« Et c’est un vieux pays qui vous parle ! »',
    telegraph: { type: 'sector', radius: I.SIG_TIRADE_RANGE, halfAngleDeg: I.SIG_TIRADE_HALF_ANGLE },
  },
  arthaud: {
    family: 'piege',
    action: `piquet de grève derrière toi : un mur pendant ${fmtS(I.SIG_PIQUET_LIFE)}`,
    tirade: '« Tous ensemble, grève générale ! »',
    telegraph: { type: 'rect', z0: -I.SIG_PIQUET_BACK - 0.6, z1: -I.SIG_PIQUET_BACK + 0.6, width: I.SIG_PIQUET_WIDTH },
  },
  riner: {
    family: 'special',
    action: `projette le kart à ${I.SIG_IPPON_RANGE} m (culbute ${fmtS(I.SIG_IPPON_TUMBLE_TIME)}) ; sinon boost`,
    tirade: '« Ippon ! »',
    telegraph: { type: 'sector', radius: I.SIG_IPPON_RANGE, halfAngleDeg: I.SIG_IPPON_HALF_ANGLE },
  },
  macron: {
    family: 'defense',
    action: `boost ${fmtS(I.SIG_EMT_BOOST_TIME)} ET bouclier ${fmtS(I.SIG_EMT_SHIELD_TIME)}, en même temps`,
    tirade: '« En même temps… For Sure ! »',
  },
  merkel: {
    family: 'defense',
    action: `bouclier ${fmtS(I.RAUTE_LIFE)} qui renvoie le 1er tir ; intact, boost`,
    tirade: '« Wir schaffen das ! »',
  },
  merz: {
    family: 'projectile',
    action: `un avion largue une caisse sur le kart devant : culbute ${fmtS(I.SIG_COUCOU_TUMBLE)}. Personne ? Il te remorque`,
    tirade: '« Achtung, livraison ! »',
  },
};

/** Fiche de lisibilité d'une signature (repli générique si le pilote est inconnu du catalogue). */
export function signaturePower(c: CharacterDef): PowerInfo {
  const s = c.signature;
  const x = SIG_EXTRA[s.id];
  return {
    key: `sig:${s.id}`,
    kind: 'signature',
    name: s.name,
    family: x?.family ?? 'special',
    effect: s.description,
    action: x?.action ?? (s.short?.split('—')[1]?.trim() || s.description),
    tirade: x?.tirade ?? (c.catchphrase ? `« ${c.catchphrase} »` : `« ${s.name} »`),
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
  for (const k of Object.keys(ITEM_POWERS) as ItemKind[]) if (label.startsWith(ITEM_POWERS[k].name)) return k;
  return null;
}

/** Pictogramme HTML d'un pouvoir (SVG des signatures, pictogramme SVG des objets — `itemIcons.ts`). */
export function powerIconHtml(p: PowerInfo, size = 32): string {
  if (p.kind === 'signature') return signatureIconSvg(p.sigIcon, size);
  return itemIconSvg(p.key, size);
}

/** Texte d'un effet subi (« culbute 1,2 s, vitesse −80 % », « −40 % de vitesse pendant 0,8 s »). */
export function effectText(e: GameEffect): string {
  switch (e.kind) {
    case 'spinout':
      return `culbute ${fmtS(e.duration)}${e.mult !== undefined ? `, vitesse −${pct(e.mult)}` : ''}`;
    case 'slip':
      return `glissade ${fmtS(e.duration)}${e.mult !== undefined ? `, vitesse −${pct(e.mult)}` : ''}`;
    case 'slow':
      return `−${pct(e.mult ?? 1)} de vitesse pendant ${fmtS(e.duration)}`;
    case 'push':
      return 'bousculé';
    case 'dazzle':
      return `ébloui ${fmtS(e.duration)}`;
  }
}

/** Liste ordonnée des 28 entrées de l'écran « Pouvoirs » : 12 objets puis les 16 signatures. */
export function allPowers(characters: readonly CharacterDef[]): PowerInfo[] {
  const out: PowerInfo[] = [];
  for (const k of I.ITEM_ORDER) out.push(ITEM_POWERS[k]);
  for (const c of characters) out.push(signaturePower(c));
  return out;
}
