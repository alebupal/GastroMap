/**
 * Generador estándar de códigos QR (ISO/IEC 18004, Modelo 2, modo Byte, corrección L).
 * Sin dependencias externas ni peticiones de red: ideal para generar QR de invitación en cliente.
 */

// Capacidad en bytes de datos (ECC Level L) para versiones 1..10
const VERSION_CAPACITIES_L = [
  0,
  17, // v1 (21x21)
  32, // v2 (25x25)
  53, // v3 (29x29)
  78, // v4 (33x33)
  106, // v5 (37x37)
  134, // v6 (41x41)
  154, // v7 (45x45)
  192, // v8 (49x49)
  230, // v9 (53x53)
  271, // v10 (57x57)
];

// Total de codewords (datos + ECC) y estructura de bloques ECC Level L por versión 1..10:
// [totalDataCodewords, ecPerBlock, numBlocksGroup1, dataPerBlockGroup1, numBlocksGroup2, dataPerBlockGroup2]
const VERSION_RS_L: ReadonlyArray<[number, number, number, number, number, number]> = [
  [0, 0, 0, 0, 0, 0],
  [19, 7, 1, 19, 0, 0],
  [34, 10, 1, 34, 0, 0],
  [55, 15, 1, 55, 0, 0],
  [80, 20, 1, 80, 0, 0],
  [108, 26, 1, 108, 0, 0],
  [136, 18, 2, 68, 0, 0],
  [156, 20, 2, 78, 0, 0],
  [194, 24, 2, 97, 0, 0],
  [232, 30, 2, 116, 0, 0],
  [274, 18, 2, 68, 2, 69],
];

const ALIGNMENT_POSITIONS: ReadonlyArray<number[]> = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

// Tablas GF(256) con polinomio primitivo 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

function encodeBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function buildCodewords(bytes: Uint8Array, version: number): Uint8Array {
  const [totalData, ecPerBlock, b1, d1, b2, d2] = VERSION_RS_L[version];
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator 0100 (Byte), char count (8 bits for v1..9, 16 bits for v10)
  pushBits(0b0100, 4);
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  // Terminator (up to 4 zero bits)
  const maxBits = totalData * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < termLen; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(totalData);
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataBytes[i >> 3] = b;
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  for (let i = bits.length >> 3; i < totalData; i++) {
    dataBytes[i] = padBytes[padIdx];
    padIdx ^= 1;
  }

  // Split into blocks and compute ECC
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < b1; i++) {
    const blk = dataBytes.slice(offset, offset + d1);
    offset += d1;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEc(blk, ecPerBlock));
  }
  for (let i = 0; i < b2; i++) {
    const blk = dataBytes.slice(offset, offset + d2);
    offset += d2;
    dataBlocks.push(blk);
    ecBlocks.push(rsComputeEc(blk, ecPerBlock));
  }

  // Interleave data and ECC codewords
  const maxDataLen = Math.max(d1, d2);
  const out: number[] = [];
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) out.push(blk[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const blk of ecBlocks) {
      out.push(blk[i]);
    }
  }
  return new Uint8Array(out);
}

function drawFinder(grid: number[][], isFunc: boolean[][], r0: number, c0: number) {
  const size = grid.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = r0 + dr;
      const c = c0 + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      isFunc[r][c] = true;
      const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
      const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
      const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
      grid[r][c] = inOuter && (onBorder || inInner) ? 1 : 0;
    }
  }
}

function drawAlignment(grid: number[][], isFunc: boolean[][], cr: number, cc: number) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const r = cr + dr;
      const c = cc + dc;
      isFunc[r][c] = true;
      const dist = Math.max(Math.abs(dr), Math.abs(dc));
      grid[r][c] = dist === 2 || dist === 0 ? 1 : 0;
    }
  }
}

function formatInfoBits(mask: number): number {
  // ECC Level L = 01
  const data = (0b01 << 3) | mask;
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function versionInfoBits(version: number): number {
  let rem = version << 12;
  const poly = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 12);
  }
  return (version << 12) | rem;
}

