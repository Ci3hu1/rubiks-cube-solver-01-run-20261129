# Strategy

## The problem

Ten scrambled cubes per set, each a random 16–18 move scramble (par 14–16).
Score per cube: `200 + 800 * min(1, par/moves)^2`. A reward needs a score
STRICTLY above the house baseline — make.fun's own two-phase 1.0.0, which
takes the FIRST two-phase solution of at most 22 moves (mean 21.8 moves,
564,967 points on the practice set). One 60-second wall budget covers all
ten cubes; two executions must be byte-identical, so the search budget is
counted in nodes, never in seconds.

## The approach: search harder, not differently

A plain two-phase port ties the baseline. Three changes beat it:

1. **Multi-try phase 1.** The baseline stops at the first phase-1 solution
   at the smallest depth and the first phase-2 solution for it. This solver
   enumerates up to 200 phase-1 solutions at every depth, solves phase 2 to
   its SHORTEST length for each (iterative deepening from the phase-2 lower
   bound), and keeps the shortest total. A longer phase 1 often pays for
   itself with a much shorter phase 2.
2. **Deepening.** After a solution is found, the search continues at deeper
   phase-1 depths while a shorter total is still possible (depth < best
   length), instead of stopping at the first solution.
3. **Three axes.** The same search runs with three choices of U/D axis
   (identity, F-axis-up, R-axis-up), each an independent two-phase search
   over the same cube; the shortest of the three wins. Axis changes are
   exact symmetries (rotate positions + rename colours), so a solution in a
   rotated frame maps back to a valid solution of the original cube.

## Guarantees

- **A solution is always found first.** A guarantee pass (baseline-style,
  first solution, enumerating every phase-1 leaf at each depth until one
  works) locks in a solution before any improvement budget is spent, so no
  cube is ever left unanswered for lack of budget.
- **Determinism.** Fixed node budget per cube (20,000,000 nodes, about
  2.3 s per cube at ~8.5M nodes/s on the build VM). No `Date`, no
  `Math.random`, no environment-dependent branching.
- **Runtime.** About 5 s of table generation + at most ~23 s of search for
  ten cubes in the worst case, inside the 60 s wall budget with margin.

## Tables

Kociemba coordinates (twist 2187, flip 2048, slice-edge permutation 11880,
corner/edge permutations 20160/20160/1320/1320) with move tables and
breadth-first pruning tables, generated once at runtime with a queue BFS
(visiting each entry once, not a depth-by-depth full scan). Nothing is
embedded: the repository stays small (~30 KB) and the tables are rebuilt
identically on every run. The pruning tables measure distance to the solved
state (twist/flip 0, slice combination 494 = slice edges in the slice).

## What was measured

- Practice set: 657,475 vs baseline 564,967 (mean 19.9 vs 21.8 moves).
- Three extra generated sets (30 cubes): mean moves and score vs baseline
  measured before submitting; see NOTES.md in the work directory.
- Node calibration: ~8.5M nodes/s on the build VM (Node 24); the 20M-node
  budget leaves a ≥2x margin under the 60 s wall on the grader's 1 CPU.

## What was NOT done

- No WASM (the bounty requires JS/TS source only).
- No optimal solver (God's Number 20 is out of reach in 60 s in JS; the
  target is a strong two-phase search, not optimal solutions).
- No clock-based cutoffs anywhere in the entry.
