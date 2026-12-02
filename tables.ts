// Coordinates, move tables and pruning tables for the two-phase search.
// All tables are built at start-up by breadth-first search from the move
// tables, so the repository ships code only and no lookup data.
//
// Phase 1 coordinates: corner twist (2187), edge flip (2048), and the
// E-slice combination (495: which 4 of the 12 slots hold the FR/FL/BL/BR
// edges). Phase 2 coordinates: corner permutation (40320), U/D edge
// permutation (40320) and E-slice permutation (24). Phase 2 uses only
// the 10 moves of the G1 subgroup (U/D any power, R/L/F/B half turns).
import { MOVE_CO, MOVE_CP, MOVE_EO, MOVE_EP } from './cube.ts';

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function binom(n: number, k: number): number {
  if (k < 0 || k > n || n < 0) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
}

// --- coordinate codecs (each is a bijection between a cube aspect and an int)

export function twistOf(co: number[]): number {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + co[i];
  return t;
}
export function coOfTwist(t: number): number[] {
  const co = new Array<number>(8).fill(0);
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    co[i] = t % 3;
    t = (t / 3) | 0;
    sum += co[i];
  }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}
export function flipOf(eo: number[]): number {
  let f = 0;
  for (let i = 10; i >= 0; i--) f = f * 2 + eo[i];
  return f;
}
export function eoOfFlip(f: number): number[] {
  const eo = new Array<number>(12).fill(0);
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    eo[i] = f % 2;
    f = (f / 2) | 0;
    sum += eo[i];
  }
  eo[11] = sum % 2;
  return eo;
}
// E-slice combination: rank the 4 slots holding edges 8..11. The solved
// layout (edges in slots 8..11) ranks 0.
export function sliceOf(ep: number[]): number {
  const pos: number[] = [];
  for (let p = 0; p < 12; p++) if (ep[p] >= 8) pos.push(p);
  let idx = 0;
  for (let i = 0; i < 4; i++) idx += binom(11 - pos[3 - i], i + 1);
  return idx;
}
export function sliceSlotsOf(idx: number): boolean[] {
  const occ = new Array<boolean>(12).fill(false);
  const rs = new Array<number>(4);
  let rem = idx;
  let next = 11;
  for (let k = 3; k >= 0; k--) {
    let r = next;
    while (binom(r, k + 1) > rem) r--;
    rs[k] = r;
    rem -= binom(r, k + 1);
    next = r - 1;
  }
  for (let i = 0; i < 4; i++) occ[11 - rs[3 - i]] = true;
  return occ;
}
// Factorial number system for permutations.
export function permIndex(p: number[], n: number): number {
  let idx = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
    idx += smaller * FACT[n - 1 - i];
  }
  return idx;
}
export function permOfIndex(idx: number, n: number): number[] {
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const p = new Array<number>(n);
  let rem = idx;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const q = (rem / f) | 0;
    rem -= q * f;
    p[i] = avail.splice(q, 1)[0];
  }
  return p;
}

// --- move tables

// Phase-2 moves, as indices into the 18-move tables:
// U U2 U' D D2 D' R2 L2 F2 B2.
export const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

