# Deep Two-Phase Cube Solver

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/oliversmith74928-oss/rubiks-cube-solver-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/oliversmith74928-oss/rubiks-cube-solver-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A Rubik's Cube solver written from scratch for the make.fun bounty
"Build the best Rubik's Cube solver, 29 November 2026". It answers a set
of 10 scrambled cubes in one run, writing a short move string for each.

## Approach

A two-phase (Kociemba-style) search, implemented from scratch in
TypeScript (Node 22, standard library only), split into small modules:

- **cube.ts** — cubie model (corner/edge permutation and orientation)
  with the 18 half-turn-metric moves, parsed from the 54-letter
  Kociemba facelet string.
- **tables.ts** — coordinate encodings and move tables, plus the
  pruning tables, all built at start-up by breadth-first search.
- **search.ts** — phase-1 IDA\* into the G1 subgroup, phase-2 IDA\*
  to solved, then an improvement loop that re-searches for one move
  shorter while the fixed node budget allows.
- **main.ts** — CLI glue: reads `$MAKEFUN_INPUT_DIR/<id>/cube.txt`
  and writes `$MAKEFUN_OUTPUT_DIR/<id>/solution.txt` for each cube.

Phase 1 tracks corner twist (2187), edge flip (2048) and the E-slice
combination (495); phase 2 tracks corner permutation (40320), U/D
edge permutation (40320) and E-slice permutation (24). Every search is
bounded by fixed node counts (never the wall clock, never randomness),
so two runs on the same set produce byte-identical output, and every
solution is verified by replaying it on the scrambled cube before it
is written. The repository holds code only — no lookup tables are
shipped; all pruning tables are generated at run time.

## Running it

```
node main.ts
```

## Practice-set score

Graded locally with the kit's grader on the practice set: **662,198**,
strictly above the house baseline's 564,967. All 10 instances answered,
with per-instance solutions of 16–21 moves (i001: 16, i002: 20,
i003: 20, i004: 21, i005: 19, i006: 20, i007: 20, i008: 19, i009: 20,
i010: 20). Two runs produce byte-identical output, and a full set of
10 cubes takes about 17 seconds on one CPU, inside the 60-second wall
budget.
