// Kociemba two-phase search with multi-try phase 1 and deepening phase 2,
// written from scratch for this entry.
//
// The house baseline takes the FIRST phase-1 solution at the smallest depth
// and the FIRST phase-2 solution for it. This solver instead enumerates
// several phase-1 solutions at every depth, solves phase 2 to its shortest
// length for each, and keeps the shortest total, across three choices of
// U/D axis. Everything is bounded by a FIXED NODE COUNT per cube (never by
// wall clock), so two runs are byte-identical.

import { Cube, ORIENTATIONS, moveName } from './cube.ts';
import type { Tables } from './tables.ts';
import {
  dist1, dist2, cornerParity, twistGet, flipGet, permCoordGet, mergeUrToDf,
  NEXT1, NEXT2, isPhase2Move, parityAfter,
  N_SLICE_PERM,
} from './tables.ts';

const TRACK_FRTOBR = [8, 9, 10, 11];
const TRACK_URFTODLF = [0, 1, 2, 3, 4, 5];
const TRACK_URTOUL = [0, 1, 2];
const TRACK_UBTODF = [3, 4, 5];

const TRIES_PER_DEPTH = 200;

export interface SearchResult {
  /** Move numbers in the original frame, or null when nothing was found. */
  moves: number[] | null;
  /** Search nodes spent on this cube. */
  nodes: number;
}

interface Coords {
  flip: number;
  twist: number;
  slice: number; // FRtoBR / 24 (494 when the slice edges sit in the slice)
  frToBr: number;
  parity: number;
  urfToDlf: number;
  urToUl: number;
  ubToDf: number;
}

function coordsOf(cube: Cube): Coords {
  const frToBr = permCoordGet(cube.ep, TRACK_FRTOBR);
  return {
    flip: flipGet(cube.eo),
    twist: twistGet(cube.co),
    slice: (frToBr / N_SLICE_PERM) | 0,
    frToBr,
    parity: cornerParity(cube.cp),
    urfToDlf: permCoordGet(cube.cp, TRACK_URFTODLF),
    urToUl: permCoordGet(cube.ep, TRACK_URTOUL),
    ubToDf: permCoordGet(cube.ep, TRACK_UBTODF),
  };
}

/**
 * Solve one cube. `nodeBudget` is the total node allowance for this cube;
 * `maxLen` caps the solution length sought (23 = any solution up to 22).
 * Returns the shortest solution found within the budget.
 */
