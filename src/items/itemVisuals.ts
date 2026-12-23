/**
 * Visuels procéduraux low-poly toon des objets (aucun asset externe).
 * Tout ce qui est répété passe par des InstancedMesh (≈ 12 draw calls au total), aucune allocation par frame.
 * Code de lisibilité (DESIGN A8) : piège jaune ■, projectile rouge ◆, boost vert ▲, défense bleu ●, spécial violet ★.
 */
import * as THREE from 'three';
import { createToonMaterial } from '../track/TrackBuilder';
import { t } from '../i18n';

/** Fusionne des géométries (non indexées, position + normal + couleur) en une seule. */
export function mergeColored(parts: Array<{ geo: THREE.BufferGeometry; color: number }>): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (const part of parts) {
    const g = part.geo.index ? part.geo.toNonIndexed() : part.geo;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    c.setHex(part.color);
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(c.r, c.g, c.b);
    }
    if (g !== part.geo) g.dispose();
    part.geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

function tr(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  if (rx || ry || rz) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  geo.translate(x, y, z);
  return geo;
}

/** Cube « ? » : faces aux couleurs vives (bleu-blanc-rouge + jaune, vert, violet). */
export function makeBoxGeometry(size: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(size, size, size).toNonIndexed();
  const faces = [0x1d4fbf, 0xe63946, 0xffffff, 0xffc300, 0x2a9d8f, 0x8e44ad];
  const col = new Float32Array(g.getAttribute('position').count * 3);
  const c = new THREE.Color();
  for (let v = 0; v < col.length / 3; v++) {
    c.setHex(faces[Math.floor(v / 6) % 6]);
    col[v * 3] = c.r;
    col[v * 3 + 1] = c.g;
    col[v * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

/** Point d'interrogation blanc (arc + tige + point). */
export function makeQuestionGeometry(): THREE.BufferGeometry {
  const W = 0xffffff;
  return mergeColored([
    { geo: tr(new THREE.TorusGeometry(0.22, 0.07, 5, 10, Math.PI * 1.4), 0, 0.22, 0, 0, 0, -Math.PI * 0.45), color: W },
    { geo: tr(new THREE.CylinderGeometry(0.07, 0.07, 0.2, 6), 0, -0.1, 0), color: W },
    { geo: tr(new THREE.SphereGeometry(0.08, 6, 4), 0, -0.35, 0), color: W },
  ]);
}

/** Tract Glissant : feuille jaune avec lignes de « texte » illisibles. */
export function makeTractGeometry(): THREE.BufferGeometry {
  const parts = [{ geo: tr(new THREE.BoxGeometry(1.4, 0.05, 1.0), 0, 0.03, 0), color: 0xffd21f }];
  for (let i = 0; i < 3; i++) parts.push({ geo: tr(new THREE.BoxGeometry(0.9 - i * 0.2, 0.02, 0.09), -0.1 + i * 0.1, 0.07, -0.25 + i * 0.25), color: 0x6b5300 });
  return mergeColored(parts);
}

/**
 * Douane ! (Le Pen) — garde-fou §1 : uniquement des OBJETS (poteaux, guérite vide, barrière, panneau), aucune personne.
 * Barrière : bras rayé rouge `#E1000F` / blanc, de x = 0 (pivot) à x = 1 (mis à l'échelle à la longueur réelle).
 */
export function makeDouaneArmGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color: number }> = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    parts.push({ geo: tr(new THREE.BoxGeometry(1 / n, 0.2, 0.14), (i + 0.5) / n, 0, 0), color: i % 2 === 0 ? 0xe1000f : 0xffffff });
  }
  return mergeColored(parts);
}

