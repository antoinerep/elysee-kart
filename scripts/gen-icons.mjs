#!/usr/bin/env node
/**
 * Génère les icônes PWA d'Élysée Kart en PNG, de façon 100 % procédurale (aucune dépendance) :
 * fond tricolore bleu/blanc/rouge, médaillon jaune avec un drapeau à damier et un « kart » stylisé.
 * Usage : node scripts/gen-icons.mjs  → public/icons/icon-{180,192,512}.png + icon-maskable-512.png
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const BLUE = [0, 85, 164], WHITE = [255, 255, 255], RED = [239, 65, 53], YELLOW = [255, 210, 63], INK = [16, 19, 42];

/** Couleur au point (u, v) ∈ [0,1]² ; `pad` = marge de sécurité (icône maskable). */
function shade(u, v, pad) {
  const band = u < 1 / 3 ? BLUE : u < 2 / 3 ? WHITE : RED;
  const cx = u - 0.5, cy = v - 0.5;
  const r = Math.hypot(cx, cy);
  const R = 0.36 * (1 - pad);
  if (r > R + 0.025 * (1 - pad)) return band;
  if (r > R) return INK;
  // médaillon : damier dans la moitié haute, kart dans la moitié basse
  const s = (1 - pad);
  const x = cx / s, y = cy / s;
  if (y < -0.02) {
    const n = Math.floor((x + 1) / 0.075) + Math.floor((y + 1) / 0.075);
    return n % 2 ? INK : WHITE;
  }
  // kart : carrosserie arrondie + 2 roues
  const body = Math.abs(x) < 0.2 && y > 0.05 && y < 0.14;
  const cockpit = Math.hypot(x, y - 0.05) < 0.09 && y < 0.07;
  const wheel = Math.hypot(Math.abs(x) - 0.14, y - 0.17) < 0.055;
  if (wheel) return INK;
  if (body) return RED;
  if (cockpit) return BLUE;
  return YELLOW;
}

function render(size, pad) {
  const buf = Buffer.alloc(size * size * 4);
  const SS = 3; // sur-échantillonnage (anticrénelage)
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, pad);
          r += c[0]; g += c[1]; b += c[2];
        }
      const i = (py * size + px) * 4;
      const n = SS * SS;
      buf[i] = Math.round(r / n); buf[i + 1] = Math.round(g / n); buf[i + 2] = Math.round(b / n); buf[i + 3] = 255;
    }
  return png(size, size, buf);
}

mkdirSync(OUT, { recursive: true });
for (const [name, size, pad] of [['icon-180.png', 180, 0], ['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 0.2]]) {
  writeFileSync(join(OUT, name), render(size, pad));
  console.log('écrit', join('public/icons', name));
}
