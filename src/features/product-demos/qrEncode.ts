/**
 * A small, dependency-free QR Code encoder (ISO/IEC 18004): byte mode, error
 * correction level M, versions 1–6 (up to 106 bytes), fixed mask pattern 0.
 *
 * It exists so the synthetic vendor-label demo can draw a scannable code in
 * the browser without a network call or a new package. Real Conservatory
 * labels keep using the backend's QR SVG (`/api/conservatory/plants/{id}/qr.svg`).
 *
 * A fixed mask is valid under the standard (the format information declares
 * which mask was applied); it only forgoes the optional penalty-based choice.
 */

type VersionSpec = { ecPerBlock: number; blocks: number; dataPerBlock: number; align: number[] };

// Level M block structure. Versions 1–6 have a single block group each.
const VERSIONS: Record<number, VersionSpec> = {
  1: { ecPerBlock: 10, blocks: 1, dataPerBlock: 16, align: [] },
  2: { ecPerBlock: 16, blocks: 1, dataPerBlock: 28, align: [6, 18] },
  3: { ecPerBlock: 26, blocks: 1, dataPerBlock: 44, align: [6, 22] },
  4: { ecPerBlock: 18, blocks: 2, dataPerBlock: 32, align: [6, 26] },
  5: { ecPerBlock: 24, blocks: 2, dataPerBlock: 43, align: [6, 30] },
  6: { ecPerBlock: 16, blocks: 4, dataPerBlock: 27, align: [6, 34] },
};

export const QR_MAX_BYTES = 106;

// --- GF(256) arithmetic, primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 -------
const EXP = new Array<number>(512);
const LOG = new Array<number>(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

function generator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

export function reedSolomon(data: number[], ecCount: number): number[] {
  const gen = generator(ecCount);
  const rem = new Array<number>(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.shift();
    rem.push(0);
    for (let i = 0; i < ecCount; i += 1) rem[i] ^= gfMul(gen[i + 1], factor);
  }
  return rem;
}

function utf8(text: string): number[] {
  return Array.from(new TextEncoder().encode(text));
}

function chooseVersion(byteLength: number): number {
  for (let v = 1; v <= 6; v += 1) {
    const spec = VERSIONS[v];
    const capacityBits = spec.blocks * spec.dataPerBlock * 8;
    if (4 + 8 + byteLength * 8 <= capacityBits) return v;
  }
  throw new Error(`QR payload too long (${byteLength} bytes; at most ${QR_MAX_BYTES}).`);
}

function codewords(bytes: number[], version: number): number[] {
  const spec = VERSIONS[version];
  const dataCount = spec.blocks * spec.dataPerBlock;
  const bits: number[] = [];
  const push = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  push(0b0100, 4); // byte mode
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, dataCount * 8 - bits.length)); // terminator
  while (bits.length % 8) bits.push(0);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0; data.length < dataCount; pad += 1) data.push(pad % 2 === 0 ? 0xec : 0x11);

  const blocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < spec.blocks; b += 1) {
    const block = data.slice(b * spec.dataPerBlock, (b + 1) * spec.dataPerBlock);
    blocks.push(block);
    ecBlocks.push(reedSolomon(block, spec.ecPerBlock));
  }
  const out: number[] = [];
  for (let i = 0; i < spec.dataPerBlock; i += 1) for (const block of blocks) out.push(block[i]);
  for (let i = 0; i < spec.ecPerBlock; i += 1) for (const block of ecBlocks) out.push(block[i]);
  return out;
}

/** BCH(15,5) format information for level M (bits 00) and the given mask. */
export function formatBits(mask: number): number {
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  return ((data << 10) | rem) ^ 0x5412;
}

/** Encode text as a QR matrix: true = dark module. */
export function encodeQr(text: string): boolean[][] {
  const bytes = utf8(text);
  const version = chooseVersion(bytes.length);
  const size = 17 + version * 4;
  const grid: Array<Array<boolean | null>> = Array.from({ length: size }, () => new Array(size).fill(null));
  const reserved: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (r: number, c: number, dark: boolean) => {
    grid[r][c] = dark;
    reserved[r][c] = true;
  };

  // Finder patterns with separators.
  for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inRing = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6);
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        set(rr, cc, inRing || inCore);
      }
    }
  }
  // Timing patterns.
  for (let i = 8; i < size - 8; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  // Alignment patterns (not over finders).
  const centers = VERSIONS[version].align;
  for (const r of centers) {
    for (const c of centers) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }
  // Dark module and format-information areas (filled after masking).
  set(size - 8, 8, true);
  for (let i = 0; i < 9; i += 1) {
    if (!reserved[8][i]) set(8, i, false);
    if (!reserved[i][8]) set(i, 8, false);
  }
  for (let i = 0; i < 8; i += 1) {
    set(8, size - 1 - i, false);
    if (!reserved[size - 1 - i][8]) set(size - 1 - i, 8, false);
  }

  // Data placement: two-column zigzag from the bottom-right, skipping column 6.
  const data = codewords(bytes, version);
  const bitAt = (i: number) => ((data[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
  const totalBits = data.length * 8;
  let index = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let k = 0; k < 2; k += 1) {
        const c = right - k;
        if (reserved[r][c]) continue;
        const dark = index < totalBits ? bitAt(index) : false;
        index += 1;
        // Mask pattern 0: (row + column) mod 2 == 0.
        grid[r][c] = (r + c) % 2 === 0 ? !dark : dark;
      }
    }
    upward = !upward;
  }

  // Format information, both copies.
  const fmt = formatBits(0);
  const bit = (i: number) => ((fmt >>> i) & 1) === 1;
  // grid[row][column]. First copy around the top-left finder.
  for (let i = 0; i <= 5; i += 1) grid[i][8] = bit(i);
  grid[7][8] = bit(6);
  grid[8][8] = bit(7);
  grid[8][7] = bit(8);
  for (let i = 9; i < 15; i += 1) grid[8][14 - i] = bit(i);
  // Second copy split between the top-right and bottom-left finders.
  for (let i = 0; i < 8; i += 1) grid[8][size - 1 - i] = bit(i);
  for (let i = 8; i < 15; i += 1) grid[size - 15 + i][8] = bit(i);
  grid[size - 8][8] = true;

  return grid.map((row) => row.map((cell) => cell === true));
}

/** Render a QR matrix as a standalone SVG string with a 4-module quiet zone. */
export function qrSvg(text: string, moduleSize = 4): string {
  const matrix = encodeQr(text);
  const quiet = 4;
  const dim = (matrix.length + quiet * 2) * moduleSize;
  const rects: string[] = [];
  matrix.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (dark) rects.push(`<rect x="${(c + quiet) * moduleSize}" y="${(r + quiet) * moduleSize}" width="${moduleSize}" height="${moduleSize}"/>`);
    }),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${dim}" height="${dim}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects.join('')}</g></svg>`;
}
