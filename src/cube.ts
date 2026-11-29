// Cube model for the two-phase solver: cubie representation, facelet parsing,
// the 18 face turns, and whole-cube rotations. Written from scratch for this
// entry. The cubie numbering and the 54-letter facelet order follow Kociemba's
// published convention (faces U, R, F, D, L, B; corners URF, UFL, ULB, UBR,
// DFR, DLF, DBL, DRB; edges UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR).

export const FACES = 'URFDLB';
export const FACE_COUNT = 6;

// Corners and edges, in Kociemba order. A corner's three facelets and an
// edge's two facelets are listed in the same order as the cubie names.
const CORNER_FACELET: number[][] = [];
const EDGE_FACELET: number[][] = [];
{
  const f = (face: string, n: number): number => 9 * FACES.indexOf(face) + n - 1;
  const cf: [string, number][][] = [
    [['U', 9], ['R', 1], ['F', 3]], [['U', 7], ['F', 1], ['L', 3]],
    [['U', 1], ['L', 1], ['B', 3]], [['U', 3], ['B', 1], ['R', 3]],
    [['D', 3], ['F', 9], ['R', 7]], [['D', 1], ['L', 9], ['F', 7]],
    [['D', 7], ['B', 9], ['L', 7]], [['D', 9], ['R', 9], ['B', 7]],
  ];
  const ef: [string, number][][] = [
    [['U', 6], ['R', 2]], [['U', 8], ['F', 2]], [['U', 4], ['L', 2]], [['U', 2], ['B', 2]],
    [['D', 6], ['R', 8]], [['D', 2], ['F', 8]], [['D', 4], ['L', 8]], [['D', 8], ['B', 8]],
    [['F', 6], ['R', 4]], [['F', 4], ['L', 6]], [['B', 6], ['L', 4]], [['B', 4], ['R', 6]],
  ];
  for (const c of cf) CORNER_FACELET.push(c.map(([fc, n]) => f(fc, n)));
  for (const e of ef) EDGE_FACELET.push(e.map(([fc, n]) => f(fc, n)));
}
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// The six quarter turns, as cubie permutations plus orientation deltas.
// cp[to] is the position the cubie at `to` came from; co[to] is added (mod 3)
// to that cubie's orientation, and likewise for the edges (mod 2). These are
// the definitions of the puzzle's moves: a clockwise quarter turn of the
// named face as seen looking at that face.
export interface BasicMove { cp: number[]; co: number[]; ep: number[]; eo: number[] }
export const BASIC: BasicMove[] = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

