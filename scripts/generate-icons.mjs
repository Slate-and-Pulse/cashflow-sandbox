/**
 * Zero-dependency PNG icon generator for Cashflow Sandbox (Slate & Pulse).
 * Draws a crisp Midnight Slate badge with flowing emerald + warm-pulse-orange
 * cashflow ribbons using pure RGBA pixel math and node:zlib deflate.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.join(process.cwd(), 'src', 'web', 'icons');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Precompute CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function blendPixel(buf, idx, r, g, b, a) {
  const alpha = clamp(a, 0, 1);
  const inv = 1 - alpha;
  buf[idx] = Math.round(r * alpha + buf[idx] * inv);
  buf[idx + 1] = Math.round(g * alpha + buf[idx + 1] * inv);
  buf[idx + 2] = Math.round(b * alpha + buf[idx + 2] * inv);
  buf[idx + 3] = Math.round(clamp(alpha + (buf[idx + 3] / 255) * inv, 0, 1) * 255);
}

function roundedRectSdf(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return out + inside - r;
}

function cubicY(t, y0, y1) {
  const s = t * t * (3 - 2 * t);
  return y0 + (y1 - y0) * s;
}

function renderIcon(size, maskable) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 1.4 / size;

  // Content scale slightly smaller on maskable so safe zone (80%) fits comfortably
  const pad = maskable ? 0.16 : 0.08;
  const scale = 1 - pad * 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const idx = (py * size + px) * 4;
      const u = (px + 0.5) / size;
      const v = (py + 0.5) / size;

      // Background midnight slate gradient
      const bgR = Math.round(15 + v * 12);
      const bgG = Math.round(23 + v * 16);
      const bgB = Math.round(42 + v * 20);

      if (maskable) {
        rgba[idx] = bgR;
        rgba[idx + 1] = bgG;
        rgba[idx + 2] = bgB;
        rgba[idx + 3] = 255;
      } else {
        const d = roundedRectSdf(u, v, 0.5, 0.5, 0.48, 0.48, 0.19);
        const mask = 1 - smoothstep(-aa, aa, d);
        if (mask <= 0) continue;
        rgba[idx] = bgR;
        rgba[idx + 1] = bgG;
        rgba[idx + 2] = bgB;
        rgba[idx + 3] = Math.round(mask * 255);

        // Subtle inner border ring
        const borderD = Math.abs(d + 0.014) - 0.008;
        const borderAlpha = (1 - smoothstep(-aa, aa, borderD)) * 0.22 * mask;
        if (borderAlpha > 0) {
          blendPixel(rgba, idx, 148, 163, 184, borderAlpha);
        }
      }

      // Normalized coordinates inside icon artwork box [0..1]
      const x = (u - pad) / scale;
      const y = (v - pad) / scale;

      if (x < -0.05 || x > 1.05 || y < -0.05 || y > 1.05) continue;

      // Three flowing Sankey ribbons from left trunk (x=0.14..0.86)
      if (x >= 0.16 && x <= 0.84) {
        const t = (x - 0.16) / 0.68;

        // Top ribbon: Warm Pulse Orange (Savings / Scenario highlight)
        const yTop = cubicY(t, 0.36, 0.22);
        const wTop = 0.085 - t * 0.01;
        const dTop = Math.abs(y - yTop) - wTop;
        const aTop = 1 - smoothstep(-aa * 1.5, aa * 1.5, dTop);
        if (aTop > 0) {
          const r = Math.round(251 - t * 17);
          const g = Math.round(146 - t * 58);
          const b = Math.round(60 - t * 48);
          blendPixel(rgba, idx, r, g, b, aTop * 0.96);
        }

        // Middle ribbon: Calm Emerald (Monthly Surplus)
        const yMid = cubicY(t, 0.50, 0.52);
        const wMid = 0.088;
        const dMid = Math.abs(y - yMid) - wMid;
        const aMid = 1 - smoothstep(-aa * 1.5, aa * 1.5, dMid);
        if (aMid > 0) {
          blendPixel(rgba, idx, 16, 185, 129, aMid * 0.94);
        }

        // Bottom ribbon: Slate Blue (Core Living)
        const yBot = cubicY(t, 0.64, 0.78);
        const wBot = 0.072;
        const dBot = Math.abs(y - yBot) - wBot;
        const aBot = 1 - smoothstep(-aa * 1.5, aa * 1.5, dBot);
        if (aBot > 0) {
          blendPixel(rgba, idx, 96, 165, 250, aBot * 0.88);
        }
      }

      // Left trunk bar (Net Income)
      const dLeft = roundedRectSdf(x, y, 0.16, 0.50, 0.055, 0.26, 0.03);
      const aLeft = 1 - smoothstep(-aa, aa, dLeft);
      if (aLeft > 0) {
        blendPixel(rgba, idx, 248, 250, 252, aLeft);
      }

      // Right 3 crisp node caps
      const rightNodes = [
        { cy: 0.22, hh: 0.09, color: [251, 146, 60] },
        { cy: 0.52, hh: 0.095, color: [16, 185, 129] },
        { cy: 0.78, hh: 0.08, color: [96, 165, 250] },
      ];
      for (const n of rightNodes) {
        const dn = roundedRectSdf(x, y, 0.84, n.cy, 0.048, n.hh, 0.025);
        const an = 1 - smoothstep(-aa, aa, dn);
        if (an > 0) {
          blendPixel(rgba, idx, n.color[0], n.color[1], n.color[2], an);
        }
      }
    }
  }

  return encodePng(size, size, rgba);
}

const specs = [
  { file: 'favicon-32.png', size: 32, maskable: false },
  { file: 'apple-touch-icon.png', size: 180, maskable: false },
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-512-maskable.png', size: 512, maskable: true },
];

for (const spec of specs) {
  const png = renderIcon(spec.size, spec.maskable);
  fs.writeFileSync(path.join(OUT_DIR, spec.file), png);
}

console.log(`[icons] Generated ${specs.length} PNG icons in src/web/icons/`);