/** Poteau tricolore (bleu, blanc, rouge) avec embout. */
export function makeDouanePostGeometry(): THREE.BufferGeometry {
  return mergeColored([
    { geo: tr(new THREE.CylinderGeometry(0.13, 0.15, 0.4, 6), 0, 0.2, 0), color: 0x0055a4 },
    { geo: tr(new THREE.CylinderGeometry(0.13, 0.13, 0.4, 6), 0, 0.6, 0), color: 0xffffff },
    { geo: tr(new THREE.CylinderGeometry(0.13, 0.13, 0.4, 6), 0, 1.0, 0), color: 0xe1000f },
    { geo: tr(new THREE.SphereGeometry(0.16, 6, 4), 0, 1.25, 0), color: 0x333333 },
  ]);
}

/** Panneau STOP : centre de l'octogone (repère de la guérite) et taille du bandeau « Contrôle ». */
const STOP_X = -0.45;
const STOP_Y = 1.9;
const STOP_LABEL_W = 0.62;
const STOP_LABEL_H = 0.2;

/**
 * Guérite vide (hors route, côté ancrage) + panneau STOP « Contrôle » octogonal visible des deux côtés.
 * Deux groupes : 0 = pièces à couleurs de sommet ; 1 = bandeau « Contrôle » (2 quads dos à dos, UV 0..1),
 * rendu avec `douaneLabelMaterial()`.
 */
export function makeDouaneBoothGeometry(): THREE.BufferGeometry {
  const body = mergeColored([
    // Guérite : caisse blanche, toit bleu, vitres sombres (vide).
    { geo: tr(new THREE.BoxGeometry(1.1, 1.8, 1.1), -1.3, 0.9, 0), color: 0xf4f4f4 },
    { geo: tr(new THREE.BoxGeometry(1.3, 0.18, 1.3), -1.3, 1.9, 0), color: 0x0055a4 },
    { geo: tr(new THREE.BoxGeometry(1.12, 0.45, 0.9), -1.3, 1.3, 0), color: 0x2b3a4a },
    { geo: tr(new THREE.BoxGeometry(0.9, 0.45, 1.12), -1.3, 1.3, 0), color: 0x2b3a4a },
    { geo: tr(new THREE.BoxGeometry(1.14, 0.12, 1.14), -1.3, 0.25, 0), color: 0xe1000f },
    // Panneau STOP : mât + octogone rouge (le bandeau « Contrôle » est le groupe 1).
    { geo: tr(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 5), STOP_X, 0.85, 0), color: 0x888888 },
    { geo: tr(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 8), STOP_X, STOP_Y, 0, Math.PI / 2, 0, Math.PI / 8), color: 0xe1000f },
  ]);
  const bodyCount = body.getAttribute('position').count;
  const front = tr(new THREE.PlaneGeometry(STOP_LABEL_W, STOP_LABEL_H), STOP_X, STOP_Y, 0.035).toNonIndexed();
  const back = tr(new THREE.PlaneGeometry(STOP_LABEL_W, STOP_LABEL_H), STOP_X, STOP_Y, -0.035, 0, Math.PI, 0).toNonIndexed();
  const labelCount = front.getAttribute('position').count + back.getAttribute('position').count;
  const n = bodyCount + labelCount;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3).fill(1);
  const uv = new Float32Array(n * 2);
  pos.set(body.getAttribute('position').array as Float32Array);
  nor.set(body.getAttribute('normal').array as Float32Array);
  col.set(body.getAttribute('color').array as Float32Array);
  let o = bodyCount;
  for (const q of [front, back]) {
    pos.set(q.getAttribute('position').array as Float32Array, o * 3);
    nor.set(q.getAttribute('normal').array as Float32Array, o * 3);
    uv.set(q.getAttribute('uv').array as Float32Array, o * 2);
    o += q.getAttribute('position').count;
    q.dispose();
  }
  body.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.addGroup(0, bodyCount, 0);
  out.addGroup(bodyCount, labelCount, 1);
  out.computeBoundingSphere();
  return out;
}

let douaneLabelTexture: THREE.CanvasTexture | null | undefined;
/**
 * Texture « CONTRÔLE » (blanc sur rouge STOP), créée une seule fois et partagée.
 * Repli `null` sans DOM/canvas (Node, tests) : le bandeau reste un aplat blanc.
 */
