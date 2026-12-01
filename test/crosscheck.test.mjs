// 2つの独立したソルバーで「解の数」が一致することを確かめる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRules, solve, generatePuzzle, makeRng, isSolved } from '../js/sudoku.js';
import { dlxCount, isValidSolution } from './dlx.mjs';

const SIZES = [3, 4, 5];

test('dlx agrees with itself on known facts', () => {
  // 空の 3×3×3 は解が多数ある / 矛盾した盤面は 0
  assert.equal(dlxCount(3, new Array(27).fill(0), 5), 5);
  const bad = new Array(27).fill(0); bad[0] = 1; bad[1] = 1;
  assert.equal(dlxCount(3, bad, 5), 0);
});

for (const n of SIZES) {
  test(`${n}x${n}x${n}: solver counts match DLX on random partial boards`, () => {
    const rules = createRules(n);
    const rng = makeRng(424242 + n);
    let cases = 0, unique = 0;
    for (let t = 0; t < 150; t++) {
      // 完成盤面からランダムに数字を消す (消す量もランダム)
      const { solution } = solve(rules, new Array(rules.cellCount).fill(0), { limit: 1, rng });
      assert.ok(isValidSolution(n, solution));
      const keep = 0.05 + rng() * 0.5;
      const grid = solution.map((v) => (rng() < keep ? v : 0));
      // 一部は矛盾を混ぜる
      if (t % 10 === 0) { const i = Math.floor(rng() * grid.length); grid[i] = 1 + Math.floor(rng() * n); }
      const a = solve(rules, grid, { limit: 3 }).count;
      const b = dlxCount(n, grid, 3);
      assert.equal(a, b, `case ${t}: solver=${a} dlx=${b}`);
      cases++; if (a === 1) unique++;
    }
    assert.ok(cases === 150 && unique > 0);
  });

  test(`${n}x${n}x${n}: free-play puzzles are unique (verified by DLX)`, () => {
    for (const d of ['easy', 'normal', 'hard']) {
      for (let s = 1; s <= 15; s++) {
        const { rules, puzzle, solution } = generatePuzzle(n, d, 1000 * n + s);
        assert.ok(isValidSolution(n, solution) && isSolved(rules, solution));
        puzzle.forEach((v, i) => v && assert.equal(v, solution[i]));
        assert.equal(dlxCount(n, puzzle, 2), 1, `${d} seed ${s}`);
      }
    }
  });
}
