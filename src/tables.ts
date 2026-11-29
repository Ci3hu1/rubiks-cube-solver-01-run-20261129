// Kociemba coordinates, move tables and pruning tables, generated once at
// runtime (about a second) and shared by all ten cubes. Written from scratch
// for this entry; the coordinates are Kociemba's published ones (corner twist,
// edge flip, slice-edge permutation, corner/edge permutations of the phase-2
// subgroup), encoded here with one uniform scheme: a permutation coordinate
// is (combination index of the tracked cubies' positions) * k! + (Lehmer
// index of their order), and an orientation coordinate is a mixed-radix
// number over the first cubies, the last fixed by the orientation sum.
//
// Sizes: twist 3^7 = 2187, flip 2^11 = 2048, FRtoBR C(12,4)*4! = 11880,
// URFtoDLF C(8,6)*6! = 20160, URtoDF C(12,6)*6! restricted to phase 2
// (positions 0..7, so C(8,6)*6! = 20160), URtoUL / UBtoDF C(12,3)*3! = 1320.

import { BASIC, Cube } from './cube.ts';

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_FRTOBR = 11880;
export const N_SLICE = 495;
export const N_URFTODLF = 20160;
export const N_URTODF = 20160;
export const N_URTOUL = 1320;
export const N_UBTODF = 1320;
// In phase 2 the four slice edges sit in the four slice positions, whose
// combination index is 494 (colex of positions 8,9,10,11), so a phase-2
// FRtoBR value is 494*24 + (slice permutation 0..23).
export const SLICE_IN_PLACE = 494;
export const N_SLICE_PERM = 24;
export const N_PARITY = 2;

/** Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2. */
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;
export const isPhase2Move = (m: number): boolean => IN_MOVES2[m] === 1;

/** Quarter turns flip the corner parity; half turns do not. */
export const parityAfter = (parity: number, m: number): number =>
  (m % 3) === 1 ? parity : parity ^ 1;

// ---------------------------------------------------------------------------
// Small combinatorial helpers (my own implementations of the standard
// colex combination index and Lehmer permutation index).

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040];
export function cnk(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  if (k === 0 || k === n) return 1;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) s = (s * (n - i)) / (i + 1);
  return Math.round(s);
}

/** Colex combination index of sorted positions p[0] < ... < p[k-1]. */
export function combIndex(pos: readonly number[]): number {
  let idx = 0;
  for (let i = 0; i < pos.length; i++) idx += cnk(pos[i], i + 1);
  return idx;
}

/** Inverse of combIndex: the k positions (ascending) with the given index. */
export function combUnrank(index: number, k: number, n: number): number[] {
  const pos = new Array<number>(k);
  let rest = index;
  let top = n - 1;
  for (let i = k - 1; i >= 0; i--) {
    while (cnk(top, i + 1) > rest) top--;
    pos[i] = top;
    rest -= cnk(top, i + 1);
    top--;
  }
  return pos;
}

/** Lehmer (factorial number system) index of an ordering of 0..k-1. */
export function permIndex(order: readonly number[]): number {
  let idx = 0;
  for (let i = 0; i < order.length; i++) {
    let smaller = 0;
    for (let j = i + 1; j < order.length; j++) if (order[j] < order[i]) smaller++;
    idx += smaller * FACT[order.length - 1 - i];
  }
  return idx;
}