export function getDouaneLabelTexture(): THREE.CanvasTexture | null {
  if (douaneLabelTexture !== undefined) return douaneLabelTexture;
  douaneLabelTexture = null;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#e1000f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(t('prop.control'), canvas.width / 2, canvas.height / 2 + 2, canvas.width - 12);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  douaneLabelTexture = tex;
  return tex;
}

/** Matériau du bandeau « Contrôle » (texture canvas partagée ; aplat blanc en repli). */
export function douaneLabelMaterial(): THREE.MeshBasicMaterial {
  const map = getDouaneLabelTexture();
  return new THREE.MeshBasicMaterial(map ? { map } : { color: 0xffffff });
}

/** Sondage : losange rouge ◆ avec bandeau blanc « graphique ». */
export function makeSondageGeometry(): THREE.BufferGeometry {
  return mergeColored([
    { geo: tr(new THREE.OctahedronGeometry(0.55), 0, 0, 0).scale(1, 1, 1.4), color: 0xe63946 },
    { geo: tr(new THREE.BoxGeometry(0.75, 0.12, 0.12), 0, 0, 0), color: 0xffffff },
  ]);
}

function starShape(outer: number, inner: number, points: number): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

/** Étoile extrudée (Motion de Censure violette, Étoiles d'Europe dorées). */
export function makeStarGeometry(outer: number, depth: number, color: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(starShape(outer, outer * 0.45, 5), { depth, bevelEnabled: false });
  g.translate(0, 0, -depth / 2);
  return mergeColored([{ geo: g, color }]);
}

/**
 * Fusée « Remontada » (nez vers +Z, posée sur le kart, tête du pilote à l'air) : fuselage tricolore, nez rouge,
 * quatre ailerons, hublots, tuyère.
 */
export function makeRocketGeometry(): THREE.BufferGeometry {
  const X = Math.PI / 2;
  const B = 0x0055a4;
  const W = 0xffffff;
  const RED = 0xef4135;
  const y = 0.72;
  const parts = [
    { geo: tr(new THREE.CylinderGeometry(0.86, 0.74, 0.9, 14), 0, y, -1.15, X), color: B },
    { geo: tr(new THREE.CylinderGeometry(0.86, 0.86, 1.1, 14), 0, y, -0.15, X), color: W },
    { geo: tr(new THREE.CylinderGeometry(0.72, 0.86, 0.75, 14), 0, y, 0.775, X), color: RED },
    { geo: tr(new THREE.ConeGeometry(0.72, 1.35, 14), 0, y, 1.825, X), color: RED },
    { geo: tr(new THREE.SphereGeometry(0.13, 8, 6), 0, y, 2.5), color: 0xffd23f },
    { geo: tr(new THREE.CylinderGeometry(0.5, 0.66, 0.35, 12), 0, y, -1.75, X), color: 0x30343f },
  ];
  for (let i = 0; i < 4; i++) {
    // Ailerons en croix de Saint-André (rien au-dessus du pilote).
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const g = tr(new THREE.BoxGeometry(0.1, 0.75, 0.9), 0, 1.05, -1.3);
    g.applyMatrix4(new THREE.Matrix4().makeRotationZ(a));
    g.translate(0, y, 0);
    parts.push({ geo: g, color: i % 2 ? RED : W });
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 2; i++) parts.push({ geo: tr(new THREE.SphereGeometry(0.17, 8, 6), sx * 0.8, y + 0.12, -0.4 + i * 0.5), color: 0x7fd4ff });
  }
  return mergeColored(parts);
}

