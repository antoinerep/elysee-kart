import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CONTACT_ALPHA, ContactShadows, contactDarkness, contactSpread } from '../../src/render/ContactShadows';
import { KartBatch } from '../../src/render/KartBatch';
import { KartModel, type KartVisualState } from '../../src/render/KartModel';
import { RimToonMaterial, rimColor } from '../../src/render/rimLight';
import { SKY_LIGHT, applySkyLight } from '../../src/render/atmosphere';
import { GraphicsQuality, type GraphicsPreset } from '../../src/render/Quality';
import { Kart } from '../../src/physics/Kart';
import { CHARACTERS } from '../../src/data/characters';
import { createTestTrack } from '../../src/track/testTrack';

const DT = 1 / 60;
const pos = new THREE.Vector3();

/** Un kart de la vraie physique et son modèle, posés sur le circuit d'essai. */
function setup() {
  const track = createTestTrack();
  const kart = new Kart(track);
  const model = new KartModel(CHARACTERS[0]);
  const shadows = new ContactShadows([model]);
  const show = (state: KartVisualState = kart, frames = 1): void => {
    for (let i = 0; i < frames; i++) model.update(state, pos.copy(kart.position), kart.yaw, DT);
    model.root.updateMatrixWorld(true);
    shadows.sync();
  };
  const dark = (): number => shadows.mesh.geometry.getAttribute('aDark').array[0];
  const at = (): THREE.Matrix4 => {
    const m = new THREE.Matrix4();
    shadows.mesh.getMatrixAt(0, m);
    return m;
  };
  kart.step(DT, { throttle: 0, brake: 0, steer: 0, drift: false } as Parameters<Kart['step']>[1]);
  return { kart, model, shadows, show, dark, at };
}

describe('ombre de contact', () => {
  it('pâlit et s’élargit avec la hauteur, puis disparaît', () => {
    expect(contactDarkness(0)).toBe(1);
    expect(contactDarkness(2)).toBeLessThan(contactDarkness(1));
    expect(contactDarkness(20)).toBe(0);
    expect(contactSpread(0)).toBe(1);
    expect(contactSpread(3)).toBeGreaterThan(contactSpread(1));
    expect(contactSpread(100)).toBeLessThan(2);
  });

  it('sous le kart posé ; en l’air, reste au sol trouvé par la physique', () => {
    const { kart, show, dark, at } = setup();
    show();
    expect(dark()).toBeCloseTo(CONTACT_ALPHA, 3);
    const ground = kart.position.y;
    expect(at().elements[13]).toBeCloseTo(ground, 1);
    const wide = new THREE.Vector3().setFromMatrixColumn(at(), 0).length();
    kart.position.y += 3;
    kart.grounded = false;
    show();
    expect(at().elements[13]).toBeCloseTo(ground, 1);
    expect(dark()).toBeLessThan(CONTACT_ALPHA * 0.6);
    expect(dark()).toBeGreaterThan(0.05);
    expect(new THREE.Vector3().setFromMatrixColumn(at(), 0).length()).toBeGreaterThan(wide * 1.3);
  });

  it('épouse la pente du sol', () => {
    const { kart, show, at } = setup();
    kart.groundUp.set(0, Math.cos(0.4), Math.sin(0.4));
    show(kart, 60);
    const m = at();
    const n = new THREE.Vector3().setFromMatrixColumn(m, 0).cross(new THREE.Vector3().setFromMatrixColumn(m, 2)).normalize();
    expect(Math.abs(n.dot(kart.groundUp))).toBeGreaterThan(0.98);
  });

  it('au-dessus du vide ou d’un sol inconnu (en ligne, replay), s’efface au lieu de flotter', () => {
    const { kart, show, dark } = setup();
    show();
    kart.position.y += 1;
    kart.grounded = false;
    kart.groundBelow = NaN;
    show(kart, 30);
    expect(dark()).toBeLessThan(0.01);
  });

  it('suit le kart masqué ou estompé ; rien n’est renvoyé au GPU si rien n’a bougé', () => {
    const { model, shadows, show, dark } = setup();
    show();
    const v = shadows.mesh.instanceMatrix.version;
    const d = (shadows.mesh.geometry.getAttribute('aDark') as THREE.InstancedBufferAttribute).version;
    shadows.sync();
    expect(shadows.mesh.instanceMatrix.version).toBe(v);
    expect((shadows.mesh.geometry.getAttribute('aDark') as THREE.InstancedBufferAttribute).version).toBe(d);
    model.setOpacity(0.5);
    shadows.sync();
    expect(dark()).toBeCloseTo(CONTACT_ALPHA / 2, 3);
    model.root.visible = false;
    shadows.sync();
    expect(dark()).toBe(0);
  });

  it('un seul maillage pour tous les karts du lot, coupé sur demande', () => {
    const models = CHARACTERS.slice(0, 12).map((c) => new KartModel(c));
    const batch = new KartBatch(new THREE.Scene(), models, [], null, true);
    const found = batch.root.children.filter((o) => o.name === 'contact-shadows');
    expect(found).toHaveLength(1);
    batch.setContact(false);
    expect(found[0].visible).toBe(false);
    batch.dispose();
  });
});

