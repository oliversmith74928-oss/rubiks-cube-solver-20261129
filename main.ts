// Two-phase Rubik's Cube solver, written from scratch for the
// rubiks-cube-solver-01-run-20261129 bounty. My own cube model, move
// tables, coordinates and IDA* search; no code copied from any other
// solver. Node 22, standard library only, no network, no clock, no
// randomness: every search is bounded by fixed node counts, so two
// runs on the same set produce byte-identical output.
//
// Usage (as the grader runs it): node main.ts, reading
// $MAKEFUN_INPUT_DIR/<id>/cube.txt (default /input) and writing
// $MAKEFUN_OUTPUT_DIR/<id>/solution.txt (default /output).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// ---------------------------------------------------------------- cube model
// Faces U R F D L B. A cube is cubies: cp/co (8 corners), ep/eo (12 edges).
// Corner slots: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL, 7 DRB.
// Edge slots:   0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB,
//               8 FR, 9 FL, 10 BL, 11 BR.
// A quarter turn of a face sends the cubie at slot m.cp[to] to slot to
// (and twists it by m.co[to] / flips it by m.eo[to]). These six turns are
// the standard geometry of the cube; they were checked against the kit's
// own cube replay code on random move sequences before this entry shipped.
const FACES = 'URFDLB';
const BASIC_CP = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6],
];
const BASIC_CO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const BASIC_EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];
const BASIC_EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

// The 18 moves: move m = face * 3 + power (0 quarter, 1 half, 2 counter).
// Their full cubie transforms, built by composing the quarter turns.
const MOVE_CP: number[][] = [];
const MOVE_CO: number[][] = [];
const MOVE_EP: number[][] = [];
const MOVE_EO: number[][] = [];
for (let f = 0; f < 6; f++) {
  let cp = [0, 1, 2, 3, 4, 5, 6, 7];
  let co = [0, 0, 0, 0, 0, 0, 0, 0];
  let ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  let eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let p = 0; p < 3; p++) {
    const ncp = new Array(8);
    const nco = new Array(8);
    const nep = new Array(12);
    const neo = new Array(12);
    for (let to = 0; to < 8; to++) {
      const from = BASIC_CP[f][to];
      ncp[to] = cp[from];
      nco[to] = (co[from] + BASIC_CO[f][to]) % 3;
    }
    for (let to = 0; to < 12; to++) {
      const from = BASIC_EP[f][to];
      nep[to] = ep[from];
      neo[to] = (eo[from] + BASIC_EO[f][to]) % 2;
    }
    cp = ncp; co = nco; ep = nep; eo = neo;
    MOVE_CP.push(cp.slice());
    MOVE_CO.push(co.slice());
    MOVE_EP.push(ep.slice());
    MOVE_EO.push(eo.slice());
  }
}
const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

/** Apply move m in place to a cubie state. */
function applyMove(s: { cp: number[]; co: number[]; ep: number[]; eo: number[] }, m: number): void {
  const ncp = new Array(8);
  const nco = new Array(8);
  const nep = new Array(12);
  const neo = new Array(12);
  for (let to = 0; to < 8; to++) {
    const from = MOVE_CP[m][to];
    ncp[to] = s.cp[from];
    nco[to] = (s.co[from] + MOVE_CO[m][to]) % 3;
  }
  for (let to = 0; to < 12; to++) {
    const from = MOVE_EP[m][to];
    nep[to] = s.ep[from];
    neo[to] = (s.eo[from] + MOVE_EO[m][to]) % 2;
  }
  s.cp = ncp; s.co = nco; s.ep = nep; s.eo = neo;
}

function solvedCube(): { cp: number[]; co: number[]; ep: number[]; eo: number[] } {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

function isSolved(s: { cp: number[]; co: number[]; ep: number[]; eo: number[] }): boolean {
  for (let i = 0; i < 8; i++) if (s.cp[i] !== i || s.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (s.ep[i] !== i || s.eo[i] !== 0) return false;
  return true;
}

// Facelet positions (Kociemba order: faces U R F D L B, nine facelets each,
// row by row as seen from outside). Corner/edge facelet triples follow the
// net in the kit's cube header.
const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

/** The cube a 54-letter facelet string names, or null when it names none. */
function cubeFromFacelets(s: string): { cp: number[]; co: number[]; ep: number[]; eo: number[] } | null {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = solvedCube();
  const seenC = new Set<number>();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Set<number>();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) {
      j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
      o = 1;
    }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  if (cubeToFacelets(c) !== s) return null;
  return c;
}

/** The facelet string of a cubie state. */
function cubeToFacelets(c: { cp: number[]; co: number[]; ep: number[]; eo: number[] }): string {
  const out = new Array(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++)
    for (let n = 0; n < 3; n++)
      out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++)
    for (let n = 0; n < 2; n++)
      out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  return out.join('');
}

