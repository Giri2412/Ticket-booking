// Minimal pure-TypeScript ISO/IEC 18004 QR Code (Version 6-L, 41x41, byte mode)
// Capacity: up to 134 UTF-8 bytes with Reed-Solomon GF(256) error correction.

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

function rsGeneratorPoly(ecCount: number): number[] {
  let poly = [1];
  for (let i = 0; i < ecCount; i++) {
    const factor = [1, GF_EXP[i]];
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      for (let k = 0; k < factor.length; k++) {
        next[j + k] ^= gfMul(poly[j], factor[k]);
      }
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: number[], ecCount: number): number[] {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Array(data.length + ecCount).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

export function encodeQrMatrix(text: string): boolean[][] {
  // Version 6-L: 41x41, 2 blocks of 68 data + 18 EC codewords = 136 data bytes total (134 payload bytes)
  const size = 41;
  const bytes = Array.from(new TextEncoder().encode(text)).slice(0, 134);

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  pushBits(0, Math.min(4, 136 * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataCodewords.push(byte);
  }
  let padIdx = 0;
  while (dataCodewords.length < 136) {
    dataCodewords.push(padIdx % 2 === 0 ? 0xec : 0x11);
    padIdx++;
  }

  // 2 blocks of 68 data + 18 EC (Version 6-L)
  const block1 = dataCodewords.slice(0, 68);
  const block2 = dataCodewords.slice(68, 136);
  const ec1 = rsComputeEc(block1, 18);
  const ec2 = rsComputeEc(block2, 18);

  const finalCodewords: number[] = [];
  for (let i = 0; i < 68; i++) {
    finalCodewords.push(block1[i], block2[i]);
  }
  for (let i = 0; i < 18; i++) {
    finalCodewords.push(ec1[i], ec2[i]);
  }

  const bitStream: number[] = [];
  for (const cw of finalCodewords) {
    for (let i = 7; i >= 0; i--) bitStream.push((cw >> i) & 1);
  }
  while (bitStream.length < finalCodewords.length * 8 + 7) bitStream.push(0);

  const modules: (boolean | null)[][] = Array.from({ length: size }, () =>
    Array(size).fill(null)
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array(size).fill(false)
  );

  const setFn = (r: number, c: number, val: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = val;
      isFunction[r][c] = true;
    }
  };

  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onRing =
          dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFn(r0 + dr, c0 + dc, inOuter && (onRing || inCore));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment pattern for Version 6 at (34, 34)
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const dark =
        Math.abs(dr) === 2 ||
        Math.abs(dc) === 2 ||
        (dr === 0 && dc === 0);
      setFn(34 + dr, 34 + dc, dark);
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  setFn(size - 8, 8, true);

  // Reserve format info bits
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      setFn(8, i, false);
      setFn(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFn(8, size - 1 - i, false);
    if (i < 7) setFn(size - 1 - i, 8, false);
  }

  // Place data bits with mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  let up = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (let lr = 0; lr < 2; lr++) {
        const c = right - lr;
        if (!isFunction[r][c]) {
          const bit = bitIdx < bitStream.length ? bitStream[bitIdx++] === 1 : false;
          modules[r][c] = (r + c) % 2 === 0 ? !bit : bit;
        }
      }
    }
    up = !up;
  }

  // Format bits for ECC Level L (01) + Mask 0 (000) -> 0b111011111000100
  const formatBits = 0b111011111000100;
  for (let i = 0; i <= 5; i++) setFn(8, i, ((formatBits >> (14 - i)) & 1) === 1);
  setFn(8, 7, ((formatBits >> 8) & 1) === 1);
  setFn(8, 8, ((formatBits >> 7) & 1) === 1);
  setFn(7, 8, ((formatBits >> 6) & 1) === 1);
  for (let i = 9; i < 15; i++) setFn(14 - i, 8, ((formatBits >> (14 - i)) & 1) === 1);
  for (let i = 0; i < 8; i++) setFn(8, size - 8 + i, ((formatBits >> (7 - i)) & 1) === 1);
  for (let i = 0; i < 7; i++) setFn(size - 1 - i, 8, ((formatBits >> (14 - i)) & 1) === 1);

  return modules.map((row) => row.map((cell) => Boolean(cell)));
}
