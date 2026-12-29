// Turns Natural Earth coastlines into a "distance to the coast" texture.
// A plain land/sea picture gets blurry when the camera moves close. Distances
// stay smooth when enlarged, so the shader can draw a sharp coast at any zoom.
//
// Run from the repo root: node scripts/build-land-texture.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { deflateSync, crc32 } from 'node:zlib';
import { feature } from 'topojson-client';

const FINE = 16384; // Width used for measuring.
const SIZES = [8192, 4096]; // Widths written to disk.
const SOFTNESS = 0.18; // Degrees.

const require = createRequire(import.meta.url);
const topology = JSON.parse(readFileSync(require.resolve('world-atlas/land-10m.json'), 'utf8'));
const land = feature(topology, topology.objects.land);

/** Fills the polygons row by row with the even-odd rule. */
function rasterize(width) {
  const height = width / 2;
  const crossings = Array.from({ length: height }, () => []);
  const toX = (lon) => ((lon + 180) / 360) * width;
  const toY = (lat) => ((90 - lat) / 180) * height;

  for (const { geometry } of land.features ?? [land]) {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    for (const ring of polygons.flat()) {
      for (let i = 1; i < ring.length; i++) {
        let [x0, y0] = [toX(ring[i - 1][0]), toY(ring[i - 1][1])];
        let [x1, y1] = [toX(ring[i][0]), toY(ring[i][1])];
        if (y0 > y1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
        const last = Math.min(height - 1, Math.ceil(y1 - 0.5) - 1);
        for (let row = Math.max(0, Math.ceil(y0 - 0.5)); row <= last; row++) {
          crossings[row].push(x0 + ((row + 0.5 - y0) / (y1 - y0)) * (x1 - x0));
        }
      }
    }
  }

  const mask = new Uint8Array(width * height);
  crossings.forEach((row, y) => {
    row.sort((a, b) => a - b);
    for (let i = 0; i + 1 < row.length; i += 2) {
      const from = Math.max(0, Math.ceil(row[i] - 0.5));
      const to = Math.min(width, Math.ceil(row[i + 1] - 0.5));
      if (to > from) mask.fill(1, y * width + from, y * width + to);
    }
  });
  return mask;
}

/** Distance from every pixel to the nearest pixel of `target` (chamfer method). */
function distanceTo(mask, target, width) {
  const height = width / 2;
  const d = new Float32Array(mask.length).fill(1e6);
  for (let i = 0; i < mask.length; i++) if (mask[i] === target) d[i] = 0;
  const steps = [
    [1, 0, 1], [0, 1, 1], [1, 1, Math.SQRT2], [-1, 1, Math.SQRT2],
    [2, 1, Math.sqrt(5)], [-2, 1, Math.sqrt(5)], [1, 2, Math.sqrt(5)], [-1, 2, Math.sqrt(5)],
  ];
  const sweep = (sign) => {
    for (let n = 0; n < mask.length; n++) {
      const i = sign > 0 ? n : mask.length - 1 - n;
      if (d[i] === 0) continue;
      const x = i % width;
      const y = (i - x) / width;
      for (const [dx, dy, cost] of steps) {
        const ny = y - sign * dy;
        if (ny < 0 || ny >= height) continue;
        const nx = (x - sign * dx + width) % width; // The map wraps around at 180 degrees.
        const candidate = d[ny * width + nx] + cost;
        if (candidate < d[i]) d[i] = candidate;
      }
    }
  };
  sweep(1);
  sweep(-1);
  sweep(1);
  return d;
}

function encodeGrayPng(pixels, width, height) {
  const rows = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    const start = y * (width + 1);
    rows[start] = y ? 2 : 0; // "Up" filter: store the difference with the row above.
    for (let x = 0; x < width; x++) {
      const above = y ? pixels[(y - 1) * width + x] : 0;
      rows[start + 1 + x] = pixels[y * width + x] - above;
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const mask = rasterize(FINE);
const toSea = distanceTo(mask, 0, FINE);
const toLand = distanceTo(mask, 1, FINE);

for (const width of SIZES) {
  const height = width / 2;
  const block = FINE / width;
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let by = 0; by < block; by++) {
        for (let bx = 0; bx < block; bx++) {
          const i = (y * block + by) * FINE + x * block + bx;
          sum += mask[i] ? toSea[i] - 0.5 : 0.5 - toLand[i];
        }
      }
      const degrees = (sum / block ** 2 / FINE) * 360; // Positive on land, negative at sea.
      const packed = degrees / (Math.abs(degrees) + SOFTNESS); // Most precise near the coast.
      // Beyond about 2 degrees nothing is drawn, so flatten it to keep the file small.
      const clipped = Math.max(-0.92, Math.min(0.92, packed));
      pixels[y * width + x] = Math.round((clipped * 0.5 + 0.5) * 255);
    }
  }
  const file = `client/public/textures/coast-${width}.png`;
  const png = encodeGrayPng(pixels, width, height);
  writeFileSync(file, png);
  console.log(file, `${(png.length / 1e6).toFixed(2)} MB`);
}
