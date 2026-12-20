/**
 * Zone de vision protégée du HUD, densité des messages, préférence de partage d'écran (agent-engine-dev).
 */
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import {
  HUD_MESSAGES_ORDER,
  intersectsProtectedZone,
  nextHudMessages,
  getHudMessages,
  setHudMessages,
  onHudMessagesChange,
  PROTECTED_ZONE,
} from '../../src/ui/hudPrefs';
import { chooseLayout, getSplitPref, nextSplitPref, onSplitPrefChange, setSplitPref, viewportRects } from '../../src/core/SplitScreen';
import { CameraRig } from '../../src/render/CameraRig';
import * as T from '../../src/physics/tuning';

const VIEW = { x: 0, y: 0, w: 1280, h: 720 };

describe('Zone de vision protégée', () => {
  it('tiers central × 20 %–75 % de la hauteur', () => {
    expect(PROTECTED_ZONE.x0).toBeCloseTo(1 / 3);
    expect(PROTECTED_ZONE.x1).toBeCloseTo(2 / 3);
    expect(PROTECTED_ZONE.y0).toBe(0.2);
    expect(PROTECTED_ZONE.y1).toBe(0.75);
  });
  it('détecte les rectangles qui empiètent, ignore les coins et les bandes haute / basse', () => {
    // ancien bandeau d'action (top 196 px, centré, 860 px de large)
    expect(intersectsProtectedZone({ left: 210, top: 196, right: 1070, bottom: 236 }, VIEW)).toBe(true);
    // ancien popup « TOUR 2/3 » à 34 %
    expect(intersectsProtectedZone({ left: 500, top: 245, right: 780, bottom: 305 }, VIEW)).toBe(true);
    // bande haute (popups à 13 %)
    expect(intersectsProtectedZone({ left: 500, top: 94, right: 780, bottom: 140 }, VIEW)).toBe(false);
    // bandeaux en haut à droite, fiche à droite
    expect(intersectsProtectedZone({ left: 870, top: 34, right: 1264, bottom: 100 }, VIEW)).toBe(false);
    expect(intersectsProtectedZone({ left: 1004, top: 216, right: 1264, bottom: 350 }, VIEW)).toBe(false);
    // sous-titre tout en bas
    expect(intersectsProtectedZone({ left: 440, top: 670, right: 840, bottom: 692 }, VIEW)).toBe(false);
    // rectangle vide (élément masqué)
    expect(intersectsProtectedZone({ left: 600, top: 300, right: 600, bottom: 300 }, VIEW)).toBe(false);
  });
  it("s'applique à chaque moitié en écran partagé (gauche/droite : la colonne centrale est libre)", () => {
    const [j1, j2] = viewportRects('vertical', 1280, 720);
    const sub = { left: 450, top: 548, right: 830, bottom: 572 }; // sous-titre centré au-dessus de la minimap
    // y canvas (bas) → y CSS (haut) : même hauteur ici
    expect(intersectsProtectedZone(sub, { x: j1.x, y: 0, w: j1.w, h: j1.h })).toBe(false);
    expect(intersectsProtectedZone(sub, { x: j2.x, y: 0, w: j2.w, h: j2.h })).toBe(false);
  });
});

describe('Densité des messages (Graphismes)', () => {
  it('défaut « compacts », cycle complets → compacts → minimum, abonnement', () => {
    expect(getHudMessages()).toBe('compact');
    expect(HUD_MESSAGES_ORDER).toEqual(['full', 'compact', 'minimum']);
    expect(nextHudMessages('full')).toBe('compact');
    expect(nextHudMessages('compact')).toBe('minimum');
    expect(nextHudMessages('minimum')).toBe('full');
    const seen: string[] = [];
    const off = onHudMessagesChange((m) => seen.push(m));
    setHudMessages('minimum');
    setHudMessages('compact');
    off();
    setHudMessages('full');
    expect(seen).toEqual(['minimum', 'compact']);
    setHudMessages('compact');
  });
});

describe('Préférence de partage d’écran', () => {
  it('auto = selon le ratio ; horizontal / vertical forcés', () => {
    expect(getSplitPref()).toBe('auto');
    expect(chooseLayout(2, 1280, 720, 'auto')).toBe('horizontal');
    expect(chooseLayout(2, 3440, 1440, 'auto')).toBe('vertical');
    expect(chooseLayout(2, 1280, 720, 'vertical')).toBe('vertical');
    expect(chooseLayout(2, 3440, 1440, 'horizontal')).toBe('horizontal');
    expect(chooseLayout(1, 1280, 720, 'vertical')).toBe('none');
  });
  it('cycle et notification', () => {
    expect(nextSplitPref('auto')).toBe('horizontal');
    expect(nextSplitPref('horizontal')).toBe('vertical');
    expect(nextSplitPref('vertical')).toBe('auto');
    const seen: string[] = [];
    const off = onSplitPrefChange((p) => seen.push(p));
    setSplitPref('vertical');
    expect(getSplitPref()).toBe('vertical');
    setSplitPref('auto');
    off();
    expect(seen).toEqual(['vertical', 'auto']);
  });
  it('gauche/droite : viewports côte à côte, FOV vertical élargi pour garder un champ horizontal large (plafonné)', () => {
    const r = viewportRects('vertical', 1280, 720);
    expect(r[0]).toEqual({ x: 0, y: 0, w: 640, h: 720 });
    expect(r[1]).toEqual({ x: 640, y: 0, w: 640, h: 720 });
    const aspect = 640 / 720;
    const fovAfter = (minAspect: number): number => {
      const rig = new CameraRig(aspect);
      rig.fovMinAspect = minAspect;
      const kart = {
        speed: 0, vmax: 30, boostTime: 0, slipstreamActive: false, drifting: false, driftDir: 0, airborne: false, airTime: 0,
        wallHitCount: 0, landingCount: 0, trickFailCount: 0, hitCount: 0, bumpCount: 0,
      };
      const pos = new Vector3();
      for (let i = 0; i < 400; i++) rig.update(1 / 60, kart as never, pos, 0);
      return rig.camera.fov;
    };
    const plain = fovAfter(0);
    const wide = fovAfter(T.SPLIT_V_FOV_REF_ASPECT);
    expect(wide).toBeGreaterThan(plain + 5);
    expect(wide).toBeLessThanOrEqual(T.SPLIT_V_FOV_MAX + 0.01);
    // champ horizontal ≥ celui d'une vue au ratio de référence… dans la limite du plafond
    const hfov = (v: number): number => 2 * Math.atan(Math.tan((v * Math.PI) / 360) * aspect);
    expect(hfov(wide)).toBeGreaterThan(hfov(plain) * 1.2);
  });
});