function applyMaskPattern(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penaltyScore(grid: number[][]): number {
  const n = grid.length;
  let score = 0;
  // Rule 1: 5+ consecutive same color in row/col
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r][c] === grid[r][c - 1]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else run = 1;
    }
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r][c] === grid[r - 1][c]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else run = 1;
    }
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r][c];
      if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) {
        score += 3;
      }
    }
  }
  return score;
}

/**
 * Genera una matriz booleana (true = módulo oscuro) para el texto dado.
 * Devuelve null si el texto supera la capacidad máxima soportada (271 bytes).
 */
export function generateQrMatrix(text: string): boolean[][] | null {
  const bytes = encodeBytes(text);
  let version = 0;
  for (let v = 1; v < VERSION_CAPACITIES_L.length; v++) {
    if (bytes.length <= VERSION_CAPACITIES_L[v]) {
      version = v;
      break;
    }
  }
  if (version === 0) return null;

  const size = version * 4 + 17;
  const codewords = buildCodewords(bytes, version);

  const baseGrid = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const isFunc = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));

  // Finder patterns
  drawFinder(baseGrid, isFunc, 0, 0);
  drawFinder(baseGrid, isFunc, 0, size - 7);
  drawFinder(baseGrid, isFunc, size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    isFunc[6][i] = true;
    isFunc[i][6] = true;
    const bit = i % 2 === 0 ? 1 : 0;
    baseGrid[6][i] = bit;
    baseGrid[i][6] = bit;
  }

  // Alignment patterns
  const align = ALIGNMENT_POSITIONS[version];
  for (const ar of align) {
    for (const ac of align) {
      if (isFunc[ar][ac]) continue;
      drawAlignment(baseGrid, isFunc, ar, ac);
    }
  }

  // Dark module
  isFunc[size - 8][8] = true;
  baseGrid[size - 8][8] = 1;

  // Reserve format info
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isFunc[8][i] = true;
      isFunc[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunc[8][size - 1 - i] = true;
    if (i < 7) isFunc[size - 1 - i][8] = true;
  }

  // Version info for v >= 7
  if (version >= 7) {
    const vBits = versionInfoBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >>> i) & 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      isFunc[a][b] = true;
      isFunc[b][a] = true;
      baseGrid[a][b] = bit;
      baseGrid[b][a] = bit;
    }
  }

  // Place data bits in zig-zag
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!isFunc[r][c]) {
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          baseGrid[r][c] = bit;
        }
      }
    }
    upward = !upward;
  }

  // Try all 8 masks and pick lowest penalty
  let bestGrid = baseGrid;
  let bestScore = Infinity;

  for (let mask = 0; mask < 8; mask++) {
    const candidate = baseGrid.map((row) => row.slice());
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && applyMaskPattern(mask, r, c)) {
          candidate[r][c] ^= 1;
        }
      }
    }
    const fBits = formatInfoBits(mask);
    // Copia 1 (alrededor del finder superior izquierdo): bit 14 -> bit 0
    for (let i = 0; i <= 5; i++) {
      candidate[8][i] = (fBits >>> (14 - i)) & 1;
    }
    candidate[8][7] = (fBits >>> 8) & 1;
    candidate[8][8] = (fBits >>> 7) & 1;
    candidate[7][8] = (fBits >>> 6) & 1;
    for (let i = 0; i <= 5; i++) {
      candidate[5 - i][8] = (fBits >>> (5 - i)) & 1;
    }
    // Copia 2 (inferior izquierda bits 14..8 y superior derecha bits 7..0)
    for (let i = 0; i <= 6; i++) {
      candidate[size - 1 - i][8] = (fBits >>> (14 - i)) & 1;
    }
    for (let i = 0; i <= 7; i++) {
      candidate[8][size - 8 + i] = (fBits >>> (7 - i)) & 1;
    }

    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = candidate;
    }
  }

  return bestGrid.map((row) => row.map((v) => v === 1));
}