// ---------------------------------------------------------------- coordinates
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const C = (n: number, k: number): number => {
  if (k < 0 || k > n || n < 0) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return r;
};

// Corner orientation: base-3 over the first 7 corners (2187 states).
const twistOf = (co: number[]): number => {
  let t = 0;
  for (let i = 6; i >= 0; i--) t = t * 3 + co[i];
  return t;
};
const coOfTwist = (t: number): number[] => {
  const co = new Array(8).fill(0);
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    co[i] = t % 3;
    t = (t / 3) | 0;
    sum += co[i];
  }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
};
// Edge orientation: base-2 over the first 11 edges (2048 states).
const flipOf = (eo: number[]): number => {
  let f = 0;
  for (let i = 10; i >= 0; i--) f = f * 2 + eo[i];
  return f;
};
const eoOfFlip = (f: number): number[] => {
  const eo = new Array(12).fill(0);
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    eo[i] = f % 2;
    f = (f / 2) | 0;
    sum += eo[i];
  }
  eo[11] = sum % 2;
  return eo;
};
// E-slice edges (FR, FL, BL, BR = edges 8..11): which 4 of the 12 slots
// hold them, as a combination index (495 states). The solved layout, the
// four edges in slots 8..11, is index 0: rank the positions from the end,
// r_i = 11 - p_{3-i}, and sum C(r_i, i + 1).
const sliceOf = (ep: number[]): number => {
  const pos: number[] = [];
  for (let p = 0; p < 12; p++) if (ep[p] >= 8) pos.push(p);
  let idx = 0;
  for (let i = 0; i < 4; i++) idx += C(11 - pos[3 - i], i + 1);
  return idx;
};
const sliceSlotsOf = (idx: number): boolean[] => {
  const occ = new Array(12).fill(false);
  const rs = new Array(4);
  let rem = idx;
  let next = 11;
  for (let k = 3; k >= 0; k--) {
    let r = next;
    while (C(r, k + 1) > rem) r--;
    rs[k] = r;
    rem -= C(r, k + 1);
    next = r - 1;
  }
  for (let i = 0; i < 4; i++) occ[11 - rs[3 - i]] = true;
  return occ;
};
// Permutation coordinates (factorial number system).
const permIndex = (p: number[], n: number): number => {
  let idx = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
    idx += smaller * FACT[n - 1 - i];
  }
  return idx;
};
const permOfIndex = (idx: number, n: number): number[] => {
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const p = new Array(n);
  let rem = idx;
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const q = (rem / f) | 0;
    rem -= q * f;
    p[i] = avail.splice(q, 1)[0];
  }
  return p;
};

// ---------------------------------------------------------------- move tables
// Phase-1 coordinates move under all 18 moves; phase-2 coordinates move
// under the 10 moves of the G1 subgroup only.
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16]; // U U2 U' D D2 D' R2 L2 F2 B2

function buildTwistMove(): Uint16Array {
  const t = new Uint16Array(2187 * 18);
  for (let s = 0; s < 2187; s++) {
    const co = coOfTwist(s);
    for (let m = 0; m < 18; m++) {
      const nco = new Array(8);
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
      const neo = new Array(12);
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
      const nocc = new Array(12);
      for (let to = 0; to < 12; to++) nocc[to] = occ[MOVE_EP[m][to]];
      // Re-encode from the occupancy: E-slice edges sit where nocc is true.
      const ep = new Array(12).fill(-1);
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
      const ncp = new Array(8);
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
      const nep = new Array(8);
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
      const nsp = new Array(4);
      for (let to = 0; to < 4; to++) nsp[to] = sp[MOVE_EP[m][8 + to] - 8];
      t[s * 10 + mi] = permIndex(nsp, 4);
    }
  }
  return t;
}

