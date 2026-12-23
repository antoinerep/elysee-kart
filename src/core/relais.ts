/**
 * Mode Relais (docs/mode-relais.md) — règles pures : tours, équipes, temps avant la ligne, zone et essai de témoin,
 * réussite des bots, partage des commandes à deux sur un kart. Sans rendu, et sans allocation pendant la course.
 */
import type { CharacterDef, Difficulty, KartInput, RelaisState, RelaisStep } from './types';
import { CHARACTERS, drawable } from '../data/characters';
import { RELAIS_DUOS } from '../data/relaisDuos';
import * as T from '../physics/tuning';
import { mulberry32 } from './rng';

/** Décale la graine : ni le tirage des duos ni celui des passages ne rejouent la suite des bots ou des objets. */
const DUO_SEED_SALT = 0x2e1a15;
const PASS_SEED_SALT = 0x7e3014;

/** Nombre de tours valable : pair, entre 2 et 4 (1 → 2, 3 → 4, 5 → 4). */
export function relaisLaps(n: number | undefined): number {
  if (n === undefined || !Number.isFinite(n)) return T.RELAIS_LAPS_DEFAULT;
  const max = T.RELAIS_LAP_CHOICES[T.RELAIS_LAP_CHOICES.length - 1];
  return Math.min(max, Math.max(T.RELAIS_LAP_CHOICES[0], Math.ceil(n / T.RELAIS_TEAM_SIZE) * T.RELAIS_TEAM_SIZE));
}

/** Second pilote valable : lui-même s'il est connu et différent, sinon le premier pilote débloqué différent. */
export function relaisPartner(first: CharacterDef, partnerId: string | undefined, roster: readonly CharacterDef[] = CHARACTERS, known: (id: string) => CharacterDef | undefined = (id) => roster.find((c) => c.id === id)): CharacterDef {
  const p = partnerId === undefined ? undefined : known(partnerId);
  return p && p.id !== first.id ? p : (roster.find((c) => drawable(c) && c.id !== first.id) ?? first);
}

/** Id du duo que forment ces deux pilotes, dans un ordre ou dans l'autre ; null sinon. */
export function duoOf(a: string, b: string): string | null {
  return RELAIS_DUOS.find(({ drivers: [x, y] }) => (x === a && y === b) || (x === b && y === a))?.id ?? null;
}

const team = (duo: string | null, a: CharacterDef, b: CharacterDef): RelaisState => ({ duo, drivers: [a, b], active: 0, passes: 0, success: 0 });

/** Équipe humaine puis `bots` duos tirés au sort, sans pilote de l'humain ni pilote à débloquer. Même graine = mêmes duos. */
export function composeRelais(first: CharacterDef, second: CharacterDef, seed: number, bots = T.RACE_RACERS - 1, roster: readonly CharacterDef[] = CHARACTERS): RelaisState[] {
  const rnd = mulberry32(seed ^ DUO_SEED_SALT);
  const pool: RelaisState[] = [];
  for (const d of RELAIS_DUOS) {
    const [a, b] = d.drivers.map((id) => roster.find((c) => c.id === id && drawable(c) && c.id !== first.id && c.id !== second.id));
    if (a && b) pool.push(team(d.id, a, b));
  }
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return [team(duoOf(first.id, second.id), first, second), ...pool.slice(0, bots)];
}

/** Temps (s) avant la ligne, à la vitesse du moment. */
export function relaisEta(remaining: number, speed: number): number {
  return remaining / Math.max(speed, T.RELAIS_MIN_SPEED);
}

/** Tirage des passages de bots : une suite à part, un tirage par passage. */
export function relaisDraw(seed: number, difficulty: Difficulty): () => boolean {
  const rnd = mulberry32(seed ^ PASS_SEED_SALT);
  const p = T.RELAIS_BOT_SUCCESS[difficulty] ?? T.RELAIS_BOT_SUCCESS['150cc'];
  return () => rnd() < p;
}

/**
 * Témoin d'un kart. À chaque pas : `update` (annonce, zone, essai), puis `cross` si la ligne est franchie.
 * Seul endroit qui décide du résultat ; la jauge ne fait que lire `eta` et `sinceLine`.
 */
export class RelaisHandoff {
  /** Zone de témoin ouverte : la touche Objet ne sert plus qu'au témoin. */
  zone = false;
  eta = Infinity;
  /** Temps depuis la ligne (s) ; négatif = pas encore franchie. */
  sinceLine = -1;
  /** Résultat déjà acquis pour ce passage. */
  result: 'ok' | 'early' | null = null;
  /** Turbo dû, retenu tant que le kart n'est pas maîtrisé (s restantes). */
  boostHold = 0;
  private announced = false;
  private down = false;
  private lock = false;

  /** L'appui en cours ne doit pas atteindre l'objet. */
  get masked(): boolean {
    return this.zone || this.lock;
  }