/** Feu rouge géant (Sifflet de l'Ordre) : boîtier noir, feu rouge allumé, mât. */
export function makeSirenGeometry(): THREE.BufferGeometry {
  return mergeColored([
    { geo: tr(new THREE.BoxGeometry(0.9, 2.2, 0.6), 0, 1.1, 0), color: 0x222222 },
    { geo: tr(new THREE.SphereGeometry(0.33, 8, 6), 0, 1.7, 0.25), color: 0xff2020 },
    { geo: tr(new THREE.SphereGeometry(0.3, 8, 6), 0, 1.0, 0.22), color: 0x553300 },
    { geo: tr(new THREE.SphereGeometry(0.3, 8, 6), 0, 0.35, 0.22), color: 0x113311 },
  ]);
}

/** Silhouette de l'hologramme (Mélenchon). */
export function makeDecoyGeometry(): THREE.BufferGeometry {
  return mergeColored([
    { geo: tr(new THREE.BoxGeometry(1.3, 0.45, 2.1), 0, 0.4, 0), color: 0xffffff },
    { geo: tr(new THREE.BoxGeometry(0.6, 0.7, 0.6), 0, 0.95, -0.2), color: 0xffffff },
    { geo: tr(new THREE.SphereGeometry(0.3, 6, 5), 0, 1.5, -0.2), color: 0xffffff },
  ]);
}

/**
 * Promesse de Campagne : fausse boîte « ? ». Mêmes couleurs que la vraie, mais l'ordre des faces est inversé et
 * le « ? » est à l'envers (¿) : un œil attentif la repère (lisibilité, DESIGN §5.3).
 */
export function makeFakeBoxGeometry(size: number): THREE.BufferGeometry {
  const g = makeBoxGeometry(size);
  g.rotateX(Math.PI);
  return g;
}

export function makeFakeQuestionGeometry(): THREE.BufferGeometry {
  const g = makeQuestionGeometry();
  g.rotateZ(Math.PI);
  return g;
}

/** Langue de Bois : anneau de planches de bois autour du kart (rayon 1, mis à l'échelle). */
export function makeLdbRingGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color: number }> = [
    { geo: tr(new THREE.TorusGeometry(1, 0.07, 4, 18), 0, 0, 0, Math.PI / 2), color: 0x6e4318 },
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push({ geo: tr(new THREE.BoxGeometry(0.42, 0.26, 0.08), Math.sin(a), 0, Math.cos(a), 0, a, 0), color: i % 2 ? 0xc68642 : 0xa0662d });
  }
  return mergeColored(parts);
}

/** Grève Générale : pancarte (manche + panneau blanc bordé de rouge, poing levé stylisé). */
export function makeStrikeSignGeometry(): THREE.BufferGeometry {
  return mergeColored([
    { geo: tr(new THREE.BoxGeometry(0.08, 1.1, 0.08), 0, 0.55, 0), color: 0x8b5a2b },
    { geo: tr(new THREE.BoxGeometry(1.1, 0.7, 0.06), 0, 1.3, 0), color: 0xe1000f },
    { geo: tr(new THREE.BoxGeometry(0.95, 0.55, 0.08), 0, 1.3, 0), color: 0xffffff },
    { geo: tr(new THREE.BoxGeometry(0.22, 0.3, 0.1), 0, 1.33, 0), color: 0xe1000f },
    { geo: tr(new THREE.BoxGeometry(0.1, 0.16, 0.1), 0, 1.13, 0), color: 0xe1000f },
  ]);
}

/** Référendum : urne bleue à fente, bulletin blanc qui dépasse. */
export function makeBallotGeometry(): THREE.BufferGeometry {
  return mergeColored([
    { geo: tr(new THREE.BoxGeometry(0.9, 0.8, 0.7), 0, 0.4, 0), color: 0x2f6fd6 },
    { geo: tr(new THREE.BoxGeometry(0.95, 0.08, 0.75), 0, 0.84, 0), color: 0xffffff },
    { geo: tr(new THREE.BoxGeometry(0.5, 0.4, 0.04), 0, 1.0, 0), color: 0xfff4d6 },
  ]);
}