// ---------------------------------------------------------------- pruning tables
// Breadth-first depth tables. A single-coordinate table gives a lower bound
// on the moves still needed; a paired table (two coordinates at once) is a
// much stronger bound. All are built once at start-up from the move tables.
function bfsSingle(size: number, move: Uint16Array, nMoves: number): Int8Array {
  const depth = new Int8Array(size).fill(-1);
  const queue = new Int32Array(size);
  depth[0] = 0;
  queue[0] = 0;
  let head = 0;
  let tail = 1;
  while (head < tail) {
    const s = queue[head++];
    const d = depth[s];
    for (let m = 0; m < nMoves; m++) {
      const ns = move[s * nMoves + m];
      if (depth[ns] < 0) {
        depth[ns] = d + 1;
        queue[tail++] = ns;
      }
    }
  }
  return depth;
}
function bfsPair(
  sizeA: number, sizeB: number,
  moveA: Uint16Array, moveB: Uint16Array, nMoves: number,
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

// Tables, built once in main() before any cube is solved.
let TWIST_MOVE: Uint16Array;
let FLIP_MOVE: Uint16Array;
let SLICE_MOVE: Uint16Array;
let CP_MOVE: Uint16Array;
let EP_MOVE: Uint16Array;
let SP_MOVE: Uint8Array;
let TWIST_SLICE: Int8Array; // 2187 x 495
let FLIP_SLICE: Int8Array; // 2048 x 495
let CP_SLICE: Int8Array; // 40320 x 24
let EP_SLICE: Int8Array; // 40320 x 24

function buildTables(): void {
  TWIST_MOVE = buildTwistMove();
  FLIP_MOVE = buildFlipMove();
  SLICE_MOVE = buildSliceMove();
  CP_MOVE = buildCpMove();
  EP_MOVE = buildEpMove();
  SP_MOVE = buildSpMove();
  TWIST_SLICE = bfsPair(2187, 495, TWIST_MOVE, SLICE_MOVE, 18);
  FLIP_SLICE = bfsPair(2048, 495, FLIP_MOVE, SLICE_MOVE, 18);
  CP_SLICE = bfsPair(40320, 24, CP_MOVE, SP_MOVE, 10);
  EP_SLICE = bfsPair(40320, 24, EP_MOVE, SP_MOVE, 10);
}

// ---------------------------------------------------------------- search
// Opposite faces: U<->D, R<->L, F<->B. Skipping a face equal to the last,
// and skipping the lower of an opposite pair after the higher, keeps each
// move sequence in one canonical order (U then D is kept, D then U is not).
const OPP = [3, 4, 5, 0, 1, 2];
function faceBlocked(face: number, lastFace: number): boolean {
  if (lastFace < 0) return false;
  if (face === lastFace) return true;
  return OPP[face] === lastFace && face < lastFace;
}

// Shared, deterministic node budget: counts every search node visited.
const budget = { used: 0, limit: 0 };
function nodesLeft(): boolean {
  return budget.used < budget.limit;
}

interface SearchResult {
  moves: number[];
  nodes: number;
}

// Phase 2: depth-limited DFS inside G1. Returns the move list (phase-2
// moves only) that solves (cp, ep, sp), or null when none fits in maxD.
function phase2Search(
  cp: number, ep: number, sp: number, maxD: number,
): number[] | null {
  const path: number[] = [];
  let found: number[] | null = null;
  const dfs = (c: number, e: number, s: number, d: number, lastFace: number): boolean => {
    if (found !== null || !nodesLeft()) return found !== null;
    budget.used++;
    const h = Math.max(CP_SLICE[c * 24 + s], EP_SLICE[e * 24 + s]);
    if (d + h > maxD) return false;
    if (c === 0 && e === 0 && s === 0) {
      found = path.slice();
      return true;
    }
    if (d === maxD) return false;
    for (let mi = 0; mi < 10; mi++) {
      const m = P2_MOVES[mi];
      const face = (m / 3) | 0;
      if (faceBlocked(face, lastFace)) continue;
      path.push(m);
      if (dfs(CP_MOVE[c * 10 + mi], EP_MOVE[e * 10 + mi], SP_MOVE[s * 10 + mi], d + 1, face)) return true;
      path.pop();
      if (found !== null || !nodesLeft()) return found !== null;
    }
    return false;
  };
  dfs(cp, ep, sp, 0, -1);
  return found;
}

// Phase 1: enumerate phase-1 solutions of exactly length d1 (G1 states) and
// try phase 2 on each with the moves that remain under maxTotal. Returns
// the first complete solution found, or null.
function searchTotal(
  start: { twist: number; flip: number; slice: number; cube: { cp: number[]; co: number[]; ep: number[]; eo: number[] } },
  maxTotal: number,
  maxP1Tries: number,
): number[] | null {
  const h1 = Math.max(
    TWIST_SLICE[start.twist * 495 + start.slice],
    FLIP_SLICE[start.flip * 495 + start.slice],
  );
  const d1Max = Math.min(12, maxTotal);
  for (let d1 = h1; d1 <= d1Max; d1++) {
    let tries = 0;
    let answer: number[] | null = null;
    let stopEnum = false;
    const path: number[] = [];
    const dfs = (tw: number, fl: number, sl: number, d: number, lastFace: number): void => {
      if (answer !== null || !nodesLeft() || stopEnum) return;
      budget.used++;
      const h = Math.max(TWIST_SLICE[tw * 495 + sl], FLIP_SLICE[fl * 495 + sl]);
      if (d + h > d1) return;
      if (d === d1) {
        if (tw === 0 && fl === 0 && sl === 0) {
          // A phase-1 solution: run phase 2 on the cube it leaves behind,
          // but only when its lower bound fits in the moves that remain.
          tries++;
          if (tries > maxP1Tries) {
            stopEnum = true;
            return;
          }
          const after = {
            cp: start.cube.cp.slice(),
            co: start.cube.co.slice(),
            ep: start.cube.ep.slice(),
            eo: start.cube.eo.slice(),
          };
          for (const m of path) applyMove(after, m);
          const cp = permIndex(after.cp, 8);
          const ep = permIndex(after.ep.slice(0, 8), 8);
          const sp = permIndex(after.ep.slice(8, 12).map((v) => v - 8), 4);
          const h2 = Math.max(CP_SLICE[cp * 24 + sp], EP_SLICE[ep * 24 + sp]);
          if (d1 + h2 > maxTotal) return;
          const p2 = phase2Search(cp, ep, sp, maxTotal - d1);
          if (p2 !== null) answer = path.concat(p2);
        }
        return;
      }
      for (let m = 0; m < 18; m++) {
        const face = (m / 3) | 0;
        if (faceBlocked(face, lastFace)) continue;
        path.push(m);
        dfs(TWIST_MOVE[tw * 18 + m], FLIP_MOVE[fl * 18 + m], SLICE_MOVE[sl * 18 + m], d + 1, face);
        path.pop();
        if (answer !== null || !nodesLeft()) return;
      }
    };
    dfs(start.twist, start.flip, start.slice, 0, -1);
    if (answer !== null) return answer;
    if (!nodesLeft()) return null;
  }
  return null;
}

// Merge or cancel adjacent turns of the same face (U U -> U2, U U' -> none,
// U2 U2 -> none). The search never makes these, but a phase-1 tail and a
// phase-2 head can meet on one face.
function shorten(moves: number[]): number[] {
  const out: number[] = [];
  // Quarter turns a move is worth: quarter = 1, half = 2, counter = 3.
  const quarters = (m: number): number => [1, 2, 3][m % 3];
  for (const m of moves) {
    if (out.length > 0 && ((out[out.length - 1] / 3) | 0) === ((m / 3) | 0)) {
      const prev = out.pop() as number;
      const total = (quarters(prev) + quarters(m)) % 4;
      if (total === 1) out.push(((m / 3) | 0) * 3 + 0);
      else if (total === 2) out.push(((m / 3) | 0) * 3 + 1);
      else if (total === 3) out.push(((m / 3) | 0) * 3 + 2);
    } else {
      out.push(m);
    }
  }
  return out;
}

/** Solve one cube. Node budget is fixed, so the run is deterministic. */
function solveCube(
  cube: { cp: number[]; co: number[]; ep: number[]; eo: number[] },
  nodeBudget: number,
): number[] {
  const start = {
    twist: twistOf(cube.co),
    flip: flipOf(cube.eo),
    slice: sliceOf(cube.ep),
    cube,
  };
  budget.used = 0;
  budget.limit = nodeBudget;
  // Pass 1: any solution up to 22 moves (the house baseline's bar).
  let best = searchTotal(start, 22, 50000);
  if (best === null) {
    // Should not happen; fall back to a longer search with the same budget.
    budget.limit = nodeBudget * 2;
    best = searchTotal(start, 24, 50000);
  }
  if (best === null) return [];
  best = shorten(best);
  // Pass 2: try to beat the best length found, one move at a time, while
  // the cube's fixed node budget allows another pass.
  const perPass = Math.max(20000, Math.floor(nodeBudget / 6));
  while (best.length > 16 && budget.used < 50000000) {
    budget.limit = budget.used + perPass;
    const sol = searchTotal(start, best.length - 1, 50000);
    if (sol === null) break;
    const s = shorten(sol);
    if (s.length < best.length) best = s;
    else break;
  }
  // Verify by replaying on the scrambled cube with this solver's own model.
  const check = {
    cp: cube.cp.slice(),
    co: cube.co.slice(),
    ep: cube.ep.slice(),
    eo: cube.eo.slice(),
  };
  for (const m of best) applyMove(check, m);
  if (!isSolved(check)) return [];
  return best;
}

// ---------------------------------------------------------------- entry point
function main(): void {
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  buildTables();
  const NODE_BUDGET_PER_CUBE = 100000000;
  for (const id of readdirSync(I).sort()) {
    const text = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
    const cube = cubeFromFacelets(text);
    let moves: number[] = [];
    if (cube !== null) moves = solveCube(cube, NODE_BUDGET_PER_CUBE);
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
  }
}

main();
