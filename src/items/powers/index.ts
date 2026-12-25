/**
 * Table des pouvoirs « un fichier par pouvoir ».
 *
 * Ajouter un pouvoir :
 * 1. constantes `SIG_…` dans ../itemTuning.ts ;
 * 2. src/items/powers/<id>.ts exporte un `PowerDef` (`fire`, `step`, `view` — contrat dans types.ts) ;
 * 3. une ligne ci-dessous : bots, réseau, écran partagé, Bataille et recyclage sont pris en charge ;
 * 4. quand l'utiliser (bots) : une entrée dans src/ai/powerTactics.ts ;
 * 5. le son : une entrée dans src/audio/powerSfx.ts ;
 * 6. fiche : src/data/characters.ts (description, `short`, `icon`), src/ui/powers.ts (`SIG_EXTRA`), src/ui/sigIcons.ts.
 * tests/unit/signature-powers.test.ts échoue tant qu'un pilote du jeu n'a pas les points 2 à 5.
 */
import { arthaud } from './arthaud';
import { balladur } from './balladur';
import { bardella } from './bardella';
import { bayrou } from './bayrou';
import { besancenot } from './besancenot';
import { boutin } from './boutin';
import { bove } from './bove';
import { cheminade } from './cheminade';
import { chirac } from './chirac';
import { coluche } from './coluche';
import { cope } from './cope';
import { degaulle } from './degaulle';
import { dupontaignan } from './dupontaignan';
import { durif } from './durif';
import { giscard } from './giscard';
import { hamon } from './hamon';
import { hollande } from './hollande';
import { hue } from './hue';
import { jmlepen } from './jmlepen';
import { joly } from './joly';
import { laguiller } from './laguiller';
import { lassalle } from './lassalle';
import { lisnard } from './lisnard';
import { merz } from './merz';
import { mitterrand } from './mitterrand';
import { pecresse } from './pecresse';
import { poutou } from './poutou';
import { roussel } from './roussel';
import { royal } from './royal';
import { sarkozy } from './sarkozy';
import { taubira } from './taubira';
import { tondelier } from './tondelier';
import { trump } from './trump';
import { villepin } from './villepin';
import { washington } from './washington';
import { zemmour } from './zemmour';
import type { PowerDef } from './types';

export const POWERS: Readonly<Record<string, PowerDef>> = Object.fromEntries(
  [
    bardella, lisnard, roussel, zemmour, villepin, arthaud, merz, hollande, poutou, boutin, lassalle, cheminade, washington,
    royal, sarkozy, bayrou, pecresse, hamon, dupontaignan, tondelier, joly,
    bove, besancenot, laguiller, cope, hue, taubira,
    durif, jmlepen,
    coluche, balladur, degaulle, chirac, giscard, mitterrand,
    trump,
  ].map((p) => [p.id, p]),
);

/** Pouvoirs plus anciens, écrits directement dans ItemSystem.fireSignature. */
export const BUILT_IN_POWERS: readonly string[] = ['lepen', 'philippe', 'attal', 'retailleau', 'melenchon', 'glucksmann', 'macron', 'merkel', 'riner'];

export function hasDedicatedPower(signatureId: string): boolean {
  return signatureId in POWERS || BUILT_IN_POWERS.includes(signatureId);
}