export function solveCube(cube: Cube, t: Tables, nodeBudget: number, maxLen = 23): SearchResult {
  const state = {
    best: null as number[] | null,
    bestLen: maxLen,
    spent: 0,
    stop: false,
  };
  const path = new Int8Array(64);

  // Phase 2: iterative-deepening DFS from a phase-1 end state. `d1` moves
  // are already in path[0..d1); this fills path[d1..d1+togo) and records a
  // solution when the cube reaches the identity in exactly `togo` moves.
  function phase2(
    depth: number, togo: number,
    urToDf: number, urfToDlf: number, frToBr: number, parity: number, last: number,
  ): boolean {
    if (++state.spent > state.budget) { state.stop = true; return false; }
    if (togo === 0) {
      return dist2(t, urToDf, urfToDlf, frToBr % N_SLICE_PERM, parity) === 0;
    }
    if (dist2(t, urToDf, urfToDlf, frToBr % N_SLICE_PERM, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1,
        t.urToDfMove[urToDf * 18 + m],
        t.urfToDlfMove[urfToDlf * 18 + m],
        t.frToBrMove[frToBr * 18 + m],
        parityAfter(parity, m), (m / 3) | 0)) return true;
      if (state.stop) return false;
    }
    return false;
  }

  // Try phase 2 for the phase-1 solution in path[0..d1): iterate d2 from
  // its lower bound while the total stays under the best length found.
  // `start` is the cube's starting coordinates; the subgroup state is found
  // by replaying the phase-1 path through the move tables.
  function startPhase2(d1: number, start: Coords): void {
    let urfToDlf = start.urfToDlf;
    let frToBr = start.frToBr;
    let parity = start.parity;
    let urToUl = start.urToUl;
    let ubToDf = start.ubToDf;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urfToDlf = t.urfToDlfMove[urfToDlf * 18 + m];
      frToBr = t.frToBrMove[frToBr * 18 + m];
      parity = parityAfter(parity, m);
      urToUl = t.urToUlMove[urToUl * 18 + m];
      ubToDf = t.ubToDfMove[ubToDf * 18 + m];
    }
    const urToDf = mergeUrToDf(urToUl, ubToDf);
    if (urToDf < 0) return; // cannot happen for a genuine phase-1 end state
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(t, urToDf, urfToDlf, frToBr % N_SLICE_PERM, parity);
    for (let d2 = d2min; d1 + d2 < state.bestLen; d2++) {
      if (phase2(d1, d2, urToDf, urfToDlf, frToBr, parity, last)) {
        state.best = Array.from(path.subarray(0, d1 + d2));
        state.bestLen = d1 + d2;
        return;
      }
      if (state.stop) return;
    }
  }

  // Phase 1: depth-first enumeration of solutions of exactly `togo` moves
  // reaching the subgroup. Every solution found is handed to phase 2
  // (unless `firstOnly`, which stops after the first complete solution).
  // `tries.left` caps how many phase-1 solutions are tried at this depth.
  function phase1(
    depth: number, togo: number, flip: number, twist: number, slice: number,
    last: number, tries: { left: number }, firstOnly: boolean, start: Coords,
  ): void {
    if (++state.spent > state.budget) { state.stop = true; return; }
    if (togo === 0) {
      if (dist1(t, flip, twist, slice) === 0 && (depth === 0 || !isPhase2Move(path[depth - 1]))) {
        tries.left--;
        startPhase2(depth, start);
      }
      return;
    }
    if (dist1(t, flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1,
        t.flipMove[flip * 18 + m],
        t.twistMove[twist * 18 + m],
        (t.frToBrMove[slice * 24 * 18 + m] / N_SLICE_PERM) | 0,
        (m / 3) | 0, tries, firstOnly, start);
      if (state.stop || tries.left <= 0) return;
      if (firstOnly && state.best !== null) return;
    }
  }

  // One orientation's search: enumerate phase-1 depths from 0 upward while
  // a shorter total is still possible, spending at most `budget` nodes.
  // The shared `state.budget` is narrowed for the duration, then restored.
  function searchOrientation(
    start: Coords, budget: number, firstOnly: boolean, triesPerDepth: number,
  ): void {
    const outerBudget = state.budget;
    state.budget = Math.min(outerBudget, state.spent + budget);
    state.stop = false;
    for (let d1 = 0; d1 < state.bestLen && !state.stop; d1++) {
      const tries = { left: triesPerDepth };
      phase1(0, d1, start.flip, start.twist, start.slice, 6, tries, firstOnly, start);
      if (firstOnly && state.best !== null) break;
    }
    state.budget = outerBudget;
    state.stop = false;
  }

  // --- driver ---------------------------------------------------------------
  state.budget = nodeBudget;
  const base = coordsOf(cube);
  // 1) Guarantee pass: first solution, small budget (baseline-style).
  // Like the baseline, this enumerates EVERY phase-1 solution at each depth
  // until one yields a phase-2 solution -- stopping after the first leaf
  // would miss the working prefix, as the first leaf is often a dead end.
  searchOrientation(base, Math.min(400_000, Math.max(50_000, (nodeBudget / 10) | 0)), true, Number.POSITIVE_INFINITY);
  if (state.best === null) {
    // Extremely unlikely: retry the guarantee pass with the whole budget.
    searchOrientation(base, nodeBudget, true, Number.POSITIVE_INFINITY);
  }
  if (state.best === null) return { moves: null, nodes: state.spent };
  // 2) Improve pass on the natural axis with half the remaining budget.
  // A 14-move solution already earns the maximum possible points, so stop.
  if (state.bestLen > 14) {
    searchOrientation(base, ((nodeBudget - state.spent) / 2) | 0, false, TRIES_PER_DEPTH);
  }
  // 3) The other two axes, with the rest, only while they can still improve.
  for (let axis = 1; axis < 3 && state.bestLen > 14; axis++) {
    const left = nodeBudget - state.spent;
    if (left <= 0) break;
    const o = ORIENTATIONS[axis];
    const rotated = Cube.fromFacelets(o.rotateFacelets(cube.toFacelets()));
    if (rotated === null) continue;
    const beforeLen = state.bestLen;
    searchOrientation(coordsOf(rotated), axis === 1 ? (left / 2) | 0 : left, false, TRIES_PER_DEPTH);
    if (state.bestLen < beforeLen && state.best !== null) {
      // The recorded best is in the rotated frame; map it back.
      state.best = state.best.map((m) => o.unrotateMove(m));
    }
  }
  return { moves: state.best, nodes: state.spent };
}

export const moveNames = (moves: readonly number[]): string => moves.map(moveName).join(' ');
