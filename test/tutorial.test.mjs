import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tutorialPuzzle, tutorialSteps } from '../js/tutorial.js';
import { solve, isSolved } from '../js/sudoku.js';
import { dlxCount, isValidSolution } from './dlx.mjs';

test('tutorial puzzle: valid, exactly one answer, each blank decided by its own lines', () => {
  const { rules, puzzle, solution, first } = tutorialPuzzle();
  assert.ok(isValidSolution(3, solution) && isSolved(rules, solution));
  assert.equal(puzzle.filter((v) => !v).length, 5);
  assert.equal(puzzle[first], 0);
  assert.equal(solve(rules, puzzle, { limit: 2 }).count, 1);
  assert.equal(dlxCount(3, puzzle, 2), 1);
  // 空欄ごとに、同じ列の他のマスはすべて埋まっている (初心者でも1手で決まる)
  for (let i = 0; i < puzzle.length; i++) {
    if (puzzle[i]) continue;
    for (const p of rules.peers[i]) assert.ok(puzzle[p], `peer ${p} of blank ${i} is empty`);
  }
  assert.ok(tutorialSteps(first).at(-1).wait === 'solved');
});
