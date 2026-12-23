// Generates the procedural placeholder lens textures for the Phase 1 lens PoC.
// Pure Node (no native image libraries): renders 512x512 RGBA textures and
// encodes them as PNG with zlib. Run from the repository root:
//   node frontend/tools/lens-poc/gen-lens-textures.mjs
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', '..', 'src', 'assets', 'lens-poc', 'lenses');
const SIZE = 512;

const PRESETS = [
  { id: 'emerald', inner: [86, 182, 128], outer: [8, 92, 66], seed: 11 },
  { id: 'honey', inner: [214, 158, 86], outer: [104, 58, 22], seed: 23 },
  { id: 'ocean', inner: [84, 152, 214], outer: [12, 58, 112], seed: 37 },
  { id: 'smoke', inner: [168, 176, 184], outer: [66, 74, 82], seed: 41 },
  { id: 'hazel', inner: [186, 158, 76], outer: [78, 84, 34], seed: 53 }
];

// Models transcribed from the Rainbow 2020 catalog (must match lens-catalog.ts ids / swatches).
// The texture colours are derived from each model's swatch: lighter warm centre, deeper limbus.
const CATALOG = [
  { id: 'mr-mr', hex: '#7f8b96' },
  { id: 'sole-hazel-3t', hex: '#8b7a47' },
  { id: 'sole-hazel-2t', hex: '#9c8752' },
  { id: 'sandy-gray', hex: '#9aa3ab' },
  { id: 'sandy-brown', hex: '#7d5f40' },
  { id: 'sole-ivory-3t', hex: '#a8a797' },
  { id: 'sole-ivory-1t', hex: '#b4b1a5' },
  { id: 'vega-gray', hex: '#8b968f' },
  { id: 'vega-blue', hex: '#5f88b0' },
  { id: 'vega-brown', hex: '#7d6147' },
  { id: 'crystal-b', hex: '#8fa7bd' },
  { id: 'white-gray-3t', hex: '#a8b1b6' },
  { id: 'white-gray-2t', hex: '#9baab6' },
  { id: 'sole-brown-3t', hex: '#7b5c3d' },
  { id: 'sole-brown-2t', hex: '#70583f' },
  { id: 'sole-blue-3t', hex: '#607fa4' },
  { id: 'sole-blue-1t', hex: '#6f90b3' },
  { id: 'sole-blue-2t', hex: '#506e94' },
  { id: 'sole-ivory-2t', hex: '#aaa99c' },
  { id: 'sole-green-3t', hex: '#708b81' },
  { id: 'fuzzy-olive', hex: '#6f6b3f' },
  { id: 'fuzzy-green', hex: '#6f8a7f' },
  { id: 'fuzzy-brown', hex: '#8a7458' },
  { id: 'fuzzy-gray', hex: '#7f8a84' }
];
const CATALOG_SIZE = 256;

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function catalogEntry(entry, index) {
  const base = hexRgb(entry.hex);
  return {
    id: entry.id,
    inner: mix(base, [246, 234, 208], 0.34),
    outer: mix(base, [22, 18, 14], 0.56),
    seed: 100 + index * 13,
    size: CATALOG_SIZE
  };
}

// ---------- tiny PNG encoder ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- deterministic value noise ----------
function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function vnoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x, y, seed, octaves = 3) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = x;
  let fy = y;
  for (let o = 0; o < octaves; o++) {
    sum += vnoise(fx, fy, seed + o * 17) * amp;
    norm += amp;
    fx *= 2.03;
    fy *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function renderLens({ inner, outer, seed, size = SIZE }) {
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = ((px + 0.5) / size) * 2 - 1;
      const y = ((py + 0.5) / size) * 2 - 1;
      const rho = Math.hypot(x, y);
      const idx = (py * size + px) * 4;
      if (rho > 1.0) {
        rgba[idx + 3] = 0;
        continue;
      }

      // Radial colour ramp: brighter, warmer centre; deeper colour toward the limbus.
      const radialT = smoothstep(0.18, 0.98, rho);
      let r = lerp(inner[0], outer[0], radialT);
      let g = lerp(inner[1], outer[1], radialT);
      let b = lerp(inner[2], outer[2], radialT);

      // Collarette: a slightly lighter ring around the pupil zone (typical of coloured lenses).
      const collarette = Math.exp(-Math.pow((rho - 0.48) / 0.1, 2)) * 0.1;
      r *= 1 + collarette;
      g *= 1 + collarette;
      b *= 1 + collarette;

      // Reticular fibres and radial striations (deterministic noise fields).
      const coarse = fbm(x * 5.2, y * 5.2, seed);
      const fibres = fbm(x * 19 + 40, y * 19 - 13, seed + 5);
      const micro = vnoise(x * 46 - 7, y * 46 + 21, seed + 9);
      // Radial streaks: stretch noise along the radius via polar coordinates
      // sampled on a periodic grid in Cartesian space to avoid a seam at +/-PI.
      const angleWarp = fbm(x * 3.1, y * 3.1, seed + 31);
      const streak = vnoise(angleWarp * 14 + x * 2.5, (x * x + y * y) * 7.5 + seed, seed + 13);

      const fibreMask = smoothstep(0.52, 0.78, fibres) * (1 - smoothstep(0.86, 0.99, rho));
      const streakMask = smoothstep(0.48, 0.8, streak) * 0.45;
      const shade = 1 + (coarse - 0.5) * 0.34 + (fibreMask - 0.25) * 0.36 + (streakMask - 0.12) * 0.4 + (micro - 0.5) * 0.1;
      r *= shade;
      g *= shade;
      b *= shade;

      // Subtle darkening toward the outer edge (the explicit limbal ring is added by the renderer).
      const edgeDark = 1 - 0.34 * smoothstep(0.84, 1.0, rho);
      r *= edgeDark;
      g *= edgeDark;
      b *= edgeDark;

      // Print density (alpha): dense pigmented print with organic variation, soft outer fade.
      const density = 0.84 + (coarse - 0.5) * 0.16 + (fibreMask - 0.2) * 0.12;
      const outerFade = 1 - smoothstep(0.93, 1.0, rho);
      const alpha = Math.min(1, Math.max(0, density)) * outerFade;

      rgba[idx] = Math.max(0, Math.min(255, Math.round(r)));
      rgba[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      rgba[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      rgba[idx + 3] = Math.max(0, Math.min(255, Math.round(alpha * 255)));
    }
  }
  return encodePng(size, size, rgba);
}

mkdirSync(outDir, { recursive: true });
for (const preset of PRESETS) {
  const png = renderLens(preset);
  const file = join(outDir, `${preset.id}.png`);
  writeFileSync(file, png);
  console.log(`${preset.id}.png  ${png.length} bytes`);
}
for (let i = 0; i < CATALOG.length; i++) {
  const entry = catalogEntry(CATALOG[i], i);
  const png = renderLens(entry);
  const file = join(outDir, `${entry.id}.png`);
  writeFileSync(file, png);
  console.log(`${entry.id}.png  ${png.length} bytes`);
}
