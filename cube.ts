// Cube model for the rubiks-cube-solver-01-run-20261129 bounty.
// Written from scratch in this session: a cubie state (corner/edge
// permutation + orientation), the 18 moves derived from the geometry of
// the six quarter turns, and conversion to/from the 54-letter facelet
// string (faces U R F D L B, Kociemba order). No code copied from any
// other solver; the quarter-turn tables below were derived by hand from
// the cube's geometry and checked against the invariants (each face to
// the fourth power is identity, opposite faces commute).

export interface Cubie {
  cp: number[]; // corner permutation: cubie now in slot i
  co: number[]; // corner orientation (0..2)
  ep: number[]; // edge permutation: cubie now in slot i
  eo: number[]; // edge orientation (0..1)
}

export const FACES = 'URFDLB';

// Corner slots: 0 URF, 1 UFL, 2 ULB, 3 UBR, 4 DFR, 5 DLF, 6 DBL, 7 DRB.
// Edge slots:   0 UR, 1 UF, 2 UL, 3 UB, 4 DR, 5 DF, 6 DL, 7 DB,
//               8 FR, 9 FL, 10 BL, 11 BR.
//
// A quarter turn is read as: the cubie now in slot `to` came from slot
// BASIC_CP[face][to], twisted by BASIC_CO[face][to] (corners) or flipped
// by BASIC_EO[face][to] (edges). A clockwise turn is viewed looking
// straight at the face being turned.
const BASIC_CP: number[][] = [
  [3, 0, 1, 2, 4, 5, 6, 7], // U: UBR URF UFL ULB
  [4, 1, 2, 0, 7, 5, 6, 3], // R: URF<-DFR, UBR<-URF, DFR<-DRB, DRB<-UBR
  [1, 5, 2, 3, 0, 4, 6, 7], // F: UFL URF DFR DLF
  [0, 1, 2, 3, 5, 6, 7, 4], // D: DFR<-DLF, DLF<-DBL, DBL<-DRB, DRB<-DFR
  [0, 2, 6, 3, 4, 1, 5, 7], // L: UFL<-ULB, ULB<-DBL, DLF<-UFL, DBL<-DLF
  [0, 1, 3, 7, 4, 5, 2, 6], // B: ULB<-UBR, UBR<-DRB, DBL<-ULB, DRB<-DBL
];
const BASIC_CO: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0], // U twists nothing
  [2, 0, 0, 1, 1, 0, 0, 2], // R
  [1, 2, 0, 0, 2, 1, 0, 0], // F
  [0, 0, 0, 0, 0, 0, 0, 0], // D twists nothing
  [0, 1, 2, 0, 0, 2, 1, 0], // L
  [0, 0, 1, 2, 0, 0, 2, 1], // B
];
const BASIC_EP: number[][] = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], // U: UR<-UB, UF<-UR, UL<-UF, UB<-UL
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], // R: UR<-FR, FR<-DR, DR<-BR, BR<-UR
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], // F: UF<-FL, FL<-DF, DF<-FR, FR<-UF
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], // D: DR<-DF, DF<-DL, DL<-DB, DB<-DR
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], // L: UL<-BL, BL<-DL, DL<-FL, FL<-UL
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], // B: UB<-BR, BR<-DB, DB<-BL, BL<-UB
];
const BASIC_EO: number[][] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // U flips nothing
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // R flips nothing
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0], // F flips UF, DF, FR, FL
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // D flips nothing
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // L flips nothing
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1], // B flips UB, DB, BL, BR
];

// The 18 moves: move m = face * 3 + power, power 0 = quarter, 1 = half,
// 2 = counter-quarter. Each is built by composing its face's quarter
// turn with itself.
export const MOVE_CP: number[][] = [];
export const MOVE_CO: number[][] = [];
export const MOVE_EP: number[][] = [];
export const MOVE_EO: number[][] = [];
for (let f = 0; f < 6; f++) {
  let cp = [0, 1, 2, 3, 4, 5, 6, 7];
  let co = [0, 0, 0, 0, 0, 0, 0, 0];
  let ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  let eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let p = 0; p < 3; p++) {
    const ncp = new Array<number>(8);
    const nco = new Array<number>(8);
    const nep = new Array<number>(12);
    const neo = new Array<number>(12);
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
    cp = ncp;
    co = nco;
    ep = nep;
    eo = neo;
    MOVE_CP.push(cp.slice());
    MOVE_CO.push(co.slice());
    MOVE_EP.push(ep.slice());
    MOVE_EO.push(eo.slice());
  }
}

export function moveName(m: number): string {
  return FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
}

/** Apply move m in place. */
export function applyMove(s: Cubie, m: number): void {
  const ncp = new Array<number>(8);
  const nco = new Array<number>(8);
  const nep = new Array<number>(12);
  const neo = new Array<number>(12);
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
  s.cp = ncp;
  s.co = nco;
  s.ep = nep;
  s.eo = neo;
}

export function solvedCube(): Cubie {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

export function cloneCube(s: Cubie): Cubie {
  return { cp: s.cp.slice(), co: s.co.slice(), ep: s.ep.slice(), eo: s.eo.slice() };
}

export function isSolved(s: Cubie): boolean {
  for (let i = 0; i < 8; i++) if (s.cp[i] !== i || s.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (s.ep[i] !== i || s.eo[i] !== 0) return false;
  return true;
}

// Facelet positions (Kociemba order: faces U R F D L B, nine facelets
// each, row by row as seen from outside). Each corner/edge lists the
// facelet indices of its three/two stickers in the order of the colour
// string below.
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
export function cubeFromFacelets(s: string): Cubie | null {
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
    const j = CORNER_COLOR.findIndex(
      (cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2,
    );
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
export function cubeToFacelets(c: Cubie): string {
  const out = new Array<string>(54);
  for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
  for (let i = 0; i < 8; i++)
    for (let n = 0; n < 3; n++)
      out[CORNER_FACELET[i][(n + c.co[i]) % 3]] = CORNER_COLOR[c.cp[i]][n];
  for (let i = 0; i < 12; i++)
    for (let n = 0; n < 2; n++)
      out[EDGE_FACELET[i][(n + c.eo[i]) % 2]] = EDGE_COLOR[c.ep[i]][n];
  return out.join('');
}
