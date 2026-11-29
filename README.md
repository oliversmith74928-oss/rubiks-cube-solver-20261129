# Two-Phase Cube Solver

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/oliversmith74928-oss/rubiks-cube-solver-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/oliversmith74928-oss/rubiks-cube-solver-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

A Rubik's Cube solver written from scratch for the make.fun bounty
"Build the best Rubik's Cube solver, 29 November 2026". It answers a set
of 10 scrambled cubes in one run, writing a short move string for each.

## Approach

The solver is a two-phase (Kociemba-style) search, implemented from
scratch in a single `main.ts` (Node 22, standard library only):

- **Cube model** — a cubie representation (corner/edge permutation and
  orientation) with the 18 half-turn-metric moves, parsed from the
  54-letter Kociemba facelet string.
- **Coordinates** — phase 1 tracks corner twist (2187), edge flip (2048)
  and the E-slice combination (495); phase 2 tracks corner permutation
  (40320), U/D edge permutation (40320) and E-slice permutation (24).
- **Pruning tables** — all built at start-up by breadth-first search
  from the move tables (twist×slice, flip×slice, corner×slice,
  edge×slice), so nothing large is shipped: the repository holds code
  only, no lookup data.
- **Search** — phase-1 IDA\* enumerates subgroup states at increasing
  depth; each is completed by a phase-2 IDA\* within the remaining
  length. An improvement loop then re-searches for one move shorter,
  until the length stops improving. Every search is bounded by fixed
  node counts (never the wall clock, never randomness), so two runs on
  the same set produce byte-identical output. Every solution is
  verified by replaying it on the scrambled cube before it is written.

## Running it

```
node main.ts
```

It reads `$MAKEFUN_INPUT_DIR/<id>/cube.txt` (default `/input`) and
writes `$MAKEFUN_OUTPUT_DIR/<id>/solution.txt` (default `/output`) for
each instance. A full set of 10 cubes takes about 11 seconds on one CPU,
inside the 60-second wall budget.

## Practice-set score

Graded locally with the kit's grader on the practice set: **658,015**,
strictly above the house baseline's 564,967. All 10 instances answered
(passed), with per-instance solutions of 16–21 moves (i001: 16, i002: 21,
i003: 20, i004: 21, i005: 19, i006: 20, i007: 20, i008: 19, i009: 20,
i010: 20), and two runs produce byte-identical output.
