/**
 * Minimap (M4.3, anticipée en v0.2.2) : canvas 2D en bas à gauche, « nord en haut », zoom automatique.
 * - Fond pré-rendu UNE fois par circuit (canvas hors écran mis en cache) : bas-côtés + route (largeur
 *   proportionnelle), ligne d'arrivée en damier, tremplins (triangles orange), pads de boost (cyan),
 *   boîtes à objets (points jaunes).
 * - Raccourcis déjà découverts (`track.shortcuts`, `track.touchShortcuts` appelé chaque frame pour les joueurs
 *   locaux) : pointillés dorés sur un calque mis en cache, persistés par circuit (localStorage
 *   `elysee-kart.shortcuts`).
 * - Karts = médaillons ronds avec le visage du pilote (src/ui/minimapPortraits.ts, pré-rendus une fois),
 *   bordure couleur du parti ; joueurs locaux plus grands, liseré épais + chevron de cap, dessinés au-dessus.
 *   Grimace (« aïe ») brève quand un kart est touché.
 * - Redessin limité à 30 Hz ; aucune allocation par frame (médaillons et couleurs pré-calculés au `bind`).
 * Touche N : afficher/masquer (persisté dans localStorage).
 */
import type * as THREE from 'three';
import type { TeamId, TrackData } from '../core/types';
import { otherTeam } from '../core/teams';
import type { RaceManager } from '../core/RaceManager';
import { boundsOf, computeMinimapProjection, mapX, mapY, type MinimapProjection } from './minimapProjection';
import { TEAM_COLORS } from '../physics/tuning';
import { MEDAL_HALO, MEDAL_SIZE, MEDAL_SIZE_PLAYER, medallion } from './minimapPortraits';
import { getA11yPrefs, PLAYER_PALETTES } from './a11yPrefs';

/** Taille CSS de la minimap (px). */
export const MINIMAP_SIZE = 180;
const PAD = 12;
/** Préférence N du solo (et en ligne à 1 joueur). */
export const MINIMAP_STORAGE_KEY = 'elysee-kart.minimap';
/**
 * Préférence N de l'écran partagé (2 joueurs sur un poste, hors ligne ou en ligne) — clé distincte : un N pressé
 * en solo (ou avec l'ancienne minimap de l'écran partagé, peu visible) ne masque plus la minimap à 2 (retour PO).
 */
export const MINIMAP_SPLIT_STORAGE_KEY = 'elysee-kart.minimap.split';
/** Raccourcis découverts : `{ [circuit]: string[] (noms) }`. */
export const SHORTCUTS_STORAGE_KEY = 'elysee-kart.shortcuts';
/** Cadence maximale de redessin (Hz). */
export const MINIMAP_HZ = 30;
const MIN_INTERVAL_MS = 1000 / MINIMAP_HZ - 0.5;
/** Durée de la grimace après un coup (ms). */
const OUCH_MS = 900;
/** Liseré des joueurs locaux : solo blanc ; écran partagé J1 jaune, J2 cyan (comme les étiquettes J1/J2). */
const HALO_SOLO = '#ffffff';
const HALO_DUO = ['#ffd23f', '#3fd1ff'];

/** Vue en lecture seule des dangers (fournie par src/items si présent). */
export interface MinimapHazards {
  readonly traps: readonly { active: boolean; x: number; z: number }[];
  readonly projectiles: readonly { active: boolean; x: number; z: number }[];
  /** Index = kart : fusée ou étoile en cours. */
  readonly blasts?: readonly { kind: 'none' | 'fusee' | 'etoile' | 'cage' }[];
}
export type HazardLookup = (track: TrackData) => MinimapHazards | undefined;

interface TrackLayer {
  canvas: HTMLCanvasElement;
  proj: MinimapProjection;
}

function loadPref(key: string): boolean {
  try {
    return globalThis.localStorage?.getItem(key) !== '0';
  } catch {
    return true;
  }
}

