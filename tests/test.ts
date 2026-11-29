// Tests for the solver. Run: node tests/test.ts [practice-input-dir]
// Checks: move algebra, facelet round-trips, coordinate set/get round-trips,
// move-table consistency, pruning-table sanity, rotations, and a full solve
// of the practice set verified against the kit's own checker.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, ORIENTATIONS, moveName } from '../src/cube.ts';
import {
  buildTables, twistGet, twistSet, flipGet, flipSet, permCoordGet, permCoordSet,
  cornerParity, dist1, dist2, N_TWIST, N_FLIP, N_FRTOBR, N_URFTODLF, N_URTODF,
  N_URTOUL, N_UBTODF, N_SLICE, SLICE_IN_PLACE,
} from '../src/tables.ts';
import { solveCube } from '../src/search.ts';

// The kit's checker cube (same model as the scorer uses) for independent
// verification of solutions. Path is local-only; the entry never reads it.
const KIT_CUBE = '/home/hatch/workspace/tools/makefun/rubiks-cube-solver-01-run-20261129/rubiks-cube-solver-01-run-20261129-kit/program/scorer/checker/cube.mjs';
const kit = (await import(KIT_CUBE)) as typeof import('../src/cube.ts');

let failures = 0;
function check(name: string, ok: boolean): void {
  if (!ok) { failures++; console.log('FAIL ' + name); }
  else console.log('ok   ' + name);
}
function eq<T>(name: string, a: T, b: T): void { check(name, a === b); }

// --- 1. move algebra -------------------------------------------------------
{
  for (let face = 0; face < 6; face++) {
    const c = new Cube();
    c.turn(face, 4);
    check('4x face ' + face + ' is identity', c.isSolved());
    const d = new Cube();
    d.turn(face, 1).turn(face, 3);
    check('face ' + face + ' then inverse is identity', d.isSolved());
  }
  // A known commutator is not the identity; the solved cube is.
  const c = new Cube();
  c.turn(0, 1).turn(1, 1).turn(0, 3).turn(1, 3);
  check('commutator is not solved', !c.isSolved());
}

// --- 2. facelet round-trips on the practice set ---------------------------
const practiceDir = process.argv[2] ??
  '/home/hatch/workspace/tools/makefun/rubiks-cube-solver-01-run-20261129/rubiks-cube-solver-01-run-20261129-kit/practice/input';
{
  for (const id of readdirSync(practiceDir).sort()) {
    const s = readFileSync(join(practiceDir, id, 'cube.txt'), 'utf8').trim();
    const c = Cube.fromFacelets(s);
    check('parse ' + id, c !== null && c.toFacelets() === s);
    const kc = kit.Cube.fromFacelets(s);
    check('kit parse ' + id, kc !== null && kc.toFacelets() === s);
  }
  check('bad facelet string rejected', Cube.fromFacelets('U'.repeat(54)) === null);
}

// --- 3. coordinate set/get round-trips ------------------------------------
{
  const c = new Cube();
  let ok = true;
  for (let i = 0; i < N_TWIST; i++) { twistSet(c.co, i); if (twistGet(c.co) !== i) { ok = false; break; } }
  check('twist set/get all 2187', ok);
  ok = true;
  for (let i = 0; i < N_FLIP; i++) { flipSet(c.eo, i); if (flipGet(c.eo) !== i) { ok = false; break; } }
  check('flip set/get all 2048', ok);
  const sampled = (size: number, get: (c: Cube) => number, set: (c: Cube, v: number) => void, name: string): void => {
    let good = true;
    // Deterministic pseudo-random sample: step by a prime through the range.
    for (let k = 0; k < 400; k++) {
      const i = (k * 7919) % size;
      set(c, i);
      if (get(c) !== i) { good = false; break; }
    }
    check(name, good);
  };
  sampled(N_FRTOBR, (c) => permCoordGet(c.ep, [8, 9, 10, 11]), (c, v) => permCoordSet(c.ep, [8, 9, 10, 11], v), 'FRtoBR set/get sampled');
  sampled(N_URFTODLF, (c) => permCoordGet(c.cp, [0, 1, 2, 3, 4, 5]), (c, v) => permCoordSet(c.cp, [0, 1, 2, 3, 4, 5], v), 'URFtoDLF set/get sampled');
  sampled(N_URTODF, (c) => permCoordGet(c.ep, [0, 1, 2, 3, 4, 5]), (c, v) => permCoordSet(c.ep, [0, 1, 2, 3, 4, 5], v), 'URtoDF set/get sampled');
  sampled(N_URTOUL, (c) => permCoordGet(c.ep, [0, 1, 2]), (c, v) => permCoordSet(c.ep, [0, 1, 2], v), 'URtoUL set/get sampled');
  sampled(N_UBTODF, (c) => permCoordGet(c.ep, [3, 4, 5]), (c, v) => permCoordSet(c.ep, [3, 4, 5], v), 'UBtoDF set/get sampled');
}

