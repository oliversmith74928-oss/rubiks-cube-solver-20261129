// Entry point: read $MAKEFUN_INPUT_DIR/<id>/cube.txt (default /input),
// solve each cube with the two-phase search, and write
// $MAKEFUN_OUTPUT_DIR/<id>/solution.txt (default /output) for each.
// Node 22, standard library only, no network, no clock, no randomness:
// every search is bounded by fixed node counts, so two runs on the same
// set produce byte-identical output.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cubeFromFacelets, moveName } from './cube.ts';
import { solveCube } from './search.ts';
import { buildTables } from './tables.ts';

// Fixed node budget per cube: the whole 10-cube set stays well inside the
// 60-second wall budget on one CPU while still finding short solutions
// (measured ~16s for a full practice set, including table build-up).
const NODE_BUDGET_PER_CUBE = 100000000;

function main(): void {
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const tables = buildTables();
  for (const id of readdirSync(I).sort()) {
    // Only instance directories carry a cube.txt; skip stray files.
    if (!statSync(join(I, id)).isDirectory()) continue;
    const text = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
    const cube = cubeFromFacelets(text);
    let moves: number[] = [];
    if (cube !== null) moves = solveCube(cube, tables, NODE_BUDGET_PER_CUBE);
    mkdirSync(join(O, id), { recursive: true });
    writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
  }
}

main();
