#!/usr/bin/env node
/**
 * Recolours the pure-blue (#0000ff) outline baked into the exported item icons to a dark slate
 * that suits the app's palette. Run it after taking in a new `data_export/`:
 *
 *   npm run icons:outline
 *
 * Only 8-bit RGBA, non-interlaced PNGs are handled (what the export produces); anything else is
 * reported and left alone. Every chunk but the image data is kept as it was, and files with no
 * blue pixels are not rewritten, so running it twice changes nothing.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';

const DIR = 'data_export/icons';
const FROM = [0x00, 0x00, 0xff];
/** A step darker than the page background (--color-bg #1b1f22), so the outline still reads. */
const TO = [0x12, 0x15, 0x18];

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});

function crc32(buf) {
	let c = 0xffffffff;
	for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}

function readChunks(png) {
	const chunks = [];
	let pos = SIGNATURE.length;
	while (pos < png.length) {
		const length = png.readUInt32BE(pos);
		const type = png.toString('latin1', pos + 4, pos + 8);
		chunks.push({ type, data: png.subarray(pos + 8, pos + 8 + length) });
		pos += 12 + length;
	}
	return chunks;
}

function chunk(type, data) {
	const head = Buffer.alloc(8);
	head.writeUInt32BE(data.length, 0);
	head.write(type, 4, 'latin1');
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
	return Buffer.concat([head, data, crc]);
}

function paeth(a, b, c) {
	const p = a + b - c;
	const pa = Math.abs(p - a);
	const pb = Math.abs(p - b);
	const pc = Math.abs(p - c);
	if (pa <= pb && pa <= pc) return a;
	return pb <= pc ? b : c;
}

/** Undoes the per-row filters, giving width * 4 bytes per row. */
function unfilter(raw, width, height) {
	const stride = width * 4;
	const out = Buffer.alloc(stride * height);
	for (let y = 0; y < height; y++) {
		const filter = raw[y * (stride + 1)];
		const src = y * (stride + 1) + 1;
		const row = y * stride;
		for (let x = 0; x < stride; x++) {
			const a = x >= 4 ? out[row + x - 4] : 0;
			const b = y > 0 ? out[row - stride + x] : 0;
			const c = x >= 4 && y > 0 ? out[row - stride + x - 4] : 0;
			const predictor = [0, a, b, (a + b) >> 1, paeth(a, b, c)][filter];
			if (predictor === undefined) throw new Error(`unknown filter ${filter}`);
			out[row + x] = (raw[src + x] + predictor) & 0xff;
		}
	}
	return out;
}

/** Writes every row with filter 0 (none); icons are tiny, so size doesn't matter. */
function refilter(pixels, width, height) {
	const stride = width * 4;
	const raw = Buffer.alloc((stride + 1) * height);
	for (let y = 0; y < height; y++)
		pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
	return raw;
}

let changed = 0;
let pixelsChanged = 0;
const skipped = [];

for (const name of readdirSync(DIR).filter((f) => f.endsWith('.png'))) {
	const path = join(DIR, name);
	const png = readFileSync(path);
	if (!png.subarray(0, 8).equals(SIGNATURE)) {
		skipped.push(`${name} (not a PNG)`);
		continue;
	}
	const chunks = readChunks(png);
	const ihdr = chunks[0].data;
	const width = ihdr.readUInt32BE(0);
	const height = ihdr.readUInt32BE(4);
	const [depth, colourType, , , interlace] = ihdr.subarray(8, 13);
	if (depth !== 8 || colourType !== 6 || interlace !== 0) {
		skipped.push(`${name} (depth ${depth}, colour type ${colourType}, interlace ${interlace})`);
		continue;
	}

	const idat = Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data));
	const pixels = unfilter(inflateSync(idat), width, height);

	let count = 0;
	for (let i = 0; i < pixels.length; i += 4) {
		if (pixels[i] === FROM[0] && pixels[i + 1] === FROM[1] && pixels[i + 2] === FROM[2]) {
			pixels[i] = TO[0];
			pixels[i + 1] = TO[1];
			pixels[i + 2] = TO[2];
			count++;
		}
	}
	if (count === 0) continue;

	const newIdat = chunk('IDAT', deflateSync(refilter(pixels, width, height), { level: 9 }));
	const parts = [SIGNATURE];
	let idatWritten = false;
	for (const c of chunks) {
		if (c.type !== 'IDAT') parts.push(chunk(c.type, c.data));
		else if (!idatWritten) {
			parts.push(newIdat);
			idatWritten = true;
		}
	}
	writeFileSync(path, Buffer.concat(parts));
	changed++;
	pixelsChanged += count;
}

console.log(`Recoloured ${pixelsChanged} outline pixels in ${changed} icons.`);
if (skipped.length > 0) console.log(`Skipped ${skipped.length}:\n  ${skipped.join('\n  ')}`);