  /**
   * Un pas. `last` : dernier tour, ou arrivé (ni annonce ni zone) ; `ready` : toutes les portes du tour sont franchies.
   * Renvoie l'étape à annoncer, ou null.
   */
  update(dt: number, remaining: number, speed: number, last: boolean, ready: boolean, key: boolean): RelaisStep | null {
    let out: RelaisStep | null = null;
    const fresh = key && !this.down;
    this.down = key;
    if (this.sinceLine >= 0) {
      this.sinceLine += dt;
      if (this.sinceLine > T.RELAIS_WINDOW_AFTER) {
        if (!this.result) out = 'none';
        this.clear();
        this.sinceLine = -1;
      }
    }
    if (this.sinceLine < 0) {
      this.eta = last ? Infinity : relaisEta(remaining, speed);
      if (!this.announced && this.eta <= T.RELAIS_ANNOUNCE_TIME) {
        this.announced = true;
        out = 'announce';
      }
      if (this.zone) {
        if (this.eta > T.RELAIS_ZONE_EXIT_TIME) this.zone = false;
      } else if (ready && this.eta <= T.RELAIS_ZONE_TIME) {
        this.zone = true;
        out = 'open';
      }
    }
    if (this.zone) {
      if (key) this.lock = true;
      if (fresh && !this.result) {
        if (this.sinceLine >= 0) {
          this.succeed();
          out = 'ok';
        } else this.result = this.eta <= T.RELAIS_WINDOW_BEFORE ? 'ok' : 'early';
      }
    }
    if (!key) this.lock = false;
    return out;
  }

  /** Ligne franchie. `bot` : résultat tiré au sort. Renvoie le message à afficher tout de suite, ou null (l'appui peut encore venir). */
  cross(bot?: boolean): RelaisStep | null {
    this.sinceLine = 0;
    this.eta = 0;
    this.zone = true;
    if (bot !== undefined) this.result = bot ? 'ok' : 'early';
    if (this.result === 'ok') this.succeed();
    return this.result;
  }

  /** Replacement avant la ligne : tout repart de zéro, essai compris. Après la ligne, le passage est acquis. */
  respawn(): void {
    if (this.sinceLine < 0) this.clear();
  }

  /** Reprise après une pause : la touche doit être relâchée puis appuyée. */
  hold(): void {
    this.down = this.lock = true;
  }

  /** Turbo dû : vrai une seule fois, quand le kart est maîtrisé ; perdu après RELAIS_BOOST_HOLD_MAX. */
  takeBoost(dt: number, controlled: boolean): boolean {
    if (this.boostHold <= 0) return false;
    if (controlled) {
      this.boostHold = 0;
      return true;
    }
    this.boostHold -= dt;
    return false;
  }

  private succeed(): void {
    this.result = 'ok';
    this.boostHold = T.RELAIS_BOOST_HOLD_MAX;
  }

  private clear(): void {
    this.zone = this.announced = false;
    this.result = null;
    this.eta = Infinity;
  }
}

/**
 * À deux sur un kart : l'un conduit, l'autre lance l'objet et le pouvoir, et prend le témoin. Fond les deux entrées en une seule,
 * celle que reçoit la course.
 */
export class RelaisCrew {
  driver: 0 | 1 = 0;
  /** Celui qui lance l'objet et le pouvoir ; change de main à la fermeture de la zone de témoin. */
  holder: 0 | 1 = 1;
  /** Le conducteur vient d'appuyer sur Objet ou Pouvoir pour la première fois de la course (vrai pendant un pas). */
  blocked = false;
  private told = false;
  private takeover = 0;
  private acted = true;
  private holderLock = false;
  private powerLock = false;
  private driverKey = true;
  private readonly out: KartInput = { steer: 0, throttle: 0, brake: 0, drift: false, trick: false, useItem: false, useSignature: false };

  /** Qui tient la direction en ce moment (l'ancien conducteur, tant que le nouveau n'a rien fait). */
  get steering(): 0 | 1 {
    return this.acted ? this.driver : this.driver === 0 ? 1 : 0;
  }

  /** `active` : pilote en piste ; `zone` : zone de témoin ouverte ; `auto` : l'accélérateur automatique du conducteur est en marche. */
  combine(a: KartInput, b: KartInput, active: 0 | 1, zone: boolean, dt: number, auto = false): KartInput {
    if (active !== this.driver) {
      this.driver = active;
      this.takeover = T.RELAIS_TAKEOVER_TIME;
      this.acted = false;
    }
    const cur = active === 0 ? a : b;
    const holder = active === 0 ? 1 : 0;
    if (!zone && holder !== this.holder) {
      this.holder = holder;
      this.holderLock = this.powerLock = true;
    }
    const o = this.out;
    if (!this.acted && (Math.abs(cur.steer) > T.RELAIS_TAKEOVER_STEER || (cur.throttle > 0.05 && !auto) || cur.brake > 0.05 || cur.drift)) this.acted = true;
    if (this.takeover > 0) this.takeover -= dt;
    else this.acted = true;
    const src = this.acted ? cur : active === 0 ? b : a;
    o.steer = src.steer;
    o.drift = src.drift;
    o.trick = src.trick;
    o.trickDir = src.trickDir;
    o.brake = cur.brake;
    o.throttle = this.takeover > 0 && cur.brake <= 0.05 ? 1 : cur.throttle;

    const mate = this.holder === 0 ? a : b;
    const key = mate.useItem;
    const power = mate.useSignature ?? false;
    if (!key) this.holderLock = false;
    if (!power) this.powerLock = false;
    o.useItem = key && !this.holderLock;
    o.useSignature = power && !this.powerLock;
    const tried = cur.useItem || (cur.useSignature ?? false);
    const wrong = this.driver !== this.holder && tried;
    this.blocked = wrong && !this.driverKey && !zone && !this.told;
    if (this.blocked) this.told = true;
    this.driverKey = tried;
    return o;
  }
}