function buildTwistMove(): Uint16Array {
  const t = new Uint16Array(2187 * 18);
  for (let s = 0; s < 2187; s++) {
    const co = coOfTwist(s);
    for (let m = 0; m < 18; m++) {
      const nco = new Array<number>(8);
      for (let to = 0; to < 8; to++) nco[to] = (co[MOVE_CP[m][to]] + MOVE_CO[m][to]) % 3;
      t[s * 18 + m] = twistOf(nco);
    }
  }
  return t;
}
function buildFlipMove(): Uint16Array {
  const t = new Uint16Array(2048 * 18);
  for (let s = 0; s < 2048; s++) {
    const eo = eoOfFlip(s);
    for (let m = 0; m < 18; m++) {
      const neo = new Array<number>(12);
      for (let to = 0; to < 12; to++) neo[to] = (eo[MOVE_EP[m][to]] + MOVE_EO[m][to]) % 2;
      t[s * 18 + m] = flipOf(neo);
    }
  }
  return t;
}
function buildSliceMove(): Uint16Array {
  const t = new Uint16Array(495 * 18);
  for (let s = 0; s < 495; s++) {
    const occ = sliceSlotsOf(s);
    for (let m = 0; m < 18; m++) {
      const nocc = new Array<boolean>(12);
      for (let to = 0; to < 12; to++) nocc[to] = occ[MOVE_EP[m][to]];
      const ep = new Array<number>(12).fill(-1);
      let k = 0;
      for (let pos = 0; pos < 12; pos++) if (nocc[pos]) ep[pos] = 8 + k++;
      t[s * 18 + m] = sliceOf(ep);
    }
  }
  return t;
}
function buildCpMove(): Uint16Array {
  const t = new Uint16Array(40320 * 10);
  for (let s = 0; s < 40320; s++) {
    const cp = permOfIndex(s, 8);
    for (let mi = 0; mi < 10; mi++) {
      const m = P2_MOVES[mi];
      const ncp = new Array<number>(8);
      for (let to = 0; to < 8; to++) ncp[to] = cp[MOVE_CP[m][to]];
      t[s * 10 + mi] = permIndex(ncp, 8);
    }
  }
  return t;
}
function buildEpMove(): Uint16Array {
  const t = new Uint16Array(40320 * 10);
  for (let s = 0; s < 40320; s++) {
    const ep = permOfIndex(s, 8);
    for (let mi = 0; mi < 10; mi++) {
      const m = P2_MOVES[mi];
      const nep = new Array<number>(8);
      for (let to = 0; to < 8; to++) nep[to] = ep[MOVE_EP[m][to]];
      t[s * 10 + mi] = permIndex(nep, 8);
    }
  }
  return t;
}
function buildSpMove(): Uint8Array {
  const t = new Uint8Array(24 * 10);
  for (let s = 0; s < 24; s++) {
    const sp = permOfIndex(s, 4);
    for (let mi = 0; mi < 10; mi++) {
      const m = P2_MOVES[mi];
      const nsp = new Array<number>(4);
      for (let to = 0; to < 4; to++) nsp[to] = sp[MOVE_EP[m][8 + to] - 8];
      t[s * 10 + mi] = permIndex(nsp, 4);
    }
  }
  return t;
}

// --- pruning tables: BFS depths from the solved state (paired coordinates
// give a much stronger lower bound than either coordinate alone)
function bfsPair(
  sizeA: number, sizeB: number,
  moveA: Uint16Array, moveB: Uint16Array | Uint8Array, nMoves: number,
): Int8Array {
  const total = sizeA * sizeB;
  const depth = new Int8Array(total).fill(-1);
  const queue = new Int32Array(total);
  depth[0] = 0;
  queue[0] = 0;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const s = queue[head++];
    const d = depth[s];
    const a = (s / sizeB) | 0;
    const b = s - a * sizeB;
    for (let m = 0; m < nMoves; m++) {
      const ns = moveA[a * nMoves + m] * sizeB + moveB[b * nMoves + m];
      if (depth[ns] < 0) {
        depth[ns] = d + 1;
        queue[tail++] = ns;
      }
    }
  }
  return depth;
}

export interface Tables {
  twistMove: Uint16Array;
  flipMove: Uint16Array;
  sliceMove: Uint16Array;
  cpMove: Uint16Array;
  epMove: Uint16Array;
  spMove: Uint8Array;
  twistSlice: Int8Array; // 2187 x 495, phase-1 bound
  flipSlice: Int8Array; // 2048 x 495, phase-1 bound
  cpSlice: Int8Array; // 40320 x 24, phase-2 bound
  epSlice: Int8Array; // 40320 x 24, phase-2 bound
}

/** Build every table once, before any cube is solved. */
export function buildTables(): Tables {
  const twistMove = buildTwistMove();
  const flipMove = buildFlipMove();
  const sliceMove = buildSliceMove();
  const cpMove = buildCpMove();
  const epMove = buildEpMove();
  const spMove = buildSpMove();
  return {
    twistMove,
    flipMove,
    sliceMove,
    cpMove,
    epMove,
    spMove,
    twistSlice: bfsPair(2187, 495, twistMove, sliceMove, 18),
    flipSlice: bfsPair(2048, 495, flipMove, sliceMove, 18),
    cpSlice: bfsPair(40320, 24, cpMove, spMove, 10),
    epSlice: bfsPair(40320, 24, epMove, spMove, 10),
  };
}
