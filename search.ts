// Two-phase (Kociemba-style) IDA* search, written from scratch.
// Phase 1 drives the cube into the G1 subgroup (twist 0, flip 0, slice 0)
// using all 18 moves; phase 2 finishes inside G1 with its 10 moves.
// Both phases are depth-limited DFS guided by the paired pruning tables
// from tables.ts. Every search is bounded by a fixed NODE count — never
// the wall clock, never randomness — so two runs on the same set produce
// byte-identical output.
import {
  applyMove, cloneCube, isSolved,
  type Cubie,
} from './cube.ts';
import {
  P2_MOVES, flipOf, permIndex, sliceOf, twistOf,
  type Tables,
} from './tables.ts';

// Opposite faces: U<->D, R<->L, F<->B. A move is skipped when its face
// equals the previous move's face, or when it is the lower face of an
// opposite pair after the higher one (so U then D is kept, D then U is
// not). This keeps every move sequence in one canonical order.
const OPP = [3, 4, 5, 0, 1, 2];
function faceBlocked(face: number, lastFace: number): boolean {
  if (lastFace < 0) return false;
  if (face === lastFace) return true;
  return OPP[face] === lastFace && face < lastFace;
}

// Shared node budget: counts every search node visited.
export interface Budget { used: number; limit: number; }
function nodesLeft(b: Budget): boolean { return b.used < b.limit; }

export interface StartCoords {
  twist: number;
  flip: number;
  slice: number;
  cube: Cubie;
}

export function startCoordsOf(cube: Cubie): StartCoords {
  return { twist: twistOf(cube.co), flip: flipOf(cube.eo), slice: sliceOf(cube.ep), cube };
}

// Phase 2: depth-limited DFS inside G1. Returns the phase-2 move list
// that solves (cp, ep, sp), or null when none fits in maxD.
function phase2Search(
  t: Tables, cp: number, ep: number, sp: number, maxD: number, b: Budget,
): number[] | null {
  const path: number[] = [];
  let found: number[] | null = null;
  const dfs = (c: number, e: number, s: number, d: number, lastFace: number): boolean => {
    if (found !== null || !nodesLeft(b)) return found !== null;
    b.used++;
    const h = Math.max(t.cpSlice[c * 24 + s], t.epSlice[e * 24 + s]);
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
      if (dfs(t.cpMove[c * 10 + mi], t.epMove[e * 10 + mi], t.spMove[s * 10 + mi], d + 1, face)) return true;
      path.pop();
      if (found !== null || !nodesLeft(b)) return found !== null;
    }
    return false;
  };
  dfs(cp, ep, sp, 0, -1);
  return found;
}

// Search for a complete solution of at most maxTotal moves. Phase 1 is
// enumerated at increasing depth d1; every G1 state reached is completed
// by phase 2 within the moves that remain. Returns the first complete
// solution found, or null when the node budget runs out first.
export function searchTotal(
  t: Tables, start: StartCoords, maxTotal: number, maxP1Tries: number, b: Budget,
): number[] | null {
  const h1 = Math.max(
    t.twistSlice[start.twist * 495 + start.slice],
    t.flipSlice[start.flip * 495 + start.slice],
  );
  const d1Max = Math.min(12, maxTotal);
  for (let d1 = h1; d1 <= d1Max; d1++) {
    let tries = 0;
    let answer: number[] | null = null;
    let stopEnum = false;
    const path: number[] = [];
    const dfs = (tw: number, fl: number, sl: number, d: number, lastFace: number): void => {
      if (answer !== null || !nodesLeft(b) || stopEnum) return;
      b.used++;
      const h = Math.max(t.twistSlice[tw * 495 + sl], t.flipSlice[fl * 495 + sl]);
      if (d + h > d1) return;
      if (d === d1) {
        if (tw === 0 && fl === 0 && sl === 0) {
          tries++;
          if (tries > maxP1Tries) {
            stopEnum = true;
            return;
          }
          const after = cloneCube(start.cube);
          for (const m of path) applyMove(after, m);
          const cp = permIndex(after.cp, 8);
          const ep = permIndex(after.ep.slice(0, 8), 8);
          const sp = permIndex(after.ep.slice(8, 12).map((v) => v - 8), 4);
          const h2 = Math.max(t.cpSlice[cp * 24 + sp], t.epSlice[ep * 24 + sp]);
          if (d1 + h2 > maxTotal) return;
          const p2 = phase2Search(t, cp, ep, sp, maxTotal - d1, b);
          if (p2 !== null) answer = path.concat(p2);
        }
        return;
      }
      for (let m = 0; m < 18; m++) {
        const face = (m / 3) | 0;
        if (faceBlocked(face, lastFace)) continue;
        path.push(m);
        dfs(t.twistMove[tw * 18 + m], t.flipMove[fl * 18 + m], t.sliceMove[sl * 18 + m], d + 1, face);
        path.pop();
        if (answer !== null || !nodesLeft(b)) return;
      }
    };
    dfs(start.twist, start.flip, start.slice, 0, -1);
    if (answer !== null) return answer;
    if (!nodesLeft(b)) return null;
  }
  return null;
}

// Merge or cancel adjacent turns of the same face (U U -> U2, U U' -> none,
// U2 U2 -> none). The search never makes these, but a phase-1 tail and a
// phase-2 head can meet on one face.
export function shorten(moves: number[]): number[] {
  const out: number[] = [];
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

/** Solve one cube within a fixed node budget. Always returns a verified
 * solution (empty only when no solution was found at all). */
export function solveCube(cube: Cubie, t: Tables, nodeBudget: number): number[] {
  const start = startCoordsOf(cube);
  const b: Budget = { used: 0, limit: nodeBudget };
  // Pass 1: any solution up to 22 moves.
  let best = searchTotal(t, start, 22, 200000, b);
  if (best === null) {
    // Should not happen; fall back to a longer search with more budget.
    b.limit = nodeBudget * 2;
    best = searchTotal(t, start, 24, 200000, b);
  }
  if (best === null) return [];
  best = shorten(best);
  // Pass 2: try to beat the best length found, one move at a time, while
  // the cube's fixed node budget allows another pass. Each attempt gets a
  // third of the budget: a shorter solution typically needs tens of
  // millions of nodes to surface (measured on the practice set), so a
  // thin slice would run out before finding it. Note the loop stops at
  // the first failed length: shorter lengths below a failed one were
  // measured to be unreachable for this two-phase search (phase-1 depth
  // capped at 12), so there is nothing to gain by stepping further down.
  const perPass = Math.max(20000, Math.floor(nodeBudget / 3));
  while (best.length > 16 && b.used + perPass <= nodeBudget) {
    b.limit = b.used + perPass;
    const sol = searchTotal(t, start, best.length - 1, 200000, b);
    if (sol === null) break;
    const s = shorten(sol);
    if (s.length < best.length) best = s;
    else break;
  }
  // Verify by replaying on the scrambled cube with this solver's own model.
  const check = cloneCube(cube);
  for (const m of best) applyMove(check, m);
  if (!isSolved(check)) return [];
  return best;
}
