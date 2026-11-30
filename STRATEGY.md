# Strategy

## The problem

Ten scrambled cubes per set, each a random 16–18 move scramble (par 14–16).
Score per cube: `200 + 800 * min(1, par/moves)^2`. The paid bar sits just
below the optimal ceiling (~835,615 vs a ~843,270 ceiling on the practice
set), so ~9 of 10 cubes must be solved at (near-)optimal length. One
60-second wall budget covers all ten cubes; two executions must be
byte-identical, so every search budget is counted in nodes, never seconds.

## The approach: WASM two-phase across six axes

The entry is a Kociemba two-phase solver compiled to WebAssembly
(AssemblyScript), run over six views of each cube — three U/D axis choices
times the cube and its inverse — keeping the shortest solution found. The
pure-TypeScript v1 solver stays as a fallback if the .wasm cannot load.

1. **Multi-try phase 1.** For each phase-1 depth, the solver enumerates
   many phase-1 leaves (randomized order, fixed seed) and runs a real
   phase-2 search per promising leaf, keeping the shortest TRUE total.
   Leaves are ranked by true phase-2 length, never by the phase-2 lower
   bound alone (that bound underestimates by 4–6 moves and misleads).
2. **Six axes.** The same search runs with three choices of U/D axis and
   on the cube and its inverse (the inverse often yields a shorter
   two-phase split). Axis changes are exact symmetries (rotate positions +
   rename colours), so a solution in a rotated frame maps back to a valid
   solution of the original cube.
3. **Fixed node budgets.** A guarantee pass locks in a first solution with
   a small budget; the improve pass then spends the remaining budget
   (1000 tries per depth, 60M-node cap per cube). No clock, no randomness
   beyond the fixed seed, no environment-dependent branching.

## Why v3 is slower on purpose

v2 (3000 tries/depth) scored 740,829 grade-local but took ~41 s for ten
cubes and TIMED OUT on the grader's 60 s wall (1 CPU / 512 MB). v3 halves
the improve pass twice — 3000 → 1500 → 1000 tries/depth — to fit the wall:
~20 s for ten cubes grade-local, inside the grader's own guidance of about
a third of the budget. The cost is ~20k points (720,319 vs 740,829). A
finished entry that scores is worth more than a faster-scored entry that
times out and scores 0.

## Guarantees

- **A solution is always found first.** The guarantee pass (first
  solution, enumerating phase-1 leaves at each depth until one works)
  locks in a solution before any improvement budget is spent.
- **Determinism.** Fixed node budgets and a fixed PRNG seed; grade-local
  replays byte for byte. No `Date`, no `Math.random`, no clock cutoffs.
- **Runtime.** About 2 s of table generation + ~18 s of search for ten
  cubes grade-local (~20 s total), with the same ~20 s measured on three
  extra generated sets (30 unseen cubes).

## Tables

Kociemba coordinates (twist 2187, flip 2048, slice-edge permutation 11880,
corner/edge permutations 20160/20160/1320/1320) with move tables and
breadth-first pruning tables, generated once at runtime with a queue BFS
(visiting each entry once). Nothing is embedded: the repository stays small
(~96 KB) and the tables are rebuilt identically on every run. The pruning
tables measure distance to the solved state (twist/flip 0, slice
combination 494 = slice edges in the slice).

## What was measured (grade-local, --worktree)

- Practice set: **720,319** (moves 16, 17, 18, 20, 18, 19, 20, 19, 20, 17;
  mean 18.4), 19.7 s / 20.3 s per execution, L1 regrade byte-identical.
  v2 was 740,829 at ~41 s (timed out on the grader); v1 (pure TS) 657,475.
- Three extra generated sets (30 cubes): 762,012 / 745,168 / 709,727 at
  18.5 s / 20.5 s / 19.8 s — timing generalizes to unseen draws.
- Paid bar 835,615 (mean ~16.5) is out of reach for two-phase: v3 is a
  finished, ranked entry, not a paid-place entry. Reported honestly.

## What was NOT done

- No optimal solver: every optimal route measured (IDA* + PDBs, NISS, D4h
  symmetry, mature-solver ports, Kociemba-optimal prototype) fails the
  60 s / 1 MiB constraints — see NOTES.md in the work directory.
- No clock-based cutoffs anywhere in the entry.
