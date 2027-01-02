/**
 * Système d'objets (Milestone 2) : boîtes « ? », roulette pondérée par rang ET écart au leader, 18 objets
 * communs (DESIGN §5 ; v0.7 : Langue de Bois, Promesse de Campagne, Triple Sondage, Référendum, Grève Générale,
 * Remaniement ; cadeaux des derniers : Fusée Remontada, Immunité étoilée ; pari : Grosse Valise, dans `suitcase.ts` ; très rares : Révolution, dans `revolution.ts`, et Coup d'État, dans `coup.ts`),
 * signatures (DESIGN §4.2) : les 9 premières ici, les suivantes dans `powers/` (un fichier par pouvoir), visuels procéduraux.
 * Le Pen — « Douane ! » : barrière de poste-frontière posée derrière (objets uniquement, aucune personne, §1).
 * Macron — « En même temps » : boost ET bouclier à la fois, deux traînées rouge/bleue.
 *
 * Contrats :
 * - N'agit sur les karts QUE via `KartControl` (applyBoost/Spinout/Slip/Slow/push).
 * - Propriétaire des minuteries `rouletteTime`, `shieldTime`, `signatureActiveTime` (décrémentées ici).
 *   La recharge de `signatureCharge` (0 → 1) appartient au RaceManager ; l'ItemSystem la remet à 0 à l'usage.
 * - Entrées lues sur fronts montants : `input.useItem`, `input.useSignature`.
 * - Tract Glissant : posé derrière par défaut ; LANCÉ 15 m DEVANT si le bouton saut/drift (`input.drift`)
 *   est tenu au moment de l'appui ET que le kart n'est pas en drift.
 * - Sondage-Téléguidé détenu (non utilisé) : bloque 1 projectile arrivant par l'arrière (puis disparaît).
 * - Pools préalloués, aucune allocation dans `update`/`render`.
 */
import * as THREE from 'three';
import type { GameEvent, ItemKind, ItemSystemApi, KartControl, PowerSpawn, RaceContext, RacerState } from '../core/types';
import { COUNTDOWN_LIGHTS, COUNTDOWN_STEP, FIXED_DT, KART_RADIUS, RACE_RACERS, TEAM_COALITION_ALLY_MULT, TEAM_COALITION_ALLY_TIME, TRAHISON_BOOST_MULT, TRAHISON_BOOST_TIME } from '../physics/tuning';
import { TEAM_TEXTS } from '../ui/teamTexts';
import { allied, alliedIds, opponentRank } from '../core/teams';
import { createRng } from '../ai/rng';
import { getTrackSampler, type TrackSampler } from '../ai/trackSampler';
import * as I from './itemTuning';
import { rollItem } from './roulette';
import { TurncoatSystem } from './trahison';
import { FusionSystem } from './fusion';
import { drawRow } from './itemTuning';
import { corridorExitOk, inCorridor, prepareRocketExits, rocketExitAhead, rocketExitGrade } from './rocketExit';
import { publishHazards, unpublishHazards, type HazardBlast, type HazardProjectile, type HazardTrap, type HazardView } from './hazards';
import { createItemMeshes, type ItemMeshes } from './itemVisuals';
import { POWERS } from './powers';
import { PowerSystem } from './powers/PowerSystem';
import { CoupSystem } from './coup';
import { RareLocks } from './rare';
import { RevolutionSystem } from './revolution';
import { SuitcaseSystem } from './suitcase';

type TrapKind = 'tract' | 'douane' | 'promesse';
type ProjKind = 'express' | 'guided' | 'censure';
type HitKind = 'projectile' | 'tract' | 'douane' | 'ippon' | 'promesse' | 'fusee' | 'etoile';
/** Résultat d'un coup : ignoré (l'objet reste), bloqué (bouclier, leurre…), appliqué. */
const HIT_IGNORED = 0;
const HIT_BLOCKED = 1;
const HIT_APPLIED = 2;

/** Parades des premiers pouvoirs : l'invité les reconnaît à leur libellé (français sur le fil). */
const PARRY_HOLO = 'Hologramme !';
const PARRY_STARS = "Étoiles d'Europe !";
const PARRY_RAUTE = 'Raute : retour à l’envoyeur !';

/** Points de l'arc de projection (Ippon). */
const IPPON_ARC_POINTS = 8;
const IPPON_COS = Math.cos((I.SIG_IPPON_HALF_ANGLE * Math.PI) / 180);

interface Trap extends HazardTrap {
  kind: TrapKind;
  y: number;
  life: number;
  age: number;
  /** Douane : extrémités de la barrière (A = ancrage au bord de la route, B = bout intérieur). */
  ax: number;
  az: number;
  bx: number;
  bz: number;
  /** Douane : karts déjà contrôlés (bit = index du racer) — la barrière se relève pour eux. */
  hitMask: number;
  px: number;
  py: number;
  pz: number;
  heading: number;
}

interface Projectile extends HazardProjectile {
  kind: ProjKind;
  /** Objet d'origine (bandeaux : `power` des événements). */
  power: ItemKind;
  y: number;
  vy: number;
  life: number;
  age: number;
  bounces: number;
  s: number;
  lat: number;
  locked: boolean;
  /** Décoy visé (index dans le pool) ou -1. */
  decoy: number;
  px: number;
  py: number;
  pz: number;
  trail: Float32Array;
  trailHead: number;
  trailTick: number;
}

interface Decoy {
  active: boolean;
  kind: 'holo';
  ownerId: number;
  side: number;
  back: number;
  life: number;
  x: number;
  y: number;
  z: number;
}

interface RacerFx {
  prevUse: boolean;
  prevSig: boolean;
  /** Dernier pouvoir lancé : en relais, le pilote peut changer avant la fin de son effet. */
  sigId: string;
  rauteTime: number;
  rauteIntact: boolean;
  starsTime: number;
  starsBlocks: number;
  sirenTime: number;
  bumpCooldown: number;
  /** Ippon subi : délai avant le ralentissement (après la culbute). */
  ipponSlowDelay: number;
  /** Ippon subi : visuel « projection » (arc + anneau) restant, et point de départ de l'arc. */
  ipponFxTime: number;
  ipponFromX: number;
  ipponFromY: number;
  ipponFromZ: number;
  /** En même temps : durée restante des traînées, bouclier issu de la signature, historique (x, y, z, yaw). */
  emtTime: number;
  emtShield: boolean;
  /** Invité : fin du bouclier « En même temps » (s) ; l'instantané dit seulement s'il est là. */
  emtShieldLeft: number;
  emtHist: Float32Array;
  emtHead: number;
  emtCount: number;
  emtTick: number;
  /** v0.7 — Position « en queue » (0 = 1er … 1 = 8e/loin) au tirage de l'objet détenu, et objet tiré. */
  itemTail: number;
  rolledItem: ItemKind | null;
  /** Langue de Bois active (s). */
  ldbTime: number;
  /** Triple Sondage : sondages en orbite, déployés, délai avant le prochain tir. */
  orbitCount: number;
  orbitDeployed: boolean;
  orbitCooldown: number;
  /** Remaniement : intouchable (s). */
  remanTime: number;
  /** Fusée ou Valise demandée en vol plané : elle part au poser. */
  rocketArmed: boolean;
  /** Pouvoir de `powers/` demandé en vol plané : il part au poser. */
  sigArmed: boolean;
  /** Fusée / étoile déclenchée ici (hôte, hors ligne) : décide des chocs. Un client en ligne ne le pose jamais. */
  blast: 'none' | 'fusee' | 'etoile';
  /** Protection restante après la fusée (s) ; délai avant de pouvoir être culbuté de nouveau (s). */
  rocketGuard: number;
  blastCooldown: number;
  /** Visuels subis : pancarte de grève, urne de référendum (s). */
  strikeFxTime: number;
  ballotFxTime: number;
  /** Attal : terrasse de bistrot vide (visuel seul) — temps restant, position monde et cap. */
  bistrotTime: number;
  bistrotX: number;
  bistrotY: number;
  bistrotZ: number;
  bistrotYaw: number;
}

interface Box {
  x: number;
  y: number;
  z: number;
  active: boolean;
  respawn: number;
}

/** Libellés de repli si `character.signature.name` est vide. */
const SIGNATURE_LABELS: Readonly<Record<string, string>> = {
  lepen: 'Douane !',
  philippe: '49.3 Turbo',
  attal: 'Turbo Jeunesse',
  retailleau: "Sifflet de l'Ordre",
  melenchon: 'Hologramme',
  glucksmann: "Étoiles d'Europe",
  macron: 'En même temps !',
  merkel: 'Raute',
  riner: 'Ippon',
};

/** La Motion de Censure dure autant pour tout le monde (Tenir bon n'y change rien). */
const FULL = { full: true } as const;

/** Pouvoirs qui traversent les pièges tant qu'ils sont actifs. */
const TRAP_PROOF: readonly string[] = ['philippe', 'washington'];

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _v = new THREE.Vector3();
const _c = new THREE.Color();
/** Euler dédié à la barrière (ordre YXZ : lacet puis levée), pour ne pas changer l'ordre de `_e`. */
const _eb = new THREE.Euler(0, 0, 0, 'YXZ');
/** Angle (rad) de la barrière levée. */
const DOUANE_RAISED = 1.35;

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

const cm = (v: number): number => Math.round(v * 100) / 100;

/** Place d'un visuel, jointe à l'événement `signature` pour les invités (cm, angle au 1/10 000 rad). */
function spot(l: number, x: number, y: number, z: number, w: number, a = 0, b = 0, c = 0): PowerSpawn {
  return { p: 0, l, x: cm(x), y: cm(y), z: cm(z), w: Math.round(w * 1e4) / 1e4, a: cm(a), b: cm(b), c: cm(c) };
}

/**
 * Longueur (m) de la barrière « Douane ! » sur une route de demi-largeur `roadHalfWidth` :
 * 50 % de la largeur, au plus SIG_DOUANE_MAX_WIDTH, et il reste toujours ≥ SIG_DOUANE_MIN_GAP m libres.
 */
export function douaneLength(roadHalfWidth: number): number {
  const w = 2 * roadHalfWidth;
  return Math.max(0, Math.min(w * I.SIG_DOUANE_WIDTH_FRAC, I.SIG_DOUANE_MAX_WIDTH, w - I.SIG_DOUANE_MIN_GAP));
}

class ItemSystem implements ItemSystemApi {
  private ctx: RaceContext;
  private readonly rng: () => number;
  private readonly smp: TrackSampler;
  private readonly boxes: Box[] = [];
  private readonly traps: Trap[] = [];
  private readonly projectiles: Projectile[] = [];
  private readonly decoys: Decoy[] = [];
  private readonly fx: RacerFx[] = [];
  private readonly blasts: HazardBlast[] = [];
  private readonly hazards: HazardView;
  private readonly meshes: ItemMeshes;
  private readonly powers: PowerSystem;
  private readonly suitcase: SuitcaseSystem;
  private readonly rare: RareLocks;
  private readonly revolution: RevolutionSystem;
  private readonly coup: CoupSystem;
  /** Veste Retournée (Coalitions). */
  private readonly turncoat: TurncoatSystem;
  /** Fusion (hors ligne). */
  private readonly fusion: FusionSystem;
  private time = 0;
  /** Invité en ligne (dès le premier événement de l'hôte) : les premiers pouvoirs ne sont que dessinés, sans contact ni boost. */
  private mirrored = false;

