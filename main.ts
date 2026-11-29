// Solver entrypoint: reads every /input/<id>/cube.txt, writes
// /output/<id>/solution.txt. One fixed node budget per cube, shared tables
// built once. Deterministic: no clock, no randomness, no environment input
// beyond the input/output directories (which the harness sets).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './src/cube.ts';
import { buildTables } from './src/tables.ts';
import { NODE_BUDGET_PER_CUBE, solveOne } from './src/solve.ts';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const tables = buildTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(id + '/cube.txt names no cube');
  const moves = solveOne(cube, tables, NODE_BUDGET_PER_CUBE);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