/** A cube in cubie form. cp/co cover the 8 corners, ep/eo the 12 edges. */
export class Cube {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
  constructor() {
    this.cp = [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  clone(): Cube {
    const c = new Cube();
    c.cp = this.cp.slice(); c.co = this.co.slice();
    c.ep = this.ep.slice(); c.eo = this.eo.slice();
    return c;
  }
  /** Apply one quarter turn of face `face` (0=U .. 5=B), `times` times. */
  turn(face: number, times = 1): Cube {
    const m = BASIC[face];
    for (let k = 0; k < times; k++) {
      const cp = new Array<number>(8);
      const co = new Array<number>(8);
      for (let to = 0; to < 8; to++) {
        const from = m.cp[to];
        cp[to] = this.cp[from];
        co[to] = (this.co[from] + m.co[to]) % 3;
      }
      const ep = new Array<number>(12);
      const eo = new Array<number>(12);
      for (let to = 0; to < 12; to++) {
        const from = m.ep[to];
        ep[to] = this.ep[from];
        eo[to] = (this.eo[from] + m.eo[to]) % 2;
      }
      this.cp = cp; this.co = co; this.ep = ep; this.eo = eo;
    }
    return this;
  }
  /** Apply move number m: face * 3 + power (0 quarter, 1 half, 2 counter-quarter). */
  applyMove(m: number): Cube {
    return this.turn((m / 3) | 0, (m % 3) + 1);
  }
  applyMoves(moves: readonly number[]): Cube {
    for (const m of moves) this.applyMove(m);
    return this;
  }
  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
  toFacelets(): string {
    const out = new Array<string>(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) {
      for (let n = 0; n < 3; n++) {
        out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
      }
    }
    for (let i = 0; i < 12; i++) {
      for (let n = 0; n < 2; n++) {
        out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
      }
    }
    return out.join('');
  }
  /** The cube a facelet string names, or null when it names no reachable cube. */
  static fromFacelets(s: string): Cube | null {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set<number>();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex(
        (cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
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
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

/** The name of move number m: U, U2, U', R, ... */
export const moveName = (m: number): string =>
  FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

/** Parse a move string (space-separated tokens) to move numbers, or null. */
export function parseMoves(text: string): number[] | null {
  const out: number[] = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Whole-cube rotations. A rotation is derived from 3D geometry at load time:
// every facelet has a 3D position; rotating the cube permutes the 54 facelets.
// rotX is +90 degrees about the R axis (U -> F -> D -> B), rotZ is +90 degrees
// about the F axis (R -> U -> L -> D). Rotating a cube and solving it in the
// rotated frame is equivalent to solving the original with a different U/D
// axis, which gives the two-phase search an independent starting point.

interface Vec { x: number; y: number; z: number }
const FACE_NORMAL: Vec[] = [
  { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 },
  { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 },
];
// For each face, the 3D step from one row to the next (down) and one column
// to the next (right), as seen looking at the face from outside with U up
// (F at the bottom of U's picture, F at the top of D's).
const FACE_DOWN: Vec[] = [
  { x: 0, y: 0, z: 1 }, { x: 0, y: -1, z: 0 }, { x: 0, y: -1, z: 0 },
  { x: 0, y: 0, z: -1 }, { x: 0, y: -1, z: 0 }, { x: 0, y: -1, z: 0 },
];
const FACE_RIGHT: Vec[] = [
  { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 1, y: 0, z: 0 },
  { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, { x: -1, y: 0, z: 0 },
];

function faceletPos(face: number, idx: number): Vec {
  const row = (idx / 3) | 0;
  const col = idx % 3;
  const n = FACE_NORMAL[face];
  const d = FACE_DOWN[face];
  const r = FACE_RIGHT[face];
  return {
    x: n.x + (row - 1) * d.x + (col - 1) * r.x,
    y: n.y + (row - 1) * d.y + (col - 1) * r.y,
    z: n.z + (row - 1) * d.z + (col - 1) * r.z,
  };
}
const keyOf = (v: Vec): string => v.x + ',' + v.y + ',' + v.z;

/**
 * Build a facelet permutation for a rotation given as a function on
 * positions, plus the face relabelling it induces (newFace[oldFace]).
 * The permutation maps new index -> old index.
 */
function buildRotation(rot: (v: Vec) => Vec): { perm: number[]; faceMap: number[] } {
  // A sticker is identified by its 3D position AND its face normal: the
  // three stickers of one corner share a position but face three ways.
  const byPos = new Map<string, number>();
  for (let face = 0; face < 6; face++) {
    for (let idx = 0; idx < 9; idx++) {
      byPos.set(keyOf(faceletPos(face, idx)) + '/' + keyOf(FACE_NORMAL[face]), face * 9 + idx);
    }
  }
  // Inverse rotation by composing rot three times (a 90-degree turn's
  // inverse is three turns of itself).
  const inv = (v: Vec): Vec => rot(rot(rot(v)));
  const perm = new Array<number>(54);
  for (let face = 0; face < 6; face++) {
    for (let idx = 0; idx < 9; idx++) {
      const src = byPos.get(keyOf(inv(faceletPos(face, idx))) + '/' + keyOf(inv(FACE_NORMAL[face])));
      if (src === undefined) throw new Error('rotation: no source facelet');
      perm[face * 9 + idx] = src;
    }
  }
  const faceMap = new Array<number>(6);
  for (let face = 0; face < 6; face++) {
    const n = FACE_NORMAL[face];
    const r = rot(n);
    faceMap[face] = FACE_NORMAL.findIndex((m) => m.x === r.x && m.y === r.y && m.z === r.z);
  }
  return { perm, faceMap };
}

const ROT_X = buildRotation((v) => ({ x: v.x, y: -v.z, z: v.y }));
const ROT_Z = buildRotation((v) => ({ x: -v.y, y: v.x, z: v.z }));

export interface Orientation {
  /** Facelet permutation: rotated facelets = old[perm]. */
  perm: number[];
  /** A move on face f in the rotated frame is a move on face invFace[f] originally. */
  invFace: number[];
  /** Rotate the cube (facelet string) into this orientation. */
  rotateFacelets: (s: string) => string;
  /** Map a move number from the rotated frame back to the original frame. */
  unrotateMove: (m: number) => number;
}

function makeOrientation(r: { perm: number[]; faceMap: number[] }): Orientation {
  // faceMap[old] = new face. A move on new face g equals a move on old face
  // faceMap^-1[g]; invert the map.
  const invFace = new Array<number>(6);
  for (let old = 0; old < 6; old++) invFace[r.faceMap[old]] = old;
  return {
    perm: r.perm,
    invFace,
    // Rotate the cube into this orientation: permute the sticker positions,
    // then rename the colours by the face map, so the centres come back to
    // U, R, F, D, L, B and the result parses as a cube in the standard
    // frame. The composition (rotate positions + rename colours) is a
    // symmetry of the cube: a move on face g in this frame is a move on
    // face invFace[g] in the original frame.
    rotateFacelets: (s: string): string => {
      const out = new Array<string>(54);
      for (let i = 0; i < 54; i++) out[i] = FACES[r.faceMap[FACES.indexOf(s[r.perm[i]])]];
      return out.join('');
    },
    unrotateMove: (m: number): number => invFace[(m / 3) | 0] * 3 + (m % 3),
  };
}

/** The three U/D axis choices: identity, F axis up, R axis up. */
export const ORIENTATIONS: Orientation[] = [
  makeOrientation({ perm: Array.from({ length: 54 }, (_, i) => i), faceMap: [0, 1, 2, 3, 4, 5] }),
  makeOrientation(ROT_X),
  makeOrientation(ROT_Z),
];