// --- 4. rotations ----------------------------------------------------------
{
  const solved = new Cube().toFacelets();
  for (const o of ORIENTATIONS) {
    check('rotation keeps solved cube solved', Cube.fromFacelets(o.rotateFacelets(solved))!.isSolved());
    // Four applications of the same rotation restore the facelets.
    let cur = solved;
    for (let k = 0; k < 4; k++) cur = o.rotateFacelets(cur);
    check('rotation x4 is identity', cur === solved);
  }
  // Rotating a scrambled cube and solving in the rotated frame, then mapping
  // the moves back, must solve the original cube.
  const s = readFileSync(join(practiceDir, 'i001', 'cube.txt'), 'utf8').trim();
  for (let axis = 1; axis < 3; axis++) {
    const o = ORIENTATIONS[axis];
    const rotated = Cube.fromFacelets(o.rotateFacelets(s))!;
    const back = Cube.fromFacelets(s)!;
    // A move in the rotated frame equals the unrotated move on the original:
    // apply unrotateMove of each rotated-frame move to the original cube and
    // compare facelets with applying the move to the rotated cube.
    const moves = [0, 5, 9, 14, 16, 2];
    const a = rotated.clone();
    const b = back.clone();
    for (const m of moves) { a.applyMove(m); b.applyMove(o.unrotateMove(m)); }
    check('axis ' + axis + ' move mapping', a.toFacelets() === o.rotateFacelets(b.toFacelets()));
  }
}

// --- 5. tables -------------------------------------------------------------
const t0 = performance.now();
const t = buildTables();
const tableMs = performance.now() - t0;
console.log('tables built in ' + Math.round(tableMs) + ' ms');
{
  check('sliceTwist solved entry is 0', t.sliceTwist[SLICE_IN_PLACE] === 0);
  check('sliceFlip solved entry is 0', t.sliceFlip[SLICE_IN_PLACE] === 0);
  check('phase-2 tables solved entry is 0', t.sliceUrToDfParity[0] === 0 && t.sliceUrfToDlfParity[0] === 0);
  let maxTwist = 0, maxFlip = 0, unvisited = 0;
  for (let i = 0; i < t.sliceTwist.length; i++) { if (t.sliceTwist[i] === 255) unvisited++; else if (t.sliceTwist[i] > maxTwist) maxTwist = t.sliceTwist[i]; }
  for (let i = 0; i < t.sliceFlip.length; i++) { if (t.sliceFlip[i] === 255) unvisited++; else if (t.sliceFlip[i] > maxFlip) maxFlip = t.sliceFlip[i]; }
  check('pruning tables fully visited', unvisited === 0);
  console.log('max sliceTwist depth ' + maxTwist + ', max sliceFlip depth ' + maxFlip);
  let max2 = 0; let unv2 = 0;
  for (let i = 0; i < t.sliceUrToDfParity.length; i++) { if (t.sliceUrToDfParity[i] === 255) unv2++; else if (t.sliceUrToDfParity[i] > max2) max2 = t.sliceUrToDfParity[i]; }
  check('phase-2 URtoDF table fully visited', unv2 === 0);
  console.log('max phase-2 URtoDF depth ' + max2);
  // Move-table consistency: cube-apply a move, the coordinate must match.
  const c = new Cube();
  const scr = [0, 4, 9, 13, 2, 7, 16, 5, 11];
  c.applyMoves(scr);
  const tw = twistGet(c.co);
  const fl = flipGet(c.eo);
  const fr = permCoordGet(c.ep, [8, 9, 10, 11]);
  let ok = true;
  for (let m = 0; m < 18; m++) {
    const d = c.clone().applyMove(m);
    if (t.twistMove[tw * 18 + m] !== twistGet(d.co)) ok = false;
    if (t.flipMove[fl * 18 + m] !== flipGet(d.eo)) ok = false;
    if (t.frToBrMove[fr * 18 + m] !== permCoordGet(d.ep, [8, 9, 10, 11])) ok = false;
  }
  check('move tables match cube application', ok);
  // dist1 of the solved cube is 0; dist1 of a scrambled cube is positive.
  const solved = new Cube();
  eq('dist1 solved is 0', dist1(t, flipGet(solved.eo), twistGet(solved.co), SLICE_IN_PLACE), 0);
  check('dist1 scrambled > 0', dist1(t, fl, tw, (fr / 24) | 0) > 0);
  eq('dist2 solved is 0', dist2(t, 0, 0, 0, 0), 0);
  void cornerParity;
}

// --- 6. solve the practice set --------------------------------------------
{
  const budget = Number(process.env.TEST_BUDGET ?? 20_000_000);
  const manifest = JSON.parse(readFileSync(join(practiceDir, '..', 'reference', 'manifest.json'), 'utf8'));
  const pars = new Map<string, number>(manifest.instances.map((x: { id: string; key: { par: number } }) => [x.id, x.key.par]));
  let total = 0;
  const start = performance.now();
  for (const id of readdirSync(practiceDir).sort()) {
    const s = readFileSync(join(practiceDir, id, 'cube.txt'), 'utf8').trim();
    const cube = Cube.fromFacelets(s)!;
    const { moves, nodes } = solveCube(cube, t, budget);
    const kc = kit.Cube.fromFacelets(s)!;
    const solved = moves !== null && kc.apply(moves).isSolved();
    const par = pars.get(id)!;
    const pts = solved ? 200 + 800 * Math.min(1, par / moves!.length) ** 2 : 0;
    total += pts;
    console.log(id + ' par ' + par + ' moves ' + (moves === null ? 'NONE' : moves.length) +
      ' pts ' + pts.toFixed(1) + ' nodes ' + nodes + ' ' + (moves === null ? '' : moves.map(moveName).join(' ')));
    check(id + ' solved (kit checker model)', solved);
  }
  const elapsed = (performance.now() - start) / 1000;
  console.log('practice total ' + total.toFixed(1) + ' / 10000  (score ' + Math.round(total * 100) + ') in ' + elapsed.toFixed(1) + 's');
}

console.log(failures === 0 ? 'ALL TESTS PASSED' : failures + ' FAILURES');
process.exit(failures === 0 ? 0 : 1);