function loadShortcuts(): Record<string, string[]> {
  try {
    const raw = globalThis.localStorage?.getItem(SHORTCUTS_STORAGE_KEY);
    if (!raw) return {};
    const d = JSON.parse(raw) as unknown;
    if (!d || typeof d !== 'object' || Array.isArray(d)) return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(d as Record<string, unknown>)) if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string');
    return out;
  } catch {
    return {};
  }
}

/** Options de `bind`. */
export interface MinimapBindOptions {
  /** Id du circuit (clé de persistance des raccourcis) ; défaut `track.name`. */
  trackId?: string;
  /** Humains LOCAUX (ids 0..n-1) mis en évidence ; défaut 1. */
  localHumans?: number;
}

export class Minimap {
  readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D | null;
  private readonly root: HTMLElement;
  private readonly dpr: number;
  private readonly px: number;
  private readonly layers = new Map<TrackData, TrackLayer>();
  private layer: TrackLayer | null = null;
  private track: TrackData | null = null;
  /** Préférences N : solo / écran partagé ; `split` choisit celle qui s'applique. */
  private enabledSolo = loadPref(MINIMAP_STORAGE_KEY);
  private enabledSplit = loadPref(MINIMAP_SPLIT_STORAGE_KEY);
  private split = false;
  private get enabled(): boolean {
    return this.split ? this.enabledSplit : this.enabledSolo;
  }
  /** Médaillons pré-rendus par kart : visage neutre / grimace (null sans DOM). */
  private medals: (HTMLCanvasElement | null)[] = [];
  private medalsOuch: (HTMLCanvasElement | null)[] = [];
  /** Côté CSS (px) du médaillon de chaque kart. */
  private medalSide: number[] = [];
  /** Fin de la grimace (ms, horloge `performance.now`) par kart. */
  private ouchUntil: number[] = [];
  /** Dernier redessin (ms) ; −∞ = forcer. */
  private lastDraw = -Infinity;
  /** Nombre de redessins effectifs (tests / debug). */
  drawCount = 0;
  /** Raccourcis : clé de persistance, état découvert, calque en pointillés dorés. */
  private shortcutKey = '';
  private discovered: boolean[] = [];
  private shortcutLayer: HTMLCanvasElement | null = null;
  private shortcutStore: Record<string, string[]> = loadShortcuts();
  private raceActive = false;
  /** Coût moyen lissé d'une frame de dessin (ms). */
  lastMs = 0;
  hazards: HazardLookup | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    this.px = Math.round(MINIMAP_SIZE * this.dpr);
    const c = document.createElement('canvas');
    c.className = 'hud-minimap hidden';
    c.width = this.px;
    c.height = this.px;
    c.style.width = `${MINIMAP_SIZE}px`;
    c.style.height = `${MINIMAP_SIZE}px`;
    root.appendChild(c);
    this.canvas = c;
    this.g = c.getContext('2d');
    this.applyVisibility();
  }

  /** Affichée (course en cours + préférence active) ? */
  get visible(): boolean {
    return this.raceActive && this.enabled;
  }
  get preference(): boolean {
    return this.enabled;
  }

  /** Course du joueur en cours (masquée dans les menus / démo). */
  setRaceActive(v: boolean): void {
    this.raceActive = v;
    this.applyVisibility();
  }

  /** Écran partagé actif (2 joueurs sur ce poste) : la préférence N de l'écran partagé s'applique. */
  setSplit(v: boolean): void {
    if (v === this.split) return;
    this.split = v;
    this.applyVisibility();
  }
  get isSplit(): boolean {
    return this.split;
  }

  toggle(): void {
    const on = !this.enabled;
    if (this.split) this.enabledSplit = on;
    else this.enabledSolo = on;
    try {
      globalThis.localStorage?.setItem(this.split ? MINIMAP_SPLIT_STORAGE_KEY : MINIMAP_STORAGE_KEY, on ? '1' : '0');
    } catch {
      /* stockage indisponible : préférence non persistée */
    }
    this.applyVisibility();
  }

  private applyVisibility(): void {
    const v = this.visible;
    this.canvas.classList.toggle('hidden', !v);
    this.root.classList.toggle('minimap-on', v);
  }

  /** Circuit libéré : son fond aussi. */
  forget(track: TrackData): void {
    this.layers.delete(track);
  }

  /** Associe une course : circuit (fond mis en cache), médaillons des pilotes, raccourcis découverts. */
  bind(race: RaceManager, track: TrackData, opts: MinimapBindOptions = {}): void {
    this.track = track;
    let layer = this.layers.get(track);
    if (!layer) {
      layer = this.buildLayer(track);
      this.layers.set(track, layer);
    }
    this.layer = layer;
    const total = race.racers.length;
    this.humans = Math.max(1, Math.min(total, opts.localHumans ?? 1));
    const duo = this.humans > 1;
    this.medals = [];
    this.medalsOuch = [];
    this.medalSide = [];
    this.ouchUntil = [];
    this.spares = [];
    for (let i = 0; i < total; i++) {
      const ch = race.racers[i].character;
      const local = i < this.humans;
      const team = race.racers[i].team; // Coalitions : halo et puce du camp
      const d = local ? MEDAL_SIZE_PLAYER : MEDAL_SIZE;
      // Humains distants (en ligne) : halo à leur couleur joueur ; bots : sans halo.
      const halo = local ? (duo ? HALO_DUO[i % 2] : HALO_SOLO) : team ? TEAM_COLORS[team] : (race.racers[i].displayColor ?? null);
      const m = medallion(ch, 'neutral', d, this.dpr, halo, team);
      this.medals.push(m);
      this.medalsOuch.push(medallion(ch, 'ouch', d, this.dpr, halo, team) ?? m);
      this.medalSide.push(m && !team ? m.width / this.dpr : team ? d + MEDAL_HALO * 2 : d);
      this.ouchUntil.push(0);
      if (team) {
        // Veste Retournée : l'autre version est peinte dès maintenant, pas en pleine course.
        const o = otherTeam(team);
        medallion(ch, 'neutral', d, this.dpr, this.teamHalo(i, o), o);
        medallion(ch, 'ouch', d, this.dpr, this.teamHalo(i, o), o);
      }
      const next = race.racers[i].relais?.drivers[1];
      if (next) {
        const medal = medallion(next, 'neutral', d, this.dpr, halo);
        this.spares.push({ medal, ouch: medallion(next, 'ouch', d, this.dpr, halo) ?? medal });
      }
    }
    // Raccourcis découverts (persistés par circuit)
    this.shortcutKey = opts.trackId ?? track.name;
    const names = this.shortcutStore[this.shortcutKey] ?? [];
    const list = track.shortcuts ?? [];
    this.discovered = list.map((s) => names.includes(s.name));
    this.rebuildShortcutLayer();
    this.lastDraw = -Infinity;
  }

  /** Coalitions : médaillons du kart `i` aux couleurs de son camp actuel (déjà peints au chargement pour les deux camps). */
  setTeam(race: RaceManager, i: number): void {
    const r = race.racers[i];
    if (!r.team || !this.medals[i]) return;
    const local = i < this.humans;
    const halo = this.teamHalo(i, r.team);
    const d = local ? MEDAL_SIZE_PLAYER : MEDAL_SIZE;
    this.medals[i] = medallion(r.character, 'neutral', d, this.dpr, halo, r.team);
    this.medalsOuch[i] = medallion(r.character, 'ouch', d, this.dpr, halo, r.team) ?? this.medals[i];
    this.lastDraw = -Infinity;
  }

  /** Halo en Coalitions : couleur du joueur sur ce poste, sinon celle du camp. */
  private teamHalo(i: number, team: TeamId): string {
    return i < this.humans ? (this.humans > 1 ? HALO_DUO[i % 2] : HALO_SOLO) : TEAM_COLORS[team];
  }

  /** Relais : médaillons du pilote en réserve de chaque kart, prêts d'avance. */
  private spares: { medal: HTMLCanvasElement | null; ouch: HTMLCanvasElement | null }[] = [];

  /** Relais : le kart `i` change de pilote. */
  swapDriver(i: number): void {
    const s = this.spares[i];
    if (!s) return;
    const { medal, ouch } = s;
    s.medal = this.medals[i];
    s.ouch = this.medalsOuch[i];
    this.medals[i] = medal;
    this.medalsOuch[i] = ouch;
    this.ouchUntil[i] = 0;
    this.lastDraw = -Infinity;
  }

  /** Humains locaux (ids 0..n-1) mis en évidence (écran partagé : J1 + J2). */
  private humans = 1;

  /** Grimace brève du médaillon du kart `id` (touché par un objet). */
  flashHit(id: number, nowMs = performance.now()): void {
    if (id >= 0 && id < this.ouchUntil.length) {
      this.ouchUntil[id] = nowMs + OUCH_MS;
      this.lastDraw = -Infinity;
    }
  }

  /** Noms des raccourcis découverts sur le circuit courant. */
  get discoveredShortcuts(): string[] {
    const list = this.track?.shortcuts ?? [];
    return list.filter((_, i) => this.discovered[i]).map((s) => s.name);
  }

  /** Marque le raccourci `idx` du circuit courant comme découvert (persisté). */
  markShortcut(idx: number): void {
    const list = this.track?.shortcuts;
    if (!list || idx < 0 || idx >= list.length || this.discovered[idx]) return;
    this.discovered[idx] = true;
    const names = this.shortcutStore[this.shortcutKey] ?? [];
    if (!names.includes(list[idx].name)) names.push(list[idx].name);
    this.shortcutStore[this.shortcutKey] = names;
    try {
      globalThis.localStorage?.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(this.shortcutStore));
    } catch {
      /* stockage indisponible / plein : découverte gardée pour la session */
    }
    this.rebuildShortcutLayer();
    this.lastDraw = -Infinity;
  }

  /** Appelé chaque frame en course : `track.touchShortcuts` pour chaque joueur local (tracts dorés + découverte). */
  touchShortcuts(positions: readonly THREE.Vector3[]): void {
    const tr = this.track;
    if (!tr || !tr.touchShortcuts) return;
    const n = Math.min(this.humans, positions.length);
    for (let h = 0; h < n; h++) {
      const idx = tr.touchShortcuts(positions[h]);
      if (idx >= 0 && !this.discovered[idx]) this.markShortcut(idx);
    }
  }

  /** Calque des raccourcis découverts (pointillés dorés), reconstruit seulement à une découverte. */
  private rebuildShortcutLayer(): void {
    const list = this.track?.shortcuts ?? [];
    const layer = this.layer;
    if (!layer || !this.discovered.some(Boolean)) {
      this.shortcutLayer = null;
      return;
    }
    const c = document.createElement('canvas');
    c.width = this.px;
    c.height = this.px;
    const g = c.getContext('2d');
    if (!g) {
      this.shortcutLayer = null;
      return;
    }
    const proj = layer.proj;
    const d = this.dpr;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (let i = 0; i < list.length; i++) {
      if (!this.discovered[i]) continue;
      const path = list[i].path;
      if (path.length < 2) continue;
      g.beginPath();
      for (let k = 0; k < path.length; k++) {
        const x = mapX(proj, path[k].x);
        const y = mapY(proj, path[k].z);
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.setLineDash([]);
      g.strokeStyle = 'rgba(60,40,0,0.7)';
      g.lineWidth = 3.5 * d;
      g.stroke();
      g.setLineDash([3 * d, 2.5 * d]);
      g.strokeStyle = '#ffcc33';
      g.lineWidth = 2 * d;
      g.stroke();
    }
    this.shortcutLayer = c;
  }
  /** Caps des humains supplémentaires (index 0 = J2), renseignés par le Game avant `update`. */
  readonly extraYaws: number[] = [0];

  /** Projection courante (tests / debug). */
  get projection(): MinimapProjection | null {
    return this.layer?.proj ?? null;
  }

  private buildLayer(track: TrackData): TrackLayer {
    const curve = track.centerline;
    const n = Math.max(150, Math.min(600, Math.round(track.length / 3)));
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < n; i++) pts.push(curve.getPointAt(i / n));
    const margin = track.wallHalfWidth + 2;
    const proj = computeMinimapProjection(boundsOf(pts, margin), this.px, PAD * this.dpr);
    const canvas = document.createElement('canvas');
    canvas.width = this.px;
    canvas.height = this.px;
    const g = canvas.getContext('2d');
    if (!g) return { canvas, proj };
    const s = proj.scale;
    const d = this.dpr;

    const path = (): void => {
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const x = mapX(proj, pts[i].x);
        const y = mapY(proj, pts[i].z);
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
    };
    g.lineJoin = 'round';
    g.lineCap = 'round';
    path();
    g.strokeStyle = 'rgba(0,0,0,0.55)';
    g.lineWidth = Math.max(4 * d, 2 * track.wallHalfWidth * s + 2 * d);
    g.stroke();
    path();
    g.strokeStyle = 'rgba(120,150,110,0.85)';
    g.lineWidth = Math.max(3.5 * d, 2 * track.wallHalfWidth * s);
    g.stroke();
    path();
    g.strokeStyle = '#eef0f5';
    g.lineWidth = Math.max(2.5 * d, 2 * track.roadHalfWidth * s);
    g.stroke();

    // Pads de boost : échantillonnage de la surface en travers de la route (une seule fois par circuit)
    g.fillStyle = '#29d6ff';
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const tan = curve.getTangentAt(u);
      const tl = Math.hypot(tan.x, tan.z) || 1;
      const rx = -tan.z / tl;
      const rz = tan.x / tl;
      for (let k = -1; k <= 1; k++) {
        const off = k * 0.5 * track.roadHalfWidth;
        const hit = track.sampleGround(pts[i].x + rx * off, pts[i].z + rz * off);
        if (hit && hit.surface === 'boost') {
          g.beginPath();
          g.arc(mapX(proj, pts[i].x + rx * off), mapY(proj, pts[i].z + rz * off), 1.8 * d, 0, Math.PI * 2);
          g.fill();
        }
      }
    }

    // Boîtes à objets
    if (track.itemBoxes) {
      g.fillStyle = '#ffd23f';
      for (const b of track.itemBoxes) g.fillRect(mapX(proj, b.x) - 1 * d, mapY(proj, b.z) - 1 * d, 2 * d, 2 * d);
    }

    // Tremplins : triangles orange orientés dans le sens de la course
    g.fillStyle = '#ff8a1f';
    g.strokeStyle = '#3a1d00';
    g.lineWidth = 1 * d;
    for (const r of track.ramps) {
      const x = mapX(proj, r.position.x);
      const y = mapY(proj, r.position.z);
      const fl = Math.hypot(r.forward.x, r.forward.z) || 1;
      const fx = r.forward.x / fl;
      const fy = r.forward.z / fl;
      const a = 5 * d;
      g.beginPath();
      g.moveTo(x + fx * a, y + fy * a);
      g.lineTo(x - fx * a * 0.6 - fy * a * 0.7, y - fy * a * 0.6 + fx * a * 0.7);
      g.lineTo(x - fx * a * 0.6 + fy * a * 0.7, y - fy * a * 0.6 - fx * a * 0.7);
      g.closePath();
      g.fill();
      g.stroke();
    }

    // Ligne d'arrivée (t = 0) : damier noir/blanc perpendiculaire à la piste
    const p0 = curve.getPointAt(0);
    const t0 = curve.getTangentAt(0);
    const tl0 = Math.hypot(t0.x, t0.z) || 1;
    const nx = -t0.z / tl0;
    const ny = t0.x / tl0;
    const half = Math.max(4 * d, track.roadHalfWidth * s + 1 * d);
    const cx = mapX(proj, p0.x);
    const cy = mapY(proj, p0.z);
    g.lineCap = 'butt';
    g.strokeStyle = '#111';
    g.lineWidth = 3.5 * d;
    g.beginPath();
    g.moveTo(cx - nx * half, cy - ny * half);
    g.lineTo(cx + nx * half, cy + ny * half);
    g.stroke();
    g.strokeStyle = '#fff';
    g.lineWidth = 2 * d;
    g.setLineDash([2 * d, 2 * d]);
    g.stroke();
    g.setLineDash([]);
    return { canvas, proj };
  }

  /**
   * Dessin d'une frame (≤ 30 Hz). `positions` = positions interpolées des karts (index 0 = joueur), `playerYaw` = cap
   * du joueur 1 (J2 : `extraYaws[0]`). Appelle aussi `touchShortcuts` pour les joueurs locaux (chaque frame).
   */
  update(positions: readonly THREE.Vector3[], playerYaw: number, nowMs = performance.now()): void {
    this.touchShortcuts(positions);
    const g = this.g;
    const layer = this.layer;
    if (!g || !layer || !this.visible) return;
    if (nowMs - this.lastDraw < MIN_INTERVAL_MS) return;
    this.lastDraw = nowMs;
    this.drawCount++;
    const t0 = performance.now();
    const proj = layer.proj;
    const d = this.dpr;
    g.clearRect(0, 0, this.px, this.px);
    g.drawImage(layer.canvas, 0, 0);
    if (this.shortcutLayer) g.drawImage(this.shortcutLayer, 0, 0);

    // Dangers actifs (pièges, projectiles) si le module d'objets les publie
    const hz = this.hazards && this.track ? this.hazards(this.track) : undefined;
    if (hz) {
      g.fillStyle = '#ff3b3b';
      for (let i = 0; i < hz.traps.length; i++) {
        const t = hz.traps[i];
        if (t.active) g.fillRect(mapX(proj, t.x) - 1.5 * d, mapY(proj, t.z) - 1.5 * d, 3 * d, 3 * d);
      }
      for (let i = 0; i < hz.projectiles.length; i++) {
        const p = hz.projectiles[i];
        if (!p.active) continue;
        g.beginPath();
        g.arc(mapX(proj, p.x), mapY(proj, p.z), 2 * d, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Kart en cage (dôme), en fusée (rouge) ou étoilé (or) : grande étoile sous son médaillon.
    const blasts = hz?.blasts;
    if (blasts) {
      for (let i = 0; i < blasts.length && i < positions.length; i++) {
        const b = blasts[i];
        if (b.kind === 'none') continue;
        const x = mapX(proj, positions[i].x);
        const y = mapY(proj, positions[i].z);
        const R = ((this.medalSide[i] ?? 12) * 0.5 + 7) * d;
        if (b.kind === 'cage') {
          // Cage dorée : dôme à barreaux autour du médaillon.
          g.beginPath();
          g.arc(x, y - R * 0.15, R * 0.95, Math.PI, 0);
          g.lineTo(x + R * 0.95, y + R * 0.85);
          g.lineTo(x - R * 0.95, y + R * 0.85);
          g.closePath();
          g.fillStyle = '#ffc62e';
          g.strokeStyle = '#1a1a1a';
          g.lineWidth = 1.5 * d;
          g.fill();
          g.stroke();
          continue;
        }
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          const r = k % 2 === 0 ? R : R * 0.62;
          if (k === 0) g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
          else g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        g.closePath();
        g.fillStyle = b.kind === 'fusee' ? '#ff4b2b' : '#ffd23f';
        g.strokeStyle = '#1a1a1a';
        g.lineWidth = 1.2 * d;
        g.fill();
        g.stroke();
      }
    }

    // Rivaux (du dernier au premier), puis joueurs locaux (J2 puis J1 : J1 au-dessus de tout).
    const n = Math.min(positions.length, this.medals.length);
    const nh = Math.max(1, Math.min(this.humans, n));
    for (let i = n - 1; i >= nh; i--) this.drawKart(g, proj, positions[i], i, nowMs);
    for (let h = n > 0 ? nh - 1 : -1; h >= 0; h--) {
      const p = positions[h];
      this.drawKart(g, proj, p, h, nowMs);
      // Chevron de cap (avant = (sin yaw, cos yaw) en (x, z) → même sens en (px, py)), juste hors du médaillon.
      const yaw = h === 0 ? playerYaw : (this.extraYaws[h - 1] ?? 0);
      const fx = Math.sin(yaw);
      const fy = Math.cos(yaw);
      const x = mapX(proj, p.x);
      const y = mapY(proj, p.z);
      const r = (this.medalSide[h] * 0.5 + 0.5) * d;
      const a = 5 * d;
      const tipX = x + fx * (r + a);
      const tipY = y + fy * (r + a);
      const bx = x + fx * (r - 0.5 * d);
      const by = y + fy * (r - 0.5 * d);
      g.beginPath();
      g.moveTo(tipX, tipY);
      g.lineTo(bx - fy * a * 0.8, by + fx * a * 0.8);
      g.lineTo(bx + fy * a * 0.8, by - fx * a * 0.8);
      g.closePath();
      const a11y = getA11yPrefs();
      const duoCol = this.humans > 1 ? (a11y.colorBlind !== 'off' ? PLAYER_PALETTES[a11y.colorBlind][h % 2] : HALO_DUO[h % 2]) : HALO_SOLO;
      g.fillStyle = duoCol;
      g.strokeStyle = '#1a1a1a';
      g.lineWidth = 1.2 * d;
      g.fill();
      g.stroke();
      // Accessibilité (mode daltonien, écran partagé) : forme en plus de la couleur — J1 rond, J2 carré.
      if (this.humans > 1 && a11y.colorBlind !== 'off') {
        const rr = r + 2 * d;
        g.beginPath();
        if (h % 2 === 0) g.arc(x, y, rr, 0, Math.PI * 2);
        else g.rect(x - rr, y - rr, rr * 2, rr * 2);
        g.lineWidth = 3 * d;
        g.strokeStyle = '#1a1a1a';
        g.stroke();
        g.lineWidth = 1.6 * d;
        g.strokeStyle = duoCol;
        g.stroke();
      }
    }
    const ms = performance.now() - t0;
    this.lastMs = this.lastMs === 0 ? ms : this.lastMs * 0.9 + ms * 0.1;
  }

  /** Médaillon du kart `i` (grimace si touché récemment), centré sur sa position. */
  private drawKart(g: CanvasRenderingContext2D, proj: MinimapProjection, p: THREE.Vector3, i: number, nowMs: number): void {
    const d = this.dpr;
    const x = mapX(proj, p.x);
    const y = mapY(proj, p.z);
    const img = this.ouchUntil[i] > nowMs ? this.medalsOuch[i] : this.medals[i];
    if (img) {
      g.drawImage(img, x - img.width * 0.5, y - img.height * 0.5);
      return;
    }
    // Repli sans canvas hors écran : pastille couleur
    g.fillStyle = '#888888';
    g.beginPath();
    g.arc(x, y, this.medalSide[i] * 0.5 * d, 0, Math.PI * 2);
    g.fill();
  }
}
