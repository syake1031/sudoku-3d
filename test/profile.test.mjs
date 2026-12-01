import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// localStorage の代わり
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const { stageCount, stageKeepRatio, generateStage, STAGE_SIZES } = await import('../js/stages.js');
const { solve } = await import('../js/sudoku.js');

test('stages: deterministic, unique, getting harder', () => {
  assert.deepEqual(STAGE_SIZES, [3, 4, 5]);
  for (const n of STAGE_SIZES) {
    let prev = Infinity;
    for (let i = 0; i < stageCount(n); i++) {
      const a = generateStage(n, i);
      const b = generateStage(n, i);
      assert.deepEqual(a.puzzle, b.puzzle);
      assert.equal(solve(a.rules, a.puzzle, { limit: 2 }).count, 1);
      const givens = a.puzzle.filter((v) => v).length;
      assert.ok(givens <= prev, `stage ${n}-${i + 1} has more givens than the previous one`);
      prev = givens;
    }
    assert.ok(stageKeepRatio(n, 0) > stageKeepRatio(n, stageCount(n) - 1));
  }
});

test('profile: coins, stars, unlock, quests, login bonus', async () => {
  mem.clear();
  const { profile, HINT_COST, WELCOME_COINS, STAGE_CLEAR_COINS, LOGIN_REWARDS } = await import('../js/profile.js?' + Date.now());
  assert.equal(profile.coins, WELCOME_COINS);

  const b = profile.claimLoginBonus();
  assert.equal(b.reward, LOGIN_REWARDS[0]);
  assert.equal(profile.claimLoginBonus(), null); // 1日1回
  assert.equal(profile.coins, WELCOME_COINS + LOGIN_REWARDS[0]);

  assert.ok(profile.spendCoins(HINT_COST));
  assert.ok(!profile.spendCoins(10_000));

  assert.ok(profile.isUnlocked(3, 0));
  assert.ok(!profile.isUnlocked(3, 1));
  const r = profile.recordClear({ mode: 'stage', n: 3, stage: 0, hints: 1 });
  assert.deepEqual([r.stars, r.coins, r.firstClear], [2, STAGE_CLEAR_COINS, true]);
  assert.ok(profile.isUnlocked(3, 1));
  const r2 = profile.recordClear({ mode: 'stage', n: 3, stage: 0, hints: 0 });
  assert.deepEqual([r2.stars, r2.coins], [3, 0]); // 2回目はコインなし、星は更新
  assert.equal(profile.stars(3, 0), 3);

  const qs = profile.quests();
  assert.ok(qs.find((q) => q.id === 'stage1').done);
  assert.ok(qs.find((q) => q.id === 'nohint').done);
  const before = profile.coins;
  assert.equal(profile.claimQuest('stage1'), 10);
  assert.equal(profile.claimQuest('stage1'), 0); // 二重受け取り不可
  assert.equal(profile.coins, before + 10);
});

test('stages: every stage has exactly one answer (verified by independent DLX solver)', async () => {
  const { dlxCount, isValidSolution } = await import('./dlx.mjs');
  for (const n of [3, 4, 5]) {
    if (!stageCount(n)) continue;
    for (let i = 0; i < stageCount(n); i++) {
      const { puzzle, solution } = generateStage(n, i);
      assert.ok(isValidSolution(n, solution));
      assert.equal(dlxCount(n, puzzle, 2), 1, `stage ${n}-${i + 1}`);
    }
  }
});

test('profile: tutorial reward is paid only once, skip pays nothing', async () => {
  mem.clear();
  const { profile, WELCOME_COINS } = await import('../js/profile.js?tut' + Date.now());
  assert.equal(profile.tutorialDone, false);
  assert.equal(profile.finishTutorial({ cleared: false }), 0); // スキップ
  assert.equal(profile.tutorialDone, true);
  assert.equal(profile.finishTutorial({ cleared: true, reward: 20 }), 20); // やり直してクリア
  assert.equal(profile.finishTutorial({ cleared: true, reward: 20 }), 0); // 2回目はなし
  assert.equal(profile.coins, WELCOME_COINS + 20);
});

test('profile: players from before the tutorial existed are not sent to it', async () => {
  mem.clear();
  mem.set('sudoku3d:profile', JSON.stringify({ coins: 99, stats: { clears: 3, hints: 0 } }));
  const { profile } = await import('../js/profile.js?old' + Date.now());
  assert.equal(profile.tutorialDone, true);
  assert.equal(profile.coins, 99);
});
