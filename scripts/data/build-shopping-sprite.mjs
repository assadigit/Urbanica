// Build public/sprites/shopping{,@2x}.{json,png}: the brand-logo sprite for
// the affordable-shopping overlay (orchestrator/CONTRACTS-DETAIL.md section 9).
// One icon per chain in config/city.json → shopping.chains, keyed by the
// chain id (the lower-cased chain name, non-alphanumerics as hyphens — the
// stub sprite's convention). Logo files are used unaltered for identification
// only (nominative use; no endorsement implied).
//
// Logos live in assets/shopping-logos/<chainId>.png (20x20 or larger square;
// SVG files need a rasteriser dependency that is not approved yet — REQUEST
// in docs/progress/A-TILES.md — and are skipped with a warning). A chain
// without a usable logo file falls back to a neutral placeholder square in
// the chain's stable slug colour so the layer always resolves its icon; the
// owner supplies real logo files by dropping them into assets/shopping-logos/
// and rerunning this script.
//
// Run: node scripts/data/build-shopping-sprite.mjs [--logos <dir>] [--out <dir>]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { CONFIG, ROOT, log } from "./lib/shared.mjs";

const chains = CONFIG.shopping.chains;
const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i === -1 ? fallback : argv[i + 1];
};
const logosDir = path.resolve(ROOT, arg("--logos", "assets/shopping-logos"));
const outDir = path.resolve(ROOT, arg("--out", "public/sprites"));
const BUDGET_BYTES = 150 * 1024; // contract section 6
const ICON = 20; // icon edge in 1x pixels
const STRIDE = 22; // cell edge (1 px margin at 1x)

export const chainSlug = (chain) => chain.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// ---- PNG encoding (no image dependency; RGBA, filter 0) ------------------------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
};
export const encodePng = (width, height, rgba) => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

/** The minimal PNG reader this script needs: RGBA at any bit depth 8, non-interlaced. */
export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let off = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colourType = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colourType = data[9];
      if (bitDepth !== 8 || (colourType !== 6 && colourType !== 2)) throw new Error(`unsupported PNG (bit depth ${bitDepth}, colour type ${colourType}); supply an 8-bit RGBA or RGB PNG`);
      if (data[12] !== 0) throw new Error("interlaced PNG not supported");
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  const channels = colourType === 6 ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const rgba = Buffer.alloc(width * height * 4);
  const stride = width * channels;
  let p = 0;
  for (let y = 0; y < height; y++, p += 1 + stride) {
    const filter = raw[p];
    const line = raw.subarray(p + 1, p + 1 + stride);
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? line[i - channels] : 0;
      const up = y > 0 ? raw[p + 1 - (1 + stride) + i] : 0;
      const upLeft = y > 0 && i >= channels ? raw[p + 1 - (1 + stride) + i - channels] : 0;
      let v = line[i];
      if (filter === 1) v = (v + left) & 0xff;
      else if (filter === 2) v = (v + up) & 0xff;
      else if (filter === 3) v = (v + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) {
        const pa = Math.abs(up - upLeft);
        const pb = Math.abs(left - upLeft);
        const pc = Math.abs(left + up - 2 * upLeft);
        v = (v + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft)) & 0xff;
      }
      line[i] = v;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      rgba[o] = line[x * channels];
      rgba[o + 1] = line[x * channels + 1];
      rgba[o + 2] = line[x * channels + 2];
      rgba[o + 3] = channels === 4 ? line[x * channels + 3] : 255;
    }
  }
  return { width, height, rgba };
}

/** A deterministic neutral colour per slug (placeholder fill only). */
export const slugColour = (slug) => {
  let h = 0;
  for (const c of slug) h = (h * 31 + c.charCodeAt(0)) % 360;
  const l = 45 + (h % 15);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const a = (l / 100) * 0.6;
    return Math.round(255 * (l / 100 + a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
};

/** Draws a source RGBA image into a square icon canvas (letterboxed, no recolouring). */
export const drawInto = (icon, size, src) => {
  const scale = Math.min(size / src.width, size / src.height);
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const x0 = Math.floor((size - w) / 2);
  const y0 = Math.floor((size - h) / 2);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const sx = x - x0;
      const sy = y - y0;
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) {
        icon[o] = 0; icon[o + 1] = 0; icon[o + 2] = 0; icon[o + 3] = 0;
      } else {
        // nearest-neighbour resample: placement and scale only, pixels unaltered
        const s = ((Math.floor((sy * src.height) / h) * src.width + Math.floor((sx * src.width) / w)) * 4);
        icon[o] = src.rgba[s];
        icon[o + 1] = src.rgba[s + 1];
        icon[o + 2] = src.rgba[s + 2];
        icon[o + 3] = src.rgba[s + 3];
      }
    }
};

