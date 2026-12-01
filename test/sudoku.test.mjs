import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRules, generatePuzzle, solve, findConflicts, isSolved } from '../js/sudoku.js';

test('group counts', () => {
  assert.equal(createRules(3).groups.length, 27);           // 3方向×9列
  assert.equal(createRules(4).groups.length, 48 + 4 * 4 * 3); // 列48 + ブロック48
});

for (const n of [3, 4]) {
  for (const d of ['easy', 'normal', 'hard']) {
    test(`generate ${n} ${d}`, () => {
      for (let s = 1; s <= 20; s++) {
        const { rules, puzzle, solution } = generatePuzzle(n, d, s);
        assert.ok(isSolved(rules, solution));
        puzzle.forEach((v, i) => v && assert.equal(v, solution[i]));
        assert.equal(solve(rules, puzzle, { limit: 2 }).count, 1);
      }
    });
  }
}

test('conflicts', () => {
  const r = createRules(3);
  const g = new Array(27).fill(0);
  g[r.idx(0, 0, 0)] = 1; g[r.idx(2, 0, 0)] = 1; g[r.idx(1, 1, 1)] = 1;
  assert.deepEqual([...findConflicts(r, g)].sort(), [r.idx(0,0,0), r.idx(2,0,0)].sort());
});
