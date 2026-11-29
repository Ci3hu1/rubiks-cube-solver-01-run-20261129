# Rubik's Cube Solver — make.fun entry (rubiks-cube-solver-01)

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Ci3hu1/rubiks-cube-solver-01-run-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Ci3hu1/rubiks-cube-solver-01-run-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A Kociemba two-phase solver in pure TypeScript (stdlib only, no dependencies),
written from scratch for this bounty. It beats the house baseline (two-phase
1.0.0, first solution ≤ 22 moves) by searching harder, not by searching
differently: multi-try phase 1, shortest phase 2 per candidate, three U/D
axes, all under a fixed node budget so two runs are byte-identical.

## Usage

```
node main.ts            # reads /input/<id>/cube.txt, writes /output/<id>/solution.txt
```

Local run on the practice set:

```
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `main.ts` — entrypoint: reads every cube, writes every solution.
- `src/cube.ts` — cubie model, facelet parsing, the 18 moves, whole-cube rotations.
- `src/tables.ts` — Kociemba coordinates, move tables and pruning tables,
  generated once at runtime (about 5 s) and shared by all ten cubes.
- `src/search.ts` — two-phase search: multi-try phase 1, deepening phase 2,
  three axes, fixed node budget.
- `src/solve.ts` — per-cube budget (20,000,000 nodes).
- `tests/test.ts` — unit tests + practice-set solve, verified against the
  kit's own checker model. Run: `node tests/test.ts`.

## Results (practice set, 10 cubes)

| | mean moves | score |
|---|---|---|
| House baseline (two-phase 1.0.0) | 21.8 | 564,967 |
| This entry (v1) | 19.9 | 657,475 |

Per-cube moves (par in brackets): 16 [14], 21 [15], 20 [14], 20 [14],
19 [16], 20 [14], 20 [14], 19 [15], 20 [16], 21 [15].

## Determinism

The search budget is a node count, never a duration. No clock, no
randomness, no environment input affects the output. Two runs on the same
set produce byte-identical `solution.txt` files (verified in tests).

## License

MIT. See `LICENSE`.