/** Inverse of permIndex. */
export function permUnrank(index: number, k: number): number[] {
  const pool = Array.from({ length: k }, (_, i) => i);
  const out = new Array<number>(k);
  let rest = index;
  for (let i = 0; i < k; i++) {
    const f = FACT[k - 1 - i];
    const q = (rest / f) | 0;
    rest -= q * f;
    out[i] = pool.splice(q, 1)[0];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Coordinate get/set. `tracked` is the sorted list of cubie ids the
// coordinate follows; `perm` is the full cubie permutation array (length 8
// for corners, 12 for edges). Untracked cubies fill the remaining positions
// in increasing order when setting.

export function permCoordGet(perm: readonly number[], tracked: readonly number[]): number {
  const k = tracked.length;
  const inSet = new Uint8Array(perm.length);
  for (const t of tracked) inSet[t] = 1;
  const pos: number[] = [];
  const order: number[] = [];
  for (let p = 0; p < perm.length; p++) {
    if (inSet[perm[p]]) {
      pos.push(p);
      order.push(tracked.indexOf(perm[p]));
    }
  }
  return combIndex(pos) * FACT[k] + permIndex(order);
}

export function permCoordSet(perm: number[], tracked: readonly number[], index: number): void {
  const k = tracked.length;
  const n = perm.length;
  const a = (index / FACT[k]) | 0;
  const b = index % FACT[k];
  const pos = combUnrank(a, k, n);
  const order = permUnrank(b, k);
  const placed = new Uint8Array(n);
  for (let i = 0; i < k; i++) {
    perm[pos[i]] = tracked[order[i]];
    placed[pos[i]] = 1;
  }
  let t = 0;
  for (let p = 0; p < n; p++) {
    if (placed[p]) continue;
    while (tracked.includes(t)) t++;
    perm[p] = t;
    t++;
  }
}

/** Corner twist: base-3 number over the first seven corners' orientations. */
export function twistGet(co: readonly number[]): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = 3 * v + co[i];
  return v;
}
export function twistSet(co: number[], v: number): void {
  let parity = 0;
  for (let i = 6; i >= 0; i--) {
    co[i] = v % 3;
    parity += co[i];
    v = (v / 3) | 0;
  }
  co[7] = (3 - (parity % 3)) % 3;
}

/** Edge flip: base-2 number over the first eleven edges' orientations. */
export function flipGet(eo: readonly number[]): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = 2 * v + eo[i];
  return v;
}
export function flipSet(eo: number[], v: number): void {
  let parity = 0;
  for (let i = 10; i >= 0; i--) {
    eo[i] = v % 2;
    parity += eo[i];
    v = (v / 2) | 0;
  }
  eo[11] = (2 - (parity % 2)) % 2;
}

/** Corner parity: 0 even, 1 odd (inversion count of cp, mod 2). */
export function cornerParity(cp: readonly number[]): number {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cp[j] > cp[i]) s++;
  return s % 2;
}

// Tracked cubie sets for each permutation coordinate.
const TRACK_FRTOBR = [8, 9, 10, 11];
const TRACK_URFTODLF = [0, 1, 2, 3, 4, 5];
const TRACK_URTODF = [0, 1, 2, 3, 4, 5];
const TRACK_URTOUL = [0, 1, 2];
const TRACK_UBTODF = [3, 4, 5];

// ---------------------------------------------------------------------------
// Tables. Move tables are Uint16 (every coordinate value is < 65536).
// Pruning tables are Uint8 (depths are small; 255 = unvisited).

export interface Tables {
  twistMove: Uint16Array; // [2187 * 18]
  flipMove: Uint16Array; // [2048 * 18]
  frToBrMove: Uint16Array; // [11880 * 18]
  urfToDlfMove: Uint16Array; // [20160 * 18]
  urToDfMove: Int32Array; // [20160 * 18] (32-bit: see buildMoveTable)
  urToUlMove: Uint16Array; // [1320 * 18]
  ubToDfMove: Uint16Array; // [1320 * 18]
  sliceTwist: Uint8Array; // [2187 * 495]
  sliceFlip: Uint8Array; // [2048 * 495]
  sliceUrfToDlfParity: Uint8Array; // [20160 * 24 * 2]
  sliceUrToDfParity: Uint8Array; // [20160 * 24 * 2]
}

/** The moves allowed after a move of face `last` (6 = start of a search). */
export function nextMoves(phase2: boolean, last: number): number[] {
  const out: number[] = [];
  const pool = phase2 ? MOVES2 : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  for (const m of pool) {
    const face = (m / 3) | 0;
    if (last !== 6 && (face === last || face === last - 3)) continue;
    out.push(m);
  }
  return out;
}
const NEXT1: number[][] = Array.from({ length: 7 }, (_, last) => nextMoves(false, last));
const NEXT2: number[][] = Array.from({ length: 7 }, (_, last) => nextMoves(true, last));
export { NEXT1, NEXT2 };