/** Ardoise « 1 000 bistrots » : centre (repère local de la terrasse) et taille de l'inscription. */
const SLATE_X = 1.7;
const SLATE_Y = 0.95;
const SLATE_Z = -0.35;
const SLATE_W = 0.8;
const SLATE_H = 0.62;

/**
 * Attal — terrasse de bistrot VIDE (clin d'œil « 1 000 bistrots », purement visuel).
 * Repère local : la route est du côté −Z, la façade du côté +Z. Deux tables rondes avec une seule tasse
 * de café, six chaises vides, un store rayé, une ardoise sur chevalet. Aucune boisson alcoolisée.
 * Deux groupes : 0 = pièces à couleurs de sommet ; 1 = inscription de l'ardoise (quad UV 0..1 tourné vers
 * la route), rendue avec `bistrotSlateMaterial()`.
 */
export function makeBistrotGeometry(): THREE.BufferGeometry {
  const parts: Array<{ geo: THREE.BufferGeometry; color: number }> = [
    // Plancher de terrasse + façade (porte, vitrine) + store rayé.
    { geo: tr(new THREE.BoxGeometry(5, 0.08, 3.2), 0, 0.04, 1.1), color: 0xb5835a },
    { geo: tr(new THREE.BoxGeometry(5.2, 2.6, 0.3), 0, 1.3, 2.85), color: 0xf2e6cf },
    { geo: tr(new THREE.BoxGeometry(0.9, 1.9, 0.06), -1.4, 0.95, 2.68), color: 0x2e5e3a },
    { geo: tr(new THREE.BoxGeometry(2.4, 1.1, 0.06), 0.9, 1.25, 2.68), color: 0x9fd3e6 },
  ];
  for (let i = 0; i < 6; i++) {
    // Store : bandes alternées rouge / blanc, inclinées vers la terrasse.
    parts.push({
      geo: tr(new THREE.BoxGeometry(5.2 / 6, 0.05, 1.3), -2.6 + (5.2 / 6) * (i + 0.5), 2.35, 2.15, -0.35, 0, 0),
      color: i % 2 ? 0xffffff : 0xc8102e,
    });
  }
  const tables: Array<[number, number]> = [
    [-1.2, 0.9],
    [0.6, 0.6],
  ];
  for (const [tx, tz] of tables) {
    parts.push({ geo: tr(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 10), tx, 0.75, tz), color: 0xdedede });
    parts.push({ geo: tr(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 5), tx, 0.38, tz), color: 0x333333 });
    parts.push({ geo: tr(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 8), tx, 0.02, tz), color: 0x333333 });
    // Trois chaises vides autour de chaque table.
    for (let c = 0; c < 3; c++) {
      const a = (c / 3) * Math.PI * 2 + 0.4;
      const cx = tx + Math.sin(a) * 0.75;
      const cz = tz + Math.cos(a) * 0.75;
      parts.push({ geo: tr(new THREE.BoxGeometry(0.42, 0.05, 0.42), cx, 0.45, cz, 0, a, 0), color: 0xc8102e });
      parts.push({
        geo: tr(new THREE.BoxGeometry(0.42, 0.45, 0.05), cx + Math.sin(a) * 0.2, 0.68, cz + Math.cos(a) * 0.2, 0, a, 0),
        color: 0xc8102e,
      });
      parts.push({ geo: tr(new THREE.BoxGeometry(0.3, 0.43, 0.3), cx, 0.22, cz, 0, a, 0), color: 0x555555 });
    }
  }
  // Un seul café, sur la première table (soucoupe + tasse).
  parts.push({ geo: tr(new THREE.CylinderGeometry(0.1, 0.1, 0.015, 8), -1.2, 0.785, 0.9), color: 0xffffff });
  parts.push({ geo: tr(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 8), -1.2, 0.83, 0.9), color: 0xffffff });
  parts.push({ geo: tr(new THREE.CylinderGeometry(0.045, 0.045, 0.01, 8), -1.2, 0.87, 0.9), color: 0x4a2c17 });
  // Chevalet de l'ardoise (deux pieds) + cadre bois + fond ardoise (l'inscription est le groupe 1).
  parts.push({ geo: tr(new THREE.BoxGeometry(0.06, 1.3, 0.06), SLATE_X - 0.42, 0.62, SLATE_Z + 0.1, 0.18, 0, 0), color: 0x8b5a2b });
  parts.push({ geo: tr(new THREE.BoxGeometry(0.06, 1.3, 0.06), SLATE_X + 0.42, 0.62, SLATE_Z + 0.1, 0.18, 0, 0), color: 0x8b5a2b });
  parts.push({ geo: tr(new THREE.BoxGeometry(SLATE_W + 0.12, SLATE_H + 0.12, 0.04), SLATE_X, SLATE_Y, SLATE_Z + 0.03), color: 0x8b5a2b });
  const body = mergeColored(parts);
  const bodyCount = body.getAttribute('position').count;
  // Inscription tournée vers la route (−Z).
  const label = tr(new THREE.PlaneGeometry(SLATE_W, SLATE_H), SLATE_X, SLATE_Y, SLATE_Z, 0, Math.PI, 0).toNonIndexed();
  const labelCount = label.getAttribute('position').count;
  const n = bodyCount + labelCount;
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const col = new Float32Array(n * 3).fill(1);
  const uv = new Float32Array(n * 2);
  pos.set(body.getAttribute('position').array as Float32Array);
  nor.set(body.getAttribute('normal').array as Float32Array);
  col.set(body.getAttribute('color').array as Float32Array);
  pos.set(label.getAttribute('position').array as Float32Array, bodyCount * 3);
  nor.set(label.getAttribute('normal').array as Float32Array, bodyCount * 3);
  uv.set(label.getAttribute('uv').array as Float32Array, bodyCount * 2);
  label.dispose();
  body.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.addGroup(0, bodyCount, 0);
  out.addGroup(bodyCount, labelCount, 1);
  out.computeBoundingSphere();
  return out;
}