describe('liseré des karts', () => {
  it('survit au clonage (lot, kart estompé) et trouve sa place dans le shader de three', () => {
    const m = new RimToonMaterial({ vertexColors: true }).clone();
    expect(m).toBeInstanceOf(RimToonMaterial);
    const shader = { uniforms: {}, fragmentShader: THREE.ShaderLib.toon.fragmentShader } as THREE.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader);
    expect(shader.uniforms.uRim).toBeDefined();
    expect(shader.fragmentShader).toContain('uniform vec3 uRim;');
    expect(shader.fragmentShader).toContain('outgoingLight += uRim');
  });

  it('noir (coupé) sans les finitions ; la nuit de Lyon est relevée, les autres circuits gardent leur lumière', () => {
    const hemi = new THREE.HemisphereLight();
    applySkyLight('paris', undefined, false, hemi);
    expect(rimColor().getHex()).toBe(0);
    expect(hemi.intensity).toBe(1.4);
    applySkyLight('paris', undefined, true, hemi);
    expect(rimColor().r).toBeGreaterThan(0);
    expect(hemi.color.getHex()).toBe(0xdff1ff);
    applySkyLight('lyon:night', undefined, true, hemi);
    expect(hemi.color.getHex()).toBe(SKY_LIGHT['lyon:night'].color);
  });
});

describe('finitions selon la qualité', () => {
  const make = (preset: GraphicsPreset): { q: GraphicsQuality; seen: boolean[] } => {
    const seen: boolean[] = [];
    const renderer = { shadowMap: { enabled: true }, getPixelRatio: () => 1, setPixelRatio: () => undefined, setSize: () => undefined } as unknown as THREE.WebGLRenderer;
    const q = new GraphicsQuality({ renderer, scene: new THREE.Scene(), sun: new THREE.DirectionalLight(), particles: { densityScale: 1 }, onFinish: (on) => seen.push(on) }, preset);
    return { q, seen };
  };

  it('affichées sauf en Basse, en économie de batterie et en mode Fluide allégé', () => {
    expect(make('high').seen.at(-1)).toBe(true);
    expect(make('medium').seen.at(-1)).toBe(true);
    const { q, seen } = make('auto');
    expect(seen.at(-1)).toBe(true);
    q.setPreset('low', false);
    expect(seen.at(-1)).toBe(false);
    q.setPreset('auto', false);
    q.setEco(true, false);
    expect(seen.at(-1)).toBe(false);
    q.setEco(false, false);
    q.setOnline(true);
    expect(q.finish).toBe(q.fluidTier === 0);
    q.dyn.reset(2);
    expect(q.finish).toBe(false);
  });

  it('coupées sur téléphone (profil Mobile, ou niveau imposé par src/mobile)', () => {
    const phone = make('auto');
    phone.q.useMobileProfile();
    expect(phone.seen.at(-1)).toBe(false);
    const { q, seen } = make('high');
    q.externalRatio = 1.5;
    q.setManaged(false);
    expect(seen.at(-1)).toBe(false);
  });
});