// ---- main -----------------------------------------------------------------------
const files = existsSync(logosDir) ? readdirSync(logosDir) : [];
const slugs = chains.map(chainSlug);
const withLogo = [];
const missing = [];
const skipped = [];
for (let i = 0; i < chains.length; i++) {
  const slug = slugs[i];
  const png = files.find((f) => f === `${slug}.png`);
  const svg = files.find((f) => f === `${slug}.svg`);
  if (png) withLogo.push({ slug, chain: chains[i], file: path.join(logosDir, png) });
  else if (svg) skipped.push(`${slug}.svg (SVG needs a rasteriser; supply a PNG — REQUEST in docs/progress/A-TILES.md)`);
  else missing.push(slug);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
let totalBytes = 0;
for (const ratio of [1, 2]) {
  const size = ICON * ratio;
  const width = slugs.length * STRIDE * ratio;
  const height = STRIDE * ratio;
  const rgba = Buffer.alloc(width * height * 4);
  const layout = {};
  slugs.forEach((slug, i) => {
    const x0 = i * STRIDE * ratio + ratio;
    const y0 = ratio;
    const icon = Buffer.alloc(size * size * 4);
    const logo = withLogo.find((l) => l.slug === slug);
    if (logo) {
      try {
        drawInto(icon, size, decodePng(readFileSync(logo.file)));
      } catch (error) {
        log(`logo for ${slug} unusable (${error.message}); placeholder used`);
        drawInto(icon, size, { width: 1, height: 1, rgba: Buffer.from([...slugColour(slug), 255]) });
      }
    } else {
      // placeholder: a neutral rounded-look square in the slug's stable colour
      const [r, g, b] = slugColour(slug);
      const edge = 2 * ratio;
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const o = (y * size + x) * 4;
          const isEdge = x < edge || y < edge || x >= size - edge || y >= size - edge;
          icon[o] = isEdge ? Math.round(r * 0.55) : r;
          icon[o + 1] = isEdge ? Math.round(g * 0.55) : g;
          icon[o + 2] = isEdge ? Math.round(b * 0.55) : b;
          icon[o + 3] = 255;
        }
    }
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const src = (y * size + x) * 4;
        const o = ((y + y0) * width + x0 + x) * 4;
        rgba[o] = icon[src];
        rgba[o + 1] = icon[src + 1];
        rgba[o + 2] = icon[src + 2];
        rgba[o + 3] = icon[src + 3];
      }
    layout[slug] = { x: x0, y: y0, width: size, height: size, pixelRatio: ratio };
  });
  const suffix = ratio === 2 ? "@2x" : "";
  const json = `${JSON.stringify(layout, null, 1)}\n`;
  const png = encodePng(width, height, rgba);
  writeFileSync(path.join(outDir, `shopping${suffix}.json`), json);
  writeFileSync(path.join(outDir, `shopping${suffix}.png`), png);
  totalBytes += Buffer.byteLength(json) + png.length;
}
if (totalBytes > BUDGET_BYTES) throw new Error(`sprite ${totalBytes} bytes exceeds the ${BUDGET_BYTES} budget`);

log(`sprite written to ${outDir}: ${slugs.length} icons, ${totalBytes} bytes of the ${BUDGET_BYTES} budget`);
if (withLogo.length) log(`logos packed: ${withLogo.map((l) => l.slug).join(", ")}`);
if (skipped.length) log(`SVG logos skipped (supply PNG): ${skipped.join("; ")}`);
if (missing.length)
  log(
    `GAP: no logo file for ${missing.length} of ${slugs.length} chains — placeholder squares shipped. ` +
      `The owner must supply assets/shopping-logos/<chainId>.png (one per chain: ${missing.join(", ")}) and rerun ` +
      `node scripts/data/build-shopping-sprite.mjs; the placeholder is never a trademark.`,
  );
