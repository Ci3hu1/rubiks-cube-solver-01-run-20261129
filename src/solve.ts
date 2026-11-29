// Per-cube orchestration: one cube, one fixed node budget, via the
// two-phase search. The budget is a node count, never a duration, so the
// result is identical on every run and every machine.
//
// Calibrated on the build VM (Node 24, shared CPU): the search runs at
// roughly 8.5M nodes/second, so 20M nodes is about 2.3 seconds per cube,
// about 23 seconds for a set of ten in the worst case (every cube spending
// its whole budget), plus about 5 seconds of table generation -- comfortably
// inside the 60-second wall budget with margin for the slower grader.
import { Cube } from './cube.ts';
import type { Tables } from './tables.ts';
import { solveCube } from './search.ts';

export const NODE_BUDGET_PER_CUBE = 20_000_000;

/** Solve one cube; returns move numbers, or null when nothing was found. */
export function solveOne(cube: Cube, tables: Tables, nodeBudget: number): number[] | null {
  return solveCube(cube, tables, nodeBudget).moves;
}