  constructor(ctx: RaceContext, seed: number) {
    this.ctx = ctx;
    this.rng = createRng(seed);
    this.smp = getTrackSampler(ctx.track);
    const boxPos = ctx.track.itemBoxes ?? [];
    for (const b of boxPos) {
      // Boîte sous un kart de la grille (12e place du circuit d'essai) : elle n'apparaît qu'après le départ, sinon il partirait avec un objet.
      const taken = ctx.racers.length > RACE_RACERS && ctx.racers.some((r) => Math.hypot(r.kart.position.x - b.x, r.kart.position.z - b.z) < I.ITEM_BOX_PICKUP_RADIUS);
      this.boxes.push({ x: b.x, y: b.y, z: b.z, active: !taken, respawn: taken ? COUNTDOWN_LIGHTS * COUNTDOWN_STEP + I.ITEM_BOX_RESPAWN : 0 });
    }
    for (let i = 0; i < I.MAX_TRAPS; i++) {
      this.traps.push({
        active: false, kind: 'tract', x: 0, y: 0, z: 0, radius: 0, ownerId: -1, barrier: false, freeLat: 0, life: 0, age: 0,
        ax: 0, az: 0, bx: 0, bz: 0, hitMask: 0, px: 0, py: 0, pz: 0, heading: 0,
      });
    }
    for (let i = 0; i < I.MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false, kind: 'express', power: 'sondageExpress', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ownerId: -1, targetId: -1, life: 0, age: 0,
        bounces: 0, s: 0, lat: 0, locked: false, decoy: -1, px: 0, py: 0, pz: 0,
        trail: new Float32Array(I.TRAIL_POINTS * 3), trailHead: 0, trailTick: 0,
      });
    }
    for (let i = 0; i < I.MAX_DECOYS; i++) {
      this.decoys.push({ active: false, kind: 'holo', ownerId: -1, side: 0, back: 0, life: 0, x: 0, y: 0, z: 0 });
    }
    this.ensureFx(ctx.racers.length);
    this.powers = new PowerSystem(ctx, this.smp, {
      guard: (target, sourceId, trap) => this.guard(target, sourceId, trap, false),
      immune: (r) => this.untouchable(r) || this.offPhoto(r) || this.fx[this.ctx.racers.indexOf(r)].remanTime > 0,
      trapProof: (r) => this.trapProof(r),
      deliver: (r) => this.deliverItem(r),
      sweepTraps: (inside, spares) => {
        for (const t of this.traps) if (t.active && !spares(t.ownerId) && (inside(t.x, t.z) || (t.kind === 'douane' && (inside(t.ax, t.az) || inside(t.bx, t.bz))))) t.active = false;
      },
    });
    this.suitcase = new SuitcaseSystem(ctx, seed, (i) => (this.powers.soarTime[i] ?? 0) > 0 || (this.powers.liftHeight[i] ?? 0) > 0, (i, by) => this.escapes(ctx.racers[i], by));
    this.rare = new RareLocks(ctx);
    this.revolution = new RevolutionSystem(ctx, seed, this.rare, this.suitcase, (r) => this.exempt(r), (r, by) => this.parry(r, by, 'revolution'));
    this.coup = new CoupSystem(
      ctx, seed, this.rare,
      (i) => ctx.racers[i].fused !== undefined || this.suitcase.busy(i) || (this.powers.soarTime[i] ?? 0) > 0 || (this.powers.liftHeight[i] ?? 0) > 0,
      (by, target, net) => this.afterSwap(by, target, net),
    );
    this.turncoat = new TurncoatSystem(ctx, seed, this.rare);
    this.fusion = new FusionSystem(ctx, seed, this.rare, (i) => this.suitcase.busy(i) || this.coup.on(i) || (this.powers.soarTime[i] ?? 0) > 0 || (this.powers.liftHeight[i] ?? 0) > 0);
    this.hazards = { fusionTarget: (i) => this.fusion.target(i), traps: this.traps, projectiles: this.projectiles, blasts: this.blasts, powers: this.powers.entities, dazzle: this.powers.dazzleTime, ghost: this.powers.ghostTime, lift: this.powers.liftHeight, truce: this.powers.truceTime, suitcase: this.suitcase.codes, suitcaseSure: this.suitcase.sure, cageLift: this.suitcase.lift, cageSway: this.suitcase.sway, revolutionTargets: (i) => this.revolution.targets(i), coup: this.coup };
    if (!ctx.arena) prepareRocketExits(ctx.track);
    publishHazards(ctx.track, this.hazards);
    this.meshes = createItemMeshes({
      boxCount: this.boxes.length,
      boxSize: I.ITEM_BOX_SIZE,
      maxTraps: I.MAX_TRAPS,
      maxProjectiles: I.MAX_PROJECTILES,
      orbitSondages: Math.max(8, ctx.racers.length) * I.TRIPLE_COUNT,
      trailPoints: I.TRAIL_POINTS,
      maxRacers: Math.max(8, ctx.racers.length),
      starsPerRacer: I.STARS_COUNT,
      immunityStars: I.ETOILE_ORBIT_STARS,
      maxDecoys: I.MAX_DECOYS,
      arcPoints: IPPON_ARC_POINTS,
      emtTrailPoints: I.SIG_EMT_TRAIL_POINTS,
    });
    this.meshes.root.add(this.powers.root, this.suitcase.meshes.root, this.revolution.meshes.root, this.coup.meshes.root, this.fusion.bow);
    ctx.scene.add(this.meshes.root);
  }

  private ensureFx(n: number): void {
    while (this.fx.length < n) {
      this.fx.push({
        prevUse: false, prevSig: false, sigId: '', rauteTime: 0, rauteIntact: false, starsTime: 0, starsBlocks: 0, sirenTime: 0, bumpCooldown: 0,
        ipponSlowDelay: 0, ipponFxTime: 0, ipponFromX: 0, ipponFromY: 0, ipponFromZ: 0,
        emtTime: 0, emtShield: false, emtShieldLeft: 0, emtHist: new Float32Array(I.SIG_EMT_TRAIL_POINTS * 4), emtHead: 0, emtCount: 0, emtTick: 0,
        itemTail: 0, rolledItem: null, ldbTime: 0, orbitCount: 0, orbitDeployed: false, orbitCooldown: 0, remanTime: 0,
        rocketArmed: false, sigArmed: false, blast: 'none', rocketGuard: 0, blastCooldown: 0,
        strikeFxTime: 0, ballotFxTime: 0, bistrotTime: 0, bistrotX: 0, bistrotY: 0, bistrotZ: 0, bistrotYaw: 0,
      });
      this.blasts.push({ kind: 'none', x: 0, z: 0 });
    }
  }

  // ─────────────────────────────────────────── Simulation ───────────────────────────────────────────

  update(dt: number, ctx: RaceContext): void {
    this.ctx = ctx;
    this.time += dt;
    const racers = ctx.racers;
    if (this.fx.length < racers.length) this.ensureFx(racers.length);
    const racing = ctx.phase === 'racing';

    for (let i = 0; i < racers.length; i++) this.tickRacer(dt, racers[i], this.fx[i], racing);
    this.suitcase.update(dt, ctx);
    this.revolution.update(dt, ctx);
    this.coup.update(dt, ctx);
    this.updateBoxes(dt, racing);
    this.updateDecoys(dt);
    this.powers.update(dt, ctx);
    this.updateTraps(dt);
    this.updateProjectiles(dt);
    this.updateStars();
    this.updateRemaniement();
    this.updateBlasts();
  }

  private tickRacer(dt: number, r: RacerState, fx: RacerFx, racing: boolean): void {
    if (r.shieldTime > 0) r.shieldTime = Math.max(0, r.shieldTime - dt);
    if (r.shieldTime <= 0) fx.emtShield = false;
    if (fx.emtShieldLeft > 0) {
      fx.emtShieldLeft = Math.max(0, fx.emtShieldLeft - dt);
      if (r.shieldTime > 0) r.shieldTime = Math.max(r.shieldTime, fx.emtShieldLeft);
    }
    if (fx.emtTime > 0) {
      fx.emtTime = Math.max(0, fx.emtTime - dt);
      fx.emtTick -= dt;
      if (fx.emtTick <= 0) {
        fx.emtTick += I.SIG_EMT_TRAIL_SAMPLE;
        this.pushEmtSample(r.kart, fx);
      }
    }
    if (r.signatureActiveTime > 0) r.signatureActiveTime = Math.max(0, r.signatureActiveTime - dt);
    if (fx.sirenTime > 0) fx.sirenTime = Math.max(0, fx.sirenTime - dt);
    if (fx.bumpCooldown > 0) fx.bumpCooldown = Math.max(0, fx.bumpCooldown - dt);
    if (fx.ipponFxTime > 0) fx.ipponFxTime = Math.max(0, fx.ipponFxTime - dt);
    if (fx.ldbTime > 0) fx.ldbTime = Math.max(0, fx.ldbTime - dt);
    if (fx.remanTime > 0) fx.remanTime = Math.max(0, fx.remanTime - dt);
    if (fx.orbitCooldown > 0) fx.orbitCooldown = Math.max(0, fx.orbitCooldown - dt);
    if (fx.strikeFxTime > 0) fx.strikeFxTime = Math.max(0, fx.strikeFxTime - dt);
    if (fx.ballotFxTime > 0) fx.ballotFxTime = Math.max(0, fx.ballotFxTime - dt);
    if (fx.bistrotTime > 0) fx.bistrotTime = Math.max(0, fx.bistrotTime - dt);
    if (fx.blastCooldown > 0) fx.blastCooldown = Math.max(0, fx.blastCooldown - dt);
    this.tickRocket(dt, r, fx);
    // Triple Sondage perdu (objet retiré par le moteur : bataille, réseau, debug) → l'orbite disparaît.
    if (fx.orbitDeployed && r.item !== 'tripleSondage') {
      fx.orbitDeployed = false;
      fx.orbitCount = 0;
    }
    if (fx.ipponSlowDelay > 0) {
      fx.ipponSlowDelay = Math.max(0, fx.ipponSlowDelay - dt);
      // Fin de la culbute : vmax ×0.6 pendant 1.0 s.
      if (fx.ipponSlowDelay === 0) r.kart.applySlow(I.SIG_IPPON_SLOW_TIME, I.SIG_IPPON_SPEED_MULT);
    }
    if (fx.starsTime > 0) {
      fx.starsTime = Math.max(0, fx.starsTime - dt);
      if (fx.starsTime === 0) fx.starsBlocks = 0;
    }
    if (fx.rauteTime > 0) {
      fx.rauteTime = Math.max(0, fx.rauteTime - dt);
      if (fx.rauteTime === 0 && fx.rauteIntact) {
        fx.rauteIntact = false;
        if (!this.mirrored) {
          r.kart.applyBoost(I.RAUTE_BOOST_TIME, I.RAUTE_BOOST_MULT);
          this.ctx.emit({ type: 'boost', racerId: r.id, label: 'Wir schaffen das !' });
        }
      }
    }

    const usePressed = r.input.useItem && !fx.prevUse;
    const sigPressed = !!r.input.useSignature && !fx.prevSig && this.ctx.track.signatures !== false;
    fx.prevUse = r.input.useItem;
    fx.prevSig = !!r.input.useSignature;

    // Roulette (un appui l'accélère ; il ne sert pas aussi à utiliser l'objet tiré)
    let rouletteConsumedPress = false;
    if (r.rouletteTime > 0) {
      if (usePressed && racing) r.rouletteTime = Math.min(r.rouletteTime, I.ITEM_ROULETTE_SKIP_TO);
      rouletteConsumedPress = true;
      r.rouletteTime = Math.max(0, r.rouletteTime - dt);
      if (r.rouletteTime === 0) {
        const i = this.ctx.racers.indexOf(r);
        if (this.coup.draw(r, i)) this.giveItem(r, fx, 'coupEtat');
        else if (this.revolution.draw(r, i)) this.giveItem(r, fx, 'revolution');
        else if (this.turncoat.draw(r, i)) this.giveItem(r, fx, 'trahison');
        else if (this.fusion.draw(r, i)) this.giveItem(r, fx, 'fusion');
        else this.giveItem(r, fx, rollItem(r.rank, this.ctx.raceTime, this.censureInPlay(), this.rng(), this.gapToLeader(r), this.ctx.racers.length, this.ctx.arena, false, this.ctx.noGamble, this.ctx.track.allowedItems));
      }
    }
    if (!racing || r.finished) return;
    // Trop près de l'arrivée : l'objet très rare en main devient un Coalition Boost.
    if ((r.item === 'revolution' || r.item === 'coupEtat' || r.item === 'fusion') && this.rare.expired()) this.giveItem(r, fx, 'coalition');
    // Veste Retournée : pas de changement de camp dans le dernier tour du premier.
    if (r.item === 'trahison' && this.turncoat.expired()) this.giveItem(r, fx, 'coalition');
    // En cage : objet, pouvoir et ce qui est armé attendent la sortie.
    if ((r.kart.cageTime ?? 0) > 0) return;
    // Vague de paix : rien ne part, rien n'est perdu (objet, jauge, fusée ou pouvoir armés) ; le joueur qui appuie est prévenu.
    if ((this.powers.truceTime[this.ctx.racers.indexOf(r)] ?? 0) > 0) {
      if ((usePressed && !rouletteConsumedPress && r.item !== null) || (sigPressed && r.signatureCharge >= 1 && r.signatureActiveTime <= 0)) this.ctx.emit({ type: 'boost', racerId: r.id, label: I.SIG_PAIX_BLOCKED });
      return;
    }
    if (fx.rocketArmed) {
      if (r.item !== 'fusee' && r.item !== 'valise' && r.item !== 'etoile') fx.rocketArmed = false;
      else if (r.fused !== undefined) {
        // Fusion : elle attend la séparation ; le pouvoir, lui, reste libre.
      } else if (!r.kart.glideFlight && !r.kart.airborne && !r.kart.disabled) this.useItem(r);
      if (r.fused === undefined) return;
    }
    if (usePressed && !rouletteConsumedPress && r.item !== null && !r.kart.disabled) this.useItem(r);
    if (r.signatureCharge < 1) fx.sigArmed = false;
    if ((sigPressed || fx.sigArmed) && r.signatureCharge >= 1 && r.signatureActiveTime <= 0 && !r.kart.disabled) {
      if (r.kart.glideFlight && r.character.signature.id in POWERS) {
        // Flaque, tapis, livre… : ils se posent au sol. L'appui est retenu jusqu'au poser (comme la fusée).
        if (!fx.sigArmed) this.ctx.emit({ type: 'boost', racerId: r.id, label: 'Pouvoir armé : il part au poser !' });
        fx.sigArmed = true;
      } else {
        fx.sigArmed = false;
        this.fireSignature(r, fx);
      }
    }
  }

  /** Fusée, étoile ou cage en cours, fusée ou cage tout juste finie, ou retour de chute : rien ne touche ce kart. */
  private untouchable(r: RacerState): boolean {
    if ((r.kart.protectTime ?? 0) > 0) return true;
    const fx = this.fx[this.ctx.racers.indexOf(r)];
    return (r.kart.rocketTime ?? 0) > 0 || (r.kart.starTime ?? 0) > 0 || (!!fx && fx.rocketGuard > 0) || this.suitcase.safe(r);
  }

  /** Photo sans moi, ou en hauteur : rien ne le touche, sauf la Motion de Censure et les chocs entre karts. */
  private offPhoto(r: RacerState): boolean {
    const i = this.ctx.racers.indexOf(r);
    return (this.powers.ghostTime[i] ?? 0) > 0 || (this.powers.soarTime[i] ?? 0) > 0;
  }

  /** 49.3 et Traversée du Delaware en cours : les pièges posés sont traversés. */
  private trapProof(r: RacerState): boolean {
    const fx = this.fx[this.ctx.racers.indexOf(r)];
    return r.signatureActiveTime > 0 && TRAP_PROOF.includes((r.relais && fx?.sigId) || r.character.signature.id);
  }

  /** Fusée en cours : traînée, protection, et remise en main dès que la suite de la piste est sûre. */
  private tickRocket(dt: number, r: RacerState, fx: RacerFx): void {
    const k = r.kart;
    const t = k.rocketTime ?? 0;
    if (t <= 0) {
      if (fx.rocketGuard > 0) fx.rocketGuard = Math.max(0, fx.rocketGuard - dt);
      return;
    }
    fx.rocketGuard = I.FUSEE_GUARD;
    if (fx.emtTime <= 0) {
      fx.emtHead = fx.emtCount = fx.emtTick = 0;
      this.pushEmtSample(k, fx);
    }
    fx.emtTime = 0.3;
    if (t >= I.FUSEE_TIME_MIN && !k.rocketExiting && this.rocketMayEnd(k, t)) k.endRocket?.();
  }

  private rocketMayEnd(k: KartControl, t: number): boolean {
    const track = this.ctx.track;
    const pr = track.project(k.position);
    if (Math.abs(pr.lateral) > track.roadHalfWidth) return false; // encore dans un raccourci
    if (inCorridor(track, pr)) return t >= I.FUSEE_TIME && corridorExitOk(track, k.position.x, k.position.z);
    const s = pr.t * this.smp.length;
    const here = rocketExitGrade(track, s);
    if (here === 0) return false;
    // Encore mieux placé un peu plus loin ? Alors on continue.
    const wait = Math.max(0, I.FUSEE_TIME + I.FUSEE_EXIT_PATIENCE - t) * k.speed;
    const rest = Math.max(0, I.FUSEE_TIME - t) * k.speed;
    if (rest > 0 ? rocketExitAhead(track, s, rest, wait, 1) : here < 2 && wait > 0 && rocketExitAhead(track, s, 0, wait, 2)) return false;
    const obs = track.movingObstacles;
    if (!obs) return true;
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    for (let i = 0; i < obs.length; i++) {
      const dx = obs[i].position.x - k.position.x;
      const dz = obs[i].position.z - k.position.z;
      const along = dx * fx + dz * fz;
      if (along > -2 && along < I.FUSEE_EXIT_OBSTACLE_DIST && Math.abs(dx * -fz + dz * fx) < I.FUSEE_EXIT_OBSTACLE_HALF_WIDTH) return false;
    }
    return true;
  }

  private giveItem(r: RacerState, fx: RacerFx, kind: ItemKind): void {
    r.item = kind;
    fx.rolledItem = kind;
    fx.itemTail = drawRow(r.rank, this.gapToLeader(r), this.ctx.racers.length) / 7;
    this.ctx.emit({ type: 'itemGet', racerId: r.id, label: I.ITEM_LABELS[kind], power: kind });
  }

  /** Tournée du facteur : un objet tiré comme s'il était plus loin au classement, jamais les trois plus forts. Faux si l'emplacement est pris. */
  private deliverItem(r: RacerState): boolean {
    if (r.item !== null || r.rouletteTime > 0) return false;
    const n = this.ctx.racers.length;
    const rank = Math.min(n, r.rank + I.SIG_TOURNEE_RANKS);
    this.giveItem(r, this.fx[this.ctx.racers.indexOf(r)], rollItem(rank, this.ctx.raceTime, true, this.rng(), this.gapToLeader(r), n, true, true, this.ctx.noGamble, this.ctx.track.allowedItems));
    return true;
  }

  /** Écart estimé au leader (s) : progression manquante / vitesse de référence (0 pour le 1er). */
  private gapToLeader(r: RacerState): number {
    let best = r.progress;
    for (const o of this.ctx.racers) if (o !== r && o.progress > best) best = o.progress;
    return (best - r.progress) / I.ITEM_GAP_REF_SPEED;
  }

  /** Facteur « queue » (0..1) d'un objet : celui du tirage s'il vient de la roulette, sinon la position actuelle. */
  private tailOf(r: RacerState, fx: RacerFx, kind: ItemKind): number {
    if (fx.rolledItem === kind) return fx.itemTail;
    return drawRow(r.rank, this.gapToLeader(r), this.ctx.racers.length) / 7;
  }

  private censureInPlay(): boolean {
    for (const p of this.projectiles) if (p.active && p.kind === 'censure') return true;
    for (const r of this.ctx.racers) if (r.item === 'censure') return true;
    return false;
  }

  /** Boîte brisée : roulette du kart n° `i`, les mains vides. */
  private fillHands(i: number): void {
    const r = this.ctx.racers[i];
    // Une Valise ou une Veste en main se refuse ainsi : la boîte suivante la remplace.
    if ((r.item === 'valise' && !this.fx[i].rocketArmed) || (r.item === 'trahison' && !this.ctx.absent?.(r.id))) r.item = null;
    if (r.item !== null || r.rouletteTime > 0 || r.finished) return;
    r.rouletteTime = I.ITEM_ROULETTE_TIME;
    this.rare.box(i, r.progress);
  }

  /** Fusion : l'autre kart de l'attelage, ou null. */
  private mateOf(r: RacerState): RacerState | null {
    return r.fused === undefined ? null : this.racerById(r.fused);
  }

  private updateBoxes(dt: number, racing: boolean): void {
    const racers = this.ctx.racers;
    const r2 = I.ITEM_BOX_PICKUP_RADIUS * I.ITEM_BOX_PICKUP_RADIUS;
    for (const b of this.boxes) {
      if (!b.active) {
        b.respawn -= dt;
        if (b.respawn <= 0) b.active = true;
        continue;
      }
      if (!racing) continue;
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if ((r.kart.cageTime ?? 0) > 0) continue;
        const p = r.kart.position;
        const dx = p.x - b.x;
        const dz = p.z - b.z;
        if (dx * dx + dz * dz > r2 || Math.abs(p.y + 0.5 - b.y) > 3) continue;
        // La boîte se brise au contact ; on ne reçoit un objet que les mains vides.
        b.active = false;
        b.respawn = I.ITEM_BOX_RESPAWN;
        this.fillHands(i);
        const mate = this.mateOf(r);
        if (mate) this.fillHands(racers.indexOf(mate)); // Fusion : une boîte, un objet chacun
        break;
      }
    }
  }

  // ─────────────────────────────────────────── Objets communs ───────────────────────────────────────────

  private useItem(r: RacerState): void {
    const kind = r.item as ItemKind;
    const k = r.kart;
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    const rfx = this.fx[this.ctx.racers.indexOf(r)];
    let label = I.ITEM_LABELS[kind];
    /** L'objet reste en main (Triple Sondage tant qu'il reste des sondages en orbite). */
    let keep = false;
    let count: number | undefined;
    switch (kind) {
      case 'tract': {
        const forward = r.input.drift && !k.drifting;
        const d = forward ? I.TRACT_THROW_DIST : -I.TRACT_DROP_BACK;
        this.spawnTract(r.id, k.position.x + fx * d, k.position.z + fz * d);
        if (forward) label += ' (lancé)';
        break;
      }
      case 'sondageExpress': {
        const p = this.allocProjectile('express', r);
        if (!p) break;
        const sp = Math.max(I.EXPRESS_SPEED, k.speed + 15);
        p.vx = fx * sp;
        p.vz = fz * sp;
        p.life = I.EXPRESS_LIFE;
        break;
      }
      case 'sondageGuide': {
        const p = this.allocProjectile('guided', r);
        if (!p) break;
        p.life = I.GUIDED_LIFE;
        p.targetId = this.racerJustAhead(r);
        const pr = this.ctx.track.project(_p.set(p.x, p.y, p.z));
        p.s = pr.t * this.smp.length;
        p.lat = pr.lateral;
        break;
      }
      case 'coalition': {
        let n = 0;
        const R2 = I.COALITION_RADIUS * I.COALITION_RADIUS;
        for (const o of this.ctx.racers) {
          if (o === r) continue;
          if (o.kart.position.distanceToSquared(k.position) >= R2) continue;
          n++;
          if (r.team && allied(o, r)) this.shareCoalition(o);
        }
        const bonus = Math.min(I.COALITION_MAX_BONUS, n * I.COALITION_PER_KART);
        const tail = this.tailOf(r, rfx, kind);
        k.applyBoost((I.COALITION_BOOST_TIME + bonus) * (1 + I.ITEM_TAIL_BOOST_TIME * tail), I.COALITION_BOOST_MULT + I.ITEM_TAIL_BOOST_MULT * tail);
        if (n > 0) label += ` ×${n + 1}`;
        break;
      }
      case 'bouclier':
        r.shieldTime = I.SHIELD_TIME;
        rfx.emtShield = false;
        break;
      case 'langueDeBois':
        rfx.ldbTime = I.LDB_TIME;
        break;
      case 'promesse':
        this.spawnPromesse(r.id, k.position.x - fx * I.PROMESSE_DROP_BACK, k.position.z - fz * I.PROMESSE_DROP_BACK);
        break;
      case 'tripleSondage': {
        if (!rfx.orbitDeployed) {
          rfx.orbitDeployed = true;
          rfx.orbitCount = I.TRIPLE_COUNT;
          rfx.orbitCooldown = I.TRIPLE_FIRE_GAP;
          label += ' : en orbite';
          keep = true;
          break;
        }
        if (rfx.orbitCooldown > 0) return;
        const p = this.allocProjectile('guided', r);
        if (p) {
          p.power = 'tripleSondage';
          p.life = I.GUIDED_LIFE;
          p.targetId = this.racerJustAhead(r);
          const pr = this.ctx.track.project(_p.set(p.x, p.y, p.z));
          p.s = pr.t * this.smp.length;
          p.lat = pr.lateral;
        }
        rfx.orbitCount--;
        rfx.orbitCooldown = I.TRIPLE_FIRE_GAP;
        label += ` (${I.TRIPLE_COUNT - rfx.orbitCount}/${I.TRIPLE_COUNT})`;
        if (rfx.orbitCount > 0) keep = true;
        else rfx.orbitDeployed = false;
        break;
      }
      case 'referendum': {
        let n = 0;
        for (const o of this.ctx.racers) {
          if (o === r || o.finished || allied(o, r) || (r.team ? opponentRank(this.ctx.racers, r, o) : o.rank) > 2) continue;
          if (this.slowHit(o, r.id, I.REFERENDUM_SLOW_TIME, I.REFERENDUM_VMAX_MULT, 'Référendum !', 'referendum')) n++;
          this.fx[this.ctx.racers.indexOf(o)].ballotFxTime = I.REFERENDUM_VISUAL_TIME;
        }
        if (n > 0) label += ` : ${n} touché${n > 1 ? 's' : ''}`;
        break;
      }
      case 'greve': {
        let n = 0;
        for (const o of this.ctx.racers) {
          if (o === r || o.finished || o.progress <= r.progress || allied(o, r)) continue;
          if (this.slowHit(o, r.id, I.GREVE_SLOW_TIME, I.GREVE_VMAX_MULT, 'Grève Générale !', 'greve')) n++;
          this.fx[this.ctx.racers.indexOf(o)].strikeFxTime = I.GREVE_VISUAL_TIME;
        }
        if (n > 0) label += ` : ${n} à l'arrêt`;
        break;
      }
      case 'remaniement': {
        const tail = this.tailOf(r, rfx, kind);
        const time = I.REMANIEMENT_TIME * (1 + I.ITEM_TAIL_BOOST_TIME * tail);
        k.applyBoost(time, I.REMANIEMENT_MULT + I.ITEM_TAIL_BOOST_MULT * tail, { ignoreOffroad: true });
        rfx.remanTime = time;
        // Traînée tricolore (réutilise les traînées « En même temps »).
        rfx.emtTime = time;
        rfx.emtHead = 0;
        rfx.emtCount = 0;
        rfx.emtTick = 0;
        this.pushEmtSample(k, rfx);
        break;
      }
      case 'fusee':
        if (this.waitSplit(r, rfx)) return;
        if (k.glideFlight || (k.startRocket && !k.startRocket())) {
          // En vol plané (ou pendant un replacement) : l'appui est retenu, la fusée part au poser.
          if (!rfx.rocketArmed) this.ctx.emit({ type: 'boost', racerId: r.id, label: 'Fusée armée : mise à feu au sol !' });
          rfx.rocketArmed = true;
          return;
        }
        rfx.rocketArmed = false;
        rfx.blast = 'fusee';
        break;
      case 'valise':
        if (r.fused !== undefined || (k.rocketTime ?? 0) > 0 || (k.starTime ?? 0) > 0 || this.suitcase.busy(this.ctx.racers.indexOf(r))) {
          this.ctx.emit({ type: 'boost', racerId: r.id, label: I.VALISE_REFUSED });
          return;
        }
        if (k.glideFlight) {
          if (!rfx.rocketArmed) this.ctx.emit({ type: 'boost', racerId: r.id, label: I.VALISE_ARMED });
          rfx.rocketArmed = true;
          return;
        }
        rfx.rocketArmed = false;
        this.suitcase.open(this.ctx.racers.indexOf(r));
        break;
      case 'revolution': {
        const n = this.revolution.fire(this.ctx.racers.indexOf(r));
        if (n < 0) {
          this.ctx.emit({ type: 'boost', racerId: r.id, label: I.REVOLUTION_REFUSED });
          return;
        }
        count = n;
        break;
      }
      case 'coupEtat': {
        // L'objet reste en main jusqu'à l'échange, et rien ne se passe si l'on appuie encore.
        const i = this.ctx.racers.indexOf(r);
        if (this.coup.phase !== 'idle' && this.coup.by === i) return;
        if (!this.coup.press(i)) {
          this.ctx.emit({ type: 'boost', racerId: r.id, label: I.COUP_REFUSED });
          return;
        }
        this.ctx.emit({ type: 'itemUse', racerId: r.id, targetId: this.ctx.racers[this.coup.target].id, label, power: kind });
        return;
      }
      case 'trahison': {
        // La cible et le camp partent avec l'événement : l'invité en ligne applique le même échange.
        const bot = this.turncoat.fire(this.ctx.racers.indexOf(r));
        if (bot < 0) {
          this.ctx.emit({ type: 'boost', racerId: r.id, label: I.TRAHISON_REFUSED });
          return;
        }
        k.applyBoost(TRAHISON_BOOST_TIME, TRAHISON_BOOST_MULT);
        r.item = null;
        rfx.rolledItem = null;
        this.ctx.emit({ type: 'itemUse', racerId: r.id, targetId: this.ctx.racers[bot].id, team: r.team, label, power: kind });
        return;
      }
      case 'fusion': {
        const to = this.fusion.fire(this.ctx.racers.indexOf(r));
        if (to < 0) {
          this.ctx.emit({ type: 'boost', racerId: r.id, label: I.FUSION_REFUSED });
          return;
        }
        r.item = null;
        rfx.rolledItem = null;
        this.ctx.emit({ type: 'itemUse', racerId: r.id, targetId: this.ctx.racers[to].id, label, power: kind });
        return;
      }
      case 'etoile':
        if (this.waitSplit(r, rfx)) return;
        rfx.rocketArmed = false;
        k.startStar?.(I.ETOILE_TIME);
        rfx.blast = 'etoile';
        break;
      case 'censure': {
        const p = this.allocProjectile('censure', r);
        if (!p) break;
        p.life = I.CENSURE_LIFE;
        p.targetId = this.leaderExcept(r);
        p.y = k.position.y + I.CENSURE_ALTITUDE;
        const pr = this.ctx.track.project(k.position);
        p.s = pr.t * this.smp.length;
        p.lat = 0;
        break;
      }
    }
    if (!keep) {
      r.item = null;
      rfx.rolledItem = null;
    }
    this.ctx.emit({ type: 'itemUse', racerId: r.id, label, power: kind, count });
    // Chaque visé est prévenu : par qui, et la cage arrive (le HUD dit pourquoi et combien de temps).
    if (kind === 'revolution') for (const i of this.revolution.caged) this.ctx.emit({ type: 'cage', racerId: this.ctx.racers[i].id, targetId: r.id, count: 2, power: kind });
  }

  /** Fusion en cours : la Fusée et l'Étoile sont armées, elles partent après la séparation. */
  private waitSplit(r: RacerState, fx: RacerFx): boolean {
    if (r.fused === undefined) return false;
    if (!fx.rocketArmed) this.ctx.emit({ type: 'boost', racerId: r.id, label: I.FUSION_WAIT });
    return (fx.rocketArmed = true);
  }

  /** Coup d'État accompli : aucune traînée d'une place à l'autre ; l'objet est consommé, l'ancien premier reçoit une Fusée à la place du sien. */
  private afterSwap(by: number, target: number, net: boolean): void {
    for (let k = 0; k < 2; k++) {
      const fx = this.fx[k ? target : by];
      if (fx) fx.emtTime = fx.emtHead = fx.emtCount = fx.emtTick = 0;
    }
    if (net) return;
    const a = this.ctx.racers[by];
    const b = this.ctx.racers[target];
    a.item = null;
    this.fx[by].rolledItem = null;
    b.rouletteTime = 0;
    this.fx[target].rocketArmed = false;
    this.giveItem(b, this.fx[target], 'fusee');
  }

  /** Fusée, étoile, cage, Remaniement, Photo sans moi ou en hauteur : ni ralentissement politique, ni Révolution. */
  private exempt(o: RacerState): boolean {
    const mate = this.mateOf(o);
    return this.exemptAlone(o) || (mate !== null && this.exemptAlone(mate));
  }

  private exemptAlone(o: RacerState): boolean {
    const ofx = this.fx[this.ctx.racers.indexOf(o)];
    return (ofx && ofx.remanTime > 0) || this.untouchable(o) || this.offPhoto(o);
  }

  /** Bouclier ou Langue de Bois actifs : l'effet est paré et la protection consommée. */
  private parry(o: RacerState, sourceId: number, power: ItemKind): boolean {
    const mate = this.mateOf(o);
    return this.parryAlone(o, sourceId, power) || (mate !== null && this.parryAlone(mate, sourceId, power)); // Fusion : un bouclier pour deux
  }

  private parryAlone(o: RacerState, sourceId: number, power: ItemKind): boolean {
    const ofx = this.fx[this.ctx.racers.indexOf(o)];
    if (o.shieldTime <= 0 && !(ofx && ofx.ldbTime > 0)) return false;
    const ldb = !(o.shieldTime > 0);
    const own = ldb ? null : this.powers.absorbed(o);
    if (ldb) ofx.ldbTime = 0;
    else {
      o.shieldTime = 0;
      if (ofx) ofx.emtShield = false;
    }
    this.ctx.emit({ type: 'shieldBlock', racerId: o.id, targetId: sourceId, label: ldb ? 'Langue de Bois !' : (own ?? 'Bouclier Européen !'), power });
    return true;
  }

  /** Révolution annoncée : le visé vient-il de se protéger ? */
  private escapes(o: RacerState, sourceId: number): boolean {
    if (!this.exempt(o)) return this.parry(o, sourceId, 'revolution');
    if (this.untouchable(o)) this.emitUntouchable(o, sourceId);
    else if (this.fx[this.ctx.racers.indexOf(o)].remanTime > 0) this.ctx.emit({ type: 'shieldBlock', racerId: o.id, targetId: sourceId, label: 'Remaniement : intouchable !', power: 'remaniement' });
    return true;
  }

  /**
   * Ralentissement « politique » (Référendum, Grève) : paré par le Remaniement (ignoré), le Bouclier ou la
   * Langue de Bois (consommés). Renvoie true si l'effet a été appliqué.
   */
  private slowHit(o: RacerState, sourceId: number, duration: number, mult: number, label: string, power: ItemKind): boolean {
    if (this.towed(o)) return false; // Fusion : l'attelage n'est ralenti qu'une fois, par le kart de devant
    if (this.exempt(o) || this.parry(o, sourceId, power)) return false;
    o.kart.applySlow(duration, mult);
    this.ctx.emit({ type: 'hit', racerId: sourceId, targetId: o.id, label, power, effect: { kind: 'slow', duration, mult } });
    return true;
  }

  private towed(r: RacerState): boolean {
    const u = this.ctx.fusion;
    return !!u && u.rear >= 0 && this.ctx.racers[u.rear] === r;
  }

  /** Promesse de Campagne : fausse boîte « ? » posée au sol (rabattue entre les murs). */
  private spawnPromesse(ownerId: number, x: number, z: number): void {
    const t = this.spawnTract(ownerId, x, z);
    t.kind = 'promesse';
    t.radius = I.PROMESSE_RADIUS;
    t.life = I.PROMESSE_LIFE;
  }

  private spawnTract(ownerId: number, x: number, z: number): Trap {
    // Rabattu à l'intérieur des murs.
    const track = this.ctx.track;
    _p.set(x, 0, z);
    const pr = track.project(_p);
    const lim = track.wallHalfWidth - 1;
    if (Math.abs(pr.lateral) > lim) {
      const k = (Math.sign(pr.lateral) * lim - pr.lateral);
      x += -pr.tangent.z * k;
      z += pr.tangent.x * k;
    }
    const t = this.allocTrap();
    t.kind = 'tract';
    t.ownerId = ownerId;
    t.x = t.px = x;
    t.z = t.pz = z;
    const g = track.sampleGround(x, z);
    t.y = t.py = g ? g.height : 0;
    t.radius = I.TRACT_RADIUS;
    t.life = I.TRACT_LIFE;
    t.barrier = false;
    t.freeLat = 0;
    t.hitMask = 0;
    t.heading = this.rng() * Math.PI * 2;
    return t;
  }

  private allocTrap(): Trap {
    let oldest = this.traps[0];
    for (const t of this.traps) {
      if (!t.active) {
        t.active = true;
        t.age = 0;
        return t;
      }
      if (t.age > oldest.age) oldest = t;
    }
    oldest.active = true;
    oldest.age = 0;
    return oldest;
  }

  private allocProjectile(kind: ProjKind, owner: RacerState): Projectile | null {
    let slot: Projectile | null = null;
    for (const p of this.projectiles) {
      if (!p.active) {
        slot = p;
        break;
      }
    }
    if (!slot) return null;
    const k = owner.kart;
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    slot.active = true;
    slot.kind = kind;
    slot.power = kind === 'express' ? 'sondageExpress' : kind === 'guided' ? 'sondageGuide' : 'censure';
    slot.ownerId = owner.id;
    slot.targetId = -1;
    slot.age = 0;
    slot.bounces = 0;
    slot.locked = false;
    slot.decoy = -1;
    slot.vx = slot.vy = slot.vz = 0;
    slot.x = k.position.x + fx * I.PROJECTILE_SPAWN_AHEAD;
    slot.z = k.position.z + fz * I.PROJECTILE_SPAWN_AHEAD;
    slot.y = k.position.y + I.PROJECTILE_HEIGHT;
    slot.px = slot.x;
    slot.py = slot.y;
    slot.pz = slot.z;
    slot.trailHead = 0;
    slot.trailTick = 0;
    for (let i = 0; i < I.TRAIL_POINTS; i++) {
      slot.trail[i * 3] = slot.x;
      slot.trail[i * 3 + 1] = slot.y;
      slot.trail[i * 3 + 2] = slot.z;
    }
    return slot;
  }

  /** Coalitions : petit boost offert à un allié proche, jamais à la place d'un boost plus fort (DESIGN §17.5). */
  private shareCoalition(o: RacerState): void {
    const k = o.kart;
    if (o.finished || k.airborne || k.glideFlight || (k.rocketTime ?? 0) > 0 || (k.starTime ?? 0) > 0) return;
    if (k.boosting && (k.boostMult ?? 1) > TEAM_COALITION_ALLY_MULT) return;
    k.applyBoost(TEAM_COALITION_ALLY_TIME, TEAM_COALITION_ALLY_MULT);
    this.ctx.emit({ type: 'boost', racerId: o.id, label: TEAM_TEXTS.shared });
  }

  /** Concurrent classé juste devant (rang − 1), ou -1 si 1er. Coalitions : le premier adversaire devant, alliés sautés. */
  private racerJustAhead(r: RacerState): number {
    let best = -1;
    let rank = 0;
    for (const o of this.ctx.racers) {
      if (o === r || o.rank >= r.rank || o.rank <= rank || allied(o, r)) continue;
      best = o.id;
      rank = o.rank;
    }
    return best;
  }

  /** Le 1er ; si c'est le lanceur, le 2e. Coalitions : l'adversaire le mieux classé, même derrière le lanceur. */
  private leaderExcept(r: RacerState): number {
    if (r.team) {
      for (const o of this.ctx.racers) if (o.team !== r.team && opponentRank(this.ctx.racers, r, o) === 1) return o.id;
      return -1;
    }
    let best: RacerState | null = null;
    for (const o of this.ctx.racers) if (o !== r && !allied(o, r) && (!best || o.rank < best.rank)) best = o;
    return best ? best.id : -1;
  }

  private racerById(id: number): RacerState | null {
    const racers = this.ctx.racers;
    if (id >= 0 && id < racers.length && racers[id].id === id) return racers[id];
    for (const r of racers) if (r.id === id) return r;
    return null;
  }

  // ─────────────────────────────────────────── Signatures ───────────────────────────────────────────

  private fireSignature(r: RacerState, fx: RacerFx): void {
    const sig = r.character.signature;
    const k = r.kart;
    fx.sigId = sig.id;
    r.signatureCharge = 0;
    let label = sig.name || SIGNATURE_LABELS[sig.id] || 'Signature';
    let active = I.SIG_FALLBACK_TIME;
    let spots: PowerSpawn[] | undefined;
    switch (sig.id) {
      case 'lepen':
        // Douane ! : poste-frontière posé derrière, barrière sur la moitié de la route.
        spots = [this.spawnDouane(r)];
        label = 'Douane !';
        active = I.SIG_DOUANE_LIFE;
        break;
      case 'philippe':
        k.applyBoost(I.SIG_493_TIME, I.SIG_493_MULT, { ignoreOffroad: true });
        active = I.SIG_493_TIME;
        break;
      case 'attal':
        k.applyBoost(I.SIG_ATTAL_TIME, I.SIG_ATTAL_MULT);
        active = I.SIG_ATTAL_TIME;
        this.placeBistrot(r, fx);
        spots = [spot(I.SIG_ATTAL_BISTROT_TIME, fx.bistrotX, fx.bistrotY, fx.bistrotZ, fx.bistrotYaw)];
        break;
      case 'retailleau': {
        fx.sirenTime = I.SIFFLET_VISUAL_TIME;
        for (const o of this.ctx.racers) {
          if (o === r || o.finished || allied(o, r)) continue;
          if (this.untouchable(o) || this.offPhoto(o)) continue;
          const ahead = o.progress - r.progress;
          if (ahead >= I.SIFFLET_MIN_AHEAD && ahead <= I.SIFFLET_RANGE) {
            o.kart.applySlow(I.SIFFLET_SLOW_TIME, I.SIFFLET_VMAX_MULT);
            this.ctx.emit({ type: 'hit', racerId: r.id, targetId: o.id, label: 'Coup de sifflet !', power: 'sig:retailleau', effect: { kind: 'slow', duration: I.SIFFLET_SLOW_TIME, mult: I.SIFFLET_VMAX_MULT } });
          }
        }
        active = I.SIFFLET_VISUAL_TIME;
        break;
      }
      case 'melenchon':
        this.spawnDecoy(r.id, 'holo', 0, I.HOLO_BACK, I.HOLO_LIFE);
        active = I.HOLO_LIFE;
        break;
      case 'glucksmann':
        fx.starsTime = I.STARS_LIFE;
        fx.starsBlocks = I.STARS_BLOCKS;
        active = I.STARS_LIFE;
        break;
      case 'macron':
        // En même temps : boost ET bouclier, à la fois.
        k.applyBoost(I.SIG_EMT_BOOST_TIME, I.SIG_EMT_BOOST_MULT);
        r.shieldTime = Math.max(r.shieldTime, I.SIG_EMT_SHIELD_TIME);
        fx.emtShield = true;
        this.startEmtTrails(k, fx, I.SIG_EMT_BOOST_TIME);
        label = 'En même temps !';
        active = I.SIG_EMT_BOOST_TIME;
        break;
      case 'merkel':
        fx.rauteTime = I.RAUTE_LIFE;
        fx.rauteIntact = true;
        active = I.RAUTE_LIFE;
        break;
      case 'riner': {
        const target = this.ipponTarget(r);
        if (target) {
          label = 'Ippon !';
          this.hitRacer(target, 'ippon', r.id, target.kart.position.x - k.position.x, target.kart.position.z - k.position.z, 'Ippon !');
          active = I.SIG_IPPON_TUMBLE_TIME;
        } else {
          label = 'Hajime !';
          k.applyBoost(I.SIG_IPPON_FALLBACK_BOOST_TIME, I.SIG_IPPON_FALLBACK_BOOST_MULT);
          active = I.SIG_IPPON_FALLBACK_BOOST_TIME;
        }
        break;
      }
      default: {
        const power = POWERS[sig.id];
        if (power) {
          const res = this.powers.fire(power, r);
          r.signatureActiveTime = res.active;
          this.ctx.emit({ type: 'signature', racerId: r.id, label: res.label ?? label, power: `sig:${sig.id}`, fx: res.fx });
          return;
        }
        // Filet de sécurité : aucun pilote du jeu ne passe ici (tests/unit/signature-powers.test.ts).
        console.error(`[items] pouvoir sans code : ${sig.id}`);
        k.applyBoost(I.SIG_FALLBACK_TIME, I.SIG_FALLBACK_MULT);
        break;
      }
    }
    r.signatureActiveTime = active;
    this.ctx.emit(spots ? { type: 'signature', racerId: r.id, label, power: `sig:${sig.id}`, fx: spots } : { type: 'signature', racerId: r.id, label, power: `sig:${sig.id}` });
  }

  private startEmtTrails(k: KartControl, fx: RacerFx, time: number): void {
    fx.emtTime = time;
    fx.emtHead = 0;
    fx.emtCount = 0;
    fx.emtTick = 0;
    this.pushEmtSample(k, fx);
  }

  /**
   * Invité : visuels des premiers pouvoirs, d'après les événements de l'hôte (les autres passent par `PowerSystem`).
   * Rien que du dessin : effets, contacts et sons restent ceux de l'hôte. Un effet attaché au kart dure autant que chez
   * l'hôte à partir de sa réception (`REMOTE_FX_GRACE`) ; la barrière, qui gêne, se ferme et se lève à l'heure de la course.
   */
  private mirrorSignature(e: GameEvent, age: number): void {
    const late = Number.isFinite(age) ? Math.max(0, age) : 0;
    const left = (life: number): number => Math.max(0, life - Math.max(0, late - I.REMOTE_FX_GRACE));
    const i = this.ctx.racers.findIndex((r) => r.id === e.racerId);
    const r = this.ctx.racers[i];
    const fx = this.fx[i];
    if (!r || !fx) return;
    this.mirrored = true;
    if (e.type === 'shieldBlock') {
      fx.emtShieldLeft = 0;
      if (e.label === PARRY_HOLO) this.consumeDecoyOf(r.id);
      else if (e.label === PARRY_STARS) fx.starsBlocks = Math.max(0, fx.starsBlocks - 1);
      else if (e.label === PARRY_RAUTE) {
        fx.rauteIntact = false;
        fx.rauteTime = 0;
      }
      return;
    }
    if (e.type === 'hit') {
      const tfx = this.fx[this.ctx.racers.findIndex((o) => o.id === e.targetId)];
      if (e.power !== 'sig:riner' || !tfx) return;
      tfx.ipponFxTime = left(I.SIG_IPPON_FX_TIME);
      tfx.ipponFromX = r.kart.position.x;
      tfx.ipponFromY = r.kart.position.y;
      tfx.ipponFromZ = r.kart.position.z;
      return;
    }
    const s = Array.isArray(e.fx) ? e.fx[0] : undefined;
    const placed = !!s && [s.x, s.y, s.z, s.w, s.a, s.b, s.c].every(Number.isFinite);
    switch (e.power) {
      case 'sig:lepen': {
        if (!placed || late >= I.SIG_DOUANE_LIFE) return;
        const t = this.allocTrap();
        t.kind = 'douane';
        t.ownerId = r.id;
        t.life = I.SIG_DOUANE_LIFE;
        t.age = late;
        t.barrier = true;
        this.layDouane(t, s.x, s.y, s.z, s.a, s.b, s.c);
        return;
      }
      case 'sig:attal':
        if (!placed) return;
        fx.bistrotX = s.x;
        fx.bistrotY = s.y;
        fx.bistrotZ = s.z;
        fx.bistrotYaw = s.w;
        fx.bistrotTime = left(I.SIG_ATTAL_BISTROT_TIME);
        return;
      case 'sig:retailleau':
        fx.sirenTime = left(I.SIFFLET_VISUAL_TIME);
        return;
      case 'sig:melenchon':
        this.consumeDecoyOf(r.id);
        if (left(I.HOLO_LIFE) > 0) this.spawnDecoy(r.id, 'holo', 0, I.HOLO_BACK, left(I.HOLO_LIFE));
        return;
      case 'sig:glucksmann':
        fx.starsTime = left(I.STARS_LIFE);
        fx.starsBlocks = fx.starsTime > 0 ? I.STARS_BLOCKS : 0;
        return;
      case 'sig:macron':
        fx.emtShieldLeft = left(I.SIG_EMT_SHIELD_TIME);
        this.startEmtTrails(r.kart, fx, left(I.SIG_EMT_BOOST_TIME));
        return;
      case 'sig:merkel':
        fx.rauteTime = left(I.RAUTE_LIFE);
        fx.rauteIntact = fx.rauteTime > 0;
        return;
    }
  }

  /** Ippon : kart le plus proche à ≤ SIG_IPPON_RANGE, devant ou à côté (demi-angle 100°), jamais derrière. */
  private ipponTarget(r: RacerState): RacerState | null {
    const k = r.kart;
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    const R2 = I.SIG_IPPON_RANGE * I.SIG_IPPON_RANGE;
    let best: RacerState | null = null;
    let bestD2 = Infinity;
    for (const o of this.ctx.racers) {
      if (o === r || o.finished || allied(o, r)) continue;
      const dx = o.kart.position.x - k.position.x;
      const dz = o.kart.position.z - k.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > R2 || d2 >= bestD2 || Math.abs(o.kart.position.y - k.position.y) > 2.5) continue;
      const d = Math.sqrt(d2);
      if (d > 1e-3 && (dx * fx + dz * fz) / d < IPPON_COS) continue;
      best = o;
      bestD2 = d2;
    }
    return best;
  }

  private spawnDecoy(ownerId: number, kind: 'holo', side: number, back: number, life: number): void {
    for (const d of this.decoys) {
      if (d.active) continue;
      d.active = true;
      d.kind = kind;
      d.ownerId = ownerId;
      d.side = side;
      d.back = back;
      d.life = life;
      const o = this.racerById(ownerId);
      if (o) this.placeDecoy(d, o.kart);
      return;
    }
  }

  private placeDecoy(d: Decoy, k: KartControl): void {
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    // right = (-fz, 0, fx)
    d.x = k.position.x - fx * d.back - fz * d.side;
    d.z = k.position.z - fz * d.back + fx * d.side;
    d.y = k.position.y;
  }

  private updateDecoys(dt: number): void {
    for (const d of this.decoys) {
      if (!d.active) continue;
      d.life -= dt;
      const o = this.racerById(d.ownerId);
      if (d.life <= 0 || !o) {
        d.active = false;
        continue;
      }
      this.placeDecoy(d, o.kart);
    }
  }

  /** Consomme un leurre (hologramme) du porteur ; true si un coup a été absorbé. */
  private consumeDecoyOf(ownerId: number): boolean {
    for (const d of this.decoys) {
      if (d.active && d.ownerId === ownerId) {
        d.active = false;
        return true;
      }
    }
    return false;
  }

  /**
   * Douane ! : barrière posée SIG_DOUANE_DROP_BACK m derrière la lanceuse, ancrée au bord de la route du côté
   * du poursuivant le plus proche (sinon du côté où elle roule). Longueur = 50 % de la route, ≤ 9 m,
   * et toujours ≥ SIG_DOUANE_MIN_GAP m de route libres.
   */
  /**
   * Attal : pose la terrasse de bistrot vide (visuel seul, aucune collision) au bord de la route,
   * SIG_ATTAL_BISTROT_AHEAD m devant lui, du côté où il roule. Événement rare : pas dans la boucle chaude.
   */
  private placeBistrot(r: RacerState, fx: RacerFx): void {
    const track = this.ctx.track;
    const pr = track.project(r.kart.position);
    const s = pr.t * this.smp.length + I.SIG_ATTAL_BISTROT_AHEAD;
    const side = pr.lateral >= 0 ? 1 : -1;
    this.smp.pointAt(s, side * (track.roadHalfWidth + I.SIG_ATTAL_BISTROT_EDGE_GAP), _p);
    this.smp.tangentAt(s, _v);
    const g = track.sampleGround(_p.x, _p.z);
    fx.bistrotX = _p.x;
    fx.bistrotY = g ? g.height : _p.y;
    fx.bistrotZ = _p.z;
    // Le +Z local de la terrasse pointe vers l'extérieur (droite de la piste = (−tz, tx)).
    fx.bistrotYaw = Math.atan2(-side * _v.z, side * _v.x);
    fx.bistrotTime = I.SIG_ATTAL_BISTROT_TIME;
  }

  /** Renvoie de quoi la redessiner chez un invité : A en x, y, z ; B en a, b ; passage libre en c. */
  private spawnDouane(r: RacerState): PowerSpawn {
    const track = this.ctx.track;
    const k = r.kart;
    const pr = track.project(k.position);
    const s0 = pr.t * this.smp.length;
    const myLat = pr.lateral;
    // Poursuivant le plus proche (derrière, à portée).
    const fx = Math.sin(k.yaw);
    const fz = Math.cos(k.yaw);
    let side = 0;
    let bestD2 = I.SIG_DOUANE_PURSUER_RANGE * I.SIG_DOUANE_PURSUER_RANGE;
    for (const o of this.ctx.racers) {
      if (o === r || o.finished || allied(o, r)) continue;
      const dx = o.kart.position.x - k.position.x;
      const dz = o.kart.position.z - k.position.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= bestD2 || dx * fx + dz * fz >= 0) continue;
      const lat = track.project(o.kart.position).lateral;
      bestD2 = d2;
      side = lat >= 0 ? 1 : -1;
    }
    if (side === 0) side = myLat >= 0 ? 1 : -1;
    const len = douaneLength(track.roadHalfWidth);
    const sB = s0 - I.SIG_DOUANE_DROP_BACK;
    const rhw = track.roadHalfWidth;
    const t = this.allocTrap();
    t.kind = 'douane';
    t.ownerId = r.id;
    t.life = I.SIG_DOUANE_LIFE;
    t.hitMask = 0;
    t.barrier = true;
    this.smp.pointAt(sB, side * rhw, _p);
    const ax = _p.x;
    const az = _p.z;
    this.smp.pointAt(sB, side * (rhw - len), _p);
    const g = track.sampleGround((ax + _p.x) * 0.5, (az + _p.z) * 0.5);
    this.layDouane(t, ax, g ? g.height : _p.y, az, _p.x, _p.z, -side * len * 0.5);
    return spot(t.life, t.ax, t.y, t.az, 0, t.bx, t.bz, t.freeLat);
  }

  private layDouane(t: Trap, ax: number, y: number, az: number, bx: number, bz: number, freeLat: number): void {
    t.ax = ax;
    t.az = az;
    t.bx = bx;
    t.bz = bz;
    t.x = t.px = (ax + bx) * 0.5;
    t.z = t.pz = (az + bz) * 0.5;
    t.y = t.py = y;
    t.freeLat = freeLat;
    t.radius = Math.hypot(bx - ax, bz - az) * 0.5;
    t.heading = 0;
    t.hitMask = 0;
  }

  /** Échantillonne la position du kart pour les traînées « En même temps » (anneau préalloué). */
  private pushEmtSample(k: KartControl, fx: RacerFx): void {
    const n = I.SIG_EMT_TRAIL_POINTS;
    fx.emtHead = (fx.emtHead + 1) % n;
    const o = fx.emtHead * 4;
    fx.emtHist[o] = k.position.x;
    fx.emtHist[o + 1] = k.position.y;
    fx.emtHist[o + 2] = k.position.z;
    fx.emtHist[o + 3] = k.yaw;
    if (fx.emtCount < n) fx.emtCount++;
  }

  // ─────────────────────────────────────────── Coups ───────────────────────────────────────────

  /**
   * Protections communes à tous les coups, dans l'ordre : intouchable, Photo sans moi, 49.3 et Delaware (pièges), Remaniement, leurre, bouclier,
   * Langue de Bois. Consomme la protection et l'annonce. HIT_APPLIED : rien n'arrête le coup.
   * Coalitions : le coup d'un allié est ignoré avant tout cela, sans rien consommer.
   */
  private guard(target: RacerState, sourceId: number, trap: boolean, blast: boolean): number {
    const res = this.guardAlone(target, sourceId, trap, blast);
    const mate = res === HIT_APPLIED ? this.mateOf(target) : null;
    return mate ? this.guardAlone(mate, sourceId, trap, blast) : res; // Fusion : la protection de l'un couvre l'autre
  }

  private guardAlone(target: RacerState, sourceId: number, trap: boolean, blast: boolean): number {
    if (alliedIds(this.ctx.racers, sourceId, target.id) || (target.kart.protectTime ?? 0) > 0) return HIT_IGNORED;
    const tfx = this.fx[this.ctx.racers.indexOf(target)];
    if (this.untouchable(target)) {
      if (trap || blast) return HIT_IGNORED;
      this.emitUntouchable(target, sourceId);
      return HIT_BLOCKED;
    }
    if (this.offPhoto(target)) {
      if (trap || blast) return HIT_IGNORED;
      this.emitOffPhoto(target, sourceId);
      return HIT_BLOCKED;
    }
    if (trap && this.trapProof(target)) return HIT_IGNORED;
    // Remaniement : intouchable — traverse les pièges, détruit les projectiles.
    if (tfx && tfx.remanTime > 0) {
      if (trap) return HIT_IGNORED;
      this.ctx.emit({ type: 'shieldBlock', racerId: target.id, targetId: sourceId, label: 'Remaniement : intouchable !', power: 'remaniement' });
      return HIT_BLOCKED;
    }
    if (this.consumeDecoyOf(target.id)) {
      this.ctx.emit({ type: 'shieldBlock', racerId: target.id, targetId: sourceId, label: PARRY_HOLO });
      return HIT_BLOCKED;
    }
    if (target.shieldTime > 0) {
      target.shieldTime = 0;
      const emt = !!tfx && tfx.emtShield;
      if (tfx) tfx.emtShield = false;
      this.ctx.emit({ type: 'shieldBlock', racerId: target.id, targetId: sourceId, label: this.powers.absorbed(target) ?? (emt ? 'En même temps… paré !' : 'Bouclier Européen !') });
      return HIT_BLOCKED;
    }
    if (tfx && tfx.ldbTime > 0) {
      // Langue de Bois (pièges, Ippon ; les projectiles sont renvoyés dans collideProjectile).
      tfx.ldbTime = 0;
      this.ctx.emit({ type: 'shieldBlock', racerId: target.id, targetId: sourceId, label: 'Langue de Bois !', power: 'langueDeBois' });
      return HIT_BLOCKED;
    }
    return HIT_APPLIED;
  }

  /** Péage de Paris : mêmes protections que contre un piège. */
  guardToll(racerId: number): 'none' | 'blocked' | 'ignored' {
    const target = this.racerById(racerId);
    const g = target ? this.guard(target, -1, true, false) : HIT_IGNORED;
    return g === HIT_APPLIED ? 'none' : g === HIT_BLOCKED ? 'blocked' : 'ignored';
  }

  /**
   * Applique un coup à `target`. Ordre de protection : 49.3 (pièges), leurre, bouclier,
   * Téléguidé détenu (projectile par l'arrière). Renvoie true si l'effet a été appliqué ou bloqué
   * (l'objet est alors consommé), false si le coup a été ignoré (l'objet reste).
   */
  private hitRacer(target: RacerState, kind: HitKind, sourceId: number, vx: number, vz: number, label: string, projPower?: ItemKind): number {
    const k = target.kart;
    const tfx0 = this.fx[this.ctx.racers.indexOf(target)];
    const guarded = this.guard(target, sourceId, kind === 'tract' || kind === 'douane' || kind === 'promesse', kind === 'fusee' || kind === 'etoile');
    if (guarded !== HIT_APPLIED) return guarded;
    // Fusion : c'est le kart de devant qui prend le coup.
    if (this.towed(target)) return this.hitRacer(this.mateOf(target) ?? target, kind, sourceId, vx, vz, label, projPower);
    if (kind === 'projectile' && target.item === 'sondageGuide') {
      const fromBehind = vx * Math.sin(k.yaw) + vz * Math.cos(k.yaw) > 0;
      if (fromBehind) {
        target.item = null;
        this.ctx.emit({ type: 'shieldBlock', racerId: target.id, targetId: sourceId, label: 'Sondage contre sondage !' });
        return HIT_BLOCKED;
      }
    }
    // Le poids (§4.1) module la durée côté Kart (effectMult) ; garde-fou ≤ 1.2 s ici aussi.
    if (kind === 'projectile') k.applySpinout(Math.min(I.MAX_SPINOUT, I.PROJECTILE_SPIN_TIME), I.PROJECTILE_SPEED_MULT);
    else if (kind === 'tract') k.applySlip(Math.min(I.MAX_SPINOUT, I.TRACT_SLIP_TIME), I.TRACT_SPEED_MULT);
    else if (kind === 'promesse') k.applySlip(Math.min(I.MAX_SPINOUT, I.PROMESSE_SLIP_TIME), I.PROMESSE_SPEED_MULT);
    else if (kind === 'fusee') k.applySpinout(I.FUSEE_HIT_SPIN, I.FUSEE_HIT_SPEED_MULT);
    else if (kind === 'etoile') k.applySpinout(I.ETOILE_HIT_SPIN, I.ETOILE_HIT_SPEED_MULT);
    else if (kind === 'ippon') {
      const tumble = Math.min(I.MAX_SPINOUT, I.SIG_IPPON_TUMBLE_TIME);
      k.applySpinout(tumble, I.SIG_IPPON_TUMBLE_SPEED_MULT);
      const tfx = this.fx[this.ctx.racers.indexOf(target)];
      const src = this.racerById(sourceId);
      if (tfx) {
        tfx.ipponSlowDelay = tumble;
        tfx.ipponFxTime = I.SIG_IPPON_FX_TIME;
        const from = src ? src.kart.position : k.position;
        tfx.ipponFromX = from.x;
        tfx.ipponFromY = from.y;
        tfx.ipponFromZ = from.z;
      }
    } else k.applySlow(I.SIG_DOUANE_SLOW_TIME, I.SIG_DOUANE_SPEED_MULT); // Douane : ni culbute ni rebond
    // v0.2.3 (agent-engine-dev) : pouvoir + effet chiffré pour le bandeau de conséquence du HUD.
    const power =
      kind === 'tract'
        ? 'tract'
        : kind === 'promesse' || kind === 'fusee' || kind === 'etoile'
          ? kind
          : kind === 'douane'
            ? 'sig:lepen'
            : kind === 'ippon'
              ? 'sig:riner'
              : (projPower ?? (label.startsWith('Sondage-T') ? 'sondageGuide' : 'sondageExpress'));
    const effect =
      kind === 'projectile'
        ? { kind: 'spinout' as const, duration: Math.min(I.MAX_SPINOUT, I.PROJECTILE_SPIN_TIME), mult: I.PROJECTILE_SPEED_MULT }
        : kind === 'tract'
          ? { kind: 'slip' as const, duration: Math.min(I.MAX_SPINOUT, I.TRACT_SLIP_TIME), mult: I.TRACT_SPEED_MULT }
          : kind === 'promesse'
          ? { kind: 'slip' as const, duration: Math.min(I.MAX_SPINOUT, I.PROMESSE_SLIP_TIME), mult: I.PROMESSE_SPEED_MULT }
          : kind === 'fusee' || kind === 'etoile'
          ? { kind: 'spinout' as const, duration: kind === 'fusee' ? I.FUSEE_HIT_SPIN : I.ETOILE_HIT_SPIN, mult: kind === 'fusee' ? I.FUSEE_HIT_SPEED_MULT : I.ETOILE_HIT_SPEED_MULT }
          : kind === 'ippon'
            ? { kind: 'spinout' as const, duration: Math.min(I.MAX_SPINOUT, I.SIG_IPPON_TUMBLE_TIME) }
            : { kind: 'slow' as const, duration: I.SIG_DOUANE_SLOW_TIME, mult: I.SIG_DOUANE_SPEED_MULT };
    this.ctx.emit({ type: 'hit', racerId: sourceId, targetId: target.id, label, power, effect });
    // Touché : le Triple Sondage en orbite est perdu.
    if (tfx0 && tfx0.orbitDeployed) {
      tfx0.orbitDeployed = false;
      tfx0.orbitCount = 0;
      if (target.item === 'tripleSondage') target.item = null;
    }
    return HIT_APPLIED;
  }

  private emitUntouchable(r: RacerState, sourceId: number): void {
    if (this.suitcase.safe(r)) {
      this.ctx.emit({ type: 'shieldBlock', racerId: r.id, targetId: sourceId, label: I.CAGE_LABEL });
      return;
    }
    const star = (r.kart.starTime ?? 0) > 0;
    this.ctx.emit({ type: 'shieldBlock', racerId: r.id, targetId: sourceId, label: star ? 'Immunité étoilée !' : 'Fusée Remontada !', power: star ? 'etoile' : 'fusee' });
  }

  private emitOffPhoto(r: RacerState, sourceId: number): void {
    const soar = (this.powers.soarTime[this.ctx.racers.indexOf(r)] ?? 0) > 0;
    this.ctx.emit({ type: 'shieldBlock', racerId: r.id, targetId: sourceId, label: soar ? 'Prendre de la hauteur !' : 'Photo sans moi !', power: soar ? 'sig:degaulle' : 'sig:poutou' });
  }

  private updateTraps(dt: number): void {
    const racers = this.ctx.racers;
    for (const t of this.traps) {
      if (!t.active) continue;
      t.px = t.x;
      t.py = t.y;
      t.pz = t.z;
      t.age += dt;
      if (t.age >= t.life) {
        t.active = false;
        continue;
      }
      if (t.kind === 'douane') {
        this.collideDouane(t);
        continue;
      }
      const rr = t.radius + KART_RADIUS * 0.5;
      for (let i = 0; i < racers.length; i++) {
        const r = racers[i];
        if (r.id === t.ownerId && t.age < I.TRAP_OWNER_GRACE) continue;
        const p = r.kart.position;
        if (r.kart.airborne && p.y - t.y > 1.2) continue;
        const dx = p.x - t.x;
        const dz = p.z - t.z;
        if (dx * dx + dz * dz > rr * rr) continue;
        const promesse = t.kind === 'promesse';
        if (this.hitRacer(r, promesse ? 'promesse' : 'tract', t.ownerId, 0, 0, promesse ? 'Promesse non tenue !' : 'Tract Glissant !')) {
          t.active = false;
          break;
        }
      }
    }
  }

  /** Douane : contact kart ↔ segment de barrière (dès mi-fermeture). La lanceuse n'est jamais contrôlée. */
  private collideDouane(t: Trap): void {
    if (this.mirrored || t.age < I.SIG_DOUANE_ACTIVE_AT) return;
    const racers = this.ctx.racers;
    const ex = t.bx - t.ax;
    const ez = t.bz - t.az;
    const e2 = ex * ex + ez * ez || 1;
    const rr = I.SIG_DOUANE_THICKNESS + KART_RADIUS * 0.5;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      if (r.id === t.ownerId || r.finished || (i < 31 && t.hitMask & (1 << i))) continue;
      const p = r.kart.position;
      if (r.kart.airborne && p.y - t.y > 1.5) continue;
      const u = clamp(((p.x - t.ax) * ex + (p.z - t.az) * ez) / e2, 0, 1);
      const dx = p.x - (t.ax + ex * u);
      const dz = p.z - (t.az + ez * u);
      if (dx * dx + dz * dz > rr * rr) continue;
      const res = this.hitRacer(r, 'douane', t.ownerId, 0, 0, 'Contrôle !');
      if (res !== HIT_IGNORED && i < 31) t.hitMask |= 1 << i;
    }
  }

  private updateStars(): void {
    if (this.mirrored) return;
    const racers = this.ctx.racers;
    const R2 = I.STARS_BUMP_RADIUS * I.STARS_BUMP_RADIUS;
    for (let i = 0; i < racers.length; i++) {
      const fx = this.fx[i];
      if (fx.starsTime <= 0) continue;
      const me = racers[i];
      for (let j = 0; j < racers.length; j++) {
        if (j === i) continue;
        const o = racers[j];
        const ofx = this.fx[j];
        if (ofx.bumpCooldown > 0 || allied(o, me)) continue;
        const dx = o.kart.position.x - me.kart.position.x;
        const dz = o.kart.position.z - me.kart.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > R2) continue;
        ofx.bumpCooldown = I.STARS_BUMP_COOLDOWN;
        if (o.shieldTime > 0 || this.untouchable(o) || this.offPhoto(o)) continue;
        const d = Math.sqrt(d2) || 1;
        o.kart.applySlow(I.STARS_BUMP_TIME, I.STARS_BUMP_MULT);
        o.kart.push(_v.set((dx / d) * I.STARS_BUMP_PUSH, 0, (dz / d) * I.STARS_BUMP_PUSH));
        this.ctx.emit({ type: 'hit', racerId: me.id, targetId: o.id, label: 'Bousculade étoilée !', power: 'sig:glucksmann', effect: { kind: 'slow', duration: I.STARS_BUMP_TIME, mult: I.STARS_BUMP_MULT } });
      }
    }
  }

  /** Remaniement : le kart intouchable bouscule ceux qu'il frôle (une fois par STARS_BUMP_COOLDOWN). */
  private updateRemaniement(): void {
    const racers = this.ctx.racers;
    const R2 = I.REMANIEMENT_BUMP_RADIUS * I.REMANIEMENT_BUMP_RADIUS;
    for (let i = 0; i < racers.length; i++) {
      if (this.fx[i].remanTime <= 0) continue;
      const me = racers[i];
      for (let j = 0; j < racers.length; j++) {
        if (j === i) continue;
        const o = racers[j];
        const ofx = this.fx[j];
        if (ofx.bumpCooldown > 0 || o.finished || allied(o, me)) continue;
        const dx = o.kart.position.x - me.kart.position.x;
        const dz = o.kart.position.z - me.kart.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 > R2 || Math.abs(o.kart.position.y - me.kart.position.y) > 2) continue;
        ofx.bumpCooldown = I.STARS_BUMP_COOLDOWN;
        if (o.shieldTime > 0 || ofx.remanTime > 0 || this.untouchable(o) || this.offPhoto(o)) continue;
        const d = Math.sqrt(d2) || 1;
        o.kart.applySlow(I.REMANIEMENT_BUMP_TIME, I.REMANIEMENT_BUMP_MULT);
        o.kart.push(_v.set((dx / d) * I.REMANIEMENT_BUMP_PUSH, 0, (dz / d) * I.REMANIEMENT_BUMP_PUSH));
        this.ctx.emit({ type: 'hit', racerId: me.id, targetId: o.id, label: 'Remaniement !', power: 'remaniement', effect: { kind: 'slow', duration: I.REMANIEMENT_BUMP_TIME, mult: I.REMANIEMENT_BUMP_MULT } });
      }
    }
  }

  /** Fusée et étoile : culbute et poussée de côté pour les karts percutés (jamais un kart en vol plané). */
  private updateBlasts(): void {
    const racers = this.ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const me = racers[i];
      const fx = this.fx[i];
      const mk = me.kart;
      const rocket = (mk.rocketTime ?? 0) > 0;
      const star = (mk.starTime ?? 0) > 0;
      const b = this.blasts[i];
      b.kind = rocket ? 'fusee' : star ? 'etoile' : (mk.cageTime ?? 0) > 0 ? 'cage' : 'none';
      b.x = mk.position.x;
      b.z = mk.position.z;
      if (fx.blast === 'none') continue;
      if (!rocket && !star) {
        fx.blast = 'none';
        continue;
      }
      const R = rocket ? I.FUSEE_HIT_RADIUS : I.ETOILE_HIT_RADIUS;
      const push = rocket ? I.FUSEE_HIT_PUSH : I.ETOILE_HIT_PUSH;
      const fwx = Math.sin(mk.yaw);
      const fwz = Math.cos(mk.yaw);
      for (let j = 0; j < racers.length; j++) {
        if (j === i) continue;
        const o = racers[j];
        const ofx = this.fx[j];
        if (ofx.blastCooldown > 0 || o.finished || o.kart.glideFlight || allied(o, me)) continue;
        const dx = o.kart.position.x - mk.position.x;
        const dz = o.kart.position.z - mk.position.z;
        if (dx * dx + dz * dz > R * R || Math.abs(o.kart.position.y - mk.position.y) > 2) continue;
        ofx.blastCooldown = I.BLAST_HIT_COOLDOWN;
        if (this.hitRacer(o, rocket ? 'fusee' : 'etoile', me.id, dx, dz, rocket ? 'Fusée Remontada !' : 'Immunité étoilée !') !== HIT_APPLIED) continue;
        // Écarté sur le côté (droite = (−fz, fx)), pas projeté vers l'avant.
        const side = dx * -fwz + dz * fwx >= 0 ? push : -push;
        o.kart.push(_v.set(-fwz * side, 0, fwx * side));
      }
    }
  }

  // ─────────────────────────────────────────── Projectiles ───────────────────────────────────────────

  private updateProjectiles(dt: number): void {
    const track = this.ctx.track;
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.px = p.x;
      p.py = p.y;
      p.pz = p.z;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }
      if (p.kind === 'express') this.moveExpress(p, dt);
      else if (p.kind === 'guided') this.moveGuided(p, dt);
      else {
        this.moveCensure(p, dt);
        continue;
      }
      if (!p.active) continue;
      const g = track.sampleGround(p.x, p.z);
      p.y = (g ? g.height : p.y - I.PROJECTILE_HEIGHT) + I.PROJECTILE_HEIGHT;
      // Traînée : un point tous les 3 pas.
      if (++p.trailTick >= 3) {
        p.trailTick = 0;
        p.trailHead = (p.trailHead + 1) % I.TRAIL_POINTS;
        p.trail[p.trailHead * 3] = p.x;
        p.trail[p.trailHead * 3 + 1] = p.y;
        p.trail[p.trailHead * 3 + 2] = p.z;
      }
      this.collideProjectile(p);
    }
  }

  private moveExpress(p: Projectile, dt: number): void {
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const track = this.ctx.track;
    const pr = track.project(_p.set(p.x, p.y, p.z));
    const lim = track.wallHalfWidth - 0.5;
    if (Math.abs(pr.lateral) > lim) {
      const side = pr.lateral > 0 ? 1 : -1;
      // Normale du mur (vers l'extérieur) = right × side, right = (-tz, 0, tx).
      const nx = -pr.tangent.z * side;
      const nz = pr.tangent.x * side;
      const vn = p.vx * nx + p.vz * nz;
      if (vn > 0) {
        p.vx -= 2 * vn * nx;
        p.vz -= 2 * vn * nz;
        p.bounces++;
        if (p.bounces > I.EXPRESS_BOUNCES) {
          p.active = false;
          return;
        }
      }
      const corr = lim - Math.abs(pr.lateral);
      p.x += nx * corr;
      p.z += nz * corr;
    }
  }

  /** Position visée par un projectile verrouillé sur `targetId` (leurre éventuel). */
  private aimPoint(p: Projectile, out: THREE.Vector3): boolean {
    if (p.decoy >= 0) {
      const d = this.decoys[p.decoy];
      if (d.active) {
        out.set(d.x, d.y, d.z);
        return true;
      }
      p.decoy = -1;
    }
    const t = this.racerById(p.targetId);
    if (!t) return false;
    out.copy(t.kart.position);
    return true;
  }

  /** Choisit l'hologramme de la cible s'il en a un. */
  private pickDecoy(p: Projectile): void {
    p.decoy = -1;
    for (let i = 0; i < this.decoys.length; i++) {
      const d = this.decoys[i];
      if (d.active && d.ownerId === p.targetId) {
        p.decoy = i;
        return;
      }
    }
  }

  private moveGuided(p: Projectile, dt: number): void {
    if (!p.locked) {
      // Suit la spline en se recentrant.
      p.s += I.GUIDED_SPEED * dt;
      p.lat *= Math.exp(-I.GUIDED_CENTER_RATE * dt);
      this.smp.pointAt(p.s, p.lat, _p);
      p.vx = (_p.x - p.x) / dt;
      p.vz = (_p.z - p.z) / dt;
      p.x = _p.x;
      p.z = _p.z;
      // Un hologramme proche détourne le Téléguidé.
      for (let i = 0; i < this.decoys.length; i++) {
        const d = this.decoys[i];
        if (!d.active || d.kind !== 'holo' || d.ownerId === p.ownerId) continue;
        const dx = d.x - p.x;
        const dz = d.z - p.z;
        if (dx * dx + dz * dz < I.HOLO_ATTRACT_RADIUS * I.HOLO_ATTRACT_RADIUS && p.targetId === d.ownerId) p.decoy = i;
      }
      if (p.targetId >= 0 && this.aimPoint(p, _s)) {
        const dx = _s.x - p.x;
        const dz = _s.z - p.z;
        if (dx * dx + dz * dz < I.GUIDED_LOCK_DIST * I.GUIDED_LOCK_DIST) {
          p.locked = true;
          if (p.decoy < 0) this.pickDecoy(p);
        }
      }
      return;
    }
    if (!this.aimPoint(p, _s)) {
      p.locked = false;
      const pr = this.ctx.track.project(_p.set(p.x, p.y, p.z));
      p.s = pr.t * this.smp.length;
      p.lat = pr.lateral;
      return;
    }
    let dx = _s.x - p.x;
    let dz = _s.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    dx /= d;
    dz /= d;
    p.vx = dx * I.GUIDED_SPEED;
    p.vz = dz * I.GUIDED_SPEED;
    const step = Math.min(d, I.GUIDED_SPEED * dt);
    p.x += dx * step;
    p.z += dz * step;
  }

  private moveCensure(p: Projectile, dt: number): void {
    const target = this.racerById(p.targetId);
    if (!target) {
      p.active = false;
      return;
    }
    // La cible suit le 1er courant (il peut changer pendant le vol).
    const leader = this.leaderExcept(this.racerById(p.ownerId) ?? target);
    if (leader >= 0) p.targetId = leader;
    const tk = (this.racerById(p.targetId) ?? target).kart;
    const dx = tk.position.x - p.x;
    const dz = tk.position.z - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 30) {
      // Vol haut le long de la spline.
      p.s += I.CENSURE_SPEED * dt;
      this.smp.pointAt(p.s, 0, _p);
      p.vx = (_p.x - p.x) / dt;
      p.vz = (_p.z - p.z) / dt;
      p.x = _p.x;
      p.z = _p.z;
      p.y += (_p.y + I.CENSURE_ALTITUDE - p.y) * Math.min(1, 3 * dt);
      // Si la spline nous a fait dépasser la cible (cas rare), on la vise directement.
      const pr = this.ctx.track.project(tk.position);
      const ts = pr.t * this.smp.length;
      let ahead = ts - this.smp.wrap(p.s);
      if (ahead < -this.smp.length / 2) ahead += this.smp.length;
      if (ahead < 0) p.s = ts;
      return;
    }
    // Piqué final.
    const sp = I.CENSURE_SPEED * dt;
    const k = dist > 1e-3 ? Math.min(1, sp / dist) : 1;
    p.vx = dx / dt;
    p.vz = dz / dt;
    p.x += dx * k;
    p.z += dz * k;
    const targetY = tk.position.y + 1;
    p.y += (targetY - p.y) * Math.min(1, (6 * dt * 30) / Math.max(dist, 1));
    if (dist <= I.CENSURE_TRIGGER_DIST + sp) this.explodeCensure(p);
  }

  private explodeCensure(p: Projectile): void {
    p.active = false;
    const R2 = I.CENSURE_IMPACT_RADIUS * I.CENSURE_IMPACT_RADIUS;
    const tgt = this.racerById(p.targetId);
    const cx = tgt ? tgt.kart.position.x : p.x;
    const cz = tgt ? tgt.kart.position.z : p.z;
    for (const r of this.ctx.racers) {
      if (r.id === p.ownerId || this.towed(r) || alliedIds(this.ctx.racers, p.ownerId, r.id)) continue;
      const dx = r.kart.position.x - cx;
      const dz = r.kart.position.z - cz;
      if (dx * dx + dz * dz > R2) continue;
      if (r.kart.boosting || this.untouchable(r)) {
        this.ctx.emit({ type: 'shieldBlock', racerId: r.id, targetId: p.ownerId, label: 'Motion rejetée !' });
        continue;
      }
      // Ni bouclier ni leurre ne protègent de la Censure ; jamais de culbute.
      r.kart.applySlow(I.CENSURE_SLOW_TIME, I.CENSURE_VMAX_MULT, FULL);
      this.ctx.emit({ type: 'hit', racerId: p.ownerId, targetId: r.id, label: 'Motion de Censure !', power: 'censure', effect: { kind: 'slow', duration: I.CENSURE_SLOW_TIME, mult: I.CENSURE_VMAX_MULT } });
    }
  }

  private collideProjectile(p: Projectile): void {
    const R2 = I.PROJECTILE_HIT_RADIUS * I.PROJECTILE_HIT_RADIUS;
    const ownerGrace = p.age < I.PROJECTILE_OWNER_GRACE;
    // Leurres
    for (const d of this.decoys) {
      if (!d.active || (d.ownerId === p.ownerId && ownerGrace) || alliedIds(this.ctx.racers, p.ownerId, d.ownerId)) continue;
      const dx = d.x - p.x;
      const dz = d.z - p.z;
      if (dx * dx + dz * dz > R2) continue;
      d.active = false;
      p.active = false;
      this.ctx.emit({ type: 'shieldBlock', racerId: d.ownerId, targetId: p.ownerId, label: PARRY_HOLO });
      return;
    }
    // Pièges (le projectile et le tract s'annulent)
    for (const t of this.traps) {
      if (!t.active || t.kind === 'douane') continue;
      const dx = t.x - p.x;
      const dz = t.z - p.z;
      if (dx * dx + dz * dz > t.radius * t.radius) continue;
      t.active = false;
      p.active = false;
      return;
    }
    // Karts
    const racers = this.ctx.racers;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      if ((r.id === p.ownerId && ownerGrace) || alliedIds(racers, p.ownerId, r.id) || (r.kart.protectTime ?? 0) > 0) continue; // un tir traverse les alliés
      const kp = r.kart.position;
      const dx = kp.x - p.x;
      const dz = kp.z - p.z;
      if (dx * dx + dz * dz > R2 || Math.abs(kp.y + 0.5 - p.y) > 2.5) continue;
      // On passe sous la cage ; seul un tir qui la vise s'y casse le nez.
      if ((r.kart.cageTime ?? 0) > 0 && p.targetId !== r.id) continue;
      const fx = this.fx[i];
      if (this.untouchable(r)) {
        p.active = false;
        this.emitUntouchable(r, p.ownerId);
        return;
      }
      if (this.offPhoto(r)) {
        p.active = false;
        this.emitOffPhoto(r, p.ownerId);
        return;
      }
      if (fx.orbitDeployed && fx.orbitCount > 0 && fx.remanTime <= 0) {
        fx.orbitCount--;
        p.active = false;
        if (fx.orbitCount === 0) {
          fx.orbitDeployed = false;
          if (r.item === 'tripleSondage') r.item = null;
        }
        this.ctx.emit({ type: 'shieldBlock', racerId: r.id, targetId: p.ownerId, label: 'Sondage contre sondage !', power: 'tripleSondage' });
        return;
      }
      if (fx.starsTime > 0 && fx.starsBlocks > 0) {
        fx.starsBlocks--;
        p.active = false;
        this.ctx.emit({ type: 'shieldBlock', racerId: r.id, targetId: p.ownerId, label: PARRY_STARS });
        return;
      }
      if (fx.rauteTime > 0 && fx.rauteIntact) {
        // Raute : renvoie le projectile à son lanceur (devient un Téléguidé verrouillé).
        fx.rauteIntact = false;
        fx.rauteTime = 0;
        const back = p.ownerId;
        p.ownerId = r.id;
        p.targetId = back;
        p.kind = 'guided';
        p.locked = true;
        p.decoy = -1;
        p.age = 0;
        p.life = I.GUIDED_LIFE;
        this.ctx.emit({ type: 'shieldBlock', racerId: r.id, targetId: back, label: PARRY_RAUTE });
        return;
      }
      if (fx.ldbTime > 0 && fx.remanTime <= 0 && r.shieldTime <= 0) {
        // Langue de Bois : « je ne répondrai pas à cette question »… et le sondage repart chez son lanceur.
        fx.ldbTime = 0;
        const back = p.ownerId;
        p.ownerId = r.id;
        p.targetId = back;
        p.kind = 'guided';
        p.locked = true;
        p.decoy = -1;
        p.age = 0;
        p.life = I.GUIDED_LIFE;
        this.ctx.emit({ type: 'shieldBlock', racerId: r.id, targetId: back, label: 'Langue de Bois : retour à l’envoyeur !', power: 'langueDeBois' });
        return;
      }
      const lbl = p.power === 'tripleSondage' ? 'Triple Sondage !' : p.kind === 'guided' ? 'Sondage-Téléguidé !' : 'Sondage Express !';
      this.hitRacer(r, 'projectile', p.ownerId, p.vx, p.vz, lbl, p.power === 'censure' ? undefined : p.power);
      p.active = false;
      return;
    }
  }

  // ─────────────────────────────────────────── Rendu ───────────────────────────────────────────

  render(alpha: number, time: number): void {
    const m = this.meshes;
    const back = (1 - alpha) * FIXED_DT;
    this.powers.render(alpha, time);
    this.suitcase.render(alpha, time);
    this.revolution.render(alpha, time);
    this.coup.render(alpha, time);
    this.fusion.render(back, time);

    // Boîtes
    let n = 0;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (!b.active) continue;
      const rot = time * 1.6 + i * 0.7;
      _e.set(0.35, rot, 0.2);
      _q.setFromEuler(_e);
      _s.setScalar(1);
      _p.set(b.x, b.y + Math.sin(time * 2.4 + i) * 0.15, b.z);
      _m.compose(_p, _q, _s);
      m.boxes.setMatrixAt(n, _m);
      _e.set(0, -rot * 0.5 + time * 0.8, 0);
      _q.setFromEuler(_e);
      _m.compose(_p, _q, _s);
      m.questions.setMatrixAt(n, _m);
      n++;
    }
    m.boxes.count = n;
    m.questions.count = n;
    if (n) {
      m.boxes.instanceMatrix.needsUpdate = true;
      m.questions.instanceMatrix.needsUpdate = true;
    }

    // Pièges
    let nt = 0;
    let nd = 0;
    let nf = 0;
    for (const t of this.traps) {
      if (!t.active) continue;
      if (t.kind === 'promesse') {
        // Fausse boîte : flotte et tourne comme une vraie (posée 1 m au-dessus du sol).
        const rot = time * 1.6 + t.heading;
        _e.set(0.35, rot, 0.2);
        _q.setFromEuler(_e);
        _s.setScalar(1);
        _p.set(t.x, t.y + 1 + Math.sin(time * 2.4 + t.heading) * 0.15, t.z);
        _m.compose(_p, _q, _s);
        m.fakeBoxes.setMatrixAt(nf, _m);
        _e.set(0, -rot * 0.5 + time * 0.8, 0);
        _q.setFromEuler(_e);
        _m.compose(_p, _q, _s);
        m.fakeQuestions.setMatrixAt(nf++, _m);
        continue;
      }
      if (t.kind === 'tract') {
        _p.set(t.px + (t.x - t.px) * alpha, t.py + (t.y - t.py) * alpha, t.pz + (t.z - t.pz) * alpha);
        _e.set(0, t.heading, 0);
        _q.setFromEuler(_e);
        _s.setScalar(1 + Math.sin(time * 6 + t.heading) * 0.04);
        _m.compose(_p, _q, _s);
        m.tracts.setMatrixAt(nt++, _m);
        continue;
      }
      if (nd >= m.douaneArms.instanceMatrix.count) continue;
      // Douane : poteaux aux deux bouts, guérite + panneau STOP à l'ancrage, barrière qui s'abaisse puis se relève.
      const ex = t.bx - t.ax;
      const ez = t.bz - t.az;
      const len = Math.hypot(ex, ez) || 1;
      const yaw = Math.atan2(-ez, ex); // axe local +X → direction A → B
      const age = t.age + alpha * FIXED_DT;
      const closed = Math.min(clamp(age / I.SIG_DOUANE_CLOSE_TIME, 0, 1), clamp((t.life - age) / I.SIG_DOUANE_CLOSE_TIME, 0, 1));
      const ease = closed * closed * (3 - 2 * closed);
      _eb.set(0, yaw, DOUANE_RAISED * (1 - ease));
      _q.setFromEuler(_eb);
      _p.set(t.ax, t.y + 1.0, t.az);
      _s.set(len, 1, 1);
      _m.compose(_p, _q, _s);
      m.douaneArms.setMatrixAt(nd, _m);
      _eb.set(0, yaw, 0);
      _q.setFromEuler(_eb);
      _s.setScalar(1);
      _p.set(t.ax, t.y, t.az);
      _m.compose(_p, _q, _s);
      m.douaneBooths.setMatrixAt(nd, _m);
      m.douanePosts.setMatrixAt(nd * 2, _m);
      _p.set(t.bx, t.y, t.bz);
      _m.compose(_p, _q, _s);
      m.douanePosts.setMatrixAt(nd * 2 + 1, _m);
      nd++;
    }
    m.tracts.count = nt;
    m.fakeBoxes.count = nf;
    m.fakeQuestions.count = nf;
    if (nf) {
      m.fakeBoxes.instanceMatrix.needsUpdate = true;
      m.fakeQuestions.instanceMatrix.needsUpdate = true;
    }
    m.douaneArms.count = nd;
    m.douaneBooths.count = nd;
    m.douanePosts.count = nd * 2;
    if (nt) m.tracts.instanceMatrix.needsUpdate = true;
    if (nd) {
      m.douaneArms.instanceMatrix.needsUpdate = true;
      m.douaneBooths.instanceMatrix.needsUpdate = true;
      m.douanePosts.instanceMatrix.needsUpdate = true;
    }

    // Projectiles + traînées
    let np = 0;
    let ntr = 0;
    let ncen = 0;
    for (const p of this.projectiles) {
      if (!p.active) continue;
      _p.set(p.px + (p.x - p.px) * alpha, p.py + (p.y - p.py) * alpha, p.pz + (p.z - p.pz) * alpha);
      if (p.kind === 'censure') {
        _e.set(0, time * 5, 0);
        _q.setFromEuler(_e);
        _s.setScalar(2 + Math.sin(time * 8) * 0.2);
        _m.compose(_p, _q, _s);
        m.censure.setMatrixAt(ncen++, _m);
        continue;
      }
      _e.set(0, Math.atan2(p.vx, p.vz), time * 9);
      _q.setFromEuler(_e);
      _s.setScalar(1);
      _m.compose(_p, _q, _s);
      m.sondages.setMatrixAt(np++, _m);
      if (p.kind === 'guided' || p.bounces > 0) {
        for (let k = 1; k < I.TRAIL_POINTS; k++) {
          const idx = ((p.trailHead - k + I.TRAIL_POINTS) % I.TRAIL_POINTS) * 3;
          _p.set(p.trail[idx], p.trail[idx + 1], p.trail[idx + 2]);
          _q.identity();
          _s.setScalar(1 - k / I.TRAIL_POINTS);
          _m.compose(_p, _q, _s);
          m.trails.setMatrixAt(ntr++, _m);
        }
      }
    }
    m.trails.count = ntr;
    m.censure.count = ncen;
    if (ntr) m.trails.instanceMatrix.needsUpdate = true;
    if (ncen) m.censure.instanceMatrix.needsUpdate = true;

    // Effets attachés aux karts
    const racers = this.ctx.racers;
    let nb = 0;
    let nr = 0;
    let ns = 0;
    let nsi = 0;
    let narc = 0;
    let nring = 0;
    let nemt = 0;
    let nldb = 0;
    let nsign = 0;
    let nballot = 0;
    let nbis = 0;
    let nrk = 0;
    let nhalo = 0;
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const k = r.kart;
      const fx = this.fx[i];
      const kx = k.position.x - k.velocity.x * back;
      const ky = k.position.y;
      const kz = k.position.z - k.velocity.z * back;
      if (r.shieldTime > 0 && nb < m.bubbles.instanceMatrix.count) {
        const blink = r.shieldTime < 1.5 && Math.sin(time * 30) < 0 ? 0.85 : 1;
        _p.set(kx, ky + 0.7, kz);
        _e.set(0, time * 0.7, 0);
        _q.setFromEuler(_e);
        _s.setScalar(I.SHIELD_RADIUS * blink * (1 + Math.sin(time * 5) * 0.03));
        _m.compose(_p, _q, _s);
        m.bubbles.setMatrixAt(nb++, _m);
      }
      if (fx.ldbTime > 0 && nldb < m.ldbRings.instanceMatrix.count) {
        const blink = fx.ldbTime < 1.5 && Math.sin(time * 30) < 0 ? 0.9 : 1;
        _p.set(kx, ky + 0.55, kz);
        _e.set(0, time * 1.2, 0);
        _q.setFromEuler(_e);
        _s.setScalar(I.LDB_RADIUS * blink);
        _m.compose(_p, _q, _s);
        m.ldbRings.setMatrixAt(nldb++, _m);
      }
      if (fx.orbitDeployed) {
        for (let s = 0; s < fx.orbitCount && np < m.sondages.instanceMatrix.count; s++) {
          const a = time * I.TRIPLE_ORBIT_SPEED + (s / I.TRIPLE_COUNT) * Math.PI * 2;
          _p.set(kx + Math.cos(a) * I.TRIPLE_ORBIT_RADIUS, ky + 0.7, kz + Math.sin(a) * I.TRIPLE_ORBIT_RADIUS);
          _e.set(0, -a, time * 9);
          _q.setFromEuler(_e);
          _s.setScalar(0.8);
          _m.compose(_p, _q, _s);
          m.sondages.setMatrixAt(np++, _m);
        }
      }
      if (fx.strikeFxTime > 0 && nsign < m.strikeSigns.instanceMatrix.count) {
        const pop = Math.min(1, (I.GREVE_VISUAL_TIME - fx.strikeFxTime) * 6);
        _p.set(kx, ky + 1.3, kz);
        _e.set(0, k.yaw + Math.PI, Math.sin(time * 9) * 0.25);
        _q.setFromEuler(_e);
        _s.setScalar(pop);
        _m.compose(_p, _q, _s);
        m.strikeSigns.setMatrixAt(nsign++, _m);
      }
      if (fx.ballotFxTime > 0 && nballot < m.ballots.instanceMatrix.count) {
        const pop = Math.min(1, (I.REFERENDUM_VISUAL_TIME - fx.ballotFxTime) * 6);
        _p.set(kx, ky + 1.7 + Math.sin(time * 6) * 0.1, kz);
        _e.set(0, time * 2, 0);
        _q.setFromEuler(_e);
        _s.setScalar(pop);
        _m.compose(_p, _q, _s);
        m.ballots.setMatrixAt(nballot++, _m);
      }
      if (fx.bistrotTime > 0 && nbis < m.bistrots.instanceMatrix.count) {
        // Apparition puis disparition en douceur (échelle), position fixe au bord de la route.
        const pop = Math.min(1, (I.SIG_ATTAL_BISTROT_TIME - fx.bistrotTime) / I.SIG_ATTAL_BISTROT_POP, fx.bistrotTime / I.SIG_ATTAL_BISTROT_POP);
        _p.set(fx.bistrotX, fx.bistrotY, fx.bistrotZ);
        _e.set(0, fx.bistrotYaw, 0);
        _q.setFromEuler(_e);
        _s.setScalar(Math.max(0.01, pop));
        _m.compose(_p, _q, _s);
        m.bistrots.setMatrixAt(nbis++, _m);
      }
      if (fx.rauteTime > 0 && fx.rauteIntact && nr < m.rautes.instanceMatrix.count) {
        _p.set(kx, ky + 0.8, kz);
        _e.set(0, time * 1.5, 0);
        _q.setFromEuler(_e);
        _s.set(1.6, 1.1, 0.25);
        _m.compose(_p, _q, _s);
        m.rautes.setMatrixAt(nr++, _m);
      }
      if (fx.starsTime > 0) {
        const shown = Math.max(0, Math.round((I.STARS_COUNT * fx.starsBlocks) / I.STARS_BLOCKS));
        for (let s = 0; s < shown && ns < m.stars.instanceMatrix.count; s++) {
          const a = time * I.STARS_ORBIT_SPEED + (s / I.STARS_COUNT) * Math.PI * 2;
          _p.set(kx + Math.cos(a) * I.STARS_ORBIT_RADIUS, ky + 0.8 + Math.sin(a * 3) * 0.1, kz + Math.sin(a) * I.STARS_ORBIT_RADIUS);
          _e.set(0, -a, 0);
          _q.setFromEuler(_e);
          _s.setScalar(1);
          _m.compose(_p, _q, _s);
          m.stars.setMatrixAt(ns++, _m);
        }
      }
      if ((k.rocketTime ?? 0) > 0 && nrk < m.rockets.instanceMatrix.count) {
        // Fusée : roulis et vibration légers ; flamme pulsée (deux boules orange / jaune derrière la tuyère).
        _eb.set(0, k.yaw, Math.sin(time * 9 + i) * 0.05);
        _q.setFromEuler(_eb);
        _s.setScalar(1);
        _p.set(kx, ky + Math.sin(time * 23 + i) * 0.03, kz);
        _m.compose(_p, _q, _s);
        m.rockets.setMatrixAt(nrk++, _m);
        for (let f = 0; f < 2 && nemt < m.emtTrails.instanceMatrix.count; f++) {
          const d = 2.15 + f * 0.55;
          _p.set(kx - Math.sin(k.yaw) * d, ky + 0.72, kz - Math.cos(k.yaw) * d);
          _s.setScalar((f === 0 ? 1.7 : 1.15) * (1 + Math.sin(time * 11 + f * 2) * 0.15));
          _m.compose(_p, _q, _s);
          m.emtTrails.setMatrixAt(nemt, _m);
          m.emtTrails.setColorAt(nemt++, _c.setHex(f === 0 ? 0xffc23f : 0xff7a2a));
        }
      }
      const star = k.starTime ?? 0;
      if (star > 0 && nhalo < m.halos.instanceMatrix.count) {
        // Halo : la teinte tourne lentement (aucun flash) ; il se dégonfle doucement sur la fin.
        const life = Math.min(1, 0.55 + star * 0.35);
        _p.set(kx, ky + 0.75, kz);
        _q.identity();
        _s.setScalar(I.ETOILE_HALO_RADIUS * life * (1 + Math.sin(time * 4) * 0.03));
        _m.compose(_p, _q, _s);
        m.halos.setMatrixAt(nhalo, _m);
        m.halos.setColorAt(nhalo++, _c.setHSL((time * I.ETOILE_COLOR_RATE) % 1, 0.9, 0.6));
        for (let s = 0; s < I.ETOILE_ORBIT_STARS && ns < m.stars.instanceMatrix.count; s++) {
          const a = time * 2.6 + (s / I.ETOILE_ORBIT_STARS) * Math.PI * 2;
          const rr = I.ETOILE_HALO_RADIUS * life;
          _p.set(kx + Math.cos(a) * rr, ky + 0.8 + Math.sin(a * 2 + time) * 0.45, kz + Math.sin(a) * rr);
          _e.set(0, k.yaw, time * 1.5 + s);
          _q.setFromEuler(_e);
          _s.setScalar(1.35 * life);
          _m.compose(_p, _q, _s);
          m.stars.setMatrixAt(ns++, _m);
        }
      }
      if (fx.sirenTime > 0 && nsi < m.sirens.instanceMatrix.count) {
        const pop = Math.min(1, (I.SIFFLET_VISUAL_TIME - fx.sirenTime) * 6);
        _p.set(kx, ky + 1.6, kz);
        _e.set(0, k.yaw + Math.PI, 0);
        _q.setFromEuler(_e);
        _s.setScalar(pop * (1 + Math.sin(time * 20) * 0.05));
        _m.compose(_p, _q, _s);
        m.sirens.setMatrixAt(nsi++, _m);
      }
      if (fx.emtTime > 0 && fx.emtCount > 0) {
        // En même temps : traînée rouge à gauche, bleue à droite (les points les plus anciens rétrécissent).
        const n = I.SIG_EMT_TRAIL_POINTS;
        const fade = Math.min(1, fx.emtTime / 0.25);
        for (let j = 0; j < fx.emtCount && nemt + 1 < m.emtTrails.instanceMatrix.count; j++) {
          const o = ((fx.emtHead - j + n) % n) * 4;
          const yaw = fx.emtHist[o + 3];
          const rxx = -Math.cos(yaw) * I.SIG_EMT_TRAIL_LATERAL;
          const rzz = Math.sin(yaw) * I.SIG_EMT_TRAIL_LATERAL;
          const hx = j === 0 ? kx : fx.emtHist[o];
          const hz = j === 0 ? kz : fx.emtHist[o + 2];
          const hy = fx.emtHist[o + 1] + 0.35;
          _q.identity();
          _s.setScalar(fade * (1 - j / n));
          _p.set(hx - rxx, hy, hz - rzz);
          _m.compose(_p, _q, _s);
          m.emtTrails.setMatrixAt(nemt, _m);
          m.emtTrails.setColorAt(nemt++, _c.setHex(I.SIG_EMT_TRAIL_LEFT_COLOR));
          _p.set(hx + rxx, hy, hz + rzz);
          _m.compose(_p, _q, _s);
          m.emtTrails.setMatrixAt(nemt, _m);
          m.emtTrails.setColorAt(nemt++, _c.setHex(I.SIG_EMT_TRAIL_RIGHT_COLOR));
        }
      }
      if (fx.ipponFxTime > 0) {
        // Projection : arc blanc rapide du lanceur vers la cible + anneau d'impact qui s'élargit.
        const u = 1 - fx.ipponFxTime / I.SIG_IPPON_FX_TIME;
        const head = Math.min(1, u * 2.5);
        for (let a = 0; a < IPPON_ARC_POINTS && narc < m.ipponArcs.instanceMatrix.count; a++) {
          const t = (head * (a + 1)) / IPPON_ARC_POINTS;
          _p.set(
            fx.ipponFromX + (kx - fx.ipponFromX) * t,
            fx.ipponFromY + (ky - fx.ipponFromY) * t + 0.8 + 4 * I.SIG_IPPON_ARC_HEIGHT * t * (1 - t),
            fx.ipponFromZ + (kz - fx.ipponFromZ) * t,
          );
          _q.identity();
          _s.setScalar((0.4 + 0.6 * (a / IPPON_ARC_POINTS)) * (1 - u * 0.7));
          _m.compose(_p, _q, _s);
          m.ipponArcs.setMatrixAt(narc++, _m);
        }
        if (nring < m.ipponRings.instanceMatrix.count) {
          _p.set(kx, ky + 0.15, kz);
          _e.set(-Math.PI / 2, 0, 0);
          _q.setFromEuler(_e);
          _s.setScalar(I.SIG_IPPON_RING_RADIUS * (0.3 + 0.7 * u));
          _m.compose(_p, _q, _s);
          m.ipponRings.setMatrixAt(nring++, _m);
        }
      }
    }
    m.sondages.count = np;
    if (np) m.sondages.instanceMatrix.needsUpdate = true;
    m.ldbRings.count = nldb;
    m.strikeSigns.count = nsign;
    m.ballots.count = nballot;
    m.bistrots.count = nbis;
    m.bistrots.visible = nbis > 0;
    if (nbis) m.bistrots.instanceMatrix.needsUpdate = true;
    m.rockets.count = nrk;
    m.rockets.visible = nrk > 0;
    m.halos.count = nhalo;
    m.halos.visible = nhalo > 0;
    if (nrk) m.rockets.instanceMatrix.needsUpdate = true;
    if (nhalo) {
      m.halos.instanceMatrix.needsUpdate = true;
      if (m.halos.instanceColor) m.halos.instanceColor.needsUpdate = true;
    }
    if (nldb) m.ldbRings.instanceMatrix.needsUpdate = true;
    if (nsign) m.strikeSigns.instanceMatrix.needsUpdate = true;
    if (nballot) m.ballots.instanceMatrix.needsUpdate = true;
    m.emtTrails.count = nemt;
    if (nemt) {
      m.emtTrails.instanceMatrix.needsUpdate = true;
      if (m.emtTrails.instanceColor) m.emtTrails.instanceColor.needsUpdate = true;
    }
    m.ipponArcs.count = narc;
    m.ipponRings.count = nring;
    if (narc) m.ipponArcs.instanceMatrix.needsUpdate = true;
    if (nring) m.ipponRings.instanceMatrix.needsUpdate = true;
    m.bubbles.count = nb;
    m.rautes.count = nr;
    m.stars.count = ns;
    m.sirens.count = nsi;
    if (nb) m.bubbles.instanceMatrix.needsUpdate = true;
    if (nr) m.rautes.instanceMatrix.needsUpdate = true;
    if (ns) m.stars.instanceMatrix.needsUpdate = true;
    if (nsi) m.sirens.instanceMatrix.needsUpdate = true;

    // Leurres (hologramme rouge translucide)
    let nh = 0;
    for (const d of this.decoys) {
      if (!d.active) continue;
      const o = this.racerById(d.ownerId);
      const yaw = o ? o.kart.yaw : 0;
      const vx = o ? o.kart.velocity.x * back : 0;
      const vz = o ? o.kart.velocity.z * back : 0;
      _p.set(d.x - vx, d.y + Math.sin(time * 7) * 0.08, d.z - vz);
      _e.set(0, yaw, 0);
      _q.setFromEuler(_e);
      _s.setScalar(Math.sin(time * 25) > 0.8 ? 0.97 : 1);
      _m.compose(_p, _q, _s);
      m.decoys.setMatrixAt(nh, _m);
      m.decoys.setColorAt(nh, _c.setHex(0xff4d6d));
      nh++;
    }
    m.decoys.count = nh;
    if (nh) {
      m.decoys.instanceMatrix.needsUpdate = true;
      if (m.decoys.instanceColor) m.decoys.instanceColor.needsUpdate = true;
    }
  }

  syncTruce(index: number, held: boolean): void {
    this.powers.hostTruce[index] = held;
  }

  syncSuitcase(index: number, code: number, sure: boolean, remaining: number, total: number, late: number): void {
    this.suitcase.sync(index, code, sure, remaining, total, late);
  }

  predictSuitcase(index: number): void {
    this.suitcase.predict(index);
  }

  dropBarrier(racerId: number): void {
    for (const t of this.traps) if (t.kind === 'douane' && t.ownerId === racerId) t.active = false;
  }

  takeOver(traps: readonly { kind: string; owner: number; x: number; z: number }[]): void {
    this.mirrored = false;
    this.powers.hostTruce.fill(false);
    this.suitcase.takeOver();
    for (const r of this.ctx.racers) {
      const fx = this.fx[this.ctx.racers.indexOf(r)];
      // Un appui déjà tenu ne lance rien à la reprise ; un bouclier garde la moitié de sa durée, l'instantané ne dit que sa présence.
      fx.prevUse = fx.prevSig = true;
      if (r.shieldTime > 0) r.shieldTime = I.SHIELD_TIME / 2;
    }
    for (const t of traps) {
      if (t.kind === 'tract') this.spawnTract(t.owner, t.x, t.z);
      else if (t.kind === 'other') this.spawnPromesse(t.owner, t.x, t.z);
    }
  }

  applyRemote(e: GameEvent, age: number): void {
    if (e.power === 'coupEtat') this.coup.mirror(e, Math.max(0, age));
    else if (e.power === 'revolution' && e.type === 'itemUse') this.revolution.celebrate(this.ctx.racers.findIndex((r) => r.id === e.racerId), age);
    else {
      if (e.type !== 'itemUse') this.mirrorSignature(e, age);
      this.powers.applyRemote(e, age);
    }
  }

  dispose(): void {
    this.powers.dispose();
    this.suitcase.dispose();
    this.revolution.dispose();
    this.coup.dispose();
    this.fusion.dispose();
    unpublishHazards(this.ctx.track, this.hazards);
    this.meshes.dispose();
  }
}

/**
 * Crée le système d'objets pour une course. `opts.seed` rend la roulette reproductible (tests).
 * Les visuels sont ajoutés à `ctx.scene` (fonctionne aussi en Node sans renderer).
 */
export function createItemSystem(ctx: RaceContext, opts: { seed?: number } = {}): ItemSystemApi {
  return new ItemSystem(ctx, opts.seed ?? 0x5eed);
}