/** Texte de l'ardoise (blague de jeu, pas une citation). */
export const BISTROT_SLATE_LINES: readonly [string, string, string] = [t('prop.slate1'), t('prop.slate2'), t('prop.slate3')];

let bistrotSlateTexture: THREE.CanvasTexture | null | undefined;
/** Texture de l'ardoise (craie blanche sur ardoise), créée une fois. `null` sans DOM (Node, tests). */
export function getBistrotSlateTexture(): THREE.CanvasTexture | null {
  if (bistrotSlateTexture !== undefined) return bistrotSlateTexture;
  bistrotSlateTexture = null;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#26302b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#f4f1e8';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText(BISTROT_SLATE_LINES[0], canvas.width / 2, 50, canvas.width - 16);
  ctx.font = '500 28px system-ui, sans-serif';
  ctx.fillText(BISTROT_SLATE_LINES[1], canvas.width / 2, 108, canvas.width - 16);
  ctx.fillText(BISTROT_SLATE_LINES[2], canvas.width / 2, 156, canvas.width - 16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  bistrotSlateTexture = tex;
  return tex;
}

/** Matériau de l'inscription de l'ardoise (aplat sombre en repli). */
export function bistrotSlateMaterial(): THREE.MeshBasicMaterial {
  const map = getBistrotSlateTexture();
  return new THREE.MeshBasicMaterial(map ? { map } : { color: 0x26302b });
}

export interface ItemMeshes {
  root: THREE.Group;
  boxes: THREE.InstancedMesh;
  questions: THREE.InstancedMesh;
  tracts: THREE.InstancedMesh;
  /** Douane ! : barrières (1 par poste), guérites + panneaux (1 par poste), poteaux (2 par poste). */
  douaneArms: THREE.InstancedMesh;
  douaneBooths: THREE.InstancedMesh;
  douanePosts: THREE.InstancedMesh;
  /** En même temps : points des traînées rouge (gauche) / bleue (droite), couleur par instance. */
  emtTrails: THREE.InstancedMesh;
  sondages: THREE.InstancedMesh;
  trails: THREE.InstancedMesh;
  censure: THREE.InstancedMesh;
  bubbles: THREE.InstancedMesh;
  rautes: THREE.InstancedMesh;
  stars: THREE.InstancedMesh;
  decoys: THREE.InstancedMesh;
  sirens: THREE.InstancedMesh;
  /** Ippon : points de l'arc de projection (blancs) et anneau d'impact. */
  ipponArcs: THREE.InstancedMesh;
  ipponRings: THREE.InstancedMesh;
  /** v0.7 : Promesse (fausse boîte + « ¿ »), Langue de Bois, pancarte de grève, urne du référendum. */
  fakeBoxes: THREE.InstancedMesh;
  fakeQuestions: THREE.InstancedMesh;
  ldbRings: THREE.InstancedMesh;
  strikeSigns: THREE.InstancedMesh;
  ballots: THREE.InstancedMesh;
  /** Attal : terrasse de bistrot vide (clin d'œil visuel), 1 par pilote au plus. */
  bistrots: THREE.InstancedMesh;
  /** Fusée « Remontada » et halo de l'« Immunité étoilée » (couleur par instance). */
  rockets: THREE.InstancedMesh;
  halos: THREE.InstancedMesh;
  dispose(): void;
}

function inst(geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], count: number, name: string): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count));
  m.name = name;
  m.count = 0;
  m.frustumCulled = false;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return m;
}