function buildMoveTable(
  size: number,
  cornerCoord: boolean,
  get: (c: Cube) => number,
  set: (c: Cube, v: number) => void,
  wide = false,
): Uint16Array | Int32Array {
  // The URtoDF coordinate ranges over C(12,6)*6! values in general (only
  // its phase-2 restriction is < 20160), so that one table is 32-bit.
  const table = wide ? new Int32Array(size * 18) : new Uint16Array(size * 18);
  const cube = new Cube();
  for (let i = 0; i < size; i++) {
    set(cube, i);
    for (let face = 0; face < 6; face++) {
      for (let power = 0; power < 3; power++) {
        if (cornerCoord) cube.turn(face, 1);
        else cube.turn(face, 1);
        table[i * 18 + face * 3 + power] = get(cube);
      }
      cube.turn(face, 1); // fourth quarter turn restores the face
    }
  }
  return table;
}

/**
 * Breadth-first pruning table: table[i] is the fewest moves taking
 * coordinate i to `start` (the solved value of that coordinate). A queue
 * visits every entry once (the naive depth-by-depth full scan would be an
 * order of magnitude slower).
 */
function buildPruningTable(size: number, start: number, moves: readonly number[], next: (i: number, m: number) => number): Uint8Array {
  const table = new Uint8Array(size).fill(255);
  table[start] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  while (head < tail) {
    const i = queue[head++];
    const d = table[i] + 1;
    for (const m of moves) {
      const j = next(i, m);
      if (table[j] === 255) {
        table[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

export function buildTables(): Tables {
  const twistMove = buildMoveTable(N_TWIST, true,
    (c) => twistGet(c.co), (c, v) => { twistSet(c.co, v); c.cp = [0, 1, 2, 3, 4, 5, 6, 7]; });
  const flipMove = buildMoveTable(N_FLIP, false,
    (c) => flipGet(c.eo), (c, v) => { flipSet(c.eo, v); c.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; });
  const frToBrMove = buildMoveTable(N_FRTOBR, false,
    (c) => permCoordGet(c.ep, TRACK_FRTOBR),
    (c, v) => { permCoordSet(c.ep, TRACK_FRTOBR, v); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; });
  const urfToDlfMove = buildMoveTable(N_URFTODLF, true,
    (c) => permCoordGet(c.cp, TRACK_URFTODLF),
    (c, v) => { permCoordSet(c.cp, TRACK_URFTODLF, v); c.co = [0, 0, 0, 0, 0, 0, 0, 0]; });
  const urToDfMove = buildMoveTable(N_URTODF, false,
    (c) => permCoordGet(c.ep, TRACK_URTODF),
    (c, v) => { permCoordSet(c.ep, TRACK_URTODF, v); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; },
    true) as Int32Array;
  const urToUlMove = buildMoveTable(N_URTOUL, false,
    (c) => permCoordGet(c.ep, TRACK_URTOUL),
    (c, v) => { permCoordSet(c.ep, TRACK_URTOUL, v); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; });
  const ubToDfMove = buildMoveTable(N_UBTODF, false,
    (c) => permCoordGet(c.ep, TRACK_UBTODF),
    (c, v) => { permCoordSet(c.ep, TRACK_UBTODF, v); c.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; });

  const all18 = Array.from({ length: 18 }, (_, m) => m);
  // Phase-1 tables measure distance to the solved state, where twist and
  // flip are 0 and the slice combination is 494 (slice edges in the slice),
  // so the BFS starts at index 494, not 0.
  const sliceTwist = buildPruningTable(N_TWIST * N_SLICE, SLICE_IN_PLACE, all18, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return twistMove[twist * 18 + m] * N_SLICE + ((frToBrMove[slice * 24 * 18 + m] / 24) | 0);
  });
  const sliceFlip = buildPruningTable(N_FLIP * N_SLICE, SLICE_IN_PLACE, all18, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return flipMove[flip * 18 + m] * N_SLICE + ((frToBrMove[slice * 24 * 18 + m] / 24) | 0);
  });
  // Phase-2 tables: index (coord * 24 + slicePerm) * 2 + parity, where
  // slicePerm is the FRtoBR value's remainder mod 24 (the permutation of
  // the slice edges inside the slice). A move from a phase-2 state keeps
  // the slice combination at 494, so the full FRtoBR value of a state with
  // slice permutation s is 494*24 + s.
  const sliceBase = SLICE_IN_PLACE * N_SLICE_PERM;
  const sliceUrfToDlfParity = buildPruningTable(N_URFTODLF * N_SLICE_PERM * N_PARITY, 0, MOVES2, (i, m) => {
    const parity = i % 2;
    const s = ((i / 2) | 0) % N_SLICE_PERM;
    const c = ((i / 2 / N_SLICE_PERM) | 0);
    return (urfToDlfMove[c * 18 + m] * N_SLICE_PERM + (frToBrMove[(sliceBase + s) * 18 + m] % 24)) * 2 + parityAfter(parity, m);
  });
  const sliceUrToDfParity = buildPruningTable(N_URTODF * N_SLICE_PERM * N_PARITY, 0, MOVES2, (i, m) => {
    const parity = i % 2;
    const s = ((i / 2) | 0) % N_SLICE_PERM;
    const c = ((i / 2 / N_SLICE_PERM) | 0);
    return (urToDfMove[c * 18 + m] * N_SLICE_PERM + (frToBrMove[(sliceBase + s) * 18 + m] % 24)) * 2 + parityAfter(parity, m);
  });

  return {
    twistMove, flipMove, frToBrMove, urfToDlfMove, urToDfMove, urToUlMove, ubToDfMove,
    sliceTwist, sliceFlip, sliceUrfToDlfParity, sliceUrToDfParity,
  };
}

/**
 * The URtoDF index of a cube whose UR/UF/UL edges are placed as `urToUl`
 * says and whose UB/DR/DF edges are placed as `ubToDf` says, or -1 when
 * the two placements overlap. Computed on the fly (once per phase-1 leaf)
 * instead of a 336x336 table: the same decode/encode the table used.
 * Only the restricted ranges (both < 336, i.e. all six edges inside
 * positions 0..7, as in phase 2) are meaningful here.
 */
export function mergeUrToDf(urToUl: number, ubToDf: number): number {
  const aPos = combUnrank((urToUl / 6) | 0, 3, 12);
  const aOrd = permUnrank(urToUl % 6, 3);
  const bPos = combUnrank((ubToDf / 6) | 0, 3, 12);
  const bOrd = permUnrank(ubToDf % 6, 3);
  const pos = new Array<number>(6);
  const ord = new Array<number>(6);
  const used = new Uint8Array(12);
  for (let i = 0; i < 3; i++) {
    pos[i] = aPos[i];
    ord[i] = aOrd[i];
    if (used[aPos[i]]) return -1;
    used[aPos[i]] = 1;
  }
  for (let i = 0; i < 3; i++) {
    pos[3 + i] = bPos[i];
    ord[3 + i] = 3 + bOrd[i];
    if (used[bPos[i]]) return -1;
    used[bPos[i]] = 1;
  }
  // Re-sort by position: the six tracked edges in position order.
  const pairs = pos.map((p, i) => [p, ord[i]] as [number, number]).sort((p, q) => p[0] - q[0]);
  return combIndex(pairs.map((p) => p[0])) * 720 + permIndex(pairs.map((p) => p[1]));
}

/** Phase-1 distance estimate: max of the twist/slice and flip/slice tables. */
export function dist1(t: Tables, flip: number, twist: number, slice: number): number {
  const a = t.sliceFlip[flip * N_SLICE + slice];
  const b = t.sliceTwist[twist * N_SLICE + slice];
  return a > b ? a : b;
}

/** Phase-2 distance estimate. slicePerm is frToBr % 24. */
export function dist2(t: Tables, urToDf: number, urfToDlf: number, slicePerm: number, parity: number): number {
  const a = t.sliceUrToDfParity[(urToDf * N_SLICE_PERM + slicePerm) * 2 + parity];
  const b = t.sliceUrfToDlfParity[(urfToDlf * N_SLICE_PERM + slicePerm) * 2 + parity];
  return a > b ? a : b;
}