/** Crée toutes les meshes des objets (pools dimensionnés une fois). */
export function createItemMeshes(opts: {
  boxCount: number;
  boxSize: number;
  maxTraps: number;
  maxProjectiles: number;
  /** Sondages en orbite (Triple Sondage) en plus des projectiles (défaut 0). */
  orbitSondages?: number;
  trailPoints: number;
  maxRacers: number;
  starsPerRacer: number;
  /** Étoiles en orbite de l'« Immunité étoilée » par kart, en plus (défaut 0). */
  immunityStars?: number;
  maxDecoys: number;
  /** Points de l'arc de projection Ippon par kart (défaut 8). */
  arcPoints?: number;
  /** Points par traînée « En même temps » (défaut 10). */
  emtTrailPoints?: number;
}): ItemMeshes {
  const root = new THREE.Group();
  root.name = 'items';
  const props = createToonMaterial({ vertexColors: true });
  const boxMat = createToonMaterial({ vertexColors: true, transparent: true, opacity: 0.82 });
  const glow = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const trailMat = new THREE.MeshBasicMaterial({ color: 0xff8a80, transparent: true, opacity: 0.7, depthWrite: false });
  const bubbleMat = createToonMaterial({ color: 0x4f8cff, transparent: true, opacity: 0.33, depthWrite: false, side: THREE.DoubleSide });
  const rauteMat = createToonMaterial({ color: 0xffcc33, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
  const decoyMat = createToonMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  const emtMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
  const douaneLabel = douaneLabelMaterial();
  const slateLabel = bistrotSlateMaterial();
  const materials: THREE.Material[] = [props, boxMat, glow, trailMat, bubbleMat, rauteMat, decoyMat, ringMat, emtMat, douaneLabel, slateLabel];

  const boxes = inst(makeBoxGeometry(opts.boxSize), boxMat, opts.boxCount, 'itemBoxes');
  const questions = inst(makeQuestionGeometry(), glow, opts.boxCount, 'itemBoxQuestions');
  const tracts = inst(makeTractGeometry(), props, opts.maxTraps, 'tracts');
  const douaneArms = inst(makeDouaneArmGeometry(), props, opts.maxTraps, 'douaneArms');
  const douaneBooths = inst(makeDouaneBoothGeometry(), [props, douaneLabel], opts.maxTraps, 'douaneBooths');
  const douanePosts = inst(makeDouanePostGeometry(), props, opts.maxTraps * 2, 'douanePosts');
  // + 2 par kart : flamme de la fusée.
  const emtCount = opts.maxRacers * 2 * ((opts.emtTrailPoints ?? 10) + 1);
  const emtTrails = inst(new THREE.IcosahedronGeometry(0.32, 0), emtMat, emtCount, 'emtTrails');
  emtTrails.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, emtCount) * 3), 3);
  const sondages = inst(makeSondageGeometry(), props, opts.maxProjectiles + (opts.orbitSondages ?? 0), 'sondages');
  const trails = inst(new THREE.IcosahedronGeometry(0.28, 0), trailMat, opts.maxProjectiles * opts.trailPoints, 'trails');
  const censure = inst(makeStarGeometry(0.9, 0.35, 0x9b30ff), props, 2, 'censure');
  const bubbles = inst(new THREE.IcosahedronGeometry(1, 2), bubbleMat, opts.maxRacers, 'shields');
  const rautes = inst(new THREE.OctahedronGeometry(1, 0), rauteMat, opts.maxRacers, 'rautes');
  const stars = inst(makeStarGeometry(0.28, 0.1, 0xffd700), props, opts.maxRacers * (opts.starsPerRacer + (opts.immunityStars ?? 0)), 'euStars');
  const decoys = inst(makeDecoyGeometry(), decoyMat, opts.maxDecoys, 'decoys');
  const sirens = inst(makeSirenGeometry(), props, opts.maxRacers, 'sirens');
  const ipponArcs = inst(new THREE.IcosahedronGeometry(0.32, 0), glow, opts.maxRacers * (opts.arcPoints ?? 8), 'ipponArcs');
  const ipponRings = inst(new THREE.RingGeometry(0.75, 1, 24), ringMat, opts.maxRacers, 'ipponRings');
  const fakeBoxes = inst(makeFakeBoxGeometry(opts.boxSize), boxMat, opts.maxTraps, 'promesseBoxes');
  const fakeQuestions = inst(makeFakeQuestionGeometry(), glow, opts.maxTraps, 'promesseQuestions');
  const ldbRings = inst(makeLdbRingGeometry(), props, opts.maxRacers, 'langueDeBois');
  const strikeSigns = inst(makeStrikeSignGeometry(), props, opts.maxRacers, 'greveSigns');
  const ballots = inst(makeBallotGeometry(), props, opts.maxRacers, 'referendumBallots');
  const bistrots = inst(makeBistrotGeometry(), [props, slateLabel], opts.maxRacers, 'attalBistrots');
  const rockets = inst(makeRocketGeometry(), props, opts.maxRacers, 'fusees');
  const haloMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false });
  materials.push(haloMat);
  const halos = inst(new THREE.IcosahedronGeometry(1, 2), haloMat, opts.maxRacers, 'immunites');
  halos.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(opts.maxRacers * 3).fill(1), 3);
  const all = [
    boxes, questions, tracts, douaneArms, douaneBooths, douanePosts, emtTrails, sondages, trails, censure, bubbles, rautes, stars,
    decoys, sirens, ipponArcs, ipponRings, fakeBoxes, fakeQuestions, ldbRings, strikeSigns, ballots, bistrots,
    rockets, halos,
  ];
  for (const m of all) root.add(m);
  // Hologramme : couleur par instance.
  decoys.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, opts.maxDecoys) * 3), 3);

  return {
    root,
    boxes,
    questions,
    tracts,
    douaneArms,
    douaneBooths,
    douanePosts,
    emtTrails,
    sondages,
    trails,
    censure,
    bubbles,
    rautes,
    stars,
    decoys,
    sirens,
    ipponArcs,
    ipponRings,
    fakeBoxes,
    fakeQuestions,
    ldbRings,
    strikeSigns,
    ballots,
    bistrots,
    rockets,
    halos,
    dispose() {
      root.parent?.remove(root);
      for (const m of all) m.geometry.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
